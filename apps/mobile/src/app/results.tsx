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
  const { snapshot } = useLocalStore();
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
  const playerGuesses =
    match.mode === "controlled"
      ? match.rounds.map((round) => ({
          code: round.humanGuess,
          clue: round.humanClue,
        }))
      : match.guesses;
  const botGuesses =
    match.mode === "controlled"
      ? match.rounds.map((round) => ({
          code: round.botGuess,
          clue: round.botClue,
        }))
      : [];
  const attempts = playerGuesses.length;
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
      ? match.mode === "controlled"
        ? "You solved the computer's code before the bot reached your secret."
        : "You solved the fixed code before par."
      : match.status === "draw"
        ? match.mode === "controlled"
          ? "You and the bot solved each other's secrets on the final round."
          : "You solved the code on the final guess at par."
        : match.status === "lost"
          ? match.mode === "controlled"
            ? "The bot reached your secret before you solved the computer's code."
            : "The code was not solved before the guess limit."
          : match.mode === "controlled" &&
              match.abandonReason === "technical-error"
            ? "The duel was ended because its certified data could not be safely used. This result is not counted."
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

  function startAgain(rulesId: string): void {
    router.replace({ pathname: "/setup", params: { rulesId } });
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
        message: `I ${outcome} Accident's ${resultLevel.label} ${
          completedMatch.mode === "controlled"
            ? "controlled duel"
            : "offline benchmark"
        } in ${attempts} rounds (bot target ${resultLevel.soloPar}).`,
      });
    } catch (shareError) {
      console.error("Unable to share match result", shareError);
      setError("The result could not be shared.");
    }
  }

  return (
    <Page>
      <PageTitle title={resultTitle} subtitle={resultDetail} />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          {resultLevel.label} ·{" "}
          {match.mode === "controlled" ? "Controlled duel" : "Benchmark"}
        </Text>
        <Text>
          {attempts} {attempts === 1 ? "round" : "rounds"} used · bot target{" "}
          {resultLevel.soloPar}
        </Text>
        {match.status === "abandoned" ? null : match.mode === "controlled" ? (
          <>
            <Text>Your secret: {match.humanSecret}</Text>
            <Text>Computer's code: {match.computerSecret}</Text>
          </>
        ) : (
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
        <GuessHistory guesses={playerGuesses} />
      </Panel>
      {match.mode === "controlled" ? (
        <Panel>
          <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
            Bot's guesses
          </Text>
          <GuessHistory guesses={botGuesses} />
        </Panel>
      ) : null}
      {nextUnlocked && nextLevel ? (
        <ActionButton
          title={`Continue to ${nextLevel.label}`}
          onPress={() => startAgain(nextLevel.id)}
        />
      ) : null}
      <ActionButton
        title={`Play ${resultLevel.label} again`}
        onPress={() => startAgain(resultLevel.id)}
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
