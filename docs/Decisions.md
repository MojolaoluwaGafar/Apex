# Apex: Decisions

A short record of choices that shape the code, and why.

## D1. Monorepo with pnpm and Turborepo
The API and web app live side by side with one `pnpm dev`. Turborepo runs `dev`, `build`, `lint`, `check-types` and `test` across both.

## D2. Express 5, Prisma 7 and Zod
Express 5 forwards errors thrown in async handlers, so controllers simply `throw` and one error handler formats the response. Zod validates every request body and environment variable.

## D3. One generic, owner-scoped CRUD router
Most pillars are "log an entry, list, edit, delete". `createCrudRouter()` does this once, with authentication and per-user scoping, so a missed ownership check in one module can't leak another user's data. Modules add only what's special to them, such as stats, upserts and toggles.

## D4. No router library in the web app (2026-11-26)
With seven pages, simple state-based switching is enough and avoids a dependency. The current page is saved in localStorage so a refresh stays put. **Trade-off:** pages have no URLs, so there's no deep linking and the back button doesn't move between pages. Revisit with React Router if those start to matter.

## D5. Derived metrics are computed, never stored
Pace, 5K/10K records, streaks, weekly totals and correlations are calculated from the raw entries on each request. Data volumes are small (one person, a few entries a day), and this means edits and deletes can never leave totals stale.

## D6. Dates are UTC days, weeks start Monday
Entries are day-level, so they're stored as Postgres `DATE` (UTC midnight) and weeks run Monday to Sunday in UTC. This keeps week totals and streaks consistent between the server and the browser. **Trade-off:** near midnight local time, "today" on the server can differ from the user's local day by one (for example, 00:30 local time in UTC+1 is still the previous day in UTC). A per-user time zone setting would fix this if it becomes annoying.

## D7. AI coach: rules first, Claude optional (2026-11-26)
`coach.rules.ts` gives instant, free, offline recommendations from the user's own numbers: mileage jumps over 30%, short sleep, rating trends, broken streaks, weekly targets and strong correlations. Claude adds written advice on top, only when `ANTHROPIC_API_KEY` is set and only when the user clicks for it, so viewing pages never costs anything. The request uses `claude-opus-5-5` at effort `medium` with the server-side refusal fallback enabled.

## D8. Correlations need at least 5 paired days
Pearson's r over fewer points is noise. Patterns only appear once at least 5 days have both measures logged, and the coach only raises one as a recommendation at |r| ≥ 0.5 over 8 or more days. The UI labels them "correlation, not proof".

## D9. Tests run against a separate database (2026-11-26)
Integration tests hit the real API and real Postgres, through Supertest and Vitest, but in `<db>_test`. The setup refuses any database whose name doesn't end in `_test`, so the development data is never touched.

## D10. Wellness is one row per day
Sleep, weight, water, calories and mood describe a day, not an event. Making `(userId, date)` unique, and making `POST` an upsert, means logging twice updates the day instead of creating duplicates.

