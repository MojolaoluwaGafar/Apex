# Apex: Database

PostgreSQL through Prisma 7 (`apps/api/prisma/schema.prisma`) with the `@prisma/adapter-pg` driver adapter.

## Models

| Model | Purpose | Notable fields |
|---|---|---|
| `User` | Account | `email` (unique), bcrypt `password`, `role` (`USER`/`ADMIN`), `onboardedAt` (null shows onboarding), `interests` (picked aspect keys, D21), `reminderPrefs` (JSON: which reminder kinds are on and when, D26) |
| `Task` | Daily to-dos | `title`, `done`, `dueDate?` |
| `CoachFlag` | When a coach rule started and stopped firing (D27) | `ruleId` (unique per user), `title`, `severity`, `firstSeenAt`, `lastSeenAt`, `resolvedAt?`. Recommendations themselves stay derived |
| `CoachMessage` | A turn in the Claude coach thread (D27) | `role` (`USER`/`COACH`), `content`, `model?`, `createdAt`. The data snapshot sent with each call is not stored |
| `NotificationDismissal` | A reminder the user dismissed (D26) | `key` (e.g. `task:<id>`, `med:<id>:<date>`), `dismissedAt`. Unique on `(userId, key)`; pruned after 60 days. Reminders themselves are derived, never stored |
| `Run` | One run | `date`, `distanceKm`, `durationSec`, `effort?` 1–10, `route?`, `weather?`, `shoe?`, `notes?`, `routePoints?` (JSONB GPS trace `[lat, lng, sec][]` from live tracking) |
| `FootballSession` | Training or match | `type` (`TRAINING`/`MATCH`), `minutes`, `position?`, `opponent?`, `goals`, `assists`, `chances`, `tackles`, `rating?` 1–10, `coachFeedback?`, `clipUrl?` |
| `ClubProgress` | Club/trial pipeline | `club`, `stage` (`CONTACTED`/`TRIAL`/`OFFER`/`SIGNED`/`REJECTED`), `date` |
| `WellnessLog` | One row per user per day | `sleepHours?`, `weightKg?`, `waterL?`, `mood?` 1–5 (calories moved to the Nutrition area, D24). Unique on `(userId, date)` |
| `Workout` | Strength, mobility, conditioning | `type`, `title`, `durationMin`, `setting` (`GYM`/`HOME`, null for older logs), `routineKey` |
| `WorkoutExercise` | One exercise in a workout (D20) | `exerciseKey` (static library, not a FK), `position`, `notes`, `userId` (copied from the workout for per-exercise queries) |
| `WorkoutSet` | One set | `position`, `reps`, `weightKg`, `durationSec`, `warmup`; which are filled depends on the exercise's measure |
| `CodingSession` | Coding/career work | `hours`, `project?`, `commits`, `featuresCompleted`, `bugsFixed`, `concepts?` |
| `Habit` | A daily habit | `name`, `targetPerWeek` (1–7), `archived`, `areaId?` (deleting the area unlinks it) |
| `HabitLog` | A habit checked off on a day | `date`. Unique on `(habitId, date)` |
| `Goal` | Weekly goal | `title`, `weekStart` (Monday), `done`, `areaId?` (deleting the area unlinks it) |
| `Area` | A pillar of the user's life ([spec](spec-areas.md)) | `kind` (`BUILTIN`/`CUSTOM`), `builtinKey?` (unique per user), `templateKey?`, `name`, `icon`, `color`, `purpose?`, `position`, `hidden`, `archivedAt?`. Built-in rows only carry visibility and order; their data lives in the modules above |
| `Metric` | Something tracked in a custom area | `type` (`NUMBER`/`DURATION`/`COUNT`/`BOOLEAN`/`RATING`), `unit?`, `direction`, `combine` (`SUM`/`AVERAGE`/`LATEST`/`ANY`), `targetValue?` + `targetPeriod?` (`DAY`/`WEEK`), `position`, `archivedAt?` |
| `FinanceAccount` | Where money lives (D16) | `type`, `currency` (ISO 4217), `openingBalanceMinor` (BIGINT), `provider` (`MANUAL`), `externalId?`, `archivedAt?`. Balance is derived, never stored |
| `FinanceCategory` | Income or expense category | `name`, `kind`, `color`. Unique on `(userId, kind, name)`; 15 defaults on first use |
| `FinanceTransaction` | Money in, out or between accounts | `kind` (`INCOME`/`EXPENSE`/`TRANSFER`), `amountMinor` (BIGINT, positive), `date`, `accountId`, `transferAccountId?`, `categoryId?` (SET NULL), `counterparty?` (who it went to or came from, as typed), `status` (`PENDING`/`POSTED`), `provider`, `externalId?` |
| `Budget` | Monthly limit for an expense category | `categoryId`, `currency`, `amountMinor`. Unique on `(userId, categoryId, currency)` |
| `SavingsGoal` | Something to save for | `targetMinor`, `savedMinor`, `currency`, `targetDate?`, `accountId?` (progress follows that account), `lockedUntil?`, `lockBrokenAt?`, auto-save rule (`autoSaveAmountMinor`, `autoSaveEvery`, `autoSaveMode`, `autoSaveStart`, `autoSaveNext`, `autoSaveFromId`) (D33) |
| `Medication` | Something taken regularly or as needed (D17) | `name`, `dosage?`, `timesPerDay` (0 = as needed), `startDate`, `endDate?`, `archivedAt?`, `provider`, `externalId?` |
| `MedicationDose` | One dose taken or skipped | `date`, `takenAt`, `status` (`TAKEN`/`SKIPPED`) |
| `SymptomLog` | A symptom on a day | `name`, `severity` (1–10). Several per day allowed |
| `VitalReading` | Blood pressure, heart rate, glucose… | `type`, `value`, `value2?` (diastolic), `unit`, `measuredAt`, `provider`, `externalId?` |
| `JobApplication` | One job application (D23) | `company`, `role`, `stage` (`JobStage`), `stageChangedAt`, `appliedAt?`, `workMode?`, `location?`, `url?`, `salary?` (text), `listingKey?` (curated feed key), `notes?` |
| `JobStageChange` | Timeline: each stage an application entered | `stage`, `at` → `JobApplication` (cascade) |
| `JobInterview` | One interview round | `kind`, `scheduledAt`, `durationMin?`, `outcome`, `with?`, `notes?`, `userId` copied from the application |
| `JobContact` | A person at the company | `name`, `title?`, `email?`, `phone?`, `link?`, `notes?` |
| `Appointment` | A booked visit | `title`, `providerName?`, `startsAt`, `status`, `provider`, `externalId?` |
| `HealthDocument` | A record's details and link (no file) | `type`, `date`, `issuer?`, `url?` |
| `Entry` | One logged value for a metric | `date`, `value`, `note?`, `userId` (denormalised for scoping). Several per metric per day are allowed and combined by `combine` (D12) |

