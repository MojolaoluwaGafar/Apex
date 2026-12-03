// Coach memory (D27 phase 1): the rules are still derived on read (D5), but
// the coach remembers when each one first fired and when it went quiet, so it
// can say "New", "Flagged 9 days ago" or "✓ resolved". Pure logic here; the
// service applies the plan to the CoachFlag table.
import type { Recommendation } from "./coach.rules.js";

export type FlagRow = {
  ruleId: string;
  title: string;
  severity: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  resolvedAt: Date | null;
};

export type FlagPlan = {
  /** Rules firing for the first time. */
  create: { ruleId: string; title: string; severity: string }[];
  /** Resolved rules firing again: a new episode, unless it only just went quiet. */
  reopen: { ruleId: string; title: string; severity: string; keepFirstSeen: boolean }[];
  /** Open rules still firing: refresh lastSeenAt and the wording. */
  touch: { ruleId: string; title: string; severity: string }[];
  /** Open rules that stopped firing. */
  resolve: string[];
};

/** A rule that went quiet and came back within this many days is one episode, not two. */
export const FLAP_DAYS = 3;
/** Resolved warnings stay on show this long, as good news. */
export const RESOLVED_SHOW_DAYS = 7;

const DAY = 86_400_000;
const dayIndex = (d: Date) => Math.floor(d.getTime() / DAY);

/** Positive notes ("Nice streak") are praise, not problems, so they aren't tracked. */
export const isTracked = (r: Pick<Recommendation, "severity">) => r.severity !== "positive";

export function planFlagSync(current: Recommendation[], existing: FlagRow[], now: Date): FlagPlan {
  const byId = new Map(existing.map((f) => [f.ruleId, f]));
  const firing = new Set<string>();
  const plan: FlagPlan = { create: [], reopen: [], touch: [], resolve: [] };

  for (const r of current.filter(isTracked)) {
    if (firing.has(r.id)) continue;
    firing.add(r.id);
    const row = { ruleId: r.id, title: r.title, severity: r.severity };
    const flag = byId.get(r.id);
    if (!flag) plan.create.push(row);
    else if (flag.resolvedAt) plan.reopen.push({ ...row, keepFirstSeen: dayIndex(now) - dayIndex(flag.resolvedAt) <= FLAP_DAYS });
    else plan.touch.push(row);
  }
  for (const f of existing) {
    if (!f.resolvedAt && !firing.has(f.ruleId)) plan.resolve.push(f.ruleId);
  }
  return plan;
}

export type FlaggedRecommendation = Recommendation & {
  /** When this rule started firing (this episode). Absent for positive notes. */
  flaggedSince?: string;
  /** Whole days since it started; 0 means new today. */
  flaggedDays?: number;
};

/** Adds "since when" to each tracked recommendation. New ones (today) lead. */
export function annotate(recs: Recommendation[], flags: FlagRow[], now: Date): FlaggedRecommendation[] {
  const byId = new Map(flags.map((f) => [f.ruleId, f]));
  const out = recs.map((r): FlaggedRecommendation => {
    const f = isTracked(r) ? byId.get(r.id) : undefined;
    if (!f || f.resolvedAt) return r;
    return { ...r, flaggedSince: f.firstSeenAt.toISOString(), flaggedDays: Math.max(0, dayIndex(now) - dayIndex(f.firstSeenAt)) };
  });
  // Stable within each severity band: new today first, then the original order.
  const rank = { warning: 0, info: 1, positive: 2 } as const;
  return out
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank[a.r.severity] - rank[b.r.severity] || Number(b.r.flaggedDays === 0) - Number(a.r.flaggedDays === 0) || a.i - b.i)
    .map(({ r }) => r);
}

export type ResolvedFlag = { ruleId: string; title: string; flaggedSince: string; resolvedAt: string };

/** Warnings that cleared in the last week, newest first. */
export function recentlyResolved(flags: FlagRow[], now: Date, days = RESOLVED_SHOW_DAYS): ResolvedFlag[] {
  return flags
    .filter((f) => f.resolvedAt && f.severity === "warning" && dayIndex(now) - dayIndex(f.resolvedAt) < days)
    .sort((a, b) => (b.resolvedAt?.getTime() ?? 0) - (a.resolvedAt?.getTime() ?? 0))
    .map((f) => ({ ruleId: f.ruleId, title: f.title, flaggedSince: f.firstSeenAt.toISOString(), resolvedAt: (f.resolvedAt as Date).toISOString() }));
}
