# Apex: API reference

Base URL: `http://localhost:3000/api/v1`. Every route except register and login needs `Authorization: Bearer <token>`.

Success responses look like `{ "success": true, "message"?: string, "data": ... }`. Errors look like `{ "success": false, "message": string, "errors"?: ZodIssue[] }`.

| Status | Meaning |
|---|---|
| 400 | Validation failed (`errors` lists the fields) |
| 401 | Missing, invalid or expired token |
| 404 | Not found, or not yours |
| 503 | Claude advice requested but not configured |

Dates are `YYYY-MM-DD` and are stored as UTC days. List endpoints marked *range* accept `?from=YYYY-MM-DD&to=YYYY-MM-DD`.

## Standard CRUD

Resources marked **CRUD** support:

| Method | Path | Notes |
|---|---|---|
| GET | `/<resource>` | Your items, newest date first |
| POST | `/<resource>` | Create. Returns 201 |
| PATCH | `/<resource>/:id` | Partial update |
| DELETE | `/<resource>/:id` | Returns `{ id }` |

## Auth

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `firstName`, `email`, `password` (8+ chars) | The user (201) |
| POST | `/auth/login` | `email`, `password` | `{ token, user }` |
| GET | `/auth/me` | | The user |

## Jobs: `/jobs`

[D22](Decisions.md#d22-jobs-is-its-own-pillar-cross-linked-from-coding--career-2026-11-27), [D23](Decisions.md#d23-jobs-pipeline-stages-are-one-enum-with-a-logged-history-and-the-feed-is-curated-sources-2026-11-27). Stages: `SAVED`, `APPLIED`, `SCREENING`, `INTERVIEWING`, `OFFER`, `ACCEPTED`, `REJECTED`, `WITHDRAWN` (the middle four count as open).

| Method | Path | Notes |
|---|---|---|
| GET | `/jobs/summary` | `{ total, open, saved, byStage, interviewsUpcoming, nextInterview: { applicationId, company, role, interviewId, scheduledAt } \| null, offers, followUps, responseRate (0–1 or null) }`. Also used by the dashboard (`today.jobsOpen`, `today.nextInterviewAt`). |
| GET | `/jobs/listings?focus=ai\|general` | The curated feed: `{ key, name, url, kind: company \| board, focus, tags, blurb }[]`. |
| GET | `/jobs/applications?stage=&open=true\|false` | Each with `interviews` (with `round`), `contacts`, `stageChanges`, and derived `nextInterview`, `daysInStage`, `needsFollowUp` (10+ days in Applied), `listing`. |
| GET | `/jobs/applications/:id` | Same shape. |
| POST | `/jobs/applications` | `company`, `role`, `stage?` (default `APPLIED`), `appliedAt?`, `location?`, `workMode?` (`ONSITE` \| `HYBRID` \| `REMOTE`), `url?` (http/s), `salary?` (text), `listingKey?` (must exist), `notes?`. Starts the timeline. |
| PATCH | `/jobs/applications/:id` | Any field. A different `stage` adds a timeline entry and sets `appliedAt` the first time it reaches Applied or later; the same stage adds nothing. |
| DELETE | `/jobs/applications/:id` | Deletes its interviews, contacts and timeline. |
| POST | `/jobs/applications/:id/interviews` | `scheduledAt`, `kind?` (`PHONE_SCREEN`, `TECHNICAL`, `TAKE_HOME`, `SYSTEM_DESIGN`, `BEHAVIOURAL`, `ONSITE`, `FINAL`, `OTHER`), `durationMin?`, `outcome?` (`PENDING` default, `PASSED`, `FAILED`, `CANCELLED`), `with?`, `notes?`. |
| PATCH / DELETE | `/jobs/interviews/:id` | |
| POST | `/jobs/applications/:id/contacts` | `name`, `title?`, `email?`, `phone?`, `link?`, `notes?`. |
| PATCH / DELETE | `/jobs/contacts/:id` | |

## Onboarding: `/onboarding`

[D21](Decisions.md#d21-onboarding-picks-life-aspects-and-every-aspect-is-a-built-in-or-a-template-2026-11-27). `/auth/me`, login and register also return `onboardedAt` and `interests`.

| Method | Path | Notes |
|---|---|---|
| GET | `/onboarding` | `{ aspects, onboardedAt, interests }`. Each aspect: `key`, `name`, `blurb`, `icon`, `color`, either `builtin` (a built-in area key) or `template` (an area template key), and `features: [{ name, detail, status: "built" \| "planned" }]`. |
| POST | `/onboarding` | `interests` (1+ known aspect keys). Shows picked built-ins and hides the rest, and creates a custom area from each picked template unless one is already active. Never deletes or archives. Returns `{ user, plan: { show, hide, create } }`. 400 for unknown keys or if it would pass the 20-area limit. |
| POST | `/onboarding/skip` | Sets `onboardedAt` without changing areas. Returns `{ user }`. |

## Tasks

`GET /tasks`, `POST /tasks` (`title`, `dueDate?`), `PATCH /tasks/:id` (`title?`, `done?`, `dueDate?`), `DELETE /tasks/:id`.

## Running: `/runs` (CRUD, range)

Body: `date`, `distanceKm` (> 0), `durationSec` (int > 0), `effort?` (1–10), `route?`, `weather?`, `shoe?`, `notes?`, `routePoints?`.

`routePoints` is the GPS trace from live tracking: an array of `[lat, lng, secondsFromStart]`, at most 20,000 points. `GET /runs` leaves it out to keep the list small and adds `hasRoute: boolean` to each run instead. Fetch the trace with `GET /runs/:id/route`, which returns `{ routePoints }` (an empty array for runs logged by hand). JSON bodies are limited to 2 MB to fit long traces.

`GET /runs/stats` returns `{ weekKm, monthKm, totalKm, totalRuns, avgPaceSecPerKm, longestRunKm, records: { fiveK, tenK } }`. Records are in seconds, projected from the average pace of runs at least that long.

## Football

**`/football/sessions` (CRUD, range).** Body: `date`, `type` (`TRAINING` | `MATCH`), `minutes`, plus optional `position`, `opponent`, `goals`, `assists`, `chances`, `tackles`, `rating` (1–10), `coachFeedback`, `clipUrl`, `notes`.

`GET /football/sessions/stats` returns `{ sessionsThisWeek, trainingSessions, matches, matchMinutes, goals, assists, chances, tackles, avgRating, contributionsPer90 }`. Per-90 figures count matches only.

**`/football/progress` (CRUD).** Body: `club`, `stage` (`CONTACTED` | `TRIAL` | `OFFER` | `SIGNED` | `REJECTED`), `date`, `notes?`.

## Recovery

**`/recovery/wellness` (range).** One log per day.
- `POST` creates or updates the log for `date`. Body: `date`, plus optional `sleepHours`, `weightKg`, `waterL`, `mood` (1–5), `notes`.
- `PATCH /:id` and `DELETE /:id` work as standard CRUD.
- `GET /recovery/wellness/stats` returns `{ last7Days: { avgSleepHours, avgWaterL, avgMood, daysLogged }, latestWeight }`.

**`/recovery/workouts` (range).** Workouts with exercises and sets ([D20](Decisions.md#d20-workouts-log-exercises-and-sets-against-a-static-library-2026-11-27)). Weights are kg.

| Method | Path | Notes |
|---|---|---|
| GET | `/recovery/workouts?from=&to=` | Newest first. Each workout has `exercises[]` in order, each with `name`, `muscleGroup`, `measure`, `sets[]`, `summary` (`workingSets`, `topWeightKg`, `topWeightReps`, `best1RMKg`, `volumeKg`, `totalReps`, `bestReps`, `bestDurationSec`) and `records`: the personal records this workout set by beating every earlier session (`heaviest`, `best1RM`, `bestVolume`, `mostReps`, `longestHold`). |
| GET | `/recovery/workouts/:id` | Same shape. |
| POST | `/recovery/workouts` | `date`, `type` (`STRENGTH` \| `MOBILITY` \| `CONDITIONING`), `title`, `durationMin`, `notes?`, `setting?` (`GYM` \| `HOME`), `routineKey?`, `exercises?: [{ exerciseKey, notes?, sets: [{ reps?, weightKg?, durationSec?, warmup? }] }]` (up to 30 exercises, 1–20 sets each). Sets must fit the exercise: `weight_reps` needs reps and weight, `reps` needs reps (weight = added load), `time` needs `durationSec` and no reps. `HOME` workouts accept bodyweight, dumbbell and kettlebell exercises and reject other kit (400). A workout started from a routine takes the routine's setting by default. Without `exercises` it's a plain log, as before. |
| PATCH | `/recovery/workouts/:id` | Any field; sending `exercises` replaces the whole list. Switching to `HOME` is checked against the stored exercises. |
| DELETE | `/recovery/workouts/:id` | Deletes its exercises and sets. |
| GET | `/recovery/library?setting=&muscleGroup=` | `{ exercises, routines }`, the static library. `setting=HOME` returns only home-friendly exercises (bodyweight, dumbbells, kettlebell) and home routines. |
| GET | `/recovery/exercises` | Exercises the user has logged, most recent first: `{ exerciseKey, name, muscleGroup, measure, sessions, lastDate, records }`. |
| GET | `/recovery/exercises/:key` | `{ exercise, history (oldest first, one summary per workout, with the records it set), records }`. 404 for an unknown key. Warm-up sets never count. The 1RM is an Epley estimate from sets of 1–12 reps. |

## Coding: `/coding` (CRUD, range)

Body: `date`, `hours`, plus optional `project`, `commits`, `featuresCompleted`, `bugsFixed`, `concepts`, `notes`.

`GET /coding/stats` returns `{ weekHours, weekCommits, totalHours, totalSessions, commits, featuresCompleted, bugsFixed, topProjects: [{ project, hours }] }`.

## Habits & goals

**`/habits` (CRUD).** Body: `name`, `targetPerWeek?` (1–7, default 7), `areaId?` (one of your areas, or `null` to unlink). `PATCH` also accepts `archived`. Linking to another user's area, or an archived one, returns 404.
- `GET /habits?areaId=` lists only the habits linked to that area.
- `GET /habits` returns active habits, each with `streak`, `longestStreak`, `thisWeek` and `recent`. `recent` is the list of check-in dates from the last 14 days.
- `POST /habits/:id/toggle` takes `{ date? }` (default today) and checks the habit off for that day, or un-checks it. It returns `{ habitId, date, done }`.

**`/goals` (CRUD).** Weekly goals.
- `GET /goals?week=YYYY-MM-DD` returns the goals for the week containing that date. The default is the current week. Add `&areaId=` to list only one area's goals.
- Body: `title`, `weekStart?`, `areaId?` (same rules as habits). `PATCH` accepts `title`, `done`, `areaId`.
- `POST` takes `title` and `weekStart?`. `weekStart` is snapped to that week's Monday.
- `PATCH` takes `title?` and `done?`.

## Achievements: `/achievements`

`GET /achievements` returns everything derived from what you've logged; nothing is stored ([D25](Decisions.md#d25-points-streak-badges-and-challenges-are-one-shared-achievement-layer-not-per-pillar-2026-11-28)).
- `points`, `badgePoints`, `goalPoints`, and `level` (`{ level, from, to, progress }`). Level n starts at 25·(n−1)² points.
- `badges[]`: `{ key, name, pillar, unit, value, tier (0–3), tierName, next, progress, points }`. Bronze is worth 10, silver 25, gold 50 (cumulative). Badges for hidden pillars are left out until earned.
- `challenges[]`: up to three `{ key, pillar, title, reason, accepted }`, suggested from last week. To accept one, `POST /goals` with its `title`; `accepted` is true once this week has a goal with that title.
- `weekStart`: Monday of the current week.

## Notifications: `/notifications`

Reminders from every pillar, derived on read; only dismissals and settings are stored ([D26](Decisions.md#d26-notifications-and-reminders-are-one-shared-service-2026-11-28)).
- `GET /notifications?local=YYYY-MM-DDTHH:MM` takes the client's own clock (falls back to UTC) and returns:
  - `inbox[]`: what needs attention now. `{ key, kind, title, body, page, startsAt? }`. Kinds: `meds` (doses left today), `tasks` (due today or overdue), `habits` (left today, after the evening nudge time), `interviews` and `appointments` (within 24 h), `budgets` (90% or more used this month), `followups` (applied 10+ days ago with no change).
  - `schedule[]`: the next 7 days for the phone to schedule, each with `when`: `{ date, time }` (a time of day on the device's clock) or `{ at }` (an ISO instant, for interviews and appointments).
  - `prefs`: `{ kinds: { <kind>: boolean }, taskTime, habitTime, medStart, medEnd, leadMinutes }`. Doses are spread evenly from `medStart` to `medEnd`.
- `POST /notifications/dismiss` takes `{ keys: string[] }` (1–100). Idempotent.
- `PATCH /notifications/prefs` takes any part of `prefs` (times as `HH:MM`, 24-hour) and returns the merged settings. Unknown fields are rejected.

## Dashboard

`GET /dashboard/summary` returns:

```jsonc
{
  "today": { "tasksCompleted", "tasksTotal", "runKm", "footballSessions", "codingHours",
             "habitsDone", "habitsTotal", "sleepHours", "mood",
             "spentThisMonth": { "currency", "amountMinor" } | null, "medsDue", "medsTaken" },
  "weeklyProgress": { "runningKm", "footballSessions", "codingHours", "habitCheckIns", "goalsDone", "goalsTotal" },
  "streaks": [{ "name", "days" }],
  "topRecommendations": [/* first 3 coach recommendations */],
  "coachResolved": [/* recently cleared warnings, filling any of the 3 slots left */]
}
```

## Analytics

`GET /analytics/overview?weeks=12` (2–52) returns:
- `weeks`: one entry per week, oldest first, each `{ weekStart, runKm, footballSessions, codingHours, avgSleep, habitCheckIns }`.
- `correlations`: each `{ id, label, n, r, strength, enoughData, areaId? }`. `r` is a Pearson coefficient, `null` until at least 5 days have both measures logged. Pairs that involve a hidden built-in area are left out. Each metric of a visible custom area is paired with sleep and with mood (`id` = `area-<metricId>-sleepHours` / `-mood`, with `areaId` set); for sum and yes/no metrics a day without entries counts as 0.

## Coach

| Method | Path | Returns |
|---|---|---|
| GET | `/coach/recommendations` | `{ recommendations: [{ id, pillar, severity, title, detail, areaId?, areaName?, color?, flaggedSince?, flaggedDays? }], resolved: [{ ruleId, title, flaggedSince, resolvedAt }], claudeAvailable }`. `severity` is `warning`, `info` or `positive`. `pillar` is `area` for custom areas, with the area fields set. `flaggedDays` is whole days the rule has been firing (0 = new today; absent on `positive`). `resolved` lists warnings that cleared in the last 7 days (D27). |
| GET | `/coach/messages` | `{ messages: [{ id, role: USER \| COACH, content, createdAt }], claudeAvailable }`: the saved Claude thread, oldest first. |
| POST | `/coach/advice` | `{ messages }` (the whole thread). Asks Claude for fresh advice that builds on the thread so far; saves the request and the Markdown answer. Returns 503 when `ANTHROPIC_API_KEY` isn't set. Uses API credits. |
| POST | `/coach/messages` | Body `{ content }` (1–2000 chars). A reply to the coach; returns 201 `{ messages }`. Same 503 and credits as above. |
| DELETE | `/coach/messages` | "Start fresh": clears the thread. `{ messages: [] }` |

Generic rules for custom areas (spec-areas 4.7), at most 3 per area: weekly target missed last week, behind pace this week (sum and yes/no metrics), over a less-is-better limit, a 3-week slide of at least 20%, a daily-target streak that just broke, target met 3 full weeks running (only weeks with entries count), and an area that has gone quiet for 7 days after 4+ active days in the 3 weeks before (which replaces the others for that area). Weeks before a metric existed don't count unless entries were back-logged into them.

## Finance: `/finance`

A personal money tracker ([D15](Decisions.md#d15-finance-and-health-are-software-first-partnership-second-2026-11-27), [D16](Decisions.md#d16-money-is-integer-minor-units-and-balances-are-derived-2026-11-27)). No real money moves. **All amounts are integer minor units** (kobo, cents) in the account's currency: `amountMinor: 250050` is NGN 2,500.50. Records carry `provider` (`MANUAL`) and `externalId`; non-manual records return 409 on edit.

| Method | Path | Notes |
|---|---|---|
| GET | `/finance/summary?month=YYYY-MM` | Default: this month (UTC). `{ month, currencies: [{ currency, netWorthMinor, incomeMinor, expenseMinor, netMinor, spending: [{ categoryId, name, color, spentMinor }] }], budgets: [...] }`. Transfers count as neither income nor spending. |
| GET | `/finance/accounts?archived=true` | Each with `balanceMinor` (posted) and `pendingMinor`. |
| POST | `/finance/accounts` | `name`, `type` (`CASH`, `CHECKING`, `SAVINGS`, `CREDIT_CARD`, `INVESTMENT`, `LOAN`, `OTHER`), `currency` (3 letters), `openingBalanceMinor?` (negative for money owed). Up to 30 active accounts. |
| PATCH | `/finance/accounts/:id` | `name`, `type`, `openingBalanceMinor`, `currency` (409 once it has transactions). |
| POST | `/finance/accounts/:id/archive` | |
| DELETE | `/finance/accounts/:id` | 409 if it has transactions: archive it instead. |
| GET / POST / PATCH / DELETE | `/finance/categories` | `name`, `kind` (`INCOME` \| `EXPENSE`), `color` (hex). 15 defaults are created on first use. Deleting one leaves its transactions uncategorised and removes its budgets. |
| GET | `/finance/transactions?accountId=&categoryId=&from=&to=&limit=` | Newest first, `limit` 1–500 (default 100). `accountId` matches either side of a transfer. |
| POST | `/finance/transactions` | `kind` (`INCOME`, `EXPENSE`, `TRANSFER`), `accountId`, `amountMinor` (> 0), `date`, `description`, `categoryId?` (must match the kind), `transferAccountId` (transfers only; same currency, different account), `counterparty?` (who it went to or came from: a bank, person or shop, up to 120 characters; not allowed on a transfer between your own accounts), `transferOut?` (money sent to someone else: needs `kind: EXPENSE` and a `counterparty`; files it under a "Transfers out" expense category, created on first use), `status?` (`POSTED` default, or `PENDING`), `notes?`. |
| PATCH / DELETE | `/finance/transactions/:id` | PATCH: `amountMinor`, `date`, `description`, `categoryId`, `counterparty` (or `null`), `status`, `notes`. |
| GET | `/finance/counterparties` | Up to 30 banks, people and shops you've used, most recent first, each once (form suggestions). |
| GET | `/finance/budgets?month=` | Each `{ categoryName, currency, amountMinor, spentMinor, remainingMinor, ratio, over }`. |
| POST | `/finance/budgets` | `categoryId` (expense), `amountMinor`, `currency`. Monthly; posting again for the same category and currency replaces the amount. |
| PATCH / DELETE | `/finance/budgets/:id` | |
| GET / POST / PATCH / DELETE | `/finance/goals` | `name`, `targetMinor`, `currency`, `savedMinor?`, `targetDate?`, `accountId?` (same currency). Progress is the linked account's balance, or `savedMinor`. PATCH also takes `archived`. Responses add `progressMinor`, `ratio`, `reached`. |

### Savings goals: locks and auto-save (D33)
- `POST /finance/goals` and `PATCH /finance/goals/:id` also take `lockedUntil` (a date after today; while locked it can only be extended) and `autoSave`: `{ amountMinor, every: DAILY|WEEKLY|MONTHLY, mode: REMIND|RECORD, start (today or later), fromAccountId? }`, or `null` to stop it. `fromAccountId` is required when the goal tracks an account.
- Goals come back with `locked`, `lockBrokenAt`, the `autoSave*` fields, and `autoSaveDue` (the date of a REMIND save waiting for a tap, else null).
- While a goal is locked: lowering `savedMinor` or `targetMinor`, changing `accountId`, archiving or deleting it returns 400, and so does recording an expense or transfer out of its account or deleting a deposit into it.
- `POST /finance/goals/:id/contribute` takes `{ amountMinor, date?, fromAccountId? }`: a transfer into the tracked account, or a bump to a hand-kept goal.
- `POST /finance/goals/:id/auto-save` takes `{ action: "save" | "skip" }` for a due REMIND save.
- `POST /finance/goals/:id/break-lock` ends a lock early and records `lockBrokenAt`.
- RECORD auto-saves that are due are recorded whenever goals, accounts, transactions or the summary are read.

## Health: `/health`

A personal health log ([D15](Decisions.md#d15-finance-and-health-are-software-first-partnership-second-2026-11-27), [D17](Decisions.md#d17-health-is-a-log-not-advice-and-apex-stores-no-medical-files-2026-11-27)), not connected to any provider and never interpreting readings.

| Method | Path | Notes |
|---|---|---|
| GET | `/health/summary` | `{ medsToday: { due, taken, active }, nextAppointment, latestVitals (one per type), symptoms7d: { entries, top } }` |
| GET | `/health/medications?archived=true` | Each with `today: { due, taken, doses }` and `adherence7d: { due, taken, ratio }`. Extra doses on one day don't cover another. |
| POST / PATCH / DELETE | `/health/medications` | `name`, `dosage?`, `instructions?`, `timesPerDay` (0 = as needed, max 12), `startDate` (default today), `endDate?`, `prescriber?`. PATCH takes `archived` to stop tracking. |
| POST | `/health/medications/:id/doses` | `{ date?, status? (TAKEN \| SKIPPED), note? }` |
| DELETE | `/health/doses/:id` | |
| CRUD | `/health/symptoms` (range) | `date`, `name`, `severity` (1–10), `notes?`. Several a day are fine. |
| CRUD | `/health/vitals?type=&from=&to=` | `type` (`BLOOD_PRESSURE`, `HEART_RATE`, `BLOOD_GLUCOSE`, `TEMPERATURE`, `OXYGEN_SATURATION`, `RESPIRATORY_RATE`), `value`, `value2` (blood pressure only: diastolic), `unit?` (default per type; glucose `mmol/L` or `mg/dL`, temperature `°C` or `°F`), `measuredAt?`. Readings outside plausible ranges are rejected as typos; edits are re-checked. |
| CRUD | `/health/appointments?when=upcoming\|past` | `title`, `providerName?`, `location?`, `startsAt`, `status?` (`SCHEDULED`, `COMPLETED`, `CANCELLED`), `notes?`. Sorted by time. |
| CRUD | `/health/documents` | `title`, `type` (`LAB_RESULT`, `PRESCRIPTION`, `REPORT`, `IMAGING`, `VACCINATION`, `INSURANCE`, `OTHER`), `date`, `issuer?`, `url?` (http/https only), `notes?`. Metadata only; no file upload. |

## Areas: `/areas`, `/entries`

The user's pillars ([spec](spec-areas.md)). Built-in areas (`running`, `football`, `recovery`, `coding`, `habits`, `finance`, `health`) are created on first use. Built-ins added in a later release are placed after the user's existing order. They can be hidden (D14) and reordered, but not edited. Hidden built-ins get no coach recommendations.

| Method | Path | Body / returns |
|---|---|---|
| GET | `/areas` | Active areas in order, each with its active `metrics`. `?archived=true` includes archived ones. |
| GET | `/areas/templates` | `{ templates, icons, colors }` for the "Add an area" gallery |
| GET | `/areas/summary` | Dashboard tiles: each visible custom area with its first metric's `today`, `week`, `targetProgress`, `streak` |
| POST | `/areas` | `templateKey?`, `name`, `icon`, `color`, `purpose?`, `metrics?` (omit to use the template's). At most 20 custom areas. |
| PATCH | `/areas/:id` | Custom: `name?`, `icon?`, `color?`, `purpose?`. Built-in: `hidden` only. |
| POST | `/areas/reorder` | `{ ids }` in the new order |
| POST | `/areas/:id/archive` | Archives a custom area (history kept) |
| GET | `/areas/:id/stats` | Per metric: `today`, `week`, `targetProgress { value, target, period, met }`, `streak`, 12 `weeks`, `totalEntries` |
| POST | `/areas/:id/metrics` | `name`, `type`, `unit?`, `direction?`, `combine?` (defaults by type), `targetValue?` + `targetPeriod?` (both or neither). At most 10 per area. |
| PATCH | `/areas/:id/metrics/:metricId` | Same fields except `type` |
| DELETE | `/areas/:id/metrics/:metricId` | Archives the metric (entries kept) |
| GET | `/entries` | `?areaId=` or `?metricId=`, plus `from`/`to`. Newest first, at most 200. |
| POST | `/entries` | `metricId`, `date`, `value`, `note?`. Values are checked by type: ratings 1–10, yes/no 0 or 1, counts whole numbers, nothing negative. |
| PATCH / DELETE | `/entries/:id` | Edit or delete one entry |

Every nested route checks that the area, metric or entry belongs to the caller and returns 404 otherwise.

