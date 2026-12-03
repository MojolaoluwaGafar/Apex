import { createContext, useContext } from "react";

/** Pages that always exist. Built-in areas appear in navigation only when not hidden. */
export const PAGES = [
  { id: "dashboard", label: "Dashboard", short: "Today" },
  { id: "running", label: "Running", short: "Run" },
  { id: "football", label: "Football", short: "Football" },
  { id: "recovery", label: "Recovery", short: "Recovery" },
  { id: "coding", label: "Coding", short: "Code" },
  { id: "habits", label: "Habits", short: "Habits" },
  { id: "finance", label: "Finance", short: "Money" },
  { id: "health", label: "Health", short: "Health" },
  { id: "jobs", label: "Jobs", short: "Jobs" },
  { id: "insights", label: "Insights", short: "Insights" },
] as const;

export type FixedPageId = (typeof PAGES)[number]["id"];

/** Fixed pages, the area management screens, onboarding (full screen), and one page per custom area (`area:<id>`). */
export type PageId = FixedPageId | "areas" | "new-area" | "onboarding" | "achievements" | "notifications" | `area:${string}`;

export const isFixedPage = (page: string): page is FixedPageId => PAGES.some((p) => p.id === page);

export const isPageId = (page: string): page is PageId =>
  isFixedPage(page) || page === "areas" || page === "new-area" || page === "onboarding" || page === "achievements" || page === "notifications" || /^area:.+/.test(page);

export const areaPage = (areaId: string): PageId => `area:${areaId}`;

/** The page currently on screen; lets shared components pick the pillar icon. */
export const CurrentPageContext = createContext<PageId>("dashboard");
export const useCurrentPage = () => useContext(CurrentPageContext);
