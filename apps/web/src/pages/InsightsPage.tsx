import { useState } from "react";
import type { CSSProperties } from "react";
import { useAreas } from "../context/areasContext";
import { insightsApi } from "../api/modules";
import type { Correlation, WeekPoint } from "../api/modules";
import { useResource } from "../hooks/useResource";
import { Card, Empty, ErrorText, Loading, PageHeader } from "../components/ui";
import { IconSparkles } from "../components/icons";
import { WeeklyBars } from "../components/WeeklyBars";
import { RecommendationList } from "../components/Recommendations";
import { CoachThread } from "../features/coach/CoachThread";
import { formatDay } from "../utils/format";
import { colors } from "../styles/tokens";

const loadOverview = (token: string) => insightsApi.overview(token, 12);
const loadCoach = (token: string) => insightsApi.recommendations(token);

const SERIES: { key: keyof Omit<WeekPoint, "weekStart">; title: string; unit: string; pillar: string }[] = [
  { key: "runKm", title: "Running", unit: "km", pillar: "running" },
  { key: "footballSessions", title: "Football", unit: "sessions", pillar: "football" },
  { key: "codingHours", title: "Coding", unit: "hrs", pillar: "coding" },
  { key: "avgSleep", title: "Sleep", unit: "h avg", pillar: "recovery" },
  { key: "habitCheckIns", title: "Habits", unit: "check-ins", pillar: "habits" },
];

function describe(c: Correlation): string {
  if (!c.enoughData) return `Needs ${Math.max(0, 5 - c.n)} more day${5 - c.n === 1 ? "" : "s"} with both logged`;
  if (c.r === null) return "No variation yet";
  const dir = c.r > 0 ? "rise together" : "move opposite";
  return `${c.strength} · ${dir} (r = ${c.r}, ${c.n} days)`;
}

export function InsightsPage() {
  const overview = useResource(loadOverview);
  const coach = useResource(loadCoach);
  const [showTable, setShowTable] = useState(false);
  const { areas } = useAreas();
  const areaColor = new Map(areas.map((a) => [a.id, a.color]));
  const weeks = overview.data?.weeks ?? [];
  const label = (w: WeekPoint) => formatDay(w.weekStart, { month: "short", day: "numeric" });

  return (
    <>
      <PageHeader title="Insights" subtitle="Patterns across your pillars, and what to do about them." />

      <Card title="AI coach" icon={<IconSparkles />} aside={coach.data?.claudeAvailable ? "Rules + Claude" : "Rule-based"}>
        {coach.isLoading && !coach.data && <Loading />}
        {coach.error && <ErrorText>{coach.error}</ErrorText>}
        {coach.data && <RecommendationList items={coach.data.recommendations} resolved={coach.data.resolved} />}
        {coach.data?.recommendations.length === 0 && coach.data.resolved.length === 0 && <Empty>Nothing to flag right now. Keep logging.</Empty>}

        {coach.data?.claudeAvailable && (
          <div style={{ borderTop: `1px solid ${colors.hairline}`, paddingTop: 12 }}>
            <CoachThread claudeAvailable={coach.data.claudeAvailable} />
          </div>
        )}
      </Card>

      <Card
        title="Last 12 weeks"
        aside={
          <button type="button" onClick={() => setShowTable((v) => !v)} className="btn btn-secondary btn-sm">
            {showTable ? "Show charts" : "Show table"}
          </button>
        }
      >
        {overview.isLoading && !overview.data && <Loading />}
        {overview.error && <ErrorText>{overview.error}</ErrorText>}
        {weeks.length > 0 && !showTable && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 28 }}>
            {SERIES.map((s) => (
              <WeeklyBars key={s.key} pillar={s.pillar} title={s.title} unit={s.unit} points={weeks.map((w) => ({ key: w.weekStart, label: label(w), value: w[s.key] }))} />
            ))}
          </div>
        )}
        {weeks.length > 0 && showTable && (
          <div style={{ overflowX: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Week of</th>
                  {SERIES.map((s) => (
                    <th key={s.key} style={{ textAlign: "right" }}>{s.title} ({s.unit})</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...weeks].reverse().map((w) => (
                  <tr key={w.weekStart}>
                    <td>{label(w)}</td>
                    {SERIES.map((s) => (
                      <td key={s.key} style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{w[s.key] ?? "–"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Cross-pillar patterns" aside="Correlation, not proof">
        {/* Custom-area pairs (spec 4.7) only appear once they have enough days, so they can't flood the list. */}
        {overview.data?.correlations.filter((c) => !c.areaId || c.enoughData).map((c) => (
          <div key={c.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: `1px solid ${colors.hairline}`, flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 8 }}>
              {c.areaId && <span className="tag-dot" aria-hidden style={{ "--tag": areaColor.get(c.areaId) } as CSSProperties} />}
              {c.label}
            </span>
            <span style={{ fontSize: 13, color: c.enoughData && c.strength !== "weak" ? colors.textPrimary : colors.textSecondary }}>{describe(c)}</span>
          </div>
        ))}
        <div style={{ fontSize: 12, color: colors.textSecondary }}>
          Uses the last 12 weeks. A pattern appears once at least 5 days have both measures logged; r runs from −1 to 1.
        </div>
      </Card>
    </>
  );
}

