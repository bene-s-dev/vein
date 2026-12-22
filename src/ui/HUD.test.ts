import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const toastSpies = vi.hoisted(() => ({
  showToast: vi.fn(),
  show: vi.fn()
}));

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), stopAllLoops: vi.fn(), playPurchase: vi.fn() }
}));
vi.mock('../core/Haptics.js', () => ({
  haptics: { tap: vi.fn() }
}));
vi.mock('../core/BaseSystem.js', () => ({
  notifyModalClosed: vi.fn()
}));
vi.mock('./MissionsProgressModal.js', () => ({ MissionsProgressModal: class {} }));
vi.mock('./DrillerMenuModal.js', () => ({ DrillerMenuModal: class {} }));
vi.mock('./MinerBookModal.js', () => ({ MinerBookModal: class {} }));
vi.mock('./TabletAppsModal.js', () => ({ TabletAppsModal: class {} }));
vi.mock('./MapModal.js', () => ({ MapModal: class {} }));
vi.mock('./PauseMenuModal.js', () => ({ PauseMenuModal: class {} }));
vi.mock('./OfflineReportModal.js', () => ({
  OfflineReportModal: class {},
  launchConfetti: vi.fn()
}));
vi.mock('./ToastManager.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ToastManager.js')>();
  return {
    ...actual,
    toastManager: {
      showToast: toastSpies.showToast,
      show: toastSpies.show
    }
  };
});

import { HUD, inferNotifyToastType, isActivationKey } from './HUD.js';

function createFakeEvents() {
  const handlers = new Map<string, Set<(...args: any[]) => void>>();
  return {
    handlers,
    on: vi.fn((event: string, fn: (...args: any[]) => void) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(fn);
    }),
    off: vi.fn((event: string, fn: (...args: any[]) => void) => {
      handlers.get(event)?.delete(fn);
    }),
    emit: vi.fn((event: string, ...args: any[]) => {
      handlers.get(event)?.forEach((fn) => fn(...args));
    }),
    listenerCount: (event: string) => handlers.get(event)?.size || 0
  };
}

describe('HUD-Hilfsfunktionen', () => {
  it('klassifiziert notify-Meldungen für Toast-Feedback', () => {
    expect(inferNotifyToastType('Spielstand erfolgreich gespeichert!')).toBe('success');
    expect(inferNotifyToastType('Nicht genug Geld! Benötigt: €500')).toBe('warning');
    expect(inferNotifyToastType('Laderaum voll! Kann Erz nicht aufnehmen.')).toBe('warning');
    expect(inferNotifyToastType('Hangar auf Stufe 2 ausgebaut!')).toBe('success');
    expect(inferNotifyToastType('Auftrag erfüllt: +2× Bauteil')).toBe('success');
    expect(inferNotifyToastType('Neuer Auftrag verfügbar')).toBe('info');
  });

  it('erkennt Tastatur-Aktivierungstasten für role="button"-Elemente', () => {
    expect(isActivationKey('Enter')).toBe(true);
    expect(isActivationKey(' ')).toBe(true);
    expect(isActivationKey('Spacebar')).toBe(true);
    expect(isActivationKey('Escape')).toBe(false);
    expect(isActivationKey('a')).toBe(false);
  });
});

describe('HUD formatStatFraction – Absicherung', () => {
  it('behält normales Zahlenformat bei und entschärft nicht-numerische/feindliche Werte', () => {
    const hud = Object.create(HUD.prototype) as HUD;
    expect(hud.formatStatFraction(3, 12)).toBe(
      '<span class="hud-num-val">3</span><span class="hud-stat-slash">/</span><span class="hud-num-val">12</span>'
    );
    expect(hud.formatStatFraction('4', '9')).toBe(
      '<span class="hud-num-val">4</span><span class="hud-stat-slash">/</span><span class="hud-num-val">9</span>'
    );

    const xss = '<img src=x onerror=alert(1)>';
    const output = hud.formatStatFraction(xss as any, xss as any);
    expect(output).not.toContain('<img');
    expect(output).not.toContain('onerror');
    expect(output).toContain('<span class="hud-num-val">0</span>');

    expect(hud.formatStatFraction(NaN, Infinity as any)).toBe(
      '<span class="hud-num-val">0</span><span class="hud-stat-slash">/</span><span class="hud-num-val">0</span>'
    );
  });
});

