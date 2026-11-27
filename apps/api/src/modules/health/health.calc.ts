// Pure helpers for the Health pillar (D17): vital-sign rules and medication
// adherence. Nothing here is stored (D5); dates are UTC days (D6).

import type { DoseStatus, VitalType } from "@prisma/client";
import { addDays, startOfDayUTC, toDateKey } from "../../shared/utils/dates.js";

/**
 * Allowed units and plausible ranges per vital. The ranges catch typos (a
 * heart rate of 700), not medical judgement: Apex never says a reading is
 * good or bad.
 */
export const VITALS: Record<VitalType, { units: Record<string, [number, number]>; label: string; second?: [number, number] }> = {
  BLOOD_PRESSURE: { label: "Blood pressure", units: { mmHg: [50, 260] }, second: [30, 180] },
  HEART_RATE: { label: "Heart rate", units: { bpm: [20, 250] } },
  BLOOD_GLUCOSE: { label: "Blood glucose", units: { "mmol/L": [1, 40], "mg/dL": [18, 720] } },
  TEMPERATURE: { label: "Temperature", units: { "°C": [30, 45], "°F": [86, 113] } },
  OXYGEN_SATURATION: { label: "Oxygen saturation", units: { "%": [50, 100] } },
  RESPIRATORY_RATE: { label: "Breathing rate", units: { "breaths/min": [4, 60] } },
};

/** Returns an error message, or null when the reading is acceptable. */
export function checkVital(type: VitalType, unit: string, value: number, value2: number | null | undefined): string | null {
  const spec = VITALS[type];
  const range = spec.units[unit];
  if (!range) return `${spec.label} is recorded in ${Object.keys(spec.units).join(" or ")}`;
  if (value < range[0] || value > range[1]) return `${spec.label} should be between ${range[0]} and ${range[1]} ${unit}`;
  if (spec.second) {
    if (value2 == null) return "Blood pressure needs both numbers (e.g. 120/80)";
    if (value2 < spec.second[0] || value2 > spec.second[1]) return `The second number should be between ${spec.second[0]} and ${spec.second[1]} ${unit}`;
    if (value2 >= value) return "The first number (systolic) should be higher than the second (diastolic)";
  } else if (value2 != null) {
    return `${spec.label} takes a single number`;
  }
  return null;
}

export const defaultUnit = (type: VitalType) => Object.keys(VITALS[type].units)[0]!;

export type MedLike = { timesPerDay: number; startDate: Date; endDate: Date | null; archivedAt: Date | null };
export type DoseLike = { date: Date; status: DoseStatus };

/** Scheduled doses on a day: 0 if the medication isn't active then, or is "as needed". */
export function dosesDue(med: MedLike, day: Date): number {
  const d = startOfDayUTC(day);
  if (med.timesPerDay <= 0) return 0;
  if (startOfDayUTC(med.startDate) > d) return 0;
  if (med.endDate && startOfDayUTC(med.endDate) < d) return 0;
  if (med.archivedAt && startOfDayUTC(med.archivedAt) <= d) return 0;
  return med.timesPerDay;
}

/**
 * Taken vs due over the last `days` days (today included). Extra doses on a
 * day don't make up for a missed one on another day.
 */
export function adherence(med: MedLike, doses: DoseLike[], now: Date, days = 7) {
  const taken = new Map<string, number>();
  for (const d of doses) if (d.status === "TAKEN") taken.set(toDateKey(d.date), (taken.get(toDateKey(d.date)) ?? 0) + 1);
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDayUTC(now), -i);
    const n = dosesDue(med, day);
    due += n;
    done += Math.min(n, taken.get(toDateKey(day)) ?? 0);
  }
  return { due, taken: done, ratio: due ? Math.round((done / due) * 100) / 100 : null };
}
