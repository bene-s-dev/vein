import crypto from 'node:crypto';

/**
 * Vercel Serverless Function: /api/leaderboard
 * Nutzt Upstash Redis / Vercel KV über die REST-API (0 zusätzliche npm-Abhängigkeiten).
 * Unterstützt automatisch sowohl UPSTASH_REDIS_REST_* als auch KV_REST_API_*.
 */

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

const ZSET_KEY = 'vein:lb:depths';
const META_KEY = 'vein:lb:meta';
const NAMES_KEY = 'vein:lb:names';

async function redisCmd(...args) {
  if (!REDIS_URL || !REDIS_TOKEN) {
    throw new Error('Redis nicht konfiguriert');
  }
  const res = await fetch(REDIS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${REDIS_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args)
  });
  if (!res.ok) {
    throw new Error(`Redis HTTP ${res.status}`);
  }
  const json = await res.json();
  if (json.error) {
    throw new Error(json.error);
  }
  return json.result;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function sanitizeName(name) {
  return String(name || 'Fahrer')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 24) || 'Fahrer';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (!REDIS_URL || !REDIS_TOKEN) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: 'Redis ist in Vercel noch nicht verbunden (UPSTASH_REDIS_REST_URL / KV_REST_API_URL fehlt).'
    });
  }

  // GET /api/leaderboard?checkName=... oder ?limit=10
  if (req.method === 'GET') {
    try {
      if (req.query?.checkName) {
        const cleanName = sanitizeName(req.query.checkName);
        const lowerName = cleanName.toLowerCase();
        const playerId = String(req.query?.playerId || '').trim();
        const ownerId = await redisCmd('HGET', NAMES_KEY, lowerName);
        const available = !ownerId || (playerId && ownerId === playerId);
        return res.status(200).json({ ok: true, available, name: cleanName });
      }

      const rawLimit = Number(req.query?.limit) || 10;
      const limit = Math.max(1, Math.min(50, Math.round(rawLimit)));

      // Top playerIds absteigend nach Tiefe aus dem Sorted Set holen
      const rawZset = await redisCmd('ZREVRANGE', ZSET_KEY, 0, limit - 1, 'WITHSCORES');
      if (!Array.isArray(rawZset) || rawZset.length === 0) {
        return res.status(200).json({ ok: true, configured: true, scores: [] });
      }

      const ids = [];
      const depths = {};
      for (let i = 0; i < rawZset.length; i += 2) {
        const id = rawZset[i];
        const score = Number(rawZset[i + 1]) || 0;
        ids.push(id);
        depths[id] = score;
      }

      const metaList = await redisCmd('HMGET', META_KEY, ...ids);
      const scores = ids.map((id, idx) => {
        let meta = {};
        try {
          if (metaList && metaList[idx]) meta = JSON.parse(metaList[idx]);
        } catch (_) {}
        return {
          name: meta.name || 'Fahrer',
          depth: depths[id] || meta.depth || 0,
          level: meta.level || 1,
          updated_at: meta.updatedAt || null
        };
      });

      return res.status(200).json({ ok: true, configured: true, scores });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || 'Redis-Fehler' });
    }
  }

  // POST /api/leaderboard -> Namen reservieren (action: 'claimName') oder Score sicher speichern
  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const action = String(body.action || 'submitScore');
      const playerId = String(body.playerId || '').trim();
      const token = String(body.token || '').trim();
      const cleanName = sanitizeName(body.name);
      const lowerName = cleanName.toLowerCase();

      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(playerId) || token.length < 16 || token.length > 128) {
        return res.status(400).json({ ok: false, error: 'Ungültige Spieler-Signatur.' });
      }
      if (cleanName.length < 2) {
        return res.status(400).json({ ok: false, error: 'Name muss mindestens 2 Zeichen lang sein.' });
      }

      const tokenHash = hashToken(token);
      const now = Date.now();

      // Bestehenden Eintrag prüfen
      const existingRaw = await redisCmd('HGET', META_KEY, playerId);
      let existing = null;
      if (existingRaw) {
        try { existing = JSON.parse(existingRaw); } catch (_) {}
      }
      if (existing?.tokenHash && existing.tokenHash !== tokenHash) {
        return res.status(403).json({ ok: false, error: 'Nicht autorisiert.' });
      }

      // Eindeutigkeitsprüfung des Namens (Case-Insensitive)
      const nameOwner = await redisCmd('HGET', NAMES_KEY, lowerName);
      if (nameOwner && nameOwner !== playerId) {
        return res.status(409).json({ ok: false, taken: true, error: 'Dieser Name ist bereits vergeben.' });
      }

      // Alten Namen freigeben, falls der Spieler sich umbenennt
      if (existing?.name && existing.name.toLowerCase() !== lowerName) {
        const oldOwner = await redisCmd('HGET', NAMES_KEY, existing.name.toLowerCase());
        if (oldOwner === playerId) {
          await redisCmd('HDEL', NAMES_KEY, existing.name.toLowerCase());
        }
      }

      // Aktion 1: Nur Namen prüfen & reservieren (beim Spielstart)
      if (action === 'claimName') {
        await redisCmd('HSET', NAMES_KEY, lowerName, playerId);
        const claimedMeta = {
          name: cleanName,
          depth: existing?.depth || 0,
          level: existing?.level || 1,
          tokenHash: existing?.tokenHash || tokenHash,
          lastSubmitMs: existing?.lastSubmitMs || 0,
          updatedAt: new Date(now).toISOString()
        };
        await redisCmd('HSET', META_KEY, playerId, JSON.stringify(claimedMeta));
        return res.status(200).json({ ok: true, available: true, name: cleanName });
      }

      // Aktion 2: Score speichern
      const cleanDepth = Math.round(Number(body.depth) || 0);
      const cleanLevel = Math.max(1, Math.min(25, Math.round(Number(body.level) || 1)));

      if (cleanDepth <= 0 || cleanDepth > 5000) {
        return res.status(400).json({ ok: false, error: 'Unplausibler Tiefenwert.' });
      }

      if (existing) {
        // Rate-Limit (max. 1 Update alle 3 Sekunden)
        if (existing.lastSubmitMs && (now - existing.lastSubmitMs) < 3000) {
          return res.status(429).json({ ok: false, error: 'Zu viele Anfragen.' });
        }
        // Plausibilitätsprüfung: Kein unrealistischer +1500m Sprung in < 30s
        const elapsedSec = Math.max(1, (now - (existing.lastSubmitMs || 0)) / 1000);
        const depthGain = cleanDepth - (existing.depth || 0);
        if (depthGain > 1500 && elapsedSec < 30) {
          return res.status(400).json({ ok: false, error: 'Unplausibler Tiefensprung.' });
        }
      }

      const bestDepth = Math.max(existing?.depth || 0, cleanDepth);
      const bestLevel = Math.max(existing?.level || 1, cleanLevel);

      const nextMeta = {
        name: cleanName,
        depth: bestDepth,
        level: bestLevel,
        tokenHash: existing?.tokenHash || tokenHash,
        lastSubmitMs: now,
        updatedAt: new Date(now).toISOString()
      };

      await redisCmd('HSET', NAMES_KEY, lowerName, playerId);
      await redisCmd('ZADD', ZSET_KEY, bestDepth, playerId);
      await redisCmd('HSET', META_KEY, playerId, JSON.stringify(nextMeta));

      return res.status(200).json({
        ok: true,
        depth: bestDepth,
        level: bestLevel
      });
    } catch (err) {
      return res.status(500).json({ ok: false, error: err?.message || 'Speicherfehler' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
