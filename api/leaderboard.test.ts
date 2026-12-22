import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ALLOWED_ORIGINS,
  applyCors,
  validateName,
  validatePlayerCredentials,
  validateScorePayload
} from './leaderboardValidation.js';
import handler from './leaderboard.js';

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

  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const args = JSON.parse(String(init?.body || '[]')) as unknown[];
    const cmd = String(args[0] || '').toUpperCase();
    let result: unknown = null;

    if (cmd === 'HGET') {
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

    return {
      ok: true,
      status: 200,
      json: async () => ({ result })
    };
  });

  return { fetchMock, hashes, zsets, counters };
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

  it('validatePlayerCredentials prüft ID-Format und Token-Länge', () => {
    expect(validatePlayerCredentials('short', '1234567890123456').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'short').ok).toBe(false);
    expect(validatePlayerCredentials('player_12345', 'a'.repeat(24)).ok).toBe(true);
  });

  it('validateScorePayload erzwingt claim, Rate-Limit und Tiefen-Plausibilität', () => {
    const now = 1_000_000;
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

  it('blockt per-IP Rate-Limit ab > 30 POST-Anfragen mit 429', async () => {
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
    expect(res._getResult().statusCode).toBe(429);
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
