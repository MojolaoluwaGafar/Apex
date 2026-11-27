import { useCallback, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useAreas } from "../context/areasContext";
import { areasApi, type AreaTemplate, type MetricInput } from "../api/areas";
import { errorMessage, useResource } from "../hooks/useResource";
import { areaPage, type PageId } from "../components/pages";
import { Card, ErrorText, Loading, PageHeader } from "../components/ui";
import { AreaFields, MetricEditor, type AreaDraft } from "../components/areaForms";
import { METRIC_TYPE_LABEL, draftFromMetric, metricFromDraft, newMetricDraft, type MetricDraft } from "../components/areaDrafts";
import { AreaIcon, IconArrowRight, IconPlus } from "../components/icons";

const MAX_METRICS = 10;

/** Pick a template (or blank), then name the area and choose what to track. */
export function NewAreaPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { token } = useAuth();
  const { reload } = useAreas();
  const catalog = useResource(useCallback((t: string) => areasApi.templates(t), []));
  const [template, setTemplate] = useState<AreaTemplate | "blank" | null>(null);
  const [draft, setDraft] = useState<AreaDraft>({ name: "", icon: "target", color: "#0d9488", purpose: "" });
  const [metrics, setMetrics] = useState<MetricDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = (t: AreaTemplate | "blank") => {
    setTemplate(t);
    setError(null);
    if (t === "blank") {
      setDraft({ name: "", icon: "target", color: catalog.data?.colors[6] ?? "#0d9488", purpose: "" });
      setMetrics([newMetricDraft()]);
    } else {
      setDraft({ name: t.name, icon: t.icon, color: t.color, purpose: t.purpose });
      setMetrics(t.metrics.map(draftFromMetric));
    }
    window.scrollTo({ top: 0 });
  };

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !template) return;
    if (!draft.name.trim()) return setError("Give your area a name.");
    if (metrics.length === 0) return setError("Add at least one thing to track.");
    const parsed: MetricInput[] = [];
    for (const m of metrics) {
      const result = metricFromDraft(m);
      if (typeof result === "string") return setError(result);
      parsed.push(result);
    }
    setBusy(true);
    setError(null);
    try {
      const area = await areasApi.create(token, {
        ...(template !== "blank" ? { templateKey: template.key } : {}),
        name: draft.name.trim(),
        icon: draft.icon,
        color: draft.color,
        ...(draft.purpose.trim() ? { purpose: draft.purpose.trim() } : {}),
        metrics: parsed,
      });
      await reload();
      onNavigate(areaPage(area.id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!template) {
    return (
      <>
        <PageHeader icon={<IconPlus />} title="Add an area" subtitle="Pick a part of your life to track, learn and improve in. Start from a template or from scratch." />
        {catalog.error && <ErrorText>{catalog.error}</ErrorText>}
        {catalog.isLoading && <Loading />}
        {catalog.data && (
          <div className="template-grid">
            {catalog.data.templates.map((t) => (
              <button key={t.key} type="button" className="template-card" data-pillar="custom" style={{ "--pillar": t.color } as CSSProperties} onClick={() => choose(t)}>
                <span className="nav-icon">
                  <AreaIcon icon={t.icon} />
                </span>
                <span className="template-name">{t.name}</span>
                <span className="template-desc">{t.description}</span>
                <span className="template-metrics">{t.metrics.map((m) => m.name).join(" · ")}</span>
              </button>
            ))}
            <button type="button" className="template-card template-blank" onClick={() => choose("blank")}>
              <span className="nav-icon nav-icon-neutral">
                <IconPlus />
              </span>
              <span className="template-name">Start from blank</span>
              <span className="template-desc">Name it and choose exactly what to track.</span>
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader
        icon={<AreaIcon icon={draft.icon} />}
        title={template === "blank" ? "New area" : `New area: ${template.name}`}
        subtitle="Make it yours. You can change any of this later."
        action={
          <button type="button" className="btn btn-secondary" onClick={() => setTemplate(null)}>
            Back to templates
          </button>
        }
      />
      <form onSubmit={create} className="new-area-form">
        <Card title="About this area">
          {catalog.data && <AreaFields draft={draft} onChange={setDraft} icons={catalog.data.icons} colors={catalog.data.colors} />}
        </Card>

        <Card title="What will you track?" aside={`${metrics.length}/${MAX_METRICS}`}>
          <p className="muted-note">
            Log as often as you like; entries on the same day add up. Types: {Object.values(METRIC_TYPE_LABEL).join(", ")}.
          </p>
          {metrics.map((m, i) => (
            <MetricEditor
              key={m.key}
              draft={m}
              onChange={(d) => setMetrics((all) => all.map((x, j) => (j === i ? d : x)))}
              {...(metrics.length > 1 ? { onRemove: () => setMetrics((all) => all.filter((_, j) => j !== i)) } : {})}
            />
          ))}
          {metrics.length < MAX_METRICS && (
            <button type="button" className="btn btn-secondary" style={{ alignSelf: "flex-start" }} onClick={() => setMetrics((all) => [...all, newMetricDraft()])}>
              <IconPlus /> Add a metric
            </button>
          )}
        </Card>

        {error && <ErrorText>{error}</ErrorText>}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setTemplate(null)} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-accent" disabled={busy}>
            {busy ? "Creating…" : (
              <>
                Create area <IconArrowRight />
              </>
            )}
          </button>
        </div>
      </form>
    </>
  );
}
