import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();
const count = z.number().int().min(0).max(1000).optional();

export const createCodingSessionSchema = z.object({
  date: z.coerce.date(),
  hours: z.number().positive("Hours must be positive").max(24),
  project: optionalText(100),
  commits: count,
  featuresCompleted: count,
  bugsFixed: count,
  concepts: optionalText(1000),
  notes: optionalText(2000),
});

export const updateCodingSessionSchema = createCodingSessionSchema.partial();
