import { describe, expect, it } from "vitest";
import type { SavingsGoal } from "../../api/finance";
import { formatMoney } from "../../utils/money";
import { autoSaveLabel, lockLabel } from "./savings";

const goal = (over: Partial<SavingsGoal>): SavingsGoal => ({
  id: "g",
  name: "Laptop",
  currency: "NGN",
  targetMinor: 0,
  savedMinor: 0,
  progressMinor: 0,
  ratio: 0,
  reached: false,
  targetDate: null,
  accountId: null,
  lockedUntil: null,
  lockBrokenAt: null,
  locked: false,
  autoSaveAmountMinor: null,
  autoSaveEvery: null,
  autoSaveMode: null,
  autoSaveStart: null,
  autoSaveNext: null,
  autoSaveFromId: null,
  autoSaveDue: null,
  ...over,
});

describe("savings labels", () => {
  it("describes an auto-save rule", () => {
    const g = goal({ autoSaveAmountMinor: 500_000, autoSaveEvery: "WEEKLY", autoSaveMode: "RECORD", autoSaveFromId: "k" });
    expect(autoSaveLabel(g, [{ id: "k", name: "Kuda" }])).toBe(`${formatMoney(500_000, "NGN")} every week from Kuda · recorded automatically`);
    expect(autoSaveLabel(goal({ autoSaveAmountMinor: 1000, autoSaveEvery: "DAILY", autoSaveMode: "REMIND" }), [])).toMatch(/every day · reminds you$/);
    expect(autoSaveLabel(goal({}), [])).toBeNull();
  });

  it("describes the lock, including a broken one", () => {
    expect(lockLabel(goal({}))).toBeNull();
    expect(lockLabel(goal({ lockedUntil: "2027-03-01", locked: true }))).toMatch(/^Locked until /);
    expect(lockLabel(goal({ lockedUntil: "2027-03-01", lockBrokenAt: "2026-12-04T10:00:00.000Z" }))).toMatch(/^Lock broken on /);
    expect(lockLabel(goal({ lockedUntil: "2026-01-01" }))).toMatch(/^Unlocked on /);
  });
});
