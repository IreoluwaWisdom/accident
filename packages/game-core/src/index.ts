export type Code = string;

export const GAME_CORE_API_VERSION = 1 as const;

export type Rules = Readonly<{
  id: string;
  version: number;
  length: number;
  alphabet: string;
  soloPar: number;
  friendMaxRounds: number;
}>;

export type LevelDefinition = Rules &
  Readonly<{
    label: string;
    progression: "standard" | "optional";
  }>;

export type Clue = Readonly<{
  dead: number;
  injured: number;
}>;

export type GuessRecord = Readonly<{
  code: Code;
  clue: Clue;
}>;

export type RandomSource = () => number;

export type GameErrorCode =
  | "INVALID_RULES"
  | "INVALID_CODE"
  | "INVALID_CLUE"
  | "INVALID_RANDOM_SOURCE"
  | "DUPLICATE_GUESS"
  | "INVALID_ROUND"
  | "BOT_SOLVED_BEFORE_PAR"
  | "BOT_FAILED_TO_SOLVE"
  | "INVALID_TRANSITION";

export class GameError extends Error {
  constructor(readonly code: GameErrorCode) {
    super(code);
    this.name = "GameError";
  }
}

const levelDefinitions = [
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
] as const satisfies readonly LevelDefinition[];

export const LEVELS: readonly LevelDefinition[] = Object.freeze(
  levelDefinitions.map((rules) => Object.freeze(rules)),
);

export function getLevelDefinition(id: string): LevelDefinition | undefined {
  return LEVELS.find((level) => level.id === id);
}

export type SoloMatchState =
  "setup" | "playing" | "won" | "lost" | "draw" | "abandoned";

export type FriendMatchState =
  | "waiting"
  | "setup"
  | "playing"
  | "completed"
  | "resigned"
  | "abandoned"
  | "cancelled"
  | "expired";

export type SoloRoundInput = Readonly<{
  round: number;
  humanClue: Clue;
  computerClue: Clue;
}>;

export type SoloRoundOutcome =
  | Readonly<{ status: "playing" }>
  | Readonly<{ status: "won"; winner: "human" }>
  | Readonly<{ status: "lost"; winner: "computer" }>
  | Readonly<{ status: "draw" }>;

export type FriendRoundInput = Readonly<{
  round: number;
  playerOneClue: Clue;
  playerTwoClue: Clue;
}>;

export type FriendRoundOutcome =
  | Readonly<{ status: "playing" }>
  | Readonly<{
      status: "completed";
      outcome: "win";
      winner: "player-one" | "player-two";
    }>
  | Readonly<{
      status: "completed";
      outcome: "draw";
      winner: null;
    }>;

export type BenchmarkRoundInput = Readonly<{
  round: number;
  clue: Clue;
}>;

export type BenchmarkRoundOutcome =
  | Readonly<{ status: "playing" }>
  | Readonly<{ status: "won" }>
  | Readonly<{ status: "draw" }>
  | Readonly<{ status: "lost" }>;

export function isValidRules(rules: Rules): boolean {
  if (typeof rules !== "object" || rules === null) {
    return false;
  }

  if (
    typeof rules.id !== "string" ||
    rules.id.trim().length === 0 ||
    typeof rules.version !== "number" ||
    !Number.isInteger(rules.version) ||
    rules.version < 1 ||
    typeof rules.alphabet !== "string" ||
    typeof rules.length !== "number" ||
    !Number.isInteger(rules.length) ||
    rules.length < 1 ||
    typeof rules.soloPar !== "number" ||
    !Number.isInteger(rules.soloPar) ||
    rules.soloPar < 1 ||
    typeof rules.friendMaxRounds !== "number" ||
    !Number.isInteger(rules.friendMaxRounds) ||
    rules.friendMaxRounds < 1
  ) {
    return false;
  }

  const symbols = [...rules.alphabet];
  return (
    rules.id.trim() === rules.id &&
    symbols.length >= rules.length &&
    new Set(symbols).size === symbols.length &&
    symbols.every((symbol) => !/\s/u.test(symbol))
  );
}

export function isValidCode(code: Code, rules: Rules): boolean {
  return isValidRules(rules) && isValidCodeForRules(code, rules);
}

