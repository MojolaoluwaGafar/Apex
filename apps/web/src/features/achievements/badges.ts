import type { Badge } from "../../api/achievements";

/** Mirrors the API rule (achievements.rules.ts), only used to explain points. */
export const POINTS_PER_GOAL = 5;

/** "120 / 250 km run to Silver", or "1,200 km run" once gold. */
export function badgeProgressLabel(b: Badge): string {
  const n = (v: number) => v.toLocaleString();
  if (b.next === null) return `${n(b.value)} ${b.unit}`;
  const nextTier = ["Bronze", "Silver", "Gold"][b.tier];
  return `${n(b.value)} / ${n(b.next)} ${b.unit} to ${nextTier}`;
}

/** Earned badges first (highest tier, then closest to the next), then the rest by progress. */
export function sortBadges(badges: Badge[]): Badge[] {
  return [...badges].sort((a, b) => b.tier - a.tier || b.progress - a.progress);
}

/** The badge to feature on the dashboard: the highest earned, else the closest to bronze. */
export function featuredBadge(badges: Badge[]): Badge | undefined {
  return sortBadges(badges)[0];
}
