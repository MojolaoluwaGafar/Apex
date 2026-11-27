// Workouts (D20): checks that need the exercise library, writes a workout's
// exercises and sets, and derives progress and records on read (D5).

import type { Prisma, WorkoutSetting } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { checkSet, exerciseProgress, summariseSession, type ExerciseSession, type RecordKind } from "./workouts.calc.js";
import { getExercise, getRoutine, homeFriendly, HOME_EQUIPMENT, type Exercise } from "./workouts.catalog.js";
import type { WorkoutExerciseInput } from "./recovery.validation.js";

const EQUIPMENT_LABEL: Record<string, string> = { pull_up_bar: "pull-up bar", dip_bars: "dip bars" };

function exerciseOrThrow(key: string): Exercise {
  const exercise = getExercise(key);
  if (!exercise) throw createApiError(400, `Unknown exercise: ${key}`);
  return exercise;
}

/** Throws a 400 for an unknown routine or exercise, a set that doesn't fit its exercise, or gym kit in a home workout. */
export function checkWorkoutContent(options: {
  setting: WorkoutSetting | null | undefined;
  routineKey?: string | null | undefined;
  /** New exercises with their sets (fully checked). */
  exercises?: WorkoutExerciseInput[] | undefined;
  /** Exercise keys already stored, when only the setting changes. */
  storedKeys?: string[];
}) {
  if (options.routineKey && !getRoutine(options.routineKey)) throw createApiError(400, `Unknown routine: ${options.routineKey}`);

  for (const entry of options.exercises ?? []) {
    const exercise = exerciseOrThrow(entry.exerciseKey);
    for (const set of entry.sets) {
      const problem = checkSet(exercise, set);
      if (problem) throw createApiError(400, problem);
    }
  }

  if (options.setting === "HOME") {
    const keys = options.exercises ? options.exercises.map((e) => e.exerciseKey) : (options.storedKeys ?? []);
    for (const key of keys) {
      const exercise = getExercise(key);
      if (exercise && !homeFriendly(exercise)) {
        const kit = exercise.equipment.filter((e) => !HOME_EQUIPMENT.includes(e)).map((e) => EQUIPMENT_LABEL[e] ?? e).join(", ");
        throw createApiError(400, `${exercise.name} needs gym equipment (${kit}). Home workouts use bodyweight, dumbbells or a kettlebell.`);
      }
    }
  }
}

/** The create payload for a workout's exercises and sets, in the order given. */
export const exercisesCreate = (userId: string, exercises: WorkoutExerciseInput[]) =>
  exercises.map((entry, position) => ({
    exerciseKey: entry.exerciseKey,
    position,
    notes: entry.notes ?? null,
    userId,
    sets: {
      create: entry.sets.map((set, i) => ({
        position: i,
        reps: set.reps ?? null,
        weightKg: set.weightKg === undefined || set.weightKg === null ? null : Math.round(set.weightKg * 100) / 100,
        durationSec: set.durationSec ?? null,
        warmup: set.warmup ?? false,
      })),
    },
  }));

export const workoutInclude = {
  exercises: { orderBy: { position: "asc" }, include: { sets: { orderBy: { position: "asc" } } } },
} satisfies Prisma.WorkoutInclude;

type WorkoutWithExercises = Prisma.WorkoutGetPayload<{ include: typeof workoutInclude }>;

/** Every logged session of the given exercises for a user, grouped by exercise key. */
async function sessionsByExercise(userId: string, keys: string[]) {
  const rows = await prisma.workoutExercise.findMany({
    where: { userId, exerciseKey: { in: keys } },
    include: { sets: { orderBy: { position: "asc" } }, workout: { select: { date: true, createdAt: true } } },
    orderBy: [{ workout: { date: "asc" } }, { workout: { createdAt: "asc" } }, { position: "asc" }],
  });
  const grouped = new Map<string, ExerciseSession[]>();
  for (const row of rows) {
    const list = grouped.get(row.exerciseKey) ?? [];
    // The same exercise twice in one workout counts as one session.
    const last = list.at(-1);
    if (last?.workoutId === row.workoutId) last.sets = [...last.sets, ...row.sets];
    else list.push({ workoutId: row.workoutId, date: row.workout.date, sets: row.sets });
    grouped.set(row.exerciseKey, list);
  }
  return grouped;
}

const describeExercise = (key: string) => {
  const e = getExercise(key);
  return { name: e?.name ?? key, muscleGroup: e?.muscleGroup ?? null, measure: e?.measure ?? "weight_reps", equipment: e?.equipment ?? [] };
};

/**
 * Adds each exercise's name, a summary of its sets and the records it set
 * (beating every earlier session at the time).
 */
export async function withProgress(userId: string, workouts: WorkoutWithExercises[]) {
  const keys = [...new Set(workouts.flatMap((w) => w.exercises.map((e) => e.exerciseKey)))];
  const sessions = keys.length ? await sessionsByExercise(userId, keys) : new Map<string, ExerciseSession[]>();
  const prsByKey = new Map<string, Map<string, RecordKind[]>>();
  for (const key of keys) prsByKey.set(key, exerciseProgress(sessions.get(key) ?? [], describeExercise(key).measure).prs);

  return workouts.map((w) => ({
    ...w,
    exercises: w.exercises.map((e) => ({
      ...e,
      ...describeExercise(e.exerciseKey),
      summary: summariseSession(e.sets),
      records: prsByKey.get(e.exerciseKey)?.get(w.id) ?? [],
    })),
  }));
}

/** The user's logged exercises, most recently done first. */
export async function loggedExercises(userId: string) {
  const keys = (await prisma.workoutExercise.findMany({ where: { userId }, distinct: ["exerciseKey"], select: { exerciseKey: true } })).map((r) => r.exerciseKey);
  const sessions = keys.length ? await sessionsByExercise(userId, keys) : new Map<string, ExerciseSession[]>();
  return keys
    .map((key) => {
      const list = sessions.get(key) ?? [];
      const { records } = exerciseProgress(list, describeExercise(key).measure);
      return { exerciseKey: key, ...describeExercise(key), sessions: list.length, lastDate: list.at(-1)?.date ?? null, records };
    })
    .sort((a, b) => (b.lastDate?.getTime() ?? 0) - (a.lastDate?.getTime() ?? 0));
}

/** One exercise's full history (oldest first) and records. */
export async function exerciseDetail(userId: string, key: string) {
  const exercise = getExercise(key);
  if (!exercise) throw createApiError(404, "Exercise not found");
  const list = (await sessionsByExercise(userId, [key])).get(key) ?? [];
  const { history, records, prs } = exerciseProgress(list, exercise.measure);
  return { exercise, history: history.map((h) => ({ ...h, records: prs.get(h.workoutId) ?? [] })), records };
}
