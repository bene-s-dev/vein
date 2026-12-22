# 03 – Test Coverage & Quality

## Verified baseline (commit `65e36b1`)

```
npm run typecheck : PASS (tsc --noEmit, strict)
npm test          : 39 files, 173 tests, all PASS (~0.5s)
```

Test files are co-located `*.test.ts`; Vitest runs in Node (default environment), no jsdom/happy-dom, no coverage provider configured. `tsconfig.json` includes only `src/**/*.ts` (not `api/`, `scripts/`, `vite.config.js`).

## What is covered (good)

Pure logic/config helpers have useful tests:
- `WorldGenerator`, `GridSystem`, `InputHandler`, `PlayerStats`, `PlayerDockingArms`
- `RefineryLogic`, `DepotLogic`, `MissionSystem`, `VeinLinkSystem`, `OfflineShiftCalculator`
- `SaveCodec`, `SaveSystem` (basic save/load/backup), `LeaderboardService` (only `dedupeLeaderboardScores`)
- config tests (`oreConfig`, `vehicleTiers`, `baseConfig`, `devPresets`), `SoundEffects` smoke tests
- some modal/UI helper functions (`MapModal`, `MenuShell`, `RefineryModal`, `DronePowerModal`, `DepotModal`, `EmergencyRescueModal` helpers, `FeatureHints`, `InteractiveTutorial`)

Most tests are fast and deterministic. The refactor commit added several new test files (PlayerDockingArms, SoundEffects, SubsurfaceStationSystem, MiningCutscenes, OfflineReportModal, InputHandler additions), which is a positive trend.

## Key gaps (highest risk first)

| Area | Files | Why it matters |
|---|---|---|
| **Leaderboard client + API** | `src/core/LeaderboardService.ts` (only 2 tests), `api/leaderboard.js` (0 tests) | 360+ lines of network/auth/id logic; all the security-sensitive paths (claim/rename, submit, rate limit, CORS, validation, wildcard `ilike`, offline fallback) are untested. API is not even typechecked. |
| **HTML escaping/rendering** | `StartScreen.ts` (0), `MissionsProgressModal.ts` (0), `MinerBookModal.ts` (0), `HUD.ts` (0), `PauseMenuModal.ts` (0) | The stored-XSS sinks live here; no test renders untrusted names. |
| **Save import / load robustness** | `SaveSystem.ts` (3 tests), `SaveCodec.ts` (3 tests) | Current tests cover happy path + one corrupted backup. Missing: malformed schema, huge input, legacy JSON hostile fields, failed import leaving prior slot intact, clamping, offline reward timestamp replay. |
| **Gameplay state machines / economy** | `Player.ts` (2.3k lines, 0), `BaseSystem.ts` (1.7k, 0), `MiningScene.ts`, `MiningCutscenes.ts` (only 8 helper tests) | Purchases, upgrades, component consumption, rescue/insurance, cargo/depot transfers, idle/offline calculations can regress silently. |
| **Big UI modals** | `MarsModals.ts` (2.6k, 0), `MissionsProgressModal.ts` (2.4k, 0), `MinerBookModal.ts` (1.8k, 0), `HangarModal.ts` (944, 0), `LabAndBuildModal.ts` (651, 0), `TabletAppsModal.ts` (630, 0), `PauseMenuModal.ts` (1.4k, 0), `StartScreen.ts` (846, 0) | Largest untested code; much is presentational, but contains calculations and state mutation. |
| **Lifecycle cleanup** | `HUD.ts`, `InputHandler.ts`, `MapModal.ts`, `MiningScene.ts` | Global listeners are added per scene with no removal (see `05-runtime-correctness.md`); no tests catch duplicate listeners after returning to menu. |
| **Audio subsystems** | `core/audio/*.ts` (0 direct tests; SoundEffects.test covers no-AudioContext smoke) | Less critical, but timers/loops could leak or stack. |
| **Asset generation** | `AssetLoader.ts`, `*Textures.ts` (0 tests) | Large procedural drawing code; probably fine, low priority (visual smoke test on device is more useful). |

Note: `src/utils/utils.test.ts` is not named after a module; it covers `utils/inventory.ts` and `utils/formatters.ts`, so those two show as "untested" in a naive filename check. Consider splitting into `inventory.test.ts` / `formatters.test.ts` for discoverability.

