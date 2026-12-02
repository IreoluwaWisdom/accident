import type { Clue, Code, Rules } from "@accident/game-core";

export type StrategyTemplate = Readonly<{
  rulesId: string;
  rulesVersion: number;
  strategyVersion: string;
  target: Code;
  probes: readonly Code[];
  candidateCounts: readonly number[];
}>;

export type ControlledDuelPlan = Readonly<{
  rulesId: string;
  rulesVersion: number;
  strategyVersion: string;
  finishRound: number;
  probes: readonly Code[];
}>;

export type StrategyTreeBranch = Readonly<{
  clue: Clue;
  candidateCount: number;
  child: StrategyTreeNode | null;
}>;

export type StrategyTreeNode = Readonly<{
  guess: Code;
  candidateCount: number;
  branches: readonly StrategyTreeBranch[];
}>;

export type ControlledDuelPlanner = Readonly<{
  createPlan(
    rules: Rules,
    humanSecret: Code,
    random: () => number,
  ): ControlledDuelPlan;
}>;
