import { useCallback, useMemo, useState } from "react";
import type { Exercise, ExerciseOverview, Routine, WorkoutWithExercises } from "../../api/workouts";
import { workoutsApi } from "../../api/workouts";
import { Card, Empty, EntryList, EntryRow, ErrorText, Loading, Pill, StatGrid, StatTile } from "../../components/ui";
import { useResource } from "../../hooks/useResource";
import { formatDay } from "../../utils/format";
import { EQUIPMENT_LABEL, formatHold, formatRecordValue, formatSet, homeFriendly, MUSCLE_LABEL, RECORD_LABEL, targetText } from "./draft";
import { ProgressChart } from "./ProgressChart";

const TYPE_LABEL = { STRENGTH: "Strength", MOBILITY: "Mobility", CONDITIONING: "Conditioning" } as const;

// ── Logged workouts ────────────────────────────────────────────────────

export function WorkoutList({ workouts, onDelete, onOpenExercise }: { workouts: WorkoutWithExercises[]; onDelete: (id: string) => void; onOpenExercise: (key: string) => void }) {
  if (workouts.length === 0) return <Empty>No workouts yet. Log one above, or start from a routine in the Library.</Empty>;
  return (
    <>
      <EntryList>
      {workouts.map((w) => (
        <EntryRow
          key={w.id}
          title={
            <span className="workout-title">
              {w.title}
              {w.setting && <Pill tone={w.setting === "HOME" ? "accent" : "neutral"}>{w.setting === "HOME" ? "Home" : "Gym"}</Pill>}
              <Pill>{TYPE_LABEL[w.type]}</Pill>
            </span>
          }
          meta={`${formatDay(w.date)} · ${w.durationMin} min${w.exercises.length ? ` · ${w.exercises.length} exercise${w.exercises.length === 1 ? "" : "s"}` : ""}`}
          detail={
            <>
              {w.exercises.length > 0 && (
                <ul className="logged-exercises">
                  {w.exercises.map((e) => (
                    <li key={e.id}>
                      <button type="button" className="link-like" onClick={() => onOpenExercise(e.exerciseKey)}>{e.name}</button>
                      <span className="logged-sets">
                        {e.sets.map((s) => (
                          <span key={s.id} className={s.warmup ? "is-warmup" : undefined} title={s.warmup ? "Warm-up" : undefined}>
                            {formatSet(s, e.measure)}
                          </span>
                        ))}
                      </span>
                      {e.records.map((r) => (
                        <span key={r} className="pr-badge">PR · {RECORD_LABEL[r]}</span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
              {w.notes && <div>{w.notes}</div>}
            </>
          }
          onDelete={() => onDelete(w.id)}
        />
      ))}
      </EntryList>
    </>
  );
}

// ── Library ────────────────────────────────────────────────────────────

type SettingFilter = "ALL" | "GYM" | "HOME";

/** "No equipment", or the kit a routine needs: "Dumbbells". */
function kitText(routine: Routine, byKey: Map<string, Exercise>): string {
  const kit = [...new Set(routine.items.flatMap((i) => byKey.get(i.exerciseKey)?.equipment ?? []))];
  return kit.length ? kit.map((k) => EQUIPMENT_LABEL[k] ?? k).join(", ") : "No equipment";
}

function RoutineCard({ routine, byKey, onStart }: { routine: Routine; byKey: Map<string, Exercise>; onStart: () => void }) {
  return (
    <div className="routine-card">
      <div className="routine-head">
        <strong>{routine.name}</strong>
        <Pill tone={routine.setting === "HOME" ? "accent" : "neutral"}>{routine.setting === "HOME" ? "Home" : "Gym"}</Pill>
      </div>
      <div className="ex-meta">
        {TYPE_LABEL[routine.type]} · {routine.level} · about {routine.estMinutes} min · {kitText(routine, byKey)}
      </div>
      <p className="routine-summary">{routine.summary}</p>
      <ol className="routine-items">
        {routine.items.map((item, i) => (
          <li key={i}>
            <span>{byKey.get(item.exerciseKey)?.name ?? item.exerciseKey}</span>
            <span className="routine-target">{item.sets} × {targetText(item)}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="btn btn-primary btn-sm" onClick={onStart} style={{ alignSelf: "flex-start" }}>Log this workout</button>
    </div>
  );
}

export function ExerciseLibrary({ exercises, routines, onStartRoutine }: { exercises: Exercise[]; routines: Routine[]; onStartRoutine: (r: Routine) => void }) {
  const [setting, setSetting] = useState<SettingFilter>("ALL");
  const [muscle, setMuscle] = useState<string | null>(null);
  const byKey = useMemo(() => new Map(exercises.map((e) => [e.key, e])), [exercises]);
  const muscles = useMemo(() => [...new Set(exercises.map((e) => e.muscleGroup))], [exercises]);

  const shownRoutines = routines.filter((r) => setting === "ALL" || r.setting === setting);
  const shownExercises = exercises.filter(
    (e) => (setting === "ALL" || (setting === "HOME" ? homeFriendly(e) : e.equipment.length > 0)) && (!muscle || e.muscleGroup === muscle),
  );

  return (
    <>
      <div className="segmented" role="radiogroup" aria-label="Show">
        {(["ALL", "GYM", "HOME"] as const).map((s) => (
          <button key={s} type="button" role="radio" aria-checked={setting === s} onClick={() => setSetting(s)}>
            {s === "ALL" ? "All" : s === "GYM" ? "Gym" : "Home"}
          </button>
        ))}
      </div>

      <Card title="Routines" aside={`${shownRoutines.length} ready-made workouts`}>
        <div className="routine-grid">
          {shownRoutines.map((r) => (
            <RoutineCard key={r.key} routine={r} byKey={byKey} onStart={() => onStartRoutine(r)} />
          ))}
        </div>
      </Card>

      <Card title="Exercises" aside={`${shownExercises.length} of ${exercises.length}`}>
        <div className="filter-chips" style={{ marginBottom: 12 }}>
          <button type="button" className="filter-chip" aria-pressed={muscle === null} onClick={() => setMuscle(null)}>All muscles</button>
          {muscles.map((m) => (
            <button key={m} type="button" className="filter-chip" aria-pressed={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>
              {MUSCLE_LABEL[m] ?? m}
            </button>
          ))}
        </div>
        {shownExercises.length === 0 && <Empty>No exercises match.</Empty>}
        <div className="library-list">
          {shownExercises.map((e) => (
            <details key={e.key} className="library-ex">
              <summary>
                <span className="ex-name">{e.name}</span>
                <span className="ex-meta">
                  {MUSCLE_LABEL[e.muscleGroup]} · {e.equipment.length ? e.equipment.map((k) => EQUIPMENT_LABEL[k] ?? k).join(", ") : "No equipment"}
                </span>
              </summary>
              <ol>
                {e.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
              <div className="ex-meta">
                Logged as {e.measure === "weight_reps" ? "weight × reps" : e.measure === "reps" ? "reps (add weight if you use it)" : "time held"}
                {e.secondary.length ? ` · also works ${e.secondary.map((m) => MUSCLE_LABEL[m]?.toLowerCase()).join(", ")}` : ""}
              </div>
            </details>
          ))}
        </div>
      </Card>
    </>
  );
}

// ── Progress ───────────────────────────────────────────────────────────

type Metric = "best1RMKg" | "topWeightKg" | "volumeKg" | "bestReps" | "bestDurationSec";
const METRIC_LABEL: Record<Metric, string> = {
  best1RMKg: "Estimated 1RM",
  topWeightKg: "Top weight",
  volumeKg: "Volume",
  bestReps: "Best set (reps)",
  bestDurationSec: "Longest hold",
};

export function ExerciseProgress({ overview, selected, onSelect }: { overview: ExerciseOverview[]; selected: string | null; onSelect: (key: string) => void }) {
  const key = selected ?? overview[0]?.exerciseKey ?? null;
  if (!key) return <Empty>Log a workout with exercises to see your progress and personal records here.</Empty>;
  return (
    <>
      <div className="filter-chips">
        {overview.map((o) => (
          <button key={o.exerciseKey} type="button" className="filter-chip" aria-pressed={o.exerciseKey === key} onClick={() => onSelect(o.exerciseKey)}>
            {o.name} <span style={{ color: "var(--text-3)" }}>{o.sessions}</span>
          </button>
        ))}
      </div>
      <ExerciseDetailView key={key} exerciseKey={key} />
    </>
  );
}

function ExerciseDetailView({ exerciseKey }: { exerciseKey: string }) {
  const load = useCallback((token: string) => workoutsApi.exercise(token, exerciseKey), [exerciseKey]);
  const detail = useResource(load);
  const measure = detail.data?.exercise.measure;
  const metrics: Metric[] = measure === "weight_reps" ? ["best1RMKg", "topWeightKg", "volumeKg"] : measure === "reps" ? ["bestReps"] : ["bestDurationSec"];
  const [picked, setPicked] = useState<Metric | null>(null);
  const metric = picked && metrics.includes(picked) ? picked : metrics[0]!;

  if (detail.isLoading && !detail.data) return <Loading />;
  if (detail.error) return <ErrorText>{detail.error}</ErrorText>;
  const d = detail.data;
  if (!d) return null;

  const format = (v: number) => (metric === "bestDurationSec" ? formatHold(Math.round(v)) : metric === "bestReps" ? `${Math.round(v)}` : `${Math.round(v * 10) / 10} kg`);
  const recordFor: Partial<Record<Metric, string>> = { best1RMKg: "best1RM", topWeightKg: "heaviest", volumeKg: "bestVolume", bestReps: "mostReps", bestDurationSec: "longestHold" };
  const points = d.history
    .filter((h) => h[metric] !== null)
    .map((h) => ({ key: h.workoutId, label: formatDay(h.date, { month: "short", day: "numeric" }), value: h[metric] as number, highlight: h.records.includes(recordFor[metric] as never) }));

  return (
    <>
      <StatGrid>
        {d.records.map((r) => (
          <StatTile
            key={r.kind}
            label={RECORD_LABEL[r.kind]}
            value={formatRecordValue(r.kind, r.value)}
            hint={`${r.weightKg !== undefined && r.reps !== undefined ? `${r.weightKg} kg × ${r.reps} · ` : ""}${formatDay(r.date, { month: "short", day: "numeric", year: "numeric" })}`}
          />
        ))}
      </StatGrid>

      <Card title={d.exercise.name} aside={`${d.history.length} session${d.history.length === 1 ? "" : "s"}`}>
        {metrics.length > 1 && (
          <div className="segmented" role="radiogroup" aria-label="Chart" style={{ marginBottom: 12 }}>
            {metrics.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={metric === m} onClick={() => setPicked(m)}>{METRIC_LABEL[m]}</button>
            ))}
          </div>
        )}
        {points.length > 0 ? (
          <ProgressChart title={METRIC_LABEL[metric]} points={points} format={format} />
        ) : (
          <Empty>No working sets with this measure yet.</Empty>
        )}
        {points.length === 1 && <p className="ex-meta" style={{ marginTop: 10 }}>Log it again to see a trend. Filled points mark new records.</p>}
        {metric === "best1RMKg" && points.length > 0 && (
          <p className="ex-meta" style={{ marginTop: 10 }}>Estimated with the Epley formula from sets of 1–12 reps. It's a guide, not a tested max.</p>
        )}
      </Card>

      <Card title="History">
        <EntryList>
        {[...d.history].reverse().map((h) => (
          <EntryRow
            key={h.workoutId}
            title={formatDay(h.date)}
            meta={[
              h.topWeightKg !== null ? `top ${h.topWeightKg} kg × ${h.topWeightReps}` : null,
              h.best1RMKg !== null ? `est. 1RM ${h.best1RMKg} kg` : null,
              h.volumeKg !== null ? `volume ${Math.round(h.volumeKg).toLocaleString()} kg` : null,
              measure !== "weight_reps" && h.bestReps !== null ? `best ${h.bestReps} reps` : null,
              h.bestDurationSec !== null ? `longest ${formatHold(h.bestDurationSec)}` : null,
              `${h.workingSets} working set${h.workingSets === 1 ? "" : "s"}`,
            ]
              .filter(Boolean)
              .join(" · ")}
            detail={h.records.length ? h.records.map((r) => <span key={r} className="pr-badge">PR · {RECORD_LABEL[r]}</span>) : undefined}
          />
        ))}
        </EntryList>
      </Card>
    </>
  );
}
