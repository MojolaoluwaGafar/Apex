import prisma from "../../database/prisma.js";
import { addDays, startOfDayUTC, startOfWeekUTC, toDateKey } from "../../shared/utils/dates.js";
import { computeStreaks } from "./habits.streaks.js";

/** Active habits with streaks, this week's count and the last 14 days' log keys. */
export async function listHabitsWithProgress(userId: string, now: Date = new Date(), filter: { areaId?: string } = {}) {
  const habits = await prisma.habit.findMany({
    where: { userId, archived: false, ...filter },
    orderBy: { createdAt: "asc" },
    include: { logs: { select: { date: true } } },
  });

  const weekStart = startOfWeekUTC(now);
  const recentFrom = addDays(startOfDayUTC(now), -13);

  return habits.map(({ logs, ...habit }) => {
    const dates = logs.map((l) => l.date);
    const { current, longest } = computeStreaks(dates, now);
    return {
      ...habit,
      streak: current,
      longestStreak: longest,
      thisWeek: dates.filter((d) => d >= weekStart).length,
      recent: dates.filter((d) => d >= recentFrom).map(toDateKey).sort(),
    };
  });
}
