# 01 – Security & Privacy

Line numbers refer to commit `65e36b1`. Severity is relative to a casual single-player game with an optional public leaderboard; anything affecting the public leaderboard or executing code in the app is treated as high.

---

## S1. Stored XSS through player names / remote leaderboard names (High)

### Evidence

There is no shared escaping helper. UI is assembled with template strings assigned to `innerHTML` (79 occurrences across 23 files), with ad-hoc and incomplete escaping in a few places:

- `src/ui/StartScreen.ts:373` – leaderboard name `${s.name || 'Fahrer'}` is inserted into `listEl.innerHTML` **without any escaping**.
- `src/ui/StartScreen.ts:306` – `value="${this.playerName}"` inside an HTML attribute; quotes/`&` are not escaped. `playerName` comes from `localStorage` and is rendered here on every start-screen render.
- `src/ui/StartScreen.ts:551` – name input only strips `<` and `>` at confirm time; save import path bypasses this entirely.
- `src/ui/MissionsProgressModal.ts:342, 349, 819, 894` – `player.name` interpolated unescaped into mail greeting HTML (line 950 renders `selMeta.greeting`).
- `src/ui/MissionsProgressModal.ts:756-757, 1360`, `src/ui/EmergencyRescueModal.ts:117`, `src/ui/modals/HangarModal.ts:229`, `src/ui/TabletAppsModal.ts:361`, `src/ui/DrillerMenuModal.ts:843`, `src/ui/VictoryCertificateModal.ts:15` – escape only `<` (not `&`, `"`, `'`, `>`); some values are placed in attributes.
- `src/ui/DrillerMenuModal.ts:396` – callsign in `value="..."` only replaces `"` (safe for that attribute, but not reused consistently).
- `src/ui/MinerBookModal.ts:1604-1608` – `mkRow(label, val)` injects raw strings; line 1766 passes `p.customization?.callsign` unescaped; line 1775 passes `p.activeInsurance.name` unescaped.
- `src/ui/StartScreen.ts:551` after confirm strips `<>` – but the canonical source of `player.name` is a save file (`SaveSystem.loadData` line 660) which accepts arbitrary strings.
- `src/ui/ToastManager.ts:132` – `toastEl.innerHTML = ... ${cleanText}`; `sanitizeToastText` only strips emoji/whitespace, not HTML. Any dynamic `notify`/`showToast` text is a potential sink (e.g. station names from saves at `SubsurfaceStationSystem.ts:863`).
- **Save-import strings reach many sinks** because `loadData` accepts raw fields: `archivedMails` (`sender`/`title`/`desc`/`ps`/`id` used in `MissionsProgressModal.ts:566-625`, including `data-archive-id="${a.id}"` attribute), `activeInsurance` (`layerName`/`maxDepth` in `MissionsProgressModal.ts:1392-1399`, `TabletAppsModal.ts:329-365`, `HangarModal.ts:45-55`), `refinery.queue[].name` (rendered in `RefineryModal.ts` and toasts), `SubsurfaceStation.name`, and `player.name`/`customization.callsign`. A shared `.vein`/legacy JSON code can inject HTML into any of these.

### Reachable attack paths

1. **Remote leaderboard name (highest impact).** The Android app falls back to Supabase when the relative `/api/leaderboard` fetch fails in Capacitor. `LeaderboardService.submitScore` (side note: Supabase branch does not strip `<`/`>`) writes the name directly; the Supabase table is publicly writable (see S2). Anyone can insert a row like `<img src=x onerror="...">` using the public anon key, and it executes in every player's WebView when the start screen loads the leaderboard.
2. **Imported/shared save code.** `decodeSaveCode` accepts legacy plain JSON with any `player.name` / `player.customization.callsign`. A shared `.vein` code can therefore carry HTML/JS strings into the UI.
3. **Local name input / localStorage.** The start-screen attribute sink can be broken out of with `"` (self-XSS at minimum; `localStorage` can also be imported/shared indirectly).

Because the app runs in a Capacitor WebView with access to `localStorage` (including the leaderboard player token) and network access, script execution is not just visual.

### Recommended fix

