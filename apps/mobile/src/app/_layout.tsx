import { Stack } from "expo-router";
import type { ErrorBoundaryProps } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { CenteredLoader } from "../components/loaders";
import { colors } from "../theme";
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
      <View style={styles.loading}>
        <CenteredLoader label="Loading your game" />
      </View>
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
        headerShown: false,
        animation: "fade",
        animationDuration: 180,
        contentStyle: { backgroundColor: colors.canvas },
      }}
    />
  );
}

/** Last line of defence: an unexpected crash shows an app-styled recovery screen. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Page>
      <PageTitle title="Something went wrong" />
      <Panel>
        <Text style={styles.body}>
          The screen hit an unexpected problem. Your saved progress is safe.
        </Text>
        <ActionButton title="Try again" onPress={() => void retry()} />
      </Panel>
    </Page>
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
  loading: { backgroundColor: colors.canvas, flex: 1 },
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
