import { useState } from "react";
import { colors } from "../styles/tokens";

export type BarPoint = { key: string; label: string; value: number | null };

// Rounds a max up to a clean axis number (1, 2, 5 x 10^n).
function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  for (const step of [1, 2, 5, 10]) if (value <= step * exp) return step * exp;
  return 10 * exp;
}

const H = 120;

// Single-series weekly columns: the title names the series (no legend), every
// bar has a hover/focus tooltip, and only the latest week is labelled.
export function WeeklyBars(props: { title: string; unit: string; points: BarPoint[]; format?: (v: number) => string; pillar?: string }) {
  const { title, unit, points, pillar } = props;
  const format = props.format ?? ((v: number) => String(v));
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.map((p) => p.value ?? 0)));
  const tip = active !== null ? points[active] : undefined;

  return (
    <figure data-pillar={pillar} style={{ margin: 0, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 650, display: "inline-flex", alignItems: "center", gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 3, background: colors.pillar }} />{title}</span>
        <span style={{ fontSize: 12, color: colors.textSecondary }}>{unit} per week</span>
      </figcaption>

      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: H, fontSize: 11, color: colors.textMuted, textAlign: "right", minWidth: 22 }}>
          <span style={{ transform: "translateY(-6px)" }}>{format(max)}</span>
          <span style={{ transform: "translateY(6px)" }}>0</span>
        </div>

        <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, borderTop: `1px solid ${colors.hairline}` }} />
          <div style={{ position: "absolute", left: 0, right: 0, top: H, borderTop: `1px solid ${colors.border}` }} />

          <div style={{ display: "flex", alignItems: "flex-end", height: H, gap: 2 }} onMouseLeave={() => setActive(null)}>
            {points.map((p, i) => (
              <button
                key={p.key}
                type="button"
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                aria-label={`Week of ${p.label}: ${p.value === null ? "no data" : `${format(p.value)} ${unit}`}`}
                style={{ flex: 1, height: "100%", border: "none", background: "transparent", padding: 0, cursor: "default", display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center" }}
              >
                {i === points.length - 1 && p.value !== null && p.value > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: colors.textPrimary, marginBottom: 3 }}>{format(p.value)}</span>
                )}
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    maxWidth: 24,
                    height: p.value ? Math.max((p.value / max) * H, 2) : 0,
                    background: i === points.length - 1 ? colors.pillar : `color-mix(in srgb, ${colors.pillar} 55%, transparent)`,
                    opacity: active === null || active === i ? 1 : 0.4,
                    borderRadius: "5px 5px 2px 2px",
                    transition: "opacity 0.15s, height 0.5s cubic-bezier(0.2,0.7,0.2,1)",
                  }}
                />
              </button>
            ))}
          </div>

          {tip && active !== null && (
            <div
              role="status"
              style={{
                position: "absolute",
                top: -8,
                left: `${((active + 0.5) / points.length) * 100}%`,
                transform: `translate(${active > points.length / 2 ? "-100%" : "0"}, -100%)`,
                background: colors.inverse,
                color: colors.onInverse,
                boxShadow: "var(--shadow-md)",
                fontSize: 12,
                padding: "6px 10px",
                borderRadius: 8,
                whiteSpace: "nowrap",
                pointerEvents: "none",
                zIndex: 2,
              }}
            >
              <div style={{ opacity: 0.75 }}>Week of {tip.label}</div>
              <div style={{ fontWeight: 700 }}>{tip.value === null ? "No data" : `${format(tip.value)} ${unit}`}</div>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: colors.textMuted, paddingLeft: 30 }}>
        <span>{points[0]?.label}</span>
        <span>This week</span>
      </div>
    </figure>
  );
}
