import type { LeaderboardEntry } from '../types/game.js';
import { sanitizePlayerName } from '../utils/escape.js';

declare global {
  interface ImportMeta {
    readonly env?: Record<string, string | undefined>;
  }
}

const OPT_IN_KEY = 'vein_lb_opt_in';
const PLAYER_ID_KEY = 'vein_lb_player_id';
const PLAYER_TOKEN_KEY = 'vein_lb_player_token';
const PENDING_SUBMISSION_KEY = 'vein_lb_pending_submission';
const PENDING_OWNER_KEY = 'vein_lb_pending_owner';
const REJECTED_SUBMISSION_KEY = 'vein_lb_last_rejected_submission';
const LAST_SUBMITTED_DEPTH_KEY = 'vein_last_submitted_depth';
const DEFAULT_NATIVE_API_URL = 'https://vein.benedrive.de/api/leaderboard';
const DEFAULT_WEB_API_URL = '/api/leaderboard';
const BACKOFF_MS = 60_000;
const REQUEST_TIMEOUT_MS = 8_000;
const PENDING_RETRY_MS = 30_000;

const PLAYER_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch (_) {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch (_) {
    // Speicher nicht verfügbar
  }
}

function generateRandomId(len = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  let out = '';
  try {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
    return out;
  } catch (_) {
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }
}

let memoryOptIn: boolean | null = null;

/**
 * Bestenliste ist standardmäßig deaktiviert. Nur bei explizitem Opt-in werden
 * Netzwerkanfragen an die Bestenlisten-API gesendet.
 */
export function isLeaderboardOptIn(): boolean {
  const raw = safeGetItem(OPT_IN_KEY);
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  return memoryOptIn === true;
}

export function setLeaderboardOptIn(enabled: boolean): void {
  const next = enabled === true;
  memoryOptIn = next;
  safeSetItem(OPT_IN_KEY, next ? 'true' : 'false');
  if (next) {
    clearApiBackoff();
    return;
  }
  // Deaktivierung wirkt sofort: keine geplanten Retries und keine latenten
  // ausstehenden Daten, die später doch noch übertragen würden.
  if (pendingRetryTimer) {
    clearTimeout(pendingRetryTimer);
    pendingRetryTimer = null;
  }
  clearPendingSubmission();
  clearRejectedSubmission();
  latestScores = null;
  appliedListSeq = 0;
  listRequestSeq = 0;
  apiUnavailableUntil = 0;
}

let memoryCredentials: { playerId: string; token: string } | null = null;

function getOrCreatePlayerCredentials(): { playerId: string; token: string } {
  // Im Speicher für die Sitzung cachen, damit eingeschränkter/blockierter Storage
  // zwischen claimName und submitScore keine neue Identität erzeugt.
  if (memoryCredentials) return memoryCredentials;

  let playerId = safeGetItem(PLAYER_ID_KEY);
  let token = safeGetItem(PLAYER_TOKEN_KEY);
  if (!playerId || !PLAYER_ID_RE.test(playerId)) {
    playerId = 'p_' + generateRandomId(18);
    safeSetItem(PLAYER_ID_KEY, playerId);
  }
  if (!token || !TOKEN_RE.test(token)) {
    token = generateRandomId(36);
    safeSetItem(PLAYER_TOKEN_KEY, token);
  }
  memoryCredentials = { playerId, token };
  return memoryCredentials;
}

export function getLeaderboardApiUrl(): string {
  const envUrl = import.meta.env?.VITE_LEADERBOARD_API_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
      location?: { origin?: string; protocol?: string };
    };
    const isCapacitorNative =
      Boolean(win.Capacitor?.isNativePlatform?.()) ||
      win.location?.origin === 'https://localhost' ||
      win.location?.protocol === 'capacitor:';
    if (isCapacitorNative) {
      return DEFAULT_NATIVE_API_URL;
    }
  }

  return DEFAULT_WEB_API_URL;
}

let apiUnavailableUntil = 0;

function isInBackoff(): boolean {
  return Date.now() < apiUnavailableUntil;
}

function markApiUnavailable(): void {
  apiUnavailableUntil = Date.now() + BACKOFF_MS;
}

function clearApiBackoff(): void {
  apiUnavailableUntil = 0;
}

