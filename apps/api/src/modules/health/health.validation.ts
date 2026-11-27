import { z } from "zod";
import { checkVital, defaultUnit } from "./health.calc.js";

const text = (max: number) => z.string().trim().max(max);
const title = z.string().trim().min(1, "Title is required").max(120);

/** `archived: true/false` in a PATCH becomes `archivedAt` for Prisma. */
const withArchived = <T extends { archived?: boolean | undefined }>({ archived, ...rest }: T) => ({
  ...rest,
  ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
});

// ── Medications ──────────────────────────────────────────────────────

const medicationFields = {
  name: z.string().trim().min(1, "Name is required").max(100),
  dosage: text(60).optional(),
  instructions: text(300).optional(),
  timesPerDay: z.number().int().min(0, "Use 0 for as-needed").max(12),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullable().optional(),
  prescriber: text(100).optional(),
};
const endAfterStart = (m: { startDate?: Date | undefined; endDate?: Date | null | undefined }) =>
  !m.startDate || !m.endDate || m.endDate >= m.startDate;
const endMessage = { message: "The end date can't be before the start date", path: ["endDate"] };

export const createMedicationSchema = z
  .object({ ...medicationFields, timesPerDay: medicationFields.timesPerDay.default(1), startDate: medicationFields.startDate.default(() => new Date()) })
  .refine(endAfterStart, endMessage);

export const updateMedicationSchema = z
  .object({
    name: medicationFields.name.optional(),
    dosage: text(60).nullable().optional(),
    instructions: text(300).nullable().optional(),
    timesPerDay: medicationFields.timesPerDay.optional(),
    startDate: medicationFields.startDate.optional(),
    endDate: medicationFields.endDate,
    prescriber: text(100).nullable().optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine(endAfterStart, endMessage)
  .transform(withArchived);

export const logDoseSchema = z.object({
  date: z.coerce.date().optional(),
  status: z.enum(["TAKEN", "SKIPPED"]).default("TAKEN"),
  note: text(200).optional(),
});

// ── Symptoms ─────────────────────────────────────────────────────────

export const createSymptomSchema = z.object({
  date: z.coerce.date(),
  name: z.string().trim().min(1, "Name the symptom").max(80),
  severity: z.number().int().min(1).max(10),
  notes: text(1000).optional(),
});
export const updateSymptomSchema = createSymptomSchema.partial().strict();

// ── Vitals ───────────────────────────────────────────────────────────

export const vitalTypeSchema = z.enum(["BLOOD_PRESSURE", "HEART_RATE", "BLOOD_GLUCOSE", "TEMPERATURE", "OXYGEN_SATURATION", "RESPIRATORY_RATE"]);

export const createVitalSchema = z
  .object({
    type: vitalTypeSchema,
    value: z.number().finite(),
    value2: z.number().finite().nullable().optional(),
    unit: z.string().trim().max(20).optional(),
    measuredAt: z.coerce.date().optional(),
    notes: text(500).optional(),
  })
  .transform((v) => ({ ...v, unit: v.unit || defaultUnit(v.type), measuredAt: v.measuredAt ?? new Date() }))
  .superRefine((v, ctx) => {
    const problem = checkVital(v.type, v.unit, v.value, v.value2);
    if (problem) ctx.addIssue({ code: "custom", message: problem, path: ["value"] });
  });

export const updateVitalSchema = z
  .object({
    value: z.number().finite().optional(),
    value2: z.number().finite().nullable().optional(),
    unit: z.string().trim().max(20).optional(),
    measuredAt: z.coerce.date().optional(),
    notes: text(500).nullable().optional(),
  })
  .strict();

// ── Appointments ─────────────────────────────────────────────────────

export const createAppointmentSchema = z.object({
  title,
  providerName: text(120).optional(),
  location: text(200).optional(),
  startsAt: z.coerce.date(),
  status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
  notes: text(2000).optional(),
});
export const updateAppointmentSchema = z
  .object({
    title: title.optional(),
    providerName: text(120).nullable().optional(),
    location: text(200).nullable().optional(),
    startsAt: z.coerce.date().optional(),
    status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
    notes: text(2000).nullable().optional(),
  })
  .strict();

// ── Documents (metadata and a link; no file storage, D17) ─────────────

const documentUrl = z
  .string()
  .trim()
  .url("Use a full link, e.g. https://…")
  .max(2000)
  .refine((u) => /^https?:\/\//i.test(u), "Only http(s) links");

export const createDocumentSchema = z.object({
  title,
  type: z.enum(["LAB_RESULT", "PRESCRIPTION", "REPORT", "IMAGING", "VACCINATION", "INSURANCE", "OTHER"]),
  date: z.coerce.date(),
  issuer: text(120).optional(),
  url: documentUrl.optional(),
  notes: text(2000).optional(),
});
export const updateDocumentSchema = z
  .object({
    title: title.optional(),
    type: createDocumentSchema.shape.type.optional(),
    date: z.coerce.date().optional(),
    issuer: text(120).nullable().optional(),
    url: documentUrl.nullable().optional(),
    notes: text(2000).nullable().optional(),
  })
  .strict();
