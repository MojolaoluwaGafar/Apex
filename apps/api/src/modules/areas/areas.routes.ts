import { Router } from "express";
import prisma from "../../database/prisma.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { dateRangeWhere, defined, requireUserId } from "../../shared/utils/crud.js";
import { startOfDayUTC } from "../../shared/utils/dates.js";
import { AREA_COLORS, AREA_ICONS, AREA_TEMPLATES } from "./areas.catalog.js";
import {
  MAX_METRICS_PER_AREA,
  areaStats,
  areaSummaries,
  createArea,
  getOwnedArea,
  getOwnedCustomArea,
  getOwnedEntry,
  getOwnedMetric,
  listAreas,
  metricData,
  validateEntryValue,
} from "./areas.service.js";
import {
  createAreaSchema,
  createEntrySchema,
  metricInputSchema,
  reorderSchema,
  updateAreaSchema,
  updateEntrySchema,
  updateMetricSchema,
} from "./areas.validation.js";

// ── /areas ──────────────────────────────────────────────────────────

export const areasRouter = Router();
areasRouter.use(authenticate);

areasRouter.get("/", async (req, res) => {
  const userId = requireUserId(req);
  const areas = await listAreas(userId, req.query.archived === "true");
  res.status(200).json({ success: true, data: areas });
});

areasRouter.get("/templates", (_req, res) => {
  res.status(200).json({ success: true, data: { templates: AREA_TEMPLATES, icons: AREA_ICONS, colors: AREA_COLORS } });
});

areasRouter.get("/summary", async (req, res) => {
  const userId = requireUserId(req);
  res.status(200).json({ success: true, data: await areaSummaries(userId) });
});

areasRouter.post("/", async (req, res) => {
  const userId = requireUserId(req);
  const area = await createArea(userId, createAreaSchema.parse(req.body));
  res.status(201).json({ success: true, message: "Area created", data: area });
});

areasRouter.post("/reorder", async (req, res) => {
  const userId = requireUserId(req);
  const { ids } = reorderSchema.parse(req.body);
  const owned = await prisma.area.count({ where: { userId, id: { in: ids } } });
  if (owned !== new Set(ids).size) throw createApiError(404, "Area not found");
  await prisma.$transaction(ids.map((id, position) => prisma.area.update({ where: { id }, data: { position } })));
  res.status(200).json({ success: true, data: await listAreas(userId) });
});

areasRouter.patch("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const area = await getOwnedArea(userId, req.params.id as string);
  const input = updateAreaSchema.parse(req.body);
  if (area.kind === "BUILTIN") {
    const { hidden, ...rest } = input;
    if (Object.keys(rest).length > 0) throw createApiError(400, "Built-in areas can only be shown or hidden");
    if (hidden === undefined) throw createApiError(400, "Nothing to update");
  } else if (input.hidden !== undefined) {
    throw createApiError(400, "Archive a custom area instead of hiding it");
  }
  const updated = await prisma.area.update({ where: { id: area.id }, data: defined(input), include: { metrics: { where: { archivedAt: null }, orderBy: { position: "asc" } } } });
  res.status(200).json({ success: true, message: "Area updated", data: updated });
});

areasRouter.post("/:id/archive", async (req, res) => {
  const userId = requireUserId(req);
  const area = await getOwnedCustomArea(userId, req.params.id as string);
  await prisma.area.update({ where: { id: area.id }, data: { archivedAt: new Date() } });
  res.status(200).json({ success: true, message: "Area archived", data: { id: area.id } });
});

areasRouter.get("/:id/stats", async (req, res) => {
  const userId = requireUserId(req);
  res.status(200).json({ success: true, data: await areaStats(userId, req.params.id as string) });
});

// Metrics ──────────────────────────────────────────────────────────

