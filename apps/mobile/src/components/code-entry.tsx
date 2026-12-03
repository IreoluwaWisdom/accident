import { useEffect, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { ReactNode } from "react";
import type {
  GestureResponderEvent,
  HostInstance,
  PanResponderGestureState,
} from "react-native";

import type { CodeDraft } from "../lib/code-draft";
import { feedback, useShake } from "../lib/motion";
import { colors, radius, space, tabular, type } from "../theme";
import { Tile, UtilityKey } from "./ui";

/* ------------------------------------------------------------------ */
/* Drag controller                                                     */
/* ------------------------------------------------------------------ */

type Rect = Readonly<{ x: number; y: number; w: number; h: number }>;
type DragSource =
  | Readonly<{ kind: "key"; symbol: string }>
  | Readonly<{ kind: "slot"; index: number; symbol: string }>;
type MeasurableRef = { current: HostInstance | null };

const DRAG_THRESHOLD = 8;
const KEYS_PER_ROW = 5;

type DragController = Readonly<{
  begin(
    source: DragSource,
    event: GestureResponderEvent,
    sourceRef: MeasurableRef,
  ): void;
  move(gesture: PanResponderGestureState): void;
  /** Returns true when the touch was a drag (so it is not also a tap). */
  end(gesture: PanResponderGestureState): boolean;
  cancel(): void;
}>;

/**
 * One touch handler for both keys and filled slots. A short touch is a tap;
 * moving more than a few points turns it into a drag.
 */
function useDragHandle(options: {
  enabled: boolean;
  source: DragSource;
  targetRef: MeasurableRef;
  controller: DragController;
  onTap: () => void;
}) {
  const latest = useRef(options);
  latest.current = options;
  const [pressed, setPressed] = useState(false);
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.enabled,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        setPressed(true);
        const current = latest.current;
        current.controller.begin(current.source, event, current.targetRef);
      },
      onPanResponderMove: (_event, gesture) => {
        latest.current.controller.move(gesture);
      },
      onPanResponderRelease: (_event, gesture) => {
        setPressed(false);
        const current = latest.current;
        if (!current.controller.end(gesture)) {
          current.onTap();
        }
      },
      onPanResponderTerminate: () => {
        setPressed(false);
        latest.current.controller.cancel();
      },
    }),
  ).current;
  return { handlers: responder.panHandlers, pressed };
}

