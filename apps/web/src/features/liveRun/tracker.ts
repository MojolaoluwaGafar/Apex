import { acceptFix, haversine, type Fix } from "./geo";

// State machine for a live run. Pure and serialisable, so it can be saved to
// localStorage on every change and restored after a reload or crash.

export type RunStatus = "idle" | "running" | "paused" | "finished";

export type TrackerState = {
  status: RunStatus;
  /** Wall-clock ms when the run started. */
  startedAt: number | null;
  /** Active (unpaused) time accumulated before the current running stretch. */
  activeMs: number;
  /** Wall-clock ms when the current running stretch began; null when not running. */
  resumedAt: number | null;
  /** One segment per running stretch; pauses split the route. */
  segments: Fix[][];
  distanceM: number;
  /** Active seconds elapsed at each completed kilometre. */
  splits: number[];
};

export type TrackerAction =
  | { type: "start"; now: number }
  | { type: "pause"; now: number }
  | { type: "resume"; now: number }
  | { type: "finish"; now: number }
  | { type: "fix"; fix: Fix }
  | { type: "reset" };

export const initialTracker: TrackerState = {
  status: "idle",
  startedAt: null,
  activeMs: 0,
  resumedAt: null,
  segments: [],
  distanceM: 0,
  splits: [],
};

/** Active seconds so far (excludes pauses). */
export function elapsedSec(s: TrackerState, now: number): number {
  return (s.activeMs + (s.resumedAt !== null ? Math.max(0, now - s.resumedAt) : 0)) / 1000;
}

export function trackerReducer(s: TrackerState, a: TrackerAction): TrackerState {
  switch (a.type) {
    case "start":
      if (s.status !== "idle") return s;
      return { ...initialTracker, status: "running", startedAt: a.now, resumedAt: a.now, segments: [[]] };

    case "pause":
      if (s.status !== "running" || s.resumedAt === null) return s;
      return { ...s, status: "paused", activeMs: s.activeMs + (a.now - s.resumedAt), resumedAt: null };

    case "resume":
      if (s.status !== "paused") return s;
      return { ...s, status: "running", resumedAt: a.now, segments: [...s.segments, []] };

    case "finish": {
      if (s.status !== "running" && s.status !== "paused") return s;
      const activeMs = s.resumedAt !== null ? s.activeMs + (a.now - s.resumedAt) : s.activeMs;
      return { ...s, status: "finished", activeMs, resumedAt: null };
    }

    case "fix": {
      if (s.status !== "running" || s.resumedAt === null) return s;
      // Ignore cached fixes from before this running stretch began.
      if (a.fix.t < s.resumedAt - 2000) return s;
      const segments = s.segments.length ? s.segments : [[]];
      const seg = segments[segments.length - 1]!;
      const prev = seg[seg.length - 1];
      if (!acceptFix(prev, a.fix)) return s;

      const nextSegments = [...segments.slice(0, -1), [...seg, a.fix]];
      if (!prev) return { ...s, segments: nextSegments };

      const d = haversine(prev, a.fix);
      const distanceM = s.distanceM + d;

      // Record a split for each kilometre boundary crossed, interpolating the time.
      const splits = [...s.splits];
      const atPrev = (s.activeMs + Math.max(0, prev.t - s.resumedAt)) / 1000;
      const atFix = (s.activeMs + Math.max(0, a.fix.t - s.resumedAt)) / 1000;
      while (distanceM >= (splits.length + 1) * 1000) {
        const boundary = (splits.length + 1) * 1000;
        const frac = (boundary - s.distanceM) / d;
        splits.push(atPrev + frac * (atFix - atPrev));
      }

      return { ...s, segments: nextSegments, distanceM, splits };
    }

    case "reset":
      return initialTracker;
  }
}

// ── Persistence ─────────────────────────────────────────────────────

const STORAGE_KEY = "apex.liveRun";

export function loadTracker(): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialTracker;
    const parsed = JSON.parse(raw) as TrackerState;
    return parsed && typeof parsed.status === "string" && Array.isArray(parsed.segments) ? parsed : initialTracker;
  } catch {
    return initialTracker;
  }
}

export function saveTracker(s: TrackerState) {
  try {
    if (s.status === "idle") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Storage full or blocked: tracking still works, it just won't survive a reload.
  }
}

/**
 * Drops the stored run right away. Discard and save call this directly rather
 * than relying on the persist effect: the tracker usually unmounts in the same
 * event, so the effect never sees the idle state and the old run would linger.
 */
export function clearTracker() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: nothing was stored either.
  }
}

/** True if a run is still in progress (running or paused) in this browser. */
export function hasRunInProgress(): boolean {
  const s = loadTracker().status;
  return s === "running" || s === "paused";
}

/**
 * Called by "Start a run": drops any leftover finished-but-unsaved run so the
 * tracker opens fresh, but never a run that's still running or paused.
 */
export function prepareFreshRun() {
  if (!hasRunInProgress()) clearTracker();
}

/** True if a run was left in progress or finished but unsaved in this browser. */
export function hasUnfinishedRun(): boolean {
  return loadTracker().status !== "idle";
}
