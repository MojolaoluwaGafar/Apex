// One reminder service for every pillar (D26). Pillars don't send anything:
// these pure rules read their data and say what deserves attention now (the
// in-app inbox) and what to remind about over the next days (the schedule the
// phone turns into system notifications). Only dismissals are stored.
//
// Times: the server doesn't know the user's timezone, so the client sends its
// local date and time. Reminders tied to a time of day ("08:00 dose") are
// returned as local wall-clock { date, time } for the device to place;
// reminders tied to a real moment (an interview) are returned as an instant.

import { z } from "zod";
import { addDays, toDateKey } from "../../shared/utils/dates.js";
import { dosesDue } from "../health/health.calc.js";

export const KINDS = ["tasks", "meds", "habits", "interviews", "appointments", "budgets", "followups", "savings"] as const;
export type Kind = (typeof KINDS)[number];

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, 24-hour");

export const prefsSchema = z.object({
  kinds: z.object(Object.fromEntries(KINDS.map((k) => [k, z.boolean()])) as Record<Kind, z.ZodBoolean>).partial(),
  taskTime: hhmm,
  habitTime: hhmm,
  medStart: hhmm,
  medEnd: hhmm,
  /** How long before an interview or appointment to remind, in minutes. */
  leadMinutes: z.number().int().min(0).max(24 * 60),
});
export type Prefs = { kinds: Record<Kind, boolean> } & Omit<z.infer<typeof prefsSchema>, "kinds">;

export const DEFAULT_PREFS: Prefs = {
  kinds: Object.fromEntries(KINDS.map((k) => [k, true])) as Record<Kind, boolean>,
  taskTime: "09:00",
  habitTime: "20:00",
  medStart: "08:00",
  medEnd: "20:00",
  leadMinutes: 60,
};

