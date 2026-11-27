import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.enum(["1h", "7d", "30d"]).default("7d"),
});

export const env = envSchema.parse(process.env);

export type Env = z.infer<typeof envSchema>;