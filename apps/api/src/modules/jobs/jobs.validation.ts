import { z } from "zod";
import { JOB_STAGES } from "./jobs.calc.js";
import { getListing } from "./jobs.listings.js";

const text = (max: number) => z.string().trim().max(max);
const url = z
  .string()
  .trim()
  .max(500)
  .url("Must be a full link, starting with https://")
  .refine((u) => /^https?:\/\//i.test(u), "Must be an http(s) link");

const stage = z.enum(JOB_STAGES);
const workMode = z.enum(["ONSITE", "HYBRID", "REMOTE"]);
const listingKey = z.string().refine((k) => getListing(k) !== undefined, "Unknown listing");

export const createApplicationSchema = z.object({
  company: z.string().trim().min(1, "Company is required").max(120),
  role: z.string().trim().min(1, "Role is required").max(120),
  stage: stage.default("APPLIED"),
  appliedAt: z.coerce.date().optional(),
  location: text(120).optional(),
  workMode: workMode.optional(),
  url: url.optional(),
  salary: text(80).optional(),
  listingKey: listingKey.optional(),
  notes: text(2000).optional(),
});

export const updateApplicationSchema = z.object({
  company: z.string().trim().min(1).max(120).optional(),
  role: z.string().trim().min(1).max(120).optional(),
  stage: stage.optional(),
  appliedAt: z.coerce.date().nullable().optional(),
  location: text(120).nullable().optional(),
  workMode: workMode.nullable().optional(),
  url: url.nullable().optional(),
  salary: text(80).nullable().optional(),
  notes: text(2000).nullable().optional(),
});

export const applicationsQuerySchema = z.object({
  stage: stage.optional(),
  open: z.enum(["true", "false"]).optional(),
});

const interviewKind = z.enum(["PHONE_SCREEN", "TECHNICAL", "TAKE_HOME", "SYSTEM_DESIGN", "BEHAVIOURAL", "ONSITE", "FINAL", "OTHER"]);
const outcome = z.enum(["PENDING", "PASSED", "FAILED", "CANCELLED"]);

export const createInterviewSchema = z.object({
  kind: interviewKind.default("OTHER"),
  scheduledAt: z.coerce.date(),
  durationMin: z.number().int().min(5).max(600).optional(),
  outcome: outcome.default("PENDING"),
  with: text(120).optional(),
  notes: text(2000).optional(),
});

export const updateInterviewSchema = z.object({
  kind: interviewKind.optional(),
  scheduledAt: z.coerce.date().optional(),
  durationMin: z.number().int().min(5).max(600).nullable().optional(),
  outcome: outcome.optional(),
  with: text(120).nullable().optional(),
  notes: text(2000).nullable().optional(),
});

const contactFields = {
  name: z.string().trim().min(1, "Name is required").max(120),
  title: text(80).optional(),
  email: z.string().trim().max(200).email("Not a valid email").optional(),
  phone: text(40).optional(),
  link: url.optional(),
  notes: text(1000).optional(),
};
export const createContactSchema = z.object(contactFields);
export const updateContactSchema = z.object({
  name: contactFields.name.optional(),
  title: text(80).nullable().optional(),
  email: z.string().trim().max(200).email("Not a valid email").nullable().optional(),
  phone: text(40).nullable().optional(),
  link: url.nullable().optional(),
  notes: text(1000).nullable().optional(),
});

export const listingsQuerySchema = z.object({ focus: z.enum(["ai", "general"]).optional() });
