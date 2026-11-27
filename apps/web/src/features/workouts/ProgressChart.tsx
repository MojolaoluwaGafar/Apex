import { useState } from "react";
import { colors } from "../../styles/tokens";

export type ProgressPoint = { key: string; label: string; value: number; highlight?: boolean };

const H = 150;

/** A clean axis range around the data (not from zero: this shows change). */
function axisRange(values: number[]): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max) * 0.2, 1);
  const raw = span / 4;
  const exp = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * exp).find((s) => s >= raw) ?? 10 * exp;
  const lo = Math.max(0, Math.floor((min - step * 0.5) / step) * step);
  return [lo, Math.ceil((max + step * 0.5) / step) * step];
}

// One series over sessions: the title names it (no legend), points get a
// hover/focus tooltip, records are drawn as filled points, and only the
// latest value is labelled. Lines and points sit in HTML percentage space so
// the 2px stroke and round markers survive any width.
export function ProgressChart(props: { title: string; points: ProgressPoint[]; format: (v: number) => string }) {
  const { title, points, format } = props;
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;

  const [lo, hi] = axisRange(points.map((p) => p.value));
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100);
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.value)}`).join(" ");
  const last = points[points.length - 1]!;
  const tip = active !== null ? points[active] : undefined;

  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
      <figcaption style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 650 }}>{title}</span>
        <span style={{ fontSize: 12, color: colors.textSecondary }}>per session</span>
      </figcaption>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: H, fontSize: 11, color: colors.textMuted, textAlign: "right", minWidth: 34 }}>
          <span style={{ transform: "translateY(-6px)" }}>{format(hi)}</span>
          <span style={{ transform: "translateY(6px)" }}>{format(lo)}</span>
        </div>

        <div style={{ position: "relative", flex: 1, minWidth: 0, height: H, margin: "0 6px" }} onMouseLeave={() => setActive(null)}>
          <div style={{ position: "absolute", inset: "0 -6px auto", borderTop: `1px solid ${colors.hairline}` }} />
          <div style={{ position: "absolute", inset: "50% -6px auto", borderTop: `1px solid ${colors.hairline}` }} />
          <div style={{ position: "absolute", inset: "100% -6px auto", borderTop: `1px solid ${colors.border}` }} />

          {points.length > 1 && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", overflow: "visible" }}>
              <path d={path} fill="none" stroke={colors.pillar} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          )}

          {active !== null && (
            <div style={{ position: "absolute", top: 0, bottom: 0, left: `${x(active)}%`, borderLeft: `1px dashed ${colors.border}`, pointerEvents: "none" }} />
          )}

          {points.map((p, i) => (
            <span
              key={p.key}
              aria-hidden
              style={{
                position: "absolute",
                left: `${x(i)}%`,
                top: `${y(p.value)}%`,
                width: active === i ? 12 : 9,
                height: active === i ? 12 : 9,
                transform: "translate(-50%, -50%)",
                borderRadius: "50%",
                background: p.highlight ? colors.pillar : colors.surface,
                border: `2px solid ${colors.pillar}`,
                boxShadow: `0 0 0 2px ${colors.surface}`,
                transition: "width 0.12s, height 0.12s",
                pointerEvents: "none",
              }}
            />
          ))}

          {/* Hit targets: one full-height column per point, wider than the mark. */}
          <div style={{ position: "absolute", inset: "0 -6px", display: "flex" }}>
            {points.map((p, i) => (
              <button
                key={p.key}
                type="button"
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                aria-label={`${p.label}: ${format(p.value)}${p.highlight ? ", new record" : ""}`}
                style={{ flex: 1, border: "none", background: "transparent", padding: 0, cursor: "default" }}
              />
            ))}
          </div>

          {active === null && (
            <span
              style={{
                position: "absolute",
                left: `${x(points.length - 1)}%`,
                top: `${y(last.value)}%`,
                transform: `translate(${points.length === 1 ? "-50%" : "-100%"}, -190%)`,
                fontSize: 11,
                fontWeight: 700,
                color: colors.textPrimary,
                whiteSpace: "nowrap",
                pointerEvents: "none",
              }}
            >
              {format(last.value)}
            </span>
          )}

          {tip && active !== null && (
            <div
              role="status"
              style={{
                position: "absolute",
                top: `${y(tip.value)}%`,
                left: `${x(active)}%`,
                transform: `translate(${x(active) > 50 ? "calc(-100% - 12px)" : "12px"}, -50%)`,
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
              <div style={{ opacity: 0.75 }}>{tip.label}</div>
              <div style={{ fontWeight: 700 }}>
                {format(tip.value)}
                {tip.highlight ? " · record" : ""}
              </div>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: colors.textMuted, paddingLeft: 48 }}>
        <span>{points[0]!.label}</span>
        {points.length > 1 && <span>{last.label}</span>}
      </div>
    </figure>
  );
}
