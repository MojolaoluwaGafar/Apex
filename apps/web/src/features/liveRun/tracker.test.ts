// Live run state and its localStorage persistence. Covers the discard bug
// (2026-11-27): discarding a finished run, then tapping "Start a run", showed
// the old run's summary instead of a fresh tracker.
import { beforeEach, describe, expect, it } from "vitest";
import type { Fix } from "./geo";
import {
  clearTracker,
  hasRunInProgress,
  hasUnfinishedRun,
  initialTracker,
  loadTracker,
  prepareFreshRun,
  saveTracker,
  trackerReducer,
  type TrackerAction,
  type TrackerState,
} from "./tracker";

/** In-memory stand-in for the browser's localStorage. */
class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

const KEY = "apex.liveRun";
const T0 = Date.UTC(2026, 10, 27, 7, 0, 0);

/** Applies actions the way the tracker hook does: reduce, then persist. */
function play(state: TrackerState, ...actions: TrackerAction[]): TrackerState {
  for (const a of actions) {
    state = trackerReducer(state, a);
    saveTracker(state);
  }
  return state;
}

/** ~11 m steps north every 4 s (about 2.8 m/s), all with good accuracy. */
const fixes = (from: number, count: number, startLat = 51.5): Fix[] =>
  Array.from({ length: count }, (_, i) => ({ lat: startLat + i * 0.0001, lng: -0.12, t: from + i * 4000, acc: 5 }));

/** A run that was started, moved ~100 m, paused and finished, but not saved. */
function finishedRun(): TrackerState {
  const start = play(initialTracker, { type: "start", now: T0 });
  const moved = play(start, ...fixes(T0 + 1000, 10).map((fix) => ({ type: "fix", fix }) as const));
  return play(moved, { type: "pause", now: T0 + 60_000 }, { type: "finish", now: T0 + 61_000 });
}

beforeEach(() => {
  globalThis.localStorage = new MemoryStorage();
});

describe("live run tracker", () => {
  it("records a run and persists every step", () => {
    const run = finishedRun();
    expect(run.status).toBe("finished");
    expect(run.distanceM).toBeGreaterThan(90);
    expect(run.segments.flat()).toHaveLength(10);
    expect(loadTracker()).toEqual(run);
    expect(hasUnfinishedRun()).toBe(true);
    expect(hasRunInProgress()).toBe(false);
  });

  it("can't start over a leftover run: the reason stale state must be cleared", () => {
    const stale = finishedRun();
    // A new tracker mounts with whatever is stored; "start" is ignored unless idle.
    expect(trackerReducer(loadTracker(), { type: "start", now: T0 + 3_600_000 })).toEqual(stale);
  });

  it("discard clears the stored run, so the next tracker opens idle", () => {
    finishedRun();
    // What the hook's reset() does: clear storage first, then reset the state.
    clearTracker();
    const after = trackerReducer(loadTracker(), { type: "reset" });
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(after).toEqual(initialTracker);
    expect(loadTracker()).toEqual(initialTracker);
    expect(hasUnfinishedRun()).toBe(false);
  });

  it("start → discard → start again gives a brand-new run, not the old one", () => {
    const first = finishedRun();
    clearTracker(); // discard

    prepareFreshRun(); // "Start a run"
    const opened = loadTracker();
    expect(opened.status).toBe("idle");

    const second = play(opened, { type: "start", now: T0 + 3_600_000 });
    expect(second).toMatchObject({ status: "running", startedAt: T0 + 3_600_000, activeMs: 0, distanceM: 0, splits: [], segments: [[]] });
    expect(second.startedAt).not.toBe(first.startedAt);

    // It records on its own: only its fixes count, none of the first run's.
    const moved = play(second, ...fixes(T0 + 3_601_000, 3, 52).map((fix) => ({ type: "fix", fix }) as const));
    expect(moved.segments.flat()).toHaveLength(3);
    expect(moved.distanceM).toBeLessThan(30);
  });

  it('"Start a run" drops a finished-but-unsaved run even if discard never cleared it', () => {
    finishedRun(); // e.g. left over from before the fix
    prepareFreshRun();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(loadTracker().status).toBe("idle");
  });

  it('"Start a run" never throws away a run that is still going', () => {
    const running = play(initialTracker, { type: "start", now: T0 });
    prepareFreshRun();
    expect(loadTracker()).toEqual(running);

    const paused = play(running, { type: "pause", now: T0 + 30_000 });
    prepareFreshRun();
    expect(loadTracker()).toEqual(paused);
    expect(hasRunInProgress()).toBe(true);
  });

  it("treats unreadable stored data as no run", () => {
    localStorage.setItem(KEY, "{not json");
    expect(loadTracker()).toEqual(initialTracker);
    localStorage.setItem(KEY, JSON.stringify({ status: "finished" })); // missing segments
    expect(loadTracker()).toEqual(initialTracker);
  });
});
