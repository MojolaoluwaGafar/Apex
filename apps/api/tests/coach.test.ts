// Coach phase 1 (D27): the rule coach remembers its flags, and the Claude
// thread is saved. Claude itself is mocked; the thread logic is not.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser, isoDay } from "./helpers.js";
import { annotate, planFlagSync, recentlyResolved, type FlagRow } from "../src/modules/coach/coach.memory.js";
import { getCoachFeed } from "../src/modules/coach/coach.service.js";
import type { Recommendation } from "../src/modules/coach/coach.rules.js";

const claude = vi.hoisted(() => ({ configured: false, calls: [] as { history: unknown[]; latest: string; snapshot: unknown }[] }));

vi.mock("../src/modules/coach/coach.claude.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/modules/coach/coach.claude.js")>();
  return {
    ...real,
    isClaudeConfigured: () => claude.configured,
    askCoach: async (history: unknown[], latest: string, snapshot: unknown) => {
      claude.calls.push({ history, latest, snapshot });
      return { content: `Answer ${claude.calls.length}\n\nWhat got in the way?`, model: "mock" };
    },
  };
});

const { buildThreadMessages, HISTORY_LIMIT, ADVICE_REQUEST } = await vi.importActual<typeof import("../src/modules/coach/coach.claude.js")>(
  "../src/modules/coach/coach.claude.js",
);

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const d = (s: string) => new Date(`${s}T09:00:00.000Z`);
const rec = (id: string, severity: Recommendation["severity"] = "warning"): Recommendation => ({ id, pillar: "recovery", severity, title: `T ${id}`, detail: "" });
const flag = (ruleId: string, over: Partial<FlagRow> = {}): FlagRow => ({
  ruleId,
  title: `T ${ruleId}`,
  severity: "warning",
  firstSeenAt: d("2026-11-20"),
  lastSeenAt: d("2026-12-03"),
  resolvedAt: null,
  ...over,
});

describe("flag memory", () => {
  const now = d("2026-12-04");

  it("creates, keeps, resolves and reopens flags; praise isn't tracked", () => {
    const plan = planFlagSync(
      [rec("new"), rec("open"), rec("back"), rec("flap"), rec("nice", "positive")],
      [flag("open"), flag("gone"), flag("back", { resolvedAt: d("2026-11-25") }), flag("flap", { resolvedAt: d("2026-12-02") })],
      now,
    );
    expect(plan.create.map((r) => r.ruleId)).toEqual(["new"]);
    expect(plan.touch.map((r) => r.ruleId)).toEqual(["open"]);
    expect(plan.resolve).toEqual(["gone"]);
    // Back after 9 quiet days is a new episode; back after 2 is the same one.
    expect(plan.reopen).toEqual([
      expect.objectContaining({ ruleId: "back", keepFirstSeen: false }),
      expect.objectContaining({ ruleId: "flap", keepFirstSeen: true }),
    ]);
  });

  it("says how long each has been flagged, with today's new ones first", () => {
    const out = annotate([rec("old"), rec("fresh"), rec("tip", "info"), rec("nice", "positive")], [flag("old"), flag("fresh", { firstSeenAt: now }), flag("tip")], now);
    expect(out.map((r) => [r.id, r.flaggedDays])).toEqual([
      ["fresh", 0],
      ["old", 14],
      ["tip", 14],
      ["nice", undefined],
    ]);
  });

  it("shows resolved warnings for a week", () => {
    const flags = [flag("a", { resolvedAt: d("2026-12-01") }), flag("b", { resolvedAt: d("2026-11-26") }), flag("c", { resolvedAt: d("2026-12-03"), severity: "info" })];
    expect(recentlyResolved(flags, now)).toEqual([expect.objectContaining({ ruleId: "a", title: "T a", flaggedSince: d("2026-11-20").toISOString() })]);
  });
});

describe("thread messages for Claude", () => {
  it("opens with the user, keeps the recent turns, and puts the snapshot on the newest message", () => {
    const history = [
      { role: "COACH" as const, content: "orphan" },
      ...Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? ("COACH" as const) : ("USER" as const), content: `m${i}` })),
    ];
    const msgs = buildThreadMessages(history, "How do I fix it?", { sleep: 6 }, "2026-12-04");
    expect(msgs[0]?.role).toBe("user");
    expect(msgs.length).toBeLessThanOrEqual(HISTORY_LIMIT + 1);
    expect(msgs.at(-2)).toEqual({ role: "assistant", content: "m29" });
    const last = msgs.at(-1);
    expect(last?.role).toBe("user");
    expect(last?.content).toMatch(/^<apex_snapshot date="2026-12-04">\n\{"sleep":6\}\n<\/apex_snapshot>\n\nHow do I fix it\?$/);
  });
});

