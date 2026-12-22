# 02 – Backend & Save Design Recommendations

## A. Supabase vs Vercel-only leaderboard

### Recommendation: drop Supabase; use Vercel `/api/leaderboard` (Upstash Redis) for both web and Android

**Feasible: yes. Safer: yes. More complex: no — it removes code and dependencies.**

Why:
- The current web path already works against Vercel/Redis; Android only uses Supabase because the app calls a relative `/api/leaderboard` URL from `https://localhost` (Capacitor origin), which cannot reach Vercel.
- Supabase introduces a second, publicly writable data store with permissive RLS, a wildcard `ilike` update bug, inconsistent name-claim/dedupe behaviour, an unused game-over admin flow, an extra dependency (`@supabase/supabase-js`), committed `.env`/`supabase/.temp` files, and a privacy-policy mismatch.
- With Vercel-only, Redis credentials stay server-side in Vercel env vars; clients can only go through one validated endpoint. That is a much smaller attack surface and one source of truth for scores/names.

### What is needed for Vercel-only

1. **Configurable API base URL**
   - Add e.g. `VITE_LEADERBOARD_API_URL` (public, not secret) or a small config constant.
   - Web: default to relative `/api/leaderboard` (same origin on Vercel).
   - Android build: set to the absolute HTTPS origin, e.g. `https://<production-domain>/api/leaderboard` (no trailing slash confusion). Confirm the real production domain (`vein.benedrive.de` is mentioned in the privacy page) or use the Vercel deployment URL.
   - Document in `.env.example`; note that changing the URL later requires rebuilding the Android app because it is baked in at build time.

2. **CORS on `api/leaderboard.js`**
   - Capacitor Android with `androidScheme: "https"` uses origin `https://localhost` (check actual origin on device if iOS is added later: `capacitor://localhost`).
   - Add an allow-list check on the `Origin` header:
     - production web origin(s),
     - `https://localhost` (Capacitor Android),
     - `capacitor://localhost` (if iOS added),
     - local dev origin if needed (`http://localhost:3000`).
   - On allowed origins: set `Access-Control-Allow-Origin: <origin>`, `Vary: Origin`, `Access-Control-Allow-Methods: GET, POST, OPTIONS`, `Access-Control-Allow-Headers: Content-Type`.
   - Handle `OPTIONS` with `204` and no body. Do not use `*` for POST if you want to restrict, though auth is token-based so CORS is not a security boundary against curl.
   - `Content-Type: application/json` POSTs from the WebView will trigger a preflight; without `OPTIONS` support Android requests will fail.

3. **Remove Supabase from the app**
   - `package.json`: remove `@supabase/supabase-js` dependency.
   - `src/core/LeaderboardService.ts`:
     - remove Supabase client/import/env/`isSupabaseConfigured`,
     - remove `setGameOver`/`checkGameOver` (currently unused except legacy load path),
     - use the configured API URL for all fetches,
     - keep `dedupeLeaderboardScores` as a defensive client-side check (it should also sanitise/trim names and clamp numbers),
     - fetch failure should be distinguishable: return `null` on offline/network error, `[]` only for "no entries".
   - `src/core/SaveSystem.ts:986-1002`: remove the `checkGameOver` branch or replace with a local handling decision (see `04-dead-code-outdated.md`); if `isGameOver` saves from older versions exist, handle them locally without a network call.
   - `src/scenes/MiningScene.ts` comments/log messages referring to Supabase → “Leaderboard”.
   - Delete/stop tracking: `.env` (use Vercel env + local `.env` ignored), `supabase/` directory, `supabase_schema.sql`. Add `supabase/.temp/` to `.gitignore` if the CLI is still used locally. Provide `.env.example` with empty placeholder values only.
   - Update `public/privacy.html`: already says Vercel + Upstash; remove any Supabase mention if added; clarify stored fields (random player ID, hashed token, name, depth, level).

4. **Data migration (optional)**
   - If existing Supabase scores matter, export `name, depth, level` ordered by depth and import them into Redis (`vein:lb:depths`, `vein:lb:meta`, `vein:lb:names`) via a one-off local script using Upstash credentials from env (never commit credentials). If not important, accept a reset.
   - Keep the same Redis key names if already used in production; no format change needed.

5. **Offline/UX**
   - Web and Android share the same code path. If API is unreachable, start screen shows an offline/unavailable state; `submitScore` can optionally queue the best pending score in `localStorage` and retry on next start. Not required but better UX. Do not repeatedly retry every 30 s while offline.

### What Vercel-only does **not** solve

Anyone can still call the public endpoint from a script. The goal for a casual leaderboard is to make it non-trivial, validate inputs, and limit abuse — not to be cheat-proof (impossible when the client reports its own score). See section B.

---

## B. Leaderboard anti-cheat / hardening plan (casual level)

Current weaknesses:
- First submission for a brand-new `playerId` accepts any depth up to 5000.
- `playerId`/`token` are generated client-side and can be rotated arbitrarily.
- 3 s rate limit is per existing playerId only; parallel requests can race (non-atomic read-modify-write).
- No per-IP rate limiting; no cap on name creation.
- `sanitizeName` only strips `<`/`>`, no length/Unicode/character policy.
- JSON parse errors return 500; Redis error strings leak to clients.
- No `OPTIONS`/CORS support (needed for Android absolute URL).
- Plausibility check (`+1500 m` in `<30 s`) is very loose.