export function resetLeaderboardBackoff(): void {
  apiUnavailableUntil = 0;
  if (pendingRetryTimer) {
    clearTimeout(pendingRetryTimer);
    pendingRetryTimer = null;
  }
  memoryPendingSubmission = null;
  memoryPendingOwner = null;
  memoryRejectedSubmission = null;
  memoryCredentials = null;
  memoryOptIn = null;
  flushInFlight = null;
  latestScores = null;
  appliedListSeq = 0;
  listRequestSeq = 0;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: unknown }).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number = REQUEST_TIMEOUT_MS
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url, init);
  }
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function readJsonObject(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
    return json as Record<string, unknown>;
  } catch (_) {
    return null;
  }
}

function getErrorString(json: Record<string, unknown> | null): string | undefined {
  return json && typeof json.error === 'string' ? json.error : undefined;
}

export type ClaimStatus = 'confirmed' | 'taken' | 'error' | 'offline' | 'unknown' | 'disabled';

export interface ClaimNameResult {
  ok: boolean;
  taken?: boolean;
  offline?: boolean;
  verified?: boolean;
  status?: ClaimStatus;
  error?: string;
}

export interface PendingSubmission {
  name: string;
  depth: number;
  level: number;
}

export interface RejectedSubmission extends PendingSubmission {
  error: string;
  rejectedAt: number;
}

export interface LeaderboardSubmissionState {
  pending: PendingSubmission | null;
  rejected: RejectedSubmission | null;
}

interface FlushResult {
  ok: boolean;
  transient: boolean;
  error?: string;
}

interface SubmitOutcome {
  status: 'ok' | 'transient' | 'permanent';
  error?: string;
}

let memoryPendingSubmission: PendingSubmission | null = null;
let memoryPendingOwner: string | null = null;
let memoryRejectedSubmission: RejectedSubmission | null = null;
let pendingRetryTimer: ReturnType<typeof setTimeout> | null = null;
let flushInFlight: Promise<FlushResult> | null = null;

// Monotone Request-Nummerierung für das Polling der Rangliste.
let listRequestSeq = 0;
let appliedListSeq = 0;
let latestScores: LeaderboardEntry[] | null = null;

function isValidPending(value: unknown): value is PendingSubmission {
  if (!value || typeof value !== 'object') return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.name === 'string' && p.name.length >= 2 && p.name.length <= 20 &&
    typeof p.depth === 'number' && Number.isInteger(p.depth) && p.depth >= 1 && p.depth <= 5000 &&
    typeof p.level === 'number' && Number.isInteger(p.level) && p.level >= 1 && p.level <= 25
  );
}

function readPendingSubmission(): PendingSubmission | null {
  const raw = safeGetItem(PENDING_SUBMISSION_KEY);
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isValidPending(parsed)) return parsed;
    } catch (_) {
      // Defekten ausstehenden Eintrag ignorieren
    }
  }
  return memoryPendingSubmission;
}

function getCurrentCredentialOwner(): string {
  const { playerId, token } = getOrCreatePlayerCredentials();
  let hash = 2166136261;
  const input = `${playerId}:${token}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${playerId}:${(hash >>> 0).toString(36)}`;
}

function readPendingOwner(): string | null {
  return safeGetItem(PENDING_OWNER_KEY) ?? memoryPendingOwner;
}

function writePendingSubmission(pending: PendingSubmission): void {
  memoryPendingSubmission = pending;
  const owner = getCurrentCredentialOwner();
  memoryPendingOwner = owner;
  safeSetItem(PENDING_SUBMISSION_KEY, JSON.stringify(pending));
  safeSetItem(PENDING_OWNER_KEY, owner);
}

function clearPendingSubmission(): void {
  memoryPendingSubmission = null;
  memoryPendingOwner = null;
  safeRemoveItem(PENDING_SUBMISSION_KEY);
  safeRemoveItem(PENDING_OWNER_KEY);
}

function isValidRejectedSubmission(value: unknown): value is RejectedSubmission {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.name === 'string' && r.name.length >= 2 && r.name.length <= 20 &&
    typeof r.depth === 'number' && Number.isInteger(r.depth) && r.depth >= 1 && r.depth <= 5000 &&
    typeof r.level === 'number' && Number.isInteger(r.level) && r.level >= 1 && r.level <= 25 &&
    typeof r.error === 'string' && r.error.length > 0 &&
    typeof r.rejectedAt === 'number' && Number.isFinite(r.rejectedAt)
  );
}

