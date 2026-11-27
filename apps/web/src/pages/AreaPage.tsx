import { useCallback, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { areasApi, entriesApi, formatMetricValue, type Area, type Entry, type Metric, type MetricStats } from "../api/areas";
import { errorMessage, useResource } from "../hooks/useResource";
import { type PageId } from "../components/pages";
import { Card, Columns, Empty, ErrorText, Loading, PageHeader } from "../components/ui";
import { AreaFields, MetricEditor, type AreaDraft } from "../components/areaForms";
import { draftFromMetric, metricFromDraft, newMetricDraft, type MetricDraft } from "../components/areaDrafts";
import { WeeklyBars } from "../components/WeeklyBars";
import { RecommendationList } from "../components/Recommendations";
import { GoalsCard, HabitsCard } from "../components/HabitsGoals";
import { insightsApi } from "../api/modules";
import { AreaIcon, IconArchive, IconCheck, IconEdit, IconFlame, IconPlus, IconSparkles, IconTrash } from "../components/icons";
import { formatDay, todayInput } from "../utils/format";

/** Combines one day's entries the same way the API does (D12). */
function dayValue(metric: Metric, entries: Entry[], date: string): number | null {
  const values = entries
    .filter((e) => e.metricId === metric.id && e.date.slice(0, 10) === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((e) => e.value);
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  switch (metric.combine) {
    case "SUM":
      return Math.round(sum * 100) / 100;
    case "AVERAGE":
      return Math.round((sum / values.length) * 100) / 100;
    case "LATEST":
      return values[values.length - 1]!;
    case "ANY":
      return values.some((v) => v > 0) ? 1 : 0;
  }
}

const fmt = (m: Metric, v: number | null, week = false) => formatMetricValue(m.type, v, m.unit, { boolWeek: week });

export function AreaPage({ areaId, onNavigate }: { areaId: string; onNavigate: (page: PageId) => void }) {
  const { areas, isLoading } = useAreas();
  const area = areas.find((a) => a.id === areaId);

  if (!area) {
    if (isLoading) return <Loading />;
    return (
      <>
        <PageHeader title="Area not found" subtitle="It may have been archived." />
        <button type="button" className="btn btn-secondary" style={{ alignSelf: "flex-start" }} onClick={() => onNavigate("areas")}>
          Manage areas
        </button>
      </>
    );
  }
  return <AreaView area={area} onNavigate={onNavigate} />;
}

function AreaView({ area, onNavigate }: { area: Area; onNavigate: (page: PageId) => void }) {
  const { token } = useAuth();
  const { reload: reloadAreas } = useAreas();
  const stats = useResource(useCallback((t: string) => areasApi.stats(t, area.id), [area.id]));
  const entries = useResource(useCallback((t: string) => entriesApi.list(t, { areaId: area.id }), [area.id]));
  const coach = useResource(insightsApi.recommendations);
  const areaRecs = (coach.data?.recommendations ?? []).filter((r) => r.areaId === area.id);
  const [date, setDate] = useState(todayInput);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ entryId: string; text: string } | null>(null);
  const [editing, setEditing] = useState(false);

  const isToday = date === todayInput();
  const statsById = useMemo(() => new Map((stats.data?.metrics ?? []).map((s) => [s.metricId, s])), [stats.data]);
  const entryList = entries.data ?? [];
  const refresh = () => Promise.all([stats.reload(), entries.reload(), coach.reload()]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const log = (metric: Metric, value: number) =>
    run(async () => {
      if (!token) return;
      const entry = await entriesApi.create(token, { metricId: metric.id, date, value });
      setToast({ entryId: entry.id, text: `Logged ${fmt(metric, value)} · ${metric.name}${isToday ? "" : ` for ${formatDay(date)}`}` });
      await refresh();
    });

  const removeEntry = (id: string) =>
    run(async () => {
      if (!token) return;
      await entriesApi.remove(token, id);
      if (toast?.entryId === id) setToast(null);
      await refresh();
    });

  /** Undo for yes/no: clears that day's entries for the metric. */
  const clearDay = (metric: Metric) =>
    run(async () => {
      if (!token) return;
      const ids = entryList.filter((e) => e.metricId === metric.id && e.date.slice(0, 10) === date).map((e) => e.id);
      await Promise.all(ids.map((id) => entriesApi.remove(token, id)));
      await refresh();
    });

  const metricName = (id: string) => area.metrics.find((m) => m.id === id);

  return (
    <>
      <PageHeader
        title={area.name}
        subtitle={area.purpose ?? undefined}
        icon={<AreaIcon icon={area.icon} />}
        action={
          <button type="button" className="btn btn-secondary" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            <IconEdit /> {editing ? "Done editing" : "Edit area"}
          </button>
        }
      />

      {editing && (
        <EditArea
          area={area}
          onSaved={async () => {
            await Promise.all([reloadAreas(), refresh()]);
          }}
          onArchived={async () => {
            await reloadAreas();
            onNavigate("dashboard");
          }}
        />
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <div className="log-bar">
        <label className="log-date">
          <span>Logging for</span>
          <input type="date" value={date} max={todayInput()} onChange={(e) => setDate(e.target.value || todayInput())} />
        </label>
        {!isToday && (
          <button type="button" className="link" onClick={() => setDate(todayInput())}>
            Back to today
          </button>
        )}
        {toast && (
          <div className="toast" role="status">
            <IconCheck /> {toast.text}
            <button type="button" className="link" onClick={() => void removeEntry(toast.entryId)}>
              Undo
            </button>
          </div>
        )}
      </div>

      {area.metrics.length === 0 ? (
        <Empty>This area has nothing to track yet. Add a metric under "Edit area".</Empty>
      ) : (
        <div className="metric-grid">
          {area.metrics.map((m) => (
            <MetricCard
              key={m.id}
              metric={m}
              stats={statsById.get(m.id)}
              value={dayValue(m, entryList, date)}
              dayLabel={isToday ? "today" : formatDay(date)}
              onLog={(v) => log(m, v)}
              onClear={() => clearDay(m)}
            />
          ))}
        </div>
      )}

      {stats.error && <ErrorText>{stats.error}</ErrorText>}

      {areaRecs.length > 0 && (
        <Card title="Coach" icon={<IconSparkles />} aside="From your numbers">
          <RecommendationList items={areaRecs} showArea={false} />
        </Card>
      )}

      <Columns main={<HabitsCard areaId={area.id} />} side={<GoalsCard areaId={area.id} />} />

      {stats.data && area.metrics.length > 0 && (
        <Card title="Last 12 weeks">
          <div className="chart-grid">
            {area.metrics.map((m) => {
              const s = statsById.get(m.id);
              if (!s) return null;
              return (
                <WeeklyBars
                  key={m.id}
                  title={m.name}
                  unit={m.type === "BOOLEAN" ? "days" : m.type === "RATING" ? "avg" : (m.unit ?? m.type.toLowerCase())}
                  points={s.weeks.map((w) => ({ key: w.weekStart, label: formatDay(w.weekStart, { month: "short", day: "numeric" }), value: w.value }))}
                />
              );
            })}
          </div>
        </Card>
      )}

      <Card title="Recent entries" aside={entryList.length ? `${entryList.length} shown` : undefined}>
        {entries.isLoading && !entries.data && <Loading />}
        {entries.data?.length === 0 && <Empty>Nothing logged yet. Use the cards above. Logging several times a day is fine; entries add up.</Empty>}
        {entryList.slice(0, 30).map((e) => {
          const m = metricName(e.metricId);
          return (
            <div key={e.id} className="entry">
              <div style={{ minWidth: 0 }}>
                <div className="entry-title">
                  {m?.name ?? "Archived metric"} · {m ? fmt(m, e.value) : e.value}
                </div>
                <div className="entry-meta">
                  {formatDay(e.date)} · {new Date(e.createdAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                  {e.note ? ` · ${e.note}` : ""}
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => void removeEntry(e.id)} aria-label="Delete entry" title="Delete">
                <IconTrash />
              </button>
            </div>
          );
        })}
      </Card>
    </>
  );
}

// ── Metric card with quick logging ──────────────────────────────────

const QUICK: Partial<Record<Metric["type"], number[]>> = {
  DURATION: [5, 10, 15, 30],
  COUNT: [1, 5, 10],
};

function MetricCard({
  metric,
  stats,
  value,
  dayLabel,
  onLog,
  onClear,
}: {
  metric: Metric;
  stats: MetricStats | undefined;
  value: number | null;
  dayLabel: string;
  onLog: (value: number) => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const target = stats?.targetProgress;

  const submit = async (v: number) => {
    setBusy(true);
    try {
      await onLog(v);
    } finally {
      setBusy(false);
    }
  };

  const submitCustom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = Number(custom);
    if (!custom.trim() || !Number.isFinite(v)) return;
    void submit(v).then(() => setCustom(""));
  };

  const pct = target && target.value !== null ? Math.min(1, metric.direction === "LOWER_BETTER" ? (target.met ? 1 : target.target / target.value) : target.value / target.target) : 0;

  return (
    <section className="metric-card">
      <div className="metric-card-head">
        <h3>{metric.name}</h3>
        {stats && stats.streak > 0 && (
          <span className="metric-streak" title="Day streak">
            <IconFlame /> {stats.streak}
          </span>
        )}
      </div>

      <div className="metric-value">
        <span className="num">{metric.type === "BOOLEAN" ? (value === 1 ? "Done" : "Not yet") : fmt(metric, value)}</span>
        <span className="metric-value-label">{dayLabel}</span>
      </div>

      {target ? (
        <div className="metric-target">
          <div className="progress" aria-hidden>
            <span style={{ width: `${pct * 100}%`, ...(target.met ? { background: "var(--success)" } : {}) }} />
          </div>
          <div className="metric-target-text">
            {target.met && <IconCheck />}
            {fmt(metric, target.value, true)} {metric.direction === "LOWER_BETTER" ? "of max" : "of"} {fmt(metric, target.target, true)}{" "}
            {target.period === "DAY" ? "today" : "this week"}
          </div>
        </div>
      ) : (
        stats && <div className="metric-target-text">This week: {fmt(metric, stats.week, true)}</div>
      )}

      <div className="quick-log">
        {metric.type === "BOOLEAN" &&
          (value === 1 ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void onClear()} disabled={busy}>
              Undo
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => void submit(1)} disabled={busy}>
              <IconCheck /> Mark done
            </button>
          ))}

        {metric.type === "RATING" && (
          <div className="rating-row" role="group" aria-label={`Rate ${metric.name}`}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className="rating-btn" onClick={() => void submit(n)} disabled={busy}>
                {n}
              </button>
            ))}
          </div>
        )}

        {(metric.type === "DURATION" || metric.type === "COUNT" || metric.type === "NUMBER") && (
          <>
            {QUICK[metric.type]?.map((q) => (
              <button key={q} type="button" className="chip-btn" onClick={() => void submit(q)} disabled={busy}>
                +{q}
                {metric.type === "DURATION" ? "m" : ""}
              </button>
            ))}
            <form onSubmit={submitCustom} className="quick-custom">
              <input
                type="number"
                min="0"
                step={metric.type === "COUNT" ? "1" : "any"}
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder={metric.type === "DURATION" ? "min" : (metric.unit ?? "value")}
                aria-label={`Amount for ${metric.name}`}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !custom.trim()} aria-label={`Log ${metric.name}`}>
                <IconPlus />
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

// ── Editing an area and its metrics ─────────────────────────────────

function EditArea({ area, onSaved, onArchived }: { area: Area; onSaved: () => Promise<void>; onArchived: () => Promise<void> }) {
  const { token } = useAuth();
  const catalog = useResource(useCallback((t: string) => areasApi.templates(t), []));
  const [draft, setDraft] = useState<AreaDraft>({ name: area.name, icon: area.icon, color: area.color, purpose: area.purpose ?? "" });
  const [metrics, setMetrics] = useState<MetricDraft[]>(() => area.metrics.map(draftFromMetric));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    if (!draft.name.trim()) return setError("The area needs a name.");
    const parsed = metrics.map((m) => ({ draft: m, input: metricFromDraft(m) }));
    const bad = parsed.find((p) => typeof p.input === "string");
    if (bad) return setError(bad.input as string);

    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await areasApi.update(token, area.id, { name: draft.name.trim(), icon: draft.icon, color: draft.color, purpose: draft.purpose.trim() || null });
      for (const { draft: d, input } of parsed) {
        if (typeof input === "string") continue;
        if (d.id) {
          const { type: _type, ...changes } = input;
          void _type;
          await areasApi.updateMetric(token, area.id, d.id, changes);
        } else {
          await areasApi.addMetric(token, area.id, input);
        }
      }
      // Metrics removed from the list are archived; their entries are kept.
      const kept = new Set(metrics.map((m) => m.id).filter(Boolean));
      for (const m of area.metrics) if (!kept.has(m.id)) await areasApi.archiveMetric(token, area.id, m.id);
      await onSaved();
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    if (!token || !window.confirm(`Archive "${area.name}"? It disappears from Apex, but its history is kept.`)) return;
    try {
      await areasApi.archive(token, area.id);
      await onArchived();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <form onSubmit={save} className="new-area-form">
      <Card title="Edit area">
        {catalog.data ? <AreaFields draft={draft} onChange={setDraft} icons={catalog.data.icons} colors={catalog.data.colors} /> : <Loading />}
      </Card>
      <Card title="Metrics" aside={`${metrics.length}/10`}>
        <p className="muted-note">Removing a metric archives it. Its entries are kept. A metric's type can't be changed once it exists.</p>
        {metrics.map((m, i) => (
          <MetricEditor
            key={m.key}
            draft={m}
            typeLocked={Boolean(m.id)}
            onChange={(d) => setMetrics((all) => all.map((x, j) => (j === i ? d : x)))}
            {...(metrics.length > 1 ? { onRemove: () => setMetrics((all) => all.filter((_, j) => j !== i)) } : {})}
          />
        ))}
        {metrics.length < 10 && (
          <button type="button" className="btn btn-secondary" style={{ alignSelf: "flex-start" }} onClick={() => setMetrics((all) => [...all, newMetricDraft()])}>
            <IconPlus /> Add a metric
          </button>
        )}
      </Card>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={() => void archive()} disabled={busy}>
          <IconArchive /> Archive area
        </button>
        <span style={{ flex: 1 }} />
        {saved && <span className="muted-note">Saved</span>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
