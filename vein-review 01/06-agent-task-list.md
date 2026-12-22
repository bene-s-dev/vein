# 06 – Prioritised Agent Task List (paste-ready context)

Instructions for the coding agent:
- Work in small commits/PRs, one task at a time.
- Run `npm run typecheck` and `npm test` after every task; keep them green.
- Do **not** run release builds (`android:aab`, `android:deploy:*`, `cap sync`, Play uploads) unless the owner explicitly asks (per `AGENTS.md`).
- Do not commit secrets; ask the owner before deleting data/assets or changing user-facing behaviour that is marked "owner decision".
- Full context and evidence: see `README.md` and files `01`–`05` in this folder.

---

## T1 — Upgrade Vite and harden the dev server (security, small)

Context: `vite@8.2.2` has critical advisories (`npm audit`), is listed in `dependencies`, and `vite.config.js` exposes a dev endpoint with unvalidated `key` path traversal while binding `host: true`/`allowedHosts: true`.

Do:
1. Update `vite` (and lockfile) to a patched 8.x (e.g. `vite@^8.4.5` or latest patched), move `vite` to `devDependencies`, run `npm install` so `package-lock.json` is in sync (`package.json` version 1.0.5 vs lock 1.0.4). Also review/update `@capacitor/cli` toolchain (full `npm audit` reports `tar`/`plist`/`native-run` advisories via dev tools) where compatible.
2. In `vite.config.js`: set `server.host` to false/localhost by default; remove `allowedHosts: true` (or make opt-in).
3. Harden or remove `spriteSaverPlugin`:
   - If atlas/sprites are unused (likely — confirm with owner), delete plugin + `export-sprites.html` + unused `public/assets/{atlas,sprites}` + `spriteManifest` (separate cleanup task T7).
   - If kept: validate `key` against `/^[a-zA-Z0-9_-]{1,64}$/`, resolve path and verify it stays inside the sprites dir, enforce max body size, restrict CORS/method.
4. Update stale fallback version strings if touched.

Acceptance:
- `npm audit --omit=dev` has no Vite/source-map advisories.
- `npm run typecheck` and `npm test` pass.
- No dev server exposure on LAN by default; path traversal test impossible.

---

## T2 — Central escaping/sanitisation + apply to all player/remote strings (security, high)

Context: see `01-security-privacy.md` S1. Multiple unescaped `innerHTML` interpolations (notably `StartScreen.ts:306, 373`; `MissionsProgressModal.ts:342,349,819,894`; `MinerBookModal.ts:1604-1608` with callsign at `:1766`). Leaderboard names come from a public DB; save imports can carry arbitrary `player.name`/`callsign`.

