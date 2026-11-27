// Generic coach rules for custom areas (spec-areas 4.7). They only read a
// metric's type, combine rule, direction and target, so they work for any area.

import type { Combine, MetricDirection, MetricType, TargetPeriod } from "@prisma/client";
import { addDays, startOfDayUTC, startOfWeekUTC, toDateKey } from "../../shared/utils/dates.js";
import { combinePeriod, meetsTarget } from "../areas/areas.stats.js";
import type { Recommendation } from "./coach.rules.js";

export type CoachMetric = {
  id: string;
  name: string;
  unit: string | null;
  type: MetricType;
  combine: Combine;
  direction: MetricDirection;
  targetValue: number | null;
  targetPeriod: TargetPeriod | null;
  createdAt: Date;
  /** "YYYY-MM-DD" → the day's combined value. */
  daily: Map<string, number>;
};

export type CoachArea = { id: string; name: string; color: string; metrics: CoachMetric[] };

/** Most recommendations one area can add, so a single area can't flood the list. */
export const MAX_PER_AREA = 3;

function fmt(value: number, metric: CoachMetric): string {
  const n = Math.round(value * 10) / 10;
  if (metric.type === "BOOLEAN") return `${n} day${n === 1 ? "" : "s"}`;
  if (metric.type === "DURATION") return `${n} min`;
  return metric.unit ? `${n} ${metric.unit}` : `${n}`;
}

/** The week's value; a week with no entries reads as 0 for SUM and yes/no metrics. */
function weekValue(metric: CoachMetric, start: Date, end: Date): number | null {
  const values: number[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const v = metric.daily.get(toDateKey(d));
    if (v !== undefined) values.push(v);
  }
  const v = combinePeriod(values, metric.combine);
  if (v === null && (metric.combine === "SUM" || metric.combine === "ANY")) return 0;
  return v;
}

function daysWithEntries(metric: CoachMetric, from: Date, to: Date): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (metric.daily.has(toDateKey(d))) n++;
  return n;
}

