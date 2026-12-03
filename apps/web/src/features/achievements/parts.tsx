import { useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { achievementsApi, type Achievements, type Badge, type Challenge } from "../../api/achievements";
import { IconCheck, IconPlus, IconTrophy } from "../../components/icons";
import { ErrorText } from "../../components/ui";
import { badgeProgressLabel } from "./badges";

/** Level number with a bar towards the next level. */
export function LevelBar({ a }: { a: Achievements }) {
  const { level, to, progress } = a.level;
  return (
    <div className="level">
      <div className="level-badge" aria-hidden>
        {level}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="level-line">
          <span className="level-name">Level {level}</span>
          <span className="num">
            {a.points} / {to} pts
          </span>
        </div>
        <div className="progress" aria-label={`${a.points} of ${to} points to level ${level + 1}`} role="img">
          <span style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      </div>
    </div>
  );
}

export function BadgeRow({ b }: { b: Badge }) {
  return (
    <div className="badge-row">
      <span className={`medal medal-${b.tier}`} aria-hidden>
        <IconTrophy />
      </span>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
        <div className="badge-line">
          <span className="badge-name">{b.name}</span>
          <span className={b.tier ? "badge-tier" : "badge-tier muted"}>{b.tier ? b.tierName : "Not yet"}</span>
        </div>
        <div className="progress" aria-hidden>
          <span style={{ width: `${Math.round(b.progress * 100)}%` }} />
        </div>
        <div className="stat-hint">{badgeProgressLabel(b)}</div>
      </div>
    </div>
  );
}

/** This week's suggested challenges; accepting one adds it to this week's goals. */
export function ChallengeList({ challenges, onChange }: { challenges: Challenge[]; onChange: () => void }) {
  const { token } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accept = async (c: Challenge) => {
    if (!token) return;
    setBusy(c.key);
    setError(null);
    try {
      await achievementsApi.accept(token, c);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add that challenge.");
    } finally {
      setBusy(null);
    }
  };

  if (challenges.length === 0) return <p className="stat-hint">No challenges this week. Log a few things and some will appear.</p>;
  return (
    <div className="challenge-list">
      {challenges.map((c) => (
        <div key={c.key} className="challenge">
          <div style={{ minWidth: 0 }}>
            <div className="challenge-title">{c.title}</div>
            <div className="stat-hint">{c.reason}</div>
          </div>
          {c.accepted ? (
            <span className="challenge-done">
              <IconCheck /> In your goals
            </span>
          ) : (
            <button type="button" className="btn btn-secondary" disabled={busy !== null} onClick={() => accept(c)}>
              <IconPlus /> {busy === c.key ? "Adding…" : "Accept"}
            </button>
          )}
        </div>
      ))}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