Do:
1. Add `src/utils/escape.ts` (or similar) with `escapeHtml` escaping `& < > " '` and a `sanitizePlayerName` / `sanitizeCallsign` boundary helper (defined rules: trim/collapse, allowed characters, length limits, strip control/zero-width).
2. Replace ad-hoc partial escapes with the shared helper. Ensure every dynamic string in `innerHTML`/attribute contexts is escaped (search all `${\` interpolations in UI files); prefer `textContent` for pure text. Known critical sinks to cover: `StartScreen.ts:306,373`; `ToastManager.ts:132`; `MissionsProgressModal.ts:566-625` (`archivedMails` sender/title/desc/ps/id), `:819,894,1392-1399`; `TabletAppsModal.ts:329-365`; `HangarModal.ts:45-55`; `MinerBookModal.ts:1604-1608,1766,1775` (activeInsurance.name); `RefineryModal` queue names; `SubsurfaceStation` names in toasts.
3. Sanitise at boundaries: start-screen name confirm, `SaveSystem.loadData`/`importSlotJSON` for name/callsign, leaderboard response/decoding before rendering. Don't rely on server sanitisation.
4. Sanitise/validate imported save-derived objects too (`archivedMails`, `activeInsurance`, `refinery.queue[].name`, `subsurfaceStations[].name`) — coordinate with T4 — and apply the same name rules in the API validation task T3.
5. Add tests covering all five escaped chars, attribute quotes, and a regression payload like `<img src=x onerror=alert(1)>` in a leaderboard name, toast, archived mail, insurance name, and mail greeting (jsdom/happy-dom or pure render helper).

Acceptance:
- No unescaped player/remote string reaches `innerHTML`/attributes.
- XSS regression tests pass; typecheck/tests green.

---

## T3 — Drop Supabase; use Vercel `/api/leaderboard` for web + Android; harden API (security/backend, high; needs owner OK)

Context: see `02-backend-save-design.md` and `01-security-privacy.md` S2/S7. Owner is open to dropping Supabase; recommended yes.

Do:
1. Add configurable API base URL (`VITE_LEADERBOARD_API_URL` or config constant): web default relative `/api/leaderboard`; Android build uses absolute HTTPS URL. Add `.env.example` documenting it (no secrets).
2. Add CORS allow-list + `OPTIONS` 204 to `api/leaderboard.js` (allow production web origin, `https://localhost` for Capacitor Android, `capacitor://localhost` if iOS; `Vary: Origin`). Do not use `*` for credentialed writes in mind; OK for public endpoint but allow-list preferred.
3. Refactor `LeaderboardService`:
   - remove `@supabase/supabase-js` import/client/env and `isSupabaseConfigured`;
   - use API base URL for GET/POST;
   - remove `setGameOver`/`checkGameOver` (and handle legacy `isGameOver` saves locally — coordinate with T7/owner);
   - defensive response parsing: validate/clamp/sanitize names/depths/levels, check `Content-Type`/JSON `ok` for every response (including `claimName`), handle 400/403/409/429 as real errors instead of returning `{ok:true, offline:true}`, return `null` for offline/network errors, `[]` only for empty list; allow retry/backoff instead of permanent `apiLeaderboardAvailable = false`.
4. API validation/hardening:
   - strict input validation (types, lengths, pattern, NFC/locale-independent name handling, body size limit);
   - do not substitute `'Fahrer'` for missing names — reject with 400; align name max length (API 24 vs UI 20);
   - malformed JSON → 400; generic 500 without internal `err.message`; rate-limit `claimName` as well as score submission;
   - require claim before score; store `createdAt`; per-player rate limit + per-IP rate limit (Upstash `INCR` + TTL via `x-forwarded-for`);
   - time/monotonic plausibility for new players (avoid instant 5000 m; calibrate with game speed) and keep monotonic best;
   - atomic claim/submit where feasible (Lua/EVAL) or best-effort ordering;
   - consider extracting pure validation helpers into a testable module.
5. Remove Supabase artifacts: `package.json` dependency, `.env` from git (`git rm --cached .env`, keep local ignored), `supabase/` directory + `supabase_schema.sql`, add `supabase/.temp/` to `.gitignore` if CLI remains. Rotate/delete Supabase project keys/table per owner (if unused, disable/delete).
6. Optional: one-off migration of existing Supabase rows into Redis (local script using env credentials, never committed) or accept reset.
7. Update privacy policy wording (stored fields, Vercel/Upstash only) and UI text for save code ("kodiert/geprüft", not "verschlüsselt").
8. Update comments/logs mentioning Supabase (`MiningScene.ts`).

Acceptance:
- Web and Android fetch/submit to the same API (verify via unit tests + manual check on web and Capacitor).
- No Supabase references/dependency remain (except migration notes if any).
- API tests cover validation, claim/rename/token, rate limit, plausibility, CORS/OPTIONS, malformed input.
- `npm audit` clean; typecheck/tests pass.

---

## T4 — Save import validation, atomicity, offline reward persistence (security/robustness, medium-high)

Context: see `01-security-privacy.md` S4 and `05-runtime-correctness.md` R2/R3.

Do:
1. Add input size limits + schema/version validation + numeric clamps for `decodeSaveCode` and `SaveSystem.loadData`. Support legacy JSON read-only migration; reject/handle invalid shapes. Validate `player.name`/`callsign` via T2 helpers.
2. Make `importSlotJSON` atomic: validate/sanitise first; do not overwrite an existing slot until load succeeds; preserve/restore old slot & state on failure; write a backup if replacing.
3. Persist offline-shift processing immediately: update timestamp/save right after applying offline rewards (or store a `lastOfflineProcessedAt` field) so force-closing before autosave cannot repeat rewards; clamp future/old timestamps.
4. Normalise nested save objects (archived mails, activeInsurance, refinery queue, subsurface stations) and cap array/string sizes; these are currently copied raw and reach HTML/toast sinks.
5. Add tests: oversized input, malformed nested data, hostile name strings, failed import leaves old save intact, offline rewards applied once across reloads, clock skew.

Acceptance:
- Malformed/oversized imports rejected without changing existing slot.
- Offline rewards cannot be replayed by reloading before autosave.
- New tests pass; typecheck/tests green.

---

## T5 — Listener cleanup on scene transition (medium)

Context: see `05-runtime-correctness.md` R1. `HUD`, `InputHandler`, `MapModal` add global `window`/`document` listeners per `MiningScene`; `MiningScene` shutdown doesn't remove them; back-to-menu → play again duplicates handlers.

Do:
1. Add `destroy()`/`dispose()` methods to `HUD`, `InputHandler`, `MapModal` (and any sub-modals with global listeners/timers) storing bound listener refs and removing them; clear intervals/timeouts.
2. Call cleanup from `MiningScene`'s `shutdown` handler.
3. Prefer not re-binding persistent `index.html` HUD elements without removing old handlers (or use delegation once).
4. Add a jsdom regression test simulating two scene lifecycles or at least unit-testing cleanup methods.

Acceptance:
- No duplicate listeners after repeated MenuScene ↔ MiningScene transitions (manual + test).
- No stale scene references firing after shutdown.

---

## T6 — Test coverage expansion / CI (quality, medium)

Context: see `03-test-coverage.md`.

Do:
1. Prioritise tests from `03-test-coverage.md`: escaping, leaderboard/API, save validation/offline, economy invariants, listener cleanup.
2. Split/rename `src/utils/utils.test.ts` into `inventory.test.ts` / `formatters.test.ts` (optional).
3. Add a CI workflow (e.g. `.github/workflows/ci.yml`) running `npm ci`, `npm run typecheck`, `npm test` on pushes/PRs; do not build/upload Android unless owner asks.
4. Optional: add `@vitest/coverage-v8` with a modest coverage report/threshold for logic modules; add `jsdom` or `happy-dom` devDependency for DOM escaping tests.
5. Fix misleading test name in `SaveCodec.test.ts` ("Prüfsummen-Sicherheit" → integrity/corruption).

Acceptance:
- CI green; new critical tests present; no flaky/network-dependent tests.

---

## T7 — Dead code/assets cleanup (needs owner decisions; do after T1–T5)

Context: see `04-dead-code-outdated.md`.

Confirm with owner first, then:
1. If unused: delete `public/assets/sprites/` (1,013 files, ~4 MB), `public/assets/atlas/` (~448 KB), `src/assets/spriteManifest.ts` + test, `export-sprites.html`, and the `spriteSaverPlugin` from `vite.config.js`.
2. Remove stale `tutorialModal`/`#tutorial-container` references in `ModalManager.ts` (keep `tutorial-open` used by `InteractiveTutorial`).
3. Decide on legacy game-over/admin-rescue flow; remove unused `setGameOver`/`checkGameOver`, `EmergencyRescueModal.pollInterval`, unused import; migrate/clear old `isGameOver` saves if needed.
4. Remove the 5 unused `*Legacy*` methods in `MarsModals.ts` (lines 801, 1158, 1201, 1386, 2308) and their now-unused helpers/imports.
5. Clean the 307 unused-locals/parameters findings (`npx tsc --noEmit --noUnusedLocals --noUnusedParameters`), especially unused imports in modal mixins; then enable `noUnusedLocals`/`noUnusedParameters` in `tsconfig.json` (after cleanup!).
6. Investigate `MissionsProgressModal` lottery ticket/cooldown state (`getLotteryState` currently ignores `player.lotteryState`; `LOTTERY_COOLDOWN_MS` unused) and decide whether limits should work or code removed.
7. Fix version drift (`package-lock` 1.0.4 vs package/gradle 1.0.5; fallback strings; Supabase comments). Doc deletion is owner's call.

Acceptance:
- Owner-approved assets removed; app still builds/runs.
- Typecheck with unused checks passes after cleanup (if enabled).
- No stale tutorial/game-over references remain.

---

## T8 — Minor hardening / housekeeping (low)

- Update `public/privacy.html` (save-code wording, stored fields, privacy link behavior in Capacitor; verify public URL).
- Consider `android:allowBackup="false"` or backup rules.
- Consider CSP meta tag after XSS fixes (inline scripts/styles need care).
- Replace/extract `%`/`_` LIKE handling if any Supabase code ever returns (should be removed by T3).
- Verify `/privacy.html` link from within Android app opens as intended.
