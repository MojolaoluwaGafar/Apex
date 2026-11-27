// The workout draft (D20): starting from a routine, turning typed-in sets into
// the API payload, and how sets and records are shown.
import { describe, expect, it } from "vitest";
import type { Exercise, Routine } from "../../api/workouts";
import {
  availableExercises,
  draftExercise,
  draftFromRoutine,
  draftToInput,
  emptyDraft,
  formatRecordValue,
  formatSet,
  needsKit,
  parseSeconds,
  targetText,
  type DraftSet,
} from "./draft";

const exercise = (key: string, measure: Exercise["measure"], equipment: string[] = []): Exercise => ({
  key,
  name: key,
  muscleGroup: "legs",
  secondary: [],
  equipment,
  measure,
  instructions: ["Do it."],
});
const squat = exercise("squat", "weight_reps", ["barbell", "rack"]);
const pushUp = exercise("push-up", "reps");
const plank = exercise("plank", "time");
const goblet = exercise("goblet", "weight_reps", ["dumbbell"]);
const library = new Map([squat, pushUp, plank, goblet].map((e) => [e.key, e]));

const homeCore: Routine = {
  key: "home-core",
  name: "Core",
  setting: "HOME",
  type: "STRENGTH",
  level: "beginner",
  estMinutes: 15,
  summary: "",
  items: [
    { exerciseKey: "plank", sets: 3, seconds: 40 },
    { exerciseKey: "push-up", sets: 2, reps: [8, 12] },
  ],
};

const row = (over: Partial<DraftSet>): DraftSet => ({ reps: "", weight: "", seconds: "", warmup: false, ...over });
const withExercise = (key: string, sets: DraftSet[]) => {
  const d = { ...emptyDraft("2026-11-27"), title: "Legs", durationMin: "45" };
  return { ...d, exercises: [{ ...draftExercise(key), sets }] };
};

