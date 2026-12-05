# Accident

**Think twice. Guess right.**

Accident is an Android-first competitive deduction game inspired by the classic Dead and Injured (Bulls and Cows) game.

Players compete to uncover secret codes through logical reasoning, strategic guesses and automatically calculated feedback. Play against a mathematically designed computer opponent entirely offline, or challenge a friend to a fair online match.

Built for the **Mavuly Hackathon 2026 — Game Track**.

## Screenshots

### Solo play

<p align="center">
  <img src="docs/screenshots/home.png" alt="Accident home screen" width="220" />
  <img src="docs/screenshots/difficulty.png" alt="Three difficulty levels" width="220" />
  <img src="docs/screenshots/choose-secret.png" alt="Choose a secret code" width="220" />
</p>

<p align="center">
  <img src="docs/screenshots/solo-duel.png" alt="Offline computer duel with Dead and Injured clues" width="220" />
  <img src="docs/screenshots/solo-result.png" alt="Solo duel ending in a draw" width="220" />
</p>

### Online multiplayer

<p align="center">
  <img src="docs/screenshots/friend-room.png" alt="Create or join a private friend room" width="220" />
  <img src="docs/screenshots/friend-duel.png" alt="Live multiplayer deduction match" width="220" />
</p>

<p align="center">
  <img src="docs/screenshots/friend-win.png" alt="Host wins the fourth-round friend match" width="220" />
  <img src="docs/screenshots/friend-loss.png" alt="Corresponding result on the second Android device" width="220" />
</p>

## Features

- **Offline gameplay:** Play against the computer without an internet connection.
- **Controlled deduction:** The computer follows a mathematically validated guessing path, giving human players the opportunity to win through reasoning or luck.
- **Progressive difficulty:** Challenge yourself with three, four and five-digit secret codes.
- **Online multiplayer:** Create private rooms and challenge friends using invitation codes.
- **Fair competition:** Both players' secrets are locked before gameplay, with automatically calculated feedback and server-authoritative results.
- **Interactive tutorial:** Learn the rules through guided practice.
- **Resumable matches:** Continue interrupted games without losing progress.
- **Reconnection support:** Recover online matches following temporary connectivity interruptions.
- **Mobile-first experience:** Designed for intuitive navigation, accessible controls and focused gameplay.

## Download

The Android release was built using Expo Application Services (EAS) and tested on physical Android devices.

