import {
  enumerateCodes,
  filterCandidates,
  isSolved,
  isValidCode,
  isValidRules,
  scoreGuess,
} from "@accident/game-core";
import type { Clue, Code, RandomSource, Rules } from "@accident/game-core";

import { STRATEGY_TEMPLATES, STRATEGY_VERSION } from "./templates";
import type {
  ControlledDuelPlan,
  StrategyTemplate,
  StrategyTreeNode,
} from "./types.js";

export { STRATEGY_VERSION };
export type {
  ControlledDuelPlan,
  ControlledDuelPlanner,
  StrategyTemplate,
  StrategyTreeBranch,
  StrategyTreeNode,
} from "./types.js";

export const SOLVER_API_VERSION = 2 as const;

export type SolverErrorCode =
  | "INVALID_RULES"
  | "INVALID_CODE"
  | "INVALID_CANDIDATES"
  | "INVALID_TEMPLATE"
  | "TEMPLATE_NOT_FOUND"
  | "INVALID_PLAN"
  | "INVALID_RANDOM_SOURCE"
  | "UNSUPPORTED_ALPHABET"
  | "SEARCH_LIMIT_EXCEEDED";

export class SolverError extends Error {
  constructor(readonly code: SolverErrorCode) {
    super(code);
    this.name = "SolverError";
  }
}

type CodeSpace = Readonly<{
  codes: readonly Code[];
  indexes: ReadonlyMap<Code, number>;
  symbols: Uint8Array;
  masks: Uint32Array;
  length: number;
  multiplier: number;
}>;

type CandidatePartition = Readonly<{
  clue: Clue;
  candidates: readonly Code[];
}>;

const codeSpaces = new Map<string, CodeSpace>();

export function getStrategyTemplates(
  rules: Rules,
): readonly StrategyTemplate[] {
  assertRules(rules);
  return STRATEGY_TEMPLATES.filter(
    (template) =>
      template.rulesId === rules.id &&
      template.rulesVersion === rules.version &&
      template.probes.length === rules.soloPar,
  );
}

export function verifyStrategyTemplate(
  template: StrategyTemplate,
  rules: Rules,
): void {
  assertRules(rules);
  if (
    template.rulesId !== rules.id ||
    template.rulesVersion !== rules.version ||
    template.strategyVersion !== STRATEGY_VERSION ||
    !isValidCode(template.target, rules) ||
    template.probes.length !== rules.soloPar ||
    template.candidateCounts.length !== template.probes.length + 1
  ) {
    throw new SolverError("INVALID_TEMPLATE");
  }

  let candidates = enumerateCodes(rules);
  const seenProbes = new Set<Code>();
  if (template.candidateCounts[0] !== candidates.length) {
    throw new SolverError("INVALID_TEMPLATE");
  }

  for (let index = 0; index < template.probes.length; index += 1) {
    const probe = template.probes[index];
    if (
      probe === undefined ||
      !isValidCode(probe, rules) ||
      seenProbes.has(probe)
    ) {
      throw new SolverError("INVALID_TEMPLATE");
    }
    seenProbes.add(probe);

    const round = index + 1;
    const clue = scoreGuess(template.target, probe, rules);
    const previousCount = candidates.length;
    candidates = filterCandidates(candidates, probe, clue, rules);

    if (
      candidates.length === 0 ||
      !candidates.includes(template.target) ||
      template.candidateCounts[round] !== candidates.length
    ) {
      throw new SolverError("INVALID_TEMPLATE");
    }
    if (round < rules.soloPar) {
      if (probe === template.target || candidates.length >= previousCount) {
        throw new SolverError("INVALID_TEMPLATE");
      }
      if (round <= rules.soloPar - 2 && candidates.length < 2) {
        throw new SolverError("INVALID_TEMPLATE");
      }
      if (
        round === rules.soloPar - 1 &&
        (candidates.length !== 1 || candidates[0] !== template.target)
      ) {
        throw new SolverError("INVALID_TEMPLATE");
      }
    } else if (probe !== template.target || !isSolved(clue, rules)) {
      throw new SolverError("INVALID_TEMPLATE");
    }
  }

  if (candidates.length !== 1 || candidates[0] !== template.target) {
    throw new SolverError("INVALID_TEMPLATE");
  }
}

