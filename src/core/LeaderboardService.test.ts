import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  dedupeLeaderboardScores,
  getLeaderboardApiUrl,
  LeaderboardService,
  resetLeaderboardBackoff
} from './LeaderboardService.js';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(contentType ? { 'content-type': contentType } : {}),
    json: async () => body
  };
}

describe('LeaderboardService – dedupeLeaderboardScores', () => {
  it('entfernt doppelte Spielernamen (auch bei Groß-/Kleinschreibung & Leerzeichen) und behält den höchsten Rekord', () => {
    const raw = [
      { name: 'Benedikt', depth: 320, level: 6 },
      { name: '  benedikt ', depth: 890, level: 10 },
      { name: 'BENEDIKT', depth: 450, level: 8 },
      { name: 'Elena', depth: 600, level: 9 },
      { name: 'Elena', depth: 600, level: 11 }
    ];
    const result = dedupeLeaderboardScores(raw, 10);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ name: 'benedikt', depth: 890, level: 10 });
    expect(result[1]).toMatchObject({ name: 'Elena', depth: 600, level: 11 });
  });

  it('sortiert absteigend nach Tiefe und begrenzt auf limit', () => {
    const raw = [
      { name: 'A', depth: 100, level: 2 },
      { name: 'B', depth: 500, level: 5 },
      { name: 'C', depth: 300, level: 4 }
    ];
    const result = dedupeLeaderboardScores(raw, 2);
    expect(result.map(r => r.name)).toEqual(['B', 'C']);
  });

  it('bereinigt feindliche Spielernamen und clampt Tiefe/Level', () => {
    const raw = [
      { name: '<script>"Bad\u200BUser"\u0007</script>', depth: 99999, level: 99 },
      { name: 'Low', depth: -50, level: 0 },
      { name: '   <>"\u200B\uFEFF   ', depth: 999, level: 99 }
    ];
    const result = dedupeLeaderboardScores(raw, 10);
    expect(result).toHaveLength(2);
    expect(result[0].name).not.toMatch(/[<>"]/);
    expect(result[0].name).not.toMatch(/[\u0000-\u001F\u200B\uFEFF]/);
    expect(result[0].name.length).toBeLessThanOrEqual(20);
    expect(result[0].depth).toBe(5000);
    expect(result[0].level).toBe(25);
    expect(result[1]).toMatchObject({ name: 'Low', depth: 0, level: 1 });
  });
});

describe('LeaderboardService – getLeaderboardApiUrl', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('gibt im normalen Web-Kontext /api/leaderboard zurück', () => {
    vi.stubGlobal('window', {
      location: { origin: 'https://vein.benedrive.de', protocol: 'https:' }
    });
    expect(getLeaderboardApiUrl()).toBe('/api/leaderboard');
  });

  it('gibt in Capacitor Native WebView (isNativePlatform) die Produktions-URL zurück', () => {
    vi.stubGlobal('window', {
      Capacitor: { isNativePlatform: () => true },
      location: { origin: 'https://localhost', protocol: 'https:' }
    });
    expect(getLeaderboardApiUrl()).toBe('https://vein.benedrive.de/api/leaderboard');
  });

  it('gibt bei https://localhost oder capacitor: Origin die Produktions-URL zurück', () => {
    vi.stubGlobal('window', {
      location: { origin: 'https://localhost', protocol: 'https:' }
    });
    expect(getLeaderboardApiUrl()).toBe('https://vein.benedrive.de/api/leaderboard');

    vi.stubGlobal('window', {
      location: { origin: 'capacitor://localhost', protocol: 'capacitor:' }
    });
    expect(getLeaderboardApiUrl()).toBe('https://vein.benedrive.de/api/leaderboard');
  });

  it('nutzt VITE_LEADERBOARD_API_URL Override ohne abschließenden Slash', () => {
    vi.stubEnv('VITE_LEADERBOARD_API_URL', 'https://custom.example.com/api/leaderboard///');
    expect(getLeaderboardApiUrl()).toBe('https://custom.example.com/api/leaderboard');
  });
});

describe('LeaderboardService – fetchTopScores, backoff, claimName & submitScore', () => {
  beforeEach(() => {
    resetLeaderboardBackoff();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetLeaderboardBackoff();
  });

  it('fetchTopScores gibt [] zurück wenn der Server eine leere Liste liefert', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: true, scores: [] })));
    const scores = await LeaderboardService.fetchTopScores(10);
    expect(scores).toEqual([]);
  });

  it('fetchTopScores gibt null bei Netzwerkfehler zurück und aktiviert zeitlich begrenztes Backoff', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    const first = await LeaderboardService.fetchTopScores(10);
    expect(first).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Während Backoff (60s) kein neuer Fetch
    vi.advanceTimersByTime(30_000);
    const second = await LeaderboardService.fetchTopScores(10);
    expect(second).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Nach Ablauf des Backoffs wird wieder versucht
    vi.advanceTimersByTime(31_000);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, scores: [{ name: 'Alice', depth: 120, level: 3 }] }));
    const third = await LeaderboardService.fetchTopScores(10);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(third).toEqual([{ name: 'Alice', depth: 120, level: 3 }]);
  });

  it('claimName weist HTTP 400, 403, 409 und 429 als echte Fehler ab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Ungültiger Name.' }, 400)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: false,
      error: 'Ungültiger Name.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Nicht autorisiert.' }, 403)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: false,
      error: 'Nicht autorisiert.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, taken: true, error: 'Vergeben.' }, 409)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: true,
      error: 'Vergeben.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Rate limit erreicht.' }, 429)));
    expect(await LeaderboardService.claimName('MinerTwo')).toEqual({
      ok: false,
      taken: false,
      error: 'Rate limit erreicht.'
    });
  });

  it('claimName verlangt json.ok === true bei HTTP 200 und liefert offline: true nur bei 503/Netzwerkfehler', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Abgelehnt' }, 200)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({
      ok: false,
      taken: false,
      error: 'Abgelehnt'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: true, available: true }, 200)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({ ok: true });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false }, 503)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({ ok: true, offline: true });
  });

  it('submitScore führt bei 400 CLAIM_REQUIRED automatisch einmalig claimName aus und wiederholt submitScore', async () => {
    const fetchMock = vi
      .fn()
      // 1. submitScore -> 400 CLAIM_REQUIRED
      .mockResolvedValueOnce(jsonResponse({ ok: false, code: 'CLAIM_REQUIRED', error: 'Erst registrieren.' }, 400))
      // 2. claimName -> 200 ok
      .mockResolvedValueOnce(jsonResponse({ ok: true, available: true, name: 'LegacyMiner' }, 200))
      // 3. retry submitScore -> 200 ok
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 200, level: 4 }, 200));

    vi.stubGlobal('fetch', fetchMock);

    const ok = await LeaderboardService.submitScore('LegacyMiner', 200, 4);
    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const body1 = JSON.parse(fetchMock.mock.calls[0][1].body);
    const body2 = JSON.parse(fetchMock.mock.calls[1][1].body);
    const body3 = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(body1.action).toBe('submitScore');
    expect(body2.action).toBe('claimName');
    expect(body3.action).toBe('submitScore');
  });
});
