import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

vi.mock('./IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn()
}));
vi.mock('./MenuShell.js', () => ({
  showInGameConfirm: vi.fn()
}));
vi.mock('../main.js', () => ({
  enableFullscreenLandscape: vi.fn()
}));
vi.mock('../core/SoundEffects.js', () => ({
  soundFx: {
    playClick: vi.fn(),
    playError: vi.fn(),
    toggleSoundMute: vi.fn(() => false),
    toggleMusicMute: vi.fn(() => false),
    soundMuted: false,
    musicMuted: false
  }
}));
vi.mock('../core/SaveSystem.js', () => ({
  SaveSystem: {
    listSlots: vi.fn(),
    getActiveSlotId: vi.fn(() => 1),
    setActiveSlotId: vi.fn(),
    loadSlot: vi.fn(),
    deleteSlot: vi.fn()
  }
}));
const leaderboardMockState = vi.hoisted(() => ({ optIn: false }));

vi.mock('../core/LeaderboardService.js', () => ({
  LeaderboardService: {
    fetchTopScores: vi.fn(async () => []),
    claimName: vi.fn(async () => ({ ok: true })),
    isOptedIn: vi.fn(() => leaderboardMockState.optIn),
    setOptedIn: vi.fn((enabled: boolean) => { leaderboardMockState.optIn = !!enabled; })
  },
  isLeaderboardOptIn: vi.fn(() => leaderboardMockState.optIn),
  setLeaderboardOptIn: vi.fn((enabled: boolean) => { leaderboardMockState.optIn = !!enabled; })
}));

import { StartScreen } from './StartScreen.js';
import { SaveSystem } from '../core/SaveSystem.js';
import {
  LeaderboardService,
  isLeaderboardOptIn,
  setLeaderboardOptIn
} from '../core/LeaderboardService.js';

describe('StartScreen – Rendern von Slot-Metadaten', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('escaped und wandelt Slot-Metadaten aus rohem localStorage/importierten Spielständen um', () => {
    const xss = '<img src=x onerror=alert(1)>';
    (SaveSystem.listSlots as any).mockReturnValue([
      {
        slotId: 1,
        label: 'Slot 1',
        exists: true,
        isCurrent: true,
        highestDepth: xss,
        level: xss,
        cash: xss,
        dateFormatted: xss,
        timestamp: 1
      },
      { slotId: 2, label: 'Slot 2', exists: false }
    ]);

    const listEl = { innerHTML: '', querySelectorAll: () => [] };
    const modalEl = { style: { display: 'none' } };
    const origDocument = (globalThis as any).document;
    const origLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    (globalThis as any).document = {
      getElementById: (id: string) => {
        if (id === 'start-slots-list') return listEl;
        if (id === 'start-slots-modal') return modalEl;
        return null;
      },
      body: { classList: { add: () => {}, remove: () => {} } }
    };

    try {
      const screen = new StartScreen({});
      screen.openSlotsModal();
      expect(listEl.innerHTML).not.toContain('<img');
      expect(listEl.innerHTML).not.toMatch(/<img/i);
      expect(listEl.innerHTML).toContain('Lv.1');
      expect(listEl.innerHTML).toContain('0m');
      expect(listEl.innerHTML).toContain('€0');
    } finally {
      (globalThis as any).document = origDocument;
      (globalThis as any).localStorage = origLocalStorage;
    }
  });
});


