# Fitness Guide app — `/app-fitness/`

Independent app (spec/README.md). Public, no account.

Goal: stand in front of a machine at Anytime Fitness, open the app, find it in two taps, and do it right.

## Catalogue

- Scope: equipment typically found in an Anytime Fitness club (selectorised machines, cable
  station, Smith machine) plus barbell lifts. 33 entries in the skeleton; data in `app-fitness/guide-data.js`.
- Each entry:

```js
{ id, name, group,            // group = Chest|Back|Shoulders|Arms|Legs|Glutes|Core
  equip,                      // Machine|Cable|Smith|Barbell
  primary: [muscle ids], secondary: [muscle ids],
  steps: [string],            // 3–5 short cues, read aloud in order
  tips: [string],             // common mistakes
  media: { thumb, clip } }    // filled in phase 2
```

- Menu: sections by muscle group; chips filter by equipment. Search box only if the list passes ~50.
- Thumbnail tiles: 3 per row on a 393 pt screen (≈ 110 pt square), still frame + name + equipment badge.

## Workout page (`#id` route, so the iPhone back-swipe returns to the menu)

1. **Motion clip** — looping, muted, `playsinline`. Use short **MP4/WebM (or animated WebP)**,
   not GIF: GIFs are 5–10× larger and stutter on iPhone. ~3–5 s, ≤ 400 KB each, poster = thumbnail.
2. **Muscle map** — one hand-drawn SVG body (front + back) with an `id` per muscle region;
   the page fills `primary` with `--accent` and `secondary` with `--accent-soft`.
   One SVG serves every exercise, so no per-exercise images.
3. **How-to steps** + **tips**.
4. **Read aloud** — browser `speechSynthesis` (works in iPhone Safari, offline, free). Reads the
   name, then each step; the step being read is highlighted. Speed 0.8× / 1× / 1.2×.
   Optional later: `/api/tts` with a nicer voice (Thai-Koala already has one).
   iOS rule: speech must start from a tap — the Play button does that.

## Media sourcing (phase 2 — decide before building)

| Option | Notes |
|---|---|
| Record our own clips at the gym | Exact machines, no licence issues; most effort |
| Licensed library (e.g. ExerciseDB via RapidAPI) | Fast; check licence allows app redistribution |
| Simple animated SVG figure | Tiny, on-brand, consistent; less realistic |

Do not hot-link or scrape GIFs from other sites.

## Later (not in v3.0)

Favourites, "my routine" lists, set/rep logging (the old GymPlanner data remains in Firestore).
