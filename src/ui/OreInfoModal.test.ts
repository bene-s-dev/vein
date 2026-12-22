import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn(), stopAllLoops: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  oreIcon: vi.fn(() => ''),
  itemDisplayIcon: vi.fn(() => ''),
  getRefinedOreName: vi.fn((k: string) => k)
}));
vi.mock('./MinerBookModal.js', () => ({
  ORE_DESCRIPTIONS: {},
  BOOK_PRODUCTS: [],
  GEOLOGICAL_LAYERS: [
    { name: 'Mutterboden', minDepth: 0, color: '#84cc16', depthRange: '0–40m' },
    { name: 'Schiefer', minDepth: 40, color: '#64748b', depthRange: '40–120m' },
    { name: 'Basalt', minDepth: 120, color: '#f97316', depthRange: '120m+' }
  ],
  MARS_GEOLOGICAL_LAYERS: [
    { name: 'Ares-Staub', minDepth: 0, color: '#ef4444', depthRange: '0–60m' },
    { name: 'Olivin-Mantel', minDepth: 60, color: '#22c55e', depthRange: '60m+' }
  ]
}));
vi.mock('../core/BaseSystem.js', () => ({
  isModalActive: vi.fn(() => false),
  notifyModalClosed: vi.fn(),
  FACTORY_PRODUCTS: {},
  COMPONENT_DATA: {},
  EXPEDITION_ITEMS: [],
  getRefinedOreNetValue: vi.fn(() => 0)
}));
vi.mock('./HUD.js', () => ({
  launchConfetti: vi.fn()
}));
vi.mock('./ModalManager.js', () => ({
  hasOpenModalOverlay: vi.fn(() => false)
}));

import { getLayerForOre, ORE_USAGE_INFO, SPECIAL_TILE_DATA, showOreInfoModal } from './OreInfoModal.js';
import { hasOpenModalOverlay } from './ModalManager.js';

describe('OreInfoModal helpers & metadata', () => {
  it('resolves geological layer for Earth and Mars ores by minDepth', () => {
    expect(getLayerForOre('coal', { minDepth: 5 }).name).toBe('Mutterboden');
    expect(getLayerForOre('iron', { minDepth: 40 }).name).toBe('Schiefer');
    expect(getLayerForOre('diamond', { minDepth: 180 }).name).toBe('Basalt');
    expect(getLayerForOre('basalt', { minDepth: 10, isMars: true }).name).toBe('Ares-Staub');
    expect(getLayerForOre('olivin', { minDepth: 90, isMars: true }).name).toBe('Olivin-Mantel');
  });

  it('provides usage info and special tile metadata', () => {
    expect(ORE_USAGE_INFO.coal).toBeTruthy();
    expect(ORE_USAGE_INFO.dark_matter).toBeTruthy();
    expect(SPECIAL_TILE_DATA.tile_boulder.stats.length).toBeGreaterThan(0);
    expect(SPECIAL_TILE_DATA.tile_mars_water_sample.badge).toBe('UR-WASSERFUND');
  });
});


