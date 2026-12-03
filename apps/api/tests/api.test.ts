import { afterAll, beforeAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, cleanupUsers, createUser, isoDay } from "./helpers.js";

type User = Awaited<ReturnType<typeof createUser>>;
let alice: User;
let bob: User;

beforeAll(async () => {
  await cleanupUsers();
  alice = await createUser("Alice");
  bob = await createUser("Bob");
});

afterAll(async () => {
  await cleanupUsers();
  await prisma.$disconnect();
});

describe("auth", () => {
  it("rejects requests without a token", async () => {
    await api().get("/api/v1/runs").expect(401);
  });

  it("validates registration input", async () => {
    const res = await api().post("/api/v1/auth/register").send({ email: "bad", password: "x" }).expect(400);
    expect(res.body.message).toBe("Validation failed");
  });

  it("returns the current user", async () => {
    const res = await api().get("/api/v1/auth/me").set(alice.auth).expect(200);
    expect(res.body.data.firstName).toBe("Alice");
  });
});

describe("tasks", () => {
  it("creates, completes and deletes a task", async () => {
    const created = await api().post("/api/v1/tasks").set(alice.auth).send({ title: "Stretch" }).expect(201);
    const id = created.body.data.id;
    await api().patch(`/api/v1/tasks/${id}`).set(alice.auth).send({ done: true }).expect(200);
    await api().delete(`/api/v1/tasks/${id}`).set(bob.auth).expect(404);
    await api().delete(`/api/v1/tasks/${id}`).set(alice.auth).expect(200);
  });
});

describe("running", () => {
  it("logs runs, keeps them private and computes stats", async () => {
    const run = await api()
      .post("/api/v1/runs")
      .set(alice.auth)
      .send({ date: isoDay(), distanceKm: 10, durationSec: 3000, effort: 6, shoe: "Pegasus" })
      .expect(201);

    await api().patch(`/api/v1/runs/${run.body.data.id}`).set(bob.auth).send({ notes: "hacked" }).expect(404);

    const bobRuns = await api().get("/api/v1/runs").set(bob.auth).expect(200);
    expect(bobRuns.body.data).toHaveLength(0);

    const stats = await api().get("/api/v1/runs/stats").set(alice.auth).expect(200);
    expect(stats.body.data.weekKm).toBe(10);
    expect(stats.body.data.records.fiveK).toBe(1500);
    expect(stats.body.data.records.tenK).toBe(3000);
  });

  it("stores a GPS route, omits it from the list and serves it privately", async () => {
    const runner = await createUser("Runner");
    const routePoints = [
      [51.5, -0.12, 0],
      [51.501, -0.121, 30],
      [51.502, -0.122, 60],
    ];
    const run = await api()
      .post("/api/v1/runs")
      .set(runner.auth)
      .send({ date: isoDay(), distanceKm: 0.25, durationSec: 60, routePoints })
      .expect(201);
    const id = run.body.data.id as string;

    const list = await api().get("/api/v1/runs").set(runner.auth).expect(200);
    const listed = list.body.data.find((r: { id: string }) => r.id === id);
    expect(listed.hasRoute).toBe(true);
    expect(listed.routePoints).toBeUndefined();

    const route = await api().get(`/api/v1/runs/${id}/route`).set(runner.auth).expect(200);
    expect(route.body.data.routePoints).toEqual(routePoints);

    await api().get(`/api/v1/runs/${id}/route`).set(bob.auth).expect(404);
  });

  it("rejects malformed routes", async () => {
    await api()
      .post("/api/v1/runs")
      .set(alice.auth)
      .send({ date: isoDay(), distanceKm: 1, durationSec: 300, routePoints: [[200, 0, 0]] })
      .expect(400);
  });

  it("rejects invalid runs", async () => {
    await api().post("/api/v1/runs").set(alice.auth).send({ date: isoDay(), distanceKm: -1, durationSec: 10 }).expect(400);
  });
});

