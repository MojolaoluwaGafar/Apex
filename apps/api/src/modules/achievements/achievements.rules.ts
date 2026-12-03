// One achievement layer for every pillar (D25). Badges, points and levels are
// derived from data the pillars already keep, never stored (like balances, D5):
// the service gathers Facts, and these pure rules turn them into progress.
// Points come only from badge tiers and finished weekly goals, never from raw
// volume, so logging more of the same thing can't farm them.

import { computeStreaks } from "../habits/habits.streaks.js";

/** A pillar key from areas.catalog (BUILTIN_KEYS) or "areas" for custom areas; null = everyone. */
export type PillarKey = string | null;

export type Facts = {
  /** Every date with anything logged, in any pillar (duplicates are fine). */
  activeDates: Date[];
  /** Longest streak of any single habit. */
  habitBestStreak: number;
  runKm: number;
  workouts: number;
  footballSessions: number;
  codingHours: number;
  wellnessDays: number;
  /** Distinct days with at least one entry in a custom area. */
  areaDays: number;
  goalsDone: number;
  /** Weeks that had at least one goal and every goal done. */
  perfectWeeks: number;
  applications: number;
};

type BadgeDef = {
  key: string;
  name: string;
  pillar: PillarKey;
  unit: string;
  /** Bronze, silver, gold thresholds. */
  tiers: [number, number, number];
  measure: (f: Facts, today: Date) => number;
};

export const BADGES: BadgeDef[] = [
  { key: "show-up", name: "Show-up streak", pillar: null, unit: "days in a row", tiers: [7, 30, 100], measure: (f, today) => computeStreaks(f.activeDates, today).longest },
  { key: "habit-streak", name: "Habit streak", pillar: "habits", unit: "days in a row", tiers: [7, 30, 100], measure: (f) => f.habitBestStreak },
  { key: "goals", name: "Goal getter", pillar: "habits", unit: "weekly goals done", tiers: [10, 50, 150], measure: (f) => f.goalsDone },
  { key: "perfect-weeks", name: "Perfect weeks", pillar: "habits", unit: "weeks with every goal done", tiers: [4, 12, 26], measure: (f) => f.perfectWeeks },
  { key: "distance", name: "Distance", pillar: "running", unit: "km run", tiers: [50, 250, 1000], measure: (f) => Math.floor(f.runKm) },
  { key: "workouts", name: "Iron", pillar: "recovery", unit: "workouts", tiers: [10, 50, 150], measure: (f) => f.workouts },
  { key: "wellness", name: "Self-aware", pillar: "recovery", unit: "days logged", tiers: [14, 60, 180], measure: (f) => f.wellnessDays },
  { key: "football", name: "On the pitch", pillar: "football", unit: "sessions", tiers: [10, 50, 150], measure: (f) => f.footballSessions },
  { key: "coding", name: "Builder", pillar: "coding", unit: "hours coded", tiers: [25, 100, 500], measure: (f) => Math.floor(f.codingHours) },
  { key: "areas", name: "All-rounder", pillar: "areas", unit: "days logged in your areas", tiers: [14, 60, 180], measure: (f) => f.areaDays },
  { key: "applications", name: "Putting yourself out there", pillar: "jobs", unit: "applications sent", tiers: [10, 30, 75], measure: (f) => f.applications },
];

export const TIER_NAMES = ["", "Bronze", "Silver", "Gold"] as const;
/** Points for reaching each tier (cumulative: gold is worth 10 + 25 + 50). */
export const TIER_POINTS = [0, 10, 25, 50] as const;
export const POINTS_PER_GOAL = 5;

export type Badge = {
  key: string;
  name: string;
  pillar: PillarKey;
  unit: string;
  value: number;
  /** 0 = not earned yet, 1–3 = bronze/silver/gold. */
  tier: number;
  tierName: string;
  /** The next threshold, or null once gold. */
  next: number | null;
  /** 0–1 towards the next tier (1 once gold). */
  progress: number;
  points: number;
};

