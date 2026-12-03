// Notifications (D26): the reminder rules as pure functions, then the endpoint
// against the test database (D9).
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser } from "./helpers.js";
import { DEFAULT_PREFS, buildInbox, buildSchedule, doseTimes, parseLocal, readPrefs, type Facts } from "../src/modules/notifications/notifications.rules.js";

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.task.deleteMany({ where: { userId: { in: created } } }); // tasks don't cascade
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const NOW = new Date("2026-12-04T09:00:00.000Z");
const MORNING = { date: "2026-12-04", time: "10:00" };
const EVENING = { date: "2026-12-04", time: "21:00" };
const none = new Set<string>();
const empty: Facts = { tasks: [], meds: [], habits: { total: 0, doneToday: 0 }, interviews: [], appointments: [], budgets: [], followUps: [], savings: [] };
const d = (s: string) => new Date(s);
const med = { id: "m1", name: "Vitamin D", timesPerDay: 2, startDate: d("2026-11-01"), endDate: null, archivedAt: null, takenToday: 1 };

describe("prefs", () => {
  it("fills gaps with defaults and ignores junk", () => {
    expect(readPrefs({})).toEqual(DEFAULT_PREFS);
    expect(readPrefs({ habitTime: "21:30", kinds: { budgets: false } })).toMatchObject({ habitTime: "21:30", taskTime: "09:00", kinds: { budgets: false, meds: true } });
    expect(readPrefs({ habitTime: "9pm" })).toEqual(DEFAULT_PREFS);
  });

  it("spreads doses between the first and last time", () => {
    expect(doseTimes(1, "08:00", "20:00")).toEqual(["08:00"]);
    expect(doseTimes(2, "08:00", "20:00")).toEqual(["08:00", "20:00"]);
    expect(doseTimes(3, "08:00", "20:00")).toEqual(["08:00", "14:00", "20:00"]);
    expect(doseTimes(0, "08:00", "20:00")).toEqual([]);
  });

  it("reads the client's local clock, or falls back to UTC", () => {
    expect(parseLocal("2026-12-04T21:05", NOW)).toEqual({ date: "2026-12-04", time: "21:05" });
    expect(parseLocal("nonsense", NOW)).toEqual({ date: "2026-12-04", time: "09:00" });
  });
});

describe("inbox", () => {
  it("collects what needs attention from every pillar", () => {
    const facts: Facts = {
      tasks: [
        { id: "t1", title: "Pay rent", dueDate: d("2026-12-04") },
        { id: "t2", title: "Old one", dueDate: d("2026-12-01") },
        { id: "t3", title: "Later", dueDate: d("2026-12-09") },
      ],
      meds: [med],
      habits: { total: 3, doneToday: 1 },
      interviews: [{ id: "i1", company: "Paystack", scheduledAt: d("2026-12-04T15:00:00Z") }, { id: "i2", company: "Far", scheduledAt: d("2026-12-08T15:00:00Z") }],
      appointments: [{ id: "a1", title: "Dentist", startsAt: d("2026-12-05T08:00:00Z") }],
      budgets: [{ id: "b1", name: "Food", ratio: 0.93 }, { id: "b2", name: "Fun", ratio: 0.4 }, { id: "b3", name: "Rent", ratio: 1.2 }],
      followUps: [{ id: "j1", company: "Acme", role: "Engineer", since: d("2026-11-20") }],
      savings: [{ id: "g1", name: "Trip", amount: "₦2,000", dates: ["2026-12-03", "2026-12-04", "2026-12-05"] }],
    };
    const inbox = buildInbox(facts, DEFAULT_PREFS, EVENING, NOW, none);
    expect(inbox.map((r) => r.key)).toEqual([
      "med:m1:2026-12-04",
      "interview:i1",
      "appt:a1",
      "task:t1",
      "task:t2",
      "habits:2026-12-04",
      "budget:b1:2026-12:90",
      "budget:b3:2026-12:over",
      "save:g1:2026-12-03",
      "followup:j1:2026-11-20",
    ]);
    expect(inbox.find((r) => r.kind === "savings")!.body).toMatch(/2 waiting/);
    expect(inbox.find((r) => r.key === "task:t2")!.body).toBe("Overdue since 2026-12-01");
    expect(inbox.find((r) => r.kind === "meds")!.body).toBe("1 dose left today");
    expect(inbox.find((r) => r.kind === "interviews")!.startsAt).toBe("2026-12-04T15:00:00.000Z");
  });

  it("waits until the evening nudge time for habits, and respects dismissals and switched-off kinds", () => {
    const facts = { ...empty, habits: { total: 2, doneToday: 0 }, budgets: [{ id: "b1", name: "Food", ratio: 0.95 }] };
    expect(buildInbox(facts, DEFAULT_PREFS, MORNING, NOW, none).map((r) => r.kind)).toEqual(["budgets"]);
    expect(buildInbox(facts, DEFAULT_PREFS, EVENING, NOW, new Set(["budget:b1:2026-12:90"])).map((r) => r.kind)).toEqual(["habits"]);
    const off = readPrefs({ kinds: { habits: false, budgets: false } });
    expect(buildInbox(facts, off, EVENING, NOW, none)).toEqual([]);
  });
});

