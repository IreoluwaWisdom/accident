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

## Stage 2 — Offline benchmark vertical slice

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

## Stage 3 — Controlled computer duel and solver

- [x] Add deterministic minimax probe selection and bounded strategy-tree
      generation in the platform-neutral solver package
- [x] Certify versioned 3-, 4- and 5-digit hard-path templates, including the
      PRD's four-digit trace and candidate-count sequences
- [x] Map each canonical trace to every numeric secret with a complete
      alphabet bijection; verify truthful clue equality, distinct probes and
      an exact bot solve at par
- [x] Add controlled setup, hidden secret entry, human and bot guess histories,
      actual round outcomes, persistence/resume and explicit benchmark fallback
- [x] Preserve schema-v1 active benchmarks during migration to schema v2
- [x] Test controlled win, par draw, bot win, plan resume and every numeric
      secret (36,000 total); report certification in `docs/SOLVER_REPORT.md`
- [x] Verify the Android bundle export after integrating the solver package
- [ ] Measure plan latency and run feedback/render checks on an Android device
- [ ] Run restart, back-navigation, airplane-mode and rapid-tap checks on an
      Android emulator or device

## Stage 4 — Authoritative friend-room API

- [x] Add shared room request/response contracts and environment validation
- [x] Add Supabase bearer-token verification, request IDs, standard API errors
      and per-route rate limits; health remains available without credentials
- [x] Add private PostgreSQL room tables, constraints, restricted API role and
      seven-day retention/expiry cleanup
- [x] Implement transactional create/join, secret locking, room fetch,
      simultaneous guess resolution, leave/resign and rematch
- [x] Keep opponent secrets and unresolved guesses private; clear secrets on
      cancellation, resignation and expiry
- [x] Add mocked Auth tests and PostgreSQL integration coverage for concurrent
      joins/secret locks/guesses, idempotency, privacy, wins, both draw paths,
      expiry and resignation
- [x] Verify API tests (4 passed; PostgreSQL integration test skipped because
      `TEST_DATABASE_URL` is not configured)
- [ ] Apply migration and run integration tests against a separate disposable
      PostgreSQL database
- [ ] Configure the Supabase staging project, restricted database login,
      private-schema exposure and scheduled cleanup
- [ ] Verify private-table denial through Supabase public credentials and
      complete a staging smoke test

## Stage 5 — Friend-match mobile client

- [x] Add Supabase anonymous sign-in on friend-mode actions only; persist auth
      sessions through Expo SecureStore
- [x] Add create/join lobby, room-code copy/share, secret locking, live match,
      resolved-round history, terminal results and rematch UI
- [x] Persist a resumable room reference and fetch the authoritative snapshot
      before enabling actions after navigation or restart
- [x] Persist uncertain mutations securely and retry with the same request ID;
      refresh expired access tokens without changing the request ID
- [x] Poll only while the room screen is focused and the app is foregrounded;
      use exponential backoff, abort on blur/background, and reject older
      snapshot versions
- [x] Test retry/idempotency behavior, token refresh, stale snapshots and room
      reference validation
- [x] Verify lint, formatting, TypeScript and workspace tests
- [ ] Configure mobile public environment values and enable Supabase anonymous
      sign-in in staging
- [ ] Validate the Stage 4 migration/API with a disposable PostgreSQL database
      and staging project
- [ ] Complete two-device, different-network match, simultaneous submission,
      reconnect, restart and response-privacy checks on physical Android
      devices

## Known limitations

The controlled strategy certifies the mapped hard path, not an optimal
worst-case blind solver. Stage 4 backend code and the migration are implemented,
but the migration, PostgreSQL integration suite and Supabase staging
configuration have not been verified. The Stage 5 client is implemented but
requires staging credentials and physical-device acceptance testing. Cipher
rules remain in the core for validation/testing but are not enabled in the app.
Device UI/airplane-mode testing remains pending. The Android application ID is
a development placeholder. EAS account/project setup and staging service
configuration require the project owner's environment.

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
