import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { LEVELS } from "@accident/game-core";

import {
  BlankScreen,
  GuessBoard,
  PrimaryButton,
  ScreenShell,
  SecondaryButton,
  SegmentedControl,
  TextAction,
  Tile,
} from "../components/ui";
import { feedback, FadeIn } from "../lib/motion";
import { colors, space, type } from "../theme";
import { useLocalStore } from "../features/local/local-store-provider";

export default function ResultsScreen() {
  const router = useRouter();
  const { snapshot } = useLocalStore();
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"you" | "rival">("you");
  const match = snapshot.data?.activeMatch;
  const level = match
    ? LEVELS.find((candidate) => candidate.id === match.rulesId)
    : undefined;

  useEffect(() => {
    if (!match || match.status === "playing") {
      router.replace(match ? "/play" : "/difficulty");
    }
  }, [match, router]);

  // Celebrate only a result that just happened, not when revisiting it.
  const finishedAt = match?.finishedAt ?? null;
  const status = match?.status;
  useEffect(() => {
    if (finishedAt === null || Date.now() - finishedAt > 15_000) {
      return;
    }
    if (status === "won" || status === "draw") {
      feedback.win();
    } else if (status === "lost") {
      feedback.warn();
    }
  }, [finishedAt, status]);

  if (!match || !level || match.status === "playing") {
    return <BlankScreen />;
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
      ? "Code cracked!"
      : match.status === "draw"
        ? match.mode === "controlled"
          ? "Great minds think alike."
          : "Right on par."
        : match.status === "lost"
          ? match.mode === "controlled"
            ? "The computer got you."
            : "Not this time."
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
        } in ${attempts} ${attempts === 1 ? "round" : "rounds"}.`,
      });
    } catch (shareError) {
      console.error("Unable to share match result", shareError);
      setError("The result could not be shared.");
    }
  }

  const tone =
    match.status === "won" || match.status === "draw"
      ? colors.winFg
      : match.status === "lost"
        ? colors.exactFg
        : colors.warningFg;
  const secrets =
    match.status === "abandoned"
      ? null
      : match.mode === "controlled"
        ? ([
            ["Your secret", match.humanSecret],
            ["Computer's code", match.computerSecret],
          ] as const)
        : ([["Benchmark code", match.secret]] as const);
  const shownGuesses = view === "you" ? playerGuesses : botGuesses;
  const botCrackedOn =
    match.mode === "controlled"
      ? botGuesses.findIndex((record) => record.code === match.humanSecret) + 1
      : 0;

  return (
    <ScreenShell>
      <FadeIn style={styles.top} duration={300} distance={6}>
        <Text
          accessibilityRole="header"
          style={[styles.headline, { color: tone }]}
        >
          {resultTitle}
        </Text>
        <Text style={styles.detail}>{resultDetail}</Text>
        <Text style={styles.meta}>
          {resultLevel.label} · {attempts} {attempts === 1 ? "round" : "rounds"}
          {match.mode === "controlled" ? "" : ` · par ${resultLevel.soloPar}`}
        </Text>
        {botCrackedOn > 0 ? (
          <Text style={styles.cracked}>
            The computer cracked your code on round {botCrackedOn}.
          </Text>
        ) : null}
      </FadeIn>

      {secrets ? (
        <View style={styles.secrets}>
          {secrets.map(([label, code]) => (
            <View key={label} style={styles.secret}>
              <Text style={styles.secretLabel}>{label}</Text>
              <View
                accessible
                accessibilityLabel={`${label}: ${[...code].join(" ")}`}
                style={styles.secretTiles}
              >
                {[...code].map((symbol, index) => (
                  <Tile
                    key={index}
                    symbol={symbol}
                    size={40}
                    delay={300 + index * 70}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {match.mode === "controlled" ? (
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            ["you", "You", "Your guesses"],
            ["rival", "Computer", "Computer's guesses"],
          ]}
        />
      ) : null}
      <View style={styles.board}>
        <GuessBoard guesses={shownGuesses} showLegend={false} />
      </View>

      <View style={styles.actions}>
        {nextUnlocked && nextLevel ? (
          <PrimaryButton
            title={`Next: ${nextLevel.label}`}
            onPress={() => startAgain(nextLevel.id)}
          />
        ) : (
          <PrimaryButton
            title="Play again"
            onPress={() => startAgain(resultLevel.id)}
          />
        )}
        {nextUnlocked ? (
          <SecondaryButton
            title="Play again"
            onPress={() => startAgain(resultLevel.id)}
          />
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
        <View style={styles.links}>
          <TextAction title="Share" onPress={() => void shareResult()} />
          <TextAction title="Home" onPress={() => router.replace("/")} />
          <TextAction title="Records" onPress={() => router.push("/stats")} />
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  top: { gap: space.sm, paddingTop: space.xl },
  headline: { fontSize: type.result, fontWeight: "800", letterSpacing: -0.5 },
  detail: { color: colors.ink, fontSize: type.body, lineHeight: 23 },
  meta: { color: colors.mutedText, fontSize: type.label },
  cracked: { color: colors.accentText, fontSize: type.body, fontWeight: "700" },
  secrets: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.xl,
    paddingVertical: space.lg,
  },
  secret: { gap: space.xs },
  secretLabel: { color: colors.mutedText, fontSize: 13 },
  secretTiles: { flexDirection: "row", gap: space.xs },
  board: { height: 260, marginVertical: space.md },
  actions: { gap: space.md },
  links: { flexDirection: "row", gap: space.lg, justifyContent: "center" },
  error: { color: colors.exactFg, fontSize: 14, fontWeight: "700" },
});
