import { apiRequest } from "./client";
import type { Recommendation, ResolvedFlag } from "./modules";

export type DashboardSummary = {
  today: {
    tasksCompleted: number;
    tasksTotal: number;
    runKm: number;
    footballSessions: number;
    codingHours: number;
    habitsDone: number;
    habitsTotal: number;
    sleepHours: number | null;
    mood: number | null;
    /** The currency with the most spending this month, in minor units. */
    spentThisMonth: { currency: string; amountMinor: number } | null;
    medsDue: number;
    medsTaken: number;
    jobsOpen: number;
    /** The next pending interview on an open application, ISO. */
    nextInterviewAt: string | null;
  };
  weeklyProgress: {
    runningKm: number;
    footballSessions: number;
    codingHours: number;
    habitCheckIns: number;
    goalsDone: number;
    goalsTotal: number;
  };
  streaks: { name: string; days: number }[];
  topRecommendations: Recommendation[];
  coachResolved: ResolvedFlag[];
};

export function fetchDashboardSummary(token: string): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>("/dashboard/summary", { token });
}
