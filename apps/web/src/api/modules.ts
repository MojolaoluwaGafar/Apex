import { apiRequest } from "./client";

// Shared shapes ──────────────────────────────────────────────────────

type Owned = { id: string; userId: string; createdAt: string; updatedAt: string };

/** Typed list/create/update/delete for one owner-scoped resource. */
function resource<T, Input extends object>(path: string) {
  return {
    list: (token: string, query = "") => apiRequest<T[]>(`${path}${query}`, { token }),
    create: (token: string, body: Input) => apiRequest<T>(path, { method: "POST", token, body }),
    update: (token: string, id: string, body: Partial<Input>) =>
      apiRequest<T>(`${path}/${id}`, { method: "PATCH", token, body }),
    remove: (token: string, id: string) =>
      apiRequest<{ id: string }>(`${path}/${id}`, { method: "DELETE", token }),
  };
}

// Running ────────────────────────────────────────────────────────────

/** [lat, lng, secondsFromStart] */
export type RoutePoint = [number, number, number];
export type RunInput = {
  date: string;
  distanceKm: number;
  durationSec: number;
  effort?: number;
  route?: string;
  weather?: string;
  shoe?: string;
  notes?: string;
  routePoints?: RoutePoint[];
};
export type Run = Owned & Omit<RunInput, "effort" | "route" | "weather" | "shoe" | "notes" | "routePoints"> & {
  effort: number | null;
  route: string | null;
  weather: string | null;
  shoe: string | null;
  notes: string | null;
  /** True when the run was live-tracked and has a GPS trace (fetch it via runsApi.route). */
  hasRoute?: boolean;
};
export type RunningStats = {
  weekKm: number;
  monthKm: number;
  totalKm: number;
  totalRuns: number;
  avgPaceSecPerKm: number | null;
  longestRunKm: number;
  records: { fiveK: number | null; tenK: number | null };
};
export const runsApi = {
  ...resource<Run, RunInput>("/runs"),
  stats: (token: string) => apiRequest<RunningStats>("/runs/stats", { token }),
  route: (token: string, id: string) => apiRequest<{ routePoints: RoutePoint[] }>(`/runs/${id}/route`, { token }),
};

// Football ───────────────────────────────────────────────────────────

export type SessionType = "TRAINING" | "MATCH";
export type FootballSessionInput = {
  date: string;
  type: SessionType;
  minutes: number;
  position?: string;
  opponent?: string;
  goals?: number;
  assists?: number;
  chances?: number;
  tackles?: number;
  rating?: number;
  coachFeedback?: string;
  clipUrl?: string;
  notes?: string;
};
export type FootballSession = Owned & {
  date: string;
  type: SessionType;
  minutes: number;
  position: string | null;
  opponent: string | null;
  goals: number;
  assists: number;
  chances: number;
  tackles: number;
  rating: number | null;
  coachFeedback: string | null;
  clipUrl: string | null;
  notes: string | null;
};
export type FootballStats = {
  sessionsThisWeek: number;
  trainingSessions: number;
  matches: number;
  matchMinutes: number;
  goals: number;
  assists: number;
  chances: number;
  tackles: number;
  avgRating: number | null;
  contributionsPer90: number | null;
};
export type ClubStage = "CONTACTED" | "TRIAL" | "OFFER" | "SIGNED" | "REJECTED";
export type ClubProgressInput = { club: string; stage: ClubStage; date: string; notes?: string };
export type ClubProgress = Owned & { club: string; stage: ClubStage; date: string; notes: string | null };

export const footballApi = {
  sessions: {
    ...resource<FootballSession, FootballSessionInput>("/football/sessions"),
    stats: (token: string) => apiRequest<FootballStats>("/football/sessions/stats", { token }),
  },
  progress: resource<ClubProgress, ClubProgressInput>("/football/progress"),
};

// Recovery ───────────────────────────────────────────────────────────

export type WellnessInput = {
  date: string;
  sleepHours?: number;
  weightKg?: number;
  waterL?: number;
  mood?: number;
  notes?: string;
};
export type WellnessLog = Owned & {
  date: string;
  sleepHours: number | null;
  weightKg: number | null;
  waterL: number | null;
  mood: number | null;
  notes: string | null;
};
export type WellnessStats = {
  last7Days: { avgSleepHours: number | null; avgWaterL: number | null; avgMood: number | null; daysLogged: number };
  latestWeight: { weightKg: number | null; date: string } | null;
};
export type WorkoutType = "STRENGTH" | "MOBILITY" | "CONDITIONING";
export type WorkoutInput = { date: string; type: WorkoutType; title: string; durationMin: number; notes?: string };
export type Workout = Owned & { date: string; type: WorkoutType; title: string; durationMin: number; notes: string | null };

