import assert from "node:assert/strict";
import { test } from "node:test";

import { GameError, LEVELS, enumerateCodes } from "@accident/game-core";

import {
  LOCAL_DATA_KEY,
  LocalStoreError,
  parsePersistedAppData,
} from "../src/features/local/local-data";
import type { ControlledMatch } from "../src/features/local/local-data";
import type { LocalStorage } from "../src/features/local/local-store";
import { LocalGameStore } from "../src/features/local/local-store";

class MemoryStorage implements LocalStorage {
  private readonly values = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  seed(key: string, value: string): void {
    this.values.set(key, value);
  }

  value(key: string): string | null {
    return this.values.get(key) ?? null;
  }
}

function createStore(storage: MemoryStorage): LocalGameStore {
  let timestamp = 1_000;
  let id = 0;
  return new LocalGameStore(storage, {
    now: () => timestamp++,
    random: () => 0.5,
    createMatchId: () => `test-match-${++id}`,
  });
}

async function createReadyStore(
  storage = new MemoryStorage(),
): Promise<{ storage: MemoryStorage; store: LocalGameStore }> {
  const store = createStore(storage);
  await store.load();
  await store.finishTutorial();
  return { storage, store };
}

function getActiveMatch(store: LocalGameStore) {
  const match = store.getSnapshot().data?.activeMatch;
  if (!match || match.mode !== "benchmark") {
    throw new Error("Expected an active benchmark match");
  }
  return match;
}

function getControlledMatch(store: LocalGameStore): ControlledMatch {
  const match = store.getSnapshot().data?.activeMatch;
  if (!match || match.mode !== "controlled") {
    throw new Error("Expected an active controlled match");
  }
  return match;
}

function getDigitsThree() {
  const level = LEVELS.find((candidate) => candidate.id === "digits-3");
  if (!level) {
    throw new Error("Missing digits-3 level");
  }
  return level;
}

test("persists and resumes the same benchmark secret and guess history", async () => {
  const { storage, store } = await createReadyStore();
  await store.startBenchmark("digits-3");
  const firstMatch = getActiveMatch(store);
  const firstGuess = enumerateCodes(getDigitsThree()).find(
    (code) => code !== firstMatch.secret,
  );
  assert.ok(firstGuess);
  await store.submitGuess(firstGuess);

  const resumedStore = createStore(storage);
  const resumedData = await resumedStore.load();
  assert.deepEqual(resumedData.activeMatch, getActiveMatch(store));
  assert.equal(resumedData.activeMatch?.secret, firstMatch.secret);
  assert.equal(resumedData.activeMatch?.guesses.length, 1);
});

test("migrates a schema v1 active benchmark without changing its progress", async () => {
  const { store } = await createReadyStore();
  await store.startBenchmark("digits-3");
  const initialMatch = getActiveMatch(store);
  const firstGuess = enumerateCodes(getDigitsThree()).find(
    (code) => code !== initialMatch.secret,
  );
  assert.ok(firstGuess);
  await store.submitGuess(firstGuess);
  const activeMatch = getActiveMatch(store);
  const data = store.getSnapshot().data;
  assert.ok(data);
  const { mode, ...legacyMatch } = activeMatch;
  assert.equal(mode, "benchmark");
  const legacySave = JSON.stringify({
    ...data,
    schemaVersion: 1,
    activeMatch: legacyMatch,
  });
  const storage = new MemoryStorage();
  storage.seed(LOCAL_DATA_KEY, legacySave);

  const migratedStore = createStore(storage);
  const migrated = await migratedStore.load();
  assert.equal(migrated.schemaVersion, 2);
  assert.deepEqual(migrated.activeMatch, activeMatch);
  const savedValue = storage.value(LOCAL_DATA_KEY);
  assert.ok(savedValue);
  assert.equal(savedValue.includes('"schemaVersion":2'), true);
});

test("requires tutorial completion and progression unlocks before starting", async () => {
  const store = createStore(new MemoryStorage());
  await store.load();
  await assert.rejects(store.startBenchmark("digits-3"), (error: unknown) => {
    return (
      error instanceof LocalStoreError && error.code === "TUTORIAL_REQUIRED"
    );
  });
  await store.finishTutorial();
  await assert.rejects(store.startBenchmark("digits-4"), (error: unknown) => {
    return error instanceof LocalStoreError && error.code === "LEVEL_LOCKED";
  });
});

test("counts a completed match once and preserves unlocks when stats reset", async () => {
  const { store } = await createReadyStore();
  await store.startBenchmark("digits-3");
  const match = getActiveMatch(store);
  await store.submitGuess(match.secret);

  const completed = store.getSnapshot().data;
  assert.ok(completed);
  assert.equal(completed.activeMatch?.status, "won");
  assert.deepEqual(completed.stats.byLevel["digits-3"], {
    gamesPlayed: 1,
    wins: 1,
    draws: 0,
    losses: 0,
    bestSolvedAttempts: 1,
  });
  assert.ok(completed.unlockedLevelIds.includes("digits-4"));

  await store.recordMatchResult(match.id);
  assert.equal(
    store.getSnapshot().data?.stats.byLevel["digits-3"]?.gamesPlayed,
    1,
  );

  await store.resetStats();
  const reset = store.getSnapshot().data;
  assert.ok(reset);
  assert.deepEqual(reset.stats.byLevel, {});
  assert.ok(reset.stats.countedMatchIds.includes(match.id));
  assert.deepEqual(reset.unlockedLevelIds, ["digits-3", "digits-4"]);
  await store.recordMatchResult(match.id);
  assert.deepEqual(store.getSnapshot().data?.stats.byLevel, {});
});

