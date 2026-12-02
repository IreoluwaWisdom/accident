import type { StrategyTemplate } from "./types.js";

export const STRATEGY_VERSION = "minimax-v1";

export const STRATEGY_TEMPLATES: readonly StrategyTemplate[] = Object.freeze([
  Object.freeze({
    rulesId: "digits-3",
    rulesVersion: 1,
    strategyVersion: STRATEGY_VERSION,
    target: "049",
    probes: Object.freeze(["012", "023", "045", "647", "048", "049"]),
    candidateCounts: Object.freeze([720, 126, 36, 8, 2, 1, 1]),
  }),
  Object.freeze({
    rulesId: "digits-4",
    rulesVersion: 1,
    strategyVersion: STRATEGY_VERSION,
    target: "9834",
    probes: Object.freeze([
      "0123",
      "1456",
      "4207",
      "3761",
      "8690",
      "9348",
      "9834",
    ]),
    candidateCounts: Object.freeze([5_040, 1_440, 378, 88, 18, 3, 1, 1]),
  }),
  Object.freeze({
    rulesId: "digits-5",
    rulesVersion: 1,
    strategyVersion: STRATEGY_VERSION,
    target: "95183",
    probes: Object.freeze([
      "01234",
      "12567",
      "53076",
      "86910",
      "79851",
      "37198",
      "95183",
    ]),
    candidateCounts: Object.freeze([30_240, 7_800, 1_776, 328, 54, 7, 1, 1]),
  }),
]);
