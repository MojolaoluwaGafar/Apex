import type { Correlation, WeekPoint } from "../analytics/analytics.calc.js";

/** "area" means a custom area; the recommendation then carries its id, name and colour. */
export type Pillar = "running" | "football" | "recovery" | "coding" | "habits" | "general" | "area";
export type Severity = "warning" | "info" | "positive";

export type Recommendation = {
  id: string;
  pillar: Pillar;
  severity: Severity;
  title: string;
  detail: string;
  areaId?: string;
  areaName?: string;
  color?: string;
};

export type CoachContext = {
  /** Weekly series, oldest first; the last entry is the current (partial) week. */
  weeks: WeekPoint[];
  correlations: Correlation[];
  /** Custom areas by id, so cross-area insights can carry the area. */
  areaInfo?: Map<string, { name: string; color: string }>;
  /** Day of the week, Monday = 1 … Sunday = 7. */
  weekday: number;
  avgSleepLast7: number | null;
  recentRatings: number[]; // football ratings, oldest first
  habits: { name: string; streak: number; longestStreak: number; thisWeek: number; targetPerWeek: number }[];
  openGoals: number;
  totalEntries: number;
};

const SEVERITY_ORDER: Record<Severity, number> = { warning: 0, info: 1, positive: 2 };

/** Turns the user's own data into a short, ranked list of practical recommendations. */
export function buildRecommendations(ctx: CoachContext): Recommendation[] {
  const recs: Recommendation[] = [];
  const current = ctx.weeks.at(-1);
  const lastFull = ctx.weeks.at(-2);
  const prevFull = ctx.weeks.at(-3);

  if (ctx.totalEntries === 0) {
    return [
      {
        id: "get-started",
        pillar: "general",
        severity: "info",
        title: "Log a few days to unlock coaching",
        detail:
          "Add a run, a football session, last night's sleep and a habit or two. Recommendations get sharper with every entry.",
      },
    ];
  }

  // Running: week-over-week mileage jumps raise injury risk.
  if (lastFull && prevFull && prevFull.runKm >= 5) {
    const jump = (lastFull.runKm - prevFull.runKm) / prevFull.runKm;
    if (jump > 0.3) {
      recs.push({
        id: "mileage-jump",
        pillar: "running",
        severity: "warning",
        title: `Mileage jumped ${Math.round(jump * 100)}% last week`,
        detail: `You went from ${prevFull.runKm} km to ${lastFull.runKm} km. Keep this week near ${Math.round(lastFull.runKm * 1.1)} km (roughly +10%) to let your legs adapt.`,
      });
    }
  }
  if (current && current.runKm === 0 && ctx.weekday >= 4 && (lastFull?.runKm ?? 0) > 0) {
    recs.push({
      id: "no-runs-this-week",
      pillar: "running",
      severity: "info",
      title: "No runs logged yet this week",
      detail: `Last week you ran ${lastFull?.runKm} km. An easy 20–30 minute run keeps the base ticking over.`,
    });
  }

  // Recovery: sleep.
  if (ctx.avgSleepLast7 !== null && ctx.avgSleepLast7 < 7) {
    recs.push({
      id: "low-sleep",
      pillar: "recovery",
      severity: "warning",
      title: `Averaging ${ctx.avgSleepLast7} h sleep this week`,
      detail: "Aim for 7–9 hours. Short sleep hurts sprint speed, decision-making and focus. Try a fixed bedtime for the next three nights.",
    });
  } else if (ctx.avgSleepLast7 !== null && ctx.avgSleepLast7 >= 8) {
    recs.push({
      id: "good-sleep",
      pillar: "recovery",
      severity: "positive",
      title: `Sleep is on point (${ctx.avgSleepLast7} h average)`,
      detail: "Keep the routine. Good weeks to push training intensity.",
    });
  }

  // Football: rating trend.
  if (ctx.recentRatings.length >= 6) {
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const last3 = avg(ctx.recentRatings.slice(-3));
    const prev3 = avg(ctx.recentRatings.slice(-6, -3));
    if (prev3 - last3 >= 0.5) {
      recs.push({
        id: "rating-dip",
        pillar: "football",
        severity: "warning",
        title: "Football ratings are trending down",
        detail: `Your last 3 sessions averaged ${last3.toFixed(1)} vs ${prev3.toFixed(1)} before. Check sleep and training load, and review coach feedback for a pattern.`,
      });
    } else if (last3 - prev3 >= 0.5) {
      recs.push({
        id: "rating-rise",
        pillar: "football",
        severity: "positive",
        title: "Football ratings are climbing",
        detail: `Last 3 sessions averaged ${last3.toFixed(1)}, up from ${prev3.toFixed(1)}. Note what changed and keep doing it.`,
      });
    }
  }

  // Coding: consistency.
  if (current && current.codingHours === 0 && ctx.weekday >= 3) {
    recs.push({
      id: "no-coding",
      pillar: "coding",
      severity: "info",
      title: "No coding logged this week",
      detail: "Block one focused hour today. Small, consistent sessions compound faster than weekend marathons.",
    });
  }

  // Habits: broken streaks and weekly targets.
  for (const habit of ctx.habits) {
    if (habit.streak === 0 && habit.longestStreak >= 3) {
      recs.push({
        id: `habit-restart-${habit.name}`,
        pillar: "habits",
        severity: "info",
        title: `Restart your "${habit.name}" streak`,
        detail: `Your best run was ${habit.longestStreak} days. Check it off today to start rebuilding.`,
      });
    } else if (habit.streak >= 7) {
      recs.push({
        id: `habit-streak-${habit.name}`,
        pillar: "habits",
        severity: "positive",
        title: `${habit.streak}-day "${habit.name}" streak`,
        detail: "Momentum is on your side. Don't break the chain.",
      });
    }
    const remainingDays = 8 - ctx.weekday;
    const needed = habit.targetPerWeek - habit.thisWeek;
    if (needed > remainingDays) {
      recs.push({
        id: `habit-target-${habit.name}`,
        pillar: "habits",
        severity: "info",
        title: `"${habit.name}" is behind its weekly target`,
        detail: `${habit.thisWeek}/${habit.targetPerWeek} this week, and only ${remainingDays} day${remainingDays === 1 ? "" : "s"} left. Aim for every remaining day.`,
      });
    }
  }

  if (ctx.openGoals > 0 && ctx.weekday >= 5) {
    recs.push({
      id: "open-goals",
      pillar: "habits",
      severity: "info",
      title: `${ctx.openGoals} weekly goal${ctx.openGoals === 1 ? "" : "s"} still open`,
      detail: "Pick the one that matters most and finish it before Sunday.",
    });
  }

  // Cross-pillar insights from analytics.
  for (const c of ctx.correlations) {
    if (c.r === null || c.n < 8 || Math.abs(c.r) < 0.5) continue;
    const direction = c.r > 0 ? "go up together" : "move in opposite directions";
    const area = c.areaId ? ctx.areaInfo?.get(c.areaId) : undefined;
    recs.push({
      ...(c.areaId && area ? { pillar: "area" as const, areaId: c.areaId, areaName: area.name, color: area.color } : { pillar: "general" as const }),
      id: `insight-${c.id}`,
      severity: "info",
      title: `Pattern found: ${c.label.toLowerCase()}`,
      detail: `Across ${c.n} days these ${direction} (r = ${c.r}). Correlation isn't proof, but it's worth acting on.`,
    });
  }

  return recs.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
