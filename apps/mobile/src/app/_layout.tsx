import type { ErrorBoundaryProps } from "expo-router";
import { Stack } from "expo-router/js-stack";
import type {
  StackCardStyleInterpolator,
  StackNavigationOptions,
} from "expo-router/js-stack";
import { useState } from "react";
import { Easing, StyleSheet, Text, View } from "react-native";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { CenteredLoader } from "../components/loaders";
import { useReducedMotion } from "../lib/motion";
import { colors } from "../theme";
import { LocalStoreError } from "../features/local/local-data";
import {
  LocalStoreProvider,
  useLocalStore,
} from "../features/local/local-store-provider";

// Keep every animation reference stable. The outgoing and incoming cards share
// the same canvas, so the crossfade cannot reveal a white or black frame.
const crossfadeCard: StackCardStyleInterpolator = ({
  current,
  next,
}) => ({
  cardStyle: {
    opacity: next
      ? next.progress.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0],
          extrapolate: "clamp",
        })
      : current.progress,
    transform: [
      {
        translateY: current.progress.interpolate({
          inputRange: [0, 1],
          outputRange: [2, 0],
          extrapolate: "clamp",
        }),
      },
    ],
  },
});

const screenOptions: StackNavigationOptions = {
  headerShown: false,
  animationTypeForReplace: "push",
  cardOverlayEnabled: false,
  cardShadowEnabled: false,
  cardStyle: { backgroundColor: colors.canvas },
  cardStyleInterpolator: crossfadeCard,
  detachPreviousScreen: false,
  gestureEnabled: false,
  transitionSpec: {
    open: {
      animation: "timing",
      config: { duration: 240, easing: Easing.bezier(0.4, 0, 0.2, 1) },
    },
    close: {
      animation: "timing",
      config: { duration: 240, easing: Easing.bezier(0.4, 0, 0.2, 1) },
    },
  },
};

const reducedMotionScreenOptions: StackNavigationOptions = {
  ...screenOptions,
  animation: "none",
};

function AppRoutes() {
  const { snapshot, store } = useLocalStore();
  const reducedMotion = useReducedMotion();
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
      detachInactiveScreens={false}
      screenOptions={
        reducedMotion ? reducedMotionScreenOptions : screenOptions
      }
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
