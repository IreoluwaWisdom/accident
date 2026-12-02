import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateCode, getLevelDefinition } from "@accident/game-core";
import type { RandomSource } from "@accident/game-core";

import {
  LOCAL_DATA_KEY,
  LocalStoreError,
  abandonActiveMatch,
  completeTutorial,
  createInitialAppData,
  parsePersistedAppData,
  recordActiveMatchResult,
  resetLocalStats,
  startControlledMatch,
  startBenchmarkMatch,
  submitSoloGuess,
  toggleScratchpadMark,
} from "./local-data";
import type { LocalAppData } from "./local-data";

export type LocalStorage = Readonly<{
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}>;

export type LocalStoreSnapshot = Readonly<{
  status: "loading" | "ready" | "error";
  data: LocalAppData | null;
  error: unknown | null;
}>;

type LocalStoreOptions = Readonly<{
  now?: () => number;
  random?: RandomSource;
  createMatchId?: () => string;
}>;

const initialSnapshot: LocalStoreSnapshot = {
  status: "loading",
  data: null,
  error: null,
};

export class LocalGameStore {
  private snapshot: LocalStoreSnapshot = initialSnapshot;
  private listeners = new Set<() => void>();
  private operationQueue: Promise<unknown> = Promise.resolve();
  private readonly now: () => number;
  private readonly random: RandomSource;
  private readonly createMatchId: () => string;

  constructor(
    private readonly storage: LocalStorage = AsyncStorage,
    options: LocalStoreOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.random = options.random ?? Math.random;
    this.createMatchId =
      options.createMatchId ??
      (() =>
        `${this.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  }

  getSnapshot = (): LocalStoreSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  load(): Promise<LocalAppData> {
    return this.enqueue(async () => {
      if (this.snapshot.status === "ready" && this.snapshot.data) {
        return this.snapshot.data;
      }

      this.setSnapshot({ status: "loading", data: null, error: null });
      try {
        const serialized = await this.storage.getItem(LOCAL_DATA_KEY);
        const data =
          serialized === null
            ? createInitialAppData()
            : parsePersistedAppData(serialized);
        if (serialized !== JSON.stringify(data)) {
          await this.persist(data);
        }
        this.setSnapshot({ status: "ready", data, error: null });
        return data;
      } catch (error) {
        this.setSnapshot({ status: "error", data: null, error });
        throw error;
      }
    });
  }

  recoverWithNewProfile(): Promise<LocalAppData> {
    return this.enqueue(async () => {
      const data = createInitialAppData();
      try {
        await this.persist(data);
        this.setSnapshot({ status: "ready", data, error: null });
        return data;
      } catch (error) {
        this.setSnapshot({ status: "error", data: null, error });
        throw error;
      }
    });
  }

  finishTutorial(): Promise<LocalAppData> {
    return this.update(completeTutorial);
  }

  startBenchmark(rulesId: string): Promise<LocalAppData> {
    return this.update((data) =>
      startBenchmarkMatch(
        data,
        rulesId,
        this.createMatchId(),
        this.now(),
        this.random,
      ),
    );
  }

  startControlled(rulesId: string, humanSecret: string): Promise<LocalAppData> {
    return this.update((data) =>
      startControlledMatch(
        data,
        rulesId,
        this.createMatchId(),
        humanSecret,
        this.now(),
        this.random,
      ),
    );
  }

  generateRandomCode(rulesId: string): string {
    const level = getLevelDefinition(rulesId);
    if (!level || level.progression !== "standard") {
      throw new LocalStoreError("LEVEL_UNAVAILABLE");
    }
    return generateCode(level, this.random);
  }

  submitGuess(code: string): Promise<LocalAppData> {
    return this.update((data) => submitSoloGuess(data, code, this.now()));
  }

  toggleScratchpad(symbol: string): Promise<LocalAppData> {
    return this.update((data) => toggleScratchpadMark(data, symbol));
  }

  abandonMatch(): Promise<LocalAppData> {
    return this.update((data) => abandonActiveMatch(data, this.now()));
  }

  recordMatchResult(matchId: string): Promise<LocalAppData> {
    return this.update((data) => recordActiveMatchResult(data, matchId));
  }

  resetStats(): Promise<LocalAppData> {
    return this.update(resetLocalStats);
  }

  private update(
    transform: (data: LocalAppData) => LocalAppData,
  ): Promise<LocalAppData> {
    return this.enqueue(async () => {
      if (this.snapshot.status !== "ready" || !this.snapshot.data) {
        throw new Error("Local game data is not ready");
      }
      const nextData = transform(this.snapshot.data);
      await this.persist(nextData);
      this.setSnapshot({ status: "ready", data: nextData, error: null });
      return nextData;
    });
  }

  private persist(data: LocalAppData): Promise<void> {
    return this.storage.setItem(LOCAL_DATA_KEY, JSON.stringify(data));
  }

  private setSnapshot(snapshot: LocalStoreSnapshot): void {
    this.snapshot = snapshot;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.operationQueue.then(operation, operation);
    this.operationQueue = result;
    return result;
  }
}
