# UI/UX redesign progress

Spec: `Accident_UI_UX_Design_Brief.md`. Game rules, solver, store and API are untouched; only views changed.

## Done (solo slice)

- `apps/mobile/src/theme.ts`: semantic colour, spacing, radius and type tokens.
- `apps/mobile/src/components/ui.tsx`: ScreenShell, AppHeader, Primary/SecondaryButton, TextAction, Tile, CodeSlots, DigitKeypad, UtilityKey, ClueBadge, GuessRow, GuessBoard, SegmentedControl.
- Home, difficulty (one tap per level), secret setup (slots + keypad), solo arena (fixed input dock, scrollable board, You/Computer toggle, collapsible notes) and results (friendly headlines, secrets as tiles).
- Native stack header removed. Legacy screens (tutorial, stats, friends, friend room) get a back arrow through `Page`.
- Android back in the arena goes Home and the match stays resumable. "Leave match" (✕) asks for confirmation and abandons.

- Tutorial: two steps (learn with the 1964/2604 worked example, then practise against a hidden code using the real scoring engine). Skip is available on first run; from in-game help it returns to the match. Practice never counts as a match.
- Records: totals, per-level W/D/L and best solve, empty state, confirmed reset.

- Friends: "Play together" with a Create/Join toggle, level chips, one room-code field and an editable default name. Friend room is phase-based (invite lobby with code tiles, copy/share and ready pills; masked secret entry; arena with You/Friend toggle, "Guess sent" waiting state and a compact reconnect banner; result with rematch). All polling, retry-persistence, idempotency and snapshot logic in `friend-room-screen.tsx` is unchanged; only rendering moved to the new kit.

## Accessibility and layout pass

- `ScreenShell` is keyboard-aware and always scrollable, so the keyboard no longer hides inputs and large text or small screens overflow into scrolling instead of clipping. Arena board has a minimum height.
- Friend entry: display name moved above the form; level chips show the digit count (the old tile rows overflowed the chips).
- Touch targets raised to 48dp (segmented tabs, notes keys, secret toggle). Disabled text colour darkened to pass 4.5:1. Fixed-size tile and key text caps font scaling so glyphs do not clip.
- Decorative home hero hidden from Android screen readers. App locked to the light theme until semantic dark tokens exist.
- Friendly copy for configuration and pending-request errors; native alerts replaced by `ConfirmSheet`.

## Motion and haptics

- `src/lib/motion.tsx`: reduced-motion hook, haptic helpers (`expo-haptics`) and three tiny native-driver animations (fade-in, tile pop, shake). All skip animation when the OS reduce-motion setting is on.
- Tiles pop when filled; a new guess row fades in once (not on every poll); a duplicate guess shakes the slots with a gentle haptic; results fade in and reveal secrets with staggered tile pops.
- Haptics: key tap, accepted guess/lock, win (success), loss (warning). Friend results vibrate only when a live match ends, and solo results only when the match finished in the last 15 seconds, so reopening a result stays quiet.
- Short screens (< 700dp tall) drop the arena status line so the board keeps room.

## Tension

- `RivalStrip` + `RoundTrack` sit above the board in both arenas. Solo: a segmented track toward the computer's target round, the computer's latest real guess and clue (fades in each round, with "Closing in" when its Dead count is length-1 or more) and a live caption ("3 guesses left to beat the computer" → "Final round. Crack it now for a draw."). A light haptic marks each computer guess, a firmer one when it is close.
- Friend: the same strip with "You / Friend: locked in vs still choosing" pills driven by the server's real `submittedThisRound` flags, captions such as "Your friend has locked in. Your move." and "Both locked in. Revealing…", a soft haptic when the friend locks in first, and another when a round resolves.
- Solo results state the round on which the computer cracked your code.
- Nothing is delayed or faked: all values come from results already revealed by the engine or the server, and input is never blocked.

## Drag to place

- `src/lib/code-draft.ts`: a code is now a row of slots that may have gaps (`useCodeDraft`). Pure operations (place, move/swap, remove, backspace, tap-append) are unit tested in `tests/code-draft.test.ts`.
- `src/components/code-entry.tsx` replaces the old slots + keypad in every code-entry screen (setup, solo arena, tutorial practice, friend secret and guess).
- Tap a digit: fills the selected empty slot, otherwise the first empty one. Tap an empty slot to choose it; tap a filled slot to clear it.
- Drag a digit from the keypad onto any slot (replaces what was there); drag between slots to move or swap; drag a placed digit back onto the keypad to remove it. A floating digit follows the finger, the slot under it highlights, with light haptics.
- Built on React Native's `PanResponder` (no new dependency). The gesture claims the touch on keys and filled slots, so touching the keypad does not scroll the page. Screen readers use the standard "activate" action instead of dragging.
- Not yet checked on a physical device; check Android scrolling conflicts and the drop targets on the smallest screen.

## Loading states

- `src/components/loaders.tsx`: `TileLoader` (three question tiles bobbing, for full-screen waits), `LoadingDots` (buttons, waiting cards, ready pills), `SyncBar` (thin sliding line for background reconnects). Native driver, static under reduce-motion, each with a screen-reader label.
- Replaced text such as "Reconnecting…", "Saving…", "Locking…", "Creating…" and "Loading your local game…". Buttons take a `loading` prop (dots in place of the label, presses ignored, `busy` announced). The friend room's reconnect shows `SyncBar` instead of a text banner; a pending-request banner keeps its Retry action and shows dots while checking.

## Not yet done

- Friend flow has only been type-checked and exported, not run against staging or on two devices.
- Visual check at 320/360/390/440dp on a real device, large-font check, screenshots.
- Friend flow: staging migration and two-device acceptance still pending.

### Own code in view
A shared `OwnCode` (ui.tsx) shows the player secret as mini tiles during play (solo dock top row beside Notes; friend arena dock). Visible by default, tap to hide.

### Calmer transitions and error safety
Stack uses a 180 ms fade; tiles no longer pop on first paint; redirecting screens render a canvas placeholder instead of null; the friend room keeps its snapshot on refocus and refresh (no loader flash); a root ErrorBoundary shows a recovery screen.
