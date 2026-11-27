import type { MetricType, Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { addDays, startOfDayUTC } from "../../shared/utils/dates.js";
import { BUILTIN_AREAS, BUILTIN_KEYS, DEFAULT_COMBINE, findTemplate, type TemplateMetric } from "./areas.catalog.js";
import { computeMetricStats } from "./areas.stats.js";

export const MAX_CUSTOM_AREAS = 20;
export const MAX_METRICS_PER_AREA = 10;

const activeMetrics = { where: { archivedAt: null }, orderBy: { position: "asc" } } as const;

/** Creates the user's built-in area rows the first time they're needed (D14). */
export async function ensureBuiltins(userId: string) {
  const existing = await prisma.area.findMany({ where: { userId }, select: { builtinKey: true, position: true } });
  const have = new Set(existing.map((a) => a.builtinKey));
  const missing = BUILTIN_KEYS.filter((k) => !have.has(k));
  if (missing.length === 0) return;
  // A brand-new user gets the catalogue order; built-ins added in a later release go after the user's own order.
  const after = existing.length ? Math.max(...existing.map((a) => a.position)) + 1 : 0;
  await prisma.area.createMany({
    data: missing.map((key) => ({
      userId,
      kind: "BUILTIN" as const,
      builtinKey: key,
      name: BUILTIN_AREAS[key].name,
      icon: key,
      color: BUILTIN_AREAS[key].color,
      position: existing.length ? after + missing.indexOf(key) : BUILTIN_KEYS.indexOf(key),
    })),
    skipDuplicates: true,
  });
}

export async function listAreas(userId: string, includeArchived = false) {
  await ensureBuiltins(userId);
  return prisma.area.findMany({
    where: { userId, ...(includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: { metrics: activeMetrics },
  });
}

/** Built-in keys the user has hidden; other modules use this to leave them out. */
export async function hiddenBuiltinKeys(userId: string): Promise<Set<string>> {
  const rows = await prisma.area.findMany({ where: { userId, kind: "BUILTIN", hidden: true }, select: { builtinKey: true } });
  return new Set(rows.map((r) => r.builtinKey).filter((k): k is string => k !== null));
}

export async function getOwnedArea(userId: string, areaId: string) {
  const area = await prisma.area.findUnique({ where: { id: areaId }, include: { metrics: activeMetrics } });
  if (!area || area.userId !== userId) throw createApiError(404, "Area not found");
  return area;
}

/**
 * Goals and habits may link to one of the caller's areas (spec 4.5). Anything
 * else, including another user's area, reads as "not found".
 */
export async function assertAreaLink(userId: string, input: object) {
  const areaId = (input as { areaId?: string | null }).areaId;
  if (typeof areaId !== "string") return;
  const area = await prisma.area.findUnique({ where: { id: areaId }, select: { userId: true, archivedAt: true } });
  if (!area || area.userId !== userId || area.archivedAt) throw createApiError(404, "Area not found");
}

/** `?areaId=` list filter shared by goals and habits. */
export function areaIdFilter(query: unknown): { areaId?: string } {
  const areaId = (query as { areaId?: unknown }).areaId;
  return typeof areaId === "string" && areaId ? { areaId } : {};
}

export async function getOwnedCustomArea(userId: string, areaId: string) {
  const area = await getOwnedArea(userId, areaId);
  if (area.kind !== "CUSTOM") throw createApiError(400, "Built-in areas don't have custom metrics");
  return area;
}

export async function getOwnedMetric(userId: string, metricId: string) {
  const metric = await prisma.metric.findUnique({ where: { id: metricId }, include: { area: { select: { userId: true, archivedAt: true } } } });
  if (!metric || metric.area.userId !== userId) throw createApiError(404, "Metric not found");
  return metric;
}

export async function getOwnedEntry(userId: string, entryId: string) {
  const entry = await prisma.entry.findUnique({ where: { id: entryId }, include: { metric: { select: { type: true } } } });
  if (!entry || entry.userId !== userId) throw createApiError(404, "Entry not found");
  return entry;
}

type MetricInput = TemplateMetric;

export function metricData(m: MetricInput, position: number) {
  return {
    name: m.name,
    type: m.type,
    unit: m.unit ?? null,
    direction: m.direction ?? "HIGHER_BETTER",
    combine: m.combine ?? DEFAULT_COMBINE[m.type],
    targetValue: m.targetValue ?? null,
    targetPeriod: m.targetPeriod ?? null,
    position,
  } satisfies Omit<Prisma.MetricCreateManyAreaInput, "areaId">;
}

export async function createArea(
  userId: string,
  input: { templateKey?: string | undefined; name: string; icon: string; color: string; purpose?: string | undefined; metrics?: MetricInput[] | undefined },
) {
  await ensureBuiltins(userId);
  const customCount = await prisma.area.count({ where: { userId, kind: "CUSTOM", archivedAt: null } });
  if (customCount >= MAX_CUSTOM_AREAS) throw createApiError(400, `You can have up to ${MAX_CUSTOM_AREAS} areas`);

  const template = input.templateKey ? findTemplate(input.templateKey) : undefined;
  if (input.templateKey && !template) throw createApiError(400, "Unknown template");
  const metrics = input.metrics ?? template?.metrics ?? [];

  const last = await prisma.area.findFirst({ where: { userId }, orderBy: { position: "desc" }, select: { position: true } });

  return prisma.area.create({
    data: {
      userId,
      kind: "CUSTOM",
      templateKey: template?.key ?? null,
      name: input.name,
      icon: input.icon,
      color: input.color,
      purpose: input.purpose ?? null,
      position: (last?.position ?? -1) + 1,
      metrics: { createMany: { data: metrics.map((m, i) => metricData(m, i)) } },
    },
    include: { metrics: activeMetrics },
  });
}

/** Checks a value fits its metric type (spec 4.3). */
export function validateEntryValue(type: MetricType, value: number) {
  if (type === "RATING" && (value < 1 || value > 10)) throw createApiError(400, "Ratings go from 1 to 10");
  if (type === "BOOLEAN" && value !== 0 && value !== 1) throw createApiError(400, "Yes/no values must be 0 or 1");
  if (type === "COUNT" && !Number.isInteger(value)) throw createApiError(400, "Counts must be whole numbers");
  if (value < 0) throw createApiError(400, "Value can't be negative");
  if (value > 10_000_000) throw createApiError(400, "Value is too large");
}

const STATS_WINDOW_DAYS = 366;

/** Stats for every active metric of an area. */
export async function areaStats(userId: string, areaId: string, now = new Date()) {
  const area = await getOwnedArea(userId, areaId);
  const since = addDays(startOfDayUTC(now), -STATS_WINDOW_DAYS);
  const entries = await prisma.entry.findMany({
    where: { userId, metricId: { in: area.metrics.map((m) => m.id) }, date: { gte: since } },
    select: { metricId: true, date: true, value: true, createdAt: true },
  });
  return {
    areaId: area.id,
    metrics: area.metrics.map((m) => ({
      metricId: m.id,
      ...computeMetricStats(m, entries.filter((e) => e.metricId === m.id), now),
    })),
  };
}

/** Dashboard tiles: each visible custom area with its first metric's numbers. */
export async function areaSummaries(userId: string, now = new Date()) {
  const areas = await prisma.area.findMany({
    where: { userId, kind: "CUSTOM", archivedAt: null, hidden: false },
    orderBy: { position: "asc" },
    include: { metrics: { ...activeMetrics, take: 1 } },
  });
  const primary = areas.map((a) => a.metrics[0]).filter((m) => m !== undefined);
  const since = addDays(startOfDayUTC(now), -STATS_WINDOW_DAYS);
  const entries = await prisma.entry.findMany({
    where: { userId, metricId: { in: primary.map((m) => m.id) }, date: { gte: since } },
    select: { metricId: true, date: true, value: true, createdAt: true },
  });

  return areas.map((a) => {
    const m = a.metrics[0];
    if (!m) return { areaId: a.id, name: a.name, icon: a.icon, color: a.color, metric: null };
    const stats = computeMetricStats(m, entries.filter((e) => e.metricId === m.id), now, 1);
    return {
      areaId: a.id,
      name: a.name,
      icon: a.icon,
      color: a.color,
      metric: {
        id: m.id,
        name: m.name,
        type: m.type,
        unit: m.unit,
        today: stats.today,
        week: stats.week,
        targetProgress: stats.targetProgress,
        streak: stats.streak,
      },
    };
  });
}