## D11. The current areas are the base of the areas model (2026-11-27)
When users can add their own areas to track ([Roadmap → User-defined areas](Roadmap.md#user-defined-areas-and-learning-proposed)), Running, Football, Recovery, Coding and Habits stay as they are: specialised modules with their own tables, pages, stats and features. They become the built-in areas, which a user can switch on or off. Areas the user adds use a new generic model (`Area`, `Metric`, `Entry`) and sit alongside them. Existing data isn't migrated. **Why:** the built-in areas have features a generic metric engine can't express well (live GPS routes, match stats, one wellness row per day). Keeping them avoids a risky data migration and keeps the code that already works. **Trade-off:** shared features (dashboard tiles, coach, learning layer) have to work with two kinds of area, so they need a small common interface that each area implements.

## D12. Custom-area metrics allow several entries a day (2026-11-27)
Each log in a custom area is its own `Entry` (for example, 20 min of Spanish in the morning and 15 in the evening). Daily and weekly values are calculated using the metric's `combine` rule: `SUM` for durations, counts and most numbers, `AVERAGE` for ratings, `ANY` for yes/no, `LATEST` for things like body weight. **Trade-off:** stats always aggregate instead of reading one row per day, which is fine at this data size (D5). See [spec-areas.md](spec-areas.md#42-metrics).

## D13. Apex ships a curated learning library (2026-11-27)
Each area's Learn tab offers resources curated by Apex, organised by template, stored as versioned JSON in the repo and loaded into a `LibraryItem` table. Users save items into their areas and can add their own. Claude only recommends resources from the library or the user's own list, never invented links. **Trade-off:** someone has to write and maintain the content, and links need checking.

## D14. Built-in areas can be hidden (2026-11-27)
Every user gets one `Area` row per built-in module with a `hidden` flag. Hiding removes it from navigation, the dashboard, the coach and insights. Its data stays, and showing it again restores everything.

## D15. Finance and Health are software-first, partnership-second (2026-11-27)
Both are meant to become real: a custodial wallet that holds users' actual money, and a platform that books real appointments and prescriptions with real hospitals and pharmacies ([Roadmap → Platform tracks](Roadmap.md#platform-tracks-finance-and-health-proposed-2026-11-27)). Neither is achievable by code alone — holding money needs a licensed partner (a bank or a banking-as-a-service provider) plus KYC/AML; connecting to real providers needs business agreements and responsible handling of real health data. So both ship first as sandboxed, software-only versions inside the same hand-built-per-pillar pattern as the rest of Apex (D11): a personal money tracker and a personal health log, with the data model and UI built as though a partner already existed, so the real integration can swap in later behind the same interface. **Why:** keeps the product moving without quietly becoming a thing that holds real money or offers real medical services without the licensing that requires. **Trade-off:** the "real" version of these two pillars depends on work that isn't code — partnerships, compliance, possibly a licensed entity — and that part has no engineering shortcut.

## D16. Money is integer minor units, and balances are derived (2026-11-27)
Every amount in Finance is a whole number of minor units (kobo, cents) stored as a Postgres `BIGINT`, with an ISO 4217 code on each account, never a float. The API sends numbers (exact up to 2^53, and inputs are capped at 10^15), and the web app converts using each currency's own decimal places from `Intl`. Account balances are the opening balance plus income, minus expenses, plus or minus transfers, computed on read (D5); pending transactions are reported separately from posted ones. Transfers only move between accounts in the same currency, because there are no exchange rates in v1. Every account and transaction carries `provider` (only `MANUAL` today) and `externalId`; records from a non-manual provider are read-only in Apex, which is where a ledger partner's data will plug in (D15). Finance uses hand-written routes instead of the generic CRUD router (D3), because bigints need converting and transactions need cross-record checks. Accounts with history are archived, not deleted. **Why:** minor units are how banking partners represent money, so the shape won't change when a real ledger arrives, and floats can't add up money exactly. **Trade-off:** no multi-currency totals or conversions; each currency is summarised on its own.

## D17. Health is a log, not advice, and Apex stores no medical files (2026-11-27)
Medications, doses, symptoms, vitals, appointments and documents are personal records only. Apex never interprets a reading: the vital ranges in the API catch typos (a heart rate of 700), not medical judgement, and the page says plainly that it isn't medical advice or connected to any provider. Documents are metadata plus an optional http(s) link; Apex doesn't upload or store the files. Weight stays in the daily wellness log (D10) rather than being duplicated as a vital. Records that a provider could own carry `provider` / `externalId` like Finance, and the generic CRUD router gained a `guardRecord` hook so non-manual records are read-only. **Why:** storing real medical files and giving health guidance both carry obligations Apex can't meet yet (D15). **Trade-off:** users keep the files somewhere else, and health data sits in the same database as everything else, with no extra encryption at rest yet.

## D18. Coding resources are a static list until the library exists (2026-11-27)
The Coding page links to 9 hand-picked learning sites, 6 free and 3 paid. The curated library from D13 isn't built yet (it's phase 3 of [spec-areas](spec-areas.md)), so the list is a typed constant in the web app (`features/coding/resources.ts`) with the fields a `LibraryItem` will have (title, URL, type, level, cost, summary, tags), ready to move into the library unchanged. Descriptions say what each site is, not what it costs, because prices change. **Trade-off:** the list ships with releases and nobody checks the links yet.

## D19. Web tests: Vitest in Node, pure logic first (2026-11-27)
`apps/web` uses Vitest, the same runner as the API, with its own `vitest.config.ts` so tests don't load the dev server's HTTPS and proxy setup. Tests run in plain Node and cover pure modules (the live-run state machine and its storage, with an in-memory `localStorage`). Logic worth testing goes into plain `.ts` functions, as `prepareFreshRun()` was, rather than staying inside components. `pnpm test` at the root runs both apps through Turborepo. **Trade-off:** components and hooks aren't covered; testing them needs a DOM environment (jsdom or happy-dom) and React Testing Library, which are more dependencies.

## D20. Workouts log exercises and sets against a static library (2026-11-27)
A workout now holds exercises (`WorkoutExercise`), each with sets (`WorkoutSet`: reps, weight in kg, duration, warm-up flag), in their own tables inside the Strength/recovery pillar (D11). Exercises and routines come from a static, typed library in the API (`recovery/workouts.catalog.ts`: 43 exercises, 10 routines), served at `GET /recovery/library`. Unlike the coding resources (D18), it lives in the API, because the API checks every set against its exercise's measure (weight × reps, reps with optional added weight, or a timed hold) and works out records. Logged exercises point at the library by a stable `exerciseKey` string, not a foreign key, so the library can later move into a table, and user-made exercises can join it, without migrating logged data. Home workouts are `setting: HOME` on the same `Workout` model, and the API rejects gym kit in them. *Amended 2026-11-27:* "home" allows light kit, meaning dumbbells and a kettlebell (`HOME_EQUIPMENT`), on top of bodyweight moves; benches, racks, barbells, machines, cables and bars stay gym-only, so a dumbbell exercise that needs a bench is still a gym exercise. At least one home routine stays fully bodyweight. Progress and personal records (heaviest set, Epley estimated 1RM from 1–12 reps, best session volume, most reps, longest hold) are derived on read (D5); warm-up sets never count. A record shows on the workout that first beat an earlier session, so a first session sets none and a tie doesn't count. Workouts moved off the generic CRUD router (D3), because a workout is written together with its exercises and sets and checked against the library; a PATCH with `exercises` replaces the whole list. `WorkoutExercise` copies `userId` from its workout (it never changes) so one indexed query fetches an exercise's history. Body weight stays in the daily wellness log (D10). **Trade-off:** kilograms only, no user-made exercises or routines yet, and the library ships with releases. The guided live session (Roadmap) is the next phase and will write this same shape.
