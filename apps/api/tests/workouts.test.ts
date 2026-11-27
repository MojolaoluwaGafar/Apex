// Workouts (D20): the exercise library, set checks, progression and personal
// records as pure functions, then HTTP integration against the test database (D9).
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser, isoDay } from "./helpers.js";
import { EXERCISES, ROUTINES, getExercise, homeFriendly } from "../src/modules/recovery/workouts.catalog.js";
import { checkSet, estimate1RM, exerciseProgress, summariseSession, type LoggedSet } from "../src/modules/recovery/workouts.calc.js";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const set = (weightKg: number | null, reps: number | null, extra: Partial<LoggedSet> = {}): LoggedSet => ({ weightKg, reps, durationSec: null, warmup: false, ...extra });
const hold = (durationSec: number): LoggedSet => ({ weightKg: null, reps: null, durationSec, warmup: false });

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

// ── Library ────────────────────────────────────────────────────────────

describe("exercise library", () => {
  it("has unique keys, and every routine uses real exercises with targets that fit them", () => {
    expect(new Set(EXERCISES.map((e) => e.key)).size).toBe(EXERCISES.length);
    expect(new Set(ROUTINES.map((r) => r.key)).size).toBe(ROUTINES.length);
    for (const routine of ROUTINES) {
      for (const item of routine.items) {
        const exercise = getExercise(item.exerciseKey);
        expect(exercise, `${routine.key} → ${item.exerciseKey}`).toBeDefined();
        // Timed exercises get seconds, everything else gets reps.
        expect(exercise!.measure === "time" ? item.seconds : item.reps, `${routine.key} → ${item.exerciseKey}`).toBeDefined();
      }
    }
  });

  it("home routines only use bodyweight moves, dumbbells or a kettlebell", () => {
    const home = ROUTINES.filter((r) => r.setting === "HOME");
    expect(home.length).toBeGreaterThan(0);
    for (const routine of home) {
      for (const item of routine.items) expect(homeFriendly(getExercise(item.exerciseKey)!), `${routine.key} → ${item.exerciseKey}`).toBe(true);
    }
    // At least one home routine stays fully bodyweight for people with no kit at all.
    expect(home.some((r) => r.items.every((i) => getExercise(i.exerciseKey)!.equipment.length === 0))).toBe(true);
  });

  it("treats dumbbells and kettlebells as home kit, but not benches, racks or barbells", () => {
    expect(homeFriendly(getExercise("push-up")!)).toBe(true);
    expect(homeFriendly(getExercise("goblet-squat")!)).toBe(true);
    expect(homeFriendly(getExercise("kettlebell-swing")!)).toBe(true);
    expect(homeFriendly(getExercise("incline-dumbbell-press")!)).toBe(false); // needs a bench
    expect(homeFriendly(getExercise("barbell-back-squat")!)).toBe(false);
    expect(homeFriendly(getExercise("pull-up")!)).toBe(false);
  });

  it("every exercise has instructions", () => {
    for (const e of EXERCISES) expect(e.instructions.length, e.key).toBeGreaterThan(0);
  });
});

// ── Pure maths ─────────────────────────────────────────────────────────

