// Locked savings and auto-save (PiggyVest-style, on a tracker): the pure
// schedule and lock rules, then the Finance endpoints against the test DB.
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser, isoDay } from "./helpers.js";
import { dueOccurrences, isLocked, lockedChangeError, nextOccurrence, occurrence } from "../src/modules/finance/finance.savings.js";
import { formatMinor } from "../src/modules/notifications/notifications.service.js";

const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const key = (x: Date) => x.toISOString().slice(0, 10);

describe("auto-save schedule", () => {
  it("counts every date from the start, so months don't drift", () => {
    const start = d("2027-01-31");
    expect([0, 1, 2, 3].map((n) => key(occurrence(start, "MONTHLY", n)))).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(key(nextOccurrence(start, "MONTHLY", d("2027-02-28")))).toBe("2027-03-31");
    expect(key(occurrence(d("2026-12-04"), "WEEKLY", 2))).toBe("2026-12-18");
  });

  it("catches up every missed date, and nothing in the future", () => {
    const due = dueOccurrences(d("2026-12-01"), "DAILY", d("2026-12-02"), new Date("2026-12-04T15:00:00Z"));
    expect(due.map(key)).toEqual(["2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(dueOccurrences(d("2026-12-01"), "WEEKLY", d("2026-12-08"), d("2026-12-04"))).toEqual([]);
  });
});

describe("locks", () => {
  const goal = { lockedUntil: d("2027-03-01"), lockBrokenAt: null, targetMinor: 100_000n, savedMinor: 50_000n, accountId: null };
  const today = d("2026-12-04");

  it("holds until the unlock date, unless broken", () => {
    expect(isLocked(goal, today)).toBe(true);
    expect(isLocked(goal, d("2027-03-01"))).toBe(false);
    expect(isLocked({ ...goal, lockBrokenAt: today }, today)).toBe(false);
  });

  it("allows tightening the commitment, never loosening it", () => {
    expect(lockedChangeError(goal, { targetMinor: 200_000n, savedMinor: 60_000n, lockedUntil: d("2027-06-01") }, today)).toBeNull();
    expect(lockedChangeError(goal, { savedMinor: 10_000n }, today)).toMatch(/locked until 2027-03-01/);
    expect(lockedChangeError(goal, { targetMinor: 1n }, today)).toMatch(/target/);
    expect(lockedChangeError(goal, { archived: true }, today)).toMatch(/locked/);
    expect(lockedChangeError(goal, { lockedUntil: null }, today)).toMatch(/break the lock/);
    expect(lockedChangeError({ ...goal, lockedUntil: null }, { savedMinor: 0n }, today)).toBeNull();
  });

  it("formats reminder amounts in the currency's own units", () => {
    expect(formatMinor(500_000n, "NGN")).toBe("₦5,000");
    expect(formatMinor(1_050n, "USD")).toBe("$10.50");
  });
});

describe("/finance/goals with locks and auto-save", () => {
  const setup = async (name: string) => {
    const u = await user(name);
    const acct = async (n: string, type: string, opening: number) =>
      (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: n, type, currency: "NGN", openingBalanceMinor: opening }).expect(201)).body.data;
    return { u, current: await acct("Kuda", "CHECKING", 10_000_000), vault: await acct("Vault", "SAVINGS", 0) };
  };
  const goals = async (auth: Record<string, string>) => (await api().get("/api/v1/finance/goals").set(auth).expect(200)).body.data;

  it("a locked goal blocks money leaving its account until the lock is broken", async () => {
    const { u, current, vault } = await setup("Locker");
    const unlock = isoDay(90);
    const goal = (
      await api().post("/api/v1/finance/goals").set(u.auth).send({ name: "Rent fund", targetMinor: 1_000_000, currency: "NGN", accountId: vault.id, lockedUntil: unlock }).expect(201)
    ).body.data;
    expect(goal.locked).toBe(true);

    // Saving in is fine.
    await api().post(`/api/v1/finance/goals/${goal.id}/contribute`).set(u.auth).send({ amountMinor: 300_000, fromAccountId: current.id }).expect(201);
    expect((await goals(u.auth))[0].progressMinor).toBe(300_000);

    // Taking out, shrinking or deleting isn't.
    const spend = { kind: "EXPENSE", accountId: vault.id, amountMinor: 1000, date: isoDay(), description: "Snacks" };
    const blocked = await api().post("/api/v1/finance/transactions").set(u.auth).send(spend).expect(400);
    expect(blocked.body.message).toMatch(/Rent fund is locked until/);
    await api().post("/api/v1/finance/transactions").set(u.auth).send({ kind: "TRANSFER", accountId: vault.id, transferAccountId: current.id, amountMinor: 1000, date: isoDay(), description: "Out" }).expect(400);
    await api().patch(`/api/v1/finance/goals/${goal.id}`).set(u.auth).send({ targetMinor: 10 }).expect(400);
    await api().delete(`/api/v1/finance/goals/${goal.id}`).set(u.auth).expect(400);
    const deposit = (await api().get(`/api/v1/finance/transactions?accountId=${vault.id}`).set(u.auth).expect(200)).body.data[0];
    await api().delete(`/api/v1/finance/transactions/${deposit.id}`).set(u.auth).expect(400);
    // Extending is fine.
    await api().patch(`/api/v1/finance/goals/${goal.id}`).set(u.auth).send({ lockedUntil: isoDay(120), targetMinor: 2_000_000 }).expect(200);

    const broken = (await api().post(`/api/v1/finance/goals/${goal.id}/break-lock`).set(u.auth).expect(200)).body.data;
    expect(broken).toMatchObject({ locked: false });
    expect(broken.lockBrokenAt).not.toBeNull();
    await api().post("/api/v1/finance/transactions").set(u.auth).send(spend).expect(201);
  });

  it("records a RECORD auto-save once, as a transfer into the goal's account", async () => {
    const { u, current, vault } = await setup("Standing");
    const body = { name: "Laptop", targetMinor: 50_000_000, currency: "NGN", accountId: vault.id, autoSave: { amountMinor: 500_000, every: "WEEKLY", mode: "RECORD", start: isoDay(), fromAccountId: current.id } };
    const goal = (await api().post("/api/v1/finance/goals").set(u.auth).send(body).expect(201)).body.data;
    expect(goal.progressMinor).toBe(500_000);
    await goals(u.auth);
    await goals(u.auth);
    const txns = (await api().get(`/api/v1/finance/transactions?accountId=${vault.id}`).set(u.auth).expect(200)).body.data;
    expect(txns).toHaveLength(1);
    expect(txns[0]).toMatchObject({ kind: "TRANSFER", accountId: current.id, transferAccountId: vault.id, description: "Saved to Laptop" });
    expect((await goals(u.auth))[0].autoSaveNext.slice(0, 10)).toBe(isoDay(7));
  });

  it("a REMIND auto-save waits for a tap, shows as a reminder, and can be skipped", async () => {
    const { u } = await setup("Reminder");
    const goal = (
      await api()
        .post("/api/v1/finance/goals")
        .set(u.auth)
        .send({ name: "Trip", targetMinor: 2_000_000, currency: "NGN", autoSave: { amountMinor: 200_000, every: "DAILY", mode: "REMIND", start: isoDay() } })
        .expect(201)
    ).body.data;
    expect(goal).toMatchObject({ savedMinor: 0 });
    expect(goal.autoSaveDue.slice(0, 10)).toBe(isoDay());

    const inbox = (await api().get(`/api/v1/notifications?local=${isoDay()}T12:00`).set(u.auth).expect(200)).body.data.inbox;
    expect(inbox).toEqual([expect.objectContaining({ key: `save:${goal.id}:${isoDay()}`, kind: "savings", title: "Save ₦2,000 to Trip" })]);

    const saved = (await api().post(`/api/v1/finance/goals/${goal.id}/auto-save`).set(u.auth).send({ action: "save" }).expect(200)).body.data;
    expect(saved).toMatchObject({ savedMinor: 200_000, autoSaveDue: null });
    await api().post(`/api/v1/finance/goals/${goal.id}/auto-save`).set(u.auth).send({ action: "skip" }).expect(400); // tomorrow's isn't due yet
  });

  it("validates rules", async () => {
    const { u, vault } = await setup("Rules");
    const base = { name: "X", targetMinor: 1000, currency: "NGN" };
    await api().post("/api/v1/finance/goals").set(u.auth).send({ ...base, lockedUntil: isoDay(-1) }).expect(400);
    await api().post("/api/v1/finance/goals").set(u.auth).send({ ...base, autoSave: { amountMinor: 100, every: "DAILY", mode: "RECORD", start: isoDay(-3) } }).expect(400);
    const linked = await api().post("/api/v1/finance/goals").set(u.auth).send({ ...base, accountId: vault.id, autoSave: { amountMinor: 100, every: "DAILY", mode: "RECORD", start: isoDay() } }).expect(400);
    expect(linked.body.message).toMatch(/account the money comes from/);
  });
});
