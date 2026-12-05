import { createClient } from '@supabase/supabase-js';

// Supabase Konfiguration aus Vite Environment Variables
// (VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY in .env)
const SUPABASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
const SUPABASE_ANON_KEY = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || '';

let supabase = null;
if (SUPABASE_URL && SUPABASE_ANON_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (e) {
    console.warn('[Leaderboard] Supabase Initialisierung fehlgeschlagen:', e);
  }
}

// Fallback lokaler Highscore-Speicher (wenn weder Vercel Redis noch Supabase erreichbar ist)
const LOCAL_KEY = 'vein_leaderboard_local';
const PLAYER_ID_KEY = 'vein_lb_player_id';
const PLAYER_TOKEN_KEY = 'vein_lb_player_token';

function generateRandomId(len = 24) {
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

function getOrCreatePlayerCredentials() {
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

let apiLeaderboardAvailable = null; // null = noch nicht geprüft, true/false = gecacht

function getLocalLeaderboard() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return [
    { name: 'Klaus Bohrmann', depth: 1250, level: 15, title: 'Quanten-Pionier', date: '2026-09-10' },
    { name: 'Elena Berg', depth: 840, level: 11, title: 'Tiefenbohrerin', date: '2026-09-12' },
    { name: 'Marcus Stein', depth: 460, level: 8, title: 'Granit-Meister', date: '2026-09-14' },
    { name: 'Benedikt', depth: 320, level: 6, title: 'Chef-Entwickler', date: '2026-09-15' },
    { name: 'Rookie_01', depth: 95, level: 3, title: 'Schiefer-Neuling', date: '2026-09-16' }
  ];
}

function saveLocalLeaderboard(list) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch (e) {}
}

export const LeaderboardService = {
  isSupabaseConfigured() {
    return !!(supabase && SUPABASE_URL && !SUPABASE_URL.includes('your-project') && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes('your-anon-key'));
  },

  /**
   * Lädt die echten Top-Einträge der Bestenliste ausschließlich aus Supabase
   * @param {number} limit 
   * @returns {Promise<Array<{name: string, depth: number, level: number, created_at?: string}>>}
   */
  async fetchTopScores(limit = 10) {
    // 1. Primär: Sichere Vercel Serverless API (/api/leaderboard -> Upstash Redis)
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
            return json.scores;
          }
        }
        if (res.status === 404 || res.status === 503) {
          apiLeaderboardAvailable = false;
        }
      } catch (_) {
        // Lokal ohne Vercel dev -> leise weiter zu Supabase-Fallback
        apiLeaderboardAvailable = false;
      }
    }

    // 2. Fallback: Supabase (falls konfiguriert)
    if (!this.isSupabaseConfigured()) {
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('name, depth, level, created_at')
        .order('depth', { ascending: false })
        .limit(limit);

      if (error) {
        console.warn('[Leaderboard] Fehler beim Abrufen aus Supabase:', error.message);
        return [];
      }

      return data || [];
    } catch (err) {
      console.warn('[Leaderboard] Supabase Verbindungsfehler:', err);
      return [];
    }
  },

  /**
   * Prüft & reserviert einen eindeutigen Fahrernamen online über /api/leaderboard (Redis).
   * Gibt { ok: true } zurück wenn frei/eigener Name (oder offline), bzw. { ok: false, taken: true } wenn vergeben.
   */
  async claimName(name) {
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

  /**
   * Übermittelt ein echtes Spielergebnis sicher an /api/leaderboard (Vercel Redis) oder Supabase
   */
  async submitScore(name, depth, level = 1) {
    const cleanName = (name || 'Fahrer').trim().slice(0, 24);
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.round(level));

    if (cleanDepth <= 0) return false;

    // 1. Primär: Sichere Vercel Serverless API (/api/leaderboard -> Upstash Redis)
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

    // 2. Fallback: Supabase (falls konfiguriert)
    if (!this.isSupabaseConfigured()) return false;

    try {
      const { error } = await supabase
        .from('leaderboard')
        .upsert({
          name: cleanName,
          depth: cleanDepth,
          level: cleanLevel,
          updated_at: new Date().toISOString()
        }, { onConflict: 'name' });

      if (error) {
        await supabase.from('leaderboard').insert([{
          name: cleanName,
          depth: cleanDepth,
          level: cleanLevel
        }]);
      }
      return true;
    } catch (err) {
      console.warn('[Leaderboard] Fehler beim Senden an Supabase:', err);
      return false;
    }
  },

  /**
   * Setzt den Game-Over-Status eines Spielers in Supabase.
   * @param {string} name
   * @param {boolean} isGameOver
   * @param {number} depth
   * @param {number} level
   */
  async setGameOver(name, isGameOver = true, depth = 0, level = 1) {
    if (!this.isSupabaseConfigured()) return false;
    const cleanName = (name || 'Fahrer').trim().slice(0, 24);
    const cleanDepth = Math.max(0, Math.round(depth));
    const cleanLevel = Math.max(1, Math.round(level));

    try {
      // 1. Erst via Update versuchen (sicherer bei fehlendem Unique Constraint)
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

      // 2. Falls kein Eintrag existierte oder Update fehlschlug, via Upsert versuchen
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

  /**
   * Prüft den Game-Over-Status in Supabase.
   * Wenn der Entwickler in der Datenbank is_game_over auf false geändert hat,
   * liefert diese Methode false zurück und der Spieler wird gerettet!
   * @param {string} name
   * @returns {Promise<boolean|null>}
   */
  async checkGameOver(name) {
    if (!this.isSupabaseConfigured()) return null;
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
