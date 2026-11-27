import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const wellnessSchema = z.object({
  date: z.coerce.date(),
  sleepHours: z.number().min(0).max(24).optional(),
  weightKg: z.number().positive().max(400).optional(),
  waterL: z.number().min(0).max(20).optional(),
  calories: z.number().int().min(0).max(20000).optional(),
  mood: z.number().int().min(1).max(5).optional(),
  notes: optionalText(2000),
});

export const updateWellnessSchema = wellnessSchema.omit({ date: true }).partial();

// Workouts (D20). Sets are checked against each exercise's measure in
// workouts.service.ts, because that needs the exercise library.
const setSchema = z.object({
  reps: z.number().int().min(1).max(1000).nullish(),
  weightKg: z.number().min(0).max(1000).nullish(),
  durationSec: z.number().int().min(1).max(4 * 3600).nullish(),
  warmup: z.boolean().optional(),
});

const workoutExerciseSchema = z.object({
  exerciseKey: z.string().trim().min(1).max(80),
  notes: optionalText(500),
  sets: z.array(setSchema).min(1, "Log at least one set").max(20),
});

const workoutFields = {
  date: z.coerce.date(),
  type: z.enum(["STRENGTH", "MOBILITY", "CONDITIONING"]),
  title: z.string().trim().min(1, "Title is required").max(200),
  durationMin: z.number().int().positive().max(24 * 60),
  notes: optionalText(2000),
};

export const createWorkoutSchema = z.object({
  ...workoutFields,
  setting: z.enum(["GYM", "HOME"]).optional(),
  routineKey: z.string().trim().min(1).max(80).optional(),
  exercises: z.array(workoutExerciseSchema).max(30).optional(),
});

/** Sending `exercises` replaces the whole list; leaving it out keeps it. */
export const updateWorkoutSchema = z
  .object({
    ...workoutFields,
    notes: z.string().trim().max(2000).nullable(),
    setting: z.enum(["GYM", "HOME"]).nullable(),
    routineKey: z.string().trim().min(1).max(80).nullable(),
    exercises: z.array(workoutExerciseSchema).max(30),
  })
  .partial();

export const libraryQuerySchema = z.object({
  setting: z.enum(["GYM", "HOME"]).optional(),
  muscleGroup: z.string().optional(),
});

export type WorkoutExerciseInput = z.infer<typeof workoutExerciseSchema>;