**[Download Accident for Android](https://api.mavuly.com/api/v1/hackathon/launch/IRE7641?target=https%3A%2F%2Fexpo.dev%2Faccounts%2Fireoluwawisdom%2Fprojects%2Faccident%2Fbuilds%2Fb29375cb-10cf-487e-86ae-e47c55a1d900)**

If the tracked download link is unavailable, use the [direct EAS build page](https://expo.dev/accounts/ireoluwawisdom/projects/accident/builds/b29375cb-10cf-487e-86ae-e47c55a1d900).

The hackathon release is distributed directly through EAS. Google Play Store publication is planned for a future release.

## How to Play

Each player selects a secret code containing distinct digits. Players attempt to discover their opponent's code using feedback from each guess.

- **Dead:** A correct digit in the correct position.
- **Injured:** A correct digit in the wrong position.

For example:

| Secret | Guess | Feedback |
|---|---|---|
| 1964 | 2604 | 1 Dead, 1 Injured |

Use the accumulated clues to eliminate possibilities and uncover the secret before your opponent.

### Difficulty Levels

| Level | Code length | Computer finishing target |
|---|---:|---:|
| Rookie | 3 digits | 6 rounds |
| Challenger | 4 digits | 7 rounds |
| Expert | 5 digits | 7 rounds |

Computer finishing targets are subject to strategy certification. Where a certified strategy is unavailable, Accident provides an explicitly labelled fixed-code benchmark challenge.

Mixed alphanumeric difficulty is reserved for a future release.

### Computer Opponent

Accident introduces a controlled-deduction mechanism designed to prevent the computer from winning prematurely through luck.

At the beginning of a match, the computer's planning engine maps a certified, deliberately long deduction path onto the player's locked secret using bijective symbol relabelling.

The computer submits genuine guesses while progressively narrowing the possible answers. Every clue is independently calculated by the shared game engine.

The player can win before the computer reaches its designated finishing round.

Neither secret changes during gameplay, and no feedback or match result is fabricated.

### Multiplayer

Players create or join private rooms, independently choose their secrets and compete under equal-round rules.

The backend acts as the trusted referee by:

- Privately storing and locking both secrets.
- Validating submitted guesses.
- Automatically calculating Dead and Injured feedback.
- Resolving rounds after both players have submitted their guesses.
- Determining the winner or draw.
- Preventing duplicate accepted submissions.
- Supporting reconnection and safe retries.

No player can modify their locked secret or provide dishonest feedback.

## Technology Stack

| Component | Technology |
|---|---|
| Mobile application | React Native, Expo, Expo Router |
| Programming language | TypeScript |
| Backend | Node.js, Express |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Anonymous Auth |
| Game engine | Platform-neutral TypeScript |
| Computer opponent | Minimax strategy generation and controlled deduction |
| Android builds | Expo Application Services |
| Package management | npm workspaces |

## Project Architecture

The project uses a modular monorepo architecture with shared game rules and API contracts.

```text
accident/
├── apps/
│   ├── mobile/
│   └── api/
├── packages/
│   ├── game-core/
│   ├── solver/
│   └── contracts/
├── supabase/
│   └── migrations/
├── docs/
└── package.json
```

- `apps/mobile`: Android-first React Native application.
- `apps/api`: Server-authoritative multiplayer API.
- `packages/game-core`: Shared rules, scoring, validation and game-state logic.
- `packages/solver`: Strategy generation, controlled deduction and certification.
- `packages/contracts`: Shared API contracts and response types.
- `supabase/migrations`: Private friend-room database schema and setup instructions.
- `docs`: Product requirements, architecture, development plans and validation reports.

The mobile application and backend share a common rules engine to maintain consistent gameplay behaviour.

## Development Requirements

- Node.js 24 (see `.nvmrc`)
- npm 11
- Expo Go, an Android emulator or a physical Android device
- Supabase project for online multiplayer development

## Getting Started

Clone the repository and install dependencies:

```sh
npm ci
```

Copy `.env.example` to `.env` when local environment configuration is required.

The API health endpoint can run without Supabase or database credentials.

Online friend rooms require a configured Supabase project, restricted database credentials and the server-side environment variables documented in the [database migration guide](supabase/migrations/README.md).

The mobile multiplayer flow requires:

```env
EXPO_PUBLIC_API_URL=
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Anonymous sign-in must also be enabled in Supabase Auth.

Database credentials, privileged keys and server-only secrets must never be included in mobile environment variables or committed to the repository.

### Run the Mobile Application

```sh
npm run dev:mobile
```

Open the application using Expo Go or a compatible development build.

### Run the Backend API

```sh
npm run dev:api
```

The API listens on `http://localhost:3000` by default.

Health endpoint:

```http
GET /health
```

For physical-device testing against a locally running API, configure the mobile API URL using your computer's accessible LAN IP address rather than `localhost`.

## Android Build

The Android build profiles are configured in [`apps/mobile/eas.json`](apps/mobile/eas.json).

The project supports internal APK distribution and production Android App Bundles through Expo EAS.

The latest release build is available on the [EAS build page](https://expo.dev/accounts/ireoluwawisdom/projects/accident/builds/b29375cb-10cf-487e-86ae-e47c55a1d900).

Before publishing subsequent releases to Google Play, review the application identifier, signing configuration and production environment.

## Testing and Code Quality

Run the following commands from the repository root:

```sh
npm run lint
npm run format:check
npm run typecheck
npm test
```

The project includes automated validation covering:

- Game rules and feedback calculation.
- Secret-code validation.
- Solver certification.
- Controlled-deduction strategies.
- API behaviour.
- Local persistence.
- Multiplayer request handling.

Solver certification methodology and measurements are documented in [`docs/SOLVER_REPORT.md`](docs/SOLVER_REPORT.md).

### Hackathon Release Validation

| Feature | Status |
|---|---|
| Android release build | Completed |
| Physical Android testing | Verified |
| Offline gameplay | Verified |
| Computer opponent | Implemented |
| Online friend matches | Verified |
| Android distribution through EAS | Available |
| Google Play Store publication | Planned |
| Mixed alphanumeric difficulty | Planned |

## Design Philosophy

Accident is designed around a simple principle:

**The challenge should be solving the code, not navigating the interface.**

The experience prioritises:

- Clear visual hierarchy.
- Minimal cognitive overload.
- Tactile number-entry interactions.
- Understandable feedback.
- Focused gameplay.
- Accessible controls.
- Lightweight mobile performance.
- Low dependence on internet connectivity.

## Monetisation Strategy

Accident adopts a free-to-play business model focused on accessibility, retention and fair competition.

Planned revenue streams include:

- **Rewarded advertisements:** Optional advertisements in exchange for cosmetic rewards.
- **Between-match advertisements:** Carefully placed advertisements that do not interrupt active gameplay.
- **Accident Plus:** A proposed one-time premium upgrade providing an ad-free experience and exclusive customisation options.
- **Cosmetic purchases:** Premium themes, number tiles, sound effects and victory animations.
- **Sponsored challenges:** Branded competitions and puzzle challenges as the player base grows.
- **Educational partnerships:** Logic and deduction competitions for schools and learning communities.

All core gameplay and multiplayer functionality will remain accessible without payment. Players will never be able to purchase a competitive advantage.

Monetisation integrations are planned for subsequent releases and are not active in the hackathon build.

## Future Roadmap

- Google Play Store publication.
- Alphanumeric difficulty levels.
- Daily challenges and streaks.
- Additional cosmetic themes.
- Premium upgrades and optional advertising.
- Competitive leaderboards and public matchmaking.
- Sponsored competitions.

## Documentation

The complete product requirements and engineering implementation plan are available in:

- [Product Requirements and Engineering Plan](docs/accident-prd-and-engineering-plan-v1.1.md)
- [Solver Certification Report](docs/SOLVER_REPORT.md)
- [Database Migration and Setup Guide](supabase/migrations/README.md)

Additional architecture, gameplay and implementation documentation can be found in the `docs` directory.

---

**Accident — Think twice. Guess right.**

Built for Mavuly Hackathon 2026.
