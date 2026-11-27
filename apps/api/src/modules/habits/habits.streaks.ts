import { addDays, startOfDayUTC, toDateKey } from "../../shared/utils/dates.js";

/**
 * Current streak: consecutive logged days ending today. If today isn't logged
 * yet, the streak ending yesterday still counts (the day isn't over).
 * Longest: the longest run of consecutive logged days ever.
 */
export function computeStreaks(logDates: Date[], today: Date = new Date()) {
  const keys = new Set(logDates.map((d) => toDateKey(d)));

  let cursor = startOfDayUTC(today);
  if (!keys.has(toDateKey(cursor))) cursor = addDays(cursor, -1);
  let current = 0;
  while (keys.has(toDateKey(cursor))) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  const sorted = [...keys].sort();
  let longest = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of sorted) {
    const day = new Date(`${key}T00:00:00.000Z`);
    run = prev && toDateKey(addDays(prev, 1)) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }

  return { current, longest };
}