describe("workout draft", () => {
  it("starts from a routine with its setting, target sets and reps or seconds filled in", () => {
    const draft = draftFromRoutine(homeCore, "2026-11-27");
    expect(draft).toMatchObject({ setting: "HOME", routineKey: "home-core", title: "Core", durationMin: "15" });
    expect(draft.exercises.map((e) => [e.exerciseKey, e.sets.length, e.target])).toEqual([
      ["plank", 3, "40 s"],
      ["push-up", 2, "8–12 reps"],
    ]);
    expect(draft.exercises[0]!.sets[0]).toMatchObject({ seconds: "40", reps: "" });
    expect(draft.exercises[1]!.sets[0]).toMatchObject({ reps: "8", weight: "" });
    // Each exercise row has its own id, even when the same routine is used twice.
    const again = draftFromRoutine(homeCore, "2026-11-27");
    expect(again.exercises[0]!.uid).not.toBe(draft.exercises[0]!.uid);
  });

  it("builds the payload from a routine draft as-is", () => {
    const result = draftToInput(draftFromRoutine(homeCore, "2026-11-27"), library);
    expect(result).toEqual({
      ok: true,
      input: {
        date: "2026-11-27",
        type: "STRENGTH",
        title: "Core",
        durationMin: 15,
        setting: "HOME",
        routineKey: "home-core",
        exercises: [
          { exerciseKey: "plank", sets: [{ durationSec: 40 }, { durationSec: 40 }, { durationSec: 40 }] },
          { exerciseKey: "push-up", sets: [{ reps: 8 }, { reps: 8 }] },
        ],
      },
    });
  });

  it("parses weights with a comma, keeps warm-ups, and skips blank rows", () => {
    const result = draftToInput(
      withExercise("squat", [row({ reps: "5", weight: "60", warmup: true }), row({ reps: "5", weight: "102,5" }), row({})]),
      library,
    );
    expect(result.ok && result.input.exercises).toEqual([
      { exerciseKey: "squat", sets: [{ reps: 5, weightKg: 60, warmup: true }, { reps: 5, weightKg: 102.5 }] },
    ]);
  });

  it("only records weight on bodyweight moves when some was added", () => {
    const result = draftToInput(withExercise("push-up", [row({ reps: "12", weight: "0" }), row({ reps: "8", weight: "10" })]), library);
    expect(result.ok && result.input.exercises?.[0]?.sets).toEqual([{ reps: 12 }, { reps: 8, weightKg: 10 }]);
  });

  it("explains what's missing instead of sending a bad set", () => {
    const error = (key: string, sets: DraftSet[]) => {
      const r = draftToInput(withExercise(key, sets), library);
      return r.ok ? null : r.error;
    };
    expect(error("squat", [row({ reps: "5" })])).toBe("squat, set 1: enter a weight");
    expect(error("squat", [row({ reps: "5.5", weight: "60" })])).toMatch(/whole number/);
    expect(error("squat", [row({ reps: "5", weight: "heavy" })])).toMatch(/number of kg/);
    expect(error("plank", [row({ seconds: "1:75" })])).toMatch(/m:ss/);
    expect(error("plank", [row({})])).toBe("plank: fill in at least one set, or remove it.");
    expect(draftToInput({ ...withExercise("squat", []), title: " " }, library)).toEqual({ ok: false, error: "Give the workout a title." });
    expect(draftToInput({ ...withExercise("squat", []), durationMin: "" }, library)).toMatchObject({ ok: false });
  });

  it("saves a plain workout with no exercises, as before", () => {
    const result = draftToInput({ ...emptyDraft("2026-11-27"), type: "MOBILITY", title: "Stretch", durationMin: "20" }, library);
    expect(result).toEqual({ ok: true, input: { date: "2026-11-27", type: "MOBILITY", title: "Stretch", durationMin: 20, setting: "GYM" } });
  });

  it("offers bodyweight and dumbbell moves at home, and spots gym kit in a home draft", () => {
    expect(availableExercises([squat, pushUp, plank, goblet], "HOME").map((e) => e.key)).toEqual(["push-up", "plank", "goblet"]);
    expect(availableExercises([squat, pushUp, plank, goblet], "GYM")).toHaveLength(4);
    expect(needsKit(withExercise("squat", []), library).map((e) => e.key)).toEqual(["squat"]);
    expect(needsKit(withExercise("plank", []), library)).toEqual([]);
    expect(needsKit(withExercise("goblet", []), library)).toEqual([]);
  });

  it("reads times as seconds or m:ss", () => {
    expect(parseSeconds("45")).toBe(45);
    expect(parseSeconds("1:30")).toBe(90);
    expect(parseSeconds("")).toBeNull();
    expect(parseSeconds("1:5x")).toBeNaN();
  });
});

describe("workout display", () => {
  it("formats sets for each kind of exercise", () => {
    expect(formatSet({ reps: 5, weightKg: 102.5, durationSec: null }, "weight_reps")).toBe("102.5 kg × 5");
    expect(formatSet({ reps: 12, weightKg: null, durationSec: null }, "reps")).toBe("12 reps");
    expect(formatSet({ reps: 8, weightKg: 10, durationSec: null }, "reps")).toBe("+10 kg × 8");
    expect(formatSet({ reps: null, weightKg: null, durationSec: 45 }, "time")).toBe("45 s");
    expect(formatSet({ reps: null, weightKg: null, durationSec: 90 }, "time")).toBe("1:30");
  });

  it("formats targets and record values", () => {
    expect(targetText({ reps: [5, 5] })).toBe("5 reps");
    expect(targetText({ seconds: 30 })).toBe("30 s");
    expect(formatRecordValue("best1RM", 116.7)).toBe("116.7 kg");
    expect(formatRecordValue("mostReps", 15)).toBe("15 reps");
    expect(formatRecordValue("longestHold", 75)).toBe("1:15");
  });
});