describe("workout maths", () => {
  it("checks each set against what the exercise measures", () => {
    const squat = getExercise("barbell-back-squat")!;
    const pushUp = getExercise("push-up")!;
    const plank = getExercise("plank")!;
    expect(checkSet(squat, { reps: 5, weightKg: 100 })).toBeNull();
    expect(checkSet(squat, { reps: 5 })).toMatch(/reps and a weight/);
    expect(checkSet(pushUp, { reps: 12 })).toBeNull();
    expect(checkSet(pushUp, { reps: 12, weightKg: 10 })).toBeNull(); // weighted vest
    expect(checkSet(pushUp, { durationSec: 30 })).toMatch(/needs reps/);
    expect(checkSet(plank, { durationSec: 45 })).toBeNull();
    expect(checkSet(plank, { durationSec: 45, reps: 1 })).toMatch(/timed hold/);
  });

  it("estimates a one-rep max with Epley, only for 1–12 reps", () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 5)).toBe(116.7);
    expect(estimate1RM(100, 15)).toBeNull();
    expect(estimate1RM(0, 5)).toBeNull();
    expect(estimate1RM(null, 5)).toBeNull();
  });

  it("summarises a session, leaving warm-ups out", () => {
    const summary = summariseSession([set(60, 5, { warmup: true }), set(100, 5), set(100, 6), set(90, 8)]);
    expect(summary).toMatchObject({
      workingSets: 3,
      topWeightKg: 100,
      topWeightReps: 6, // the better set at the top weight
      best1RMKg: 120,
      volumeKg: 100 * 5 + 100 * 6 + 90 * 8,
      totalReps: 19,
      bestReps: 8,
      bestDurationSec: null,
    });
  });

  it("tracks progression and records, crediting the first session to reach each", () => {
    const { history, records, prs } = exerciseProgress(
      [
        // Deliberately out of order: progress sorts by date.
        { workoutId: "w3", date: day("2026-11-10"), sets: [set(105, 3), set(100, 5)] },
        { workoutId: "w1", date: day("2026-11-01"), sets: [set(95, 5), set(95, 5)] },
        { workoutId: "w2", date: day("2026-11-05"), sets: [set(100, 5), set(100, 5)] },
        { workoutId: "w4", date: day("2026-11-14"), sets: [set(105, 3)] }, // only ties w3's heaviest
      ],
      "weight_reps",
    );
    expect(history.map((h) => h.workoutId)).toEqual(["w1", "w2", "w3", "w4"]);
    expect(history.map((h) => h.topWeightKg)).toEqual([95, 100, 105, 105]);

    const byKind = Object.fromEntries(records.map((r) => [r.kind, r]));
    expect(byKind.heaviest).toMatchObject({ value: 105, reps: 3, workoutId: "w3" });
    expect(byKind.best1RM).toMatchObject({ value: 116.7, weightKg: 100, reps: 5, workoutId: "w2" });
    expect(byKind.bestVolume).toMatchObject({ value: 1000, workoutId: "w2" });

    // The first session has nothing to beat; a tie isn't a new record.
    expect(prs.get("w1")).toBeUndefined();
    expect(prs.get("w2")).toEqual(["heaviest", "best1RM", "bestVolume"]);
    expect(prs.get("w3")).toEqual(["heaviest"]); // its 1RM only ties w2, its volume is lower
    expect(prs.get("w4")).toBeUndefined();
  });

  it("uses reps for bodyweight moves and time for holds", () => {
    const pushUps = exerciseProgress(
      [
        { workoutId: "a", date: day("2026-11-01"), sets: [set(null, 10), set(null, 8)] },
        { workoutId: "b", date: day("2026-11-03"), sets: [set(null, 12)] },
      ],
      "reps",
    );
    expect(pushUps.records.map((r) => [r.kind, r.value])).toEqual([["mostReps", 12]]);
    expect(pushUps.prs.get("b")).toEqual(["mostReps"]);

    const plank = exerciseProgress(
      [
        { workoutId: "a", date: day("2026-11-01"), sets: [hold(30), hold(45)] },
        { workoutId: "b", date: day("2026-11-03"), sets: [hold(40)] },
      ],
      "time",
    );
    expect(plank.records).toMatchObject([{ kind: "longestHold", value: 45, workoutId: "a" }]);
    expect(plank.prs.size).toBe(0);
  });

  it("only adds a weight record to bodyweight moves once added weight is used", () => {
    const pullUps = exerciseProgress(
      [
        { workoutId: "a", date: day("2026-11-01"), sets: [set(null, 8)] },
        { workoutId: "b", date: day("2026-11-03"), sets: [set(10, 5)] },
      ],
      "reps",
    );
    expect(pullUps.records.map((r) => r.kind)).toEqual(["mostReps", "heaviest"]);
  });
});

// ── HTTP ───────────────────────────────────────────────────────────────

const squatDay = (date: string, weightKg: number, extra: object = {}) => ({
  date,
  type: "STRENGTH",
  title: "Legs",
  durationMin: 45,
  setting: "GYM",
  exercises: [
    { exerciseKey: "barbell-back-squat", sets: [{ reps: 5, weightKg: 60, warmup: true }, { reps: 5, weightKg }, { reps: 5, weightKg }] },
    { exerciseKey: "plank", sets: [{ durationSec: 45 }] },
  ],
  ...extra,
});

