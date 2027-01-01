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

## Smart suggestion (2.5.52; renamed 2.5.56 / 2.5.57; v2 2.5.57)

Script only, no AI call (free, instant, offline). Today only; hidden on past days. Unlocked by a code in Profile.

- **Next meal** by the clock: Breakfast < 10:30 · Lunch < 15:00 · Dinner < 21:00 · after that (or dinner logged) no
  main meal, snack only. Meals start 6:00 / 11:30 / 17:30; an entry counts as that meal only when logged from its start
  (a 3:30 pm snack isn't dinner).
- **Rest of today**: keep back for the next main meal(s) breakfast → 85% of target (≥ 1100), lunch → 60% (≥ 800),
  dinner → 30% (≥ 400), capped at what's left. Snack = left − kept, max 250 (after dinner: left, max 250).
  Next meal = (left − snack) × 30% / 50% / 100%; the rest is "Later meals".
- **Status** (first match): Fresh start (nothing logged) → Over (left < 0) → Tight (≥ 15 points ahead of the usual pace
  6:00 0 · 10:00 25% · 14:00 60% · 17:00 70% · 20:30 100%, or snack < 80) → Lots of room (≥ 15 points behind) → On track.
- **Macro flags**: protein behind (protein % > 20 points behind kcal %, > 15 g left); fat / carbs nearly used
  (≥ 85% while kcal < 85%; "used up" at 100%). Hero shows up to two.
- **Meal aims**: protein ≥ left × the meal's share (× 1.5 when behind), capped at 45% of the meal's kcal and 60 g;
  fat ≤ / carbs ≤ left × share ("keep low" at ≤ 3 g).
- **Snack** "only if hungry": ≤ allowance; lean protein (≥ 35% kcal from protein) when any macro flag, else ≥ 15%.
  No snack room → "Instead of a snack": water (ml to go vs the water goal), plain tea / black coffee, Coke Zero.
- **Lots of room**: protein behind → "use it for protein" + "Add to <meal> for protein" (whey, chicken…);
  otherwise "you don't have to use it all".
- **Over**: "done for today", don't cut tomorrow, drinks "Instead of food" (no food ideas).
- **History note**: over on ≥ 3 of the last 7 logged days → keep the snack room for the evening (On track / Fresh start, before 18:00).
- **Ideas**: your last 30 distinct meals + My foods, 16 typical eat-out meals (estimates), McDonald's burgers/chicken,
  Starbucks breakfast, and protein top-ups (whey, dairy, ready-to-eat; one per category).
  Score = protein filled + protein density − fat/carb over the aim − distance from 85% of the meal kcal; meal ideas
  ≥ 45% of the meal (≥ 150 kcal), ≤ 110%, positive score; with protein behind also ≥ 20% kcal from protein.
- Tap → amount sheet (foods) or straight into the Log basket (meals, eat-out); the user still presses Add.

## McDonald's (2.5.53)

- Data: `lib/food_library.csv`, categories `McDonald's - …`, one row per à la carte item and size, values from the
  mcdonalds.com.sg item pages ("current as of Dec 2023"). No sets / Happy Meals / sharing boxes / bundles.
- Sugar isn't published. Drinks: sugar = carbs − fibre, marked estimated. Food: blank (shown "–").
- Layout (which items share a row, chip labels) lives in `MC` in `app-kcal/app.js`; numbers stay in the CSV.
- Limited-time items without published values (e.g. Chilli Lime, Oct 2026) are left out.

## Stuff'd (2.5.59)

- Data: `lib/food_library.csv`, categories `Stuff'd - Tortilla / Main / Salad / Topping / Sauce / Add-on`, one row per part,
  from the calculator on stuffd.com/sg/nutrition (no portion weights or date published). Which parts each type offers lives in
  `SF_TYPES` in `app-kcal/app.js`.
- Limits from Stuff'd's ordering app: wrap 1 (kebab 10", burrito/quesadilla 12"), salad ≤ 5 (all ticked by default),
  toppings ≤ 5 (burrito, bowl), sauces ≤ 2 (counted; the same sauce twice is OK; no sauce is OK), add-ons ≤ 3 in total (chicken, beef, cheese, guacamole, hummus; counted, tap
  again for ×2 / ×3; add-on chicken / beef = one main portion); no minimums (e.g. no salad is fine). Main: 1.
  Quesadilla includes cheese.
- Official typos, logged as estimates: Yuzu Sesame fibre (5.68 g > 2.48 g carbs → 0.5 g), Soba sugar (32.4 g → 3.2 g).
- Nacho Chips (side, no official values): Koala estimate 300 kcal · P 4.5 · F 16.5 · C 35 · Su 1.5 · Fb 3
  (~50 g tortilla chips + their salsa and sour cream); kept in `app.js`, not the CSV, and the entry is marked estimated.
  "Meal it" set: not included.
- Re-checked 2026-12-08: all 44 CSV rows match the live official page (apart from the two typo fixes).

## Adjust a logged item (2.5.63)

- Item sheet (tap an item in a logged meal, or swipe → ✎) has an Adjust card: Less fat −25% / −50%, Less carbs −25% / −50%,
  Portion ¾ / ½. General: same for every restaurant and food, no per-food data.
- Maths: portion scales everything; then fat and carbs are cut and kcal drops 9 per g fat and 4 per g carbs. Sugar and fibre only
  follow the portion.
- The item keeps `adjBase` (numbers before adjusting) and `adj` ({ f, c, por }); the amount / numbers on the sheet edit the base.
  Meal sheet: "Adjusted: less fat −25% · was 541" on the item and a "* … adjusted by you: estimate" note.

## Tick-list menus: how a tap works (2.5.64)

- Per section in `MENUS`: 'one' = pick one (tap another to switch, tap the picked one to clear), 'on' = tick on/off,
  'x2' = on → ×2 → off. Starbucks: breakfast sets 'one', morning items 'on'. Grains & Co: proteins 'x2', the rest 'on'.
- Rule: no ×2 unless doubling is something people really order (extra protein; Stuff'd sauces and add-ons per their app).

## Starbucks food (2.5.65)

- Source: starbucks.com.sg item pages (per serving: kcal, protein, fat, carbs, fibre; no sugar → `na: ['su']`).
- Sections after Breakfast/Morning: Bakery, Lunch ("Sandwiches & light bites"), Pies, Desserts ("Cakes & cookies"), all 'on'.
- Not added: cakes without a published fat figure (Cookie Crumble / NY cheesecake, Signature Chocolate, Tiramisu),
  items with no nutrition, and all drinks (product choice: don't encourage sweet drinks).
- No published fibre → CSV `Estimated` = Fiber; the logged entry gets `est: ['fb']` and a note naming those items.

## Ya Kun drinks (2.5.66)

- Source: Ya Kun nutrition sheet (app.yakun.com/media/Yakun-NIP-…pdf, HPB Siew Dai initiative): per 100 mL, kcal / protein /
  fat / carbs / sugar / lactose, per drink × cup (6, 8, 12 oz hot; 12, 22 oz iced; canister not used). No fibre (`na: ['fb']`), no food.
- CSV rows `Ya Kun - <Drink>`, values per cup: hot = full cup (6 oz 177 mL, 8 oz 237, 12 oz 355); iced = 2/3 of the cup (237 / 434 mL), estimate.
- Their kcal is used unless it is > 8% off 4p + 9f + 4c; then kcal from the macros (5 iced 22 oz rows, honey lemon iced 12 oz).
- Left out (their kcal and macros don't match at all): ginger tea / ginger milk tea, ginger water, soya series, hot honey lemon.
- Sugar (kopi, teh, yuan yang): added sugar = sugar × (O 1, C 0.7, plain 0.78; the rest is milk sugar);
  siew dai −50%, kosong −100% (O and C only); kcal −4 per g. Entry est: kcal, c, su (+ all for iced).
- Builder: Drink → Milk (first 5 drinks) → Cup (only cups on their sheet) → Sugar; total line, Add logs at once.

## Smart suggestion v3 (2.5.67) — replaces the v2 status / meal-slot design

- Goal: help decide what to eat next. Today only, re-read after every log. Tone: states a fact and offers; never grades,
  never instructs, no kcal numbers in words (the bar shows eaten / left). Mockups: spec/mockups/suggest-v3.*.
- Hint on home = `ic + short`; tap → sheet: bar (eaten / left, or goal / over) + one message (+ Log a meal button) +
  at most one list (ideas or snacks) + footer.
- First check that applies (smartPlan): nothing logged (before 12: rotating tip + breakfast ideas; later: "log it when
  you can") · goal reached or passed (≤ 50 kcal left): see Day and week status · nothing logged for ≥ 6 h after 19:00 · left < 250
  (light bites) · fat / carbs mostly used (≥ 85%, or ≥ 65% with < 12 g fat / < 40 g carbs left; fuller one wins; carbs
  mention konjac) · sugar ≥ 85% · protein < kcal share − 15 points and > 15 g left (ideas; after 20:00 protein snacks) ·
  last log ≥ 50% of the target within 3 h (lighter ideas) · fibre < 50% after 18:00 · after 20:00 (room to spare, snacks) ·
  after 15:00 with < 45% eaten (plenty of room) · protein share ≥ kcal share + 10 points (great protein) · balanced.
  Meal ideas are not shown after 20:00.
- Meal ideas (mealIdeas): sized hi = min(left × 1.1 + 20, 750; morning 500), lo = max(200, min(hi × 0.45, 250)); filters
  by mode (lean: fat ≤ fat left + 3; lighter carbs: carbs ≤ carbs left + 5; protein: ≥ 28% kcal from protein; morning:
  morning foods only); never fat > 45% of kcal (morning 35%), never something already eaten today, never a single saved
  food or a library item. Score = protein density + protein fit − distance from 85% of what's left − fat / carb overshoot,
  + yours 0.4 / official 0.25. Pick 3: ≤ 2 per source, ≤ 1 hawker.
- Sources: your logged meals (Yours) · COMBOS from published parts (Grains & Co, Subway) and Starbucks / McDonald's
  breakfasts (Official) · EAT_OUT estimates (complete meals, hawker flagged; no "no rice" dishes) · SNACKS light / fine.
- Snack picks: light = cucumber, plain tea, 1 boiled egg; otherwise your own small logged meal (≤ 250) first, a library
  protein item when protein is behind, then boiled eggs, soy milk, apple + almonds.

## Healthy facts (2.5.68)
- Static page reached only from the Smart suggestion sheet ("🥗 Healthy facts ›" above the footer), so it follows Smart suggestion's access. Back (‹) returns to Smart suggestion.
- Tabs: Flours · Berries · Vitamins. Tables are horizontal (one row per food, one column per measure), no prose. Best value per column in teal (lowest for kcal / fat / carbs / sugar, highest for protein / fibre / vitamins / minerals / anthocyanins).
- Flours (per 100 g, USDA Foundation Foods): almond flour 2261420, oat flour whole grain 2261421. kcal = specific Atwater factors.
- Berries (per 100 g, fresh, USDA SR Legacy 171711 / 167755 / 173946). Benefits: vitamin C, vitamin K, manganese; anthocyanins = sum of the six anthocyanidins in the USDA Flavonoid Database 3.2 (blueberry 163, blackberry 101, raspberry 49 mg).
- Vitamin stars: A sweet potato baked 961 µg (107%), B3 chicken breast roasted 13.7 mg (86%), C guava 228 mg (253%), D farmed salmon cooked 13.1 µg (66%), E almonds 25.6 mg (171%). % of FDA daily values (A 900 µg, B3 16 mg, C 90 mg, D 20 µg, E 15 mg). Star foods: easy to buy in SG / MY, not supplements.
- Photos: Wikimedia Commons (CC0 / CC BY-SA), cropped to 400×240 (cards) or 96×96 (berry thumbs), stored in app-kcal/facts/, credited at the bottom of the Berries and Vitamins tabs.
- Nothing in it reads the log; numbers are fixed. New facts = a new tab.

### Sugar tab (2.5.69)
- Sugars (per 100 g, least recommended first): white 387 kcal GI 65; brown 380, GI 64; coconut ~380 (labels; no USDA record), GI 54 (University of Sydney); molasses 290, GI 55. Iron / potassium / calcium from USDA SR Legacy (169655, 168833, 168820); coconut minerals shown as "—". Footnote: a teaspoon of molasses ≈ 0.3 mg iron.
- 0-kcal sweeteners, ranked most recommended first: 1 allulose (40 kcal / 100 g, FDA 0.4 kcal/g; bloating if a lot), 2 monk fruit and 2 stevia (pure extract, equal rank), 4 erythritol (20 kcal / 100 g; 2023 Nature Medicine clotting study), 5 dextrose / maltodextrin (in red: GI 100+, filler in "0 kcal" packets). Columns: kcal, GI, sweetness vs sugar, one short "Watch" note. One-line footnote; WHO 2023: no sweetener helps long-term weight loss.

## Raw foods (2.5.70)
- 16 rows, category "Raw - Vegetables / Fruit / Seeds / Egg", per 100 g raw, USDA SR Legacy, each with a usual portion: leafy greens (average of spinach 168462, pak choi 170390, romaine 169247), broccoli 170379, carrot 170393, tomato 170457, capsicum (average red 170108 / green 170427), cucumber 168409, mushroom 169251, pumpkin 168448, sweet potato 168482, edamame (frozen, unprepared) 168410, berries (average of blueberry, raspberry, blackberry, strawberry), banana 173944, apple 171688, avocado 171705, chia seeds 170554, egg 171287.
- RAW_ALIAS (app.js): names that map to one row (siew pak choy, kailan, kangkong… → leafy greens; blueberry… → berries; bell pepper → capsicum; ubi keledek → sweet potato; telur → egg; misspellings like brocolli). The suggestion shows "<Alias> (<row>)" and logs under that name with the row's numbers.
- Search order: alias hits, then raw rows by name, then everything else. The AI context (LIBRARY_CONTEXT) also includes a raw row when the typed text names one of its aliases. No cooked / stir-fried rows (by choice); anything else goes to the AI.
- 2.5.71: Potato (USDA, white, raw) added; sweet potato split by colour: orange flesh (USDA 168482, 86 kcal), purple flesh (MEXT 02048 むらさきいも 生, 123 kcal, sugar 4.8 g) and Japanese sweet potato, purple skin · yellow flesh (MEXT 02006 さつまいも 皮なし 生, 126 kcal, sugar 3.8 g). Names carry the colour. Raw rows whose name starts with the typed text come first; prefix-only alias hits (e.g. "sweet potato leaves") are skipped when a raw row already starts with the text.
- Japanese cucumber (MEXT 06065 きゅうり 生, 13 kcal) is close to USDA cucumber (15 kcal): alias on the Cucumber row, no separate item.
- Raw row names carry state and source: "Raw <food> · USDA", "· USDA avg" (average of several USDA foods), "· Japan MEXT"; edamame "(frozen · uncooked)", chia "(dried)". Alias label: "<Alias> · <row name>". "Raw " is ignored when ranking by what the name starts with.

### Fats tab (2.5.72)
- For high LDL. One table, one row per food, sorted by saturated fat per usual portion (lowest first): rank, name, portion, sat fat g, bar of the day's limit (13 g ≈ 6% of 2,000 kcal, AHA; red when > 50%), cholesterol mg ("Chol.*").
- Footnote: food cholesterol does not directly become LDL; saturated fat is the main driver. Chicken skin holds the fat; egg white has none; coconut and palm have no cholesterol but raise LDL; chocolate: cocoa butter, not vegetable fat; processed meats rare.
- USDA SR Legacy FDC IDs: prawns 175179, coconut water 170174, chicken breast 171077, canola 172336, tofu firm 172475, pork tenderloin 168249, beef eye of round lean (select) 171761, egg 171287, olive 171413, salmon farmed 175167, milk chocolate 167587, chicken thigh with skin 172385, dark chocolate 70–85% 170273, desiccated coconut 170170, palm 171015, butter 173410, beef mince 80/20 174036, ghee 171314, coconut oil 171412, pork belly 167812, coconut milk 170172. Portions: oil tbsp 13.6 g, butter 14.2 g, ghee 12.8 g, desiccated coconut 2 tbsp 10 g, coconut water 1 cup 240 g, egg 50 g.

## Smart suggestion by goal (2.5.73)
- Goal = the day's plan goal (goalOn), default fat loss. Fat loss keeps every message as before.
- Muscle build: a bit over with the week not over → "fine for building"; < 250 kcal left → protein snack picks; the "hearty one · lighter ideas" check is skipped; ≥ 20:00 with food left → "<n> kcal still to eat" + snacks; 15:00+ under 45% → "Plenty still to eat".
- Muscle build sizes: meal ideas hi ≤ 1,000 kcal (breakfast 700), aim min(left, 900) × 0.85, size miss weighted ×2; snacks ≤ 400 kcal with SNACKS.build first (yoghurt + granola, milk + banana, peanut butter toast); pool adds EAT_OUT_BUILD (fuller plates, estimates).
- Maintain: ≥ 20:00 with room → "A snack is fine if you're hungry" + snacks.
- Healthy facts: on Flours and Berries the kcal column is marked best (teal) only for fat loss; otherwise "Teal = best per column".

## Subscription settings + My recipes (2.5.74)
- Profile "Subscription settings": one card, a row per subscription (SUBS in app.js): Smart suggestion (IDEA_CODE, profile.ideaSub / ideaOn) and My recipes (REC_CODE, profile.recSub / recOn). Each: own code (SHA-256 only in the code), own switch. IDEA_FREE accounts are included in both.
- Entry: Log a meal → "📒 My recipes ›" under Restaurants (shown only when My recipes is on) → list (thumbnail or first letter, name, "12 cookies · 79 kcal each") → ＋ new, tap to open.
- Recipe: name · photo (optional, 1; 900 px JPEG in users/{uid}/data/v3RecipePhoto-<id>, 160 px square thumbnail inside the recipe) · Makes (count + unit, default "pieces") · Ingredients (item + amount) · Process (numbered steps) · Kcal. Saved in users/{uid}/data/v3Recipes (JSON payload, like library). Back asks before dropping unsaved changes; Delete recipe at the bottom.
- Ingredient type-ahead: raw-food aliases, My foods, and library groceries (Raw, Protein Whey, Dairy, Ready-to-Eat, Superfoods); no restaurant items.
- Kcal: button at the bottom of the Kcal card, left of "Save to My foods": "Calculate kcal" the first time, "Update kcal" after. A row with a picked (or exactly named) library food and an amount in g / ml / kg / l or a count of its portion is worked out on the phone ("Library", teal dot). Other rows go to the AI in one call (same engine as Analyse: estimate() + LIBRARY_CONTEXT), one item per numbered line, same order (else matched by name words) ("AI estimate", orange dot). Editing a row clears its value: totals dim with "Ingredients changed · tap Update kcal", and only cleared rows are asked again.
- Kcal card: whole batch and per piece (total ÷ Makes) with P / F / C. "Save to My foods" saves one piece ("1 cookie") as a food, replacing a same-named one, so Log a meal finds it. No "Log" button here (log it from Log a meal).
- 2.5.75: REC_SEEDS (by account email) adds requested recipes into that account's v3Recipes once, on first load of My recipes; ids are remembered in profile.recSeeds so a deleted one does not come back. No photo is shipped with a seed.
- 2.5.77: REC_SEEDS is for every My recipes subscriber (no longer by email). Healthy Donut (makes 8; olive oil instead of coconut oil; dark chocolate glaze 60 g; pink sprinkles 1 tbsp on top). Seed photos are static files in app-kcal/recipes/ (photoUrl + thumb URL), not stored per user; a recipe's own photo replaces them. seedUp() brings an older saved copy (seedV < 2) up to date without overwriting the user's edits. Photo: "Chocolate Donut With Sprinkles on it" by Bango Renders, CC0 (Wikimedia Commons), sprinkles recoloured pink.

## Recipe View + Edit (2.5.78)
- A saved recipe opens in View (read-only): photo (own photo doc, else seed photoUrl), name, chips (Makes · kcal each when up to date · N ingredients), Ingredients as a bullet list (amount bold, then name, full text), Method as a numbered list, kcal card (per piece, batch, P/F/C per piece; "Ingredients changed · tap Update kcal" when stale). Calculate / Update kcal runs from View and saves the recipe. No per-ingredient kcal is shown.
- Edit (Edit pill, or ＋ new): name, photo thumbnail (Change / Remove), Makes, Ingredients, Method, Delete recipe. Done saves and returns to View; ‹ asks before discarding changes (new recipe → list).
- Ingredient = one line typed like the recipe. splitLine() takes a leading amount (numbers, fractions, ½-style, ranges, optional unit, "of") as `por`, the rest as `item`; stored as { item, por } as before. Enter adds a line below; Backspace on an empty line removes it; pasting several lines (or "Paste a list", clipboard) adds one row per line, dropping bullets / numbers and "Ingredients:" headings. Type-ahead suggests on the name part; picking keeps the amount. Lines without an amount are allowed (the AI gets the whole line).
- Method = one box, a numbered line per step: Enter splits at the cursor into a new step, Backspace at the start joins it to the step above, pasted lines become steps.
- Healthy Donut seed v3: original recipe (coconut oil), lower-case ingredient names. seedUp() turns an older copy's "Olive oil (instead of coconut oil)" into "coconut oil" (keeps the amount; that row needs Update kcal).

## 2.5.79 notes
- Prompt kcal-3.6 (gemini-prompt.js): readable photo label > LIBRARY_CONTEXT; a library row only for the same product and variant, never its values copied to another variant; "one serving / one person" → the pack's serving or cooking amount.
- Default library: Common Good Herbal Rice Meal with Millet (dry) (row kept in place, so host ids don't shift), Common Good Energy Rice Meal with Millet (dry) appended at the end of food_library.csv (estimated from the Herbal label). New rows are appended, not inserted, because saved recipes keep host-<row> ids.

## Smart suggestion tidy (2.5.81)
- smartPlan say(ic, tone, hint, head, sub, more): hint = Home pill (unchanged wording); head + sub = sheet card. tone amber (fat / carbs / sugar / fibre / light room / hearty / nothing logged since), teal (good, room, protein behind, build cases), coral (over). Subs carry the numbers left (kcal, protein g, fat / carbs g).
- Sheet: .nst card (icon, coloured head, sub, bar + legend, Log a meal when asked) · idea list rows .irow (name clamp 2 lines, kcal · P · F · C, tag Official / Estimate / Yours + ask) · Healthy facts tile .ftile · one-line footer.

## Day and week status (2.5.115)
- Shown once the day has ≤ 50 kcal left or is over, and on every past day with food logged (dayStatus). Same rule in every mode; a mode change does not reset it, as each day counts against its own goal.
- Day, against its goal: on target ±10% · a bit over / under 10–25% · well over / under > 25%.
- Week (weekAvg): average of the 7 days ending that day; days with nothing logged are left out; under 4 days → no week part. Over > +10% · low < −15% · else on track.
- Pill = day · week. Week fine and on target → the nutrient furthest off, if any. Muscle build, a bit over and week not over → "fine for building".
- Nutrients (dayOff, the furthest from goal only): fat / sugar > 125% · fibre < 60% and protein < 80%, both only in the evening or on a past day.
- Card: Today · Last 7 days · Next (That day / That week on a past day; Next only for today and yesterday). Fat loss: "still under what you burn" when eaten < daily burn; week over → also points to Maintain for a trip or holiday.
- After 20:00 with more than 10% of the goal left and the previous 7 days low → "Room to spare · week running low".
- Tone: facts and one step. Never "okay" / "bad", never "eat less to make up for it". Amber when the week is over or low, otherwise teal; no red.
