import type { Request, Response } from "express";
import prisma from "../../database/prisma.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { addDays, startOfDayUTC, startOfWeekUTC } from "../../shared/utils/dates.js";
import { listHabitsWithProgress } from "../habits/habits.service.js";
import { getCoachFeed } from "../coach/coach.service.js";
import { monthSummary } from "../finance/finance.service.js";
import { listMedications } from "../health/health.service.js";
import { jobsSummary } from "../jobs/jobs.service.js";

const r1 = (n: number | null | undefined) => Math.round((n ?? 0) * 10) / 10;

export async function getDashboardSummary(req: Request, res: Response) {
  const userId = requireUserId(req);
  const today = startOfDayUTC();
  const tomorrow = addDays(today, 1);
  const weekStart = startOfWeekUTC();
  const todayRange = { gte: today, lt: tomorrow };
  const weekRange = { gte: weekStart };

  const [
    tasksTotal,
    tasksCompleted,
    runToday,
    runWeek,
    footballToday,
    footballWeek,
    codingToday,
    codingWeek,
    wellnessToday,
    habits,
    goals,
    coach,
    money,
    meds,
    jobs,
  ] = await Promise.all([
    prisma.task.count({ where: { userId } }),
    prisma.task.count({ where: { userId, done: true } }),
    prisma.run.aggregate({ where: { userId, date: todayRange }, _sum: { distanceKm: true } }),
    prisma.run.aggregate({ where: { userId, date: weekRange }, _sum: { distanceKm: true } }),
    prisma.footballSession.count({ where: { userId, date: todayRange } }),
    prisma.footballSession.count({ where: { userId, date: weekRange } }),
    prisma.codingSession.aggregate({ where: { userId, date: todayRange }, _sum: { hours: true } }),
    prisma.codingSession.aggregate({ where: { userId, date: weekRange }, _sum: { hours: true } }),
    prisma.wellnessLog.findUnique({ where: { userId_date: { userId, date: today } } }),
    listHabitsWithProgress(userId),
    prisma.goal.findMany({ where: { userId, weekStart }, select: { done: true } }),
    getCoachFeed(userId),
    monthSummary(userId),
    listMedications(userId),
    jobsSummary(userId),
  ]);

  // The tile shows the currency with the most spending this month (or the first account's).
  const mainCurrency = [...money.currencies].sort((a, b) => Number(b.expenseMinor - a.expenseMinor))[0];

  const todayKey = today.toISOString().slice(0, 10);

  res.status(200).json({
    success: true,
    data: {
      today: {
        tasksCompleted,
        tasksTotal,
        runKm: r1(runToday._sum.distanceKm),
        footballSessions: footballToday,
        codingHours: r1(codingToday._sum.hours),
        habitsDone: habits.filter((h) => h.recent.includes(todayKey)).length,
        habitsTotal: habits.length,
        sleepHours: wellnessToday?.sleepHours ?? null,
        mood: wellnessToday?.mood ?? null,
        spentThisMonth: mainCurrency ? { currency: mainCurrency.currency, amountMinor: Number(mainCurrency.expenseMinor) } : null,
        medsDue: meds.reduce((a, m) => a + m.today.due, 0),
        medsTaken: meds.reduce((a, m) => a + Math.min(m.today.taken, m.today.due), 0),
        jobsOpen: jobs.open,
        nextInterviewAt: jobs.nextInterview?.scheduledAt ?? null,
      },
      weeklyProgress: {
        runningKm: r1(runWeek._sum.distanceKm),
        footballSessions: footballWeek,
        codingHours: r1(codingWeek._sum.hours),
        habitCheckIns: habits.reduce((a, h) => a + h.thisWeek, 0),
        goalsDone: goals.filter((g) => g.done).length,
        goalsTotal: goals.length,
      },
      streaks: habits
        .filter((h) => h.streak > 0)
        .sort((a, b) => b.streak - a.streak)
        .map((h) => ({ name: h.name, days: h.streak })),
      topRecommendations: coach.recommendations.slice(0, 3),
      // Warnings that cleared this week fill any spare room, as good news.
      coachResolved: coach.resolved.slice(0, Math.max(0, 3 - coach.recommendations.length)),
    },
  });
}
