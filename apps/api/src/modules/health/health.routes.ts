// Health pillar (D15, D17): a personal health log. Not connected to any
// clinic, pharmacy or device, and it never gives medical advice. Uses the
// generic CRUD router (D3) with a few extra routes.

import { Router } from "express";
import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { createCrudRouter, dateRangeWhere, defined, requireUserId } from "../../shared/utils/crud.js";
import { addDays, startOfDayUTC } from "../../shared/utils/dates.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { checkVital } from "./health.calc.js";
import { listMedications } from "./health.service.js";
import {
  createAppointmentSchema,
  createDocumentSchema,
  createMedicationSchema,
  createSymptomSchema,
  createVitalSchema,
  logDoseSchema,
  updateAppointmentSchema,
  updateDocumentSchema,
  updateMedicationSchema,
  updateSymptomSchema,
  updateVitalSchema,
  vitalTypeSchema,
} from "./health.validation.js";

/** Records synced from a provider are the provider's to change. All are MANUAL today. */
const manualOnly = (record: object) => {
  if ((record as { provider?: string }).provider && (record as { provider: string }).provider !== "MANUAL") {
    throw createApiError(409, "This is synced from your provider and can't be edited in Apex");
  }
};

const medicationsRouter = createCrudRouter(
  {
    delegate: prisma.medication,
    createSchema: createMedicationSchema,
    updateSchema: updateMedicationSchema,
    label: "Medication",
    orderBy: { createdAt: "asc" },
    guardRecord: manualOnly,
  },
  (router) => {
    router.get("/", async (req, res) => {
      const userId = requireUserId(req);
      res.status(200).json({ success: true, data: await listMedications(userId, req.query.archived === "true") });
    });

    router.post("/:id/doses", async (req, res) => {
      const userId = requireUserId(req);
      const med = await prisma.medication.findUnique({ where: { id: req.params.id as string } });
      if (!med || med.userId !== userId) throw createApiError(404, "Medication not found");
      const input = logDoseSchema.parse(req.body ?? {});
      const dose = await prisma.medicationDose.create({
        data: { ...defined({ note: input.note }), status: input.status, date: startOfDayUTC(input.date ?? new Date()), medicationId: med.id, userId },
      });
      res.status(201).json({ success: true, message: input.status === "TAKEN" ? "Dose logged" : "Dose marked skipped", data: dose });
    });
  },
);

const dosesRouter = Router();
dosesRouter.use(authenticate);
dosesRouter.delete("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const dose = await prisma.medicationDose.findUnique({ where: { id: req.params.id as string } });
  if (!dose || dose.userId !== userId) throw createApiError(404, "Dose not found");
  await prisma.medicationDose.delete({ where: { id: dose.id } });
  res.status(200).json({ success: true, message: "Dose removed", data: { id: dose.id } });
});

const symptomsRouter = createCrudRouter({
  delegate: prisma.symptomLog,
  createSchema: createSymptomSchema,
  updateSchema: updateSymptomSchema,
  label: "Symptom",
  orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  listWhere: (req) => dateRangeWhere(req),
});

const vitalsRouter = createCrudRouter(
  {
    delegate: prisma.vitalReading,
    createSchema: createVitalSchema,
    updateSchema: updateVitalSchema,
    label: "Reading",
    orderBy: { measuredAt: "desc" },
    guardRecord: manualOnly,
    // ?type=HEART_RATE&from=&to= (on measuredAt)
    listWhere: (req) => {
      const type = vitalTypeSchema.safeParse(req.query.type);
      return { ...(type.success ? { type: type.data } : {}), ...dateRangeWhere(req, "measuredAt") };
    },
  },
  (router) => {
    // Edits are re-checked against the reading's type, so a fix can't produce an impossible value.
    router.patch("/:id", async (req, res) => {
      const userId = requireUserId(req);
      const reading = await prisma.vitalReading.findUnique({ where: { id: req.params.id as string } });
      if (!reading || reading.userId !== userId) throw createApiError(404, "Reading not found");
      manualOnly(reading);
      const input = updateVitalSchema.parse(req.body);
      const next = { unit: input.unit ?? reading.unit, value: input.value ?? reading.value, value2: input.value2 === undefined ? reading.value2 : input.value2 };
      const problem = checkVital(reading.type, next.unit, next.value, next.value2);
      if (problem) throw createApiError(400, problem);
      const updated = await prisma.vitalReading.update({ where: { id: reading.id }, data: defined(input) });
      res.status(200).json({ success: true, message: "Reading updated", data: updated });
    });
  },
);

const appointmentsRouter = createCrudRouter({
  delegate: prisma.appointment,
  createSchema: createAppointmentSchema,
  updateSchema: updateAppointmentSchema,
  label: "Appointment",
  orderBy: { startsAt: "asc" },
  guardRecord: manualOnly,
  // ?when=upcoming (scheduled, from now) or ?when=past
  listWhere: (req) => {
    if (req.query.when === "upcoming") return { startsAt: { gte: new Date() }, status: "SCHEDULED" };
    if (req.query.when === "past") return { startsAt: { lt: new Date() } };
    return {};
  },
});

const documentsRouter = createCrudRouter({
  delegate: prisma.healthDocument,
  createSchema: createDocumentSchema,
  updateSchema: updateDocumentSchema,
  label: "Document",
  orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  guardRecord: manualOnly,
});

const summaryRouter = Router();
summaryRouter.use(authenticate);
summaryRouter.get("/", async (req, res) => {
  const userId = requireUserId(req);
  const now = new Date();
  const since7 = addDays(startOfDayUTC(now), -6);
  const [meds, nextAppointment, vitals, symptoms] = await Promise.all([
    listMedications(userId, false, now),
    prisma.appointment.findFirst({ where: { userId, status: "SCHEDULED", startsAt: { gte: now } }, orderBy: { startsAt: "asc" } }),
    prisma.vitalReading.findMany({ where: { userId }, orderBy: { measuredAt: "desc" }, distinct: ["type"] }),
    prisma.symptomLog.findMany({ where: { userId, date: { gte: since7 } }, select: { name: true, severity: true } }),
  ]);
  const counts = new Map<string, number>();
  for (const s of symptoms) counts.set(s.name.toLowerCase(), (counts.get(s.name.toLowerCase()) ?? 0) + 1);
  res.status(200).json({
    success: true,
    data: {
      medsToday: {
        due: meds.reduce((a, m) => a + m.today.due, 0),
        taken: meds.reduce((a, m) => a + Math.min(m.today.taken, m.today.due), 0),
        active: meds.length,
      },
      nextAppointment,
      latestVitals: vitals,
      symptoms7d: {
        entries: symptoms.length,
        top: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, days]) => ({ name, entries: days })),
      },
    },
  });
});

const healthRouter = Router();
healthRouter.use("/summary", summaryRouter);
healthRouter.use("/medications", medicationsRouter);
healthRouter.use("/doses", dosesRouter);
healthRouter.use("/symptoms", symptomsRouter);
healthRouter.use("/vitals", vitalsRouter);
healthRouter.use("/appointments", appointmentsRouter);
healthRouter.use("/documents", documentsRouter);

export default healthRouter;
