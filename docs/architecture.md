# Apex: Architecture

## Layout

```
apex/
├── apps/
│   ├── api/          Express 5 + Prisma 7 (PostgreSQL) REST API
│   └── web/          React 19 + Vite single-page app
├── docs/             Vision, roadmap and these docs
├── turbo.json        Turborepo tasks: dev, build, lint, check-types, test
└── pnpm-workspace.yaml
```

`pnpm dev` at the root runs both apps: API on port 3000 (`tsx watch`), web on 5173 (Vite). The web app calls `VITE_API_URL`, which defaults to `http://localhost:3000/api/v1`.

## API (`apps/api/src`)

| Path | What it holds |
|---|---|
| `server.ts`, `app.ts` | Startup; Express app with CORS, JSON, the `/api/v1` router, 404 and the error handler |
| `config/env.ts` | Zod-validated environment variables |
| `modules/index.ts` | Mounts every module router |
| `modules/auth` | Register, login, me (bcrypt + JWT) |
| `modules/tasks` | Daily tasks |
| `modules/dashboard` | Morning summary across all pillars |
| `modules/running` | Runs, plus stats: week/month km, pace, 5K/10K records |
| `modules/football` | Sessions with stats, and club/trial progress |
| `modules/recovery` | Daily wellness log (one per day, upserted) and workouts |
| `modules/coding` | Coding sessions, plus stats |
| `modules/habits` | Habits, check-in toggle, streaks, weekly goals |
| `modules/analytics` | Weekly series and cross-pillar correlations |
| `modules/coach` | Rule-based recommendations and optional Claude advice |
| `shared/middleware` | `authenticate` (Bearer JWT) and `errorHandler` (Zod → 400, ApiError → its status) |
| `shared/utils/crud.ts` | `createCrudRouter()`: owner-scoped list/create/update/delete |
| `shared/utils/dates.ts` | UTC day and week helpers |

### Patterns

- **Each module has routes, Zod validation, and a service or stats file.** Controllers throw `createApiError(status, message)`.
- **Generic CRUD.** `createCrudRouter()` handles authentication, scopes every query to `req.user.id`, and returns 404 for another user's records. Extra routes such as `/stats` and `/:id/toggle` go in its `extend` callback, so they are registered before `/:id`.
- **Pure calculation files.** `running.stats.ts`, `football.stats.ts`, `habits.streaks.ts`, `analytics.calc.ts` and `coach.rules.ts` take plain data, never touch the database, and are unit-tested directly.
- **Response envelope.** `{ success, message?, data }`, or `{ success: false, message, errors? }` on failure.

### Dates

Day-level fields are Postgres `DATE` columns stored as UTC midnight, and weeks run Monday to Sunday in UTC. See [Decisions → D6](Decisions.md#d6-dates-are-utc-days-weeks-start-monday).

### AI coach

1. `coach.service.ts` builds a `CoachContext`: 12 weeks of analytics, habit streaks, recent football ratings, the 7-day sleep average and open goals.
2. `coach.rules.ts` ranks recommendations from it. This is free and works offline, and the dashboard shows the top three.
3. `POST /coach/advice`, only when `ANTHROPIC_API_KEY` is set, sends the context and the rule output to Claude (`claude-opus-5-5`, effort `medium`, server-side refusal fallback on) for written advice. It is opt-in, so viewing a page never spends API credits.

## Web (`apps/web/src`)

| Path | What it holds |
|---|---|
| `App.tsx` | Auth gate and page switching (no router; the current page is kept in localStorage) |
| `api/` | `client.ts` fetch wrapper; typed endpoints in `modules.ts`, `tasks.ts`, `dashboard.ts`, `auth.ts` |
| `context/AuthContext.tsx` | Token in localStorage; calls `/auth/me` on load |
| `hooks/useResource.ts` | Load with the token, plus `reload()` for after mutations |
| `components/` | `AppLayout` and `pages.ts` (nav), `ui.tsx` (Card, StatTile, forms…), `WeeklyBars`, `Recommendations` |
| `pages/` | Dashboard, Running, Football, Recovery, Coding, Habits, Insights, Login, Register |
| `styles/` | `tokens.ts` (colours) and `ui.ts` (shared inline styles) |

Styling uses inline `style` objects driven by `tokens.ts`. `index.css` holds only the resets and the responsive nav.

## Testing

`pnpm test` runs Vitest in `apps/api`:

- `tests/unit.test.ts` covers the pure calculation files.
- `tests/api.test.ts` drives the real HTTP API with Supertest against a separate `<db>_test` database. `tests/globalSetup.ts` creates it and applies migrations, and refuses to run unless the name ends in `_test`. The tests delete the users they create.