export function badgeFor(def: BadgeDef, value: number): Badge {
  const tier = def.tiers.filter((t) => value >= t).length;
  const next = tier < 3 ? def.tiers[tier]! : null;
  const from = tier === 0 ? 0 : def.tiers[tier - 1]!;
  const progress = next === null ? 1 : Math.max(0, Math.min(1, (value - from) / (next - from)));
  const points = TIER_POINTS.slice(1, tier + 1).reduce<number>((a, b) => a + b, 0);
  return { key: def.key, name: def.name, pillar: def.pillar, unit: def.unit, value, tier, tierName: TIER_NAMES[tier]!, next, progress, points };
}

/** Level n starts at 25·(n−1)² points: 0, 25, 100, 225, 400… */
export function levelFor(points: number) {
  const level = Math.floor(Math.sqrt(Math.max(0, points) / 25)) + 1;
  const from = 25 * (level - 1) ** 2;
  const to = 25 * level ** 2;
  return { level, from, to, progress: (points - from) / (to - from) };
}

/**
 * Badges for pillars the user has hidden are left out unless already earned,
 * so the page only shows what's relevant to them.
 */
export function computeAchievements(facts: Facts, visiblePillars: ReadonlySet<string>, today: Date = new Date()) {
  const badges = BADGES.map((def) => badgeFor(def, def.measure(facts, today))).filter(
    (b) => b.tier > 0 || b.pillar === null || visiblePillars.has(b.pillar),
  );
  const badgePoints = badges.reduce((sum, b) => sum + b.points, 0);
  const goalPoints = facts.goalsDone * POINTS_PER_GOAL;
  const points = badgePoints + goalPoints;
  return { points, badgePoints, goalPoints, level: levelFor(points), badges };
}

// ── Weekly challenges ────────────────────────────────────────────────
// Suggested stretch targets from last week. Accepting one creates an ordinary
// weekly Goal with the challenge's title, so there's no new data model.

export type LastWeek = {
  runKm: number;
  codingHours: number;
  workouts: number;
  activeDays: number;
  habits: { name: string; targetPerWeek: number; checkIns: number }[];
};

export type Challenge = { key: string; pillar: PillarKey; title: string; reason: string };

const round1 = (n: number) => Math.round(n * 10) / 10;
/** About 10% more than last week, and always at least one more whole unit. */
const stretch = (n: number) => Math.max(Math.ceil(n * 1.1), Math.floor(n) + 1);

export function suggestChallenges(last: LastWeek, visiblePillars: ReadonlySet<string>, max = 3): Challenge[] {
  const out: Challenge[] = [];
  const show = (p: string) => visiblePillars.has(p);

  if (show("running") && last.runKm > 0) {
    out.push({ key: "run-km", pillar: "running", title: `Run ${stretch(last.runKm)} km this week`, reason: `Last week: ${round1(last.runKm)} km` });
  }
  if (show("habits")) {
    // The habit furthest below its weekly target, nudged up by one day.
    const behind = last.habits
      .filter((h) => h.checkIns < h.targetPerWeek)
      .sort((a, b) => b.targetPerWeek - b.checkIns - (a.targetPerWeek - a.checkIns))[0];
    if (behind) {
      const days = Math.min(behind.checkIns + 1, behind.targetPerWeek);
      out.push({ key: "habit", pillar: "habits", title: `Check in “${behind.name}” ${days} days this week`, reason: `Last week: ${behind.checkIns} of ${behind.targetPerWeek}` });
    }
  }
  if (show("recovery") && last.workouts > 0 && last.workouts < 6) {
    const n = last.workouts + 1;
    out.push({ key: "workouts", pillar: "recovery", title: `Do ${n} workouts this week`, reason: `Last week: ${last.workouts}` });
  }
  if (show("coding") && last.codingHours > 0) {
    out.push({ key: "coding", pillar: "coding", title: `Code ${stretch(last.codingHours)} hours this week`, reason: `Last week: ${round1(last.codingHours)} h` });
  }
  if (out.length < max && last.activeDays < 7) {
    const days = Math.min(Math.max(last.activeDays + 1, 3), 7);
    out.push({ key: "show-up", pillar: null, title: `Log something on ${days} days this week`, reason: `Last week: ${last.activeDays} day${last.activeDays === 1 ? "" : "s"}` });
  }
  return out.slice(0, max);
}
