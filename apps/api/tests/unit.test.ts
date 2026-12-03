import { describe, expect, it } from "vitest";
import { startOfWeekUTC, toDateKey } from "../src/shared/utils/dates.js";
import { bestTimeForDistance, computeRunningStats, paceSecPerKm } from "../src/modules/running/running.stats.js";
import { computeFootballStats } from "../src/modules/football/football.stats.js";
import { computeStreaks } from "../src/modules/habits/habits.streaks.js";
import { buildDailyRows, computeCorrelations, pearson } from "../src/modules/analytics/analytics.calc.js";
import { buildRecommendations, type CoachContext } from "../src/modules/coach/coach.rules.js";
import * as areaStats from "../src/modules/areas/areas.stats.js";
import { buildAreaRecommendations, type CoachArea, type CoachMetric } from "../src/modules/coach/coach.areaRules.js";
import { areaCorrelations } from "../src/modules/analytics/analytics.calc.js";
import { AREA_COLORS, AREA_ICONS, AREA_TEMPLATES, findTemplate } from "../src/modules/areas/areas.catalog.js";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);

describe("dates", () => {
  it("weeks start on Monday (UTC)", () => {
    expect(toDateKey(startOfWeekUTC(day("2026-11-26")))).toBe("2026-11-23"); // Thu → Mon
    expect(toDateKey(startOfWeekUTC(day("2026-11-29")))).toBe("2026-11-23"); // Sun → Mon
    expect(toDateKey(startOfWeekUTC(day("2026-11-23")))).toBe("2026-11-23");
  });
});

describe("running stats", () => {
  const runs = [
    { date: day("2026-11-24"), distanceKm: 5, durationSec: 1500 }, // 5:00/km
    { date: day("2026-11-20"), distanceKm: 10.5, durationSec: 3150 }, // 5:00/km
    { date: day("2026-11-02"), distanceKm: 3, durationSec: 840 }, // too short for 5K
  ];

  it("computes pace", () => {
    expect(paceSecPerKm({ distanceKm: 4, durationSec: 1200 })).toBe(300);
  });

  it("projects records only from runs long enough", () => {
    expect(bestTimeForDistance(runs, 5)).toBe(1500);
    expect(bestTimeForDistance(runs, 10)).toBe(3000);
    expect(bestTimeForDistance(runs.slice(2), 5)).toBeNull();
  });

  it("totals week and month mileage", () => {
    const stats = computeRunningStats(runs, day("2026-11-26"));
    expect(stats.weekKm).toBe(5);
    expect(stats.monthKm).toBe(18.5);
    expect(stats.totalRuns).toBe(3);
    expect(stats.longestRunKm).toBe(10.5);
  });
});

describe("football stats", () => {
  it("computes per-90 contributions from matches only", () => {
    const base = { goals: 0, assists: 0, chances: 0, tackles: 0, rating: null };
    const stats = computeFootballStats(
      [
        { ...base, date: day("2026-11-24"), type: "MATCH", minutes: 90, goals: 1, assists: 1, rating: 8 },
        { ...base, date: day("2026-11-25"), type: "TRAINING", minutes: 60, goals: 3, rating: 6 },
      ],
      day("2026-11-26"),
    );
    expect(stats.matches).toBe(1);
    expect(stats.goals).toBe(4);
    expect(stats.contributionsPer90).toBe(2);
    expect(stats.avgRating).toBe(7);
    expect(stats.sessionsThisWeek).toBe(2);
  });
});

describe("habit streaks", () => {
  const today = day("2026-11-26");

  it("counts consecutive days ending today", () => {
    expect(computeStreaks([day("2026-11-24"), day("2026-11-25"), day("2026-11-26")], today).current).toBe(3);
  });

  it("keeps yesterday's streak alive if today isn't logged yet", () => {
    expect(computeStreaks([day("2026-11-24"), day("2026-11-25")], today).current).toBe(2);
  });

  it("resets after a missed day and tracks the longest run", () => {
    const s = computeStreaks(
      [day("2026-11-10"), day("2026-11-11"), day("2026-11-12"), day("2026-11-13"), day("2026-11-23")],
      today,
    );
    expect(s.current).toBe(0);
    expect(s.longest).toBe(4);
  });
});

