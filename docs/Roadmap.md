# Apex: Roadmap

## Sprint order

- **Sprint 0: Foundation** ✅ done
  pnpm + Turborepo monorepo, `apps/api` (Express 5 + TypeScript + Prisma 7/PostgreSQL + Zod + Pino), `apps/web` (React 19 + Vite).

- **Sprint 1: Authentication** ✅ done
  `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, with Zod validation, bcrypt, JWT and bearer-auth middleware.

- **Sprint 2: Dashboard shell** ✅ done
  Login/register screens, authenticated app shell with navigation, and a dashboard with today's snapshot, this week's progress, tasks, streaks and the top coach recommendations, all from real data.

- **Sprint 3: Running** ✅ done
  Log runs (distance, time, effort, route, weather, shoe, notes). Weekly and monthly mileage, average pace, longest run, and 5K/10K records.

- **Sprint 4: Football** ✅ done
  Training and match sessions (minutes, position, opponent, goals, assists, chances, tackles, rating, coach feedback, clip links) with season stats and goal contributions per 90, plus a club/trial progress tracker.

- **Strength, recovery and coding pillars** ✅ done
  Daily wellness log (sleep, weight, water, mood; calories moved to Nutrition, D24), workouts (strength, mobility, conditioning), and coding sessions (hours, project, commits, features, bugs, concepts learned).

- **Sprint 5: Habits & goals** ✅ done
  Daily habits with a 7-day check-in grid, current and best streaks, weekly targets, and weekly goals.

- **Sprint 6: Analytics** ✅ done
  12-week trend charts per pillar, with a table view, and cross-pillar correlations: sleep vs football rating, running load vs rating, sleep vs coding, habits vs mood, and sleep vs mood.

- **Sprint 7: AI coach** ✅ done
  Rule-based recommendations from your own data (mileage jumps, sleep, rating trends, streaks, weekly targets, patterns), plus optional written advice from Claude when `ANTHROPIC_API_KEY` is set.

## Current status (as of 2026-11-27)

V1 is feature-complete, plus live run tracking, phases 1–2 of user-defined areas, Finance and Health trackers, phase 1 of the Workouts platform (exercise library, sets and personal records), onboarding, and the Jobs pillar. The API has 108 automated tests (unit plus HTTP integration against a separate test database); the web app has 39 unit tests (D19), type-checks and builds.

**Known gaps:**
- No CI pipeline. Deploys to Render from `render.yaml` (one service plus Postgres).
- `pnpm lint` reports 2 errors in `apps/web/src/context/AuthContext.tsx`. Both were there before V1 and are React-hooks lint rules, not runtime bugs.
- No GitHub integration. Commits are entered by hand.
- Dates use UTC days ([Decisions → D6](Decisions.md#d6-dates-are-utc-days-weeks-start-monday)).
- No page URLs in the web app ([Decisions → D4](Decisions.md#d4-no-router-library-in-the-web-app-2026-11-26)).

## User feedback round: scope audit and new directions (2026-11-28)

Early testers (friends, girlfriend) gave feedback: first-time navigation was hard, and they want notifications/reminders, points/badges/levels for improvement, Finance acting more like a locked-savings app (PiggyVest-style), stronger education content, something for entertainment, an AI assistant, and weekly challenges. Before building any of it: a scope audit — does everything already here still belong, and has anything been duplicated under a different aspect's name.

**Found and fixed:**
- Nutrition (template) duplicated the wellness log's `calories` field (D10). Nutrition now owns food/calorie tracking; the wellness log drops that field ([D24](Decisions.md#d24-nutrition-owns-food-and-calories-the-wellness-log-drops-that-field-2026-11-28)). **Built 2026-12-04:** existing calorie logs moved into a Nutrition area, not dropped.
- Career & study (template) overlapped with both Coding & career and Jobs. Keeping it, narrowed to formal study and certifications — distinct from day-to-day coding practice and job hunting. **Built 2026-12-04:** renamed Study & certifications (study time, modules finished, practice-test score, certificates earned); see [D32](Decisions.md#d32-study--certifications-replaces-career--study-leisure--balance-is-a-template-2026-12-04).
- The four templates added for onboarding breadth (D21) — Career & study, Relationships, Nutrition, Creativity — are confirmed as genuinely wanted, not filler, now that Nutrition and Career & study have a clear, non-overlapping purpose.
- The sheer number of pillars and templates (9 built-ins, 11 templates since Leisure & balance) is itself likely part of the "hard to navigate at first" feedback, independent of any single screen's design. Onboarding (D21) already scopes what's visible to what a user actually picks; worth a follow-up pass on navigation itself once the items below are built, rather than cutting pillars that are genuinely wanted.

**New directions, from the feedback:**
- **Notifications & reminders** — a shared service, not a per-pillar feature. See [D26](Decisions.md#d26-notifications-and-reminders-are-one-shared-service-2026-11-28). **Built 2026-12-04:** a bell with an inbox and settings on every screen; in the phone app, reminders are scheduled on the device a week ahead (mobile stage 3).
- **Achievements (points, badges, levels)** — one shared engine reading existing streaks, records and goal completions across every pillar, instead of building this six separate times. See [D25](Decisions.md#d25-points-streak-badges-and-challenges-are-one-shared-achievement-layer-not-per-pillar-2026-11-28). **Built 2026-12-04:** 11 badges with bronze/silver/gold, points and levels, on a Dashboard card and an Achievements page.
- **Weekly challenges** — suggested challenges from the same achievement engine, layered on the existing weekly goals, not a new data model (D25). **Built 2026-12-04:** up to three a week, about 10% over last week; Accept adds one as a weekly goal.
- **Finance, PiggyVest-style savings** — an enhancement to the existing `SavingsGoal` (D16), not a new pillar: locked/fixed-term savings and auto-save rules on top of what's there. **Built 2026-12-04** ([D33](Decisions.md#d33-locked-savings-and-auto-save-are-commitments-apex-enforces-on-what-you-record-2026-12-04)): lock a goal until a date, and auto-save daily, weekly or monthly, either reminded or recorded for a bank standing order.
- **Education** — already mostly covered (Coding resources, D18; the Reading template; the planned Learn tab, phase 3 below). No new pillar; prioritise phase 3 instead of building a fourth overlapping thing.
- **Entertainment** — reframed as a **Leisure & balance** area template: downtime, hobbies and screen time, tied to Recovery as a burnout-prevention signal, not a feature-rich entertainment hub. Uses the existing generic area engine; no new pillar or model. **Built 2026-12-04** ([D32](Decisions.md#d32-study--certifications-replaces-career--study-leisure--balance-is-a-template-2026-12-04)).
- **AI assistant** — staged: first a more proactive, conversational Coach; later a real cross-pillar chat assistant. See [D27](Decisions.md#d27-the-ai-assistant-is-staged-evolve-the-coach-then-a-cross-pillar-chat-2026-11-28). **Phase 1 built 2026-12-04:** the coach remembers how long each flag has stood and shows cleared warnings, and Claude advice is a saved thread that builds on itself and asks one follow-up question you can answer. Phase 2 (the cross-pillar chat) is next.

Items marked **Built** shipped in the 2026-12-04 round; the rest (Mono bank linking, the cross-pillar chat, Education via the Learn tab) are still open. This section records the decisions so each build round has a clear, agreed scope instead of adding more one at a time.

**From phone testing (2026-12-03), built:** Finance's add-transaction form now always reads From → To. Expenses and income can name the other party (a shop, bank, employer or person; suggested from past entries), and a transfer can go to **someone else** instead of one of your accounts. Money sent to someone else counts as spending, under a "Transfers out" category (`FinanceTransaction.counterparty`, plus `transferOut` on create).

## Mobile app and bank linking (mobile in progress, 2026-12-03)

Two asks, both building on things already in motion:

- **Mobile app.** Wrap the existing React web app in Capacitor (already the plan under Later/beyond V1, now prioritised) rather than a full native rewrite. This is what makes background GPS tracking for live runs possible, and — just as important — real OS push notifications for the shared notification/reminder service (D26), which web push can't do reliably, especially on iOS. Faith, Habits & goals and Health (medication doses) are the features pushing hardest for this, since reminders matter most there.
- **Bank linking, Finance.** Real account connection via Mono (not Okra, which shut down in 2025 — see [D28](Decisions.md#d28-bank-account-linking-uses-mono-not-okra-2026-12-02)): read-only transaction sync for easier expense tracking, on top of the existing manual entry. Uses the `provider`/`externalId` fields already built into Finance for this (D16). **Blocked on:** the user registering a Mono developer account and getting sandbox API keys — nothing to build against yet without that.

**Mobile, built so far** (learning log: [Mobile-Notes.md](Mobile-Notes.md)):
- **Stage 1: Capacitor shell.** Capacitor 9 wraps the web app for Android and iOS (`apps/web/android`, `apps/web/ios`, app ID `app.apex.life`). The app bundles the web build and calls the Render API by absolute URL ([D30](Decisions.md#d30-the-mobile-app-bundles-the-web-build-and-calls-the-api-by-absolute-url-2026-12-03)). The debug APK builds on Windows; iOS needs a Mac with Xcode.
- **Stage 2: background GPS.** Live runs keep tracking with the phone locked in the app: an Android foreground service with a "tracking your run" notification, and iOS's location background mode, through one location source the run tracker reads from ([D31](Decisions.md#d31-background-gps-goes-through-one-location-source-backed-by-the-community-plugin-2026-12-03)). The browser version is unchanged.
- **Stage 3: reminders as phone notifications.** The shared reminder service (D26) schedules the next week of reminders on the phone with `@capacitor/local-notifications`, so they fire with the app closed and the server asleep. Tapping one opens the right page.

**Also new:** the mobile build is explicitly meant to teach, not just ship — the builder hasn't made a mobile app before and wants to learn from doing this one. See [D29](Decisions.md#d29-the-mobile-app-is-also-a-learning-project-2026-12-02).

## Live run tracking (2026-11-26)

The Running page has **Start a run**: a full-screen tracker using the browser's GPS. It shows distance, time, current and average pace, and km splits with a buzz and an optional spoken cue at each km. It draws the route on an OpenStreetMap map (Leaflet) and saves the trace with the run.

- Keeps the screen awake with the Wake Lock API. A web page can't track with the screen locked, especially on iOS. Background tracking needs a native wrapper (see below).
- The run in progress is saved to `localStorage` on every GPS update, so a reload or crash reopens it.
- GPS filtering: fixes worse than 30 m are dropped, as are movements smaller than the GPS uncertainty (jitter) and jumps faster than 12 m/s.
- Phones only expose GPS on HTTPS. The dev server uses a self-signed certificate (`@vitejs/plugin-basic-ssl`) and listens on the LAN, and `/api` is proxied through Vite. Open `https://<laptop-ip>:5173` on the phone and accept the certificate warning once.

