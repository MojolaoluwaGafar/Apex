// Jobs pillar (D22, D23): a personal application pipeline plus a curated
// opportunities feed. Hand-written routes, not the generic CRUD router (D3),
// because a stage change also writes the application's timeline, and
// interviews and contacts hang off an application.

import { Router } from "express";
import prisma from "../../database/prisma.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { defined, requireUserId } from "../../shared/utils/crud.js";
import { OPEN_STAGES, stageChange } from "./jobs.calc.js";
import { LISTINGS } from "./jobs.listings.js";
import { applicationInclude, jobsSummary, ownedApplication, present } from "./jobs.service.js";
import {
  applicationsQuerySchema,
  createApplicationSchema,
  createContactSchema,
  createInterviewSchema,
  listingsQuerySchema,
  updateApplicationSchema,
  updateContactSchema,
  updateInterviewSchema,
} from "./jobs.validation.js";

const jobsRouter = Router();
jobsRouter.use(authenticate);

// ── Summary and feed ──────────────────────────────────────────────────

jobsRouter.get("/summary", async (req, res) => {
  res.status(200).json({ success: true, data: await jobsSummary(requireUserId(req)) });
});

jobsRouter.get("/listings", (req, res) => {
  const { focus } = listingsQuerySchema.parse(req.query);
  res.status(200).json({ success: true, data: LISTINGS.filter((l) => !focus || l.focus === focus) });
});

// ── Applications ──────────────────────────────────────────────────────

jobsRouter.get("/applications", async (req, res) => {
  const userId = requireUserId(req);
  const { stage, open } = applicationsQuerySchema.parse(req.query);
  const apps = await prisma.jobApplication.findMany({
    where: {
      userId,
      ...(stage ? { stage } : {}),
      ...(open === "true" ? { stage: { in: [...OPEN_STAGES] } } : open === "false" ? { stage: { notIn: [...OPEN_STAGES] } } : {}),
    },
    orderBy: [{ stageChangedAt: "desc" }, { createdAt: "desc" }],
    include: applicationInclude,
  });
  const now = new Date();
  res.status(200).json({ success: true, data: apps.map((a) => present(a, now)) });
});

jobsRouter.get("/applications/:id", async (req, res) => {
  const app = await ownedApplication(requireUserId(req), req.params.id as string);
  res.status(200).json({ success: true, data: present(app) });
});

jobsRouter.post("/applications", async (req, res) => {
  const userId = requireUserId(req);
  const { company, role, stage, appliedAt: given, ...optional } = createApplicationSchema.parse(req.body);
  const now = new Date();
  const appliedAt = given ?? (stage !== "SAVED" && stage !== "WITHDRAWN" ? now : null);
  const created = await prisma.jobApplication.create({
    data: {
      ...defined(optional),
      company,
      role,
      stage,
      appliedAt,
      stageChangedAt: now,
      userId,
      stageChanges: { create: { stage, at: now } },
    },
    include: applicationInclude,
  });
  res.status(201).json({ success: true, message: "Application added", data: present(created, now) });
});

jobsRouter.patch("/applications/:id", async (req, res) => {
  const userId = requireUserId(req);
  const existing = await ownedApplication(userId, req.params.id as string);
  const { stage, ...fields } = updateApplicationSchema.parse(req.body);
  const now = new Date();
  const change = stage ? stageChange(existing, stage, now) : null;
  const updated = await prisma.jobApplication.update({
    where: { id: existing.id },
    data: {
      ...defined(fields),
      ...(change ?? {}),
      ...(change ? { stageChanges: { create: { stage: change.stage, at: now } } } : {}),
    },
    include: applicationInclude,
  });
  res.status(200).json({ success: true, message: change ? "Stage updated" : "Application updated", data: present(updated, now) });
});

jobsRouter.delete("/applications/:id", async (req, res) => {
  const app = await ownedApplication(requireUserId(req), req.params.id as string);
  await prisma.jobApplication.delete({ where: { id: app.id } });
  res.status(200).json({ success: true, message: "Application deleted", data: { id: app.id } });
});

// ── Interviews and contacts (nested under an application) ─────────────

jobsRouter.post("/applications/:id/interviews", async (req, res) => {
  const userId = requireUserId(req);
  const app = await ownedApplication(userId, req.params.id as string);
  const { scheduledAt, ...optional } = createInterviewSchema.parse(req.body);
  const interview = await prisma.jobInterview.create({ data: { ...defined(optional), scheduledAt, applicationId: app.id, userId } });
  res.status(201).json({ success: true, message: "Interview added", data: interview });
});

jobsRouter.patch("/interviews/:id", async (req, res) => {
  const userId = requireUserId(req);
  const found = await prisma.jobInterview.findUnique({ where: { id: req.params.id as string } });
  if (!found || found.userId !== userId) throw createApiError(404, "Interview not found");
  const interview = await prisma.jobInterview.update({ where: { id: found.id }, data: defined(updateInterviewSchema.parse(req.body)) });
  res.status(200).json({ success: true, message: "Interview updated", data: interview });
});

jobsRouter.delete("/interviews/:id", async (req, res) => {
  const userId = requireUserId(req);
  const found = await prisma.jobInterview.findUnique({ where: { id: req.params.id as string } });
  if (!found || found.userId !== userId) throw createApiError(404, "Interview not found");
  await prisma.jobInterview.delete({ where: { id: found.id } });
  res.status(200).json({ success: true, message: "Interview removed", data: { id: found.id } });
});

jobsRouter.post("/applications/:id/contacts", async (req, res) => {
  const userId = requireUserId(req);
  const app = await ownedApplication(userId, req.params.id as string);
  const { name, ...optional } = createContactSchema.parse(req.body);
  const contact = await prisma.jobContact.create({ data: { ...defined(optional), name, applicationId: app.id, userId } });
  res.status(201).json({ success: true, message: "Contact added", data: contact });
});

jobsRouter.patch("/contacts/:id", async (req, res) => {
  const userId = requireUserId(req);
  const found = await prisma.jobContact.findUnique({ where: { id: req.params.id as string } });
  if (!found || found.userId !== userId) throw createApiError(404, "Contact not found");
  const contact = await prisma.jobContact.update({ where: { id: found.id }, data: defined(updateContactSchema.parse(req.body)) });
  res.status(200).json({ success: true, message: "Contact updated", data: contact });
});

jobsRouter.delete("/contacts/:id", async (req, res) => {
  const userId = requireUserId(req);
  const found = await prisma.jobContact.findUnique({ where: { id: req.params.id as string } });
  if (!found || found.userId !== userId) throw createApiError(404, "Contact not found");
  await prisma.jobContact.delete({ where: { id: found.id } });
  res.status(200).json({ success: true, message: "Contact removed", data: { id: found.id } });
});

export default jobsRouter;
