import {
  LEVELS,
  assertNewGuess,
  evaluateBenchmarkRound,
  generateCode,
  getLevelDefinition,
  isValidClue,
  isValidCode,
  scoreGuess,
} from "@accident/game-core";
import type {
  Clue,
  GuessRecord,
  LevelDefinition,
  RandomSource,
} from "@accident/game-core";

export const LOCAL_DATA_KEY = "accident.local-state";
export const LOCAL_DATA_VERSION = 1;

export type ScratchMark = "possible" | "eliminated";
export type BenchmarkStatus = "playing" | "won" | "draw" | "lost" | "abandoned";

export type BenchmarkMatch = Readonly<{
  id: string;
  mode: "benchmark";
  rulesId: string;
  rulesVersion: number;
  secret: string;
  guesses: readonly GuessRecord[];
  scratchpad: Readonly<Record<string, ScratchMark>>;
  status: BenchmarkStatus;
  startedAt: number;
  finishedAt: number | null;
}>;

export type LevelStats = Readonly<{
  gamesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  bestSolvedAttempts: number | null;
}>;

export type LocalStats = Readonly<{
  byLevel: Readonly<Record<string, LevelStats>>;
  countedMatchIds: readonly string[];
}>;

export type LocalAppData = Readonly<{
  schemaVersion: typeof LOCAL_DATA_VERSION;
  tutorialCompleted: boolean;
  unlockedLevelIds: readonly string[];
  stats: LocalStats;
  activeMatch: BenchmarkMatch | null;
}>;

export type LocalStoreErrorCode =
  | "CORRUPT_DATA"
  | "UNSUPPORTED_VERSION"
  | "UNSUPPORTED_RULES"
  | "LEVEL_UNAVAILABLE"
  | "LEVEL_LOCKED"
  | "TUTORIAL_REQUIRED"
  | "ACTIVE_MATCH_EXISTS"
  | "NO_ACTIVE_MATCH"
  | "MATCH_NOT_PLAYING"
  | "INVALID_SYMBOL"
  | "INVALID_MATCH_ID";

export class LocalStoreError extends Error {
  constructor(readonly code: LocalStoreErrorCode) {
    super(code);
    this.name = "LocalStoreError";
  }
}

const standardLevels = LEVELS.filter(
  (level) => level.progression === "standard",
);

export function createInitialAppData(): LocalAppData {
  return {
    schemaVersion: LOCAL_DATA_VERSION,
    tutorialCompleted: false,
    unlockedLevelIds: [],
    stats: { byLevel: {}, countedMatchIds: [] },
    activeMatch: null,
  };
}

export function parsePersistedAppData(serialized: string): LocalAppData {
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  return parseAppData(value);
}

