# Architecture

## Workspace

This repository is an npm-workspace monorepo:

- `apps/mobile`: Expo Router and React Native application
- `apps/api`: Express API entry point and server process
- `packages/game-core`: platform-neutral rules and game state
- `packages/solver`: offline strategy generation and controlled-path planning
- `packages/contracts`: API schemas, DTOs and shared error codes
- `supabase/migrations`: planned database migrations

Shared packages are imported through workspace package exports. `game-core`
must remain independent of React Native, DOM, Node-only APIs and networking.
The API does not import the mobile app; mobile network, auth and persistence
adapters belong in the mobile app.

## Runtime boundaries

The current API shell constructs an import-safe Express app in
`apps/api/src/app.ts`; only `server.ts` opens a listening socket. `/health` is
the initial deployment smoke endpoint. API inputs will be validated at the
route boundary, domain invariants enforced in services, SQL isolated in
parameterized repositories, and public responses built by allowlist presenters.

Solo state and non-sensitive progression are local. Online friend-match state,
secrets, turn resolution and expiry are authoritative on the backend. The mobile
client must never access private database tables directly or determine online
clues/outcomes.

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

Local configuration is documented in `.env.example`; it contains placeholders
only. Supabase service credentials and database connections belong on the
backend, never in the mobile bundle. The EAS preview profile targets an internal
APK. No EAS project or staging service is initialized by this scaffold.

## Game core

`packages/game-core` owns versioned level rules, validation, Dead/Injured
scoring, injected-random code generation, candidate enumeration/filtering,
round outcomes and legal state transitions. It is platform-neutral and has no
storage, network or UI side effects. The solver uses these rules rather than
reimplementing scoring.

## Remaining implementation

The solver certification and its scope are recorded in
`docs/SOLVER_REPORT.md`; it certifies the mapped controlled paths, not optimal
worst-case blind-solver performance. Authentication, database schema,
authoritative friend-room endpoints and online mobile flows remain future
stages from the product specification. The controlled-duel UI has not yet been
exercised on an Android emulator or device.
