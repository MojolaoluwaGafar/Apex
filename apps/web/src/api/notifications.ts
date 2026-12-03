import { apiRequest } from "./client";

// Notifications (D26): one shared reminder service for every pillar.

export const KINDS = ["meds", "tasks", "habits", "interviews", "appointments", "budgets", "savings", "followups"] as const;
export type Kind = (typeof KINDS)[number];

export type Reminder = { key: string; kind: Kind; title: string; body: string; page: string; startsAt?: string };
/** A real moment (`at`, ISO) or a time of day on the device's own clock. */
export type When = { at: string } | { date: string; time: string };
export type Scheduled = Reminder & { when: When };

export type Prefs = {
  kinds: Record<Kind, boolean>;
  taskTime: string;
  habitTime: string;
  medStart: string;
  medEnd: string;
  leadMinutes: number;
};

export type Notifications = { inbox: Reminder[]; schedule: Scheduled[]; prefs: Prefs };

/** The device's local date and time as "YYYY-MM-DDTHH:MM", so "today" is the user's today. */
export function localNow(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const notificationsApi = {
  get: (token: string) => apiRequest<Notifications>(`/notifications?local=${encodeURIComponent(localNow())}`, { token }),
  dismiss: (token: string, keys: string[]) => apiRequest<{ dismissed: number }>("/notifications/dismiss", { method: "POST", token, body: { keys } }),
  updatePrefs: (token: string, patch: Partial<Omit<Prefs, "kinds">> & { kinds?: Partial<Record<Kind, boolean>> }) =>
    apiRequest<Prefs>("/notifications/prefs", { method: "PATCH", token, body: patch }),
};