describe("football", () => {
  it("logs sessions and club progress", async () => {
    await api()
      .post("/api/v1/football/sessions")
      .set(alice.auth)
      .send({ date: isoDay(), type: "MATCH", minutes: 90, goals: 1, assists: 1, rating: 7.5, position: "CM" })
      .expect(201);
    const stats = await api().get("/api/v1/football/sessions/stats").set(alice.auth).expect(200);
    expect(stats.body.data.matches).toBe(1);
    expect(stats.body.data.contributionsPer90).toBe(2);

    await api()
      .post("/api/v1/football/progress")
      .set(alice.auth)
      .send({ club: "City FC", stage: "TRIAL", date: isoDay() })
      .expect(201);
    const progress = await api().get("/api/v1/football/progress").set(alice.auth).expect(200);
    expect(progress.body.data[0].club).toBe("City FC");
  });
});

describe("recovery", () => {
  it("upserts one wellness log per day", async () => {
    await api().post("/api/v1/recovery/wellness").set(alice.auth).send({ date: isoDay(), sleepHours: 6 }).expect(200);
    await api().post("/api/v1/recovery/wellness").set(alice.auth).send({ date: isoDay(), mood: 4 }).expect(200);
    const logs = await api().get("/api/v1/recovery/wellness").set(alice.auth).expect(200);
    expect(logs.body.data).toHaveLength(1);
    expect(logs.body.data[0]).toMatchObject({ sleepHours: 6, mood: 4 });
  });

  it("keeps calories out of the wellness log; the Nutrition area tracks them (D24)", async () => {
    const user = await createUser("Eater");
    const day = await api().post("/api/v1/recovery/wellness").set(user.auth).send({ date: isoDay(), sleepHours: 7, calories: 2400 }).expect(200);
    expect(day.body.data.sleepHours).toBe(7);
    expect(day.body.data).not.toHaveProperty("calories");

    const area = (
      await api().post("/api/v1/areas").set(user.auth).send({ templateKey: "nutrition", name: "Nutrition", icon: "leaf", color: "#65a30d" }).expect(201)
    ).body.data;
    const metrics = area.metrics.map((m: { name: string; unit: string | null }) => [m.name, m.unit]);
    expect(metrics.at(-1)).toEqual(["Calories", "kcal"]);
    const calories = area.metrics.at(-1);
    for (const value of [800, 1200]) {
      await api().post("/api/v1/entries").set(user.auth).send({ metricId: calories.id, date: isoDay(), value }).expect(201);
    }
    const stats = await api().get(`/api/v1/areas/${area.id}/stats`).set(user.auth).expect(200);
    expect(stats.body.data.metrics.find((m: { metricId: string }) => m.metricId === calories.id).today).toBe(2000);
  });

  it("logs workouts", async () => {
    await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ date: isoDay(), type: "STRENGTH", title: "Legs", durationMin: 45 })
      .expect(201);
  });
});

describe("coding", () => {
  it("logs sessions and sums the week", async () => {
    await api()
      .post("/api/v1/coding")
      .set(alice.auth)
      .send({ date: isoDay(), hours: 2.5, project: "Apex", commits: 4, bugsFixed: 1 })
      .expect(201);
    const stats = await api().get("/api/v1/coding/stats").set(alice.auth).expect(200);
    expect(stats.body.data.weekHours).toBe(2.5);
    expect(stats.body.data.topProjects[0]).toEqual({ project: "Apex", hours: 2.5 });
  });
});

