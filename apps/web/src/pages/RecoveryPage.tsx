import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { recoveryApi } from "../api/modules";
import type { WellnessInput } from "../api/modules";
import { workoutsApi } from "../api/workouts";
import type { Routine, WorkoutInput } from "../api/workouts";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { formatDay, optionalNumber, optionalText, todayInput } from "../utils/format";
import { draftFromRoutine, emptyDraft, type WorkoutDraft } from "../features/workouts/draft";
import { WorkoutLogger } from "../features/workouts/WorkoutLogger";
import { ExerciseLibrary, ExerciseProgress, WorkoutList } from "../features/workouts/WorkoutViews";

const loadWellness = (token: string) => recoveryApi.wellness.list(token);
const loadStats = (token: string) => recoveryApi.wellness.stats(token);
const loadWorkouts = (token: string) => workoutsApi.list(token);
const loadLibrary = (token: string) => workoutsApi.library(token);
const loadOverview = (token: string) => workoutsApi.exercises(token);

type View = "workouts" | "library" | "progress" | "daily";
const VIEWS: { id: View; label: string }[] = [
  { id: "workouts", label: "Workouts" },
  { id: "library", label: "Library" },
  { id: "progress", label: "Progress" },
  { id: "daily", label: "Daily log" },
];

const MOODS = ["", "1 · Rough", "2 · Low", "3 · OK", "4 · Good", "5 · Great"];
const emptyDay = { date: todayInput(), sleepHours: "", weightKg: "", waterL: "", calories: "", mood: "", notes: "" };

