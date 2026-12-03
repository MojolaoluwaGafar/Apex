// The add-transaction form: From is always one of your accounts; To can be
// another of your accounts or a bank/person you type (2026-12-03 feedback).
import { describe, expect, it } from "vitest";
import { SOMEONE_ELSE, buildTxnInput, flowLabel, type TxnDraft } from "./txnForm";

const draft = (over: Partial<TxnDraft>): TxnDraft => ({
  kind: "EXPENSE",
  accountId: "kuda",
  to: "",
  party: "",
  amountMinor: 500_000,
  categoryId: "",
  date: "2026-12-03",
  description: "",
  fallback: "Expense",
  ...over,
});

describe("buildTxnInput", () => {
  it("sends money to someone else's bank as an expense filed under Transfers out", () => {
    expect(buildTxnInput(draft({ kind: "TRANSFER", to: SOMEONE_ELSE, party: "  GTBank – Tunde " }))).toEqual({
      input: { kind: "EXPENSE", accountId: "kuda", amountMinor: 500_000, date: "2026-12-03", counterparty: "GTBank – Tunde", transferOut: true, description: "To GTBank – Tunde" },
    });
  });

  it("needs a name when sending to someone else", () => {
    expect(buildTxnInput(draft({ kind: "TRANSFER", to: SOMEONE_ELSE, party: " " }))).toEqual({ error: "Type the bank or person the money went to." });
  });

  it("moves money between your own accounts as a transfer, with no party", () => {
    expect(buildTxnInput(draft({ kind: "TRANSFER", to: "savings", party: "ignored" }))).toEqual({
      input: { kind: "TRANSFER", accountId: "kuda", amountMinor: 500_000, date: "2026-12-03", transferAccountId: "savings", description: "Transfer" },
    });
    expect(buildTxnInput(draft({ kind: "TRANSFER", to: "" }))).toEqual({ error: "Pick where the money goes." });
  });

  it("records who an expense went to and who income came from", () => {
    const exp = buildTxnInput(draft({ party: "Shoprite", categoryId: "groceries" }));
    expect(exp).toEqual({ input: expect.objectContaining({ kind: "EXPENSE", counterparty: "Shoprite", categoryId: "groceries", description: "Shoprite" }) });
    const inc = buildTxnInput(draft({ kind: "INCOME", party: "Acme Ltd", description: "November salary" }));
    expect(inc).toEqual({ input: expect.objectContaining({ kind: "INCOME", counterparty: "Acme Ltd", description: "November salary" }) });
  });

  it("leaves the party out when none is typed", () => {
    const r = buildTxnInput(draft({ fallback: "Groceries" }));
    expect(r).toEqual({ input: { kind: "EXPENSE", accountId: "kuda", amountMinor: 500_000, date: "2026-12-03", description: "Groceries" } });
  });
});

describe("flowLabel", () => {
  it("shows which way the money went", () => {
    expect(flowLabel({ kind: "EXPENSE", counterparty: "GTBank – Tunde" }, "Kuda", undefined)).toBe("Kuda → GTBank – Tunde");
    expect(flowLabel({ kind: "INCOME", counterparty: "Acme Ltd" }, "Kuda", undefined)).toBe("Acme Ltd → Kuda");
    expect(flowLabel({ kind: "TRANSFER", counterparty: null }, "Kuda", "Savings")).toBe("Kuda → Savings");
    expect(flowLabel({ kind: "EXPENSE", counterparty: null }, "Kuda", undefined)).toBe("Kuda");
  });
});
