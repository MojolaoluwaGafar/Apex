import type { CSSProperties } from "react";
import type { MetricType } from "../api/areas";
import { METRIC_TYPE_LABEL, type MetricDraft } from "./areaDrafts";
import { AreaIcon, IconTrash } from "./icons";

// Form pieces shared by "New area", area editing and metric management.

export type AreaDraft = { name: string; icon: string; color: string; purpose: string };

export function AreaFields({ draft, onChange, icons, colors }: { draft: AreaDraft; onChange: (d: AreaDraft) => void; icons: string[]; colors: string[] }) {
  return (
    <div className="area-fields" style={{ "--pillar": draft.color } as CSSProperties} data-pillar="custom">
      <div className="area-preview">
        <span className="page-icon">
          <AreaIcon icon={draft.icon} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="area-preview-name">{draft.name || "Your area"}</div>
          <div className="area-preview-purpose">{draft.purpose || "What does getting better look like?"}</div>
        </div>
      </div>
      <label className="field">
        Name
        <input type="text" required maxLength={40} value={draft.name} onChange={(e) => onChange({ ...draft, name: e.target.value })} placeholder="Spanish" />
      </label>
      <label className="field">
        <span>
          Purpose <span className="field-hint">(optional)</span>
        </span>
        <input type="text" maxLength={140} value={draft.purpose} onChange={(e) => onChange({ ...draft, purpose: e.target.value })} placeholder="Hold a real conversation by summer" />
      </label>
      <div className="field">
        Icon
        <div className="picker" role="radiogroup" aria-label="Icon">
          {icons.map((icon) => (
            <button key={icon} type="button" role="radio" aria-checked={draft.icon === icon} aria-label={icon} className="picker-icon" onClick={() => onChange({ ...draft, icon })}>
              <AreaIcon icon={icon} />
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        Colour
        <div className="picker" role="radiogroup" aria-label="Colour">
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={draft.color === color}
              aria-label={color}
              className="picker-color"
              style={{ background: color }}
              onClick={() => onChange({ ...draft, color })}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Metrics ─────────────────────────────────────────────────────────

function targetUnit(d: MetricDraft): string {
  if (d.type === "BOOLEAN") return "days";
  if (d.type === "DURATION") return "min";
  if (d.type === "RATING") return "avg";
  return d.unit || "";
}

export function MetricEditor({ draft, onChange, onRemove, typeLocked }: { draft: MetricDraft; onChange: (d: MetricDraft) => void; onRemove?: () => void; typeLocked?: boolean }) {
  const set = <K extends keyof MetricDraft>(k: K, v: MetricDraft[K]) => onChange({ ...draft, [k]: v });
  return (
    <div className="metric-editor">
      <div className="metric-editor-row">
        <label className="field" style={{ flex: "2 1 160px" }}>
          Metric
          <input type="text" maxLength={40} value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Practice" />
        </label>
        <label className="field" style={{ flex: "1 1 140px" }}>
          Type
          <select
            value={draft.type}
            disabled={typeLocked}
            title={typeLocked ? "The type can't change once entries exist" : undefined}
            onChange={(e) => {
              const type = e.target.value as MetricType;
              // Yes/no only makes sense as "days per week".
              onChange({ ...draft, type, targetPeriod: type === "BOOLEAN" && draft.targetPeriod === "DAY" ? "WEEK" : draft.targetPeriod });
            }}
          >
            {(Object.keys(METRIC_TYPE_LABEL) as MetricType[]).map((t) => (
              <option key={t} value={t}>
                {METRIC_TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        {draft.type === "NUMBER" && (
          <label className="field" style={{ flex: "0 1 90px" }}>
            Unit
            <input type="text" maxLength={12} value={draft.unit} onChange={(e) => set("unit", e.target.value)} placeholder="pages" />
          </label>
        )}
        {onRemove && (
          <button type="button" className="icon-btn metric-remove" onClick={onRemove} aria-label={`Remove ${draft.name || "metric"}`}>
            <IconTrash />
          </button>
        )}
      </div>
      <div className="metric-editor-row">
        <label className="field" style={{ flex: "1 1 140px" }}>
          Target
          <select value={draft.targetPeriod} onChange={(e) => set("targetPeriod", e.target.value as MetricDraft["targetPeriod"])}>
            <option value="">No target</option>
            {draft.type !== "BOOLEAN" && <option value="DAY">Per day</option>}
            <option value="WEEK">{draft.type === "BOOLEAN" ? "Days per week" : "Per week"}</option>
          </select>
        </label>
        {draft.targetPeriod && (
          <label className="field" style={{ flex: "1 1 110px" }}>
            <span>
              {draft.lowerBetter ? "At most" : "At least"} {targetUnit(draft) && <span className="field-hint">({targetUnit(draft)})</span>}
            </span>
            <input type="number" min="0" step="any" value={draft.targetValue} onChange={(e) => set("targetValue", e.target.value)} placeholder={draft.type === "BOOLEAN" ? "3" : "20"} />
          </label>
        )}
        {(draft.type === "NUMBER" || draft.type === "COUNT" || draft.type === "DURATION") && (
          <label className="check-inline">
            <input type="checkbox" checked={draft.lowerBetter} onChange={(e) => set("lowerBetter", e.target.checked)} />
            Less is better
          </label>
        )}
      </div>
    </div>
  );
}
