import { apiRequest } from "./client";

// Jobs pillar (D22, D23): application pipeline + curated opportunities feed.

export const JOB_STAGES = ["SAVED", "APPLIED", "SCREENING", "INTERVIEWING", "OFFER", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export type JobStage = (typeof JOB_STAGES)[number];
export type WorkMode = "ONSITE" | "HYBRID" | "REMOTE";
export type InterviewKind = "PHONE_SCREEN" | "TECHNICAL" | "TAKE_HOME" | "SYSTEM_DESIGN" | "BEHAVIOURAL" | "ONSITE" | "FINAL" | "OTHER";
export type InterviewOutcome = "PENDING" | "PASSED" | "FAILED" | "CANCELLED";

export type Interview = {
  id: string;
  applicationId: string;
  kind: InterviewKind;
  scheduledAt: string;
  durationMin: number | null;
  outcome: InterviewOutcome;
  with: string | null;
  notes: string | null;
  round?: number | null;
};

export type Contact = { id: string; applicationId: string; name: string; title: string | null; email: string | null; phone: string | null; link: string | null; notes: string | null };

export type Application = {
  id: string;
  company: string;
  role: string;
  location: string | null;
  workMode: WorkMode | null;
  url: string | null;
  salary: string | null;
  listingKey: string | null;
  stage: JobStage;
  stageChangedAt: string;
  appliedAt: string | null;
  notes: string | null;
  createdAt: string;
  interviews: Interview[];
  contacts: Contact[];
  stageChanges: { id: string; stage: JobStage; at: string }[];
  nextInterview: Interview | null;
  daysInStage: number;
  needsFollowUp: boolean;
  listing: { key: string; name: string; url: string } | null;
};

export type Listing = { key: string; name: string; url: string; kind: "company" | "board"; focus: "ai" | "general"; tags: string[]; blurb: string };

export type JobsSummary = {
  total: number;
  open: number;
  saved: number;
  byStage: Record<JobStage, number>;
  interviewsUpcoming: number;
  nextInterview: { applicationId: string; company: string; role: string; interviewId: string; scheduledAt: string } | null;
  offers: number;
  followUps: number;
  responseRate: number | null;
};

export type ApplicationInput = {
  company: string;
  role: string;
  stage?: JobStage;
  appliedAt?: string;
  location?: string;
  workMode?: WorkMode;
  url?: string;
  salary?: string;
  listingKey?: string;
  notes?: string;
};
export type ApplicationPatch = Partial<{ [K in keyof Omit<ApplicationInput, "listingKey">]: ApplicationInput[K] | null }>;
export type InterviewInput = { kind?: InterviewKind; scheduledAt: string; durationMin?: number; outcome?: InterviewOutcome; with?: string; notes?: string };
export type ContactInput = { name: string; title?: string; email?: string; phone?: string; link?: string; notes?: string };

export const jobsApi = {
  summary: (token: string) => apiRequest<JobsSummary>("/jobs/summary", { token }),
  listings: (token: string) => apiRequest<Listing[]>("/jobs/listings", { token }),
  list: (token: string) => apiRequest<Application[]>("/jobs/applications", { token }),
  create: (token: string, body: ApplicationInput) => apiRequest<Application>("/jobs/applications", { method: "POST", token, body }),
  update: (token: string, id: string, body: ApplicationPatch) => apiRequest<Application>(`/jobs/applications/${id}`, { method: "PATCH", token, body }),
  remove: (token: string, id: string) => apiRequest<{ id: string }>(`/jobs/applications/${id}`, { method: "DELETE", token }),
  addInterview: (token: string, id: string, body: InterviewInput) => apiRequest<Interview>(`/jobs/applications/${id}/interviews`, { method: "POST", token, body }),
  updateInterview: (token: string, id: string, body: Partial<InterviewInput>) => apiRequest<Interview>(`/jobs/interviews/${id}`, { method: "PATCH", token, body }),
  removeInterview: (token: string, id: string) => apiRequest<{ id: string }>(`/jobs/interviews/${id}`, { method: "DELETE", token }),
  addContact: (token: string, id: string, body: ContactInput) => apiRequest<Contact>(`/jobs/applications/${id}/contacts`, { method: "POST", token, body }),
  removeContact: (token: string, id: string) => apiRequest<{ id: string }>(`/jobs/contacts/${id}`, { method: "DELETE", token }),
};
