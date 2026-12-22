import crypto from 'node:crypto';
import {
  applyCors,
  validateName,
  validatePlayerCredentials,
  validateScoreRange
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
const POST_RATE_LIMIT_PER_MIN = 30;
const GET_RATE_LIMIT_PER_MIN = 60;
const RATE_LIMIT_WINDOW_SEC = 60;

// Atomares INCR + TTL. Fehlt einem Schlüssel ein TTL (z. B. Altbestand), wird er
// bei jedem Aufruf repariert, damit eine IP nie dauerhaft gesperrt bleibt.
const RATE_LIMIT_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if current == 1 or ttl < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

// Atomare Namensreservierung + Score-Statusaktualisierung (Read-Validate-Write in einem Skript).
// KEYS: 1=meta hash, 2=names hash, 3=depth zset
// ARGV: 1=action, 2=playerId, 3=tokenHash, 4=cleanName, 5=lowerName,
//       6=depth, 7=level, 8=nowMs, 9=nowIso
const STATE_UPDATE_SCRIPT = `
local metaKey = KEYS[1]
local namesKey = KEYS[2]
local zsetKey = KEYS[3]
local action = ARGV[1]
local playerId = ARGV[2]
local tokenHash = ARGV[3]
local cleanName = ARGV[4]
local lowerName = ARGV[5]
local depth = tonumber(ARGV[6])
local level = tonumber(ARGV[7])
local now = tonumber(ARGV[8])
local nowIso = ARGV[9]

local function ctEq(a, b)
  if type(a) ~= 'string' or type(b) ~= 'string' then
    return false
  end
  local la = string.len(a)
  local lb = string.len(b)
  local maxLen = la
  if lb > maxLen then maxLen = lb end
  local diff = 0
  for i = 1, maxLen do
    local ca = 0
    local cb = 0
    if i <= la then ca = string.byte(a, i) end
    if i <= lb then cb = string.byte(b, i) end
    if ca ~= cb then diff = diff + 1 end
  end
  if la ~= lb then diff = diff + 1 end
  return diff == 0
end

local raw = redis.call('HGET', metaKey, playerId)
local existing = nil
if raw then
  local ok, decoded = pcall(cjson.decode, raw)
  if not ok or type(decoded) ~= 'table' then
    return {'error', 'CORRUPT_META'}
  end
  existing = decoded
  if type(existing.tokenHash) ~= 'string' or string.len(existing.tokenHash) == 0 then
    return {'error', 'MISSING_TOKEN_HASH'}
  end
  if not ctEq(existing.tokenHash, tokenHash) then
    return {'error', 'FORBIDDEN'}
  end
end

local owner = redis.call('HGET', namesKey, lowerName)
if owner and owner ~= playerId then
  return {'error', 'NAME_TAKEN'}
end

local oldLower = nil
if existing and type(existing.name) == 'string' then
  oldLower = existing.lowerName
  if type(oldLower) ~= 'string' or string.len(oldLower) == 0 then
    oldLower = string.lower(existing.name)
  end
end

if action == 'claimName' then
  if oldLower and oldLower ~= lowerName then
    local oldOwner = redis.call('HGET', namesKey, oldLower)
    if oldOwner == playerId then
      redis.call('HDEL', namesKey, oldLower)
    end
  end
  redis.call('HSET', namesKey, lowerName, playerId)
  local prevCreated = now
  local prevDepth = 0
  local prevLevel = 1
  local prevLast = 0
  if existing then
    if type(existing.createdAt) == 'number' then prevCreated = existing.createdAt end
    if tonumber(existing.depth) then prevDepth = tonumber(existing.depth) end
    if tonumber(existing.level) then prevLevel = tonumber(existing.level) end
    if tonumber(existing.lastSubmitMs) then prevLast = tonumber(existing.lastSubmitMs) end
  end
  local meta = {
    name = cleanName,
    lowerName = lowerName,
    depth = prevDepth,
    level = prevLevel,
    tokenHash = tokenHash,
    createdAt = prevCreated,
    lastSubmitMs = prevLast,
    updatedAt = nowIso
  }
  redis.call('HSET', metaKey, playerId, cjson.encode(meta))
  return {'ok'}
end

if action == 'submitScore' then
  if not existing then
    return {'error', 'CLAIM_REQUIRED'}
  end
  if type(depth) ~= 'number' or type(level) ~= 'number'
    or depth < 1 or depth > 5000 or depth ~= math.floor(depth)
    or level < 1 or level > 25 or level ~= math.floor(level) then
    return {'error', 'INVALID_SCORE'}
  end
  local prevDepth = tonumber(existing.depth) or 0
  local prevLevel = tonumber(existing.level) or 1
  local prevLast = tonumber(existing.lastSubmitMs) or 0
  local prevCreated = tonumber(existing.createdAt) or now
  if prevLast > 0 and (now - prevLast) < 3000 then
    return {'error', 'TOO_FAST'}
  end
  local refTime = prevLast
  if refTime <= 0 then refTime = prevCreated end
  if refTime <= 0 then refTime = now end
  local elapsedSec = (now - refTime) / 1000
  if elapsedSec < 1 then elapsedSec = 1 end
  local depthGain = depth - prevDepth
  local maxAllowedGain = math.floor(elapsedSec * 25 + 0.5)
  if maxAllowedGain < 250 then maxAllowedGain = 250 end
  if depthGain > maxAllowedGain then
    return {'error', 'DEPTH_JUMP'}
  end
  if oldLower and oldLower ~= lowerName then
    local oldOwner = redis.call('HGET', namesKey, oldLower)
    if oldOwner == playerId then
      redis.call('HDEL', namesKey, oldLower)
    end
  end
  local bestDepth = prevDepth
  if depth > bestDepth then bestDepth = depth end
  local bestLevel = prevLevel
  if level > bestLevel then bestLevel = level end
  local meta = {
    name = cleanName,
    lowerName = lowerName,
    depth = bestDepth,
    level = bestLevel,
    tokenHash = tokenHash,
    createdAt = prevCreated,
    lastSubmitMs = now,
    updatedAt = nowIso
  }
  redis.call('HSET', namesKey, lowerName, playerId)
  redis.call('ZADD', zsetKey, bestDepth, playerId)
  redis.call('HSET', metaKey, playerId, cjson.encode(meta))
  return {'ok', tostring(bestDepth), tostring(bestLevel)}
end

return {'error', 'UNKNOWN_ACTION'}
`;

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

function normalizeIp(raw) {
  if (typeof raw !== 'string') return null;
  let value = raw.trim().replace(/^"|"$/g, '');
  if (!value || value.length > 64) return null;

  const bracketed = value.match(/^\[([0-9a-fA-F:.]+)\](?::\d{1,5})?$/);
  if (bracketed) {
    value = bracketed[1];
  } else {
    const v4WithPort = value.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/);
    if (v4WithPort) value = v4WithPort[1];
  }

  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) {
    const parts = value.split('.').map(Number);
    if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
      return null;
    }
    return parts.join('.');
  }

  if (value.includes(':')) {
    const mappedV4 = value.match(/^(::ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/i);
    if (mappedV4) {
      const v4 = normalizeIp(mappedV4[2]);
      return v4 ? `::ffff:${v4}` : null;
    }
    if (!/^[0-9a-fA-F:]+$/.test(value) || value.length > 45) return null;
    if (value.includes(':::')) return null;
    if ((value.match(/:/g) || []).length > 7) return null;
    if (value.endsWith(':') && !value.endsWith('::')) return null;
    if (value.startsWith(':') && !value.startsWith('::')) return null;
    return value.toLowerCase();
  }

  return null;
}

