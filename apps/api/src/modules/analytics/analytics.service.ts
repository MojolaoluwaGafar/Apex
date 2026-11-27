import prisma from "../../database/prisma.js";
import { addDays, startOfDayUTC, startOfWeekUTC } from "../../shared/utils/dates.js";
import { areaCorrelations, buildDailyRows, computeCorrelations, weeklySeries, type AreaMetricSeries } from "./analytics.calc.js";
import { dailyValues } from "../areas/areas.stats.js";

/**
 * Loads every pillar's data since the start of the window and returns the
 * weekly series, the daily rows and the correlations between pillars.
 */
export async function getAnalytics(userId: string, weeks = 12, now: Date = new Date()) {
  const from = addDays(startOfWeekUTC(now), -7 * (weeks - 1));
  // Runs from a week earlier so the first days' "prior 7 days" load is complete.
  const runsFrom = addDays(from, -7);
  const days = Math.round((startOfDayUTC(now).getTime() - from.getTime()) / 86_400_000) + 1;
  const range = { gte: from };

  const [wellness, runs, football, coding, habitLogs, areas] = await Promise.all([
    prisma.wellnessLog.findMany({ where: { userId, date: range }, select: { date: true, sleepHours: true, mood: true } }),
    prisma.run.findMany({ where: { userId, date: { gte: runsFrom } }, select: { date: true, distanceKm: true } }),
    prisma.footballSession.findMany({ where: { userId, date: range }, select: { date: true, rating: true, minutes: true } }),
    prisma.codingSession.findMany({ where: { userId, date: range }, select: { date: true, hours: true } }),
    prisma.habitLog.findMany({ where: { habit: { userId }, date: range }, select: { date: true } }),
    prisma.area.findMany({
      where: { userId, archivedAt: null },
      orderBy: { position: "asc" },
      include: {
        metrics: {
          where: { archivedAt: null },
          orderBy: { position: "asc" },
          include: { entries: { where: { date: range }, select: { date: true, value: true, createdAt: true } } },
        },
      },
    }),
  ]);

  // Hidden built-ins (D14) drop out of Insights; visible custom areas join in.
  const hidden = new Set(areas.filter((a) => a.kind === "BUILTIN" && a.hidden && a.builtinKey).map((a) => a.builtinKey!));
  const series: AreaMetricSeries[] = areas
    .filter((a) => a.kind === "CUSTOM" && !a.hidden)
    .flatMap((a) =>
      a.metrics.map((m) => ({
        areaId: a.id,
        areaName: a.name,
        metricId: m.id,
        metricName: m.name,
        missingIsZero: m.combine === "SUM" || m.combine === "ANY",
        daily: dailyValues(m.entries, m.combine),
      })),
    );

  const rows = buildDailyRows({ wellness, runs, football, coding, habitLogs }, from, days);

  return {
    from,
    weeks: weeklySeries(rows, football.map((f) => f.date), weeks, now),
    correlations: [...computeCorrelations(rows, hidden), ...areaCorrelations(rows, series, hidden)],
    rows,
    /** Custom metrics' daily values, reused by the coach. */
    areaSeries: series,
  };
}
