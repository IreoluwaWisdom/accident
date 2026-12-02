import assert from "node:assert/strict";
import { test } from "node:test";

import {
  GameError,
  LEVELS,
  assertNewGuess,
  canTransitionFriendState,
  canTransitionSoloState,
  enumerateCodes,
  evaluateBenchmarkRound,
  evaluateFriendRound,
  evaluateSoloRound,
  filterCandidates,
  generateCode,
  isSolved,
  isValidCode,
  isValidRules,
  scoreGuess,
  transitionFriendState,
  transitionSoloState,
} from "../src/index.js";
import type { Clue, GameErrorCode, Rules } from "../src/index.js";

function getRules(id: string): Rules {
  const rules = LEVELS.find((level) => level.id === id);
  if (!rules) {
    throw new Error(`Unknown test rules: ${id}`);
  }
  return rules;
}

function assertGameError(action: () => unknown, code: GameErrorCode): void {
  assert.throws(
    action,
    (error: unknown) => error instanceof GameError && error.code === code,
  );
}

test("defines versioned numeric and mixed-symbol levels", () => {
  assert.deepEqual(
    LEVELS.map(
      ({
        id,
        label,
        progression,
        version,
        length,
        alphabet,
        soloPar,
        friendMaxRounds,
      }) => ({
        id,
        label,
        progression,
        version,
        length,
        alphabet,
        soloPar,
        friendMaxRounds,
      }),
    ),
    [
      {
        id: "digits-3",
        label: "Rookie",
        progression: "standard",
        version: 1,
        length: 3,
        alphabet: "0123456789",
        soloPar: 6,
        friendMaxRounds: 10,
      },
      {
        id: "digits-4",
        label: "Challenger",
        progression: "standard",
        version: 1,
        length: 4,
        alphabet: "0123456789",
        soloPar: 7,
        friendMaxRounds: 12,
      },
      {
        id: "digits-5",
        label: "Expert",
        progression: "standard",
        version: 1,
        length: 5,
        alphabet: "0123456789",
        soloPar: 7,
        friendMaxRounds: 14,
      },
      {
        id: "mixed-4",
        label: "Cipher",
        progression: "optional",
        version: 1,
        length: 4,
        alphabet: "0123456789ABCDEF",
        soloPar: 9,
        friendMaxRounds: 14,
      },
    ],
  );
});

test("validates codes without losing leading zeroes or normalizing input", () => {
  const numeric = getRules("digits-4");
  const mixed = getRules("mixed-4");

  assert.equal(isValidCode("0196", numeric), true);
  assert.equal(isValidCode("196", numeric), false);
  assert.equal(isValidCode("0116", numeric), false);
  assert.equal(isValidCode("01A6", numeric), false);
  assert.equal(isValidCode("a0F2", mixed), false);
  assert.equal(isValidCode("A0F2", mixed), true);
  assert.equal(isValidRules({ ...numeric, alphabet: "0012345678" }), false);
  assert.equal(isValidRules({ ...numeric, length: 11 }), false);
});

test("enumerates each valid distinct-symbol code exactly once", () => {
  const expectedCounts = new Map([
    ["digits-3", 720],
    ["digits-4", 5_040],
    ["digits-5", 30_240],
    ["mixed-4", 43_680],
  ]);

  for (const [id, expectedCount] of expectedCounts) {
    const rules = getRules(id);
    const codes = enumerateCodes(rules);
    assert.equal(codes.length, expectedCount);
    assert.equal(new Set(codes).size, expectedCount);
    assert.ok(codes.every((code) => isValidCode(code, rules)));
  }
  assert.ok(enumerateCodes(getRules("digits-3")).includes("012"));
});