describe("/coach with memory", () => {
  beforeEach(() => {
    claude.configured = false;
    claude.calls.length = 0;
  });

  it("remembers when a warning started and shows it as resolved once it clears", async () => {
    const u = await user("Sleeper");
    await api().post("/api/v1/recovery/wellness").set(u.auth).send({ date: isoDay(), sleepHours: 5 }).expect(200);

    const first = (await api().get("/api/v1/coach/recommendations").set(u.auth).expect(200)).body.data;
    const lowSleep = first.recommendations.find((r: { id: string }) => r.id === "low-sleep");
    expect(lowSleep).toMatchObject({ flaggedDays: 0 });
    expect(first.resolved).toEqual([]);

    // Three days later it's still firing: same start date.
    const later = await getCoachFeed(u.id, new Date(Date.now() + 3 * 86_400_000));
    expect(later.recommendations.find((r) => r.id === "low-sleep")).toMatchObject({ flaggedDays: 3, flaggedSince: lowSleep.flaggedSince });

    // A good night fixes the average, and the warning moves to "resolved".
    await api().post("/api/v1/recovery/wellness").set(u.auth).send({ date: isoDay(), sleepHours: 9 }).expect(200);
    const after = (await api().get("/api/v1/coach/recommendations").set(u.auth).expect(200)).body.data;
    expect(after.recommendations.map((r: { id: string }) => r.id)).not.toContain("low-sleep");
    expect(after.resolved).toEqual([expect.objectContaining({ ruleId: "low-sleep" })]);

    // The dashboard uses the same memory.
    const dash = (await api().get("/api/v1/dashboard/summary").set(u.auth).expect(200)).body.data;
    expect(dash.coachResolved).toEqual([expect.objectContaining({ ruleId: "low-sleep" })]);
  });

  it("saves the Claude thread, sends it back with each reply, and starts fresh", async () => {
    const u = await user("Talker");
    await api().post("/api/v1/coach/advice").set(u.auth).expect(503);
    expect((await api().get("/api/v1/coach/messages").set(u.auth).expect(200)).body.data).toEqual({ messages: [], claudeAvailable: false });

    claude.configured = true;
    const advice = (await api().post("/api/v1/coach/advice").set(u.auth).expect(200)).body.data.messages;
    expect(advice.map((m: { role: string; content: string }) => [m.role, m.content])).toEqual([
      ["USER", ADVICE_REQUEST],
      ["COACH", "Answer 1\n\nWhat got in the way?"],
    ]);
    expect(claude.calls[0]).toMatchObject({ history: [], latest: ADVICE_REQUEST });
    expect(claude.calls[0]?.snapshot).toHaveProperty("ruleBasedRecommendations");

    const reply = (await api().post("/api/v1/coach/messages").set(u.auth).send({ content: "  Late meetings  " }).expect(201)).body.data.messages;
    expect(reply).toHaveLength(4);
    expect(reply[2]).toMatchObject({ role: "USER", content: "Late meetings" });
    expect(claude.calls[1]?.history).toEqual([
      { role: "USER", content: ADVICE_REQUEST },
      { role: "COACH", content: "Answer 1\n\nWhat got in the way?" },
    ]);

    // New advice builds on the whole thread.
    await api().post("/api/v1/coach/advice").set(u.auth).expect(200);
    expect(claude.calls[2]?.history).toHaveLength(4);

    await api().post("/api/v1/coach/messages").set(u.auth).send({ content: "" }).expect(400);
    await api().delete("/api/v1/coach/messages").set(u.auth).expect(200);
    expect((await api().get("/api/v1/coach/messages").set(u.auth).expect(200)).body.data.messages).toEqual([]);

    // Each user only sees their own thread.
    const other = await user("Other");
    expect((await api().get("/api/v1/coach/messages").set(other.auth).expect(200)).body.data.messages).toEqual([]);
  });
});
