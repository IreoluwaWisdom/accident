import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { scoreGuess } from "@accident/game-core";

import {
  ActionButton,
  CodeKeypad,
  Page,
  PageTitle,
  Panel,
} from "../components/game-ui";
import { useLocalStore } from "../features/local/local-store-provider";

const tutorialRules = {
  id: "tutorial-example",
  version: 1,
  length: 4,
  alphabet: "0123456789",
  soloPar: 7,
  friendMaxRounds: 12,
} as const;
const workedExampleClue = scoreGuess("1964", "2604", tutorialRules);
const practiceSecret = "8025";

export default function TutorialScreen() {
  const router = useRouter();
  const { store } = useLocalStore();
  const [practiceGuess, setPracticeGuess] = useState("");
  const [practiceClue, setPracticeClue] = useState<{
    dead: number;
    injured: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function complete(): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await store.finishTutorial();
      router.replace("/difficulty");
    } catch (saveError) {
      console.error("Unable to save tutorial progress", saveError);
      setError("Tutorial progress could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page>
      <PageTitle
        title="How to play"
        subtitle="Use clues to discover the hidden code. Every code uses distinct symbols."
      />
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Read the clues
        </Text>
        <Text>
          Dead means a symbol is correct and in the right position. Injured
          means a symbol is in the code but in a different position. No clue
          tells you which symbols matched.
        </Text>
      </Panel>
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Worked example
        </Text>
        <Text>Secret 1964 · Guess 2604</Text>
        <Text>
          {workedExampleClue.dead} Dead · {workedExampleClue.injured} Injured
        </Text>
      </Panel>
      <Panel>
        <Text style={{ color: "#20251d", fontSize: 18, fontWeight: "700" }}>
          Practice guess
        </Text>
        <Text>Enter one four-digit code. Digits cannot repeat.</Text>
        <Text
          accessibilityLabel={`Practice code: ${[...practiceGuess].join(" ") || "empty"}`}
          style={{
            color: "#20251d",
            fontSize: 24,
            fontWeight: "800",
            letterSpacing: 8,
            textAlign: "center",
          }}
        >
          {practiceGuess.padEnd(4, "·")}
        </Text>
        <CodeKeypad
          alphabet={tutorialRules.alphabet}
          value={practiceGuess}
          onChange={setPracticeGuess}
          disabled={practiceClue !== null || practiceGuess.length >= 4}
        />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove last practice digit"
            onPress={() => setPracticeGuess((value) => value.slice(0, -1))}
            disabled={practiceClue !== null || practiceGuess.length === 0}
            style={{ padding: 10 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>
              Backspace
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear practice guess"
            onPress={() => setPracticeGuess("")}
            disabled={practiceClue !== null || practiceGuess.length === 0}
            style={{ padding: 10 }}
          >
            <Text style={{ color: "#40533b", fontWeight: "700" }}>Clear</Text>
          </Pressable>
        </View>
        {practiceClue ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: "#40533b", fontSize: 18, fontWeight: "700" }}
          >
            {practiceClue.dead} Dead · {practiceClue.injured} Injured. The
            practice secret was {practiceSecret}.
          </Text>
        ) : null}
        <ActionButton
          title="Submit practice guess"
          onPress={() => {
            if (practiceGuess.length === tutorialRules.length) {
              setPracticeClue(
                scoreGuess(practiceSecret, practiceGuess, tutorialRules),
              );
            }
          }}
          disabled={
            practiceGuess.length !== tutorialRules.length ||
            practiceClue !== null
          }
        />
      </Panel>
      <Text>
        In a controlled duel, solve the computer's code before the bot reaches
        your secret to win. Solve on the final round for a draw; otherwise the
        bot wins. A benchmark fallback has no bot and uses the same par limit.
        Your match is saved on this device.
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: "#a12622" }}>
          {error}
        </Text>
      ) : null}
      <ActionButton
        title={saving ? "Saving…" : "Continue to Rookie"}
        onPress={() => void complete()}
        disabled={saving}
      />
      <ActionButton
        title="Skip tutorial"
        onPress={() => void complete()}
        disabled={saving}
        secondary
      />
    </Page>
  );
}
