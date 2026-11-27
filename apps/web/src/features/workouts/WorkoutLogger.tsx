import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { WorkoutType } from "../../api/modules";
import type { Exercise, ExerciseOverview, Measure, Routine, WorkoutInput } from "../../api/workouts";
import { Field, FormGrid, SubmitRow } from "../../components/ui";
import { IconPlus, IconX } from "../../components/icons";
import {
  availableExercises,
  blankSet,
  draftExercise,
  formatRecordValue,
  MUSCLE_LABEL,
  needsKit,
  draftToInput,
  type DraftExercise,
  type DraftSet,
  type WorkoutDraft,
} from "./draft";

const SET_FIELDS: Record<Measure, { key: keyof Omit<DraftSet, "warmup">; label: string; placeholder: string; mode: "decimal" | "numeric" | "text" }[]> = {
  weight_reps: [
    { key: "weight", label: "kg", placeholder: "kg", mode: "decimal" },
    { key: "reps", label: "Reps", placeholder: "reps", mode: "numeric" },
  ],
  reps: [
    { key: "reps", label: "Reps", placeholder: "reps", mode: "numeric" },
    { key: "weight", label: "+kg", placeholder: "+kg", mode: "decimal" },
  ],
  time: [{ key: "seconds", label: "Time", placeholder: "sec or m:ss", mode: "text" }],
};

