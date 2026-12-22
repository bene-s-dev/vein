import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ALLOWED_ORIGINS,
  applyCors,
  validateName,
  validatePlayerCredentials,
  validateScorePayload,
  validateScoreRange
} from './leaderboardValidation.js';
import handler from './leaderboard.js';

const META_KEY = 'vein:lb:meta';
const NAMES_KEY = 'vein:lb:names';
const ZSET_KEY = 'vein:lb:depths';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  let ended = false;

  const res = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      jsonBody = payload;
      ended = true;
      return res;
    },
    end() {
      ended = true;
      return res;
    },
    _getResult() {
      return { statusCode, headers, body: jsonBody as Record<string, unknown>, ended };
    }
  };
  return res;
}

function createFakeRedisFetch() {
  const hashes = new Map<string, Map<string, string>>();
  const zsets = new Map<string, Map<string, number>>();
  const counters = new Map<string, number>();
  const ttls = new Map<string, number>();

  const getHash = (key: string) => {
    let h = hashes.get(key);
    if (!h) {
      h = new Map();
      hashes.set(key, h);
    }
    return h;
  };
  const getZset = (key: string) => {
    let z = zsets.get(key);
    if (!z) {
      z = new Map();
      zsets.set(key, z);
    }
    return z;
  };

  const evalStateUpdate = (keys: string[], argv: string[]): string[] => {
    const [metaKey, namesKey, zsetKey] = keys;
    const [action, playerId, tokenHash, cleanName, lowerName, depthRaw, levelRaw, nowRaw, nowIso] = argv;
    const metaHash = getHash(metaKey);
    const namesHash = getHash(namesKey);
    const zset = getZset(zsetKey);

    const raw = metaHash.get(playerId);
    let existing: Record<string, unknown> | null = null;
    if (raw !== undefined) {
      try {
        const decoded = JSON.parse(raw);
        if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
          return ['error', 'CORRUPT_META'];
        }
        existing = decoded as Record<string, unknown>;
      } catch (_) {
        return ['error', 'CORRUPT_META'];
      }
      if (typeof existing.tokenHash !== 'string' || existing.tokenHash.length === 0) {
        return ['error', 'MISSING_TOKEN_HASH'];
      }
      if (existing.tokenHash !== tokenHash) {
        return ['error', 'FORBIDDEN'];
      }
    }

    const owner = namesHash.get(lowerName);
    if (owner && owner !== playerId) {
      return ['error', 'NAME_TAKEN'];
    }

    const oldLower = existing && typeof existing.name === 'string'
      ? (typeof existing.lowerName === 'string' && existing.lowerName
        ? existing.lowerName
        : existing.name.toLowerCase())
      : null;

    if (action === 'claimName') {
      if (oldLower && oldLower !== lowerName && namesHash.get(oldLower) === playerId) {
        namesHash.delete(oldLower);
      }
      namesHash.set(lowerName, playerId);
      const prevCreated = existing && typeof existing.createdAt === 'number'
        ? existing.createdAt
        : Number(nowRaw);
      const prevDepth = existing ? Number(existing.depth) || 0 : 0;
      const prevLevel = existing ? Number(existing.level) || 1 : 1;
      const prevLast = existing ? Number(existing.lastSubmitMs) || 0 : 0;
      metaHash.set(playerId, JSON.stringify({
        name: cleanName,
        lowerName,
        depth: prevDepth,
        level: prevLevel,
        tokenHash,
        createdAt: prevCreated,
        lastSubmitMs: prevLast,
        updatedAt: nowIso
      }));
      return ['ok'];
    }

    if (action === 'submitScore') {
      if (!existing) return ['error', 'CLAIM_REQUIRED'];
      const depth = Number(depthRaw);
      const level = Number(levelRaw);
      const now = Number(nowRaw);
      if (
        !Number.isInteger(depth) || depth < 1 || depth > 5000 ||
        !Number.isInteger(level) || level < 1 || level > 25
      ) {
        return ['error', 'INVALID_SCORE'];
      }
      const prevDepth = Number(existing.depth) || 0;
      const prevLevel = Number(existing.level) || 1;
      const prevLast = Number(existing.lastSubmitMs) || 0;
      const prevCreated = Number(existing.createdAt) || now;
      if (prevLast > 0 && (now - prevLast) < 3000) {
        return ['error', 'TOO_FAST'];
      }
      let refTime = prevLast > 0 ? prevLast : prevCreated;
      if (refTime <= 0) refTime = now;
      const elapsedSec = Math.max(1, (now - refTime) / 1000);
      const maxAllowedGain = Math.max(250, Math.floor(elapsedSec * 25 + 0.5));
      if (depth - prevDepth > maxAllowedGain) {
        return ['error', 'DEPTH_JUMP'];
      }
      if (oldLower && oldLower !== lowerName && namesHash.get(oldLower) === playerId) {
        namesHash.delete(oldLower);
      }
      const bestDepth = Math.max(prevDepth, depth);
      const bestLevel = Math.max(prevLevel, level);
      namesHash.set(lowerName, playerId);
      zset.set(playerId, bestDepth);
      metaHash.set(playerId, JSON.stringify({
        name: cleanName,
        lowerName,
        depth: bestDepth,
        level: bestLevel,
        tokenHash,
        createdAt: prevCreated,
        lastSubmitMs: now,
        updatedAt: nowIso
      }));
      return ['ok', String(bestDepth), String(bestLevel)];
    }

    return ['error', 'UNKNOWN_ACTION'];
  };

  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const args = JSON.parse(String(init?.body || '[]')) as unknown[];
    const cmd = String(args[0] || '').toUpperCase();
    let result: unknown = null;
    let error: string | undefined;

    if (cmd === 'EVAL') {
      const script = String(args[1] || '');
      const numKeys = Number(args[2]);
      const keys = args.slice(3, 3 + numKeys).map(String);
      const argv = args.slice(3 + numKeys).map(String);
      if (script.includes("redis.call('INCR'")) {
        const key = keys[0];
        const existing = counters.get(key) as unknown;
        if (existing !== undefined && typeof existing !== 'number') {
          error = 'ERR value is not an integer or out of range';
        } else {
          const next = (typeof existing === 'number' ? existing : 0) + 1;
          counters.set(key, next);
          let ttl = ttls.get(key);
          if (next === 1 || ttl === undefined) {
            ttl = Number(argv[0]) || 60;
            ttls.set(key, ttl);
          }
          result = [next, ttl];
        }
      } else {
        result = evalStateUpdate(keys, argv);
      }
    } else if (cmd === 'HGET') {
      result = getHash(String(args[1])).get(String(args[2])) ?? null;
    } else if (cmd === 'HSET') {
      getHash(String(args[1])).set(String(args[2]), String(args[3]));
      result = 1;
    } else if (cmd === 'HDEL') {
      result = getHash(String(args[1])).delete(String(args[2])) ? 1 : 0;
    } else if (cmd === 'HMGET') {
      const h = getHash(String(args[1]));
      result = args.slice(2).map((field) => h.get(String(field)) ?? null);
    } else if (cmd === 'ZADD') {
      getZset(String(args[1])).set(String(args[3]), Number(args[2]));
      result = 1;
    } else if (cmd === 'ZREVRANGE') {
      const z = getZset(String(args[1]));
      const start = Number(args[2]);
      const stop = Number(args[3]);
      const sorted = Array.from(z.entries()).sort((a, b) => b[1] - a[1]);
      const slice = sorted.slice(start, stop + 1);
      const flat: string[] = [];
      for (const [member, score] of slice) {
        flat.push(member, String(score));
      }
      result = flat;
    } else if (cmd === 'INCR') {
      const key = String(args[1]);
      const next = (counters.get(key) || 0) + 1;
      counters.set(key, next);
      result = next;
    } else if (cmd === 'EXPIRE') {
      result = 1;
    }

    if (error) {
      return { ok: true, status: 200, json: async () => ({ error }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ result })
    };
  });

  return { fetchMock, hashes, zsets, counters, ttls };
}

