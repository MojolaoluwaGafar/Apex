import { useMemo, useRef, useState } from "react";
import type { FormEvent, RefObject } from "react";
import { useAuth } from "../context/AuthContext";
import { errorMessage, useResource } from "../hooks/useResource";
import { jobsApi, JOB_STAGES, type Application, type InterviewKind, type InterviewOutcome, type JobStage, type Listing, type WorkMode } from "../api/jobs";
import { Card, Columns, Empty, EntryList, EntryRow, ErrorText, Field, FormGrid, Loading, PageHeader, Pill, StatGrid, StatTile, SubmitRow } from "../components/ui";
import { IconArrowRight, IconPlus, IconX } from "../components/icons";
import { formatDay } from "../utils/format";
import {
  draftFromListing,
  draftToInput,
  emptyDraft,
  formatDayOnly,
  formatRate,
  formatTime,
  formatWhen,
  KIND_LABEL,
  LANE_LABEL,
  LANES,
  laneCounts,
  laneOf,
  nextMoves,
  OUTCOME_LABEL,
  plural,
  sortApplications,
  STAGE_LABEL,
  WORK_MODE_LABEL,
  type ApplicationDraft,
  type Lane,
} from "../features/jobs/pipeline";

const loadApps = (token: string) => jobsApi.list(token);
const loadSummary = (token: string) => jobsApi.summary(token);
const loadListings = (token: string) => jobsApi.listings(token);

const CLOSED_TONE: Partial<Record<JobStage, string>> = { ACCEPTED: "is-good", REJECTED: "is-bad", WITHDRAWN: "is-muted" };

function StagePill({ stage }: { stage: JobStage }) {
  return <span className={`stage-pill ${CLOSED_TONE[stage] ?? ""}`} data-lane={laneOf(stage)}>{STAGE_LABEL[stage]}</span>;
}

// ── One application, opened in the deck ───────────────────────────────

