import { startOfWeekUTC } from "../../shared/utils/dates.js";

export type SessionLike = {
  date: Date;
  type: "TRAINING" | "MATCH";
  minutes: number;
  goals: number;
  assists: number;
  chances: number;
  tackles: number;
  rating: number | null;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function computeFootballStats(sessions: SessionLike[], now: Date = new Date()) {
  const weekStart = startOfWeekUTC(now);
  const matches = sessions.filter((s) => s.type === "MATCH");
  const rated = sessions.filter((s) => s.rating !== null);
  const total = (key: "goals" | "assists" | "chances" | "tackles" | "minutes") =>
    sessions.reduce((acc, s) => acc + s[key], 0);

  const matchMinutes = matches.reduce((acc, s) => acc + s.minutes, 0);
  const matchGoalContrib = matches.reduce((acc, s) => acc + s.goals + s.assists, 0);

  return {
    sessionsThisWeek: sessions.filter((s) => s.date >= weekStart).length,
    trainingSessions: sessions.length - matches.length,
    matches: matches.length,
    matchMinutes,
    goals: total("goals"),
    assists: total("assists"),
    chances: total("chances"),
    tackles: total("tackles"),
    avgRating: rated.length
      ? round1(rated.reduce((acc, s) => acc + (s.rating ?? 0), 0) / rated.length)
      : null,
    // Goal contributions per 90 minutes played in matches.
    contributionsPer90: matchMinutes > 0 ? round1((matchGoalContrib / matchMinutes) * 90) : null,
  };
}
