import { Link, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Share, Text } from "react-native";

import { LEVELS } from "@accident/game-core";

import {
  ActionButton,
  GuessHistory,
  Page,
  PageTitle,
  Panel,
} from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

export default function ResultsScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const match = snapshot.data?.activeMatch;
  const level = match
    ? LEVELS.find((candidate) => candidate.id === match.rulesId)
    : undefined;

  useEffect(() => {
    if (!match || match.status === "playing") {
      router.replace(match ? "/play" : "/difficulty");
    }
  }, [match, router]);

  if (!match || !level || match.status === "playing") {
    return null;
  }

  const completedMatch = match;
  const resultLevel = level;
  const resultTitle =
    match.status === "won"
      ? "You solved it!"
      : match.status === "draw"
        ? "Par draw"
        : match.status === "lost"
          ? "Out of guesses"
          : "Match abandoned";
  const resultDetail =
    match.status === "won"
      ? "You solved the fixed code before par."
      : match.status === "draw"
        ? "You solved the code on the final guess at par."
        : match.status === "lost"
          ? "The code was not solved before the guess limit."
          : "You left before the match was complete. This result is not counted.";
  const levelIndex = LEVELS.filter(
    (candidate) => candidate.progression === "standard",
  ).findIndex((candidate) => candidate.id === level.id);
  const standardLevels = LEVELS.filter(
    (candidate) => candidate.progression === "standard",
  );
  const nextLevel = standardLevels[levelIndex + 1];
  const nextUnlocked =
    nextLevel &&
    snapshot.data?.unlockedLevelIds.includes(nextLevel.id) === true;

  async function startAgain(rulesId: string): Promise<void> {
    setStarting(true);
    setError(null);
    try {
      await store.startBenchmark(rulesId);
      router.replace("/play");
    } catch (startError) {
      console.error("Unable to start next benchmark match", startError);
      setError("A new match could not be started. Please try again.");
    } finally {
      setStarting(false);
    }
  }

  async function shareResult(): Promise<void> {
    const outcome =
      completedMatch.status === "won"
        ? "won"
        : completedMatch.status === "draw"
          ? "drew"
          : completedMatch.status === "lost"
            ? "played"
            : "left";
    try {
      await Share.share({
        message: `I ${outcome} Accident's ${resultLevel.label} offline benchmark in ${completedMatch.guesses.length} guesses (par ${resultLevel.soloPar}).`,
      });
    } catch (shareError) {
      console.error("Unable to share benchmark result", shareError);
      setError("The result could not be shared.");
    }
  }

  return (
    <Page>
      <PageTitle title={resultTitle} subtitle={resultDetail} />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          {level.label} · Benchmark
        </Text>
        <Text>
          {match.guesses.length}{" "}
          {match.guesses.length === 1 ? "guess" : "guesses"} used · par{" "}
          {level.soloPar}
        </Text>
        {match.status === "abandoned" ? null : (
          <Text>Benchmark code: {match.secret}</Text>
        )}
        {match.status === "won" || match.status === "draw" ? (
          <Text>This result unlocks progress in the numeric levels.</Text>
        ) : match.status === "lost" ? (
          <Text>
            No progress is lost. You can try this level again whenever you’re
            ready.
          </Text>
        ) : null}
      </Panel>
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Your guesses
        </Text>
        <GuessHistory guesses={match.guesses} />
      </Panel>
      {nextUnlocked && nextLevel ? (
        <ActionButton
          title={starting ? "Starting…" : `Continue to ${nextLevel.label}`}
          onPress={() => void startAgain(nextLevel.id)}
          disabled={starting}
        />
      ) : null}
      <ActionButton
        title={starting ? "Starting…" : `Play ${level.label} again`}
        onPress={() => void startAgain(level.id)}
        disabled={starting}
        secondary={Boolean(nextUnlocked)}
      />
      <ActionButton
        title="Share result"
        onPress={() => void shareResult()}
        secondary
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
          {error}
        </Text>
      ) : null}
      <Link href="/stats" accessibilityRole="link">
        View statistics
      </Link>
    </Page>
  );
}
