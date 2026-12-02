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

The mobile app currently ships only the explicitly labelled offline benchmark
fallback for numeric levels. Its AsyncStorage adapter validates a versioned
profile, persists the fixed secret and guess history for resume, and records
terminal stats in the same saved state using match IDs for idempotency. Corrupt
or unsupported saves are not silently replaced; recovery requires an explicit
user action. The benchmark screen does not display opponent guesses.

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

The controlled-deduction solver, authentication, database schema, authoritative
friend-room endpoints and online mobile flows remain future stages from the
product specification. The offline benchmark UI has not yet been exercised on an
Android emulator or device.
