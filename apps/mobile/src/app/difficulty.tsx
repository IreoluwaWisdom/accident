import { useRouter } from "expo-router";
import { Text } from "react-native";

import { LEVELS } from "@accident/game-core";

import { ActionButton, Page, PageTitle, Panel } from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

const numericLevels = LEVELS.filter(
  (level) => level.progression === "standard",
);

export default function DifficultyScreen() {
  const router = useRouter();
  const { snapshot } = useLocalStore();
  const data = snapshot.data;
  if (!data) {
    return null;
  }

  const activeMatch = data.activeMatch?.status === "playing";

  return (
    <Page>
      <PageTitle
        title="Choose a level"
        subtitle="Each level uses a certified hard path. Win or draw to unlock the next numeric level."
      />
      {!data.tutorialCompleted ? (
        <Panel>
          <Text>Complete or skip the tutorial to unlock Rookie.</Text>
          <ActionButton
            title="Go to tutorial"
            onPress={() => router.replace("/tutorial")}
          />
        </Panel>
      ) : null}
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
              Digits 0–9 · {level.length} distinct · bot target {level.soloPar}{" "}
              rounds
            </Text>
            {unlocked ? (
              <ActionButton
                title={`Set secret for ${level.label}`}
                onPress={() =>
                  router.push({
                    pathname: "/setup",
                    params: { rulesId: level.id },
                  })
                }
                disabled={activeMatch || !data.tutorialCompleted}
              />
            ) : (
              <Text style={{ color: "#66705a", fontSize: 14 }}>
                {lockReason}
              </Text>
            )}
          </Panel>
        );
      })}
    </Page>
  );
}
