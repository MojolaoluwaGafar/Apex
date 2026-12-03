// Gathers the facts the achievement rules need from every pillar (D25).
// Only dates and a few sums are read, so this stays cheap as data grows.

import prisma from "../../database/prisma.js";
import { addDays, startOfWeekUTC, toDateKey } from "../../shared/utils/dates.js";
import { ensureBuiltins } from "../areas/areas.service.js";
import { computeStreaks } from "../habits/habits.streaks.js";
import { computeAchievements, suggestChallenges, type Facts, type LastWeek } from "./achievements.rules.js";

/** Built-in pillars the user shows, plus "areas" if they have any custom area. */
export async function visiblePillars(userId: string): Promise<Set<string>> {
  await ensureBuiltins(userId);
  const areas = await prisma.area.findMany({ where: { userId, hidden: false, archivedAt: null }, select: { kind: true, builtinKey: true } });
  const keys = new Set<string>();
  for (const a of areas) keys.add(a.kind === "CUSTOM" ? "areas" : a.builtinKey!);
  return keys;
}

export async function getAchievements(userId: string, now = new Date()) {
  const byDate = { where: { userId }, select: { date: true } } as const;
  const thisWeek = startOfWeekUTC(now);
  const lastWeek = addDays(thisWeek, -7);
  const inLastWeek = (d: Date) => d >= lastWeek && d < thisWeek;

  const [runs, workouts, football, coding, wellness, entries, habits, goals, applications, pillars] = await Promise.all([
    prisma.run.findMany({ where: { userId }, select: { date: true, distanceKm: true } }),
    prisma.workout.findMany(byDate),
    prisma.footballSession.findMany(byDate),
    prisma.codingSession.findMany({ where: { userId }, select: { date: true, hours: true } }),
    prisma.wellnessLog.findMany(byDate),
    prisma.entry.findMany(byDate),
    prisma.habit.findMany({ where: { userId }, select: { name: true, targetPerWeek: true, archived: true, logs: { select: { date: true } } } }),
    prisma.goal.findMany({ where: { userId }, select: { title: true, weekStart: true, done: true } }),
    prisma.jobApplication.count({ where: { userId, appliedAt: { not: null } } }),
    visiblePillars(userId),
  ]);

  const habitDates = habits.flatMap((h) => h.logs.map((l) => l.date));
  const goalWeeks = new Map<string, { total: number; done: number }>();
  for (const g of goals) {
    const w = goalWeeks.get(toDateKey(g.weekStart)) ?? { total: 0, done: 0 };
    w.total += 1;
    if (g.done) w.done += 1;
    goalWeeks.set(toDateKey(g.weekStart), w);
  }
  // The current week can't be "perfect" until it's over.
  const perfectWeeks = [...goalWeeks].filter(([week, w]) => week < toDateKey(thisWeek) && w.total > 0 && w.done === w.total).length;

  const activeDates = [
    ...runs.map((r) => r.date),
    ...workouts.map((w) => w.date),
    ...football.map((f) => f.date),
    ...coding.map((c) => c.date),
    ...wellness.map((w) => w.date),
    ...entries.map((e) => e.date),
    ...habitDates,
  ];

  const facts: Facts = {
    activeDates,
    habitBestStreak: Math.max(0, ...habits.map((h) => computeStreaks(h.logs.map((l) => l.date), now).longest)),
    runKm: runs.reduce((s, r) => s + r.distanceKm, 0),
    workouts: workouts.length,
    footballSessions: football.length,
    codingHours: coding.reduce((s, c) => s + c.hours, 0),
    wellnessDays: wellness.length,
    areaDays: new Set(entries.map((e) => toDateKey(e.date))).size,
    goalsDone: goals.filter((g) => g.done).length,
    perfectWeeks,
    applications,
  };

  const last: LastWeek = {
    runKm: runs.filter((r) => inLastWeek(r.date)).reduce((s, r) => s + r.distanceKm, 0),
    codingHours: coding.filter((c) => inLastWeek(c.date)).reduce((s, c) => s + c.hours, 0),
    workouts: workouts.filter((w) => inLastWeek(w.date)).length,
    activeDays: new Set(activeDates.filter(inLastWeek).map(toDateKey)).size,
    habits: habits
      .filter((h) => !h.archived)
      .map((h) => ({ name: h.name, targetPerWeek: h.targetPerWeek, checkIns: h.logs.filter((l) => inLastWeek(l.date)).length })),
  };

  // A challenge already taken on this week shows as accepted, not offered again.
  const goalsThisWeek = new Set(goals.filter((g) => toDateKey(g.weekStart) === toDateKey(thisWeek)).map((g) => g.title));
  const challenges = suggestChallenges(last, pillars, 3).map((c) => ({ ...c, accepted: goalsThisWeek.has(c.title) }));

  return { ...computeAchievements(facts, pillars, now), challenges, weekStart: toDateKey(thisWeek) };
}
