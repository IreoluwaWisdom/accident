import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { GameError, LEVELS } from "@accident/game-core";
import type { GuessRecord } from "@accident/game-core";

import {
  AppHeader,
  CodeSlots,
  DigitKeypad,
  GuessBoard,
  IconButton,
  PrimaryButton,
  ScreenShell,
  UtilityKey,
} from "../components/ui";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, radius, space, tabular } from "../theme";

type BoardView = "you" | "rival";

export default function PlayScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [guess, setGuess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<BoardView>("you");
  const [notesOpen, setNotesOpen] = useState(false);
  const data = snapshot.data;
  const match = data?.activeMatch;
  const level = match
    ? LEVELS.find((candidate) => candidate.id === match.rulesId)
    : undefined;
  const playerGuesses: readonly GuessRecord[] =
    match?.mode === "controlled"
      ? match.rounds.map((round) => ({
          code: round.humanGuess,
          clue: round.humanClue,
        }))
      : (match?.guesses ?? []);
  const botGuesses: readonly GuessRecord[] =
    match?.mode === "controlled"
      ? match.rounds.map((round) => ({
          code: round.botGuess,
          clue: round.botClue,
        }))
      : [];

  useEffect(() => {
    if (match && match.status !== "playing") {
      router.replace("/results");
    } else if (!match) {
      router.replace("/difficulty");
    }
  }, [match, router]);

  // Android back leaves the arena for Home; the match stays resumable.
  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        router.replace("/");
        return true;
      },
    );
    return () => subscription.remove();
  }, [router]);

  if (!data || !match || !level || match.status !== "playing") {
    return null;
  }

  const activeLevel = level;
  const controlled = match.mode === "controlled";
  const alreadyGuessed = playerGuesses.some((record) => record.code === guess);
  const complete = guess.length === activeLevel.length;
  const lastBot = botGuesses[botGuesses.length - 1];

  async function submit(): Promise<void> {
    if (submitting || !complete || alreadyGuessed) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const nextData = await store.submitGuess(guess);
      setGuess("");
      if (nextData.activeMatch?.status !== "playing") {
        router.replace("/results");
      }
    } catch (submitError) {
      console.error("Unable to submit solo guess", submitError);
      setError(
        submitError instanceof GameError &&
          submitError.code === "DUPLICATE_GUESS"
          ? "You already tried that code."
          : "Your guess could not be saved. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleMark(symbol: string): Promise<void> {
    setError(null);
    try {
      await store.toggleScratchpad(symbol);
    } catch (markError) {
      console.error("Unable to update scratchpad", markError);
      setError("The note could not be saved.");
    }
  }

  function confirmQuit(): void {
    Alert.alert(
      "Leave this match?",
      "It will be marked abandoned and won't count as a win or loss. To pause instead, use the back arrow.",
      [
        { text: "Keep playing", style: "cancel" },
        {
          text: "Leave match",
          style: "destructive",
          onPress: () => {
            setSubmitting(true);
            store
              .abandonMatch()
              .then(() => router.replace("/results"))
              .catch((quitError: unknown) => {
                console.error("Unable to abandon solo match", quitError);
                setError("The match could not be saved as abandoned.");
              })
              .finally(() => setSubmitting(false));
          },
        },
      ],
    );
  }

  const roundLabel = `${controlled ? "Round" : "Attempt"} ${
    playerGuesses.length + 1
  }/${activeLevel.soloPar}`;

  return (
    <ScreenShell scroll={false}>
      <AppHeader
        title={`${activeLevel.label} · ${roundLabel}`}
        backLabel="Pause and go home"
        onBack={() => router.replace("/")}
        right={
          <View style={styles.headerRight}>
            <IconButton
              glyph="?"
              label="How to play"
              onPress={() => router.push("/tutorial")}
            />
            <IconButton
              glyph="✕"
              label="Leave match"
              onPress={confirmQuit}
              disabled={submitting}
            />
          </View>
        }
      />

      {controlled ? (
        <View style={styles.segment} accessibilityRole="tablist">
          {(
            [
              ["you", "You"],
              ["rival", "Computer"],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === key }}
              accessibilityLabel={
                key === "you" ? "Your guesses" : "Computer's guesses"
              }
              onPress={() => setView(key)}
              style={[styles.segmentItem, view === key && styles.segmentActive]}
            >
              <Text
                style={[
                  styles.segmentText,
                  view === key && { color: colors.onInk },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {controlled
          ? lastBot
            ? `Computer's last guess: ${lastBot.clue.dead} Dead · ${lastBot.clue.injured} Injured`
            : "Computer is waiting for your first guess."
          : "Solve the fixed code before the benchmark."}
      </Text>

      <GuessBoard
        guesses={view === "you" ? playerGuesses : botGuesses}
        emptyText={
          view === "you" ? "Make your first guess." : "No computer guesses yet."
        }
      />

      <View style={styles.dock}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: notesOpen }}
          accessibilityLabel="Notes"
          onPress={() => setNotesOpen((open) => !open)}
          style={styles.notesToggle}
        >
          <Text style={styles.notesToggleText}>
            Notes {notesOpen ? "▾" : "▸"}
          </Text>
        </Pressable>
        {notesOpen ? (
          <View style={styles.notes}>
            {[...activeLevel.alphabet].map((symbol) => {
              const mark = match.scratchpad[symbol];
              return (
                <Pressable
                  key={symbol}
                  accessibilityRole="button"
                  accessibilityLabel={`${symbol}: ${
                    mark === "possible"
                      ? "possible"
                      : mark === "eliminated"
                        ? "eliminated"
                        : "no note"
                  }. Tap to change.`}
                  onPress={() => void toggleMark(symbol)}
                  style={[
                    styles.note,
                    mark === "possible" && styles.notePossible,
                    mark === "eliminated" && styles.noteEliminated,
                  ]}
                >
                  <Text
                    style={[
                      styles.noteText,
                      tabular,
                      mark === "eliminated" && {
                        textDecorationLine: "line-through",
                        color: colors.mutedText,
                      },
                    ]}
                  >
                    {symbol}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {alreadyGuessed ? (
          <Text accessibilityRole="alert" style={styles.error}>
            You already tried that code.
          </Text>
        ) : error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}

        <CodeSlots
          length={activeLevel.length}
          value={guess}
          label="Current guess"
        />
        <DigitKeypad
          alphabet={activeLevel.alphabet}
          value={guess}
          showUtility={false}
          full={complete}
          disabled={submitting}
          onSymbol={(symbol) => setGuess((value) => value + symbol)}
          onBackspace={() => setGuess((value) => value.slice(0, -1))}
          onClear={() => setGuess("")}
        />
        <View style={styles.actionRow}>
          <UtilityKey
            label="Clear"
            accessibilityLabel="Clear"
            onPress={() => setGuess("")}
            disabled={submitting || guess.length === 0}
          />
          <UtilityKey
            label="⌫"
            accessibilityLabel="Delete last"
            onPress={() => setGuess((value) => value.slice(0, -1))}
            disabled={submitting || guess.length === 0}
          />
          <View style={styles.guessButton}>
            <PrimaryButton
              title={submitting ? "Saving…" : "Guess"}
              onPress={() => void submit()}
              disabled={submitting || !complete || alreadyGuessed}
            />
          </View>
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  headerRight: { flexDirection: "row" },
  segment: {
    alignSelf: "center",
    backgroundColor: colors.disabledBg,
    borderRadius: radius.button,
    flexDirection: "row",
    padding: 3,
  },
  segmentItem: {
    alignItems: "center",
    borderRadius: radius.button - 3,
    justifyContent: "center",
    minHeight: 40,
    minWidth: 104,
    paddingHorizontal: space.lg,
  },
  segmentActive: { backgroundColor: colors.ink },
  segmentText: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  status: {
    color: colors.mutedText,
    fontSize: 14,
    paddingVertical: space.sm,
    textAlign: "center",
  },
  dock: { gap: space.sm, paddingBottom: space.sm },
  notesToggle: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
  },
  notesToggleText: { color: colors.mutedText, fontSize: 14, fontWeight: "600" },
  notes: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  note: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.tile,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  notePossible: { backgroundColor: colors.winBg, borderColor: colors.winFg },
  noteEliminated: { backgroundColor: colors.disabledBg },
  noteText: { color: colors.ink, fontSize: 18, fontWeight: "700" },
  error: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  actionRow: { flexDirection: "row", gap: space.sm },
  guessButton: { flex: 3 },
});
