// Pure GPS maths for live run tracking. No React, no browser APIs.

export type Fix = { lat: number; lng: number; t: number; acc: number };

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two coordinates, in metres. */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Fixes worse than this are ignored (phones report ~3–15 m outdoors). */
export const MAX_ACCURACY_M = 30;
/** Faster than this between fixes is a GPS jump, not running (~43 km/h). */
const MAX_SPEED_MS = 12;

/**
 * Decides whether a new fix should extend the route. Rejects inaccurate fixes,
 * jitter while standing still, and impossible jumps.
 */
export function acceptFix(prev: Fix | undefined, next: Fix): boolean {
  if (next.acc > MAX_ACCURACY_M) return false;
  if (!prev) return true;
  const d = haversine(prev, next);
  const dt = (next.t - prev.t) / 1000;
  if (dt <= 0) return false;
  // Movement smaller than the combined uncertainty is most likely noise.
  if (d < Math.max(3, Math.min(prev.acc, next.acc) * 0.5)) return false;
  if (d / dt > MAX_SPEED_MS) return false;
  return true;
}

/** Total distance (m) across segments; gaps between segments (pauses) don't count. */
export function segmentsDistance(segments: Fix[][]): number {
  let total = 0;
  for (const seg of segments) for (let i = 1; i < seg.length; i++) total += haversine(seg[i - 1]!, seg[i]!);
  return total;
}

/** Pace (sec/km) over the last `windowSec` seconds of the current segment; null if not enough data. */
export function recentPace(segment: Fix[] | undefined, windowSec = 30): number | null {
  if (!segment || segment.length < 2) return null;
  const last = segment[segment.length - 1]!;
  let d = 0;
  let i = segment.length - 1;
  while (i > 0 && (last.t - segment[i - 1]!.t) / 1000 <= windowSec) {
    d += haversine(segment[i - 1]!, segment[i]!);
    i--;
  }
  const dt = (last.t - segment[i]!.t) / 1000;
  if (dt < 8 || d < 15) return null;
  return dt / (d / 1000);
}

/** Pace in sec/km, or null when the distance is too small to be meaningful. */
export function averagePace(distanceM: number, elapsedSec: number): number | null {
  return distanceM < 50 ? null : elapsedSec / (distanceM / 1000);
}

/**
 * Flattens segments into the API's route format: [lat, lng, secondsFromStart],
 * rounded to ~10 cm and whole seconds, downsampled if it would exceed `max`.
 */
export function toRoutePoints(segments: Fix[][], startedAt: number, max = 20000): [number, number, number][] {
  const all = segments.flat();
  const step = Math.max(1, Math.ceil(all.length / max));
  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return all
    .filter((_, i) => i % step === 0 || i === all.length - 1)
    .map((p) => [round6(p.lat), round6(p.lng), Math.max(0, Math.round((p.t - startedAt) / 1000))]);
}
