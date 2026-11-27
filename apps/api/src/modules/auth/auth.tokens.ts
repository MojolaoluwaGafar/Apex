import jwt, { type SignOptions, type JwtPayload } from "jsonwebtoken";
import { env } from "../../config/env.js";

export function createAccessToken(userId: string): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN,
  };

  return jwt.sign(
    { sub: userId },
    env.JWT_SECRET,
    options,
  );
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as JwtPayload;
}