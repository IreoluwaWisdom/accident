import { Alert, Text } from "react-native";

import { LEVELS } from "@accident/game-core";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

export default function StatsScreen() {
  const { snapshot, store } = useLocalStore();
  const data = snapshot.data;
  if (!data) {
    return null;
  }

  const totals = Object.values(data.stats.byLevel).reduce(
    (total, stats) => ({
      gamesPlayed: total.gamesPlayed + stats.gamesPlayed,
      wins: total.wins + stats.wins,
      draws: total.draws + stats.draws,
      losses: total.losses + stats.losses,
    }),
    { gamesPlayed: 0, wins: 0, draws: 0, losses: 0 },
  );

  function confirmReset(): void {
    Alert.alert(
      "Reset statistics?",
      "This clears match totals and best attempts. Tutorial completion and unlocked levels will stay. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset statistics",
          style: "destructive",
          onPress: () => {
            store.resetStats().catch((error: unknown) => {
              console.error("Unable to reset Accident statistics", error);
              Alert.alert(
                "Could not reset",
                "Statistics could not be saved. Your existing progress is unchanged.",
              );
            });
          },
        },
      ],
    );
  }

  return (
    <Page>
      <PageTitle
        title="Statistics"
        subtitle="Your match results are stored only on this device."
      />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          All numeric levels
        </Text>
        <Text>{totals.gamesPlayed} matches played</Text>
        <Text>
          {totals.wins} wins · {totals.draws} draws · {totals.losses} losses
        </Text>
      </Panel>
      {LEVELS.filter((level) => level.progression === "standard").map(
        (level) => {
          const stats = data.stats.byLevel[level.id];
          return (
            <Panel key={level.id}>
              <Text
                style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}
              >
                {level.label}
              </Text>
              <Text>
                {data.unlockedLevelIds.includes(level.id)
                  ? "Unlocked"
                  : "Locked"}
              </Text>
              <Text>
                {stats?.gamesPlayed ?? 0} matches · {stats?.wins ?? 0} wins ·{" "}
                {stats?.draws ?? 0} draws · {stats?.losses ?? 0} losses
              </Text>
              <Text>
                Best solved attempt:{" "}
                {stats?.bestSolvedAttempts === null ||
                stats?.bestSolvedAttempts === undefined
                  ? "—"
                  : stats.bestSolvedAttempts}
              </Text>
            </Panel>
          );
        },
      )}
      <ActionButton title="Reset statistics" onPress={confirmReset} secondary />
    </Page>
  );
}
