import { apiRequest } from "./client";

// Finance pillar (D15, D16). Amounts are integer minor units.

export type AccountType = "CASH" | "CHECKING" | "SAVINGS" | "CREDIT_CARD" | "INVESTMENT" | "LOAN" | "OTHER";
export type TxnKind = "INCOME" | "EXPENSE" | "TRANSFER";

/** "MANUAL" today; a ledger partner's records will carry its own provider later. */
type Sourced = { provider: string; externalId: string | null };

export type FinanceAccount = Sourced & {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalanceMinor: number;
  balanceMinor: number;
  pendingMinor: number;
  archivedAt: string | null;
};

export type FinanceCategory = { id: string; name: string; kind: "INCOME" | "EXPENSE"; color: string };

export type FinanceTxn = Sourced & {
  id: string;
  kind: TxnKind;
  accountId: string;
  transferAccountId: string | null;
  categoryId: string | null;
  amountMinor: number;
  date: string;
  description: string;
  /** Who the money went to or came from (a bank, person or shop), if given. */
  counterparty: string | null;
  notes: string | null;
  status: "PENDING" | "POSTED";
};

export type TxnInput = {
  kind: TxnKind;
  accountId: string;
  amountMinor: number;
  date: string;
  description: string;
  categoryId?: string;
  transferAccountId?: string;
  counterparty?: string;
  /** Money sent to someone else's account: filed as an expense under "Transfers out". */
  transferOut?: boolean;
  notes?: string;
};

export type BudgetStatus = {
  id: string;
  categoryId: string;
  categoryName: string;
  color: string;
  currency: string;
  amountMinor: number;
  spentMinor: number;
  remainingMinor: number;
  ratio: number;
  over: boolean;
};

export type FinanceSummary = {
  month: string;
  currencies: {
    currency: string;
    netWorthMinor: number;
    incomeMinor: number;
    expenseMinor: number;
    netMinor: number;
    spending: { categoryId: string | null; name: string; color: string; spentMinor: number }[];
  }[];
  budgets: BudgetStatus[];
};

export type SavingsGoal = {
  id: string;
  name: string;
  currency: string;
  targetMinor: number;
  savedMinor: number;
  progressMinor: number;
  ratio: number;
  reached: boolean;
  targetDate: string | null;
  accountId: string | null;
  /** Locked savings: no lowering, archiving or withdrawing until this date (unless broken). */
  lockedUntil: string | null;
  lockBrokenAt: string | null;
  locked: boolean;
  autoSaveAmountMinor: number | null;
  autoSaveEvery: AutoSaveEvery | null;
  autoSaveMode: AutoSaveMode | null;
  autoSaveStart: string | null;
  autoSaveNext: string | null;
  autoSaveFromId: string | null;
  /** A REMIND auto-save waiting for "Saved it": its date. */
  autoSaveDue: string | null;
};

export type AutoSaveEvery = "DAILY" | "WEEKLY" | "MONTHLY";
export type AutoSaveMode = "REMIND" | "RECORD";
export type AutoSaveRule = { amountMinor: number; every: AutoSaveEvery; mode: AutoSaveMode; start: string; fromAccountId?: string | null };
export type GoalUpdate = {
  name?: string;
  targetMinor?: number;
  savedMinor?: number;
  archived?: boolean;
  lockedUntil?: string | null;
  autoSave?: AutoSaveRule | null;
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  CASH: "Cash",
  CHECKING: "Current / checking",
  SAVINGS: "Savings",
  CREDIT_CARD: "Credit card",
  INVESTMENT: "Investment",
  LOAN: "Loan",
  OTHER: "Other",
};

export const financeApi = {
  summary: (token: string, month?: string) => apiRequest<FinanceSummary>(`/finance/summary${month ? `?month=${month}` : ""}`, { token }),
  accounts: {
    list: (token: string) => apiRequest<FinanceAccount[]>("/finance/accounts", { token }),
    create: (token: string, body: { name: string; type: AccountType; currency: string; openingBalanceMinor?: number }) =>
      apiRequest<FinanceAccount>("/finance/accounts", { method: "POST", token, body }),
    archive: (token: string, id: string) => apiRequest<{ id: string }>(`/finance/accounts/${id}/archive`, { method: "POST", token }),
    remove: (token: string, id: string) => apiRequest<{ id: string }>(`/finance/accounts/${id}`, { method: "DELETE", token }),
  },
  categories: {
    list: (token: string) => apiRequest<FinanceCategory[]>("/finance/categories", { token }),
  },
  counterparties: (token: string) => apiRequest<string[]>("/finance/counterparties", { token }),
  transactions: {
    list: (token: string, query = "") => apiRequest<FinanceTxn[]>(`/finance/transactions${query}`, { token }),
    create: (token: string, body: TxnInput) => apiRequest<FinanceTxn>("/finance/transactions", { method: "POST", token, body }),
    remove: (token: string, id: string) => apiRequest<{ id: string }>(`/finance/transactions/${id}`, { method: "DELETE", token }),
  },
  budgets: {
    save: (token: string, body: { categoryId: string; amountMinor: number; currency: string }) =>
      apiRequest<unknown>("/finance/budgets", { method: "POST", token, body }),
    remove: (token: string, id: string) => apiRequest<{ id: string }>(`/finance/budgets/${id}`, { method: "DELETE", token }),
  },
  goals: {
    list: (token: string) => apiRequest<SavingsGoal[]>("/finance/goals", { token }),
    create: (
      token: string,
      body: { name: string; targetMinor: number; currency: string; savedMinor?: number; accountId?: string; targetDate?: string; lockedUntil?: string; autoSave?: AutoSaveRule },
    ) => apiRequest<SavingsGoal>("/finance/goals", { method: "POST", token, body }),
    update: (token: string, id: string, body: GoalUpdate) => apiRequest<SavingsGoal>(`/finance/goals/${id}`, { method: "PATCH", token, body }),
    contribute: (token: string, id: string, body: { amountMinor: number; fromAccountId?: string }) =>
      apiRequest<SavingsGoal>(`/finance/goals/${id}/contribute`, { method: "POST", token, body }),
    settleAutoSave: (token: string, id: string, action: "save" | "skip") =>
      apiRequest<SavingsGoal>(`/finance/goals/${id}/auto-save`, { method: "POST", token, body: { action } }),
    breakLock: (token: string, id: string) => apiRequest<SavingsGoal>(`/finance/goals/${id}/break-lock`, { method: "POST", token }),
    remove: (token: string, id: string) => apiRequest<{ id: string }>(`/finance/goals/${id}`, { method: "DELETE", token }),
  },
};
