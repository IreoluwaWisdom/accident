import assert from "node:assert/strict";
import { test } from "node:test";

import {
  LEVELS,
  enumerateCodes,
  filterCandidates,
  scoreGuess,
} from "@accident/game-core";
import type { Code, Rules } from "@accident/game-core";

import {
  STRATEGY_VERSION,
  SolverError,
  createControlledDuelPlan,
  generateStrategyTree,
  getStrategyTemplates,
  selectMinimaxProbe,
  verifyControlledDuelPlan,
  verifyStrategyTemplate,
} from "../src/index.js";
import type { StrategyTemplate } from "../src/types.js";
import { STRATEGY_TEMPLATES } from "../src/templates.js";

function getRules(id: string): Rules {
  const rules = LEVELS.find((level) => level.id === id);
  if (!rules) {
    throw new Error(`Unknown test rules: ${id}`);
  }
  return rules;
}

function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function templateFor(rulesId: string): StrategyTemplate {
  const template = STRATEGY_TEMPLATES.find(
    (candidate) => candidate.rulesId === rulesId,
  );
  if (!template) {
    throw new Error(`Missing template for ${rulesId}`);
  }
  return template;
}

test("certifies the canonical 3-, 4- and 5-digit hard paths", () => {
  for (const id of ["digits-3", "digits-4", "digits-5"]) {
    const rules = getRules(id);
    const template = templateFor(id);
    verifyStrategyTemplate(template, rules);

    let candidates = enumerateCodes(rules);
    const candidateCounts = [candidates.length];
    const seen = new Set<Code>();
    for (let index = 0; index < template.probes.length; index += 1) {
      const probe = template.probes[index];
      assert.ok(probe);
      assert.equal(seen.has(probe), false);
      seen.add(probe);

      const clue = scoreGuess(template.target, probe, rules);
      candidates = filterCandidates(candidates, probe, clue, rules);
      candidateCounts.push(candidates.length);

      const round = index + 1;
      if (round < rules.soloPar) {
        assert.notEqual(probe, template.target);
        assert.ok(candidates.length < candidateCounts[index]!);
        if (round <= rules.soloPar - 2) {
          assert.ok(candidates.length >= 2);
        }
        if (round === rules.soloPar - 1) {
          assert.deepEqual(candidates, [template.target]);
        }
      } else {
        assert.equal(probe, template.target);
      }
    }

    assert.deepEqual(candidateCounts, template.candidateCounts);
    assert.equal(template.probes.length, rules.soloPar);
  }
});

test("hard-path probes follow the deterministic minimax tie-breaks", () => {
  for (const id of ["digits-3", "digits-4", "digits-5"]) {
    const rules = getRules(id);
    const template = templateFor(id);
    let candidates = enumerateCodes(rules);
    const previousGuesses: Code[] = [];

    for (const probe of template.probes) {
      assert.equal(
        selectMinimaxProbe(candidates, rules, previousGuesses),
        probe,
      );
      const clue = scoreGuess(template.target, probe, rules);
      candidates = filterCandidates(candidates, probe, clue, rules);
      previousGuesses.push(probe);
    }
  }
});

test("retains the PRD four-digit trace as a certified regression fixture", () => {
  const template = templateFor("digits-4");
  assert.equal(template.target, "9834");
  assert.deepEqual(template.probes, [
    "0123",
    "1456",
    "4207",
    "3761",
    "8690",
    "9348",
    "9834",
  ]);
  assert.deepEqual(
    template.candidateCounts,
    [5_040, 1_440, 378, 88, 18, 3, 1, 1],
  );
});

