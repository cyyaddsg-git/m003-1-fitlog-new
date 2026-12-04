# Gym app — `/app-gym/`

Independent app (spec/README.md). Public, no account. Replaces the earlier "Fitness Guide" plan
(`/app-fitness/`, tile catalogue), which YY rejected during the 2026-12-04 mockups.

Goal: stand in an **Anytime Fitness** club, see a machine, and know (1) what it builds and
(2) how to use it. The equipment is mostly **Matrix** brand; YY will send the club's full machine list.

Mockups (locked 2026-12-04): [full body](mockups/gym/full-body.jpg) ·
[Back zoom-in](mockups/gym/zoom-back.jpg) · [all 8 zoom-ins](mockups/gym/zoom-all.jpg).

## Look

Same as Kcal (`app-kcal/app.css`): Tiffany palette, light only, iPhone 15 Pro frame, round badge +
title at the top, ONE teal hero card, white cards, primary action docked at the bottom.
YY: "a lot of diagram aid, including page navigation" — pictures first, text second.

Each muscle group has its own colour family (tint + strong), used for the body map, lines and borders:

| Group | Strong | Tint |
|---|---|---|
| Chest | `#e07b2e` | `#fff1e6` |
| Back | `#3b82c4` | `#e6f1fc` |
| Shoulders | `#7a5af0` | `#efeafd` |
| Arms | `#d04a7a` | `#fde8ef` |
| Legs | `#12a366` | `#e3f6ec` |
| Glutes | `#b07a00` | `#fff6dc` |
| Core | `#0a9c97` | `#dcf4f2` |
| Cardio | `#e5484d` | `#fdecec` |

## Navigation — zoom in

Three levels, each a hash route so the iPhone back-swipe goes up one level:

```
#            Full body      tap a muscle (or its chip)
#back        Zoom-in        tap a machine photo
#back/lat-pulldown   Machine page
```

### 1. Full body (`#`)

- Hero: "What are you training?" + search box (find a machine by name).
- One card: front + back body, every muscle group tinted in its colour; a chip row under it
  (Chest, Back, Shoulders, Arms, Legs, Glutes, Core, Cardio). Tap a body part or a chip → zoom-in.

### 2. Zoom-in (`#<group>`) — locked layout

```
┌──────────────────────────────┐
│ B Back            ‹ Full body│
│ ┌──────────────────────────┐ │
│ │ Tap a machine you see    │ │
│ │ [photo]·.        .·[photo]│ │  up to 3 thumbnails each side
│ │ Lat Pull  ·. ██ .·  Shrug │ │  dotted line → the exact area
│ │ [photo]···▓▓▓▓▓···[photo] │ │  it builds; thumbnail border +
│ │ Chin-Up    ▓▓▓▓    Row    │ │  line share that area's colour
│ │ [photo]····░░  ···[photo] │ │
│ │ Back Ext.        Rear Delt│ │
│ │ ■ Upper back ■ Lats …     │ │  legend of the areas
│ └──────────────────────────┘ │
│ ▶ No idea? Start here        │  3 machines in order · 3 × 10–12
└──────────────────────────────┘
```

- Centre: the zoomed body part, split into its areas (table below). Groups whose muscles sit on
  both sides (Shoulders, Arms, Legs) show a small front + back pair.
- Around it: **real photos** of the machines at the club, with the machine name. One machine, one
  thumbnail; a dotted line from the thumbnail to the area it builds. Two machines may point at
  the same area.
- **Start here** stays for people with no idea: 3 machines in order, 3 sets × 10–12, ~20 min
  (Cardio: Bike 10 min → Treadmill 10 min, easy pace).

Areas per group (mockup set; final list follows YY's machine list):

| Group | Areas |
|---|---|
| Chest | Upper · Middle · Lower chest |
| Back | Upper back (traps) · Middle back · Lats · Lower back · Rear shoulders |
| Shoulders | Front · Side · Rear shoulders · Upper traps |
| Arms | Biceps · Triceps · Forearms |
| Legs | Front thighs · Inner thighs · Back thighs · Calves |
| Glutes | Main glutes · Side glutes (outer hips) · Back thighs |
| Core | Upper abs · Lower abs · Side abs (obliques) |
| Cardio | Legs · Arms & back (all train heart & lungs) |

Machines in the mockups are placeholders until YY's list arrives, e.g. Back: Lat Pulldown,
Assisted Chin-Up, Back Extension, Shrug (Smith), Rear Delt Fly, Seated Row.

### 3. Machine page (`#<group>/<machine>`) — to design next

Must answer "how do I use this one", from YY's photos of the Matrix Hip Adductor/Abductor:

- Machine photo (or short clip later) + what it builds (the zoom-in area map, highlighted).
- **Set up**: seat height setting, pad position, where to sit, which **foot peg (1st or 2nd)**,
  what to rotate (e.g. Hip Adductor/Abductor: rotate the knee pads for the move you want).
- **Weight**: a starting pin setting.
- **Sets × reps**, then how-to steps, tips, and Read aloud (browser `speechSynthesis`, started from a tap).
- Two-move machines show both moves, each with its own "builds" line
  (Hip Abductor: push knees out → outer hips · Hip Adductor: squeeze knees in → inner thighs).

## Data (per machine)

```js
{ id, name,                 // Matrix name as printed on the machine
  group, area,              // e.g. 'back', 'lats' — drives the dotted line
  photo,                    // our own photo taken at the club
  moves: [{ name, builds, area }],   // usually one; two for adductor/abductor
  setup: { seat, pads, feet, start_weight },
  sets, reps, steps: [string], tips: [string] }
```

## Media

Our own photos taken at the club (exact machines, no licence issues). Do not hot-link or scrape
other sites' images.

## Rejected during mockups (2026-12-04)

- 3-per-row exercise tiles, plain text list rows, one tile per exercise with variant chips.
- Easy / Medium / Hard grouping — YY wants "what does each one build", not difficulty.
- Stick-figure line drawings to identify machines — "I don't know which machine from the picture".
- Long machine card list with per-card leg maps — "very messy, list so long".
- Separate "which part" filter + exercise list (duplicated each other) → merged into the zoom-in.

## Open

1. YY's full machine list for the club (names, photos) → final thumbnails, areas, Start here sets.
2. More than 6 machines in one group: second page, or a "More machines" row under the card?
3. Full body hero: keep the equipment chips (Machine, Cable, …) or drop them?
4. Set/rep logging and favourites — later, not v1.
