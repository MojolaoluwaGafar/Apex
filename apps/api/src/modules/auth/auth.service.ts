import { createApiError } from "../../shared/errors/ApiError.js";
import bcrypt from "bcrypt";
import prisma from "../../database/prisma.js";
import type { RegisterInput } from "./auth.types.js";
const SALT_ROUNDS = 12;

export const registerUser = async ({
  firstName,
  email,
  password,
}: RegisterInput) => {
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw createApiError(409, "An account with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  return prisma.user.create({
    data: {
      firstName,
      email,
      password: hashedPassword,
    },
    select: {
      id: true,
      firstName: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });
};