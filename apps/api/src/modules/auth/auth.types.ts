import { z } from "zod";
import { registerSchema } from "./auth.validation.js";
import { loginSchema } from "./auth.validation.js";

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;