# Backend rebuild — paused

**Status: paused on 2026-11-30.** The work lives on the `rebuild` branch (PRs #9–#24). It is **not merged to `main` and not deployed to the live site**; `main` is the original, shipped app. The tag `rebuild-paused` marks the exact commit where work stopped.

This document is for two readers: someone evaluating the engineering (read *What was built* and *Key decisions*), and me, coming back later (read *Resuming* and *Remaining work*).

- [Why a rebuild](#why-a-rebuild)
- [What was built](#what-was-built)
- [Key decisions](#key-decisions)
- [Ticket status](#ticket-status)
- [Resuming](#resuming)
- [Remaining work](#remaining-work)
- [Path to merging into `main`](#path-to-merging-into-main)
- [Maintainer notes: hosting, accounts, env](#maintainer-notes-hosting-accounts-env)

## Why a rebuild

In the original app the to-dos come from Habitica, and everything else (prayer requests, daily state) lives in the browser's `localStorage`; see the main [README](../README.md). The rebuild's goal, as recorded in [`ITEM_MODEL_SPEC.md`](../ITEM_MODEL_SPEC.md), was to replace Habitica as the source of truth with a small backend the app owns:

- **One data model for everything that repeats** (once, daily, weekly, monthly, yearly), with exactly one row per recurring item no matter how many cycles are missed, rather than an item re-created for every period.
- **Data that isn't tied to one browser.** Prayer requests, for example, never left `localStorage` in the original app, so they exist on one device only.

## What was built

```
 GitHub Pages (static)            Render (free tier)              Neon (free tier)
┌────────────────────┐  HTTPS   ┌──────────────────────┐  Prisma  ┌──────────────┐
│ frontend/          │ ───────► │ backend/             │ ───────► │ Postgres     │
│ React + Vite + PWA │  Bearer  │ Express + TypeScript │          │ `Item` table │
└─────────┬──────────┘   JWT    └──────────┬───────────┘          └──────────────┘
          │                               │
          └──────── shared/ ──────────────┘
            @daily-tracker/shared: the `Item` type, imported by both sides as raw .ts
```

**Monorepo (npm workspaces):** `frontend/`, `backend/`, `shared/`.

**Backend** (`backend/`): Express + TypeScript + Prisma on Postgres.
- `POST /login`: checks a password against a server-side hash and returns a 90-day JWT. There is no `User` table; one password gates one dataset.
- `GET/POST /items`, `PATCH/DELETE /items/:id`: CRUD on a single `Item` model, all behind the JWT.
- `GET /health`: unauthenticated; round-trips to the database so a `200` means the app can really reach Postgres.
- `src/lib/recurrence.ts`: the recurrence engine (below), with **33 unit tests** (`npm run test -w backend`).
- `scripts/smoke-test.ts`: a scripted auth + CRUD check against a running server.

**Frontend** (`frontend/`), the parts that exist:
- **To-Dos tab:** full create/edit/delete against the API, with a recurrence picker (once, daily, weekly, monthly, yearly). Items group by cadence, plus a collapsible Backlog (undated one-offs) and a "Completed Today" section.
- **Home dashboard:**
  - Main task: set manually, still stored locally.
  - Read-only Google Calendar widget: every event in progress, the next one, and a "See more" list for the rest of the day.
  - Today's to-dos: drag to reorder, with the order persisted on the item; completed items drop off Home.
- **Settings:** log in to the backend, connect Google Calendar.

**Removed on purpose** (2026-09-11 scope cut): Habitica sync, the Google Sheets daily log, the evening review, Prayer Requests, and the standalone Calendar tab. These were deleted rather than migrated. The to-do model has no import path from Habitica.

## Key decisions

The full reasoning is in [`ITEM_MODEL_SPEC.md`](../ITEM_MODEL_SPEC.md). The ones worth knowing:

1. **One `Item` table, discriminated by `type` and `recurrence`.** Both are plain string columns, not Postgres enums, because enums are painful to extend. `type` is meant to grow (the day's main task was next).
2. **Exactly one row per recurring item, ever.** Missing five weeks never creates five rows.
3. **Lazy reset, computed on read.** `applyCycleReset` compares the cycle containing `completedAt` with today's cycle and returns `completed: false` for a stale one. Nothing is written back, there is no cron job, and no backfill.
4. **"Today" is pinned to `America/Chicago`** via `Intl.DateTimeFormat`, so a late-evening completion isn't stamped with tomorrow's UTC date. It is deliberately hard-coded for a single-user app.
5. **Two date helpers on purpose.** Prisma returns `@db.Date` columns as UTC-midnight `Date` objects, so stored dates are read with UTC getters (`storedDateParts`) and live instants go through the Chicago conversion (`chicagoDateParts`). Mixing them silently shifts dates by a day. Dates are serialized to the client as plain `YYYY-MM-DD` strings (`formatStoredDate`), not ISO datetimes. This fixed an "Invalid Date" bug in the UI.
6. **Day-of-month clamping:** `effectiveDay = min(dayOfMonth, daysInMonth)`, recomputed each cycle, so a "31st" item fires on the 28th/30th in short months and bounces back afterward.
7. **Auth sized to the problem.** A `User` table that can only ever hold one row is a password with extra steps, so it's one `PASSWORD_HASH` env var plus a JWT.
8. **`@daily-tracker/shared` is zero-build.** Both sides import the `.ts` source directly, so there is no `dist/` to keep in sync.
9. **Prisma stays on 6.x** (`^6.12.0` stops before 7).

## Ticket status

Tracked on a private Notion board, [Daily — Backend Rebuild](https://app.notion.com/p/97784ef2cddd4dd98bca8edea23d38e1).

| # | Ticket | State |
|---|---|---|
| 0–2 | Neon + Render prep, scaffold, deploy skeleton | Done |
| 3 | Item CRUD + login | Done |
| 4 | Recurrence engine + tests | Done |
| 5 | Frontend API client, Settings login, To-Dos tab | Done |
| 6 | Remove Prayer / Habitica / Sheets / evening-review code | Done |
| 7 | To-Dos fixes: date serialization bug, delete | Done |
| 8 | Home to-do widget (sortable, persisted order) | Done |
| 9 | Home read-only calendar widget | Done in code (PR #24); the board may lag |
| 10 | Main task as a backend `Item` | Not started (open design question) |
| 11 | Frontend test framework (Vitest + Testing Library) | Not started |
| 12 | Manual QA across all five recurrence types | Not started |
| 13 | GitHub Actions CI (lint + tests) | Not started |
| 14 | Calendar widget polish | Partly done in PR #24 (multiple "happening now", "See more") |
| 15 | Rebuild Demo Mode on the new data shape | Not started |
| 16 | Final deploy verification, merge to `main` | Not started |
| 17 | Delete confirmation for to-dos | Not started (open design question) |

## Resuming

```bash
git checkout rebuild        # or: git checkout rebuild-paused
npm install                 # from the repo root; installs all three workspaces
```

```bash
npm run dev -w backend      # API on :3001  (needs backend/.env, see below)
npm run dev -w frontend     # app on :5173
npm run test -w backend     # 33 unit tests
```

- **Working with no wifi:** `backend/README.md` documents a local-Postgres setup (`npm run dev:offline`).
- **Frontend → API:** `frontend/.env` sets `VITE_API_BASE_URL`. It defaults to the deployed Render URL; point it at `http://localhost:3001` to use a local backend.
- **Google sign-in locally:** the exact origin, including the port, must be registered under *Authorized JavaScript origins* in Google Cloud Console. If Vite starts on a different port than usual (it silently picks the next free one), Google rejects the request with `origin_mismatch`.

## Remaining work

In the order I'd do it:

1. **Main task on the backend (ticket 10).** Make it a `main`-type `Item` created from Home, defaulting to today and going overdue like any to-do. *Open question:* whether it also appears in the To-Dos tab (current lean: Home-only). Once it's done, `DailyState` / `dailyState.ts` on the frontend are dead code and can be deleted. At most one boolean (`homeTodoOpen`) might survive as a plain flag.
2. **Delete confirmation (ticket 17).** Deleting currently happens instantly with no confirmation. *Open question:* a recurring item is a single row, so there is no "delete just this occurrence"; deleting it ends the whole series. The confirmation UI has to say so, or the app needs a separate "skip" action.
3. **Frontend tests + CI (tickets 11, 13).** The backend has tests; the frontend has none.
4. **Manual QA (ticket 12):** one pass over every recurrence type against the real API.
5. **Demo Mode (ticket 15):** rebuild it on the new shape. The original app's demo mode (see the main README) isn't ported.
6. **Final deploy and merge (ticket 16):** see below.

## Path to merging into `main`

- `main` is the original, flat single-package app and `rebuild` is the monorepo, so the merge shows the old root `src/` as deleted and `frontend/src/` as added. Expect a large but mostly mechanical diff.
- `main` has commits `rebuild` lacks (the decisions-log untracking, plus the cleanup changes that landed after the pause). Merge `main` into `rebuild` first and resolve there.
- **Expected conflicts.** A dry-run merge of the cleanup branch with `rebuild` (2026-11-30) conflicts in `README.md`, `.gitignore`, and the Demo Mode and Prayer-toggle files changed after the pause (`src/lib/demoData.ts`, `demoMode.ts`, `featureVisibility.ts`, `src/pages/Home.tsx`, `Settings.tsx`). `rebuild` deletes those features, so keep its side; the Prayer toggle is moot there. `README.md` needs a rewrite that keeps this README's engineering notes and the rebuild's status. This file and `ITEM_MODEL_SPEC.md` are identical on both branches and merge cleanly.
- `npm run deploy` (`gh-pages`) moves into `frontend/`. Confirm it still publishes to the `gh-pages` branch from that location.
- Rebuild `frontend/.env` for production: `VITE_GOOGLE_CLIENT_ID` and `VITE_API_BASE_URL`. Vite bakes these in at build time.
- Verify Render, Neon and the Pages origin talk to each other end to end. The API currently uses `cors()` with defaults (any origin), so decide whether to restrict it to the Pages origin.
- The live site stays on the old app until `npm run deploy` is run from a merged branch.

## Maintainer notes: hosting, accounts, env

Everything below is for picking the project back up; none of it is needed to read the code.

| What | Where |
|---|---|
| API (Render, free tier) | https://daily-tracker-d7su.onrender.com, health check at `/health`. Dashboard: https://dashboard.render.com |
| Database (Neon, free tier) | https://console.neon.tech |
| Static site (GitHub Pages) | https://rebeccalambert.github.io/daily-tracker/ (served from the `gh-pages` branch, built from `main`) |
| Google OAuth client | https://console.cloud.google.com → *APIs & Services* → *Credentials* (client name "Daily Tracker Web") |
| Ticket board | [Notion: Daily — Backend Rebuild](https://app.notion.com/p/97784ef2cddd4dd98bca8edea23d38e1) (private; ticket numbers in this doc match the board) |

- **Free-tier behaviour:** Render spins the API down after a period of inactivity, so the first request after a gap is slow. Neon scales to zero when idle. Both resume on the next request.
- **Environment variable names** (values live in Render, Neon and local `.env` files, never in git):
  - Backend: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `JWT_SECRET`, `PASSWORD_HASH`. Generate the hash with `npm run hash-password -w backend`.
  - Frontend: `VITE_GOOGLE_CLIENT_ID`, `VITE_API_BASE_URL`.
- If the Render service has been deleted or the free database expired, re-provisioning means a new Neon project, a new Render web service for `backend/` (the `build` and `start` scripts in `backend/package.json`), and `npx prisma migrate deploy` from `backend/` to create the schema.
