# Accident

Accident is an Android-first deduction game based on Dead and Injured (Bulls and
Cows). The product requirements and engineering plan live in
[`docs/accident-prd-and-engineering-plan-v1.1.md`](docs/accident-prd-and-engineering-plan-v1.1.md).

## Requirements

- Node.js 24 (see `.nvmrc`)
- npm 11
- Android Studio/emulator or an Android device for native testing

## Setup

```sh
npm ci
```

Copy `.env.example` to `.env` only when local environment values are needed.
The API health endpoint runs without Supabase or database credentials. Friend
rooms require the Supabase staging project, the restricted database login and
the server-only variables documented in
[`supabase/migrations/README.md`](supabase/migrations/README.md).
The mobile friend flow additionally needs the `EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` values
shown in `.env.example`, plus anonymous sign-in enabled in Supabase Auth.

## Development

```sh
npm run dev:mobile
npm run dev:api
```

The mobile app starts in Expo Go or a development build. The API listens on
`http://localhost:3000` by default; `GET /health` is its initial smoke endpoint.

## Quality checks

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
```

## Android preview

`apps/mobile/eas.json` contains an internal APK preview profile. An EAS account,
an initialized EAS project, a staging API and a reviewed Android application ID
are still required before producing a distributable build. The current Android
ID is a development placeholder and must be checked/replaced before release.

## Workspace

- `apps/mobile`: Expo Router / React Native application
- `apps/api`: Express API shell
- `packages/game-core`: platform-neutral, tested rules engine
- `packages/solver`: solver boundary for offline strategy generation
- `packages/contracts`: shared API contracts
- `supabase/migrations`: private friend-room database migration and setup guide
- `docs`: product specification, rules, architecture and implementation status

## Current gameplay

The mobile app includes an offline tutorial and resumable controlled computer
duels for the Rookie, Challenger and Expert numeric levels. Each enabled level
uses a certified minimax hard path mapped bijectively to the human's locked
secret; both sides receive clues scored by the shared game core. If a level has
no supported certified path, setup offers the clearly labelled fixed-code
benchmark fallback. Plans and progress are stored on-device. The friend-room
client now includes anonymous sign-in, create/join, reconnect and server-driven
match screens. It requires staging configuration and has not yet passed
two-device physical testing; Cipher remains unavailable in the app.

Run `npm test` for the game-core, solver certification, API and local
persistence suites. The solver's certification scope and measurements are
recorded in [`docs/SOLVER_REPORT.md`](docs/SOLVER_REPORT.md). Android
emulator/device, airplane-mode and back-navigation checks remain pending.
