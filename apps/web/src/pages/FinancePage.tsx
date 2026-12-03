import { useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { ACCOUNT_TYPE_LABEL, financeApi, type AccountType, type BudgetStatus, type FinanceAccount, type SavingsGoal, type TxnKind } from "../api/finance";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { IconInfo, IconTarget } from "../components/icons";
import { COMMON_CURRENCIES, formatMoney, formatMoneyShort, parseMoney } from "../utils/money";
import { formatDay, todayInput } from "../utils/format";
import { SOMEONE_ELSE, buildTxnInput, flowLabel, isSendingOut } from "../features/finance/txnForm";

const loadSummary = (t: string) => financeApi.summary(t);
const loadAccounts = (t: string) => financeApi.accounts.list(t);
const loadCategories = (t: string) => financeApi.categories.list(t);
const loadTxns = (t: string) => financeApi.transactions.list(t, "?limit=40");
const loadGoals = (t: string) => financeApi.goals.list(t);
const loadParties = (t: string) => financeApi.counterparties(t);

const KIND_LABEL: Record<TxnKind, string> = { EXPENSE: "Spent", INCOME: "Received", TRANSFER: "Moved" };

/** Runs an async action, keeping its error next to the form that started it. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

export function FinancePage() {
  const { token } = useAuth();
  const summary = useResource(loadSummary);
  const accounts = useResource(loadAccounts);
  const categories = useResource(loadCategories);
  const txns = useResource(loadTxns);
  const goals = useResource(loadGoals);
  const refresh = () => Promise.all([summary.reload(), accounts.reload(), txns.reload(), goals.reload(), categories.reload()]);

  const accountList = useMemo(() => accounts.data ?? [], [accounts.data]);
  const currencies = summary.data?.currencies ?? [];
  const [currency, setCurrency] = useState<string | null>(null);
  const shown = currencies.find((c) => c.currency === currency) ?? currencies[0];
  const accountById = useMemo(() => new Map(accountList.map((a) => [a.id, a])), [accountList]);
  const categoryById = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);

  const removeTxn = async (id: string) => {
    if (!token || !window.confirm("Delete this transaction?")) return;
    await financeApi.transactions.remove(token, id);
    await refresh();
  };

  return (
    <>
      <PageHeader title="Finance" subtitle="Where your money comes from, where it goes, and what you're saving for." />

      <div className="notice" role="note">
        <IconInfo />
        <div>
          <strong>A tracker, not a wallet.</strong> Apex doesn&apos;t hold, move or connect to your money. Every balance here comes from what you enter.
        </div>
      </div>

      {accounts.isLoading && !accounts.data && <Loading />}
      {accounts.error && <ErrorText>{accounts.error}</ErrorText>}

      {accounts.data && accountList.length === 0 ? (
        <Card title="Start with an account">
          <p className="muted-note">Add where your money lives: cash, a current account, savings, a card. You can add more later.</p>
          <AccountForm onDone={refresh} />
        </Card>
      ) : (
        accounts.data && (
          <>
            {currencies.length > 1 && (
              <div className="filter-chips" role="group" aria-label="Currency">
                {currencies.map((c) => (
                  <button key={c.currency} type="button" className="filter-chip" aria-pressed={shown?.currency === c.currency} onClick={() => setCurrency(c.currency)}>
                    {c.currency}
                  </button>
                ))}
              </div>
            )}
            {shown && (
              <StatGrid>
                <StatTile label="Net worth" value={formatMoneyShort(shown.netWorthMinor, shown.currency)} hint="All accounts, minus what's owed" />
                <StatTile label="Income" value={formatMoneyShort(shown.incomeMinor, shown.currency)} hint="This month" />
                <StatTile label="Spent" value={formatMoneyShort(shown.expenseMinor, shown.currency)} hint="This month" />
                <StatTile label="Left over" value={formatMoneyShort(shown.netMinor, shown.currency, { signed: true })} hint="Income minus spending" />
              </StatGrid>
            )}

            <Columns
              main={
                <>
                  <Card title="Add a transaction">
                    <TransactionForm accounts={accountList} categories={categories.data ?? []} onDone={refresh} />
                  </Card>
                  <Card title="Recent transactions">
                    {txns.data?.length === 0 && <Empty>Nothing recorded yet. Add your first one above.</Empty>}
                    <EntryList>
                      {txns.data?.map((t) => {
                        const acct = accountById.get(t.accountId);
                        const cur = acct?.currency ?? "USD";
                        const cat = t.categoryId ? categoryById.get(t.categoryId) : undefined;
                        const to = t.transferAccountId ? accountById.get(t.transferAccountId) : undefined;
                        return (
                          <EntryRow
                            key={t.id}
                            title={
                              <span className="txn-title">
                                <span>{t.description}</span>
                                <span className={`txn-amount txn-${t.kind.toLowerCase()}`}>
                                  {t.kind === "INCOME" ? "+" : t.kind === "EXPENSE" ? "−" : ""}
                                  {formatMoney(t.amountMinor, cur)}
                                </span>
                              </span>
                            }
                            meta={[
                              formatDay(t.date),
                              KIND_LABEL[t.kind],
                              flowLabel(t, acct?.name, to?.name),
                              cat?.name,
                              t.status === "PENDING" ? "pending" : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                            detail={t.notes}
                            onDelete={() => void removeTxn(t.id)}
                          />
                        );
                      })}
                    </EntryList>
                  </Card>
                </>
              }
              side={
                <>
                  <AccountsCard accounts={accountList} onDone={refresh} />
                  <BudgetsCard
                    budgets={(summary.data?.budgets ?? []).filter((b) => !shown || b.currency === shown.currency)}
                    categories={(categories.data ?? []).filter((c) => c.kind === "EXPENSE")}
                    currency={shown?.currency ?? accountList[0]?.currency ?? "USD"}
                    onDone={refresh}
                  />
                  {shown && shown.spending.length > 0 && (
                    <Card title="Spending by category" aside="This month">
                      <div className="spend-bars">
                        {shown.spending.map((s) => (
                          <div key={s.categoryId ?? "none"} className="spend-row" style={{ "--tag": s.color } as CSSProperties}>
                            <div className="spend-label">
                              <span>{s.name}</span>
                              <span className="num">{formatMoney(s.spentMinor, shown.currency)}</span>
                            </div>
                            <div className="progress" aria-hidden>
                              <span style={{ width: `${(s.spentMinor / (shown.spending[0]?.spentMinor || 1)) * 100}%`, background: s.color }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                  <GoalsCard goals={goals.data ?? []} accounts={accountList} onDone={refresh} />
                </>
              }
            />
          </>
        )
      )}
    </>
  );
}

// ── Accounts ─────────────────────────────────────────────────────────

function AccountForm({ onDone }: { onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ name: "", type: "CHECKING" as AccountType, currency: "NGN", opening: "" });
  const { busy, error, setError, run } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const currency = form.currency.trim().toUpperCase();
    const opening = form.opening.trim() ? parseMoney(form.opening, currency) : 0;
    if (opening === null) return setError("Enter the starting balance as a number, e.g. 25000 or 25000.50");
    // Money owed on a card or loan is a negative balance.
    const signed = (form.type === "CREDIT_CARD" || form.type === "LOAN") && opening > 0 ? -opening : opening;
    const ok = await run(() => financeApi.accounts.create(token, { name: form.name, type: form.type, currency, openingBalanceMinor: signed }));
    if (ok) {
      setForm({ ...form, name: "", opening: "" });
      await onDone();
    }
  };

  return (
    <FormGrid onSubmit={submit}>
      <Field label="Name">
        <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. GTBank current" />
      </Field>
      <Field label="Type">
        <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AccountType })}>
          {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </Field>
      <Field label="Currency">
        <input list="currency-list" required maxLength={3} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} />
        <datalist id="currency-list">
          {COMMON_CURRENCIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <Field label={form.type === "CREDIT_CARD" || form.type === "LOAN" ? "Amount owed now" : "Balance now"}>
        <input inputMode="decimal" value={form.opening} onChange={(e) => setForm({ ...form, opening: e.target.value })} placeholder="0.00" />
      </Field>
      <SubmitRow busy={busy} label="Add account" error={error} />
    </FormGrid>
  );
}

function AccountsCard({ accounts, onDone }: { accounts: FinanceAccount[]; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [adding, setAdding] = useState(false);
  const archive = async (a: FinanceAccount) => {
    if (!token || !window.confirm(`Archive "${a.name}"? Its transactions stay in your history.`)) return;
    await financeApi.accounts.archive(token, a.id);
    await onDone();
  };
  return (
    <Card
      title="Accounts"
      aside={
        <button type="button" className="link" onClick={() => setAdding((v) => !v)}>
          {adding ? "Close" : "Add"}
        </button>
      }
    >
      <EntryList>
        {accounts.map((a) => (
          <EntryRow
            key={a.id}
            title={
              <span className="txn-title">
                <span>{a.name}</span>
                <span className={`txn-amount ${a.balanceMinor < 0 ? "txn-expense" : ""}`}>{formatMoney(a.balanceMinor, a.currency)}</span>
              </span>
            }
            meta={[ACCOUNT_TYPE_LABEL[a.type], a.pendingMinor ? `${formatMoney(a.pendingMinor, a.currency, { signed: true })} pending` : null].filter(Boolean).join(" · ")}
            onDelete={() => void archive(a)}
          />
        ))}
      </EntryList>
      {adding && <AccountForm onDone={async () => { setAdding(false); await onDone(); }} />}
    </Card>
  );
}

// ── Transactions ─────────────────────────────────────────────────────

function TransactionForm({ accounts, categories, onDone }: { accounts: FinanceAccount[]; categories: { id: string; name: string; kind: string }[]; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [kind, setKind] = useState<TxnKind>("EXPENSE");
  const [form, setForm] = useState({ accountId: accounts[0]?.id ?? "", to: "", party: "", amount: "", categoryId: "", date: todayInput(), description: "" });
  const { busy, error, setError, run } = useAction();
  const parties = useResource(loadParties);
  const account = accounts.find((a) => a.id === form.accountId) ?? accounts[0];
  const targets = accounts.filter((a) => a.id !== account?.id && a.currency === account?.currency);
  const cats = categories.filter((c) => c.kind === kind);
  const sendingOut = isSendingOut({ kind, to: form.to });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token || !account) return;
    const amountMinor = parseMoney(form.amount, account.currency);
    if (!amountMinor || amountMinor <= 0) return setError("Enter an amount above 0, e.g. 4500 or 4500.50");
    const built = buildTxnInput({
      ...form,
      kind,
      accountId: account.id,
      amountMinor,
      fallback: cats.find((c) => c.id === form.categoryId)?.name ?? KIND_LABEL[kind],
    });
    if ("error" in built) return setError(built.error);
    const ok = await run(() => financeApi.transactions.create(token, built.input));
    if (ok) {
      setForm({ ...form, amount: "", description: "", party: "" });
      await Promise.all([onDone(), parties.reload()]);
    }
  };

  const accountSelect = (
    <select value={account?.id ?? ""} onChange={(e) => setForm({ ...form, accountId: e.target.value, to: "" })}>
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
      ))}
    </select>
  );
  // Free text with suggestions from banks, people and shops you've used before.
  const partyInput = (placeholder: string, required = false) => (
    <>
      <input value={form.party} onChange={(e) => setForm({ ...form, party: e.target.value })} placeholder={placeholder} list="txn-parties" maxLength={120} required={required} autoComplete="off" />
      <datalist id="txn-parties">
        {(parties.data ?? []).map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
    </>
  );

  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Type">
        {(["EXPENSE", "INCOME", "TRANSFER"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setForm({ ...form, categoryId: "", to: "" }); }}>
            {k === "EXPENSE" ? "Expense" : k === "INCOME" ? "Income" : "Transfer"}
          </button>
        ))}
      </div>
      <FormGrid onSubmit={submit}>
        <Field label={`Amount${account ? ` (${account.currency})` : ""}`}>
          <input required inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0.00" autoFocus={false} />
        </Field>
        {kind === "INCOME" ? (
          <>
            <Field label="From">{partyInput("Employer, bank or person (optional)")}</Field>
            <Field label="To">{accountSelect}</Field>
          </>
        ) : (
          <>
            <Field label="From">{accountSelect}</Field>
            {kind === "EXPENSE" ? (
              <Field label="To">{partyInput("Shop, bank or person (optional)")}</Field>
            ) : (
              <Field label="To">
                <select value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>
                  <option value="">Choose where it goes</option>
                  {targets.length > 0 && (
                    <optgroup label="Your accounts">
                      {targets.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </optgroup>
                  )}
                  <option value={SOMEONE_ELSE}>Someone else…</option>
                </select>
              </Field>
            )}
          </>
        )}
        {sendingOut && <Field label="Bank or person">{partyInput("e.g. GTBank – Tunde", true)}</Field>}
        {kind !== "TRANSFER" && (
          <Field label="Category">
            <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">None</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Date">
          <input type="date" value={form.date} max={todayInput()} onChange={(e) => setForm({ ...form, date: e.target.value || todayInput() })} />
        </Field>
        <Field label="Description" wide>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={kind === "INCOME" ? "e.g. November salary" : kind === "EXPENSE" ? "e.g. Weekly shop" : sendingOut ? "e.g. Rent share" : "e.g. Monthly savings"} maxLength={200} />
        </Field>
        {sendingOut && <p className="form-note">Counts as spending, under “Transfers out”.</p>}
        <SubmitRow busy={busy} label={kind === "EXPENSE" ? "Add expense" : kind === "INCOME" ? "Add income" : sendingOut ? "Record money sent" : "Add transfer"} error={error} />
      </FormGrid>
    </>
  );
}

// ── Budgets ──────────────────────────────────────────────────────────

function BudgetsCard({
  budgets,
  categories,
  currency,
  onDone,
}: {
  budgets: BudgetStatus[];
  categories: { id: string; name: string }[];
  currency: string;
  onDone: () => Promise<unknown>;
}) {
  const { token } = useAuth();
  const [form, setForm] = useState({ categoryId: "", amount: "" });
  const { busy, error, setError, run } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    if (!form.categoryId) return setError("Pick a category.");
    const amountMinor = parseMoney(form.amount, currency);
    if (!amountMinor || amountMinor <= 0) return setError("Enter a monthly limit above 0.");
    const ok = await run(() => financeApi.budgets.save(token, { categoryId: form.categoryId, amountMinor, currency }));
    if (ok) {
      setForm({ categoryId: "", amount: "" });
      await onDone();
    }
  };

  const remove = async (id: string) => {
    if (!token) return;
    await financeApi.budgets.remove(token, id);
    await onDone();
  };

  return (
    <Card title="Monthly budgets" aside={currency}>
      {budgets.length === 0 && <Empty>Set a limit for the categories you want to keep an eye on.</Empty>}
      {budgets.map((b) => (
        <div key={b.id} className="budget-row">
          <div className="spend-label">
            <span>{b.categoryName}</span>
            <span className={b.over ? "num budget-over" : "num"}>
              {formatMoney(b.spentMinor, b.currency)} / {formatMoney(b.amountMinor, b.currency)}
            </span>
          </div>
          <div className="progress" aria-hidden>
            <span style={{ width: `${Math.min(1, b.ratio) * 100}%`, ...(b.over ? { background: "var(--danger)" } : {}) }} />
          </div>
          <div className="budget-meta">
            <span>{b.over ? `Over by ${formatMoney(-b.remainingMinor, b.currency)}` : `${formatMoney(b.remainingMinor, b.currency)} left`}</span>
            <button type="button" className="link" onClick={() => void remove(b.id)}>Remove</button>
          </div>
        </div>
      ))}
      <form onSubmit={submit} className="inline-form">
        <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} aria-label="Budget category" style={{ flex: "1 1 0", minWidth: 0 }}>
          <option value="">Category…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <input inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Limit" aria-label="Monthly limit" style={{ flex: "1 1 0", minWidth: 0 }} />
        <button type="submit" className="btn btn-primary" disabled={busy}>Set</button>
      </form>
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}

// ── Savings goals ────────────────────────────────────────────────────

function GoalsCard({ goals, accounts, onDone }: { goals: SavingsGoal[]; accounts: FinanceAccount[]; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ name: "", target: "", accountId: "", currency: accounts[0]?.currency ?? "NGN" });
  const [adding, setAdding] = useState(false);
  const { busy, error, setError, run } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const linked = accounts.find((a) => a.id === form.accountId);
    const currency = linked?.currency ?? form.currency;
    const targetMinor = parseMoney(form.target, currency);
    if (!targetMinor || targetMinor <= 0) return setError("Enter a target above 0.");
    const ok = await run(() => financeApi.goals.create(token, { name: form.name, targetMinor, currency, ...(linked ? { accountId: linked.id } : {}) }));
    if (ok) {
      setForm({ ...form, name: "", target: "" });
      setAdding(false);
      await onDone();
    }
  };

  const addSaved = async (g: SavingsGoal) => {
    if (!token) return;
    const input = window.prompt(`Add to "${g.name}" (${g.currency})`, "");
    if (!input) return;
    const minor = parseMoney(input, g.currency);
    if (minor === null) return window.alert("That isn't an amount.");
    await financeApi.goals.update(token, g.id, { savedMinor: Math.max(0, g.savedMinor + minor) });
    await onDone();
  };

  const remove = async (g: SavingsGoal) => {
    if (!token || !window.confirm(`Delete the goal "${g.name}"?`)) return;
    await financeApi.goals.remove(token, g.id);
    await onDone();
  };

  return (
    <Card
      title="Savings goals"
      icon={<IconTarget />}
      aside={
        <button type="button" className="link" onClick={() => setAdding((v) => !v)}>
          {adding ? "Close" : "Add"}
        </button>
      }
    >
      {goals.length === 0 && !adding && <Empty>Saving for something? Add a goal and link it to a savings account to track it automatically.</Empty>}
      {goals.map((g) => (
        <div key={g.id} className="budget-row">
          <div className="spend-label">
            <span>{g.reached ? "✓ " : ""}{g.name}</span>
            <span className="num">{formatMoney(g.progressMinor, g.currency)} / {formatMoney(g.targetMinor, g.currency)}</span>
          </div>
          <div className="progress" aria-hidden>
            <span style={{ width: `${g.ratio * 100}%`, ...(g.reached ? { background: "var(--success)" } : {}) }} />
          </div>
          <div className="budget-meta">
            <span>{g.accountId ? `Tracks ${accounts.find((a) => a.id === g.accountId)?.name ?? "an archived account"}` : "Updated by hand"}</span>
            <span style={{ display: "flex", gap: 10 }}>
              {!g.accountId && <button type="button" className="link" onClick={() => void addSaved(g)}>Add money</button>}
              <button type="button" className="link" onClick={() => void remove(g)}>Delete</button>
            </span>
          </div>
        </div>
      ))}
      {adding && (
        <FormGrid onSubmit={submit}>
          <Field label="Goal" wide>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Emergency fund" maxLength={60} />
          </Field>
          <Field label="Target">
            <input required inputMode="decimal" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="Track an account">
            <select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
              <option value="">No, update by hand</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
              ))}
            </select>
          </Field>
          <SubmitRow busy={busy} label="Add goal" error={error} />
        </FormGrid>
      )}
    </Card>
  );
}
