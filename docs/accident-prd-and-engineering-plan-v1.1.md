# Accident
## Product requirements, MVP scope and engineering execution specification

**Version:** 1.1 · **Date:** 2 December 2026 · **Target:** Mavuly Hackathon, Game Track  
**Submission deadline:** 6 December 2026, 11:59 PM WAT  
**Status:** Proposed implementation specification; no application has been built or tested by this document's author.

---

## 1. Product definition

**Name:** Accident  
**Tagline:** Guess the code. Outsmart your opponent.  
**Genre:** Competitive deduction / number puzzle  
**Platform:** Android-first mobile application; iOS-compatible architecture, no iOS release required for this hackathon.

Accident digitises the classic Dead and Injured (Bulls and Cows) game. Each participant has a secret code containing distinct symbols. Players try to discover their opponent's code using feedback that tells them how many symbols are exactly positioned and how many belong to the code but are misplaced. The system calculates the clues, tracks attempts and decides the outcome.

The game's distinguishing design is a controlled-deduction computer: it intentionally follows a longest-path mathematical strategy and submits its first correct guess on the designated round, while the human may win early through luck. A friend mode makes the experience social, and progressively longer codes provide increasing challenge. The basic game uses no external AI, blockchain, cryptocurrency or paid inference.

### 1.1 Audience and goals

- Casual mobile gamers and Mavuly's Nigerian mobile-first audience, especially students and young adults.
- Friends who want a short, competitive game they can share without a lengthy account setup.
- Puzzle enthusiasts who appreciate reasoning, personal bests and increasing difficulty.
- People on limited mobile data or unreliable networks: solo play must work offline after installation.

Product goals: understand the game within a minute; start solo play in two taps from Home; finish a match without unnecessary navigation; invite a friend with a room code; make every result understandable; make a rematch effortless.

### 1.2 Product principles

1. Honest feedback and fixed secrets are inviolable in the normal game.
2. Humans may get lucky. The computer uses the human secret only to plan a deliberately long, clue-consistent deduction path; it never submits the correct answer early. Both secrets and every clue remain genuine.
3. Multiplayer is an equal-rules contest between two people, not a handicapped match.
4. Gameplay and retention take precedence over complex infrastructure, visual excess and unimplemented feature claims.
5. Offline solo, no forced sign-in, no payment requirement, no ads during active matches.
6. Use the traditional Dead/Injured terms, with neutral accessible explanations (exact/misplaced). Avoid graphic injury imagery; the visual metaphor is deduction, not violence.

## 2. MVP scope and priorities

| Requirement | Priority | Scope |
|---|---|---|
| Interactive tutorial / how to play | P0 | Worked example, one practice guess and skip option |
| Offline solo versus computer | P0 | Fixed secrets, controlled deduction path, automatic scoring, results, rematch |
| Progressive numeric difficulty | P0 | Three, four and five distinct digits |
| Friend rooms | P0 | Create/join with code, choose secrets, locked equal-round gameplay, server feedback, results |
| Reconnection and duplicate request protection | P0 | Restore active room and authoritative state, no double turns |
| Guess history and scratchpad | P0 | Counts per attempt; mark symbols possible or eliminated |
| Local statistics and progression | P0 | Games, wins/draws/losses, best guesses by level, unlock progress |
| Shareable result | P0 | Native share sheet; no secret or private invite information in results |
| Mixed-symbol level | P1 | Four distinct symbols selected from 0–9 and A–F, conditional on QA |
| Daily puzzle | P1 | Same deterministic code per UTC day; local stats only; no secure global leaderboard |
| Sound / haptics | P1 | Short opt-in or muteable effects; no native dependency additions late |
| Cosmetics / optional ad integration | P2 | After stable MVP; document model even if no SDK is integrated |
| Adaptive secret, public matchmaking, global rankings, chat, accounts with passwords, tournaments | Out of scope | Defer until post-hackathon |

P0 means required for the target submission. P1 must not compromise P0. If a level lacks a certified exact-length controlled path, use the clearly labelled benchmark fallback described below rather than pretending the bot implements that path. If online friend mode is genuinely blocked, retain offline solo, document the limitation and optionally offer pass-and-play only if it can be tested. Do not advertise a nonfunctional mode.

## 3. Rules of play (normative)

### 3.1 Code validation and feedback

- A code is a string, not a number. Preserve leading zeroes. Examples: `028`, `0196`, `01234`.
- Code length and alphabet are fixed for an entire match. Every secret and guess must use exactly that number of distinct allowed symbols.
- No repeated symbols; letters are uppercase after input normalisation. Never convert a code to an integer.
- **Dead (D):** symbol exists in the secret and is in the same position.
- **Injured (I):** symbol exists in the secret but in another position.
- Feedback consists of aggregate counts, not the identities or positions of the matching symbols. No individual tile is coloured as correct based on the hidden answer.
- `D + I <= codeLength`. A solved code has `D = codeLength, I = 0`.
- A guess may be any valid code, even if inconsistent with earlier clues; probing can be useful. Invalid guesses do not consume attempts. Reject an exact repeated guess without consuming a turn; distinguish this from request retries.
- Each participant's secret is immutable once locked. Changing difficulty, leaving a room or restarting creates a new match.

Example: secret `1964`, guess `2604` → `1 Dead, 1 Injured` (4 is exactly positioned, 6 is misplaced). Guess `1964` → `4 Dead, 0 Injured`.

### 3.2 Difficulty and benchmark configuration

| Level | Label | Alphabet | Length | Valid secrets | Solo par target | Friend cap |
|---|---|---|---:|---:|---:|---:|
| 1 | Rookie | 0–9 | 3 | 720 | 6 | 10 |
| 2 | Challenger | 0–9 | 4 | 5,040 | 7 | 12 |
| 3 | Expert | 0–9 | 5 | 30,240 | 7 | 14 |
| 4 (P1) | Cipher | 0–9, A–F | 4 | 43,680 | 9 provisional | 14 |

