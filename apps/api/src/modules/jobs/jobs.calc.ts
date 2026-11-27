// Jobs pipeline maths (D23): pure, so it's tested without a database (D19).
// Everything here is derived on read (D5); only the stage and its history
// are stored.

export const JOB_STAGES = ["SAVED", "APPLIED", "SCREENING", "INTERVIEWING", "OFFER", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export type JobStage = (typeof JOB_STAGES)[number];

/** Still in play: you're waiting on them or they on you. SAVED counts as a wishlist, not open. */
export const OPEN_STAGES: readonly JobStage[] = ["APPLIED", "SCREENING", "INTERVIEWING", "OFFER"];
export const CLOSED_STAGES: readonly JobStage[] = ["ACCEPTED", "REJECTED", "WITHDRAWN"];

export const isOpen = (stage: JobStage) => OPEN_STAGES.includes(stage);
export const isClosed = (stage: JobStage) => CLOSED_STAGES.includes(stage);

/** After this many days in APPLIED with no change, it's worth a follow-up. */
export const FOLLOW_UP_DAYS = 10;
const DAY = 24 * 60 * 60 * 1000;

export type InterviewLike = { id: string; scheduledAt: Date; outcome: "PENDING" | "PASSED" | "FAILED" | "CANCELLED" };
export type ApplicationLike = {
  id: string;
  company: string;
  role: string;
  stage: JobStage;
  stageChangedAt: Date;
  appliedAt: Date | null;
  interviews: InterviewLike[];
  stageChanges?: { stage: JobStage; at: Date }[];
};

export const daysBetween = (from: Date, to: Date) => Math.max(0, Math.floor((to.getTime() - from.getTime()) / DAY));

/** Interviews in date order, each with its round number (1-based, cancelled ones skipped). */
export function numberRounds<T extends InterviewLike>(interviews: T[]): (T & { round: number | null })[] {
  let n = 0;
  return [...interviews]
    .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())
    .map((i) => ({ ...i, round: i.outcome === "CANCELLED" ? null : ++n }));
}

/** The soonest pending interview at or after `now`. */
export function nextInterview<T extends InterviewLike>(interviews: T[], now: Date): T | null {
  return (
    interviews
      .filter((i) => i.outcome === "PENDING" && i.scheduledAt.getTime() >= now.getTime())
      .sort((a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime())[0] ?? null
  );
}

export const needsFollowUp = (a: Pick<ApplicationLike, "stage" | "stageChangedAt">, now: Date) =>
  a.stage === "APPLIED" && daysBetween(a.stageChangedAt, now) >= FOLLOW_UP_DAYS;

/**
 * What a stage change writes: the new stage and when, plus `appliedAt` the
 * first time an application reaches APPLIED or later (unless already set).
 */
export function stageChange(current: { stage: JobStage; appliedAt: Date | null }, next: JobStage, at: Date) {
  if (next === current.stage) return null;
  const reachedApplied = next !== "SAVED" && next !== "WITHDRAWN";
  return {
    stage: next,
    stageChangedAt: at,
    ...(reachedApplied && !current.appliedAt ? { appliedAt: at } : {}),
  };
}

/**
 * Pipeline summary for the Jobs page, the Coding & career card and the
 * dashboard (D22): counts by stage, what's open, the next interview, and a
 * response rate (applications that heard back, i.e. moved past APPLIED, out
 * of everything ever applied to).
 */
export function pipelineSummary<A extends ApplicationLike>(apps: A[], now: Date) {
  const byStage = Object.fromEntries(JOB_STAGES.map((s) => [s, 0])) as Record<JobStage, number>;
  for (const a of apps) byStage[a.stage] += 1;

  const open = apps.filter((a) => isOpen(a.stage));
  const upcoming = open
    .map((a) => ({ app: a, interview: nextInterview(a.interviews, now) }))
    .filter((x): x is { app: A; interview: A["interviews"][number] } => x.interview !== null)
    .sort((x, y) => x.interview.scheduledAt.getTime() - y.interview.scheduledAt.getTime());

  const applied = apps.filter((a) => a.appliedAt !== null || (a.stage !== "SAVED" && a.stage !== "WITHDRAWN"));
  const heardBack = applied.filter((a) => {
    if (a.stage !== "APPLIED" && a.stage !== "WITHDRAWN") return true;
    // Withdrawn after hearing back still counts as a response.
    return (a.stageChanges ?? []).some((c) => c.stage !== "SAVED" && c.stage !== "APPLIED" && c.stage !== "WITHDRAWN");
  });

  const next = upcoming[0];
  return {
    total: apps.length,
    open: open.length,
    saved: byStage.SAVED,
    byStage,
    interviewsUpcoming: upcoming.length,
    nextInterview: next
      ? { applicationId: next.app.id, company: next.app.company, role: next.app.role, interviewId: next.interview.id, scheduledAt: next.interview.scheduledAt }
      : null,
    offers: byStage.OFFER + byStage.ACCEPTED,
    followUps: apps.filter((a) => needsFollowUp(a, now)).length,
    responseRate: applied.length ? heardBack.length / applied.length : null,
  };
}
