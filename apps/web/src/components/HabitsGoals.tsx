// Habit tracker and weekly goals, shared by the Habits page (all areas, with
// links) and each area page (scoped to that area). Spec-areas 4.5.
import { useCallback, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { areaQuery, goalsApi, habitsApi } from "../api/modules";
import type { Goal, Habit } from "../api/modules";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Empty, ErrorText, Loading } from "./ui";
import { IconArchive, IconCheck, IconPlus, IconTarget, IconX } from "./icons";
import { colors } from "../styles/tokens";

type Scope = {
  /** Show and create only items linked to this area. */
  areaId?: string | undefined;
  /** Show each item's area and let the user change it. */
  linkable?: boolean;
};

// The API stores days in UTC, so the grid uses UTC days to match it.
function lastSevenDays(): { key: string; label: string; isToday: boolean }[] {
  const out = [];
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    out.push({
      key: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { weekday: "narrow", timeZone: "UTC" }),
      isToday: i === 0,
    });
  }
  return out;
}

function useActionRunner() {
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return { error, run };
}

/** A chip-styled select that links an item to an area, or to none. */
function AreaLink({ value, onChange, label }: { value: string | null; onChange: (areaId: string | null) => void; label: string }) {
  const { areas } = useAreas();
  const current = areas.find((a) => a.id === value);
  return (
    <select
      className={current ? "area-link is-linked" : "area-link"}
      style={current ? ({ "--tag": current.color } as CSSProperties) : undefined}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      aria-label={label}
    >
      <option value="">No area</option>
      {areas
        .filter((a) => !a.hidden || a.id === value)
        .map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
    </select>
  );
}

export function HabitsCard({ areaId, linkable = false }: Scope) {
  const { token } = useAuth();
  const habits = useResource(useCallback((t: string) => habitsApi.list(t, areaQuery(areaId)), [areaId]));
  const [newHabit, setNewHabit] = useState({ name: "", targetPerWeek: "7", areaId: "" });
  const { error, run } = useActionRunner();
  const days = lastSevenDays();

  const toggle = (habit: Habit, date: string) =>
    run(async () => {
      if (!token) return;
      await habitsApi.toggle(token, habit.id, date);
      await habits.reload();
    });

  const addHabit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      if (!token) return;
      const link = areaId ?? (newHabit.areaId || null);
      await habitsApi.create(token, { name: newHabit.name, targetPerWeek: Number(newHabit.targetPerWeek), ...(link ? { areaId: link } : {}) });
      setNewHabit({ name: "", targetPerWeek: "7", areaId: newHabit.areaId });
      await habits.reload();
    });
  };

  const relink = (habit: Habit, link: string | null) =>
    run(async () => {
      if (!token) return;
      await habitsApi.update(token, habit.id, { areaId: link });
      await habits.reload();
    });

  const archive = (habit: Habit) =>
    run(async () => {
      if (!token || !window.confirm(`Archive "${habit.name}"? Its history is kept.`)) return;
      await habitsApi.update(token, habit.id, { archived: true });
      await habits.reload();
    });

  return (
    <Card title={areaId && !linkable ? "Habits" : "Daily habits"} aside="Tap a day to check it off">
      {error && <ErrorText>{error}</ErrorText>}
      {habits.isLoading && !habits.data && <Loading />}
      {habits.error && <ErrorText>{habits.error}</ErrorText>}
      {habits.data?.length === 0 && (
        <Empty>{areaId ? "No habits in this area yet. What small thing, done most days, would move it forward?" : "No habits yet. Add things like Quran, reading, stretching or journaling."}</Empty>
      )}

      {habits.data && habits.data.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ color: colors.textMuted, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                <th style={{ textAlign: "left", fontWeight: 700, padding: "6px 0" }}>Habit</th>
                {days.map((d) => (
                  <th key={d.key} style={{ fontWeight: 700, color: d.isToday ? colors.pillarText : undefined, width: 44 }}>
                    {d.isToday ? "Today" : d.label}
                  </th>
                ))}
                <th style={{ textAlign: "right", fontWeight: 700, paddingLeft: 12 }}>Streak</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {habits.data.map((habit) => (
                <tr key={habit.id} style={{ borderTop: `1px solid ${colors.hairline}` }}>
                  <td style={{ padding: "12px 12px 12px 0", minWidth: 150 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{habit.name}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <div className="progress" style={{ flex: 1, maxWidth: 90, minWidth: 50, height: 5 }} aria-hidden>
                        <span style={{ width: `${Math.min(habit.thisWeek / habit.targetPerWeek, 1) * 100}%`, ...(habit.thisWeek >= habit.targetPerWeek ? { background: colors.success } : {}) }} />
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: habit.thisWeek >= habit.targetPerWeek ? colors.success : colors.textSecondary }}>
                        {habit.thisWeek}/{habit.targetPerWeek} this week
                      </span>
                      {linkable && <AreaLink value={habit.areaId} onChange={(id) => void relink(habit, id)} label={`Area for ${habit.name}`} />}
                    </div>
                  </td>
                  {days.map((d) => {
                    const done = habit.recent.includes(d.key);
                    return (
                      <td key={d.key} style={{ textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => toggle(habit, d.key)}
                          aria-pressed={done}
                          aria-label={`${habit.name} on ${d.key}: ${done ? "done" : "not done"}`}
                          className={d.isToday ? "habit-cell today" : "habit-cell"}
                        >
                          {done && <IconCheck />}
                        </button>
                      </td>
                    );
                  })}
                  <td style={{ textAlign: "right", paddingLeft: 12, whiteSpace: "nowrap" }}>
                    <div className="num" style={{ fontWeight: 700, fontSize: 16 }}>{habit.streak}d</div>
                    <div style={{ fontSize: 11, color: colors.textSecondary }}>best {habit.longestStreak}d</div>
                  </td>
                  <td style={{ textAlign: "right", paddingLeft: 12 }}>
                    <button type="button" onClick={() => archive(habit)} className="icon-btn" aria-label={`Archive ${habit.name}`} title="Archive">
                      <IconArchive />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={addHabit} style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 16, borderTop: `1px solid ${colors.hairline}` }}>
        <input
          type="text"
          required
          value={newHabit.name}
          onChange={(e) => setNewHabit({ ...newHabit, name: e.target.value })}
          placeholder="New habit, e.g. Read 10 pages"
          aria-label="New habit"
          style={{ flex: "1 1 200px", width: "auto" }}
        />
        <select value={newHabit.targetPerWeek} onChange={(e) => setNewHabit({ ...newHabit, targetPerWeek: e.target.value })} style={{ width: "auto" }} aria-label="Target days per week">
          {[7, 6, 5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>{n}× / week</option>
          ))}
        </select>
        {linkable && !areaId && <AreaLink value={newHabit.areaId || null} onChange={(id) => setNewHabit({ ...newHabit, areaId: id ?? "" })} label="Area for the new habit" />}
        <button type="submit" className="btn btn-primary">
          <IconPlus /> Add habit
        </button>
      </form>
    </Card>
  );
}

export function GoalsCard({ areaId, linkable = false }: Scope) {
  const { token } = useAuth();
  const goals = useResource(useCallback((t: string) => goalsApi.list(t, areaQuery(areaId)), [areaId]));
  const [newGoal, setNewGoal] = useState("");
  const [newGoalArea, setNewGoalArea] = useState<string | null>(null);
  const { error, run } = useActionRunner();

  const addGoal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      if (!token || !newGoal.trim()) return;
      const link = areaId ?? newGoalArea;
      await goalsApi.create(token, { title: newGoal.trim(), ...(link ? { areaId: link } : {}) });
      setNewGoal("");
      await goals.reload();
    });
  };

  const update = (goal: Goal, body: { done?: boolean; areaId?: string | null }) =>
    run(async () => {
      if (!token) return;
      await goalsApi.update(token, goal.id, body);
      await goals.reload();
    });

  const removeGoal = (goal: Goal) =>
    run(async () => {
      if (!token) return;
      await goalsApi.remove(token, goal.id);
      await goals.reload();
    });

  const goalsDone = goals.data?.filter((g) => g.done).length ?? 0;

  return (
    <Card title="This week's goals" icon={<IconTarget />} aside={goals.data ? `${goalsDone}/${goals.data.length} done` : undefined}>
      {error && <ErrorText>{error}</ErrorText>}
      {goals.data?.length === 0 && <Empty>{areaId ? "Set a goal for this area that would make the week a win." : "Set 1–3 goals that would make this week a win."}</Empty>}
      {goals.data && goals.data.length > 0 && (
        <div className="progress" aria-hidden>
          <span style={{ width: `${(goalsDone / goals.data.length) * 100}%` }} />
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column" }}>
        {goals.data?.map((goal) => (
          <div key={goal.id} className={goal.done ? "check-row done" : "check-row"}>
            <label>
              <input type="checkbox" checked={goal.done} onChange={() => void update(goal, { done: !goal.done })} />
              <span className="text">{goal.title}</span>
            </label>
            {linkable && <AreaLink value={goal.areaId} onChange={(id) => void update(goal, { areaId: id })} label={`Area for ${goal.title}`} />}
            <button type="button" onClick={() => removeGoal(goal)} className="icon-btn" aria-label={`Remove ${goal.title}`} title="Remove">
              <IconX />
            </button>
          </div>
        ))}
      </div>
      <form onSubmit={addGoal} className="inline-form">
        <input type="text" value={newGoal} onChange={(e) => setNewGoal(e.target.value)} placeholder="Add a goal…" aria-label="New goal" />
        {linkable && !areaId && <AreaLink value={newGoalArea} onChange={setNewGoalArea} label="Area for the new goal" />}
        <button type="submit" className="btn btn-primary" aria-label="Add goal" disabled={!newGoal.trim()}>
          <IconPlus />
        </button>
      </form>
    </Card>
  );
}
