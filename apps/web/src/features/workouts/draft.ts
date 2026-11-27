// The workout being filled in on the Recovery page, as plain data: start it
// blank or from a library routine, edit sets as text, then turn it into the
// API payload. Kept free of React so it can be unit-tested (D19).

import type { WorkoutType } from "../../api/modules";
import type { Exercise, Measure, RecordKind, Routine, SetInput, WorkoutInput, WorkoutSetting } from "../../api/workouts";

export type DraftSet = { reps: string; weight: string; seconds: string; warmup: boolean };
export type DraftExercise = { uid: string; exerciseKey: string; notes: string; target: string | null; sets: DraftSet[] };
export type WorkoutDraft = {
  date: string;
  type: WorkoutType;
  title: string;
  durationMin: string;
  notes: string;
  setting: WorkoutSetting;
  routineKey: string | null;
  exercises: DraftExercise[];
};

let uidCounter = 0;
const uid = () => `x${++uidCounter}`;

export const blankSet = (): DraftSet => ({ reps: "", weight: "", seconds: "", warmup: false });

export const emptyDraft = (date: string, setting: WorkoutSetting = "GYM"): WorkoutDraft => ({
  date,
  type: "STRENGTH",
  title: "",
  durationMin: "",
  notes: "",
  setting,
  routineKey: null,
  exercises: [],
});

/** "8–10 reps", "5 reps", "30 s". */
export function targetText(item: { reps?: [number, number]; seconds?: number }): string | null {
  if (item.seconds) return `${item.seconds} s`;
  if (item.reps) return item.reps[0] === item.reps[1] ? `${item.reps[0]} reps` : `${item.reps[0]}–${item.reps[1]} reps`;
  return null;
}

export function draftExercise(exerciseKey: string): DraftExercise {
  return { uid: uid(), exerciseKey, notes: "", target: null, sets: [blankSet()] };
}

/**
 * A draft prefilled from a routine: one row per target set, with reps (the
 * bottom of the range) or seconds filled in. Weights stay blank for the user.
 */
export function draftFromRoutine(routine: Routine, date: string): WorkoutDraft {
  return {
    ...emptyDraft(date, routine.setting),
    type: routine.type,
    title: routine.name,
    durationMin: String(routine.estMinutes),
    routineKey: routine.key,
    exercises: routine.items.map((item) => ({
      uid: uid(),
      exerciseKey: item.exerciseKey,
      notes: "",
      target: targetText(item),
      sets: Array.from({ length: item.sets }, () => ({
        ...blankSet(),
        reps: item.reps ? String(item.reps[0]) : "",
        seconds: item.seconds ? String(item.seconds) : "",
      })),
    })),
  };
}

/** Plain number; accepts a comma decimal ("22,5"). Null when blank, NaN when not a number. */
function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : Number.NaN;
}

/** "45" → 45 s, "1:30" → 90 s. Null when blank, NaN when invalid. */
export function parseSeconds(text: string): number | null {
  const t = text.trim();
  if (t === "") return null;
  if (t.includes(":")) {
    const [m, s] = t.split(":").map(Number);
    if (m === undefined || s === undefined || !Number.isInteger(m) || !Number.isInteger(s) || m < 0 || s < 0 || s > 59) return Number.NaN;
    return m * 60 + s;
  }
  const n = parseNumber(t);
  return n === null || Number.isNaN(n) ? n : Math.round(n);
}

const isBlank = (s: DraftSet) => !s.reps.trim() && !s.weight.trim() && !s.seconds.trim();

/** One set's payload, or a message saying what's wrong with it. */
function setPayload(name: string, measure: Measure, s: DraftSet, n: number): SetInput | string {
  const reps = parseNumber(s.reps);
  const weight = parseNumber(s.weight);
  const seconds = parseSeconds(s.seconds);
  if (Number.isNaN(reps) || (reps !== null && (!Number.isInteger(reps) || reps < 1))) return `${name}, set ${n}: reps must be a whole number`;
  if (Number.isNaN(weight) || (weight !== null && weight < 0)) return `${name}, set ${n}: weight must be a number of kg`;
  if (Number.isNaN(seconds) || (seconds !== null && seconds < 1)) return `${name}, set ${n}: time must be seconds or m:ss`;

  const out: SetInput = {};
  if (s.warmup) out.warmup = true;
  if (measure === "time") {
    if (seconds === null) return `${name}, set ${n}: enter a time`;
    out.durationSec = seconds;
  } else {
    if (reps === null) return `${name}, set ${n}: enter reps`;
    out.reps = reps;
    if (measure === "weight_reps" && weight === null) return `${name}, set ${n}: enter a weight`;
  }
  // Bodyweight moves and holds only record weight when some was added.
  if (weight !== null && (measure === "weight_reps" || weight > 0)) out.weightKg = weight;
  return out;
}

