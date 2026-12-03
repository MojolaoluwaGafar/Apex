// Locked savings and auto-save for SavingsGoal (PiggyVest-style, on a tracker).
// Apex never holds money (D15), so a lock is a commitment Apex enforces on
// what you record, and auto-save is a schedule of contributions you either
// confirm (REMIND) or that Apex records for you (RECORD, for a real bank
// standing order). Pure, so it's tested without a database.

import { addDays, startOfDayUTC, toDateKey } from "../../shared/utils/dates.js";

export type Frequency = "DAILY" | "WEEKLY" | "MONTHLY";

export type LockLike = { lockedUntil: Date | null; lockBrokenAt: Date | null };

/** Locked until the morning of `lockedUntil`, unless broken early. */
export function isLocked(g: LockLike, today: Date): boolean {
  return g.lockedUntil !== null && g.lockBrokenAt === null && startOfDayUTC(g.lockedUntil) > startOfDayUTC(today);
}

/** Same day of the month, clamped to the month's last day (31 Jan → 28 Feb → 31 Mar). */
function addMonthsClamped(start: Date, months: number): Date {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)));
}

/** The n-th auto-save date (0 = the start), always counted from the start so months don't drift. */
export function occurrence(start: Date, every: Frequency, n: number): Date {
  const s = startOfDayUTC(start);
  if (every === "DAILY") return addDays(s, n);
  if (every === "WEEKLY") return addDays(s, 7 * n);
  return addMonthsClamped(s, n);
}

/** The occurrence after `current`. */
export function nextOccurrence(start: Date, every: Frequency, current: Date): Date {
  const key = toDateKey(current);
  for (let n = 0; n < 100_000; n++) {
    const d = occurrence(start, every, n);
    if (toDateKey(d) > key) return d;
  }
  throw new Error("auto-save schedule ran past its range");
}

/** Every occurrence from `next` up to and including today: what's due. Capped so a long absence can't explode. */
export function dueOccurrences(start: Date, every: Frequency, next: Date, today: Date, cap = 62): Date[] {
  const out: Date[] = [];
  const end = toDateKey(startOfDayUTC(today));
  let d = startOfDayUTC(next);
  while (toDateKey(d) <= end && out.length < cap) {
    out.push(d);
    d = nextOccurrence(start, every, d);
  }
  return out;
}

/** Fields left undefined aren't being changed. */
export type GoalChange = {
  targetMinor?: bigint | undefined;
  savedMinor?: bigint | undefined;
  archived?: boolean | undefined;
  accountId?: string | null | undefined;
  lockedUntil?: Date | null | undefined;
};

/**
 * Why a change isn't allowed while the goal is locked, or null if it is.
 * Raising the target, adding money, renaming and extending the lock are fine;
 * anything that loosens the commitment waits for the unlock date.
 */
export function lockedChangeError(
  goal: LockLike & { targetMinor: bigint; savedMinor: bigint; accountId: string | null },
  change: GoalChange,
  today: Date,
): string | null {
  if (!isLocked(goal, today)) return null;
  const until = toDateKey(goal.lockedUntil!);
  if (change.archived) return `This goal is locked until ${until}`;
  if (change.savedMinor !== undefined && change.savedMinor < goal.savedMinor) return `Savings are locked until ${until}`;
  if (change.targetMinor !== undefined && change.targetMinor < goal.targetMinor) return `The target can't go down until ${until}`;
  if (change.accountId !== undefined && change.accountId !== goal.accountId) return `The linked account can't change until ${until}`;
  if (change.lockedUntil !== undefined && (change.lockedUntil === null || startOfDayUTC(change.lockedUntil) < startOfDayUTC(goal.lockedUntil!))) {
    return `The lock can only be extended. To end it early, break the lock`;
  }
  return null;
}