export const recoveryApi = {
  wellness: {
    ...resource<WellnessLog, WellnessInput>("/recovery/wellness"),
    // POST creates or updates the log for that date.
    save: (token: string, body: WellnessInput) =>
      apiRequest<WellnessLog>("/recovery/wellness", { method: "POST", token, body }),
    stats: (token: string) => apiRequest<WellnessStats>("/recovery/wellness/stats", { token }),
  },
  workouts: resource<Workout, WorkoutInput>("/recovery/workouts"),
};

// Coding ─────────────────────────────────────────────────────────────

export type CodingSessionInput = {
  date: string;
  hours: number;
  project?: string;
  commits?: number;
  featuresCompleted?: number;
  bugsFixed?: number;
  concepts?: string;
  notes?: string;
};
export type CodingSession = Owned & {
  date: string;
  hours: number;
  project: string | null;
  commits: number;
  featuresCompleted: number;
  bugsFixed: number;
  concepts: string | null;
  notes: string | null;
};
export type CodingStats = {
  weekHours: number;
  weekCommits: number;
  totalHours: number;
  totalSessions: number;
  commits: number;
  featuresCompleted: number;
  bugsFixed: number;
  topProjects: { project: string | null; hours: number }[];
};
export const codingApi = {
  ...resource<CodingSession, CodingSessionInput>("/coding"),
  stats: (token: string) => apiRequest<CodingStats>("/coding/stats", { token }),
};

// Habits & goals ─────────────────────────────────────────────────────

export type Habit = Owned & {
  name: string;
  targetPerWeek: number;
  archived: boolean;
  streak: number;
  longestStreak: number;
  thisWeek: number;
  recent: string[]; // YYYY-MM-DD keys of check-ins in the last 14 days
  areaId: string | null;
};
export type HabitInput = { name: string; targetPerWeek?: number; archived?: boolean; areaId?: string | null };
export type Goal = Owned & { title: string; weekStart: string; done: boolean; areaId: string | null };
export type GoalInput = { title: string; done?: boolean; weekStart?: string; areaId?: string | null };

/** `?areaId=` query for goals and habits linked to one area. */
export const areaQuery = (areaId?: string) => (areaId ? `?areaId=${encodeURIComponent(areaId)}` : "");

export const habitsApi = {
  ...resource<Habit, HabitInput>("/habits"),
  toggle: (token: string, id: string, date?: string) =>
    apiRequest<{ habitId: string; date: string; done: boolean }>(`/habits/${id}/toggle`, {
      method: "POST",
      token,
      body: date ? { date } : {},
    }),
};
export const goalsApi = resource<Goal, GoalInput>("/goals");

// Analytics & coach ──────────────────────────────────────────────────

export type WeekPoint = {
  weekStart: string;
  runKm: number;
  footballSessions: number;
  codingHours: number;
  avgSleep: number | null;
  habitCheckIns: number;
};
export type Correlation = {
  id: string;
  label: string;
  n: number;
  r: number | null;
  strength: "strong" | "moderate" | "weak" | null;
  enoughData: boolean;
  /** Set when one side of the pair is a custom area's metric. */
  areaId?: string;
};
export type AnalyticsOverview = { from: string; weeks: WeekPoint[]; correlations: Correlation[] };

export type Recommendation = {
  id: string;
  /** "area" = a custom area; then areaId, areaName and color are set. */
  pillar: "running" | "football" | "recovery" | "coding" | "habits" | "general" | "area";
  severity: "warning" | "info" | "positive";
  title: string;
  detail: string;
  areaId?: string;
  areaName?: string;
  color?: string;
  /** When this rule started firing (D27 memory). Absent on positive notes. */
  flaggedSince?: string;
  /** Whole days it has been firing; 0 = new today. */
  flaggedDays?: number;
};

/** A warning that cleared in the last week. */
export type ResolvedFlag = { ruleId: string; title: string; flaggedSince: string; resolvedAt: string };

export type CoachMessage = { id: string; role: "USER" | "COACH"; content: string; createdAt: string };

export const insightsApi = {
  overview: (token: string, weeks = 12) =>
    apiRequest<AnalyticsOverview>(`/analytics/overview?weeks=${weeks}`, { token }),
  recommendations: (token: string) =>
    apiRequest<{ recommendations: Recommendation[]; resolved: ResolvedFlag[]; claudeAvailable: boolean }>("/coach/recommendations", { token }),
  thread: (token: string) => apiRequest<{ messages: CoachMessage[]; claudeAvailable: boolean }>("/coach/messages", { token }),
  /** Fresh advice that builds on the thread so far. */
  advice: (token: string) => apiRequest<{ messages: CoachMessage[] }>("/coach/advice", { method: "POST", token }),
  reply: (token: string, content: string) => apiRequest<{ messages: CoachMessage[] }>("/coach/messages", { method: "POST", token, body: { content } }),
  startFresh: (token: string) => apiRequest<{ messages: CoachMessage[] }>("/coach/messages", { method: "DELETE", token }),
};
