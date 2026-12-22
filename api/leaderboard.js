import crypto from 'node:crypto';
import {
  applyCors,
  validateName,
  validatePlayerCredentials,
  validateScorePayload
} from './leaderboardValidation.js';

/**
 * Vercel Serverless Function: /api/leaderboard
 * Nutzt Upstash Redis / Vercel KV über die REST-API (0 zusätzliche npm-Abhängigkeiten).
 * Unterstützt automatisch sowohl UPSTASH_REDIS_REST_* als auch KV_REST_API_*.
 */

const ZSET_KEY = 'vein:lb:depths';
const META_KEY = 'vein:lb:meta';
const NAMES_KEY = 'vein:lb:names';
const RATE_LIMIT_PREFIX = 'vein:lb:rl:';
const MAX_BODY_BYTES = 2048;
const IP_RATE_LIMIT_PER_MIN = 30;

function getRedisConfig() {
  return {
    url: process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '',
    token: process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || ''
  };
}

async function redisCmd(...args) {
  const { url, token } = getRedisConfig();
  if (!url || !token) {
    throw new Error('Redis nicht konfiguriert');
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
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

function getClientIp(req) {
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff.length > 0 && typeof xff[0] === 'string') {
    return xff[0].split(',')[0].trim();
  }
  return req?.socket?.remoteAddress || 'unknown';
}

function parseJsonBody(req) {
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Anfrage zu groß.' };
    }
    try {
      const parsed = JSON.parse(req.body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, status: 400, error: 'Ungültiger Anfragekörper.' };
      }
      return { ok: true, body: parsed };
    } catch (_) {
      return { ok: false, status: 400, error: 'Ungültiges JSON.' };
    }
  }

  if (req.body === undefined || req.body === null) {
    return { ok: true, body: {} };
  }

  if (typeof req.body !== 'object' || Array.isArray(req.body)) {
    return { ok: false, status: 400, error: 'Ungültiger Anfragekörper.' };
  }

  if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Anfrage zu groß.' };
  }

  return { ok: true, body: req.body };
}

export default async function handler(req, res) {
  applyCors(req, res);
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const { url, token } = getRedisConfig();
  if (!url || !token) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: 'Leaderboard-Dienst ist derzeit nicht konfiguriert.'
    });
  }

  // GET /api/leaderboard?checkName=... oder ?limit=10
  if (req.method === 'GET') {
    try {
      if (req.query?.checkName !== undefined) {
        const nameCheck = validateName(String(req.query.checkName));
        if (!nameCheck.ok) {
          return res.status(400).json({ ok: false, error: nameCheck.error });
        }
        const playerId = String(req.query?.playerId || '').trim();
        const ownerId = await redisCmd('HGET', NAMES_KEY, nameCheck.lowerName);
        const available = !ownerId || (Boolean(playerId) && ownerId === playerId);
        return res.status(200).json({ ok: true, available, name: nameCheck.name });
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
      console.error('[api/leaderboard]', err);
      return res.status(500).json({ ok: false, error: 'Interner Serverfehler.' });
    }
  }

  // POST /api/leaderboard -> Namen reservieren (action: 'claimName') oder Score sicher speichern
  if (req.method === 'POST') {
    try {
      const parsed = parseJsonBody(req);
      if (!parsed.ok) {
        return res.status(parsed.status).json({ ok: false, error: parsed.error });
      }
      const body = parsed.body;

      // Per-IP Rate-Limit (30 req/min)
      const ip = getClientIp(req);
      const rlKey = `${RATE_LIMIT_PREFIX}${ip}`;
      const rlCount = Number(await redisCmd('INCR', rlKey)) || 0;
      if (rlCount === 1) {
        await redisCmd('EXPIRE', rlKey, 60);
      }
      if (rlCount > IP_RATE_LIMIT_PER_MIN) {
        return res.status(429).json({ ok: false, error: 'Zu viele Anfragen. Bitte kurz warten.' });
      }

      const action = String(body.action || 'submitScore');
      if (action !== 'claimName' && action !== 'submitScore') {
        return res.status(400).json({ ok: false, error: 'Unbekannte Aktion.' });
      }

      const creds = validatePlayerCredentials(body.playerId, body.token);
      if (!creds.ok) {
        return res.status(400).json({ ok: false, error: creds.error });
      }
      const { playerId, token: playerToken } = creds;

      const nameCheck = validateName(body.name);
      if (!nameCheck.ok) {
        return res.status(400).json({ ok: false, error: nameCheck.error });
      }
      const { name: cleanName, lowerName } = nameCheck;

      const tokenHash = hashToken(playerToken);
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

      // Aktion 1: Nur Namen prüfen & reservieren (beim Spielstart)
      if (action === 'claimName') {
        if (existing?.name && existing.name.toLowerCase() !== lowerName) {
          const oldOwner = await redisCmd('HGET', NAMES_KEY, existing.name.toLowerCase());
          if (oldOwner === playerId) {
            await redisCmd('HDEL', NAMES_KEY, existing.name.toLowerCase());
          }
        }

        await redisCmd('HSET', NAMES_KEY, lowerName, playerId);
        const claimedMeta = {
          name: cleanName,
          depth: existing?.depth || 0,
          level: existing?.level || 1,
          tokenHash: existing?.tokenHash || tokenHash,
          createdAt: existing?.createdAt || now,
          lastSubmitMs: existing?.lastSubmitMs || 0,
          updatedAt: new Date(now).toISOString()
        };
        await redisCmd('HSET', META_KEY, playerId, JSON.stringify(claimedMeta));
        return res.status(200).json({ ok: true, available: true, name: cleanName });
      }

      // Aktion 2: Score speichern (erfordert vorherigen claimName)
      const scoreCheck = validateScorePayload({
        depth: body.depth,
        level: body.level,
        existing,
        now
      });
      if (!scoreCheck.ok) {
        const payload = { ok: false, error: scoreCheck.error };
        if (scoreCheck.code) payload.code = scoreCheck.code;
        return res.status(scoreCheck.status).json(payload);
      }

      // Alten Namen freigeben, falls der Spieler sich umbenennt
      if (existing?.name && existing.name.toLowerCase() !== lowerName) {
        const oldOwner = await redisCmd('HGET', NAMES_KEY, existing.name.toLowerCase());
        if (oldOwner === playerId) {
          await redisCmd('HDEL', NAMES_KEY, existing.name.toLowerCase());
        }
      }

      const bestDepth = Math.max(existing.depth || 0, scoreCheck.depth);
      const bestLevel = Math.max(existing.level || 1, scoreCheck.level);

      const nextMeta = {
        name: cleanName,
        depth: bestDepth,
        level: bestLevel,
        tokenHash: existing.tokenHash || tokenHash,
        createdAt: existing.createdAt || now,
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
      console.error('[api/leaderboard]', err);
      return res.status(500).json({ ok: false, error: 'Interner Serverfehler.' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
