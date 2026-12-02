import { Stack } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { LocalStoreError } from "../features/local/local-data";
import {
  LocalStoreProvider,
  useLocalStore,
} from "../features/local/local-store-provider";

function AppRoutes() {
  const { snapshot, store } = useLocalStore();
  const [actionError, setActionError] = useState<string | null>(null);

  if (snapshot.status === "loading") {
    return (
      <Page>
        <PageTitle title="Loading your local game…" />
      </Page>
    );
  }

  if (snapshot.status === "error") {
    const recoverable =
      snapshot.error instanceof LocalStoreError &&
      (snapshot.error.code === "CORRUPT_DATA" ||
        snapshot.error.code === "UNSUPPORTED_VERSION" ||
        snapshot.error.code === "UNSUPPORTED_RULES" ||
        snapshot.error.code === "UNSUPPORTED_STRATEGY");
    const detail =
      snapshot.error instanceof LocalStoreError &&
      (snapshot.error.code === "UNSUPPORTED_VERSION" ||
        snapshot.error.code === "UNSUPPORTED_STRATEGY")
        ? "This saved game was created by a newer version of Accident."
        : "Your saved game could not be read. It has not been overwritten.";

    async function retryLoading(): Promise<void> {
      setActionError(null);
      try {
        await store.load();
      } catch (error) {
        console.error("Unable to reload Accident local data", error);
        setActionError("Loading failed. Your saved data is unchanged.");
      }
    }

    async function recoverData(): Promise<void> {
      setActionError(null);
      try {
        await store.recoverWithNewProfile();
      } catch (error) {
        console.error("Unable to recover Accident local data", error);
        setActionError("A new local profile could not be saved.");
      }
    }

    return (
      <Page>
        <PageTitle title="Saved game unavailable" />
        <Panel>
          <Text style={styles.body}>{detail}</Text>
          {recoverable ? (
            <Text style={styles.body}>
              You can retry, or discard the unreadable save and start a new
              local profile. This cannot be undone.
            </Text>
          ) : (
            <Text style={styles.body}>
              Check device storage and try loading again.
            </Text>
          )}
          {actionError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {actionError}
            </Text>
          ) : null}
          <ActionButton title="Try again" onPress={() => void retryLoading()} />
          {recoverable ? (
            <ActionButton
              title="Discard save and start new profile"
              onPress={() => void recoverData()}
              secondary
              accessibilityHint="Overwrites saved local progress with a new profile"
            />
          ) : null}
        </Panel>
      </Page>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: "#f5f2eb" },
        headerTintColor: "#20251d",
        headerTitleStyle: { fontWeight: "700" },
        contentStyle: { backgroundColor: "#f5f2eb" },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Accident" }} />
      <Stack.Screen name="tutorial" options={{ title: "How to play" }} />
      <Stack.Screen name="difficulty" options={{ title: "Choose a level" }} />
      <Stack.Screen name="setup" options={{ title: "Lock your secret" }} />
      <Stack.Screen name="play" options={{ title: "Solo match" }} />
      <Stack.Screen name="results" options={{ title: "Match result" }} />
      <Stack.Screen name="stats" options={{ title: "Statistics" }} />
      <Stack.Screen name="friends" options={{ title: "Friend match" }} />
      <Stack.Screen
        name="friend-room/[roomId]"
        options={{ title: "Friend room" }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <LocalStoreProvider>
      <AppRoutes />
    </LocalStoreProvider>
  );
}

const styles = StyleSheet.create({
  body: {
    color: "#41473c",
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    color: "#a12622",
    fontSize: 14,
    fontWeight: "700",
  },
});