## Football and Workouts: live session recording (proposed, 2026-11-27)

The same "start it live, capture it, review, save or discard" shape as the Running tracker (see above), extended to the pillars where it makes sense:

- **Football — live session recording.** Record a training session or match as it happens rather than filling in a form afterward: the existing stats fields (minutes, position, goals, assists, chances, tackles, rating, coach feedback), plus clip links, captured during or right after the session so nothing gets forgotten. A real driver behind this one: making it fast to turn a session into something worth sending to a scout or an investor — a clean, shareable summary of stats and highlights, not a raw data dump.
- **Workouts — a gym-instructor interface.** Rather than logging a workout after the fact, a guided in-session flow: today's workout, the exercises and stretches in order, sets/reps or hold times to follow along with live, building on the existing Strength/recovery pillar (wellness log, workouts) instead of replacing it.
  - **Phase 1, the exercise library and tracking: ✅ built (2026-11-27, [D20](Decisions.md#d20-workouts-log-exercises-and-sets-against-a-static-library-2026-11-27)).** The Recovery page has four views: Workouts, Library, Progress and Daily log.
    - *Library:* 43 exercises (17 bodyweight, 7 that need only dumbbells or a kettlebell, 19 that need gym kit), each with muscle group, equipment and steps, plus 10 routines (4 gym, 6 home, one of them dumbbell-based). "Log this workout" turns a routine into a pre-filled log.
    - *Tracking:* each workout logs exercises with sets × reps × weight (reps for bodyweight moves, seconds for holds), with warm-up sets marked. Weights are kg. This is lifting load, separate from body weight in the daily log.
    - *Home workouts:* a Gym / Home switch on the same model. Home allows bodyweight moves plus light kit (dumbbells, a kettlebell); the API rejects benches, racks, barbells, machines, cables and bars there.
    - *Progress:* a per-exercise chart (estimated 1RM, top weight or volume; reps or hold time for bodyweight and timed moves), personal records, and PR badges on the workout that set them. All derived, nothing stored.
  - **Phase 2, the guided live session: proposed, not built.** Follow a routine set by set in real time (rest timer, next exercise, hold countdowns), with the Running tracker's start, review, save-or-discard shape, writing the same exercises and sets as phase 1.
  - **Later, not built:** user-made exercises and routines, lb units, and "last time" values while logging.
- **Coding — learning resources, not a live session (decided 2026-11-27).** No "record a session" equivalent for coding, but a concrete first step: embed curated links to free and paid sites that help users become better developers (e.g. freeCodeCamp, MDN, The Odin Project, CS50, roadmap.sh, Exercism on the free side; Frontend Masters, Educative, Egghead on the paid side — starter list, not final) directly on the Coding pillar page, in the same spirit as the curated learning library already built for custom areas (D13).

Both Football and Workouts keep their own existing tables and pages (D11) — this is new capability inside those pillars, not a new pillar.

## Jobs: search pipeline + opportunities feed (built, 2026-11-27)

A new built-in pillar, not a sub-feature of Coding & career ([D22](Decisions.md#d22-jobs-is-its-own-pillar-cross-linked-from-coding--career-2026-11-27), [D23](Decisions.md#d23-jobs-pipeline-stages-are-one-enum-with-a-logged-history-and-the-feed-is-curated-sources-2026-11-27)). Own tables, own page, own nav entry and dashboard tile (D11).

**Built:**
- **Application pipeline.** Company, role, stage, work mode, location, pay, link and notes per application. Stages: Saved → Applied → Screening → Interviewing → Offer, closing as Accepted, Rejected or Withdrawn. A funnel strip filters by stage; each application opens in the deck with one-tap next moves, a timeline of every stage change and its date, interview rounds (type, date and time, who with, outcome; numbered by date) and contacts (name, title, email). Applications quiet for 10+ days in Applied get a "follow up" flag.
- **Stats.** Open applications, next interview, offers, and response rate (applications that heard back out of those sent).
- **Opportunities feed (v1, curated).** 23 hand-checked sources, AI first: 10 AI company careers pages and an AI/ML job board, then startup boards, general and remote boards, and African boards and talent networks. Filter AI roles / Everything. "Track a role" on a company pre-fills a saved application linked to that listing.
- **Cross-links.** Coding & career shows a Job search card (open applications, next interview, follow-ups due) linking to Jobs; the dashboard has an Open applications tile. Both read one summary query (`jobsSummary`), not the Jobs tables. Onboarding has a "Job search" aspect.

**Deferred, not built:**
- Live job listings from job-board APIs (and matching them to you); the feed lists sources, not individual ads.
- Interview reminders and calendar export; interview scheduling beyond a date and time.
- Attaching CVs and cover letters per application, and editing contacts in place (add and remove only).
- Coach rules for job search (e.g. "3 applications waiting on a follow-up").

## Onboarding: built (2026-11-27)

A full-screen first-run flow ([D21](Decisions.md#d21-onboarding-picks-life-aspects-and-every-aspect-is-a-built-in-or-a-template-2026-11-27)):

1. **Pick** from 20 life aspects: 9 backed by built-in modules (Running, Football, Gym & home workouts, Sleep & recovery, Health, Money, Coding, Job search, Habits & goals) and 11 backed by area templates (Reading, Language, Music, Faith, Mindfulness, Writing, Study & certifications, Relationships, Nutrition, Creativity, Leisure & balance).
2. **Review** each picked aspect's features, marked ready or coming soon, and what will change (new areas, built-ins hidden or shown again), then start.

Picked built-ins are shown and the rest hidden (data kept). Picked template aspects become custom areas with the template's metrics. Every existing account sees it once on its next login; "Skip for now" leaves areas as they are. Manage areas has a **Your interests** card with the picks, every planned feature for them, and **Change interests** to rerun it.

**Later, not built:** turning "coming soon" items into real roadmap tracking (votes, notify me), and suggesting starter goals and habits per aspect.

## Discard-run bug: fixed (2026-11-27)

Reported: discarding a finished-but-unsaved run and tapping "Start a run" again re-showed the same stale "run complete" summary instead of starting a fresh tracker. Fixed: `RunningPage.tsx`'s `startRun()` now calls `clearTracker()` whenever `hasRunInProgress()` is false (i.e. drops any leftover finished-but-unsaved state, but never a run that's genuinely still running or paused), and `LiveRun.tsx`'s discard handler calls `tracker.reset()`, which clears `localStorage` and dispatches the state machine back to `idle` before closing. Confirmed by reading both files; worth one real device test to close the loop.

## Platform tracks: Finance and Health (proposed, 2026-11-27)

Two further pillars are wanted as genuinely real features, not simulations: a **custodial wallet** (Finance) that actually holds and moves users' money, and a **hospital/pharmacy platform** (Health) that books real appointments and fills real prescriptions with real providers. Neither of these is achievable by writing more code alone — both need work outside the codebase before the "real" version can exist. See [Decisions → D15](Decisions.md#d15-finance-and-health-are-software-first-partnership-second-2026-11-27) for how Apex handles that gap for now.

**Finance — a real custodial wallet.** Holding and moving other people's money is a regulated activity almost everywhere. In practice that means either becoming a licensed money transmitter / e-money institution (slow, expensive, not realistic to start with as a solo project), or partnering with a bank or a banking-as-a-service provider that already holds the license and supplies KYC/AML, ledgers and card issuing, with Apex as the app layer on top. Either path needs a compliance/KYC flow and almost certainly a registered business entity before any real money moves. *Not legal or financial advice — check the actual requirements in whatever country/countries Apex would operate in before committing to a path.*

**Health — a real hospital/pharmacy platform.** Connecting users to real hospitals and pharmacies means integrating with each provider's own systems and agreements, and handling real health data, which carries its own privacy obligations wherever Apex's users are. This is a business-development and legal workstream (signing providers, data-sharing agreements) at least as much as an engineering one.

**What can start now, in code:** the data model and full UI for both, running against sandboxed/mock data — a personal money tracker (accounts, transactions, budgets, savings goals) and a personal health log (medications, symptoms, vitals, appointments, documents) — built so the real integration can swap in behind the same interface once a partner or provider agreement actually exists. **Open question:** who pursues the partnerships/licensing and on what timeline — that's the part no amount of code resolves.

## User-defined areas and learning (proposed)

Today the pillars (running, football, recovery, coding, habits) are hard-coded modules with their own tables and pages. The proposal: let each user choose the areas of life they want to track and improve, with places inside each area to learn and improve, not only to log.

**What it would take**

1. **Generic areas.** An `Area` (name, icon, colour, owner) with user-defined `Metric`s (name, unit, type: number / duration / yes-no / rating, daily or weekly target) and `Entry` rows (`metricId`, `date`, `value`, note). Any area a user creates gets logging, streaks, charts and dashboard tiles for free.
2. **The current areas are the base of the model** ([Decisions → D11](Decisions.md#d11-the-current-areas-are-the-base-of-the-areas-model-2026-11-27)). Running, Football, Recovery, Coding and Habits keep their own tables, pages and features (live GPS, match stats, wellness upserts) and become the built-in areas. They aren't migrated into the generic metric tables. Users switch built-in areas on or off and add their own areas next to them, from a template gallery (Reading, Language, Instrument, Faith, Finance…) or from blank, using the generic `Area` / `Metric` / `Entry` model above.
3. **Learning layer per area.** Each area gets:
   - *Resources*: saved articles, videos, courses and books, with progress (to read, in progress, done).
   - *Skills / curriculum*: a checklist or tree of skills to work through (for football: weak foot, first touch, scanning), linked to the sessions that practise them.
   - *Plans*: structured programmes (couch-to-5K, a 12-week strength block) that create the daily tasks and habits.
   - *Reflections*: short notes after sessions that the AI coach can read.
4. **AI coach per area.** The existing rule-based coach and Claude advice, generalised over metrics and targets. Claude can suggest learning resources and next skills from the user's own data.
5. **Dashboard** is built from the user's chosen areas instead of a fixed set.

**Full spec:** [spec-areas.md](spec-areas.md). **Phase 1 (Track) is built:** custom areas from 11 templates or blank, metrics with targets, several entries a day, an area page with quick logging, charts and streaks, dashboard tiles, navigation built from the user's areas, and hiding and reordering built-ins. **Phase 2 (Change and improve) is built:** goals and habits link to an area (the area page shows them, the Habits page filters by area), generic coach rules for custom areas, and custom metrics in Insights correlations. Hidden built-ins drop out of Insights too. **Next:** phase 3 (the Learn tab: curated library, saved resources, skills).

**Decided:** the existing modules stay as they are and are the built-in areas (D11). Several entries a day that add up (D12). Apex ships a curated learning library (D13). Built-in areas can be hidden (D14).

**Open questions:** see [spec-areas.md → Open questions](spec-areas.md#11-open-questions).

## Later / beyond V1

- CI (GitHub Actions running type checks and tests).
- GitHub integration to import commits automatically.
- Calendar and reports.
- Wearable integration (runs, sleep).
- Public product: opening Apex up to other ambitious athletes, students and professionals juggling multiple goals.
