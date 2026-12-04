# Gym app — `/app-gym/`

Independent app (spec/README.md). Public, no account. Replaces the earlier "Fitness Guide" plan
(`/app-fitness/`, tile catalogue), which YY rejected during the 2026-12-04 mockups.

Goal: stand in an **Anytime Fitness** club, see a machine, and know (1) what it builds and
(2) how to use it. The equipment is mostly **Matrix** brand; YY sent the club's full list on 2026-12-04 (below).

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
- No equipment chips here; the equipment filter lives on the zoom-in (below).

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
- Around it: **thumbnail drawings** (see Thumbnail art) with the machine name. One machine, one
  thumbnail; a dotted line from the thumbnail to the area it builds. Two machines may point at
  the same area. Each thumbnail has a small equipment tag (Machine · Cable · Free weight).
- Equipment chips above the map: **All · Machine · Cable · Free weight**. A group shows at most
  6 thumbnails; with more, the chips split them (no second page, no long list).
- **Start here** stays for people with no idea: 3 **weight machines** in order (safest to learn),
  3 sets × 10–12, ~20 min (Cardio: Elliptical 10 min → ClimbMill 5 min, easy pace).

Areas per group:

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

## Equipment at the club (YY's photos, 2026-12-04)

Four categories. What they mean, for someone with no gym knowledge:

| Category | What it is | Good for | Watch out |
|---|---|---|---|
| **Weight machine** | Seat + fixed track. *Pin* = choose weight with a pin in the stack. *Plate* = load round plates on the arms. | Learning: the machine holds the path, hard to get wrong, easy to go heavy safely. | Fits average bodies; set the seat right. |
| **Cable** | Handle on a rope over a pulley; you choose the path. | Next step: more muscles help to steady the move; tension all the way. | Needs a bit of control. |
| **Free weight** | Dumbbells, barbells, racks, Smith machine, bench. | Long term: trains balance and whole-body strength, most exercises. | Needs technique; start light, ask staff for heavy barbell lifts. |
| **Cardio** | Elliptical, ClimbMill. | Heart & lungs, warm-up. | — |

YY's guess "free weight and cable more than machines" is right **for the long run**, but for
muscle growth studies find machines and free weights about equal, and machines are the safest
start. The app's advice: **weeks 1–4 machines → add cables → add free weights.** So Start here
uses machines, and the machine page links "Next step: try the cable / free-weight version".

### Inventory

| # | Name (as printed) | Category | Line | Group → area |
|---|---|---|---|---|
| 1 | Hip Adductor / Abductor | Machine · pin | Matrix, stack 4.5–104 kg | Legs → inner thighs · Glutes → side glutes |
| 2 | Leg Press (seated) | Machine · pin | Matrix | Legs → front thighs |
| 3 | Chin / Dip Assist | Machine · pin | Matrix | Back → lats · Arms → triceps · Core → lower abs (knee raise) |
| 4 | Hip Thrust | Machine · pin | Matrix | Glutes → main glutes |
| 5 | Dependent Curl | Machine · pin | Matrix (+2.3 kg add-on) | Arms → biceps |
| 6 | Pec Fly / Rear Delt | Machine · pin | Matrix | Chest → middle · Shoulders → rear |
| 7 | Leg Extension | Machine · pin | Matrix | Legs → front thighs |
| 8 | Chest Press | Machine · pin | Matrix | Chest → middle |
| 9 | Seated Leg Curl | Machine · pin | Matrix, back pad 1–8 | Legs → back thighs |
| 10 | Hack Squat | Machine · plate | Matrix, empty 47.6 kg | Legs → front thighs |
| 11 | Leg Press 45° | Machine · plate | Matrix Magnum, empty 75.7 kg | Legs → front thighs · Glutes |
| 12 | Decline Press | Machine · plate | Matrix Magnum | Chest → lower |
| 13 | Shoulder Press | Machine · plate | Matrix Magnum | Shoulders → front |
| 14 | Seated Row | Machine · plate | Matrix Magnum | Back → middle back |
| 15 | Squat / Lunge | Machine · plate | Matrix Magnum, empty 16.3 kg | Legs → front thighs · Glutes |
| 16 | Perfect Squat | Machine · plate | Matrix Varsity | Legs → front thighs · Glutes |
| 17 | Cable station (4 sides) | Cable | not photographed | Lat pulldown (several handles), low row; other sides TBC |
| 18 | Power rack + barbell + plates | Free weight | ZIVA | Squat, bench, deadlift, shrug |
| 19 | Smith machine + adjustable bench | Free weight (guided bar) | — | Incline press, squat, shrug, calf raise |
| 20 | Dumbbells (kg) | Free weight | — | Every group |
| 21 | ClimbMill | Cardio | Matrix | Cardio → legs |
| 22 | Elliptical | Cardio | Matrix | Cardio → legs + arms |

