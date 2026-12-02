import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { LEVELS, isValidCode } from "@accident/game-core";
import { SolverError } from "@accident/solver";

import {
  ActionButton,
  CodeKeypad,
  Page,
  PageTitle,
  Panel,
} from "../components/game-ui";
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
  const [secret, setSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [benchmarkAvailable, setBenchmarkAvailable] = useState(false);

  if (!level) {
    return (
      <Page>
        <PageTitle title="Level unavailable" />
        <ActionButton
          title="Back to levels"
          onPress={() => router.replace("/difficulty")}
        />
      </Page>
    );
  }

  const activeLevel = level;
  const validSecret = isValidCode(secret, activeLevel);

  function chooseRandomSecret(): void {
    try {
      setSecret(store.generateRandomCode(activeLevel.id));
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
      await store.startControlled(activeLevel.id, secret);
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
    <Page>
      <PageTitle
        title={`${activeLevel.label} setup`}
        subtitle="Choose the secret the bot will solve. It is locked for this match."
      />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Your secret
        </Text>
        <Text>
          The bot's certified plan targets this code. A separate fixed code is
          generated for you to guess; neither code changes during the match.
        </Text>
        <Text
          accessibilityLabel={
            showSecret
              ? `Your secret: ${[...secret].join(" ") || "empty"}`
              : "Your secret is hidden"
          }
          style={{
            color: "#20251d",
            fontSize: 26,
            fontWeight: "800",
            letterSpacing: 8,
            textAlign: "center",
          }}
        >
          {showSecret
            ? secret.padEnd(activeLevel.length, "·")
            : "•".repeat(activeLevel.length)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showSecret ? "Hide your secret" : "Show your secret"
          }
          accessibilityState={{ disabled: starting }}
          disabled={starting}
          onPress={() => setShowSecret((visible) => !visible)}
          style={{ alignSelf: "center", padding: 8 }}
        >
          <Text style={{ color: "#40533b", fontWeight: "700" }}>
            {showSecret ? "Hide secret" : "Show secret"}
          </Text>
        </Pressable>
        <CodeKeypad
          alphabet={activeLevel.alphabet}
          value={secret}
          onChange={setSecret}
          disabled={starting || secret.length >= activeLevel.length}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove last secret digit"
            accessibilityState={{
              disabled: starting || secret.length === 0,
            }}
            disabled={starting || secret.length === 0}
            onPress={() => setSecret((value) => value.slice(0, -1))}
            style={{ padding: 10 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>
              Backspace
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear secret"
            accessibilityState={{
              disabled: starting || secret.length === 0,
            }}
            disabled={starting || secret.length === 0}
            onPress={() => setSecret("")}
            style={{ padding: 10 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>Clear</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose a random secret"
            accessibilityState={{ disabled: starting }}
            disabled={starting}
            onPress={chooseRandomSecret}
            style={{ padding: 10 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>Random</Text>
          </Pressable>
        </View>
      </Panel>
      <Text>
        Digits 0–9 · {activeLevel.length} distinct digits · bot target{" "}
        {activeLevel.soloPar} rounds
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
          {error}
        </Text>
      ) : null}
      <ActionButton
        title={starting ? "Locking secrets…" : "Lock secret and start duel"}
        onPress={() => void beginControlledDuel()}
        disabled={!validSecret || starting}
      />
      {benchmarkAvailable ? (
        <ActionButton
          title="Play Beat the benchmark instead"
          onPress={() => void beginBenchmarkFallback()}
          disabled={starting}
          secondary
        />
      ) : null}
    </Page>
  );
}