1. Create one shared helper module, e.g. `src/utils/escape.ts`:
   - `escapeHtml(value): string` escaping `& < > " '` (all five; `'` as `&#39;`).
   - `escapeAttr(value)` alias/compatible helper.
   - Optionally `sanitizePlayerName(value)`: Unicode NFC, trim/collapse whitespace, allow letters/digits plus a small set (`_ - space .`), length 2–20; reject control/zero-width chars.
   - `sanitizeCallsign(value)`: uppercase, `[A-Z0-9_-]`, 1–16 chars.
2. Apply `escapeHtml` to **every** dynamic interpolation in template literals, especially player name, callsign, leaderboard names, mail text, save-code textarea, tooltips/attributes. Prefer `el.textContent = ...` for values that are purely text.
3. Sanitise at every boundary: start-screen input, `SaveSystem.loadData`/`importSlotJSON`, `Worker`/API response parsing (`LeaderboardService.dedupeLeaderboardScores` or a shared validator). Server-side validation is still required for the API, but UI must never trust it.
4. Replace the one-off `const esc = ...replace(/</g...)` helpers with the shared helper.
5. Add tests: unit tests for escaping all five chars + attribute contexts, and at least one UI/DOM test that inserts a leaderboard name like `<img src=x onerror=...>` and asserts no element/attribute is created (textContent-only rendering).

Optional defense-in-depth: a Content-Security-Policy meta tag in `index.html` (needs care because inline styles/scripts exist), but escaping/sanitising is the actual fix.

---

## S2. Supabase leaderboard is publicly writable and has wildcard update bug (High)

### Evidence

- `supabase_schema.sql` and `supabase/migrations/20260917123347_create_leaderboard.sql` enable RLS but add:
  - `FOR INSERT WITH CHECK (true)`
  - `FOR UPDATE USING (true)`
  with comments explicitly allowing anonymous public writes.
- No CHECK constraints for `depth` (`INTEGER`), `level`, name length/format, or updated_at.
- `src/core/LeaderboardService.ts:213, 227` uses `.ilike('name', cleanName)` to find/update an existing row. `%` and `_` are SQL LIKE wildcards and are not escaped. A player named `%%` (or `__`) can match every row; the subsequent `.update({ depth, level })` would overwrite all matching leaderboard rows.
- `.env` is tracked in git (since the initial leaderboard commit) with live `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` values. The anon key is intended to be public, so this is not a leaked service-role key, but it belongs in env/config hygiene and makes the unrestricted RLS immediately exploitable by anyone reading the repo/APK.
- `supabase/.temp/*` (`project-ref`, org ids, pooler URL without password) is also tracked.
- Verify the **live** Supabase RLS/constraints in the dashboard too — repo migrations may not reflect the deployed table (e.g. if policies were changed manually).

### Impact

- Anyone can create/update/blank leaderboard entries, spam the table, set absurd depths, or grief other players (e.g. via game-over flag row updates).
- Duplicate/rename semantics are inconsistent between web (Redis) and Android (Supabase); `claimName` only talks to `/api/leaderboard`, so on Android a failed local fetch returns `{ok: true, offline: true}` without reserving the name, then scores go to Supabase without ownership checks.
- Relative `/api/leaderboard` requests in Capacitor target the local app origin (`https://localhost`), not Vercel. The fallback depends on how the local server responds to `/api/*`; this is fragile.

### Recommendation

**Drop Supabase** and use the existing Vercel + Upstash Redis API for both web and Android. See `02-backend-save-design.md` for the concrete migration plan and anti-cheat hardening.

