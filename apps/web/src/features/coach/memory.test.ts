import { describe, expect, it } from "vitest";
import { allFlagsNew, flagLabel, resolvedNote } from "./memory";

describe("coach memory labels", () => {
  it("says how long a rule has been flagged", () => {
    expect(flagLabel({ flaggedDays: 0 })).toBe("New");
    expect(flagLabel({ flaggedDays: 1 })).toBe("Flagged yesterday");
    expect(flagLabel({ flaggedDays: 9 })).toBe("Flagged 9 days ago");
    expect(flagLabel({})).toBeNull();
    // On a first look everything is new, so "New" says nothing.
    expect(allFlagsNew([{ flaggedDays: 0 }, {}])).toBe(true);
    expect(allFlagsNew([{ flaggedDays: 0 }, { flaggedDays: 4 }])).toBe(false);
    expect(flagLabel({ flaggedDays: 0 }, true)).toBeNull();
  });

  it("describes a cleared warning", () => {
    const now = new Date(2026, 11, 4, 12);
    const flaggedSince = new Date(2026, 10, 20, 9).toISOString();
    const note = (resolvedAt: Date) => resolvedNote({ ruleId: "x", title: "x", flaggedSince, resolvedAt: resolvedAt.toISOString() }, now);
    const since = new Date(flaggedSince).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    expect(note(new Date(2026, 11, 4, 8))).toBe(`Flagged ${since}, cleared today.`);
    expect(note(new Date(2026, 11, 3, 23))).toBe(`Flagged ${since}, cleared yesterday.`);
    expect(note(new Date(2026, 10, 30, 10))).toMatch(/cleared on /);
  });
});
