import prisma from "../../database/prisma.js";
import { createApiError } from "../../shared/errors/ApiError.js";
import { daysBetween, needsFollowUp, nextInterview, numberRounds, pipelineSummary, type JobStage } from "./jobs.calc.js";
import { getListing } from "./jobs.listings.js";

export const applicationInclude = {
  interviews: { orderBy: { scheduledAt: "asc" } },
  contacts: { orderBy: { createdAt: "asc" } },
  stageChanges: { orderBy: { at: "asc" } },
} as const;

type Loaded = NonNullable<Awaited<ReturnType<typeof loadApplication>>>;

const loadApplication = (id: string) => prisma.jobApplication.findUnique({ where: { id }, include: applicationInclude });

export async function ownedApplication(userId: string, id: string) {
  const app = await loadApplication(id);
  if (!app || app.userId !== userId) throw createApiError(404, "Application not found");
  return app;
}

/** Adds the derived fields the web app shows (D5): rounds, next interview, days in stage, follow-up flag, listing. */
export function present(app: Loaded, now = new Date()) {
  const listing = app.listingKey ? getListing(app.listingKey) : undefined;
  return {
    ...app,
    interviews: numberRounds(app.interviews),
    nextInterview: nextInterview(app.interviews, now),
    daysInStage: daysBetween(app.stageChangedAt, now),
    needsFollowUp: needsFollowUp(app, now),
    listing: listing ? { key: listing.key, name: listing.name, url: listing.url } : null,
  };
}

/**
 * The one read other pillars use (D22): Coding & career's card and the
 * dashboard tile call this, never the Jobs tables directly.
 */
export async function jobsSummary(userId: string, now = new Date()) {
  const apps = await prisma.jobApplication.findMany({
    where: { userId },
    select: {
      id: true,
      company: true,
      role: true,
      stage: true,
      stageChangedAt: true,
      appliedAt: true,
      interviews: { select: { id: true, scheduledAt: true, outcome: true } },
      stageChanges: { select: { stage: true, at: true } },
    },
  });
  return pipelineSummary(apps as (typeof apps[number] & { stage: JobStage })[], now);
}