areasRouter.post("/:id/metrics", async (req, res) => {
  const userId = requireUserId(req);
  const area = await getOwnedCustomArea(userId, req.params.id as string);
  if (area.metrics.length >= MAX_METRICS_PER_AREA) throw createApiError(400, `An area can have up to ${MAX_METRICS_PER_AREA} metrics`);
  const input = metricInputSchema.parse(req.body);
  const last = area.metrics[area.metrics.length - 1];
  const metric = await prisma.metric.create({ data: { areaId: area.id, ...metricData(input, (last?.position ?? -1) + 1) } });
  res.status(201).json({ success: true, message: "Metric created", data: metric });
});

areasRouter.patch("/:id/metrics/:metricId", async (req, res) => {
  const userId = requireUserId(req);
  const area = await getOwnedCustomArea(userId, req.params.id as string);
  const metric = area.metrics.find((m) => m.id === req.params.metricId);
  if (!metric) throw createApiError(404, "Metric not found");
  const input = updateMetricSchema.parse(req.body);
  const targetValue = input.targetValue !== undefined ? input.targetValue : metric.targetValue;
  const targetPeriod = input.targetPeriod !== undefined ? input.targetPeriod : metric.targetPeriod;
  if ((targetValue === null) !== (targetPeriod === null)) throw createApiError(400, "Set both a target value and a period, or neither");
  const updated = await prisma.metric.update({ where: { id: metric.id }, data: defined(input) });
  res.status(200).json({ success: true, message: "Metric updated", data: updated });
});

/** Archives the metric; its entries are kept. */
areasRouter.delete("/:id/metrics/:metricId", async (req, res) => {
  const userId = requireUserId(req);
  const area = await getOwnedCustomArea(userId, req.params.id as string);
  const metric = area.metrics.find((m) => m.id === req.params.metricId);
  if (!metric) throw createApiError(404, "Metric not found");
  await prisma.metric.update({ where: { id: metric.id }, data: { archivedAt: new Date() } });
  res.status(200).json({ success: true, message: "Metric archived", data: { id: metric.id } });
});

// ── /entries ────────────────────────────────────────────────────────

export const entriesRouter = Router();
entriesRouter.use(authenticate);

entriesRouter.get("/", async (req, res) => {
  const userId = requireUserId(req);
  const areaId = typeof req.query.areaId === "string" ? req.query.areaId : undefined;
  const metricId = typeof req.query.metricId === "string" ? req.query.metricId : undefined;
  if (areaId) await getOwnedArea(userId, areaId);
  const entries = await prisma.entry.findMany({
    where: {
      userId,
      ...(metricId ? { metricId } : {}),
      ...(areaId ? { metric: { areaId } } : {}),
      ...dateRangeWhere(req),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  res.status(200).json({ success: true, data: entries });
});

entriesRouter.post("/", async (req, res) => {
  const userId = requireUserId(req);
  const input = createEntrySchema.parse(req.body);
  const metric = await getOwnedMetric(userId, input.metricId);
  if (metric.archivedAt || metric.area.archivedAt) throw createApiError(400, "This metric is archived");
  validateEntryValue(metric.type, input.value);
  const entry = await prisma.entry.create({
    data: { userId, metricId: metric.id, date: startOfDayUTC(input.date), value: input.value, note: input.note ?? null },
  });
  res.status(201).json({ success: true, message: "Logged", data: entry });
});

entriesRouter.patch("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const entry = await getOwnedEntry(userId, req.params.id as string);
  const input = updateEntrySchema.parse(req.body);
  if (input.value !== undefined) validateEntryValue(entry.metric.type, input.value);
  const updated = await prisma.entry.update({
    where: { id: entry.id },
    data: defined({ ...input, date: input.date ? startOfDayUTC(input.date) : undefined }),
  });
  res.status(200).json({ success: true, message: "Entry updated", data: updated });
});

entriesRouter.delete("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const entry = await getOwnedEntry(userId, req.params.id as string);
  await prisma.entry.delete({ where: { id: entry.id } });
  res.status(200).json({ success: true, message: "Entry deleted", data: { id: entry.id } });
});