test("records a draw on par and a loss when par is exhausted", async () => {
  const level = getDigitsThree();
  const candidates = enumerateCodes(level);

  const drawSetup = await createReadyStore();
  await drawSetup.store.startBenchmark(level.id);
  const drawMatch = getActiveMatch(drawSetup.store);
  const wrongCodes = candidates
    .filter((code) => code !== drawMatch.secret)
    .slice(0, level.soloPar - 1);
  for (const code of wrongCodes) {
    await drawSetup.store.submitGuess(code);
  }
  await drawSetup.store.submitGuess(drawMatch.secret);
  assert.equal(getActiveMatch(drawSetup.store).status, "draw");
  assert.equal(
    drawSetup.store.getSnapshot().data?.stats.byLevel[level.id]?.draws,
    1,
  );

  const lossSetup = await createReadyStore();
  await lossSetup.store.startBenchmark(level.id);
  const lossMatch = getActiveMatch(lossSetup.store);
  const allWrongCodes = candidates
    .filter((code) => code !== lossMatch.secret)
    .slice(0, level.soloPar);
  for (const code of allWrongCodes) {
    await lossSetup.store.submitGuess(code);
  }
  assert.equal(getActiveMatch(lossSetup.store).status, "lost");
  assert.equal(
    lossSetup.store.getSnapshot().data?.stats.byLevel[level.id]?.losses,
    1,
  );
});

test("rejects duplicate guesses and cycles scratchpad marks", async () => {
  const { store } = await createReadyStore();
  await store.startBenchmark("digits-3");
  const match = getActiveMatch(store);
  const firstGuess = enumerateCodes(getDigitsThree()).find(
    (code) => code !== match.secret,
  );
  assert.ok(firstGuess);
  const simultaneousSubmissions = await Promise.allSettled([
    store.submitGuess(firstGuess),
    store.submitGuess(firstGuess),
  ]);
  assert.equal(
    simultaneousSubmissions.filter((result) => result.status === "fulfilled")
      .length,
    1,
  );
  await assert.rejects(store.submitGuess(firstGuess), (error: unknown) => {
    return error instanceof GameError && error.code === "DUPLICATE_GUESS";
  });

  await store.toggleScratchpad("0");
  assert.equal(getActiveMatch(store).scratchpad["0"], "possible");
  await store.toggleScratchpad("0");
  assert.equal(getActiveMatch(store).scratchpad["0"], "eliminated");
  await store.toggleScratchpad("0");
  assert.equal(getActiveMatch(store).scratchpad["0"], undefined);
});

test("marks a quit match abandoned without recording a competitive result", async () => {
  const { storage, store } = await createReadyStore();
  await store.startBenchmark("digits-3");
  await store.abandonMatch();

  const abandoned = store.getSnapshot().data;
  assert.equal(abandoned?.activeMatch?.status, "abandoned");
  assert.deepEqual(abandoned?.stats.byLevel, {});

  const resumedStore = createStore(storage);
  const resumed = await resumedStore.load();
  assert.equal(resumed.activeMatch?.status, "abandoned");
  assert.deepEqual(resumed.stats.byLevel, {});
});

