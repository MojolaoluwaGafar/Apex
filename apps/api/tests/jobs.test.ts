// Jobs (D22, D23): the curated feed and pipeline maths as pure functions, then
// HTTP integration against the test database (D9).
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser } from "./helpers.js";
import { LISTINGS } from "../src/modules/jobs/jobs.listings.js";
import { FOLLOW_UP_DAYS, needsFollowUp, nextInterview, numberRounds, pipelineSummary, stageChange, type ApplicationLike } from "../src/modules/jobs/jobs.calc.js";

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const NOW = new Date("2026-11-27T12:00:00.000Z");
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const interview = (id: string, at: Date, outcome: "PENDING" | "PASSED" | "FAILED" | "CANCELLED" = "PENDING") => ({ id, scheduledAt: at, outcome });
const app = (over: Partial<ApplicationLike>): ApplicationLike => ({
  id: Math.random().toString(36),
  company: "Acme",
  role: "Engineer",
  stage: "APPLIED",
  stageChangedAt: days(-1),
  appliedAt: days(-1),
  interviews: [],
  ...over,
});

// ── Feed ───────────────────────────────────────────────────────────────

describe("opportunities feed", () => {
  it("has unique keys and only https links", () => {
    expect(new Set(LISTINGS.map((l) => l.key)).size).toBe(LISTINGS.length);
    for (const l of LISTINGS) expect(l.url, l.key).toMatch(/^https:\/\/[^\s]+$/);
  });

  it("leads with AI: AI companies and boards come before general ones", () => {
    const firstGeneral = LISTINGS.findIndex((l) => l.focus === "general");
    expect(LISTINGS.slice(0, firstGeneral).every((l) => l.focus === "ai")).toBe(true);
    expect(LISTINGS.filter((l) => l.focus === "ai").length).toBeGreaterThanOrEqual(8);
  });
});

// ── Maths ──────────────────────────────────────────────────────────────

describe("pipeline maths", () => {
  it("numbers rounds by date and skips cancelled ones", () => {
    const rounds = numberRounds([interview("b", days(3)), interview("a", days(1)), interview("x", days(2), "CANCELLED")]);
    expect(rounds.map((r) => [r.id, r.round])).toEqual([["a", 1], ["x", null], ["b", 2]]);
  });

  it("the next interview is the soonest pending one still ahead", () => {
    const list = [interview("past", days(-1)), interview("done", days(1), "PASSED"), interview("later", days(5)), interview("soon", days(2))];
    expect(nextInterview(list, NOW)?.id).toBe("soon");
    expect(nextInterview([interview("past", days(-1))], NOW)).toBeNull();
  });

  it("a stage change records when, and sets appliedAt the first time only", () => {
    expect(stageChange({ stage: "SAVED", appliedAt: null }, "APPLIED", NOW)).toEqual({ stage: "APPLIED", stageChangedAt: NOW, appliedAt: NOW });
    expect(stageChange({ stage: "APPLIED", appliedAt: days(-9) }, "INTERVIEWING", NOW)).toEqual({ stage: "INTERVIEWING", stageChangedAt: NOW });
    expect(stageChange({ stage: "SAVED", appliedAt: null }, "WITHDRAWN", NOW)).toEqual({ stage: "WITHDRAWN", stageChangedAt: NOW });
    expect(stageChange({ stage: "OFFER", appliedAt: days(-9) }, "OFFER", NOW)).toBeNull();
  });

  it(`flags a follow-up after ${FOLLOW_UP_DAYS} quiet days in APPLIED`, () => {
    expect(needsFollowUp({ stage: "APPLIED", stageChangedAt: days(-FOLLOW_UP_DAYS) }, NOW)).toBe(true);
    expect(needsFollowUp({ stage: "APPLIED", stageChangedAt: days(-FOLLOW_UP_DAYS + 1) }, NOW)).toBe(false);
    expect(needsFollowUp({ stage: "INTERVIEWING", stageChangedAt: days(-30) }, NOW)).toBe(false);
  });

  it("summarises the pipeline: open, saved, offers, next interview and response rate", () => {
    const s = pipelineSummary(
      [
        app({ id: "a", stage: "APPLIED", stageChangedAt: days(-20) }),
        app({ id: "b", company: "Lab", stage: "INTERVIEWING", interviews: [interview("i1", days(4)), interview("i0", days(-2), "PASSED")] }),
        app({ id: "c", company: "Soon", stage: "SCREENING", interviews: [interview("i2", days(1))] }),
        app({ id: "d", stage: "REJECTED" }),
        app({ id: "e", stage: "SAVED", appliedAt: null }),
        app({ id: "f", stage: "OFFER" }),
        // Withdrew after an interview: heard back. Withdrew straight from APPLIED: didn't.
        app({ id: "g", stage: "WITHDRAWN", stageChanges: [{ stage: "APPLIED", at: days(-9) }, { stage: "INTERVIEWING", at: days(-5) }, { stage: "WITHDRAWN", at: days(-1) }] }),
        app({ id: "h", stage: "WITHDRAWN", stageChanges: [{ stage: "APPLIED", at: days(-9) }, { stage: "WITHDRAWN", at: days(-1) }] }),
      ],
      NOW,
    );
    expect(s).toMatchObject({ total: 8, open: 4, saved: 1, offers: 1, interviewsUpcoming: 2, followUps: 1 });
    expect(s.nextInterview).toMatchObject({ applicationId: "c", company: "Soon", interviewId: "i2" });
    // Applied: a b c d f g h (7). Heard back: b c d f g (5).
    expect(s.responseRate).toBeCloseTo(5 / 7);
  });

  it("an empty pipeline has no response rate rather than 0%", () => {
    expect(pipelineSummary([], NOW)).toMatchObject({ total: 0, open: 0, nextInterview: null, responseRate: null });
  });
});

