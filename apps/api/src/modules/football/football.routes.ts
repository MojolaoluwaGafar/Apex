import { Router } from "express";
import prisma from "../../database/prisma.js";
import { createCrudRouter, dateRangeWhere, requireUserId } from "../../shared/utils/crud.js";
import {
  createProgressSchema,
  createSessionSchema,
  updateProgressSchema,
  updateSessionSchema,
} from "./football.validation.js";
import { computeFootballStats } from "./football.stats.js";

const sessionsRouter = createCrudRouter(
  {
    delegate: prisma.footballSession,
    createSchema: createSessionSchema,
    updateSchema: updateSessionSchema,
    label: "Session",
    listWhere: (req) => dateRangeWhere(req),
  },
  (router) => {
    router.get("/stats", async (req, res) => {
      const userId = requireUserId(req);
      const sessions = await prisma.footballSession.findMany({ where: { userId } });
      res.status(200).json({ success: true, data: computeFootballStats(sessions) });
    });
  },
);

const progressRouter = createCrudRouter({
  delegate: prisma.clubProgress,
  createSchema: createProgressSchema,
  updateSchema: updateProgressSchema,
  label: "Club progress entry",
});

const footballRouter = Router();
footballRouter.use("/sessions", sessionsRouter);
footballRouter.use("/progress", progressRouter);

export default footballRouter;
