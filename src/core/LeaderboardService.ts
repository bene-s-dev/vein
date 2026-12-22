import type { LeaderboardEntry } from '../types/game.js';
import { sanitizePlayerName } from '../utils/escape.js';

declare global {
  interface ImportMeta {
    readonly env?: Record<string, string | undefined>;
  }
}

const PLAYER_ID_KEY = 'vein_lb_player_id';
const PLAYER_TOKEN_KEY = 'vein_lb_player_token';
const DEFAULT_NATIVE_API_URL = 'https://vein.benedrive.de/api/leaderboard';
const DEFAULT_WEB_API_URL = '/api/leaderboard';
const BACKOFF_MS = 60_000;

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

function getOrCreatePlayerCredentials(): { playerId: string; token: string } {
  try {
    let playerId = localStorage.getItem(PLAYER_ID_KEY);
    let token = localStorage.getItem(PLAYER_TOKEN_KEY);
    if (!playerId || playerId.length < 8) {
      playerId = 'p_' + generateRandomId(18);
      localStorage.setItem(PLAYER_ID_KEY, playerId);
    }
    if (!token || token.length < 16) {
      token = generateRandomId(36);
      localStorage.setItem(PLAYER_TOKEN_KEY, token);
    }
    return { playerId, token };
  } catch (_) {
    return { playerId: 'p_' + generateRandomId(18), token: generateRandomId(36) };
  }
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
}

export interface ClaimNameResult {
  ok: boolean;
  taken?: boolean;
  offline?: boolean;
  error?: string;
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

export const LeaderboardService = {
  async fetchTopScores(limit = 10): Promise<LeaderboardEntry[] | null> {
    if (isInBackoff()) {
      return null;
    }

    try {
      const apiUrl = getLeaderboardApiUrl();
      const res = await fetch(`${apiUrl}?limit=${encodeURIComponent(limit)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json().catch(() => null);
        if (json && json.ok === true && Array.isArray(json.scores)) {
          clearApiBackoff();
          return dedupeLeaderboardScores(json.scores, limit);
        }
      }
      if (res.status === 404 || res.status === 503) {
        markApiUnavailable();
      }
      return null;
    } catch (_) {
      markApiUnavailable();
      return null;
    }
  },

  async claimName(name: string): Promise<ClaimNameResult> {
    const cleanName = sanitizePlayerName(name, '');
    if (cleanName.length < 2) {
      return { ok: false, taken: false, error: 'Bitte mindestens 2 Zeichen eingeben.' };
    }
    if (isInBackoff()) {
      return { ok: true, offline: true };
    }
    try {
      const { playerId, token } = getOrCreatePlayerCredentials();
      const res = await fetch(getLeaderboardApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'claimName',
          playerId,
          token,
          name: cleanName
        })
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.status === 409) {
        const json = await res.json().catch(() => ({}));
        return { ok: false, taken: true, error: json.error || 'Dieser Name ist bereits vergeben.' };
      }
      if (res.status === 400 || res.status === 403 || res.status === 429) {
        const json = await res.json().catch(() => ({}));
        const fallbackMsg = res.status === 429
          ? 'Zu viele Anfragen. Bitte kurz warten.'
          : 'Name konnte nicht geprüft werden.';
        return { ok: false, taken: false, error: json.error || fallbackMsg };
      }
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json().catch(() => null);
        if (json && json.ok === true) {
          clearApiBackoff();
          return { ok: true };
        }
        return { ok: false, taken: false, error: json?.error || 'Name konnte nicht geprüft werden.' };
      }
      if (res.status === 404 || res.status === 503) {
        markApiUnavailable();
      }
      return { ok: true, offline: true };
    } catch (_) {
      markApiUnavailable();
      return { ok: true, offline: true };
    }
  },

  async submitScore(name: string, depth: number, level = 1): Promise<boolean> {
    const cleanName = sanitizePlayerName(name, 'Fahrer');
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.min(25, Math.round(level)));

    if (cleanName.length < 2 || cleanDepth <= 0 || cleanDepth > 5000) return false;
    if (isInBackoff()) return false;

    const { playerId, token } = getOrCreatePlayerCredentials();
    const apiUrl = getLeaderboardApiUrl();

    const postScore = () =>
      fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submitScore',
          playerId,
          token,
          name: cleanName,
          depth: cleanDepth,
          level: cleanLevel
        })
      });

    try {
      const res = await postScore();
      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json().catch(() => null);
        if (json && json.ok === true) {
          clearApiBackoff();
          return true;
        }
        return false;
      }

      if (res.status === 400 && contentType.includes('application/json')) {
        const json = await res.json().catch(() => null);
        if (json?.code === 'CLAIM_REQUIRED') {
          const claimRes = await this.claimName(cleanName);
          if (claimRes.ok && !claimRes.offline) {
            const retryRes = await postScore();
            const retryCt = retryRes.headers.get('content-type') || '';
            if (retryRes.ok && retryCt.includes('application/json')) {
              const retryJson = await retryRes.json().catch(() => null);
              if (retryJson && retryJson.ok === true) {
                clearApiBackoff();
                return true;
              }
            }
          }
        }
        return false;
      }

      if (res.status === 404 || res.status === 503) {
        markApiUnavailable();
      }
      return false;
    } catch (_) {
      markApiUnavailable();
      return false;
    }
  }
};
