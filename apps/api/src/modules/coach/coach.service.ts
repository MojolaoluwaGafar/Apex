import prisma from "../../database/prisma.js";
import { addDays, startOfDayUTC, startOfWeekUTC } from "../../shared/utils/dates.js";
import { getAnalytics } from "../analytics/analytics.service.js";
import { listHabitsWithProgress } from "../habits/habits.service.js";
import { hiddenBuiltinKeys } from "../areas/areas.service.js";
import { buildRecommendations, type CoachContext } from "./coach.rules.js";
import { buildAreaRecommendations, type CoachArea } from "./coach.areaRules.js";
import { dailyValues } from "../areas/areas.stats.js";
import { annotate, planFlagSync, recentlyResolved } from "./coach.memory.js";

const SEVERITY_ORDER = { warning: 0, info: 1, positive: 2 } as const;

/** Visible custom areas with ~5 weeks of daily values, for the generic rules. */
async function loadCoachAreas(userId: string, now: Date): Promise<CoachArea[]> {
  const since = addDays(startOfWeekUTC(now), -35);
  const areas = await prisma.area.findMany({
    where: { userId, kind: "CUSTOM", archivedAt: null, hidden: false },
    orderBy: { position: "asc" },
    include: {
      metrics: {
        where: { archivedAt: null },
        orderBy: { position: "asc" },
        include: { entries: { where: { date: { gte: since } }, select: { date: true, value: true, createdAt: true } } },
      },
    },
  });
  return areas.map((a) => ({
    id: a.id,
    name: a.name,
    color: a.color,
    metrics: a.metrics.map(({ entries, ...m }) => ({ ...m, daily: dailyValues(entries, m.combine) })),
  }));
}

export async function buildCoachContext(userId: string, now: Date = new Date()): Promise<CoachContext> {
  const since7 = addDays(startOfDayUTC(now), -6);

  const [analytics, habits, ratings, openGoals, sleepLogs, counts] = await Promise.all([
    // Same 12-week window as the Insights page, so the numbers match.
    getAnalytics(userId, 12, now),
    listHabitsWithProgress(userId, now),
    prisma.footballSession.findMany({
      where: { userId, rating: { not: null } },
      orderBy: { date: "desc" },
      take: 6,
      select: { rating: true },
    }),
    prisma.goal.count({ where: { userId, weekStart: startOfWeekUTC(now), done: false } }),
    prisma.wellnessLog.findMany({
      where: { userId, date: { gte: since7 }, sleepHours: { not: null } },
      select: { sleepHours: true },
    }),
    Promise.all([
      prisma.run.count({ where: { userId } }),
      prisma.footballSession.count({ where: { userId } }),
      prisma.wellnessLog.count({ where: { userId } }),
      prisma.codingSession.count({ where: { userId } }),
      prisma.habitLog.count({ where: { habit: { userId } } }),
      prisma.entry.count({ where: { userId } }),
      prisma.financeTransaction.count({ where: { userId } }),
      prisma.medicationDose.count({ where: { userId } }),
      prisma.symptomLog.count({ where: { userId } }),
      prisma.vitalReading.count({ where: { userId } }),
    ]),
  ]);

  const sleeps = sleepLogs.map((l) => l.sleepHours ?? 0);

  return {
    weeks: analytics.weeks,
    correlations: analytics.correlations,
    weekday: ((now.getUTCDay() + 6) % 7) + 1,
    avgSleepLast7: sleeps.length
      ? Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10
      : null,
    recentRatings: ratings.map((r) => r.rating ?? 0).reverse(),
    habits: habits.map((h) => ({
      name: h.name,
      streak: h.streak,
      longestStreak: h.longestStreak,
      thisWeek: h.thisWeek,
      targetPerWeek: h.targetPerWeek,
    })),
    openGoals,
    totalEntries: counts.reduce((a, b) => a + b, 0),
  };
}

export async function getRecommendations(userId: string, now: Date = new Date()) {
  const [context, hidden, areas] = await Promise.all([buildCoachContext(userId, now), hiddenBuiltinKeys(userId), loadCoachAreas(userId, now)]);
  context.areaInfo = new Map(areas.map((a) => [a.id, { name: a.name, color: a.color }]));
  // Areas the user has hidden (D14) don't get recommendations.
  const builtin = buildRecommendations(context).filter((r) => !hidden.has(r.pillar));
  const fromAreas = context.totalEntries > 0 ? buildAreaRecommendations(areas, now) : [];
  const recommendations = [...builtin, ...fromAreas].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const { areaInfo: _info, ...rest } = context;
  return { context: rest, recommendations };
}

/**
 * The recommendations plus the coach's memory of them (D27 phase 1): syncs the
 * CoachFlag rows, then says how long each rule has been firing and which
 * warnings cleared in the last week.
 */
export async function getCoachFeed(userId: string, now: Date = new Date()) {
  const { context, recommendations } = await getRecommendations(userId, now);
  const existing = await prisma.coachFlag.findMany({ where: { userId } });
  const plan = planFlagSync(recommendations, existing, now);

  await prisma.$transaction([
    prisma.coachFlag.createMany({
      data: plan.create.map((r) => ({ ...r, userId, firstSeenAt: now, lastSeenAt: now })),
      skipDuplicates: true, // two tabs loading at once
    }),
    ...plan.reopen.map(({ keepFirstSeen, ...r }) =>
      prisma.coachFlag.updateMany({
        where: { userId, ruleId: r.ruleId },
        data: { title: r.title, severity: r.severity, lastSeenAt: now, resolvedAt: null, ...(keepFirstSeen ? {} : { firstSeenAt: now }) },
      }),
    ),
    ...plan.touch.map((r) =>
      prisma.coachFlag.updateMany({ where: { userId, ruleId: r.ruleId }, data: { title: r.title, severity: r.severity, lastSeenAt: now } }),
    ),
    prisma.coachFlag.updateMany({ where: { userId, ruleId: { in: plan.resolve }, resolvedAt: null }, data: { resolvedAt: now } }),
  ]);

  const flags = await prisma.coachFlag.findMany({ where: { userId } });
  return { context, recommendations: annotate(recommendations, flags, now), resolved: recentlyResolved(flags, now) };
}
