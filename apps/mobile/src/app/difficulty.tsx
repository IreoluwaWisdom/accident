import { useRouter } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";

import { LEVELS } from "@accident/game-core";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

const numericLevels = LEVELS.filter(
  (level) => level.progression === "standard",
);

export default function DifficultyScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [startingLevel, setStartingLevel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const data = snapshot.data;
  if (!data) {
    return null;
  }

  const activeMatch = data.activeMatch?.status === "playing";

  async function startLevel(levelId: string): Promise<void> {
    setStartingLevel(levelId);
    setError(null);
    try {
      await store.startBenchmark(levelId);
      router.replace("/play");
    } catch (startError) {
      console.error("Unable to start benchmark match", startError);
      setError("The match could not be started. Please try again.");
    } finally {
      setStartingLevel(null);
    }
  }

  return (
    <Page>
      <PageTitle
        title="Choose a level"
        subtitle="Win or draw to unlock the next numeric level."
      />
      {activeMatch ? (
        <Panel>
          <Text style={{ color: "#41473c", fontSize: 16, lineHeight: 23 }}>
            Finish your current match before starting another.
          </Text>
          <ActionButton
            title="Resume current match"
            onPress={() => router.replace("/play")}
          />
        </Panel>
      ) : null}
      {numericLevels.map((level, index) => {
        const unlocked = data.unlockedLevelIds.includes(level.id);
        const previous = numericLevels[index - 1];
        const lockReason =
          index === 0
            ? "Complete the tutorial to unlock Rookie."
            : `Win or draw on ${previous?.label ?? "the previous level"} to unlock this level.`;

        return (
          <Panel key={level.id}>
            <Text style={{ color: "#20251d", fontSize: 21, fontWeight: "800" }}>
              {level.label}
            </Text>
            <Text>
              Digits 0–9 · {level.length} distinct · par {level.soloPar} guesses
            </Text>
            {unlocked ? (
              <ActionButton
                title={
                  startingLevel === level.id
                    ? "Starting…"
                    : `Play ${level.label}`
                }
                onPress={() => void startLevel(level.id)}
                disabled={activeMatch || startingLevel !== null}
              />
            ) : (
              <Text style={{ color: "#66705a", fontSize: 14 }}>
                {lockReason}
              </Text>
            )}
          </Panel>
        );
      })}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
          {error}
        </Text>
      ) : null}
    </Page>
  );
}
