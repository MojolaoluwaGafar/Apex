/** Today's date as YYYY-MM-DD in the user's local time (for date inputs). */
export function todayInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Formats an API date (stored as UTC midnight) without shifting it a day. */
export function formatDay(iso: string, options: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }): string {
  return new Date(iso).toLocaleDateString(undefined, { ...options, timeZone: "UTC" });
}

/** 1534 → "25:34", 3725 → "1:02:05". */
export function formatDuration(totalSec: number): string {
  const s = Math.round(totalSec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Seconds per km → "5:12 /km". */
export function formatPace(secPerKm: number | null): string {
  return secPerKm === null || !Number.isFinite(secPerKm) ? "–" : `${formatDuration(secPerKm)} /km`;
}

/** Parses "mm:ss" or "h:mm:ss" (or plain minutes) into seconds; null if invalid. */
export function parseDuration(input: string): number | null {
  const parts = input.trim().split(":").map(Number);
  if (parts.length === 0 || parts.some((p) => Number.isNaN(p) || p < 0)) return null;
  let seconds: number;
  if (parts.length === 1) seconds = parts[0]! * 60;
  else if (parts.length === 2) seconds = parts[0]! * 60 + parts[1]!;
  else if (parts.length === 3) seconds = parts[0]! * 3600 + parts[1]! * 60 + parts[2]!;
  else return null;
  return seconds > 0 ? Math.round(seconds) : null;
}

/** Number from an input; undefined when blank (so optional fields are omitted). */
export function optionalNumber(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function optionalText(value: string): string | undefined {
  const t = value.trim();
  return t === "" ? undefined : t;
}
