import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../shared/middleware/auth.js";
import { requireUserId } from "../../shared/utils/crud.js";
import { getCoachFeed } from "./coach.service.js";
import { isClaudeConfigured } from "./coach.claude.js";
import { clearThread, listThread, talk } from "./coach.thread.js";

const coachRouter = Router();
coachRouter.use(authenticate);

// Free, instant, offline: rule-based recommendations, with the coach's memory
// of how long each has been flagged and which warnings just cleared (D27).
coachRouter.get("/recommendations", async (req, res) => {
  const { recommendations, resolved } = await getCoachFeed(requireUserId(req));
  res.status(200).json({ success: true, data: { recommendations, resolved, claudeAvailable: isClaudeConfigured() } });
});

// The saved Claude thread.
coachRouter.get("/messages", async (req, res) => {
  const messages = await listThread(requireUserId(req));
  res.status(200).json({ success: true, data: { messages, claudeAvailable: isClaudeConfigured() } });
});

// Opt-in, costs API tokens: fresh advice that builds on the thread so far.
coachRouter.post("/advice", async (req, res) => {
  const messages = await talk(requireUserId(req), null);
  res.status(200).json({ success: true, data: { messages } });
});

const replySchema = z.object({ content: z.string().trim().min(1).max(2000) }).strict();

// A reply to the coach (usually to its follow-up question).
coachRouter.post("/messages", async (req, res) => {
  const { content } = replySchema.parse(req.body);
  const messages = await talk(requireUserId(req), content);
  res.status(201).json({ success: true, data: { messages } });
});

// "Start fresh".
coachRouter.delete("/messages", async (req, res) => {
  await clearThread(requireUserId(req));
  res.status(200).json({ success: true, data: { messages: [] } });
});

export default coachRouter;
