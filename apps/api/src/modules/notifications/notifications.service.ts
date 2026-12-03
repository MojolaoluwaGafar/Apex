// Gathers each pillar's reminder-worthy data for the notification rules (D26).

import type { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { addDays, toDateKey } from "../../shared/utils/dates.js";
import { dueOccurrences } from "../finance/finance.savings.js";
import { monthSummary } from "../finance/finance.service.js";
import { needsFollowUp } from "../jobs/jobs.calc.js";
import { buildInbox, buildSchedule, readPrefs, type Facts, type LocalNow, type Prefs } from "./notifications.rules.js";

/** "NGN 5,000" style text for a reminder, using the currency's own decimal places (as the web app does). */
export function formatMinor(minor: bigint, currency: string): string {
  try {
    const fmt = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
    const digits = fmt.resolvedOptions().maximumFractionDigits ?? 2;
    const major = Number(minor) / 10 ** digits;
    return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: Number.isInteger(major) ? 0 : digits }).format(major);
  } catch {
    return `${currency} ${Number(minor) / 100}`;
  }
}

/** Dismissals older than this are pruned; their reminders are long past. */
const KEEP_DISMISSALS_DAYS = 60;

async function gatherFacts(userId: string, local: LocalNow, now: Date): Promise<Facts> {
  const today = new Date(`${local.date}T00:00:00.000Z`);
  const [tasks, meds, habits, habitLogsToday, interviews, appointments, summary, applied, saveGoals] = await Promise.all([
    prisma.task.findMany({ where: { userId, done: false, dueDate: { not: null } }, select: { id: true, title: true, dueDate: true } }),
    prisma.medication.findMany({
      where: { userId, archivedAt: null },
      select: { id: true, name: true, timesPerDay: true, startDate: true, endDate: true, archivedAt: true, doses: { where: { date: today, status: "TAKEN" }, select: { id: true } } },
    }),
    prisma.habit.count({ where: { userId, archived: false } }),
    prisma.habitLog.count({ where: { date: today, habit: { userId, archived: false } } }),
    prisma.jobInterview.findMany({
      where: { userId, outcome: "PENDING", scheduledAt: { gte: now, lt: addDays(now, 9) } },
      select: { id: true, scheduledAt: true, application: { select: { company: true } } },
    }),
    prisma.appointment.findMany({ where: { userId, status: "SCHEDULED", startsAt: { gte: now, lt: addDays(now, 9) } }, select: { id: true, title: true, startsAt: true } }),
    monthSummary(userId, local.date.slice(0, 7)),
    prisma.jobApplication.findMany({ where: { userId, stage: "APPLIED" }, select: { id: true, company: true, role: true, stage: true, stageChangedAt: true } }),
    prisma.savingsGoal.findMany({
      where: { userId, archivedAt: null, autoSaveMode: "REMIND", autoSaveNext: { not: null } },
      select: { id: true, name: true, currency: true, autoSaveAmountMinor: true, autoSaveEvery: true, autoSaveStart: true, autoSaveNext: true },
    }),
  ]);
  const weekAhead = addDays(today, 7);

  return {
    tasks,
    meds: meds.map(({ doses, ...m }) => ({ ...m, takenToday: doses.length })),
    habits: { total: habits, doneToday: habitLogsToday },
    interviews: interviews.map((i) => ({ id: i.id, company: i.application.company, scheduledAt: i.scheduledAt })),
    appointments,
    budgets: summary.budgets.map((b) => ({ id: b.id, name: b.categoryName, ratio: b.ratio })),
    followUps: applied.filter((a) => needsFollowUp(a, now)).map((a) => ({ id: a.id, company: a.company, role: a.role, since: a.stageChangedAt })),
    savings: saveGoals.map((g) => ({
      id: g.id,
      name: g.name,
      amount: formatMinor(g.autoSaveAmountMinor ?? 0n, g.currency),
      dates: dueOccurrences(g.autoSaveStart!, g.autoSaveEvery!, g.autoSaveNext!, weekAhead).map(toDateKey),
    })),
  };
}

export async function getPrefs(userId: string): Promise<Prefs> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { reminderPrefs: true } });
  return readPrefs(user.reminderPrefs);
}

export async function getNotifications(userId: string, local: LocalNow, now = new Date()) {
  const [facts, prefs, dismissals] = await Promise.all([
    gatherFacts(userId, local, now),
    getPrefs(userId),
    prisma.notificationDismissal.findMany({ where: { userId }, select: { key: true } }),
  ]);
  const dismissed = new Set(dismissals.map((d) => d.key));
  return {
    inbox: buildInbox(facts, prefs, local, now, dismissed),
    schedule: buildSchedule(facts, prefs, local, now, dismissed),
    prefs,
  };
}

export async function dismiss(userId: string, keys: string[], now = new Date()) {
  await prisma.$transaction([
    prisma.notificationDismissal.deleteMany({ where: { userId, dismissedAt: { lt: addDays(now, -KEEP_DISMISSALS_DAYS) } } }),
    prisma.notificationDismissal.createMany({ data: keys.map((key) => ({ userId, key })), skipDuplicates: true }),
  ]);
}

/** Merges a partial update over the saved prefs; readPrefs fills any gaps. */
export async function updatePrefs(userId: string, patch: { kinds?: Record<string, boolean | undefined> | undefined; [field: string]: unknown }) {
  const current = await getPrefs(userId);
  const next = readPrefs({ ...current, ...patch, kinds: { ...current.kinds, ...(patch.kinds ?? {}) } });
  await prisma.user.update({ where: { id: userId }, data: { reminderPrefs: next as unknown as Prisma.InputJsonValue } });
  return next;
}
