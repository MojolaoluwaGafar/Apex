import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { createCrudRouter, dateRangeWhere, requireUserId } from "../../shared/utils/crud.js";
import { createRunSchema, updateRunSchema } from "./running.validation.js";
import { computeRunningStats } from "./running.stats.js";

const runningRouter = createCrudRouter(
  {
    delegate: prisma.run,
    createSchema: createRunSchema,
    updateSchema: updateRunSchema,
    label: "Run",
    listWhere: (req) => dateRangeWhere(req),
  },
  (router) => {
    // List without the (potentially large) GPS traces; flag which runs have one.
    // Registered before the generic list, so it takes precedence.
    router.get("/", async (req, res) => {
      const userId = requireUserId(req);
      const where = { userId, ...dateRangeWhere(req) };
      const [runs, withRoute] = await Promise.all([
        prisma.run.findMany({ where, orderBy: { date: "desc" }, omit: { routePoints: true } }),
        prisma.run.findMany({ where: { ...where, routePoints: { not: Prisma.DbNull } }, select: { id: true } }),
      ]);
      const routed = new Set(withRoute.map((r) => r.id));
      res.status(200).json({ success: true, data: runs.map((r) => ({ ...r, hasRoute: routed.has(r.id) })) });
    });

    router.get("/:id/route", async (req, res) => {
      const userId = requireUserId(req);
      const run = await prisma.run.findUnique({ where: { id: req.params.id as string }, select: { userId: true, routePoints: true } });
      if (!run || run.userId !== userId) throw createApiError(404, "Run not found");
      res.status(200).json({ success: true, data: { routePoints: run.routePoints ?? [] } });
    });

    router.get("/stats", async (req, res) => {
      const userId = requireUserId(req);
      const runs = await prisma.run.findMany({
        where: { userId },
        select: { date: true, distanceKm: true, durationSec: true },
      });
      res.status(200).json({ success: true, data: computeRunningStats(runs) });
    });
  },
);

export default runningRouter;
