# Controlled-duel solver certification

## Scope and result

Strategy version: `minimax-v1`  
Rules version: `1` for the three enabled numeric levels  
Result: all three levels pass the canonical-path and exhaustive secret-mapping
checks in `npm test`. The app uses the stored template plan and computes every
clue through `game-core`; the bot does not adapt its probes to the human's
guesses. This certifies the mapped controlled path, not optimal worst-case
performance for an independent blind solver.

## Canonical templates

Candidate counts include the full initial code set, followed by the number of
consistent candidates after each probe. The final count after round B−1 is
one; the final probe submits that code at round B.

| Level                   | Target  | Probes, in order                                  | Candidate counts                      |   B |
| ----------------------- | ------- | ------------------------------------------------- | ------------------------------------- | --: |
| Rookie (`digits-3`)     | `049`   | `012, 023, 045, 647, 048, 049`                    | `720, 126, 36, 8, 2, 1, 1`            |   6 |
| Challenger (`digits-4`) | `9834`  | `0123, 1456, 4207, 3761, 8690, 9348, 9834`        | `5040, 1440, 378, 88, 18, 3, 1, 1`    |   7 |
| Expert (`digits-5`)     | `95183` | `01234, 12567, 53076, 86910, 79851, 37198, 95183` | `30240, 7800, 1776, 328, 54, 7, 1, 1` |   7 |

The four-digit trace is also checked against the PRD regression fixture.
Canonical verification enumerates every legal code and filters candidates
using feedback from the shared scoring engine. It rejects repeated or invalid
probes, non-reducing steps, early singleton candidates, early exact guesses,
and any final probe other than the target.

## Exhaustive mapping results

The planner was exercised for every numeric secret: 720 Rookie, 5,040
Challenger and 30,240 Expert targets (36,000 total). For each plan, tests verify
a complete alphabet bijection, distinct legal probes, truthful clue equality
with the canonical trace, no exact bot guess before B, and the exact human
secret on round B. Seeded random streams are used by the exhaustive test.

| Level      | Secrets checked | Finish-round histogram | Premature solves | Invalid paths |
| ---------- | --------------: | ---------------------- | ---------------: | ------------: |
| Rookie     |             720 | `6: 720`               |                0 |             0 |
| Challenger |           5,040 | `7: 5,040`             |                0 |             0 |
| Expert     |          30,240 | `7: 30,240`            |                0 |             0 |

The controlled-store tests also cover an immediate human win, a same-round par
draw, a bot win at par, and persistence/resume of the locked plan and partial
round history. Unsupported strategies are reported explicitly and do not
silently become benchmark matches; the setup screen offers the labelled
benchmark fallback.

## Plan-generation timing

One host run measured plan creation (including plan verification) for every
secret using `performance.now()` in Node.js 24.11.0. These timings are a local
workspace reference, not Android-device measurements or a performance
guarantee.

| Level      |  Plans |     Total | Mean per plan | Slowest observed call |
| ---------- | -----: | --------: | ------------: | --------------------: |
| Rookie     |    720 |  27.13 ms |     0.0377 ms |             0.7097 ms |
| Challenger |  5,040 | 172.18 ms |     0.0342 ms |             0.5616 ms |
| Expert     | 30,240 | 945.10 ms |     0.0313 ms |             1.1457 ms |

Feedback/render latency and the PRD's on-device performance target remain
unmeasured until an Android device is available.

## Template artifact

The versioned canonical template source is
[`packages/solver/src/templates.ts`](../packages/solver/src/templates.ts).
At certification it is 1,132 bytes with SHA-256
`98C94124EECFF9FCFE8224D2041534D84D682767C0C41A9B85C972F2F0B2FBBB`.
Recompute this digest if the file changes.

## Limitations

- Certification covers the three numeric controlled-duel levels only.
- It verifies the designed, secret-aware mapped path; it is not proof of
  optimal blind-solver worst-case performance.
- No mixed-symbol or Cipher path is certified or exposed in the mobile app.
- Device UI, restart, airplane-mode, navigation and rapid-tap checks remain
  pending.