export function isValidClue(clue: Clue, rules: Rules): boolean {
  return isValidRules(rules) && isValidClueForRules(clue, rules);
}

export function scoreGuess(secret: Code, guess: Code, rules: Rules): Clue {
  assertValidRules(rules);
  if (
    !isValidCodeForRules(secret, rules) ||
    !isValidCodeForRules(guess, rules)
  ) {
    throw new GameError("INVALID_CODE");
  }

  return scoreValidCodes(secret, guess, rules);
}

function scoreValidCodes(secret: Code, guess: Code, rules: Rules): Clue {
  const secretSymbols = [...secret];
  const guessSymbols = [...guess];
  const secretSet = new Set(secretSymbols);
  let dead = 0;
  let common = 0;

  for (let index = 0; index < rules.length; index += 1) {
    const symbol = guessSymbols[index];
    if (symbol === undefined) {
      throw new GameError("INVALID_CODE");
    }

    if (secretSymbols[index] === symbol) {
      dead += 1;
    }
    if (secretSet.has(symbol)) {
      common += 1;
    }
  }

  return { dead, injured: common - dead };
}

export function isSolved(clue: Clue, rules: Rules): boolean {
  assertValidClue(clue, rules);
  return clue.dead === rules.length && clue.injured === 0;
}

export function enumerateCodes(rules: Rules): Code[] {
  assertValidRules(rules);

  const symbols = [...rules.alphabet];
  const chosen: string[] = [];
  const used = new Set<string>();
  const codes: Code[] = [];

  function visit(): void {
    if (chosen.length === rules.length) {
      codes.push(chosen.join(""));
      return;
    }

    for (const symbol of symbols) {
      if (used.has(symbol)) {
        continue;
      }

      chosen.push(symbol);
      used.add(symbol);
      visit();
      chosen.pop();
      used.delete(symbol);
    }
  }

  visit();
  return codes;
}

export function filterCandidates(
  candidates: readonly Code[],
  guess: Code,
  clue: Clue,
  rules: Rules,
): Code[] {
  assertValidRules(rules);
  if (!isValidCodeForRules(guess, rules)) {
    throw new GameError("INVALID_CODE");
  }
  assertValidClue(clue, rules);

  return candidates.filter((candidate) => {
    if (!isValidCodeForRules(candidate, rules)) {
      throw new GameError("INVALID_CODE");
    }
    const candidateClue = scoreValidCodes(candidate, guess, rules);
    return (
      candidateClue.dead === clue.dead && candidateClue.injured === clue.injured
    );
  });
}

export function generateCode(
  rules: Rules,
  random: RandomSource = Math.random,
): Code {
  assertValidRules(rules);

  const symbols = [...rules.alphabet];
  for (let index = symbols.length - 1; index > 0; index -= 1) {
    const sample = random();
    if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
      throw new GameError("INVALID_RANDOM_SOURCE");
    }

    const swapIndex = Math.floor(sample * (index + 1));
    const currentSymbol = symbols[index]!;
    symbols[index] = symbols[swapIndex]!;
    symbols[swapIndex] = currentSymbol;
  }

  return symbols.slice(0, rules.length).join("");
}

export function assertNewGuess(
  guess: Code,
  rules: Rules,
  previousGuesses: readonly GuessRecord[],
): void {
  assertValidRules(rules);
  assertValidCode(guess, rules);

  if (previousGuesses.some((record) => record.code === guess)) {
    throw new GameError("DUPLICATE_GUESS");
  }
}

export function evaluateSoloRound(
  round: SoloRoundInput,
  rules: Rules,
): SoloRoundOutcome {
  assertValidRules(rules);
  assertValidRound(round.round, rules.soloPar);
  assertValidClue(round.humanClue, rules);
  assertValidClue(round.computerClue, rules);

  const humanSolved = isSolved(round.humanClue, rules);
  const computerSolved = isSolved(round.computerClue, rules);

  if (computerSolved && round.round < rules.soloPar) {
    throw new GameError("BOT_SOLVED_BEFORE_PAR");
  }

  if (round.round < rules.soloPar) {
    return humanSolved
      ? { status: "won", winner: "human" }
      : { status: "playing" };
  }

  if (!computerSolved) {
    throw new GameError("BOT_FAILED_TO_SOLVE");
  }
  if (humanSolved && computerSolved) {
    return { status: "draw" };
  }
  return { status: "lost", winner: "computer" };
}

