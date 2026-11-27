import type { Application, ApplicationInput, InterviewKind, InterviewOutcome, JobStage, Listing, WorkMode } from "../../api/jobs";

// Pure helpers for the Jobs page (D23): lanes, next moves, labels and the add form.

export const STAGE_LABEL: Record<JobStage, string> = {
  SAVED: "Saved",
  APPLIED: "Applied",
  SCREENING: "Screening",
  INTERVIEWING: "Interviewing",
  OFFER: "Offer",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
};

export const KIND_LABEL: Record<InterviewKind, string> = {
  PHONE_SCREEN: "Phone screen",
  TECHNICAL: "Technical",
  TAKE_HOME: "Take-home",
  SYSTEM_DESIGN: "System design",
  BEHAVIOURAL: "Behavioural",
  ONSITE: "On-site",
  FINAL: "Final",
  OTHER: "Interview",
};

export const OUTCOME_LABEL: Record<InterviewOutcome, string> = { PENDING: "Upcoming", PASSED: "Passed", FAILED: "Didn't pass", CANCELLED: "Cancelled" };
export const WORK_MODE_LABEL: Record<WorkMode, string> = { ONSITE: "On-site", HYBRID: "Hybrid", REMOTE: "Remote" };

/** The funnel, left to right. Accepted, rejected and withdrawn share one "Closed" lane. */
export const LANES = ["SAVED", "APPLIED", "SCREENING", "INTERVIEWING", "OFFER", "CLOSED"] as const;
export type Lane = (typeof LANES)[number];
export const LANE_LABEL: Record<Lane, string> = { ...STAGE_LABEL, CLOSED: "Closed" } as Record<Lane, string>;

export const laneOf = (stage: JobStage): Lane => (stage === "ACCEPTED" || stage === "REJECTED" || stage === "WITHDRAWN" ? "CLOSED" : stage);

export function laneCounts(apps: Pick<Application, "stage">[]): Record<Lane, number> {
  const counts = Object.fromEntries(LANES.map((l) => [l, 0])) as Record<Lane, number>;
  for (const a of apps) counts[laneOf(a.stage)] += 1;
  return counts;
}

/**
 * Pipeline order: live applications first (soonest interview, then most
 * recently moved), then saved ones, then closed ones last.
 */
export function sortApplications<T extends Pick<Application, "stage" | "stageChangedAt"> & { nextInterview: { scheduledAt: string } | null }>(apps: T[]): T[] {
  const group = (a: T) => (laneOf(a.stage) === "CLOSED" ? 2 : a.stage === "SAVED" ? 1 : 0);
  const time = (iso: string) => new Date(iso).getTime();
  return [...apps].sort((a, b) => {
    if (group(a) !== group(b)) return group(a) - group(b);
    const ia = a.nextInterview ? time(a.nextInterview.scheduledAt) : Infinity;
    const ib = b.nextInterview ? time(b.nextInterview.scheduledAt) : Infinity;
    if (ia !== ib) return ia - ib;
    return time(b.stageChangedAt) - time(a.stageChangedAt);
  });
}

/** The likely next moves from a stage: the forward step first, then the exits. */
export function nextMoves(stage: JobStage): JobStage[] {
  switch (stage) {
    case "SAVED":
      return ["APPLIED", "WITHDRAWN"];
    case "APPLIED":
      return ["SCREENING", "INTERVIEWING", "REJECTED", "WITHDRAWN"];
    case "SCREENING":
      return ["INTERVIEWING", "REJECTED", "WITHDRAWN"];
    case "INTERVIEWING":
      return ["OFFER", "REJECTED", "WITHDRAWN"];
    case "OFFER":
      return ["ACCEPTED", "REJECTED", "WITHDRAWN"];
    default:
      return ["APPLIED"]; // reopen a closed one
  }
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today 14:00", "Tomorrow 09:30", "Tue 2 Dec, 10:00", or a past date. Local time. */
export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (sameDay(d, now)) return `Today ${time}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(d, tomorrow)) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

/** Just the day: "Today", "Tomorrow" or "Tue 2 Dec". */
export function formatDayOnly(iso: string, now = new Date()): string {
  return formatWhen(iso, now).replace(/^(Today|Tomorrow) .*$/, "$1").replace(/, [^,]*$/, "");
}

/** Just the time, e.g. "14:00". */
export const formatTime = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const formatRate = (rate: number | null) => (rate === null ? "–" : `${Math.round(rate * 100)}%`);

// ── Add form ────────────────────────────────────────────────────────────

export type ApplicationDraft = {
  company: string;
  role: string;
  stage: JobStage;
  location: string;
  workMode: WorkMode | "";
  url: string;
  salary: string;
  notes: string;
  listingKey: string;
};

export const emptyDraft = (): ApplicationDraft => ({ company: "", role: "", stage: "APPLIED", location: "", workMode: "", url: "", salary: "", notes: "", listingKey: "" });

/** A company from the feed becomes a saved application to fill the role into. */
export const draftFromListing = (l: Listing): ApplicationDraft => ({ ...emptyDraft(), company: l.name, url: l.url, stage: "SAVED", listingKey: l.key });

export function draftToInput(d: ApplicationDraft): { ok: true; input: ApplicationInput } | { ok: false; error: string } {
  const company = d.company.trim();
  const role = d.role.trim();
  if (!company) return { ok: false, error: "Add the company." };
  if (!role) return { ok: false, error: "Add the role." };
  const url = d.url.trim();
  if (url && !/^https?:\/\/\S+$/i.test(url)) return { ok: false, error: "The link needs to start with https://" };
  const input: ApplicationInput = { company, role, stage: d.stage };
  const opt = { location: d.location.trim(), url, salary: d.salary.trim(), notes: d.notes.trim(), listingKey: d.listingKey };
  for (const [k, v] of Object.entries(opt)) if (v) (input as Record<string, string>)[k] = v;
  if (d.workMode) input.workMode = d.workMode;
  return { ok: true, input };
}
