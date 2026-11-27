// Pure workout maths (D5, D20): what a set must contain for each kind of
// exercise, per-session summaries, progression and personal records. Nothing
// here is stored; it is all derived from the logged sets on read.

import type { Exercise, Measure } from "./workouts.catalog.js";

export type SetInput = {
  reps?: number | null | undefined;
  weightKg?: number | null | undefined;
  durationSec?: number | null | undefined;
  warmup?: boolean | undefined;
};

export type LoggedSet = { reps: number | null; weightKg: number | null; durationSec: number | null; warmup: boolean };

export type ExerciseSession = { workoutId: string; date: Date; sets: LoggedSet[] };

export type RecordKind = "heaviest" | "best1RM" | "bestVolume" | "mostReps" | "longestHold";

export type SessionSummary = {
  workingSets: number;
  /** Heaviest working set, and the reps done at that weight (most reps wins a tie). */
  topWeightKg: number | null;
  topWeightReps: number | null;
  /** Best estimated one-rep max across working sets (Epley, 1–12 reps only). */
  best1RMKg: number | null;
  /** Sum of weight × reps over working sets. */
  volumeKg: number | null;
  totalReps: number | null;
  bestReps: number | null;
  bestDurationSec: number | null;
};

export type PersonalRecord = {
  kind: RecordKind;
  value: number;
  date: Date;
  workoutId: string;
  /** For weight records, the set behind it. */
  weightKg?: number;
  reps?: number;
};

const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;

/** Which record kinds make sense for an exercise's measure. */
export function recordKinds(measure: Measure, sessions: ExerciseSession[] = []): RecordKind[] {
  if (measure === "weight_reps") return ["heaviest", "best1RM", "bestVolume"];
  if (measure === "time") return ["longestHold"];
  // Bodyweight reps: added weight only counts once someone has used it.
  const weighted = sessions.some((s) => s.sets.some((set) => !set.warmup && (set.weightKg ?? 0) > 0));
  return weighted ? ["mostReps", "heaviest"] : ["mostReps"];
}

/**
 * Checks a logged set has what the exercise measures, returning a message for
 * the first problem or null. Weight × reps needs both; reps needs reps (weight
 * optional, as added load); a timed hold needs a duration and no reps.
 */
export function checkSet(exercise: Exercise, set: SetInput): string | null {
  const has = (v: number | null | undefined) => v !== undefined && v !== null;
  switch (exercise.measure) {
    case "weight_reps":
      if (!has(set.reps) || !has(set.weightKg)) return `${exercise.name}: each set needs reps and a weight`;
      if (has(set.durationSec)) return `${exercise.name} is logged by weight and reps, not time`;
      return null;
    case "reps":
      if (!has(set.reps)) return `${exercise.name}: each set needs reps`;
      if (has(set.durationSec)) return `${exercise.name} is logged by reps, not time`;
      return null;
    case "time":
      if (!has(set.durationSec)) return `${exercise.name}: each set needs a time`;
      if (has(set.reps)) return `${exercise.name} is a timed hold, so log seconds, not reps`;
      return null;
  }
}

/** Epley estimate of a one-rep max. Null outside 1–12 reps, where it stops being useful. */
export function estimate1RM(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null || weightKg <= 0 || reps < 1 || reps > 12) return null;
  if (reps === 1) return round(weightKg);
  return round(weightKg * (1 + reps / 30));
}

const maxOf = (values: (number | null)[]): number | null => {
  const nums = values.filter((v): v is number => v !== null);
  return nums.length ? Math.max(...nums) : null;
};

/** Summarises one exercise's sets from one workout. Warm-up sets are left out. */
export function summariseSession(sets: LoggedSet[]): SessionSummary {
  const working = sets.filter((s) => !s.warmup);
  const weighted = working.filter((s) => s.weightKg !== null && s.weightKg > 0);
  let top: LoggedSet | null = null;
  for (const s of weighted) {
    if (!top || s.weightKg! > top.weightKg! || (s.weightKg === top.weightKg && (s.reps ?? 0) > (top.reps ?? 0))) top = s;
  }
  const withReps = working.filter((s) => s.reps !== null);
  const volumeSets = weighted.filter((s) => s.reps !== null);
  return {
    workingSets: working.length,
    topWeightKg: top?.weightKg ?? null,
    topWeightReps: top?.reps ?? null,
    best1RMKg: maxOf(working.map((s) => estimate1RM(s.weightKg, s.reps))),
    volumeKg: volumeSets.length ? round(volumeSets.reduce((sum, s) => sum + s.weightKg! * s.reps!, 0)) : null,
    totalReps: withReps.length ? withReps.reduce((sum, s) => sum + s.reps!, 0) : null,
    bestReps: maxOf(withReps.map((s) => s.reps)),
    bestDurationSec: maxOf(working.map((s) => s.durationSec)),
  };
}

const valueFor = (kind: RecordKind, s: SessionSummary): number | null =>
  ({
    heaviest: s.topWeightKg,
    best1RM: s.best1RMKg,
    bestVolume: s.volumeKg,
    mostReps: s.bestReps,
    longestHold: s.bestDurationSec,
  })[kind];

/** Oldest first; sessions on the same day keep the order they were given in. */
const chronological = (sessions: ExerciseSession[]) =>
  sessions.map((s, i) => ({ s, i })).sort((a, b) => a.s.date.getTime() - b.s.date.getTime() || a.i - b.i).map(({ s }) => s);

/**
 * One exercise's history and records. A record belongs to the first session
 * that reached it; matching it later doesn't take it over. `prs` maps each
 * workout to the records it set at the time, which needs a previous session to
 * beat, so a first-ever session sets none.
 */
export function exerciseProgress(sessions: ExerciseSession[], measure: Measure) {
  const ordered = chronological(sessions);
  const kinds = recordKinds(measure, ordered);
  const history = ordered.map((s) => ({ workoutId: s.workoutId, date: s.date, ...summariseSession(s.sets) }));

  const best = new Map<RecordKind, PersonalRecord>();
  const prs = new Map<string, RecordKind[]>();
  history.forEach((h, i) => {
    for (const kind of kinds) {
      const value = valueFor(kind, h);
      if (value === null) continue;
      const current = best.get(kind);
      if (current && value <= current.value) continue;
      if (current) prs.set(h.workoutId, [...(prs.get(h.workoutId) ?? []), kind]);
      const record: PersonalRecord = { kind, value, date: h.date, workoutId: h.workoutId };
      if (kind === "heaviest" && h.topWeightReps !== null) Object.assign(record, { weightKg: value, reps: h.topWeightReps });
      if (kind === "best1RM") {
        const set = ordered[i]!.sets.find((s) => !s.warmup && estimate1RM(s.weightKg, s.reps) === value);
        if (set) Object.assign(record, { weightKg: set.weightKg, reps: set.reps });
      }
      best.set(kind, record);
    }
  });

  return { history, records: kinds.map((k) => best.get(k)).filter((r): r is PersonalRecord => !!r), prs };
}