Recommended concrete changes (ordered):
1. **Strict input validation**: `playerId` `/^[a-zA-Z0-9_-]{8,64}$/`, token length/charset, name NFC-normalized, allowed chars (e.g. `\p{L}\p{N} _.-` with `u` flag), trim/collapse spaces, 2–20 chars, no control/zero-width chars; `depth` integer 1..5000; `level` integer 1..25; reject non-object/malformed body with 400; limit request body size (e.g. 2 KB).
2. **Require claim first / bind identity**: score submission only accepted for a `playerId` with existing meta (created via `claimName`), and only the matching token hash. On first claim store `createdAt`. This stops "one-shot anonymous score insert" without a claim step (still scriptable, but less trivial).
3. **Time/monotonic plausibility**:
   - Store `createdAt`, `lastSubmitMs`, `depth`, `level`.
   - Rate-limit per player (e.g. min 3–5 s between accepted improvements) and per IP (Upstash `INCR` with TTL, e.g. 20–30 requests/min/IP using `x-forwarded-for` first hop).
   - Cap first submitted depth for a newly claimed player (e.g. <= 150–250 m) or require `claimAge`; then allow limited growth: `depthGain <= max(firstCap, elapsedSec * metersPerSecond)` with a generous but plausible rate (calibrate with actual gameplay; e.g. 10–20 m/s plus a base buffer). This blocks instant 5000 m submissions; a determined cheater can still wait, which is acceptable for a casual board.
   - Consider level/depth consistency check (e.g. minimum level for very deep entries) if mapping is easy to derive from config; otherwise skip to keep it simple.
4. **Atomic name claim / submit**: use Upstash `EVAL` (Lua) or at least re-check order to avoid two concurrent claims of the same name and lost updates. If Lua is too much, document the small race but fix `HGET`→`HSET` ordering as best as possible.
5. **CORS allow-list + `OPTIONS`** as in section A.
6. **Do not leak internals**: log `err` server-side; return generic `500` message. Return `400` for bad JSON.
7. **Optional abuse controls**: cap total entries (e.g. evict lowest scores) or name-claim rate per IP; disallow reserved/invisible names; trim <2-char names; make error messages consistent.
8. **Fix `sanitizeName` fallback**: `sanitizeName()` currently turns a missing/empty `name` into `'Fahrer'` and then passes validation. Missing/invalid names should return `400` from POST, not silently reserve "Fahrer". Also align max length (API slices 24, UI maxlength is 20).
9. **Client error handling (functional/security)**: in `LeaderboardService.claimName()`, any non-409 non-OK response that is not 404/503 (e.g. 400 validation error, 403 token error, 429 rate limit) falls through to `return { ok: true, offline: true }`; and any `res.ok` is accepted as success without checking `Content-Type`/`json.ok` (unlike `fetchTopScores`). On Android, a WebView local-server 200 fallback (index.html) could make `claimName` set `apiLeaderboardAvailable = true` and submit scores to the local origin with no effect. Parse the JSON response, verify content-type/`ok`, handle 400/403/429 as real errors, and only treat network/404/503 as offline. Also `apiLeaderboardAvailable = false` is permanent for the session; allow retry/backoff.
10. **Name claim rate limit**: `claimName` currently has no rate limit at all — a scripted client can fill Redis with meta/name entries. Rate-limit claims by IP and/or cap total players.
11. **Tests**: extract pure validation/plausibility helpers from `api/leaderboard.js` (e.g. `api/leaderboardValidation.js`) so they can be unit-tested with Vitest; mock Upstash REST `fetch` to test handler flows (GET, claim, submit, rate-limit, CORS, malformed JSON). `api/` is currently excluded from `tsconfig` (`include: src/**/*.ts`) — either convert to TS/add JS check or add a separate test config.

Note: Do not promise "uncheatable". A client-reported score can always be forged; the above meets "not trivially cheatable via curl in 10 seconds" while staying small.

---

## C. Save code: RSA/encryption answer

Question: "Would there be a solution for proper encryption? Maybe RSA? Or is it not meaningful because people can reverse engineer the private key from the source anyway?"

Short answer: **RSA is not meaningful for this use case; any secret embedded in the app can be extracted.** The save is client-side and single-player; current XOR + FNV is obfuscation/checksum, not encryption. Details and recommended options are in `01-security-privacy.md` S5.

Practical recommendation:
- Keep `VEIN1:` format and FNV checksum for accidental corruption.
- Rename user-facing text from "verschlüsselt" to "kodiert/geprüft" (also in `privacy.html`).
- If you want slightly stronger tamper-evidence for casual edits, you may replace FNV with SHA-256 (still non-secret) or AES-GCM with an app-embedded key — but that is still obfuscation, not security; not required.
- Real protection for the leaderboard comes from server-side validation/anti-cheat, not from save-code cryptography. A user editing their own offline save only affects their own game (and any score they submit should be validated server-side).
- If offline import validation is added (S4), malformed/hostile saves are handled safely regardless of checksum.
