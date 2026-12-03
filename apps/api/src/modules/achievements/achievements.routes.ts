import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { getAchievements } from "./achievements.service.js";

const achievementsRouter = Router();
achievementsRouter.use(authenticate);

// Level, points, badges and this week's suggested challenges, all derived (D25).
// Accepting a challenge is an ordinary POST /goals with its title.
achievementsRouter.get("/", async (req, res) => {
  const data = await getAchievements(requireUserId(req));
  res.status(200).json({ success: true, data });
});

export default achievementsRouter;