describe('HUD – Robustheit & Lebenszyklus', () => {
  afterEach(() => {
    delete (globalThis as any).document;
    delete (globalThis as any).localStorage;
  });

  it('konstruiert HUD trotz blockiertem localStorage und nutzt Minimap-Defaults', () => {
    (globalThis as any).localStorage = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); }
    };
    (globalThis as any).document = {
      getElementById: () => null,
      body: { classList: { contains: () => false } }
    };
    const events = createFakeEvents();
    const scene = { events, baseSystem: {}, currentPlanet: 'earth' };
    let hud: HUD | null = null;
    expect(() => {
      hud = new HUD(scene as any, {} as any, {} as any);
    }).not.toThrow();
    expect(hud!.isMinimapEnabled).toBe(true);
    expect(hud!.minimapZoomLevel).toBe(1);
    expect(hud!.minimapPosition).toBe('top-left');
    expect(() => hud!.setMinimapEnabled(false)).not.toThrow();
    hud!.destroy();
  });

  it('entfernt DOM-Listener beim destroy() vollständig', () => {
    const listeners: Array<{ type: string; handler: EventListener }> = [];
    const removeListener = vi.fn();
    const fakeEl = {
      addEventListener: vi.fn((type: string, handler: EventListener) => listeners.push({ type, handler })),
      removeEventListener: removeListener,
      style: {},
      classList: { contains: () => false, add: vi.fn(), remove: vi.fn(), toggle: vi.fn() }
    };
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    (globalThis as any).document = {
      getElementById: (id: string) => (id === 'hud-rescue-fab' ? fakeEl : null),
      body: { classList: { contains: () => false } }
    };
    const scene = { events: createFakeEvents(), baseSystem: {}, currentPlanet: 'earth' };
    const hud = new HUD(scene as any, {} as any, {} as any);
    expect(listeners.length).toBeGreaterThan(0);
    const addedCount = listeners.length;
    hud.destroy();
    expect(removeListener).toHaveBeenCalledTimes(addedCount);
    for (const { type, handler } of listeners) {
      expect(removeListener).toHaveBeenCalledWith(type, handler, false);
    }
  });
});

describe('HUD-notify-Bridge', () => {
  beforeEach(() => {
    toastSpies.showToast.mockClear();
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); }
    };
    (globalThis as any).document = {
      getElementById: () => null,
      body: { classList: { contains: () => false } }
    };
  });

  afterEach(() => {
    delete (globalThis as any).document;
    delete (globalThis as any).localStorage;
  });

  it('registriert genau einen notify→showToast-Listener und entfernt ihn bei destroy()', () => {
    const events = createFakeEvents();
    const scene = { events, baseSystem: {}, currentPlanet: 'earth' };
    const hud = new HUD(scene as any, {} as any, {} as any);

    expect(events.listenerCount('notify')).toBe(1);

    events.emit('notify', 'Nicht genug Geld!');
    expect(toastSpies.showToast).toHaveBeenCalledTimes(1);
    expect(toastSpies.showToast).toHaveBeenCalledWith('Nicht genug Geld!', 'warning', 3500);

    // Meldungen, die nur aus Leerzeichen bestehen, werden ignoriert
    events.emit('notify', '   ');
    expect(toastSpies.showToast).toHaveBeenCalledTimes(1);

    hud.destroy();
    expect(events.listenerCount('notify')).toBe(0);
  });
});

