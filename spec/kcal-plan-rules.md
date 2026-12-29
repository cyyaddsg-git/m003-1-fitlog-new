# Kcal — plan rules (goal × protein × carb cycling)

Agreed with YY 2026-11-29. Mockups: spec/mockups/protein-level-*.png, carb-cycling-*.png.

## 1. Goal (per day: change today → from today on; change a past day → that day only)

| Goal | kcal | Fat | Carbs |
|---|---|---|---|
| Fat loss | daily burn −20% (never below resting burn) | 25% | rest |
| Maintain | = daily burn | 30% | rest |
| Muscle build | daily burn +10% | 25% | rest |

## 2. Protein level (subset of goal; default Balanced; each goal remembers its own)

| g per kg | Easier | Balanced | High |
|---|---|---|---|
| Fat loss | 1.6 | 2.0 | 2.2 |
| Maintain | 1.2 | 1.6 | 2.0 |
| Muscle build | 1.6 | 2.0 | 2.2 |

Calories don't change with the level; carbs take the difference.

## 3. Carb cycling (default off; each goal remembers its own)

**Available only if: protein is Balanced or High AND activity is not Sedentary** (any goal).

- Easier selected → cycling switch greyed; cycling on → Easier greyed.
- Sedentary → switch greyed (and turns off).
- Week pattern from Day 1: High · Med · Low · High · Med · Low · Med.
- High = carbs +15%, Med = normal, Low = carbs −15%. Protein, fat, sugar max, fibre min unchanged.
- Weekly total = goal. Starts on the next Day 1 (never mid-week).
- Safety: never below resting burn or 100 g carbs (holds for every allowed case at ±15%).

## 4. UI

- Mode sheet (tap the plan tag on the dashboard, or My plan): goal cards; the selected one opens
  Protein (Easier / Balanced / High, shown in grams) and the Carb cycling switch; when on, Day 1 picker
  ("Starts …") and the 7-day strip with type, carbs and kcal, week average.
- One "i" in the sheet header opens the Info card (goal table, protein table, cycling rule).
  No explanatory notes elsewhere, except one line per goal card on when to use it (2.5.114).
- Dashboard tag on a cycling day: "Fat loss · Low carb day ▾"; goal and carb target use that day's numbers.

## 5. Mode guide (MODE_GUIDE in app.js)

First card of "How it works". Common coaching guidelines, not strict rules.

| Mode | When | Length | Pace | Switch |
|---|---|---|---|---|
| Fat loss | to lose body fat | 8–12 weeks | up to 1% of body weight a week | Maintain break after, sooner if often tired, hungry or losing strength |
| Maintain | trips, holidays, a break from fat loss | any; 2–4 weeks between rounds | weight about the same | |
| Muscle build | lifting 2–4 times a week | 4–6 months | up to 0.5% of body weight a week | waist grows faster than strength |

Pace: fat loss 0.5–1% a week (Helms 2014, PMC4033492); build 0.25–0.5% a week (Iraki 2019, PMC6680710). The lengths are coaching practice, without a trial that sets them.
