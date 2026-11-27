import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const count = z.number().int().min(0).max(100).optional();

export const createSessionSchema = z.object({
  date: z.coerce.date(),
  type: z.enum(["TRAINING", "MATCH"]),
  minutes: z.number().int().min(0).max(300),
  position: optionalText(50),
  opponent: optionalText(100),
  goals: count,
  assists: count,
  chances: count,
  tackles: count,
  rating: z.number().min(1).max(10).optional(),
  coachFeedback: optionalText(2000),
  clipUrl: z.url().max(500).optional(),
  notes: optionalText(2000),
});

export const updateSessionSchema = createSessionSchema.partial();

export const createProgressSchema = z.object({
  club: z.string().trim().min(1, "Club is required").max(100),
  stage: z.enum(["CONTACTED", "TRIAL", "OFFER", "SIGNED", "REJECTED"]),
  date: z.coerce.date(),
  notes: optionalText(2000),
});

export const updateProgressSchema = createProgressSchema.partial();