Count is permutations P(alphabet size, length); both digits and letters are optional in Cipher, rather than requiring exactly one letter. Friend caps are gameplay design defaults, not mathematical bounds. Five-digit seven is a published computational upper bound, not a proven minimum. Three-digit six is a demonstrated upper bound. Four-digit seven is a proven optimal worst-case bound. The shipped solver must earn its own certification; mathematical literature alone does not certify our code. Mixed-symbol par is a provisional game design target, not a theorem. Do not claim the mixed level is guaranteed solvable by this par.

Progression: complete the tutorial to unlock Rookie (tutorial is skippable); win or draw Rookie to unlock Challenger; win or draw Challenger to unlock Expert; win or draw Expert unlocks Cipher when shipped. No grinding or payments. Friend rooms may use all shipped levels without local unlocks, so friends can play together. Provide replay of unlocked levels. Record progress locally; no public ranking from local data.

### 3.3 Solo computer match (P0) — controlled deduction

1. Select an unlocked difficulty. Display the level's certified bot target B (or clearly labelled benchmark fallback). Explain that the computer takes a deliberately long deduction path and the human can solve sooner.
2. Generate and lock a uniformly random computer secret using Fisher–Yates and a platform RNG. The player chooses and locks a valid secret, or taps Random. Both remain immutable.
3. The solo path planner is explicitly permitted to read the human secret once at setup. Select a certified longest-path template for the level, relabel its alphabet by a bijection so its target equals the human secret, then validate the complete plan. Lock the plan and its version for the match. Do not use the computer's secret or the human's progress to choose the plan. See §8.
4. The human submits one guess per round. The engine scores it against the locked computer secret. The bot submits the next scheduled probe; score that probe against the actual human secret. Both results are truthful. The bot's first exact guess must be its Bth guess. No earlier probe is exact, no artificial waiting and no falsified feedback.
5. Before the last probe, earlier clues progressively narrow the possibilities. At least two possible human secrets must remain after each of probes 1 through B−2; after probe B−1 exactly one remains. The final probe submits that remaining candidate. This is a requirement on the shipped templates, not a universal property of minimax. The planner already has access to the secret; the candidate count describes what the clue history logically establishes, not what the software privately knows.
6. Resolve each round after both guesses have been scored. If the human solves before B, human wins immediately. If both solve on B, draw. If the human has not solved by B and the bot's real guess is correct, bot wins. Do not assign an official finishing round different from an actual submitted guess.
7. Reveal both codes after a normal completed match. Show actual guesses and the target round, then offer replay or the next unlocked level. If the plan fails validation, do not start a duel; offer the labelled benchmark alternative. If an invariant fails during play, mark a technical error/abandoned match, not a fabricated victory. Persist the plan, locked secrets, histories and rules/plan version to resume exactly the same match after restart.

The bot is intentionally handicapped through its choice of strategy, not through result manipulation. Its private planner knows the human secret from the beginning. This is a designed opponent, not evidence that an independent solver needs exactly B attempts for every secret. In friend mode, neither player receives any such advantage; the trusted backend locks secrets and scores guesses automatically.

**Benchmark fallback:** ship a separately identified `Beat the benchmark` variant for a level without a validated exact-length plan. The player guesses a fixed random code in B attempts; no human secret is required, no fake bot guesses are shown, and the outcome is win before B, draw at B, loss if unsolved. Label it as a benchmark, not an opponent. Prioritise controlled duel on 3 and 4 digits; enable 5-digit duel when its own certificate is green. Mixed-symbol duel is optional and its provisional target must not be called a mathematical guarantee. Never silently switch an active duel to fallback mode.

**Do not implement adaptive secret changes.** Neither secret changes, even if the human is about to win. The human must retain the possibility of a first-guess win.

### 3.4 Friend mode (P0)

The server is the sole authority and trusted referee. Both players submit their secret privately over HTTPS. No blockchain or cryptographic commitment/reveal protocol is required. Ordinary transport security and secure session authentication are still required.

**Lobby:** host selects level, receives an eight-character random room code (unambiguous uppercase alphabet), shares it via native share sheet. Guest signs in anonymously online and joins with the code. Exactly two distinct users per room. No spectators. Room code is not an authentication credential. Once both users join, lock room settings. Each player picks a secret and locks it; only readiness is visible to the other player. The room starts atomically once both secrets are present.

**Equal-round policy:** each player submits one guess per round. The server privately records that guess and calculates feedback. Do not show the opponent's guess or result before the second submission; both players see the round's results together. No player gains first-mover feedback advantage. This implements the original game's equal-turn idea without a first-player advantage.

**Outcome:** if both solve in the same round, draw; if exactly one solves at round resolution, that player wins; if neither solves by the configured friend cap, draw. Both must be offered their round submission before a normal result is resolved. An incorrect or invalid submission does not consume a turn; a valid accepted submission cannot be replaced. Match outcome cannot be edited by clients.

**Disconnects:** no hard speed advantage in MVP. The player may reconnect using the same stored authenticated session and resume the pending round. Show a waiting indicator and `Leave match` action. Explicit resignation after the match starts is a loss and opponent win. If a room is inactive for 15 minutes (server time since last legitimate match action, not polling), permit server-side expiry to `abandoned`, not an automatic competitive win. A waiting lobby expires after 15 minutes; setup may expire too. Check expiry atomically on room operations; optional scheduled cleanup later. No secret reveal for cancelled/abandoned rooms. Terminal states cannot transition back to playing. Rematch creates a fresh room ID, with new secrets and no reused guesses.

## 4. UX specification

Use a recognisable, playful notebook/logic-puzzle visual identity, influenced by the screenshot but with original branding, assets and code. The interface should be mobile-native, not a web page inside a phone frame. Light/dark support if inexpensive; one excellent theme is enough for the MVP. Colours must have text labels and sufficient contrast. Red and blue are acceptable for D/I, but never depend on colour alone.

