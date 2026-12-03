// Finance and Health pillars (D15–D17): pure maths plus HTTP integration
// against the test database (D9).
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser, isoDay } from "./helpers.js";
import { accountBalances, budgetProgress, monthRange, summariseMonth, toPlain } from "../src/modules/finance/finance.calc.js";
import { adherence, checkVital, dosesDue } from "../src/modules/health/health.calc.js";

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const created: string[] = [];
const user = async (name: string) => {
  const u = await createUser(name);
  created.push(u.id);
  return u;
};

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

// ── Pure maths ─────────────────────────────────────────────────────────

describe("finance maths", () => {
  it("computes balances from opening balance, income, expenses and transfers", () => {
    const balances = accountBalances(
      [
        { id: "cur", openingBalanceMinor: 10_000n },
        { id: "sav", openingBalanceMinor: 0n },
      ],
      [
        { accountId: "cur", transferAccountId: null, kind: "INCOME", status: "POSTED", amountMinor: 50_000n },
        { accountId: "cur", transferAccountId: null, kind: "EXPENSE", status: "POSTED", amountMinor: 12_500n },
        { accountId: "cur", transferAccountId: "sav", kind: "TRANSFER", status: "POSTED", amountMinor: 20_000n },
        { accountId: "cur", transferAccountId: null, kind: "EXPENSE", status: "PENDING", amountMinor: 3_000n },
      ],
    );
    expect(balances.get("cur")).toEqual({ postedMinor: 27_500n, pendingMinor: -3_000n });
    expect(balances.get("sav")).toEqual({ postedMinor: 20_000n, pendingMinor: 0n });
  });

  it("summarises a month per currency, leaving transfers out", () => {
    const [ngn, usd] = summariseMonth([
      { kind: "INCOME", amountMinor: 100_000n, currency: "NGN", categoryId: "salary" },
      { kind: "EXPENSE", amountMinor: 30_000n, currency: "NGN", categoryId: "food" },
      { kind: "EXPENSE", amountMinor: 45_000n, currency: "NGN", categoryId: "rent" },
      { kind: "EXPENSE", amountMinor: 5_000n, currency: "NGN", categoryId: "food" },
      { kind: "TRANSFER", amountMinor: 99_999n, currency: "NGN", categoryId: null },
      { kind: "EXPENSE", amountMinor: 1_200n, currency: "USD", categoryId: null },
    ]);
    expect(ngn).toMatchObject({ currency: "NGN", incomeMinor: 100_000n, expenseMinor: 80_000n, netMinor: 20_000n });
    expect(ngn!.spending.map((s) => s.categoryId)).toEqual(["rent", "food"]);
    expect(usd).toMatchObject({ currency: "USD", expenseMinor: 1_200n, spending: [{ categoryId: null, spentMinor: 1_200n }] });
  });

  it("handles month ranges in UTC, budgets and JSON-safe output", () => {
    expect(monthRange("2026-12")).toEqual({ from: day("2026-12-01"), to: day("2027-01-01") });
    expect(() => monthRange("2026-13")).toThrow();
    expect(budgetProgress(10_000n, 12_500n)).toEqual({ spentMinor: 12_500n, remainingMinor: -2_500n, ratio: 1.25, over: true });
    expect(toPlain({ a: 5n, b: [1n, { c: 2n }], d: day("2026-11-27") })).toEqual({ a: 5, b: [1, { c: 2 }], d: day("2026-11-27") });
  });
});

