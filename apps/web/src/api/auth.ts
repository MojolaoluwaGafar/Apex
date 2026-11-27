import { apiRequest } from "./client";

export type Role = "USER" | "ADMIN";

export type AuthUser = {
  id: string;
  firstName: string;
  email: string;
  role: Role;
  /** Null until onboarding is finished or skipped (D21). */
  onboardedAt: string | null;
  /** Aspect keys picked during onboarding. */
  interests: string[];
};

export type LoginInput = {
  email: string;
  password: string;
};

export type RegisterInput = {
  firstName: string;
  email: string;
  password: string;
};

export type LoginResult = {
  token: string;
  user: AuthUser;
};

export function login(input: LoginInput): Promise<LoginResult> {
  return apiRequest<LoginResult>("/auth/login", {
    method: "POST",
    body: input,
  });
}

export function register(input: RegisterInput): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/register", {
    method: "POST",
    body: input,
  });
}

export function fetchMe(token: string): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/me", { token });
}
