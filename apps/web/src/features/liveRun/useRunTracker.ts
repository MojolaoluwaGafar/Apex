import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { averagePace, recentPace, type Fix } from "./geo";
import { clearTracker, elapsedSec, loadTracker, saveTracker, trackerReducer } from "./tracker";

export type GpsStatus = "waiting" | "weak" | "good" | "denied" | "unavailable";

const VOICE_KEY = "apex.liveRun.voice";

function readVoicePref(): boolean {
  try {
    return localStorage.getItem(VOICE_KEY) !== "off";
  } catch {
    return true;
  }
}

function speak(text: string) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    // Voice is a nice-to-have.
  }
}

function spokenDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} minute${m === 1 ? "" : "s"}${s ? ` ${s} second${s === 1 ? "" : "s"}` : ""}`;
}

/**
 * Live run tracking: GPS watch, run state machine, screen wake lock,
 * per-kilometre cues, and persistence across reloads.
 */
export function useRunTracker() {
  const [state, dispatch] = useReducer(trackerReducer, undefined, loadTracker);
  const [lastFix, setLastFix] = useState<Fix | null>(null);
  const [gpsError, setGpsError] = useState<"denied" | "unavailable" | null>(
    typeof navigator !== "undefined" && !("geolocation" in navigator) ? "unavailable" : null,
  );
  const [now, setNow] = useState(() => Date.now());
  const [wakeLockOn, setWakeLockOn] = useState(false);
  const [voice, setVoice] = useState(readVoicePref);

  // Persist every change so a reload or crash doesn't lose the run.
  useEffect(() => saveTracker(state), [state]);

  // GPS: watch from the moment the tracker is on screen, so there's a fix before Start.
  const active = state.status !== "finished";
  useEffect(() => {
    if (!active || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const fix: Fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy, t: pos.timestamp };
        setGpsError(null);
        setLastFix(fix);
        dispatch({ type: "fix", fix });
      },
      // Only a permission denial is final. Timeouts and "position unavailable"
      // happen transiently on phones; the fix-age check shows them as "waiting".
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGpsError("denied");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active]);

  // Clock tick for the timer and GPS freshness.
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  // Keep the screen on while running or paused; re-acquire when the tab is shown again.
  const wantsWakeLock = state.status === "running" || state.status === "paused";
  useEffect(() => {
    if (!wantsWakeLock || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        setWakeLockOn(true);
        sentinel.addEventListener("release", () => setWakeLockOn(false));
      } catch {
        setWakeLockOn(false);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => undefined);
      setWakeLockOn(false);
    };
  }, [wantsWakeLock]);

  // Buzz (and optionally speak) at each new kilometre.
  const announced = useRef(state.splits.length);
  useEffect(() => {
    const n = state.splits.length;
    if (n <= announced.current) {
      announced.current = n;
      return;
    }
    announced.current = n;
    navigator.vibrate?.([200, 100, 200]);
    if (voice) {
      const split = state.splits[n - 1]! - (state.splits[n - 2] ?? 0);
      speak(`${n} kilometre${n === 1 ? "" : "s"}. Split ${spokenDuration(split)}.`);
    }
  }, [state.splits, voice]);

  const toggleVoice = useCallback(() => {
    setVoice((v) => {
      try {
        localStorage.setItem(VOICE_KEY, v ? "off" : "on");
      } catch {
        // ignore
      }
      return !v;
    });
  }, []);

  const elapsed = elapsedSec(state, now);
  const fixAge = lastFix ? (now - lastFix.t) / 1000 : Infinity;
  const gps: GpsStatus = gpsError ?? (!lastFix || fixAge > 15 ? "waiting" : lastFix.acc > 30 ? "weak" : "good");
  const segment = state.segments[state.segments.length - 1];

  return {
    state,
    elapsed,
    gps,
    lastFix,
    wakeLockOn,
    voice,
    toggleVoice,
    currentPace: state.status === "running" && fixAge < 15 ? recentPace(segment) : null,
    avgPace: averagePace(state.distanceM, elapsed),
    start: () => dispatch({ type: "start", now: Date.now() }),
    pause: () => dispatch({ type: "pause", now: Date.now() }),
    resume: () => dispatch({ type: "resume", now: Date.now() }),
    finish: () => dispatch({ type: "finish", now: Date.now() }),
    reset: () => {
      clearTracker();
      dispatch({ type: "reset" });
    },
  };
}
