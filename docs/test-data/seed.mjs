// Seeds a demo account with ~6 weeks of realistic Apex data through the API.
//
// Usage (API must be running on :3000):
//   node docs/test-data/seed.mjs
//   node docs/test-data/seed.mjs --weeks 10 --api http://localhost:3000/api/v1
//
// Env overrides: APEX_API, SEED_EMAIL, SEED_PASSWORD, SEED_WEEKS.
// Re-running logs in to the same account and adds another copy of the entries
// (wellness and habit days are per-day, so those don't duplicate). For a clean
// slate, delete the account's data first or use a different SEED_EMAIL.

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith("--")) acc.push([a.slice(2), all[i + 1]]);
    return acc;
  }, []),
);

const API = args.api ?? process.env.APEX_API ?? "http://localhost:3000/api/v1";
const EMAIL = process.env.SEED_EMAIL ?? "demo@apex.local";
const PASSWORD = process.env.SEED_PASSWORD ?? "demo-password-123";
const WEEKS = Number(args.weeks ?? process.env.SEED_WEEKS ?? 6);

// Deterministic pseudo-random numbers so every run produces the same data.
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const between = (min, max) => min + rand() * (max - min);
const round = (n, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;
const pick = (list) => list[Math.floor(rand() * list.length)];

const DAY = 86_400_000;
const today = new Date(new Date().toISOString().slice(0, 10)); // UTC midnight
const dayKey = (offset) => new Date(today.getTime() - offset * DAY).toISOString().slice(0, 10);
const weekday = (offset) => (new Date(today.getTime() - offset * DAY).getUTCDay() + 6) % 7; // 0 = Mon

let token = "";

async function call(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`${method} ${path} -> ${res.status}: ${json.message ?? res.statusText}`);
    err.status = res.status;
    err.details = json.errors;
    throw err;
  }
  return json.data;
}

async function signIn() {
  try {
    await call("POST", "/auth/register", { firstName: "Demo", email: EMAIL, password: PASSWORD });
    console.log(`Registered ${EMAIL}`);
  } catch (err) {
    if (err.status !== 409) throw err;
    console.log(`${EMAIL} already exists, logging in`);
  }
  const data = await call("POST", "/auth/login", { email: EMAIL, password: PASSWORD });
  token = data.token;
}

