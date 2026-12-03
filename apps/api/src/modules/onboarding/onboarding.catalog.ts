import { findTemplate, type BuiltinKey } from "../areas/areas.catalog.js";

// Onboarding (D21): the life aspects a new user can pick. Each one is backed
// by exactly one of the two kinds of area (D11): a built-in module (shown or
// hidden, D14) or an area template (a custom area created from it). Nothing
// here is stored except the picked keys; features are a static description.

export type FeatureStatus = "built" | "planned";
export type Feature = { name: string; detail: string; status: FeatureStatus };

export type Aspect = {
  key: string;
  name: string;
  blurb: string;
  /** Icon key for <AreaIcon>: a page id or an area icon. */
  icon: string;
  color: string;
  features: Feature[];
} & ({ builtin: BuiltinKey; template?: never } | { template: string; builtin?: never });

const built = (name: string, detail: string): Feature => ({ name, detail, status: "built" });
const planned = (name: string, detail: string): Feature => ({ name, detail, status: "planned" });

// Every template-backed aspect gets the generic area engine for free.
const areaEngine = (what: string): Feature[] => [
  built("Daily tracking", `Log ${what}, several times a day if you like, with daily or weekly targets.`),
  built("Streaks and charts", "Streaks, a 12-week trend per metric and a tile on your dashboard."),
  built("Goals, habits and coach", "Link goals and habits to it; the coach nudges you when targets slip."),
];
const learnTab = planned("Learn tab", "Curated resources, saved links and a skills checklist for this area.");

/** A template-backed aspect takes its icon and colour from the template, so the area it creates matches. */
function fromTemplate(key: string, name: string, blurb: string, template: string, features: Feature[]): Aspect {
  const t = findTemplate(template);
  if (!t) throw new Error(`Onboarding aspect ${key} points at unknown template ${template}`);
  return { key, name, blurb, icon: t.icon, color: t.color, template, features };
}

