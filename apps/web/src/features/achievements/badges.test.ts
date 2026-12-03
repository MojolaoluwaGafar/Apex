import { describe, expect, it } from "vitest";
import type { Badge } from "../../api/achievements";
import { badgeProgressLabel, featuredBadge, sortBadges } from "./badges";

const badge = (over: Partial<Badge>): Badge => ({
  key: "distance",
  name: "Distance",
  pillar: "running",
  unit: "km run",
  value: 0,
  tier: 0,
  tierName: "",
  next: 50,
  progress: 0,
  points: 0,
  ...over,
});

describe("badges", () => {
  it("says how far to the next tier, or just the total once gold", () => {
    expect(badgeProgressLabel(badge({ value: 120, tier: 1, next: 250 }))).toBe("120 / 250 km run to Silver");
    expect(badgeProgressLabel(badge({ value: 20 }))).toBe("20 / 50 km run to Bronze");
    expect(badgeProgressLabel(badge({ value: 1200, tier: 3, next: null }))).toBe(`${(1200).toLocaleString()} km run`);
  });

  it("puts the highest tier first, then the closest to levelling up", () => {
    const list = [badge({ key: "a", tier: 0, progress: 0.9 }), badge({ key: "b", tier: 2, progress: 0.1 }), badge({ key: "c", tier: 2, progress: 0.6 })];
    expect(sortBadges(list).map((b) => b.key)).toEqual(["c", "b", "a"]);
    expect(featuredBadge(list)?.key).toBe("c");
    expect(featuredBadge([])).toBeUndefined();
  });
});