async function seed_() {
  await signIn();
  const days = WEEKS * 7;
  const counts = { runs: 0, football: 0, wellness: 0, workouts: 0, coding: 0, checkIns: 0 };

  // Habits first so check-ins can be logged day by day.
  const habitDefs = [
    { name: "Stretch 10 minutes", targetPerWeek: 7, rate: 0.85 },
    { name: "Read 20 pages", targetPerWeek: 5, rate: 0.65 },
    { name: "No phone after 23:00", targetPerWeek: 6, rate: 0.55 },
  ];
  const habits = [];
  for (const h of habitDefs) {
    const created = await call("POST", "/habits", { name: h.name, targetPerWeek: h.targetPerWeek });
    habits.push({ ...h, id: created.id });
  }

  for (let offset = days - 1; offset >= 0; offset--) {
    const date = dayKey(offset);
    const wd = weekday(offset);

    // Sleep drives mood, football rating and coding hours so Insights shows patterns.
    const sleep = round(between(5.5, 8.8));
    const sleepBoost = (sleep - 7) / 1.6; // roughly -1..+1

    await call("POST", "/recovery/wellness", {
      date,
      sleepHours: sleep,
      weightKg: round(74 - (days - offset) * 0.02 + between(-0.4, 0.4)),
      waterL: round(between(1.6, 3.2)),
      calories: Math.round(between(2300, 3100)),
      mood: Math.max(1, Math.min(5, Math.round(3 + sleepBoost * 1.5 + between(-0.6, 0.6)))),
    });
    counts.wellness++;

    // Runs on Tue, Thu, Sun, building mileage over the weeks.
    if (wd === 1 || wd === 3 || wd === 6) {
      const weekIndex = Math.floor((days - 1 - offset) / 7);
      const long = wd === 6;
      const distanceKm = round((long ? 9 : 5) + weekIndex * 0.4 + between(-0.6, 0.8), 2);
      const pace = between(long ? 330 : 300, long ? 370 : 345); // sec per km
      await call("POST", "/runs", {
        date,
        distanceKm,
        durationSec: Math.round(distanceKm * pace),
        effort: Math.round(between(long ? 6 : 4, long ? 8 : 7)),
        route: pick(["Park loop", "River path", "Track", "Hill repeats"]),
        weather: pick(["Sunny", "Cloudy", "Light rain", "Humid"]),
        shoe: long ? "Long-run trainer" : "Daily trainer",
      });
      counts.runs++;
    }

    // Football training Mon/Wed, match on Sat.
    if (wd === 0 || wd === 2 || wd === 5) {
      const match = wd === 5;
      const rating = round(Math.max(4, Math.min(9.5, 6.6 + sleepBoost * 1.3 + between(-0.7, 0.7))));
      await call("POST", "/football/sessions", {
        date,
        type: match ? "MATCH" : "TRAINING",
        minutes: match ? pick([90, 90, 75, 62]) : 75,
        position: "CAM",
        ...(match ? { opponent: pick(["Riverside FC", "Northgate United", "City Academy", "Eastfield"]) } : {}),
        goals: match && rand() < 0.35 ? 1 : 0,
        assists: match && rand() < 0.4 ? 1 : 0,
        chances: Math.round(between(0, match ? 4 : 2)),
        tackles: Math.round(between(1, 5)),
        rating,
        ...(match ? { coachFeedback: pick(["Good movement between the lines.", "Scan earlier before receiving.", "Press harder after losing the ball."]) } : {}),
      });
      counts.football++;
    }

    // Strength Mon/Thu, mobility Fri.
    if (wd === 0 || wd === 3 || wd === 4) {
      const strength = wd !== 4;
      await call("POST", "/recovery/workouts", {
        date,
        type: strength ? "STRENGTH" : "MOBILITY",
        title: strength ? pick(["Lower body", "Upper body", "Full body"]) : "Hips and hamstrings",
        durationMin: strength ? 50 : 25,
      });
      counts.workouts++;
    }

    // Coding most weekdays plus some weekends.
    if (wd < 5 || rand() < 0.4) {
      const hours = round(Math.max(0.5, between(1, 3.5) + sleepBoost * 0.6), 2);
      await call("POST", "/coding", {
        date,
        hours,
        project: pick(["Apex", "Apex", "Portfolio site", "LeetCode"]),
        commits: Math.round(hours * between(1, 3)),
        featuresCompleted: rand() < 0.3 ? 1 : 0,
        bugsFixed: Math.round(between(0, 2)),
        ...(rand() < 0.3 ? { concepts: pick(["Prisma relations", "React hooks", "SQL indexes", "JWT auth"]) } : {}),
      });
      counts.coding++;
    }

    for (const h of habits) {
      if (rand() < h.rate + sleepBoost * 0.1) {
        await call("POST", `/habits/${h.id}/toggle`, { date });
        counts.checkIns++;
      }
    }
  }

  // This week's goals (one already done) and today's tasks.
  const goals = ["Run 20 km this week", "Watch match footage twice", "Ship the Insights page"];
  for (const [i, title] of goals.entries()) {
    const goal = await call("POST", "/goals", { title });
    if (i === 0) await call("PATCH", `/goals/${goal.id}`, { done: true });
  }
  const tasks = ["Book physio appointment", "Email trial coach", "Review pull request"];
  for (const [i, title] of tasks.entries()) {
    const task = await call("POST", "/tasks", { title, dueDate: dayKey(0) });
    if (i === 2) await call("PATCH", `/tasks/${task.id}`, { done: true });
  }

  // Club pipeline.
  const clubs = [
    { club: "Northgate United", stage: "CONTACTED", date: dayKey(30) },
    { club: "City Academy", stage: "TRIAL", date: dayKey(12), notes: "Two-day trial, bring boots for 3G." },
    { club: "Eastfield", stage: "REJECTED", date: dayKey(20) },
  ];
  for (const c of clubs) await call("POST", "/football/progress", c);

  console.log(`\nSeeded ${WEEKS} weeks for ${EMAIL}:`);
  console.table({ ...counts, habits: habits.length, goals: goals.length, tasks: tasks.length, clubs: clubs.length });
  console.log(`\nLog in at http://localhost:5173 with ${EMAIL} / ${PASSWORD}`);
}

seed_().catch((err) => {
  console.error(`\nSeeding failed: ${err.message}`);
  if (err.details) console.error(JSON.stringify(err.details, null, 2));
  if (err.cause?.code === "ECONNREFUSED") console.error("Is the API running? Start it with `pnpm dev`.");
  process.exit(1);
});
