# Architecture

## Workspace

This repository is an npm-workspace monorepo:

- `apps/mobile`: Expo Router and React Native application
- `apps/api`: Express API entry point and server process
- `packages/game-core`: platform-neutral rules and game state
- `packages/solver`: offline strategy generation and controlled-path planning
- `packages/contracts`: API schemas, DTOs and shared error codes
- `supabase/migrations`: private friend-room schema and retention migrations

Shared packages are imported through workspace package exports. `game-core`
must remain independent of React Native, DOM, Node-only APIs and networking.
The API does not import the mobile app; mobile network, auth and persistence
adapters belong in the mobile app.

## Runtime boundaries

The API constructs an import-safe Express app in `apps/api/src/app.ts`; only
`server.ts` opens a listening socket. `/health` remains available without
credentials. Friend-room inputs are validated at the route boundary, lifecycle
invariants are enforced in the service, SQL is isolated in parameterized
transactions, and public responses use allowlist presenters.

Solo state and non-sensitive progression are local. Online friend-match state,
secrets, turn resolution and expiry are authoritative on the backend. The mobile
client must never access private database tables directly or determine online
clues/outcomes.

The Stage 4 API verifies Supabase access tokens with the project's
`SUPABASE_PUBLISHABLE_KEY`, then connects to PostgreSQL using the restricted
`accident_api_login` role. The `game_private` schema must not be exposed through
the Supabase Data API or Realtime. Room row locks serialize joins, secret locks
and guesses; idempotency fingerprints use a server-only HMAC key. The API hides
opponent secrets and unresolved guesses, clears secrets on terminal
cancellation/resignation/expiry, and retains terminal records for seven days.
The migration and PostgreSQL integration suite still require validation in a
disposable database and the owner's staging project.

The Stage 5 mobile client signs in anonymously only when the friend flow is
used and persists Supabase sessions and uncertain room mutations with Expo
SecureStore. API snapshots are runtime-validated; only resolved guesses are
rendered. A room pointer is stored locally for resume, but the client always
fetches current server state before enabling actions. Polling is limited to the
focused, foreground room screen, backs off after failures, aborts on navigation
or backgrounding, and ignores older snapshot versions.

The mobile app ships offline controlled computer duels for the certified
numeric levels, with an explicitly labelled fixed-code benchmark fallback.
The solver creates a versioned minimax hard-path template and maps it to the
human's locked secret using a complete alphabet bijection. Runtime clues are
calculated by `game-core`; the bot follows the saved plan and does not adapt to
the human's guesses. Future bot probes are not displayed during play. The
AsyncStorage adapter validates schema-versioned match data, preserves active
benchmark saves during migration, and records competitive results idempotently
by match ID. Corrupt or unsupported saves are not silently replaced; recovery
requires explicit user action.

## Environment and deployment

Local configuration is documented in `.env.example`. The backend needs
`SUPABASE_URL`, the new `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`),
`DATABASE_URL` for the restricted database login, and a stable
`IDEMPOTENCY_HMAC_SECRET` of at least 32 characters. It does not need a Supabase
secret/service-role API key. Keep all four values server-side and out of mobile
configuration. The mobile app uses `EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; these
are public bundle values and contain no secret key. Enable anonymous sign-in in
Supabase Auth. Use a separate disposable `TEST_DATABASE_URL` for integration
tests. The EAS preview profile targets an internal APK; staging is not yet
initialized.

## Game core

`packages/game-core` owns versioned level rules, validation, Dead/Injured
scoring, injected-random code generation, candidate enumeration/filtering,
round outcomes and legal state transitions. It is platform-neutral and has no
storage, network or UI side effects. The solver uses these rules rather than
reimplementing scoring.

## Remaining implementation

The solver certification and its scope are recorded in
`docs/SOLVER_REPORT.md`; it certifies the mapped controlled paths, not optimal
worst-case blind-solver performance. The Stage 4 API and migration are implemented, but database-backed integration
tests, staging setup, and public-credential private-table denial checks remain
unverified. The friend client also still needs staging and two-device
acceptance testing. The controlled-duel UI has not yet been exercised on an
Android emulator or device.