describe("analytics", () => {
  it("pearson handles perfect, inverse and undefined correlations", () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
  });

  it("builds daily rows and requires enough samples", () => {
    const from = day("2026-11-01");
    const wellness = [6, 7, 8, 6.5, 9, 7.5].map((h, i) => ({ date: day(`2026-11-0${i + 2}`), sleepHours: h, mood: null }));
    const football = [5, 6, 7, 5.5, 8, 6.5].map((r, i) => ({ date: day(`2026-11-0${i + 2}`), rating: r, minutes: 90 }));
    const rows = buildDailyRows({ wellness, runs: [], football, coding: [], habitLogs: [] }, from, 10);
    expect(rows).toHaveLength(10);

    const sleepFootball = computeCorrelations(rows).find((c) => c.id === "sleep-football");
    expect(sleepFootball?.n).toBe(6);
    expect(sleepFootball?.r).toBeCloseTo(1, 1);
    expect(sleepFootball?.strength).toBe("strong");

    const tooFew = computeCorrelations(rows.slice(0, 4)).find((c) => c.id === "sleep-football");
    expect(tooFew?.enoughData).toBe(false);
    expect(tooFew?.r).toBeNull();
  });
});

describe("coach rules", () => {
  const week = (runKm: number, codingHours = 2) => ({
    weekStart: "2026-11-01",
    runKm,
    footballSessions: 0,
    codingHours,
    avgSleep: null,
    habitCheckIns: 0,
  });
  const base: CoachContext = {
    weeks: [week(10), week(10), week(10)],
    correlations: [],
    weekday: 2,
    avgSleepLast7: 7.5,
    recentRatings: [],
    habits: [],
    openGoals: 0,
    totalEntries: 20,
  };
  const ids = (ctx: CoachContext) => buildRecommendations(ctx).map((r) => r.id);

  it("onboards when there is no data", () => {
    expect(ids({ ...base, totalEntries: 0 })).toEqual(["get-started"]);
  });

  it("warns about mileage jumps over 30%", () => {
    expect(ids({ ...base, weeks: [week(10), week(14), week(0)] })).toContain("mileage-jump");
    expect(ids({ ...base, weeks: [week(10), week(12), week(0)] })).not.toContain("mileage-jump");
  });

  it("flags short sleep and sorts warnings first", () => {
    const recs = buildRecommendations({ ...base, avgSleepLast7: 6.2, weeks: [week(10), week(10), week(0, 0)], weekday: 4 });
    expect(recs[0]?.id).toBe("low-sleep");
    expect(recs.map((r) => r.id)).toContain("no-coding");
  });

  it("spots a falling football rating trend", () => {
    expect(ids({ ...base, recentRatings: [8, 8, 8, 7, 7, 7] })).toContain("rating-dip");
  });

  it("nudges broken streaks and celebrates long ones", () => {
    const result = ids({
      ...base,
      habits: [
        { name: "Quran", streak: 0, longestStreak: 5, thisWeek: 1, targetPerWeek: 3 },
        { name: "Reading", streak: 9, longestStreak: 9, thisWeek: 2, targetPerWeek: 2 },
      ],
    });
    expect(result).toContain("habit-restart-Quran");
    expect(result).toContain("habit-streak-Reading");
  });
});

