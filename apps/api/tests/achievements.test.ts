// Achievements (D25): the rules as pure functions, then the endpoint against
// the test database (D9), including accepting a challenge as a weekly goal.
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser, isoDay } from "./helpers.js";
import { BADGES, badgeFor, computeAchievements, levelFor, suggestChallenges, type Facts, type LastWeek } from "../src/modules/achievements/achievements.rules.js";

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const TODAY = new Date("2026-12-04T12:00:00.000Z");
const noFacts: Facts = {
  activeDates: [],
  habitBestStreak: 0,
  runKm: 0,
  workouts: 0,
  footballSessions: 0,
  codingHours: 0,
  wellnessDays: 0,
  areaDays: 0,
  goalsDone: 0,
  perfectWeeks: 0,
  applications: 0,
};
const def = (key: string) => BADGES.find((b) => b.key === key)!;
const ALL = new Set(["running", "football", "recovery", "coding", "habits", "jobs", "areas"]);

describe("badges", () => {
  it("climbs bronze, silver, gold with progress towards the next tier", () => {
    expect(badgeFor(def("distance"), 0)).toMatchObject({ tier: 0, tierName: "", next: 50, progress: 0, points: 0 });
    expect(badgeFor(def("distance"), 150)).toMatchObject({ tier: 1, tierName: "Bronze", next: 250, progress: 0.5, points: 10 });
    expect(badgeFor(def("distance"), 1200)).toMatchObject({ tier: 3, tierName: "Gold", next: null, progress: 1, points: 85 });
  });

  it("measures the show-up streak across every pillar", () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((d) => new Date(`2026-11-0${d}T00:00:00.000Z`));
    const { badges } = computeAchievements({ ...noFacts, activeDates: [...days, days[0]!] }, ALL, TODAY);
    expect(badges.find((b) => b.key === "show-up")).toMatchObject({ value: 7, tier: 1 });
  });

  it("hides badges for hidden pillars unless already earned", () => {
    const keys = (facts: Facts) => computeAchievements(facts, new Set(["running"]), TODAY).badges.map((b) => b.key);
    expect(keys(noFacts)).toEqual(["show-up", "distance"]);
    expect(keys({ ...noFacts, codingHours: 30 })).toContain("coding");
  });

  it("earns points from tiers and finished goals only, not raw volume", () => {
    const a = computeAchievements({ ...noFacts, runKm: 60, goalsDone: 3 }, ALL, TODAY);
    expect(a).toMatchObject({ badgePoints: 10, goalPoints: 15, points: 25 });
    // 49 km more still isn't a new tier, so no more points.
    expect(computeAchievements({ ...noFacts, runKm: 109, goalsDone: 3 }, ALL, TODAY).points).toBe(25);
  });

  it("levels up on a widening curve", () => {
    expect(levelFor(0)).toMatchObject({ level: 1, from: 0, to: 25 });
    expect(levelFor(25)).toMatchObject({ level: 2, from: 25, to: 100 });
    expect(levelFor(99).level).toBe(2);
    expect(levelFor(400).level).toBe(5);
  });
});

describe("weekly challenges", () => {
  const quiet: LastWeek = { runKm: 0, codingHours: 0, workouts: 0, activeDays: 0, habits: [] };

  it("stretches last week by about 10%, at least one more unit", () => {
    const c = suggestChallenges({ ...quiet, runKm: 10.4, codingHours: 2, workouts: 2, activeDays: 7 }, ALL, 5);
    expect(c.map((x) => x.title)).toEqual(["Run 12 km this week", "Do 3 workouts this week", "Code 3 hours this week"]);
    expect(c[0]!.reason).toBe("Last week: 10.4 km");
  });

  it("nudges the habit furthest behind its weekly target", () => {
    const c = suggestChallenges(
      { ...quiet, activeDays: 7, habits: [{ name: "Read", targetPerWeek: 7, checkIns: 6 }, { name: "Meditate", targetPerWeek: 5, checkIns: 1 }] },
      ALL,
    );
    expect(c).toEqual([{ key: "habit", pillar: "habits", title: "Check in “Meditate” 2 days this week", reason: "Last week: 1 of 5" }]);
  });

  it("falls back to showing up for someone just starting, and skips hidden pillars", () => {
    expect(suggestChallenges({ ...quiet, runKm: 8 }, new Set<string>()).map((c) => c.title)).toEqual(["Log something on 3 days this week"]);
  });
});

describe("GET /achievements", () => {
  it("derives badges from logged data and offers challenges that become weekly goals", async () => {
    const u = await user("Achiever");
    const weekAgo = isoDay(-7);
    await api().post("/api/v1/runs").set(u.auth).send({ date: weekAgo, distanceKm: 55, durationSec: 20000 }).expect(201);
    await api().post("/api/v1/goals").set(u.auth).send({ title: "Stretch daily" }).expect(201);
    const goal = (await api().get("/api/v1/goals").set(u.auth).expect(200)).body.data[0];
    await api().patch(`/api/v1/goals/${goal.id}`).set(u.auth).send({ done: true }).expect(200);

    const res = await api().get("/api/v1/achievements").set(u.auth).expect(200);
    const data = res.body.data;
    expect(data.badges.find((b: { key: string }) => b.key === "distance")).toMatchObject({ tier: 1, value: 55 });
    expect(data).toMatchObject({ badgePoints: 10, goalPoints: 5, points: 15, level: { level: 1 } });

    // The run was last week only if the week boundary allows it; either way a challenge is offered.
    expect(data.challenges.length).toBeGreaterThan(0);
    const first = data.challenges[0];
    expect(first.accepted).toBe(false);
    await api().post("/api/v1/goals").set(u.auth).send({ title: first.title }).expect(201);
    const again = (await api().get("/api/v1/achievements").set(u.auth).expect(200)).body.data;
    expect(again.challenges.find((c: { key: string }) => c.key === first.key).accepted).toBe(true);
  });

  it("needs a token", async () => {
    await api().get("/api/v1/achievements").expect(401);
  });
});
