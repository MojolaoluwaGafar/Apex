// Savings goal actions: contributions, auto-save catch-up and lock checks.
// The rules themselves are pure, in finance.savings.ts.

import type { Prisma, SavingsGoal } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { startOfDayUTC, toDateKey } from "../../shared/utils/dates.js";
import { dueOccurrences, isLocked, nextOccurrence } from "./finance.savings.js";
import { ownedAccount } from "./finance.service.js";

type Tx = Prisma.TransactionClient;

/**
 * Adds money to a goal. A goal that tracks an account is saved into by a
 * transfer from another of your accounts; a goal updated by hand just goes up.
 */
export async function contribute(
  tx: Tx,
  goal: Pick<SavingsGoal, "id" | "name" | "userId" | "accountId" | "currency">,
  amountMinor: bigint,
  date: Date,
  fromAccountId: string | null,
) {
  if (!goal.accountId) {
    await tx.savingsGoal.update({ where: { id: goal.id }, data: { savedMinor: { increment: amountMinor } } });
    return;
  }
  if (!fromAccountId) throw createApiError(400, "Pick the account the money comes from");
  if (fromAccountId === goal.accountId) throw createApiError(400, "Pick a different account to save from");
  await tx.financeTransaction.create({
    data: {
      userId: goal.userId,
      kind: "TRANSFER",
      accountId: fromAccountId,
      transferAccountId: goal.accountId,
      amountMinor,
      date: startOfDayUTC(date),
      description: `Saved to ${goal.name}`,
    },
  });
}

/** Checks a source account for a goal: yours, active, same currency, not the goal's own account. */
export async function checkSourceAccount(userId: string, goal: Pick<SavingsGoal, "accountId" | "currency">, fromAccountId: string | null | undefined) {
  if (!goal.accountId) return null;
  if (!fromAccountId) throw createApiError(400, "Pick the account the money comes from");
  const from = await ownedAccount(userId, fromAccountId);
  if (from.archivedAt) throw createApiError(400, "That account is archived");
  if (from.currency !== goal.currency) throw createApiError(400, `Save from an account in ${goal.currency}`);
  if (from.id === goal.accountId) throw createApiError(400, "Pick a different account to save from");
  return from.id;
}

/**
 * Records every auto-save that's due on goals set to RECORD (a real standing
 * order at the bank), catching up missed dates. Runs when Finance data is
 * read. The update is conditional on `autoSaveNext` still being what was
 * read, so two requests at once can't record the same date twice.
 */
export async function recordDueAutoSaves(userId: string, now = new Date()) {
  const today = startOfDayUTC(now);
  const goals = await prisma.savingsGoal.findMany({
    where: { userId, archivedAt: null, autoSaveMode: "RECORD", autoSaveNext: { lte: today }, autoSaveAmountMinor: { not: null } },
  });
  for (const g of goals) {
    const due = dueOccurrences(g.autoSaveStart!, g.autoSaveEvery!, g.autoSaveNext!, today);
    if (due.length === 0) continue;
    const next = nextOccurrence(g.autoSaveStart!, g.autoSaveEvery!, due[due.length - 1]!);
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.savingsGoal.updateMany({ where: { id: g.id, autoSaveNext: g.autoSaveNext }, data: { autoSaveNext: next } });
      if (claimed.count === 0) return;
      // A goal linked to an account with no usable source can't be recorded; leave it for the user to fix.
      if (g.accountId && (!g.autoSaveFromId || g.autoSaveFromId === g.accountId)) return;
      for (const date of due) await contribute(tx, g, g.autoSaveAmountMinor!, date, g.autoSaveFromId);
    });
  }
}

/** Confirms (or skips) the next due REMIND auto-save. */
export async function settleAutoSave(userId: string, goal: SavingsGoal, action: "save" | "skip", now = new Date()) {
  if (goal.autoSaveMode !== "REMIND" || !goal.autoSaveNext || !goal.autoSaveEvery || !goal.autoSaveStart || goal.autoSaveAmountMinor === null) {
    throw createApiError(400, "This goal has no auto-save waiting for you");
  }
  if (startOfDayUTC(goal.autoSaveNext) > startOfDayUTC(now)) throw createApiError(400, `The next auto-save is on ${toDateKey(goal.autoSaveNext)}`);
  const next = nextOccurrence(goal.autoSaveStart, goal.autoSaveEvery, goal.autoSaveNext);
  if (action === "save") await checkSourceAccount(userId, goal, goal.autoSaveFromId);
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.savingsGoal.updateMany({ where: { id: goal.id, autoSaveNext: goal.autoSaveNext }, data: { autoSaveNext: next } });
    if (claimed.count === 0) throw createApiError(409, "That auto-save was already handled");
    if (action === "save") await contribute(tx, goal, goal.autoSaveAmountMinor!, goal.autoSaveNext!, goal.autoSaveFromId);
  });
}

/**
 * Refuses money leaving (or a deposit being removed from) an account that a
 * locked goal tracks. The lock is a commitment, so the user can still break it.
 */
export async function assertAccountUnlocked(userId: string, accountId: string, now = new Date()) {
  const goals = await prisma.savingsGoal.findMany({ where: { userId, accountId, archivedAt: null, lockedUntil: { not: null }, lockBrokenAt: null } });
  const locked = goals.find((g) => isLocked(g, now));
  if (locked) throw createApiError(400, `${locked.name} is locked until ${toDateKey(locked.lockedUntil!)}. Break the lock first to take money out.`);
}
