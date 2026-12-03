import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { ScrollViewInstance, StyleProp, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { GuessRecord } from "@accident/game-core";

import { feedback, FadeIn, usePop, useShake } from "../lib/motion";
import { colors, radius, space, tabular, type } from "../theme";

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export function useGutter(): number {
  const { width } = useWindowDimensions();
  return width < 360 ? space.lg : 20;
}

/** Screen container. `scroll` pages scroll; arena-style pages fill the screen. */
export function ScreenShell({
  children,
  scroll = true,
}: Readonly<{ children: ReactNode; scroll?: boolean }>) {
  const gutter = useGutter();
  // Always scrollable so large text or a small screen never clips content.
  // `flexGrow` lets flex:1 children (arena board, hero) fill a tall screen.
  return (
    <SafeAreaView style={styles.shell}>
      <KeyboardAvoidingView style={styles.shellFill} behavior="padding">
        <ScrollView
          contentContainerStyle={[
            styles.shellScroll,
            { paddingHorizontal: gutter },
            !scroll && { paddingBottom: space.sm },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function AppHeader({
  title,
  onBack,
  backLabel = "Back",
  right,
}: Readonly<{
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
}>) {
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            hitSlop={4}
            onPress={onBack}
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.iconButtonPressed,
            ]}
          >
            <Text style={styles.iconGlyph}>‹</Text>
          </Pressable>
        ) : null}
      </View>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={styles.headerTitle}
      >
        {title ?? ""}
      </Text>
      <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
    </View>
  );
}

export function IconButton({
  glyph,
  label,
  onPress,
  disabled = false,
}: Readonly<{
  glyph: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        pressed && styles.iconButtonPressed,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={styles.iconGlyph}>{glyph}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

type ButtonProps = Readonly<{
  title: string;
  subtitle?: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}>;

export function PrimaryButton({
  title,
  subtitle,
  onPress,
  disabled = false,
  accessibilityHint,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.buttonPrimary,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.buttonTitle,
          { color: disabled ? colors.disabledFg : colors.onInk },
        ]}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={[
            styles.buttonSubtitle,
            {
              color: disabled ? colors.disabledFg : colors.onInk,
              opacity: 0.8,
            },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  subtitle,
  onPress,
  disabled = false,
  accessibilityHint,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles.buttonSecondary,
        disabled && { opacity: 0.45 },
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonTitle, { color: colors.ink }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.buttonSubtitle, { color: colors.mutedText }]}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Quiet text-only action (How to play, My records…). 48dp target. */
export function TextAction({
  title,
  onPress,
  disabled = false,
}: Readonly<{ title: string; onPress: () => void; disabled?: boolean }>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.textAction,
        disabled && { opacity: 0.4 },
        pressed && !disabled && { opacity: 0.6 },
      ]}
    >
      <Text style={styles.textActionLabel}>{title}</Text>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */
/* Tiles, slots and keypad                                             */
/* ------------------------------------------------------------------ */

/** A single decorative or live tile. */
export function Tile({
  symbol,
  size = 56,
  tone = "surface",
  active = false,
  delay = 0,
}: Readonly<{
  symbol: string;
  size?: number;
  tone?: "surface" | "ink" | "accent";
  active?: boolean;
  /** Stagger the pop-in (ms). */
  delay?: number;
}>) {
  const scale = usePop(symbol === "" ? null : symbol, delay);
  const background =
    tone === "ink"
      ? colors.ink
      : tone === "accent"
        ? colors.accent
        : colors.surface;
  const foreground = tone === "surface" ? colors.ink : colors.onInk;
  return (
    <Animated.View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          backgroundColor: background,
          borderColor: active ? colors.ink : colors.border,
          borderWidth: active ? 2 : 1,
          transform: [{ scale }],
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.2}
        style={[
          styles.tileText,
          tabular,
          { color: foreground, fontSize: Math.round(size * 0.55) },
        ]}
      >
        {symbol}
      </Text>
    </Animated.View>
  );
}

