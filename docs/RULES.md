# Game rules

Accident uses the classic Dead and Injured (Bulls and Cows) deduction rules.
The terms are always paired with plain-language explanations: Dead means
correct symbol and position; Injured means correct symbol in another position.

## Codes and guesses

- A code is a string, never a number, so leading zeroes are preserved.
- The length and allowed alphabet are fixed for a match.
- Every code and guess contains distinct allowed symbols; letters are uppercase.
- A guess may be any valid code, including one that disagrees with earlier clues.
- Invalid guesses and exact repeated guesses do not consume a turn.
- A locked secret cannot change during a match.

## Feedback

- **Dead (D):** a guessed symbol is in the secret at the same position.
- **Injured (I):** a guessed symbol is in the secret at a different position.
- Only aggregate counts are returned; individual matching positions are hidden.
- `D + I` cannot exceed the code length. A solved code is all Dead and zero
  Injured.

## Levels and progression

| Level             | Alphabet     | Length |      Solo par | Friend round cap |
| ----------------- | ------------ | -----: | ------------: | ---------------: |
| Rookie            | `0–9`        |      3 |             6 |               10 |
| Challenger        | `0–9`        |      4 |             7 |               12 |
| Expert            | `0–9`        |      5 |             7 |               14 |
| Cipher (optional) | `0–9`, `A–F` |      4 | 9 provisional |               14 |

Complete the tutorial to unlock Rookie. Win or draw each numeric level to
unlock the next. Friend rooms do not depend on local progression. Cipher is
optional and its par is not a mathematical guarantee.

## Solo opponent and friend matches

The controlled solo computer may plan from the player's immutable secret, but
its guesses and clues must be real and its first correct guess must be on its
certified target round. Levels without a validated path use a clearly labelled
benchmark fallback; never fake a bot guess or delay an earlier solve.

Friend matches use equal rounds, server-calculated feedback and immutable
locked secrets. Neither player sees the other's guess until both have submitted
for that round. Secrets are revealed only after an authorised completed match.