/* ------------------------------------------------------------------ */
/* Code entry: slots + keypad with tap and drag                        */
/* ------------------------------------------------------------------ */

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
  /** Rendered between the slots and the keypad (e.g. Show / Random). */
  between?: ReactNode;
  draft: CodeDraft;
  alphabet: string;
  label: string;
  masked?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  /** Show Clear and delete keys under the digits. */
  showUtility?: boolean;
}>) {
  const { width } = useWindowDimensions();
  const slotSize = width < 360 ? 52 : width < 420 ? 58 : 64;
  const length = draft.slots.length;

  const shake = useShake(invalid);
  useEffect(() => {
    if (invalid) {
      feedback.warn();
    }
  }, [invalid]);

  const rootRef = useRef<HostInstance | null>(null);
  const keypadRef = useRef<HostInstance | null>(null);
  const slotRefs = useRef<(HostInstance | null)[]>([]);
  const geometry = useRef<{
    slots: (Rect | null)[];
    keypad: Rect | null;
    origin: { x: number; y: number } | null;
    started: boolean;
    source: DragSource | null;
    hover: number | null;
    overKeypad: boolean;
  }>({
    slots: [],
    keypad: null,
    origin: null,
    started: false,
    source: null,
    hover: null,
    overKeypad: false,
  });
  const ghost = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [ghostSymbol, setGhostSymbol] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const lengthRef = useRef(length);
  lengthRef.current = length;
  const slotSizeRef = useRef(slotSize);
  slotSizeRef.current = slotSize;
  const rootSize = useRef({ width: 0, height: 0 });

  function reset(): void {
    const state = geometry.current;
    state.started = false;
    state.source = null;
    state.origin = null;
    state.hover = null;
    state.overKeypad = false;
    setGhostSymbol(null);
    setHover(null);
    setDragFrom(null);
  }

  function fingerInRoot(
    gesture: PanResponderGestureState,
  ): { x: number; y: number } | null {
    const origin = geometry.current.origin;
    return origin
      ? { x: gesture.moveX - origin.x, y: gesture.moveY - origin.y }
      : null;
  }

  function slotAt(point: { x: number; y: number }): number | null {
    let best: number | null = null;
    let bestDistance = Infinity;
    geometry.current.slots.forEach((rect, index) => {
      if (!rect) {
        return;
      }
      const slack = 10;
      const inside =
        point.x >= rect.x - slack &&
        point.x <= rect.x + rect.w + slack &&
        point.y >= rect.y - slack &&
        point.y <= rect.y + rect.h + slack;
      if (!inside) {
        return;
      }
      const distance = Math.hypot(
        point.x - (rect.x + rect.w / 2),
        point.y - (rect.y + rect.h / 2),
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  }

  const controller = useRef<DragController>({
    begin(source, event, sourceRef) {
      const state = geometry.current;
      state.started = false;
      state.origin = null;
      state.source = source;
      state.hover = null;
      state.overKeypad = false;
      const root = rootRef.current;
      if (!root) {
        return;
      }
      const { pageX, pageY, locationX, locationY } = event.nativeEvent;
      let sourceRect: Rect | null = null;
      const count = lengthRef.current;
      let pending = count + 2;
      const settle = (): void => {
        pending -= 1;
        if (pending === 0 && sourceRect && geometry.current.source) {
          geometry.current.origin = {
            x: pageX - locationX - sourceRect.x,
            y: pageY - locationY - sourceRect.y,
          };
        }
      };
      state.slots = Array.from({ length: count }, () => null);
      for (let index = 0; index < count; index += 1) {
        const node = slotRefs.current[index];
        if (!node) {
          settle();
          continue;
        }
        node.measureLayout(
          root,
          (x, y, w, h) => {
            geometry.current.slots[index] = { x, y, w, h };
            settle();
          },
          settle,
        );
      }
      if (keypadRef.current) {
        keypadRef.current.measureLayout(
          root,
          (x, y, w, h) => {
            geometry.current.keypad = { x, y, w, h };
            settle();
          },
          settle,
        );
      } else {
        settle();
      }
      if (sourceRef.current) {
        sourceRef.current.measureLayout(
          root,
          (x, y, w, h) => {
            sourceRect = { x, y, w, h };
            settle();
          },
          settle,
        );
      } else {
        settle();
      }
    },

    move(gesture) {
      const state = geometry.current;
      if (!state.source) {
        return;
      }
      if (!state.started) {
        if (
          state.source.symbol === "" ||
          Math.hypot(gesture.dx, gesture.dy) < DRAG_THRESHOLD
        ) {
          return;
        }
        state.started = true;
        setGhostSymbol(state.source.symbol);
        if (state.source.kind === "slot") {
          setDragFrom(state.source.index);
        }
        feedback.tap();
      }
      const point = fingerInRoot(gesture);
      if (!point) {
        return;
      }
      const size = slotSizeRef.current;
      const bounds = rootSize.current;
      // Float above the finger, but stay inside this area so the digit is
      // never hidden behind other parts of the screen.
      const above = point.y - size - 28;
      const desiredY = above >= 0 ? above : point.y - size / 2;
      ghost.setValue({
        x: Math.min(
          Math.max(point.x - size / 2, 0),
          Math.max(bounds.width - size, 0),
        ),
        y: Math.min(Math.max(desiredY, 0), Math.max(bounds.height - size, 0)),
      });
      const next = slotAt(point);
      if (next !== state.hover) {
        state.hover = next;
        setHover(next);
      }
      const pad = state.keypad;
      state.overKeypad =
        pad !== null &&
        point.x >= pad.x &&
        point.x <= pad.x + pad.w &&
        point.y >= pad.y &&
        point.y <= pad.y + pad.h;
    },

    end(gesture) {
      const state = geometry.current;
      const source = state.source;
      const wasDrag = state.started;
      if (source && wasDrag) {
        const point = fingerInRoot(gesture);
        const target = point ? slotAt(point) : null;
        const current = draftRef.current;
        if (target !== null) {
          if (source.kind === "key") {
            current.place(target, source.symbol);
          } else {
            current.move(source.index, target);
          }
          feedback.confirm();
        } else if (source.kind === "slot" && state.overKeypad) {
          current.remove(source.index);
          feedback.confirm();
        }
      }
      reset();
      return wasDrag;
    },

    cancel() {
      reset();
    },
  }).current;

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
    <View
      ref={rootRef}
      collapsable={false}
      onLayout={(event) => {
        rootSize.current = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        };
      }}
      style={[styles.root, ghostSymbol !== null && styles.rootDragging]}
    >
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
          <SlotTile
            key={index}
            index={index}
            symbol={symbol}
            size={slotSize}
            masked={masked}
            highlighted={
              hover === index ||
              (hover === null && activeIndex === index && !disabled)
            }
            dimmed={dragFrom === index}
            enabled={!disabled}
            controller={controller}
            draft={draft}
            registerRef={(node) => {
              slotRefs.current[index] = node;
            }}
          />
        ))}
      </Animated.View>

      {between}

      <View ref={keypadRef} collapsable={false} style={styles.keypad}>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keyRow}>
            {row.map((symbol) => (
              <DragKey
                key={symbol}
                symbol={symbol}
                enabled={!disabled && !used.has(symbol)}
                controller={controller}
                onTap={() => {
                  feedback.tap();
                  draft.append(symbol);
                }}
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

      {ghostSymbol !== null ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.ghost,
            {
              width: slotSize,
              height: slotSize,
              transform: ghost.getTranslateTransform(),
            },
          ]}
        >
          <Text style={[styles.ghostText, tabular]}>{ghostSymbol}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function DragKey({
  symbol,
  enabled,
  controller,
  onTap,
}: Readonly<{
  symbol: string;
  enabled: boolean;
  controller: DragController;
  onTap: () => void;
}>) {
  const ref = useRef<HostInstance | null>(null);
  const { handlers, pressed } = useDragHandle({
    enabled,
    source: { kind: "key", symbol },
    targetRef: ref,
    controller,
    onTap,
  });
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityRole="button"
      accessibilityLabel={symbol}
      accessibilityState={{ disabled: !enabled }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={(event) => {
        if (enabled && event.nativeEvent.actionName === "activate") {
          onTap();
        }
      }}
      style={[
        styles.key,
        !enabled && styles.keyDisabled,
        pressed && enabled && styles.keyPressed,
      ]}
      {...handlers}
    >
      <Text
        pointerEvents="none"
        maxFontSizeMultiplier={1.3}
        style={[
          styles.keyText,
          tabular,
          !enabled && { color: colors.disabledFg },
        ]}
      >
        {symbol}
      </Text>
    </View>
  );
}

function SlotTile({
  index,
  symbol,
  size,
  masked,
  highlighted,
  dimmed,
  enabled,
  controller,
  draft,
  registerRef,
}: Readonly<{
  index: number;
  symbol: string | null;
  size: number;
  masked: boolean;
  highlighted: boolean;
  dimmed: boolean;
  enabled: boolean;
  controller: DragController;
  draft: CodeDraft;
  registerRef: (node: HostInstance | null) => void;
}>) {
  const ownRef = useRef<HostInstance | null>(null);
  const filled = symbol !== null;
  const { handlers } = useDragHandle({
    enabled,
    source: { kind: "slot", index, symbol: symbol ?? "" },
    targetRef: ownRef,
    controller,
    onTap: () => {
      if (filled) {
        feedback.tap();
        draft.remove(index);
      } else {
        draft.select(index);
      }
    },
  });
  return (
    <View
      ref={(node) => {
        ownRef.current = node;
        registerRef(node);
      }}
      collapsable={false}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`Slot ${index + 1}: ${
        symbol === null ? "empty" : masked ? "filled, hidden" : symbol
      }`}
      accessibilityHint={
        symbol === null
          ? "Double tap to choose this slot"
          : "Double tap to clear"
      }
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={(event) => {
        if (!enabled || event.nativeEvent.actionName !== "activate") {
          return;
        }
        if (filled) {
          draft.remove(index);
        } else {
          draft.select(index);
        }
      }}
      style={{ opacity: dimmed ? 0.35 : 1 }}
      {...handlers}
    >
      <View pointerEvents="none">
        <Tile
          symbol={symbol === null ? "" : masked ? "•" : symbol}
          size={size}
          active={highlighted}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.lg },
  rootDragging: { zIndex: 50, elevation: 50 },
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
  keyDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.disabledBg,
  },
  keyPressed: { backgroundColor: colors.border, transform: [{ scale: 0.96 }] },
  keyText: { color: colors.ink, fontSize: type.key, fontWeight: "600" },
  ghost: {
    alignItems: "center",
    backgroundColor: colors.ink,
    borderRadius: radius.tile,
    elevation: 12,
    justifyContent: "center",
    left: 0,
    opacity: 0.9,
    position: "absolute",
    top: 0,
  },
  ghostText: { color: colors.onInk, fontSize: 34, fontWeight: "700" },
});