/** The code being typed. The next empty slot is highlighted. */
export function CodeSlots({
  length,
  value,
  masked = false,
  label,
  invalid = false,
}: Readonly<{
  length: number;
  value: string;
  masked?: boolean;
  label: string;
  /** Shakes once (with a gentle haptic) each time this turns true. */
  invalid?: boolean;
}>) {
  const shake = useShake(invalid);
  useEffect(() => {
    if (invalid) {
      feedback.warn();
    }
  }, [invalid]);
  const { width } = useWindowDimensions();
  const size = width < 360 ? 52 : width < 420 ? 58 : 64;
  const symbols = [...value];
  return (
    <Animated.View
      accessible
      accessibilityLabel={`${label}: ${
        symbols.length === 0
          ? "empty"
          : masked
            ? `${symbols.length} of ${length} entered, hidden`
            : symbols.join(" ")
      }`}
      style={[styles.slots, { transform: [{ translateX: shake }] }]}
    >
      {Array.from({ length }, (_, index) => {
        const symbol = symbols[index];
        return (
          <Tile
            key={index}
            size={size}
            symbol={symbol === undefined ? "" : masked ? "•" : symbol}
            active={index === symbols.length && symbols.length < length}
          />
        );
      })}
    </Animated.View>
  );
}

const KEYS_PER_ROW = 5;

export function UtilityKey({
  label,
  accessibilityLabel,
  onPress,
  disabled,
  flex = 1,
}: Readonly<{
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled: boolean;
  flex?: number;
}>) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        feedback.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.key,
        styles.keyUtility,
        { flex },
        disabled && styles.keyDisabled,
        pressed && !disabled && styles.keyPressed,
      ]}
    >
      <Text maxFontSizeMultiplier={1.3} style={styles.keyUtilityText}>
        {label}
      </Text>
    </Pressable>
  );
}

