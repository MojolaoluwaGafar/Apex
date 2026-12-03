import type { FinanceAccount, SavingsGoal } from "../../api/finance";
import { formatMoney } from "../../utils/money";

const EVERY: Record<string, string> = { DAILY: "every day", WEEKLY: "every week", MONTHLY: "every month" };

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** "₦5,000 every week from Kuda · reminds you" or null when there's no rule. */
export function autoSaveLabel(g: SavingsGoal, accounts: Pick<FinanceAccount, "id" | "name">[]): string | null {
  if (g.autoSaveAmountMinor === null || !g.autoSaveEvery) return null;
  const from = g.autoSaveFromId ? accounts.find((a) => a.id === g.autoSaveFromId)?.name : null;
  const how = g.autoSaveMode === "RECORD" ? "recorded automatically" : "reminds you";
  return `${formatMoney(g.autoSaveAmountMinor, g.currency)} ${EVERY[g.autoSaveEvery]}${from ? ` from ${from}` : ""} · ${how}`;
}

/** "Locked until 1 Mar 2027", "Lock broken on 4 Dec 2026", "Unlocked on …", or null. */
export function lockLabel(g: Pick<SavingsGoal, "lockedUntil" | "lockBrokenAt" | "locked">): string | null {
  if (!g.lockedUntil) return null;
  if (g.locked) return `Locked until ${day(g.lockedUntil)}`;
  if (g.lockBrokenAt) return `Lock broken on ${day(g.lockBrokenAt)}`;
  return `Unlocked on ${day(g.lockedUntil)}`;
}
