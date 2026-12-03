import { apiRequest } from "./client";
import { goalsApi } from "./modules";

// Achievements (D25): derived on the server from what you've logged.

export type Badge = {
  key: string;
  name: string;
  /** Built-in pillar key, "areas", or null for the all-pillar show-up streak. */
  pillar: string | null;
  unit: string;
  value: number;
  /** 0 = not earned yet, 1–3 = bronze/silver/gold. */
  tier: number;
  tierName: string;
  next: number | null;
  progress: number;
  points: number;
};

export type Challenge = { key: string; pillar: string | null; title: string; reason: string; accepted: boolean };

export type Achievements = {
  points: number;
  badgePoints: number;
  goalPoints: number;
  level: { level: number; from: number; to: number; progress: number };
  badges: Badge[];
  challenges: Challenge[];
  weekStart: string;
};

export const achievementsApi = {
  get: (token: string) => apiRequest<Achievements>("/achievements", { token }),
  /** A challenge is accepted by making it this week's goal; no separate model. */
  accept: (token: string, c: Challenge) => goalsApi.create(token, { title: c.title }),
};
