import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { runsApi } from "../api/modules";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { LiveRun } from "../features/liveRun/LiveRun";
import { SavedRoute } from "../features/liveRun/SavedRoute";
import { hasUnfinishedRun, prepareFreshRun } from "../features/liveRun/tracker";
import { formatDay, formatDuration, formatPace, optionalNumber, optionalText, parseDuration, todayInput } from "../utils/format";

const loadRuns = (token: string) => runsApi.list(token);
const loadStats = (token: string) => runsApi.stats(token);

const emptyForm = { date: todayInput(), distanceKm: "", duration: "", effort: "", route: "", weather: "", shoe: "", notes: "" };

export function RunningPage() {
  const { token } = useAuth();
  const runs = useResource(loadRuns);
  const stats = useResource(loadStats);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // Reopen the tracker straight away if a run was left in progress (e.g. after a reload).
  const [live, setLive] = useState(hasUnfinishedRun);
  const [openRoute, setOpenRoute] = useState<string | null>(null);

  const set = (key: keyof typeof emptyForm) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const refresh = () => Promise.all([runs.reload(), stats.reload()]);

  /**
   * "Start a run" always opens a fresh tracker. Leftover finished-but-unsaved
   * state is dropped; only a run that's genuinely still going (running or
   * paused, e.g. after a reload) is reopened, so an active run is never lost.
   */
  const startRun = () => {
    prepareFreshRun();
    setLive(true);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const distanceKm = optionalNumber(form.distanceKm);
    const durationSec = parseDuration(form.duration);
    if (!distanceKm || distanceKm <= 0) return setFormError("Enter a distance in km.");
    if (!durationSec) return setFormError("Enter a time like 25:30 or 1:05:00.");
    const effort = optionalNumber(form.effort);
    const route = optionalText(form.route);
    const weather = optionalText(form.weather);
    const shoe = optionalText(form.shoe);
    const notes = optionalText(form.notes);

    setBusy(true);
    setFormError(null);
    try {
      await runsApi.create(token, {
        date: form.date,
        distanceKm,
        durationSec,
        ...(effort !== undefined ? { effort } : {}),
        ...(route ? { route } : {}),
        ...(weather ? { weather } : {}),
        ...(shoe ? { shoe } : {}),
        ...(notes ? { notes } : {}),
      });
      setForm({ ...emptyForm, date: form.date, shoe: form.shoe });
      await refresh();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token || !window.confirm("Delete this run?")) return;
    await runsApi.remove(token, id);
    await refresh();
  };

  const s = stats.data;

  return (
    <>
      {live && (
        <LiveRun
          onClose={() => setLive(false)}
          onSaved={() => {
            setLive(false);
            void refresh();
          }}
        />
      )}

      <PageHeader
        title="Running"
        subtitle="Distance, pace and records from every run you log."
        action={
          <button type="button" className="btn btn-accent start-run-btn" onClick={startRun}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z" />
            </svg>
            Start a run
          </button>
        }
      />

      <StatGrid>
        <StatTile label="This week" value={s?.weekKm ?? 0} unit="km" />
        <StatTile label="This month" value={s?.monthKm ?? 0} unit="km" />
        <StatTile label="Avg pace" value={formatPace(s?.avgPaceSecPerKm ?? null)} />
        <StatTile label="Best 5K" value={s?.records.fiveK ? formatDuration(s.records.fiveK) : "–"} hint="From runs of 5 km or more" />
        <StatTile label="Best 10K" value={s?.records.tenK ? formatDuration(s.records.tenK) : "–"} hint="From runs of 10 km or more" />
      </StatGrid>

      <Columns
        main={
          <Card title="Run history" aside={s ? `${s.totalRuns} runs · ${s.totalKm} km total` : undefined}>
            {runs.isLoading && !runs.data && <Loading />}
            {runs.error && <ErrorText>{runs.error}</ErrorText>}
            {runs.data?.length === 0 && <Empty>No runs yet. Log your first one.</Empty>}
            <EntryList>
            {runs.data?.map((run) => (
              <EntryRow
                key={run.id}
                title={
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {`${run.distanceKm} km in ${formatDuration(run.durationSec)} · ${formatPace(run.durationSec / run.distanceKm)}`}
                    {run.hasRoute && (
                      <button type="button" className="pill pill-accent pill-btn" onClick={() => setOpenRoute(openRoute === run.id ? null : run.id)} aria-expanded={openRoute === run.id}>
                        {openRoute === run.id ? "HIDE MAP" : "GPS · MAP"}
                      </button>
                    )}
                  </span>
                }
                meta={[
                  formatDay(run.date),
                  run.route,
                  run.effort ? `Effort ${run.effort}/10` : null,
                  run.weather,
                  run.shoe,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                detail={
                  run.notes || openRoute === run.id ? (
                    <>
                      {run.notes}
                      {openRoute === run.id && <SavedRoute runId={run.id} />}
                    </>
                  ) : null
                }
                onDelete={() => handleDelete(run.id)}
              />
            ))}
            </EntryList>
          </Card>
        }
        side={
          <Card title="Log a run">
            <FormGrid onSubmit={handleSubmit}>
              <Field label="Date">
                <input type="date" required value={form.date} onChange={set("date")} />
              </Field>
              <Field label="Distance (km)">
                <input type="number" step="0.01" min="0" required value={form.distanceKm} onChange={set("distanceKm")} placeholder="5.0" />
              </Field>
              <Field label="Time">
                <input type="text" required value={form.duration} onChange={set("duration")} placeholder="25:30" />
              </Field>
              <Field label="Effort (1–10)">
                <input type="number" min="1" max="10" value={form.effort} onChange={set("effort")} />
              </Field>
              <Field label="Route">
                <input type="text" value={form.route} onChange={set("route")} placeholder="Park loop" />
              </Field>
              <Field label="Weather">
                <input type="text" value={form.weather} onChange={set("weather")} placeholder="Warm, windy" />
              </Field>
              <Field label="Shoe" wide>
                <input type="text" value={form.shoe} onChange={set("shoe")} placeholder="Pegasus 41" />
              </Field>
              <Field label="Notes" wide>
                <textarea rows={3} value={form.notes} onChange={set("notes")} />
              </Field>
              <SubmitRow busy={busy} label="Save run" error={formError} />
            </FormGrid>
          </Card>
        }
      />
    </>
  );
}