Line names checked against Matrix listings: [Magnum plate-loaded](https://www.johnsonfitness.com/Matrix-Magnum-Plate-Loaded-C17066.aspx),
[Varsity Perfect Squat](https://www.johnsonfitness.com/Matrix-Varsity-Series-Perfect-Squat-P25381.aspx),
[Matrix strength catalogue 2025](https://pdf.archiexpo.com/pdf/matrix/strength-brochure-2025/141371-449341.html).

No treadmill, bike, back-extension or ab machine was in the photos. Core is done on the cable
station (crunch, woodchop) and the Chin/Dip station (knee raise).

### Zoom-in contents (≤ 6 each; Start here in **bold** order)

| Group | Machine | Cable | Free weight |
|---|---|---|---|
| Chest | **1 Chest Press** · **2 Pec Fly** · **3 Decline Press** | — | Smith incline press (upper) · DB bench press |
| Back | **1 Chin Assist** · **2 Seated Row** · **3 Rear Delt** | Lat pulldown · Low row | Shrug (traps) · DB row |
| Shoulders | **1 Shoulder Press** · **2 Rear Delt** | Face pull (rear) | **3 DB lateral raise** (side) · Shrug |
| Arms | **1 Dependent Curl** · **2 Dip Assist** | **3 Pushdown** (triceps) | DB curl · Hammer curl (forearms) |
| Legs | **1 Leg Press** · **2 Leg Extension** · **3 Leg Curl** · Adductor · Hack Squat · Leg Press 45° | — | Barbell squat · Smith calf raise |
| Glutes | **1 Hip Thrust** · **2 Abductor** · **3 Squat/Lunge** · Perfect Squat | Kickback | Barbell RDL (back thighs) |
| Core | **2 Knee raise** (Chin/Dip) | **1 Cable crunch** · **3 Woodchop** (obliques) | — |
| Cardio | **1 Elliptical** · **2 ClimbMill** | | |

Legs has more than 6: "All" shows the 6 machines; the chips reach the rest.


### 3. Machine page (`#<group>/<machine>`) — to design next

Must answer "how do I use this one", from YY's photos of the Matrix Hip Adductor/Abductor:

- Thumbnail drawing large + the club photo (tap to swap) + what it builds (area map, highlighted).
- **Set up**: seat height setting, pad position, where to sit, which **foot peg (1st or 2nd)**,
  what to rotate (e.g. Hip Adductor/Abductor: rotate the knee pads for the move you want).
- **Weight**: a starting pin setting (pin machines) or plates per side + the empty weight printed
  on the machine (plate machines, e.g. Leg Press 45° empty = 75.7 kg).
- **Next step** link to the cable / free-weight version of the same move.
- **Sets × reps**, then how-to steps, tips, and Read aloud (browser `speechSynthesis`, started from a tap).
- Two-move machines show both moves, each with its own "builds" line
  (Hip Abductor: push knees out → outer hips · Hip Adductor: squeeze knees in → inner thighs).

## Data (per machine)

```js
{ id, name,                 // Matrix name as printed on the machine
  group, area,              // e.g. 'back', 'lats' — drives the dotted line
  category,                 // 'machine' | 'cable' | 'free' | 'cardio'
  load,                     // 'pin' | 'plate' | null; empty_kg for plate machines
  art, photo,               // thumbnail drawing + our own club photo
  moves: [{ name, builds, area }],   // usually one; two for adductor/abductor
  setup: { seat, pads, feet, start_weight },
  sets, reps, steps: [string], tips: [string] }
```

## Media

### Thumbnail art (YY 2026-12-04)

Realistic drawing, not the mockup's simple shapes and not stick figures — it must help find the
machine on the floor:

- The **machine as it looks at the club** (shape, seat, pads, dark frame), 3/4 view, drawn from
  YY's photo of that machine.
- A **person mid-move** on it, plain grey clothing.
- The **worked muscle glowing** in the area's colour (same colour as its dotted line).
- One style for all: square 1:1, light tint background, no text, no logos; ~400 px WebP.
- Made by an image model with the club photo as reference + one fixed style prompt.
  YY approves 2 samples (Hip Adductor, Seated Row) before the full set of ~35.

Club photos (YY's) are kept for the machine page; crop out bystanders before they go into the
repo. Do not copy Matrix placards or other sites' images.

## Rejected during mockups (2026-12-04)

- 3-per-row exercise tiles, plain text list rows, one tile per exercise with variant chips.
- Easy / Medium / Hard grouping — YY wants "what does each one build", not difficulty.
- Stick-figure line drawings to identify machines — "I don't know which machine from the picture".
- Long machine card list with per-card leg maps — "very messy, list so long".
- Separate "which part" filter + exercise list (duplicated each other) → merged into the zoom-in.

## Open

1. Cable station: which handles/sides exist (photo needed) — confirms pushdown, face pull, crunch, kickback.
2. Any treadmill / bike / ab bench not in the photos?
3. Image model for the thumbnails (needs an API key, never committed) and sample approval.
4. Set/rep logging and favourites — later, not v1.

Resolved 2026-12-04: full machine list (above); >6 per group → equipment chips; equipment chips
moved from full body to zoom-in.
