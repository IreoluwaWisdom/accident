import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { LEVELS } from "@accident/game-core";

import {
  BlankScreen,
  PrimaryButton,
  ScreenShell,
  SecondaryButton,
  TextAction,
  Tile,
} from "../components/ui";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, space, type } from "../theme";

export default function HomeScreen() {
  const router = useRouter();
  const { snapshot } = useLocalStore();
  const data = snapshot.data;
  if (!data) {
    return <BlankScreen />;
  }

  const gamesPlayed = Object.values(data.stats.byLevel).reduce(
    (total, levelStats) => total + levelStats.gamesPlayed,
    0,
  );
  const wins = Object.values(data.stats.byLevel).reduce(
    (total, levelStats) => total + levelStats.wins,
    0,
  );
  const activeMatch = data.activeMatch;
  const matchLevel = activeMatch
    ? LEVELS.find((level) => level.id === activeMatch.rulesId)
    : undefined;
  const resuming = activeMatch?.status === "playing";
  const hasLastResult =
    activeMatch !== null &&
    activeMatch !== undefined &&
    activeMatch.status !== "playing" &&
    activeMatch.finishedAt !== null;

  return (
    <ScreenShell scroll={false}>
      <View style={styles.top}>
        <Text accessibilityRole="header" style={styles.wordmark}>
          accident<Text style={styles.dot}>.</Text>
        </Text>
        <Text style={styles.tagline}>Think twice. Guess right.</Text>
      </View>

      <View
        style={styles.hero}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View style={{ transform: [{ rotate: "-8deg" }] }}>
          <Tile symbol="?" size={72} tone="ink" />
        </View>
        <View style={{ marginTop: space.lg }}>
          <Tile symbol="4" size={72} />
        </View>
        <View style={{ transform: [{ rotate: "7deg" }] }}>
          <Tile symbol="?" size={72} tone="accent" />
        </View>
      </View>

      <View style={styles.actions}>
        {resuming ? (
          <>
            <PrimaryButton
              title={`Resume ${matchLevel?.label ?? "match"}`}
              subtitle="Pick up where you left off"
              onPress={() => router.push("/play")}
            />
            <SecondaryButton
              title="Challenge a friend"
              subtitle="Create or join a private match"
              onPress={() => router.push("/friends")}
            />
          </>
        ) : (
          <>
            <PrimaryButton
              title="Play solo"
              subtitle="Outthink the computer."
              onPress={() =>
                router.push(
                  data.tutorialCompleted ? "/difficulty" : "/tutorial",
                )
              }
            />
            <SecondaryButton
              title="Challenge a friend"
              subtitle="Create or join a private match."
              onPress={() => router.push("/friends")}
            />
          </>
        )}

        <View style={styles.links}>
          <TextAction
            title="How to play"
            onPress={() => router.push("/tutorial")}
          />
          <TextAction
            title="My records"
            onPress={() => router.push("/stats")}
          />
        </View>
        {hasLastResult ? (
          <TextAction
            title="View last result"
            onPress={() => router.push("/results")}
          />
        ) : null}
        {gamesPlayed > 0 ? (
          <Text style={styles.record}>
            {gamesPlayed} {gamesPlayed === 1 ? "match" : "matches"} · {wins}{" "}
            {wins === 1 ? "win" : "wins"}
          </Text>
        ) : null}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: "center", paddingTop: space.xl },
  wordmark: {
    color: colors.ink,
    fontSize: type.wordmark,
    fontWeight: "800",
    letterSpacing: -1,
  },
  dot: { color: colors.accent },
  tagline: {
    color: colors.mutedText,
    fontSize: type.body,
    marginTop: space.xs,
  },
  hero: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: space.md,
    justifyContent: "center",
    minHeight: 100,
  },
  actions: { gap: space.md, paddingBottom: space.md },
  links: {
    flexDirection: "row",
    justifyContent: "center",
    gap: space.lg,
  },
  record: {
    color: colors.mutedText,
    fontSize: 13,
    textAlign: "center",
  },
});