Also `src/assets/spriteManifest.test.ts` tests a module that is not imported by app code and tests dead atlas assets (see `04-dead-code-outdated.md`). Those 4 tests currently just validate a static array.

## Existing test caveats

- `LeaderboardService.test.ts` only tests `dedupeLeaderboardScores`; it does not test anything involving `fetch`, Supabase, or validation/escaping. The module is therefore effectively untested for its risky parts.
- `SaveCodec.test.ts` is titled "Prüfsummen-Sicherheit", but FNV-1a is not a security primitive; it only detects accidental corruption. Rename/reframe the test and add tests for input size limits/schema validation once added.
- Many UI tests mock `SoundEffects`, `BaseSystem`, `IconHelper`, etc., and only test extracted helpers. That is fine for speed, but does not exercise DOM rendering of user-controlled strings. No DOM environment is installed, so a `jsdom`/`happy-dom` devDependency would be needed for real innerHTML tests.
- `tsc` has `strict: true` but `noUnusedLocals`/`noUnusedParameters` are off; enabling them currently fails with 307 findings (see `04-dead-code-outdated.md`).
- Node emits experimental `localStorage is not available` warnings during tests (harmless noise; tests stub it).

## Recommended priority tests

1. **Shared escaping/sanitisation** (once the helper exists):
   - escapes `& < > " '` in text and attribute contexts;
   - `sanitizePlayerName` / `sanitizeCallsign` allow-list, length, Unicode/control chars;
   - regression: `<img src=x onerror=...>` rendered through the leaderboard list / mail greeting contains no `<img>` element (use jsdom/happy-dom or extract pure render helper).
2. **LeaderboardService + API validation**:
   - URL selection (web relative vs Android absolute), fetch error/404/500/offline handling, corrupted JSON, non-JSON 200 responses;
   - claimName handles 400/403/409/429 as errors vs network/404/503 as offline (currently 400/403/429 are returned as `ok: true, offline: true`);
   - submitScore clamps/validates depth/level/name and never sends raw `%`/`_` to a query;
   - API handler (mock Upstash `fetch`): GET limit clamp, claim name (case-insensitive, duplicate, rename), token mismatch → 403, invalid playerId/token/name/depth/level → 400, first-submit cap, rate-limit + timing plausibility, malformed JSON → 400, CORS preflight → 204 and allowed origin only;
   - atomic name claim if implemented.
3. **Save import/load hardening**:
   - oversized input rejected before parsing;
   - legacy JSON with missing/invalid fields clamped/rejected;
   - hostile save with `<img ...>` in `player.name`/`callsign`, `activeInsurance.layerName`/`name`/`maxDepth`, `archivedMails[].sender/title/desc/ps/id`, `refinery.queue[].name`, or `subsurfaceStations[].name` sanitised/escaped in every render path (including `ToastManager`);
   - failed import does not overwrite existing slot/backup;
   - invalid nested data doesn't leave scene partially mutated;
   - offline reward applied once and saved timestamp updated (reload does not grant again);
   - future timestamp / clock rollback clamped.
4. **Economy invariants** (extract pure helpers where needed):
   - cash never negative; purchases fail cleanly at exact balance; no double-spend on rapid clicks;
   - sell/deposit/withdraw conserve ore counts and respect capacity;
   - rescue fee/insurance rules; offline caps (power plant 3h, drones 25) already partly covered;
   - upgrade tier bounds across Earth/Mars.
5. **Toast/render escaping**: `ToastManager.sanitizeToastText` must not allow raw HTML (test a toast containing `<img onerror=...>` renders as text); same for archived-mail `data-archive-id` attributes.
6. **Lifecycle**:
   - starting `MiningScene` → returning `MenuScene` → starting again does not duplicate global `window`/`document` listeners (count via spies in jsdom) and old HUD handlers don't fire.
7. **CI**:
   - add a GitHub Actions workflow (or equivalent hook) running `npm ci`, `npm run typecheck`, `npm test` on pushes/PRs; optionally `npm run build` (not `android:aab`/upload — respect AGENTS.md).
   - consider adding `@vitest/coverage-v8` and a modest threshold on selected logic modules rather than a blanket high threshold.
