// The Claude coach thread (D27 phase 1): saved turns, so new advice builds on
// what the coach said before and the user can reply to its follow-up question.
import prisma from "../../database/prisma.js";
import { ADVICE_REQUEST, askCoach, HISTORY_LIMIT, isClaudeConfigured } from "./coach.claude.js";
import { getCoachFeed } from "./coach.service.js";
import { createApiError } from "../../shared/errors/ApiError.js";

const select = { id: true, role: true, content: true, createdAt: true } as const;

export const listThread = (userId: string) => prisma.coachMessage.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select });

/** Sends one user turn (a reply, or the advice request) and saves both sides once Claude answers. */
export async function talk(userId: string, text: string | null, now: Date = new Date()) {
  if (!isClaudeConfigured()) {
    throw createApiError(503, "Claude advice is not configured. Set ANTHROPIC_API_KEY in apps/api/.env to enable it.");
  }
  const latest = text ?? ADVICE_REQUEST;
  const [feed, recent] = await Promise.all([
    getCoachFeed(userId, now),
    prisma.coachMessage.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT, select: { role: true, content: true } }),
  ]);
  const snapshot = { data: feed.context, ruleBasedRecommendations: feed.recommendations, resolved: feed.resolved };
  const reply = await askCoach(recent.reverse(), latest, snapshot, now.toISOString().slice(0, 10));

  // Saved only after a good answer, so a failed call leaves no dangling question.
  // The coach's createdAt is a millisecond later so the order never ties.
  await prisma.coachMessage.createMany({
    data: [
      { userId, role: "USER", content: latest, createdAt: now },
      { userId, role: "COACH", content: reply.content, model: reply.model, createdAt: new Date(now.getTime() + 1) },
    ],
  });
  return listThread(userId);
}

export const clearThread = (userId: string) => prisma.coachMessage.deleteMany({ where: { userId } });
