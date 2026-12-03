import type { Recommendation, ResolvedFlag } from "../../api/modules";

const DAY = 86_400_000;
const shortDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const localDayIndex = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY);

/**
 * "New", "Flagged yesterday", "Flagged 9 days ago", or null for praise.
 * "New" only means something next to older flags, so when every flag is new
 * (the coach's first look at someone's data) it is left off.
 */
export function flagLabel(r: Pick<Recommendation, "flaggedDays">, allNew = false): string | null {
  if (r.flaggedDays === undefined) return null;
  if (r.flaggedDays === 0) return allNew ? null : "New";
  if (r.flaggedDays === 1) return "Flagged yesterday";
  return `Flagged ${r.flaggedDays} days ago`;
}

/** "Flagged 20 Nov, cleared today." */
export function resolvedNote(f: ResolvedFlag, now = new Date()): string {
  const ago = localDayIndex(now) - localDayIndex(new Date(f.resolvedAt));
  const when = ago <= 0 ? "today" : ago === 1 ? "yesterday" : `on ${shortDay(f.resolvedAt)}`;
  return `Flagged ${shortDay(f.flaggedSince)}, cleared ${when}.`;
}

/** True when no flag in the list is older than today. */
export const allFlagsNew = (items: Pick<Recommendation, "flaggedDays">[]) => items.every((r) => !r.flaggedDays);