function readRejectedSubmission(): RejectedSubmission | null {
  const raw = safeGetItem(REJECTED_SUBMISSION_KEY);
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isValidRejectedSubmission(parsed)) return parsed;
    } catch (_) {
      // Defekte Ablehnungs-Metadaten ignorieren
    }
  }
  return memoryRejectedSubmission;
}

function writeRejectedSubmission(rejected: RejectedSubmission): void {
  memoryRejectedSubmission = rejected;
  safeSetItem(REJECTED_SUBMISSION_KEY, JSON.stringify(rejected));
}

function clearRejectedSubmission(): void {
  memoryRejectedSubmission = null;
  safeRemoveItem(REJECTED_SUBMISSION_KEY);
}

export function getLeaderboardSubmissionState(): LeaderboardSubmissionState {
  return { pending: readPendingSubmission(), rejected: readRejectedSubmission() };
}

function mergePendingSubmission(candidate: PendingSubmission): PendingSubmission {
  const existing = readPendingSubmission();
  if (!existing) return candidate;
  // Veraltete Tiefe/Stufe nie über einen anderen Namen, andere Spieler-Zugangsdaten
  // oder einen bereits endgültig abgelehnten Eintrag hinweg übernehmen.
  if (existing.name.toLowerCase() !== candidate.name.toLowerCase()) return candidate;
  if (readRejectedSubmission()) return candidate;
  const existingOwner = readPendingOwner();
  if (existingOwner && existingOwner !== getCurrentCredentialOwner()) return candidate;
  const depth = Math.max(existing.depth, candidate.depth);
  const level = Math.max(existing.level, candidate.level);
  return { name: candidate.name, depth, level };
}

function schedulePendingRetry(delayMs: number): void {
  if (!isLeaderboardOptIn()) return;
  if (pendingRetryTimer) return;
  const timer = setTimeout(() => {
    pendingRetryTimer = null;
    void retryPendingIfNeeded();
  }, Math.max(1000, delayMs));
  const maybeUnref = timer as unknown as { unref?: () => void };
  maybeUnref.unref?.();
  pendingRetryTimer = timer;
}

async function retryPendingIfNeeded(): Promise<void> {
  if (!isLeaderboardOptIn()) return;
  if (!readPendingSubmission()) return;
  if (isInBackoff()) {
    schedulePendingRetry(Math.max(1000, apiUnavailableUntil - Date.now() + 1000));
    return;
  }
  const result = await flushPendingSubmission();
  if (!result.ok && result.transient) {
    schedulePendingRetry(PENDING_RETRY_MS);
  }
}

export function dedupeLeaderboardScores(
  rows: ReadonlyArray<Partial<LeaderboardEntry>> | null | undefined,
  limit = 10
): LeaderboardEntry[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const bestByName = new Map<string, LeaderboardEntry>();
  for (const row of rows) {
    if (!row || !row.name) continue;
    const cleanName = sanitizePlayerName(row.name, '');
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    const rawDepth = Number(row.depth);
    const rawLevel = Number(row.level);
    const depth = Number.isFinite(rawDepth) ? Math.max(0, Math.min(5000, Math.round(rawDepth))) : 0;
    const level = Number.isFinite(rawLevel) ? Math.max(1, Math.min(25, Math.round(rawLevel))) : 1;
    const prev = bestByName.get(key);
    if (!prev || depth > prev.depth || (depth === prev.depth && level > prev.level)) {
      bestByName.set(key, { ...row, name: cleanName, depth, level });
    }
  }
  return Array.from(bestByName.values())
    .sort((a, b) => (b.depth - a.depth) || (b.level - a.level))
    .slice(0, Math.max(1, Math.min(50, Math.round(Number(limit) || 10))));
}

function confirmedClaim(): ClaimNameResult {
  return { ok: true, verified: true, status: 'confirmed' };
}

function deferredClaim(status: 'offline' | 'unknown', error: string): ClaimNameResult {
  // Bleibt aus Kompatibilität mit StartScreen als ok:true + offline:true erhalten,
  // verified/status unterscheiden es aber vom Erfolg.
  return { ok: true, offline: true, verified: false, status, error };
}