describe("health maths", () => {
  it("validates vitals by type and unit", () => {
    expect(checkVital("BLOOD_PRESSURE", "mmHg", 120, 80)).toBeNull();
    expect(checkVital("BLOOD_PRESSURE", "mmHg", 120, null)).toMatch(/both numbers/);
    expect(checkVital("BLOOD_PRESSURE", "mmHg", 80, 120)).toMatch(/higher/);
    expect(checkVital("HEART_RATE", "bpm", 700, null)).toMatch(/between/);
    expect(checkVital("BLOOD_GLUCOSE", "mg/dL", 95, null)).toBeNull();
    expect(checkVital("TEMPERATURE", "kelvin", 310, null)).toMatch(/°C or °F/);
  });

  it("counts doses due only while a medication is active, and caps adherence per day", () => {
    const med = { timesPerDay: 2, startDate: day("2026-11-24"), endDate: day("2026-11-26"), archivedAt: null };
    expect(dosesDue(med, day("2026-11-23"))).toBe(0);
    expect(dosesDue(med, day("2026-11-25"))).toBe(2);
    expect(dosesDue(med, day("2026-11-27"))).toBe(0);
    expect(dosesDue({ ...med, timesPerDay: 0 }, day("2026-11-25"))).toBe(0);

    const doses = [
      { date: day("2026-11-24"), status: "TAKEN" as const },
      { date: day("2026-11-24"), status: "TAKEN" as const },
      { date: day("2026-11-24"), status: "TAKEN" as const }, // extra dose doesn't cover another day
      { date: day("2026-11-25"), status: "SKIPPED" as const },
      { date: day("2026-11-26"), status: "TAKEN" as const },
    ];
    expect(adherence(med, doses, new Date("2026-11-27T10:00:00Z"))).toEqual({ due: 6, taken: 3, ratio: 0.5 });
  });
});

// ── Finance API ───────────────────────────────────────────────────────