test("scores Dead and Injured counts for numeric and mixed alphabets", () => {
  const digits4 = getRules("digits-4");
  const numeric5 = getRules("digits-5");
  const mixed4 = getRules("mixed-4");

  assert.deepEqual(scoreGuess("1964", "2604", digits4), {
    dead: 1,
    injured: 1,
  });
  assert.deepEqual(scoreGuess("1964", "1964", digits4), {
    dead: 4,
    injured: 0,
  });
  assert.deepEqual(scoreGuess("1234", "5678", digits4), {
    dead: 0,
    injured: 0,
  });
  assert.deepEqual(scoreGuess("01234", "10235", numeric5), {
    dead: 2,
    injured: 2,
  });
  assert.deepEqual(scoreGuess("A0F2", "0A34", mixed4), {
    dead: 0,
    injured: 2,
  });
  assert.equal(isValidCode("0123", mixed4), true);
  assert.equal(isValidCode("ABCD", mixed4), true);
  assertGameError(() => scoreGuess("123", "1234", digits4), "INVALID_CODE");
  assert.equal(isSolved(scoreGuess("0196", "0196", digits4), digits4), true);
});

test("filters candidates by truthful aggregate clues and rejects impossible clues", () => {
  const rules = getRules("digits-4");
  const guess = "2604";
  const clue = scoreGuess("1964", guess, rules);
  const candidates = filterCandidates(
    enumerateCodes(rules),
    guess,
    clue,
    rules,
  );

  assert.ok(candidates.includes("1964"));
  assert.ok(
    candidates.every(
      (candidate) =>
        scoreGuess(candidate, guess, rules).dead === clue.dead &&
        scoreGuess(candidate, guess, rules).injured === clue.injured,
    ),
  );
  assert.deepEqual(
    filterCandidates(["1234"], "1234", { dead: 0, injured: 0 }, rules),
    [],
  );
  assertGameError(
    () => filterCandidates(["1234"], "1234", { dead: 5, injured: 0 }, rules),
    "INVALID_CLUE",
  );
});

test("generates valid codes with injected Fisher-Yates randomness", () => {
  const rules = getRules("digits-3");
  let draws = 0;
  const code = generateCode(rules, () => {
    draws += 1;
    return 0;
  });

  assert.equal(code, "123");
  assert.equal(draws, 9);
  assert.equal(isValidCode(code, rules), true);
  assert.equal(
    generateCode(getRules("digits-4"), () => 1 - Number.EPSILON),
    "0123",
  );
  assertGameError(() => generateCode(rules, () => 1), "INVALID_RANDOM_SOURCE");
  assertGameError(
    () => generateCode(rules, () => Number.NaN),
    "INVALID_RANDOM_SOURCE",
  );
  assertGameError(
    () => generateCode({ ...rules, length: 11 }),
    "INVALID_RULES",
  );
});

test("rejects repeated guesses without changing attempt history", () => {
  const rules = getRules("digits-3");
  const previous = [{ code: "012", clue: { dead: 0, injured: 0 } }];

  assert.doesNotThrow(() => assertNewGuess("013", rules, previous));
  assertGameError(
    () => assertNewGuess("012", rules, previous),
    "DUPLICATE_GUESS",
  );
  assertGameError(() => assertNewGuess("01", rules, previous), "INVALID_CODE");
  assert.equal(previous.length, 1);
});

test("evaluates controlled solo rounds without permitting an early bot solve", () => {
  const rules = getRules("digits-3");
  const unsolved: Clue = { dead: 0, injured: 0 };
  const solved: Clue = { dead: 3, injured: 0 };

  assert.deepEqual(
    evaluateSoloRound(
      { round: 1, humanClue: solved, computerClue: unsolved },
      rules,
    ),
    { status: "won", winner: "human" },
  );
  assert.deepEqual(
    evaluateSoloRound(
      { round: 1, humanClue: unsolved, computerClue: unsolved },
      rules,
    ),
    { status: "playing" },
  );
  assertGameError(
    () =>
      evaluateSoloRound(
        { round: 1, humanClue: unsolved, computerClue: solved },
        rules,
      ),
    "BOT_SOLVED_BEFORE_PAR",
  );
  assert.deepEqual(
    evaluateSoloRound(
      { round: rules.soloPar, humanClue: solved, computerClue: solved },
      rules,
    ),
    { status: "draw" },
  );
  assert.deepEqual(
    evaluateSoloRound(
      { round: rules.soloPar, humanClue: unsolved, computerClue: solved },
      rules,
    ),
    { status: "lost", winner: "computer" },
  );
  assertGameError(
    () =>
      evaluateSoloRound(
        { round: rules.soloPar, humanClue: unsolved, computerClue: unsolved },
        rules,
      ),
    "BOT_FAILED_TO_SOLVE",
  );
  assertGameError(
    () =>
      evaluateSoloRound(
        { round: rules.soloPar, humanClue: solved, computerClue: unsolved },
        rules,
      ),
    "BOT_FAILED_TO_SOLVE",
  );
});