export function selectMinimaxProbe(
  candidates: readonly Code[],
  rules: Rules,
  previousGuesses: readonly Code[] = [],
): Code {
  const space = getCodeSpace(rules);
  if (candidates.length === 0) {
    throw new SolverError("INVALID_CANDIDATES");
  }

  const candidateIndexes = getIndexes(candidates, space);
  const candidateFlags = new Uint8Array(space.codes.length);
  for (const index of candidateIndexes) {
    candidateFlags[index] = 1;
  }

  const excluded = new Set<number>();
  for (const guess of previousGuesses) {
    const index = space.indexes.get(guess);
    if (index === undefined) {
      throw new SolverError("INVALID_CODE");
    }
    excluded.add(index);
  }

  if (candidateIndexes.length === 1 && !excluded.has(candidateIndexes[0]!)) {
    return space.codes[candidateIndexes[0]!]!;
  }

  if (candidateIndexes.length === space.codes.length) {
    const firstAvailable = space.codes.findIndex(
      (_code, index) => !excluded.has(index),
    );
    if (firstAvailable < 0) {
      throw new SolverError("INVALID_CANDIDATES");
    }
    return space.codes[firstAvailable]!;
  }

  const histogramSize = (rules.length + 1) ** 2;
  let bestIndex = -1;
  let bestLargestPartition = Number.POSITIVE_INFINITY;
  let bestSquaredPartitions = Number.POSITIVE_INFINITY;
  let bestCandidatePreference = 2;

  for (let probeIndex = 0; probeIndex < space.codes.length; probeIndex += 1) {
    if (excluded.has(probeIndex)) {
      continue;
    }

    const histogram = new Uint32Array(histogramSize);
    for (const candidateIndex of candidateIndexes) {
      const feedback = fastFeedback(probeIndex, candidateIndex, space);
      histogram[feedback] = histogram[feedback]! + 1;
    }

    let largestPartition = 0;
    let squaredPartitions = 0;
    for (const count of histogram) {
      if (count > 0) {
        largestPartition = Math.max(largestPartition, count);
        squaredPartitions += count * count;
      }
    }

    const candidatePreference = candidateFlags[probeIndex] === 1 ? 0 : 1;
    if (
      largestPartition < bestLargestPartition ||
      (largestPartition === bestLargestPartition &&
        squaredPartitions < bestSquaredPartitions) ||
      (largestPartition === bestLargestPartition &&
        squaredPartitions === bestSquaredPartitions &&
        candidatePreference < bestCandidatePreference) ||
      (largestPartition === bestLargestPartition &&
        squaredPartitions === bestSquaredPartitions &&
        candidatePreference === bestCandidatePreference &&
        (bestIndex < 0 || probeIndex < bestIndex))
    ) {
      bestIndex = probeIndex;
      bestLargestPartition = largestPartition;
      bestSquaredPartitions = squaredPartitions;
      bestCandidatePreference = candidatePreference;
    }
  }

  if (bestIndex < 0) {
    throw new SolverError("INVALID_CANDIDATES");
  }
  return space.codes[bestIndex]!;
}

export function generateStrategyTree(
  rules: Rules,
  options: Readonly<{ maxDepth?: number; maxNodes?: number }> = {},
): StrategyTreeNode {
  assertRules(rules);
  const maxDepth = options.maxDepth ?? rules.soloPar;
  const maxNodes = options.maxNodes ?? 10_000;
  if (
    !Number.isSafeInteger(maxDepth) ||
    maxDepth < 1 ||
    !Number.isSafeInteger(maxNodes) ||
    maxNodes < 1
  ) {
    throw new SolverError("INVALID_CANDIDATES");
  }

  let nodesCreated = 0;
  const allCodes = enumerateCodes(rules);

  function build(
    candidates: readonly Code[],
    depth: number,
    previousGuesses: readonly Code[],
  ): StrategyTreeNode {
    nodesCreated += 1;
    if (nodesCreated > maxNodes) {
      throw new SolverError("SEARCH_LIMIT_EXCEEDED");
    }

    const guess = selectMinimaxProbe(candidates, rules, previousGuesses);
    const partitions = partitionCandidates(candidates, guess, rules);
    const branches = partitions.map(({ clue, candidates: partition }) => ({
      clue,
      candidateCount: partition.length,
      child:
        isSolved(clue, rules) || depth >= maxDepth
          ? null
          : build(partition, depth + 1, [...previousGuesses, guess]),
    }));

    return {
      guess,
      candidateCount: candidates.length,
      branches,
    };
  }

  return build(allCodes, 1, []);
}

