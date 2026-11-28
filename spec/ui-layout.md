# UI layout (iPhone 15 Pro, 393 pt wide)

## Tab bar (always)

```
┌──────────────────────────────┐
│  🏋 Fitness Guide │ 🍽 Kcal Tracker │   58 pt + home-indicator inset
└──────────────────────────────┘
```

## 1. Fitness Guide — menu

```
┌──────────────────────────────┐
│ [力] FitLog-Koala       (👤) │  brand row
│ Fitness Guide                │  title
│ Anytime Fitness machines +   │  sub
│ barbell                      │
│ [All][Machine][Cable][Barbell]│ equipment chips (scroll-x)
│                              │
│ CHEST                        │  section = muscle group
│ ┌──────┐ ┌──────┐ ┌──────┐   │  3 tiles per row, ~110 pt square
│ │thumb │ │thumb │ │thumb │   │  thumbnail = still frame of the clip
│ │Chest │ │Pec   │ │Bench │   │  name (2 lines max)
│ │Press │ │Fly   │ │Press │   │  small equipment badge
│ └──────┘ └──────┘ └──────┘   │
│ BACK                         │
│ ...                          │
└──────────────────────────────┘
```

Sections: Chest · Back · Shoulders · Arms · Legs · Glutes & Hips · Core.

## 1b. Fitness Guide — workout page (push from a tile)

```
┌──────────────────────────────┐
│ ‹ Back                       │
│ Lat Pulldown        [Machine]│
│ ┌──────────────────────────┐ │
│ │   motion clip (loop)     │ │  16:10, muted autoplay, tap to pause
│ └──────────────────────────┘ │
│ ┌────────────┬─────────────┐ │
│ │ muscle map │ Primary:    │ │  front/back body SVG, primary filled,
│ │ front|back │  Lats       │ │  secondary tinted
│ │            │ Secondary:  │ │
│ │            │  Biceps …   │ │
│ └────────────┴─────────────┘ │
│ HOW TO                       │
│ 1. Set knee pad …            │  current step highlighted while reading
│ 2. …                         │
│ TIPS · Common mistakes       │
│                              │
│ [ ▶  Read aloud  ]  [1×]     │  sticky above tab bar
└──────────────────────────────┘
```

## 2. Kcal Tracker

```
┌──────────────────────────────┐
│ [力] FitLog-Koala   [⚙ Bio]  │  small bio-profile button
│ Kcal Tracker    ‹ Today ›    │
│ ┌──────────────────────────┐ │
│ │ Maintain · 2,150 kcal    │ │  selected target
│ │   1,240 eaten · 910 left │ │  big numbers
│ │ P  82/140  ███████░░     │ │  each bar red when over
│ │ F  40/70   ██████░░░     │ │
│ │ C 130/230  ██████░░░     │ │
│ │ Su 18/50   ████░░░░░     │ │
│ │ Fb 12/30   ████░░░░░     │ │  (fibre = minimum, green when reached)
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ [📷][📷]  What did you    │ │  max 2 photo slots
│ │           eat? (optional) │ │  optional text
│ │                    [ + ]  │ │  big round + = analyse & log
│ └──────────────────────────┘ │
│ WATER  ●●●●○○○○  1.0 / 2.0 L │  tap a drop = +250 ml, long-press = undo
│ TODAY                        │
│ 12:40 Chicken rice   520 kcal│  swipe to delete, tap to edit
│       P 28 F 18 C 62 Su 3 Fb2│
└──────────────────────────────┘
```

## 2b. Bio profile sheet

```
┌──────────────────────────────┐
│ Bio profile              Done│
│ Sex  [M|F]   Age [  ]        │
│ Height [ ] cm Weight [ ] kg  │
│ Activity [Sedentary ▾]       │
│ ── Suggested daily targets ──│
│ ○ Muscle build   2,450 kcal  │
│ ● Maintain       2,150 kcal  │
│ ○ Fat loss       1,700 kcal  │
│ (each shows P / F / C)       │
└──────────────────────────────┘
```