/** Stored prefs merged over the defaults; anything malformed falls back. */
export function readPrefs(stored: unknown): Prefs {
  const parsed = prefsSchema.partial().safeParse(stored ?? {});
  const p = parsed.success ? parsed.data : {};
  const kinds = Object.fromEntries(KINDS.map((k) => [k, p.kinds?.[k] ?? DEFAULT_PREFS.kinds[k]])) as Record<Kind, boolean>;
  return {
    kinds,
    taskTime: p.taskTime ?? DEFAULT_PREFS.taskTime,
    habitTime: p.habitTime ?? DEFAULT_PREFS.habitTime,
    medStart: p.medStart ?? DEFAULT_PREFS.medStart,
    medEnd: p.medEnd ?? DEFAULT_PREFS.medEnd,
    leadMinutes: p.leadMinutes ?? DEFAULT_PREFS.leadMinutes,
  };
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** n doses spread evenly from medStart to medEnd: 1 → [start], 2 → [start, end], 3 → [start, mid, end]. */
export function doseTimes(n: number, start: string, end: string): string[] {
  if (n <= 0) return [];
  const a = toMin(start);
  const b = Math.max(toMin(end), a);
  if (n === 1) return [fromMin(a)];
  return Array.from({ length: n }, (_, i) => fromMin(Math.round(a + ((b - a) * i) / (n - 1))));
}

export type When = { at: string } | { date: string; time: string };
export type Reminder = {
  key: string;
  kind: Kind;
  title: string;
  body: string;
  /** The web page that deals with it. */
  page: string;
  /** For interviews and appointments: when it starts (ISO), for the client to format. */
  startsAt?: string;
};
export type Scheduled = Reminder & { when: When };

export type Facts = {
  tasks: { id: string; title: string; dueDate: Date | null }[];
  meds: { id: string; name: string; timesPerDay: number; startDate: Date; endDate: Date | null; archivedAt: Date | null; takenToday: number }[];
  habits: { total: number; doneToday: number };
  interviews: { id: string; company: string; scheduledAt: Date }[];
  appointments: { id: string; title: string; startsAt: Date }[];
  budgets: { id: string; name: string; ratio: number }[];
  followUps: { id: string; company: string; role: string; since: Date }[];
  /** Auto-saves set to REMIND: the amount (already formatted) and every date from the next one up to a week ahead. */
  savings: { id: string; name: string; amount: string; dates: string[] }[];
};

/** The client's local date and time, e.g. { date: "2026-12-04", time: "09:15" }. */
export type LocalNow = { date: string; time: string };

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What deserves attention right now. */
export function buildInbox(f: Facts, prefs: Prefs, local: LocalNow, now: Date, dismissed: ReadonlySet<string>): Reminder[] {
  const out: Reminder[] = [];
  const on = prefs.kinds;
  const today = local.date;
  const soon = now.getTime() + 24 * 3600_000;

  if (on.meds) {
    for (const m of f.meds) {
      const left = dosesDue(m, day(today)) - m.takenToday;
      if (left > 0) out.push({ key: `med:${m.id}:${today}`, kind: "meds", title: m.name, body: `${plural(left, "dose")} left today`, page: "health" });
    }
  }
  if (on.interviews) {
    for (const i of f.interviews) {
      const t = i.scheduledAt.getTime();
      if (t >= now.getTime() && t <= soon) out.push({ key: `interview:${i.id}`, kind: "interviews", title: `Interview with ${i.company}`, body: "Interview", page: "jobs", startsAt: i.scheduledAt.toISOString() });
    }
  }
  if (on.appointments) {
    for (const a of f.appointments) {
      const t = a.startsAt.getTime();
      if (t >= now.getTime() && t <= soon) out.push({ key: `appt:${a.id}`, kind: "appointments", title: a.title, body: "Appointment", page: "health", startsAt: a.startsAt.toISOString() });
    }
  }
  if (on.tasks) {
    for (const t of f.tasks) {
      if (!t.dueDate) continue;
      const due = toDateKey(t.dueDate);
      if (due > today) continue;
      out.push({ key: `task:${t.id}`, kind: "tasks", title: t.title, body: due === today ? "Due today" : `Overdue since ${due}`, page: "dashboard" });
    }
  }
  if (on.habits && f.habits.total > f.habits.doneToday && local.time >= prefs.habitTime) {
    const left = f.habits.total - f.habits.doneToday;
    out.push({ key: `habits:${today}`, kind: "habits", title: `${plural(left, "habit")} left today`, body: "Check them off before the day ends.", page: "habits" });
  }
  if (on.budgets) {
    for (const b of f.budgets) {
      if (b.ratio < 0.9) continue;
      const level = b.ratio >= 1 ? "over" : "90";
      out.push({
        key: `budget:${b.id}:${today.slice(0, 7)}:${level}`,
        kind: "budgets",
        title: `${b.name} budget`,
        body: b.ratio >= 1 ? `Over budget (${Math.round(b.ratio * 100)}%)` : `${Math.round(b.ratio * 100)}% used this month`,
        page: "finance",
      });
    }
  }
  if (on.savings) {
    for (const g of f.savings) {
      const due = g.dates.filter((d) => d <= today);
      if (due.length === 0) continue;
      const missed = due.length > 1 ? ` (${due.length} waiting)` : "";
      out.push({ key: `save:${g.id}:${due[0]}`, kind: "savings", title: `Save ${g.amount} to ${g.name}`, body: `Auto-save reminder${missed}. Tap Saved it on the goal.`, page: "finance" });
    }
  }
  if (on.followups) {
    for (const a of f.followUps) {
      out.push({ key: `followup:${a.id}:${toDateKey(a.since)}`, kind: "followups", title: `Follow up with ${a.company}`, body: `${a.role}: no reply since ${toDateKey(a.since)}`, page: "jobs" });
    }
  }
  return out.filter((r) => !dismissed.has(r.key));
}

/** Reminders over the next `days` days (today included) for the phone to schedule. */
export function buildSchedule(f: Facts, prefs: Prefs, local: LocalNow, now: Date, dismissed: ReadonlySet<string>, days = 7): Scheduled[] {
  const out: Scheduled[] = [];
  const on = prefs.kinds;
  const dates = Array.from({ length: days }, (_, i) => toDateKey(addDays(day(local.date), i)));
  const horizon = day(dates[dates.length - 1]!).getTime() + 2 * 86_400_000;
  const later = (date: string, time: string) => date > local.date || time > local.time;

  if (on.meds) {
    for (const m of f.meds) {
      for (const date of dates) {
        const times = doseTimes(dosesDue(m, day(date)), prefs.medStart, prefs.medEnd);
        // Today, the doses already logged cover the earliest slots.
        const skip = date === local.date ? m.takenToday : 0;
        times.forEach((time, i) => {
          if (i < skip || !later(date, time)) return;
          out.push({ key: `med:${m.id}:${date}:${i}`, kind: "meds", title: `Time for ${m.name}`, body: `Dose ${i + 1} of ${times.length} today`, page: "health", when: { date, time } });
        });
      }
    }
  }
  if (on.tasks) {
    for (const t of f.tasks) {
      const due = t.dueDate ? toDateKey(t.dueDate) : null;
      if (!due || !dates.includes(due) || !later(due, prefs.taskTime)) continue;
      out.push({ key: `task:${t.id}`, kind: "tasks", title: `Due today: ${t.title}`, body: "Tap to open your tasks.", page: "dashboard", when: { date: due, time: prefs.taskTime } });
    }
  }
  if (on.habits && f.habits.total > 0) {
    for (const date of dates) {
      if (!later(date, prefs.habitTime)) continue;
      if (date === local.date && f.habits.doneToday >= f.habits.total) continue;
      // Only today's count is known; later evenings get a general nudge.
      const title = date === local.date ? `${plural(f.habits.total - f.habits.doneToday, "habit")} left today` : "Habits check-in";
      out.push({ key: `habits:${date}`, kind: "habits", title, body: "Tick off today's habits before the day ends.", page: "habits", when: { date, time: prefs.habitTime } });
    }
  }
  if (on.savings) {
    for (const g of f.savings) {
      for (const date of g.dates) {
        if (!dates.includes(date) || !later(date, prefs.taskTime)) continue;
        out.push({ key: `save:${g.id}:${date}`, kind: "savings", title: `Save ${g.amount} to ${g.name}`, body: "Your auto-save is due today.", page: "finance", when: { date, time: prefs.taskTime } });
      }
    }
  }
  const lead = prefs.leadMinutes * 60_000;
  if (on.interviews) {
    for (const i of f.interviews) {
      const at = i.scheduledAt.getTime() - lead;
      if (at > now.getTime() && at < horizon) out.push({ key: `interview:${i.id}`, kind: "interviews", title: `Interview with ${i.company}`, body: `Starts in ${prefs.leadMinutes} min`, page: "jobs", when: { at: new Date(at).toISOString() } });
    }
  }
  if (on.appointments) {
    for (const a of f.appointments) {
      const at = a.startsAt.getTime() - lead;
      if (at > now.getTime() && at < horizon) out.push({ key: `appt:${a.id}`, kind: "appointments", title: a.title, body: `Starts in ${prefs.leadMinutes} min`, page: "health", when: { at: new Date(at).toISOString() } });
    }
  }
  return out.filter((r) => !dismissed.has(r.key));
}

/** Parses the client's "YYYY-MM-DDTHH:MM"; falls back to the server's UTC clock. */
export function parseLocal(raw: unknown, now: Date): LocalNow {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return { date: raw.slice(0, 10), time: raw.slice(11, 16) };
  return { date: toDateKey(now), time: now.toISOString().slice(11, 16) };
}
