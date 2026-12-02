import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

import { LocalGameStore } from "./local-store";
import type { LocalStoreSnapshot } from "./local-store";

const localStore = new LocalGameStore();

const LocalStoreContext = createContext<{
  store: LocalGameStore;
  snapshot: LocalStoreSnapshot;
} | null>(null);

export function LocalStoreProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const snapshot = useSyncExternalStore(
    localStore.subscribe,
    localStore.getSnapshot,
    localStore.getSnapshot,
  );

  useEffect(() => {
    localStore.load().catch((error: unknown) => {
      console.error("Unable to load Accident local data", error);
    });
  }, []);

  return (
    <LocalStoreContext.Provider value={{ store: localStore, snapshot }}>
      {children}
    </LocalStoreContext.Provider>
  );
}

export function useLocalStore(): {
  store: LocalGameStore;
  snapshot: LocalStoreSnapshot;
} {
  const context = useContext(LocalStoreContext);
  if (!context) {
    throw new Error("LocalStoreProvider is missing");
  }
  return context;
}