describe("area metric stats", () => {
  const { combineDay, combinePeriod, computeMetricStats, streak, dailyValues } = areaStats;
  const at = (key: string, value: number, minute = 0) => ({ date: day(key), value, createdAt: new Date(`${key}T08:${String(minute).padStart(2, "0")}:00.000Z`) });
  const metric = (over: Partial<areaStats.MetricLike> = {}): areaStats.MetricLike => ({
    type: "DURATION",
    combine: "SUM",
    direction: "HIGHER_BETTER",
    targetValue: null,
    targetPeriod: null,
    ...over,
  });

  it("combines several entries a day by the metric rule", () => {
    expect(combineDay([20, 15], "SUM")).toBe(35);
    expect(combineDay([6, 8], "AVERAGE")).toBe(7);
    expect(combineDay([80.4, 80.1], "LATEST")).toBe(80.1);
    expect(combineDay([0, 1], "ANY")).toBe(1);
    expect(combineDay([], "SUM")).toBeNull();
    expect(combinePeriod([1, 0, 1, 1], "ANY")).toBe(3); // yes/no counts days done
  });

  it("uses entry order for LATEST, not array order", () => {
    const daily = dailyValues([at("2026-11-26", 80.1, 30), at("2026-11-26", 80.4, 5)], "LATEST");
    expect(daily.get("2026-11-26")).toBe(80.1);
  });

  it("computes today, week, weekly target and series", () => {
    const now = day("2026-11-26"); // Thursday; week started Mon 23rd
    const entries = [at("2026-11-26", 20), at("2026-11-26", 15, 1), at("2026-11-24", 30), at("2026-11-20", 60)];
    const s = computeMetricStats(metric({ targetValue: 120, targetPeriod: "WEEK" }), entries, now, 2);
    expect(s.today).toBe(35);
    expect(s.week).toBe(65);
    expect(s.targetProgress).toEqual({ value: 65, target: 120, period: "WEEK", met: false });
    expect(s.weeks).toEqual([
      { weekStart: "2026-11-16", value: 60 },
      { weekStart: "2026-11-23", value: 65 },
    ]);
  });

  it("respects lower-is-better targets", () => {
    const now = day("2026-11-26");
    const s = computeMetricStats(metric({ type: "NUMBER", direction: "LOWER_BETTER", targetValue: 30, targetPeriod: "DAY" }), [at("2026-11-26", 12)], now);
    expect(s.targetProgress?.met).toBe(true);
  });

  it("counts streaks of daily-target days, allowing today to be pending", () => {
    const m = metric({ targetValue: 20, targetPeriod: "DAY" });
    const daily = dailyValues([at("2026-11-23", 25), at("2026-11-24", 20), at("2026-11-25", 30)], "SUM");
    expect(streak(daily, m, day("2026-11-26"))).toBe(3); // today not logged yet
    const missed = dailyValues([at("2026-11-24", 25), at("2026-11-25", 5)], "SUM");
    expect(streak(missed, m, day("2026-11-26"))).toBe(0);
  });
});

describe("generic coach rules for custom areas", () => {
  const now = new Date("2026-11-26T12:00:00.000Z"); // Thursday; last week is 16–22 Nov
  const metric = (over: Partial<CoachMetric> = {}, days: Record<string, number> = {}): CoachMetric => ({
    id: "m1",
    name: "Practice",
    unit: null,
    type: "DURATION",
    combine: "SUM",
    direction: "HIGHER_BETTER",
    targetValue: 150,
    targetPeriod: "WEEK",
    createdAt: day("2026-10-01"),
    daily: new Map(Object.entries(days)),
    ...over,
  });
  const area = (...metrics: CoachMetric[]): CoachArea => ({ id: "a1", name: "Spanish", color: "#0d9488", metrics });
  const ids = (a: CoachArea) => buildAreaRecommendations([a], now).map((r) => r.id.replace(/-(m1|a1)$/, ""));

  it("flags a missed weekly target last week, tagged with the area", () => {
    const recs = buildAreaRecommendations([area(metric({}, { "2026-11-18": 40, "2026-11-20": 30, "2026-11-24": 60, "2026-11-25": 40 }))], now);
    const missed = recs.find((r) => r.id === "area-target-missed-m1");
    expect(missed).toMatchObject({ pillar: "area", areaId: "a1", areaName: "Spanish", severity: "warning" });
    expect(missed?.detail).toContain("70 min of 150 min");
  });

  it("warns when this week is behind pace, and praises three weeks on target", () => {
    expect(ids(area(metric({}, { "2026-11-18": 160, "2026-11-23": 10 })))).toContain("area-target-pace");
    const onTarget = { "2026-11-03": 150, "2026-11-10": 160, "2026-11-17": 155, "2026-11-23": 100, "2026-11-24": 60 };
    expect(ids(area(metric({}, onTarget)))).toEqual(["area-target-streak"]);
  });

  it("ignores weeks before the metric existed, unless entries were back-logged", () => {
    expect(ids(area(metric({ createdAt: day("2026-11-24") }, { "2026-11-24": 100 })))).toEqual([]);
    expect(ids(area(metric({ createdAt: day("2026-11-24") }, { "2026-11-20": 20, "2026-11-24": 100 })))).toContain("area-target-missed");
  });

  it("handles less-is-better limits", () => {
    const screen = metric({ name: "Screen time", direction: "LOWER_BETTER", targetValue: 600 }, { "2026-11-17": 700, "2026-11-23": 650 });
    expect(ids(area(screen))).toEqual(expect.arrayContaining(["area-target-missed", "area-target-over"]));
    // A quiet week is under the limit, not a miss.
    expect(ids(area(metric({ direction: "LOWER_BETTER", targetValue: 600 }, { "2026-11-24": 100 })))).toEqual([]);
  });

  it("spots a 3-week slide and a broken daily streak", () => {
    const sliding = metric({ targetValue: null, targetPeriod: null }, { "2026-11-03": 200, "2026-11-10": 150, "2026-11-17": 90, "2026-11-25": 10 });
    expect(ids(area(sliding))).toEqual(["area-trend"]);
    const daily = metric({ targetValue: 20, targetPeriod: "DAY" }, { "2026-11-22": 25, "2026-11-23": 30, "2026-11-24": 20 });
    expect(ids(area(daily))).toContain("area-streak-broken");
  });

  it("calls out a stalled area once instead of nagging per metric", () => {
    const busy = { "2026-11-02": 30, "2026-11-04": 30, "2026-11-06": 30, "2026-11-10": 30, "2026-11-12": 30 };
    expect(ids(area(metric({}, busy), metric({ id: "m2", name: "Words" }, busy)))).toEqual(["area-stalled"]);
  });

  it("caps recommendations per area", () => {
    const many = [1, 2, 3, 4, 5].map((i) => metric({ id: `m${i}` }, { "2026-11-18": 10 }));
    expect(buildAreaRecommendations([area(...many)], now)).toHaveLength(3);
  });
});

