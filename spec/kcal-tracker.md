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

## Koala suggestion (2.5.52; renamed and between-meal rule 2.5.56)

Script only, no AI call (free, instant, offline). Today only; hidden on past days.

- **Next meal** by the clock: Breakfast < 10:30 · Lunch < 15:00 · Dinner < 21:00 · Snack after. If that meal is
  already logged, the next one. Its kcal = what's left × 30% / 50% / 100% / 100% (snack ≤ 250).
- **Aim**: protein = left × the same share (× 1.5 when protein is behind), capped at 45% of the meal's kcal and 60 g;
  fat and carbs = left × share.
- **State** (first match): empty (nothing logged) → over (kcal left < 0) → fast (before 20:30, > 40% eaten and
  more than 15 points ahead of the usual pace 6:00 0 · 10:00 25% · 14:00 60% · 17:00 70% · 20:30 100%) →
  protein (≥ 25% eaten and carbs or fat 25+ points ahead of protein, > 15 g protein left) → good.
  Protein-behind also adds its note to fast.
- **History note**: over on ≥ 3 of the last 7 logged days → "keep ~200 kcal spare for the evening" (good/empty states, before 18:00).
- **Ideas**: your last 30 distinct meals + My foods, 16 typical eat-out meals (Koala estimates) + Starbucks
  breakfast sets, and protein top-ups (whey, dairy, ready-to-eat from the default library, one per category).
  Score = protein filled + protein density − fat/carb over the aim − distance from 85% of the meal kcal;
  only ideas within 110% of the meal kcal and with a positive score are shown.
- Tap → amount sheet (foods) or straight into the Log basket (meals, eat-out); the user still presses Add.
- Later, optional: "Ask Koala" free-text (e.g. "I'm at a hawker centre") via Gemini, as a paid feature.

## McDonald's (2.5.53)

- Data: `lib/food_library.csv`, categories `McDonald's - …`, one row per à la carte item and size, values from the
  mcdonalds.com.sg item pages ("current as of Dec 2023"). No sets / Happy Meals / sharing boxes / bundles.
- Sugar isn't published. Drinks: sugar = carbs − fibre, marked estimated. Food: blank (shown "–").
- Layout (which items share a row, chip labels) lives in `MC` in `app-kcal/app.js`; numbers stay in the CSV.
- Limited-time items without published values (e.g. Chilli Lime, Oct 2026) are left out.

### Between meals (2.5.56)

- Meals start 6:00 / 11:30 / 17:30. Before the next meal starts (its previous one logged) = between meals.
- Keep back for the next meals: breakfast→ 85% of target (≥ 1100), lunch → 60% (≥ 800), dinner → 30% (≥ 400), capped at what's left.
  Snack allowance = what's left − kept, max 200; under 80 → "save it for dinner".
- Meal ideas ≥ 45% of the meal's kcal (≥ 150); with protein behind also ≥ 20% of kcal from protein.
