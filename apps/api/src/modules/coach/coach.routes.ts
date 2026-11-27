import { Router } from "express";
import { authenticate } from "../../shared/middleware/auth.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { getRecommendations } from "./coach.service.js";
import { getClaudeAdvice, isClaudeConfigured } from "./coach.claude.js";

const coachRouter = Router();
coachRouter.use(authenticate);

// Free, instant, offline: rule-based recommendations.
coachRouter.get("/recommendations", async (req, res) => {
  const userId = requireUserId(req);
  const { recommendations } = await getRecommendations(userId);
  res.status(200).json({
    success: true,
    data: { recommendations, claudeAvailable: isClaudeConfigured() },
  });
});

// Opt-in, costs API tokens: Claude-written advice on top of the rules.
coachRouter.post("/advice", async (req, res) => {
  const userId = requireUserId(req);
  const { context, recommendations } = await getRecommendations(userId);
  const advice = await getClaudeAdvice(context, recommendations);
  res.status(200).json({ success: true, data: advice });
});

export default coachRouter;
