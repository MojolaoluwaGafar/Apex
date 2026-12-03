import Anthropic from "@anthropic-ai/sdk";
import { createApiError } from "../../shared/errors/ApiError.js";

const MODEL = "claude-opus-5-5";

/** How many earlier thread messages go with each call (the newest ones). */
export const HISTORY_LIMIT = 20;
/** What the thread shows when the user taps "Get advice". */
export const ADVICE_REQUEST = "What should I focus on next?";

const SYSTEM_PROMPT = `You are the coach inside Apex, a personal "life OS" for an ambitious person who is training as a runner and footballer while building a career in software and keeping up personal habits (e.g. Quran, reading, stretching, journaling).

This is an ongoing conversation. Their latest message carries a fresh JSON snapshot of their own logged data (weekly totals, sleep, football ratings, habit streaks, weekly goals, correlations between pillars) plus the rule-based recommendations the app already shows them. Each recommendation may have "flaggedSince" and "flaggedDays" (how long that rule has been firing), and "resolved" lists warnings that cleared in the last week. Earlier messages were answered against older snapshots, so trust the newest snapshot for numbers.

When they ask for advice ("${ADVICE_REQUEST}"), write 3 to 5 practical recommendations for the coming days. Each one should:
- be grounded in a specific number from the data, and say which one
- be a concrete action they can take this week, not general advice
- connect pillars where the data supports it (e.g. sleep and football rating)
If you have given advice earlier in this conversation, build on it: say briefly what moved since then, follow up on what you suggested, and don't repeat yourself.

When they reply with their own words, answer that directly and briefly, using the data where it helps. You only see this snapshot, not their full history; if they ask about something it doesn't cover, say so and suggest what to log.

Don't repeat the rule-based recommendations word for word. Build on them or add what they miss; a long-standing flag deserves a different angle than a new one. If the data is thin, say what to start logging. Be direct and encouraging, not preachy. Correlations from small samples are hints, not proof. Say so when it matters. Don't give medical diagnoses. For pain or injury, suggest seeing a professional.

Format: markdown. For advice, a short list, one bold title line per item followed by one or two sentences, with no preamble. Always end with exactly one short follow-up question on its own line that helps you coach them better next time (e.g. about what got in the way, or what they want to prioritise).`;

export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export type ThreadTurn = { role: "USER" | "COACH"; content: string };

/**
 * The messages for one call: the recent thread (oldest first), then the new
 * user message with today's snapshot in front of it. The snapshot is never
 * stored, so older turns stay short.
 */
export function buildThreadMessages(history: ThreadTurn[], latest: string, snapshot: unknown, today: string): Anthropic.Beta.BetaMessageParam[] {
  const recent = history.slice(-HISTORY_LIMIT);
  // The API wants the conversation to open with the user.
  while (recent[0]?.role === "COACH") recent.shift();
  return [
    ...recent.map((t): Anthropic.Beta.BetaMessageParam => ({ role: t.role === "USER" ? "user" : "assistant", content: t.content })),
    { role: "user", content: `<apex_snapshot date="${today}">\n${JSON.stringify(snapshot)}\n</apex_snapshot>\n\n${latest}` },
  ];
}

export async function askCoach(history: ThreadTurn[], latest: string, snapshot: unknown, today: string) {
  if (!isClaudeConfigured()) {
    throw createApiError(503, "Claude advice is not configured. Set ANTHROPIC_API_KEY in apps/api/.env to enable it.");
  }

  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      // The system prompt and earlier turns repeat on every reply; cache them.
      cache_control: { type: "ephemeral" },
      system: SYSTEM_PROMPT,
      messages: buildThreadMessages(history, latest, snapshot, today),
    });

    if (response.stop_reason === "refusal") {
      throw createApiError(502, "The coach couldn't answer that. Try rephrasing, or start fresh.");
    }

    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (!text) throw createApiError(502, "The coach came back empty. Try again.");

    return { content: text, model: response.model };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      throw createApiError(503, "ANTHROPIC_API_KEY was rejected. Check the key in apps/api/.env.");
    }
    if (error instanceof Anthropic.RateLimitError) {
      throw createApiError(429, "The coach is rate limited. Try again in a minute.");
    }
    if (error instanceof Anthropic.APIConnectionError) {
      throw createApiError(503, "Couldn't reach the Claude API. Check your internet connection.");
    }
    if (error instanceof Anthropic.APIError) {
      console.error("Claude API error", error.status, error.message);
      throw createApiError(502, "The coach failed to generate advice.");
    }
    throw error;
  }
}
