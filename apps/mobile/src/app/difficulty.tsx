import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LEVELS } from "@accident/game-core";

import {
  AppHeader,
  BlankScreen,
  PrimaryButton,
  ScreenShell,
  Tile,
} from "../components/ui";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, radius, space, type } from "../theme";

/** Describes the challenge without revealing the computer's target round. */
function flavour(length: number): string {
  return length <= 3
    ? "A gentle start"
    : length === 4
      ? "It starts to bite"
      : "Little room for error";
}

const numericLevels = LEVELS.filter(
  (level) => level.progression === "standard",
);

export default function DifficultyScreen() {
  const router = useRouter();
  const { snapshot } = useLocalStore();
  const data = snapshot.data;
  if (!data) {
    return <BlankScreen />;
  }

  const activeMatch = data.activeMatch?.status === "playing";

  return (
    <ScreenShell>
      <AppHeader onBack={() => router.replace("/")} right={null} />
      <Text accessibilityRole="header" style={styles.heading}>
        Choose a level
      </Text>
      <Text style={styles.sub}>Win or draw to unlock the next one.</Text>

      {activeMatch ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Finish your current match before starting another.
          </Text>
          <PrimaryButton
            title="Resume match"
            onPress={() => router.replace("/play")}
          />
        </View>
      ) : null}
      {!data.tutorialCompleted && !activeMatch ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Try the quick tutorial to unlock Rookie.
          </Text>
          <PrimaryButton
            title="Learn the rules"
            onPress={() => router.replace("/tutorial")}
          />
        </View>
      ) : null}

      <View style={styles.list}>
        {numericLevels.map((level, index) => {
          const unlocked = data.unlockedLevelIds.includes(level.id);
          const previous = numericLevels[index - 1];
          const lockReason =
            index === 0
              ? "Finish the tutorial to unlock."
              : `Win or draw on ${previous?.label ?? "the previous level"} to unlock.`;
          const disabled = !unlocked || activeMatch || !data.tutorialCompleted;
          return (
            <Pressable
              key={level.id}
              accessibilityRole="button"
              accessibilityLabel={`${level.label}. ${level.length} digits. ${flavour(level.length)}.${unlocked ? "" : ` Locked. ${lockReason}`}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() =>
                router.push({
                  pathname: "/setup",
                  params: { rulesId: level.id },
                })
              }
              style={({ pressed }) => [
                styles.row,
                disabled && styles.rowDisabled,
                pressed && !disabled && { opacity: 0.85 },
              ]}
            >
              <View style={styles.tiles}>
                {Array.from({ length: level.length }, (_, tileIndex) => (
                  <Tile
                    key={tileIndex}
                    symbol={unlocked ? "?" : ""}
                    size={24}
                    tone={unlocked ? "ink" : "surface"}
                  />
                ))}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.levelName}>{level.label}</Text>
                <Text style={styles.levelMeta}>
                  {unlocked
                    ? `${level.length} digits · ${flavour(level.length)}`
                    : lockReason}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heading: {
    color: colors.ink,
    fontSize: type.heading,
    fontWeight: "800",
    marginTop: space.sm,
  },
  sub: {
    color: colors.mutedText,
    fontSize: type.body,
    marginBottom: space.lg,
    marginTop: space.xs,
  },
  notice: {
    backgroundColor: colors.warningBg,
    borderRadius: radius.tile,
    gap: space.md,
    marginBottom: space.lg,
    padding: space.lg,
  },
  noticeText: { color: colors.warningFg, fontSize: type.body },
  list: { gap: space.md },
  row: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1,
    flexDirection: "row",
    gap: space.lg,
    minHeight: 80,
    padding: space.lg,
  },
  rowDisabled: { backgroundColor: colors.disabledBg },
  tiles: { flexDirection: "row", flexShrink: 0, gap: 4 },
  rowText: { flex: 1, gap: 2 },
  levelName: { color: colors.ink, fontSize: 20, fontWeight: "800" },
  levelMeta: { color: colors.mutedText, fontSize: 14 },
});
