# Accident: sign-off and handoff context

Last updated: 2026-12-03. Read this first, then `docs/accident-prd-and-engineering-plan-v1.1.md`, `docs/UI_UX_REDESIGN.md` and `Accident_UI_UX_Design_Brief.md`.

## What this is

Android-first deduction game ("accident."): crack a hidden code of distinct digits using Dead (right digit, right place) and Injured (right digit, wrong place) counts. Solo vs a controlled-deduction computer, or a private two-player friend room. npm workspace: `apps/mobile` (Expo / Expo Go), `apps/api` (Express + Postgres), `packages/{contracts,game-core,solver}`.

## Hard rules (do not break)

- Server authority in friend mode. Opponent clues and secrets are revealed only when the server marks a round resolved or the match ended. Secrets are never revealed on resign, cancel or expiry.
- Solo: both secrets fixed, bot makes a real guess every round on the certified controlled path and first solves on its target round (`soloPar`). No fake clues, no artificial delays.
- Never colour individual guessed digits as correct or misplaced in normal play (only the tutorial's worked example does).
- Keep retry persistence, idempotency request IDs, stale-snapshot rejection and polling/backoff in `features/friends`.
- No secrets in the mobile app: only the three `EXPO_PUBLIC_*` values. Never print or commit `.env` values. No production deploy without the owner's approval.

## State (all committed on `main`)

- Stages 0-5 done (engine, solver, local store, friend rooms, API, migration).
- UI/UX redesign done for every screen: Home, tutorial (interactive practice), difficulty, secret setup, solo arena, results, records, friend entry/lobby/secret/arena/result. Shared kit in `apps/mobile/src/components/ui.tsx`, tokens in `src/theme.ts`, motion and haptics in `src/lib/motion.tsx` (reduced-motion aware, deliberately gentle). Native alerts replaced by `ConfirmSheet`. Details: `docs/UI_UX_REDESIGN.md`.
- API perf: verified-token cache (60s), DB keep-alive and startup warm-up.
- Branding: package id `tech.soliventa.accident` (Android and iOS bundle id); icon, adaptive icon and splash in `apps/mobile/assets` (background `#1C261E`).
- Render: `render.yaml` and `docs/DEPLOY_RENDER.md`. A clean, trimmed `npm ci` plus start was verified locally. Nothing is deployed.
- Gates last run green: `npm run lint`, `npm run typecheck`, `npm test` (API 6 pass / 1 skipped, mobile 17, game-core 12, solver 6), Android `expo export`.

## Verified against real staging (Supabase eu-central)

- Anonymous sign-in works, API creates a room (201), DB login `accident_api_login` is non-superuser and reads `game_private`.
- Phone to API over LAN works after the env fixes below.

## Local run notes

- Mobile env lives in `apps/mobile/.env` (git-ignored; only `EXPO_PUBLIC_*`). Start from `apps/mobile` with `npx expo start -c` after any env change (values are baked into the bundle and cached). Starting Expo from the repo root fails (`AppEntry` / `../../App`).
- `EXPO_PUBLIC_API_URL` must be the PC's LAN IP (`http://<ip>:3000`), not localhost, and changes if the Wi-Fi changes. Allow ports 3000 and 8081 in Windows Firewall.
- API: `npm run dev:api` reads the root `.env` (server secrets: `DATABASE_URL`, `IDEMPOTENCY_HMAC_SECRET`, `SUPABASE_*`).
- Shell tip on this machine: long inline heredocs have failed; write scripts to a file and run them.

## Still to do (nothing blocks the code, these need the owner or a device)

1. **Two-phone friend acceptance:** create/join, both lock, one guesses (other sees no clue), both guess, airplane mode mid-round, draw in equal round, resign/cancel/expiry, rematch. Only a single-user API create has been exercised.
2. Run the PostgreSQL integration test: set `TEST_DATABASE_URL` to a throwaway DB (it deletes rows). It is currently skipped.
3. Deploy the API on Render (frankfurt, paid plan recommended) with production Supabase, a new HMAC secret and HTTPS. Then set EAS env vars and build (`eas build --profile production`). Android release builds block plain `http`.
4. Schedule `game_private.purge_old_rooms()` hourly (Supabase Cron).
5. Device checks: smallest phone (320/360dp), large system font, TalkBack, offline solo, airplane-mode friend reconnect.
6. Cipher (mixed 0-9A-F) level: engine supports it but it is not reachable from the menu, and its keypad layout is untested. Keep hidden until tested.
7. Release basics: privacy policy (anonymous accounts, on-device storage), Play data-safety form, crash reporting (e.g. Sentry), `npx expo install --check` (3 packages slightly out of date), review `eas.json`.
8. Cleanup: staging has a few anonymous test users and rooms created during testing.

## Known design decisions to preserve

- Back arrow in arenas goes Home and keeps the match resumable; the header ✕ asks for confirmation and abandons/resigns.
- Friend room: "Guess sent" waiting card replaces the dock after submitting; reconnect banner appears only after two failed polls.
- App is locked to the light theme (`userInterfaceStyle: light`) until dark semantic tokens exist.
- Friend-room Random secret uses `Math.random` over the alphabet (solo uses the store's generator).
