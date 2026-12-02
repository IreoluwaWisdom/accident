# Implementation checklist

## Foundation and release smoke

- [x] Initialize an npm-workspace monorepo.
- [x] Add Expo Router mobile and Express API shells.
- [x] Add shared game-core, solver and contracts package boundaries.
- [x] Configure strict TypeScript, ESLint, Prettier, scripts and CI.
- [x] Add `.env.example`, README, rules, architecture and progress documents.
- [x] Configure an EAS internal APK preview profile.
- [x] Verify `npm ci`, lint, format, typecheck and tests from a clean install.
- [x] Run Expo Doctor and bundle shared-package imports for Android.
- [ ] Run the hello screen on an Android emulator or device.
- [ ] Initialize EAS and a staging project; keep production unconfigured.
- [ ] Replace the provisional Android application ID after ownership review.
- [ ] Re-evaluate the documented moderate Expo fingerprint dependency advisory.

## Stage 1 — pure game engine

- [x] Add versioned numeric and mixed-symbol level rules.
- [x] Implement code validation, generation, feedback and candidate enumeration.
- [x] Implement clue filtering, repeat-guess rejection and typed domain errors.
- [x] Implement solo/friend round outcomes and legal state transitions.
- [x] Cover known fixtures, invalid/impossible inputs and mixed-symbol clues.
- [x] Exhaustively verify all 720 × 720 three-digit secret/guess pairs.
- [x] Keep the core platform-neutral and free of presentation/serialization APIs.

## Stage 2 — offline benchmark vertical slice

- [x] Add versioned local persistence with resume and explicit corrupt-save
      recovery.
- [x] Implement the interactive tutorial and numeric-level progression.
- [x] Implement fixed-secret benchmark play, custom keypad, guess history and
      scratchpad without fabricated opponent turns.
- [x] Add win/draw/loss/abandoned results, rematch, native sharing and local
      statistics.
- [x] Count match results once by ID; preserve tutorial and unlocks when stats
      are reset.
- [x] Test benchmark outcomes, restart/resume, duplicate submissions,
      idempotency, unlocks and recovery.
- [ ] Complete airplane-mode, restart, back-navigation and rapid-tap checks on
      an Android emulator or device.

## Subsequent stages

- [x] Stage 3: certify and enable controlled duels for numeric levels only;
      preserve the labelled benchmark fallback for unsupported strategies.
- [x] Test minimax hard paths, bijective mapping for all 36,000 numeric
      secrets, truthful bot clues, early human win, par draw, bot win and
      persisted-plan resume.
- [x] Export the Android bundle after integrating the mobile solver.
- [ ] Measure plan latency and feedback/render performance on an Android
      device; complete restart, airplane-mode, navigation and rapid-tap checks.
- [x] Stage 4: implement authoritative backend friend rooms, authentication,
      transactional lifecycle endpoints, privacy-safe snapshots and retention.
- [x] Add PostgreSQL integration coverage for lifecycle, idempotency, privacy,
      concurrent join/secret/guess submissions, win, same-round and cap draws,
      expiry and resignation.
- [ ] Apply the migration and run the integration suite against a separate
      disposable PostgreSQL database.
- [ ] Configure Supabase staging, verify private-schema exposure and public-key
      access denial, and run a staging smoke test.
- [x] Stage 5: connect the mobile client with lazy anonymous auth, SecureStore
      sessions, lobby/game/results screens, request retry and reconnect polling.
- [x] Test same-request retries, token refresh, stale snapshot rejection and
      active-room persistence validation.
- [ ] Configure the public mobile environment and enable anonymous auth; run
      two-device, restart, network-loss and privacy acceptance checks.
- [ ] Stage 6: polish P0, then consider optional features.
- [ ] Stage 7: release-candidate QA and submission package.
