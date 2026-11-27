import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { createCrudRouter, requireUserId } from "../../shared/utils/crud.js";
import { startOfDayUTC, startOfWeekUTC } from "../../shared/utils/dates.js";
import {
  createGoalSchema,
  createHabitSchema,
  toggleHabitSchema,
  updateGoalSchema,
  updateHabitSchema,
} from "./habits.validation.js";
import { listHabitsWithProgress } from "./habits.service.js";
import { areaIdFilter, assertAreaLink } from "../areas/areas.service.js";

export const habitsRouter = createCrudRouter(
  {
    delegate: prisma.habit,
    createSchema: createHabitSchema,
    updateSchema: updateHabitSchema,
    label: "Habit",
    orderBy: { createdAt: "asc" },
    checkInput: assertAreaLink,
  },
  (router) => {
    // Overrides the generic list: adds streaks and recent check-ins.
    router.get("/", async (req, res) => {
      const userId = requireUserId(req);
      res.status(200).json({ success: true, data: await listHabitsWithProgress(userId, new Date(), areaIdFilter(req.query)) });
    });

    // Check a habit off for a day (default today), or un-check it if already logged.
    router.post("/:id/toggle", async (req, res) => {
      const userId = requireUserId(req);
      const habitId = req.params.id as string;
      const { date } = toggleHabitSchema.parse(req.body ?? {});
      const day = startOfDayUTC(date ?? new Date());

      const habit = await prisma.habit.findUnique({ where: { id: habitId } });
      if (!habit || habit.userId !== userId) {
        throw createApiError(404, "Habit not found");
      }

      const existing = await prisma.habitLog.findUnique({
        where: { habitId_date: { habitId, date: day } },
      });

      if (existing) {
        await prisma.habitLog.delete({ where: { id: existing.id } });
      } else {
        await prisma.habitLog.create({ data: { habitId, date: day } });
      }

      res.status(200).json({
        success: true,
        message: existing ? "Check-in removed" : "Checked in",
        data: { habitId, date: day, done: !existing },
      });
    });
  },
);

export const goalsRouter = createCrudRouter(
  {
    delegate: prisma.goal,
    createSchema: createGoalSchema,
    updateSchema: updateGoalSchema,
    label: "Goal",
    orderBy: { createdAt: "asc" },
    checkInput: assertAreaLink,
    // ?week=YYYY-MM-DD selects that week; default is the current week.
    listWhere: (req) => {
      const raw = typeof req.query.week === "string" ? new Date(req.query.week) : new Date();
      const when = Number.isNaN(raw.getTime()) ? new Date() : raw;
      return { weekStart: startOfWeekUTC(when), ...areaIdFilter(req.query) };
    },
  },
  (router) => {
    router.post("/", async (req, res) => {
      const userId = requireUserId(req);
      const input = createGoalSchema.parse(req.body);
      await assertAreaLink(userId, input);
      const goal = await prisma.goal.create({
        data: { title: input.title, weekStart: startOfWeekUTC(input.weekStart ?? new Date()), areaId: input.areaId ?? null, userId },
      });
      res.status(201).json({ success: true, message: "Goal created", data: goal });
    });
  },
);
