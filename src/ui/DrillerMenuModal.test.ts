import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), stopAllLoops: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  oreIcon: vi.fn(() => ''),
  itemDisplayIcon: vi.fn(() => ''),
  getRefinedOreName: vi.fn((k: string) => k),
  drillerVehicleIcon: vi.fn(() => '')
}));
vi.mock('../core/BaseSystem.js', () => ({
  notifyModalClosed: vi.fn(),
  closeActiveModal: vi.fn()
}));
vi.mock('./MenuShell.js', () => ({
  renderPdaBar: vi.fn(() => ''),
  bindPdaBar: vi.fn(),
  wrapTabletShell: vi.fn(() => ''),
  armModalGhostClickGuard: vi.fn()
}));
vi.mock('./OreInfoModal.js', () => ({
  showOreInfoModal: vi.fn()
}));
vi.mock('../core/Player.js', () => ({
  LIGHT_STYLES: [],
  SENSOR_TIERS: [{ name: 'Basis-Sensor' }]
}));
vi.mock('../assets/AssetLoader.js', () => ({
  AssetLoader: { renderDrillerPreviewDataUrl: vi.fn(() => '') }
}));

import { wrapDiagnosticNameLines, resolveDrillerCargoDisplay } from './DrillerMenuModal.js';

describe('DrillerMenuModal – wrapDiagnosticNameLines', () => {
  it('keeps short names on a single line', () => {
    expect(wrapDiagnosticNameLines('Standard-Bohrer', 22)).toEqual(['Standard-Bohrer']);
  });

  it('splits long hyphenated names near the middle preserving the hyphen', () => {
    expect(wrapDiagnosticNameLines('Titan-Hochleistungs-Bohrkopf', 22)).toEqual([
      'Titan-Hochleistungs-',
      'Bohrkopf'
    ]);
  });

  it('splits long space-separated names near the middle', () => {
    expect(wrapDiagnosticNameLines('Super Heavy Plasma Drill MK4', 22)).toEqual([
      'Super Heavy',
      'Plasma Drill MK4'
    ]);
  });

  it('returns single line when no valid split point exists', () => {
    expect(wrapDiagnosticNameLines('Supercalifragilisticexpialidocious', 10)).toEqual([
      'Supercalifragilisticexpialidocious'
    ]);
  });

  it('löst bekannte Frachtschlüssel aus ORE_DATA auf und escaped beliebige aus Spielständen stammende Schlüssel', () => {
    const known = resolveDrillerCargoDisplay('coal');
    expect(known.hasCatalogEntry).toBe(true);
    expect(known.displayName).toBe('Kohle');
    expect(known.safeName).toBe('Kohle');

    const xss = '"><img src=x onerror=alert(1)>';
    const unknown = resolveDrillerCargoDisplay(xss);
    expect(unknown.hasCatalogEntry).toBe(false);
    expect(unknown.safeKey).not.toContain('<');
    expect(unknown.safeName).not.toContain('<');
    expect(unknown.safeKey).toContain('&quot;&gt;&lt;img');
  });
});

describe('DrillerMenuModal – syncLiveStats Caching', () => {
  afterEach(() => {
    delete (globalThis as any).document;
  });

  function createLiveElement(counters: { text: number; style: number }) {
    const state = { textContent: '', style: {} as Record<string, any> };
    const el: any = {
      state,
      style: new Proxy(state.style, {
        set: (target, prop, value) => {
          target[prop as string] = value;
          counters.style++;
          return true;
        },
        get: (target, prop) => (prop in target ? target[prop as string] : '')
      })
    };
    Object.defineProperty(el, 'textContent', {
      get: () => state.textContent,
      set: (v: string) => { state.textContent = String(v); counters.text++; }
    });
    return el;
  }

  it('cached Element-Referenzen und schreibt nur geänderte Werte', async () => {
    const { DrillerMenuModal } = await import('./DrillerMenuModal.js');
    const ids = [
      'driller-menu-fuel-pct', 'driller-menu-fuel-fill', 'driller-menu-fuel-text',
      'driller-menu-hull-pct', 'driller-menu-hull-fill', 'driller-menu-hull-text',
      'driller-menu-cargo-num', 'driller-menu-cargo-fill', 'driller-menu-cargo-text',
      'driller-menu-depot-num', 'driller-menu-depot-fill', 'driller-menu-depot-text'
    ];
    const counters = { text: 0, style: 0 };
    const elements = new Map<string, any>(ids.map(id => [id, createLiveElement(counters)]));
    const getElementById = vi.fn((id: string) => elements.get(id) || null);
    (globalThis as any).document = { getElementById };

    const player: any = { fuel: 60, maxFuel: 100, hull: 80, maxHull: 100, cargoCount: 2, maxCargo: 10 };
    const baseSystem: any = {
      getVeinLinkSignal: vi.fn(() => ({ connected: true })),
      getDepotTotalCount: vi.fn(() => 4),
      getDepotCapacity: vi.fn(() => 20)
    };
    const modal = new DrillerMenuModal({}, player, baseSystem);
    modal.isOpen = true;

    modal.syncLiveStats();
    expect(getElementById).toHaveBeenCalledTimes(ids.length);
    expect(elements.get('driller-menu-fuel-pct').textContent).toBe('60%');
    expect(elements.get('driller-menu-fuel-fill').style.width).toBe('60%');
    expect(elements.get('driller-menu-hull-pct').textContent).toBe('80%');
    expect(elements.get('driller-menu-depot-text').textContent).toBe('4 / 20');

    const textAfterFirst = counters.text;
    const styleAfterFirst = counters.style;
    getElementById.mockClear();

    // Zweiter Aufruf mit identischen Werten: keine Queries und keine Schreibzugriffe.
    modal.syncLiveStats();
    expect(getElementById).not.toHaveBeenCalled();
    expect(counters.text).toBe(textAfterFirst);
    expect(counters.style).toBe(styleAfterFirst);

    // Geänderter Treibstand aktualisiert nur die Tank-Elemente.
    player.fuel = 30;
    modal.syncLiveStats();
    expect(getElementById).not.toHaveBeenCalled();
    expect(elements.get('driller-menu-fuel-pct').textContent).toBe('30%');
    expect(elements.get('driller-menu-fuel-text').textContent).toBe('30 / 100 L');
    expect(elements.get('driller-menu-fuel-fill').style.width).toBe('30%');
    expect(counters.text).toBe(textAfterFirst + 2);
    expect(counters.style).toBe(styleAfterFirst + 1);
  });
});