export function createControlledDuelPlan(
  rules: Rules,
  humanSecret: Code,
  random: RandomSource = Math.random,
): ControlledDuelPlan {
  assertRules(rules);
  if (!isValidCode(humanSecret, rules)) {
    throw new SolverError("INVALID_CODE");
  }

  const templates = getStrategyTemplates(rules);
  if (templates.length === 0) {
    throw new SolverError("TEMPLATE_NOT_FOUND");
  }
  const template = templates[sampleIndex(random, templates.length)]!;
  const mapping = createSymbolMapping(
    template.target,
    humanSecret,
    rules,
    random,
  );
  const plan: ControlledDuelPlan = {
    rulesId: rules.id,
    rulesVersion: rules.version,
    strategyVersion: template.strategyVersion,
    finishRound: template.probes.length,
    probes: template.probes.map((probe) => mapCode(probe, mapping)),
  };
  verifyControlledDuelPlan(rules, humanSecret, plan);
  return plan;
}

export function verifyControlledDuelPlan(
  rules: Rules,
  humanSecret: Code,
  plan: ControlledDuelPlan,
): void {
  assertRules(rules);
  if (
    !isValidCode(humanSecret, rules) ||
    plan.rulesId !== rules.id ||
    plan.rulesVersion !== rules.version ||
    plan.strategyVersion !== STRATEGY_VERSION ||
    plan.finishRound !== rules.soloPar ||
    plan.probes.length !== rules.soloPar
  ) {
    throw new SolverError("INVALID_PLAN");
  }

  const templates = getStrategyTemplates(rules);
  for (const template of templates) {
    const mapping = new Map<string, string>();
    let validMapping = addMappedCode(template.target, humanSecret, mapping);
    for (
      let index = 0;
      validMapping && index < template.probes.length;
      index += 1
    ) {
      const canonicalProbe = template.probes[index];
      const planProbe = plan.probes[index];
      if (
        canonicalProbe === undefined ||
        planProbe === undefined ||
        !isValidCode(planProbe, rules)
      ) {
        validMapping = false;
        break;
      }
      validMapping = addMappedCode(canonicalProbe, planProbe, mapping);
    }

    const alphabet = [...rules.alphabet];
    const mappedSymbols = new Set(mapping.values());
    if (
      !validMapping ||
      mapping.size !== alphabet.length ||
      mappedSymbols.size !== alphabet.length ||
      alphabet.some((symbol) => !mapping.has(symbol))
    ) {
      continue;
    }

    const expectedProbes = template.probes.map((probe) =>
      mapCode(probe, mapping),
    );
    if (
      expectedProbes.every((probe, index) => probe === plan.probes[index]) &&
      plan.probes.at(-1) === humanSecret &&
      new Set(plan.probes).size === plan.probes.length
    ) {
      return;
    }
  }

  throw new SolverError("INVALID_PLAN");
}

function assertRules(rules: Rules): void {
  if (!isValidRules(rules)) {
    throw new SolverError("INVALID_RULES");
  }
}

function getCodeSpace(rules: Rules): CodeSpace {
  assertRules(rules);
  const key = `${rules.id}@${rules.version}:${rules.length}:${rules.alphabet}`;
  const cached = codeSpaces.get(key);
  if (cached) {
    return cached;
  }

  const alphabet = [...rules.alphabet];
  if (alphabet.length > 32) {
    throw new SolverError("UNSUPPORTED_ALPHABET");
  }
  const codes = enumerateCodes(rules);
  const symbolIndexes = new Map(
    alphabet.map((symbol, index) => [symbol, index]),
  );
  const symbols = new Uint8Array(codes.length * rules.length);
  const masks = new Uint32Array(codes.length);
  const indexes = new Map<Code, number>();

  for (let codeIndex = 0; codeIndex < codes.length; codeIndex += 1) {
    const code = codes[codeIndex]!;
    indexes.set(code, codeIndex);
    const codeSymbols = [...code];
    let mask = 0;
    for (let position = 0; position < codeSymbols.length; position += 1) {
      const symbolIndex = symbolIndexes.get(codeSymbols[position]!);
      if (symbolIndex === undefined) {
        throw new SolverError("INVALID_CODE");
      }
      symbols[codeIndex * rules.length + position] = symbolIndex;
      mask = (mask | (1 << symbolIndex)) >>> 0;
    }
    masks[codeIndex] = mask;
  }

  const space: CodeSpace = {
    codes,
    indexes,
    symbols,
    masks,
    length: rules.length,
    multiplier: rules.length + 1,
  };
  codeSpaces.set(key, space);
  return space;
}