describe('leaderboardValidation', () => {
  it('applyCors setzt CORS-Header nur für erlaubte Origins', () => {
    expect(ALLOWED_ORIGINS).toContain('https://vein.benedrive.de');
    expect(ALLOWED_ORIGINS).toContain('capacitor://localhost');

    const okRes = createMockRes();
    const allowed = applyCors({ headers: { origin: 'https://vein.benedrive.de' } }, okRes);
    expect(allowed).toBe(true);
    expect(okRes.getHeader('access-control-allow-origin')).toBe('https://vein.benedrive.de');
    expect(okRes.getHeader('vary')).toBe('Origin');

    const badRes = createMockRes();
    const denied = applyCors({ headers: { origin: 'https://evil.example' } }, badRes);
    expect(denied).toBe(false);
    expect(badRes.getHeader('access-control-allow-origin')).toBeUndefined();
  });

  it('validateName lehnt leere, fehlende, zu kurze, zu lange und unerlaubte Namen ab (kein Fahrer-Fallback)', () => {
    expect(validateName(undefined).ok).toBe(false);
    expect(validateName('').ok).toBe(false);
    expect(validateName('   ').ok).toBe(false);
    expect(validateName('A').ok).toBe(false);
    expect(validateName('A'.repeat(21)).ok).toBe(false);
    expect(validateName('<script>').ok).toBe(false);
    expect(validateName('  Bene\u200B  Miner_01  ')).toEqual({
      ok: true,
      name: 'Bene Miner_01',
      lowerName: 'bene miner_01'
    });
  });

  it('validatePlayerCredentials prüft ID-Format und Token-Länge/Zeichensatz', () => {
    expect(validatePlayerCredentials('short', '1234567890123456').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'short').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'a'.repeat(24)).ok).toBe(true);
    expect(validatePlayerCredentials('player_12345', 'tok_abcdefghijklmnopqrstuvwxyz123456').ok).toBe(true);
    // Fehlerhafte Tokens (Leerzeichen, Unicode, zu lang) werden abgelehnt.
    expect(validatePlayerCredentials('player_12345', 'token with spaces 123456').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'tök_abcdefghijklmnopqrstuvwxyz123456').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'a'.repeat(129)).ok).toBe(false);
  });

  it('validateScoreRange/validateScorePayload erzwingen claim, Rate-Limit und Tiefen-Plausibilität', () => {
    const now = 1_000_000;
    expect(validateScoreRange(100, 2)).toEqual({ ok: true, depth: 100, level: 2 });
    expect(validateScoreRange(5001, 2)).toMatchObject({ ok: false, status: 400 });
    expect(validateScoreRange('100', '2.5')).toMatchObject({ ok: false, status: 400 });

    expect(validateScorePayload({ depth: 100, level: 2, existing: null, now })).toMatchObject({
      ok: false,
      status: 400,
      code: 'CLAIM_REQUIRED'
    });

    expect(
      validateScorePayload({
        depth: 100,
        level: 2,
        existing: { depth: 50, createdAt: now - 10_000, lastSubmitMs: now - 1000 },
        now
      })
    ).toMatchObject({ ok: false, status: 429 });

    expect(
      validateScorePayload({
        depth: 1500,
        level: 5,
        existing: { depth: 0, createdAt: now - 5_000, lastSubmitMs: 0 },
        now
      })
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateScorePayload({
        depth: 200,
        level: 3,
        existing: { depth: 0, createdAt: now - 5_000, lastSubmitMs: 0 },
        now
      })
    ).toEqual({ ok: true, depth: 200, level: 3 });
  });
});

