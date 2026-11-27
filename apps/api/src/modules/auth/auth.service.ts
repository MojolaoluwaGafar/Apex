import { createApiError } from "../../shared/errors/ApiError.js";
import bcrypt from "bcrypt";
import prisma from "../../database/prisma.js";
import type { RegisterInput } from "./auth.types.js";
import { publicUserSelect } from "./auth.select.js";
import { createAccessToken } from "./auth.tokens.js";
import type { LoginInput } from "./auth.types.js";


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
    select: { ...publicUserSelect, createdAt: true },
  });
};

export async function loginUser({ email, password }: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    throw createApiError(401, "Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(password, user.password);

  if (!passwordMatches) {
    throw createApiError(401, "Invalid email or password");
  }

  const token = createAccessToken(user.id);

  return {
    token,
    user: {
      id: user.id,
      firstName: user.firstName,
      email: user.email,
      role: user.role,
      onboardedAt: user.onboardedAt,
      interests: user.interests,
    },
  };
}