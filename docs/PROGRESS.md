# Implementation progress

Last updated: 2026-12-02

## Stage 0 — Foundation

- [x] npm workspace and Expo Router mobile shell
- [x] Express API shell with import-safe app and health endpoint
- [x] Shared `game-core`, `solver` and `contracts` package boundaries
- [x] Strict TypeScript, ESLint, Prettier, npm lockfile and CI workflow
- [x] `.env.example`, README and architecture/rules/checklist documentation
- [x] EAS preview APK profile
- [x] Clean `npm ci`, lint, format, typecheck and API health test
- [x] Expo Doctor and Android bundle export with shared-package imports
- [ ] Run the hello screen on an Android emulator or device
- [ ] Initialize EAS project and configure a staging API
- [ ] Confirm Android application ID before distributing a build

## Stage 1 — Pure game engine

- [x] Add immutable, versioned numeric and mixed-symbol level rules
- [x] Implement validation, Dead/Injured scoring, Fisher-Yates generation and
      exhaustive code enumeration
- [x] Add clue-based candidate filtering, duplicate-guess rejection, round
      outcomes and legal solo/friend state transitions
- [x] Add fixed-code benchmark par outcomes without opponent turns
- [x] Test level permutation counts and known numeric/mixed scoring fixtures
- [x] Exhaustively verify scoring symmetry, clue bounds and solved-state
      detection across all 720 × 720 three-digit secret/guess pairs
- [x] Keep game-core platform-neutral; no presentation or secret-serialization
      functions have been added
- [x] Implement the offline numeric benchmark loop for Rookie, Challenger and
      Expert, with no fabricated opponent guesses
- [x] Add an interactive tutorial, progression locks, accessible keypad,
      scrollable clue history, scratchpad, results, sharing and local stats
- [x] Persist a schema-versioned local profile and resumable match; validate
      saved data and require explicit recovery for corrupt/unsupported saves
- [x] Count completed results idempotently by match ID and preserve tutorial
      progress/unlocks when resetting statistics
- [x] Test win/draw/loss, resume, duplicate submissions, idempotency, unlocks,
      abandonment, scratchpad and recovery behavior
- [x] Verify lint, formatting, type checks, tests and Android bundle export
- [ ] Run airplane-mode, restart, back-navigation and rapid-tap checks on an
      Android emulator or device

## Known limitations

The controlled solver, authentication, database schema, multiplayer and
production deployment are not implemented yet. Numeric solo is explicitly
labelled as the offline benchmark fallback; no controlled paths are certified.
Cipher rules remain in the core for validation/testing but are not enabled in
the app. Android bundle export succeeded, but no emulator or device is available
for UI/airplane-mode testing. The Android application ID is a development
placeholder. EAS account/project setup and staging service configuration require
the project owner's environment.

`npm audit` reports three moderate advisories through
`expo -> @expo/fingerprint -> minimatch@10.2.6`. The suggested forced audit fix
downgrades Expo to SDK 52, so it was not applied; re-evaluate when Expo updates
the transitive dependency.

## Toolchain baseline

- Node.js 24.11.0
- npm 11.6.1
- Expo SDK 58.1.0
- React Native 0.88.1
- TypeScript 6.0.3
- Resolved package versions are pinned by the root `package-lock.json`.
