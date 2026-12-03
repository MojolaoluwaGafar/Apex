import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { startOfDayUTC } from "../../shared/utils/dates.js";
import { isLocked } from "./finance.savings.js";
import { accountBalances, budgetProgress, monthKey, monthRange, summariseMonth } from "./finance.calc.js";

// Created the first time a user opens Finance, so budgets work straight away.
const DEFAULT_CATEGORIES: { name: string; kind: "INCOME" | "EXPENSE"; color: string }[] = [
  { name: "Groceries", kind: "EXPENSE", color: "#16a34a" },
  { name: "Eating out", kind: "EXPENSE", color: "#f97316" },
  { name: "Transport", kind: "EXPENSE", color: "#0284c7" },
  { name: "Rent & housing", kind: "EXPENSE", color: "#7c3aed" },
  { name: "Bills & utilities", kind: "EXPENSE", color: "#64748b" },
  { name: "Health", kind: "EXPENSE", color: "#e11d48" },
  { name: "Shopping", kind: "EXPENSE", color: "#db2777" },
  { name: "Entertainment", kind: "EXPENSE", color: "#d97706" },
  { name: "Education", kind: "EXPENSE", color: "#0d9488" },
  { name: "Giving", kind: "EXPENSE", color: "#ca8a04" },
  { name: "Other", kind: "EXPENSE", color: "#78716c" },
  { name: "Salary", kind: "INCOME", color: "#059669" },
  { name: "Freelance", kind: "INCOME", color: "#0891b2" },
  { name: "Gifts", kind: "INCOME", color: "#c026d3" },
  { name: "Other income", kind: "INCOME", color: "#78716c" },
];

export async function ensureDefaultCategories(userId: string) {
  const count = await prisma.financeCategory.count({ where: { userId } });
  if (count > 0) return;
  await prisma.financeCategory.createMany({ data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })), skipDuplicates: true });
}

/** The "Transfers out" expense category, created the first time someone sends money out. */
export async function transfersOutCategoryId(userId: string): Promise<string> {
  const c = await prisma.financeCategory.upsert({
    where: { userId_kind_name: { userId, kind: "EXPENSE", name: TRANSFERS_OUT } },
    update: { archivedAt: null },
    create: { userId, kind: "EXPENSE", name: TRANSFERS_OUT, color: "#64748b" },
  });
  return c.id;
}

export const TRANSFERS_OUT = "Transfers out";

// ── Ownership (anything not yours reads as "not found") ───────────────

export async function ownedAccount(userId: string, id: string) {
  const a = await prisma.financeAccount.findUnique({ where: { id } });
  if (!a || a.userId !== userId) throw createApiError(404, "Account not found");
  return a;
}

export async function ownedCategory(userId: string, id: string) {
  const c = await prisma.financeCategory.findUnique({ where: { id } });
  if (!c || c.userId !== userId) throw createApiError(404, "Category not found");
  return c;
}

export async function ownedTransaction(userId: string, id: string) {
  const t = await prisma.financeTransaction.findUnique({ where: { id } });
  if (!t || t.userId !== userId) throw createApiError(404, "Transaction not found");
  return t;
}

export async function ownedBudget(userId: string, id: string) {
  const b = await prisma.budget.findUnique({ where: { id } });
  if (!b || b.userId !== userId) throw createApiError(404, "Budget not found");
  return b;
}

export async function ownedGoal(userId: string, id: string) {
  const g = await prisma.savingsGoal.findUnique({ where: { id } });
  if (!g || g.userId !== userId) throw createApiError(404, "Savings goal not found");
  return g;
}

/**
 * Records that come from a ledger partner are the partner's to change (D16).
 * Every record is MANUAL today, so this only guards the seam for later.
 */
export function assertManual(record: { provider: string }) {
  if (record.provider !== "MANUAL") throw createApiError(409, "This is synced from your provider and can't be edited in Apex");
}

// ── Balances and summaries (computed on read, D5) ────────────────────

