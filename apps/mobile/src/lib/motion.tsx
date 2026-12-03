import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import type { StyleProp, ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";

/* ------------------------------------------------------------------ */
/* Reduced motion                                                      */
/* ------------------------------------------------------------------ */

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) {
        setReduced(value);
      }
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/* ------------------------------------------------------------------ */
/* Haptics (best effort, never blocks input)                           */
/* ------------------------------------------------------------------ */

function safely(run: () => Promise<void>): void {
  void run().catch(() => undefined);
}

export const feedback = {
  /** A key press or selection. */
  tap(): void {
    safely(() => Haptics.selectionAsync());
  },
  /** A guess or code was accepted. */
  confirm(): void {
    safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  /** The rival landed a guess that is close to cracking the code. */
  close(): void {
    safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },
  /** Victory. */
  win(): void {
    safely(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    );
  },
  /** Very light nudge: invalid input or a subdued outcome. */
  warn(): void {
    safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
};

/* ------------------------------------------------------------------ */
/* Light animation primitives (native driver, 120–300ms)               */
/* ------------------------------------------------------------------ */

/** Fades and lifts its children in once on mount. */
export function FadeIn({
  children,
  delay = 0,
  duration = 220,
  distance = 4,
  style,
}: Readonly<{
  children: ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      delay,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delay, duration, progress, reduced]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Gentle scale-in (no overshoot) when `trigger` changes to a truthy value. */
export function usePop(trigger: unknown, delay = 0): Animated.Value {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const mounted = useRef(false);
  useEffect(() => {
    // Never pop on first paint: tiles that arrive with a screen stay still.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!trigger || reduced) {
      scale.setValue(1);
      return;
    }
    scale.setValue(0.94);
    Animated.sequence([
      Animated.delay(delay),
      Animated.timing(scale, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [trigger, delay, reduced, scale]);
  return scale;
}

/** Horizontal shake that plays each time `active` turns true. */
export function useShake(active: boolean): Animated.Value {
  const reduced = useReducedMotion();
  const offset = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduced) {
      return;
    }
    Animated.sequence([
      Animated.timing(offset, {
        toValue: 3,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.timing(offset, {
        toValue: -3,
        duration: 110,
        useNativeDriver: true,
      }),
      Animated.timing(offset, {
        toValue: 0,
        duration: 70,
        useNativeDriver: true,
      }),
    ]).start();
  }, [active, offset, reduced]);
  return offset;
}