export function evaluateBenchmarkRound(
  round: BenchmarkRoundInput,
  rules: Rules,
): BenchmarkRoundOutcome {
  assertValidRules(rules);
  assertValidRound(round.round, rules.soloPar);
  assertValidClue(round.clue, rules);

  if (round.round === rules.soloPar) {
    return isSolved(round.clue, rules)
      ? { status: "draw" }
      : { status: "lost" };
  }

  return isSolved(round.clue, rules)
    ? { status: "won" }
    : { status: "playing" };
}

export function evaluateFriendRound(
  round: FriendRoundInput,
  rules: Rules,
): FriendRoundOutcome {
  assertValidRules(rules);
  assertValidRound(round.round, rules.friendMaxRounds);
  assertValidClue(round.playerOneClue, rules);
  assertValidClue(round.playerTwoClue, rules);

  const playerOneSolved = isSolved(round.playerOneClue, rules);
  const playerTwoSolved = isSolved(round.playerTwoClue, rules);

  if (playerOneSolved && playerTwoSolved) {
    return { status: "completed", outcome: "draw", winner: null };
  }
  if (playerOneSolved) {
    return { status: "completed", outcome: "win", winner: "player-one" };
  }
  if (playerTwoSolved) {
    return { status: "completed", outcome: "win", winner: "player-two" };
  }
  if (round.round === rules.friendMaxRounds) {
    return { status: "completed", outcome: "draw", winner: null };
  }

  return { status: "playing" };
}

export function canTransitionSoloState(
  from: SoloMatchState,
  to: SoloMatchState,
): boolean {
  if (from === "setup") {
    return to === "playing";
  }
  if (from === "playing") {
    return to === "won" || to === "lost" || to === "draw" || to === "abandoned";
  }
  return false;
}

export function transitionSoloState(
  from: SoloMatchState,
  to: SoloMatchState,
): SoloMatchState {
  if (!canTransitionSoloState(from, to)) {
    throw new GameError("INVALID_TRANSITION");
  }
  return to;
}

export function canTransitionFriendState(
  from: FriendMatchState,
  to: FriendMatchState,
): boolean {
  if (from === "waiting") {
    return to === "setup" || to === "cancelled" || to === "expired";
  }
  if (from === "setup") {
    return to === "playing" || to === "cancelled" || to === "expired";
  }
  if (from === "playing") {
    return to === "completed" || to === "resigned" || to === "abandoned";
  }
  return false;
}

export function transitionFriendState(
  from: FriendMatchState,
  to: FriendMatchState,
): FriendMatchState {
  if (!canTransitionFriendState(from, to)) {
    throw new GameError("INVALID_TRANSITION");
  }
  return to;
}

function assertValidRules(rules: Rules): void {
  if (!isValidRules(rules)) {
    throw new GameError("INVALID_RULES");
  }
}

function assertValidCode(code: Code, rules: Rules): void {
  if (!isValidCodeForRules(code, rules)) {
    throw new GameError("INVALID_CODE");
  }
}

function assertValidClue(clue: Clue, rules: Rules): void {
  assertValidRules(rules);
  if (!isValidClueForRules(clue, rules)) {
    throw new GameError("INVALID_CLUE");
  }
}

function isValidCodeForRules(code: Code, rules: Rules): boolean {
  if (typeof code !== "string") {
    return false;
  }

  const symbols = [...code];
  const allowedSymbols = new Set([...rules.alphabet]);
  return (
    symbols.length === rules.length &&
    new Set(symbols).size === symbols.length &&
    symbols.every((symbol) => allowedSymbols.has(symbol))
  );
}

function isValidClueForRules(clue: Clue, rules: Rules): boolean {
  if (typeof clue !== "object" || clue === null) {
    return false;
  }

  return (
    Number.isInteger(clue.dead) &&
    Number.isInteger(clue.injured) &&
    clue.dead >= 0 &&
    clue.injured >= 0 &&
    clue.dead + clue.injured <= rules.length
  );
}

function assertValidRound(round: number, maxRounds: number): void {
  if (!Number.isInteger(round) || round < 1 || round > maxRounds) {
    throw new GameError("INVALID_ROUND");
  }
}
