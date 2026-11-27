// Apex stores day-level dates as UTC midnight (Postgres DATE) and treats weeks as
// Monday–Sunday in UTC. Every date helper the modules use lives here.

const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDayUTC(date: Date = new Date()): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Monday 00:00 UTC of the week containing `date`. */
export function startOfWeekUTC(date: Date = new Date()): Date {
  const day = startOfDayUTC(date);
  const offset = (day.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  return addDays(day, -offset);
}

export function startOfMonthUTC(date: Date = new Date()): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

/** "YYYY-MM-DD" key for a date (UTC). */
export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDayUTC(b).getTime() - startOfDayUTC(a).getTime()) / DAY_MS);
}