describe("finance API", () => {
  it("tracks accounts, transactions, budgets and goals end to end", async () => {
    const u = await user("Saver");
    const cats = (await api().get("/api/v1/finance/categories").set(u.auth).expect(200)).body.data;
    const groceries = cats.find((c: { name: string }) => c.name === "Groceries");
    const salary = cats.find((c: { name: string }) => c.name === "Salary");
    expect(groceries.kind).toBe("EXPENSE");

    const current = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Current", type: "CHECKING", currency: "ngn", openingBalanceMinor: 1_000_000 }).expect(201)).body.data;
    expect(current).toMatchObject({ currency: "NGN", balanceMinor: 1_000_000, provider: "MANUAL" });
    const savings = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Savings", type: "SAVINGS", currency: "NGN" }).expect(201)).body.data;

    const tx = (body: object) => api().post("/api/v1/finance/transactions").set(u.auth).send({ accountId: current.id, date: isoDay(), description: "x", ...body });
    await tx({ kind: "INCOME", amountMinor: 50_000_000, categoryId: salary.id, description: "Salary" }).expect(201);
    const food = (await tx({ kind: "EXPENSE", amountMinor: 2_500_000, categoryId: groceries.id, description: "Market" }).expect(201)).body.data;
    expect(food.amountMinor).toBe(2_500_000);
    await tx({ kind: "TRANSFER", amountMinor: 10_000_000, transferAccountId: savings.id, description: "Put away" }).expect(201);

    const accounts = (await api().get("/api/v1/finance/accounts").set(u.auth).expect(200)).body.data;
    expect(accounts.find((a: { id: string }) => a.id === current.id).balanceMinor).toBe(1_000_000 + 50_000_000 - 2_500_000 - 10_000_000);
    expect(accounts.find((a: { id: string }) => a.id === savings.id).balanceMinor).toBe(10_000_000);

    await api().post("/api/v1/finance/budgets").set(u.auth).send({ categoryId: groceries.id, amountMinor: 2_000_000, currency: "NGN" }).expect(201);
    // Setting it again replaces the amount instead of adding a second budget.
    await api().post("/api/v1/finance/budgets").set(u.auth).send({ categoryId: groceries.id, amountMinor: 2_000_000, currency: "NGN" }).expect(201);
    const summary = (await api().get("/api/v1/finance/summary").set(u.auth).expect(200)).body.data;
    expect(summary.budgets).toHaveLength(1);
    expect(summary.budgets[0]).toMatchObject({ categoryName: "Groceries", spentMinor: 2_500_000, over: true, ratio: 1.25 });
    expect(summary.currencies[0]).toMatchObject({ currency: "NGN", incomeMinor: 50_000_000, expenseMinor: 2_500_000, netWorthMinor: 1_000_000 + 50_000_000 - 2_500_000 });
    expect(summary.currencies[0].spending[0]).toMatchObject({ name: "Groceries", spentMinor: 2_500_000 });

    // A goal linked to the savings account tracks its balance.
    const goal = (await api().post("/api/v1/finance/goals").set(u.auth).send({ name: "Emergency fund", targetMinor: 40_000_000, currency: "NGN", accountId: savings.id }).expect(201)).body.data;
    expect(goal).toMatchObject({ progressMinor: 10_000_000, ratio: 0.25, reached: false });

    // Accounts with history are archived, not deleted.
    await api().delete(`/api/v1/finance/accounts/${savings.id}`).set(u.auth).expect(409);
    await api().delete(`/api/v1/finance/transactions/${food.id}`).set(u.auth).expect(200);
    const after = (await api().get("/api/v1/finance/budgets").set(u.auth).expect(200)).body.data;
    expect(after[0]).toMatchObject({ spentMinor: 0, over: false });
  });

  it("records money sent to, or received from, someone else's bank", async () => {
    const u = await user("Sender");
    const kuda = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Kuda", type: "CHECKING", currency: "NGN", openingBalanceMinor: 2_000_000 }).expect(201)).body.data;
    const tx = (body: object) => api().post("/api/v1/finance/transactions").set(u.auth).send({ accountId: kuda.id, date: isoDay(), description: "x", ...body });

    // Sent out: an expense to a named party, filed under "Transfers out" (created on first use).
    const sent = (await tx({ kind: "EXPENSE", amountMinor: 500_000, counterparty: " GTBank – Tunde ", transferOut: true }).expect(201)).body.data;
    expect(sent.counterparty).toBe("GTBank – Tunde");
    const cats = (await api().get("/api/v1/finance/categories").set(u.auth).expect(200)).body.data;
    const out = cats.find((c: { name: string }) => c.name === "Transfers out");
    expect(out).toMatchObject({ kind: "EXPENSE" });
    expect(sent.categoryId).toBe(out.id);
    // Sending again reuses the same category.
    expect((await tx({ kind: "EXPENSE", amountMinor: 100_000, counterparty: "Mum", transferOut: true }).expect(201)).body.data.categoryId).toBe(out.id);
    // Received from someone: income with who it came from.
    await tx({ kind: "INCOME", amountMinor: 300_000, counterparty: "Acme Ltd" }).expect(201);

    const summary = (await api().get("/api/v1/finance/summary").set(u.auth).expect(200)).body.data;
    expect(summary.currencies[0]).toMatchObject({ expenseMinor: 600_000, incomeMinor: 300_000 });
    expect(summary.currencies[0].spending[0]).toMatchObject({ name: "Transfers out", spentMinor: 600_000 });

    // Suggestions: most recent first, each name once.
    const names = (await api().get("/api/v1/finance/counterparties").set(u.auth).expect(200)).body.data;
    expect(new Set(names)).toEqual(new Set(["GTBank – Tunde", "Mum", "Acme Ltd"]));
    expect(names).toHaveLength(3);

    // Rules: no party on a transfer between your own accounts; sending out needs a party.
    const savings = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Savings", type: "SAVINGS", currency: "NGN" }).expect(201)).body.data;
    await tx({ kind: "TRANSFER", amountMinor: 100, transferAccountId: savings.id, counterparty: "Someone" }).expect(400);
    await tx({ kind: "EXPENSE", amountMinor: 100, transferOut: true }).expect(400);
    await tx({ kind: "INCOME", amountMinor: 100, counterparty: "X", transferOut: true }).expect(400);

    // The party can be corrected or cleared.
    const fixed = (await api().patch(`/api/v1/finance/transactions/${sent.id}`).set(u.auth).send({ counterparty: "GTBank – Tunde A." }).expect(200)).body.data;
    expect(fixed.counterparty).toBe("GTBank – Tunde A.");
    expect((await api().patch(`/api/v1/finance/transactions/${sent.id}`).set(u.auth).send({ counterparty: null }).expect(200)).body.data.counterparty).toBeNull();
  });

  it("rejects bad transactions", async () => {
    const u = await user("Careful");
    const cats = (await api().get("/api/v1/finance/categories").set(u.auth).expect(200)).body.data;
    const salary = cats.find((c: { name: string }) => c.name === "Salary");
    const ngn = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Naira", type: "CASH", currency: "NGN" }).expect(201)).body.data;
    const usd = (await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Dollar", type: "CASH", currency: "USD" }).expect(201)).body.data;
    const base = { accountId: ngn.id, date: isoDay(), description: "x" };
    const post = (body: object) => api().post("/api/v1/finance/transactions").set(u.auth).send({ ...base, ...body });

    await post({ kind: "EXPENSE", amountMinor: 10.5 }).expect(400); // minor units are whole numbers
    await post({ kind: "EXPENSE", amountMinor: -100 }).expect(400);
    await post({ kind: "EXPENSE", amountMinor: 100, categoryId: salary.id }).expect(400); // income category on an expense
    await post({ kind: "TRANSFER", amountMinor: 100 }).expect(400); // no destination
    await post({ kind: "TRANSFER", amountMinor: 100, transferAccountId: usd.id }).expect(400); // currencies differ
    await post({ kind: "TRANSFER", amountMinor: 100, transferAccountId: ngn.id }).expect(400); // same account
    await api().post("/api/v1/finance/accounts").set(u.auth).send({ name: "Bad", type: "CASH", currency: "naira" }).expect(400);
  });

  it("keeps each user's money private", async () => {
    const owner = await user("Owner");
    const other = await user("Other");
    const acct = (await api().post("/api/v1/finance/accounts").set(owner.auth).send({ name: "Mine", type: "CASH", currency: "USD" }).expect(201)).body.data;
    const tx = (await api().post("/api/v1/finance/transactions").set(owner.auth).send({ kind: "EXPENSE", accountId: acct.id, amountMinor: 500, date: isoDay(), description: "Coffee" }).expect(201)).body.data;

    expect((await api().get("/api/v1/finance/accounts").set(other.auth).expect(200)).body.data).toEqual([]);
    expect((await api().get(`/api/v1/finance/transactions?accountId=${acct.id}`).set(other.auth).expect(200)).body.data).toEqual([]);
    await api().post("/api/v1/finance/transactions").set(other.auth).send({ kind: "EXPENSE", accountId: acct.id, amountMinor: 1, date: isoDay(), description: "Sneaky" }).expect(404);
    await api().patch(`/api/v1/finance/transactions/${tx.id}`).set(other.auth).send({ amountMinor: 1 }).expect(404);
    await api().delete(`/api/v1/finance/accounts/${acct.id}`).set(other.auth).expect(404);
    await api().post("/api/v1/finance/goals").set(other.auth).send({ name: "x", targetMinor: 1, currency: "USD", accountId: acct.id }).expect(404);
  });
});

// ── Health API ────────────────────────────────────────────────────────

describe("health API", () => {
  it("logs medication doses and reports today's progress", async () => {
    const u = await user("Patient");
    const med = (await api().post("/api/v1/health/medications").set(u.auth).send({ name: "Vitamin D", dosage: "1000 IU", timesPerDay: 2, startDate: isoDay(-3) }).expect(201)).body.data;
    await api().post(`/api/v1/health/medications/${med.id}/doses`).set(u.auth).send({}).expect(201);
    await api().post(`/api/v1/health/medications/${med.id}/doses`).set(u.auth).send({ date: isoDay(-1) }).expect(201);
    const skipped = (await api().post(`/api/v1/health/medications/${med.id}/doses`).set(u.auth).send({ status: "SKIPPED", date: isoDay(-1) }).expect(201)).body.data;

    const [listed] = (await api().get("/api/v1/health/medications").set(u.auth).expect(200)).body.data;
    expect(listed.today).toMatchObject({ due: 2, taken: 1 });
    expect(listed.adherence7d).toEqual({ due: 8, taken: 2, ratio: 0.25 }); // 4 active days × 2

    const summary = (await api().get("/api/v1/health/summary").set(u.auth).expect(200)).body.data;
    expect(summary.medsToday).toEqual({ due: 2, taken: 1, active: 1 });

    await api().delete(`/api/v1/health/doses/${skipped.id}`).set(u.auth).expect(200);
    await api().patch(`/api/v1/health/medications/${med.id}`).set(u.auth).send({ archived: true }).expect(200);
    expect((await api().get("/api/v1/health/medications").set(u.auth).expect(200)).body.data).toEqual([]);
    await api().post("/api/v1/health/medications").set(u.auth).send({ name: "Bad", startDate: isoDay(), endDate: isoDay(-2) }).expect(400);
  });

  it("checks vitals, and lists symptoms, appointments and documents", async () => {
    const u = await user("Checkup");
    const bp = (await api().post("/api/v1/health/vitals").set(u.auth).send({ type: "BLOOD_PRESSURE", value: 121, value2: 79 }).expect(201)).body.data;
    expect(bp.unit).toBe("mmHg");
    await api().post("/api/v1/health/vitals").set(u.auth).send({ type: "BLOOD_PRESSURE", value: 121 }).expect(400);
    await api().post("/api/v1/health/vitals").set(u.auth).send({ type: "HEART_RATE", value: 700 }).expect(400);
    await api().post("/api/v1/health/vitals").set(u.auth).send({ type: "BLOOD_GLUCOSE", value: 99, unit: "mg/dL" }).expect(201);
    await api().patch(`/api/v1/health/vitals/${bp.id}`).set(u.auth).send({ value2: 130 }).expect(400); // diastolic above systolic
    expect((await api().get("/api/v1/health/vitals?type=BLOOD_GLUCOSE").set(u.auth).expect(200)).body.data).toHaveLength(1);

    await api().post("/api/v1/health/symptoms").set(u.auth).send({ date: isoDay(), name: "Headache", severity: 4 }).expect(201);
    await api().post("/api/v1/health/symptoms").set(u.auth).send({ date: isoDay(), name: "Headache", severity: 11 }).expect(400);

    const soon = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    await api().post("/api/v1/health/appointments").set(u.auth).send({ title: "GP check-up", providerName: "Dr Ade", startsAt: soon }).expect(201);
    await api().post("/api/v1/health/appointments").set(u.auth).send({ title: "Dentist", startsAt: past, status: "COMPLETED" }).expect(201);
    const upcoming = (await api().get("/api/v1/health/appointments?when=upcoming").set(u.auth).expect(200)).body.data;
    expect(upcoming.map((a: { title: string }) => a.title)).toEqual(["GP check-up"]);

    await api().post("/api/v1/health/documents").set(u.auth).send({ title: "Blood test", type: "LAB_RESULT", date: isoDay(), url: "javascript:alert(1)" }).expect(400);
    await api().post("/api/v1/health/documents").set(u.auth).send({ title: "Blood test", type: "LAB_RESULT", date: isoDay(), url: "https://example.com/results.pdf" }).expect(201);

    const summary = (await api().get("/api/v1/health/summary").set(u.auth).expect(200)).body.data;
    expect(summary.nextAppointment.title).toBe("GP check-up");
    expect(summary.latestVitals.map((v: { type: string }) => v.type).sort()).toEqual(["BLOOD_GLUCOSE", "BLOOD_PRESSURE"]);
    expect(summary.symptoms7d).toMatchObject({ entries: 1, top: [{ name: "headache", entries: 1 }] });
  });

  it("keeps each user's health data private", async () => {
    const owner = await user("Private");
    const other = await user("Nosy");
    const med = (await api().post("/api/v1/health/medications").set(owner.auth).send({ name: "Inhaler", timesPerDay: 0 }).expect(201)).body.data;
    const dose = (await api().post(`/api/v1/health/medications/${med.id}/doses`).set(owner.auth).send({}).expect(201)).body.data;
    const doc = (await api().post("/api/v1/health/documents").set(owner.auth).send({ title: "Scan", type: "IMAGING", date: isoDay() }).expect(201)).body.data;

    expect((await api().get("/api/v1/health/medications").set(other.auth).expect(200)).body.data).toEqual([]);
    expect((await api().get("/api/v1/health/documents").set(other.auth).expect(200)).body.data).toEqual([]);
    await api().post(`/api/v1/health/medications/${med.id}/doses`).set(other.auth).send({}).expect(404);
    await api().delete(`/api/v1/health/doses/${dose.id}`).set(other.auth).expect(404);
    await api().patch(`/api/v1/health/documents/${doc.id}`).set(other.auth).send({ title: "Mine now" }).expect(404);
    await api().get("/api/v1/health/summary").expect(401);
  });
});

describe("new built-in areas", () => {
  it("adds Finance and Health after an existing user's own order", async () => {
    const u = await user("Veteran");
    await api().post("/api/v1/areas").set(u.auth).send({ name: "Guitar", icon: "music", color: "#7c3aed", metrics: [{ name: "Practice", type: "DURATION" }] }).expect(201);
    // Simulate a user from before this release: their areas exist, the two new built-in rows don't.
    await prisma.area.deleteMany({ where: { userId: u.id, builtinKey: { in: ["finance", "health"] } } });
    const areas = (await api().get("/api/v1/areas").set(u.auth).expect(200)).body.data;
    expect(areas.map((a: { name: string }) => a.name).slice(-3)).toEqual(["Guitar", "Finance", "Health"]);
  });
});
