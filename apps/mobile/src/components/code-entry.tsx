import { useEffect } from "react";
import { Animated, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { ReactNode } from "react";

import type { CodeDraft } from "../lib/code-draft";
import { feedback, useShake } from "../lib/motion";
import { colors, radius, space, tabular, type } from "../theme";
import { Tile, UtilityKey } from "./ui";

const KEYS_PER_ROW = 5;

/** Tap-only code input. State commits first; the destination Tile owns the decorative pop. */
export function CodeEntry({
  draft,
  alphabet,
  label,
  masked = false,
  invalid = false,
  disabled = false,
  showUtility = false,
  between,
}: Readonly<{
  between?: ReactNode;
  draft: CodeDraft;
  alphabet: string;
  label: string;
  masked?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  showUtility?: boolean;
}>) {
  const { width } = useWindowDimensions();
  const slotSize = width < 360 ? 52 : width < 420 ? 58 : 64;
  const length = draft.slots.length;
  const shake = useShake(invalid);

  useEffect(() => {
    if (invalid) feedback.warn();
  }, [invalid]);

  const used = new Set(draft.slots.filter((s): s is string => s !== null));
  const symbols = [...alphabet];
  const rows: string[][] = [];
  for (let index = 0; index < symbols.length; index += KEYS_PER_ROW) {
    rows.push(symbols.slice(index, index + KEYS_PER_ROW));
  }
  const firstEmpty = draft.slots.findIndex((symbol) => symbol === null);
  const activeIndex =
    draft.selected !== null && draft.slots[draft.selected] === null
      ? draft.selected
      : firstEmpty;

  return (
    <View style={styles.root}>
      <Animated.View
        accessibilityLabel={`${label}: ${
          draft.isEmpty
            ? "empty"
            : masked
              ? `${draft.code.length} of ${length} entered, hidden`
              : draft.slots.map((symbol) => symbol ?? "blank").join(" ")
        }`}
        style={[styles.slots, { transform: [{ translateX: shake }] }]}
      >
        {draft.slots.map((symbol, index) => (
          <SlotButton
            key={index}
            index={index}
            symbol={symbol}
            size={slotSize}
            masked={masked}
            focused={activeIndex === index && !disabled}
            enabled={!disabled}
            draft={draft}
          />
        ))}
      </Animated.View>

      {between}

      <View style={styles.keypad}>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((symbol) => (
              <DigitKey
                key={symbol}
                symbol={symbol}
                enabled={!disabled && !used.has(symbol)}
                onPress={() => draft.append(symbol)}
              />
            ))}
          </View>
        ))}
        {showUtility ? (
          <View style={styles.keyRow}>
            <UtilityKey
              label="Clear"
              accessibilityLabel="Clear"
              onPress={draft.clear}
              disabled={disabled || draft.isEmpty}
            />
            <UtilityKey
              label="⌫"
              accessibilityLabel="Delete last"
              onPress={draft.backspace}
              disabled={disabled || draft.isEmpty}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

function DigitKey({ symbol, enabled, onPress }: Readonly<{
  symbol: string;
  enabled: boolean;
  onPress: () => void;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={symbol}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => {
        feedback.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.key,
        !enabled && styles.keyDisabled,
        pressed && enabled && styles.keyPressed,
      ]}
    >
      <Text
        pointerEvents="none"
        maxFontSizeMultiplier={1.3}
        style={[styles.keyText, tabular, !enabled && styles.keyTextDisabled]}
      >
        {symbol}
      </Text>
    </Pressable>
  );
}

function SlotButton({ index, symbol, size, masked, focused, enabled, draft }: Readonly<{
  index: number;
  symbol: string | null;
  size: number;
  masked: boolean;
  focused: boolean;
  enabled: boolean;
  draft: CodeDraft;
}>) {
  const filled = symbol !== null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Slot ${index + 1}: ${
        symbol === null ? "empty" : masked ? "filled, hidden" : symbol
      }`}
      accessibilityHint={
        filled ? "Double tap to clear this digit" : "Double tap to enter the next digit here"
      }
      accessibilityState={{ disabled: !enabled, selected: focused }}
      disabled={!enabled}
      onPress={() => {
        feedback.tap();
        if (filled) draft.remove(index);
        else draft.select(index);
      }}
      style={({ pressed }) => pressed && enabled && styles.slotPressed}
    >
      <Tile
        symbol={symbol === null ? "" : masked ? "•" : symbol}
        size={size}
        active={focused}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
  slots: { flexDirection: "row", gap: space.sm, justifyContent: "center" },
  slotPressed: { opacity: 0.72 },
  keypad: { gap: space.sm },
  keyRow: { flexDirection: "row", gap: space.sm },
  key: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.tile,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingVertical: space.sm,
  },
  keyDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.disabledBg,
    opacity: 0.72,
  },
  keyPressed: { backgroundColor: colors.border, transform: [{ scale: 0.97 }] },
  keyText: { color: colors.ink, fontSize: type.key, fontWeight: "600" },
  keyTextDisabled: { color: colors.disabledFg },
});
