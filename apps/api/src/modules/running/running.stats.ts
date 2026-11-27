import { startOfMonthUTC, startOfWeekUTC } from "../../shared/utils/dates.js";

export type RunLike = {
  date: Date;
  distanceKm: number;
  durationSec: number;
};

/** Pace in seconds per km. */
export function paceSecPerKm(run: Pick<RunLike, "distanceKm" | "durationSec">): number {
  return run.durationSec / run.distanceKm;
}

/**
 * Best time for a target distance, taken from runs at least that long and
 * scaled by average pace (so a 10.2 km run counts toward the 10K record).
 * Returns null when no run is long enough.
 */
export function bestTimeForDistance(runs: RunLike[], targetKm: number): number | null {
  let best: number | null = null;
  for (const run of runs) {
    if (run.distanceKm + 1e-9 < targetKm) continue;
    const projected = paceSecPerKm(run) * targetKm;
    if (best === null || projected < best) best = projected;
  }
  return best === null ? null : Math.round(best);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeRunningStats(runs: RunLike[], now: Date = new Date()) {
  const weekStart = startOfWeekUTC(now);
  const monthStart = startOfMonthUTC(now);

  const thisWeek = runs.filter((r) => r.date >= weekStart);
  const thisMonth = runs.filter((r) => r.date >= monthStart);
  const sum = (list: RunLike[]) => list.reduce((acc, r) => acc + r.distanceKm, 0);

  const totalKm = sum(runs);
  const totalSec = runs.reduce((acc, r) => acc + r.durationSec, 0);

  return {
    weekKm: round1(sum(thisWeek)),
    monthKm: round1(sum(thisMonth)),
    totalKm: round1(totalKm),
    totalRuns: runs.length,
    avgPaceSecPerKm: totalKm > 0 ? Math.round(totalSec / totalKm) : null,
    longestRunKm: runs.length ? round1(Math.max(...runs.map((r) => r.distanceKm))) : 0,
    records: {
      fiveK: bestTimeForDistance(runs, 5),
      tenK: bestTimeForDistance(runs, 10),
    },
  };
}
