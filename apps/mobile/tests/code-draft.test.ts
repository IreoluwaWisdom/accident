import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appendSymbol,
  backspace,
  codeOf,
  emptySlots,
  firstEmptyIndex,
  isComplete,
  moveSymbol,
  placeSymbol,
  removeAt,
  slotsFromCode,
} from "../src/lib/code-draft";

test("tapping fills slots left to right", () => {
  let slots = emptySlots(4);
  slots = appendSymbol(slots, "7", null);
  slots = appendSymbol(slots, "2", null);
  assert.deepEqual(slots, ["7", "2", null, null]);
  assert.equal(codeOf(slots), "72");
  assert.equal(isComplete(slots), false);
});

test("rapid sequential taps always commit to the next empty slot", () => {
  let slots = emptySlots(4);
  for (const symbol of ["0", "6", "2", "9"]) {
    slots = appendSymbol(slots, symbol, null);
  }
  assert.deepEqual(slots, ["0", "6", "2", "9"]);
});

test("manual targeting applies once, then entry returns to the first gap", () => {
  let slots = appendSymbol(emptySlots(4), "6", 2);
  slots = appendSymbol(slots, "0", null);
  slots = appendSymbol(slots, "2", null);
  assert.deepEqual(slots, ["0", "2", "6", null]);
});

test("a selected empty slot receives the next tapped digit", () => {
  const slots = appendSymbol(emptySlots(4), "5", 2);
  assert.deepEqual(slots, [null, null, "5", null]);
  assert.equal(firstEmptyIndex(slots), 0);
});

test("a selected slot that is already filled falls back to the first empty", () => {
  const slots = appendSymbol(["1", null, null], "9", 0);
  assert.deepEqual(slots, ["1", "9", null]);
});

test("a digit already in the code is never added twice", () => {
  const slots = appendSymbol(["4", null, null], "4", null);
  assert.deepEqual(slots, ["4", null, null]);
});

test("dropping a digit into a slot replaces what was there", () => {
  const slots = placeSymbol(["1", "2", "3"], 1, "9");
  assert.deepEqual(slots, ["1", "9", "3"]);
});

test("placing a digit that is elsewhere moves it", () => {
  const slots = placeSymbol(["1", "2", null], 2, "1");
  assert.deepEqual(slots, [null, "2", "1"]);
});

test("moving into an empty slot relocates the digit", () => {
  assert.deepEqual(moveSymbol(["1", null, "3"], 0, 1), [null, "1", "3"]);
});

test("moving onto a filled slot swaps the two digits", () => {
  assert.deepEqual(moveSymbol(["1", "2", "3"], 0, 2), ["3", "2", "1"]);
});

test("moving to the same or an invalid slot changes nothing", () => {
  const slots = ["1", "2", null] as const;
  assert.equal(moveSymbol(slots, 1, 1), slots);
  assert.equal(moveSymbol(slots, 0, 5), slots);
});

test("backspace clears the right-most filled slot, even after a gap", () => {
  assert.deepEqual(backspace(["1", null, "3", null]), ["1", null, null, null]);
  assert.deepEqual(backspace(emptySlots(3)), [null, null, null]);
});

test("removing a slot leaves a gap and a leading zero is preserved", () => {
  const slots = slotsFromCode("0123", 4);
  assert.equal(codeOf(slots), "0123");
  assert.deepEqual(removeAt(slots, 1), ["0", null, "2", "3"]);
  assert.equal(isComplete(slots), true);
});

test("a code with a gap is not complete and has no full code", () => {
  const slots = removeAt(slotsFromCode("1234", 4), 2);
  assert.equal(isComplete(slots), false);
  assert.equal(codeOf(slots), "124");
});
