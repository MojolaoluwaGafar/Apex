import type { Request, Response } from "express";
import { registerUser } from "./auth.service.js";
import { registerSchema } from "./auth.validation.js";
import { loginUser } from "./auth.service.js";
import { loginSchema } from "./auth.validation.js";

export async function register(req: Request, res: Response) {
  const input = registerSchema.parse(req.body);

  const user = await registerUser(input);

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: user,
  });
}

export async function login(req: Request, res: Response) {
  const input = loginSchema.parse(req.body);

  const result = await loginUser(input);

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: result,
  });
}

export function me(req: Request, res: Response) {
  res.json({
    success: true,
    data: req.user,
  });
}