function disabledClaim(): ClaimNameResult {
  return {
    ok: false,
    taken: false,
    verified: false,
    status: 'disabled',
    error: 'Bestenliste ist nicht aktiviert.'
  };
}

function claimError(error: string, taken = false): ClaimNameResult {
  return {
    ok: false,
    taken,
    verified: false,
    status: taken ? 'taken' : 'error',
    error
  };
}

async function requestClaimName(cleanName: string): Promise<ClaimNameResult> {
  if (!isLeaderboardOptIn()) return disabledClaim();
  const apiUrl = getLeaderboardApiUrl();
  const { playerId, token } = getOrCreatePlayerCredentials();

  let res: Response;
  try {
    res = await fetchWithTimeout(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'claimName',
        playerId,
        token,
        name: cleanName
      })
    });
  } catch (err) {
    markApiUnavailable();
    return deferredClaim(
      isAbortError(err) ? 'unknown' : (isBrowserOffline() ? 'offline' : 'unknown'),
      'Rangliste derzeit nicht erreichbar – Name wird später geprüft.'
    );
  }

  const contentType = res.headers.get('content-type') || '';

  if (res.status === 409) {
    const json = await readJsonObject(res);
    return claimError(getErrorString(json) || 'Dieser Name ist bereits vergeben.', true);
  }
  if (res.status === 400 || res.status === 403 || res.status === 429) {
    const json = await readJsonObject(res);
    const fallbackMsg = res.status === 429
      ? 'Zu viele Anfragen. Bitte kurz warten.'
      : 'Name konnte nicht geprüft werden.';
    if (res.status === 429) markApiUnavailable();
    return claimError(getErrorString(json) || fallbackMsg);
  }
  if (res.ok && contentType.includes('application/json')) {
    const json = await readJsonObject(res);
    if (json && json.ok === true) {
      clearApiBackoff();
      return confirmedClaim();
    }
    return claimError(getErrorString(json) || 'Name konnte nicht geprüft werden.');
  }
  if (res.status === 404 || res.status === 503 || res.status >= 500) {
    markApiUnavailable();
    return deferredClaim('offline', 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.');
  }
  if (res.ok) {
    return deferredClaim('unknown', 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.');
  }
  const json = await readJsonObject(res);
  return claimError(getErrorString(json) || 'Name konnte nicht geprüft werden.');
}

async function sendPendingOnce(pending: PendingSubmission, allowClaimRetry: boolean): Promise<SubmitOutcome> {
  if (!isLeaderboardOptIn()) return { status: 'transient', error: 'Bestenliste ist nicht aktiviert.' };
  const apiUrl = getLeaderboardApiUrl();
  const { playerId, token } = getOrCreatePlayerCredentials();

  let res: Response;
  try {
    res = await fetchWithTimeout(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'submitScore',
        playerId,
        token,
        name: pending.name,
        depth: pending.depth,
        level: pending.level
      })
    });
  } catch (err) {
    markApiUnavailable();
    return { status: 'transient', error: isAbortError(err) ? 'Zeitüberschreitung' : 'Netzwerkfehler' };
  }

  const contentType = res.headers.get('content-type') || '';

  if (res.ok && contentType.includes('application/json')) {
    const json = await readJsonObject(res);
    if (json && json.ok === true) {
      clearApiBackoff();
      return { status: 'ok' };
    }
    return { status: 'permanent', error: getErrorString(json) || 'Score abgelehnt.' };
  }

  if (res.status === 400 && contentType.includes('application/json')) {
    const json = await readJsonObject(res);
    if (json?.code === 'CLAIM_REQUIRED') {
      if (!allowClaimRetry) {
        return { status: 'transient', error: 'Registrierung erforderlich.' };
      }
      const claim = await requestClaimName(pending.name);
      if (!isLeaderboardOptIn()) {
        return { status: 'transient', error: 'Bestenliste ist nicht aktiviert.' };
      }
      if (claim.ok && !claim.offline) {
        return sendPendingOnce(pending, false);
      }
      if (claim.offline) {
        return { status: 'transient', error: claim.error };
      }
      return { status: 'permanent', error: claim.error };
    }
    const message = getErrorString(json) || '';
    // Ein zu steiler Sprung kann mit mehr vergangener Zeit gültig werden.
    if (message.includes('Tiefensprung')) {
      return { status: 'transient', error: message };
    }
    return { status: 'permanent', error: message || 'Score abgelehnt.' };
  }

  if (res.status === 429) {
    markApiUnavailable();
    return { status: 'transient', error: 'Zu viele Anfragen.' };
  }
  if (res.status === 403) {
    return { status: 'permanent', error: 'Nicht autorisiert.' };
  }
  if (res.status === 409) {
    return { status: 'permanent', error: 'Dieser Name ist bereits vergeben.' };
  }
  if (res.status === 404 || res.status === 408 || res.status === 503 || res.status >= 500) {
    markApiUnavailable();
    return { status: 'transient', error: 'Rangliste nicht erreichbar.' };
  }
  if (res.status >= 400 && res.status < 500) {
    return { status: 'permanent', error: 'Score abgelehnt.' };
  }
  return { status: 'transient', error: 'Unbekannte Serverantwort.' };
}

