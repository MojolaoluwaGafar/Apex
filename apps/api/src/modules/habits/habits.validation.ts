import { z } from "zod";

/** Optional link to one of the user's areas; null unlinks. */
const areaId = z.string().trim().min(1).max(64).nullable().optional();

export const createHabitSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  areaId,
});

export const updateHabitSchema = createHabitSchema.partial().extend({
  archived: z.boolean().optional(),
});

export const toggleHabitSchema = z.object({
  date: z.coerce.date().optional(),
});

export const createGoalSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  weekStart: z.coerce.date().optional(),
  areaId,
});

export const updateGoalSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  done: z.boolean().optional(),
  areaId,
});
