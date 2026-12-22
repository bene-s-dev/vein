# 05 – Runtime / Correctness Observations

These are not necessarily exploitable but are real behavioural/robustness issues worth fixing or confirming.

## R1. Global listener leaks across `MiningScene` restarts (Medium)

How the game transitions:
- `PauseMenuModal.ts:194-201`: "Startbildschirm" button saves, closes modal, then `this.scene.scene.start('MenuScene')`.
- From `MenuScene`, starting a game creates a fresh `MiningScene` → new `Player`, `InputHandler`, `BaseSystem`, `HUD`, `EmergencyRescueModal`.

What `MiningScene` cleans up on shutdown (`MiningScene.ts:238-247`):
- `interactiveTutorial.destroy()`, `baseSystem.closeModal()`, `gridSystem.destroy()`, scale resize off, beforeunload/pagehide/visibilitychange off.

What is **not** cleaned up (added per `MiningScene` instance):
- `HUD.ts:322` `window.addEventListener('click', ...)`; plus many `addEventListener` bindings to persistent DOM elements from `index.html` (`#hud-overlay` buttons, pause button, action FAB, etc.). Only the pause handler has a `_veinPauseHandler` removal guard (`HUD.ts:426-428`); most others are added again on each new HUD instance.
- `InputHandler.ts:654-666` `window` `blur`/`pointerup`/`pointercancel`/`touchend`/`touchcancel` listeners (no destroy/removal; also `scene.input.on(...)` is Phaser-managed).
- `MapModal.ts:110-121` `window` `resize`/`mousemove`/`mouseup` listeners created in constructor (once per HUD/scene), never removed.
- `SoundEffects` is a singleton, so its listeners are fine (one instance for app lifetime), but the other per-scene listeners accumulate on every "back to start screen → play again" cycle.

Impact: memory growth over repeated sessions; duplicate handlers on persistent HUD buttons after replaying; old handlers reference destroyed scene/player objects (mostly guarded by `isOpen`/`activePointerId`, but fragile). `HUD` also creates `MissionsProgressModal`, `MinerBookModal`, `TabletAppsModal`, `PauseMenuModal`, `OfflineReportModal` per scene.

Recommended fix: give `HUD`, `InputHandler`, `MapModal` a `destroy()`/`dispose()` that removes bound `window`/`document` listeners and clears timers; store bound function references for removal; call these from `MiningScene`'s shutdown handler (and destroy sub-modals/overlays if needed). Add a jsdom test that creates/destroys or simulates two cycles and checks listener counts.

## R2. Offline-shift rewards can be replayed / timestamp not persisted (Medium, economy)

`SaveSystem.loadData`:
- Reads `data.timestamp` (line 969), computes `offlineSec`, calls `applyOfflineShiftRewards` (line 973) which mutates player cash/depot/refinery.
- It does **not** write a new timestamp/save after applying rewards. Autosave runs later (`MiningScene.ts:439-446`: after ~10 s idle or 18 s), and browser/app close may trigger `beforeunload`/`pagehide`/`visibilitychange` saves, but a force-kill/process kill before that leaves the old timestamp in `localStorage`.
- Reloading the same slot then applies the same offline rewards again (repeatable). Device clock can also be moved forward to farm offline rewards, though that's a common offline-game tradeoff; the duplicate replay is an implementation bug.
- Additionally, `SaveSystem.importSlotJSON` writes the raw imported JSON (with its old timestamp) and then loads/applies offline rewards; same replay applies on the imported stale save until next save.

Recommended fix: immediately update/persist the save timestamp (and processed state) when offline rewards are applied — e.g. set `data.timestamp = Date.now()` / save the scene right after loading rewards, or record a `lastOfflineProcessedAt` in the save and persist it atomically. Clamp future/very old timestamps (e.g. `offlineSec = max(0, min(now - savedTs, 30 days))`). Add tests (reload twice after offline rewards only grants once).

## R3. Save import overwrites before validation / partial load state (Medium; overlaps S4)

