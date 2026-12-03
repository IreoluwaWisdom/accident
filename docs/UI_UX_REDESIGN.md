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

## Not yet done

- Friend flow has only been type-checked and exported, not run against staging or on two devices.
- Haptics, result animation, reduced-motion handling.
- Visual check at 320/360/390/440dp on a real device, large-font check, screenshots.
- Friend flow: staging migration and two-device acceptance still pending.