describe('HUD – DOM-Dirty-Checks pro Frame', () => {
  afterEach(() => {
    delete (globalThis as any).document;
    delete (globalThis as any).localStorage;
  });

  function createFakeElement(id: string, counters: { text: number; style: number; classToggle: number; setAttr: number }, querySelector?: (sel: string) => any) {
    const counts = { textContent: 0, style: 0, classListToggle: 0, setAttribute: 0, querySelector: 0 };
    const textState = { value: '' };
    const styleState: Record<string, any> = {};
    const el: any = {
      id,
      counts,
      textState,
      styleState,
      classList: {
        contains: () => false,
        add: vi.fn(),
        remove: vi.fn(),
        toggle: vi.fn(() => { counters.classToggle++; counts.classListToggle++; })
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setAttribute: vi.fn(() => { counters.setAttr++; counts.setAttribute++; }),
      getAttribute: vi.fn(() => null),
      querySelector: vi.fn((sel: string) => { counts.querySelector++; return querySelector ? querySelector(sel) : null; }),
      querySelectorAll: vi.fn(() => []),
      contains: vi.fn(() => false)
    };
    Object.defineProperty(el, 'textContent', {
      get: () => textState.value,
      set: (v: string) => { textState.value = String(v); counts.textContent++; counters.text++; }
    });
    Object.defineProperty(el, 'innerHTML', {
      get: () => '',
      set: () => {}
    });
    el.style = new Proxy(styleState, {
      set: (target, prop, value) => {
        target[prop as string] = value;
        counts.style++;
        counters.style++;
        return true;
      },
      get: (target, prop) => (prop in target ? target[prop as string] : '')
    });
    return el;
  }

  it('schreibt bei unverändertem Zustand im zweiten update() keine DOM-Werte und stellt keine DOM-Abfragen', () => {
    const counters = { text: 0, style: 0, classToggle: 0, setAttr: 0 };
    const repeaterLabel = createFakeElement('row-repeater-label', counters);
    const elements = new Map<string, any>();
    const register = (id: string, el = createFakeElement(id, counters)) => { elements.set(id, el); return el; };
    register('row-action-geothermal');
    register('row-action-pneumatic');
    const rowRepeater = register('row-action-repeater');
    rowRepeater.querySelector = vi.fn((sel: string) => {
      rowRepeater.counts.querySelector++;
      return sel === '.fab-label' ? repeaterLabel : null;
    });
    register('row-action-dynamite');
    register('label-action-pneumatic');
    register('badge-action-pneumatic');
    register('btn-action-pneumatic');
    register('label-action-geothermal');
    register('badge-action-geothermal');
    register('btn-action-geothermal');
    register('badge-action-repeater');
    register('btn-action-detonate');
    register('badge-action-detonate');
    register('hud-rescue-fab');
    register('hud-action-fab');
    register('btn-action-main');
    register('hud-nav-arrow-badge');
    register('hud-nav-arrow-icon');
    register('hud-nav-text');
    register('hud-signal-meter');

    const getElementById = vi.fn((id: string) => elements.get(id) || null);
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    (globalThis as any).document = {
      getElementById,
      body: { classList: { contains: () => false, add: vi.fn(), remove: vi.fn() } }
    };

    const scene = {
      events: createFakeEvents(),
      currentPlanet: 'earth',
      placedTnt: [],
      baseSystem: {
        getNearbyStation: vi.fn(() => null),
        getAvailableStationCount: vi.fn(() => 0),
        getVeinLinkSignal: vi.fn(() => ({ connected: true, bars: 2, sourceLabel: 'Basis', minDist: 0 }))
      }
    };
    const player = {
      cash: 100,
      level: 2,
      cargoCount: 1,
      maxCargo: 12,
      cargo: ['iron'],
      sprite: null,
      gx: 20,
      gy: 5,
      depthMeters: 100,
      fuel: 60,
      maxFuel: 100,
      hull: 80,
      maxHull: 100,
      gadgets: { dynamite: 1, fuel_canister: 0, repair_kit: 0, vein_repeater: 0 },
      isGameOver: false,
      getReturnFuelPercent: () => 10,
      getReturnFuelCost: () => 5,
      getReturnFuelTarget: () => null
    };
    const hud = new HUD(scene as any, player as any, {} as any);
    hud._actionFabIntroShown = true;

    hud.update();
    const afterFirst = { ...counters };
    expect(afterFirst.text + afterFirst.style + afterFirst.classToggle + afterFirst.setAttr).toBeGreaterThan(0);
    expect(elements.get('label-action-pneumatic').textContent).toBe('Erzförderung');

    // Für den zweiten Aufruf dürfen keinerlei DOM-Abfragen oder Schreibzugriffe mehr erfolgen.
    getElementById.mockClear();
    rowRepeater.querySelector.mockClear();
    const queryCountBefore = rowRepeater.counts.querySelector;
    hud.update();

    expect(getElementById).not.toHaveBeenCalled();
    expect(rowRepeater.querySelector).not.toHaveBeenCalled();
    expect(rowRepeater.counts.querySelector).toBe(queryCountBefore);
    expect(counters).toEqual(afterFirst);
    expect(scene.baseSystem.getVeinLinkSignal).toHaveBeenCalledTimes(2); // einmal pro update(), nicht doppelt pro Frame
    hud.destroy();
  });
});

describe('HUD – Dirty-Checks bei Zustands-, Planet- und DOM-Wechseln', () => {
  afterEach(() => {
    delete (globalThis as any).document;
    delete (globalThis as any).localStorage;
  });

  function makeEl(id: string) {
    const state = { text: '', innerHTML: '' };
    const el: any = {
      id,
      isConnected: true,
      title: '',
      style: {},
      classList: {
        contains: () => false,
        add: vi.fn(),
        remove: vi.fn(),
        toggle: vi.fn()
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setAttribute: vi.fn(),
      getAttribute: vi.fn(() => null),
      querySelector: vi.fn(() => null),
      querySelectorAll: vi.fn(() => []),
      contains: vi.fn(() => false)
    };
    Object.defineProperty(el, 'textContent', {
      get: () => state.text,
      set: (v: string) => { state.text = String(v); },
      configurable: true
    });
    Object.defineProperty(el, 'innerHTML', {
      get: () => state.innerHTML,
      set: (v: string) => { state.innerHTML = String(v); },
      configurable: true
    });
    return el;
  }

  function createElementMap() {
    const elements = new Map<string, any>();
    const register = (id: string) => {
      const el = makeEl(id);
      elements.set(id, el);
      return el;
    };
    const repeaterLabel = register('row-repeater-label');
    const rowRepeater = register('row-action-repeater');
    rowRepeater.querySelector = vi.fn((sel: string) => (sel === '.fab-label' ? repeaterLabel : null));
    [
      'hud-cash', 'hud-fuel-num', 'hud-fuel-bar', 'hud-hull-num', 'hud-hull-bar',
      'hud-cargo-text', 'hud-cargo-bar', 'hud-depth-val', 'hud-coord-x', 'hud-coord-y',
      'hud-signal-meter', 'hud-return-warn', 'hud-rescue-fab', 'hud-action-fab',
      'btn-action-main', 'card-gauges', 'row-action-geothermal', 'row-action-pneumatic',
      'row-action-dynamite', 'btn-action-detonate', 'badge-action-detonate',
      'label-action-pneumatic', 'badge-action-pneumatic', 'btn-action-pneumatic',
      'label-action-geothermal', 'badge-action-geothermal', 'btn-action-geothermal',
      'badge-action-repeater', 'hud-nav-arrow-badge', 'hud-nav-arrow-icon', 'hud-nav-text'
    ].forEach(register);
    return { elements, repeaterLabel };
  }

  function installDocument(elements: Map<string, any>) {
    return {
      getElementById: vi.fn((id: string) => elements.get(id) || null),
      body: { classList: { contains: () => false, add: vi.fn(), remove: vi.fn() } }
    };
  }

  function createFixture() {
    const dom = createElementMap();
    const getElementById = vi.fn((id: string) => dom.elements.get(id) || null);
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    (globalThis as any).document = {
      getElementById,
      body: { classList: { contains: () => false, add: vi.fn(), remove: vi.fn() } }
    };
    let signal = { connected: true, bars: 2, sourceLabel: 'Basis', minDist: 10 };
    const getVeinLinkSignal = vi.fn(() => signal);
    const scene: any = {
      events: createFakeEvents(),
      currentPlanet: 'earth',
      placedTnt: [],
      baseSystem: {
        currentPlanet: 'earth',
        getNearbyStation: vi.fn(() => null),
        getAvailableStationCount: vi.fn(() => 0),
        getVeinLinkSignal
      }
    };
    const player: any = {
      cash: 100,
      level: 2,
      cargoCount: 1,
      maxCargo: 12,
      cargo: ['iron'],
      sprite: null,
      gx: 20,
      gy: 5,
      depthMeters: 100,
      fuel: 60,
      maxFuel: 100,
      hull: 80,
      maxHull: 100,
      gadgets: { dynamite: 1, fuel_canister: 0, repair_kit: 0, vein_repeater: 0 },
      isGameOver: false,
      getReturnFuelPercent: () => 10,
      getReturnFuelCost: () => 5,
      getReturnFuelTarget: () => null
    };
    const hud = new HUD(scene, player, {});
    hud._actionFabIntroShown = true;
    return {
      hud, scene, player, dom, getElementById,
      setSignal: (next: any) => { signal = next; }
    };
  }

  it('schreibt bei Zustandsänderungen nur die betroffenen Werte neu', () => {
    const { hud, player, dom } = createFixture();
    hud.update();
    expect(dom.elements.get('hud-cash').textContent).toContain('100');
    expect(dom.elements.get('hud-fuel-num').textContent).toBe('60');
    expect(dom.elements.get('hud-hull-num').textContent).toBe('80');
    expect(dom.elements.get('hud-depth-val').textContent).toBe('-100');

    player.fuel = 30;
    player.hull = 40;
    player.depthMeters = 250;
    player.gx = 25;
    hud.update();

    expect(dom.elements.get('hud-fuel-num').textContent).toBe('30');
    expect(dom.elements.get('hud-hull-num').textContent).toBe('40');
    expect(dom.elements.get('hud-depth-val').textContent).toBe('-250');
    expect(dom.elements.get('hud-coord-x').textContent).toBe('5');
    hud.destroy();
  });

  it('aktualisiert die Signalanzeige beim Planetenwechsel (VEIN-Link → ARES-Link) trotz gleicher Balken', () => {
    const { hud, scene, dom } = createFixture();
    const meter = dom.elements.get('hud-signal-meter');
    hud.update();
    expect(meter.title).toContain('VEIN-Link: 2/4');

    scene.currentPlanet = 'mars';
    scene.baseSystem.currentPlanet = 'mars';
    hud.update();
    expect(meter.title).toContain('ARES-Link: 2/4');
    expect(meter.title).not.toContain('VEIN-Link');

    // Auch eine geänderte Entfernung bei identischen Balken muss den Titel aktualisieren.
    const fixtureSignal = scene.baseSystem.getVeinLinkSignal();
    scene.baseSystem.getVeinLinkSignal = vi.fn(() => ({ ...fixtureSignal, minDist: 42 }));
    hud.update();
    expect(meter.title).toContain('42 m');
    hud.destroy();
  });

  it('erkennt einen DOM-Neuaufbau und schreibt in die neuen Elemente statt in alte Referenzen', () => {
    const { hud, player, dom, getElementById } = createFixture();
    hud.update();
    const oldCash = dom.elements.get('hud-cash');
    const oldFuel = dom.elements.get('hud-fuel-num');
    expect(oldCash.textContent).toContain('100');
    expect(oldFuel.textContent).toBe('60');

    // Gesamtes HUD-DOM wird ersetzt: alte Knoten sind nicht mehr verbunden.
    for (const el of dom.elements.values()) el.isConnected = false;
    const rebuilt = createElementMap();
    (globalThis as any).document = installDocument(rebuilt.elements);
    getElementById.mockClear();
    player.fuel = 25;

    hud.update();

    const newCash = rebuilt.elements.get('hud-cash');
    const newFuel = rebuilt.elements.get('hud-fuel-num');
    expect(newCash.textContent).toContain('100');
    expect(newFuel.textContent).toBe('25');
    expect(oldCash.textContent).toContain('100');
    expect(oldFuel.textContent).toBe('60'); // alte Referenz wird nicht mehr beschrieben
    hud.destroy();
  });

  it('erzwingt mit update(true) nach einem Szenen-Reset das Neuschreiben aller gecachten Werte', () => {
    const { hud, scene, player, dom } = createFixture();
    hud.update();
    const cash = dom.elements.get('hud-cash');
    const fuel = dom.elements.get('hud-fuel-num');
    const hull = dom.elements.get('hud-hull-num');
    expect(fuel.textContent).toBe('60');

    // Szenen-Reset: Werte ändern sich zurück auf Startwerte; DOM-Inhalt gilt als neu/leer.
    scene.isRestoringState = true;
    player.cash = 0;
    player.level = 1;
    player.fuel = 100;
    player.hull = 100;
    player.depthMeters = 0;
    cash.textContent = '';
    fuel.textContent = '';
    hull.textContent = '';
    dom.elements.get('hud-depth-val').textContent = '';

    hud.update(true);

    expect(cash.textContent).toContain('0');
    expect(fuel.textContent).toBe('100');
    expect(hull.textContent).toBe('100');
    expect(dom.elements.get('hud-depth-val').textContent).toBe('0');
    hud.destroy();
  });

  it('bindet nach HUD-Neuinitialisierung die frischen DOM-Referenzen korrekt', () => {
    const first = createFixture();
    first.hud.update();
    first.hud.destroy();
    for (const el of first.dom.elements.values()) el.isConnected = false;

    const rebuilt = createElementMap();
    (globalThis as any).document = installDocument(rebuilt.elements);
    const secondHud = new HUD(first.scene, first.player, {});
    secondHud._actionFabIntroShown = true;
    secondHud.update();

    expect(rebuilt.elements.get('hud-cash').textContent).toContain('100');
    expect(rebuilt.elements.get('hud-fuel-num').textContent).toBe('60');
    expect(rebuilt.elements.get('hud-hull-num').textContent).toBe('80');
    secondHud.destroy();
  });
});
