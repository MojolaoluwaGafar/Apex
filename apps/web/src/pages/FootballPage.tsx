import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { footballApi } from "../api/modules";
import type { ClubStage, SessionType } from "../api/modules";
import { errorMessage, useResource } from "../hooks/useResource";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, Pill, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { formatDay, optionalNumber, optionalText, todayInput } from "../utils/format";
import { colors } from "../styles/tokens";

const loadSessions = (token: string) => footballApi.sessions.list(token);
const loadStats = (token: string) => footballApi.sessions.stats(token);
const loadProgress = (token: string) => footballApi.progress.list(token);

const STAGES: ClubStage[] = ["CONTACTED", "TRIAL", "OFFER", "SIGNED", "REJECTED"];
const stageLabel = (s: ClubStage) => s.charAt(0) + s.slice(1).toLowerCase();

const emptySession = {
  date: todayInput(),
  type: "TRAINING" as SessionType,
  minutes: "",
  position: "",
  opponent: "",
  goals: "",
  assists: "",
  chances: "",
  tackles: "",
  rating: "",
  coachFeedback: "",
  clipUrl: "",
  notes: "",
};

export function FootballPage() {
  const { token } = useAuth();
  const sessions = useResource(loadSessions);
  const stats = useResource(loadStats);
  const progress = useResource(loadProgress);
  const [form, setForm] = useState(emptySession);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [club, setClub] = useState({ club: "", stage: "TRIAL" as ClubStage, date: todayInput(), notes: "" });
  const [clubError, setClubError] = useState<string | null>(null);

  const set = (key: keyof typeof emptySession) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const refresh = () => Promise.all([sessions.reload(), stats.reload()]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    const minutes = optionalNumber(form.minutes);
    if (minutes === undefined) return setFormError("Enter how many minutes you played or trained.");

    const numbers = Object.fromEntries(
      (["goals", "assists", "chances", "tackles", "rating"] as const)
        .map((k) => [k, optionalNumber(form[k])] as const)
        .filter(([, v]) => v !== undefined),
    );
    const texts = Object.fromEntries(
      (["position", "opponent", "coachFeedback", "clipUrl", "notes"] as const)
        .map((k) => [k, optionalText(form[k])] as const)
        .filter(([, v]) => v !== undefined),
    );

    setBusy(true);
    setFormError(null);
    try {
      await footballApi.sessions.create(token, { date: form.date, type: form.type, minutes, ...numbers, ...texts });
      setForm({ ...emptySession, date: form.date, type: form.type, position: form.position });
      await refresh();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleClubSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setClubError(null);
    try {
      const notes = optionalText(club.notes);
      await footballApi.progress.create(token, { club: club.club, stage: club.stage, date: club.date, ...(notes ? { notes } : {}) });
      setClub({ club: "", stage: "TRIAL", date: todayInput(), notes: "" });
      await progress.reload();
    } catch (err) {
      setClubError(errorMessage(err));
    }
  };

  const remove = async (kind: "session" | "progress", id: string) => {
    if (!token || !window.confirm("Delete this entry?")) return;
    if (kind === "session") {
      await footballApi.sessions.remove(token, id);
      await refresh();
    } else {
      await footballApi.progress.remove(token, id);
      await progress.reload();
    }
  };

  const s = stats.data;
  const isMatch = form.type === "MATCH";

  return (
    <>
      <PageHeader title="Football" subtitle="Training load, match performance and your path to a club." />

      <StatGrid>
        <StatTile label="This week" value={s?.sessionsThisWeek ?? 0} unit="sessions" />
        <StatTile label="Matches" value={s?.matches ?? 0} hint={s ? `${s.matchMinutes} minutes played` : undefined} />
        <StatTile label="Goals · assists" value={`${s?.goals ?? 0} · ${s?.assists ?? 0}`} />
        <StatTile label="Avg rating" value={s?.avgRating ?? "–"} unit={s?.avgRating ? "/10" : undefined} />
        <StatTile label="G+A per 90" value={s?.contributionsPer90 ?? "–"} hint="Matches only" />
      </StatGrid>

      <Columns
        main={
          <>
            <Card title="Session history">
              {sessions.isLoading && !sessions.data && <Loading />}
              {sessions.error && <ErrorText>{sessions.error}</ErrorText>}
              {sessions.data?.length === 0 && <Empty>No sessions yet.</Empty>}
              <EntryList>
              {sessions.data?.map((x) => (
                <EntryRow
                  key={x.id}
                  title={
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <Pill tone={x.type === "MATCH" ? "accent" : "neutral"}>{x.type === "MATCH" ? "MATCH" : "TRAINING"}</Pill>
                      {x.type === "MATCH" && x.opponent ? `vs ${x.opponent}` : `${x.minutes} min`}
                      {x.rating !== null && <span>· {x.rating}/10</span>}
                    </span>
                  }
                  meta={[
                    formatDay(x.date),
                    x.type === "MATCH" ? `${x.minutes} min` : null,
                    x.position,
                    x.goals || x.assists ? `${x.goals}G ${x.assists}A` : null,
                    x.chances ? `${x.chances} chance${x.chances === 1 ? "" : "s"}` : null,
                    x.tackles ? `${x.tackles} tackle${x.tackles === 1 ? "" : "s"}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  detail={
                    x.coachFeedback || x.notes || x.clipUrl ? (
                      <>
                        {[x.coachFeedback ? `Coach: ${x.coachFeedback}` : null, x.notes].filter(Boolean).join("\n")}
                        {x.clipUrl && (
                          <div>
                            <a href={x.clipUrl} target="_blank" rel="noreferrer" style={{ color: colors.accentText, fontWeight: 600 }}>
                              Watch clip
                            </a>
                          </div>
                        )}
                      </>
                    ) : null
                  }
                  onDelete={() => remove("session", x.id)}
                />
              ))}
              </EntryList>
            </Card>

            <Card title="Club & trial progress">
              {progress.data?.length === 0 && <Empty>Track clubs you've contacted, trials and offers here.</Empty>}
              <EntryList>
              {progress.data?.map((p) => (
                <EntryRow
                  key={p.id}
                  title={
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      {p.club} <Pill tone={p.stage === "SIGNED" || p.stage === "OFFER" ? "accent" : "neutral"}>{stageLabel(p.stage).toUpperCase()}</Pill>
                    </span>
                  }
                  meta={formatDay(p.date)}
                  detail={p.notes}
                  onDelete={() => remove("progress", p.id)}
                />
              ))}
              </EntryList>
              <FormGrid onSubmit={handleClubSubmit}>
                <Field label="Club">
                  <input type="text" required value={club.club} onChange={(e) => setClub({ ...club, club: e.target.value })} />
                </Field>
                <Field label="Stage">
                  <select value={club.stage} onChange={(e) => setClub({ ...club, stage: e.target.value as ClubStage })}>
                    {STAGES.map((st) => (
                      <option key={st} value={st}>{stageLabel(st)}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Date">
                  <input type="date" required value={club.date} onChange={(e) => setClub({ ...club, date: e.target.value })} />
                </Field>
                <Field label="Notes" wide>
                  <input type="text" value={club.notes} onChange={(e) => setClub({ ...club, notes: e.target.value })} />
                </Field>
                <SubmitRow busy={false} label="Add update" error={clubError} />
              </FormGrid>
            </Card>
          </>
        }
        side={
          <Card title="Log a session">
            <FormGrid onSubmit={handleSubmit}>
              <Field label="Type">
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as SessionType })}>
                  <option value="TRAINING">Training</option>
                  <option value="MATCH">Match</option>
                </select>
              </Field>
              <Field label="Date">
                <input type="date" required value={form.date} onChange={set("date")} />
              </Field>
              <Field label="Minutes">
                <input type="number" min="0" required value={form.minutes} onChange={set("minutes")} placeholder="90" />
              </Field>
              <Field label="Position">
                <input type="text" value={form.position} onChange={set("position")} placeholder="CM" />
              </Field>
              {isMatch && (
                <Field label="Opponent" wide>
                  <input type="text" value={form.opponent} onChange={set("opponent")} />
                </Field>
              )}
              <Field label="Goals">
                <input type="number" min="0" value={form.goals} onChange={set("goals")} />
              </Field>
              <Field label="Assists">
                <input type="number" min="0" value={form.assists} onChange={set("assists")} />
              </Field>
              <Field label="Chances created">
                <input type="number" min="0" value={form.chances} onChange={set("chances")} />
              </Field>
              <Field label="Tackles">
                <input type="number" min="0" value={form.tackles} onChange={set("tackles")} />
              </Field>
              <Field label="Rating (1–10)">
                <input type="number" min="1" max="10" step="0.5" value={form.rating} onChange={set("rating")} />
              </Field>
              <Field label="Clip URL">
                <input type="url" value={form.clipUrl} onChange={set("clipUrl")} placeholder="https://" />
              </Field>
              <Field label="Coach feedback" wide>
                <textarea rows={2} value={form.coachFeedback} onChange={set("coachFeedback")} />
              </Field>
              <Field label="Notes" wide>
                <textarea rows={2} value={form.notes} onChange={set("notes")} />
              </Field>
              <SubmitRow busy={busy} label="Save session" error={formError} />
            </FormGrid>
          </Card>
        }
      />
    </>
  );
}
