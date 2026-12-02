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

## Environment and deployment

Local configuration is documented in `.env.example`; it contains placeholders
only. Supabase service credentials and database connections belong on the
backend, never in the mobile bundle. The EAS preview profile targets an internal
APK. No EAS project or staging service is initialized by this scaffold.

## Stage 0 baseline

The Stage 0 foundation is intentionally small. Game rules, UI flows, persistence,
authentication, database migrations and room endpoints are implemented in later
stages from the product specification.