describe("schedule", () => {
  it("places time-of-day reminders on the device's clock and skips what's past or done", () => {
    const s = buildSchedule({ ...empty, meds: [med], tasks: [{ id: "t1", title: "Pay rent", dueDate: d("2026-12-05") }] }, DEFAULT_PREFS, MORNING, NOW, none, 2);
    expect(s.map((r) => [r.key, r.when])).toEqual([
      // Today: one dose already taken covers the 08:00 slot.
      ["med:m1:2026-12-04:1", { date: "2026-12-04", time: "20:00" }],
      ["med:m1:2026-12-05:0", { date: "2026-12-05", time: "08:00" }],
      ["med:m1:2026-12-05:1", { date: "2026-12-05", time: "20:00" }],
      ["task:t1", { date: "2026-12-05", time: "09:00" }],
    ]);
  });

  it("nudges habits each evening, but not today once they're all done", () => {
    const keys = (done: number) => buildSchedule({ ...empty, habits: { total: 2, doneToday: done } }, DEFAULT_PREFS, MORNING, NOW, none, 3).map((r) => r.key);
    expect(keys(1)).toEqual(["habits:2026-12-04", "habits:2026-12-05", "habits:2026-12-06"]);
    expect(keys(2)).toEqual(["habits:2026-12-05", "habits:2026-12-06"]);
    const titles = buildSchedule({ ...empty, habits: { total: 2, doneToday: 1 } }, DEFAULT_PREFS, MORNING, NOW, none, 2).map((r) => r.title);
    expect(titles).toEqual(["1 habit left today", "Habits check-in"]);
  });

  it("reminds before interviews and appointments at a real moment", () => {
    const s = buildSchedule({ ...empty, interviews: [{ id: "i1", company: "Paystack", scheduledAt: d("2026-12-04T15:00:00Z") }] }, readPrefs({ leadMinutes: 30 }), MORNING, NOW, none);
    expect(s).toEqual([expect.objectContaining({ key: "interview:i1", when: { at: "2026-12-04T14:30:00.000Z" }, body: "Starts in 30 min" })]);
  });
});

describe("/notifications", () => {
  it("lists due items, dismisses them, and saves prefs", async () => {
    const u = await user("Reminded");
    const today = new Date().toISOString().slice(0, 10);
    const local = `${today}T22:00`;
    await api().post("/api/v1/tasks").set(u.auth).send({ title: "Renew passport", dueDate: today }).expect(201);
    await api().post("/api/v1/habits").set(u.auth).send({ name: "Read" }).expect(201);

    const first = (await api().get(`/api/v1/notifications?local=${local}`).set(u.auth).expect(200)).body.data;
    expect(first.inbox.map((r: { kind: string }) => r.kind).sort()).toEqual(["habits", "tasks"]);
    expect(first.prefs.habitTime).toBe("20:00");

    const taskKey = first.inbox.find((r: { kind: string }) => r.kind === "tasks").key;
    await api().post("/api/v1/notifications/dismiss").set(u.auth).send({ keys: [taskKey] }).expect(200);
    await api().post("/api/v1/notifications/dismiss").set(u.auth).send({ keys: [taskKey] }).expect(200); // idempotent
    const prefs = (await api().patch("/api/v1/notifications/prefs").set(u.auth).send({ habitTime: "23:00", kinds: { budgets: false } }).expect(200)).body.data;
    expect(prefs).toMatchObject({ habitTime: "23:00", kinds: { budgets: false, tasks: true } });

    const after = (await api().get(`/api/v1/notifications?local=${local}`).set(u.auth).expect(200)).body.data;
    // Task dismissed; habits now wait until 23:00.
    expect(after.inbox).toEqual([]);
    expect(after.schedule.some((r: { key: string }) => r.key === `habits:${today}`)).toBe(true);
  });

  it("validates prefs and dismissals", async () => {
    const u = await user("Strict");
    await api().patch("/api/v1/notifications/prefs").set(u.auth).send({ habitTime: "8pm" }).expect(400);
    await api().patch("/api/v1/notifications/prefs").set(u.auth).send({ volume: 11 }).expect(400);
    await api().post("/api/v1/notifications/dismiss").set(u.auth).send({ keys: [] }).expect(400);
    await api().get("/api/v1/notifications").expect(401);
  });
});