function samePending(a: PendingSubmission, b: PendingSubmission): boolean {
  return a.name === b.name && a.depth === b.depth && a.level === b.level;
}

function recordConfirmedDepth(depth: number): void {
  const raw = safeGetItem(LAST_SUBMITTED_DEPTH_KEY);
  const previous = raw ? parseInt(raw, 10) : 0;
  if (!Number.isFinite(previous) || depth > previous) {
    safeSetItem(LAST_SUBMITTED_DEPTH_KEY, String(depth));
  }
}

async function doFlushPendingSubmission(): Promise<FlushResult> {
  if (!isLeaderboardOptIn()) return { ok: false, transient: false, error: 'Bestenliste ist nicht aktiviert.' };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!isLeaderboardOptIn()) return { ok: false, transient: false, error: 'Bestenliste ist nicht aktiviert.' };
    const pending = readPendingSubmission();
    if (!pending) return { ok: true, transient: false };

    if (isInBackoff()) {
      schedulePendingRetry(Math.max(1000, apiUnavailableUntil - Date.now() + 1000));
      return { ok: false, transient: true };
    }

    const outcome = await sendPendingOnce(pending, true);
    if (!isLeaderboardOptIn()) return { ok: false, transient: false, error: 'Bestenliste ist nicht aktiviert.' };
    if (outcome.status === 'ok') {
      clearRejectedSubmission();
      recordConfirmedDepth(pending.depth);
      const current = readPendingSubmission();
      if (!current) return { ok: true, transient: false };
      if (samePending(current, pending) ||
        (current.name === pending.name && current.depth <= pending.depth && current.level <= pending.level)) {
        clearPendingSubmission();
        return { ok: true, transient: false };
      }
      // Während diese Übermittlung lief, kam eine neuere/tiefere Submission an: diese ebenfalls senden.
      continue;
    }

    if (outcome.status === 'transient') {
      const backoffDelay = isInBackoff()
        ? Math.max(1000, apiUnavailableUntil - Date.now() + 1000)
        : 0;
      schedulePendingRetry(Math.max(PENDING_RETRY_MS, backoffDelay));
      return { ok: false, transient: true, error: outcome.error };
    }

    // Endgültige Ablehnung: Fehler anzeigen und den ungültigen ausstehenden Eintrag
    // verwerfen, damit Lifecycle-Hooks / fetchTopScores den Server nie mit derselben
    // abgelehnten Nutzlast bombardieren. Eine neue Submission startet frisch.
    const errorMessage = outcome.error || 'Score abgelehnt.';
    const rejected: RejectedSubmission = {
      name: pending.name,
      depth: pending.depth,
      level: pending.level,
      error: errorMessage,
      rejectedAt: Date.now()
    };
    const current = readPendingSubmission();
    const isSameRecord = !current || samePending(current, pending) ||
      (current.name === pending.name && current.depth <= pending.depth && current.level <= pending.level);
    if (isSameRecord) {
      clearPendingSubmission();
    }
    writeRejectedSubmission(rejected);
    return { ok: false, transient: false, error: errorMessage };
  }

  schedulePendingRetry(PENDING_RETRY_MS);
  return { ok: false, transient: true, error: 'Ausstehende Übermittlung nicht abgeschlossen.' };
}

function flushPendingSubmission(): Promise<FlushResult> {
  if (!isLeaderboardOptIn()) {
    return Promise.resolve({ ok: false, transient: false, error: 'Bestenliste ist nicht aktiviert.' });
  }
  if (flushInFlight) return flushInFlight;
  flushInFlight = doFlushPendingSubmission().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}