export async function listAccountsWithBalances(userId: string, includeArchived = false) {
  const [accounts, rows] = await Promise.all([
    prisma.financeAccount.findMany({
      where: { userId, ...(includeArchived ? {} : { archivedAt: null }) },
      orderBy: { createdAt: "asc" },
    }),
    prisma.financeTransaction.groupBy({
      by: ["accountId", "transferAccountId", "kind", "status"],
      where: { userId },
      _sum: { amountMinor: true },
    }),
  ]);
  const balances = accountBalances(
    accounts,
    rows.map((r) => ({ ...r, amountMinor: r._sum.amountMinor ?? 0n })),
  );
  return accounts.map((a) => ({
    ...a,
    balanceMinor: balances.get(a.id)?.postedMinor ?? a.openingBalanceMinor,
    pendingMinor: balances.get(a.id)?.pendingMinor ?? 0n,
  }));
}

export const currentMonth = () => monthKey(new Date());

export async function monthSummary(userId: string, month = currentMonth()) {
  const { from, to } = monthRange(month);
  const [txns, accounts, categories, budgets] = await Promise.all([
    prisma.financeTransaction.findMany({
      where: { userId, date: { gte: from, lt: to }, kind: { not: "TRANSFER" } },
      select: { kind: true, amountMinor: true, categoryId: true, account: { select: { currency: true } } },
    }),
    listAccountsWithBalances(userId),
    prisma.financeCategory.findMany({ where: { userId }, select: { id: true, name: true, color: true } }),
    prisma.budget.findMany({ where: { userId }, include: { category: { select: { name: true, color: true } } }, orderBy: { createdAt: "asc" } }),
  ]);

  const summaries = summariseMonth(txns.map((t) => ({ kind: t.kind, amountMinor: t.amountMinor, categoryId: t.categoryId, currency: t.account.currency })));
  const category = new Map(categories.map((c) => [c.id, c]));

  // Net worth per currency: every active account, including what's owed.
  const netWorth = new Map<string, bigint>();
  for (const a of accounts) netWorth.set(a.currency, (netWorth.get(a.currency) ?? 0n) + a.balanceMinor);
  const currencies = [...new Set([...netWorth.keys(), ...summaries.map((s) => s.currency)])].sort();

  const spentIn = (categoryId: string, currency: string) =>
    summaries.find((s) => s.currency === currency)?.spending.find((x) => x.categoryId === categoryId)?.spentMinor ?? 0n;

  return {
    month,
    currencies: currencies.map((currency) => {
      const s = summaries.find((x) => x.currency === currency);
      return {
        currency,
        netWorthMinor: netWorth.get(currency) ?? 0n,
        incomeMinor: s?.incomeMinor ?? 0n,
        expenseMinor: s?.expenseMinor ?? 0n,
        netMinor: s?.netMinor ?? 0n,
        spending: (s?.spending ?? []).map((x) => ({
          ...x,
          name: x.categoryId ? (category.get(x.categoryId)?.name ?? "Deleted category") : "Uncategorised",
          color: x.categoryId ? (category.get(x.categoryId)?.color ?? "#78716c") : "#a8a29e",
        })),
      };
    }),
    budgets: budgets.map((b) => ({
      id: b.id,
      categoryId: b.categoryId,
      categoryName: b.category.name,
      color: b.category.color,
      currency: b.currency,
      amountMinor: b.amountMinor,
      ...budgetProgress(b.amountMinor, spentIn(b.categoryId, b.currency)),
    })),
  };
}

export async function listGoalsWithProgress(userId: string, now = new Date()) {
  const [goals, accounts] = await Promise.all([
    prisma.savingsGoal.findMany({ where: { userId, archivedAt: null }, orderBy: { createdAt: "asc" } }),
    listAccountsWithBalances(userId, true),
  ]);
  const balance = new Map(accounts.map((a) => [a.id, a.balanceMinor]));
  return goals.map((g) => {
    // A linked account's balance is the progress; otherwise the amount entered by hand.
    const linked = g.accountId ? balance.get(g.accountId) : undefined;
    const progressMinor = linked !== undefined ? (linked > 0n ? linked : 0n) : g.savedMinor;
    return {
      ...g,
      progressMinor,
      ratio: g.targetMinor > 0n ? Math.min(1, Math.round((Number(progressMinor) / Number(g.targetMinor)) * 1000) / 1000) : 0,
      reached: progressMinor >= g.targetMinor,
      locked: isLocked(g, now),
      // A REMIND auto-save waiting for a tap: its date, else null.
      autoSaveDue: g.autoSaveMode === "REMIND" && g.autoSaveNext && startOfDayUTC(g.autoSaveNext) <= startOfDayUTC(now) ? g.autoSaveNext : null,
    };
  });
}
