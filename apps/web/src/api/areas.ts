import { apiRequest } from "./client";

// Areas: the user's pillars (docs/spec-areas.md).

export type MetricType = "NUMBER" | "DURATION" | "COUNT" | "BOOLEAN" | "RATING";
export type MetricDirection = "HIGHER_BETTER" | "LOWER_BETTER";
export type Combine = "SUM" | "AVERAGE" | "LATEST" | "ANY";
export type TargetPeriod = "DAY" | "WEEK";
export type BuiltinKey = "running" | "football" | "recovery" | "coding" | "habits" | "finance" | "health" | "jobs";

export type Metric = {
  id: string;
  areaId: string;
  name: string;
  type: MetricType;
  unit: string | null;
  direction: MetricDirection;
  combine: Combine;
  targetValue: number | null;
  targetPeriod: TargetPeriod | null;
  position: number;
};

export type Area = {
  id: string;
  kind: "BUILTIN" | "CUSTOM";
  builtinKey: BuiltinKey | null;
  templateKey: string | null;
  name: string;
  icon: string;
  color: string;
  purpose: string | null;
  position: number;
  hidden: boolean;
  archivedAt: string | null;
  metrics: Metric[];
};

export type MetricInput = {
  name: string;
  type: MetricType;
  unit?: string;
  direction?: MetricDirection;
  combine?: Combine;
  targetValue?: number | null;
  targetPeriod?: TargetPeriod | null;
};

export type AreaInput = {
  templateKey?: string;
  name: string;
  icon: string;
  color: string;
  purpose?: string;
  metrics?: MetricInput[];
};

export type AreaTemplate = {
  key: string;
  name: string;
  icon: string;
  color: string;
  purpose: string;
  description: string;
  metrics: MetricInput[];
};

export type Entry = { id: string; metricId: string; date: string; value: number; note: string | null; createdAt: string };

export type TargetProgress = { value: number | null; target: number; period: TargetPeriod; met: boolean };

export type MetricStats = {
  metricId: string;
  today: number | null;
  week: number | null;
  targetProgress: TargetProgress | null;
  streak: number;
  weeks: { weekStart: string; value: number | null }[];
  totalEntries: number;
};

export type AreaSummary = {
  areaId: string;
  name: string;
  icon: string;
  color: string;
  metric: {
    id: string;
    name: string;
    type: MetricType;
    unit: string | null;
    today: number | null;
    week: number | null;
    targetProgress: TargetProgress | null;
    streak: number;
  } | null;
};

export const areasApi = {
  list: (token: string) => apiRequest<Area[]>("/areas", { token }),
  templates: (token: string) => apiRequest<{ templates: AreaTemplate[]; icons: string[]; colors: string[] }>("/areas/templates", { token }),
  summary: (token: string) => apiRequest<AreaSummary[]>("/areas/summary", { token }),
  create: (token: string, body: AreaInput) => apiRequest<Area>("/areas", { method: "POST", token, body }),
  update: (token: string, id: string, body: Partial<Pick<Area, "name" | "icon" | "color" | "purpose" | "hidden">>) =>
    apiRequest<Area>(`/areas/${id}`, { method: "PATCH", token, body }),
  reorder: (token: string, ids: string[]) => apiRequest<Area[]>("/areas/reorder", { method: "POST", token, body: { ids } }),
  archive: (token: string, id: string) => apiRequest<{ id: string }>(`/areas/${id}/archive`, { method: "POST", token }),
  stats: (token: string, id: string) => apiRequest<{ areaId: string; metrics: MetricStats[] }>(`/areas/${id}/stats`, { token }),
  addMetric: (token: string, areaId: string, body: MetricInput) => apiRequest<Metric>(`/areas/${areaId}/metrics`, { method: "POST", token, body }),
  updateMetric: (token: string, areaId: string, metricId: string, body: Partial<MetricInput>) =>
    apiRequest<Metric>(`/areas/${areaId}/metrics/${metricId}`, { method: "PATCH", token, body }),
  archiveMetric: (token: string, areaId: string, metricId: string) =>
    apiRequest<{ id: string }>(`/areas/${areaId}/metrics/${metricId}`, { method: "DELETE", token }),
};

export const entriesApi = {
  list: (token: string, query: { areaId?: string; metricId?: string; from?: string; to?: string }) => {
    const qs = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => e[1] !== undefined)).toString();
    return apiRequest<Entry[]>(`/entries${qs ? `?${qs}` : ""}`, { token });
  },
  create: (token: string, body: { metricId: string; date: string; value: number; note?: string }) =>
    apiRequest<Entry>("/entries", { method: "POST", token, body }),
  remove: (token: string, id: string) => apiRequest<{ id: string }>(`/entries/${id}`, { method: "DELETE", token }),
};

/** Formats a metric value with its unit, e.g. "45 min", "1h 20m", "7.5 /10", "Yes". */
export function formatMetricValue(type: MetricType, value: number | null, unit: string | null, opts: { boolWeek?: boolean } = {}): string {
  if (value === null) return "–";
  switch (type) {
    case "DURATION": {
      if (value < 60) return `${round(value)} min`;
      const h = Math.floor(value / 60);
      const m = Math.round(value % 60);
      return m ? `${h}h ${m}m` : `${h}h`;
    }
    case "RATING":
      return `${round(value)} /10`;
    case "BOOLEAN":
      return opts.boolWeek ? `${value} day${value === 1 ? "" : "s"}` : value > 0 ? "Yes" : "No";
    default:
      return unit ? (unit.length <= 2 && !/^[a-z]/i.test(unit) ? `${unit}${round(value)}` : `${round(value)} ${unit}`) : String(round(value));
  }
}

const round = (n: number) => Math.round(n * 100) / 100;