/**
 * The API payload, or the first problem to show. Fully blank set rows are
 * skipped, so extra rows from a routine don't block saving.
 */
export function draftToInput(draft: WorkoutDraft, library: Map<string, Exercise>): { ok: true; input: WorkoutInput } | { ok: false; error: string } {
  const title = draft.title.trim();
  if (!title) return { ok: false, error: "Give the workout a title." };
  const minutes = parseNumber(draft.durationMin);
  if (minutes === null || Number.isNaN(minutes) || minutes < 1) return { ok: false, error: "Enter how many minutes it took." };

  const exercises: NonNullable<WorkoutInput["exercises"]> = [];
  for (const entry of draft.exercises) {
    const exercise = library.get(entry.exerciseKey);
    if (!exercise) return { ok: false, error: `Unknown exercise: ${entry.exerciseKey}` };
    const sets: SetInput[] = [];
    let n = 0;
    for (const s of entry.sets) {
      n += 1;
      if (isBlank(s)) continue;
      const result = setPayload(exercise.name, exercise.measure, s, n);
      if (typeof result === "string") return { ok: false, error: result };
      sets.push(result);
    }
    if (sets.length === 0) return { ok: false, error: `${exercise.name}: fill in at least one set, or remove it.` };
    exercises.push({ exerciseKey: entry.exerciseKey, sets, ...(entry.notes.trim() ? { notes: entry.notes.trim() } : {}) });
  }

  const notes = draft.notes.trim();
  return {
    ok: true,
    input: {
      date: draft.date,
      type: draft.type,
      title,
      durationMin: Math.round(minutes),
      setting: draft.setting,
      ...(notes ? { notes } : {}),
      ...(draft.routineKey ? { routineKey: draft.routineKey } : {}),
      ...(exercises.length ? { exercises } : {}),
    },
  };
}

/** Light kit allowed in home workouts. Mirrors HOME_EQUIPMENT in the API's workouts.catalog.ts (D20). */
export const HOME_EQUIPMENT = ["dumbbell", "kettlebell"];
export const homeFriendly = (e: Exercise) => e.equipment.every((k) => HOME_EQUIPMENT.includes(k));

/** Exercises that can be added: everything at the gym; bodyweight, dumbbells or a kettlebell at home. */
export const availableExercises = (library: Exercise[], setting: WorkoutSetting) =>
  setting === "HOME" ? library.filter(homeFriendly) : library;

/** Exercises in the draft that a home workout can't include. */
export const needsKit = (draft: WorkoutDraft, library: Map<string, Exercise>) =>
  draft.exercises.map((e) => library.get(e.exerciseKey)).filter((e): e is Exercise => !!e && !homeFriendly(e));

// ── Display ────────────────────────────────────────────────────────────

const kg = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(n * 10 === Math.round(n * 10) ? 1 : 2)} kg`;

export function formatHold(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** "100 kg × 5", "12 reps", "+10 kg × 8", "45 s". */
export function formatSet(set: { reps: number | null; weightKg: number | null; durationSec: number | null }, measure: Measure): string {
  if (measure === "time") return `${set.durationSec !== null ? formatHold(set.durationSec) : "–"}${set.weightKg ? ` @ +${kg(set.weightKg)}` : ""}`;
  if (measure === "reps") return set.weightKg ? `+${kg(set.weightKg)} × ${set.reps}` : `${set.reps} reps`;
  return `${set.weightKg !== null ? kg(set.weightKg) : "–"} × ${set.reps}`;
}

export const RECORD_LABEL: Record<RecordKind, string> = {
  heaviest: "Heaviest",
  best1RM: "Best est. 1RM",
  bestVolume: "Best volume",
  mostReps: "Most reps",
  longestHold: "Longest hold",
};

/** A record's value as text: "120 kg", "1,820 kg", "15 reps", "1:30". */
export function formatRecordValue(kind: RecordKind, value: number): string {
  if (kind === "mostReps") return `${value} reps`;
  if (kind === "longestHold") return formatHold(value);
  return kind === "bestVolume" ? `${Math.round(value).toLocaleString()} kg` : kg(value);
}

export const MUSCLE_LABEL: Record<string, string> = {
  chest: "Chest",
  back: "Back",
  shoulders: "Shoulders",
  arms: "Arms",
  legs: "Legs",
  glutes: "Glutes",
  core: "Core",
  full_body: "Full body",
};

export const EQUIPMENT_LABEL: Record<string, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbells",
  kettlebell: "Kettlebell",
  machine: "Machine",
  cable: "Cable",
  bench: "Bench",
  rack: "Rack",
  pull_up_bar: "Pull-up bar",
  dip_bars: "Dip bars",
};
