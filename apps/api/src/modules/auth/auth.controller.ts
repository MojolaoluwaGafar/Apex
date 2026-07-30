import type { Request, Response } from "express";
import { registerUser } from "./auth.service.js";
import { registerSchema } from "./auth.validation.js";

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);

  const user = await registerUser(input);

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: user,
  });
}