import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../shared/middleware/auth.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { getAnalytics } from "./analytics.service.js";

const querySchema = z.object({
  weeks: z.coerce.number().int().min(2).max(52).default(12),
});

const analyticsRouter = Router();
analyticsRouter.use(authenticate);

analyticsRouter.get("/overview", async (req, res) => {
  const userId = requireUserId(req);
  const { weeks } = querySchema.parse(req.query);
  const { rows: _rows, areaSeries: _series, ...analytics } = await getAnalytics(userId, weeks);
  res.status(200).json({ success: true, data: analytics });
});

export default analyticsRouter;
