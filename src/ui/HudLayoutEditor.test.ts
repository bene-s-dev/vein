import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn(), playError: vi.fn() }
}));
vi.mock('../core/Haptics.js', () => ({
  haptics: { tap: vi.fn(), error: vi.fn(), levelUp: vi.fn() }
}));
vi.mock('./ToastManager.js', () => ({
  toastManager: { show: vi.fn() }
}));
vi.mock('../core/BaseSystem.js', () => ({
  closeActiveModal: vi.fn()
}));

import {
  HUD_LAYOUT_STORAGE_KEY,
  loadHudLayout,
  saveHudLayout,
  clearHudLayout,
  applySavedHudLayout
} from './HudLayoutEditor.js';

describe('HudLayoutEditor – Speichern, Laden & Anwenden', () => {
  const store = new Map<string, string>();
  const origLocalStorage = (globalThis as any).localStorage;
  const origDocument = (globalThis as any).document;
  const origWindow = (globalThis as any).window;

  beforeEach(() => {
    store.clear();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k)
    };
  });

  afterEach(() => {
    (globalThis as any).localStorage = origLocalStorage;
    (globalThis as any).document = origDocument;
    (globalThis as any).window = origWindow;
  });

  it('speichert, lädt, unterstützt dynamische neue HUD-IDs und klemmt Prozentwerte in 0..1', () => {
    saveHudLayout({
      'card-gauges': { xPct: 0.25, yPct: 0.1 },
      'hud-action-fab': { xPct: 1.5, yPct: -0.2 },
      'hud-future-widget': { xPct: 0.4, yPct: 0.6 },
      'hud-sr-status': { xPct: 0.5, yPct: 0.5 },
      'invalid id!': { xPct: 0.5, yPct: 0.5 }
    });

    const loaded = loadHudLayout();
    expect(loaded).toEqual({
      'card-gauges': { xPct: 0.25, yPct: 0.1 },
      'hud-action-fab': { xPct: 1, yPct: 0 },
      'hud-future-widget': { xPct: 0.4, yPct: 0.6 }
    });

    clearHudLayout();
    expect(store.has(HUD_LAYOUT_STORAGE_KEY)).toBe(false);
    expect(loadHudLayout()).toEqual({});
  });

  it('wendet gespeicherte Positionen per CSS-Variablen an und klemmt an den Viewport', () => {
    const props = new Map<string, string>();
    const classes = new Set<string>();
    const fakeEl: any = {
      id: 'card-gauges',
      getAttribute: () => null,
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => props.delete(k)
      },
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c)
      },
      getBoundingClientRect: () => ({ width: 100, height: 40 })
    };

    (globalThis as any).window = { innerWidth: 800, innerHeight: 400 };
    (globalThis as any).document = {
      getElementById: (id: string) => (id === 'card-gauges' ? fakeEl : null),
      querySelectorAll: () => []
    };

    applySavedHudLayout({ 'card-gauges': { xPct: 0.503, yPct: 0.99 } });
    expect(classes.has('hud-custom-pos')).toBe(true);
    // 0.503 * 800 = 402.4 -> auf 16px-Grid gesnappt = 400px
    expect(props.get('--hud-custom-x')).toBe('400px');
    // 0.99 * 400 = 396 -> geklemmt auf 400 - 40 - 4 = 356px
    expect(props.get('--hud-custom-y')).toBe('356px');

    // Zurücksetzen entfernt Klasse & CSS-Variablen
    applySavedHudLayout({});
    expect(classes.has('hud-custom-pos')).toBe(false);
    expect(props.has('--hud-custom-x')).toBe(false);
  });

  it('unterstützt An-/Ausschalten von HUD-Elementen inkl. Standard-Aus für Depot & Fabrik', () => {
    const classes = new Set<string>();
    const optEl: any = {
      id: 'hud-base-status',
      getAttribute: (k: string) => (k === 'data-hud-default-hidden' ? 'true' : null),
      style: { setProperty: vi.fn(), removeProperty: vi.fn() },
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c)
      },
      getBoundingClientRect: () => ({ width: 120, height: 34 })
    };
    (globalThis as any).window = { innerWidth: 800, innerHeight: 400 };
    (globalThis as any).document = {
      getElementById: (id: string) => (id === 'hud-base-status' ? optEl : null),
      querySelectorAll: () => []
    };

    // Standard: ausgeblendet
    applySavedHudLayout({});
    expect(classes.has('hud-user-hidden')).toBe(true);

    // Explizit eingeschaltet (hidden: false) -> sichtbar
    saveHudLayout({ 'hud-base-status': { hidden: false } });
    applySavedHudLayout();
    expect(classes.has('hud-user-hidden')).toBe(false);
  });
});
