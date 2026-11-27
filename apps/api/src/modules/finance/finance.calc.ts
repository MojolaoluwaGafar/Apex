// Pure money maths for the Finance pillar (D16). Amounts are bigint minor
// units; nothing here is stored (D5).

import type { TransactionKind, TransactionStatus } from "@prisma/client";

/** One grouped row of transactions: the sum of amounts for that combination. */
export type FlowRow = {
  accountId: string;
  transferAccountId: string | null;
  kind: TransactionKind;
  status: TransactionStatus;
  amountMinor: bigint;
};

export type Balance = { postedMinor: bigint; pendingMinor: bigint };

/**
 * Balance per account: opening balance, plus income, minus expenses, minus
 * transfers out, plus transfers in. Pending transactions are kept apart so a
 * real ledger's "available" vs "pending" maps straight on later.
 */
export function accountBalances(accounts: { id: string; openingBalanceMinor: bigint }[], rows: FlowRow[]): Map<string, Balance> {
  const out = new Map<string, Balance>(accounts.map((a) => [a.id, { postedMinor: a.openingBalanceMinor, pendingMinor: 0n }]));
  const add = (id: string | null, status: TransactionStatus, delta: bigint) => {
    const b = id ? out.get(id) : undefined;
    if (!b) return;
    if (status === "POSTED") b.postedMinor += delta;
    else b.pendingMinor += delta;
  };
  for (const r of rows) {
    if (r.kind === "INCOME") add(r.accountId, r.status, r.amountMinor);
    else if (r.kind === "EXPENSE") add(r.accountId, r.status, -r.amountMinor);
    else {
      add(r.accountId, r.status, -r.amountMinor);
      add(r.transferAccountId, r.status, r.amountMinor);
    }
  }
  return out;
}

/** "YYYY-MM" → [first day, first day of next month), in UTC (D6). */
export function monthRange(month: string): { from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new Error(`Bad month: ${month}`);
  const year = Number(m[1]);
  const index = Number(m[2]) - 1;
  if (index < 0 || index > 11) throw new Error(`Bad month: ${month}`);
  return { from: new Date(Date.UTC(year, index, 1)), to: new Date(Date.UTC(year, index + 1, 1)) };
}

export const monthKey = (d: Date) => d.toISOString().slice(0, 7);

export type MonthTxn = {
  kind: TransactionKind;
  amountMinor: bigint;
  currency: string;
  categoryId: string | null;
};

export type CurrencySummary = {
  currency: string;
  incomeMinor: bigint;
  expenseMinor: bigint;
  netMinor: bigint;
  /** Expense totals per category (null = uncategorised), largest first. */
  spending: { categoryId: string | null; spentMinor: bigint }[];
};

/** Income, spending and net for one month, per currency. Transfers are neither. */
export function summariseMonth(txns: MonthTxn[]): CurrencySummary[] {
  const by = new Map<string, { income: bigint; expense: bigint; cats: Map<string | null, bigint> }>();
  for (const t of txns) {
    if (t.kind === "TRANSFER") continue;
    const c = by.get(t.currency) ?? { income: 0n, expense: 0n, cats: new Map() };
    if (t.kind === "INCOME") c.income += t.amountMinor;
    else {
      c.expense += t.amountMinor;
      c.cats.set(t.categoryId, (c.cats.get(t.categoryId) ?? 0n) + t.amountMinor);
    }
    by.set(t.currency, c);
  }
  return [...by.entries()]
    .map(([currency, c]) => ({
      currency,
      incomeMinor: c.income,
      expenseMinor: c.expense,
      netMinor: c.income - c.expense,
      spending: [...c.cats.entries()]
        .map(([categoryId, spentMinor]) => ({ categoryId, spentMinor }))
        .sort((a, b) => (b.spentMinor > a.spentMinor ? 1 : b.spentMinor < a.spentMinor ? -1 : 0)),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

/** How much of a budget is used; `ratio` can exceed 1 when overspent. */
export function budgetProgress(limitMinor: bigint, spentMinor: bigint) {
  const remainingMinor = limitMinor - spentMinor;
  const ratio = limitMinor > 0n ? Number(spentMinor) / Number(limitMinor) : 0;
  return { spentMinor, remainingMinor, ratio: Math.round(ratio * 1000) / 1000, over: spentMinor > limitMinor };
}

/** Deep-copies a value, turning bigints into numbers so it can be sent as JSON. */
export function toPlain<T>(value: T): unknown {
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(toPlain);
  return Object.fromEntries(Object.entries(value as object).map(([k, v]) => [k, toPlain(v)]));
}
