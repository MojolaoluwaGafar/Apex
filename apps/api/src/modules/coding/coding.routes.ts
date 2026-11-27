import prisma from "../../database/prisma.js";
import { createCrudRouter, dateRangeWhere, requireUserId } from "../../shared/utils/crud.js";
import { startOfWeekUTC } from "../../shared/utils/dates.js";
import { createCodingSessionSchema, updateCodingSessionSchema } from "./coding.validation.js";

const codingRouter = createCrudRouter(
  {
    delegate: prisma.codingSession,
    createSchema: createCodingSessionSchema,
    updateSchema: updateCodingSessionSchema,
    label: "Coding session",
    listWhere: (req) => dateRangeWhere(req),
  },
  (router) => {
    router.get("/stats", async (req, res) => {
      const userId = requireUserId(req);
      const weekStart = startOfWeekUTC();
      const [all, week, projects] = await Promise.all([
        prisma.codingSession.aggregate({
          where: { userId },
          _sum: { hours: true, commits: true, featuresCompleted: true, bugsFixed: true },
          _count: true,
        }),
        prisma.codingSession.aggregate({
          where: { userId, date: { gte: weekStart } },
          _sum: { hours: true, commits: true },
        }),
        prisma.codingSession.groupBy({
          by: ["project"],
          where: { userId, project: { not: null } },
          _sum: { hours: true },
          orderBy: { _sum: { hours: "desc" } },
          take: 5,
        }),
      ]);
      const r1 = (n: number | null) => Math.round((n ?? 0) * 10) / 10;
      res.status(200).json({
        success: true,
        data: {
          weekHours: r1(week._sum.hours),
          weekCommits: week._sum.commits ?? 0,
          totalHours: r1(all._sum.hours),
          totalSessions: all._count,
          commits: all._sum.commits ?? 0,
          featuresCompleted: all._sum.featuresCompleted ?? 0,
          bugsFixed: all._sum.bugsFixed ?? 0,
          topProjects: projects.map((p) => ({ project: p.project, hours: r1(p._sum.hours) })),
        },
      });
    });
  },
);

export default codingRouter;
