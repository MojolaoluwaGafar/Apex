# Apex — Vision

## What this is

Apex is a personal "Life OS" — not an auth demo, not a generic fitness tracker. Its purpose is to help its builder (a 24-year-old developer balancing work, football ambitions, fitness, and personal growth) become better than yesterday across every area he cares about, by pulling them into one connected system instead of scattered, disconnected trackers.

The core idea: a single morning dashboard showing the whole trajectory at a glance — running kilometres this week, football sessions, coding hours, recovery, completed goals — rather than five separate apps.

## Who it's for

Build for myself first. Later, it could serve other ambitious athletes, students, and professionals juggling multiple goals.

## Product pillars

- **Running** — distance, time, pace, effort, routes, weather, shoes, notes, weekly/monthly mileage, 5K/10K personal records. Live GPS tracking is built (see Roadmap).
- **Football** — sessions, match minutes, position, goals, assists, chances, tackles, ratings, coach feedback, clips, club/trial progress. The ambition goes further than post-session logging: record a training session or match live, the same way Running does, to make analysis easier and to make it easy to share stats and highlights with scouts and investors (proposed — see Roadmap).
- **Strength, recovery & workouts** — workouts, mobility, sleep, weight, nutrition, water, mood. The ambition is a gym-instructor-style interface: guided workouts, exercises and stretches to follow *during* a session, not just a log filled in afterward (proposed — see Roadmap). Refined 2026-11-27: a full gym-workout-and-fitness platform covering both **gym workouts** (sets × reps × weight tracked per exercise, so load and progress over time are visible — distinct from the body-weight field already in the daily wellness log) and **home workouts** (routines that need no equipment).
- **Coding & career** — coding hours, GitHub commits, projects, completed features, bugs fixed, concepts learned. No equivalent "record a session" idea yet — still open. Surfaces a summary of job-search activity from the Jobs pillar below, linking through to it.
- **Jobs** — a personal job-search pipeline (companies applied to, stage — applied, interview, offer, rejected — dates, notes, contacts, like a lightweight personal ATS) plus a feed of job opportunities to discover, including roles in AI. Its own pillar rather than a tab inside Coding & career, but cross-linked from there so the two stay connected without merging (added 2026-11-27, built the same day: see Roadmap).
- **Habits & personal growth** — Quran, reading, stretching, sleep, journaling, daily actions, streaks, weekly goals.
- **Health & medical** — a personal health log today (symptoms, medications, vitals, appointments, documents). The real ambition is a platform connecting users to real hospitals and pharmacies — booking appointments, e-prescriptions, fulfillment. That part needs provider partnerships and health-data compliance beyond what engineering alone can ship, so it's tracked as its own track (see Roadmap → Platform tracks).
- **Finance** — a personal money tracker today (balances, budgets, spending, savings goals). The real ambition is a custodial wallet that actually holds and moves users' money. That needs a licensed banking partner and regulatory compliance beyond what engineering alone can ship, so it's tracked as its own track (see Roadmap → Platform tracks).

## The record-a-session pattern

Every pillar built around an activity gets its own hand-built, purpose-made "record a session" flow — start it live, capture it, review and edit, then save or discard — rather than a generic form filled in after the fact. Running's live GPS tracker is the first of these. Football (a live training/match capture) and Workouts (a guided, in-session gym-instructor interface) are meant to follow the same shape. Each pillar keeps its own tables, pages and features rather than being squeezed into one generic engine (confirmed again 2026-11-27, alongside D11) — a pillar only gets the generic user-defined-area treatment if the user adds it themselves as a custom area, not if it's one of Apex's own built-in pillars.

## V1 shape

1. Dashboard — today's snapshot, tasks, weekly progress, streaks.
2. Running module — logging and analysis.
3. Football module — training and match-performance history.
4. Habits & goals — turning big ambitions into daily actions.
5. Analytics — pattern-finding (e.g. how sleep or training load affects football and coding performance).
6. AI coach (later) — practical recommendations based on the user's own data.
7. Eventually: calendar, reports, mobile app, wearable integration, public product.

## Direction: your own areas, with room to learn

Apex shouldn't be limited to the pillars it was built around. Each user should be able to add the areas of their life they want to track and improve (a language, an instrument, faith, finances, a sport) and get the same loop for each one: **log → see the trend → learn → improve.**

Every area should be a place to *get better*, not just a place to record numbers: resources to study, skills to work through, structured plans, and a coach that connects what you're learning to what your data shows. The current pillars become ready-made templates for that system. See [Roadmap → User-defined areas and learning](Roadmap.md#user-defined-areas-and-learning-proposed).
