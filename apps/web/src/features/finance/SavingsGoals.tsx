import { useState, type FormEvent } from "react";
import { useAuth } from "../../context/AuthContext";
import { financeApi, type AutoSaveEvery, type AutoSaveMode, type FinanceAccount, type SavingsGoal } from "../../api/finance";
import { Card, Empty, ErrorText, Field, FormGrid, SubmitRow } from "../../components/ui";
import { IconTarget } from "../../components/icons";
import { formatMoney, minorDigits, parseMoney } from "../../utils/money";
import { todayInput } from "../../utils/format";
import { useAction } from "./useAction";
import { autoSaveLabel, lockLabel } from "./savings";

// ── Savings goals (D16), with PiggyVest-style locks and auto-save ─────

export function GoalsCard({ goals, accounts, onDone }: { goals: SavingsGoal[]; accounts: FinanceAccount[]; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ name: "", target: "", accountId: "", currency: accounts[0]?.currency ?? "NGN", lockedUntil: "" });
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error, setError, run } = useAction();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!token) return;
    const linked = accounts.find((a) => a.id === form.accountId);
    const currency = linked?.currency ?? form.currency;
    const targetMinor = parseMoney(form.target, currency);
    if (!targetMinor || targetMinor <= 0) return setError("Enter a target above 0.");
    const ok = await run(() =>
      financeApi.goals.create(token, {
        name: form.name,
        targetMinor,
        currency,
        ...(linked ? { accountId: linked.id } : {}),
        ...(form.lockedUntil ? { lockedUntil: form.lockedUntil } : {}),
      }),
    );
    if (ok) {
      setForm({ ...form, name: "", target: "", lockedUntil: "" });
      setAdding(false);
      await onDone();
    }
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
      {goals.length === 0 && !adding && <Empty>Saving for something? Add a goal, lock it until a date, and set up an auto-save.</Empty>}
      {goals.map((g) => (
        <GoalRow key={g.id} goal={g} accounts={accounts} open={open === g.id} onToggle={() => setOpen(open === g.id ? null : g.id)} onDone={onDone} />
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
                <option key={a.id} value={a.id}>
                  {a.name} · {a.currency}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Lock until (optional)" wide>
            <input type="date" min={todayInput()} value={form.lockedUntil} onChange={(e) => setForm({ ...form, lockedUntil: e.target.value })} />
          </Field>
          <SubmitRow busy={busy} label="Add goal" error={error} />
        </FormGrid>
      )}
    </Card>
  );
}

function GoalRow({ goal: g, accounts, open, onToggle, onDone }: { goal: SavingsGoal; accounts: FinanceAccount[]; open: boolean; onToggle: () => void; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const { busy, error, run } = useAction();
  const lock = lockLabel(g);
  const rule = autoSaveLabel(g, accounts);

  const act = async (action: () => Promise<unknown>) => {
    if (await run(action)) await onDone();
  };
  const remove = () => token && window.confirm(`Delete the goal "${g.name}"?`) && void act(() => financeApi.goals.remove(token, g.id));

  return (
    <div className="budget-row">
      <div className="spend-label">
        <span>
          {g.reached ? "✓ " : ""}
          {g.name}
        </span>
        <span className="num">
          {formatMoney(g.progressMinor, g.currency)} / {formatMoney(g.targetMinor, g.currency)}
        </span>
      </div>
      <div className="progress" aria-hidden>
        <span style={{ width: `${g.ratio * 100}%`, ...(g.reached ? { background: "var(--success)" } : {}) }} />
      </div>
      <div className="budget-meta">
        <span>{g.accountId ? `Tracks ${accounts.find((a) => a.id === g.accountId)?.name ?? "an archived account"}` : "Updated by hand"}</span>
        <span style={{ display: "flex", gap: 10 }}>
          <button type="button" className="link" onClick={onToggle} aria-expanded={open}>
            {open ? "Close" : "Manage"}
          </button>
          {!g.locked && (
            <button type="button" className="link" onClick={remove}>
              Delete
            </button>
          )}
        </span>
      </div>
      {(lock || rule) && (
        <div className="goal-tags">
          {lock && <span className={g.locked ? "goal-tag goal-tag-lock" : "goal-tag"}>{lock}</span>}
          {rule && <span className="goal-tag">Auto-save: {rule}</span>}
        </div>
      )}
      {g.autoSaveDue && g.autoSaveAmountMinor !== null && token && (
        <div className="goal-due">
          <span>Auto-save due: {formatMoney(g.autoSaveAmountMinor, g.currency)}</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void act(() => financeApi.goals.settleAutoSave(token, g.id, "save"))}>
              Saved it
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void act(() => financeApi.goals.settleAutoSave(token, g.id, "skip"))}>
              Skip
            </button>
          </span>
        </div>
      )}
      {error && !open && <ErrorText>{error}</ErrorText>}
      {open && <GoalManager goal={g} accounts={accounts} onDone={onDone} />}
    </div>
  );
}