If Supabase is kept for any reason (temporary):
- Remove/replace the permissive RLS policies immediately; writes must go through a server-side function/Edge Function with validation. No anon INSERT/UPDATE.
- Add constraints: `depth BETWEEN 0 AND 5000`, `level BETWEEN 1 AND 25`, `char_length(name) BETWEEN 2 AND 20`, `updated_at` check, unique lower(name) index; remove duplicates.
- Never use `ilike` with unescaped user input; store `name_normalized` and use `eq`, or escape `%`, `_`, `\`.
- `git rm --cached .env`, add `.env.example`, rotate/delete the Supabase project keys/project if unused; add `supabase/.temp/` to `.gitignore` and untrack it.

---

## S3. Vite dev server: vulnerable version + arbitrary file write (High for dev machine, not shipped)

### Evidence

- `package.json` has `"vite": "^8.2.2"` in **dependencies** (not devDependencies); lockfile resolves `vite@8.2.2`.
- `npm audit --omit=dev` reports **critical** Vite advisories (network-exposed dev server RCE, custom middleware script execution, files outside `server.fs` exposed) and a high `source-map-js` advisory. Full `npm audit` reports 8 vulnerabilities (7 high, 1 critical), including `tar`/`plist`/`native-run` through `@capacitor/cli`/`xcode` dev tooling. Current latest `vite` is 8.4.5.
- `vite.config.js:6-43` (`spriteSaverPlugin`) accepts POST `/api/save-sprite`, reads `key` and `dataUrl`, and writes `path.join(dir, `${key}.webp`)` with **no validation** of `key` → path traversal (e.g. `../../something`) outside `public/assets/sprites`; no body-size limit.
- `vite.config.js:69-71` sets `server.host: true` and `allowedHosts: true`, exposing the dev server to the LAN/all hostnames. Combined with the Vite advisories this is a real risk while running `npm run dev`.
- `spriteSaverPlugin` / `public/assets/sprites` / `export-sprites.html` appear to be from an older workflow; runtime uses procedural textures only (see `04-dead-code-outdated.md`).

### Recommended fix

1. Upgrade Vite (and lockfile) to a patched version (`vite@^8.4.5` or latest 8.x), run `npm audit` again. Move `vite` to `devDependencies` (it is only a dev/build tool, not runtime).
2. If the sprite-saver plugin is still needed: validate `key` with `/^[a-zA-Z0-9_-]{1,64}$/`, verify the resolved path stays inside the sprites dir, limit body size (e.g. 2 MB), restrict content type/method, remove wildcard CORS. If it is not needed (likely), delete the plugin and `export-sprites.html`.
3. Change `server.host` to `false` (localhost only) by default; if LAN testing is needed, use an explicit opt-in env (`--host` flag) rather than `allowedHosts: true`.
4. `npm ci` is reproducible and should stay in use; `package-lock.json` currently still says version `1.0.4` while `package.json` is `1.0.5` — resync it when touching dependencies.

---

## S4. Save import / save code validation is too permissive (Medium)

### Evidence

- `src/core/SaveCodec.ts:77-98`: if input starts with `{`, it is accepted as legacy JSON as long as `data.player` exists. No version check, schema, size limit, or field validation.
- `decodeSaveCode` has no maximum input length; a huge base64/JSON string can cause large allocations before parsing.
- `src/core/SaveSystem.ts:1047-1058` (`importSlotJSON`): decodes, **immediately overwrites localStorage (`setItem`)**, and only then calls `loadData`. If `loadData` returns `false` or throws midway, the existing valid slot has already been overwritten without a backup.
- `loadData` mutates live game state incrementally before validation; an exception (malformed nested data) leaves partial state and returns `false`. No transaction/rollback.
- Numeric fields often have no upper/lower clamp: `cash`, `level`, `xp`, `stats`, `cargo`, `highestDepthReached`, coordinates, etc. A hand-crafted "save" can set absurd values (also feeds leaderboard via `highestDepthReached`).
- Raw nested objects are accepted as-is: `p.activeInsurance = data.player.activeInsurance || null` (`SaveSystem.ts:665`), `p.archivedMails = data.player.archivedMails` (`:666`), `refinery.queue[].name` (`RefineryModal.ts:115-143` preserves saved `name`), and `subsurfaceStations[].name` (`SubsurfaceStationSystem.ts:896-922`). These feed unescaped `innerHTML`/toast sinks (see S1).
- `SaveCodec`'s FNV-1a checksum prevents random corruption only; anyone can recompute it. That is fine if documented as integrity-from-accidents, not security (see S5).

### Recommended fix

1. Before accepting imported data:
   - Enforce max input size (e.g. 1–2 MB) and max decoded JSON size.
   - Validate root shape and `version` (support legacy as read-only migration), `player` object, known nested structures; clamp numbers to sane ranges (`Number.isFinite`, integer bounds, non-negative counts); cap array lengths/string lengths.
   - Reject/ignore unknown keys and anything that isn't a plain object/array; avoid writing arbitrary keys into objects that later get spread.
2. Make import atomic: decode → validate/sanitise into a normalized save object → write to a temporary/new slot or keep backup → load → only on success replace the target slot. On failure, preserve existing slot and restore live state if possible.
3. Do not accept `player.name`/`callsign` blindly: run the shared sanitisation from S1 (both at import and at load).
4. Add tests: corrupted/oversized/legacy/hostile payloads, failure leaves existing slot intact, numeric clamps, XSS strings stored/rendered safely.

---

## S5. Save-code "encryption" and privacy-policy claim (Medium/Low; design + wording)

`SaveCodec.ts` uses FNV-1a + XOR stream + Base64Url. The comments, UI (`PauseMenuModal.ts:1248-1263`) and `public/privacy.html` call this "verschlüsselt" (encrypted).

- `fnv1aWithSalt` is a checksum, not a MAC; the salt is in the source.
- XOR stream is obfuscation. Anyone reading the code (it ships to every client) can decode/encode arbitrarily.
- Real confidentiality or authenticity cannot be achieved with a secret embedded in a client app: symmetric keys/private keys can be extracted from the APK/JS. RSA does not help: if the private key must be in the app to decrypt/sign on another device, it is extractable; if it lives only on a server, offline import requires the server.
- What is actually meaningful:
  - **Corruption detection**: checksum (current FNV or a SHA-256) is enough. Keep it.
  - **Casual edit deterrence**: current obfuscation is enough. Rename UI/docs to "VEIN-Speichercode (geprüft/kodiert)" instead of "verschlüsselt".
  - **Real tamper-resistance**: authenticate submissions server-side (or accept that a client-side single-player save is editable, as virtually every offline game is). Server-signed saves would require online flow and still don't stop a modified client from playing; they only help leaderboard verification.
  - **Confidentiality** (not really needed; save has only chosen name/progress): if desired, a user-chosen passphrase with AES-GCM/PBKDF2 (Web Crypto) is the only honest approach; losing the passphrase loses the save.

Recommendation: keep the current codec, fix wording in UI/privacy policy/comments, and put effort into S1 (safe rendering) and server-side validation instead of RSA.

---

## S6. Privacy policy & Android notes (Low)

- `public/privacy.html` already names **Vercel + Upstash Redis** as the backend, but the Android app currently writes to **Supabase** too (inconsistent). Dropping Supabase fixes this.
- Policy mentions collection of "Spielmodus" (game mode) — not in the current leaderboard payload (`name`, `depth`, `level`, `playerId`, hashed `token`). Clarify: random player ID is stored raw, token is hashed.
- Policy says save exports are "verschlüsselte .vein-Datei" — see S5.
- `PauseMenuModal.ts:1119` links to `/privacy.html` with `target="_blank"`. In Capacitor this is a local asset (`https://localhost/privacy.html`); verify it opens reliably in the external browser/Play listing context. The public Play Store URL should be a reachable HTTPS page (e.g. `https://vein.benedrive.de/privacy.html`).
- `android/app/src/main/AndroidManifest.xml:5` has `android:allowBackup="true"`. Not a vulnerability, but Android cloud backup may copy saves + leaderboard token; if undesired set `false` or add backup rules.
- Android manifest otherwise looks reasonable (`usesCleartextTraffic="false"`, minimal permissions, `webContentsDebuggingEnabled: false`, `allowMixedContent: false`).

---

## S7. API endpoint hardening (details in backend plan)

`api/leaderboard.js` currently:
- has no CORS headers / `OPTIONS` handling (a blocker if Android calls the absolute Vercel URL),
- accepts first-time submissions with arbitrary depth up to 5000 and arbitrary fresh `playerId`/name (trivially scriptable; existing 3 s rate limit only applies to known playerIds),
- does non-atomic HGET→check→HSET sequences (race conditions on name claim),
- returns raw internal error messages (`err?.message`) to clients,
- parses malformed JSON in a catch-all that returns 500,
- name validation only strips `<`/`>`; no length/character/Unicode checks.

See `02-backend-save-design.md` for concrete validation/anti-cheat recommendations.
