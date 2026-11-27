import { addDays, startOfWeekUTC, toDateKey } from "../../shared/utils/dates.js";

export const MIN_SAMPLES = 5;

/** Pearson correlation coefficient, or null when undefined (n<2 or zero variance). */
export function pearson(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const mx = xs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const my = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i]! - mx;
    const b = ys[i]! - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  if (dx === 0 || dy === 0) return null;
  return num / Math.sqrt(dx * dy);
}

export function describeStrength(r: number): "strong" | "moderate" | "weak" {
  const a = Math.abs(r);
  if (a >= 0.6) return "strong";
  if (a >= 0.3) return "moderate";
  return "weak";
}

/** One row per calendar day; null means "nothing logged for that metric". */
export type DailyRow = {
  date: string;
  sleepHours: number | null;
  mood: number | null;
  runKm: number;
  runKmPrev7: number; // training load: km run in the 7 days before this day
  footballRating: number | null;
  footballMinutes: number;
  codingHours: number;
  habitsDone: number;
};

export type RawData = {
  wellness: { date: Date; sleepHours: number | null; mood: number | null }[];
  runs: { date: Date; distanceKm: number }[];
  football: { date: Date; rating: number | null; minutes: number }[];
  coding: { date: Date; hours: number }[];
  habitLogs: { date: Date }[];
};

export function buildDailyRows(data: RawData, from: Date, days: number): DailyRow[] {
  const runKmByDay = new Map<string, number>();
  for (const r of data.runs) {
    const k = toDateKey(r.date);
    runKmByDay.set(k, (runKmByDay.get(k) ?? 0) + r.distanceKm);
  }

  const rows: DailyRow[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    const key = toDateKey(day);
    const sameDay = <T extends { date: Date }>(list: T[]) => list.filter((x) => toDateKey(x.date) === key);

    const w = sameDay(data.wellness)[0];
    const fb = sameDay(data.football);
    const rated = fb.filter((s) => s.rating !== null);

    let prev7 = 0;
    for (let j = 1; j <= 7; j++) prev7 += runKmByDay.get(toDateKey(addDays(day, -j))) ?? 0;

    rows.push({
      date: key,
      sleepHours: w?.sleepHours ?? null,
      mood: w?.mood ?? null,
      runKm: runKmByDay.get(key) ?? 0,
      runKmPrev7: Math.round(prev7 * 10) / 10,
      footballRating: rated.length ? rated.reduce((a, s) => a + (s.rating ?? 0), 0) / rated.length : null,
      footballMinutes: fb.reduce((a, s) => a + s.minutes, 0),
      codingHours: sameDay(data.coding).reduce((a, c) => a + c.hours, 0),
      habitsDone: sameDay(data.habitLogs).length,
    });
  }
  return rows;
}

type Metric = keyof Omit<DailyRow, "date">;

type PairSpec = {
  id: string;
  x: Metric;
  y: Metric;
  label: string;
  /** Built-in areas the pair draws on; hiding any of them drops the pair (D14). */
  pillars: string[];
  /** Only use days where this condition holds (e.g. a football session happened). */
  include: (row: DailyRow) => boolean;
};

export const CORRELATION_PAIRS: PairSpec[] = [
  {
    id: "sleep-football",
    x: "sleepHours",
    y: "footballRating",
    label: "Sleep vs football rating",
    pillars: ["recovery", "football"],
    include: (r) => r.sleepHours !== null && r.footballRating !== null,
  },
  {
    id: "load-football",
    x: "runKmPrev7",
    y: "footballRating",
    label: "Running load (prior 7 days) vs football rating",
    pillars: ["running", "football"],
    include: (r) => r.footballRating !== null,
  },
  {
    id: "sleep-coding",
    x: "sleepHours",
    y: "codingHours",
    label: "Sleep vs coding hours",
    pillars: ["recovery", "coding"],
    include: (r) => r.sleepHours !== null,
  },
  {
    id: "habits-mood",
    x: "habitsDone",
    y: "mood",
    label: "Habits completed vs mood",
    pillars: ["habits", "recovery"],
    include: (r) => r.mood !== null,
  },
  {
    id: "sleep-mood",
    x: "sleepHours",
    y: "mood",
    label: "Sleep vs mood",
    pillars: ["recovery"],
    include: (r) => r.sleepHours !== null && r.mood !== null,
  },
];