// ── HTTP ───────────────────────────────────────────────────────────────

describe("jobs API", () => {
  it("adds an application, moves it through stages with a timeline, and summarises it", async () => {
    const u = await user("Seeker");
    const res = await api()
      .post("/api/v1/jobs/applications")
      .set(u.auth)
      .send({ company: "Anthropic", role: "Applied AI Engineer", stage: "SAVED", listingKey: "anthropic", workMode: "HYBRID", url: "https://www.anthropic.com/careers" })
      .expect(201);
    const id = res.body.data.id as string;
    expect(res.body.data).toMatchObject({ stage: "SAVED", appliedAt: null, listing: { key: "anthropic", name: "Anthropic" } });

    const applied = await api().patch(`/api/v1/jobs/applications/${id}`).set(u.auth).send({ stage: "APPLIED" }).expect(200);
    expect(applied.body.data.appliedAt).not.toBeNull();
    await api().patch(`/api/v1/jobs/applications/${id}`).set(u.auth).send({ stage: "INTERVIEWING", notes: "Recruiter call went well" }).expect(200);

    const soon = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const later = new Date(Date.now() + 9 * 86_400_000).toISOString();
    await api().post(`/api/v1/jobs/applications/${id}/interviews`).set(u.auth).send({ kind: "SYSTEM_DESIGN", scheduledAt: later }).expect(201);
    const first = await api().post(`/api/v1/jobs/applications/${id}/interviews`).set(u.auth).send({ kind: "TECHNICAL", scheduledAt: soon, durationMin: 60, with: "Two engineers" }).expect(201);
    await api().post(`/api/v1/jobs/applications/${id}/contacts`).set(u.auth).send({ name: "Sam", title: "Recruiter", email: "sam@example.com" }).expect(201);

    const one = (await api().get(`/api/v1/jobs/applications/${id}`).set(u.auth).expect(200)).body.data;
    expect(one.stageChanges.map((c: { stage: string }) => c.stage)).toEqual(["SAVED", "APPLIED", "INTERVIEWING"]);
    expect(one.interviews.map((i: { kind: string; round: number }) => [i.kind, i.round])).toEqual([["TECHNICAL", 1], ["SYSTEM_DESIGN", 2]]);
    expect(one.nextInterview.id).toBe(first.body.data.id);
    expect(one.contacts).toHaveLength(1);

    // Changing nothing about the stage doesn't add to the timeline.
    await api().patch(`/api/v1/jobs/applications/${id}`).set(u.auth).send({ stage: "INTERVIEWING" }).expect(200);
    expect((await api().get(`/api/v1/jobs/applications/${id}`).set(u.auth)).body.data.stageChanges).toHaveLength(3);

    const summary = (await api().get("/api/v1/jobs/summary").set(u.auth).expect(200)).body.data;
    expect(summary).toMatchObject({ open: 1, interviewsUpcoming: 1, nextInterview: { applicationId: id, company: "Anthropic" } });

    // The dashboard reads the same summary (D22).
    const dash = (await api().get("/api/v1/dashboard/summary").set(u.auth).expect(200)).body.data;
    expect(dash.today).toMatchObject({ jobsOpen: 1 });
    expect(dash.today.nextInterviewAt).toBe(soon);

    // Interview outcome, then the application closes.
    await api().patch(`/api/v1/jobs/interviews/${first.body.data.id}`).set(u.auth).send({ outcome: "PASSED" }).expect(200);
    await api().patch(`/api/v1/jobs/applications/${id}`).set(u.auth).send({ stage: "OFFER" }).expect(200);
    const open = (await api().get("/api/v1/jobs/applications?open=true").set(u.auth).expect(200)).body.data;
    expect(open.map((a: { id: string }) => a.id)).toEqual([id]);

    await api().delete(`/api/v1/jobs/applications/${id}`).set(u.auth).expect(200);
    expect(await prisma.jobInterview.count({ where: { applicationId: id } })).toBe(0);
  });

  it("starts the timeline at APPLIED with an applied date by default", async () => {
    const u = await user("Direct");
    const res = await api().post("/api/v1/jobs/applications").set(u.auth).send({ company: "Lab", role: "ML Engineer" }).expect(201);
    expect(res.body.data.stage).toBe("APPLIED");
    expect(res.body.data.appliedAt).not.toBeNull();
    expect(res.body.data.stageChanges).toHaveLength(1);
  });

  it("rejects bad input: unknown listing, non-http link, missing role, bad email", async () => {
    const u = await user("Validator");
    await api().post("/api/v1/jobs/applications").set(u.auth).send({ company: "X", role: "Y", listingKey: "made-up" }).expect(400);
    await api().post("/api/v1/jobs/applications").set(u.auth).send({ company: "X", role: "Y", url: "javascript:alert(1)" }).expect(400);
    await api().post("/api/v1/jobs/applications").set(u.auth).send({ company: "X" }).expect(400);
    const id = (await api().post("/api/v1/jobs/applications").set(u.auth).send({ company: "X", role: "Y" }).expect(201)).body.data.id;
    await api().post(`/api/v1/jobs/applications/${id}/contacts`).set(u.auth).send({ name: "A", email: "nope" }).expect(400);
  });

  it("keeps each user's pipeline private", async () => {
    const alice = await user("Alice");
    const bob = await user("Bob");
    const id = (await api().post("/api/v1/jobs/applications").set(alice.auth).send({ company: "Secret", role: "Role" }).expect(201)).body.data.id;
    const iv = (await api().post(`/api/v1/jobs/applications/${id}/interviews`).set(alice.auth).send({ scheduledAt: new Date().toISOString() }).expect(201)).body.data.id;
    await api().get(`/api/v1/jobs/applications/${id}`).set(bob.auth).expect(404);
    await api().patch(`/api/v1/jobs/applications/${id}`).set(bob.auth).send({ stage: "REJECTED" }).expect(404);
    await api().post(`/api/v1/jobs/applications/${id}/contacts`).set(bob.auth).send({ name: "Mallory" }).expect(404);
    await api().delete(`/api/v1/jobs/interviews/${iv}`).set(bob.auth).expect(404);
    expect((await api().get("/api/v1/jobs/applications").set(bob.auth).expect(200)).body.data).toEqual([]);
  });

  it("serves the feed, filtered by focus", async () => {
    const u = await user("Browser");
    const ai = (await api().get("/api/v1/jobs/listings?focus=ai").set(u.auth).expect(200)).body.data as { focus: string }[];
    expect(ai.length).toBeGreaterThan(0);
    expect(ai.every((l) => l.focus === "ai")).toBe(true);
    await api().get("/api/v1/jobs/listings").expect(401);
  });
});