describe("workouts API", () => {
  it("serves the library, with only home-friendly exercises for home", async () => {
    const alice = await user("Lib");
    const all = await api().get("/api/v1/recovery/library").set(alice.auth).expect(200);
    expect(all.body.data.exercises).toHaveLength(EXERCISES.length);
    const home = await api().get("/api/v1/recovery/library?setting=HOME").set(alice.auth).expect(200);
    expect(home.body.data.exercises.length).toBeGreaterThan(0);
    const homeKeys = home.body.data.exercises.map((e: { key: string }) => e.key);
    expect(homeKeys).toEqual(EXERCISES.filter(homeFriendly).map((e) => e.key));
    expect(homeKeys).toContain("goblet-squat");
    expect(homeKeys).not.toContain("barbell-bench-press");
    expect(home.body.data.routines.every((r: { setting: string }) => r.setting === "HOME")).toBe(true);
    await api().get("/api/v1/recovery/library").expect(401);
  });

  it("logs exercises with sets, shows records as they're beaten, and derives progress", async () => {
    const alice = await user("Lifter");
    const first = await api().post("/api/v1/recovery/workouts").set(alice.auth).send(squatDay(isoDay(-7), 80)).expect(201);
    expect(first.body.data.exercises).toHaveLength(2);
    expect(first.body.data.exercises[0]).toMatchObject({ exerciseKey: "barbell-back-squat", name: "Barbell back squat", position: 0, records: [] });
    expect(first.body.data.exercises[0].sets).toHaveLength(3);
    expect(first.body.data.exercises[0].summary).toMatchObject({ workingSets: 2, topWeightKg: 80, volumeKg: 800 });

    const second = await api().post("/api/v1/recovery/workouts").set(alice.auth).send(squatDay(isoDay(-2), 85)).expect(201);
    expect(second.body.data.exercises[0].records).toEqual(["heaviest", "best1RM", "bestVolume"]);
    expect(second.body.data.exercises[1].records).toEqual([]); // same plank time

    const detail = await api().get("/api/v1/recovery/exercises/barbell-back-squat").set(alice.auth).expect(200);
    expect(detail.body.data.exercise.name).toBe("Barbell back squat");
    expect(detail.body.data.history.map((h: { topWeightKg: number }) => h.topWeightKg)).toEqual([80, 85]);
    expect(detail.body.data.records.find((r: { kind: string }) => r.kind === "heaviest")).toMatchObject({ value: 85, reps: 5 });

    const logged = await api().get("/api/v1/recovery/exercises").set(alice.auth).expect(200);
    expect(logged.body.data.map((e: { exerciseKey: string }) => e.exerciseKey).sort()).toEqual(["barbell-back-squat", "plank"]);
    expect(logged.body.data.find((e: { exerciseKey: string }) => e.exerciseKey === "barbell-back-squat").sessions).toBe(2);

    // Editing the earlier workout's weight upwards moves the record to it.
    await api()
      .patch(`/api/v1/recovery/workouts/${first.body.data.id}`)
      .set(alice.auth)
      .send({ exercises: [{ exerciseKey: "barbell-back-squat", sets: [{ reps: 5, weightKg: 90 }] }] })
      .expect(200);
    const after = await api().get("/api/v1/recovery/exercises/barbell-back-squat").set(alice.auth).expect(200);
    expect(after.body.data.records.find((r: { kind: string }) => r.kind === "heaviest")).toMatchObject({ value: 90, workoutId: first.body.data.id });
    const list = await api().get("/api/v1/recovery/workouts").set(alice.auth).expect(200);
    expect(list.body.data[0].exercises[0].records).not.toContain("heaviest");
    // The PATCH replaced the first workout's exercises, so the plank went with it.
    expect(list.body.data[1].exercises).toHaveLength(1);
  });

  it("still accepts the old plain workout with no exercises", async () => {
    const alice = await user("Plain");
    const res = await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ date: isoDay(), type: "MOBILITY", title: "Stretch", durationMin: 20 })
      .expect(201);
    expect(res.body.data).toMatchObject({ setting: null, routineKey: null, exercises: [] });
  });

  it("rejects unknown exercises and sets that don't fit the exercise", async () => {
    const alice = await user("Bad");
    const bad = (exercises: object[]) =>
      api().post("/api/v1/recovery/workouts").set(alice.auth).send({ date: isoDay(), type: "STRENGTH", title: "x", durationMin: 10, exercises });
    expect((await bad([{ exerciseKey: "moon-press", sets: [{ reps: 5, weightKg: 10 }] }]).expect(400)).body.message).toMatch(/Unknown exercise/);
    expect((await bad([{ exerciseKey: "deadlift", sets: [{ reps: 5 }] }]).expect(400)).body.message).toMatch(/reps and a weight/);
    expect((await bad([{ exerciseKey: "plank", sets: [{ reps: 5 }] }]).expect(400)).body.message).toMatch(/time/);
    await bad([{ exerciseKey: "deadlift", sets: [] }]).expect(400);
  });

  it("keeps gym kit out of home workouts (dumbbells are fine), including when switching to home", async () => {
    const alice = await user("Home");
    const home = { date: isoDay(), type: "STRENGTH", title: "Living room", durationMin: 25, setting: "HOME" };
    const rejected = await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ ...home, exercises: [{ exerciseKey: "barbell-bench-press", sets: [{ reps: 5, weightKg: 60 }] }] })
      .expect(400);
    expect(rejected.body.message).toMatch(/needs gym equipment \(Barbell, bench, rack\)/i);

    // Dumbbells are home kit; a bench isn't.
    await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ ...home, exercises: [{ exerciseKey: "goblet-squat", sets: [{ reps: 10, weightKg: 16 }] }] })
      .expect(201);
    await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ ...home, exercises: [{ exerciseKey: "incline-dumbbell-press", sets: [{ reps: 10, weightKg: 16 }] }] })
      .expect(400);

    await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ ...home, exercises: [{ exerciseKey: "push-up", sets: [{ reps: 15 }] }, { exerciseKey: "plank", sets: [{ durationSec: 60 }] }] })
      .expect(201);

    // Started from a home routine, it's a home workout without saying so.
    const fromRoutine = await api()
      .post("/api/v1/recovery/workouts")
      .set(alice.auth)
      .send({ date: isoDay(), type: "STRENGTH", title: "Core", durationMin: 15, routineKey: "home-core", exercises: [{ exerciseKey: "plank", sets: [{ durationSec: 40 }] }] })
      .expect(201);
    expect(fromRoutine.body.data.setting).toBe("HOME");

    const gym = await api().post("/api/v1/recovery/workouts").set(alice.auth).send(squatDay(isoDay(), 70)).expect(201);
    await api().patch(`/api/v1/recovery/workouts/${gym.body.data.id}`).set(alice.auth).send({ setting: "HOME" }).expect(400);
    await api().post("/api/v1/recovery/workouts").set(alice.auth).send({ ...home, routineKey: "nope" }).expect(400);
  });

  it("keeps workouts private", async () => {
    const alice = await user("Owner");
    const bob = await user("Other");
    const w = await api().post("/api/v1/recovery/workouts").set(alice.auth).send(squatDay(isoDay(), 100)).expect(201);
    await api().get(`/api/v1/recovery/workouts/${w.body.data.id}`).set(bob.auth).expect(404);
    await api().patch(`/api/v1/recovery/workouts/${w.body.data.id}`).set(bob.auth).send({ title: "mine" }).expect(404);
    await api().delete(`/api/v1/recovery/workouts/${w.body.data.id}`).set(bob.auth).expect(404);
    expect((await api().get("/api/v1/recovery/exercises").set(bob.auth).expect(200)).body.data).toEqual([]);

    await api().delete(`/api/v1/recovery/workouts/${w.body.data.id}`).set(alice.auth).expect(200);
    expect(await prisma.workoutSet.count({ where: { workoutExercise: { workoutId: w.body.data.id } } })).toBe(0);
  });
});