function headerFirstString(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === 'string' && entry.trim()) return entry;
    }
  }
  return '';
}

function getClientIp(req) {
  const headers = req?.headers || {};
  // Vercels plattformgesetzten x-real-ip bevorzugen, dann auf die Forwarded-Kette
  // und Socket-Adresse zurückfallen. Jeder Kandidat wird streng validiert; fehlerhafte
  // Header können nie beliebige Redis-Schlüsselbestandteile einschleusen.
  const realIp = normalizeIp(headerFirstString(headers['x-real-ip']));
  if (realIp) return realIp;

  const xffRaw = headerFirstString(headers['x-forwarded-for']);
  if (xffRaw) {
    for (const part of xffRaw.split(',')) {
      const candidate = normalizeIp(part);
      if (candidate) return candidate;
    }
  }

  const remote = normalizeIp(req?.socket?.remoteAddress);
  if (remote) return remote;
  return 'unknown';
}

function getContentLength(req) {
  const raw = headerFirstString(req?.headers?.['content-length']).trim();
  if (!raw || !/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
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

async function enforceRateLimit(req, res, bucket, limit) {
  const ip = getClientIp(req);
  // Historisches POST-Schlüssellayout (vein:lb:rl:<ip>) beibehalten, GET-Buckets
  // jedoch trennen, damit Menü-Polling das POST-Submit-Budget nicht verbraucht.
  const key = bucket === 'post'
    ? `${RATE_LIMIT_PREFIX}${ip}`
    : `${RATE_LIMIT_PREFIX}${bucket}:${ip}`;
  const result = await redisCmd(
    'EVAL',
    RATE_LIMIT_SCRIPT,
    1,
    key,
    String(RATE_LIMIT_WINDOW_SEC)
  );
  if (!Array.isArray(result) || result.length < 2) {
    throw new Error('Ungültige Rate-Limit-Antwort');
  }
  const count = Number(result[0]);
  const ttl = Number(result[1]);
  if (!Number.isFinite(count) || !Number.isInteger(count) || count < 0) {
    throw new Error('Ungültiger Rate-Limit-Zähler');
  }
  if (!Number.isFinite(ttl) || ttl < 0) {
    throw new Error('Ungültige Rate-Limit-TTL');
  }
  if (count > limit) {
    const retryAfter = Math.max(1, Math.min(RATE_LIMIT_WINDOW_SEC, Math.ceil(ttl || RATE_LIMIT_WINDOW_SEC)));
    res.setHeader('Retry-After', String(retryAfter));
    res.status(429).json({ ok: false, error: 'Zu viele Anfragen. Bitte kurz warten.' });
    return true;
  }
  return false;
}

function parseMetaJson(raw) {
  if (!raw) return { ok: true, meta: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, meta: null };
    }
    return { ok: true, meta: parsed };
  } catch (_) {
    return { ok: false, meta: null };
  }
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
      if (await enforceRateLimit(req, res, 'get', GET_RATE_LIMIT_PER_MIN)) {
        return;
      }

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
        const rawMeta = metaList && metaList[idx];
        const parsed = parseMetaJson(rawMeta);
        if (!parsed.ok) {
          // Defekten Eintrag niemals stillschweigend kaschieren: Tiefe aus dem ZSET
          // beibehalten und die Korruption in den Server-Logs sichtbar machen.
          console.error('[api/leaderboard] Corrupt META entry for player', id);
        }
        const meta = parsed.ok && parsed.meta ? parsed.meta : {};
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
    const contentLength = getContentLength(req);
    if (contentLength !== null && contentLength > MAX_BODY_BYTES) {
      return res.status(413).json({ ok: false, error: 'Anfrage zu groß.' });
    }

    try {
      if (await enforceRateLimit(req, res, 'post', POST_RATE_LIMIT_PER_MIN)) {
        return;
      }

      const parsed = parseJsonBody(req);
      if (!parsed.ok) {
        return res.status(parsed.status).json({ ok: false, error: parsed.error });
      }
      const body = parsed.body;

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

      let depth = 0;
      let level = 1;
      if (action === 'submitScore') {
        const rangeCheck = validateScoreRange(body.depth, body.level);
        if (!rangeCheck.ok) {
          return res.status(rangeCheck.status).json({ ok: false, error: rangeCheck.error });
        }
        depth = rangeCheck.depth;
        level = rangeCheck.level;
      }

      const tokenHash = hashToken(playerToken);
      const now = Date.now();

      const result = await redisCmd(
        'EVAL',
        STATE_UPDATE_SCRIPT,
        3,
        META_KEY,
        NAMES_KEY,
        ZSET_KEY,
        action,
        playerId,
        tokenHash,
        cleanName,
        lowerName,
        String(depth),
        String(level),
        String(now),
        new Date(now).toISOString()
      );
      if (!Array.isArray(result) || result.length < 1) {
        throw new Error('Ungültige Redis-Antwort');
      }

      const outcome = String(result[0] || '');
      if (outcome === 'error') {
        const code = String(result[1] || '');
        if (code === 'FORBIDDEN') {
          return res.status(403).json({ ok: false, error: 'Nicht autorisiert.' });
        }
        if (code === 'MISSING_TOKEN_HASH') {
          console.error('[api/leaderboard] META entry without tokenHash for player', playerId);
          return res.status(403).json({ ok: false, error: 'Nicht autorisiert.' });
        }
        if (code === 'CORRUPT_META') {
          console.error('[api/leaderboard] Corrupt META entry for player', playerId);
          return res.status(503).json({ ok: false, error: 'Leaderboard-Dienst ist vorübergehend nicht verfügbar.' });
        }
        if (code === 'NAME_TAKEN') {
          return res.status(409).json({ ok: false, taken: true, error: 'Dieser Name ist bereits vergeben.' });
        }
        if (code === 'CLAIM_REQUIRED') {
          return res.status(400).json({
            ok: false,
            code: 'CLAIM_REQUIRED',
            error: 'Spielername muss zuerst registriert werden.'
          });
        }
        if (code === 'TOO_FAST') {
          return res.status(429).json({ ok: false, error: 'Zu viele Anfragen.' });
        }
        if (code === 'DEPTH_JUMP') {
          return res.status(400).json({ ok: false, error: 'Unplausibler Tiefensprung.' });
        }
        if (code === 'INVALID_SCORE') {
          return res.status(400).json({ ok: false, error: 'Unplausibler Tiefenwert.' });
        }
        throw new Error(`Unerwarteter Leaderboard-Status: ${code}`);
      }

      if (outcome !== 'ok') {
        throw new Error('Unerwartete Leaderboard-Antwort');
      }

      if (action === 'claimName') {
        return res.status(200).json({ ok: true, available: true, name: cleanName });
      }

      const bestDepth = Number(result[1]);
      const bestLevel = Number(result[2]);
      if (!Number.isFinite(bestDepth) || !Number.isFinite(bestLevel)) {
        throw new Error('Ungültige Score-Antwort');
      }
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