export async function retryPendingSubmission(): Promise<boolean> {
  if (!isLeaderboardOptIn()) return false;
  if (!readPendingSubmission()) return true;
  if (isInBackoff()) {
    schedulePendingRetry(Math.max(1000, apiUnavailableUntil - Date.now() + 1000));
    return false;
  }
  const result = await flushPendingSubmission();
  return result.ok;
}

export const LeaderboardService = {
  isOptedIn(): boolean {
    return isLeaderboardOptIn();
  },

  setOptedIn(enabled: boolean): void {
    setLeaderboardOptIn(enabled);
  },

  getSubmissionState(): LeaderboardSubmissionState {
    return getLeaderboardSubmissionState();
  },

  async fetchTopScores(limit = 10): Promise<LeaderboardEntry[] | null> {
    if (!isLeaderboardOptIn()) return null;
    if (readPendingSubmission() && !isInBackoff()) {
      void flushPendingSubmission().catch(() => {});
    }

    const seq = ++listRequestSeq;

    if (isInBackoff()) {
      return latestScores;
    }

    try {
      const apiUrl = getLeaderboardApiUrl();
      const res = await fetchWithTimeout(`${apiUrl}?limit=${encodeURIComponent(limit)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!isLeaderboardOptIn()) return null;
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await readJsonObject(res);
        if (json && json.ok === true && Array.isArray(json.scores)) {
          clearApiBackoff();
          const cleaned = dedupeLeaderboardScores(json.scores as Partial<LeaderboardEntry>[], limit);
          if (seq < appliedListSeq && latestScores) {
            // Ein neuerer Poll ist bereits abgeschlossen: niemals mit veralteten Daten überschreiben.
            return latestScores;
          }
          appliedListSeq = seq;
          latestScores = cleaned;
          return cleaned;
        }
      }
      if (res.status === 404 || res.status === 429 || res.status === 503 || res.status >= 500) {
        markApiUnavailable();
      }
      return latestScores;
    } catch (_) {
      markApiUnavailable();
      return latestScores;
    }
  },

  async claimName(name: string): Promise<ClaimNameResult> {
    if (!isLeaderboardOptIn()) return disabledClaim();
    const cleanName = sanitizePlayerName(name, '');
    if (cleanName.length < 2) {
      return claimError('Bitte mindestens 2 Zeichen eingeben.');
    }
    if (isInBackoff()) {
      return deferredClaim('offline', 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.');
    }
    return requestClaimName(cleanName);
  },

  async submitScore(
    name: string,
    depth: number,
    level = 1,
    options?: { force?: boolean }
  ): Promise<boolean> {
    if (!isLeaderboardOptIn()) return false;
    const cleanName = sanitizePlayerName(name, 'Fahrer');
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.min(25, Math.round(level)));

    if (cleanName.length < 2 || cleanDepth <= 0 || cleanDepth > 5000) return false;

    // Eine noch aktuelle permanente Ablehnung nicht erneut einreihen: sonst würde
    // jeder Autosave dieselbe ungültige Nutzlast erneut POSTen. Nur ein neuer
    // Rekord, ein Namenswechsel oder eine explizite Aktion (force) startet frisch.
    const rejected = readRejectedSubmission();
    if (
      options?.force !== true &&
      rejected &&
      rejected.name === cleanName &&
      cleanDepth <= rejected.depth
    ) {
      return false;
    }

    // Eine neue/geänderte/explizite Submission ersetzt jede zuvor angezeigte Ablehnung.
    clearRejectedSubmission();

    // Vor dem Senden persistieren, damit Offline/429/5xx/Timeouts den Eintrag nie
    // dauerhaft verlieren. Tiefere Einträge ersetzen ältere ausstehende für denselben
    // Namen und dieselben Zugangsdaten.
    const pending = mergePendingSubmission({
      name: cleanName,
      depth: cleanDepth,
      level: cleanLevel
    });
    writePendingSubmission(pending);

    if (isInBackoff()) {
      schedulePendingRetry(Math.max(1000, apiUnavailableUntil - Date.now() + 1000));
      return false;
    }

    const result = await flushPendingSubmission();
    return result.ok;
  }
};
