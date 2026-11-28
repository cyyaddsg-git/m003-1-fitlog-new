# Kcal — design v3 (proposal, not built)

Written 2026-11-28 after YY: "stop patching, design please". Mockups: `spec/mockups/*.png`
(source `spec/mockups/kcal-v3.html`). Nothing here is live until YY approves.

## Principles

1. **One glance** — the top of Home answers "am I on track today?" without scrolling.
2. **Two taps to log** — anything recordable is at most two taps from Home.
3. **Nothing to save** — every change saves itself; mistakes are fixed with Undo, not confirm dialogs.
4. **No instructions** — if a screen needs a sentence to explain it, the screen is wrong.
5. **One accent** — Tiffany for actions and progress, red only for "over", neutrals for everything else.

## Structure

One screen (**Home**) + bottom sheets. No tabs, no settings page.

| Home, top to bottom | What it does |
|---|---|
| Header | Photo, "Hi, name", plan chip · calendar button |
| Week strip | 7 days, today highlighted, dot = logged, red dot = over goal. Tap a day to view it (replaces ‹ › and the "Last 7 days" chart) |
| Dashboard (kept as YY likes it) | Ring = kcal left · Goal / Eaten / Burned · 5 macro bars |
| Tiles | Water · Exercise · Weight — current value, tap to record |
| Meals | Collapsed rows (icon by time of day, name, kcal); tap opens Meal sheet |
| **＋ Log** (floating, bottom centre) | Opens the Log sheet |

| Sheet | Content |
|---|---|
| Log | **Snap a meal** (camera) · Photo · Type it · Recent meals (one tap adds) · Water / Exercise / Weight shortcuts |
| Meal | Name, time, kcal, macro pills, items; ••• → Delete. Edits save on close |
| Save food | ☆ on a meal item (or ••• → Save whole meal). Choose **Per 100 g / Per 100 ml / Per serving (xx g)**; the AI numbers are converted to that basis; shows the per-100 g equivalent |
| My foods | ＋ Log → My foods: search, list (basis shown), tap → amount in grams/ml or servings with quick chips → live kcal/macros → Add |
| Exercise | 6 activity tiles + minutes stepper → kcal shown live → Add |
| Weight | Big − value + stepper, 30-day chart with goal line, Start / Now / Goal |
| Plan (profile) | Body summary chips (tap to change) · 3 plan cards · goal weight · sign out |
| First run | Sign in → body → pick plan (3 steps, replaces the "How to use" card) |

## Tokens

| | |
|---|---|
| Page | `#F3F6F5` |
| Card | `#FFFFFF`, radius 20, shadow `0 2px 10px rgba(16,32,31,.06)` |
| Ink / muted | `#10201F` / `#6B7C7A` |
| Tiffany | `#0ABAB5` (fills, ring) · `#078C88` (text and buttons on white) · `#E3F6F5` (soft) |
| Hero | gradient `#078C88 → #2CC4BD`, white text |
| Over | `#E5484D` |
| Numbers | `ui-rounded` (SF Pro Rounded on iPhone), tabular |
| Text | system (SF Pro) |
| Light theme only | |

## Saved foods — standard basis

Every saved food is stored on exactly one basis, so amounts can be scaled:

```js
{ id, name, basis: '100g' | '100ml' | 'serving', servingSize: 60, unit: 'g' | 'ml',
  kcal, p, f, c, su, fb }          // values per 100 g/ml, or per 1 serving of servingSize
```

- The AI item schema gains numeric `amount` + `unit` (today the weight is only inside the label),
  so "Mini mooncake 60 g, 240 kcal" converts exactly: per 100 g = 400 kcal.
- Logging a saved food: grams/ml → value × amount / 100 (or / servingSize); servings → value × n.
- The default library CSV (`Size` such as "100ml", "1 can (320ml)") maps onto the same shape.
- The AI still gets My foods as LIBRARY_CONTEXT, so a photo of a saved food comes back with its numbers.
