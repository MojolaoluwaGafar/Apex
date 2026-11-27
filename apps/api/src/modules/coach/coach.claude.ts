import Anthropic from "@anthropic-ai/sdk";
import { createApiError } from "../../shared/errors/ApiError.js";
import type { CoachContext, Recommendation } from "./coach.rules.js";

const MODEL = "claude-opus-5-5";

const SYSTEM_PROMPT = `You are the coach inside Apex, a personal "life OS" for an ambitious person who is training as a runner and footballer while building a career in software and keeping up personal habits (e.g. Quran, reading, stretching, journaling).

You receive a JSON snapshot of their own logged data (weekly totals, sleep, football ratings, habit streaks, weekly goals, and correlations between pillars) plus the rule-based recommendations the app already produced.

Write 3 to 5 practical recommendations for the coming days. Each one should:
- be grounded in a specific number from the data, and say which one
- be a concrete action they can take this week, not general advice
- connect pillars where the data supports it (e.g. sleep and football rating)

Don't repeat the rule-based recommendations word for word. Build on them or add what they miss. If the data is thin, say what to start logging. Be direct and encouraging, not preachy. Correlations from small samples are hints, not proof. Say so when it matters. Don't give medical diagnoses. For pain or injury, suggest seeing a professional.

Format: a short markdown list, one bold title line per item followed by one or two sentences. No preamble, no closing summary.`;

export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic();
  return client;
}

export async function getClaudeAdvice(context: CoachContext, recommendations: Recommendation[]) {
  if (!isClaudeConfigured()) {
    throw createApiError(503, "Claude advice is not configured. Set ANTHROPIC_API_KEY in apps/api/.env to enable it.");
  }

  const snapshot = JSON.stringify({ data: context, ruleBasedRecommendations: recommendations });

  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: `Here is my Apex snapshot:\n\n${snapshot}` }],
    });

    if (response.stop_reason === "refusal") {
      throw createApiError(502, "The coach couldn't produce advice for this data. Try again later.");
    }

    const text = response.content
      .filter((block): block is Anthropic.Beta.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    return { advice: text, model: response.model };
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
