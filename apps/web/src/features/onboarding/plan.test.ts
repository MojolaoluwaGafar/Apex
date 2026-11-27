// Onboarding (D21): previewing what a set of picks will change, and the
// "coming soon" list built from the picks.
import { describe, expect, it } from "vitest";
import type { Area, BuiltinKey } from "../../api/areas";
import type { Aspect, Feature } from "../../api/onboarding";
import { comingSoon, countFeatures, pickedAspects, previewChanges, togglePick } from "./plan";

const built = (name: string): Feature => ({ name, detail: "", status: "built" });
const planned = (name: string): Feature => ({ name, detail: "", status: "planned" });
const aspect = (key: string, link: { builtin: BuiltinKey } | { template: string }, features = [built(`${key} log`)]): Aspect => ({
  key,
  name: key[0]!.toUpperCase() + key.slice(1),
  blurb: "",
  icon: "target",
  color: "#000",
  features,
  ...link,
});
const area = (over: Partial<Area>): Area => ({
  id: Math.random().toString(36),
  kind: "BUILTIN",
  builtinKey: null,
  templateKey: null,
  name: "",
  icon: "target",
  color: "#000",
  purpose: null,
  position: 0,
  hidden: false,
  archivedAt: null,
  metrics: [],
  ...over,
});

const ASPECTS = [
  aspect("running", { builtin: "running" }, [built("GPS"), planned("Plans")]),
  aspect("fitness", { builtin: "recovery" }, [built("Sets"), planned("Live session")]),
  aspect("sleep", { builtin: "recovery" }),
  aspect("reading", { template: "reading" }, [built("Tracking"), planned("Learn tab")]),
  aspect("career", { template: "career" }),
];
const AREAS = [
  area({ builtinKey: "running", name: "Running" }),
  area({ builtinKey: "recovery", name: "Recovery", hidden: true }),
  area({ builtinKey: "coding", name: "Coding" }),
  area({ kind: "CUSTOM", templateKey: "reading", name: "Reading" }),
];

describe("previewChanges", () => {
  it("hides unpicked built-ins, re-shows picked hidden ones, and creates missing templates", () => {
    expect(previewChanges(ASPECTS, new Set(["fitness", "career"]), AREAS)).toEqual({ hide: ["Running", "Coding"], show: ["Recovery"], create: ["Career"] });
  });

  it("doesn't recreate an area the user already has from that template", () => {
    expect(previewChanges(ASPECTS, new Set(["running", "reading"]), AREAS).create).toEqual([]);
  });

  it("an archived area from a template doesn't count as having it", () => {
    const areas = [...AREAS.slice(0, 3), area({ kind: "CUSTOM", templateKey: "reading", archivedAt: "2026-11-01T00:00:00.000Z" })];
    expect(previewChanges(ASPECTS, new Set(["reading"]), areas).create).toEqual(["Reading"]);
  });
});

describe("picks and features", () => {
  it("keeps catalogue order, whatever order things were picked in", () => {
    expect(pickedAspects(ASPECTS, new Set(["career", "running"])).map((a) => a.key)).toEqual(["running", "career"]);
  });

  it("counts built and planned features", () => {
    expect(countFeatures(pickedAspects(ASPECTS, new Set(["running", "reading"])))).toEqual({ built: 2, planned: 2 });
  });

  it("lists planned features for picked aspects only", () => {
    expect(comingSoon(ASPECTS, ["reading", "fitness"]).map((c) => `${c.aspects.map((a) => a.key).join("+")}:${c.feature.name}`)).toEqual(["fitness:Live session", "reading:Learn tab"]);
  });

  it("merges a planned feature shared by several aspects into one entry", () => {
    const shared = [...ASPECTS, aspect("faith", { template: "faith" }, [built("Tracking"), planned("Learn tab")])];
    const learn = comingSoon(shared, ["reading", "faith"]).filter((c) => c.feature.name === "Learn tab");
    expect(learn.map((c) => c.aspects.map((a) => a.key))).toEqual([["reading", "faith"]]);
  });

  it("togglePick adds and removes without mutating", () => {
    const start = new Set(["running"]);
    expect([...togglePick(start, "sleep")]).toEqual(["running", "sleep"]);
    expect([...togglePick(start, "running")]).toEqual([]);
    expect([...start]).toEqual(["running"]);
  });
});
