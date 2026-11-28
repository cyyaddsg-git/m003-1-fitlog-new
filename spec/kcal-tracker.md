# Kcal app — `/app-kcal/`

Independent app (spec/README.md). Opens straight onto today; the avatar opens the Profile sheet.

## Logging — as simple as possible

- Inputs: **up to 2 photos** (camera or library) + **optional text** + one big **+** button.
- At least one photo or some text is required.
- Photos are downscaled in the browser (long edge 1024 px, JPEG q≈0.8) before sending.
- **+** → AI estimate → entry added to today immediately, with an Undo toast. Tap the entry to
  edit any number or the name. (No preview/confirm step — one tap to log.)

## AI estimate

- Call `/api/gemini` (Firebase ID token) — BYOK key fallback as in v2.5.2. The proxy already
  forwards image `inline_data` parts unchanged.
- Prompt includes the user's **food memory** (saved foods + past entries, see below) so repeat
  meals come back with the user's own numbers.
- Response = strict JSON:

```json
{ "name": "Chicken rice", "items": [ { "name": "...", "qty": "1 plate (350g)",
  "kcal": 520, "p": 28, "f": 18, "c": 62, "su": 3, "fb": 2 } ],
  "total": { "kcal": 520, "p": 28, "f": 18, "c": 62, "su": 3, "fb": 2 },
  "confidence": "high|medium|low" }
```

- `c` = total carb (sugar is part of it, fibre included) — same convention as v2.5.2.

## Profile sheet → 3 targets

The avatar (top right) opens one sheet: sign-in, then bio (sex, age, height, weight, activity level), then target.

- BMR: Mifflin–St Jeor. TDEE = BMR × activity (1.20 / 1.375 / 1.55 / 1.725 / 1.90).
- Targets:

| Goal | kcal | Protein | Fat |
|---|---|---|---|
| Muscle build | TDEE + 10 % | 2.0 g/kg | 25 % kcal |
| Maintain | TDEE | 1.6 g/kg | 30 % kcal |
| Fat loss | TDEE − 20 % (floor: BMR) | 2.2 g/kg | 25 % kcal |

  Carb = remaining kcal / 4. Sugar max = 10 % of TDEE / 4, capped 50 g. Fibre min = 38 g (M) / 25 g (F).
- The selected goal shows at the top of the page. Any of kcal / P / F / C / Su **over target
  turns red**. Fibre is a minimum → turns green when reached (to confirm with YY).

## Also on the page (2.5.5)

- **Undo** toast after every new entry.
- **Again** chips: the last 10 distinct meals; one tap logs a copy (no AI call, no quota).
- **Type numbers yourself**: manual entry; also offered in the error toast when Gemini fails.
- **Last 7 days**: kcal bars against the target line, red when over; tap a day to open it.
- **Weight**: one number per day (`v3Weight`), change vs ~7 days earlier, 30-point trend line.
  The latest weight also updates the profile, so targets follow the diet.

## Water tracker

- Target = 35 ml × body weight (default 2.0 L without a profile), rounded to 250 ml.
- Row of drops, one per 250 ml. Tap = +250 ml; long-press / tap last filled = −250 ml.

## Storage (same pattern as v2.5.2)

`users/{uid}/data/{doc}` with a JSON `payload`:

| doc | content |
|---|---|
| `v3Profile` | sex, age, height, weight, activity, goal |
| `v3Log` | `{ "YYYY-MM-DD": [entry…] }` — entries keep totals + items, no photos |
| `v3Water` | `{ "YYYY-MM-DD": ml }` |
| `v3Weight` | `{ "YYYY-MM-DD": kg }` |
| `v3FoodMemory` | deduplicated foods with per-serving P F C Su Fb (see below) |

New doc names so v2.5.2 data is never overwritten. Photos are **not** stored (privacy + quota).
Sign-in: Google, asked for the first time something is saved (Thai-Koala rule).

## Past data — import (phase 3)

Gather everything previously logged in the **admin account** and **YY's personal account**:

- Sources per account: `library` (custom foods), `dailyLog`, `foodHistory` in `users/{uid}/data`,
  plus the shared `lib/food_library.csv`.
- One-off Node script (`scripts/import-food-memory.mjs`, firebase-admin, run with credentials
  outside the repo): read both accounts → normalise names → dedupe (same name + serving) → keep
  the most recent numbers → write `v3FoodMemory` to the personal account (and admin if wanted).
- Read-only on the old docs. Dry-run mode prints counts before writing.
- Account emails/uids are passed as arguments, never committed (this repo is public).

## Money (phase 3 — direction, not decided)

The Kcal app is the one meant to earn. Every **+** costs a Gemini call (images cost more than text),
so a public web app needs limits before it is shared.

- **Free:** N photo analyses per day (e.g. 3) + unlimited text-only and manual entries.
- **Pro (subscription):** unlimited analyses, history beyond 30 days, export.
- **BYOK** stays as an option for power users (their key, their cost).
- Measure real cost per analysis from the proxy before setting prices.
- Web: Stripe Checkout + a `plan` field on the user doc, checked by `/api/gemini`.
  If later wrapped for the App Store, digital subscriptions must use Apple in-app purchase.
- Needed before going public: privacy policy page, terms, abuse/rate limits on `/api/gemini`.
