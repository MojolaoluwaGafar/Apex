// Static catalogue for areas: built-in areas, allowed icons/colours, and the
// template gallery. Kept in code (not the DB) so it ships and versions with releases.

import type { Combine, MetricDirection, MetricType, TargetPeriod } from "@prisma/client";

export const BUILTIN_KEYS = ["running", "football", "recovery", "coding", "habits", "finance", "health"] as const;
export type BuiltinKey = (typeof BUILTIN_KEYS)[number];

export const BUILTIN_AREAS: Record<BuiltinKey, { name: string; color: string }> = {
  running: { name: "Running", color: "#f2541b" },
  football: { name: "Football", color: "#16a34a" },
  recovery: { name: "Recovery", color: "#7c3aed" },
  coding: { name: "Coding", color: "#0284c7" },
  habits: { name: "Habits", color: "#d97706" },
  finance: { name: "Finance", color: "#0f766e" },
  health: { name: "Health", color: "#e11d48" },
};

/** Icon keys the web app knows how to draw for custom areas. */
export const AREA_ICONS = [
  "book",
  "globe",
  "music",
  "heart",
  "coins",
  "brain",
  "pen",
  "star",
  "leaf",
  "dumbbell",
  "target",
  "sparkles",
  "sun",
  "briefcase",
  "palette",
  "users",
] as const;

export const AREA_COLORS = [
  "#f2541b",
  "#16a34a",
  "#7c3aed",
  "#0284c7",
  "#d97706",
  "#db2777",
  "#0d9488",
  "#4f46e5",
  "#65a30d",
  "#dc2626",
  "#0891b2",
  "#9333ea",
] as const;

/** How a metric's entries are combined when nothing else is specified (spec 4.2). */
export const DEFAULT_COMBINE: Record<MetricType, Combine> = {
  NUMBER: "SUM",
  DURATION: "SUM",
  COUNT: "SUM",
  BOOLEAN: "ANY",
  RATING: "AVERAGE",
};

export type TemplateMetric = {
  name: string;
  type: MetricType;
  unit?: string | undefined;
  direction?: MetricDirection | undefined;
  combine?: Combine | undefined;
  targetValue?: number | null | undefined;
  targetPeriod?: TargetPeriod | null | undefined;
};

export type AreaTemplate = {
  key: string;
  name: string;
  icon: (typeof AREA_ICONS)[number];
  color: string;
  purpose: string;
  description: string;
  metrics: TemplateMetric[];
};

export const AREA_TEMPLATES: AreaTemplate[] = [
  {
    key: "language",
    name: "Language",
    icon: "globe",
    color: "#0d9488",
    purpose: "Hold a real conversation in a new language",
    description: "Practice time, new words and speaking sessions.",
    metrics: [
      { name: "Practice", type: "DURATION", unit: "min", targetValue: 20, targetPeriod: "DAY" },
      { name: "New words", type: "COUNT", targetValue: 50, targetPeriod: "WEEK" },
      { name: "Spoke with someone", type: "BOOLEAN", targetValue: 2, targetPeriod: "WEEK" },
    ],
  },
  {
    key: "reading",
    name: "Reading",
    icon: "book",
    color: "#4f46e5",
    purpose: "Read more, and remember what I read",
    description: "Pages, reading time and books finished.",
    metrics: [
      { name: "Pages", type: "COUNT", targetValue: 20, targetPeriod: "DAY" },
      { name: "Reading time", type: "DURATION", unit: "min" },
      { name: "Books finished", type: "COUNT" },
    ],
  },
  {
    key: "instrument",
    name: "Instrument",
    icon: "music",
    color: "#9333ea",
    purpose: "Get confident playing my instrument",
    description: "Practice time and how the session felt.",
    metrics: [
      { name: "Practice", type: "DURATION", unit: "min", targetValue: 120, targetPeriod: "WEEK" },
      { name: "Session quality", type: "RATING" },
    ],
  },
  {
    key: "faith",
    name: "Faith",
    icon: "sun",
    color: "#65a30d",
    purpose: "Grow closer and stay consistent",
    description: "Prayers, scripture reading and reflection.",
    metrics: [
      { name: "Prayers on time", type: "COUNT", targetValue: 5, targetPeriod: "DAY" },
      { name: "Scripture reading", type: "DURATION", unit: "min", targetValue: 10, targetPeriod: "DAY" },
      { name: "Reflection", type: "BOOLEAN" },
    ],
  },
  {
    key: "finance",
    name: "Personal finance",
    icon: "coins",
    color: "#0891b2",
    purpose: "Spend with intention and save consistently",
    description: "Spending, saving and no-spend days.",
    metrics: [
      { name: "Spent", type: "NUMBER", unit: "€", direction: "LOWER_BETTER" },
      { name: "Saved", type: "NUMBER", unit: "€", targetValue: 50, targetPeriod: "WEEK" },
      { name: "No-spend day", type: "BOOLEAN", targetValue: 2, targetPeriod: "WEEK" },
    ],
  },
  {
    key: "mindfulness",
    name: "Mindfulness",
    icon: "brain",
    color: "#db2777",
    purpose: "A calmer, clearer head",
    description: "Meditation time and how you feel.",
    metrics: [
      { name: "Meditation", type: "DURATION", unit: "min", targetValue: 10, targetPeriod: "DAY" },
      { name: "Calm", type: "RATING" },
    ],
  },
  {
    key: "writing",
    name: "Writing",
    icon: "pen",
    color: "#dc2626",
    purpose: "Write regularly and finish what I start",
    description: "Words written and journaling.",
    metrics: [
      { name: "Words", type: "COUNT", targetValue: 2000, targetPeriod: "WEEK" },
      { name: "Journaled", type: "BOOLEAN", targetValue: 5, targetPeriod: "WEEK" },
    ],
  },
];

export function findTemplate(key: string): AreaTemplate | undefined {
  return AREA_TEMPLATES.find((t) => t.key === key);
}