function ApplicationDetail({ app, onChanged }: { app: Application; onChanged: () => Promise<void> }) {
  const { token } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interview, setInterview] = useState({ kind: "TECHNICAL" as InterviewKind, when: "", with: "" });
  const [contact, setContact] = useState({ name: "", title: "", email: "" });

  const act = async (fn: () => Promise<unknown>) => {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const moves = nextMoves(app.stage);
  const addInterview = (e: FormEvent) => {
    e.preventDefault();
    if (!interview.when) return setError("Pick a date and time for the interview.");
    void act(async () => {
      await jobsApi.addInterview(token!, app.id, { kind: interview.kind, scheduledAt: new Date(interview.when).toISOString(), ...(interview.with.trim() ? { with: interview.with.trim() } : {}) });
      setInterview({ kind: "TECHNICAL", when: "", with: "" });
    });
  };
  const addContact = (e: FormEvent) => {
    e.preventDefault();
    if (!contact.name.trim()) return setError("Add the contact's name.");
    void act(async () => {
      await jobsApi.addContact(token!, app.id, {
        name: contact.name.trim(),
        ...(contact.title.trim() ? { title: contact.title.trim() } : {}),
        ...(contact.email.trim() ? { email: contact.email.trim() } : {}),
      });
      setContact({ name: "", title: "", email: "" });
    });
  };

  return (
    <div className="job-detail">
      <div className="job-moves" role="group" aria-label="Move to stage">
        {moves.map((s, i) => (
          <button key={s} type="button" className={i === 0 ? "btn btn-primary btn-sm" : "btn btn-secondary btn-sm"} disabled={busy} onClick={() => void act(() => jobsApi.update(token!, app.id, { stage: s }))}>
            {i === 0 && <IconArrowRight />} {STAGE_LABEL[s]}
          </button>
        ))}
        <select aria-label="Set stage" value={app.stage} disabled={busy} onChange={(e) => void act(() => jobsApi.update(token!, app.id, { stage: e.target.value as JobStage }))}>
          {JOB_STAGES.map((s) => (
            <option key={s} value={s}>{STAGE_LABEL[s]}</option>
          ))}
        </select>
      </div>
      {error && <ErrorText>{error}</ErrorText>}

      <div className="job-sections">
        <section>
          <h4>Timeline</h4>
          <ol className="job-timeline">
            {app.stageChanges.map((c) => (
              <li key={c.id} data-lane={laneOf(c.stage)}>
                <span>{STAGE_LABEL[c.stage]}</span>
                <time>{formatDay(c.at)}</time>
              </li>
            ))}
          </ol>
          {(app.url || app.salary || app.notes) && (
            <div className="job-facts">
              {app.salary && <div><b>Pay</b> {app.salary}</div>}
              {app.url && (
                <div>
                  <b>Link</b>{" "}
                  <a href={app.url} target="_blank" rel="noopener noreferrer">{app.listing?.name ?? new URL(app.url).hostname}</a>
                </div>
              )}
              {app.notes && <p>{app.notes}</p>}
            </div>
          )}
        </section>

        <section>
          <h4>Interviews</h4>
          {app.interviews.length === 0 && <p className="job-empty">No interviews yet.</p>}
          <ul className="job-list">
            {app.interviews.map((iv) => (
              <li key={iv.id} className={iv.outcome === "CANCELLED" ? "is-muted" : undefined}>
                <div className="job-list-main">
                  <span className="job-round">{iv.round ? `R${iv.round}` : "–"}</span>
                  <div>
                    <div className="job-list-title">{KIND_LABEL[iv.kind]}{iv.with ? ` · ${iv.with}` : ""}</div>
                    <div className="job-list-meta">{formatWhen(iv.scheduledAt)}</div>
                  </div>
                </div>
                <select
                  aria-label={`Outcome of ${KIND_LABEL[iv.kind]}`}
                  value={iv.outcome}
                  disabled={busy}
                  onChange={(e) => void act(() => jobsApi.updateInterview(token!, iv.id, { outcome: e.target.value as InterviewOutcome }))}
                >
                  {(Object.keys(OUTCOME_LABEL) as InterviewOutcome[]).map((o) => (
                    <option key={o} value={o}>{OUTCOME_LABEL[o]}</option>
                  ))}
                </select>
                <button type="button" className="icon-btn" aria-label="Remove interview" disabled={busy} onClick={() => void act(() => jobsApi.removeInterview(token!, iv.id))}>
                  <IconX />
                </button>
              </li>
            ))}
          </ul>
          <form className="job-mini-form" onSubmit={addInterview}>
            <select aria-label="Interview type" value={interview.kind} onChange={(e) => setInterview({ ...interview, kind: e.target.value as InterviewKind })}>
              {(Object.keys(KIND_LABEL) as InterviewKind[]).map((k) => (
                <option key={k} value={k}>{KIND_LABEL[k]}</option>
              ))}
            </select>
            <input type="datetime-local" aria-label="Interview date and time" value={interview.when} onChange={(e) => setInterview({ ...interview, when: e.target.value })} />
            <input type="text" aria-label="Interviewing with" placeholder="With (optional)" value={interview.with} onChange={(e) => setInterview({ ...interview, with: e.target.value })} />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
              <IconPlus /> Add round
            </button>
          </form>
        </section>

        <section>
          <h4>Contacts</h4>
          {app.contacts.length === 0 && <p className="job-empty">No contacts yet.</p>}
          <ul className="job-list">
            {app.contacts.map((c) => (
              <li key={c.id}>
                <div className="job-list-main">
                  <span className="job-avatar" aria-hidden>{c.name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <div className="job-list-title">{c.name}{c.title ? ` · ${c.title}` : ""}</div>
                    {c.email && <a className="job-list-meta" href={`mailto:${c.email}`}>{c.email}</a>}
                  </div>
                </div>
                <button type="button" className="icon-btn" aria-label={`Remove ${c.name}`} disabled={busy} onClick={() => void act(() => jobsApi.removeContact(token!, c.id))}>
                  <IconX />
                </button>
              </li>
            ))}
          </ul>
          <form className="job-mini-form" onSubmit={addContact}>
            <input type="text" aria-label="Contact name" placeholder="Name" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
            <input type="text" aria-label="Contact title" placeholder="Recruiter, hiring manager…" value={contact.title} onChange={(e) => setContact({ ...contact, title: e.target.value })} />
            <input type="email" aria-label="Contact email" placeholder="Email (optional)" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
              <IconPlus /> Add contact
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

// ── Add form ──────────────────────────────────────────────────────────

function AddApplication({ draft, setDraft, onSaved, formRef }: { draft: ApplicationDraft; setDraft: (d: ApplicationDraft) => void; onSaved: () => Promise<void>; formRef: RefObject<HTMLDivElement | null> }) {
  const { token } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof ApplicationDraft>(k: K, v: ApplicationDraft[K]) => setDraft({ ...draft, [k]: v });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const r = draftToInput(draft);
    if (!r.ok) return setError(r.error);
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      await jobsApi.create(token, r.input);
      setDraft(emptyDraft());
      await onSaved();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div ref={formRef}>
      <Card title={draft.listingKey ? `Track a role at ${draft.company}` : "Add an application"}>
        <FormGrid onSubmit={submit}>
          <Field label="Company">
            <input type="text" required value={draft.company} onChange={(e) => set("company", e.target.value)} placeholder="Anthropic" />
          </Field>
          <Field label="Role">
            <input type="text" required value={draft.role} onChange={(e) => set("role", e.target.value)} placeholder="Applied AI Engineer" />
          </Field>
          <Field label="Stage">
            <select value={draft.stage} onChange={(e) => set("stage", e.target.value as JobStage)}>
              {JOB_STAGES.map((s) => (
                <option key={s} value={s}>{STAGE_LABEL[s]}</option>
              ))}
            </select>
          </Field>
          <Field label="Work mode">
            <select value={draft.workMode} onChange={(e) => set("workMode", e.target.value as WorkMode | "")}>
              <option value="">Not sure</option>
              {(Object.keys(WORK_MODE_LABEL) as WorkMode[]).map((m) => (
                <option key={m} value={m}>{WORK_MODE_LABEL[m]}</option>
              ))}
            </select>
          </Field>
          <Field label="Location">
            <input type="text" value={draft.location} onChange={(e) => set("location", e.target.value)} placeholder="Lagos, London, remote…" />
          </Field>
          <Field label="Pay">
            <input type="text" value={draft.salary} onChange={(e) => set("salary", e.target.value)} placeholder="Range, if listed" />
          </Field>
          <Field label="Link" wide>
            <input type="url" value={draft.url} onChange={(e) => set("url", e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Notes" wide>
            <textarea rows={2} value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Referral, why it's a fit, what to prep" />
          </Field>
          <SubmitRow busy={busy} label={draft.stage === "SAVED" ? "Save for later" : "Add application"} error={error} />
        </FormGrid>
      </Card>
    </div>
  );
}

// ── Opportunities feed ────────────────────────────────────────────────

function Opportunities({ listings, onTrack }: { listings: Listing[]; onTrack: (l: Listing) => void }) {
  const [focus, setFocus] = useState<"ai" | "all">("ai");
  const shown = listings.filter((l) => focus === "all" || l.focus === "ai");
  return (
    <>
      <div className="feed-bar">
        <div className="segmented" role="radiogroup" aria-label="Show">
          {(["ai", "all"] as const).map((f) => (
            <button key={f} type="button" role="radio" aria-checked={focus === f} onClick={() => setFocus(f)}>
              {f === "ai" ? "AI roles" : "Everything"}
            </button>
          ))}
        </div>
        <p className="feed-note">Hand-picked places to find roles, not individual ads, so nothing here goes stale. Every link was checked when it was added.</p>
      </div>
      <div className="feed-grid">
        {shown.map((l) => (
          <article key={l.key} className="feed-card" data-focus={l.focus}>
            <div className="feed-card-top">
              <span className="feed-monogram" aria-hidden>{l.name.slice(0, 1)}</span>
              <span className="feed-kind">{l.kind === "company" ? "Careers page" : "Job board"}</span>
            </div>
            <h3>{l.name}</h3>
            <p>{l.blurb}</p>
            <div className="feed-tags">
              {l.tags.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <div className="feed-actions">
              <a className="btn btn-secondary btn-sm" href={l.url} target="_blank" rel="noopener noreferrer">
                Browse roles <IconArrowRight />
              </a>
              {l.kind === "company" && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onTrack(l)}>
                  <IconPlus /> Track a role
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

// ── Page ──────────────────────────────────────────────────────────────

export function JobsPage() {
  const { token } = useAuth();
  const apps = useResource(loadApps);
  const summary = useResource(loadSummary);
  const listings = useResource(loadListings);
  const [view, setView] = useState<"pipeline" | "feed">("pipeline");
  const [lane, setLane] = useState<Lane | "ALL">("ALL");
  const [draft, setDraft] = useState<ApplicationDraft>(emptyDraft);
  const formRef = useRef<HTMLDivElement>(null);

  const list = useMemo(() => sortApplications(apps.data ?? []), [apps.data]);
  const counts = useMemo(() => laneCounts(list), [list]);
  const shown = lane === "ALL" ? list : list.filter((a) => laneOf(a.stage) === lane);
  const s = summary.data;

  const refresh = async () => {
    await Promise.all([apps.reload(), summary.reload()]);
  };
  const remove = async (a: Application) => {
    if (!token || !window.confirm(`Delete ${a.role} at ${a.company}, with its interviews and contacts?`)) return;
    await jobsApi.remove(token, a.id);
    await refresh();
  };
  const track = (l: Listing) => {
    setDraft(draftFromListing(l));
    setView("pipeline");
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      formRef.current?.querySelectorAll("input")[1]?.focus({ preventScroll: true });
    });
  };

  return (
    <>
      <PageHeader title="Jobs" subtitle="Your applications, every interview round, and where to find the next role." />

      <StatGrid>
        <StatTile label="Open applications" value={s?.open ?? 0} hint={s?.saved ? `${s.saved} saved for later` : undefined} />
        <StatTile label="Next interview" value={s?.nextInterview ? formatDayOnly(s.nextInterview.scheduledAt) : "–"} hint={s?.nextInterview ? `${formatTime(s.nextInterview.scheduledAt)} · ${s.nextInterview.company}` : "None booked"} />
        <StatTile label="Offers" value={s?.offers ?? 0} />
        <StatTile label="Response rate" value={formatRate(s?.responseRate ?? null)} hint={s?.followUps ? `${plural(s.followUps, "application")} to follow up` : undefined} />
      </StatGrid>

      <div className="segmented" role="radiogroup" aria-label="View" style={{ alignSelf: "flex-start" }}>
        <button type="button" role="radio" aria-checked={view === "pipeline"} onClick={() => setView("pipeline")}>Pipeline</button>
        <button type="button" role="radio" aria-checked={view === "feed"} onClick={() => setView("feed")}>Opportunities</button>
      </div>

      {view === "pipeline" && (
        <Columns
          main={
            <Card title="Pipeline" aside={list.length ? plural(list.length, "application") : undefined}>
              <div className="lane-strip" role="radiogroup" aria-label="Filter by stage">
                <button type="button" role="radio" aria-checked={lane === "ALL"} className="lane" onClick={() => setLane("ALL")}>
                  <span className="lane-count">{list.length}</span>
                  <span className="lane-label">All</span>
                </button>
                {LANES.map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={lane === l} className="lane" data-lane={l} onClick={() => setLane(l)} disabled={counts[l] === 0 && lane !== l}>
                    <span className="lane-count">{counts[l]}</span>
                    <span className="lane-label">{LANE_LABEL[l]}</span>
                  </button>
                ))}
              </div>
              {apps.isLoading && !apps.data && <Loading />}
              {apps.error && <ErrorText>{apps.error}</ErrorText>}
              {apps.data && list.length === 0 && <Empty>No applications yet. Add one, or track a company from Opportunities.</Empty>}
              {list.length > 0 && shown.length === 0 && <Empty>Nothing in {LANE_LABEL[lane as Lane]}.</Empty>}
              <EntryList key={lane}>
                {shown.map((a) => (
                  <EntryRow
                    key={a.id}
                    title={
                      <span className="job-title">
                        <span className="job-role">{a.role}</span>
                        <span className="job-company">{a.company}</span>
                        <StagePill stage={a.stage} />
                        {a.needsFollowUp && <Pill tone="accent">FOLLOW UP</Pill>}
                      </span>
                    }
                    meta={[
                      a.nextInterview ? `Next: ${KIND_LABEL[a.nextInterview.kind]} · ${formatWhen(a.nextInterview.scheduledAt)}` : null,
                      a.workMode ? WORK_MODE_LABEL[a.workMode] : null,
                      a.location,
                      a.appliedAt ? `applied ${formatDay(a.appliedAt)}` : "not applied yet",
                      a.daysInStage > 0 ? `${plural(a.daysInStage, "day")} in ${STAGE_LABEL[a.stage].toLowerCase()}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    detail={<ApplicationDetail app={a} onChanged={refresh} />}
                    onDelete={() => void remove(a)}
                  />
                ))}
              </EntryList>
            </Card>
          }
          side={<AddApplication draft={draft} setDraft={setDraft} onSaved={refresh} formRef={formRef} />}
        />
      )}

      {view === "feed" && (
        <>
          {listings.error && <ErrorText>{listings.error}</ErrorText>}
          {listings.isLoading && !listings.data && <Loading />}
          {listings.data && <Opportunities listings={listings.data} onTrack={track} />}
        </>
      )}
    </>
  );
}

/** Coding & career's window onto Jobs (D22): a summary read, linking through. */
export function JobSearchCard({ onOpen }: { onOpen: () => void }) {
  const { data, error } = useResource(loadSummary);
  if (error || !data) return null;
  const next = data.nextInterview;
  return (
    <div data-pillar="jobs">
      <Card
        title="Job search"
        aside={
          <button type="button" className="link" onClick={onOpen}>
            Open Jobs <IconArrowRight />
          </button>
        }
      >
        {data.total === 0 ? (
          <Empty>Track applications and interviews in the Jobs pillar.</Empty>
        ) : (
          <div className="job-teaser">
            <div className="job-teaser-stat">
              <span className="num">{data.open}</span>
              <span>open application{data.open === 1 ? "" : "s"}</span>
            </div>
            {next ? (
              <div className="job-teaser-next">
                <span className="job-teaser-label">Next interview</span>
                <strong>{formatWhen(next.scheduledAt)}</strong>
                <span>{next.role} · {next.company}</span>
              </div>
            ) : (
              <div className="job-teaser-next">
                <span className="job-teaser-label">Next interview</span>
                <span>None booked yet</span>
              </div>
            )}
            {data.followUps > 0 && <Pill tone="accent">{plural(data.followUps, "follow-up")} due</Pill>}
          </div>
        )}
      </Card>
    </div>
  );
}
