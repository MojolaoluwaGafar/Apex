// Pure statistics for custom-area metrics (spec 4.2–4.4). Several entries per
// day are combined by the metric's `combine` rule; nothing here is stored (D5).

import type { Combine, MetricDirection, MetricType, TargetPeriod } from "@prisma/client";
import { addDays, startOfDayUTC, startOfWeekUTC, toDateKey } from "../../shared/utils/dates.js";

export type MetricLike = {
  type: MetricType;
  combine: Combine;
  direction: MetricDirection;
  targetValue: number | null;
  targetPeriod: TargetPeriod | null;
};

export type EntryLike = { date: Date; value: number; createdAt: Date };

const round = (n: number) => Math.round(n * 100) / 100;

/** Combines one day's values (already ordered by createdAt). */
export function combineDay(values: number[], combine: Combine): number | null {
  if (values.length === 0) return null;
  switch (combine) {
    case "SUM":
      return round(values.reduce((a, b) => a + b, 0));
    case "AVERAGE":
      return round(values.reduce((a, b) => a + b, 0) / values.length);
    case "LATEST":
      return values[values.length - 1]!;
    case "ANY":
      return values.some((v) => v > 0) ? 1 : 0;
  }
}

/** Combines daily values into a period value (week). */
export function combinePeriod(daily: number[], combine: Combine): number | null {
  if (daily.length === 0) return null;
  switch (combine) {
    case "SUM":
      return round(daily.reduce((a, b) => a + b, 0));
    case "AVERAGE":
      return round(daily.reduce((a, b) => a + b, 0) / daily.length);
    case "LATEST":
      return daily[daily.length - 1]!;
    case "ANY":
      // Yes/no metrics count the days done.
      return daily.filter((v) => v > 0).length;
  }
}

/** Map of "YYYY-MM-DD" → combined daily value. */
export function dailyValues(entries: EntryLike[], combine: Combine): Map<string, number> {
  const byDay = new Map<string, number[]>();
  const sorted = [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const e of sorted) {
    const key = toDateKey(e.date);
    const list = byDay.get(key) ?? [];
    list.push(e.value);
    byDay.set(key, list);
  }
  const out = new Map<string, number>();
  for (const [key, values] of byDay) {
    const v = combineDay(values, combine);
    if (v !== null) out.set(key, v);
  }
  return out;
}

/** Value of the days in [from, to] (inclusive), combined for the period. */
function periodValue(daily: Map<string, number>, from: Date, to: Date, combine: Combine): number | null {
  const values: number[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const v = daily.get(toDateKey(d));
    if (v !== undefined) values.push(v);
  }
  return combinePeriod(values, combine);
}

export function meetsTarget(value: number | null, target: number, direction: MetricDirection): boolean {
  if (value === null) return false;
  return direction === "LOWER_BETTER" ? value <= target : value >= target;
}

/**
 * Consecutive days (ending today, or yesterday if today isn't done yet) on which
 * the metric "counted": the daily target was met if there is one, otherwise any
 * entry was logged (for yes/no, a "yes").
 */
export function streak(daily: Map<string, number>, metric: MetricLike, today: Date): number {
  const counts = (key: string) => {
    const v = daily.get(key);
    if (v === undefined) return false;
    if (metric.targetPeriod === "DAY" && metric.targetValue !== null) return meetsTarget(v, metric.targetValue, metric.direction);
    return metric.type === "BOOLEAN" ? v > 0 : true;
  };
  let day = startOfDayUTC(today);
  if (!counts(toDateKey(day))) day = addDays(day, -1);
  let n = 0;
  while (counts(toDateKey(day))) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export type MetricStats = {
  today: number | null;
  week: number | null;
  /** The value compared with the target: today's for daily targets, this week's for weekly. */
  targetProgress: { value: number | null; target: number; period: TargetPeriod; met: boolean } | null;
  streak: number;
  /** Oldest first; the last item is the current (partial) week. */
  weeks: { weekStart: string; value: number | null }[];
  totalEntries: number;
};

export function computeMetricStats(metric: MetricLike, entries: EntryLike[], now: Date = new Date(), weeks = 12): MetricStats {
  const daily = dailyValues(entries, metric.combine);
  const today = startOfDayUTC(now);
  const weekStart = startOfWeekUTC(now);

  const todayValue = daily.get(toDateKey(today)) ?? null;
  const weekValue = periodValue(daily, weekStart, today, metric.combine);

  let targetProgress: MetricStats["targetProgress"] = null;
  if (metric.targetValue !== null && metric.targetPeriod) {
    const value = metric.targetPeriod === "DAY" ? todayValue : weekValue;
    targetProgress = {
      value,
      target: metric.targetValue,
      period: metric.targetPeriod,
      met: meetsTarget(value, metric.targetValue, metric.direction),
    };
  }

  const series: MetricStats["weeks"] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(weekStart, -7 * i);
    const end = i === 0 ? today : addDays(start, 6);
    series.push({ weekStart: toDateKey(start), value: periodValue(daily, start, end, metric.combine) });
  }

  return {
    today: todayValue,
    week: weekValue,
    targetProgress,
    streak: streak(daily, metric, now),
    weeks: series,
    totalEntries: entries.length,
  };
}
