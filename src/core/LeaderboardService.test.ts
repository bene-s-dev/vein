import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import {
  dedupeLeaderboardScores,
  getLeaderboardApiUrl,
  getLeaderboardSubmissionState,
  isLeaderboardOptIn,
  LeaderboardService,
  resetLeaderboardBackoff,
  retryPendingSubmission,
  setLeaderboardOptIn
} from './LeaderboardService.js';

function jsonResponse(body: unknown, status = 200, contentType = 'application/json') {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(contentType ? { 'content-type': contentType } : {}),
    json: async () => body
  };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    get length() {
      return map.size;
    },
    _map: map
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    resetLeaderboardBackoff();
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    setLeaderboardOptIn(true);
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

  it('versieht Fetch-Aufrufe mit Timeout/Abort', async () => {
    let capturedSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const pending = LeaderboardService.fetchTopScores(10);
    expect(capturedSignal).toBeDefined();
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await pending).toBeNull();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('lässt ältere, verspätete Poll-Antworten neuere Daten nicht überschreiben', async () => {
    const first = deferred<ReturnType<typeof jsonResponse>>();
    const second = deferred<ReturnType<typeof jsonResponse>>();
    const fetchMock = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    vi.stubGlobal('fetch', fetchMock);

    const p1 = LeaderboardService.fetchTopScores(10);
    const p2 = LeaderboardService.fetchTopScores(10);
    await Promise.resolve();

    second.resolve(jsonResponse({ ok: true, scores: [{ name: 'Newer', depth: 500, level: 8 }] }));
    expect(await p2).toEqual([{ name: 'Newer', depth: 500, level: 8 }]);

    first.resolve(jsonResponse({ ok: true, scores: [{ name: 'Stale', depth: 100, level: 2 }] }));
    const staleResult = await p1;
    expect(staleResult).toEqual([{ name: 'Newer', depth: 500, level: 8 }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('behält bei einem späteren Fehler die zuletzt erfolgreichen Scores', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: true, scores: [{ name: 'Alice', depth: 120, level: 3 }] }))
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.fetchTopScores(10)).toEqual([{ name: 'Alice', depth: 120, level: 3 }]);
    expect(await LeaderboardService.fetchTopScores(10)).toEqual([{ name: 'Alice', depth: 120, level: 3 }]);
  });

  it('claimName weist HTTP 400, 403, 409 und 429 als echte Fehler ab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Ungültiger Name.' }, 400)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: false,
      verified: false,
      status: 'error',
      error: 'Ungültiger Name.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Nicht autorisiert.' }, 403)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: false,
      verified: false,
      status: 'error',
      error: 'Nicht autorisiert.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, taken: true, error: 'Vergeben.' }, 409)));
    expect(await LeaderboardService.claimName('MinerOne')).toEqual({
      ok: false,
      taken: true,
      verified: false,
      status: 'taken',
      error: 'Vergeben.'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Rate limit erreicht.' }, 429)));
    expect(await LeaderboardService.claimName('MinerTwo')).toEqual({
      ok: false,
      taken: false,
      verified: false,
      status: 'error',
      error: 'Rate limit erreicht.'
    });
  });

  it('claimName verlangt json.ok === true bei HTTP 200 und markiert nur bestätigte Claims als verified', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false, error: 'Abgelehnt' }, 200)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({
      ok: false,
      taken: false,
      verified: false,
      status: 'error',
      error: 'Abgelehnt'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: true, available: true }, 200)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({
      ok: true,
      verified: true,
      status: 'confirmed'
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: false }, 503)));
    expect(await LeaderboardService.claimName('MinerOk')).toEqual({
      ok: true,
      offline: true,
      verified: false,
      status: 'offline',
      error: 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.'
    });
  });

  it('claimName unterscheidet Timeout/unklaren Status von bestätigtem Erfolg und aktiviert Backoff', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const err = new Error('timeout');
        err.name = 'AbortError';
        reject(err);
      });
    }));
    vi.stubGlobal('fetch', fetchMock);

    const pending = LeaderboardService.claimName('TimeoutMiner');
    await vi.advanceTimersByTimeAsync(8_000);
    const result = await pending;
    expect(result).toEqual({
      ok: true,
      offline: true,
      verified: false,
      status: 'unknown',
      error: 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.'
    });

    // Backoff ist aktiv: bei einem weiteren Poll erfolgt kein neuer Fetch.
    await LeaderboardService.fetchTopScores(10);
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
  });

  it('persistiert fehlgeschlagene Submissions und wiederholt sie automatisch bis zum Erfolg', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    const first = await LeaderboardService.submitScore('PersistMiner', 350, 4);
    expect(first).toBe(false);
    const pendingRaw = storage.getItem('vein_lb_pending_submission');
    expect(pendingRaw).toBeTruthy();
    expect(JSON.parse(pendingRaw!)).toEqual({ name: 'PersistMiner', depth: 350, level: 4 });

    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, depth: 350, level: 4 }, 200));
    await vi.advanceTimersByTimeAsync(61_000);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retriedBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(retriedBody).toMatchObject({ action: 'submitScore', name: 'PersistMiner', depth: 350, level: 4 });
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(storage.getItem('vein_last_submitted_depth')).toBe('350');
  });

  it('hält die tiefste ausstehende Submission und versendet sie nach Erholung', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('RetryMiner', 200, 3)).toBe(false);
    // Ein zweiter Aufruf während des Backoffs führt einen tieferen ausstehenden Eintrag weiterhin zusammen.
    expect(await LeaderboardService.submitScore('RetryMiner', 420, 5)).toBe(false);
    expect(JSON.parse(storage.getItem('vein_lb_pending_submission')!)).toEqual({
      name: 'RetryMiner',
      depth: 420,
      level: 5
    });

    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, depth: 420, level: 5 }, 200));
    await vi.advanceTimersByTimeAsync(61_000);
    const lastBody = JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1].body);
    expect(lastBody).toMatchObject({ depth: 420, level: 5 });
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
  });

  it('entfernt permanente Ablehnungen, zeigt den Fehlerstatus und wiederholt sie nicht automatisch', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({ ok: false, error: 'Dieser Name ist bereits vergeben.' }, 409)
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('TakenMiner', 150, 2)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(storage.getItem('vein_lb_pending_owner')).toBeNull();
    expect(getLeaderboardSubmissionState()).toMatchObject({
      pending: null,
      rejected: {
        name: 'TakenMiner',
        depth: 150,
        level: 2,
        error: 'Dieser Name ist bereits vergeben.'
      }
    });

    // Kein Timer-, Visibility- oder Online-Retry mehr.
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await retryPendingSubmission()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Auch fetchTopScores darf die abgelehnte Submission nicht erneut senden.
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, scores: [] }, 200));
    await LeaderboardService.fetchTopScores(10);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.filter((call) => call[1]?.method === 'POST')).toHaveLength(1);
  });

  it('mischt ausstehende Submissions nicht über verschiedene Namen, sondern ersetzt sie', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('OldMiner', 500, 8)).toBe(false);
    expect(JSON.parse(storage.getItem('vein_lb_pending_submission')!)).toEqual({
      name: 'OldMiner',
      depth: 500,
      level: 8
    });

    // Neuer Name während des Backoffs: alte 500m/8 dürfen nicht übernommen werden.
    expect(await LeaderboardService.submitScore('NewMiner', 120, 2)).toBe(false);
    expect(JSON.parse(storage.getItem('vein_lb_pending_submission')!)).toEqual({
      name: 'NewMiner',
      depth: 120,
      level: 2
    });

    // Gleicher Name: tiefere Werte werden weiterhin gemerged.
    expect(await LeaderboardService.submitScore('NewMiner', 180, 3)).toBe(false);
    expect(JSON.parse(storage.getItem('vein_lb_pending_submission')!)).toEqual({
      name: 'NewMiner',
      depth: 180,
      level: 3
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('übernimmt nach einer permanenten Ablehnung keine alten Werte in eine neue Submission', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: 'Name vergeben.' }, 409))
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 90, level: 2 }, 200));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('TakenMiner', 500, 8)).toBe(false);
    expect(await LeaderboardService.submitScore('FreshMiner', 90, 2)).toBe(true);

    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body).toMatchObject({ name: 'FreshMiner', depth: 90, level: 2 });
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(getLeaderboardSubmissionState()).toEqual({ pending: null, rejected: null });
  });

  it('sendet eine noch aktuelle permanente Ablehnung nicht erneut, außer bei neuem Rekord, Namenswechsel oder force', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({ ok: false, error: 'Dieser Name ist bereits vergeben.' }, 409)
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('TakenMiner', 150, 2)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const rejectedBefore = getLeaderboardSubmissionState().rejected;
    expect(rejectedBefore).toMatchObject({ name: 'TakenMiner', depth: 150, level: 2 });

    // Gleiche abgelehnte Nutzlast (z. B. nächster Autosave) wird nicht erneut eingereiht.
    expect(await LeaderboardService.submitScore('TakenMiner', 150, 2)).toBe(false);
    expect(await LeaderboardService.submitScore('TakenMiner', 120, 2)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(getLeaderboardSubmissionState().rejected).toEqual(rejectedBefore);

    // Ein neuer Rekord mit anderem Namen startet frisch und räumt die Ablehnung weg.
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, depth: 160, level: 3 }, 200));
    expect(await LeaderboardService.submitScore('FreshMiner', 160, 3)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getLeaderboardSubmissionState()).toEqual({ pending: null, rejected: null });

    // Explizite Aktion (force) darf dieselbe Nutzlast absichtlich erneut versuchen.
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: 'Nicht autorisiert.' }, 403))
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 200, level: 3 }, 200));
    expect(await LeaderboardService.submitScore('ForceMiner', 200, 3)).toBe(false);
    expect(await LeaderboardService.submitScore('ForceMiner', 200, 3)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(await LeaderboardService.submitScore('ForceMiner', 200, 3, { force: true })).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('mischt ausstehende Submissions nicht über geänderte Credentials', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('SameMiner', 500, 8)).toBe(false);
    expect(storage.getItem('vein_lb_pending_submission')).toContain('SameMiner');

    // Credential-Wechsel bei identischem Spielernamen simulieren.
    resetLeaderboardBackoff();
    storage.setItem('vein_lb_player_id', 'p_AAAAAAAAAAAAAAAAAA');
    storage.setItem('vein_lb_player_token', 'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB');
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, depth: 140, level: 3 }, 200));

    expect(await LeaderboardService.submitScore('SameMiner', 140, 3)).toBe(true);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body).toMatchObject({ name: 'SameMiner', depth: 140, level: 3 });
    expect(body.playerId).toBe('p_AAAAAAAAAAAAAAAAAA');
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
  });

  it('behält transiente Serverfehler in der Warteschlange und wiederholt sie nach Backoff', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: 'Leaderboard nicht erreichbar.' }, 503))
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 260, level: 4 }, 200));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('QueueMiner', 260, 4)).toBe(false);
    expect(JSON.parse(storage.getItem('vein_lb_pending_submission')!)).toEqual({
      name: 'QueueMiner',
      depth: 260,
      level: 4
    });

    await vi.advanceTimersByTimeAsync(61_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retriedBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(retriedBody).toMatchObject({ action: 'submitScore', name: 'QueueMiner', depth: 260, level: 4 });
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(storage.getItem('vein_last_submitted_depth')).toBe('260');
  });

  it('verwendet bei blockiertem Storage sessionstabile Credentials', async () => {
    const brokenStorage = {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
      removeItem() { throw new Error('blocked'); }
    };
    vi.stubGlobal('localStorage', brokenStorage);

    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: true, available: true, name: 'NoStorage' }, 200))
      .mockResolvedValueOnce(jsonResponse({ ok: true, available: true, name: 'NoStorageTwo' }, 200));
    vi.stubGlobal('fetch', fetchMock);

    await LeaderboardService.claimName('NoStorage');
    await LeaderboardService.claimName('NoStorageTwo');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body1 = JSON.parse(fetchMock.mock.calls[0][1].body);
    const body2 = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body1.playerId).toBe(body2.playerId);
    expect(body1.token).toBe(body2.token);
  });
});