| Screen | Required content and actions |
|---|---|
| Home | Accident wordmark; Play computer; Play with friend; How to play; compact stats/progress |
| Tutorial | Definition of Dead/Injured, worked example, practice interaction, continue/skip |
| Difficulty | Length, alphabet preview, par, lock/unlock state; explain difficulty |
| Secret setup | Maskable code slots, custom keypad, Random, clear, lock, rules; no secret in analytics |
| Solo game | Round/par, own guess input, feedback history, scratchpad, bot guess history and target round, quit confirmation |
| Friend lobby | Room code/copy/share, guest name/ready indicator, join/cancel; clear waiting/expired states |
| Friend game | Shared round number, own guess input, submit-once status, opponent ready/waiting, resolved-round history, reconnect banner |
| Results | Win/draw/loss/abandoned, actual guesses and target round when applicable, reveal only authorised completed matches, rematch, share, next level |
| Stats/settings | Wins/draws/losses, best solved attempt count per level, unlock state, sound/mute, reset local stats confirmation, rules/privacy |

Gameplay requirements: custom keypad with disabled used symbols, clear/backspace, support leading zero, submit disabled until valid, no duplicate submission on rapid taps, accessible screen-reader labels (e.g. `two Dead, one Injured`), scrollable history with newest entry visible, large touch targets, no auto-revealing matching positions. Scratchpad has neutral/possible/eliminated states and does not alter the rules. All network screens have loading, error, retry and offline states. On solo resume, restore the same secret, history, and pending match; quitting explicitly can count as an abandoned game, not a win/loss. On friend resume, fetch current server state before enabling input.

## 5. Success and retention

### MVP success metrics (targets, not measured results)

- 10–15 external users test the game; most can explain D/I after one tutorial.
- At least 8 of 10 observed testers complete a solo match unaided; track completion and rematch rate.
- At least five completed real two-device friend matches, including a draw and a reconnect scenario.
- Test on two physical Android phones, one lower-spec if available; solo game works in airplane mode.
- No incorrect clues, leaked secrets, duplicate accepted turns or inconsistent terminal results in release tests.

Retention: progressive levels, personal records, rematches, shareable outcomes; daily challenge is optional P1. Local daily streaks and time-based scores are not tamper-proof; do not claim verified rankings. A daily puzzle can use a fixed algorithm with a versioned UTC date seed and all users receive the same secret; users can inspect app code to discover it, so no ranked prizes or global leaderboard in MVP.

Monetisation (judging criterion): free core gameplay. Future optional rewarded ads for cosmetic themes only, ad-free upgrade, cosmetic bundles and sponsored non-competitive puzzles. No paid advantage, extra competitive guesses, mandatory ads or wagering. If no ad SDK ships, present this honestly as a model to validate, not active revenue. Measure willingness to watch optional ads and buy themes with user feedback rather than inventing demand.

---

# ENGINEERING SPECIFICATION

## 6. Stack and architecture

Default implementation choice: Expo + React Native + TypeScript + Expo Router; Zustand for local UI/solo state if needed; AsyncStorage for non-sensitive local persistence; SecureStore (or a documented compatible secure auth adapter) for online session credentials. Use the simplest existing compatible SDK and package versions, pin them with a lockfile and run Expo Doctor. No LLM. Backend: Node.js + Express + TypeScript, Zod validation, PostgreSQL via `pg`, Supabase-hosted database and Supabase Auth anonymous identities. A single small API deployment is enough. Keep Supabase DB connection and privileged credentials on the backend only. Use HTTPS. MVP synchronisation: authenticated polling (2–3 seconds during active lobby/match, pause in background, backoff on errors). Realtime push is optional, and only sends a room version/change notification; authoritative snapshot always comes from API. Polling is adequate for a turn-based game and simpler to debug.

