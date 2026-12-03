import type { CSSProperties, ReactNode } from "react";
import type { Recommendation, ResolvedFlag } from "../api/modules";
import { colors } from "../styles/tokens";
import { allFlagsNew, flagLabel, resolvedNote } from "../features/coach/memory";
import { IconAlert, IconCheck, IconInfo } from "./icons";

const TONE: Record<Recommendation["severity"], { bg: string; fg: string; icon: ReactNode; label: string }> = {
  warning: { bg: colors.dangerSoft, fg: colors.danger, icon: <IconAlert />, label: "Watch" },
  info: { bg: colors.muted, fg: colors.textSecondary, icon: <IconInfo />, label: "Tip" },
  positive: { bg: colors.successSoft, fg: colors.success, icon: <IconCheck />, label: "Nice" },
};

/** Status always ships with an icon + label, never colour alone. */
export function RecommendationList({ items, resolved = [], showArea = true }: { items: Recommendation[]; resolved?: ResolvedFlag[]; showArea?: boolean }) {
  const allNew = allFlagsNew(items);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {items.map((rec) => {
        const tone = TONE[rec.severity];
        const since = flagLabel(rec, allNew);
        return (
          <div key={rec.id} className="rec">
            <span aria-hidden className="rec-icon" style={{ background: tone.bg, color: tone.fg }}>
              {tone.icon}
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              {showArea && rec.areaName && (
                <span className="rec-area" style={{ "--tag": rec.color } as CSSProperties}>
                  <span className="tag-dot" aria-hidden />
                  {rec.areaName}
                </span>
              )}
              <div style={{ fontSize: 14, fontWeight: 650 }}>
                <span className="rec-tag" style={{ color: tone.fg }}>{tone.label}</span>
                {rec.title}
              </div>
              <div style={{ fontSize: 13, color: colors.textSecondary, lineHeight: 1.5, marginTop: 3 }}>{rec.detail}</div>
              {since && (
                <span className={rec.flaggedDays === 0 ? "rec-since rec-since-new" : "rec-since"} title={rec.flaggedSince ? `Since ${new Date(rec.flaggedSince).toLocaleDateString()}` : undefined}>
                  {since}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {resolved.map((f) => (
        <div key={`resolved-${f.ruleId}`} className="rec rec-resolved">
          <span aria-hidden className="rec-icon" style={{ background: colors.successSoft, color: colors.success }}>
            <IconCheck />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 650 }}>
              <span className="rec-tag" style={{ color: colors.success }}>Resolved</span>
              <span className="rec-resolved-title">{f.title}</span>
            </div>
            <div style={{ fontSize: 13, color: colors.textSecondary, lineHeight: 1.5, marginTop: 3 }}>{resolvedNote(f)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