describe('LeaderboardService – Opt-in (standardmäßig deaktiviert)', () => {
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    resetLeaderboardBackoff();
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetLeaderboardBackoff();
  });

  it('sendet ohne Opt-in keinerlei Anfragen und legt keine Submission-Marker an', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(isLeaderboardOptIn()).toBe(false);
    expect(storage.getItem('vein_lb_opt_in')).toBeNull();

    expect(await LeaderboardService.fetchTopScores(10)).toBeNull();
    expect(await LeaderboardService.claimName('OptOutMiner')).toEqual({
      ok: false,
      taken: false,
      verified: false,
      status: 'disabled',
      error: 'Bestenliste ist nicht aktiviert.'
    });
    expect(await LeaderboardService.submitScore('OptOutMiner', 200, 3)).toBe(false);
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();
    expect(storage.getItem('vein_last_submitted_depth')).toBeNull();

    // Auch ein bereits gespeicherter ausstehender Eintrag wird ohne Opt-in nicht gesendet.
    storage.setItem('vein_lb_pending_submission', JSON.stringify({ name: 'OptOutMiner', depth: 200, level: 3 }));
    expect(await retryPendingSubmission()).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(storage.getItem('vein_last_submitted_depth')).toBeNull();
  });

  it('setzt und liest das Opt-in sofort und persistiert es unter vein_lb_opt_in', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ ok: true, scores: [{ name: 'Alice', depth: 50, level: 2 }] })
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(isLeaderboardOptIn()).toBe(false);

    setLeaderboardOptIn(true);
    expect(isLeaderboardOptIn()).toBe(true);
    expect(storage.getItem('vein_lb_opt_in')).toBe('true');
    expect(await LeaderboardService.fetchTopScores(10)).toEqual([{ name: 'Alice', depth: 50, level: 2 }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    setLeaderboardOptIn(false);
    expect(isLeaderboardOptIn()).toBe(false);
    expect(storage.getItem('vein_lb_opt_in')).toBe('false');
    expect(await LeaderboardService.fetchTopScores(10)).toBeNull();
    expect(await LeaderboardService.claimName('AfterDisable')).toMatchObject({ ok: false, status: 'disabled' });
    expect(await LeaderboardService.submitScore('AfterDisable', 120, 2)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Erneutes Aktivieren wirkt wieder sofort.
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, scores: [] }));
    setLeaderboardOptIn(true);
    expect(await LeaderboardService.fetchTopScores(10)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stoppt geplante Retries beim Deaktivieren und sendet ausstehende Daten nicht später', async () => {
    setLeaderboardOptIn(true);
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);

    expect(await LeaderboardService.submitScore('PendingMiner', 300, 4)).toBe(false);
    expect(storage.getItem('vein_lb_pending_submission')).toBeTruthy();

    setLeaderboardOptIn(false);
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();

    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Ein erneutes Opt-in lässt die alten verworfenen Daten nicht wieder aufleben.
    setLeaderboardOptIn(true);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('führt claimName nach Opt-in wieder mit dem bestehenden Antwortformat aus', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, available: true }, 200));
    vi.stubGlobal('fetch', fetchMock);
    setLeaderboardOptIn(true);
    expect(await LeaderboardService.claimName('OptInMiner')).toEqual({
      ok: true,
      verified: true,
      status: 'confirmed'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('MiningScene – Autosave-Schleife nach permanenter Leaderboard-Ablehnung', () => {
  let MiningScene: any;
  let storage: ReturnType<typeof createMemoryStorage>;

  beforeAll(async () => {
    vi.doMock('phaser', () => ({ default: { Scene: class Scene {} } }));
    vi.doMock('../core/GridSystem.js', () => ({ GridSystem: class {}, TILE_SIZE: 32, TILE_TYPES: {} }));
    vi.doMock('../core/Player.js', () => ({ Player: class {} }));
    vi.doMock('../core/InputHandler.js', () => ({ InputHandler: class {} }));
    vi.doMock('../core/BaseSystem.js', () => ({ BaseSystem: class {} }));
    vi.doMock('../core/MissionSystem.js', () => ({ MissionSystem: class {} }));
    vi.doMock('../ui/HUD.js', () => ({ HUD: class {} }));
    vi.doMock('../core/SaveSystem.js', () => ({ SaveSystem: {} }));
    vi.doMock('../core/SoundEffects.js', () => ({ soundFx: {} }));
    vi.doMock('../ui/InteractiveTutorial.js', () => ({ InteractiveTutorial: class {} }));
    vi.doMock('../ui/EmergencyRescueModal.js', () => ({ EmergencyRescueModal: class {} }));
    vi.doMock('../scenes/SurfaceRenderer.js', () => ({ SurfaceRenderer: class {} }));
    vi.doMock('../scenes/MiningCutscenes.js', () => ({ MiningCutscenes: class {} }));
    ({ MiningScene } = await import('../scenes/MiningScene.js'));
  });

  afterAll(() => {
    for (const id of [
      'phaser',
      '../core/GridSystem.js',
      '../core/Player.js',
      '../core/InputHandler.js',
      '../core/BaseSystem.js',
      '../core/MissionSystem.js',
      '../ui/HUD.js',
      '../core/SaveSystem.js',
      '../core/SoundEffects.js',
      '../ui/InteractiveTutorial.js',
      '../ui/EmergencyRescueModal.js',
      '../scenes/SurfaceRenderer.js',
      '../scenes/MiningCutscenes.js'
    ]) {
      vi.doUnmock(id);
    }
  });

  beforeEach(() => {
    resetLeaderboardBackoff();
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    setLeaderboardOptIn(true);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetLeaderboardBackoff();
  });

  async function flushAsync(): Promise<void> {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  }

  function createScene(name = 'TakenMiner', depth = 150) {
    const scene = Object.create(MiningScene.prototype) as any;
    scene.player = { highestDepthReached: depth, name, level: 2, isDevCheatSave: false };
    scene.inStartScreen = false;
    scene._leaderboardSubmitInFlight = false;
    scene._lastSubmittedLeaderboardDepth = 0;
    scene._isShutdown = false;
    scene._lastSurfacedLeaderboardRejectionKey = '';
    scene.hud = { showToast: vi.fn() };
    scene.events = { emit: vi.fn() };
    return scene;
  }

  it.each([400, 403, 409])('sendet nach HTTP %i bei wiederholten Autosaves nur einmal und zeigt die Ablehnung einmal', async (status) => {
    const expectedError = status === 400
      ? 'Score abgelehnt.'
      : status === 403
        ? 'Nicht autorisiert.'
        : 'Dieser Name ist bereits vergeben.';
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ ok: false, error: 'Score abgelehnt.' }, status)
    );
    vi.stubGlobal('fetch', fetchMock);
    const scene = createScene();

    scene.checkAndSubmitLeaderboard();
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(scene.hud.showToast).toHaveBeenCalledTimes(1);
    expect(scene.hud.showToast.mock.calls[0][0]).toContain(expectedError);
    expect(getLeaderboardSubmissionState().rejected).toMatchObject({
      name: 'TakenMiner',
      depth: 150,
      level: 2
    });
    expect(storage.getItem('vein_lb_pending_submission')).toBeNull();

    // Mehrere weitere Autosaves dürfen weder erneut POSTen noch erneut tosten.
    for (let i = 0; i < 3; i++) {
      scene.checkAndSubmitLeaderboard();
      await flushAsync();
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(scene.hud.showToast).toHaveBeenCalledTimes(1);
    expect(getLeaderboardSubmissionState().rejected).toBeTruthy();
  });

  it('startet nach einem neuen Tiefenrekord frisch und räumt die Ablehnung weg', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: 'Nicht autorisiert.' }, 403))
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 220, level: 4 }, 200));
    vi.stubGlobal('fetch', fetchMock);
    const scene = createScene('TakenMiner', 150);

    scene.checkAndSubmitLeaderboard();
    await flushAsync();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    scene.player.highestDepthReached = 220;
    scene.player.level = 4;
    scene.checkAndSubmitLeaderboard();
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody).toMatchObject({ action: 'submitScore', name: 'TakenMiner', depth: 220, level: 4 });
    expect(getLeaderboardSubmissionState()).toEqual({ pending: null, rejected: null });
    expect(storage.getItem('vein_last_submitted_depth')).toBe('220');
    expect(scene.hud.showToast).toHaveBeenCalledTimes(1);
  });

  it('startet nach einem Namenswechsel bei gleicher Tiefe frisch', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ ok: false, error: 'Dieser Name ist bereits vergeben.' }, 409))
      .mockResolvedValueOnce(jsonResponse({ ok: true, depth: 150, level: 2 }, 200));
    vi.stubGlobal('fetch', fetchMock);
    const scene = createScene('TakenMiner', 150);

    scene.checkAndSubmitLeaderboard();
    await flushAsync();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    scene.player.name = 'FreshMiner';
    scene.checkAndSubmitLeaderboard();
    await flushAsync();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody).toMatchObject({ action: 'submitScore', name: 'FreshMiner', depth: 150, level: 2 });
    expect(getLeaderboardSubmissionState()).toEqual({ pending: null, rejected: null });
  });
});