describe("area correlations", () => {
  it("pairs sleep with a custom metric, reading missing days as 0 for sums", () => {
    const rows = buildDailyRows(
      {
        wellness: [6, 7, 8, 6, 8, 7].map((h, i) => ({ date: day(`2026-11-0${i + 1}`), sleepHours: h, mood: null })),
        runs: [],
        football: [],
        coding: [],
        habitLogs: [],
      },
      day("2026-11-01"),
      6,
    );
    const daily = new Map([["2026-11-02", 30], ["2026-11-03", 60], ["2026-11-05", 60], ["2026-11-06", 30]]);
    const [sleep, mood] = areaCorrelations(rows, [{ areaId: "a1", areaName: "Spanish", metricId: "m1", metricName: "Practice", missingIsZero: true, daily }]);
    expect(sleep).toMatchObject({ id: "area-m1-sleepHours", label: "Sleep vs Spanish: practice", n: 6, areaId: "a1", enoughData: true });
    expect(sleep!.r).toBeGreaterThan(0.5);
    expect(mood).toMatchObject({ n: 0, enoughData: false });
    expect(areaCorrelations(rows, [], new Set())).toEqual([]);
  });

  it("drops built-in pairs that involve a hidden area", () => {
    const ids = computeCorrelations([], new Set(["football"])).map((c) => c.id);
    expect(ids).not.toContain("sleep-football");
    expect(ids).toContain("sleep-mood");
  });
});

describe("area templates", () => {
  it("are well formed: known icon and colour, unique metric names, targets with a value", () => {
    for (const t of AREA_TEMPLATES) {
      expect(AREA_ICONS).toContain(t.icon);
      expect(AREA_COLORS).toContain(t.color);
      const names = t.metrics.map((m) => m.name);
      expect(new Set(names).size, t.key).toBe(names.length);
      for (const m of t.metrics) if (m.targetPeriod) expect(m.targetValue, `${t.key}/${m.name}`).toBeGreaterThan(0);
    }
  });

  it("Nutrition owns calories (D24)", () => {
    expect(findTemplate("nutrition")!.metrics.map((m) => m.name)).toContain("Calories");
  });

  it("Study & certifications is formal study only, not coding practice or job hunting", () => {
    const study = findTemplate("career")!;
    expect(study.name).toBe("Study & certifications");
    expect(study.metrics.map((m) => m.name)).toEqual(["Study time", "Modules finished", "Practice-test score", "Certificates earned"]);
  });

  it("Leisure & balance counts screen time as lower-is-better against a daily cap", () => {
    const screen = findTemplate("leisure")!.metrics.find((m) => m.name === "Screen time")!;
    expect(screen).toMatchObject({ direction: "LOWER_BETTER", targetValue: 120, targetPeriod: "DAY" });
    expect(areaStats.meetsTarget(90, 120, "LOWER_BETTER")).toBe(true);
    expect(areaStats.meetsTarget(150, 120, "LOWER_BETTER")).toBe(false);
  });
});
