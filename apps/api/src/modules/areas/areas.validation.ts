import { z } from "zod";
import { AREA_COLORS, AREA_ICONS } from "./areas.catalog.js";

const metricType = z.enum(["NUMBER", "DURATION", "COUNT", "BOOLEAN", "RATING"]);
const direction = z.enum(["HIGHER_BETTER", "LOWER_BETTER"]);
const combine = z.enum(["SUM", "AVERAGE", "LATEST", "ANY"]);
const targetPeriod = z.enum(["DAY", "WEEK"]);

const name = z.string().trim().min(1, "Name is required").max(40);
const icon = z.enum(AREA_ICONS);
const color = z.enum(AREA_COLORS);
const purpose = z.string().trim().max(140);

const metricFields = {
  name,
  type: metricType,
  unit: z.string().trim().max(12).optional(),
  direction: direction.optional(),
  combine: combine.optional(),
  targetValue: z.number().positive().max(1_000_000).nullable().optional(),
  targetPeriod: targetPeriod.nullable().optional(),
};

const targetPairs = (m: { targetValue?: number | null | undefined; targetPeriod?: string | null | undefined }) =>
  (m.targetValue == null) === (m.targetPeriod == null);
const targetMessage = { message: "Set both a target value and a period, or neither", path: ["targetValue"] };

export const metricInputSchema = z.object(metricFields).refine(targetPairs, targetMessage);

export const createAreaSchema = z.object({
  templateKey: z.string().max(40).optional(),
  name,
  icon,
  color,
  purpose: purpose.optional(),
  /** Omit to use the template's metrics. */
  metrics: z.array(metricInputSchema).max(10).optional(),
});

export const updateAreaSchema = z
  .object({
    name: name.optional(),
    icon: icon.optional(),
    color: color.optional(),
    purpose: purpose.nullable().optional(),
    hidden: z.boolean().optional(),
  })
  .strict();

export const reorderSchema = z.object({ ids: z.array(z.string().min(1)).min(1).max(100) });

export const updateMetricSchema = z
  .object({
    name: name.optional(),
    unit: z.string().trim().max(12).nullable().optional(),
    direction: direction.optional(),
    combine: combine.optional(),
    targetValue: z.number().positive().max(1_000_000).nullable().optional(),
    targetPeriod: targetPeriod.nullable().optional(),
  })
  .strict();

export const createEntrySchema = z.object({
  metricId: z.string().min(1),
  date: z.coerce.date(),
  value: z.number().finite(),
  note: z.string().trim().max(500).optional(),
});

export const updateEntrySchema = z
  .object({
    date: z.coerce.date().optional(),
    value: z.number().finite().optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .strict();