function metricRecs(area: CoachArea, m: CoachMetric, now: Date): Recommendation[] {
  const recs: Recommendation[] = [];
  const base = { pillar: "area" as const, areaId: area.id, areaName: area.name, color: area.color };
  const today = startOfDayUTC(now);
  const thisWeek = startOfWeekUTC(now);
  const weekday = ((now.getUTCDay() + 6) % 7) + 1; // Monday = 1
  const firstEntry = [...m.daily.keys()].sort()[0];
  const fullWeeks = [3, 2, 1].map((i) => {
    const start = addDays(thisWeek, -7 * i);
    const end = addDays(start, 6);
    // Weeks before the metric existed don't count against it, unless entries were back-logged into them.
    const counts = startOfDayUTC(m.createdAt) <= start || (firstEntry !== undefined && firstEntry <= toDateKey(end));
    return { start, value: counts ? weekValue(m, start, end) : null, logged: daysWithEntries(m, start, end) > 0 };
  });
  const lastWeek = fullWeeks[2]!.value;

  if (m.targetPeriod === "WEEK" && m.targetValue !== null) {
    const target = m.targetValue;
    const current = weekValue(m, thisWeek, today);
    // Praise needs real entries: three empty weeks are "under the limit" but earn nothing.
    const last3Met = fullWeeks.every((w) => w.logged && w.value !== null && meetsTarget(w.value, target, m.direction));

    if (last3Met) {
      recs.push({
        ...base,
        id: `area-target-streak-${m.id}`,
        severity: "positive",
        title: `${area.name}: ${m.name.toLowerCase()} target hit 3 weeks running`,
        detail: `Every one of the last three weeks met ${fmt(target, m)}. Consider raising the target a little.`,
      });
    } else if (lastWeek !== null && !meetsTarget(lastWeek, target, m.direction)) {
      recs.push({
        ...base,
        id: `area-target-missed-${m.id}`,
        severity: "warning",
        title: `${area.name}: missed last week's ${m.name.toLowerCase()} target`,
        detail:
          m.direction === "LOWER_BETTER"
            ? `Last week came to ${fmt(lastWeek, m)}, over your limit of ${fmt(target, m)}. Pick one moment in the day to cut back.`
            : `Last week came to ${fmt(lastWeek, m)} of ${fmt(target, m)}. Schedule short sessions early in the week to get ahead of it.`,
      });
    }

    // This week: only additive metrics can be projected from partial data.
    if (current !== null && (m.combine === "SUM" || m.combine === "ANY")) {
      if (m.direction === "LOWER_BETTER" && current > target) {
        recs.push({
          ...base,
          id: `area-target-over-${m.id}`,
          severity: "warning",
          title: `${area.name}: already over this week's ${m.name.toLowerCase()} limit`,
          detail: `${fmt(current, m)} so far against a limit of ${fmt(target, m)}.`,
        });
      } else if (m.direction === "HIGHER_BETTER" && weekday >= 3 && current < target) {
        const projected = m.combine === "ANY" ? current + (7 - weekday) : (current / weekday) * 7;
        if (projected < target) {
          const daysLeft = 8 - weekday;
          recs.push({
            ...base,
            id: `area-target-pace-${m.id}`,
            severity: "info",
            title: `${area.name}: behind pace on ${m.name.toLowerCase()}`,
            detail: `${fmt(current, m)} of ${fmt(target, m)} so far, with ${daysLeft} day${daysLeft === 1 ? "" : "s"} left. That's about ${fmt((target - current) / daysLeft, m)} a day to make it.`,
          });
        }
      }
    }
  }

  // Daily targets: a streak that just broke (same rule as habits).
  if (m.targetPeriod === "DAY" && m.targetValue !== null) {
    const met = (d: Date) => {
      const v = m.daily.get(toDateKey(d));
      return v !== undefined && meetsTarget(v, m.targetValue!, m.direction);
    };
    const yesterday = addDays(today, -1);
    if (!met(today) && !met(yesterday) && [2, 3, 4].every((i) => met(addDays(today, -i)))) {
      recs.push({
        ...base,
        id: `area-streak-broken-${m.id}`,
        severity: "info",
        title: `${area.name}: restart your ${m.name.toLowerCase()} streak`,
        detail: `You'd hit your daily target several days in a row before yesterday. Log today to get it going again.`,
      });
    }
  }

  // Trend: three full weeks in a row going the wrong way, by at least 20% overall.
  const [w1, w2, w3] = fullWeeks.map((w) => w.value);
  if (w1 != null && w2 != null && w3 != null && w1 > 0 && m.type !== "BOOLEAN") {
    const worse = m.direction === "LOWER_BETTER" ? w1 < w2 && w2 < w3 : w1 > w2 && w2 > w3;
    const change = Math.abs(w3 - w1) / w1;
    if (worse && change >= 0.2) {
      recs.push({
        ...base,
        id: `area-trend-${m.id}`,
        severity: "warning",
        title: `${area.name}: ${m.name.toLowerCase()} ${m.direction === "LOWER_BETTER" ? "rising" : "falling"} 3 weeks in a row`,
        detail: `${fmt(w1, m)} → ${fmt(w2, m)} → ${fmt(w3, m)}. Look at what changed in your week and protect a fixed time for it.`,
      });
    }
  }

  return recs;
}

const SEVERITY: Record<Recommendation["severity"], number> = { warning: 0, info: 1, positive: 2 };

export function buildAreaRecommendations(areas: CoachArea[], now: Date = new Date()): Recommendation[] {
  const out: Recommendation[] = [];
  const today = startOfDayUTC(now);

  for (const area of areas) {
    // Stalled: nothing for 7 days after regular activity (4+ days in the 3 weeks before).
    const quiet = area.metrics.every((m) => daysWithEntries(m, addDays(today, -6), today) === 0);
    const activeBefore = Math.max(0, ...area.metrics.map((m) => daysWithEntries(m, addDays(today, -27), addDays(today, -7))));
    if (area.metrics.length > 0 && quiet && activeBefore >= 4) {
      out.push({
        id: `area-stalled-${area.id}`,
        pillar: "area",
        areaId: area.id,
        areaName: area.name,
        color: area.color,
        severity: "warning",
        title: `${area.name} has gone quiet`,
        detail: `Nothing logged for a week, after ${activeBefore} active days in the three weeks before. Even 10 minutes today keeps it alive.`,
      });
      continue; // Target and trend nags add nothing while the area is stalled.
    }

    const recs = area.metrics.flatMap((m) => metricRecs(area, m, now));
    out.push(...recs.sort((a, b) => SEVERITY[a.severity] - SEVERITY[b.severity]).slice(0, MAX_PER_AREA));
  }
  return out;
}
