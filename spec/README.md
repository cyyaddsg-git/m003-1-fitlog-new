# FitLog-Koala v3 — spec

High-level plan for the rebuilt FitLog-Koala. Written 2026-11-28 (spec + skeleton only — nothing big built yet).

| File | What it covers |
|---|---|
| [design.md](design.md) | Phone-first frame (iPhone 15 Pro), the two colour options, the logo, type, components |
| [ui-layout.md](ui-layout.md) | Screen-by-screen wireframes for both tabs and the sheets |
| [fitness-guide.md](fitness-guide.md) | Tab 1 — exercise catalogue, categories, workout page, muscle map, motion clip, read-aloud |
| [kcal-tracker.md](kcal-tracker.md) | Tab 2 — photo/text logging, AI P F C Su Fb, bio profile + 3 targets, water, past-data import |

## Where it lives

- The new app is built at **`/app/`** beside whatever `/` is serving (today: the Renovating page),
  the same way Thai-Koala was built at `/app` before it became the site.
  Source: `app/` in this repo. When it is ready, `/` switches to it and `/app` forwards to `/`.
- The v2.5.2 app stays in git history (tag `v2.5.2`) and can be served at `/classic` if wanted.

## The product in one line

Two tabs, made for one hand on an iPhone:

1. **Fitness Guide** — pick an Anytime Fitness machine or barbell lift from a categorised
   thumbnail menu; see which muscles it works, watch the movement, and hear the cues read aloud.
2. **Kcal Tracker** — snap up to 2 photos and/or type a line, tap **+**, AI returns
   kcal · P · F · C · Sugar · Fibre. A target picked from your bio profile (Build / Maintain / Cut);
   any number over target turns red. Water tracker on the same page.

## What carries over from v2.5.2

- Firebase project `fitlog-koala`, Google sign-in, `users/{uid}/data/{category}` storage.
- `/api/gemini` proxy (already passes image parts through untouched) and the BYOK fallback.
- BMR (Mifflin–St Jeor) / activity factor / sugar-max / fibre-min maths from `app.js`.
- The food library (`lib/food_library.csv`) and every user's saved custom foods — see
  "Past data" in kcal-tracker.md.

## What is dropped

DailyLog's J/P Koala modes, KOALA STOMACH, KOALA MOVE, GymPlanner set logging, Momentum,
Monthly Health Report, Body Composition. (Data stays in Firestore; nothing is deleted.)

## Phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Spec + clickable skeleton at `/app/` (this commit) | done |
| 1 | Kcal Tracker real: sign-in, Gemini photo analysis, log list, profile targets, water, sync | next |
| 2 | Fitness Guide content: muscle-map SVG, motion clips for the catalogue, cue text final | |
| 3 | Past-data import (admin + personal account) into the new food memory | |
| 4 | Launch: `/` → new app, `/app` forwards, `/classic` optional; PWA icon + manifest | |

## Open questions for YY

1. Colour: **Calm** (blue on white) or **Power** (deep power blue)? The skeleton has a toggle.
2. Logo: 力 mark (proposed), barbell-F, or koala-plates? See design.md.
3. Which account is "admin" for the import? (Kept out of this public repo — tell the agent directly.)
4. Fibre is a *minimum*: OK to show it green when reached instead of red when exceeded?
