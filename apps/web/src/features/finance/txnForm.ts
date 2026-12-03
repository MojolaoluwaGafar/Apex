import type { TxnInput, TxnKind } from "../../api/finance";

/** In the Transfer tab's "To" list: send to an account that isn't yours. */
export const SOMEONE_ELSE = "__someone_else";

export type TxnDraft = {
  kind: TxnKind;
  /** Expense/Transfer: the account money leaves. Income: the account it arrives in. */
  accountId: string;
  /** Transfer: one of your accounts, or SOMEONE_ELSE. */
  to: string;
  /** Who else is involved: payee (expense, sending out) or payer (income). */
  party: string;
  amountMinor: number;
  categoryId: string;
  date: string;
  description: string;
  /** Fallback description when none is typed (e.g. the category's name). */
  fallback: string;
};

export function isSendingOut(d: Pick<TxnDraft, "kind" | "to">): boolean {
  return d.kind === "TRANSFER" && d.to === SOMEONE_ELSE;
}

/**
 * Turns the form into an API request, or explains what's missing.
 * Money sent to someone else's bank isn't a transfer between your accounts:
 * it leaves you, so it's recorded as an expense to that party, filed under
 * "Transfers out" (the API creates that category on first use).
 */
export function buildTxnInput(d: TxnDraft): { input: TxnInput } | { error: string } {
  const party = d.party.trim();
  const description = d.description.trim();
  const base = { accountId: d.accountId, amountMinor: d.amountMinor, date: d.date };

  if (isSendingOut(d)) {
    if (!party) return { error: "Type the bank or person the money went to." };
    return { input: { ...base, kind: "EXPENSE", counterparty: party, transferOut: true, description: description || `To ${party}` } };
  }
  if (d.kind === "TRANSFER") {
    if (!d.to) return { error: "Pick where the money goes." };
    return { input: { ...base, kind: "TRANSFER", transferAccountId: d.to, description: description || "Transfer" } };
  }
  return {
    input: {
      ...base,
      kind: d.kind,
      description: description || party || d.fallback,
      ...(d.categoryId ? { categoryId: d.categoryId } : {}),
      ...(party ? { counterparty: party } : {}),
    },
  };
}

/** "Kuda → GTBank – Tunde" for the transaction list. */
export function flowLabel(t: { kind: TxnKind; counterparty: string | null }, account: string | undefined, transferTo: string | undefined): string | undefined {
  const mine = account ?? "?";
  if (t.kind === "TRANSFER") return `${mine} → ${transferTo ?? "?"}`;
  if (!t.counterparty) return account;
  return t.kind === "INCOME" ? `${t.counterparty} → ${mine}` : `${mine} → ${t.counterparty}`;
}
