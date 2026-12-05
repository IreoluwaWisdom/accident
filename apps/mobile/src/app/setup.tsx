import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LEVELS, isValidCode } from "@accident/game-core";
import { SolverError } from "@accident/solver";

import { Page, ActionButton } from "../components/game-ui";
import {
  AppHeader,
  IconButton,
  PrimaryButton,
  ScreenShell,
  SecondaryButton,
  StateCard,
  TextAction,
} from "../components/ui";
import { colors, space, type } from "../theme";
import { CodeEntry } from "../components/code-entry";
import { useCodeDraft } from "../lib/code-draft";
import { useLocalStore } from "../features/local/local-store-provider";

export default function SetupScreen() {
  const router = useRouter();
  const { rulesId: routeRulesId } = useLocalSearchParams<{
    rulesId?: string;
  }>();
  const rulesId = Array.isArray(routeRulesId) ? routeRulesId[0] : routeRulesId;
  const level = LEVELS.find(
    (candidate) =>
      candidate.id === rulesId && candidate.progression === "standard",
  );
  const { store } = useLocalStore();
  const [showSecret, setShowSecret] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [benchmarkAvailable, setBenchmarkAvailable] = useState(false);

  const draft = useCodeDraft(level?.length ?? 4);

  if (!level) {
    return (
      <Page>
        <StateCard
          symbol="?"
          title="Level unavailable"
          message="That level is not available in this version of Accident. Choose one of the supported levels to continue."
        >
          <ActionButton
            title="Back to levels"
            onPress={() => router.replace("/difficulty")}
          />
        </StateCard>
      </Page>
    );
  }

  const activeLevel = level;
  const validSecret = draft.complete && isValidCode(draft.code, activeLevel);

  function chooseRandomSecret(): void {
    try {
      draft.setAll(store.generateRandomCode(activeLevel.id));
      setError(null);
    } catch (randomError) {
      console.error("Unable to generate a human secret", randomError);
      setError("A random secret could not be generated. Try entering one.");
    }
  }

  async function beginControlledDuel(): Promise<void> {
    if (!validSecret || starting) {
      return;
    }
    setStarting(true);
    setError(null);
    setBenchmarkAvailable(false);
    try {
      await store.startControlled(activeLevel.id, draft.code);
      router.replace("/play");
    } catch (startError) {
      console.error("Unable to create certified controlled duel", startError);
      if (startError instanceof SolverError) {
        setError(
          "A certified controlled path is unavailable. No duel was started.",
        );
        setBenchmarkAvailable(true);
      } else {
        setError("The duel could not be started. Please try again.");
      }
    } finally {
      setStarting(false);
    }
  }

  async function beginBenchmarkFallback(): Promise<void> {
    setStarting(true);
    setError(null);
    try {
      await store.startBenchmark(activeLevel.id);
      router.replace("/play");
    } catch (fallbackError) {
      console.error(
        "Unable to start explicit benchmark fallback",
        fallbackError,
      );
      setError("The benchmark could not be started. Please try again.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <ScreenShell>
      <AppHeader
        title={activeLevel.label}
        onBack={() => router.back()}
        right={
          <IconButton
            glyph="?"
            label="How to play"
            onPress={() => router.push("/tutorial")}
          />
        }
      />
      <Text accessibilityRole="header" style={styles.heading}>
        Choose your secret
      </Text>
      <Text style={styles.sub}>
        Your opponent must crack it. Use different digits.
      </Text>

      <CodeEntry
        draft={draft}
        alphabet={activeLevel.alphabet}
        label="Your secret"
        masked={!showSecret}
        disabled={starting}
        showUtility
        between={
          <View style={styles.row}>
            <TextAction
              title={showSecret ? "Hide" : "Show"}
              onPress={() => setShowSecret((visible) => !visible)}
              disabled={starting}
            />
            <TextAction
              title="Random"
              onPress={chooseRandomSecret}
              disabled={starting}
            />
          </View>
        }
      />

      <Text style={styles.note}>
        The computer's path to your code is fixed, so a lucky guess can still
        beat it. Avoid real PINs.
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <PrimaryButton
          title="Lock my code"
          loading={starting}
          onPress={() => void beginControlledDuel()}
          disabled={!validSecret || starting}
        />
        {benchmarkAvailable ? (
          <SecondaryButton
            title="Play the benchmark instead"
            subtitle="A certified computer path isn't available"
            onPress={() => void beginBenchmarkFallback()}
            disabled={starting}
          />
        ) : null}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heading: {
    color: colors.ink,
    fontSize: type.heading,
    fontWeight: "800",
    marginTop: space.sm,
  },
  sub: {
    color: colors.mutedText,
    fontSize: type.body,
    marginBottom: space.lg,
    marginTop: space.xs,
  },
  slots: { alignItems: "center", gap: space.xs, marginBottom: space.lg },
  row: { flexDirection: "row", gap: space.xl, justifyContent: "center" },
  note: {
    color: colors.mutedText,
    fontSize: 13,
    marginVertical: space.lg,
    textAlign: "center",
  },
  error: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: space.md,
    textAlign: "center",
  },
  actions: { gap: space.md },
});
