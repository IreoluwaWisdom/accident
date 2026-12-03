import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "react-native";
import { useRef } from "react";
import type { ReactNode } from "react";
import type { ScrollViewInstance } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import type { Clue, GuessRecord } from "@accident/game-core";

import { colors } from "../theme";
import { AppHeader } from "./ui";

export function Page({ children }: Readonly<{ children: ReactNode }>) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.headerWrap}>
        <AppHeader
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
        />
      </View>
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.pageContent}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function PageTitle({
  title,
  subtitle,
}: Readonly<{ title: string; subtitle?: string }>) {
  return (
    <View style={styles.titleGroup}>
      <Text style={styles.title}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  disabled = false,
  secondary = false,
  accessibilityHint,
}: Readonly<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
  accessibilityHint?: string;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondaryButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressedButton,
      ]}
    >
      <Text
        style={[styles.buttonText, secondary && styles.secondaryButtonText]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Panel({ children }: Readonly<{ children: ReactNode }>) {
  return <View style={styles.panel}>{children}</View>;
}

export function ClueLabel({ clue }: Readonly<{ clue: Clue }>) {
  return (
    <Text
      accessibilityLabel={`${clue.dead} Dead, ${clue.injured} Injured`}
      style={styles.clue}
    >
      {clue.dead} Dead · {clue.injured} Injured
    </Text>
  );
}

export function GuessHistory({
  guesses,
}: Readonly<{ guesses: readonly GuessRecord[] }>) {
  const historyRef = useRef<ScrollViewInstance | null>(null);
  if (guesses.length === 0) {
    return <Text style={styles.muted}>Your guesses will appear here.</Text>;
  }
  return (
    <ScrollView
      ref={historyRef}
      style={styles.history}
      contentContainerStyle={styles.historyContent}
      nestedScrollEnabled
      accessibilityLabel="Guess history"
      onContentSizeChange={() =>
        historyRef.current?.scrollToEnd({ animated: false })
      }
    >
      {guesses.map((guess, index) => (
        <View
          key={`${guess.code}-${index}`}
          style={styles.guessRow}
          accessible
          accessibilityLabel={`Attempt ${index + 1}: ${guess.code}. ${guess.clue.dead} Dead, ${guess.clue.injured} Injured.`}
        >
          <Text style={styles.guessCode}>{guess.code}</Text>
          <ClueLabel clue={guess.clue} />
        </View>
      ))}
    </ScrollView>
  );
}

export function CodeKeypad({
  alphabet,
  value,
  onChange,
  disabled = false,
}: Readonly<{
  alphabet: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}>) {
  return (
    <View style={styles.keypad} accessibilityLabel="Code keypad">
      {[...alphabet].map((symbol) => {
        const alreadyUsed = value.includes(symbol);
        const unavailable = disabled || alreadyUsed;
        return (
          <Pressable
            key={symbol}
            accessibilityRole="button"
            accessibilityLabel={`Enter ${symbol}`}
            accessibilityState={{ disabled: unavailable }}
            disabled={unavailable}
            onPress={() => onChange(value + symbol)}
            style={({ pressed }) => [
              styles.key,
              unavailable && styles.disabledKey,
              pressed && !unavailable && styles.pressedKey,
            ]}
          >
            <Text style={styles.keyText}>{symbol}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function formatClue(clue: Clue): string {
  return `${clue.dead} Dead, ${clue.injured} Injured`;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  headerWrap: { paddingHorizontal: 12 },
  page: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  pageContent: {
    flexGrow: 1,
    gap: 18,
    padding: 24,
    paddingBottom: 40,
  },
  titleGroup: {
    gap: 8,
  },
  title: {
    color: colors.ink,
    fontSize: 32,
    fontWeight: "800",
  },
  subtitle: {
    color: colors.mutedText,
    fontSize: 16,
    lineHeight: 23,
  },
  button: {
    alignItems: "center",
    backgroundColor: colors.ink,
    borderRadius: 16,
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  secondaryButton: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.border,
    borderWidth: 1,
  },
  disabledButton: {
    opacity: 0.45,
  },
  pressedButton: {
    opacity: 0.8,
  },
  buttonText: {
    color: colors.onInk,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  secondaryButtonText: {
    color: colors.ink,
  },
  panel: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  clue: {
    color: colors.mutedText,
    fontSize: 14,
    fontWeight: "700",
  },
  muted: {
    color: colors.border,
    fontSize: 14,
    lineHeight: 20,
  },
  history: {
    maxHeight: 230,
  },
  historyContent: {
    gap: 10,
  },
  guessRow: {
    alignItems: "center",
    borderBottomColor: colors.disabledBg,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8,
  },
  guessCode: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 4,
  },
  keypad: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  key: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 10,
  },
  disabledKey: {
    opacity: 0.35,
  },
  pressedKey: {
    backgroundColor: colors.disabledBg,
  },
  keyText: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: "700",
  },
});
