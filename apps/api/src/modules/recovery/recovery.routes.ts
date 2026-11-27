import { Router } from "express";
import prisma from "../../database/prisma.js";
import { authenticate } from "../../shared/middleware/auth.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { createCrudRouter, dateRangeWhere, defined, requireUserId } from "../../shared/utils/crud.js";
import { addDays, startOfDayUTC } from "../../shared/utils/dates.js";
import {
  createWorkoutSchema,
  libraryQuerySchema,
  updateWellnessSchema,
  updateWorkoutSchema,
  wellnessSchema,
} from "./recovery.validation.js";
import { EXERCISES, ROUTINES, homeFriendly } from "./workouts.catalog.js";
import { checkWorkoutContent, exerciseDetail, exercisesCreate, loggedExercises, withProgress, workoutInclude } from "./workouts.service.js";

// One wellness log per user per day: POST creates or updates that day's row.
const wellnessRouter = createCrudRouter(
  {
    delegate: prisma.wellnessLog,
    createSchema: wellnessSchema,
    updateSchema: updateWellnessSchema,
    label: "Wellness log",
    listWhere: (req) => dateRangeWhere(req),
  },
  (router) => {
    router.post("/", async (req, res) => {
      const userId = requireUserId(req);
      const { date, ...fields } = wellnessSchema.parse(req.body);
      const day = startOfDayUTC(date);
      const log = await prisma.wellnessLog.upsert({
        where: { userId_date: { userId, date: day } },
        create: { ...defined(fields), date: day, userId },
        update: defined(fields),
      });
      res.status(200).json({ success: true, message: "Wellness log saved", data: log });
    });

    router.get("/stats", async (req, res) => {
      const userId = requireUserId(req);
      const since = addDays(startOfDayUTC(), -6);
      const logs = await prisma.wellnessLog.findMany({
        where: { userId, date: { gte: since } },
      });
      const avg = (key: "sleepHours" | "waterL" | "mood") => {
        const values = logs.map((l) => l[key]).filter((v): v is number => v !== null);
        return values.length
          ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
          : null;
      };
      const latestWeight = await prisma.wellnessLog.findFirst({
        where: { userId, weightKg: { not: null } },
        orderBy: { date: "desc" },
        select: { weightKg: true, date: true },
      });
      res.status(200).json({
        success: true,
        data: {
          last7Days: { avgSleepHours: avg("sleepHours"), avgWaterL: avg("waterL"), avgMood: avg("mood"), daysLogged: logs.length },
          latestWeight,
        },
      });
    });
  },
);

// Workouts (D20): hand-written rather than the generic CRUD router (D3),
// because a workout owns its exercises and sets, which are checked against
// the exercise library and written together.
const workoutsRouter = Router();
workoutsRouter.use(authenticate);

async function ownedWorkout(userId: string, id: string) {
  const workout = await prisma.workout.findUnique({ where: { id }, include: workoutInclude });
  if (!workout || workout.userId !== userId) throw createApiError(404, "Workout not found");
  return workout;
}

workoutsRouter.get("/", async (req, res) => {
  const userId = requireUserId(req);
  const workouts = await prisma.workout.findMany({
    where: { userId, ...dateRangeWhere(req) },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: workoutInclude,
  });
  res.status(200).json({ success: true, data: await withProgress(userId, workouts) });
});

workoutsRouter.get("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const [workout] = await withProgress(userId, [await ownedWorkout(userId, req.params.id as string)]);
  res.status(200).json({ success: true, data: workout });
});

workoutsRouter.post("/", async (req, res) => {
  const userId = requireUserId(req);
  const { exercises = [], setting, routineKey, notes, ...fields } = createWorkoutSchema.parse(req.body);
  // A workout started from a routine takes the routine's setting unless told otherwise.
  const effectiveSetting = setting ?? (routineKey ? ROUTINES.find((r) => r.key === routineKey)?.setting : undefined) ?? null;
  checkWorkoutContent({ setting: effectiveSetting, routineKey, exercises });
  const created = await prisma.workout.create({
    data: {
      ...fields,
      notes: notes ?? null,
      setting: effectiveSetting,
      routineKey: routineKey ?? null,
      userId,
      exercises: { create: exercisesCreate(userId, exercises) },
    },
    include: workoutInclude,
  });
  const [workout] = await withProgress(userId, [created]);
  res.status(201).json({ success: true, message: "Workout created", data: workout });
});

workoutsRouter.patch("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const id = req.params.id as string;
  const existing = await ownedWorkout(userId, id);
  const { exercises, ...fields } = updateWorkoutSchema.parse(req.body);
  checkWorkoutContent({
    setting: fields.setting !== undefined ? fields.setting : existing.setting,
    routineKey: fields.routineKey,
    exercises,
    storedKeys: existing.exercises.map((e) => e.exerciseKey),
  });
  const updated = await prisma.$transaction(async (tx) => {
    if (exercises) await tx.workoutExercise.deleteMany({ where: { workoutId: id } });
    return tx.workout.update({
      where: { id },
      data: { ...defined(fields), ...(exercises ? { exercises: { create: exercisesCreate(userId, exercises) } } : {}) },
      include: workoutInclude,
    });
  });
  const [workout] = await withProgress(userId, [updated]);
  res.status(200).json({ success: true, message: "Workout updated", data: workout });
});

workoutsRouter.delete("/:id", async (req, res) => {
  const userId = requireUserId(req);
  const id = req.params.id as string;
  await ownedWorkout(userId, id);
  await prisma.workout.delete({ where: { id } });
  res.status(200).json({ success: true, message: "Workout deleted", data: { id } });
});

// The exercise and routine library is the same for everyone, but stays behind
// auth like the rest of the API.
const libraryRouter = Router();
libraryRouter.use(authenticate);
libraryRouter.get("/", (req, res) => {
  const { setting, muscleGroup } = libraryQuerySchema.parse(req.query);
  const exercises = EXERCISES.filter(
    (e) => (setting !== "HOME" || homeFriendly(e)) && (!muscleGroup || e.muscleGroup === muscleGroup),
  );
  const routines = ROUTINES.filter((r) => !setting || r.setting === setting);
  res.status(200).json({ success: true, data: { exercises, routines } });
});

const exercisesRouter = Router();
exercisesRouter.use(authenticate);
exercisesRouter.get("/", async (req, res) => {
  res.status(200).json({ success: true, data: await loggedExercises(requireUserId(req)) });
});
exercisesRouter.get("/:key", async (req, res) => {
  res.status(200).json({ success: true, data: await exerciseDetail(requireUserId(req), req.params.key as string) });
});

const recoveryRouter = Router();
recoveryRouter.use("/wellness", wellnessRouter);
recoveryRouter.use("/workouts", workoutsRouter);
recoveryRouter.use("/library", libraryRouter);
recoveryRouter.use("/exercises", exercisesRouter);

export default recoveryRouter;
