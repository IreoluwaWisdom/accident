import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { scoreGuess } from "@accident/game-core";
import type { GuessRecord } from "@accident/game-core";

import {
  AppHeader,
  ClueBadge,
  CodeSlots,
  DigitKeypad,
  GuessBoard,
  PrimaryButton,
  ScreenShell,
  TextAction,
  Tile,
  UtilityKey,
} from "../components/ui";
import { feedback } from "../lib/motion";
import { useLocalStore } from "../features/local/local-store-provider";
import { colors, space, type } from "../theme";

const tutorialRules = {
  id: "tutorial-example",
  version: 1,
  length: 4,
  alphabet: "0123456789",
  soloPar: 7,
  friendMaxRounds: 12,
} as const;
const exampleSecret = "1964";
const exampleGuess = "2604";
const exampleClue = scoreGuess(exampleSecret, exampleGuess, tutorialRules);
const practiceSecret = "8025";

export default function TutorialScreen() {
  const router = useRouter();
  const { snapshot, store } = useLocalStore();
  const alreadyDone = snapshot.data?.tutorialCompleted === true;
  const [step, setStep] = useState<"learn" | "practice">("learn");
  const [guess, setGuess] = useState("");
  const [tries, setTries] = useState<readonly GuessRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function leave(): void {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  async function complete(): Promise<void> {
    if (alreadyDone) {
      leave();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await store.finishTutorial();
      router.replace("/difficulty");
    } catch (saveError) {
      console.error("Unable to save tutorial progress", saveError);
      setError("Progress could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const repeated = tries.some((record) => record.code === guess);
  const solved = tries.some((record) => record.code === practiceSecret);
  const celebrated = useRef(false);
  useEffect(() => {
    if (solved && !celebrated.current) {
      celebrated.current = true;
      feedback.win();
    }
  }, [solved]);

  function submitPractice(): void {
    if (guess.length !== tutorialRules.length || repeated) {
      return;
    }
    setTries((current) => [
      ...current,
      {
        code: guess,
        clue: scoreGuess(practiceSecret, guess, tutorialRules),
      },
    ]);
    setGuess("");
  }

  if (step === "learn") {
    return (
      <ScreenShell>
        <AppHeader onBack={leave} />
        <Text accessibilityRole="header" style={styles.heading}>
          Crack the hidden code
        </Text>
        <Text style={styles.body}>
          Every code uses different digits. After each guess you get two clues.
        </Text>

        <View style={styles.clueRow}>
          <ClueBadge kind="dead" count={1} />
          <Text style={styles.clueText}>Right symbol, right place.</Text>
        </View>
        <View style={styles.clueRow}>
          <ClueBadge kind="injured" count={1} />
          <Text style={styles.clueText}>Right symbol, wrong place.</Text>
        </View>

        <View
          style={styles.example}
          accessible
          accessibilityLabel={`Example. Secret ${[...exampleSecret].join(" ")}. Guess ${[...exampleGuess].join(" ")}. The 4 is Dead. The 6 is Injured. Result: ${exampleClue.dead} Dead, ${exampleClue.injured} Injured.`}
        >
          <Text style={styles.exampleLabel}>Example</Text>
          <View style={styles.tileRow}>
            <Text style={styles.rowLabel}>Secret</Text>
            {[...exampleSecret].map((symbol, index) => (
              <Tile key={index} symbol={symbol} size={44} />
            ))}
          </View>
          <View style={styles.tileRow}>
            <Text style={styles.rowLabel}>Guess</Text>
            {[...exampleGuess].map((symbol, index) => (
              <Tile key={index} symbol={symbol} size={44} tone="ink" />
            ))}
          </View>
          <View style={styles.tileRow}>
            <Text style={styles.rowLabel} />
            <ClueBadge kind="dead" count={exampleClue.dead} />
            <ClueBadge kind="injured" count={exampleClue.injured} />
          </View>
          <Text style={styles.exampleNote}>
            4 is in the right place. 6 is in the code, but in another spot. In
            real games you only see the counts, never which digits matched.
          </Text>
        </View>

        <View style={styles.actions}>
          <PrimaryButton title="Try it" onPress={() => setStep("practice")} />
          {alreadyDone ? null : (
            <TextAction
              title="Skip"
              onPress={() => void complete()}
              disabled={saving}
            />
          )}
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
      </ScreenShell>
    );
  }

  return (
    <ScreenShell scroll={false}>
      <AppHeader onBack={() => setStep("learn")} title="Practice" />
      <Text style={styles.body}>
        {solved
          ? "You cracked it. Ready for a real match?"
          : "A 4-digit code is hidden. Guess until you crack it. This practice doesn't count as a match."}
      </Text>
      <View style={styles.board}>
        <GuessBoard guesses={tries} />
      </View>
      {solved ? (
        <View style={styles.actions}>
          <PrimaryButton
            title={
              saving ? "Saving…" : alreadyDone ? "Back to game" : "Let's play"
            }
            onPress={() => void complete()}
            disabled={saving}
          />
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.dock}>
          {repeated ? (
            <Text accessibilityRole="alert" style={styles.error}>
              You already tried that code.
            </Text>
          ) : null}
          <CodeSlots
            length={tutorialRules.length}
            value={guess}
            label="Practice guess"
            invalid={repeated}
          />
          <DigitKeypad
            alphabet={tutorialRules.alphabet}
            value={guess}
            showUtility={false}
            full={guess.length >= tutorialRules.length}
            onSymbol={(symbol) => setGuess((value) => value + symbol)}
            onBackspace={() => setGuess((value) => value.slice(0, -1))}
            onClear={() => setGuess("")}
          />
          <View style={styles.actionRow}>
            <UtilityKey
              label="Clear"
              accessibilityLabel="Clear"
              onPress={() => setGuess("")}
              disabled={guess.length === 0}
            />
            <UtilityKey
              label="⌫"
              accessibilityLabel="Delete last"
              onPress={() => setGuess((value) => value.slice(0, -1))}
              disabled={guess.length === 0}
            />
            <View style={styles.guessButton}>
              <PrimaryButton
                title="Guess"
                onPress={submitPractice}
                disabled={guess.length !== tutorialRules.length || repeated}
              />
            </View>
          </View>
          {alreadyDone ? null : (
            <TextAction
              title="Skip"
              onPress={() => void complete()}
              disabled={saving}
            />
          )}
        </View>
      )}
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
  body: {
    color: colors.mutedText,
    fontSize: type.body,
    lineHeight: 23,
    marginBottom: space.lg,
    marginTop: space.sm,
  },
  clueRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: space.md,
    marginBottom: space.md,
  },
  clueText: { color: colors.ink, flex: 1, fontSize: type.body },
  example: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    gap: space.md,
    marginVertical: space.lg,
    padding: space.lg,
  },
  exampleLabel: { color: colors.mutedText, fontSize: 13, fontWeight: "700" },
  tileRow: { alignItems: "center", flexDirection: "row", gap: space.sm },
  rowLabel: { color: colors.mutedText, fontSize: 13, width: 52 },
  exampleNote: { color: colors.mutedText, fontSize: 14, lineHeight: 20 },
  actions: { gap: space.sm, paddingBottom: space.md },
  board: { flex: 1, minHeight: 120 },
  dock: { gap: space.sm, paddingBottom: space.sm },
  actionRow: { flexDirection: "row", gap: space.sm },
  guessButton: { flex: 3 },
  error: {
    color: colors.exactFg,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
});