One monorepo with npm workspaces (or use the repository's existing package manager consistently if already scaffolded). Keep local setup reproducible. Do not use microservices, queues, Redis or heavy UI libraries without demonstrated need.

```text
accident/
  apps/
    mobile/
      app/                       # Expo Router routes; composition only
        (main)/index.tsx
        how-to-play.tsx
        difficulty.tsx
        solo/setup.tsx
        solo/play.tsx
        friend/index.tsx
        friend/[roomId].tsx
        results.tsx
        stats.tsx
      src/
        features/
          tutorial/
          solo/
          friend/
          progression/
          stats/
        components/              # reusable presentational game components
        lib/                     # API/auth/storage adapters
        theme/                   # tokens, typography, spacing
      app.config.ts
      eas.json
    api/
      src/
        app.ts                   # construct Express app; no listen side effects
        server.ts                # process start and graceful shutdown
        config/env.ts
        middleware/              # auth, request IDs, errors, rate limit
        modules/rooms/
          room.routes.ts
          room.schemas.ts
          room.service.ts        # use cases + transactions
          room.repository.ts     # parameterised DB access
          room.presenter.ts      # safe response DTO allowlist
        db/
      tests/
  packages/
    game-core/
      src/                       # pure rules, validation, scoring, state machine
      tests/
    solver/
      src/                       # pure candidate elimination / strategy template planner / validation
      tests/
      scripts/                   # offline strategy generator + exhaustive path verification
    contracts/
      src/                       # shared public schemas, API DTOs, error codes
  supabase/migrations/
  docs/
  .github/workflows/ci.yml
  .env.example
  README.md
  package.json
  package-lock.json
```

Paths are proposed, not assumed existing. Establish a small smoke build early to confirm Expo resolves the shared TS packages (configure workspace exports and transpilation appropriately). Shared core must be platform-neutral: no React, DOM, Node-only imports or network. Backend never imports mobile. Domain packages must not depend on API or UI. API adapters are the only place for fetch/auth/storage concerns. Use dependency injection for random source, clock, IDs, solver and repository to permit deterministic tests.

## 7. Core engine

Core exports (names may be adapted consistently):

```ts
export type Rules = Readonly<{
  id: string;
  version: number;
  length: number;
  alphabet: string;
  soloPar: number;
  friendMaxRounds: number;
}>;
export type Clue = Readonly<{ dead: number; injured: number }>;
export type GuessRecord = Readonly<{ code: string; clue: Clue }>;

export function isValidCode(code: string, rules: Rules): boolean {
  const chars = [...code];
  return chars.length === rules.length &&
    new Set(chars).size === chars.length &&
    chars.every(c => rules.alphabet.includes(c));
}

export function scoreGuess(secret: string, guess: string, rules: Rules): Clue {
  if (!isValidCode(secret, rules) || !isValidCode(guess, rules)) {
    throw new Error('INVALID_CODE');
  }
  let dead = 0;
  let common = 0;
  for (let i = 0; i < rules.length; i++) {
    if (secret[i] === guess[i]) dead++;
    if (secret.includes(guess[i])) common++;
  }
  return { dead, injured: common - dead };
}
```

Normalise case/whitespace at input boundary only. Generate codes as strings; sample without replacement and inject RNG for tests. Expose `isSolved`, `enumerateCodes`, `evaluateFriendRound`, `evaluateSoloRound`, and legal transition checks. No side effects or hidden mutable singleton state. Never use a code itself as an authentication secret. Return typed domain errors; example code above is illustrative.

Solo state machine:

```text
setup -> playing -> won | lost | draw | abandoned
```

Friend state machine:

```text
waiting -> setup -> playing -> completed | resigned | abandoned
waiting/setup -> cancelled | expired
```

`completed` carries win/draw outcome; `resigned` carries winner; other terminal states carry no competitive winner. Server controls state transitions; round increments only after both accepted guesses are resolved. Terminal results are immutable. Separate `rulesVersion`, `snapshotVersion` and persistence format version; snapshotVersion increments on authoritative changes.

## 8. Solver design and fairness verification

### 8.1 Separate mathematical strategy generation from match planning

Use two separate components. The offline strategy generator is a conventional clue-driven solver: it receives no secret as an input when choosing a probe and uses candidate elimination and minimax or another documented strategy. The solo match planner is deliberately secret-aware: it selects a long valid trace and maps it onto the user's secret. The runtime game engine executes the locked trace and computes all clues independently. Do not allow the planner or trace to influence the computer's own randomly generated secret or any online friend match.

Offline generation:

1. Enumerate distinct-symbol codes. Generate a deterministic strategy tree using candidate filtering and minimax (partition by possible D:I, minimise the largest partition; tie-break by sum of squared partition sizes, prefer a remaining candidate, then deterministic lexical order). Allow valid non-candidate probes. Use an immediate candidate guess when one candidate remains. A greedy strategy is not automatically optimal.
2. Find paths of the desired length B, including the final correct submission. A template must have distinct legal probes, strictly reduce the consistent candidate set on each non-final probe, retain at least two candidates until after probe B−2, leave exactly one after B−1, and submit that candidate on B. Reject any earlier exact match. Verify every clue by calling the shared scoring engine and filter candidates using the entire clue history.
3. Store one or more valid template paths per level, plus target code, rules version, strategy version, B and expected candidate counts. Prefer several paths if inexpensive; a single validated path is sufficient because symbol relabelling supplies variation. Do not pad with repeated guesses, random irrelevant moves, fabricated feedback or idle turns. If no template satisfies the requirements, try another tie-break or strategy, or use the labelled benchmark fallback. Do not silently claim certification.
4. Avoid a full 30,240 × 30,240 matrix on mobile. Offline generation may use packed arrays, masks, canonicalisation, memoisation and bounded search. The installed app needs only the certified templates, shared scoring and a lightweight planner, not the full tree.

### 8.2 Map a hard path onto any human secret

All symbols are interchangeable under a bijection (one-to-one permutation) of the level alphabet. Applying the same permutation to a template's target and every probe preserves Dead/Injured feedback, consistency counts and number of rounds. Consequently, a single certified path for one secret can be transformed into an equally long path for every secret in that level.

For example, to map a template target `9834` onto human target `1964`, map `9→1`, `8→9`, `3→6`, `4→4`, then randomly assign every unused source symbol to a distinct unused destination symbol. Apply this same mapping to every probe. Do not independently replace individual guesses or alter the target after play starts. Random selection among templates and random assignment of unused symbols add variation without changing the path length. Use injected RNG for deterministic test cases.

Example verified by a local Python calculation for the four-digit alphabet (illustrative strategy trace, not a tested mobile implementation):

| Round | Template bot probe | Dead | Injured | Consistent candidates after probe |
|---:|---|---:|---:|---:|
| 0 | — | — | — | 5,040 |
| 1 | 0123 | 0 | 1 | 1,440 |
| 2 | 1456 | 0 | 1 | 378 |
| 3 | 4207 | 0 | 1 | 88 |
| 4 | 3761 | 0 | 1 | 18 |
| 5 | 8690 | 0 | 2 | 3 |
| 6 | 9348 | 1 | 3 | 1 |
| 7 | 9834 | 4 | 0 | 1 |

The target is `9834`. This concrete trace uses minimax probes and an adversarially selected non-winning feedback branch during offline template discovery; in an actual match the feedback is calculated from the already locked human secret, not adversarially chosen. The final code is not logically unique until after probe six. This demonstrates one viable four-digit template; it is not an exhaustive certification of the final software, nor proof of optimality of the entire generated strategy.

### 8.3 Runtime contracts

```ts
interface StrategyTemplate {
  readonly rulesId: string;
  readonly rulesVersion: number;
  readonly strategyVersion: string;
  readonly target: string;
  readonly probes: readonly string[];
  readonly candidateCounts: readonly number[];
}
interface ControlledDuelPlan {
  readonly rulesId: string;
  readonly strategyVersion: string;
  readonly finishRound: number;
  readonly probes: readonly string[];
}
interface ControlledDuelPlanner {
  createPlan(rules: Rules, humanSecret: string,
    rng: RandomSource): ControlledDuelPlan;
}
```

Implementation: select a template matching rules/target B; construct a complete bijection of the alphabet; map all template probes; verify each is legal and distinct; verify the final probe equals humanSecret and no earlier probe equals it. Candidate counts are invariant under the bijection and must be validated offline. Lock and persist the plan. At runtime use `plan.probes[round - 1]`; the engine calls `scoreGuess(humanSecret, probe, rules)` independently. Future probes are private state and must not appear in public DTOs, analytics, share results or visible UI. A local user inspecting the application can recover its private state; no competitive global ranking is claimed for offline play. Never use this planner for friend matches.

### 8.4 Certification and acceptance tests

For each released controlled-duel level, run `verify-solver` offline for all 720 / 5,040 / 30,240 numeric secrets respectively. Independently verify the canonical templates against all possible candidate codes. Then exhaustively check the transformed trace for every possible target: valid distinct guesses, bijection, truthful feedback equality to template, final exact guess at B, no earlier exact guess, strict candidate reduction and singleton only after B−1. Use the bijection invariance for efficient candidate-count certification and spot-check actual transformed candidate enumeration independently; test random unused-symbol mappings with seeded property tests. Record strategy version, exact finish-round histogram, premature solve count, invalid paths, template candidate counts, latency, artefact size and checksum. The histogram must contain only B, with zero premature solves and zero failures. Any failed level remains benchmark-only until fixed. This certifies the designed controlled path, not independent blind-solver optimality. A claim of optimal blind-solver worst-case performance would require a separate exhaustive certification and, for optimality, a lower-bound proof.

Tests: human lucky first guess wins; bot cannot get all Dead before B; bot still makes a valid guess on every played round; human win before B; same-round draw; bot win at B; both secrets remain immutable; no adaptive response to human progress; restart preserves plan; invalid template aborts safely; mixed-symbol mappings preserve the same alphabet. Include friend-mode regressions to prove the solo planner is never called online.

Performance: feedback should render within 100 ms on the test phone; target <500 ms CPU for plan creation on device and negligible per-turn lookup. Measure, don't assert. If template generation is too expensive, cut optional modes before compromising the rules. If using external implementations, verify license, attribution and hackathon originality rules first; generate original templates from public rules by default.

## 9. Online data model and privacy boundaries

Use a non-exposed PostgreSQL schema, e.g. `game_private`, for all room data. No direct mobile table queries. Database role grants restrict schema/table access to the server's least-privileged DB role; revoke public/anon/authenticated access; explicitly check that the schema is not exposed through Supabase Data API or Realtime. Use RLS on any exposed table if one is introduced; public snapshots are API DTOs, not raw rows. The API must enforce room membership even if its DB role bypasses RLS. Never store the Supabase service role key or DB connection string in the mobile bundle.

| Table | Important fields / constraints |
|---|---|
| rooms | id UUID PK; code unique; rules_id/version; status; round >= 1; version; created_at; last_action_at; winner_user_id nullable; outcome nullable |
| room_members | room_id, user_id composite PK; slot 1/2 unique within room; display_name; joined_at; ready_at; one user cannot occupy both slots |
| room_secrets | room_id, user_id composite PK/FK to membership; code text; locked_at; insert once, never update |
| guesses | room_id, round_no, user_id unique; guess text; dead/injured; submitted_at; request_id; membership FK; unique(room_id,user_id,guess) |
| idempotency_keys | room_id, user_id, request_id unique; request fingerprint, safe response/result version; expiry |

Use check constraints for status/counts and foreign keys for integrity; variable alphabet/length validation belongs in shared rules + service. Enforce membership and legal lifecycle at the transaction boundary. Use server-generated timestamps. Code collision retries are bounded; do not log room secrets, tokens or raw secret submission bodies. Retain finished rooms only as needed (proposed seven days for demo); delete expired/cancelled secrets promptly, clean abandoned/finished rooms with a documented job or maintenance command. Do not use match secrets as PINs, passwords or other real credentials; tell players not to use actual PINs.

## 10. API contract (v1)

All online routes require verified Supabase access tokens except health. Mobile may play offline before any account exists; anonymous sign-in happens only when entering friend mode, then reuse session. Verify identity on server (e.g. Supabase Auth `getUser(token)`); derive user ID from trusted auth, never request body. Rate-limit room creation/join and guess requests; enable anonymous sign-in abuse protection such as CAPTCHA if available, and configure quotas. Do not add a fragile public leaderboard to a guest-auth MVP.

| Method / path | Body / behaviour |
|---|---|
| GET /health | Minimal liveness; no environment or credentials |
| POST /v1/rooms | rulesId, displayName, requestId; create and return host snapshot |
| POST /v1/rooms/join | roomCode, displayName, requestId; join or return existing membership |
| GET /v1/rooms/:id | Member-scoped snapshot, current version; no pending opponent guess or secret |
| POST /v1/rooms/:id/secret | code, requestId; validate and lock once; atomic start if both ready |
| POST /v1/rooms/:id/guesses | code, round, requestId; validate, submit, score and resolve round atomically if both are ready |
| POST /v1/rooms/:id/leave | requestId; cancel setup or resign active match; terminal no-op |
| POST /v1/rooms/:id/rematch | requestId; create/reuse a fresh lobby linked to previous match; invite again |

For create/join use idempotency scoped to authenticated user and operation (room ID may not yet exist); store request fingerprint and reuse the same resource ID. Same request ID with different payload → 409. Retry-safe requests must not allocate extra rooms or guesses.

Public response contract example (during an active match):

```json
{
  "roomId": "uuid",
  "status": "playing",
  "rulesId": "digits-4",
  "rulesVersion": 1,
  "version": 8,
  "round": 2,
  "maxRounds": 12,
  "self": {"slot": 1, "ready": true, "submittedThisRound": true},
  "opponent": {"slot": 2, "ready": true, "submittedThisRound": false},
  "resolvedRounds": [],
  "result": null
}
```

`resolvedRounds` contains both players' guess and clue once a round has resolved. It must never contain an unresolved opponent guess or its clue; no code/secret fields before terminal reveal. The player already knows their own chosen secret; if required for resume, expose only their own secret via an explicitly authorised self-only field or endpoint, never a generic nested room object. On completed matches, both secrets can be revealed to the two members; on explicit resignation, reveal no secrets (show forfeit only); never reveal on cancelled/expired/abandoned. Do not include secrets in errors or analytics. Response DTO built with explicit field allowlist. Handle `INVALID_CODE`, `ROOM_NOT_FOUND`, `ROOM_FULL`, `NOT_MEMBER`, `SECRET_LOCKED`, `ALREADY_GUESSED`, `ROUND_MISMATCH`, `MATCH_ENDED`, `ROOM_EXPIRED`, `RATE_LIMITED`, `CONFLICT` with consistent JSON `{error:{code,message},requestId}`. For unauthorised nonmembers use 404 where appropriate to avoid room enumeration. Client ignores snapshots with an older version.

### 10.1 Transaction pseudocode for submitting a guess

```text
BEGIN
  lock rooms row FOR UPDATE
  verify authenticated user is a member
  if same idempotency key exists: validate fingerprint, return current safe snapshot
  expire room if inactive and applicable; reject terminal/expired room
  validate status, expected round, code, no repeated guess
  assert own slot has not submitted this round
  fetch opponent secret privately
  calculate clue using shared scoreGuess
  insert guess with unique(room, round, user)
  if both guesses present:
      resolve win/draw or advance round
  increment version; update last_action_at
  save idempotency record
COMMIT
return freshly authorised safe snapshot
```

All room mutations (join, lock, guess, leave, rematch where relevant) serialise on appropriate room rows and have DB uniqueness protection; handle lock contention and transaction failures safely. Ensure expiry transitions commit instead of being rolled back by throwing an error in the same transaction. Replayed requests return current state and do not mutate; clients may refetch after an uncertain network response. Never trust client-supplied `dead`, `injured`, winner, round advancement or timestamps. Server computes all.

## 11. Mandatory code quality and architecture conventions

- TypeScript strict mode for all new packages; `noUncheckedIndexedAccess` recommended; no blanket `any`, `@ts-ignore`, disabled rules or untyped public DTOs. Narrow unknown at boundaries. Validate all API inputs with Zod and shared rule validators. Use explicit domain types and discriminated unions for states/results.
- Feature-first mobile organisation. Route components only assemble screens; scoring/solver/room rules stay outside views. UI components accept props and have no hidden network side effects. Centralise theme tokens; no duplicated magic colours, spacing or level constants.
- Backend layers: routes parse/authenticate -> service checks invariants/owns transaction -> repository parameterised queries -> presenter allowlists DTO. No SQL in routes; no global mutable room state. `app.ts` is import-safe for tests; only `server.ts` listens. Keep file/module responsibilities clear; split growing components/functions by responsibility, not arbitrary lines.
- Shared rules are single source of truth. No duplicated scoring implementation across client/server. Version rules and persisted data; validate persisted state and handle corruption/migration gracefully.
- Naming: PascalCase types/components, camelCase functions/variables, SCREAMING_SNAKE_CASE constants/env vars, kebab-case route segments and package names. Descriptive names; comments explain reasoning, not syntax. Avoid speculative abstractions.
- Format with Prettier; ESLint and TS checks across workspace; ignore generated/build/coverage artefacts. Lock dependencies; use Expo-compatible installation commands for native packages. Avoid unnecessary dependencies and large assets.
- Secrets/config: validate environment at startup. `.env.example` contains placeholders only. Ignore local env, signing keys, APK/AAB output and private DB dumps. Only public Supabase URL/key and API base URL are client config. Do not log secrets, auth headers or guess bodies. No production bypasses or hardcoded demo accounts.
- Git: small logical commits, conventional commit messages (`feat(core): add clue scoring`, `fix(api): serialize room guesses`), no force-push; feature branches and review when practical. CI uses clean `npm ci`; lint, typecheck, unit tests and API integration tests. Run secret/dependency scans before public repo; triage meaningful findings.
- Testing is mandatory for rules and server concurrency. Never alter expected outcomes just to make failing tests green. Report actual results, no fabricated coverage, speed or traction metrics. Prefer ≥90% branch coverage for critical game core, but release gate is the full specified behaviour/security test matrix, not a vanity percentage.
- Use accessibility labels, readable contrast, touch targets and reduced-motion friendly effects. Avoid UI thread blocking, repeated unnecessary renders and polling when backgrounded. No audio or ad interruption mid-match.

## 12. Progressive, sequential implementation plan

Complete each stage and its acceptance gate before proceeding to its dependent stage. Parallel work is permitted only on stable interfaces. Commit completed slices. If starting with an empty project, scaffold it; if existing code is available, inspect and reuse only code you have rights to submit. Do not copy the screenshot application's implementation/branding assets without permission.

### Stage 0 — Foundation and release smoke test (Dec 2, morning)

- Initialise monorepo, Expo Router mobile app, API shell and shared packages. Configure strict TS, lint, formatting, scripts, `.env.example`, README, CI and tests. Choose app ID after checking ownership/availability.
- Configure Expo/EAS preview APK profile early; test shared-package imports on Android; configure staging project, not production.
- Write `docs/RULES.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md` and task checklist. Record tool versions and start a baseline build.
- Gate: clean install works; hello screen runs on device/emulator; core/API imports resolve; CI baseline green. Commit `chore: scaffold accident workspace`.

### Stage 1 — Pure game engine and tests (Dec 2)

- Implement versioned levels, code validation, generator, feedback, candidate enumeration, state transitions and round outcomes. Build tests before UI.
- Verify exact clue counts for known fixtures, leading zero, distinct symbols, mixed alphabet, repeat guess, all-correct, no matches, impossible clue states and invalid length. Property tests assert scoring symmetry for valid same-length codes, counts in bounds and exact equality iff solved. Exhaustively check three-digit pair scoring (720 × 720) if time permits; sample larger levels plus independent oracle fixtures.
- Gate: all engine tests pass, no secrets exposed by presentation functions. Commit `feat(core): implement validated game rules`.

### Stage 2 — Offline vertical slice (Dec 2, afternoon/evening)

- Implement Home, tutorial, difficulty, code keypad, history, scratchpad, solo fixed benchmark loop, results, replay. Start with 3 digits, then enable 4 and 5 using the same engine. Local persistence with versioned schema; restore after app restart.
- Make tutorial example real and accurate. Add accessible labels and loading/error states. Implement local stats idempotently by match ID (a result is counted once).
- Gate: complete win/draw/loss offline; test airplane mode, back navigation, duplicate tap, restart and result accounting on a real device. Commit `feat(mobile): complete offline benchmark gameplay`.

### Stage 3 — Controlled computer duel and solver (Dec 3)

- Implement clue-driven strategy generation and select exact-length hard-path templates for 3 digits, then 4 and 5. Verify candidate reductions and final exact guess; use the verified four-digit example in §8 as a regression fixture.
- Implement the secret-aware bijective planner and separate runtime scorer. Persist the immutable plan at setup. Add human secret selection, bot history and actual round outcomes; no early-solve waiting state.
- Gate: exhaustive path certificate for each enabled level, zero premature exact guesses, human lucky first-guess win, par draw, bot win, safe invalid-plan handling, restart and latency checks. If a level fails certification, retain clearly labelled benchmark mode. Commit `feat(solver): add certified controlled deduction duel` (or name actual delivered scope).

### Stage 4 — Backend multiplayer authority (Dec 3, parallel with solver once core stable)

- Create Supabase staging project/migrations; private schema, role grants, indexes, cleanup policy. Add anonymous auth middleware and rate limiting. Implement create/join, lock, fetch, submit, leave, rematch using shared rules and transactions. Build safe presenter first, then service paths.
- Add API integration tests using actual test PostgreSQL, not mocked transactions alone. Verify simultaneous joins, third-player denial, both lock events, immutability, concurrent guesses, duplicate request ID, changed request payload, wrong round, repeated guess, nonmember reads/mutations, opponent secret/guess hiding, both-solve draw, winner, cap draw, expiry and resignation. Test that direct public credentials cannot access private tables.
- Gate: two independent authenticated sessions can complete match via HTTP; concurrency and privacy tests pass. Deploy staging API with migrations and test health. Commit `feat(api): implement authoritative friend matches`.

### Stage 5 — Friend mobile vertical slice (Dec 4)

- Add anonymous online sign-in only in friend flow; persist session securely. Implement create/join lobby, code copy/share, secret locking, active match and results screens using API snapshots. Use polling with foreground lifecycle, backoff, abort on navigation, request IDs and version rejection for stale responses.
- Show waiting after submit; no optimistic opponent clue. On retry, resend same request ID for uncertain submission. On reconnect refetch before enabling guess input. Render resolved rounds only. Rematch links a new lobby and resets local UI state.
- Gate: two physical Android devices over different networks complete matches, simultaneous submissions and draws; simulate loss of connectivity mid-request and app restart; verify no secret leakage via network responses. Commit `feat(mobile): add friend duels and reconnect`.

### Stage 6 — Polish, retention and optional level (Dec 4, after P0)

- Finish local stats/progression, shareable result without secret, visual polish, restrained animations and haptics. Test that friend access does not depend on solo progression.
- If P0 green, enable Cipher benchmark with configured alphabet and explicitly provisional par; optionally add daily puzzle. Test all mixed-symbol scoring and keyboard behaviour. If time is short, defer both and hide unavailable routes.
- Collect tester feedback and actual metrics. Improve tutorial based on observation. Document monetisation approach; no ad SDK unless safe and already integrated/tested.
- Gate: P0 acceptance checklist green and no unresolved critical issues. Freeze features at end of Dec 4. Commit `feat(mobile): polish progression and sharing`.

### Stage 7 — Release candidate, QA and submission (Dec 5–6)

- Run CI from clean checkout; run Expo Doctor; verify physical-device Android APK. Test staging API with packaged build (not just Expo Go). Check release env, app name/icon, version, offline startup, reconnect, performance and secret scans.
- Record demo video, actual test results and limitations. Prepare public repository, project description, screenshots if helpful. Submit early Dec 6; keep Dec 6 for blocker fixes, not new features.
- Gate: APK tested and installable, public repo accessible, demo plays and is <300 MB, actual supported features match claims. Do not publish store release or deploy to production without owner approval. Tag tested commit `v0.1.0-hackathon`.

### Parallel ownership (up to three participants)

Developer A: core + solver + tests; Developer B: mobile UX, solo, integration, APK; Developer C: API, database, auth, security and multiplayer QA. Everyone runs device smoke tests. Solo developer: implement stages 0–5 in order, use benchmark for uncertified levels, skip P1 and protect Dec 5 for testing. Estimates are planning targets, not promises of delivery.

## 13. Quality gates and release acceptance matrix

| Area | Required checks |
|---|---|
| Scoring | exact/misplaced/no matches, full match, leading zero, repeated symbol rejected, mixed symbols, deterministic aggregate counts |
| Solo | offline from cold start, fixed secrets, random generation, restore after restart, human early win, zero premature bot solves, truthful clues, candidate-count invariants, exact Bth guess, par draw, par loss, invalid-plan failure |
| Multiplayer | host/join, full-room rejection, secret locks, no premature disclosure, both-turn resolution, same-round draw, win, cap draw, quit/expiry, fresh rematch |
| Concurrency | rapid double tap, simultaneous lock/guess/join, duplicate network request, same key different payload, stale round, out-of-order snapshot, transaction rollback |
| Privacy/security | nonmembers denied, wrong user cannot mutate others, private schema blocked, no raw secrets in logs/errors, no unresolved opponent guess/clue, terminal reveal policy, credential scan |
| UX | readable feedback, disabled invalid input, tutorial, scratchpad, scroll history, waiting/reconnect, local stats counted once, sharing, accessibility |
| Device | physical APK install; lower-end Android if available; airplane mode solo; slow/flaky friend network; background/foreground; clean install and app restart |
| Release | reproducible clean checkout, CI green, API reachable, rules versions agree, actual APK tested, public repo safe, video under 300 MB |

Recommended root scripts (implement and document actual commands): `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run verify:solver`, `npm run format:check`. API integration tests must use disposable test DB with migrations; never point test suite at production. CI should fail on test errors. Record not-run checks explicitly in `docs/QA_REPORT.md`.

## 14. Android build and deployment

Suggested EAS preview configuration (adapt existing config):

```json
{"build":{"preview":{"distribution":"internal","android":{"buildType":"apk"}},"production":{"android":{"buildType":"app-bundle"}}}}
```

After configuring the actual Expo project and staging environment, run `npx expo-doctor` and `eas build --platform android --profile preview`. Install the resulting APK on real devices, record version/commit and test. AAB via production profile is optional if submitting to Play Store later; store approval is not required by the participant guide. Do not rely on store review to meet the deadline. If EAS is unavailable, document a tested local Android build path if configured. Keep API base URL and public auth config correct at build time. Never include privileged DB keys in EXPO_PUBLIC variables. No release deployment without approval.

## 15. Hackathon submission package

Official Game Track weights from the guide: gameplay 20, public interest 15, UX 15, replay/retention 15, monetisation 15, technical performance 10, creativity 10. Optimise the working loop rather than maximising feature count.

| Criterion | Demonstrable evidence |
|---|---|
| Gameplay | Real deduction, fair handicap, two-device friend game |
| Public interest | Testers understand game, Nigerian mobile/data fit, actual feedback |
| UX | Clear tutorial, keypad, history, accessible clues, smooth rematch |
| Replay | Difficulty progression, personal records, challenge/share loop |
| Monetisation | Explicit free-core and cosmetic/rewarded-ad strategy; distinguish proposed from shipped |
| Performance | Offline solo, measured bot speed, tested APK and network recovery |
| Creativity | Traditional game with controlled-deduction opponent and equal-round server referee |

Required submission: project name, concise description, public GitHub repository and demo video (MP4/WebM/MOV, ≤300 MB; due Dec 6 at 11:59 PM WAT). Maximum three participants, own work. APK link and test instructions are useful additions but not listed as mandatory. Verify organisers' final submission instructions.

**Project description:** Accident is a mobile deduction game in which players crack secret codes using Dead and Injured clues. Challenge a mathematical computer that follows deliberately long, valid deduction paths or invite a friend to a fair, server-refereed duel. Progressive difficulty, offline solo gameplay and quick rematches make it easy to learn and rewarding to master.

**Suggested 2–3 minute video:** open with the pen-and-paper game and the problem of dishonest/manual clues; demonstrate an actual short solo game with genuine feedback and the controlled deduction path; show 3/4/5 difficulty and scratchpad; create a room, join on second phone, lock both secrets, show equal-round resolution; show rematch and local stats; explain free-core business model; close with actual QA and release information. Do not simulate features while claiming they are live. If some mode is deferred, state it.

Public repository documentation: `README.md` (setup, stack, game rules, test/run commands, architecture, screenshots, preview link), `docs/RULES.md`, `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, `docs/SOLVER_REPORT.md`, `docs/QA_REPORT.md`, `docs/RELEASE_CHECKLIST.md`, `docs/DEMO_SCRIPT.md`, license/attribution, privacy/retention explanation. Keep demo fixtures clearly labelled and never include personal data or real credentials.

## 16. Codex execution mandate

Use this document as the source of truth. Inspect the actual repo first. Produce a repository-specific task list and execute stages sequentially, starting with foundation and pure engine. Do not replan endlessly: build each slice, run checks and commit when green. Where names are illustrative, adapt consistently and document deviations. Implement the fixed-secret controlled-deduction planner and trusted-backend friend gameplay exactly as specified. Never substitute an early solved bot with an artificial waiting state. Never let a client determine online clues or outcomes. Never leak a secret before the permitted terminal state. Do not add blockchain, LLMs, payments or unrelated features. Prefer a complete offline game and real friend loop over a feature-rich incomplete demo. Record failures honestly and stop expanding scope by Dec 4. Do not deploy publicly, submit stores, expose credentials or publish a repository without explicit owner approval.

Definition of done: playable Android release candidate, offline numeric levels, honest solo benchmark/duel behaviour, friend rooms with private locked secrets and automatic feedback, real two-device tests, complete documentation and submission assets. Any unshipped P0 must be explicitly reported as a limitation, not disguised by mock UI.

## 17. References and assumptions

- Mavuly Hackathon 2026 Participant Guide, pp. 3, 5–7, 9–10 (provided by user): mobile-first audience, Game Track rubric and submission requirements.
- Game mechanic is a classic Bulls and Cows variant; the provided Accident screenshot is a reference for rules, not permission to copy its source/assets. Proposed name chosen by user; trademark/store availability not checked.
- Chen et al., *Strategy optimization for deductive games*, EJOR 183(2), 2007: https://www.sciencedirect.com/science/article/pii/S0377221706008927 (four-digit seven-guess theorem).
- Yuki Honda, exhaustive 3/4 digit strategy experiments: https://yukihonda.com/en/apps/hit-and-blow/articles/strategy (three-digit six-guess strategy evidence).
- Five-digit computational strategy report: https://github.com/Weijie608/Bulls-and-Cows-5-Digit-Solver (reported seven-guess upper bound; not independently reproduced here; do not reuse without checking licensing and originality).
- Supabase API/security: https://supabase.com/docs/guides/api/securing-your-api ; anonymous authentication: https://supabase.com/docs/guides/auth/auth-anonymous .
- Expo Android APK build guidance: https://docs.expo.dev/build-reference/apk/ .
- The proposed stack, par for mixed mode, friend caps, expiry intervals, progression, architecture, monetisation, quality targets and execution schedule are design decisions, not verified existing implementation. One illustrative four-digit trace has been checked by local calculation; the application, full solver certification, APK, user metrics and server have not been independently tested here. Adjust only with documented rationale and preserve the fairness rules.
