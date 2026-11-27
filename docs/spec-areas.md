# Spec: User-defined areas

**Status:** Phase 1 (Track) and phase 2 (Change and improve) built 2026-11-27. Phases 3–4 not started. Phase 2 has no separate `AreaProvider`; the existing `AreasProvider` context covers it.
**Related:** [Vision → Direction](Vision.md#direction-your-own-areas-with-room-to-learn) · [Roadmap](Roadmap.md#user-defined-areas-and-learning-proposed) · [Decisions D11–D14](Decisions.md)

## 1. Goal

Let each user add the areas of their life they want to **track, change, learn and improve**: a language, an instrument, faith, finances, a sport. Every area gets the same loop:

**log → see the trend → learn → improve**

Running, Football, Recovery, Coding and Habits stay as they are and become the **built-in areas** ([D11](Decisions.md#d11-the-current-areas-are-the-base-of-the-areas-model-2026-11-27)).

## 2. Decisions

| # | Decision | Detail |
|---|---|---|
| D11 | The current areas are the base of the model | The built-in modules keep their tables and pages. Custom areas use the generic model below. No data migration. |
| D12 | Several entries a day that add up | Each log is its own `Entry`. Daily and weekly values are calculated by the metric's `combine` rule (section 4.2). |
| D13 | Apex ships curated learning resources | A curated library comes with Apex, organised by template. Users save items into their areas and can also add their own. |
| D14 | Built-in areas can be hidden | Hiding removes an area from navigation, the dashboard, the coach and insights. Its data is kept, and showing it again restores everything. |

## 3. User stories

1. **Create:** As a user, I add an area from a template ("Spanish") or from blank, with a name, icon, colour and a one-line purpose.
2. **Track:** I set up 1–10 metrics (for example "Minutes practised", "New words") and log them quickly, several times a day if I want.
3. **See:** I open the area and see today's totals, weekly charts, streaks and progress toward my targets. My dashboard has a tile for it.
4. **Change:** I attach goals and habits to the area ("Practise 15 min daily").
5. **Learn:** I browse Apex's curated resources for the area, save some, track my progress through them, and add my own. I keep a list of skills and level them up.
6. **Improve:** The coach tells me when I'm off target, trending the wrong way or stalled. Claude can suggest the next skill or resource based on my data.
7. **Manage:** I reorder, edit or archive my areas, and hide built-in ones I don't use.

## 4. Functional requirements

### 4.1 Areas

- Fields: name (1–40 chars), icon (from a fixed set), colour (from the pillar palette), purpose (≤ 140 chars), position, `hidden`, `archivedAt`.
- Two kinds:
  - `BUILTIN`: exactly one row per built-in key (`running`, `football`, `recovery`, `coding`, `habits`) for each user, created when first needed. It can be hidden and reordered, but not renamed, deleted or given metrics.
  - `CUSTOM`: fully editable.
- Archive (custom only) keeps all data and removes the area from active views. There's no hard delete in V1.
- Limit: 20 active custom areas per user.

### 4.2 Metrics

| Field | Values |
|---|---|
| `name` | 1–40 chars |
| `type` | `NUMBER` (with unit), `DURATION` (minutes), `COUNT`, `BOOLEAN` (yes/no), `RATING` (1–10) |
| `unit` | Free text for `NUMBER` ("pages", "kg", "€") |
| `direction` | `HIGHER_BETTER` or `LOWER_BETTER` |
| `combine` | How entries add up: `SUM`, `AVERAGE`, `LATEST`, `ANY` |
| `target` | Optional value plus a period of `DAY` or `WEEK` |

Default `combine` by type, which the user can override where it makes sense:

| Type | Daily value | Weekly value |
|---|---|---|
| `DURATION`, `COUNT`, `NUMBER` | `SUM` of the day's entries | sum of the daily values |
| `RATING` | `AVERAGE` | average of the daily values |
| `BOOLEAN` | `ANY` (done if any entry is yes) | number of days done |
| `NUMBER` with `LATEST` (for example body weight) | last entry of the day | last daily value |

Limit: 10 active metrics per area. Archiving a metric keeps its entries.

### 4.3 Entries

- Fields: metric, date (a UTC day, per D6), value, optional note (≤ 500 chars), `createdAt`.
- **Several per day are allowed** (D12). Daily and weekly values are always calculated, never stored (D5).
- Quick-log UI: one tap for `BOOLEAN`, a stepper for `COUNT`, and a number or time input for the others. Past days can be backfilled.
- Validation by type: `RATING` 1–10, `BOOLEAN` 0 or 1, everything else ≥ 0, with sensible maximums.

### 4.4 Progress

- Area page: stat card per metric (today, this week, against target), 12-week chart per metric (reusing `WeeklyBars`), and streaks (days the daily target was hit, or for `BOOLEAN`, days done).
- Dashboard: one tile per visible area in the user's order, showing its main metric (the first one).

### 4.5 Change: goals and habits

- `Goal` and `Habit` get an optional `areaId`.
- The area page lists its goals and habits. The Habits page can filter by area.
- Milestones are goals with a due date.

### 4.6 Learn

**Curated library (D13)**
- Apex ships a library of resources (title, URL, type: article / video / course / book / tool, level, short summary, tags). Items are grouped by template, for example `spanish`, `guitar` and `running`, so built-in areas get resources too.
- It's stored in the repo as versioned JSON and loaded into a `LibraryItem` table by the seed or migration step, so content updates ship with releases.
- Users browse the library from the area's Learn tab and **save** items. Saving creates a `Resource` that keeps a link to the library item.
- Users can also add their own resources (title, URL, type, notes).
- Resource status is `TODO`, `IN_PROGRESS` or `DONE`, plus notes.
- A scheduled check for dead links in the curated library (later: a CI job).

**Skills**
- Each area has a list of skills: name, level (`NOT_STARTED`, `LEARNING`, `COMFORTABLE`, `MASTERED`), notes.
- Templates come with a starter skill list (for example, Spanish: present tense, past tense, ordering food…).

**Plans (later, phase 4):** structured programmes that create tasks and habits.

### 4.7 Improve: the coach

Generic rules, run for every visible area:
- Weekly target missed last week, or on track to miss it this week.
- A 3-week trend going the wrong way for the metric's `direction`.
- Stalled: no entries for 7 days in an area that had regular activity.
- Streak broken (repeats today's habit-streak rule).
- Positive: target hit 3 weeks running.

Claude advice (optional, per D7) gets the area's purpose, metrics, recent totals, skills and saved resources. **It only suggests resources from the curated library or the user's own list, never invented URLs.**

Insights: correlations across areas use each metric's daily value, with the same thresholds as D8.

### 4.8 Managing areas

A settings screen to show or hide built-in areas, reorder, edit and archive custom areas, and add new ones.

## 5. Data model (Prisma, proposed)

```prisma
enum AreaKind { BUILTIN CUSTOM }
enum MetricType { NUMBER DURATION COUNT BOOLEAN RATING }
enum MetricDirection { HIGHER_BETTER LOWER_BETTER }
enum Combine { SUM AVERAGE LATEST ANY }
enum TargetPeriod { DAY WEEK }
enum ResourceType { ARTICLE VIDEO COURSE BOOK TOOL OTHER }
enum ResourceStatus { TODO IN_PROGRESS DONE }
enum SkillLevel { NOT_STARTED LEARNING COMFORTABLE MASTERED }

model Area {
  id          String    @id @default(cuid())
  userId      String
  kind        AreaKind
  builtinKey  String?   // running | football | recovery | coding | habits
  templateKey String?   // e.g. "spanish", used to match library items
  name        String
  icon        String
  color       String
  purpose     String?
  position    Int       @default(0)
  hidden      Boolean   @default(false)
  archivedAt  DateTime?
  metrics     Metric[]
  resources   Resource[]
  skills      Skill[]
  user        User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@unique([userId, builtinKey])
  @@index([userId, position])
}

model Metric {
  id           String          @id @default(cuid())
  areaId       String
  name         String
  type         MetricType
  unit         String?
  direction    MetricDirection @default(HIGHER_BETTER)
  combine      Combine
  targetValue  Float?
  targetPeriod TargetPeriod?
  position     Int             @default(0)
  archivedAt   DateTime?
  area         Area            @relation(fields: [areaId], references: [id], onDelete: Cascade)
  entries      Entry[]
}

model Entry {
  id        String   @id @default(cuid())
  metricId  String
  userId    String   // denormalised for owner scoping and fast queries
  date      DateTime @db.Date
  value     Float
  note      String?
  createdAt DateTime @default(now())
  metric    Metric   @relation(fields: [metricId], references: [id], onDelete: Cascade)

  @@index([userId, date])
  @@index([metricId, date])
}

model LibraryItem {
  id          String       @id          // stable key from the JSON, e.g. "spanish/duolingo"
  templateKey String
  title       String
  url         String
  type        ResourceType
  level       String?
  summary     String?
  tags        String[]
}

model Resource {
  id            String         @id @default(cuid())
  areaId        String
  userId        String
  libraryItemId String?        // set when saved from the curated library
  title         String
  url           String?
  type          ResourceType
  status        ResourceStatus @default(TODO)
  notes         String?
  area          Area           @relation(fields: [areaId], references: [id], onDelete: Cascade)
}

model Skill {
  id       String     @id @default(cuid())
  areaId   String
  userId   String
  name     String
  level    SkillLevel @default(NOT_STARTED)
  notes    String?
  position Int        @default(0)
  area     Area       @relation(fields: [areaId], references: [id], onDelete: Cascade)
}

// Existing models gain:  Goal.areaId String?   Habit.areaId String?
```

Templates (default icon, colour, metrics and starter skills) live in code as typed constants, not in the database.

## 6. API (proposed, under `/api/v1`)

| Method & path | Purpose |
|---|---|
| `GET /areas` | The user's areas in order, built-ins included (each with `hidden`) |
| `POST /areas` | Create a custom area, optionally `{ templateKey }`, which creates its metrics and skills |
| `PATCH /areas/:id` | Edit; for built-ins only `hidden` and `position` |
| `POST /areas/reorder` | `{ ids: [...] }` |
| `POST /areas/:id/archive` | Archive a custom area |
| `GET /areas/templates` | Template gallery |
| `GET/POST/PATCH/DELETE /areas/:id/metrics[/:metricId]` | Manage metrics (DELETE archives) |
| `GET /entries?areaId=&from=&to=` · `POST /entries` · `PATCH/DELETE /entries/:id` | Log entries |
| `GET /areas/:id/stats` | Daily and weekly values, targets, streaks, 12-week series |
| `GET /library?templateKey=&type=` | Browse the curated library |
| `GET/POST/PATCH/DELETE /areas/:id/resources[/:rid]` | Saved and own resources |
| `GET/POST/PATCH/DELETE /areas/:id/skills[/:sid]` | Skills |

**Ownership:** every nested route checks that the area belongs to the requesting user, and every entry, resource or skill write checks that its parent belongs to them. A shared helper (`requireOwnedArea`) does this, and tests cover access from another user's account for each route.

## 7. Shared area interface

So the dashboard, coach and insights don't need to know about each area, every area implements one small interface on the API:

```ts
interface AreaProvider {
  key: string;                                   // builtin key or area id
  today(userId): Promise<TileSummary>;           // dashboard tile
  weekly(userId, weeks): Promise<WeekSeries[]>;  // insights charts
  dailyValues(userId, range): Promise<DailySeries[]>; // correlations
  recommendations(userId): Promise<Recommendation[]>; // coach
}
```

Built-in areas wrap their existing module logic. One `CustomAreaProvider` handles every custom area through the metric engine. The dashboard summary, coach and analytics then loop over the user's **visible** areas.

## 8. Web app

- **Navigation** is built from `GET /areas` instead of the fixed `PAGES` list. Built-in areas open their existing pages; custom areas open one generic `AreaPage`. With no router (D4), the page id becomes `area:<id>` for custom areas. The sidebar groups custom areas under "Your areas", and the phone tab bar shows Dashboard, the first 3 areas and a "More" sheet.
- **Create-area flow:** pick a template or blank → name, icon, colour, purpose → review metrics and targets → done.
- **AreaPage** has three tabs:
  - *Track:* quick log, today, stat cards, charts, streaks, goals and habits.
  - *Learn:* saved resources, the library, skills.
  - *Coach:* that area's recommendations and Claude advice.
- **Manage areas** screen (from the sidebar): show or hide built-ins, reorder, edit, archive.

## 9. Non-functional

- Limits: 20 custom areas, 10 metrics per area, 200 skills and 500 resources per area.
- Totals are always calculated (D5), dates are UTC days (D6), and tests run against the test database (D9).
- Performance: the stats for one area must load in under 200 ms for 2 years of entries. Entries are indexed by `(metricId, date)`.
- Accessibility: quick-log controls work by keyboard, and chart data is also available as a table (like Insights today).
- The curated library is reviewed by a person before it ships, and nothing is generated at runtime.

## 10. Phases

| Phase | Scope | Done when |
|---|---|---|
| **1. Track** | `Area` / `Metric` / `Entry`, built-in rows and hiding, templates, generic `AreaPage` (Track tab), dashboard tiles, navigation from areas, Manage screen | A user can add "Spanish", log minutes three times in a day, see a weekly total against target, and hide Football |
| **2. Change and improve** | `areaId` on goals and habits, `AreaProvider`, generic coach rules, area-aware insights and correlations | The coach flags a missed weekly target in a custom area |
| **3. Learn** | `LibraryItem` and its seed, `Resource`, `Skill`, Learn tab, the first curated content (built-ins plus 5 templates) | A user saves 2 library items to Spanish and marks one done |
| **4. Deeper** | Claude advice per area, plans, link checking | Claude suggests the next skill using only library or saved resources |

## 11. Open questions

1. **Who writes the curated library, and for which templates first?** Suggested: running, football, strength and recovery, coding, plus Spanish (or any language), reading, guitar, faith and personal finance.
2. Template gallery for phase 1: which 6–8 templates?
3. Should custom areas also get a "session" concept (several metrics logged together, like a practice session), or is per-metric logging enough for V1? Suggested: per-metric for V1.