describe("habits and goals", () => {
  it("toggles check-ins and computes streaks", async () => {
    const habit = await api().post("/api/v1/habits").set(alice.auth).send({ name: "Quran" }).expect(201);
    const id = habit.body.data.id;

    await api().post(`/api/v1/habits/${id}/toggle`).set(alice.auth).send({ date: isoDay(-1) }).expect(200);
    await api().post(`/api/v1/habits/${id}/toggle`).set(alice.auth).send({}).expect(200);
    await api().post(`/api/v1/habits/${id}/toggle`).set(bob.auth).send({}).expect(404);

    let list = await api().get("/api/v1/habits").set(alice.auth).expect(200);
    expect(list.body.data[0]).toMatchObject({ name: "Quran", streak: 2 });

    // Toggling again removes today's check-in.
    await api().post(`/api/v1/habits/${id}/toggle`).set(alice.auth).send({}).expect(200);
    list = await api().get("/api/v1/habits").set(alice.auth).expect(200);
    expect(list.body.data[0].streak).toBe(1);
  });

  it("scopes goals to the current week", async () => {
    const goal = await api().post("/api/v1/goals").set(alice.auth).send({ title: "Run 25 km" }).expect(201);
    await api().patch(`/api/v1/goals/${goal.body.data.id}`).set(alice.auth).send({ done: true }).expect(200);
    const goals = await api().get("/api/v1/goals").set(alice.auth).expect(200);
    expect(goals.body.data).toHaveLength(1);
    const lastYear = await api().get("/api/v1/goals?week=2025-01-06").set(alice.auth).expect(200);
    expect(lastYear.body.data).toHaveLength(0);
  });
});

describe("dashboard, analytics and coach", () => {
  it("summarises today and the week from real data", async () => {
    const res = await api().get("/api/v1/dashboard/summary").set(alice.auth).expect(200);
    expect(res.body.data.weeklyProgress).toMatchObject({ runningKm: 10, footballSessions: 1, codingHours: 2.5 });
    expect(res.body.data.today.sleepHours).toBe(6);
    expect(res.body.data.streaks).toEqual([{ name: "Quran", days: 1 }]);
    expect(Array.isArray(res.body.data.topRecommendations)).toBe(true);
  });

  it("returns weekly analytics", async () => {
    const res = await api().get("/api/v1/analytics/overview?weeks=4").set(alice.auth).expect(200);
    expect(res.body.data.weeks).toHaveLength(4);
    expect(res.body.data.weeks.at(-1).runKm).toBe(10);
    expect(res.body.data.correlations.length).toBeGreaterThan(0);
  });

  it("gives rule-based recommendations, and Claude advice only when configured", async () => {
    const recs = await api().get("/api/v1/coach/recommendations").set(alice.auth).expect(200);
    expect(recs.body.data.claudeAvailable).toBe(false);
    expect(recs.body.data.recommendations.map((r: { id: string }) => r.id)).toContain("low-sleep");

    const empty = await api().get("/api/v1/coach/recommendations").set(bob.auth).expect(200);
    expect(empty.body.data.recommendations[0].id).toBe("get-started");

    await api().post("/api/v1/coach/advice").set(alice.auth).expect(503);
  });
});