export function parseAppData(value: unknown): LocalAppData {
  if (!isRecord(value)) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  if (value.schemaVersion !== LOCAL_DATA_VERSION) {
    throw new LocalStoreError(
      typeof value.schemaVersion === "number"
        ? "UNSUPPORTED_VERSION"
        : "CORRUPT_DATA",
    );
  }
  if (typeof value.tutorialCompleted !== "boolean") {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  const unlockedLevelIds = parseUniqueStrings(value.unlockedLevelIds);
  validateUnlockedLevels(value.tutorialCompleted, unlockedLevelIds);
  const stats = parseStats(value.stats);
  const activeMatch =
    value.activeMatch === null
      ? null
      : parseBenchmarkMatch(value.activeMatch, stats.countedMatchIds);
  const totalGamesPlayed = Object.values(stats.byLevel).reduce(
    (total, levelStats) => total + levelStats.gamesPlayed,
    0,
  );
  if (
    !Number.isSafeInteger(totalGamesPlayed) ||
    totalGamesPlayed > stats.countedMatchIds.length ||
    Object.entries(stats.byLevel).some(
      ([levelId, levelStats]) =>
        levelStats.gamesPlayed > 0 && !unlockedLevelIds.includes(levelId),
    ) ||
    (activeMatch && !unlockedLevelIds.includes(activeMatch.rulesId))
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  return {
    schemaVersion: LOCAL_DATA_VERSION,
    tutorialCompleted: value.tutorialCompleted,
    unlockedLevelIds,
    stats,
    activeMatch,
  };
}

export function completeTutorial(data: LocalAppData): LocalAppData {
  const firstLevel = standardLevels[0];
  if (!firstLevel) {
    throw new LocalStoreError("LEVEL_UNAVAILABLE");
  }

  const unlockedLevelIds = data.unlockedLevelIds.includes(firstLevel.id)
    ? data.unlockedLevelIds
    : [...data.unlockedLevelIds, firstLevel.id];
  return parseAppData({
    ...data,
    tutorialCompleted: true,
    unlockedLevelIds,
  });
}

export function startBenchmarkMatch(
  data: LocalAppData,
  rulesId: string,
  matchId: string,
  now: number,
  random: RandomSource,
): LocalAppData {
  const level = getStandardLevel(rulesId);
  if (!data.tutorialCompleted) {
    throw new LocalStoreError("TUTORIAL_REQUIRED");
  }
  if (!data.unlockedLevelIds.includes(rulesId)) {
    throw new LocalStoreError("LEVEL_LOCKED");
  }
  if (data.activeMatch?.status === "playing") {
    throw new LocalStoreError("ACTIVE_MATCH_EXISTS");
  }
  if (
    matchId.trim().length === 0 ||
    data.stats.countedMatchIds.includes(matchId)
  ) {
    throw new LocalStoreError("INVALID_MATCH_ID");
  }
  assertTimestamp(now);

  const activeMatch: BenchmarkMatch = {
    id: matchId,
    mode: "benchmark",
    rulesId: level.id,
    rulesVersion: level.version,
    secret: generateCode(level, random),
    guesses: [],
    scratchpad: {},
    status: "playing",
    startedAt: now,
    finishedAt: null,
  };
  return parseAppData({ ...data, activeMatch });
}

export function submitBenchmarkGuess(
  data: LocalAppData,
  code: string,
  now: number,
): LocalAppData {
  const match = getActiveMatch(data);
  if (match.status !== "playing") {
    throw new LocalStoreError("MATCH_NOT_PLAYING");
  }
  const rules = getMatchRules(match);
  assertNewGuess(code, rules, match.guesses);

  const clue = scoreGuess(match.secret, code, rules);
  const round = match.guesses.length + 1;
  const outcome = evaluateBenchmarkRound({ round, clue }, rules);
  const finishedAt = outcome.status === "playing" ? null : now;
  if (finishedAt !== null) {
    assertTimestamp(finishedAt);
  }

  const completedMatch: BenchmarkMatch = {
    ...match,
    guesses: [...match.guesses, { code, clue }],
    status: outcome.status,
    finishedAt,
  };
  const nextData: LocalAppData = { ...data, activeMatch: completedMatch };
  return outcome.status === "playing"
    ? parseAppData(nextData)
    : recordCompletedMatchOnce(nextData, completedMatch);
}

export function toggleScratchpadMark(
  data: LocalAppData,
  symbol: string,
): LocalAppData {
  const match = getActiveMatch(data);
  if (match.status !== "playing") {
    throw new LocalStoreError("MATCH_NOT_PLAYING");
  }
  const rules = getMatchRules(match);
  if (![...rules.alphabet].includes(symbol)) {
    throw new LocalStoreError("INVALID_SYMBOL");
  }

  const currentMark = match.scratchpad[symbol];
  const scratchpad = { ...match.scratchpad };
  if (currentMark === undefined) {
    scratchpad[symbol] = "possible";
  } else if (currentMark === "possible") {
    scratchpad[symbol] = "eliminated";
  } else {
    delete scratchpad[symbol];
  }

  return parseAppData({
    ...data,
    activeMatch: { ...match, scratchpad },
  });
}

export function abandonActiveMatch(
  data: LocalAppData,
  now: number,
): LocalAppData {
  const match = getActiveMatch(data);
  if (match.status !== "playing") {
    throw new LocalStoreError("MATCH_NOT_PLAYING");
  }
  assertTimestamp(now);
  return parseAppData({
    ...data,
    activeMatch: { ...match, status: "abandoned", finishedAt: now },
  });
}

export function recordActiveMatchResult(
  data: LocalAppData,
  matchId: string,
): LocalAppData {
  const match = getActiveMatch(data);
  if (match.id !== matchId) {
    throw new LocalStoreError("NO_ACTIVE_MATCH");
  }
  return recordCompletedMatchOnce(data, match);
}

export function resetLocalStats(data: LocalAppData): LocalAppData {
  return parseAppData({
    ...data,
    stats: {
      byLevel: {},
      countedMatchIds: data.stats.countedMatchIds,
    },
  });
}

function recordCompletedMatchOnce(
  data: LocalAppData,
  match: BenchmarkMatch,
): LocalAppData {
  if (match.status === "playing" || match.status === "abandoned") {
    throw new LocalStoreError("MATCH_NOT_PLAYING");
  }
  if (data.stats.countedMatchIds.includes(match.id)) {
    return data;
  }

  const level = getMatchRules(match);
  const previous = data.stats.byLevel[level.id] ?? emptyLevelStats();
  const solved = match.status === "won" || match.status === "draw";
  const nextStats: LevelStats = {
    gamesPlayed: previous.gamesPlayed + 1,
    wins: previous.wins + Number(match.status === "won"),
    draws: previous.draws + Number(match.status === "draw"),
    losses: previous.losses + Number(match.status === "lost"),
    bestSolvedAttempts: solved
      ? Math.min(previous.bestSolvedAttempts ?? Infinity, match.guesses.length)
      : previous.bestSolvedAttempts,
  };
  const unlockedLevelIds = unlockNextLevel(
    data.unlockedLevelIds,
    level,
    solved,
  );
  const nextData: LocalAppData = {
    ...data,
    unlockedLevelIds,
    stats: {
      byLevel: { ...data.stats.byLevel, [level.id]: nextStats },
      countedMatchIds: [...data.stats.countedMatchIds, match.id],
    },
  };
  return parseAppData(nextData);
}

function unlockNextLevel(
  unlockedLevelIds: readonly string[],
  level: LevelDefinition,
  completed: boolean,
): readonly string[] {
  if (!completed) {
    return unlockedLevelIds;
  }
  const currentIndex = standardLevels.findIndex(
    (candidate) => candidate.id === level.id,
  );
  const nextLevel = standardLevels[currentIndex + 1];
  if (!nextLevel || unlockedLevelIds.includes(nextLevel.id)) {
    return unlockedLevelIds;
  }
  return [...unlockedLevelIds, nextLevel.id];
}

function parseStats(value: unknown): LocalStats {
  if (!isRecord(value) || !isRecord(value.byLevel)) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  const countedMatchIds = parseUniqueStrings(value.countedMatchIds);
  const byLevel: Record<string, LevelStats> = {};

  for (const [levelId, statValue] of Object.entries(value.byLevel)) {
    const level = getStandardLevel(levelId);
    if (!level || !isRecord(statValue)) {
      throw new LocalStoreError("CORRUPT_DATA");
    }

    const { gamesPlayed, wins, draws, losses, bestSolvedAttempts } = statValue;
    if (
      !isNonNegativeInteger(gamesPlayed) ||
      !isNonNegativeInteger(wins) ||
      !isNonNegativeInteger(draws) ||
      !isNonNegativeInteger(losses) ||
      !Number.isSafeInteger(wins + draws + losses) ||
      gamesPlayed !== wins + draws + losses ||
      (bestSolvedAttempts !== null &&
        (!isPositiveInteger(bestSolvedAttempts) ||
          bestSolvedAttempts > level.soloPar)) ||
      (wins + draws === 0) !== (bestSolvedAttempts === null)
    ) {
      throw new LocalStoreError("CORRUPT_DATA");
    }

    byLevel[levelId] = {
      gamesPlayed,
      wins,
      draws,
      losses,
      bestSolvedAttempts,
    };
  }

  return { byLevel, countedMatchIds };
}

function parseBenchmarkMatch(
  value: unknown,
  countedMatchIds: readonly string[],
): BenchmarkMatch {
  if (!isRecord(value)) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  if (
    value.mode !== "benchmark" ||
    typeof value.rulesId !== "string" ||
    !isPositiveInteger(value.rulesVersion)
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  const level = getLevelDefinition(value.rulesId);
  if (
    !level ||
    level.progression !== "standard" ||
    value.rulesVersion !== level.version
  ) {
    throw new LocalStoreError("UNSUPPORTED_RULES");
  }
  if (
    typeof value.id !== "string" ||
    value.id.trim().length === 0 ||
    typeof value.secret !== "string" ||
    !isValidCode(value.secret, level) ||
    !isNonNegativeInteger(value.startedAt) ||
    !(value.finishedAt === null || isNonNegativeInteger(value.finishedAt)) ||
    !isBenchmarkStatus(value.status) ||
    !Array.isArray(value.guesses) ||
    !isRecord(value.scratchpad)
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  const guesses = parseGuessHistory(value.guesses, value.secret, level);
  if (guesses.length > level.soloPar) {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  const scratchpad: Record<string, ScratchMark> = {};
  const alphabet = [...level.alphabet];
  for (const [symbol, mark] of Object.entries(value.scratchpad)) {
    if (
      !alphabet.includes(symbol) ||
      (mark !== "possible" && mark !== "eliminated")
    ) {
      throw new LocalStoreError("CORRUPT_DATA");
    }
    scratchpad[symbol] = mark;
  }

  const lastOutcome =
    guesses.length === 0
      ? null
      : evaluateBenchmarkRound(
          { round: guesses.length, clue: guesses[guesses.length - 1]!.clue },
          level,
        );
  const isCounted = countedMatchIds.includes(value.id);
  const isTerminal = value.status !== "playing" && value.status !== "abandoned";
  if (
    value.startedAt > (value.finishedAt ?? value.startedAt) ||
    (value.status === "playing" &&
      (value.finishedAt !== null ||
        guesses.length >= level.soloPar ||
        (lastOutcome !== null && lastOutcome.status !== "playing") ||
        isCounted)) ||
    (value.status === "won" &&
      (lastOutcome?.status !== "won" || isCounted !== true)) ||
    (value.status === "draw" &&
      (lastOutcome?.status !== "draw" || isCounted !== true)) ||
    (value.status === "lost" &&
      (lastOutcome?.status !== "lost" || isCounted !== true)) ||
    (value.status === "abandoned" &&
      (value.finishedAt === null ||
        guesses.length >= level.soloPar ||
        (lastOutcome !== null && lastOutcome.status !== "playing") ||
        isCounted)) ||
    (isTerminal && value.finishedAt === null)
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }

  return {
    id: value.id,
    mode: "benchmark",
    rulesId: level.id,
    rulesVersion: level.version,
    secret: value.secret,
    guesses,
    scratchpad,
    status: value.status,
    startedAt: value.startedAt,
    finishedAt: value.finishedAt,
  };
}

function parseGuessHistory(
  value: readonly unknown[],
  secret: string,
  rules: LevelDefinition,
): GuessRecord[] {
  const guesses: GuessRecord[] = [];
  const codes = new Set<string>();

  for (const item of value) {
    if (!isRecord(item) || typeof item.code !== "string") {
      throw new LocalStoreError("CORRUPT_DATA");
    }
    const clue = parseClue(item.clue, rules);
    if (!isValidCode(item.code, rules) || codes.has(item.code)) {
      throw new LocalStoreError("CORRUPT_DATA");
    }
    const expectedClue = scoreGuess(secret, item.code, rules);
    if (
      clue.dead !== expectedClue.dead ||
      clue.injured !== expectedClue.injured
    ) {
      throw new LocalStoreError("CORRUPT_DATA");
    }
    if (
      guesses.length > 0 &&
      evaluateBenchmarkRound(
        { round: guesses.length, clue: guesses[guesses.length - 1]!.clue },
        rules,
      ).status !== "playing"
    ) {
      throw new LocalStoreError("CORRUPT_DATA");
    }
    codes.add(item.code);
    guesses.push({ code: item.code, clue });
  }
  return guesses;
}

function parseClue(value: unknown, rules: LevelDefinition): Clue {
  if (
    !isRecord(value) ||
    typeof value.dead !== "number" ||
    typeof value.injured !== "number"
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  const clue: Clue = { dead: value.dead, injured: value.injured };
  if (!isValidClue(clue, rules)) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  return clue;
}

function validateUnlockedLevels(
  tutorialCompleted: boolean,
  unlockedLevelIds: readonly string[],
): void {
  if (new Set(unlockedLevelIds).size !== unlockedLevelIds.length) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  const unlocked = new Set(unlockedLevelIds);
  if (
    unlockedLevelIds.some(
      (id) => !standardLevels.some((level) => level.id === id),
    ) ||
    (!tutorialCompleted && unlocked.size > 0) ||
    (tutorialCompleted &&
      standardLevels[0] &&
      !unlocked.has(standardLevels[0].id))
  ) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  for (let index = 1; index < standardLevels.length; index += 1) {
    const level = standardLevels[index];
    if (level && unlocked.has(level.id)) {
      const previousLevel = standardLevels[index - 1];
      if (previousLevel && !unlocked.has(previousLevel.id)) {
        throw new LocalStoreError("CORRUPT_DATA");
      }
    }
  }
}

function getStandardLevel(id: string): LevelDefinition {
  const level = getLevelDefinition(id);
  if (!level || level.progression !== "standard") {
    throw new LocalStoreError("LEVEL_UNAVAILABLE");
  }
  return level;
}

function getMatchRules(match: BenchmarkMatch): LevelDefinition {
  const level = getStandardLevel(match.rulesId);
  if (level.version !== match.rulesVersion) {
    throw new LocalStoreError("UNSUPPORTED_RULES");
  }
  return level;
}

function getActiveMatch(data: LocalAppData): BenchmarkMatch {
  if (!data.activeMatch) {
    throw new LocalStoreError("NO_ACTIVE_MATCH");
  }
  return data.activeMatch;
}

function emptyLevelStats(): LevelStats {
  return {
    gamesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    bestSolvedAttempts: null,
  };
}

function parseUniqueStrings(value: unknown): string[] {
  if (!isNonEmptyStringArray(value) || new Set(value).size !== value.length) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
  return value;
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) => typeof item === "string" && item.trim().length > 0,
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === "number" && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && typeof value === "number" && value > 0;
}

function isBenchmarkStatus(value: unknown): value is BenchmarkStatus {
  return (
    value === "playing" ||
    value === "won" ||
    value === "draw" ||
    value === "lost" ||
    value === "abandoned"
  );
}

function assertTimestamp(timestamp: number): void {
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
    throw new LocalStoreError("CORRUPT_DATA");
  }
}
