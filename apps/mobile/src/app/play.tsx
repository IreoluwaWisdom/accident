import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";

import { GameError, LEVELS } from "@accident/game-core";

import {
  ActionButton,
  CodeKeypad,
  GuessHistory,
  Page,
  PageTitle,
  Panel,
} from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

export default function PlayScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [guess, setGuess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = snapshot.data;
  const match = data?.activeMatch;
  const level = match
    ? LEVELS.find((candidate) => candidate.id === match.rulesId)
    : undefined;

  useEffect(() => {
    if (match && match.status !== "playing") {
      router.replace(match.status === "abandoned" ? "/difficulty" : "/results");
    } else if (!match) {
      router.replace("/difficulty");
    }
  }, [match, router]);

  if (!data || !match || !level || match.status !== "playing") {
    return null;
  }

  const activeLevel = level;
  const alreadyGuessed = match.guesses.some((record) => record.code === guess);
  const attemptsRemaining = activeLevel.soloPar - match.guesses.length;

  async function submit(): Promise<void> {
    if (submitting || guess.length !== activeLevel.length || alreadyGuessed) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const nextData = await store.submitGuess(guess);
      setGuess("");
      if (nextData.activeMatch?.status !== "playing") {
        router.replace("/results");
      }
    } catch (submitError) {
      console.error("Unable to submit benchmark guess", submitError);
      setError(
        submitError instanceof GameError &&
          submitError.code === "DUPLICATE_GUESS"
          ? "You already tried that code. Choose a different one."
          : "Your guess could not be saved. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleMark(symbol: string): Promise<void> {
    setError(null);
    try {
      await store.toggleScratchpad(symbol);
    } catch (markError) {
      console.error("Unable to update scratchpad", markError);
      setError("The scratchpad mark could not be saved.");
    }
  }

  function confirmQuit(): void {
    Alert.alert(
      "Leave this match?",
      "This match will be marked abandoned and will not count as a win or loss.",
      [
        { text: "Keep playing", style: "cancel" },
        {
          text: "Leave match",
          style: "destructive",
          onPress: () => {
            setSubmitting(true);
            store
              .abandonMatch()
              .then(() => router.replace("/results"))
              .catch((quitError: unknown) => {
                console.error("Unable to abandon benchmark match", quitError);
                setError("The match could not be saved as abandoned.");
              })
              .finally(() => setSubmitting(false));
          },
        },
      ],
    );
  }

  return (
    <Page>
      <PageTitle
        title={`${level.label} · Benchmark`}
        subtitle={`Solve the fixed code in ${level.soloPar} guesses or fewer. No opponent guesses are shown.`}
      />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Attempt {match.guesses.length + 1} of {level.soloPar}
        </Text>
        <Text>
          {attemptsRemaining} {attemptsRemaining === 1 ? "guess" : "guesses"}{" "}
          remaining. A correct guess before par is a win; at par it is a draw.
        </Text>
      </Panel>

      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Your guess
        </Text>
        <Text
          accessibilityLabel={`Current code: ${[...guess].join(" ") || "empty"}`}
          style={{
            color: "#20251d",
            fontSize: 26,
            fontWeight: "800",
            letterSpacing: 8,
            textAlign: "center",
          }}
        >
          {guess.padEnd(level.length, "·")}
        </Text>
        <CodeKeypad
          alphabet={level.alphabet}
          value={guess}
          onChange={setGuess}
          disabled={submitting || guess.length >= level.length}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove last symbol"
            onPress={() => setGuess((value) => value.slice(0, -1))}
            disabled={submitting || guess.length === 0}
            style={{ padding: 10, opacity: guess.length === 0 ? 0.45 : 1 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>
              Backspace
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear current guess"
            onPress={() => setGuess("")}
            disabled={submitting || guess.length === 0}
            style={{ padding: 10, opacity: guess.length === 0 ? 0.45 : 1 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>Clear</Text>
          </Pressable>
        </View>
        {alreadyGuessed ? (
          <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
            You already tried that code.
          </Text>
        ) : null}
        <ActionButton
          title={submitting ? "Saving guess…" : "Submit guess"}
          onPress={() => void submit()}
          disabled={
            submitting || guess.length !== level.length || alreadyGuessed
          }
        />
      </Panel>

      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Scratchpad
        </Text>
        <Text>
          Tap a digit to cycle between Neutral, Possible, and Eliminated.
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {[...level.alphabet].map((symbol) => {
            const mark = match.scratchpad[symbol] ?? "neutral";
            return (
              <Pressable
                key={symbol}
                accessibilityRole="button"
                accessibilityLabel={`${symbol}: ${mark}. Change scratchpad mark.`}
                onPress={() => void toggleMark(symbol)}
                style={{
                  backgroundColor:
                    mark === "possible"
                      ? "#dce9d5"
                      : mark === "eliminated"
                        ? "#f2d9d4"
                        : "#f5f2eb",
                  borderRadius: 8,
                  minWidth: 48,
                  padding: 9,
                }}
              >
                <Text
                  style={{
                    color: "#20251d",
                    fontSize: 15,
                    fontWeight: "700",
                    textAlign: "center",
                  }}
                >
                  {symbol}: {mark}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Panel>

      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Guess history
        </Text>
        <GuessHistory guesses={match.guesses} />
      </Panel>
      <ActionButton
        title="Quit match"
        onPress={confirmQuit}
        disabled={submitting}
        secondary
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
          {error}
        </Text>
      ) : null}
    </Page>
  );
}