describe("areas", () => {
  it("creates built-in areas once and lets them be hidden but not edited", async () => {
    const user = await createUser("Areas");
    const first = await api().get("/api/v1/areas").set(user.auth).expect(200);
    const again = await api().get("/api/v1/areas").set(user.auth).expect(200);
    expect(first.body.data.map((a: { builtinKey: string }) => a.builtinKey)).toEqual(["running", "football", "recovery", "coding", "habits", "finance", "health", "jobs"]);
    expect(again.body.data).toHaveLength(8);

    const football = first.body.data[1];
    await api().patch(`/api/v1/areas/${football.id}`).set(user.auth).send({ name: "Soccer" }).expect(400);

    // Six matches with falling ratings trigger a football recommendation…
    const ratings = [8, 8, 8, 5, 5, 5];
    for (const [i, rating] of ratings.entries()) {
      await api()
        .post("/api/v1/football/sessions")
        .set(user.auth)
        .send({ date: isoDay(i - ratings.length), type: "MATCH", minutes: 90, rating })
        .expect(201);
    }
    const pillars = async () =>
      (await api().get("/api/v1/coach/recommendations").set(user.auth).expect(200)).body.data.recommendations.map((r: { pillar: string }) => r.pillar);
    expect(await pillars()).toContain("football");

    // …which disappears once Football is hidden (D14).
    await api().patch(`/api/v1/areas/${football.id}`).set(user.auth).send({ hidden: true }).expect(200);
    expect(await pillars()).not.toContain("football");
  });

  it("creates an area from a template, logs several entries a day and adds them up", async () => {
    const user = await createUser("Learner");
    const created = await api()
      .post("/api/v1/areas")
      .set(user.auth)
      .send({ templateKey: "language", name: "Spanish", icon: "globe", color: "#0d9488", purpose: "Talk to my in-laws" })
      .expect(201);
    const area = created.body.data;
    expect(area.kind).toBe("CUSTOM");
    expect(area.metrics.map((m: { name: string }) => m.name)).toEqual(["Practice", "New words", "Spoke with someone"]);
    const practice = area.metrics[0];
    expect(practice.combine).toBe("SUM");

    for (const value of [20, 15, 10]) {
      await api().post("/api/v1/entries").set(user.auth).send({ metricId: practice.id, date: isoDay(), value }).expect(201);
    }
    const stats = await api().get(`/api/v1/areas/${area.id}/stats`).set(user.auth).expect(200);
    const p = stats.body.data.metrics.find((m: { metricId: string }) => m.metricId === practice.id);
    expect(p.today).toBe(45);
    expect(p.targetProgress).toMatchObject({ target: 20, period: "DAY", met: true });
    expect(p.weeks).toHaveLength(12);

    const summary = await api().get("/api/v1/areas/summary").set(user.auth).expect(200);
    expect(summary.body.data[0]).toMatchObject({ name: "Spanish", metric: { name: "Practice", today: 45 } });

    const list = await api().get(`/api/v1/entries?areaId=${area.id}`).set(user.auth).expect(200);
    expect(list.body.data).toHaveLength(3);
  });

  it("validates values by metric type and manages metrics", async () => {
    const user = await createUser("Metrics");
    const { body } = await api()
      .post("/api/v1/areas")
      .set(user.auth)
      .send({
        name: "Mind",
        icon: "brain",
        color: "#db2777",
        metrics: [
          { name: "Calm", type: "RATING" },
          { name: "Meditated", type: "BOOLEAN" },
        ],
      })
      .expect(201);
    const [calm, meditated] = body.data.metrics;
    expect(calm.combine).toBe("AVERAGE");
    expect(meditated.combine).toBe("ANY");

    await api().post("/api/v1/entries").set(user.auth).send({ metricId: calm.id, date: isoDay(), value: 11 }).expect(400);
    await api().post("/api/v1/entries").set(user.auth).send({ metricId: meditated.id, date: isoDay(), value: 2 }).expect(400);
    await api().post("/api/v1/entries").set(user.auth).send({ metricId: calm.id, date: isoDay(), value: 7 }).expect(201);

    // Target needs both a value and a period.
    await api().post(`/api/v1/areas/${body.data.id}/metrics`).set(user.auth).send({ name: "Minutes", type: "DURATION", targetValue: 10 }).expect(400);
    const minutes = await api()
      .post(`/api/v1/areas/${body.data.id}/metrics`)
      .set(user.auth)
      .send({ name: "Minutes", type: "DURATION", unit: "min", targetValue: 10, targetPeriod: "DAY" })
      .expect(201);
    await api().patch(`/api/v1/areas/${body.data.id}/metrics/${minutes.body.data.id}`).set(user.auth).send({ targetValue: null }).expect(400);
    await api().patch(`/api/v1/areas/${body.data.id}/metrics/${minutes.body.data.id}`).set(user.auth).send({ targetValue: null, targetPeriod: null }).expect(200);

    // Archiving a metric hides it but keeps its entries; archived metrics can't be logged to.
    await api().delete(`/api/v1/areas/${body.data.id}/metrics/${calm.id}`).set(user.auth).expect(200);
    await api().post("/api/v1/entries").set(user.auth).send({ metricId: calm.id, date: isoDay(), value: 5 }).expect(400);
    const entries = await api().get(`/api/v1/entries?metricId=${calm.id}`).set(user.auth).expect(200);
    expect(entries.body.data).toHaveLength(1);

    // Archive the area: gone from the list, still kept.
    await api().post(`/api/v1/areas/${body.data.id}/archive`).set(user.auth).expect(200);
    const active = await api().get("/api/v1/areas").set(user.auth).expect(200);
    expect(active.body.data.some((a: { id: string }) => a.id === body.data.id)).toBe(false);
    const all = await api().get("/api/v1/areas?archived=true").set(user.auth).expect(200);
    expect(all.body.data.some((a: { id: string }) => a.id === body.data.id)).toBe(true);
  });

  it("keeps areas, metrics and entries private", async () => {
    const owner = await createUser("Owner");
    const intruder = await createUser("Intruder");
    const { body } = await api()
      .post("/api/v1/areas")
      .set(owner.auth)
      .send({ name: "Guitar", icon: "music", color: "#9333ea", metrics: [{ name: "Practice", type: "DURATION" }] })
      .expect(201);
    const areaId = body.data.id;
    const metricId = body.data.metrics[0].id;
    const entry = await api().post("/api/v1/entries").set(owner.auth).send({ metricId, date: isoDay(), value: 30 }).expect(201);

    await api().get(`/api/v1/areas/${areaId}/stats`).set(intruder.auth).expect(404);
    await api().patch(`/api/v1/areas/${areaId}`).set(intruder.auth).send({ name: "Mine" }).expect(404);
    await api().post(`/api/v1/areas/${areaId}/archive`).set(intruder.auth).expect(404);
    await api().post(`/api/v1/areas/${areaId}/metrics`).set(intruder.auth).send({ name: "X", type: "COUNT" }).expect(404);
    await api().post("/api/v1/entries").set(intruder.auth).send({ metricId, date: isoDay(), value: 1 }).expect(404);
    await api().get(`/api/v1/entries?areaId=${areaId}`).set(intruder.auth).expect(404);
    await api().patch(`/api/v1/entries/${entry.body.data.id}`).set(intruder.auth).send({ value: 1 }).expect(404);
    await api().delete(`/api/v1/entries/${entry.body.data.id}`).set(intruder.auth).expect(404);
    await api().post("/api/v1/areas/reorder").set(intruder.auth).send({ ids: [areaId] }).expect(404);

    const theirs = await api().get(`/api/v1/entries?metricId=${metricId}`).set(intruder.auth).expect(200);
    expect(theirs.body.data).toHaveLength(0);
  });

  it("reorders areas", async () => {
    const user = await createUser("Order");
    const list = await api().get("/api/v1/areas").set(user.auth).expect(200);
    const ids = list.body.data.map((a: { id: string }) => a.id).reverse();
    const res = await api().post("/api/v1/areas/reorder").set(user.auth).send({ ids }).expect(200);
    expect(res.body.data.map((a: { id: string }) => a.id)).toEqual(ids);
  });
});

