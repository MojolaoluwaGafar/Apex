// Finance pillar (D15, D16): a personal money tracker. No real money moves
// here; balances are what the user records. Hand-written routes rather than
// the generic CRUD router (D3) because amounts are bigints and transactions
// need cross-record checks (category kind, transfer currency).

import { Router, type Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { defined, requireUserId } from "../../shared/utils/crud.js";
import { addDays, startOfDayUTC, toDateKey } from "../../shared/utils/dates.js";
import { assertAccountUnlocked, checkSourceAccount, contribute, recordDueAutoSaves, settleAutoSave } from "./finance.goals.js";
import { isLocked, lockedChangeError } from "./finance.savings.js";
import { toPlain } from "./finance.calc.js";
import {
  createAccountSchema,
  createBudgetSchema,
  createCategorySchema,
  contributeSchema,
  createGoalSchema,
  settleAutoSaveSchema,
  type AutoSaveInput,
  createTransactionSchema,
  listTransactionsSchema,
  monthSchema,
  updateAccountSchema,
  updateBudgetSchema,
  updateCategorySchema,
  updateGoalSchema,
  updateTransactionSchema,
} from "./finance.validation.js";
import {
  assertManual,
  currentMonth,
  ensureDefaultCategories,
  listAccountsWithBalances,
  listGoalsWithProgress,
  monthSummary,
  ownedAccount,
  ownedBudget,
  transfersOutCategoryId,
  ownedCategory,
  ownedGoal,
  ownedTransaction,
} from "./finance.service.js";

const send = (res: Response, status: number, data: unknown, message?: string) =>
  res.status(status).json({ success: true, ...(message ? { message } : {}), data: toPlain(data) });

const financeRouter = Router();
financeRouter.use(authenticate);

financeRouter.get("/summary", async (req, res) => {
  const userId = requireUserId(req);
  const { month } = monthSchema.parse(req.query);
  await ensureDefaultCategories(userId);
  await recordDueAutoSaves(userId);
  send(res, 200, await monthSummary(userId, month ?? currentMonth()));
});

// ── Accounts ─────────────────────────────────────────────────────────

financeRouter.get("/accounts", async (req, res) => {
  const userId = requireUserId(req);
  await recordDueAutoSaves(userId);
  send(res, 200, await listAccountsWithBalances(userId, req.query.archived === "true"));
});

financeRouter.post("/accounts", async (req, res) => {
  const userId = requireUserId(req);
  const input = createAccountSchema.parse(req.body);
  const count = await prisma.financeAccount.count({ where: { userId, archivedAt: null } });
  if (count >= 30) throw createApiError(400, "You can have up to 30 active accounts");
  const account = await prisma.financeAccount.create({
    data: { name: input.name, type: input.type, currency: input.currency, openingBalanceMinor: BigInt(input.openingBalanceMinor ?? 0), userId },
  });
  send(res, 201, { ...account, balanceMinor: account.openingBalanceMinor, pendingMinor: 0n }, "Account added");
});

financeRouter.patch("/accounts/:id", async (req, res) => {
  const userId = requireUserId(req);
  const account = await ownedAccount(userId, req.params.id as string);
  assertManual(account);
  const input = updateAccountSchema.parse(req.body);
  if (input.currency && input.currency !== account.currency) {
    const used = await prisma.financeTransaction.count({ where: { OR: [{ accountId: account.id }, { transferAccountId: account.id }] } });
    if (used > 0) throw createApiError(409, "This account has transactions, so its currency can't change");
  }
  await prisma.financeAccount.update({
    where: { id: account.id },
    data: defined({ ...input, openingBalanceMinor: input.openingBalanceMinor === undefined ? undefined : BigInt(input.openingBalanceMinor) }),
  });
  const updated = (await listAccountsWithBalances(userId, true)).find((a) => a.id === account.id);
  send(res, 200, updated, "Account updated");
});

financeRouter.post("/accounts/:id/archive", async (req, res) => {
  const userId = requireUserId(req);
  const account = await ownedAccount(userId, req.params.id as string);
  await prisma.financeAccount.update({ where: { id: account.id }, data: { archivedAt: new Date() } });
  send(res, 200, { id: account.id }, "Account archived");
});

financeRouter.delete("/accounts/:id", async (req, res) => {
  const userId = requireUserId(req);
  const account = await ownedAccount(userId, req.params.id as string);
  assertManual(account);
  const used = await prisma.financeTransaction.count({ where: { OR: [{ accountId: account.id }, { transferAccountId: account.id }] } });
  if (used > 0) throw createApiError(409, "This account has transactions. Archive it instead so your history stays intact.");
  await prisma.financeAccount.delete({ where: { id: account.id } });
  send(res, 200, { id: account.id }, "Account deleted");
});

// ── Categories ───────────────────────────────────────────────────────

financeRouter.get("/categories", async (req, res) => {
  const userId = requireUserId(req);
  await ensureDefaultCategories(userId);
  const categories = await prisma.financeCategory.findMany({ where: { userId, archivedAt: null }, orderBy: [{ kind: "asc" }, { name: "asc" }] });
  send(res, 200, categories);
});

const uniqueClash = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

financeRouter.post("/categories", async (req, res) => {
  const userId = requireUserId(req);
  const input = createCategorySchema.parse(req.body);
  try {
    send(res, 201, await prisma.financeCategory.create({ data: { ...input, userId } }), "Category added");
  } catch (err) {
    if (uniqueClash(err)) throw createApiError(409, "You already have a category with that name");
    throw err;
  }
});

financeRouter.patch("/categories/:id", async (req, res) => {
  const userId = requireUserId(req);
  const category = await ownedCategory(userId, req.params.id as string);
  const input = updateCategorySchema.parse(req.body);
  try {
    send(res, 200, await prisma.financeCategory.update({ where: { id: category.id }, data: defined(input) }), "Category updated");
  } catch (err) {
    if (uniqueClash(err)) throw createApiError(409, "You already have a category with that name");
    throw err;
  }
});

// Transactions keep their amounts and become uncategorised; the category's budget goes with it.
financeRouter.delete("/categories/:id", async (req, res) => {
  const userId = requireUserId(req);
  const category = await ownedCategory(userId, req.params.id as string);
  await prisma.financeCategory.delete({ where: { id: category.id } });
  send(res, 200, { id: category.id }, "Category deleted");
});

// ── Transactions ─────────────────────────────────────────────────────

async function checkCategory(userId: string, categoryId: string | null | undefined, kind: "INCOME" | "EXPENSE" | "TRANSFER") {
  if (!categoryId) return;
  if (kind === "TRANSFER") throw createApiError(400, "Transfers don't have a category");
  const category = await ownedCategory(userId, categoryId);
  if (category.kind !== kind) throw createApiError(400, `That's ${category.kind === "INCOME" ? "an income" : "an expense"} category`);
}

// Banks, people and shops you've sent money to or received it from, most recent first.
financeRouter.get("/counterparties", async (req, res) => {
  const userId = requireUserId(req);
  const rows = await prisma.financeTransaction.findMany({
    where: { userId, counterparty: { not: null } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    distinct: ["counterparty"],
    select: { counterparty: true },
    take: 30,
  });
  send(res, 200, rows.map((r) => r.counterparty));
});

financeRouter.get("/transactions", async (req, res) => {
  const userId = requireUserId(req);
  const q = listTransactionsSchema.parse(req.query);
  await recordDueAutoSaves(userId);
  const date = { ...(q.from ? { gte: startOfDayUTC(q.from) } : {}), ...(q.to ? { lte: startOfDayUTC(q.to) } : {}) };
  const txns = await prisma.financeTransaction.findMany({
    where: {
      userId,
      ...(q.accountId ? { OR: [{ accountId: q.accountId }, { transferAccountId: q.accountId }] } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(Object.keys(date).length ? { date } : {}),
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: q.limit,
  });
  send(res, 200, txns);
});

financeRouter.post("/transactions", async (req, res) => {
  const userId = requireUserId(req);
  const input = createTransactionSchema.parse(req.body);
  const account = await ownedAccount(userId, input.accountId);
  assertManual(account);
  if (account.archivedAt) throw createApiError(400, "That account is archived");
  if (input.transferAccountId) {
    if (input.transferAccountId === account.id) throw createApiError(400, "Pick a different account to transfer to");
    const target = await ownedAccount(userId, input.transferAccountId);
    if (target.archivedAt) throw createApiError(400, "That account is archived");
    // No exchange rates in v1: a transfer moves the same amount between same-currency accounts.
    if (target.currency !== account.currency) throw createApiError(400, "Transfers must be between accounts in the same currency");
  }
  // Money leaving an account a locked goal tracks has to wait (or break the lock).
  if (input.kind !== "INCOME") await assertAccountUnlocked(userId, account.id);
  await checkCategory(userId, input.categoryId, input.kind);
  const categoryId = input.categoryId ?? (input.transferOut ? await transfersOutCategoryId(userId) : null);
  const txn = await prisma.financeTransaction.create({
    data: {
      kind: input.kind,
      accountId: account.id,
      transferAccountId: input.transferAccountId ?? null,
      categoryId,
      counterparty: input.counterparty ?? null,
      amountMinor: BigInt(input.amountMinor),
      date: startOfDayUTC(input.date),
      description: input.description,
      notes: input.notes ?? null,
      ...(input.status ? { status: input.status } : {}),
      userId,
    },
  });
  send(res, 201, txn, "Transaction added");
});

financeRouter.patch("/transactions/:id", async (req, res) => {
  const userId = requireUserId(req);
  const txn = await ownedTransaction(userId, req.params.id as string);
  assertManual(txn);
  const input = updateTransactionSchema.parse(req.body);
  await checkCategory(userId, input.categoryId, txn.kind);
  const updated = await prisma.financeTransaction.update({
    where: { id: txn.id },
    data: defined({
      ...input,
      amountMinor: input.amountMinor === undefined ? undefined : BigInt(input.amountMinor),
      date: input.date === undefined ? undefined : startOfDayUTC(input.date),
    }),
  });
  send(res, 200, updated, "Transaction updated");
});

financeRouter.delete("/transactions/:id", async (req, res) => {
  const userId = requireUserId(req);
  const txn = await ownedTransaction(userId, req.params.id as string);
  assertManual(txn);
  // Deleting a deposit into a locked goal's account would take money out of it.
  const intoAccount = txn.kind === "INCOME" ? txn.accountId : txn.kind === "TRANSFER" ? txn.transferAccountId : null;
  if (intoAccount) await assertAccountUnlocked(userId, intoAccount);
  await prisma.financeTransaction.delete({ where: { id: txn.id } });
  send(res, 200, { id: txn.id }, "Transaction deleted");
});

// ── Budgets (monthly, per expense category and currency) ──────────────

financeRouter.get("/budgets", async (req, res) => {
  const userId = requireUserId(req);
  const { month } = monthSchema.parse(req.query);
  send(res, 200, (await monthSummary(userId, month ?? currentMonth())).budgets);
});

// Setting a budget for a category that already has one in that currency replaces the amount.
financeRouter.post("/budgets", async (req, res) => {
  const userId = requireUserId(req);
  const input = createBudgetSchema.parse(req.body);
  const category = await ownedCategory(userId, input.categoryId);
  if (category.kind !== "EXPENSE") throw createApiError(400, "Budgets are for expense categories");
  const amountMinor = BigInt(input.amountMinor);
  const budget = await prisma.budget.upsert({
    where: { userId_categoryId_currency: { userId, categoryId: category.id, currency: input.currency } },
    create: { userId, categoryId: category.id, currency: input.currency, amountMinor },
    update: { amountMinor },
  });
  send(res, 201, budget, "Budget saved");
});

financeRouter.patch("/budgets/:id", async (req, res) => {
  const userId = requireUserId(req);
  const budget = await ownedBudget(userId, req.params.id as string);
  const { amountMinor } = updateBudgetSchema.parse(req.body);
  send(res, 200, await prisma.budget.update({ where: { id: budget.id }, data: { amountMinor: BigInt(amountMinor) } }), "Budget updated");
});

financeRouter.delete("/budgets/:id", async (req, res) => {
  const userId = requireUserId(req);
  const budget = await ownedBudget(userId, req.params.id as string);
  await prisma.budget.delete({ where: { id: budget.id } });
  send(res, 200, { id: budget.id }, "Budget removed");
});

// ── Savings goals (D16), with locks and auto-save (PiggyVest-style) ──

async function checkGoalAccount(userId: string, accountId: string | null | undefined, currency: string) {
  if (!accountId) return;
  const account = await ownedAccount(userId, accountId);
  if (account.currency !== currency) throw createApiError(400, `Link an account in ${currency}`);
}

function checkLockDate(lockedUntil: Date | null | undefined, today: Date) {
  if (lockedUntil && startOfDayUTC(lockedUntil) <= today) throw createApiError(400, "Pick an unlock date after today");
}

/** The auto-save columns for a rule: null clears it, undefined leaves it. */
async function autoSaveData(userId: string, goal: { accountId: string | null; currency: string }, rule: AutoSaveInput | null | undefined, today: Date) {
  if (rule === undefined) return {};
  if (rule === null) {
    return { autoSaveAmountMinor: null, autoSaveEvery: null, autoSaveMode: null, autoSaveStart: null, autoSaveNext: null, autoSaveFromId: null };
  }
  const start = startOfDayUTC(rule.start);
  // A day of slack: the client sends its own "today", which can be behind UTC.
  if (start < addDays(today, -1)) throw createApiError(400, "Auto-save starts today or later");
  const fromId = await checkSourceAccount(userId, goal, rule.fromAccountId);
  return {
    autoSaveAmountMinor: BigInt(rule.amountMinor),
    autoSaveEvery: rule.every,
    autoSaveMode: rule.mode,
    autoSaveStart: start,
    autoSaveNext: start,
    autoSaveFromId: fromId,
  };
}

const goalView = async (userId: string, id: string) => (await listGoalsWithProgress(userId)).find((g) => g.id === id);

financeRouter.get("/goals", async (req, res) => {
  const userId = requireUserId(req);
  await recordDueAutoSaves(userId);
  send(res, 200, await listGoalsWithProgress(userId));
});

financeRouter.post("/goals", async (req, res) => {
  const userId = requireUserId(req);
  const input = createGoalSchema.parse(req.body);
  const today = startOfDayUTC(new Date());
  await checkGoalAccount(userId, input.accountId, input.currency);
  checkLockDate(input.lockedUntil, today);
  const accountId = input.accountId ?? null;
  const goal = await prisma.savingsGoal.create({
    data: {
      userId,
      name: input.name,
      currency: input.currency,
      targetMinor: BigInt(input.targetMinor),
      savedMinor: BigInt(input.savedMinor ?? 0),
      targetDate: input.targetDate ? startOfDayUTC(input.targetDate) : null,
      accountId,
      lockedUntil: input.lockedUntil ? startOfDayUTC(input.lockedUntil) : null,
      ...(await autoSaveData(userId, { accountId, currency: input.currency }, input.autoSave, today)),
    },
  });
  await recordDueAutoSaves(userId);
  send(res, 201, await goalView(userId, goal.id), "Savings goal added");
});

financeRouter.patch("/goals/:id", async (req, res) => {
  const userId = requireUserId(req);
  const goal = await ownedGoal(userId, req.params.id as string);
  const { archived, autoSave, ...input } = updateGoalSchema.parse(req.body);
  const today = startOfDayUTC(new Date());
  const targetMinor = input.targetMinor === undefined ? undefined : BigInt(input.targetMinor);
  const savedMinor = input.savedMinor === undefined ? undefined : BigInt(input.savedMinor);
  const lockError = lockedChangeError(goal, { targetMinor, savedMinor, archived, accountId: input.accountId, lockedUntil: input.lockedUntil }, today);
  if (lockError) throw createApiError(400, lockError);
  if (!isLocked(goal, today)) checkLockDate(input.lockedUntil, today);
  await checkGoalAccount(userId, input.accountId, goal.currency);
  const accountId = input.accountId === undefined ? goal.accountId : input.accountId;
  await prisma.savingsGoal.update({
    where: { id: goal.id },
    data: defined({
      ...input,
      targetMinor,
      savedMinor,
      targetDate: input.targetDate === undefined ? undefined : input.targetDate && startOfDayUTC(input.targetDate),
      archivedAt: archived === undefined ? undefined : archived ? new Date() : null,
      // A new lock date starts a fresh lock.
      ...(input.lockedUntil === undefined ? {} : { lockedUntil: input.lockedUntil && startOfDayUTC(input.lockedUntil), lockBrokenAt: null }),
      ...(await autoSaveData(userId, { accountId, currency: goal.currency }, autoSave, today)),
    }),
  });
  await recordDueAutoSaves(userId);
  const updated = await goalView(userId, goal.id);
  send(res, 200, updated ?? { id: goal.id, archived: true }, "Savings goal updated");
});

// Add money now: a transfer into the tracked account, or a bump to a hand-kept goal.
financeRouter.post("/goals/:id/contribute", async (req, res) => {
  const userId = requireUserId(req);
  const goal = await ownedGoal(userId, req.params.id as string);
  if (goal.archivedAt) throw createApiError(400, "That goal is archived");
  const input = contributeSchema.parse(req.body);
  const fromId = await checkSourceAccount(userId, goal, input.fromAccountId);
  await prisma.$transaction((tx) => contribute(tx, goal, BigInt(input.amountMinor), input.date ?? new Date(), fromId));
  send(res, 201, await goalView(userId, goal.id), "Saved");
});

// A REMIND auto-save that's due: record it ("save") or let it pass ("skip").
financeRouter.post("/goals/:id/auto-save", async (req, res) => {
  const userId = requireUserId(req);
  const goal = await ownedGoal(userId, req.params.id as string);
  const { action } = settleAutoSaveSchema.parse(req.body);
  await settleAutoSave(userId, goal, action);
  send(res, 200, await goalView(userId, goal.id), action === "save" ? "Saved" : "Skipped");
});

// Ending a lock early is allowed but deliberate, and stays on the record.
financeRouter.post("/goals/:id/break-lock", async (req, res) => {
  const userId = requireUserId(req);
  const goal = await ownedGoal(userId, req.params.id as string);
  if (!isLocked(goal, new Date())) throw createApiError(400, "This goal isn't locked");
  await prisma.savingsGoal.update({ where: { id: goal.id }, data: { lockBrokenAt: new Date() } });
  send(res, 200, await goalView(userId, goal.id), "Lock broken");
});

financeRouter.delete("/goals/:id", async (req, res) => {
  const userId = requireUserId(req);
  const goal = await ownedGoal(userId, req.params.id as string);
  if (isLocked(goal, new Date())) throw createApiError(400, `This goal is locked until ${toDateKey(goal.lockedUntil!)}`);
  await prisma.savingsGoal.delete({ where: { id: goal.id } });
  send(res, 200, { id: goal.id }, "Savings goal deleted");
});

export default financeRouter;