describe('OreInfoModal – Escape/Pause-Verhalten', () => {
  const origDocument = (globalThis as any).document;
  const origWindow = (globalThis as any).window;

  function makeEl(id = '') {
    return {
      id,
      style: { display: 'none', cssText: '' },
      innerHTML: '',
      onclick: null as null | ((e: any) => void),
      __shielded: false,
      addEventListener: vi.fn()
    };
  }

  function installDom() {
    const map = new Map<string, any>();
    const okBtn = makeEl('btn-ore-info-ok');
    const xBtn = makeEl('btn-ore-info-x');
    const goodsOkBtn = makeEl('btn-goods-info-ok');
    const goodsXBtn = makeEl('btn-goods-info-x');
    map.set(okBtn.id, okBtn);
    map.set(xBtn.id, xBtn);
    map.set(goodsOkBtn.id, goodsOkBtn);
    map.set(goodsXBtn.id, goodsXBtn);

    const keydownListeners = new Set<(...args: any[]) => void>();
    const fakeWindow = {
      addEventListener: vi.fn((type: string, fn: (...args: any[]) => void) => {
        if (type === 'keydown') keydownListeners.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (...args: any[]) => void) => {
        if (type === 'keydown') keydownListeners.delete(fn);
      })
    };
    const body = {
      classList: {
        contains: () => false,
        add: () => {},
        remove: () => {}
      },
      appendChild: (el: any) => {
        if (el?.id) map.set(el.id, el);
        return el;
      }
    };
    const created: any[] = [];
    const doc = {
      body,
      getElementById: (id: string) => map.get(id) || null,
      createElement: () => {
        const el = makeEl();
        created.push(el);
        return el;
      }
    };
    (globalThis as any).document = doc;
    (globalThis as any).window = fakeWindow;
    return { map, keydownListeners, created, okBtn };
  }

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
    if (origWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = origWindow;
    vi.mocked(hasOpenModalOverlay).mockReset();
    vi.mocked(hasOpenModalOverlay).mockReturnValue(false);
  });

  function escapeEvent() {
    return {
      key: 'Escape',
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
      stopImmediatePropagation: vi.fn()
    };
  }

  it('stoppt Escape-Propagation, entfernt den Listener und unpausiert nur ohne Rest-Overlay', () => {
    const { keydownListeners, map, okBtn } = installDom();
    const scene: any = { isPaused: false, player: { cargo: [] }, baseSystem: { depot: { ores: {} } } };

    showOreInfoModal('coal', scene);
    const backdrop = map.get('ore-info-backdrop');
    expect(scene.isPaused).toBe(true);
    expect(backdrop.style.display).toBe('flex');
    expect(keydownListeners.size).toBe(1);

    // Während das Ore-Info offen ist, ist z. B. das Depot weiterhin als Overlay offen.
    vi.mocked(hasOpenModalOverlay).mockReturnValue(true);
    const ev = escapeEvent();
    [...keydownListeners][0](ev);

    expect(ev.preventDefault).toHaveBeenCalledOnce();
    expect(ev.stopPropagation).toHaveBeenCalledOnce();
    expect(ev.stopImmediatePropagation).toHaveBeenCalledOnce();
    expect(backdrop.style.display).toBe('none');
    expect(keydownListeners.size).toBe(0);
    expect(scene.isPaused).toBe(true);
    expect(okBtn.onclick).toBeTypeOf('function');
  });

  it('unpausiert beim Schließen, wenn kein Modal/Overlay mehr offen ist', () => {
    const { keydownListeners, map } = installDom();
    const scene: any = { isPaused: false, player: { cargo: [] }, baseSystem: { depot: { ores: {} } } };

    showOreInfoModal('coal', scene);
    const backdrop = map.get('ore-info-backdrop');
    expect(scene.isPaused).toBe(true);

    vi.mocked(hasOpenModalOverlay).mockReturnValue(false);
    [...keydownListeners][0](escapeEvent());

    expect(backdrop.style.display).toBe('none');
    expect(keydownListeners.size).toBe(0);
    expect(scene.isPaused).toBe(false);
  });

  it('verspäteter/veralteter Escape-Listener unpausiert nicht hinter einem offenen Menü und räumt sich auf', () => {
    const { keydownListeners, map } = installDom();
    const scene: any = { isPaused: false, player: { cargo: [] }, baseSystem: { depot: { ores: {} } } };

    showOreInfoModal('coal', scene);
    const backdrop = map.get('ore-info-backdrop');

    // ModalManager-Fallback versteckt das Backdrop direkt, danach öffnet sich das Pausenmenü.
    backdrop.style.display = 'none';
    scene.isPaused = true;

    const ev = escapeEvent();
    [...keydownListeners][0](ev);

    expect(scene.isPaused).toBe(true);
    expect(keydownListeners.size).toBe(0);
  });
});
