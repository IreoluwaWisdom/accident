import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import { GameError, LEVELS } from "@accident/game-core";
import type { GuessRecord } from "@accident/game-core";

import {
  AppHeader,
  BlankScreen,
  ConfirmSheet,
  GuessBoard,
  IconButton,
  OwnCode,
  PrimaryButton,
  RivalStrip,
  ScreenShell,
  SegmentedControl,
  UtilityKey,
} from "../components/ui";
import { feedback } from "../lib/motion";
import { CodeEntry } from "../components/code-entry";
import { useCodeDraft } from "../lib/code-draft";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, radius, space, tabular } from "../theme";

type BoardView = "you" | "rival";

export default function PlayScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<BoardView>("you");
  const { height } = useWindowDimensions();
  const compact = height < 700;
  const [notesOpen, setNotesOpen] = useState(false);
  const [codeVisible, setCodeVisible] = useState(true);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const data = snapshot.data;
  const match = data?.activeMatch;
  const level = match
    ? LEVELS.find((candidate) => candidate.id === match.rulesId)
    : undefined;
  const draft = useCodeDraft(level?.length ?? 4);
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
    return <BlankScreen />;
  }

  const activeLevel = level;
  const controlled = match.mode === "controlled";
  // Not while saving: the store updates before the draft is cleared.
  const complete = draft.complete;
  const alreadyGuessed =
    !submitting &&
    complete &&
    playerGuesses.some((record) => record.code === draft.code);
  const lastBot = botGuesses[botGuesses.length - 1];
  const round = playerGuesses.length + 1;
  const finalRound = round >= activeLevel.soloPar;
  const guessesLeft = Math.max(activeLevel.soloPar - round, 0);
  const progress = playerGuesses.length / activeLevel.soloPar;
  const closing =
    lastBot !== undefined && lastBot.clue.dead >= activeLevel.length - 1;
  const hot = controlled
    ? finalRound || progress >= 0.5 || closing
    : guessesLeft <= 2;
  const tensionCaption = controlled
    ? computerLine(round, progress, finalRound, closing)
    : finalRound
      ? "Final guess. Make it count."
      : `Par ${activeLevel.soloPar} · ${guessesLeft} ${guessesLeft === 1 ? "guess" : "guesses"} left`;

  async function submit(): Promise<void> {
    if (submitting || !complete || alreadyGuessed) {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const nextData = await store.submitGuess(draft.code);
      const nextMatch = nextData.activeMatch;
      const nextRound =
        nextMatch?.mode === "controlled"
          ? nextMatch.rounds[nextMatch.rounds.length - 1]
          : undefined;
      if (nextRound && nextRound.botClue.dead >= activeLevel.length - 1) {
        feedback.close();
      } else {
        feedback.confirm();
      }
      draft.clear();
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
    setLeaveOpen(true);
  }

  function leaveMatch(): void {
    setLeaveOpen(false);
    setSubmitting(true);
    store
      .abandonMatch()
      .then(() => router.replace("/results"))
      .catch((quitError: unknown) => {
        console.error("Unable to abandon solo match", quitError);
        setError("The match could not be saved as abandoned.");
      })
      .finally(() => setSubmitting(false));
  }

  // Against the computer the target round stays hidden; benchmark shows par.
  const roundLabel = controlled
    ? `Round ${playerGuesses.length + 1}`
    : `Attempt ${playerGuesses.length + 1}/${activeLevel.soloPar}`;

  return (
    <ScreenShell scroll={false}>
      <ConfirmSheet
        visible={leaveOpen}
        title="Leave this match?"
        message="It will be marked abandoned and won't count as a win or loss. To pause instead, use the back arrow."
        confirmLabel="Leave match"
        cancelLabel="Keep playing"
        destructive
        onConfirm={leaveMatch}
        onCancel={() => setLeaveOpen(false)}
      />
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

      <RivalStrip
        name={controlled ? "Computer" : "Benchmark"}
        caption={tensionCaption}
        hot={hot}
        total={activeLevel.soloPar}
        done={playerGuesses.length}
        last={controlled ? lastBot : undefined}
        closing={closing}
        compact={compact}
        showTrack={!controlled}
      />
      {controlled ? (
        <SegmentedControl
          value={view}
          onChange={setView}
          options={[
            ["you", "You", "Your guesses"],
            ["rival", "Computer", "Computer's guesses"],
          ]}
        />
      ) : null}

      <GuessBoard
        guesses={view === "you" ? playerGuesses : botGuesses}
        emptyText={
          view === "you" ? "Make your first guess." : "No computer guesses yet."
        }
      />

      <View style={styles.dock}>
        <View style={styles.dockTop}>
          {match.mode === "controlled" ? (
            <OwnCode
              code={match.humanSecret}
              visible={codeVisible}
              onToggle={() => setCodeVisible((value) => !value)}
            />
          ) : (
            <View />
          )}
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
        </View>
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

        <CodeEntry
          draft={draft}
          alphabet={activeLevel.alphabet}
          label="Current guess"
          invalid={alreadyGuessed}
          disabled={submitting}
        />
        <View style={styles.actionRow}>
          <UtilityKey
            label="Clear"
            accessibilityLabel="Clear"
            onPress={draft.clear}
            disabled={submitting || draft.isEmpty}
          />
          <UtilityKey
            label="⌫"
            accessibilityLabel="Delete last"
            onPress={draft.backspace}
            disabled={submitting || draft.isEmpty}
          />
          <View style={styles.guessButton}>
            <PrimaryButton
              title="Guess"
              loading={submitting}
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
  dock: { gap: space.sm, paddingBottom: space.sm },
  dockTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  notesToggle: {
    alignItems: "center",
    paddingHorizontal: space.sm,
    justifyContent: "center",
    minHeight: 48,
  },
  notesToggleText: { color: colors.mutedText, fontSize: 14, fontWeight: "600" },
  notes: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  note: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.tile,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48,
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

/** Uncertain, non-numeric lines. Varied by round so they don't repeat. */
function computerLine(
  round: number,
  progress: number,
  finalRound: boolean,
  closing: boolean,
): string {
  if (finalRound) {
    return "Now or never.";
  }
  if (closing) {
    return pick(
      [
        "It's close. Very close.",
        "The computer can almost taste it.",
        "One good guess and it's over.",
      ],
      round,
    );
  }
  if (round === 1) {
    return "The computer is already working on your code.";
  }
  if (progress < 0.4) {
    return pick(
      [
        "The computer has a theory.",
        "It's narrowing things down.",
        "Don't get comfortable.",
      ],
      round,
    );
  }
  if (progress < 0.7) {
    return pick(
      [
        "It's circling your code.",
        "That didn't slow it down.",
        "The computer is getting uncomfortably close.",
      ],
      round,
    );
  }
  return pick(
    [
      "It could land any moment.",
      "Any guess could be its last.",
      "The computer is almost there.",
    ],
    round,
  );
}

function pick(lines: readonly string[], seed: number): string {
  return lines[seed % lines.length] ?? lines[0] ?? "";
}
