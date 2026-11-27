import { Router } from "express";
import { getDashboardSummary } from "./dashboard.controller.js";
import { authenticate } from "../../shared/middleware/auth.js";

const dashboardRouter = Router();

dashboardRouter.use(authenticate);

dashboardRouter.get("/summary", getDashboardSummary);

export default dashboardRouter;
