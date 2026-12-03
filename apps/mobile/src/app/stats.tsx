import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { LEVELS } from "@accident/game-core";

import {
  BlankScreen,
  AppHeader,
  ConfirmSheet,
  ScreenShell,
  TextAction,
} from "../components/ui";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, radius, space, type } from "../theme";

export default function StatsScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const data = snapshot.data;
  if (!data) {
    return <BlankScreen />;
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

  function resetRecords(): void {
    setResetOpen(false);
    setResetError(null);
    store.resetStats().catch((error: unknown) => {
      console.error("Unable to reset Accident statistics", error);
      setResetError(
        "Records could not be saved. Your existing progress is unchanged.",
      );
    });
  }

  return (
    <ScreenShell>
      <ConfirmSheet
        visible={resetOpen}
        title="Reset records?"
        message="This clears match totals and best attempts. Unlocked levels stay. This cannot be undone."
        confirmLabel="Reset records"
        destructive
        onConfirm={resetRecords}
        onCancel={() => setResetOpen(false)}
      />
      <AppHeader
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      <Text accessibilityRole="header" style={styles.heading}>
        My records
      </Text>
      <Text style={styles.sub}>Stored only on this device.</Text>

      {totals.gamesPlayed === 0 ? (
        <Text style={styles.empty}>
          No matches yet. Finish one and your records will show up here.
        </Text>
      ) : (
        <View
          accessible
          accessibilityLabel={`${totals.wins} wins, ${totals.draws} draws, ${totals.losses} losses`}
          style={styles.totals}
        >
          {(
            [
              ["Wins", totals.wins],
              ["Draws", totals.draws],
              ["Losses", totals.losses],
            ] as const
          ).map(([label, value]) => (
            <View key={label} style={styles.total}>
              <Text style={styles.totalValue}>{value}</Text>
              <Text style={styles.totalLabel}>{label}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.list}>
        {LEVELS.filter((level) => level.progression === "standard").map(
          (level) => {
            const stats = data.stats.byLevel[level.id];
            const unlocked = data.unlockedLevelIds.includes(level.id);
            const best = stats?.bestSolvedAttempts;
            return (
              <View
                key={level.id}
                style={[styles.row, !unlocked && styles.rowLocked]}
                accessible
                accessibilityLabel={`${level.label}. ${
                  unlocked ? "Unlocked" : "Locked"
                }. ${stats?.gamesPlayed ?? 0} matches. Best solve: ${
                  best === null || best === undefined
                    ? "none yet"
                    : `${best} guesses`
                }.`}
              >
                <View style={styles.rowMain}>
                  <Text style={styles.levelName}>{level.label}</Text>
                  <Text style={styles.levelMeta}>
                    {unlocked
                      ? `${stats?.wins ?? 0}W · ${stats?.draws ?? 0}D · ${
                          stats?.losses ?? 0
                        }L`
                      : "Locked"}
                  </Text>
                </View>
                <View style={styles.best}>
                  <Text style={styles.bestValue}>
                    {best === null || best === undefined ? "—" : best}
                  </Text>
                  <Text style={styles.totalLabel}>best</Text>
                </View>
              </View>
            );
          },
        )}
      </View>

      {resetError ? (
        <Text accessibilityRole="alert" style={styles.resetError}>
          {resetError}
        </Text>
      ) : null}
      <TextAction title="Reset records" onPress={() => setResetOpen(true)} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  resetError: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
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
  empty: {
    color: colors.mutedText,
    fontSize: type.body,
    lineHeight: 23,
    marginBottom: space.lg,
  },
  totals: {
    flexDirection: "row",
    gap: space.xl,
    marginBottom: space.xl,
  },
  total: { alignItems: "flex-start" },
  totalValue: {
    color: colors.ink,
    fontSize: 36,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  totalLabel: { color: colors.mutedText, fontSize: 13 },
  list: { gap: space.md, marginBottom: space.lg },
  row: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1,
    flexDirection: "row",
    minHeight: 72,
    padding: space.lg,
  },
  rowLocked: { backgroundColor: colors.disabledBg },
  rowMain: { flex: 1, gap: 2 },
  levelName: { color: colors.ink, fontSize: 18, fontWeight: "800" },
  levelMeta: { color: colors.mutedText, fontSize: 14 },
  best: { alignItems: "center" },
  bestValue: {
    color: colors.ink,
    fontSize: 24,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
});
