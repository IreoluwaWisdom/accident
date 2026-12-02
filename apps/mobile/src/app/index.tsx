import { Link, useRouter } from "expo-router";
import { Text } from "react-native";

import { LEVELS } from "@accident/game-core";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

export default function HomeScreen() {
  const router = useRouter();
  const { snapshot } = useLocalStore();
  const data = snapshot.data;
  if (!data) {
    return null;
  }

  const stats = Object.values(data.stats.byLevel).reduce(
    (total, levelStats) => ({
      gamesPlayed: total.gamesPlayed + levelStats.gamesPlayed,
      wins: total.wins + levelStats.wins,
      draws: total.draws + levelStats.draws,
    }),
    { gamesPlayed: 0, wins: 0, draws: 0 },
  );
  const activeMatch = data.activeMatch;
  const matchLevel = activeMatch
    ? LEVELS.find((level) => level.id === activeMatch.rulesId)
    : undefined;

  return (
    <Page>
      <PageTitle
        title="Accident"
        subtitle="Break the code with careful guesses and truthful clues."
      />
      <Panel>
        <Text>Controlled computer duels</Text>
        <Text>
          Lock a secret for the bot, then solve a separate computer code. Its
          guesses follow a certified, fixed path. A clearly labelled benchmark
          is available if a level has no certified path.
        </Text>
      </Panel>

      {!data.tutorialCompleted ? (
        <ActionButton
          title="Start the tutorial"
          onPress={() => router.push("/tutorial")}
        />
      ) : activeMatch?.status === "playing" ? (
        <ActionButton
          title={`Resume ${matchLevel?.label ?? "solo"} ${
            activeMatch.mode === "controlled" ? "duel" : "benchmark"
          }`}
          onPress={() => router.push("/play")}
        />
      ) : activeMatch && activeMatch.finishedAt !== null ? (
        <ActionButton
          title="View your last result"
          onPress={() => router.push("/results")}
        />
      ) : (
        <ActionButton
          title="Choose a level"
          onPress={() => router.push("/difficulty")}
        />
      )}

      {data.tutorialCompleted &&
      activeMatch !== null &&
      activeMatch.status !== "playing" ? (
        <ActionButton
          title="Choose a level"
          onPress={() => router.push("/difficulty")}
          secondary
        />
      ) : null}
      <ActionButton
        title="How to play"
        onPress={() => router.push("/tutorial")}
        secondary
      />
      <ActionButton
        title="Play with a friend"
        onPress={() => router.push("/friends")}
      />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Your progress
        </Text>
        <Text>
          {stats.gamesPlayed} matches · {stats.wins} wins · {stats.draws} draws
        </Text>
        <Text>
          {data.unlockedLevelIds.length} of{" "}
          {LEVELS.filter((level) => level.progression === "standard").length}{" "}
          numeric levels unlocked
        </Text>
        <Link href="/stats" accessibilityRole="link">
          View statistics
        </Link>
      </Panel>
    </Page>
  );
}
