import type { Scheduled, When } from "../../api/notifications";

/**
 * Turns the API's schedule into what the phone should hold. Pure, for tests.
 *
 * - A time of day ({ date, time }) is read on the device's own clock, so a
 *   "20:00" dose fires at 20:00 wherever the phone is.
 * - Past times are dropped.
 * - iOS keeps at most 64 pending notifications per app, so only the soonest
 *   MAX_PENDING are kept (the rest are scheduled on a later app open).
 */
export const MAX_PENDING = 60;

export function whenToDate(w: When): Date {
  if ("at" in w) return new Date(w.at);
  const [y, m, d] = w.date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = w.time.split(":").map(Number) as [number, number];
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/** A stable positive 31-bit id per reminder key (native notification ids are ints). */
export function notificationId(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 1) || 1;
}

export type Planned = { id: number; key: string; title: string; body: string; at: Date; page: string };

export function planNotifications(schedule: Scheduled[], now: Date = new Date()): Planned[] {
  return schedule
    .map((s) => ({ id: notificationId(s.key), key: s.key, title: s.title, body: s.body, at: whenToDate(s.when), page: s.page }))
    .filter((p) => p.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_PENDING);
}
