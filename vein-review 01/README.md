# VEIN – Independent Review (commit `65e36b1`)

Reviewed: 2026-12-22, `main` @ `65e36b1` (working tree clean).
Repo: `/Users/unke/Desktop/tmp/vein`
No source files were modified during this review (only `node_modules/` was installed locally, which is gitignored).

## Verified baseline

- `npm run typecheck` → passes (`tsc --noEmit`, strict)
- `npm test` → **39 test files, 173 tests, all passing**
- `npm audit --omit=dev` → 2 vulnerabilities: 1 critical (`vite@8.2.2`), 1 high (`source-map-js` via vite)
- `npm audit` (full, incl. dev tools) → 8 vulnerabilities: 7 high + 1 critical (`vite`, plus `tar`/`plist`/`native-run` through `@capacitor/cli`/`xcode`)
- `tsc --noEmit --noUnusedLocals --noUnusedParameters` → 307 findings (mostly dead imports/vars after the refactor)

## Files in this review

| File | Contents |
|---|---|
| `01-security-privacy.md` | Stored XSS, leaderboard write access, dev-server/Vite issues, save import validation, save-code "encryption" answer, privacy-policy notes |
| `02-backend-save-design.md` | Recommendation on dropping Supabase in favour of Vercel-only, concrete migration plan, anti-cheat options, SaveCodec/RSA guidance |
| `03-test-coverage.md` | Current test coverage, biggest untested risks, prioritised test cases and tooling suggestions |
| `04-dead-code-outdated.md` | Unused assets (~4.5 MB), legacy methods, stale tutorial references, unused vars, version drift |
| `05-runtime-correctness.md` | Listener leaks across scene changes, offline reward replay, save-import overwrite/partial-apply risks |
| `06-agent-task-list.md` | Prioritised, paste-ready task prompts with acceptance criteria for the coding agent |

## Top priorities

**P0 – fix first**
1. **Stored XSS via unsanitised names** (`StartScreen.ts`, `MissionsProgressModal.ts`, many partial/incomplete `innerHTML` interpolations). Add one shared HTML-escape/sanitise helper and use it everywhere; sanitise player name/callsign at input and save-import boundaries.
2. **Leaderboard write path**: if Supabase stays, its RLS policies let anyone write/overwrite rows and `.ilike('name', ...)` with `%`/`_` can mass-update entries. Recommendation: **drop Supabase and use the existing Vercel/Upstash API for web and Android** (feasible; needs absolute API URL + CORS + `OPTIONS`).
3. **Vite/dev server**: update `vite` from 8.2.2 to a patched release (currently latest 8.4.5), move it to `devDependencies`, harden `spriteSaverPlugin` (path traversal via `key`) and stop binding to all interfaces (`host: true`, `allowedHosts: true`).

**P1 – next**
4. Validate and clamp imported saves / save codes; don't write a slot before validation succeeds.
5. Harden the leaderboard endpoint (validation, plausibility limits, IP-based rate limit, atomic name claim, CORS allow-list) so cheating isn't trivial.
6. Fix listener leaks when returning to `MenuScene` and starting a new `MiningScene` (HUD / InputHandler / MapModal add global listeners with no cleanup).
7. Persist the offline-shift timestamp immediately so rewards can't be replayed by force-closing before autosave.
8. Add regression tests for all of the above.

**P2 – cleanup (needs owner decisions)**
9. Decide on unused atlas/sprite assets + `export-sprites.html` + dev sprite-saver plugin (~4.5 MB of dead assets).
10. Decide on legacy game-over/Supabase admin-rescue flow and the 5 unused `MarsModals` "Legacy" methods.
11. Re-enable/clean unused locals (307 findings) and add CI (`typecheck`, `test`, optional `build`).

## Product/owner decisions needed

- **Backend**: OK to drop Supabase completely and serve both web and Android from Vercel/Upstash? (Recommended: yes.)
- **Anti-cheat level**: casual leaderboard = basic validation + rate limits + monotonic best score is enough, or do they want stronger session/run verification?
- **Save code export**: is the goal merely "not plainly editable" (current XOR/checksum is enough if named honestly) or real tamper-resistance? Real authenticity cannot be achieved client-side.
- **Dead assets**: are `public/assets/sprites/*`, `public/assets/atlas/*`, `src/assets/spriteManifest.ts`, `export-sprites.html` and the `/api/save-sprite` dev endpoint still needed? Runtime currently generates all textures procedurally and never loads these files.
- **Hidden dev mode** (5 taps on version badge): keep as-is? It marks cheated saves (`isDevCheatSave`) so they are excluded from leaderboard submission; confirm that should remain.
- **Legacy game-over / admin unlock**: `isGameOver` is never set to `true` anywhere in current code; `setGameOver` is unused. Remove, or document/restore the intended flow?
- **VEIN_DOKUMENTATION.md**: reportedly will be deleted; other files still reference outdated details (version/test counts).

## Second-pass additions (2026-12-22)

A follow-up pass found additional high-impact details; they are integrated into `01`–`03` below:

- **More stored-XSS sinks:** `ToastManager.ts:132` puts toast text into `innerHTML` after only stripping emojis. Save-derived strings reach it and other HTML sinks: `archivedMails` (`sender`/`title`/`desc`/`ps`/`id` rendered unescaped in `MissionsProgressModal.ts:566-625`), `activeInsurance` (`layerName`/`name`/`maxDepth` in `MissionsProgressModal.ts:1392-1399`, `TabletAppsModal.ts:329-365`, `HangarModal.ts:45-55`, `MinerBookModal.ts:1775`), `refinery.queue[].name` in `RefineryModal`/toasts, and `SubsurfaceStation.name` in toasts. Imported save codes can inject these directly.
- **Leaderboard client error handling:** `claimName()` returns `{ ok: true, offline: true }` for every non-404/503 failure (including 400 validation errors, 403 auth errors, 429 rate limits) and treats any `res.ok` response as success without checking JSON/content-type. With Android's relative `/api` fetch this can silently mark the API as available or skip name reservation. Details in `02-backend-save-design.md` and `05-runtime-correctness.md`.
- **API edge cases:** `sanitizeName()` silently substitutes `'Fahrer'` when `name` is missing (invalid input should be 400, not accepted); name claim has no rate limit; live Supabase RLS may differ from migrations (verify dashboard).
- **More unused/outdated items:** `package.json` has `"main": "index.js"` (file does not exist); `start_background.jpg`/`vein_real_world.jpg` appear unreferenced; full dev audit includes `@capacitor/cli` transitive advisories.

## Suggested working order

1. Small PR: Vite update + dev-server hardening.
2. Small PR: shared escaping/sanitisation helper + apply to all player/remote strings + tests.
3. Small PR: backend decision (prefer Supabase removal / Vercel-only) + API validation/CORS/anti-cheat + remove `.env`/Supabase files from repo.
4. Small PR: save import validation + offline timestamp persistence + tests.
5. Small PR: listener cleanup.
6. Cleanup PRs: dead code/assets, unused imports, CI, privacy-policy wording.
