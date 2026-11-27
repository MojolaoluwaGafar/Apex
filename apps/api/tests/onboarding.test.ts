// Onboarding (D21): the aspect catalogue and the pick → areas plan as pure
// functions, then HTTP integration against the test database (D9).
import { afterAll, describe, expect, it } from "vitest";
import prisma from "../src/database/prisma.js";
import { api, createUser } from "./helpers.js";
import { BUILTIN_KEYS, findTemplate } from "../src/modules/areas/areas.catalog.js";
import { ASPECTS, planOnboarding } from "../src/modules/onboarding/onboarding.catalog.js";

const created: string[] = [];
const user = async () => {
  const u = await createUser("Onboarder");
  created.push(u.id);
  return u;
};
afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: created } } });
});

const builtinRow = (builtinKey: string, hidden = false) => ({ kind: "BUILTIN" as const, builtinKey, templateKey: null, hidden, archivedAt: null });
const customRow = (templateKey: string, archivedAt: Date | null = null) => ({ kind: "CUSTOM" as const, builtinKey: null, templateKey, hidden: false, archivedAt });
const allBuiltins = (hidden = false) => BUILTIN_KEYS.map((k) => builtinRow(k, hidden));

describe("aspect catalogue", () => {
  it("has unique keys, and every aspect is a built-in or a real template", () => {
    expect(new Set(ASPECTS.map((a) => a.key)).size).toBe(ASPECTS.length);
    for (const a of ASPECTS) {
      if (a.builtin) expect(BUILTIN_KEYS, a.key).toContain(a.builtin);
      else expect(findTemplate(a.template!), a.key).toBeDefined();
    }
  });

  it("covers every built-in module, and lists at least one built feature per aspect", () => {
    const covered = new Set(ASPECTS.map((a) => a.builtin).filter(Boolean));
    for (const k of BUILTIN_KEYS) expect(covered, k).toContain(k);
    for (const a of ASPECTS) expect(a.features.some((f) => f.status === "built"), a.key).toBe(true);
  });

  it("template aspects use the template's icon and colour", () => {
    for (const a of ASPECTS.filter((x) => x.template)) {
      const t = findTemplate(a.template!)!;
      expect([a.icon, a.color]).toEqual([t.icon, t.color]);
    }
  });
});

describe("planOnboarding", () => {
  it("shows picked built-ins, hides the rest, and creates picked templates", () => {
    const plan = planOnboarding(["running", "reading"], allBuiltins(), BUILTIN_KEYS);
    expect(plan.show).toEqual([]);
    expect(plan.hide).toEqual(BUILTIN_KEYS.filter((k) => k !== "running"));
    expect(plan.create).toEqual(["reading"]);
  });

  it("re-shows a hidden built-in that's picked again", () => {
    const plan = planOnboarding(["running"], [builtinRow("running", true), ...BUILTIN_KEYS.filter((k) => k !== "running").map((k) => builtinRow(k, true))], BUILTIN_KEYS);
    expect(plan).toEqual({ show: ["running"], hide: [], create: [] });
  });

  it("two aspects on one built-in show it once", () => {
    const plan = planOnboarding(["fitness", "sleep"], allBuiltins(true), BUILTIN_KEYS);
    expect(plan.show).toEqual(["recovery"]);
  });

  it("doesn't create a second area from a template, unless the old one is archived", () => {
    expect(planOnboarding(["reading"], [...allBuiltins(), customRow("reading")], BUILTIN_KEYS).create).toEqual([]);
    expect(planOnboarding(["reading"], [...allBuiltins(), customRow("reading", new Date())], BUILTIN_KEYS).create).toEqual(["reading"]);
  });

  it("treats a missing built-in row as visible", () => {
    expect(planOnboarding(["coding"], [], BUILTIN_KEYS).hide).toEqual(BUILTIN_KEYS.filter((k) => k !== "coding"));
  });
});

describe("onboarding HTTP", () => {
  it("a new user starts un-onboarded, and /auth/me says so", async () => {
    const u = await user();
    const me = await api().get("/api/v1/auth/me").set(u.auth).expect(200);
    expect(me.body.data).toMatchObject({ onboardedAt: null, interests: [] });
    const info = await api().get("/api/v1/onboarding").set(u.auth).expect(200);
    expect(info.body.data.aspects.length).toBe(ASPECTS.length);
  });

  it("applying picks hides, shows and creates areas, and is safe to rerun", async () => {
    const u = await user();
    const res = await api().post("/api/v1/onboarding").set(u.auth).send({ interests: ["running", "fitness", "language", "career"] }).expect(200);
    expect(res.body.data.user.interests).toEqual(["running", "fitness", "language", "career"]);
    expect(res.body.data.user.onboardedAt).not.toBeNull();

    const areas = (await api().get("/api/v1/areas").set(u.auth).expect(200)).body.data as { kind: string; builtinKey: string | null; templateKey: string | null; hidden: boolean; metrics: unknown[] }[];
    const visibleBuiltins = areas.filter((a) => a.kind === "BUILTIN" && !a.hidden).map((a) => a.builtinKey).sort();
    expect(visibleBuiltins).toEqual(["recovery", "running"]);
    const custom = areas.filter((a) => a.kind === "CUSTOM");
    expect(custom.map((a) => a.templateKey).sort()).toEqual(["career", "language"]);
    // Created areas follow the template structure, metrics included.
    expect(custom.find((a) => a.templateKey === "career")!.metrics).toHaveLength(findTemplate("career")!.metrics.length);

    // Rerun with different picks: football appears, running hides, nothing is duplicated or removed.
    await api().post("/api/v1/onboarding").set(u.auth).send({ interests: ["football", "language"] }).expect(200);
    const again = (await api().get("/api/v1/areas").set(u.auth).expect(200)).body.data as typeof areas;
    expect(again.filter((a) => a.kind === "BUILTIN" && !a.hidden).map((a) => a.builtinKey)).toEqual(["football"]);
    expect(again.filter((a) => a.kind === "CUSTOM").map((a) => a.templateKey).sort()).toEqual(["career", "language"]);
  });

  it("rejects empty or unknown picks", async () => {
    const u = await user();
    await api().post("/api/v1/onboarding").set(u.auth).send({ interests: [] }).expect(400);
    await api().post("/api/v1/onboarding").set(u.auth).send({ interests: ["running", "astrology"] }).expect(400);
  });

  it("skip marks onboarding done without touching areas", async () => {
    const u = await user();
    const res = await api().post("/api/v1/onboarding/skip").set(u.auth).expect(200);
    expect(res.body.data.user.onboardedAt).not.toBeNull();
    const areas = (await api().get("/api/v1/areas").set(u.auth).expect(200)).body.data as { hidden: boolean }[];
    expect(areas.every((a) => !a.hidden)).toBe(true);
  });

  it("requires a login", async () => {
    await api().get("/api/v1/onboarding").expect(401);
  });
});
