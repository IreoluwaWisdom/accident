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

## Not yet done

- Friends entry/lobby, friend room arena and result: still on the old `Page`/`Panel` kit with new colours.
- Haptics, result animation, reduced-motion handling.
- Visual check at 320/360/390/440dp on a real device, large-font check, screenshots.
- Friend flow: staging migration and two-device acceptance still pending.