function ExerciseBlock(props: {
  entry: DraftExercise;
  exercise: Exercise | undefined;
  best: string | null;
  onChange: (next: DraftExercise) => void;
  onRemove: () => void;
}) {
  const { entry, exercise, best, onChange, onRemove } = props;
  const measure = exercise?.measure ?? "weight_reps";
  const fields = SET_FIELDS[measure];
  const setSet = (i: number, patch: Partial<DraftSet>) => onChange({ ...entry, sets: entry.sets.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  // A new set copies the one before it, the way most people repeat a weight.
  const addSet = () => {
    const prev = entry.sets.at(-1);
    onChange({ ...entry, sets: [...entry.sets, prev ? { ...prev, warmup: false } : blankSet()] });
  };

  return (
    <div className="ex-block">
      <div className="ex-head">
        <div style={{ minWidth: 0 }}>
          <div className="ex-name">{exercise?.name ?? entry.exerciseKey}</div>
          <div className="ex-meta">
            {[exercise ? MUSCLE_LABEL[exercise.muscleGroup] : null, entry.target ? `target ${entry.target}` : null, best ? `best ${best}` : null].filter(Boolean).join(" · ")}
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onRemove} aria-label={`Remove ${exercise?.name ?? "exercise"}`} title="Remove exercise">
          <IconX />
        </button>
      </div>

      <div className="set-table" style={{ gridTemplateColumns: `28px repeat(${fields.length}, minmax(0, 1fr)) auto 28px` }}>
        <span className="set-th">Set</span>
        {fields.map((f) => (
          <span key={f.key} className="set-th">{f.label}</span>
        ))}
        <span className="set-th">Warm-up</span>
        <span />
        {entry.sets.map((s, i) => (
          <div key={i} className="set-row" style={{ display: "contents" }}>
            <span className={`set-num${s.warmup ? " is-warmup" : ""}`}>{s.warmup ? "W" : i + 1 - entry.sets.slice(0, i).filter((x) => x.warmup).length}</span>
            {fields.map((f) => (
              <input
                key={f.key}
                type="text"
                inputMode={f.mode}
                aria-label={`Set ${i + 1} ${f.label}`}
                placeholder={f.placeholder}
                value={s[f.key]}
                onChange={(e) => setSet(i, { [f.key]: e.target.value })}
              />
            ))}
            <label className="set-warmup">
              <input type="checkbox" checked={s.warmup} onChange={(e) => setSet(i, { warmup: e.target.checked })} aria-label={`Set ${i + 1} is a warm-up`} />
            </label>
            <button
              type="button"
              className="icon-btn"
              onClick={() => onChange({ ...entry, sets: entry.sets.filter((_, j) => j !== i) })}
              disabled={entry.sets.length === 1}
              aria-label={`Remove set ${i + 1}`}
              title="Remove set"
            >
              <IconX />
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={addSet} style={{ alignSelf: "flex-start" }}>
        <IconPlus /> Add set
      </button>
    </div>
  );
}

/** Best-record text per exercise, shown beside it while logging. */
function bestByExercise(overview: ExerciseOverview[] | null) {
  const map = new Map<string, string>();
  for (const o of overview ?? []) {
    const rec = o.records.find((r) => r.kind === "heaviest") ?? o.records[0];
    if (!rec) continue;
    map.set(o.exerciseKey, rec.kind === "heaviest" && rec.reps ? `${formatRecordValue("heaviest", rec.value)} × ${rec.reps}` : formatRecordValue(rec.kind, rec.value));
  }
  return map;
}

export function WorkoutLogger(props: {
  draft: WorkoutDraft;
  setDraft: (d: WorkoutDraft) => void;
  library: Exercise[];
  routines: Routine[];
  overview: ExerciseOverview[] | null;
  onSave: (input: WorkoutInput) => Promise<void>;
  onReset: () => void;
}) {
  const { draft, setDraft, library, routines, overview, onSave, onReset } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const byKey = useMemo(() => new Map(library.map((e) => [e.key, e])), [library]);
  const best = useMemo(() => bestByExercise(overview), [overview]);
  const routine = draft.routineKey ? routines.find((r) => r.key === draft.routineKey) : undefined;
  const kit = draft.setting === "HOME" ? needsKit(draft, byKey) : [];

  const grouped = useMemo(() => {
    const groups = new Map<string, Exercise[]>();
    for (const e of availableExercises(library, draft.setting)) groups.set(e.muscleGroup, [...(groups.get(e.muscleGroup) ?? []), e]);
    return [...groups.entries()];
  }, [library, draft.setting]);

  const set = <K extends keyof WorkoutDraft>(key: K, value: WorkoutDraft[K]) => setDraft({ ...draft, [key]: value });

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = draftToInput(draft, byKey);
    if (!result.ok) return setError(result.error);
    if (kit.length) return setError(`Home workouts use bodyweight, dumbbells or a kettlebell: remove ${kit.map((e) => e.name).join(", ")} or switch to Gym.`);
    setBusy(true);
    setError(null);
    try {
      await onSave(result.input);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the workout.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormGrid onSubmit={submit}>
      <div className="logger-top" style={{ gridColumn: "1 / -1" }}>
        <div className="segmented" role="radiogroup" aria-label="Where">
          {(["GYM", "HOME"] as const).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={draft.setting === s} onClick={() => set("setting", s)}>
              {s === "GYM" ? "Gym" : "Home"}
            </button>
          ))}
        </div>
        {routine && (
          <span className="routine-tag">
            From routine: <strong>{routine.name}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>Start blank</button>
          </span>
        )}
      </div>

      <Field label="Title">
        <input type="text" required value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder={draft.setting === "HOME" ? "Living-room circuit" : "Lower body"} />
      </Field>
      <Field label="Date">
        <input type="date" required value={draft.date} onChange={(e) => set("date", e.target.value)} />
      </Field>
      <Field label="Type">
        <select value={draft.type} onChange={(e) => set("type", e.target.value as WorkoutType)}>
          <option value="STRENGTH">Strength</option>
          <option value="MOBILITY">Mobility</option>
          <option value="CONDITIONING">Conditioning</option>
        </select>
      </Field>
      <Field label="Minutes">
        <input type="number" min="1" required value={draft.durationMin} onChange={(e) => set("durationMin", e.target.value)} />
      </Field>

      <div className="ex-list" style={{ gridColumn: "1 / -1" }}>
        {draft.exercises.map((entry, i) => (
          <ExerciseBlock
            key={entry.uid}
            entry={entry}
            exercise={byKey.get(entry.exerciseKey)}
            best={best.get(entry.exerciseKey) ?? null}
            onChange={(next) => set("exercises", draft.exercises.map((e, j) => (j === i ? next : e)))}
            onRemove={() => set("exercises", draft.exercises.filter((_, j) => j !== i))}
          />
        ))}
        {kit.length > 0 && (
          <p className="ex-warning" role="alert">
            {kit.map((e) => e.name).join(", ")} {kit.length === 1 ? "needs" : "need"} gym equipment. Home workouts use bodyweight, dumbbells or a kettlebell.
          </p>
        )}
        <label className="add-exercise">
          <IconPlus />
          <select
            value=""
            aria-label="Add an exercise"
            onChange={(e) => e.target.value && set("exercises", [...draft.exercises, draftExercise(e.target.value)])}
          >
            <option value="">{draft.exercises.length ? "Add another exercise…" : "Add an exercise…"}</option>
            {grouped.map(([group, items]) => (
              <optgroup key={group} label={MUSCLE_LABEL[group] ?? group}>
                {items.map((e) => (
                  <option key={e.key} value={e.key}>{e.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      <Field label="Notes" wide>
        <textarea rows={2} value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="How it felt, what to change next time" />
      </Field>
      <SubmitRow busy={busy} label="Save workout" error={error} />
    </FormGrid>
  );
}