test("creates a valid bijective plan for every numeric secret", () => {
  for (const rules of LEVELS.filter(
    (level) => level.progression === "standard",
  )) {
    const template = templateFor(rules.id);
    for (const [index, humanSecret] of enumerateCodes(rules).entries()) {
      const plan = createControlledDuelPlan(
        rules,
        humanSecret,
        makeRandom(index + 1),
      );
      verifyControlledDuelPlan(rules, humanSecret, plan);

      assert.equal(plan.finishRound, rules.soloPar);
      assert.equal(plan.probes.length, rules.soloPar);
      assert.equal(plan.probes.at(-1), humanSecret);
      assert.equal(new Set(plan.probes).size, plan.probes.length);

      const mapping = new Map<string, string>();
      const reverseMapping = new Map<string, string>();
      const canonicalCodes = [template.target, ...template.probes];
      const mappedCodes = [humanSecret, ...plan.probes];
      for (
        let codeIndex = 0;
        codeIndex < canonicalCodes.length;
        codeIndex += 1
      ) {
        const canonical = [...canonicalCodes[codeIndex]!];
        const mapped = [...mappedCodes[codeIndex]!];
        for (
          let symbolIndex = 0;
          symbolIndex < canonical.length;
          symbolIndex += 1
        ) {
          const source = canonical[symbolIndex]!;
          const destination = mapped[symbolIndex]!;
          assert.equal(
            mapping.get(source) === undefined ||
              mapping.get(source) === destination,
            true,
          );
          assert.equal(
            reverseMapping.get(destination) === undefined ||
              reverseMapping.get(destination) === source,
            true,
          );
          mapping.set(source, destination);
          reverseMapping.set(destination, source);
        }
      }
      assert.equal(mapping.size, [...rules.alphabet].length);
      assert.equal(reverseMapping.size, [...rules.alphabet].length);

      for (let round = 0; round < plan.probes.length; round += 1) {
        assert.deepEqual(
          scoreGuess(humanSecret, plan.probes[round]!, rules),
          scoreGuess(template.target, template.probes[round]!, rules),
        );
        if (round < plan.probes.length - 1) {
          assert.notEqual(plan.probes[round], humanSecret);
        }
      }
    }
  }
});

test("selects deterministic minimax probes and builds a bounded tree", () => {
  const rules: Rules = {
    id: "small-test",
    version: 1,
    length: 2,
    alphabet: "0123",
    soloPar: 4,
    friendMaxRounds: 4,
  };
  const candidates = enumerateCodes(rules);
  const firstProbe = selectMinimaxProbe(candidates, rules);
  assert.equal(firstProbe, "01");
  assert.equal(selectMinimaxProbe(candidates, rules), firstProbe);

  const tree = generateStrategyTree(rules, { maxDepth: 2, maxNodes: 10 });
  assert.equal(tree.guess, firstProbe);
  assert.equal(tree.candidateCount, candidates.length);
  assert.ok(tree.branches.length > 1);
  const children = tree.branches.flatMap((branch) =>
    branch.child ? [branch.child] : [],
  );
  assert.ok(children.length > 0);
  assert.ok(
    children.every((child) =>
      child.branches.every((branch) => branch.child === null),
    ),
  );
});

test("rejects malformed templates, plans, secrets and random sources", () => {
  const rules = getRules("digits-3");
  const template = templateFor(rules.id);
  const malformedTemplate: StrategyTemplate = {
    ...template,
    probes: [...template.probes.slice(0, -1), "123"],
  };
  assert.throws(
    () => verifyStrategyTemplate(malformedTemplate, rules),
    (error: unknown) =>
      error instanceof SolverError && error.code === "INVALID_TEMPLATE",
  );

  const plan = createControlledDuelPlan(rules, "123", () => 0.5);
  assert.throws(
    () =>
      verifyControlledDuelPlan(rules, "123", {
        ...plan,
        probes: [...plan.probes.slice(0, -1), "124"],
      }),
    (error: unknown) =>
      error instanceof SolverError && error.code === "INVALID_PLAN",
  );
  assert.throws(
    () => createControlledDuelPlan(rules, "11", () => 0.5),
    (error: unknown) =>
      error instanceof SolverError && error.code === "INVALID_CODE",
  );
  assert.throws(
    () => createControlledDuelPlan(rules, "123", () => 1),
    (error: unknown) =>
      error instanceof SolverError && error.code === "INVALID_RANDOM_SOURCE",
  );
  assert.equal(STRATEGY_VERSION, template.strategyVersion);
  assert.equal(getStrategyTemplates(getRules("mixed-4")).length, 0);
});
