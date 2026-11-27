import prisma from "../../database/prisma.js";
import { addDays, startOfDayUTC } from "../../shared/utils/dates.js";
import { adherence, dosesDue } from "./health.calc.js";

/** Active medications with today's doses and 7-day adherence. */
export async function listMedications(userId: string, includeArchived = false, now = new Date()) {
  const since = addDays(startOfDayUTC(now), -6);
  const meds = await prisma.medication.findMany({
    where: { userId, ...(includeArchived ? {} : { archivedAt: null }) },
    orderBy: { createdAt: "asc" },
    include: { doses: { where: { date: { gte: since } }, orderBy: { takenAt: "asc" } } },
  });
  const today = startOfDayUTC(now).getTime();
  return meds.map(({ doses, ...med }) => {
    const todays = doses.filter((d) => d.date.getTime() === today);
    return {
      ...med,
      today: { due: dosesDue(med, now), taken: todays.filter((d) => d.status === "TAKEN").length, doses: todays },
      adherence7d: adherence(med, doses, now),
    };
  });
}
