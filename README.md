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
The API health endpoint runs without Supabase or database credentials.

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
- `supabase/migrations`: database migrations (planned for the multiplayer stage)
- `docs`: product specification, rules, architecture and implementation status

## Current gameplay

The mobile app includes an offline tutorial and a resumable fixed-code
benchmark for the Rookie, Challenger and Expert numeric levels. It reports
truthful Dead/Injured clues, supports a custom keypad and scratchpad, and stores
local stats/progression on-device. This is explicitly a benchmark, not a
computer opponent; it shows no fabricated opponent guesses. Cipher, certified
controlled-deduction play and online friend rooms are not enabled.

Run `npm test` for the game-core, API and local-persistence suites. The Android
bundle exports successfully, but emulator/device, airplane-mode and back
navigation checks remain pending.
