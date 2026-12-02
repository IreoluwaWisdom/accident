# Implementation checklist

## Foundation and release smoke

- [x] Initialize an npm-workspace monorepo.
- [x] Add Expo Router mobile and Express API shells.
- [x] Add shared game-core, solver and contracts package boundaries.
- [x] Configure strict TypeScript, ESLint, Prettier, scripts and CI.
- [x] Add `.env.example`, README, rules, architecture and progress documents.
- [x] Configure an EAS internal APK preview profile.
- [x] Verify `npm ci`, lint, format, typecheck and tests from a clean install.
- [x] Run Expo Doctor and bundle shared-package imports for Android.
- [ ] Run the hello screen on an Android emulator or device.
- [ ] Initialize EAS and a staging project; keep production unconfigured.
- [ ] Replace the provisional Android application ID after ownership review.
- [ ] Re-evaluate the documented moderate Expo fingerprint dependency advisory.

## Subsequent stages

- [ ] Stage 1: implement and test the pure game engine.
- [ ] Stage 2: complete the offline benchmark vertical slice.
- [ ] Stage 3: implement only certified controlled-deduction levels.
- [ ] Stage 4: implement authoritative backend friend rooms.
- [ ] Stage 5: connect mobile friend rooms and reconnect behavior.
- [ ] Stage 6: polish P0, then consider optional features.
- [ ] Stage 7: release-candidate QA and submission package.
