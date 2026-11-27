import { Router } from "express";
import authRouter from "./auth/auth.routes.js";
import tasksRouter from "./tasks/tasks.routes.js";
import dashboardRouter from "./dashboard/dashboard.routes.js";
import runningRouter from "./running/running.routes.js";
import footballRouter from "./football/football.routes.js";
import recoveryRouter from "./recovery/recovery.routes.js";
import codingRouter from "./coding/coding.routes.js";
import { goalsRouter, habitsRouter } from "./habits/habits.routes.js";
import analyticsRouter from "./analytics/analytics.routes.js";
import coachRouter from "./coach/coach.routes.js";
import { areasRouter, entriesRouter } from "./areas/areas.routes.js";
import financeRouter from "./finance/finance.routes.js";
import healthRouter from "./health/health.routes.js";
import onboardingRouter from "./onboarding/onboarding.routes.js";
import jobsRouter from "./jobs/jobs.routes.js";

const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/tasks", tasksRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/runs", runningRouter);
apiRouter.use("/football", footballRouter);
apiRouter.use("/recovery", recoveryRouter);
apiRouter.use("/coding", codingRouter);
apiRouter.use("/habits", habitsRouter);
apiRouter.use("/goals", goalsRouter);
apiRouter.use("/analytics", analyticsRouter);
apiRouter.use("/coach", coachRouter);
apiRouter.use("/areas", areasRouter);
apiRouter.use("/entries", entriesRouter);
apiRouter.use("/finance", financeRouter);
apiRouter.use("/health", healthRouter);
apiRouter.use("/onboarding", onboardingRouter);
apiRouter.use("/jobs", jobsRouter);

export default apiRouter;
