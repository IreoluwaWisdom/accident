import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";

import { useReducedMotion } from "../lib/motion";
import { colors, radius } from "../theme";

/** A looping 0 → 1 value on the native driver. Static when motion is reduced. */
function useLoop(duration: number, delay = 0): Animated.Value {
  const reduced = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      value.setValue(0.5);
      return;
    }
    value.setValue(0);
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(value, {
          toValue: 1,
          duration: duration / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 0,
          duration: duration / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(Math.max(0, 300 - delay)),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [delay, duration, reduced, value]);
  return value;
}

/** Three softly pulsing dots. For buttons and "waiting" lines. */
export function LoadingDots({
  color = colors.ink,
  size = 8,
  label = "Loading",
}: Readonly<{ color?: string; size?: number; label?: string }>) {
  const first = useLoop(600, 0);
  const second = useLoop(600, 120);
  const third = useLoop(600, 240);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={styles.dots}
    >
      {[first, second, third].map((value, index) => (
        <Animated.View
          key={index}
          style={{
            backgroundColor: color,
            borderRadius: size / 2,
            height: size,
            opacity: value.interpolate({
              inputRange: [0, 1],
              outputRange: [0.3, 1],
            }),
            transform: [
              {
                scale: value.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.8, 1.1],
                }),
              },
            ],
            width: size,
          }}
        />
      ))}
    </View>
  );
}

const TILE_TONES = [
  { background: colors.ink, foreground: colors.onInk },
  { background: colors.surface, foreground: colors.ink },
  { background: colors.accent, foreground: colors.onInk },
] as const;

/** The brand loader: three question tiles bobbing in turn. */
export function TileLoader({
  label = "Loading",
  size = 36,
}: Readonly<{ label?: string; size?: number }>) {
  const first = useLoop(900, 0);
  const second = useLoop(900, 150);
  const third = useLoop(900, 300);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      style={styles.tiles}
    >
      {[first, second, third].map((value, index) => (
        <Animated.View
          key={index}
          style={[
            styles.tile,
            {
              backgroundColor: TILE_TONES[index]?.background,
              height: size,
              width: size,
              transform: [
                {
                  translateY: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -8],
                  }),
                },
                {
                  rotate: value.interpolate({
                    inputRange: [0, 1],
                    outputRange: ["-3deg", "3deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <Text
            maxFontSizeMultiplier={1}
            style={[
              styles.tileGlyph,
              { color: TILE_TONES[index]?.foreground, fontSize: size * 0.55 },
            ]}
          >
            ?
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** Full-area centred loader. */
export function CenteredLoader({
  label = "Loading",
}: Readonly<{ label?: string }>) {
  return (
    <View style={styles.centered}>
      <TileLoader label={label} />
    </View>
  );
}

/** Thin indeterminate bar for background work such as reconnecting. */
export function SyncBar({
  label = "Reconnecting",
}: Readonly<{ label?: string }>) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (reduced || width === 0) {
      progress.setValue(0.35);
      return;
    }
    progress.setValue(0);
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1300,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [progress, reduced, width]);
  const barWidth = Math.max(width * 0.35, 40);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.syncTrack}
    >
      <Animated.View
        style={[
          styles.syncBar,
          {
            width: barWidth,
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-barWidth, width],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { alignItems: "center", flexDirection: "row", gap: 6 },
  tiles: { alignItems: "flex-end", flexDirection: "row", gap: 10 },
  tile: {
    alignItems: "center",
    borderColor: colors.border,
    borderRadius: radius.tile,
    borderWidth: 1,
    justifyContent: "center",
  },
  tileGlyph: { fontWeight: "800" },
  centered: { alignItems: "center", flex: 1, justifyContent: "center" },
  syncTrack: {
    backgroundColor: colors.border,
    borderRadius: 2,
    height: 4,
    marginVertical: 6,
    overflow: "hidden",
  },
  syncBar: {
    backgroundColor: colors.accent,
    borderRadius: 2,
    height: 4,
  },
});