describe('StartScreen – Escaping der Fortsetzen-Vorschau', () => {
  afterEach(() => {
    vi.mocked(SaveSystem.listSlots).mockReset();
    vi.restoreAllMocks();
  });

  it('escaped und wandelt jedes Feld der Fortsetzen-Vorschau in render() um', async () => {
    const xss = '<img src=x onerror=alert(1)>';
    (SaveSystem.listSlots as any).mockReturnValue([
      {
        slotId: xss,
        label: xss,
        exists: true,
        isCurrent: true,
        highestDepth: xss,
        level: xss,
        cash: xss,
        dateFormatted: xss,
        timestamp: 1
      }
    ]);

    const origDocument = (globalThis as any).document;
    const origLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).localStorage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };
    (globalThis as any).document = {
      getElementById: () => null,
      body: { classList: { add: () => {}, remove: () => {} } }
    };

    try {
      const screen = Object.create(StartScreen.prototype) as any;
      screen.scene = {};
      screen.container = { innerHTML: '' };
      screen.isShowing = true;
      screen.refreshInterval = null;
      screen._timeouts = new Set();
      screen.playerName = '';
      screen.bindEvents = vi.fn();
      screen.loadLeaderboard = vi.fn(async () => {});
      screen.startAutoRefresh = vi.fn();

      await screen.render();

      const html = screen.container.innerHTML as string;
      expect(html).not.toMatch(/<img/i);
      expect(html).not.toContain('onerror');
      expect(html).toContain('Slot 1 · 0 m · Lv. 1');
    } finally {
      if (origDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = origDocument;
      if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
      else (globalThis as any).localStorage = origLocalStorage;
    }
  });
});

