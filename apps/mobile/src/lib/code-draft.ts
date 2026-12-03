import { useCallback, useMemo, useState } from "react";

/** A code being typed: one entry per slot, `null` when the slot is empty. */
export type Slots = readonly (string | null)[];

/* ------------------------------------------------------------------ */
/* Pure operations (unit tested)                                       */
/* ------------------------------------------------------------------ */

export function emptySlots(length: number): Slots {
  return Array.from({ length }, () => null);
}

export function normalizeSlots(slots: Slots, length: number): Slots {
  return Array.from({ length }, (_, index) => slots[index] ?? null);
}

export function firstEmptyIndex(slots: Slots): number {
  return slots.findIndex((symbol) => symbol === null);
}

export function isComplete(slots: Slots): boolean {
  return slots.length > 0 && slots.every((symbol) => symbol !== null);
}

/** Filled symbols in slot order. Equals the full code once complete. */
export function codeOf(slots: Slots): string {
  return slots.filter((symbol): symbol is string => symbol !== null).join("");
}

/** Puts `symbol` in slot `index`, removing it from any other slot first. */
export function placeSymbol(
  slots: Slots,
  index: number,
  symbol: string,
): Slots {
  if (index < 0 || index >= slots.length) {
    return slots;
  }
  return slots.map((current, position) =>
    position === index ? symbol : current === symbol ? null : current,
  );
}

/** Tap entry: fills the selected empty slot, otherwise the first empty one. */
export function appendSymbol(
  slots: Slots,
  symbol: string,
  selected: number | null,
): Slots {
  if (slots.includes(symbol)) {
    return slots;
  }
  const target =
    selected !== null && slots[selected] === null
      ? selected
      : firstEmptyIndex(slots);
  return target === -1 ? slots : placeSymbol(slots, target, symbol);
}

export function removeAt(slots: Slots, index: number): Slots {
  return slots.map((symbol, position) => (position === index ? null : symbol));
}

/** Clears the right-most filled slot. */
export function backspace(slots: Slots): Slots {
  for (let index = slots.length - 1; index >= 0; index -= 1) {
    if (slots[index] !== null) {
      return removeAt(slots, index);
    }
  }
  return slots;
}

/** Moves the digit in `from` to `to`; swaps when `to` is already filled. */
export function moveSymbol(slots: Slots, from: number, to: number): Slots {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= slots.length ||
    to >= slots.length
  ) {
    return slots;
  }
  return slots.map((symbol, position) =>
    position === from
      ? (slots[to] ?? null)
      : position === to
        ? (slots[from] ?? null)
        : symbol,
  );
}

export function slotsFromCode(code: string, length: number): Slots {
  return normalizeSlots([...code], length);
}

/* ------------------------------------------------------------------ */
/* Hook                                                                */
/* ------------------------------------------------------------------ */

export type CodeDraft = Readonly<{
  slots: Slots;
  /** Filled symbols in order; the whole code when `complete`. */
  code: string;
  complete: boolean;
  isEmpty: boolean;
  /** Slot chosen by tapping an empty slot, or null. */
  selected: number | null;
  select(index: number | null): void;
  append(symbol: string): void;
  place(index: number, symbol: string): void;
  move(from: number, to: number): void;
  remove(index: number): void;
  backspace(): void;
  clear(): void;
  setAll(code: string): void;
}>;

export function useCodeDraft(length: number): CodeDraft {
  const [state, setState] = useState<{
    slots: Slots;
    selected: number | null;
  }>({ slots: emptySlots(length), selected: null });

  const slots = useMemo(
    () => normalizeSlots(state.slots, length),
    [state.slots, length],
  );

  const append = useCallback((symbol: string) => {
    setState((current) => ({
      slots: appendSymbol(current.slots, symbol, current.selected),
      selected: null,
    }));
  }, []);
  const place = useCallback((index: number, symbol: string) => {
    setState((current) => ({
      slots: placeSymbol(current.slots, index, symbol),
      selected: null,
    }));
  }, []);
  const move = useCallback((from: number, to: number) => {
    setState((current) => ({
      slots: moveSymbol(current.slots, from, to),
      selected: null,
    }));
  }, []);
  const remove = useCallback((index: number) => {
    setState((current) => ({
      slots: removeAt(current.slots, index),
      selected: index,
    }));
  }, []);
  const back = useCallback(() => {
    setState((current) => ({
      slots: backspace(current.slots),
      selected: null,
    }));
  }, []);
  const clear = useCallback(() => {
    setState({ slots: emptySlots(length), selected: null });
  }, [length]);
  const setAll = useCallback(
    (code: string) => {
      setState({ slots: slotsFromCode(code, length), selected: null });
    },
    [length],
  );
  const select = useCallback((index: number | null) => {
    setState((current) => ({ ...current, selected: index }));
  }, []);

  return useMemo(
    () => ({
      slots,
      code: codeOf(slots),
      complete: isComplete(slots),
      isEmpty: slots.every((symbol) => symbol === null),
      selected: state.selected,
      select,
      append,
      place,
      move,
      remove,
      backspace: back,
      clear,
      setAll,
    }),
    [
      slots,
      state.selected,
      select,
      append,
      place,
      move,
      remove,
      back,
      clear,
      setAll,
    ],
  );
}
