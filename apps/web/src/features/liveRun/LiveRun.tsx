import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../../context/AuthContext";
import { runsApi } from "../../api/modules";
import { errorMessage } from "../../hooks/useResource";
import { formatDuration, formatPace, optionalNumber, optionalText } from "../../utils/format";
import { IconX } from "../../components/icons";
import { RouteMap } from "./RouteMap";
import { toRoutePoints } from "./geo";
import { useRunTracker, type GpsStatus } from "./useRunTracker";

const GPS_LABEL: Record<GpsStatus, string> = {
  waiting: "Finding GPS…",
  weak: "Weak GPS",
  good: "GPS ready",
  denied: "Location blocked",
  unavailable: "GPS unavailable",
};

function localDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const km = (m: number) => (m / 1000).toFixed(2);

const IconPlay = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 7 4.5z" />
  </svg>
);
const IconPause = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="6" y="4" width="4.5" height="16" rx="1.2" />
    <rect x="13.5" y="4" width="4.5" height="16" rx="1.2" />
  </svg>
);
const IconStop = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <rect x="5.5" y="5.5" width="13" height="13" rx="2.5" />
  </svg>
);
const IconCrosshair = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="7" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
  </svg>
);

/** Full-screen live run: track → review → save. */
export function LiveRun({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { token } = useAuth();
  const t = useRunTracker();
  const { state } = t;
  const [follow, setFollow] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const segments = useMemo(() => state.segments.map((seg) => seg.map((p) => [p.lat, p.lng] as [number, number])), [state.segments]);
  const current = useMemo(() => (t.lastFix ? { lat: t.lastFix.lat, lng: t.lastFix.lng, acc: t.lastFix.acc } : null), [t.lastFix]);

  if (state.status === "finished") {
    return (
      <div className="live">
        <RunReview
          token={token}
          tracker={t}
          segments={segments}
          onDiscard={() => {
            if (!window.confirm("Discard this run? It won't be saved.")) return;
            t.reset();
            onClose();
          }}
          onSaved={() => {
            t.reset();
            onSaved();
          }}
        />
      </div>
    );
  }

  const splitsWithPace = state.splits.map((s, i) => s - (state.splits[i - 1] ?? 0));

  return (
    <div className="live">
      <div className="live-map-wrap">
        <RouteMap className="live-map" segments={segments} current={current} follow={follow} onUserPan={() => setFollow(false)} />

        <div className="live-topbar">
          {state.status === "idle" ? (
            <button type="button" className="live-chip live-chip-btn" onClick={onClose} aria-label="Close">
              <IconX />
            </button>
          ) : (
            <span />
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <span className={`live-chip gps-${t.gps}`}>
              <i className="gps-dot" />
              {GPS_LABEL[t.gps]}
            </span>
            <button type="button" className="live-chip live-chip-btn" onClick={t.toggleVoice} aria-pressed={t.voice}>
              {t.voice ? "Voice on" : "Voice off"}
            </button>
          </div>
        </div>

        {!follow && (
          <button type="button" className="live-recenter" onClick={() => setFollow(true)} aria-label="Re-centre on my position">
            <IconCrosshair />
          </button>
        )}
      </div>

      <div className="live-panel">
        {t.gps === "denied" && (
          <div className="live-warn">Location is blocked for this site. Allow location in your browser settings, then reload.</div>
        )}
        {t.gps === "unavailable" && <div className="live-warn">Can't get a GPS signal. Live tracking needs HTTPS and a device with location.</div>}

        <div className="live-hero">
          <div className="live-distance num">{km(state.distanceM)}</div>
          <div className="live-distance-unit">kilometres</div>
        </div>

        <div className="live-stats">
          <div>
            <div className="v num">{formatDuration(t.elapsed)}</div>
            <div className="l">Time</div>
          </div>
          <div>
            <div className="v num">{t.currentPace ? formatDuration(t.currentPace) : "–:––"}</div>
            <div className="l">Pace /km</div>
          </div>
          <div>
            <div className="v num">{t.avgPace ? formatDuration(t.avgPace) : "–:––"}</div>
            <div className="l">Avg /km</div>
          </div>
        </div>

        {splitsWithPace.length > 0 && (
          <div className="live-splits" aria-label="Kilometre splits">
            {splitsWithPace.map((s, i) => (
              <span key={i}>
                <b>km {i + 1}</b> {formatDuration(s)}
              </span>
            ))}
          </div>
        )}

        <div className="live-controls">
          {state.status === "idle" && (
            <>
              <button type="button" className="live-btn live-btn-go" onClick={t.start} disabled={t.gps === "denied" || t.gps === "unavailable"}>
                <IconPlay />
                <span>Start</span>
              </button>
              <div className="live-hint">
                {t.gps === "good"
                  ? t.background
                    ? "Ready. Once you start, you can lock your phone."
                    : "Keep this screen open while you run. Apex keeps it awake."
                  : "GPS takes 10–40 seconds to lock on outdoors. Distance starts counting at “GPS ready”, so wait for it to catch your first metres."}
              </div>
            </>
          )}

          {state.status === "running" && (
            <button type="button" className="live-btn live-btn-pause" onClick={t.pause}>
              <IconPause />
              <span>Pause</span>
            </button>
          )}

          {state.status === "paused" && !confirmEnd && (
            <div className="live-row">
              <button type="button" className="live-btn live-btn-go" onClick={t.resume}>
                <IconPlay />
                <span>Resume</span>
              </button>
              <button type="button" className="live-btn live-btn-stop" onClick={() => setConfirmEnd(true)}>
                <IconStop />
                <span>Finish</span>
              </button>
            </div>
          )}

          {state.status === "paused" && confirmEnd && (
            <div className="live-confirm">
              <div>End this run?</div>
              <div className="live-row">
                <button type="button" className="btn btn-secondary" onClick={() => setConfirmEnd(false)}>
                  Not yet
                </button>
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => {
                    setConfirmEnd(false);
                    t.finish();
                  }}
                >
                  End run
                </button>
              </div>
            </div>
          )}

          {state.status !== "idle" && (
            <div className="live-hint">
              {t.background
                ? "You can lock your phone. Tracking keeps going."
                : t.wakeLockOn
                  ? "Screen will stay on."
                  : "Keep the screen on. Tracking stops if the phone locks."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Review & save ───────────────────────────────────────────────────

type Tracker = ReturnType<typeof useRunTracker>;

function RunReview({
  token,
  tracker,
  segments,
  onDiscard,
  onSaved,
}: {
  token: string | null;
  tracker: Tracker;
  segments: [number, number][][];
  onDiscard: () => void;
  onSaved: () => void;
}) {
  const { state } = tracker;
  const [form, setForm] = useState({ effort: "", route: "", weather: "", shoe: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const durationSec = Math.max(1, Math.round(state.activeMs / 1000));
  const distanceKm = Math.round(state.distanceM) / 1000;
  const splits = state.splits.map((s, i) => s - (state.splits[i - 1] ?? 0));
  const fastest = splits.length ? Math.min(...splits) : null;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || state.startedAt === null) return;
    if (distanceKm < 0.01) return setError("This run is too short to save (under 10 m). Discard it or keep tracking next time.");
    const effort = optionalNumber(form.effort);
    const route = optionalText(form.route);
    const weather = optionalText(form.weather);
    const shoe = optionalText(form.shoe);
    const notes = optionalText(form.notes);
    setBusy(true);
    setError(null);
    try {
      await runsApi.create(token, {
        date: localDate(state.startedAt),
        distanceKm,
        durationSec,
        routePoints: toRoutePoints(state.segments, state.startedAt),
        ...(effort !== undefined ? { effort } : {}),
        ...(route ? { route } : {}),
        ...(weather ? { weather } : {}),
        ...(shoe ? { shoe } : {}),
        ...(notes ? { notes } : {}),
      });
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="live-review">
      <div className="live-review-head">
        <div>
          <div className="hero-eyebrow">Run complete</div>
          <h1 className="hero-title" style={{ margin: "4px 0 0" }}>
            Nice work
          </h1>
        </div>
      </div>

      <RouteMap className="live-review-map" segments={segments} fit />

      <div className="live-stats live-stats-review">
        <div>
          <div className="v num">{distanceKm.toFixed(2)}</div>
          <div className="l">km</div>
        </div>
        <div>
          <div className="v num">{formatDuration(durationSec)}</div>
          <div className="l">Time</div>
        </div>
        <div>
          <div className="v num">{formatPace(state.distanceM >= 50 ? durationSec / distanceKm : null).replace(" /km", "")}</div>
          <div className="l">Avg /km</div>
        </div>
      </div>

      {splits.length > 0 && (
        <div className="live-split-table">
          {splits.map((s, i) => (
            <div key={i} className={s === fastest && splits.length > 1 ? "fastest" : undefined}>
              <span>km {i + 1}</span>
              <span className="bar">
                <i style={{ width: `${((fastest ?? s) / s) * 100}%` }} />
              </span>
              <span className="num">{formatDuration(s)}</span>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={save} className="form-grid live-form" data-pillar="running">
        <label className="field">
          Effort (1–10)
          <select value={form.effort} onChange={set("effort")}>
            <option value="">–</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Route name
          <input type="text" value={form.route} onChange={set("route")} placeholder="Park loop" />
        </label>
        <label className="field">
          Weather
          <input type="text" value={form.weather} onChange={set("weather")} placeholder="Cool, dry" />
        </label>
        <label className="field">
          Shoe
          <input type="text" value={form.shoe} onChange={set("shoe")} placeholder="Pegasus 41" />
        </label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>
          Notes
          <textarea rows={2} value={form.notes} onChange={set("notes")} placeholder="How did it feel?" />
        </label>
        {error && (
          <div role="alert" className="error" style={{ gridColumn: "1 / -1" }}>
            {error}
          </div>
        )}
        <div className="live-row" style={{ gridColumn: "1 / -1" }}>
          <button type="button" className="btn btn-secondary" onClick={onDiscard} disabled={busy}>
            Discard
          </button>
          <button type="submit" className="btn btn-accent" style={{ flex: 1 }} disabled={busy}>
            {busy ? "Saving…" : "Save run"}
          </button>
        </div>
      </form>
    </div>
  );
}