test("evaluates fixed-code benchmark par outcomes without opponent guesses", () => {
  const rules = getRules("digits-3");
  const unsolved: Clue = { dead: 0, injured: 0 };
  const solved: Clue = { dead: 3, injured: 0 };

  assert.deepEqual(
    evaluateBenchmarkRound({ round: 1, clue: unsolved }, rules),
    {
      status: "playing",
    },
  );
  assert.deepEqual(evaluateBenchmarkRound({ round: 1, clue: solved }, rules), {
    status: "won",
  });
  assert.deepEqual(
    evaluateBenchmarkRound({ round: rules.soloPar, clue: solved }, rules),
    { status: "draw" },
  );
  assert.deepEqual(
    evaluateBenchmarkRound({ round: rules.soloPar, clue: unsolved }, rules),
    { status: "lost" },
  );
  assertGameError(
    () =>
      evaluateBenchmarkRound({ round: rules.soloPar + 1, clue: solved }, rules),
    "INVALID_ROUND",
  );
});

test("evaluates equal-round friend matches and cap draws", () => {
  const rules = getRules("digits-3");
  const unsolved: Clue = { dead: 0, injured: 0 };
  const solved: Clue = { dead: 3, injured: 0 };

  assert.deepEqual(
    evaluateFriendRound(
      { round: 1, playerOneClue: unsolved, playerTwoClue: unsolved },
      rules,
    ),
    { status: "playing" },
  );
  assert.deepEqual(
    evaluateFriendRound(
      { round: 1, playerOneClue: solved, playerTwoClue: unsolved },
      rules,
    ),
    { status: "completed", outcome: "win", winner: "player-one" },
  );
  assert.deepEqual(
    evaluateFriendRound(
      { round: 1, playerOneClue: solved, playerTwoClue: solved },
      rules,
    ),
    { status: "completed", outcome: "draw", winner: null },
  );
  assert.deepEqual(
    evaluateFriendRound(
      {
        round: rules.friendMaxRounds,
        playerOneClue: unsolved,
        playerTwoClue: unsolved,
      },
      rules,
    ),
    { status: "completed", outcome: "draw", winner: null },
  );
  assertGameError(
    () =>
      evaluateFriendRound(
        { round: 0, playerOneClue: unsolved, playerTwoClue: unsolved },
        rules,
      ),
    "INVALID_ROUND",
  );
});

test("enforces legal solo and friend state transitions", () => {
  assert.equal(canTransitionSoloState("setup", "playing"), true);
  assert.equal(canTransitionSoloState("setup", "won"), false);
  assert.equal(canTransitionSoloState("won", "playing"), false);
  assert.equal(transitionSoloState("playing", "won"), "won");
  assertGameError(
    () => transitionSoloState("won", "playing"),
    "INVALID_TRANSITION",
  );

  assert.equal(canTransitionFriendState("waiting", "setup"), true);
  assert.equal(canTransitionFriendState("waiting", "playing"), false);
  assert.equal(canTransitionFriendState("playing", "completed"), true);
  assert.equal(canTransitionFriendState("completed", "playing"), false);
  assert.equal(transitionFriendState("playing", "resigned"), "resigned");
  assertGameError(
    () => transitionFriendState("completed", "playing"),
    "INVALID_TRANSITION",
  );
});

test("exhaustively checks three-digit scoring symmetry and clue bounds", () => {
  const rules = getRules("digits-3");
  const codes = enumerateCodes(rules);

  for (const secret of codes) {
    for (const guess of codes) {
      const forward = scoreGuess(secret, guess, rules);
      const reverse = scoreGuess(guess, secret, rules);
      if (
        forward.dead !== reverse.dead ||
        forward.injured !== reverse.injured ||
        forward.dead < 0 ||
        forward.injured < 0 ||
        forward.dead + forward.injured > rules.length ||
        isSolved(forward, rules) !== (secret === guess)
      ) {
        assert.fail(`Scoring invariant failed for ${secret} versus ${guess}`);
      }
    }
  }
});