/** Add money, lock or break the lock, and set or remove the auto-save rule. */
function GoalManager({ goal: g, accounts, onDone }: { goal: SavingsGoal; accounts: FinanceAccount[]; onDone: () => Promise<unknown> }) {
  const { token } = useAuth();
  const sources = accounts.filter((a) => a.id !== g.accountId && a.currency === g.currency);
  const [amount, setAmount] = useState("");
  const [from, setFrom] = useState(sources[0]?.id ?? "");
  const [lockDate, setLockDate] = useState(g.lockedUntil?.slice(0, 10) ?? "");
  const [rule, setRule] = useState({
    amount: g.autoSaveAmountMinor !== null ? String(g.autoSaveAmountMinor / 10 ** minorDigits(g.currency)) : "",
    every: (g.autoSaveEvery ?? "WEEKLY") as AutoSaveEvery,
    mode: (g.autoSaveMode ?? "REMIND") as AutoSaveMode,
    start: todayInput(),
    from: g.autoSaveFromId ?? sources[0]?.id ?? "",
  });
  const { busy, error, setError, run } = useAction();
  if (!token) return null;
  const act = async (action: () => Promise<unknown>) => {
    if (await run(action)) await onDone();
  };
  const needsSource = g.accountId !== null;

  const addMoney = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const minor = parseMoney(amount, g.currency);
    if (!minor || minor <= 0) return setError("Enter an amount above 0.");
    void act(() => financeApi.goals.contribute(token, g.id, { amountMinor: minor, ...(needsSource ? { fromAccountId: from } : {}) })).then(() => setAmount(""));
  };

  const saveRule = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const minor = parseMoney(rule.amount, g.currency);
    if (!minor || minor <= 0) return setError("Enter an auto-save amount above 0.");
    void act(() =>
      financeApi.goals.update(token, g.id, { autoSave: { amountMinor: minor, every: rule.every, mode: rule.mode, start: rule.start, ...(needsSource ? { fromAccountId: rule.from } : {}) } }),
    );
  };

  const breakLock = () => {
    if (!window.confirm(`Break the lock on "${g.name}" early? It stays on the goal's record.`)) return;
    void act(() => financeApi.goals.breakLock(token, g.id));
  };

  const sourceSelect = (value: string, onChange: (v: string) => void) => (
    <Field label="From">
      <select required value={value} onChange={(e) => onChange(e.target.value)}>
        {sources.length === 0 && <option value="">Add another {g.currency} account first</option>}
        {sources.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </Field>
  );

  return (
    <div className="goal-manager">
      <form className="form-grid" onSubmit={addMoney}>
        <Field label="Add money">
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
        </Field>
        {needsSource && sourceSelect(from, setFrom)}
        <div className="form-actions" style={{ gridColumn: "1 / -1" }}>
          <button type="submit" className="btn btn-secondary" disabled={busy}>
            Save it
          </button>
        </div>
      </form>

      <div className="goal-section">
        <div className="goal-section-title">Lock</div>
        {g.locked ? (
          <div className="goal-inline">
            <span className="stat-hint">Withdrawals, a lower target and deleting wait until the unlock date.</span>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={breakLock}>
              Break lock
            </button>
          </div>
        ) : (
          <form
            className="goal-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (lockDate) void act(() => financeApi.goals.update(token, g.id, { lockedUntil: lockDate }));
            }}
          >
            <input type="date" aria-label="Lock until" min={todayInput()} value={lockDate} onChange={(e) => setLockDate(e.target.value)} />
            <button type="submit" className="btn btn-secondary" disabled={busy || !lockDate}>
              Lock
            </button>
          </form>
        )}
      </div>

      <div className="goal-section">
        <div className="goal-section-title">Auto-save</div>
        <form className="form-grid" onSubmit={saveRule}>
          <Field label="Amount">
            <input inputMode="decimal" value={rule.amount} onChange={(e) => setRule({ ...rule, amount: e.target.value })} placeholder="0.00" />
          </Field>
          <Field label="How often">
            <select value={rule.every} onChange={(e) => setRule({ ...rule, every: e.target.value as AutoSaveEvery })}>
              <option value="DAILY">Every day</option>
              <option value="WEEKLY">Every week</option>
              <option value="MONTHLY">Every month</option>
            </select>
          </Field>
          <Field label="Starting">
            <input type="date" min={todayInput()} value={rule.start} onChange={(e) => setRule({ ...rule, start: e.target.value })} />
          </Field>
          {needsSource && sourceSelect(rule.from, (v) => setRule({ ...rule, from: v }))}
          <Field label="On each date" wide>
            <select value={rule.mode} onChange={(e) => setRule({ ...rule, mode: e.target.value as AutoSaveMode })}>
              <option value="REMIND">Remind me to save</option>
              <option value="RECORD">Record it (bank standing order)</option>
            </select>
          </Field>
          <div className="form-actions" style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-secondary" disabled={busy}>
              {g.autoSaveEvery ? "Update auto-save" : "Start auto-save"}
            </button>
            {g.autoSaveEvery && (
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void act(() => financeApi.goals.update(token, g.id, { autoSave: null }))}>
                Stop
              </button>
            )}
          </div>
        </form>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
