import type { Metric, MetricInput, MetricType, TargetPeriod } from "../api/areas";

// Draft shapes and conversions for the area/metric forms (see areaForms.tsx).

export type MetricDraft = {
  key: string;
  id?: string;
  name: string;
  type: MetricType;
  unit: string;
  lowerBetter: boolean;
  targetValue: string;
  targetPeriod: "" | TargetPeriod;
};

export const METRIC_TYPE_LABEL: Record<MetricType, string> = {
  DURATION: "Time (minutes)",
  COUNT: "Count",
  NUMBER: "Number with unit",
  BOOLEAN: "Yes / no",
  RATING: "Rating 1–10",
};

let nextKey = 0;
export const newMetricDraft = (over: Partial<MetricDraft> = {}): MetricDraft => ({
  key: `m${nextKey++}`,
  name: "",
  type: "DURATION",
  unit: "",
  lowerBetter: false,
  targetValue: "",
  targetPeriod: "",
  ...over,
});

export function draftFromMetric(m: Metric | MetricInput): MetricDraft {
  return newMetricDraft({
    ...("id" in m ? { id: m.id } : {}),
    name: m.name,
    type: m.type,
    unit: m.unit ?? "",
    lowerBetter: m.direction === "LOWER_BETTER",
    targetValue: m.targetValue != null ? String(m.targetValue) : "",
    targetPeriod: m.targetPeriod ?? "",
  });
}

/** Converts a draft to the API shape; returns an error message if it's incomplete. */
export function metricFromDraft(d: MetricDraft): MetricInput | string {
  const name = d.name.trim();
  if (!name) return "Every metric needs a name.";
  const hasTarget = d.targetPeriod !== "";
  const target = Number(d.targetValue);
  if (hasTarget && (!d.targetValue.trim() || !Number.isFinite(target) || target <= 0)) return `Set a target above 0 for "${name}", or choose "No target".`;
  return {
    name,
    type: d.type,
    ...(d.type === "NUMBER" && d.unit.trim() ? { unit: d.unit.trim() } : {}),
    ...(d.type === "DURATION" ? { unit: "min" } : {}),
    direction: d.lowerBetter ? "LOWER_BETTER" : "HIGHER_BETTER",
    targetValue: hasTarget ? target : null,
    targetPeriod: hasTarget ? (d.targetPeriod as TargetPeriod) : null,
  };
}