describe('api/leaderboard handler', () => {
  const validId = 'p_testplayer_0001';
  const validToken = 'tok_abcdefghijklmnopqrstuvwxyz123456';
  const otherId = 'p_testplayer_0002';
  const otherToken = 'tok_zzzzzzzzzzzzzzzzzzzzzzzzzz123456';

  let savedEnv: Record<string, string | undefined>;
  let redis: ReturnType<typeof createFakeRedisFetch>;

  beforeEach(() => {
    savedEnv = {
      UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
      UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN
    };
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test.local';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'secret-token';
    redis = createFakeRedisFetch();
    vi.stubGlobal('fetch', redis.fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    process.env.UPSTASH_REDIS_REST_URL = savedEnv.UPSTASH_REDIS_REST_URL;
    process.env.UPSTASH_REDIS_REST_TOKEN = savedEnv.UPSTASH_REDIS_REST_TOKEN;
  });

  it('behandelt OPTIONS mit 204 und CORS-Headern für erlaubte Origins', async () => {
    const res = createMockRes();
    await handler(
      { method: 'OPTIONS', headers: { origin: 'https://localhost' } },
      res
    );
    const out = res._getResult();
    expect(out.statusCode).toBe(204);
    expect(out.headers['access-control-allow-origin']).toBe('https://localhost');
    expect(out.ended).toBe(true);
  });

  it('liefert 400 bei ungültigem JSON und bei fehlendem Namen (kein 500)', async () => {
    const badJsonRes = createMockRes();
    await handler(
      { method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' }, body: '{invalid json' },
      badJsonRes
    );
    expect(badJsonRes._getResult().statusCode).toBe(400);

    const missingNameRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '1.2.3.4' },
        body: { action: 'claimName', playerId: validId, token: validToken }
      },
      missingNameRes
    );
    expect(missingNameRes._getResult().statusCode).toBe(400);
  });

  it('claimName reserviert Namen, lehnt Duplikate mit 409 ab und erlaubt Umbenennen', async () => {
    const r1 = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'AstroMiner' }
      },
      r1
    );
    expect(r1._getResult().statusCode).toBe(200);
    expect(r1._getResult().body).toMatchObject({ ok: true, available: true, name: 'AstroMiner' });

    // GET checkName
    const checkTaken = createMockRes();
    await handler({ method: 'GET', query: { checkName: 'astrominer' } }, checkTaken);
    expect(checkTaken._getResult().body).toMatchObject({ ok: true, available: false });

    const checkOwn = createMockRes();
    await handler({ method: 'GET', query: { checkName: 'astrominer', playerId: validId } }, checkOwn);
    expect(checkOwn._getResult().body).toMatchObject({ ok: true, available: true });

    // Anderer Spieler versucht denselben Namen -> 409
    const r2 = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.2' },
        body: { action: 'claimName', playerId: otherId, token: otherToken, name: 'ASTROMINER' }
      },
      r2
    );
    expect(r2._getResult().statusCode).toBe(409);

    // Spieler 1 benennt sich um -> alter Name wird wieder frei
    const r3 = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.1' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'DeepDriller' }
      },
      r3
    );
    expect(r3._getResult().statusCode).toBe(200);

    const checkFreed = createMockRes();
    await handler({ method: 'GET', query: { checkName: 'AstroMiner' } }, checkFreed);
    expect(checkFreed._getResult().body).toMatchObject({ ok: true, available: true });
  });

  it('submitScore verlangt vorherigen claimName, prüft Plausibilität und liefert Top-Scores via GET', async () => {
    // Ohne claimName -> 400 CLAIM_REQUIRED
    const unClaimed = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { action: 'submitScore', playerId: validId, token: validToken, name: 'MinerA', depth: 120, level: 2 }
      },
      unClaimed
    );
    expect(unClaimed._getResult().statusCode).toBe(400);
    expect(unClaimed._getResult().body).toMatchObject({ ok: false, code: 'CLAIM_REQUIRED' });

    // Claim
    const claimRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'MinerA' }
      },
      claimRes
    );
    expect(claimRes._getResult().statusCode).toBe(200);

    // Unplausibler Sprung -> 400
    const jumpRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { action: 'submitScore', playerId: validId, token: validToken, name: 'MinerA', depth: 4000, level: 10 }
      },
      jumpRes
    );
    expect(jumpRes._getResult().statusCode).toBe(400);

    // Plausibler Score -> 200
    const scoreRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { action: 'submitScore', playerId: validId, token: validToken, name: 'MinerA', depth: 180, level: 3 }
      },
      scoreRes
    );
    expect(scoreRes._getResult().statusCode).toBe(200);
    expect(scoreRes._getResult().body).toEqual({ ok: true, depth: 180, level: 3 });

    // Sofortiger zweiter Submit -> 429
    const tooFastRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.0.3' },
        body: { action: 'submitScore', playerId: validId, token: validToken, name: 'MinerA', depth: 200, level: 3 }
      },
      tooFastRes
    );
    expect(tooFastRes._getResult().statusCode).toBe(429);

    // GET Top-Scores
    const getRes = createMockRes();
    await handler({ method: 'GET', query: { limit: '10' } }, getRes);
    expect(getRes._getResult().statusCode).toBe(200);
    expect(getRes._getResult().body).toMatchObject({
      ok: true,
      configured: true,
      scores: [{ name: 'MinerA', depth: 180, level: 3 }]
    });
  });

  it('blockt per-IP Rate-Limit ab > 30 POST-Anfragen mit 429 und Retry-After', async () => {
    redis.counters.set('vein:lb:rl:203.0.113.5', 30);
    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'Spammer' }
      },
      res
    );
    const out = res._getResult();
    expect(out.statusCode).toBe(429);
    expect(out.headers['retry-after']).toBe('60');
  });

  it('rate-limitiert GET/checkName und repariert fehlende TTLs atomar', async () => {
    redis.counters.set('vein:lb:rl:get:198.51.100.7', 60);
    const limitedRes = createMockRes();
    await handler(
      { method: 'GET', headers: { 'x-forwarded-for': '198.51.100.7' }, query: { limit: '10' } },
      limitedRes
    );
    const limited = limitedRes._getResult();
    expect(limited.statusCode).toBe(429);
    expect(limited.headers['retry-after']).toBe('60');

    // Ein bereits vorhandener Zähler ohne TTL erhält beim nächsten Aufruf wieder ein TTL.
    redis.counters.set('vein:lb:rl:get:198.51.100.8', 5);
    const repairedRes = createMockRes();
    await handler(
      { method: 'GET', headers: { 'x-forwarded-for': '198.51.100.8' }, query: { checkName: 'NobodyHere' } },
      repairedRes
    );
    expect(repairedRes._getResult().statusCode).toBe(200);
    expect(redis.counters.get('vein:lb:rl:get:198.51.100.8')).toBe(6);
    expect(redis.ttls.get('vein:lb:rl:get:198.51.100.8')).toBe(60);
  });

  it('validiert/sanitisiert Header-IPs für Rate-Limit-Keys', async () => {
    const malformed = createMockRes();
    await handler(
      { method: 'GET', headers: { 'x-forwarded-for': 'not an ip; DROP TABLE' }, query: { limit: '10' } },
      malformed
    );
    expect(malformed._getResult().statusCode).toBe(200);
    expect(Array.from(redis.counters.keys())).toEqual(['vein:lb:rl:get:unknown']);

    const realIpRes = createMockRes();
    await handler(
      {
        method: 'GET',
        headers: { 'x-real-ip': '192.0.2.10', 'x-forwarded-for': 'garbage' },
        query: { limit: '10' }
      },
      realIpRes
    );
    expect(realIpRes._getResult().statusCode).toBe(200);
    expect(redis.counters.has('vein:lb:rl:get:192.0.2.10')).toBe(true);
    expect(Array.from(redis.counters.keys()).some((k) => k.includes('garbage'))).toBe(false);
  });

  it('behandelt nicht-numerische INCR-Ergebnisse als Fehler statt als 0', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const malformedEvalFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const args = JSON.parse(String(init?.body || '[]')) as unknown[];
      const cmd = String(args[0] || '').toUpperCase();
      if (cmd === 'EVAL') {
        return { ok: true, status: 200, json: async () => ({ result: ['not-a-number', 60] }) };
      }
      return { ok: true, status: 200, json: async () => ({ result: null }) };
    });
    vi.stubGlobal('fetch', malformedEvalFetch);

    const res = createMockRes();
    await handler(
      { method: 'GET', headers: { 'x-forwarded-for': '192.0.2.20' }, query: { limit: '10' } },
      res
    );
    const out = res._getResult();
    expect(out.statusCode).toBe(500);
    expect(out.body).toEqual({ ok: false, error: 'Interner Serverfehler.' });
    expect(errSpy).toHaveBeenCalled();
  });

  it('lehnt zu große Bodies schon anhand Content-Length ab (413, kein Redis-Zugriff)', async () => {
    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'content-length': '4096', 'x-forwarded-for': '10.0.0.4' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'TooBig' }
      },
      res
    );
    expect(res._getResult().statusCode).toBe(413);
    expect(redis.fetchMock).not.toHaveBeenCalled();
  });

  it('reserviert Namen atomar: parallele Claims für denselben Namen ergeben genau einen Gewinner', async () => {
    const [r1, r2] = await Promise.all([
      (async () => {
        const res = createMockRes();
        await handler(
          {
            method: 'POST',
            headers: { 'x-forwarded-for': '10.0.1.1' },
            body: { action: 'claimName', playerId: validId, token: validToken, name: 'RaceName' }
          },
          res
        );
        return res;
      })(),
      (async () => {
        const res = createMockRes();
        await handler(
          {
            method: 'POST',
            headers: { 'x-forwarded-for': '10.0.1.2' },
            body: { action: 'claimName', playerId: otherId, token: otherToken, name: 'racename' }
          },
          res
        );
        return res;
      })()
    ]);
    const statuses = [r1._getResult().statusCode, r2._getResult().statusCode].sort();
    expect(statuses).toEqual([200, 409]);
    expect(redis.hashes.get(NAMES_KEY)?.get('racename')).toMatch(/p_testplayer_000[12]/);
  });

  it('prüft Tokens bei bestehendem META-Eintrag (403) und aktualisiert Scores atomar', async () => {
    // Claim mit Token A
    const claimRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.2.1' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'OwnerName' }
      },
      claimRes
    );
    expect(claimRes._getResult().statusCode).toBe(200);

    // Anderes Token für dieselbe playerId -> 403
    const wrongTokenRes = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.2.1' },
        body: { action: 'claimName', playerId: validId, token: otherToken, name: 'HijackName' }
      },
      wrongTokenRes
    );
    expect(wrongTokenRes._getResult().statusCode).toBe(403);

    // META unverändert
    const stored = JSON.parse(redis.hashes.get(META_KEY)?.get(validId) || '{}');
    expect(stored.name).toBe('OwnerName');

    // Zwei parallele Submits: Cooldown verhindert Lost Updates
    redis.hashes.get(META_KEY)!.set(validId, JSON.stringify({
      ...stored,
      lastSubmitMs: Date.now() - 10_000
    }));
    const mkSubmit = (d: number) => async () => {
      const res = createMockRes();
      await handler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '10.0.2.1' },
          body: { action: 'submitScore', playerId: validId, token: validToken, name: 'OwnerName', depth: d, level: 5 }
        },
        res
      );
      return res._getResult().statusCode;
    };
    const results = await Promise.all([mkSubmit(220)(), mkSubmit(200)()]);
    expect(results.filter((s) => s === 200)).toHaveLength(1);
    expect(results.filter((s) => s === 429)).toHaveLength(1);
    const metaAfter = JSON.parse(redis.hashes.get(META_KEY)!.get(validId)!);
    expect(redis.zsets.get(ZSET_KEY)?.get(validId)).toBe(metaAfter.depth);
    expect(metaAfter.depth === 220 || metaAfter.depth === 200).toBe(true);
  });

  it('behandelt korruptes META-JSON fail-closed (503) und überschreibt nichts', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const metaHash = new Map<string, string>([[validId, '{broken-json']]);
    redis.hashes.set(META_KEY, metaHash);

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.3.1' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'Takeover' }
      },
      res
    );
    expect(res._getResult().statusCode).toBe(503);
    expect(metaHash.get(validId)).toBe('{broken-json');
    expect(redis.hashes.get(NAMES_KEY)?.has('takeover') || false).toBe(false);
    expect(errSpy).toHaveBeenCalled();
  });

  it('behandelt META ohne tokenHash fail-closed (403) statt Token-Prüfung zu überspringen', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const legacyMeta = JSON.stringify({ name: 'Legacy', depth: 50, level: 2, createdAt: Date.now() - 10000 });
    redis.hashes.set(META_KEY, new Map([[validId, legacyMeta]]));

    const res = createMockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '10.0.3.2' },
        body: { action: 'claimName', playerId: validId, token: validToken, name: 'Legacy' }
      },
      res
    );
    expect(res._getResult().statusCode).toBe(403);
    expect(redis.hashes.get(META_KEY)?.get(validId)).toBe(legacyMeta);
    expect(errSpy).toHaveBeenCalled();
  });

  it('GET liefert bei korruptem META einen sicheren Fallback mit ZSET-Tiefe und loggt den Fehler', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    redis.zsets.set(ZSET_KEY, new Map([[validId, 321]]));
    redis.hashes.set(META_KEY, new Map([[validId, 'not-json']]));

    const res = createMockRes();
    await handler({ method: 'GET', query: { limit: '10' } }, res);
    const out = res._getResult();
    expect(out.statusCode).toBe(200);
    expect(out.body).toMatchObject({
      ok: true,
      scores: [{ name: 'Fahrer', depth: 321, level: 1 }]
    });
    expect(errSpy).toHaveBeenCalled();
  });

  it('leakt keine internen Fehlermeldungen bei 500', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('SECRET_UPSTASH_CREDS_LEAK')));

    const res = createMockRes();
    await handler({ method: 'GET', query: { limit: '10' } }, res);
    const out = res._getResult();
    expect(out.statusCode).toBe(500);
    expect(out.body).toEqual({ ok: false, error: 'Interner Serverfehler.' });
    expect(JSON.stringify(out.body)).not.toContain('SECRET_UPSTASH_CREDS_LEAK');
    expect(errSpy).toHaveBeenCalled();
  });
});