describe('StartScreen – Namensprüfung (claimName)', () => {
  const origDocument = (globalThis as any).document;
  const origLocalStorage = (globalThis as any).localStorage;

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  function setupConfirm(claimResult: { type: 'resolve'; value: any } | { type: 'reject'; error: Error }) {
    const input = { value: 'TestPilot', style: {} as Record<string, string>, focus: vi.fn(), select: vi.fn() };
    const errEl = { textContent: '', style: { display: 'none' } as Record<string, string> };
    const modal = { style: { display: 'flex' } as Record<string, string> };
    const confirmBtn: any = { disabled: false, textContent: 'Dienst antreten', onclick: null };
    const skipBtn: any = { disabled: false, textContent: 'Ohne Bestenliste spielen', onclick: null };
    const map: Record<string, any> = {
      'modal-player-name': input,
      'modal-player-name-error': errEl,
      'start-name-modal': modal,
      'btn-confirm-name': confirmBtn,
      'btn-skip-leaderboard': skipBtn
    };
    (globalThis as any).document = {
      getElementById: (id: string) => map[id] || null,
      createElement: () => ({ style: {}, textContent: '', setAttribute: vi.fn(), remove: vi.fn() }),
      body: { appendChild: vi.fn() }
    };
    (globalThis as any).localStorage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };

    const screen = Object.create(StartScreen.prototype) as any;
    screen.scene = {};
    screen.playerName = '';
    screen.isShowing = true;
    screen.refreshInterval = null;
    screen._pendingContinue = false;
    screen._targetSlotId = null;
    screen.startSession = vi.fn();
    screen.showStartNotice = vi.fn();
    screen.bindEvents();

    vi.mocked(LeaderboardService.claimName).mockReset();
    if (claimResult.type === 'resolve') {
      vi.mocked(LeaderboardService.claimName).mockResolvedValueOnce(claimResult.value);
    } else {
      vi.mocked(LeaderboardService.claimName).mockRejectedValueOnce(claimResult.error);
    }
    return { screen, input, errEl, modal, confirmBtn, skipBtn };
  }

  it('reaktiviert den Bestätigen-Button per try/finally, wenn claimName wirft', async () => {
    const { screen, errEl, confirmBtn } = setupConfirm({ type: 'reject', error: new Error('timeout') });

    await confirmBtn.onclick();

    expect(confirmBtn.disabled).toBe(false);
    expect(confirmBtn.textContent).toBe('Dienst antreten');
    expect(errEl.style.display).toBe('block');
    expect(screen.startSession).not.toHaveBeenCalled();
  });

  it('behandelt offline/verzögerte Claims nicht als bestätigten Erfolg, startet aber die Session', async () => {
    const { screen, confirmBtn } = setupConfirm({
      type: 'resolve',
      value: {
        ok: true,
        offline: true,
        verified: false,
        status: 'offline',
        error: 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.'
      }
    });

    await confirmBtn.onclick();

    expect(confirmBtn.disabled).toBe(false);
    expect(screen.showStartNotice).toHaveBeenCalledWith(expect.stringContaining('später'));
    expect(screen.startSession).toHaveBeenCalledOnce();
  });

  it('zeigt bei bestätigtem Claim keine Warnung über ausstehende Prüfung', async () => {
    const { screen, confirmBtn } = setupConfirm({
      type: 'resolve',
      value: { ok: true, verified: true, status: 'confirmed' }
    });

    await confirmBtn.onclick();

    expect(screen.showStartNotice).not.toHaveBeenCalled();
    expect(screen.startSession).toHaveBeenCalledOnce();
  });

  it('opt-in beim Bestätigen im Bestenlisten-Flow und claimt erst danach', async () => {
    const { screen, confirmBtn } = setupConfirm({
      type: 'resolve',
      value: { ok: true, verified: true, status: 'confirmed' }
    });
    leaderboardMockState.optIn = false;

    await confirmBtn.onclick();

    expect(setLeaderboardOptIn).toHaveBeenCalledWith(true);
    expect(leaderboardMockState.optIn).toBe(true);
    expect(LeaderboardService.claimName).toHaveBeenCalledWith('TestPilot');
    const optInOrder = vi.mocked(setLeaderboardOptIn).mock.invocationCallOrder.at(-1)!;
    const claimOrder = vi.mocked(LeaderboardService.claimName).mock.invocationCallOrder.at(-1)!;
    expect(optInOrder).toBeLessThan(claimOrder);
    expect(screen.startSession).toHaveBeenCalledOnce();
  });

  it('behandelt verzögerte Claims weiterhin als Opt-in und startet die Session', async () => {
    const { screen, confirmBtn } = setupConfirm({
      type: 'resolve',
      value: {
        ok: true,
        offline: true,
        verified: false,
        status: 'offline',
        error: 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.'
      }
    });
    leaderboardMockState.optIn = false;

    await confirmBtn.onclick();

    expect(setLeaderboardOptIn).toHaveBeenCalledWith(true);
    expect(screen.showStartNotice).toHaveBeenCalled();
    expect(screen.startSession).toHaveBeenCalledOnce();
  });

  it('revertiert das Opt-in bei abgelehntem Claim (409) und aktualisiert die Toggle-UI', async () => {
    const { screen, confirmBtn, errEl } = setupConfirm({
      type: 'resolve',
      value: { ok: false, taken: true, status: 'taken', error: 'Name vergeben.' }
    });
    leaderboardMockState.optIn = false;
    vi.mocked(setLeaderboardOptIn).mockClear();
    screen.updateLeaderboardToggleUi = vi.fn();

    await confirmBtn.onclick();

    expect(setLeaderboardOptIn).toHaveBeenNthCalledWith(1, true);
    expect(setLeaderboardOptIn).toHaveBeenLastCalledWith(false);
    expect(leaderboardMockState.optIn).toBe(false);
    expect(screen.updateLeaderboardToggleUi).toHaveBeenCalled();
    expect(errEl.style.display).toBe('block');
    expect(screen.startSession).not.toHaveBeenCalled();
  });

  it('revertiert das Opt-in auch dann, wenn claimName eine Exception wirft', async () => {
    const { screen, confirmBtn } = setupConfirm({ type: 'reject', error: new Error('timeout') });
    leaderboardMockState.optIn = false;
    vi.mocked(setLeaderboardOptIn).mockClear();
    screen.updateLeaderboardToggleUi = vi.fn();

    await confirmBtn.onclick();

    expect(setLeaderboardOptIn).toHaveBeenLastCalledWith(false);
    expect(leaderboardMockState.optIn).toBe(false);
    expect(screen.updateLeaderboardToggleUi).toHaveBeenCalled();
    expect(screen.startSession).not.toHaveBeenCalled();
  });

  it('lässt ein bereits aktiviertes Opt-in bei abgelehntem Claim aktiv', async () => {
    const { screen, confirmBtn } = setupConfirm({
      type: 'resolve',
      value: { ok: false, taken: true, status: 'taken', error: 'Name vergeben.' }
    });
    leaderboardMockState.optIn = true;
    vi.mocked(setLeaderboardOptIn).mockClear();

    await confirmBtn.onclick();

    expect(leaderboardMockState.optIn).toBe(true);
    expect(setLeaderboardOptIn).not.toHaveBeenCalledWith(false);
    expect(screen.startSession).not.toHaveBeenCalled();
  });

  it('spielt über "Ohne Bestenliste spielen" lokal, ohne claimName und deaktiviert das Opt-in', () => {
    const { screen, input, modal, skipBtn } = setupConfirm({
      type: 'resolve',
      value: { ok: true, verified: true, status: 'confirmed' }
    });
    leaderboardMockState.optIn = true;
    input.value = 'LokalPilot';

    skipBtn.onclick();

    expect(screen.playerName).toBe('LokalPilot');
    expect(LeaderboardService.claimName).not.toHaveBeenCalled();
    expect(setLeaderboardOptIn).toHaveBeenCalledWith(false);
    expect(leaderboardMockState.optIn).toBe(false);
    expect(screen.startSession).toHaveBeenCalledOnce();
    expect(modal.style.display).toBe('none');
  });

  it('nutzt beim Überspringen mit leerem Namen einen sicheren lokalen Fallback', () => {
    const { screen, input, skipBtn } = setupConfirm({
      type: 'resolve',
      value: { ok: true }
    });
    input.value = '   ';

    skipBtn.onclick();

    expect(screen.playerName).toBe('Fahrer_01');
    expect(screen.playerName.length).toBeGreaterThanOrEqual(2);
    expect(LeaderboardService.claimName).not.toHaveBeenCalled();
    expect(setLeaderboardOptIn).toHaveBeenCalledWith(false);
    expect(screen.startSession).toHaveBeenCalledOnce();
  });
});


