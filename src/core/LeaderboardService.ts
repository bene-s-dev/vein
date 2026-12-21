import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { LeaderboardEntry } from '../types/game.js';

const SUPABASE_URL: string = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_URL) || '';
const SUPABASE_ANON_KEY: string = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SUPABASE_ANON_KEY) || '';

let supabase: SupabaseClient | null = null;
if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (e) {
    console.warn('[Leaderboard] Supabase Initialisierung fehlgeschlagen:', e);
  }
}

const PLAYER_ID_KEY = 'vein_lb_player_id';
const PLAYER_TOKEN_KEY = 'vein_lb_player_token';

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

let apiLeaderboardAvailable: boolean | null = null;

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
    const cleanName = String(row.name).trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    const depth = Math.max(0, Number(row.depth) || 0);
    const level = Math.max(1, Number(row.level) || 1);
    const prev = bestByName.get(key);
    if (!prev || depth > prev.depth || (depth === prev.depth && level > prev.level)) {
      bestByName.set(key, { ...row, name: cleanName, depth, level });
    }
  }
  return Array.from(bestByName.values())
    .sort((a, b) => (b.depth - a.depth) || (b.level - a.level))
    .slice(0, Math.max(1, Number(limit) || 10));
}

export const LeaderboardService = {
  isSupabaseConfigured(): boolean {
    return !!(supabase && SUPABASE_URL && !SUPABASE_URL.includes('your-project') && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes('your-anon-key'));
  },

  async fetchTopScores(limit = 10): Promise<LeaderboardEntry[] | null> {
    if (apiLeaderboardAvailable !== false) {
      try {
        const res = await fetch(`/api/leaderboard?limit=${encodeURIComponent(limit)}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store'
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const json = await res.json();
          if (json && json.ok && Array.isArray(json.scores)) {
            apiLeaderboardAvailable = true;
            return dedupeLeaderboardScores(json.scores, limit);
          }
        }
        if (res.status === 404 || res.status === 503) {
          apiLeaderboardAvailable = false;
        }
      } catch (_) {
        apiLeaderboardAvailable = false;
      }
    }

    if (!this.isSupabaseConfigured() || !supabase) {
      return null;
    }

    try {
      const fetchLimit = Math.min(100, Math.max(limit * 3, 25));
      const { data, error } = await supabase
        .from('leaderboard')
        .select('name, depth, level, created_at')
        .order('depth', { ascending: false })
        .limit(fetchLimit);

      if (error) {
        console.warn('[Leaderboard] Fehler beim Abrufen aus Supabase:', error.message);
        return [];
      }

      return dedupeLeaderboardScores(data || [], limit);
    } catch (err) {
      console.warn('[Leaderboard] Supabase Verbindungsfehler:', err);
      return [];
    }
  },

  async claimName(name: string): Promise<ClaimNameResult> {
    const cleanName = (name || '').replace(/[<>]/g, '').trim().slice(0, 24);
    if (cleanName.length < 2) {
      return { ok: false, taken: false, error: 'Bitte mindestens 2 Zeichen eingeben.' };
    }
    if (apiLeaderboardAvailable === false) {
      return { ok: true, offline: true };
    }
    try {
      const { playerId, token } = getOrCreatePlayerCredentials();
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'claimName',
          playerId,
          token,
          name: cleanName
        })
      });
      if (res.status === 409) {
        const json = await res.json().catch(() => ({}));
        return { ok: false, taken: true, error: json.error || 'Dieser Name ist bereits vergeben.' };
      }
      if (res.ok) {
        apiLeaderboardAvailable = true;
        return { ok: true };
      }
      if (res.status === 404 || res.status === 503) {
        apiLeaderboardAvailable = false;
      }
      return { ok: true, offline: true };
    } catch (_) {
      apiLeaderboardAvailable = false;
      return { ok: true, offline: true };
    }
  },

  async submitScore(name: string, depth: number, level = 1): Promise<boolean> {
    const cleanName = (name || 'Fahrer').trim().slice(0, 24);
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.round(level));

    if (cleanDepth <= 0) return false;

    if (apiLeaderboardAvailable !== false) {
      try {
        const { playerId, token } = getOrCreatePlayerCredentials();
        const res = await fetch('/api/leaderboard', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerId,
            token,
            name: cleanName,
            depth: cleanDepth,
            level: cleanLevel
          })
        });
        if (res.ok) {
          apiLeaderboardAvailable = true;
          return true;
        }
        if (res.status === 404 || res.status === 503) {
          apiLeaderboardAvailable = false;
        }
      } catch (_) {
        apiLeaderboardAvailable = false;
      }
    }

    if (!this.isSupabaseConfigured() || !supabase) return false;

    try {
      const { data: existingRows } = await supabase
        .from('leaderboard')
        .select('name, depth, level')
        .ilike('name', cleanName)
        .order('depth', { ascending: false })
        .limit(1);

      const existing = Array.isArray(existingRows) && existingRows.length > 0 ? existingRows[0] : null;
      if (existing) {
        const bestDepth = Math.max(cleanDepth, Number(existing.depth) || 0);
        const bestLevel = Math.max(cleanLevel, Number(existing.level) || 1);
        if (bestDepth === (Number(existing.depth) || 0) && bestLevel === (Number(existing.level) || 1)) {
          return true;
        }
        await supabase
          .from('leaderboard')
          .update({ depth: bestDepth, level: bestLevel })
          .ilike('name', cleanName);
        return true;
      }

      await supabase.from('leaderboard').insert([{
        name: cleanName,
        depth: cleanDepth,
        level: cleanLevel
      }]);
      return true;
    } catch (err) {
      console.warn('[Leaderboard] Fehler beim Senden an Supabase:', err);
      return false;
    }
  },

  async setGameOver(name: string, isGameOver = true, depth = 0, level = 1): Promise<boolean> {
    if (!this.isSupabaseConfigured() || !supabase) return false;
    const cleanName = (name || 'Fahrer').trim().slice(0, 24);
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.round(level));

    try {
      const { data, error: updateError } = await supabase
        .from('leaderboard')
        .update({
          is_game_over: !!isGameOver,
          depth: cleanDepth,
          level: cleanLevel,
          updated_at: new Date().toISOString()
        })
        .eq('name', cleanName)
        .select();

      if (!updateError && data && data.length > 0) {
        return true;
      }

      const { error } = await supabase
        .from('leaderboard')
        .upsert({
          name: cleanName,
          depth: cleanDepth,
          level: cleanLevel,
          is_game_over: !!isGameOver,
          updated_at: new Date().toISOString()
        }, { onConflict: 'name' });

      if (error) {
        console.warn('[Leaderboard] Fehler beim Setzen des Game-Over Status:', error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.warn('[Leaderboard] Fehler bei setGameOver:', err);
      return false;
    }
  },

  async checkGameOver(name: string): Promise<boolean | null> {
    if (!this.isSupabaseConfigured() || !supabase) return null;
    const cleanName = (name || 'Fahrer').trim().slice(0, 24);

    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('is_game_over')
        .eq('name', cleanName)
        .maybeSingle();

      if (error) {
        console.warn('[Leaderboard] Fehler beim Abrufen des Game-Over Status:', error.message);
        return null;
      }
      if (!data) return null;
      return !!data.is_game_over;
    } catch (err) {
      console.warn('[Leaderboard] Fehler bei checkGameOver:', err);
      return null;
    }
  }
};
