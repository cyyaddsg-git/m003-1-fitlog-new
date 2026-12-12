# Project Guidelines

Every agent working in M003-1 FitLog must read this file before doing anything else.

## Access During Development

- The project owner grants agents full access needed for project development inside this project directory.
- Do not pause to ask for routine project-local file, test, dev-server, localhost, Git, or Vercel access unless the runtime permission system explicitly requires approval.
- Still protect secrets: never print `.env.local`, Gemini keys, Firebase credentials, user data, BYOK values, or auth tokens.

## Local Testing

- Assigned local review URL: `http://localhost:8000/`.
- Click `open-localhost-safari.command` in this folder to open the assigned URL in Safari after the dev server is running.
- Start local review with `npm run local`; the script is pinned to port `8000`.
- Do not give `127.0.0.1` URLs to the user for sign-in testing. Firebase Auth treats `localhost` and `127.0.0.1` as different authorized domains, and using the IP address has repeatedly caused avoidable "domain is not authorized" failures.
- Before presenting local review, verify the localhost URL returns HTTP 200.
- For changes touching browser audio, auth, sync, release UI, or Vercel functions, verify locally before pushing live.

## Release Changelog

- For every version pushed live, append an entry to `CHANGELOG.md` in this active dev folder.
- Every live commit must increment the patch version `z` in `x.y.z` and include that version in the commit message. Keep `x.y` unchanged unless YY explicitly instructs a milestone version change.
- Keep entries simple:
  - `version: <version>`
  - `agent: <push to live agent name>`
  - `change: <summary>`

## Stability Freeze (from v2.5.83, 12 Dec 2026)

- No new features until YY says the app is stable. Only bug fixes, each one small and retested.
- Why: on 12 Dec several releases in one day broke working parts (a new function name replaced an existing one and stopped food picking; picked foods were counted twice by the AI). Each bug came from adding features faster than they were checked.

## Before Every Release (kcal app)

1. `node --check app-kcal/app.js app-kcal/gemini-prompt.js`.
2. `node tests/kcal/run.js` must print `ALL PASS` (static checks + tap-everything smoke test + key flows; see tests/kcal/README.md). Add a flow test for every bug you fix.
3. After pushing to `main`, `cmp` the released files against the branch.
4. Tell YY plainly what was tested, and what could not be tested here (real Gemini answers, real Firestore rules, iOS Safari keyboard / camera / clipboard).

## Known Traps In This Codebase

- `app-kcal/app.js` is one ~2,900-line IIFE: every function shares one scope. A new `function foo()` silently replaces an older `foo` (2.5.78 `setMode`). Prefix new names by module (`rec…`, `mc…`) and run the duplicate-name check in tests/kcal/run.js.
- `app-kcal/app.css` is global: short class names already exist (`.ring`, `.mini`, `.add`, `.hero`, `.chips`, `.fem`…). Grep before adding a class; prefix new ones.
- Default library rows are referenced as `host-<row index>` (saved recipes keep them). Append new rows to the end of `lib/food_library.csv`; never insert or reorder. Rebuild with `python3 lib/build_libraries.py`.
- Foods picked as chips (the basket) are not in the typed text. Anything sent to the AI must include them as ALREADY_COUNTED, or the AI counts them again from the photo.
- One-off changes to a person's own data (seeds, migrations) are hard to undo. Do them only when YY asks, never delete their data, and keep them idempotent (remember what ran in the profile).

## What An Agent Cannot Verify Here (say so, don't guess)

- Real Gemini output (tests use a fake answer), real Firestore security rules, Google sign-in, iOS Safari behaviour (keyboard, Enter key, clipboard paste prompt, camera), and the live Vercel site (not reachable from the cloud sandbox).
- A feature that depends mainly on these is high risk: propose it with that risk stated, build it only when YY agrees, and ship it in the smallest step that can be checked.
- If a request needs something this setup cannot support or check (payments, multi-user sharing, server-side jobs, changing Firestore rules), say it is not supported rather than building a partial version.
