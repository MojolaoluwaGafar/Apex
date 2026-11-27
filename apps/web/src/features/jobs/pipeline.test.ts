// Jobs (D23): lanes, next moves, the add form and date labels.
import { describe, expect, it } from "vitest";
import type { Listing } from "../../api/jobs";
import { draftFromListing, draftToInput, emptyDraft, formatDayOnly, formatRate, formatWhen, laneCounts, laneOf, nextMoves, sortApplications } from "./pipeline";

describe("lanes", () => {
  it("folds accepted, rejected and withdrawn into Closed", () => {
    expect(["ACCEPTED", "REJECTED", "WITHDRAWN"].map((s) => laneOf(s as never))).toEqual(["CLOSED", "CLOSED", "CLOSED"]);
    expect(laneOf("INTERVIEWING")).toBe("INTERVIEWING");
  });

  it("counts applications per lane, with empty lanes at zero", () => {
    const counts = laneCounts([{ stage: "APPLIED" }, { stage: "APPLIED" }, { stage: "REJECTED" }, { stage: "OFFER" }]);
    expect(counts).toEqual({ SAVED: 0, APPLIED: 2, SCREENING: 0, INTERVIEWING: 0, OFFER: 1, CLOSED: 1 });
  });

  it("sorts live first (soonest interview leads), then saved, then closed", () => {
    const a = (id: string, stage: string, changed: string, interview?: string) => ({ id, stage: stage as never, stageChangedAt: changed, nextInterview: interview ? { scheduledAt: interview } : null });
    const sorted = sortApplications([
      a("rejected", "REJECTED", "2026-11-27"),
      a("saved", "SAVED", "2026-11-26"),
      a("applied-old", "APPLIED", "2026-11-01"),
      a("applied-new", "APPLIED", "2026-11-20"),
      a("interview-later", "INTERVIEWING", "2026-11-02", "2026-12-05T10:00:00Z"),
      a("interview-soon", "SCREENING", "2026-11-03", "2026-11-28T10:00:00Z"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["interview-soon", "interview-later", "applied-new", "applied-old", "saved", "rejected"]);
  });

  it("offers the forward move first, and a way back for closed ones", () => {
    expect(nextMoves("APPLIED")[0]).toBe("SCREENING");
    expect(nextMoves("INTERVIEWING")[0]).toBe("OFFER");
    expect(nextMoves("REJECTED")).toEqual(["APPLIED"]);
  });
});

describe("add form", () => {
  it("needs a company and a role, and an http(s) link if any", () => {
    expect(draftToInput({ ...emptyDraft(), role: "ML Engineer" })).toEqual({ ok: false, error: "Add the company." });
    expect(draftToInput({ ...emptyDraft(), company: "Lab" })).toEqual({ ok: false, error: "Add the role." });
    expect(draftToInput({ ...emptyDraft(), company: "Lab", role: "R", url: "lab.ai/jobs" }).ok).toBe(false);
  });

  it("trims, and leaves out empty optional fields", () => {
    const r = draftToInput({ ...emptyDraft(), company: "  Lab ", role: " AI Engineer ", workMode: "REMOTE", salary: " $150k " });
    expect(r).toEqual({ ok: true, input: { company: "Lab", role: "AI Engineer", stage: "APPLIED", workMode: "REMOTE", salary: "$150k" } });
  });

  it("a company from the feed becomes a saved draft linked to its listing", () => {
    const l: Listing = { key: "anthropic", name: "Anthropic", url: "https://www.anthropic.com/careers", kind: "company", focus: "ai", tags: [], blurb: "" };
    expect(draftFromListing(l)).toMatchObject({ company: "Anthropic", stage: "SAVED", listingKey: "anthropic", url: l.url, role: "" });
  });
});

describe("labels", () => {
  it("says Today and Tomorrow for near interviews", () => {
    const now = new Date(2026, 10, 27, 9, 0);
    expect(formatWhen(new Date(2026, 10, 27, 15, 0).toISOString(), now)).toMatch(/^Today /);
    expect(formatWhen(new Date(2026, 10, 28, 10, 0).toISOString(), now)).toMatch(/^Tomorrow /);
    expect(formatWhen(new Date(2026, 11, 2, 10, 0).toISOString(), now)).not.toMatch(/^(Today|Tomorrow)/);
  });

  it("drops the time for day-only labels", () => {
    const now = new Date(2026, 10, 27, 9, 0);
    expect(formatDayOnly(new Date(2026, 10, 28, 10, 0).toISOString(), now)).toBe("Tomorrow");
    const later = formatDayOnly(new Date(2026, 11, 2, 10, 0).toISOString(), now);
    expect(later).not.toMatch(/\d{1,2}:\d{2}/);
    expect(later).toMatch(/2/);
  });

  it("shows a response rate as a percentage, or a dash with no data", () => {
    expect(formatRate(0.714)).toBe("71%");
    expect(formatRate(null)).toBe("–");
  });
});
