# Design

## Frame — iPhone 15 Pro first

| | |
|---|---|
| Viewport | 393 × 852 pt (CSS px), DPR 3 |
| Safe area | top ≈ 59 pt (Dynamic Island), bottom ≈ 34 pt (home indicator) — use `env(safe-area-inset-*)` with `viewport-fit=cover` |
| Side gutter | 16 px |
| Tap targets | ≥ 44 × 44 pt; primary actions 52 pt tall |
| Thumb zone | Primary actions (**+**, Play, tab bar) in the bottom third; reading content in the top two thirds |
| Bigger screens | Same app in a centred 560 px column (Thai-Koala rule: no second layout) |
| Install | PWA: `apple-mobile-web-app-capable`, home-screen icon, standalone |

Pattern borrowed from Thai-Koala v2: iOS grouped cards (white on tint, no borders, one soft shadow,
16 px corners), large 2 rem page title, a frosted bottom tab bar.

## Colour — two options (toggle in the skeleton: tap the logo)

Both: one accent for every action, white cards, red only for "over target".

### A. Calm — blue and white

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#f3f7fb` | `#0e141b` |
| `--card` | `#ffffff` | `#17202a` |
| `--ink` | `#14202e` | `#e6edf5` |
| `--muted` | `#627387` | `#94a4b6` |
| `--accent` | `#3b82c4` | `#7ab4e8` |
| `--accent-soft` | `#e3eef8` | `#1d2c3b` |

### B. Power blue

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#eef3fb` | `#0a1020` |
| `--card` | `#ffffff` | `#121a2e` |
| `--ink` | `#0d1630` | `#e7ecf8` |
| `--muted` | `#56637f` | `#97a3bf` |
| `--accent` | `#1747c9` | `#5b8cff` |
| `--accent-soft` | `#dfe7fb` | `#18244a` |

Shared: `--bad #d1433a` (over target), `--good #2f9e6b` (fibre reached / water done),
`--water #2aa6d6`.

## Logo — one meaningful glyph (like ก ไก่ for Thai-Koala)

Thai-Koala's ก is the first letter a learner meets. FitLog's mark should carry its meaning the same way:

1. **力 (lì) — strength** *(proposed)*. One character, means power/strength, reads at 16 px,
   pairs with "power blue". Drawn as two white strokes on the accent square.
2. **Barbell-F** — an "F" whose top arm is a barbell with a plate at the end.
3. **Koala plates** — a barbell whose two plates are koala ears.

Icon: white glyph on a rounded accent square (`app/icon.svg`); PNG 180/512 exported at launch.

## Type

- UI: `-apple-system` / SF Pro (native on iPhone, no download). Numbers use `font-variant-numeric: tabular-nums`.
- Sizes: title 32, section 13 caps, body 16, numbers in the target card 28–34.

## Components

- **Card**, **grouped list row** (44 pt min), **chip** (category filter), **thumb tile** (exercise),
  **macro bar** (label · value / target · thin bar; red when over), **sheet** (bottom sheet for
  profile and settings), **tab bar** (2 tabs, icon + label).
- Motion: 150–200 ms, respects `prefers-reduced-motion`.