export function RecoveryPage() {
  const { token } = useAuth();
  const wellness = useResource(loadWellness);
  const stats = useResource(loadStats);
  const workouts = useResource(loadWorkouts);
  const library = useResource(loadLibrary);
  const overview = useResource(loadOverview);
  const [view, setView] = useState<View>("workouts");
  const [draft, setDraft] = useState<WorkoutDraft>(() => emptyDraft(todayInput()));
  const [progressKey, setProgressKey] = useState<string | null>(null);
  const [day, setDay] = useState(emptyDay);
  const [busy, setBusy] = useState<"day" | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);

  const setD = (key: keyof typeof emptyDay) => (e: { target: { value: string } }) => setDay((f) => ({ ...f, [key]: e.target.value }));

  // Prefill the form when picking a date that already has a log.
  const pickDate = (date: string) => {
    const existing = wellness.data?.find((w) => w.date.slice(0, 10) === date);
    const str = (v: number | null) => (v === null ? "" : String(v));
    setDay(
      existing
        ? { date, sleepHours: str(existing.sleepHours), weightKg: str(existing.weightKg), waterL: str(existing.waterL), calories: str(existing.calories), mood: str(existing.mood), notes: existing.notes ?? "" }
        : { ...emptyDay, date },
    );
  };

  const saveDay = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const body: WellnessInput = { date: day.date };
    for (const key of ["sleepHours", "weightKg", "waterL", "calories", "mood"] as const) {
      const v = optionalNumber(day[key]);
      if (v !== undefined) body[key] = v;
    }
    const notes = optionalText(day.notes);
    if (notes) body.notes = notes;
    if (Object.keys(body).length === 1) return setDayError("Fill in at least one field.");

    setBusy("day");
    setDayError(null);
    try {
      await recoveryApi.wellness.save(token, body);
      await Promise.all([wellness.reload(), stats.reload()]);
    } catch (err) {
      setDayError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveWorkout = async (input: WorkoutInput) => {
    if (!token) return;
    await workoutsApi.create(token, input);
    setDraft(emptyDraft(draft.date, draft.setting));
    await Promise.all([workouts.reload(), overview.reload()]);
  };

  const startRoutine = (routine: Routine) => {
    setDraft(draftFromRoutine(routine, todayInput()));
    setView("workouts");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openExercise = (key: string) => {
    setProgressKey(key);
    setView("progress");
  };

  const remove = async (kind: "wellness" | "workout", id: string) => {
    if (!token || !window.confirm("Delete this entry?")) return;
    if (kind === "wellness") {
      await recoveryApi.wellness.remove(token, id);
      await Promise.all([wellness.reload(), stats.reload()]);
    } else {
      await workoutsApi.remove(token, id);
      await Promise.all([workouts.reload(), overview.reload()]);
    }
  };

  const s = stats.data;

  return (
    <>
      <PageHeader title="Strength & recovery" subtitle="Sleep, body and gym work: the base everything else stands on." />

      <StatGrid>
        <StatTile label="Avg sleep" value={s?.last7Days.avgSleepHours ?? "–"} unit={s?.last7Days.avgSleepHours ? "h" : undefined} hint="Last 7 days" />
        <StatTile label="Avg mood" value={s?.last7Days.avgMood ?? "–"} unit={s?.last7Days.avgMood ? "/5" : undefined} hint="Last 7 days" />
        <StatTile label="Avg water" value={s?.last7Days.avgWaterL ?? "–"} unit={s?.last7Days.avgWaterL ? "L" : undefined} hint="Last 7 days" />
        <StatTile
          label="Weight"
          value={s?.latestWeight?.weightKg ?? "–"}
          unit={s?.latestWeight?.weightKg ? "kg" : undefined}
          {...(s?.latestWeight ? { hint: `As of ${formatDay(s.latestWeight.date)}` } : {})}
        />
      </StatGrid>

      <div className="segmented" role="radiogroup" aria-label="Section">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="radio" aria-checked={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>

      {library.error && view !== "daily" && <ErrorText>{library.error}</ErrorText>}

      {view === "workouts" && (
        <>
          <Card title="Log a workout" aside="Gym: any exercise. Home: bodyweight, dumbbells or a kettlebell.">
            {library.data ? (
              <WorkoutLogger
                draft={draft}
                setDraft={setDraft}
                library={library.data.exercises}
                routines={library.data.routines}
                overview={overview.data}
                onSave={saveWorkout}
                onReset={() => setDraft(emptyDraft(draft.date, draft.setting))}
              />
            ) : (
              <Loading />
            )}
          </Card>
          <Card title="Workouts">
            {workouts.isLoading && !workouts.data && <Loading />}
            {workouts.error && <ErrorText>{workouts.error}</ErrorText>}
            {workouts.data && <WorkoutList workouts={workouts.data} onDelete={(id) => remove("workout", id)} onOpenExercise={openExercise} />}
          </Card>
        </>
      )}

      {view === "library" && library.data && <ExerciseLibrary exercises={library.data.exercises} routines={library.data.routines} onStartRoutine={startRoutine} />}

      {view === "progress" && (
        <>
          {overview.isLoading && !overview.data && <Loading />}
          {overview.error && <ErrorText>{overview.error}</ErrorText>}
          {overview.data && <ExerciseProgress overview={overview.data} selected={progressKey} onSelect={setProgressKey} />}
        </>
      )}

      {view === "daily" && (
        <Columns
          main={
            <>
              <Card title="Daily log">
                {wellness.isLoading && !wellness.data && <Loading />}
                {wellness.error && <ErrorText>{wellness.error}</ErrorText>}
                {wellness.data?.length === 0 && <Empty>No days logged yet.</Empty>}
                <EntryList>
                {wellness.data?.map((w) => (
                  <EntryRow
                    key={w.id}
                    title={formatDay(w.date)}
                    meta={[
                      w.sleepHours !== null ? `${w.sleepHours} h sleep` : null,
                      w.mood !== null ? `mood ${w.mood}/5` : null,
                      w.waterL !== null ? `${w.waterL} L water` : null,
                      w.weightKg !== null ? `${w.weightKg} kg` : null,
                      w.calories !== null ? `${w.calories} kcal` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    detail={w.notes}
                    onDelete={() => remove("wellness", w.id)}
                  />
                ))}
                </EntryList>
              </Card>
            </>
          }
          side={
            <>
              <Card title="Log your day" aside="One log per day; saving again updates it">
                <FormGrid onSubmit={saveDay}>
                  <Field label="Date" wide>
                    <input type="date" required value={day.date} onChange={(e) => pickDate(e.target.value)} />
                  </Field>
                  <Field label="Sleep (h)">
                    <input type="number" step="0.25" min="0" max="24" value={day.sleepHours} onChange={setD("sleepHours")} />
                  </Field>
                  <Field label="Mood">
                    <select value={day.mood} onChange={setD("mood")}>
                      {MOODS.map((label, i) => (
                        <option key={label} value={i === 0 ? "" : String(i)}>{label || "–"}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Water (L)">
                    <input type="number" step="0.1" min="0" value={day.waterL} onChange={setD("waterL")} />
                  </Field>
                  <Field label="Weight (kg)">
                    <input type="number" step="0.1" min="0" value={day.weightKg} onChange={setD("weightKg")} />
                  </Field>
                  <Field label="Calories">
                    <input type="number" min="0" value={day.calories} onChange={setD("calories")} />
                  </Field>
                  <Field label="Notes" wide>
                    <textarea rows={2} value={day.notes} onChange={setD("notes")} />
                  </Field>
                  <SubmitRow busy={busy === "day"} label="Save day" error={dayError} />
                </FormGrid>
              </Card>
            </>
          }
        />
      )}
    </>
  );
}
