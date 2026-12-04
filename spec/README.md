# FitLog-Koala v3 — spec

High-level plan, 2026-11-28 (spec + skeletons only — nothing big built yet).

## Decision: two independent apps (YY, 2026-11-28)

Interviews showed kcal tracking and gym guidance are never needed together. So FitLog splits into
**two separate apps**, each its own page, with no shared tab bar and no shared brand bar:

| App | Path | Who / why | Account |
|---|---|---|---|
| **Kcal** | `/app-kcal/` | YY uses it daily; the one meant to **make money** | Google sign-in (to save + sync) |
| **Gym** | `/app-gym/` | Free guide at the gym (Anytime Fitness, Matrix machines) | None — public content |

Each app is self-contained (own `index.html`, `app.css`, `app.js`) so either can later move to its
own domain or be wrapped as a store app without untangling the other.

| File | What it covers |
|---|---|
| [design.md](design.md) | Phone-first frame (iPhone 15 Pro), Power blue, no-bar layout, logo (open) |
| [ui-layout.md](ui-layout.md) | Wireframes for both apps |
| [kcal-tracker.md](kcal-tracker.md) | Kcal app — photo/text logging, AI P F C Su Fb, profile + 3 targets, water, past-data import, money |
| [gym.md](gym.md) | Gym app — full body → zoom-in (machine photos linked to muscle areas) → machine page; locked mockups in `mockups/gym/` |

## Where it lives

- Built at `/app-kcal/` and `/app-gym/` beside whatever `/` serves (today: the Renovating page),
  the way Thai-Koala was built at `/app` before it became the site.
- The v2.5.2 app stays in git history (tag `v2.5.2`).

## What carries over from v2.5.2 (Kcal app only)

- Firebase project `fitlog-koala`, Google sign-in, `users/{uid}/data/{doc}` storage.
- `/api/gemini` proxy (already passes image parts through untouched) and the BYOK fallback.
- BMR (Mifflin–St Jeor) / activity factor / sugar-max / fibre-min maths.
- The food library (`lib/food_library.csv`) and saved custom foods — see "Past data".

Dropped: J/P Koala modes, KOALA STOMACH, KOALA MOVE, GymPlanner logging, Momentum, Monthly Health
Report, Body Composition. Old data stays in Firestore; nothing is deleted.

## Phases

| Phase | Scope | Status |
|---|---|---|
| 0 | Spec + clickable skeletons at `/app-kcal/` and `/app-gym/` (Gym: spec + mockups locked 2026-12-04, skeleton not built) | partly |
| 1 | Kcal real: sign-in, Gemini photo analysis, log list, targets, water, sync | live 2.5.4 (personal) |
| 2 | Kcal: food memory = personal saved foods + default library ("admin" = the default food library — no import script needed) | live 2.5.4 |
| 3 | Kcal: usage limits + paid plan (see kcal-tracker.md "Money") | |
| 4 | Gym content: club machine list + photos, set-up / weight / sets per machine, read-aloud cues | |
| 5 | Launch: decide domains/paths, PWA icons + manifests | |

## Open questions for YY

1. Logo — 力 rejected; new direction needed (see design.md). Names: keep "FitLog-Koala" for either app?
2. Fibre is a *minimum*: shown green when reached instead of red when exceeded — OK?
3. Kcal pricing direction (free quota + subscription?) — see kcal-tracker.md.

## Gemini upkeep

`.github/workflows/gemini-check.yml` runs `scripts/probe-models.mjs` (pattern from Thai-Koala):
daily one meal per model, Sunday five meals timed + Google's model list. Read its log for
PROMOTE / RETIRED / CANDIDATE / ACCURACY / MISMATCH. The prompt and chain live once in
`app-kcal/gemini-prompt.js`; keep `ALLOWED_MODELS` in `api/gemini.ts` in step.
