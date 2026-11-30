# Daily

A personal daily-rhythm PWA: one main task, today's prayer requests, to-dos from Habitica, and a glance at the calendar, plus an end-of-day review that gets logged to a Google Sheet instead of evaporating. Designed and directed by me end to end, and built with Claude Code.

**[Live demo →](https://rebeccalambert.github.io/daily-tracker/)** Turn on **Demo Mode** in Settings to explore with sample data. No Habitica account or Google login needed.

![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?logo=pwa&logoColor=white)

> **Status.** This branch (`main`) is the finished, deployed app. A backend rewrite exists on the `rebuild` branch but is **paused and not merged**. What was built, what was decided, and how to resume are in [`docs/REBUILD.md`](docs/REBUILD.md).

## If you only have five minutes

- **Try Demo Mode** (above). It's a fully isolated data namespace, not a mock-up; see [Demo Mode](#demo-mode).
- **Read [`src/lib/storage.ts`](src/lib/storage.ts) and [`src/lib/demoMode.ts`](src/lib/demoMode.ts).** About 75 lines in total, and they carry the most interesting design idea in the app.
- **Skim [Architecture & decisions](#architecture--decisions)** for the trade-offs, including what I deliberately left out.
- **Read [`docs/REBUILD.md`](docs/REBUILD.md)** if you want to see how I design and test a backend (recurrence engine, 33 unit tests, auth sized to the problem).

## Why this exists

The recurring problem: no single daily record of what got done, what didn't, and where the friction was. That record was scattered across a habit-tracking app, a calendar and memory. Daily pulls those threads into one low-friction view for the day, without becoming another thing to fight with.

## Features

- **Home:** the daily view. A main task (taken from a calendar event titled "Main Task", or set manually), collapsible Prayer and To-Do lists with drag-and-drop ordering, and a calendar glance. Completed items sink to the bottom.
- **Morning flow:** a modal that sets the day's main task, preferring the calendar over asking.
- **Evening review:** opens after 5 pm. Items are triaged as accomplished, needs-a-decision or no-action-needed, with a per-item move/keep/done choice that stays undoable until you save, then a gratitude prompt. If days were skipped, a **catch-up review** walks through the missed day first.
- **To-Dos:** synced with Habitica. A backlog for undated items, everything else sorted by due date, inline editing. Home shows dailies plus anything due today or overdue.
- **Prayer Requests:** Daily, Weekly (pinned to a weekday) or one-off Date requests, with an optional expiry, sorted by next relevance.
- **Calendar:** an hourly day view merged from every calendar you have toggled on in Google Calendar, with overlap-aware event layout.
- **Google Sheets log:** the app finds or creates its own spreadsheet and appends one row per day, giving you browsable history.
- **Per-feature switches:** Prayer mode, To-Dos and Calendar can each be turned off in Settings without losing data. With Prayer mode off, Home keeps a placeholder header so you know where it went. Prayer mode isn't available in Demo Mode, because it's a niche feature with no fixture data.
- **Demo Mode:** see below.

## Architecture & decisions

```
 Browser (installable PWA, no backend)
┌──────────────────────────────────────────────────────────────────────┐
│ React UI ── lib/* (one module per integration) ── storage.ts         │
│                  │                                    │               │
│                  ▼                                    ▼               │
│   Habitica API · Google Calendar · Sheets · Drive     localStorage    │
└──────────────────────────────────────────────────────────────────────┘
```

- **Client-only: Vite + React + TypeScript, not Next.js.** There's no SSR, no API route and no server-held secret, so a full-stack framework buys nothing, and GitHub Pages (static hosting) couldn't run its server features anyway.
- **No backend, no accounts.** It's a single-user tool. Local state lives in `localStorage`; the only server-side data lives in third-party APIs already in use (Habitica, Google). A database or an accounts system would be overhead for a requirement that never needed one.
- **Habitica's own data model drives the logic.** Habitica already distinguishes `daily` (recurs on its own) from `todo` (has a real due date), and that is exactly the distinction that decides which items need evening-review triage. I reused it instead of inventing a parallel model.
- **Prayer requests are the one piece of original data.** Nothing existing models them, so they're designed and stored locally from scratch.
- **PWA, offline-first.** `vite-plugin-pwa` precaches the app shell so it opens with no signal. The evening review is a check-on-next-open rather than a background job, because iOS PWAs can't wake in the background without a push server. That is overkill for a personal tool.
- **Credentials are entered at runtime**, via Settings, and stored in `localStorage`. They are never committed and never hardcoded.
- **Fail soft on Google.** Calendar and Sheets calls return empty results on error instead of throwing, so one broken calendar can't take down the day view. The daily log always writes a local backup first, so a failed Sheets append loses nothing.

### Code map

About 2,900 lines of TypeScript under `src/`:

| Path | What it does |
|---|---|
| `App.tsx` | Tab shell. Owns today's state and runs the startup flow (connection guard, morning prompt, evening prompt, catch-up detection). |
| `pages/` | `Home`, `TodosTab`, `PrayerTab`, `CalendarTab`, `Settings` |
| `components/` | `EveningReviewModal` (the largest and trickiest, the triage logic), `MorningModal`, `HamburgerMenu`, `PrayerDropdown`, `TodoDropdown`, `SortableList` (native HTML5 drag and drop) |
| `lib/storage.ts` | Namespaced `localStorage` wrapper, and the one place Demo Mode switches data |
| `lib/dailyState.ts`, `types.ts` | Per-day state (main task, completions, review notes) and the last-logged-day marker |
| `lib/habitica.ts` | Habitica v3 API client |
| `lib/googleAuth.ts` | Google Identity Services token client with silent refresh |
| `lib/calendar.ts`, `calendarDay.ts` | Calendar reads: the main-task lookup and the merged day view |
| `lib/sheets.ts`, `dailyLog.ts` | Daily-log append, plus the local-backup-first save |
| `lib/prayer.ts` | Prayer storage and "relevant today" rules |
| `lib/featureVisibility.ts`, `homeVisibility.ts` | Which features show; which to-dos appear on Home |
| `lib/demoMode.ts`, `demoData.ts` | Demo Mode switch and fixtures |

### Patterns worth reading

- **State lifted to one owner.** Home and the modals both write through `App`'s single copy of today's state. An earlier version had two components each reading storage independently, and Home showed stale data after a modal action.
- **Merge stored data over defaults** (`dailyState.ts`, `featureVisibility.ts`). A blob saved before a new field existed is still valid JSON, so a plain `getItem` fallback would leave the new field `undefined` for existing users.
- **Derived settings are enforced at read time.** In Demo Mode, `getFeatureVisibility()` forces Prayer off no matter what is stored, and `setFeatureVisibility()` writes only the stored values, so the override can never be saved over a real setting.
- **No duplicate spreadsheets.** The log sheet is resolved as cached id, then a Drive search by name, then create as a last resort. A transient API error is never treated as "the sheet is gone".

## Demo Mode

Demo Mode swaps every `localStorage` read and write to a separate key prefix (`daily-tracker:demo:`), seeds it with fixtures shaped like the real Habitica and Calendar data, and swaps back cleanly.

- Calendar fixtures are recomputed relative to "now" each time, so the demo never looks stale.
- The code paths that would call Habitica or Google refuse to run with the fake demo credentials, so the demo makes no real network calls.
- Your real data is never touched, even if you switch Demo Mode on a device that already has it.

The point is that a reviewer can exercise the real application logic without sharing credentials.

## Tech stack

React 19, TypeScript (strict, the TypeScript 6 default), Vite 8, `vite-plugin-pwa`, Oxlint. No CSS framework: hand-built design tokens as CSS custom properties, light/dark aware. No state-management library and no router. Local component state plus `localStorage` is what a single-user, mostly-local app needs.

## Getting started

```bash
npm install
cp .env.example .env   # set VITE_GOOGLE_CLIENT_ID (see below)
npm run dev            # dev server on http://localhost:5173
npm run build          # type-check (tsc -b) and production build
npm run lint           # oxlint
```

To use the app for real, connect Habitica in Settings (create an API token at `habitica.com/user/settings/api` and paste the User ID and token). Or skip that and use Demo Mode.

### Google OAuth setup

You need a Client ID from [Google Cloud Console](https://console.cloud.google.com): an OAuth consent screen plus an OAuth client of type "Web application". It isn't a secret (Google's browser client IDs are public), but it's kept out of git via `.env` plus a committed `.env.example`.

**Authorized JavaScript origins** must list every origin the app runs from: `http://localhost:5173` for local dev, and the deployed GitHub Pages origin.

> **Troubleshooting `Error 400: origin_mismatch`.** The origin must match exactly, port included. If something already holds port 5173, Vite quietly starts on 5174 and Google rejects the sign-in. Free the port, or register the extra origin.

### Deploying

Vite bakes `VITE_*` variables in at build time, so build locally (where `.env` has the real value) and publish with `npm run deploy` (`gh-pages -d dist`). Merging to `main` does **not** redeploy by itself. The live demo only changes when `npm run deploy` is run.

## Known issues & limitations

- **Prayer requests live only in the browser (`localStorage`).** They don't sync across devices, and clearing site data deletes them. An earlier version of this README said Sheets synced them, which was wrong; only the daily log goes to Sheets.
- **Multi-device gap detection.** The last-logged day is tracked in local storage rather than read back from the Sheet, so a second device can't see what the first already logged and may offer a redundant catch-up review.
- **No automated tests or CI on this branch.** It was verified by hand against a live account and in the browser. The backend work on `rebuild` has unit tests (see [`docs/REBUILD.md`](docs/REBUILD.md)).
- **Dependency audit not done.** An `npm audit` cleanup was on the backlog and hasn't been triaged.
- **Prayer mode is unavailable in Demo Mode**, by design.

## Deferred, on purpose

- **Filtering on Prayer and To-Dos.** Small and self-contained.
- **A memory-verse section and a "people notes" feature.** Scoped, not prioritized.
- **Photo/meal log** (camera capture, then IndexedDB, then Drive upload, then `=IMAGE()` in the Sheet). The capture format, offline queueing and upload timing were designed, but it was never built.

## The backend rebuild (paused)

I started replacing Habitica with a small backend I own (Express, Prisma, Postgres) and a single recurrence-aware `Item` model. It reached a deployed API with login, a tested recurrence engine, and a rebuilt To-Dos tab and Home dashboard, then I paused it. It lives on the `rebuild` branch, is not deployed to the live site, and is documented in [`docs/REBUILD.md`](docs/REBUILD.md), with the data-model reasoning in [`ITEM_MODEL_SPEC.md`](ITEM_MODEL_SPEC.md).

## Engineering practices

- **Feature-branch and PR workflow**, solo project or not. The closed PRs show the history, including the feature work, the bug fixes and the rebuild tickets.
- **Real bugs, root-caused rather than papered over.** Examples: the stale-state bug above, duplicate spreadsheet creation, and a Google API failure that turned out to be a Cloud Console configuration gap rather than a code bug.
- **Scope decisions are recorded.** The rebuild's pivot and pause are written up instead of being left as an abandoned branch.

---

*`main` is stable and changes on demand. See [`docs/REBUILD.md`](docs/REBUILD.md) for the paused backend work.*
