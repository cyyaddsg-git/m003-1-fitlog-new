# Design (both apps)

## Frame — iPhone 15 Pro first

| | |
|---|---|
| Viewport | 393 × 852 pt (CSS px), DPR 3 |
| Safe area | top ≈ 59 pt (Dynamic Island), bottom ≈ 34 pt (home indicator) — `env(safe-area-inset-*)` with `viewport-fit=cover` |
| Side gutter | 16 px |
| Tap targets | ≥ 44 × 44 pt; primary actions 52–56 pt |
| Thumb zone | Primary actions (**+**, Read aloud) reachable one-handed; reading content above |
| Bigger screens | Same page in a centred 560 px column — no second layout |
| Install | PWA (standalone, home-screen icon) per app |

## No bars (YY, 2026-11-28)

- **No brand bar** at the top and **no tab bar** at the bottom. Like Thai-Koala, the page title
  *is* the top of the screen.
- Kcal: the title row carries the day (‹ date › above a big "Today") and one round **avatar**
  button on the right. The avatar opens the **Profile sheet** — sign-in, bio, daily target. That
  sheet is the only settings place. No Home page needed: the app opens straight onto today's log,
  because logging is the whole job.
- Fitness: the title "Fitness Guide" + equipment chips; no account, so no avatar.
  A workout page is a hash route (`#lat-pulldown`), so the iPhone back-swipe returns to the menu.

## Colour — Power blue only

Calm blue was rejected ("office-doc colour").

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#eef3fb` | `#0a1020` |
| `--card` | `#ffffff` | `#121a2e` |
| `--ink` | `#0d1630` | `#e7ecf8` |
| `--muted` | `#56637f` | `#97a3bf` |
| `--accent` | `#1747c9` | `#5b8cff` |
| `--accent-soft` | `#dfe7fb` | `#18244a` |

Shared: `--bad #d1433a` (over target), `--good #2f9e6b` (fibre reached), `--water #2aa6d6`.

## Logo — open

力 was rejected. The goal is still one meaningful glyph, the way ก ไก่ is for Thai-Koala.
Each app now needs its own icon. Directions to try next (to sketch, not built):

- **Kcal:** a plate seen from above whose rim is a progress ring; a koala face on a plate; a
  single-stroke "K" in a circle.
- **Fitness:** a barbell whose plates are koala ears; a koala silhouette holding a bar overhead.

Until chosen, each app uses a plain placeholder icon (`icon.svg`: ring for Kcal, barbell for Fitness).

## Type & components

- `-apple-system` / SF Pro (native, no download); numbers `tabular-nums`. Title 32, eyebrow 12 caps, body 16.
- iOS grouped cards (white on tint, no border, soft shadow, 16 px corners), chips, thumbnail tiles,
  macro bars (red when over), bottom sheet, toast. Motion 150–200 ms, respects reduced motion.