describe("areas, phase 2: change and improve", () => {
  const makeArea = async (auth: Record<string, string>, name = "Spanish") =>
    (
      await api()
        .post("/api/v1/areas")
        .set(auth)
        .send({ name, icon: "globe", color: "#0d9488", metrics: [{ name: "Practice", type: "DURATION", targetValue: 150, targetPeriod: "WEEK" }] })
        .expect(201)
    ).body.data;

  it("the coach flags a missed weekly target in a custom area", async () => {
    const user = await createUser("Coached");
    const area = await makeArea(user.auth);
    // Back-logged into last week: 20 of 150 minutes.
    await api().post("/api/v1/entries").set(user.auth).send({ metricId: area.metrics[0].id, date: isoDay(-7), value: 20 }).expect(201);

    const recs = (await api().get("/api/v1/coach/recommendations").set(user.auth).expect(200)).body.data.recommendations;
    const missed = recs.find((r: { id: string }) => r.id === `area-target-missed-${area.metrics[0].id}`);
    expect(missed).toMatchObject({ pillar: "area", areaId: area.id, areaName: "Spanish", color: "#0d9488", severity: "warning" });

    // Archived areas drop out of the coach.
    await api().post(`/api/v1/areas/${area.id}/archive`).set(user.auth).expect(200);
    const after = (await api().get("/api/v1/coach/recommendations").set(user.auth).expect(200)).body.data.recommendations;
    expect(after.some((r: { areaId?: string }) => r.areaId === area.id)).toBe(false);
  });

  it("links goals and habits to an area, filters by it, and unlinks", async () => {
    const user = await createUser("Linker");
    const area = await makeArea(user.auth);

    const habit = (await api().post("/api/v1/habits").set(user.auth).send({ name: "Duolingo", areaId: area.id }).expect(201)).body.data;
    await api().post("/api/v1/habits").set(user.auth).send({ name: "Stretch" }).expect(201);
    const goal = (await api().post("/api/v1/goals").set(user.auth).send({ title: "Order dinner in Spanish", areaId: area.id }).expect(201)).body.data;
    await api().post("/api/v1/goals").set(user.auth).send({ title: "Clean the flat" }).expect(201);
    expect(habit.areaId).toBe(area.id);
    expect(goal.areaId).toBe(area.id);

    const habits = (await api().get(`/api/v1/habits?areaId=${area.id}`).set(user.auth).expect(200)).body.data;
    expect(habits.map((h: { name: string }) => h.name)).toEqual(["Duolingo"]);
    expect(habits[0]).toHaveProperty("streak");
    const goals = (await api().get(`/api/v1/goals?areaId=${area.id}`).set(user.auth).expect(200)).body.data;
    expect(goals.map((g: { title: string }) => g.title)).toEqual(["Order dinner in Spanish"]);
    expect((await api().get("/api/v1/goals").set(user.auth).expect(200)).body.data).toHaveLength(2);

    await api().patch(`/api/v1/goals/${goal.id}`).set(user.auth).send({ areaId: null }).expect(200);
    expect((await api().get(`/api/v1/goals?areaId=${area.id}`).set(user.auth).expect(200)).body.data).toEqual([]);
  });

  it("refuses links to another user's area or an archived one", async () => {
    const owner = await createUser("Owner");
    const other = await createUser("Other");
    const area = await makeArea(owner.auth);

    await api().post("/api/v1/habits").set(other.auth).send({ name: "Sneaky", areaId: area.id }).expect(404);
    await api().post("/api/v1/goals").set(other.auth).send({ title: "Sneaky", areaId: area.id }).expect(404);
    const mine = (await api().post("/api/v1/habits").set(other.auth).send({ name: "Mine" }).expect(201)).body.data;
    await api().patch(`/api/v1/habits/${mine.id}`).set(other.auth).send({ areaId: area.id }).expect(404);
    // Filtering by someone else's area shows nothing of theirs.
    await api().post("/api/v1/habits").set(owner.auth).send({ name: "Theirs", areaId: area.id }).expect(201);
    expect((await api().get(`/api/v1/habits?areaId=${area.id}`).set(other.auth).expect(200)).body.data).toEqual([]);

    await api().post(`/api/v1/areas/${area.id}/archive`).set(owner.auth).expect(200);
    await api().post("/api/v1/habits").set(owner.auth).send({ name: "Late", areaId: area.id }).expect(404);
  });
});
