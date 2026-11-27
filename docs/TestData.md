# Apex: Test data

Two ways to get data into Apex for trying things out: a seed script that fills a demo account with weeks of realistic entries, and copy-paste request bodies for testing single endpoints.

## Seed a demo account

With the API running (`pnpm dev`), from the repo root:

```bash
node docs/test-data/seed.mjs
```

Then log in at http://localhost:5173 with:

| Email | Password |
|---|---|
| `demo@apex.local` | `demo-password-123` |

The script registers the account (or logs in if it already exists) and creates entries for the last 6 weeks, ending today, so the dashboard, streaks and Insights charts all have something to show.

| Data | What gets created |
|---|---|
| Runs | Tue, Thu and Sun. 5 km easy runs and a 9 km long run, with mileage building each week |
| Football | Training on Mon and Wed, a match on Sat with opponent, rating and coach feedback |
| Wellness | One log per day: sleep, weight, water, calories, mood |
| Workouts | Strength on Mon and Thu, mobility on Fri |
| Coding | Most weekdays, some weekends |
| Habits | 3 habits with a realistic, imperfect check-in history |
| Goals | 3 goals for this week, 1 done |
| Tasks | 3 tasks due today, 1 done |
| Club progress | 3 clubs at different stages |

Sleep is generated to drive mood, football rating and coding hours, so the Insights page and the coach find real patterns (for example, sleep vs football rating comes out at about r = 0.9). The numbers come from a fixed random seed, so every run produces the same data.

### Options

| Flag / env var | Default | |
|---|---|---|
| `--weeks N` / `SEED_WEEKS` | `6` | How many weeks of history to create |
| `--api URL` / `APEX_API` | `http://localhost:3000/api/v1` | API base URL |
| `SEED_EMAIL` | `demo@apex.local` | Account to seed |
| `SEED_PASSWORD` | `demo-password-123` | Its password |

```bash
node docs/test-data/seed.mjs --weeks 12          # fill the full 12-week Insights view
SEED_EMAIL=me2@apex.local node docs/test-data/seed.mjs   # a second, separate account
```

Running it twice on the same account adds a second copy of runs, sessions, workouts, coding sessions, habits, goals and tasks. Wellness is one row per day, so that just gets overwritten. For a clean slate, use a new `SEED_EMAIL`.

> Only use these demo passwords locally. Don't seed a deployed instance with them.

## Sample request bodies

For testing one endpoint at a time, for example in Postman or with `curl`. All of these pass validation. Replace the dates with recent ones if you want them to show up in "this week". Every route except register and login needs `Authorization: Bearer <token>`. See [API.md](API.md) for the full reference.

**Register and log in**: `POST /auth/register`, then `POST /auth/login`
```json
{ "firstName": "Demo", "email": "demo@apex.local", "password": "demo-password-123" }
```

**Run**: `POST /runs`
```json
{ "date": "2026-11-24", "distanceKm": 8.2, "durationSec": 2706, "effort": 6,
  "route": "River path", "weather": "Cloudy", "shoe": "Daily trainer", "notes": "Negative split" }
```

**Football match**: `POST /football/sessions`
```json
{ "date": "2026-11-22", "type": "MATCH", "minutes": 90, "position": "CAM", "opponent": "Riverside FC",
  "goals": 1, "assists": 0, "chances": 3, "tackles": 4, "rating": 7.5,
  "coachFeedback": "Scan earlier before receiving." }
```

**Football training**: `POST /football/sessions`
```json
{ "date": "2026-11-24", "type": "TRAINING", "minutes": 75, "tackles": 3, "rating": 6.5 }
```

**Club progress**: `POST /football/progress`
```json
{ "club": "City Academy", "stage": "TRIAL", "date": "2026-11-14", "notes": "Two-day trial" }
```

**Wellness**: `POST /recovery/wellness` (posting the same date again updates that day)
```json
{ "date": "2026-11-25", "sleepHours": 7.5, "weightKg": 73.4, "waterL": 2.6, "calories": 2700, "mood": 4 }
```

**Workout**: `POST /recovery/workouts`
```json
{ "date": "2026-11-24", "type": "STRENGTH", "title": "Lower body", "durationMin": 50 }
```

**Coding session**: `POST /coding`
```json
{ "date": "2026-11-25", "hours": 2.5, "project": "Apex", "commits": 6,
  "featuresCompleted": 1, "bugsFixed": 2, "concepts": "Prisma relations" }
```

**Habit**: `POST /habits`, then check it off with `POST /habits/:id/toggle`
```json
{ "name": "Stretch 10 minutes", "targetPerWeek": 7 }
```
```json
{ "date": "2026-11-25" }
```

**Weekly goal**: `POST /goals`
```json
{ "title": "Run 20 km this week" }
```

**Task**: `POST /tasks`
```json
{ "title": "Email trial coach", "dueDate": "2026-11-26" }
```

### Inputs that should be rejected (400)

Useful for checking validation:

| Endpoint | Body | Why |
|---|---|---|
| `POST /auth/register` | `{ "firstName": "D", "email": "x", "password": "short" }` | Name under 2 chars, bad email, password under 8 |
| `POST /runs` | `{ "date": "2026-11-24", "distanceKm": -3, "durationSec": 1500 }` | Distance must be positive |
| `POST /football/sessions` | `{ "date": "2026-11-24", "type": "FRIENDLY", "minutes": 90 }` | `type` must be `TRAINING` or `MATCH` |
| `POST /recovery/wellness` | `{ "date": "2026-11-25", "mood": 7 }` | Mood is 1–5 |
| `POST /habits` | `{ "name": "Read", "targetPerWeek": 9 }` | Target is 1–7 per week |
