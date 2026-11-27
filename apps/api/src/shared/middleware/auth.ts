import type { NextFunction, Request, Response } from "express";
import prisma from "../../database/prisma.js";
import { createApiError } from "../errors/ApiError.js";
import { verifyAccessToken } from "../../modules/auth/auth.tokens.js";

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const authorization = req.headers.authorization;

  if (!authorization) {
    return next(createApiError(401, "Authorization header is missing"));
  }

  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return next(createApiError(401, "Invalid authorization header"));
  }

  try {
    const payload = verifyAccessToken(token);

    const userId = payload.sub;

    if (!userId || typeof userId !== "string") {
      return next(createApiError(401, "Invalid token"));
    }

    const user = await prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        firstName: true,
        email: true,
        role: true,
      },
    });

    if (!user) {
      return next(createApiError(401, "User not found"));
    }

    req.user = user;

    next();
  } catch {
    next(createApiError(401, "Invalid or expired token"));
  }
}