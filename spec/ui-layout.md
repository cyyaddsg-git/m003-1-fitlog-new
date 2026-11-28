# UI layout (iPhone 15 Pro, 393 pt wide)

No brand bar, no tab bar — each app is one page (see design.md).

## Kcal — `/app-kcal/`

```
┌──────────────────────────────┐
│ ‹ Sat, Nov 28 ›              │  day switcher (small)
│ Today                   (👤) │  big title + avatar → Profile sheet
│ ┌──────────────────────────┐ │
│ │ Maintain · 2,210 kcal    │ │  selected target
│ │ 0 eaten        2,210 left│ │
│ │ P  0/112  ░░░░░░░░░      │ │  each bar red when over
│ │ F  0/74   ░░░░░░░░░      │ │
│ │ C  0/274  ░░░░░░░░░      │ │
│ │ Su 0/50   ░░░░░░░░░      │ │
│ │ Fb 0/38   ░░░░░░░░░      │ │  fibre = minimum, green when reached
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ [📷][📷] What did you eat?│ │  max 2 photos + optional text
│ │          (optional)  ( + )│ │  + = analyse & log
│ └──────────────────────────┘ │
│ WATER   💧💧💧○○○○○  0.75/2.5L │  tap = +250 ml, tap last = undo
│ LOG                          │
│ 12:40 Chicken rice   520 kcal│  tap to edit, swipe to delete
│       P 28 F 18 C 62 Su 3 Fb2│
└──────────────────────────────┘
```

### Profile sheet (avatar)

```
┌──────────────────────────────┐
│ Profile                 Done │
│ (👤) Not signed in  [Sign in]│  account; later: name, plan, sign out
│ BIO                          │
│ Sex [M▾]        Age [35]     │
│ Height [172]    Weight [70]  │
│ Activity [Light ▾]           │
│ DAILY TARGET                 │
│ ○ Muscle build   2,430 kcal  │
│ ● Maintain       2,210 kcal  │
│ ○ Fat loss       1,770 kcal  │
└──────────────────────────────┘
```

## Fitness Guide — `/app-fitness/`

```
┌──────────────────────────────┐
│ Fitness Guide                │
│ Anytime Fitness machines +   │
│ barbell                      │
│ [All][Machine][Cable][Smith][Barbell]
│ CHEST                        │  section = muscle group
│ ┌──────┐ ┌──────┐ ┌──────┐   │  3 tiles/row, thumbnail + name + equipment
│ └──────┘ └──────┘ └──────┘   │
│ BACK …                       │
└──────────────────────────────┘
```

### Workout page (`#id`)

```
┌──────────────────────────────┐
│ ‹ All workouts               │  also iPhone back-swipe
│ Lat Pulldown        [Machine]│
│ ┌──────────────────────────┐ │
│ │ motion clip (loop)       │ │
│ └──────────────────────────┘ │
│ [muscle map] Primary / Secondary
│ HOW TO 1. 2. 3. 4.           │  step being read is highlighted
│ TIPS                         │
│ [ ▶ Read aloud ]   [1×]      │  sticky at the bottom
└──────────────────────────────┘
```