describe('StartScreen – Robustheit bei Speicherfehlern', () => {
  const origDocument = (globalThis as any).document;
  const origLocalStorage = (globalThis as any).localStorage;

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  it('konstruiert StartScreen auch bei blockiertem localStorage', () => {
    (globalThis as any).localStorage = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); }
    };
    (globalThis as any).document = {
      getElementById: () => null,
      body: { classList: { add: () => {}, remove: () => {} } }
    };
    expect(() => new StartScreen({})).not.toThrow();
  });
});


describe('StartScreen – Opt-in-Bestenliste im Startbildschirm', () => {
  const origDocument = (globalThis as any).document;
  const origLocalStorage = (globalThis as any).localStorage;

  beforeEach(() => {
    leaderboardMockState.optIn = false;
    vi.mocked(SaveSystem.listSlots).mockReset();
    vi.mocked(SaveSystem.listSlots).mockReturnValue([]);
    vi.mocked(LeaderboardService.fetchTopScores).mockReset();
    vi.mocked(LeaderboardService.fetchTopScores).mockResolvedValue([]);
    vi.mocked(LeaderboardService.claimName).mockReset();
    vi.mocked(LeaderboardService.claimName).mockResolvedValue({ ok: true, verified: true, status: 'confirmed' } as any);
    vi.mocked(isLeaderboardOptIn).mockReset();
    vi.mocked(isLeaderboardOptIn).mockImplementation(() => leaderboardMockState.optIn);
    vi.mocked(setLeaderboardOptIn).mockReset();
    vi.mocked(setLeaderboardOptIn).mockImplementation((enabled: boolean) => {
      leaderboardMockState.optIn = !!enabled;
    });
    (globalThis as any).localStorage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() };
  });

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = origLocalStorage;
  });

  function createScreenDom() {
    const listEl = { innerHTML: '' };
    const statusEl = { textContent: '', style: { color: '' } as Record<string, string>, setAttribute: vi.fn() };
    const toggleBtn: any = {
      textContent: '',
      style: { background: '', border: '', borderColor: '', color: '' } as Record<string, string>,
      setAttribute: vi.fn(),
      onclick: null
    };
    const map: Record<string, any> = {
      'start-leaderboard-list': listEl,
      'start-leaderboard-status': statusEl,
      'btn-toggle-leaderboard': toggleBtn
    };
    (globalThis as any).document = {
      getElementById: (id: string) => map[id] || null,
      createElement: () => ({ style: {}, textContent: '', setAttribute: vi.fn(), remove: vi.fn() }),
      body: { appendChild: vi.fn() }
    };
    const screen = Object.create(StartScreen.prototype) as any;
    screen.scene = {};
    screen.container = null;
    screen.playerName = '';
    screen.isShowing = true;
    screen.refreshInterval = null;
    screen._timeouts = new Set();
    return { screen, listEl, statusEl, toggleBtn };
  }

  it('lädt ohne Opt-in keine Scores und zeigt einen Hinweis statt der Liste', async () => {
    const { screen, listEl, statusEl, toggleBtn } = createScreenDom();

    await screen.loadLeaderboard();

    expect(LeaderboardService.fetchTopScores).not.toHaveBeenCalled();
    expect(LeaderboardService.claimName).not.toHaveBeenCalled();
    expect(listEl.innerHTML).toContain('Bestenliste ist aus');
    expect(listEl.innerHTML).toContain('keine Namen oder Scores');
    expect(statusEl.textContent).toBe('Bestenliste: Aus');
    expect(toggleBtn.textContent).toBe('Bestenliste aktivieren');
  });

  it('aktiviert die Bestenliste über den Toggle und lädt danach Scores', async () => {
    const { screen, listEl, statusEl, toggleBtn } = createScreenDom();
    screen.bindEvents();

    toggleBtn.onclick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setLeaderboardOptIn).toHaveBeenCalledWith(true);
    expect(leaderboardMockState.optIn).toBe(true);
    expect(LeaderboardService.fetchTopScores).toHaveBeenCalledTimes(1);
    expect(statusEl.textContent).toBe('Bestenliste: Aktiv');
    expect(toggleBtn.textContent).toBe('Deaktivieren');
    expect(toggleBtn.style.background).toBe('rgba(18, 20, 23, 0.72)');
    expect(toggleBtn.style.border).toContain('rgba(255, 255, 255, 0.16)');
    expect(toggleBtn.style.borderColor).toBe('rgba(255, 255, 255, 0.16)');
    expect(toggleBtn.style.color).toBe('#CBD5E1');
    expect(listEl.innerHTML).toContain('Noch keine Einträge');
  });

  it('deaktiviert die Bestenliste über den Toggle und stoppt weitere Fetches', async () => {
    leaderboardMockState.optIn = true;
    const { screen, listEl, statusEl, toggleBtn } = createScreenDom();
    screen.bindEvents();

    toggleBtn.onclick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(setLeaderboardOptIn).toHaveBeenCalledWith(false);
    expect(leaderboardMockState.optIn).toBe(false);
    expect(LeaderboardService.fetchTopScores).not.toHaveBeenCalled();
    expect(statusEl.textContent).toBe('Bestenliste: Aus');
    expect(toggleBtn.textContent).toBe('Bestenliste aktivieren');
    expect(toggleBtn.style.background).toBe('rgba(250, 149, 73, 0.16)');
    expect(toggleBtn.style.border).toContain('rgba(250, 149, 73, 0.55)');
    expect(toggleBtn.style.borderColor).toBe('rgba(250, 149, 73, 0.55)');
    expect(toggleBtn.style.color).toBe('#FA9549');
    expect(listEl.innerHTML).toContain('Bestenliste ist aus');
  });

  it('zeigt Opt-out-Hinweis, Aktivierungsoption und "Ohne Bestenliste spielen" im UI', async () => {
    leaderboardMockState.optIn = false;
    const origDocumentNow = (globalThis as any).document;
    (globalThis as any).document = {
      getElementById: () => null,
      body: { classList: { add: () => {}, remove: () => {} } }
    };
    const screen = Object.create(StartScreen.prototype) as any;
    screen.scene = {};
    screen.container = { innerHTML: '' };
    screen.playerName = '';
    screen.isShowing = true;
    screen.refreshInterval = null;
    screen._timeouts = new Set();
    screen.bindEvents = vi.fn();
    screen.loadLeaderboard = vi.fn(async () => {});
    screen.startAutoRefresh = vi.fn();

    try {
      await screen.render();
      const html = screen.container.innerHTML as string;
      expect(html).toContain('Bestenliste: Aus');
      expect(html).toContain('Bestenliste aktivieren');
      expect(html).toContain('Bestenliste ist aus');
      expect(html).toContain('Ohne Bestenliste spielen');
      expect(html).not.toContain('Lade Lowscore...');
    } finally {
      (globalThis as any).document = origDocumentNow;
    }
  });
});