Every pillar table has `userId` → `User` with **`onDelete: Cascade`** and an index on `(userId, date)`. `Task` is the exception: its relation is `RESTRICT` (it predates V1), so delete a user's tasks before deleting the user.

## Conventions

- **Day-level dates** are `@db.Date` (Postgres `DATE`). Prisma returns them as UTC midnight, and the web app formats them with `timeZone: "UTC"` so they never shift by a day.
- **Weeks** start on Monday (UTC); see `src/shared/utils/dates.ts`.
- **IDs** are `cuid()` strings.
- **Derived numbers are never stored.** Pace, records, streaks, weekly totals and correlations are computed on read, so editing or deleting an entry can't leave them stale.

## Migrations

| Migration | Adds |
|---|---|
| `20260722105931_init` | `User`, `Role` |
| `20261121000000_add_task` | `Task` |
| `20261126081838_add_v1_modules` | Every Sprint 3–5 table and enum above |
| `20261126205450_add_run_route` | `Run.routePoints` |
| `20261127010518_add_areas` | `Area`, `Metric`, `Entry` and their enums |
| `20261127051410_link_goals_habits_to_areas` | `Goal.areaId`, `Habit.areaId` (nullable, `ON DELETE SET NULL`) |
| `20261127081531_add_finance_and_health` | Finance (`FinanceAccount`, `FinanceCategory`, `FinanceTransaction`, `Budget`, `SavingsGoal`) and Health (`Medication`, `MedicationDose`, `SymptomLog`, `VitalReading`, `Appointment`, `HealthDocument`) with their enums |
| `20261127094848_add_workout_exercises` | `WorkoutSetting` enum, `Workout.setting` and `routineKey`, `WorkoutExercise` and `WorkoutSet` |
| `20261127131223_add_onboarding` | `User.onboardedAt` and `User.interests` |
| `20261127151524_add_jobs` | `JobStage`, `JobWorkMode`, `InterviewKind`, `InterviewOutcome` enums; `JobApplication`, `JobStageChange`, `JobInterview`, `JobContact` |
| `20261203210608_add_transaction_counterparty` | `FinanceTransaction.counterparty` |
| `20261204080000_move_calories_to_nutrition` | Data move (D24): copies `WellnessLog.calories` into a Calories metric in each user's Nutrition area (creating the area if needed), then drops the column |
| `20261204090000_add_notifications` | `User.reminderPrefs` (JSON, default `{}`) and `NotificationDismissal` (`key` unique per user) |
| `20261204100000_savings_lock_autosave` | `AutoSaveFrequency`, `AutoSaveMode` enums; `SavingsGoal.lockedUntil`, `lockBrokenAt` and the `autoSave*` columns (D33) |
| `20261204110000_coach_memory` | `CoachRole` enum; `CoachFlag` (unique per user and rule) and `CoachMessage` (D27 phase 1) |

```bash
cd apps/api
npx prisma migrate dev --name <change>   # create and apply a migration in development
npx prisma migrate deploy                # apply pending migrations (CI/production)
npx prisma generate                      # regenerate the client after schema changes
npx prisma studio                        # browse data
```

The test suite uses its own database, `<DATABASE_URL name>_test`, which it creates and migrates automatically. It never touches the development database.