function getIndexes(codes: readonly Code[], space: CodeSpace): number[] {
  const seen = new Set<number>();
  const indexes: number[] = [];
  for (const code of codes) {
    const index = space.indexes.get(code);
    if (index === undefined) {
      throw new SolverError("INVALID_CODE");
    }
    if (seen.has(index)) {
      throw new SolverError("INVALID_CANDIDATES");
    }
    seen.add(index);
    indexes.push(index);
  }
  return indexes;
}

function fastFeedback(
  probeIndex: number,
  candidateIndex: number,
  space: CodeSpace,
): number {
  let dead = 0;
  const probeOffset = probeIndex * space.length;
  const candidateOffset = candidateIndex * space.length;
  for (let position = 0; position < space.length; position += 1) {
    if (
      space.symbols[probeOffset + position] ===
      space.symbols[candidateOffset + position]
    ) {
      dead += 1;
    }
  }

  const common = bitCount32(
    (space.masks[probeIndex]! & space.masks[candidateIndex]!) >>> 0,
  );
  return dead * space.multiplier + common - dead;
}

function bitCount32(value: number): number {
  let bits = value >>> 0;
  bits -= (bits >>> 1) & 0x55555555;
  bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
  bits = (bits + (bits >>> 4)) & 0x0f0f0f0f;
  return Math.imul(bits, 0x01010101) >>> 24;
}

function partitionCandidates(
  candidates: readonly Code[],
  probe: Code,
  rules: Rules,
): CandidatePartition[] {
  const partitions = new Map<string, { clue: Clue; candidates: Code[] }>();
  for (const candidate of candidates) {
    const clue = scoreGuess(candidate, probe, rules);
    const key = `${clue.dead}:${clue.injured}`;
    let partition = partitions.get(key);
    if (!partition) {
      partition = { clue, candidates: [] };
      partitions.set(key, partition);
    }
    partition.candidates.push(candidate);
  }

  return [...partitions.values()].sort(
    (left, right) =>
      left.clue.dead - right.clue.dead ||
      left.clue.injured - right.clue.injured,
  );
}

function createSymbolMapping(
  canonicalTarget: Code,
  humanSecret: Code,
  rules: Rules,
  random: RandomSource,
): ReadonlyMap<string, string> {
  const mapping = new Map<string, string>();
  if (!addMappedCode(canonicalTarget, humanSecret, mapping)) {
    throw new SolverError("INVALID_PLAN");
  }

  const alphabet = [...rules.alphabet];
  const usedTargets = new Set(mapping.values());
  const remainingSources = alphabet.filter((symbol) => !mapping.has(symbol));
  const remainingTargets = alphabet.filter(
    (symbol) => !usedTargets.has(symbol),
  );

  for (let index = remainingTargets.length - 1; index > 0; index -= 1) {
    const swapIndex = sampleIndex(random, index + 1);
    [remainingTargets[index], remainingTargets[swapIndex]] = [
      remainingTargets[swapIndex]!,
      remainingTargets[index]!,
    ];
  }
  for (let index = 0; index < remainingSources.length; index += 1) {
    mapping.set(remainingSources[index]!, remainingTargets[index]!);
  }
  return mapping;
}

function addMappedCode(
  source: Code,
  destination: Code,
  mapping: Map<string, string>,
): boolean {
  const reverse = new Map(
    [...mapping.entries()].map(([from, to]) => [to, from]),
  );
  const sourceSymbols = [...source];
  const destinationSymbols = [...destination];
  if (sourceSymbols.length !== destinationSymbols.length) {
    return false;
  }
  for (let index = 0; index < sourceSymbols.length; index += 1) {
    const from = sourceSymbols[index]!;
    const to = destinationSymbols[index]!;
    const existing = mapping.get(from);
    const existingSource = reverse.get(to);
    if (
      (existing !== undefined && existing !== to) ||
      (existingSource !== undefined && existingSource !== from)
    ) {
      return false;
    }
    mapping.set(from, to);
    reverse.set(to, from);
  }
  return true;
}

function mapCode(code: Code, mapping: ReadonlyMap<string, string>): Code {
  const mapped = [...code].map((symbol) => mapping.get(symbol));
  if (mapped.some((symbol) => symbol === undefined)) {
    throw new SolverError("INVALID_PLAN");
  }
  return mapped.join("");
}

function sampleIndex(random: RandomSource, upperBound: number): number {
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new SolverError("INVALID_RANDOM_SOURCE");
  }
  return Math.floor(sample * upperBound);
}
