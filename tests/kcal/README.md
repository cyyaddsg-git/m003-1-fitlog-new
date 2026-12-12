# kcal app tests

`node tests/kcal/run.js` — run before every release (needs Playwright; `--quick` skips the slow tap-everything test).

- `static.js` — syntax, duplicate function names in app.js (one shared scope), element ids, matching version numbers.
- `flows.js` — key flows with checks (logging, AI request contents, recipes, Smart suggestion at several times / goals, restaurants, day navigation). Add a flow for every bug you fix.
- `monkey.js` — taps every control on Home and in whatever opens; fails on any page or console error.
- `harness.js` + `stub-firebase.js` — local server, fake Firebase with seeded data, fake Gemini (records each request in `pg.ai`).

Not covered (cannot be run here): real Gemini answers, Firestore rules, Google sign-in, iOS Safari keyboard / camera / clipboard.