export type Correlation = {
  id: string;
  label: string;
  n: number;
  r: number | null;
  strength: "strong" | "moderate" | "weak" | null;
  enoughData: boolean;
  /** Set when the pair involves a custom area's metric. */
  areaId?: string;
};

function correlation(id: string, label: string, xs: number[], ys: number[]): Correlation {
  const enoughData = xs.length >= MIN_SAMPLES;
  const r = enoughData ? pearson(xs, ys) : null;
  return {
    id,
    label,
    n: xs.length,
    r: r === null ? null : Math.round(r * 100) / 100,
    strength: r === null ? null : describeStrength(r),
    enoughData,
  };
}

export function computeCorrelations(rows: DailyRow[], hiddenPillars: Set<string> = new Set()): Correlation[] {
  return CORRELATION_PAIRS.filter((pair) => !pair.pillars.some((p) => hiddenPillars.has(p))).map((pair) => {
    const used = rows.filter(pair.include);
    return correlation(pair.id, pair.label, used.map((r) => r[pair.x] as number), used.map((r) => r[pair.y] as number));
  });
}

/** A custom metric's daily values, ready to correlate (spec 4.7, Insights). */
export type AreaMetricSeries = {
  areaId: string;
  areaName: string;
  metricId: string;
  metricName: string;
  /** SUM and yes/no metrics read a day without entries as 0; others skip it. */
  missingIsZero: boolean;
  daily: Map<string, number>;
};

/** Sleep and mood against each custom metric, e.g. "Sleep vs Spanish: minutes practised". */
export function areaCorrelations(rows: DailyRow[], series: AreaMetricSeries[], hiddenPillars: Set<string> = new Set()): Correlation[] {
  const out: Correlation[] = [];
  const against = [
    { key: "sleepHours" as const, name: "Sleep", pillar: "recovery" },
    { key: "mood" as const, name: "Mood", pillar: "recovery" },
  ].filter((a) => !hiddenPillars.has(a.pillar));
  for (const s of series) {
    for (const a of against) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const x = row[a.key];
        const y = s.daily.get(row.date) ?? (s.missingIsZero ? 0 : undefined);
        if (x === null || y === undefined) continue;
        xs.push(x);
        ys.push(y);
      }
      out.push({
        ...correlation(`area-${s.metricId}-${a.key}`, `${a.name} vs ${s.areaName}: ${s.metricName.toLowerCase()}`, xs, ys),
        areaId: s.areaId,
      });
    }
  }
  return out;
}

export type WeekPoint = {
  weekStart: string;
  runKm: number;
  footballSessions: number;
  codingHours: number;
  avgSleep: number | null;
  habitCheckIns: number;
};

/** Weekly totals for the last `weeks` weeks (oldest first), from daily rows. */
export function weeklySeries(rows: DailyRow[], footballSessionDates: Date[], weeks: number, now: Date = new Date()): WeekPoint[] {
  const thisWeek = startOfWeekUTC(now);
  const out: WeekPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisWeek, -7 * i);
    const end = addDays(start, 7);
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);
    const inWeek = rows.filter((r) => r.date >= startKey && r.date < endKey);
    const sleeps = inWeek.map((r) => r.sleepHours).filter((v): v is number => v !== null);
    const r1 = (n: number) => Math.round(n * 10) / 10;
    out.push({
      weekStart: startKey,
      runKm: r1(inWeek.reduce((a, r) => a + r.runKm, 0)),
      footballSessions: footballSessionDates.filter((d) => d >= start && d < end).length,
      codingHours: r1(inWeek.reduce((a, r) => a + r.codingHours, 0)),
      avgSleep: sleeps.length ? r1(sleeps.reduce((a, b) => a + b, 0) / sleeps.length) : null,
      habitCheckIns: inWeek.reduce((a, r) => a + r.habitsDone, 0),
    });
  }
  return out;
}