test("plays controlled wins, draws, and losses with truthful bot rounds", async () => {
  const level = getDigitsThree();
  const candidates = enumerateCodes(level);

  const winSetup = await createReadyStore();
  await winSetup.store.startControlled(level.id, "012");
  const winningMatch = getControlledMatch(winSetup.store);
  assert.equal(winningMatch.plan.finishRound, level.soloPar);
  assert.equal(winningMatch.plan.probes.at(-1), winningMatch.humanSecret);
  assert.notEqual(winningMatch.plan.probes[0], winningMatch.humanSecret);
  assert.ok(
    winningMatch.plan.probes
      .slice(0, -1)
      .every((probe) => probe !== winningMatch.humanSecret),
  );
  await winSetup.store.submitGuess(winningMatch.computerSecret);
  assert.equal(getControlledMatch(winSetup.store).status, "won");
  assert.equal(
    winSetup.store.getSnapshot().data?.stats.byLevel[level.id]?.wins,
    1,
  );

  const drawSetup = await createReadyStore();
  await drawSetup.store.startControlled(level.id, "012");
  const drawMatch = getControlledMatch(drawSetup.store);
  const drawGuesses = candidates
    .filter((code) => code !== drawMatch.computerSecret)
    .slice(0, level.soloPar - 1);
  for (const code of drawGuesses) {
    await drawSetup.store.submitGuess(code);
  }
  await drawSetup.store.submitGuess(drawMatch.computerSecret);
  const drawnMatch = getControlledMatch(drawSetup.store);
  assert.equal(drawnMatch.status, "draw");
  assert.equal(drawnMatch.rounds.at(-1)?.botGuess, drawMatch.humanSecret);
  assert.deepEqual(
    drawnMatch.rounds.map((round) => round.botGuess),
    drawMatch.plan.probes,
  );
  assert.equal(
    drawSetup.store.getSnapshot().data?.stats.byLevel[level.id]?.draws,
    1,
  );

  const lossSetup = await createReadyStore();
  await lossSetup.store.startControlled(level.id, "012");
  const lossMatch = getControlledMatch(lossSetup.store);
  const losingGuesses = candidates
    .filter((code) => code !== lossMatch.computerSecret)
    .slice(0, level.soloPar);
  for (const code of losingGuesses) {
    await lossSetup.store.submitGuess(code);
  }
  const lostMatch = getControlledMatch(lossSetup.store);
  assert.equal(lostMatch.status, "lost");
  assert.equal(lostMatch.rounds.at(-1)?.botGuess, lossMatch.humanSecret);
  assert.deepEqual(
    lostMatch.rounds.map((round) => round.botGuess),
    lostMatch.plan.probes,
  );
  assert.equal(
    lossSetup.store.getSnapshot().data?.stats.byLevel[level.id]?.losses,
    1,
  );
});

test("persists and resumes a controlled plan and its partial round history", async () => {
  const { storage, store } = await createReadyStore();
  await store.startControlled("digits-3", "012");
  const match = getControlledMatch(store);
  const wrongGuess = enumerateCodes(getDigitsThree()).find(
    (code) => code !== match.computerSecret,
  );
  assert.ok(wrongGuess);
  await store.submitGuess(wrongGuess);

  const resumedStore = createStore(storage);
  const resumed = await resumedStore.load();
  assert.deepEqual(resumed.activeMatch, getControlledMatch(store));
  assert.equal(getControlledMatch(resumedStore).rounds.length, 1);
  assert.deepEqual(getControlledMatch(resumedStore).plan, match.plan);
});

test("surfaces corrupted and unsupported saves until explicit recovery", async () => {
  const invalidStorage = new MemoryStorage();
  invalidStorage.seed(LOCAL_DATA_KEY, "{not-json");
  const invalidStore = createStore(invalidStorage);
  await assert.rejects(invalidStore.load(), (error: unknown) => {
    return error instanceof LocalStoreError && error.code === "CORRUPT_DATA";
  });
  assert.equal(invalidStore.getSnapshot().status, "error");
  assert.equal(invalidStorage.value(LOCAL_DATA_KEY), "{not-json");

  const recovered = await invalidStore.recoverWithNewProfile();
  assert.equal(recovered.tutorialCompleted, false);
  assert.equal(invalidStore.getSnapshot().status, "ready");

  assert.throws(
    () => parsePersistedAppData(JSON.stringify({ schemaVersion: 3 })),
    (error: unknown) =>
      error instanceof LocalStoreError && error.code === "UNSUPPORTED_VERSION",
  );
  assert.throws(
    () =>
      parsePersistedAppData(
        JSON.stringify({
          schemaVersion: 1,
          tutorialCompleted: true,
          unlockedLevelIds: ["digits-3"],
          stats: {
            byLevel: {
              "digits-4": {
                gamesPlayed: 1,
                wins: 1,
                draws: 0,
                losses: 0,
                bestSolvedAttempts: 1,
              },
            },
            countedMatchIds: ["orphaned-result"],
          },
          activeMatch: null,
        }),
      ),
    (error: unknown) =>
      error instanceof LocalStoreError && error.code === "CORRUPT_DATA",
  );

  const unsupportedStorage = new MemoryStorage();
  const unsupportedSave = JSON.stringify({ schemaVersion: 3 });
  unsupportedStorage.seed(LOCAL_DATA_KEY, unsupportedSave);
  const unsupportedStore = createStore(unsupportedStorage);
  await assert.rejects(
    unsupportedStore.load(),
    (error: unknown) =>
      error instanceof LocalStoreError && error.code === "UNSUPPORTED_VERSION",
  );
  assert.equal(unsupportedStorage.value(LOCAL_DATA_KEY), unsupportedSave);

  const controlledSetup = await createReadyStore();
  await controlledSetup.store.startControlled("digits-3", "012");
  const controlled = getControlledMatch(controlledSetup.store);
  const controlledData = controlledSetup.store.getSnapshot().data;
  assert.ok(controlledData);
  const unsupportedStrategy = JSON.stringify({
    ...controlledData,
    activeMatch: {
      ...controlled,
      plan: { ...controlled.plan, strategyVersion: "future-strategy" },
    },
  });
  assert.throws(
    () => parsePersistedAppData(unsupportedStrategy),
    (error: unknown) =>
      error instanceof LocalStoreError && error.code === "UNSUPPORTED_STRATEGY",
  );
});
