import { apiRequest } from "./client";
import type { AuthUser } from "./auth";
import type { BuiltinKey } from "./areas";

// Onboarding (D21): pick life aspects; each is a built-in area or an area template.

export type FeatureStatus = "built" | "planned";
export type Feature = { name: string; detail: string; status: FeatureStatus };

export type Aspect = {
  key: string;
  name: string;
  blurb: string;
  icon: string;
  color: string;
  builtin?: BuiltinKey;
  template?: string;
  features: Feature[];
};

export type OnboardingInfo = { aspects: Aspect[]; onboardedAt: string | null; interests: string[] };
export type OnboardingPlan = { show: BuiltinKey[]; hide: BuiltinKey[]; create: string[] };

export const onboardingApi = {
  info: (token: string) => apiRequest<OnboardingInfo>("/onboarding", { token }),
  apply: (token: string, interests: string[]) =>
    apiRequest<{ user: AuthUser; plan: OnboardingPlan }>("/onboarding", { method: "POST", token, body: { interests } }),
  skip: (token: string) => apiRequest<{ user: AuthUser }>("/onboarding/skip", { method: "POST", token }),
};