export function DigitKeypad({
  alphabet,
  value,
  onSymbol,
  onBackspace,
  onClear,
  disabled = false,
  full = false,
  showUtility = true,
}: Readonly<{
  showUtility?: boolean;
  alphabet: string;
  value: string;
  onSymbol: (symbol: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  disabled?: boolean;
  /** True when the code already has every slot filled. */
  full?: boolean;
}>) {
  const symbols = [...alphabet];
  const rows: string[][] = [];
  for (let index = 0; index < symbols.length; index += KEYS_PER_ROW) {
    rows.push(symbols.slice(index, index + KEYS_PER_ROW));
  }
  const empty = value.length === 0;
  return (
    <View style={styles.keypad} accessibilityLabel="Keypad">
      {rows.map((row, rowIndex) => (
        <View key={rowIndex} style={styles.keyRow}>
          {row.map((symbol) => {
            const unavailable = disabled || full || value.includes(symbol);
            return (
              <Pressable
                key={symbol}
                accessibilityRole="button"
                accessibilityLabel={symbol}
                accessibilityState={{ disabled: unavailable }}
                disabled={unavailable}
                onPress={() => {
                  feedback.tap();
                  onSymbol(symbol);
                }}
                style={({ pressed }) => [
                  styles.key,
                  unavailable && styles.keyDisabled,
                  pressed && !unavailable && styles.keyPressed,
                ]}
              >
                <Text
                  maxFontSizeMultiplier={1.3}
                  style={[
                    styles.keyText,
                    tabular,
                    unavailable && { color: colors.disabledFg },
                  ]}
                >
                  {symbol}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      {showUtility ? (
        <View style={styles.keyRow}>
          <UtilityKey
            label="Clear"
            accessibilityLabel="Clear"
            onPress={onClear}
            disabled={disabled || empty}
          />
          <UtilityKey
            label="⌫"
            accessibilityLabel="Delete last"
            onPress={onBackspace}
            disabled={disabled || empty}
          />
        </View>
      ) : null}
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: Readonly<{
  options: readonly (readonly [T, string, string])[];
  value: T;
  onChange: (value: T) => void;
}>) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map(([key, label, a11y]) => (
        <Pressable
          key={key}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === key }}
          accessibilityLabel={a11y}
          onPress={() => onChange(key)}
          style={[styles.segmentItem, value === key && styles.segmentActive]}
        >
          <Text
            style={[
              styles.segmentText,
              value === key && { color: colors.onInk },
            ]}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** App-styled confirmation sheet. Replaces the native OS alert. */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: Readonly<{
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}>) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.scrim}>
        <Pressable
          accessibilityLabel={cancelLabel}
          accessibilityRole="button"
          onPress={onCancel}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView edges={["bottom"]} style={styles.sheetSafe}>
          <View accessibilityViewIsModal style={styles.sheet}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>
              {title}
            </Text>
            <Text style={styles.sheetMessage}>{message}</Text>
            <View style={styles.sheetActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={confirmLabel}
                onPress={onConfirm}
                style={({ pressed }) => [
                  styles.button,
                  {
                    backgroundColor: destructive ? colors.exactFg : colors.ink,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.buttonTitle, { color: colors.onInk }]}>
                  {confirmLabel}
                </Text>
              </Pressable>
              <SecondaryButton title={cancelLabel} onPress={onCancel} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Friend-mode pieces                                                  */
/* ------------------------------------------------------------------ */

/** Compact, non-blocking status strip (reconnecting, retry, refreshing). */
export function ConnectionBanner({
  message,
  actionLabel,
  onAction,
}: Readonly<{
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}>) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={styles.banner}
    >
      <Text style={styles.bannerText}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          onPress={onAction}
          style={styles.bannerAction}
        >
          <Text style={styles.bannerActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The invite code as large tiles, with copy and share actions. */
export function RoomCodeCard({
  code,
  onCopy,
  onShare,
}: Readonly<{ code: string; onCopy: () => void; onShare: () => void }>) {
  const { width } = useWindowDimensions();
  const gutter = useGutter();
  const tileSize = Math.min(
    46,
    Math.floor(
      (width - gutter * 2 - 48 - space.sm * (code.length - 1)) / code.length,
    ),
  );
  return (
    <View style={styles.roomCard}>
      <Text style={styles.roomCardLabel}>Room code</Text>
      <View
        accessible
        accessibilityLabel={`Room code ${[...code].join(" ")}`}
        style={styles.roomTiles}
      >
        {[...code].map((symbol, index) => (
          <Tile key={index} symbol={symbol} size={tileSize} />
        ))}
      </View>
      <View style={styles.roomActions}>
        <View style={{ flex: 1 }}>
          <SecondaryButton title="Copy" onPress={onCopy} />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton title="Share invite" onPress={onShare} />
        </View>
      </View>
    </View>
  );
}

/** Two-player readiness indicators. */
export function ReadyPills({
  items,
  readyWord = "ready",
  waitingWord = "not ready",
}: Readonly<{
  items: readonly { label: string; ready: boolean }[];
  readyWord?: string;
  waitingWord?: string;
}>) {
  return (
    <View style={styles.pills}>
      {items.map((item) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label}: ${item.ready ? readyWord : waitingWord}`}
          style={[
            styles.pill,
            { backgroundColor: item.ready ? colors.winBg : colors.disabledBg },
          ]}
        >
          <Text
            style={[
              styles.pillText,
              { color: item.ready ? colors.winFg : colors.disabledFg },
            ]}
          >
            {item.ready ? "✓ " : "… "}
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Tension: round track and rival strip                                */
/* ------------------------------------------------------------------ */

/** Segmented progress toward the round limit. `hot` warms the colour. */
export function RoundTrack({
  total,
  done,
  hot = false,
}: Readonly<{ total: number; done: number; hot?: boolean }>) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Round ${Math.min(done + 1, total)} of ${total}`}
      accessibilityValue={{ min: 0, max: total, now: done }}
      style={styles.track}
    >
      {Array.from({ length: total }, (_, index) => {
        const filled = index < done;
        const current = index === done;
        return (
          <View
            key={index}
            style={[
              styles.trackSegment,
              {
                backgroundColor: filled
                  ? hot
                    ? colors.accent
                    : colors.ink
                  : current
                    ? colors.accent
                    : colors.border,
                opacity: filled || current ? 1 : 0.7,
              },
            ]}
          />
        );
      })}
    </View>
  );
}

/**
 * What the other side has done, always visible above the board: a caption,
 * how far the round count has advanced, and their latest revealed guess.
 * Everything shown comes from real, already-revealed results.
 */
export function RivalStrip({
  name,
  caption,
  hot = false,
  total,
  done,
  last,
  closing = false,
  compact = false,
  showTrack = true,
  children,
}: Readonly<{
  showTrack?: boolean;
  name: string;
  caption: string;
  hot?: boolean;
  total: number;
  done: number;
  last?: GuessRecord;
  closing?: boolean;
  compact?: boolean;
  children?: ReactNode;
}>) {
  const lastLabel = last
    ? ` ${name}'s last guess: ${[...last.code].join(" ")}. ${last.clue.dead} Dead, ${last.clue.injured} Injured.`
    : "";
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${caption}.${lastLabel}`}
      style={styles.strip}
    >
      <View style={styles.stripTop}>
        <Text style={styles.stripName}>{name}</Text>
        <Text
          style={[
            styles.stripCaption,
            hot && { color: colors.accentText, fontWeight: "800" },
          ]}
        >
          {caption}
        </Text>
      </View>
      {showTrack ? <RoundTrack total={total} done={done} hot={hot} /> : null}
      {children}
      {last && !compact ? (
        <FadeIn key={done} duration={220} distance={6}>
          <View style={styles.stripLast}>
            <Text style={styles.stripLastLabel}>Last guess</Text>
            <View style={styles.stripTiles}>
              {[...last.code].map((symbol, index) => (
                <Tile key={index} symbol={symbol} size={28} />
              ))}
            </View>
            <View style={styles.stripClues}>
              <ClueBadge kind="dead" count={last.clue.dead} />
              <ClueBadge kind="injured" count={last.clue.injured} />
            </View>
            {closing ? <Text style={styles.closing}>Closing in</Text> : null}
          </View>
        </FadeIn>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Clues and history                                                   */
/* ------------------------------------------------------------------ */

/** Aggregate clue only. Shape + label + colour; never per-symbol colouring. */
export function ClueBadge({
  kind,
  count,
}: Readonly<{ kind: "dead" | "injured"; count: number }>) {
  const dead = kind === "dead";
  return (
    <View
      style={[
        styles.clue,
        {
          backgroundColor: dead ? colors.exactBg : colors.misplacedBg,
        },
      ]}
    >
      <Text
        style={[
          styles.clueText,
          tabular,
          { color: dead ? colors.exactFg : colors.misplacedFg },
        ]}
      >
        {count} {dead ? "Dead" : "Injured"}
      </Text>
    </View>
  );
}

export function GuessRow({
  attempt,
  record,
  latest,
  animate = false,
}: Readonly<{
  attempt: number;
  record: GuessRecord;
  latest: boolean;
  animate?: boolean;
}>) {
  const { dead, injured } = record.clue;
  const row = (
    <View
      accessible
      accessibilityLabel={`Attempt ${attempt}: ${[...record.code].join(" ")}. ${dead} Dead, ${injured} Injured.`}
      style={[styles.guessRow, latest && styles.guessRowLatest]}
    >
      <Text style={[styles.attempt, tabular]}>#{attempt}</Text>
      <Text
        adjustsFontSizeToFit
        numberOfLines={1}
        style={[styles.guessCode, tabular]}
      >
        {[...record.code].join(" ")}
      </Text>
      <View style={styles.clues}>
        <ClueBadge kind="dead" count={dead} />
        <ClueBadge kind="injured" count={injured} />
      </View>
    </View>
  );
  return animate ? (
    <FadeIn duration={220} distance={6}>
      {row}
    </FadeIn>
  ) : (
    row
  );
}

/** The scrollable deduction board. Scrolls to newest only when a row is added. */
export function GuessBoard({
  guesses,
  emptyText = "Make your first guess.",
  showLegend = true,
  style,
}: Readonly<{
  guesses: readonly GuessRecord[];
  emptyText?: string;
  showLegend?: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const ref = useRef<ScrollViewInstance | null>(null);
  const lastCount = useRef(guesses.length);
  const previousLength = useRef(guesses.length);
  const grewByOne = guesses.length === previousLength.current + 1;
  useEffect(() => {
    previousLength.current = guesses.length;
  }, [guesses.length]);
  return (
    <View style={[styles.board, style]}>
      {showLegend ? (
        <Text style={styles.legend}>Dead = exact · Injured = misplaced</Text>
      ) : null}
      {guesses.length === 0 ? (
        <View style={styles.boardEmpty}>
          <Text style={styles.emptyText}>{emptyText}</Text>
        </View>
      ) : (
        <ScrollView
          ref={ref}
          style={styles.boardScroll}
          nestedScrollEnabled
          contentContainerStyle={styles.boardContent}
          accessibilityLabel="Guess history"
          onContentSizeChange={() => {
            if (guesses.length !== lastCount.current) {
              lastCount.current = guesses.length;
              ref.current?.scrollToEnd({ animated: true });
            }
          }}
          onLayout={() => ref.current?.scrollToEnd({ animated: false })}
        >
          {guesses.map((record, index) => (
            <GuessRow
              key={`${record.code}-${index}`}
              attempt={index + 1}
              record={record}
              latest={index === guesses.length - 1}
              animate={grewByOne && index === guesses.length - 1}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", gap: 3, height: 6 },
  trackSegment: { borderRadius: 3, flex: 1 },
  strip: { gap: space.sm, paddingVertical: space.sm },
  stripTop: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: space.md,
    justifyContent: "space-between",
  },
  stripName: { color: colors.ink, fontSize: 14, fontWeight: "800" },
  stripCaption: {
    color: colors.mutedText,
    flexShrink: 1,
    fontSize: 14,
    textAlign: "right",
  },
  stripLast: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  stripLastLabel: { color: colors.mutedText, fontSize: 13 },
  stripTiles: { flexDirection: "row", gap: 3 },
  stripClues: { flexDirection: "row", gap: space.xs },
  closing: { color: colors.accentText, fontSize: 13, fontWeight: "800" },
  scrim: {
    backgroundColor: "rgba(32, 40, 32, 0.45)",
    flex: 1,
    justifyContent: "flex-end",
  },
  sheetSafe: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  sheet: {
    gap: space.md,
    padding: space.xl,
  },
  sheetTitle: { color: colors.ink, fontSize: 22, fontWeight: "800" },
  sheetMessage: {
    color: colors.mutedText,
    fontSize: type.body,
    lineHeight: 23,
  },
  sheetActions: { gap: space.sm, marginTop: space.sm },
  banner: {
    alignItems: "center",
    backgroundColor: colors.warningBg,
    borderRadius: radius.tile,
    flexDirection: "row",
    gap: space.md,
    marginBottom: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  bannerText: { color: colors.warningFg, flex: 1, fontSize: 14 },
  bannerAction: {
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: space.sm,
  },
  bannerActionText: {
    color: colors.warningFg,
    fontSize: 14,
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  roomCard: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: space.lg,
    padding: space.xl,
  },
  roomCardLabel: { color: colors.mutedText, fontSize: 13, fontWeight: "700" },
  roomTiles: { flexDirection: "row", gap: space.sm },
  roomActions: { alignSelf: "stretch", flexDirection: "row", gap: space.sm },
  pills: { flexDirection: "row", gap: space.sm, justifyContent: "center" },
  pill: {
    borderRadius: 999,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  pillText: { fontSize: 14, fontWeight: "700" },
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
    minHeight: 48,
    minWidth: 104,
    paddingHorizontal: space.lg,
  },
  segmentActive: { backgroundColor: colors.ink },
  segmentText: { color: colors.ink, fontSize: 15, fontWeight: "700" },
  shell: { flex: 1, backgroundColor: colors.canvas },
  shellScroll: { flexGrow: 1, paddingBottom: space.xl },
  shellFill: { flex: 1 },

  header: {
    alignItems: "center",
    flexDirection: "row",
    minHeight: 56,
  },
  headerSide: { minWidth: 48 },
  headerRight: { alignItems: "flex-end" },
  headerTitle: {
    color: colors.ink,
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  iconButton: {
    alignItems: "center",
    borderRadius: 24,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  iconButtonPressed: { backgroundColor: colors.disabledBg },
  iconGlyph: { color: colors.ink, fontSize: 28, fontWeight: "600" },

  button: {
    alignItems: "center",
    borderRadius: radius.button,
    justifyContent: "center",
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  buttonPrimary: { backgroundColor: colors.ink },
  buttonSecondary: {
    backgroundColor: "transparent",
    borderColor: colors.ink,
    borderWidth: 1.5,
  },
  buttonDisabled: { backgroundColor: colors.disabledBg },
  buttonTitle: { fontSize: 17, fontWeight: "700", textAlign: "center" },
  buttonSubtitle: { fontSize: 13, marginTop: 2, textAlign: "center" },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  textAction: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: space.md,
  },
  textActionLabel: {
    color: colors.mutedText,
    fontSize: type.body,
    fontWeight: "600",
    textDecorationLine: "underline",
  },

  tile: {
    alignItems: "center",
    borderRadius: radius.tile,
    justifyContent: "center",
  },
  tileText: { fontWeight: "700" },
  slots: {
    flexDirection: "row",
    gap: space.sm,
    justifyContent: "center",
  },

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
  keyUtility: { backgroundColor: colors.canvas },
  keyDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.disabledBg,
  },
  keyPressed: { backgroundColor: colors.border, transform: [{ scale: 0.96 }] },
  keyText: { color: colors.ink, fontSize: type.key, fontWeight: "600" },
  keyUtilityText: { color: colors.ink, fontSize: 17, fontWeight: "700" },

  clue: {
    borderRadius: 8,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  clueText: { fontSize: type.label, fontWeight: "700" },
  guessRow: {
    alignItems: "center",
    borderRadius: radius.tile,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: "row",
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.md,
  },
  guessRowLatest: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
  },
  attempt: { color: colors.mutedText, fontSize: type.label, width: 30 },
  guessCode: {
    color: colors.ink,
    flex: 1,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 1,
  },
  clues: { alignItems: "flex-end", gap: space.xs },

  board: { flex: 1, minHeight: 150 },
  legend: {
    color: colors.mutedText,
    fontSize: 13,
    paddingBottom: space.sm,
    textAlign: "center",
  },
  boardScroll: { flex: 1 },
  boardContent: { gap: space.xs, paddingBottom: space.sm },
  boardEmpty: { alignItems: "center", flex: 1, justifyContent: "center" },
  emptyText: { color: colors.mutedText, fontSize: type.body },
});
