import { apiRequest } from "./client";
import type { WorkoutType } from "./modules";

// Workouts (D20): exercise library, workouts with exercises and sets, and
// per-exercise progress. Weights are kilograms.

export type MuscleGroup = "chest" | "back" | "shoulders" | "arms" | "legs" | "glutes" | "core" | "full_body";
export type Measure = "weight_reps" | "reps" | "time";
export type WorkoutSetting = "GYM" | "HOME";
export type RecordKind = "heaviest" | "best1RM" | "bestVolume" | "mostReps" | "longestHold";

export type Exercise = {
  key: string;
  name: string;
  muscleGroup: MuscleGroup;
  secondary: MuscleGroup[];
  equipment: string[];
  measure: Measure;
  instructions: string[];
};

export type RoutineItem = { exerciseKey: string; sets: number; reps?: [number, number]; seconds?: number };
export type Routine = {
  key: string;
  name: string;
  setting: WorkoutSetting;
  type: WorkoutType;
  level: "beginner" | "intermediate";
  estMinutes: number;
  summary: string;
  items: RoutineItem[];
};

export type SetInput = { reps?: number; weightKg?: number; durationSec?: number; warmup?: boolean };
export type WorkoutExerciseInput = { exerciseKey: string; notes?: string; sets: SetInput[] };
export type WorkoutInput = {
  date: string;
  type: WorkoutType;
  title: string;
  durationMin: number;
  notes?: string;
  setting?: WorkoutSetting;
  routineKey?: string;
  exercises?: WorkoutExerciseInput[];
};

export type LoggedSet = { id: string; position: number; reps: number | null; weightKg: number | null; durationSec: number | null; warmup: boolean };
export type SessionSummary = {
  workingSets: number;
  topWeightKg: number | null;
  topWeightReps: number | null;
  best1RMKg: number | null;
  volumeKg: number | null;
  totalReps: number | null;
  bestReps: number | null;
  bestDurationSec: number | null;
};
export type LoggedExercise = {
  id: string;
  exerciseKey: string;
  name: string;
  muscleGroup: MuscleGroup | null;
  measure: Measure;
  position: number;
  notes: string | null;
  sets: LoggedSet[];
  summary: SessionSummary;
  /** Records this workout set, beating every earlier session. */
  records: RecordKind[];
};
export type WorkoutWithExercises = {
  id: string;
  date: string;
  type: WorkoutType;
  title: string;
  durationMin: number;
  notes: string | null;
  setting: WorkoutSetting | null;
  routineKey: string | null;
  exercises: LoggedExercise[];
};

export type PersonalRecord = { kind: RecordKind; value: number; date: string; workoutId: string; weightKg?: number; reps?: number };
export type ExerciseOverview = {
  exerciseKey: string;
  name: string;
  muscleGroup: MuscleGroup | null;
  measure: Measure;
  sessions: number;
  lastDate: string | null;
  records: PersonalRecord[];
};
export type ExerciseDetail = {
  exercise: Exercise;
  history: (SessionSummary & { workoutId: string; date: string; records: RecordKind[] })[];
  records: PersonalRecord[];
};

export const workoutsApi = {
  library: (token: string) => apiRequest<{ exercises: Exercise[]; routines: Routine[] }>("/recovery/library", { token }),
  list: (token: string) => apiRequest<WorkoutWithExercises[]>("/recovery/workouts", { token }),
  create: (token: string, body: WorkoutInput) => apiRequest<WorkoutWithExercises>("/recovery/workouts", { method: "POST", token, body }),
  remove: (token: string, id: string) => apiRequest<{ id: string }>(`/recovery/workouts/${id}`, { method: "DELETE", token }),
  exercises: (token: string) => apiRequest<ExerciseOverview[]>("/recovery/exercises", { token }),
  exercise: (token: string, key: string) => apiRequest<ExerciseDetail>(`/recovery/exercises/${encodeURIComponent(key)}`, { token }),
};
