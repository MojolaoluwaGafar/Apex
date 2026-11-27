import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const createRunSchema = z.object({
  date: z.coerce.date(),
  distanceKm: z.number().positive("Distance must be positive").max(500),
  durationSec: z.number().int().positive("Duration must be positive").max(7 * 24 * 3600),
  effort: z.number().int().min(1).max(10).optional(),
  route: optionalText(200),
  weather: optionalText(100),
  shoe: optionalText(100),
  notes: optionalText(2000),
  /** GPS trace from live tracking: [lat, lng, secondsFromStart] per point. */
  routePoints: z
    .array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180), z.number().min(0)]))
    .max(20000, "Route has too many points")
    .optional(),
});

export const updateRunSchema = createRunSchema.partial();