export const ASPECTS: Aspect[] = [
  {
    key: "running",
    name: "Running",
    blurb: "Mileage, pace and personal bests.",
    icon: "running",
    color: "#f2541b",
    builtin: "running",
    features: [
      built("Live GPS tracker", "Distance, pace, km splits and your route on a map, as you run."),
      built("Run log and records", "Weekly and monthly mileage, average pace, 5K and 10K bests."),
      planned("Training plans", "Structured programmes like couch-to-5K that schedule your runs."),
      planned("Background tracking", "A phone app that keeps tracking with the screen locked."),
      planned("Wearable sync", "Import runs from your watch."),
    ],
  },
  {
    key: "football",
    name: "Football",
    blurb: "Training, matches and your path to a club.",
    icon: "football",
    color: "#16a34a",
    builtin: "football",
    features: [
      built("Sessions and matches", "Minutes, position, goals, assists, chances, tackles, rating and feedback."),
      built("Season stats", "Goal contributions per 90 and rating trends."),
      built("Club and trial tracker", "Keep track of trials, clubs and where each stands."),
      planned("Live session recording", "Capture a session or match as it happens."),
      planned("Shareable scout summary", "A clean page of stats and clips to send to scouts."),
    ],
  },
  {
    key: "fitness",
    name: "Gym & home workouts",
    blurb: "Strength, sets and progress.",
    icon: "dumbbell",
    color: "#7c3aed",
    builtin: "recovery",
    features: [
      built("Exercise library", "43 exercises and 10 routines for the gym or home."),
      built("Sets, reps and records", "Log every set; see progress charts and personal records."),
      built("Home workouts", "Bodyweight, dumbbell and kettlebell routines."),
      planned("Guided live session", "Follow a routine set by set with a rest timer."),
      planned("Your own exercises", "Add exercises and routines that aren't in the library."),
    ],
  },
  {
    key: "sleep",
    name: "Sleep & recovery",
    blurb: "Sleep, mood and how you bounce back.",
    icon: "recovery",
    color: "#7c3aed",
    builtin: "recovery",
    features: [
      built("Daily wellness log", "Sleep, body weight, water and mood, once a day."),
      built("Sleep insights", "How your sleep lines up with mood, football and coding."),
      planned("Wearable sleep sync", "Import sleep from your watch or ring."),
    ],
  },
  {
    key: "health",
    name: "Health",
    blurb: "Medication, symptoms and appointments.",
    icon: "health",
    color: "#e11d48",
    builtin: "health",
    features: [
      built("Medications and doses", "Schedules and a log of what you've taken."),
      built("Symptoms and vitals", "Track how you feel and readings like blood pressure."),
      built("Appointments", "Upcoming and past visits in one place."),
      planned("Real bookings and pharmacy", "Book with real providers. Needs partnerships first."),
    ],
  },
  {
    key: "money",
    name: "Money",
    blurb: "Spending, budgets and savings.",
    icon: "finance",
    color: "#0f766e",
    builtin: "finance",
    features: [
      built("Accounts and transactions", "Log income and spending across your accounts."),
      built("Budgets and savings goals", "Monthly budgets per category and goals to save towards."),
      planned("Bank sync", "Import transactions automatically."),
      planned("Apex wallet", "Hold and move real money. Needs a licensed partner first."),
    ],
  },
  {
    key: "coding",
    name: "Coding",
    blurb: "Hours, projects and what you learn.",
    icon: "coding",
    color: "#0284c7",
    builtin: "coding",
    features: [
      built("Session log", "Hours, project, commits, features, bugs and concepts learned."),
      built("Learning resources", "Curated free and paid sites to level up."),
      planned("GitHub import", "Pull in your commits automatically."),
    ],
  },
  {
    key: "jobs",
    name: "Job search",
    blurb: "Applications, interviews and roles to go after.",
    icon: "jobs",
    color: "#4f46e5",
    builtin: "jobs",
    features: [
      built("Application pipeline", "Every application's stage, from saved to offer, with a timeline of key dates."),
      built("Interviews and contacts", "Each interview round and the people you're talking to, per application."),
      built("Opportunities feed", "Curated places to find roles: AI labs and AI job boards first, then general and remote boards."),
      planned("Live job listings", "Real postings pulled from job-board APIs and matched to you."),
      planned("Interview reminders", "A nudge before each interview, with your prep notes."),
    ],
  },
  {
    key: "habits",
    name: "Habits & goals",
    blurb: "Daily habits and weekly goals.",
    icon: "habits",
    color: "#d97706",
    builtin: "habits",
    features: [
      built("Habit check-ins", "A 7-day grid with current and best streaks."),
      built("Weekly goals", "Set targets for the week and tick them off."),
      planned("Plans that create habits", "Programmes that set up the daily habits for you."),
    ],
  },
  fromTemplate("reading", "Reading", "Pages, time and books finished.", "reading", [...areaEngine("pages and reading time"), learnTab]),
  fromTemplate("language", "Language", "Practice, new words, real conversations.", "language", [...areaEngine("practice time and new words"), learnTab, planned("Speaking practice", "Conversation prompts to practise with.")]),
  fromTemplate("instrument", "Music", "Practice time and session quality.", "instrument", [...areaEngine("practice time"), learnTab]),
  fromTemplate("faith", "Faith", "Prayer, scripture and reflection.", "faith", [...areaEngine("prayers and scripture time"), learnTab]),
  fromTemplate("mindfulness", "Mindfulness", "Meditation and a calmer head.", "mindfulness", [...areaEngine("meditation time"), learnTab, planned("Guided timer", "A meditation timer that logs itself.")]),
  fromTemplate("writing", "Writing", "Words written and journaling.", "writing", [...areaEngine("words and journaling"), learnTab]),
  fromTemplate("career", "Study & certifications", "Courses, exams and certificates.", "career", [...areaEngine("study time, modules and practice-test scores"), learnTab]),
  fromTemplate("relationships", "Relationships", "Time with the people who matter.", "relationships", [...areaEngine("quality time and check-ins"), planned("Reminders to reach out", "A nudge when you haven't talked to someone in a while.")]),
  fromTemplate("nutrition", "Nutrition", "Calories, meals, fruit and veg, water.", "nutrition", [...areaEngine("meals and water"), planned("Meal log", "What you ate, with photos.")]),
  fromTemplate("creativity", "Creativity", "Making things for the joy of it.", "creativity", [...areaEngine("creative time"), learnTab]),
  fromTemplate("leisure", "Leisure & balance", "Downtime, hobbies, less scrolling.", "leisure", [
    ...areaEngine("downtime, hobbies and screen time"),
    built("Rest vs how you feel", "Insights sets your downtime against sleep and mood, so you can see if rest is helping."),
  ]),
];

export const findAspect = (key: string) => ASPECTS.find((a) => a.key === key);

/** What applying a set of picks changes. Pure, so it's tested without a database. */
export type OnboardingPlan = { show: BuiltinKey[]; hide: BuiltinKey[]; create: string[] };

type AreaRow = { kind: "BUILTIN" | "CUSTOM"; builtinKey: string | null; templateKey: string | null; hidden: boolean; archivedAt: Date | string | null };

/**
 * Built-ins follow the picks exactly (picked: shown, not picked: hidden, data
 * kept, D14). Picked templates get a custom area unless the user already has
 * an active one from that template. Existing custom areas are never touched.
 */
export function planOnboarding(interests: string[], areas: AreaRow[], builtinKeys: readonly BuiltinKey[]): OnboardingPlan {
  const picked = interests.map((k) => findAspect(k)).filter((a): a is Aspect => a !== undefined);
  const wantBuiltins = new Set(picked.flatMap((a) => (a.builtin ? [a.builtin] : [])));
  const byKey = new Map(areas.filter((a) => a.kind === "BUILTIN").map((a) => [a.builtinKey, a]));
  const show: BuiltinKey[] = [];
  const hide: BuiltinKey[] = [];
  for (const key of builtinKeys) {
    const hidden = byKey.get(key)?.hidden ?? false;
    if (wantBuiltins.has(key) && hidden) show.push(key);
    if (!wantBuiltins.has(key) && !hidden) hide.push(key);
  }
  const haveTemplates = new Set(areas.filter((a) => a.kind === "CUSTOM" && !a.archivedAt).map((a) => a.templateKey));
  const create = [...new Set(picked.flatMap((a) => (a.template ? [a.template] : [])))].filter((t) => !haveTemplates.has(t));
  return { show, hide, create };
}