- `SaveSystem.importSlotJSON` (`SaveSystem.ts:1047-1058`) does `localStorage.setItem(key, jsonStr)` before `loadData` succeeds. A malformed save (or a save that throws mid-`loadData`) overwrites a valid existing slot with no backup.
- `loadData` mutates the live player/grid/base objects as it parses many fields, and any thrown exception is caught in the outer `try/catch` returning `false`. The scene can be left with a mix of old/new state.
- Recommend: decode/validate/sanitise into a normalized save structure first; verify it fully; write to a temp key or keep backup; load; only then commit/replace the slot. On failure, restore previous state or refuse import without touching current save.

## R4. Supabase-dependent game-over path (functional if Supabase is dropped)

As noted in `04-dead-code-outdated.md`: `SaveSystem.loadData` lines 986-1002 calls `LeaderboardService.checkGameOver(p.name)` only when a loaded save has `isGameOver: true`. With Supabase removed, `checkGameOver` returns `null` → `rescueModal.open()` is called (same as "still game over"). If old saves with `isGameOver: true` exist, decide how to migrate them (e.g. open rescue and let the normal repair/rescue flow clear it, or clear on load). If no such saves exist in the wild, remove the branch and the `isGameOver` flag entirely.

## R5. Leaderboard client treats validation/auth errors as success/offline (Medium, functional + weakens security)

- `LeaderboardService.claimName()` (`src/core/LeaderboardService.ts:136-170`): only `409` is treated as taken. Every other non-OK response (400 invalid input, 403 bad token, 429 rate limit, 500) that is not 404/503 falls through to `return { ok: true, offline: true }` — the player proceeds as if the name was accepted. It also treats **any** `res.ok` as success without checking `content-type` or JSON `ok` (unlike `fetchTopScores`).
- On Android the request is relative (`/api/leaderboard` on `https://localhost`). If the Capacitor local server answers unknown paths with a 200 HTML fallback for POST, `claimName` sets `apiLeaderboardAvailable = true`; subsequent score submissions then go to the local origin and silently vanish (or are misreported as successful depending on the response). Even if it 404s today, this is brittle.
- Once `apiLeaderboardAvailable` becomes `false`, it is never retried for the rest of the session.
- Recommended: use absolute API URL (T3), parse content-type/JSON, map 400/403/409/429 to explicit errors shown in the start dialog, treat only network/404/503 as offline, and allow retry/backoff.

## R6. ToastManager is an unescaped HTML sink (overlaps S1)

`src/ui/ToastManager.ts:132` interpolates `cleanText` into `toastEl.innerHTML`; `sanitizeToastText` only removes emoji/whitespace. Any dynamic toast is an XSS sink. Concrete save-derived path: `SubsurfaceStationSystem.ts:896-922` loads `station.name` from a save, and line 863 emits a notify toast with it. Same for saved `refinery.queue[].name` etc. Fix via shared escaping (T2) and a regression test.

## R7. Minor observations

- `MissionsProgressModal.ts` lottery (`openLotteryWebModal`, ~lines 1967-2400): `drawTimer` is local to that function and only cleared by `closeLottery()`. If the overlay is removed by another path (e.g. `ModalManager.closeActiveModal` hides/blocks other modals but doesn't remove `#vein-lottery-modal`, or scene shutdown), the interval could keep running. Also `getLotteryState()` returns `{ isActive: true }` ignoring `player.lotteryState`/`ticketsLeft`, so ticket limits/cooldown may be dead logic (see D6).
- `PauseMenuModal.ts:1119` opens `/privacy.html` in a new tab from within the Capacitor app. Verify Android behavior; prefer the public HTTPS URL for store/legal consistency.
- `SaveSystem.loadSlot` has a short-circuit (`scene._loadedSlotId === slotId && hasLoadedSuccessfully`) that avoids reloading the active slot; make sure any new import/load path resets `_loadedSlotId` appropriately.
- `vite.config.js` and fallback UI versions drift (`1.0.4` fallback vs `1.0.5` in gradle/package; lockfile `1.0.4`). Fix when touching build config.
- `SoundEffects` comments still mention an old `TutorialModal`/tutorial state; harmless.
- No `Content-Security-Policy` in `index.html`; optional defense-in-depth once XSS is fixed (inline scripts/styles need hashes or nonces).
- `android:allowBackup="true"`: consider `false`/backup rules if saves/token should not be cloud-backed.
