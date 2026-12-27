import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('./SoundEffects.js', () => ({
  soundFx: {
    stopAllLoops: vi.fn(),
    playClick: vi.fn(),
    playError: vi.fn(),
    playPurchase: vi.fn(),
    playUpgrade: vi.fn()
  }
}));
vi.mock('../ui/IconHelper.js', () => ({
  icon: vi.fn(() => ''),
  refreshIcons: vi.fn()
}));
vi.mock('../ui/MenuShell.js', () => ({
  renderBaseTerminalBar: vi.fn(() => ''),
  bindBaseTerminalBar: vi.fn(),
  wrapWithSideRail: vi.fn((bar: string, content: string) => `${bar}${content}`),
  showInGameConfirm: vi.fn()
}));
vi.mock('../ui/ModalManager.js', () => ({
  notifyModalClosed: vi.fn(),
  closeActiveModal: vi.fn(),
  isModalActive: vi.fn(() => false)
}));

import { BaseSystem, MARS_HANGAR_TIERS, MAX_TUBE_CAPACITY_BONUS, DEPOT_TIERS, MARS_DEPOT_TIERS } from './BaseSystem.js';

describe('BaseSystem – Bereinigung im Lebenszyklus', () => {
  const origDocument = (globalThis as any).document;

  afterEach(() => {
    if (origDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = origDocument;
  });

  it('entfernt Modal- und visibilitychange-Listener in destroy()', () => {
    const modalAdd = vi.fn();
    const modalRemove = vi.fn();
    const modalEl = { addEventListener: modalAdd, removeEventListener: modalRemove };
    const docAdd = vi.fn();
    const docRemove = vi.fn();
    (globalThis as any).document = {
      hidden: false,
      addEventListener: docAdd,
      removeEventListener: docRemove
    };

    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).modalEl = modalEl;
    (bs as any)._modalListeners = [];
    (bs as any)._visibilityHandler = null;
    (bs as any)._postUpdateHandler = null;
    (bs as any)._modalCooldownTimer = undefined;
    (bs as any).refineryUiInterval = null;
    (bs as any).marsFactoryUiInterval = null;
    (bs as any).scene = { events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } };
    (bs as any).refinery = null;

    bs.initEvents();

    // 7 blockEvents + 1 click auf dem Modal, 1 visibilitychange auf document
    expect(modalAdd).toHaveBeenCalledTimes(8);
    expect(docAdd).toHaveBeenCalledWith('visibilitychange', expect.any(Function));

    bs.destroy();

    expect(modalRemove).toHaveBeenCalledTimes(8);
    expect(docRemove).toHaveBeenCalledWith('visibilitychange', expect.any(Function));

    // idempotent: zweiter destroy entfernt nichts erneut
    bs.destroy();
    expect(modalRemove).toHaveBeenCalledTimes(8);
    expect(docRemove).toHaveBeenCalledTimes(1);
  });

  it('exportiert Mars-Hangar-Stufen und speichert/lädt marsHangarTier unabhängig vom Erd-Hangar', () => {
    expect(MARS_HANGAR_TIERS).toEqual([
      { tier: 1, name: 'Exo-Servicebasis I', fuelSpeed: 300, repairSpeed: 450, cost: 0 },
      { tier: 2, name: 'Druckluft-Servicebasis II', fuelSpeed: 900, repairSpeed: 1400, cost: 180000 },
      { tier: 3, name: 'Ares-Quantenwerkstatt III', fuelSpeed: 2800, repairSpeed: 4200, cost: 650000 }
    ]);

    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).hangarTier = 7;
    (bs as any).marsHangarTier = 1;
    bs.loadMarsSaveData({ marsHangarTier: 3 });

    expect((bs as any).marsHangarTier).toBe(3);
    expect((bs as any).hangarTier).toBe(7);
    expect(bs.getMarsSaveData().marsHangarTier).toBe(3);

    bs.loadMarsSaveData({ marsHangarTier: 99 });
    expect((bs as any).marsHangarTier).toBe(3);
  });

  it('führt den Upgrade-Klick im Exo-Hangar aus (Geldabzug, Tier-Update, Speichern/Laden)', () => {
    let upgradeClickHandler: (() => void) | null = null;
    const upgradeButton = {
      addEventListener: vi.fn((event: string, handler: () => void) => {
        if (event === 'click') upgradeClickHandler = handler;
      })
    };
    (globalThis as any).document = {
      getElementById: (id: string) => (id === 'btn-upgrade-mars-hangar' ? upgradeButton : null)
    };

    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).scene = {
      events: { emit: vi.fn() },
      hud: { update: vi.fn() }
    };
    (bs as any).player = {
      cash: 182000,
      marsVictoryAwarded: false,
      gadgets: {},
      cargo: [],
      maxCargo: 12,
      waterSamples: 0
    };
    (bs as any).marsHangarTier = 1;
    (bs as any).marsDepotBuilt = false;
    (bs as any).marsDepotTier = 1;
    (bs as any).marsFactory = {
      queue: [],
      finished: [],
      output: {},
      fuelCoal: 0,
      machineTier: 1,
      smeltSlots: 1,
      craftSlots: 1,
      lastTimestamp: Date.now()
    };
    (bs as any).modalBodyEl = null;
    (bs as any).renderVehiclePaintCard = vi.fn(() => '');
    (bs as any).renderDrillerUpgradeCards = vi.fn(() => '');
    (bs as any).bindDrillerMountHandlers = vi.fn();
    (bs as any).bindVehiclePaintHandlers = vi.fn();
    let lastOpenedContent = '';
    (bs as any).openModal = vi.fn((_title: string, content: string) => {
      lastOpenedContent = content;
      (bs as any).modalBodyEl = null;
    });

    (bs as any).openMarsHangarModal('workshop');
    expect(lastOpenedContent).toContain('btn-upgrade-mars-hangar');
    expect(lastOpenedContent).toContain('180.000');
    expect(upgradeClickHandler).not.toBeNull();

    upgradeClickHandler!();

    expect((bs as any).player.cash).toBe(2000);
    expect((bs as any).marsHangarTier).toBe(2);
    expect((bs as any).getMarsSaveData().marsHangarTier).toBe(2);

    const reloaded = Object.create(BaseSystem.prototype) as BaseSystem;
    (reloaded as any).scene = { events: { emit: vi.fn() } };
    (reloaded as any).loadMarsSaveData((bs as any).getMarsSaveData());
    expect((reloaded as any).marsHangarTier).toBe(2);
  });
});

describe('BaseSystem – Förder-Schacht-Kapazität (+40/Planet)', () => {
  it('kappt den Förder-Schacht-Bonus pro Planet auf +40 (max. 2 gebaute Stationen)', () => {
    expect(MAX_TUBE_CAPACITY_BONUS).toBe(40);
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).subsurfaceStations = [
      { id: 'e1', type: 'pneumatic', isBuilt: true, planet: 'earth', gx: 1, gy: 10 },
      { id: 'e2', type: 'tube', isBuilt: true, planet: 'earth', gx: 2, gy: 10 },
      { id: 'e3', type: 'pneumatic', isBuilt: true, planet: 'earth', gx: 3, gy: 10 },
      { id: 'e_unbuilt', type: 'tube', isBuilt: false, planet: 'earth', gx: 4, gy: 10 },
      { id: 'e_fuel', type: 'fuel', isBuilt: true, planet: 'earth', gx: 5, gy: 10 },
      { id: 'e_rep', type: 'repeater', isBuilt: true, planet: 'earth', gx: 6, gy: 10 },
      { id: 'm1', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 1, gy: 10 },
      { id: 'm2', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 2, gy: 10 },
      { id: 'm3', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 3, gy: 10 }
    ];

    expect(bs.getPneumaticCapacityBonus('earth')).toBe(40);
    expect(bs.getPneumaticCapacityBonus('mars')).toBe(40);

    (bs as any).subsurfaceStations = (bs as any).subsurfaceStations.filter((s: any) => s.id !== 'e3');
    expect(bs.getPneumaticCapacityBonus('earth')).toBe(40);
    (bs as any).subsurfaceStations = (bs as any).subsurfaceStations.filter((s: any) => s.id !== 'e2');
    expect(bs.getPneumaticCapacityBonus('earth')).toBe(20);
    expect(bs.getPneumaticCapacityBonus('mars')).toBe(40);
  });

  it('leitet die Depot-Kapazität aus Stufe + gedeckeltem Stationsbonus ab (Erde/Mars)', () => {
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).subsurfaceStations = [
      { id: 'e1', type: 'pneumatic', isBuilt: true, planet: 'earth', gx: 1, gy: 10 },
      { id: 'e2', type: 'pneumatic', isBuilt: true, planet: 'earth', gx: 2, gy: 10 },
      { id: 'e3', type: 'pneumatic', isBuilt: true, planet: 'earth', gx: 3, gy: 10 },
      { id: 'm1', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 1, gy: 10 },
      { id: 'm2', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 2, gy: 10 },
      { id: 'm3', type: 'pneumatic', isBuilt: true, planet: 'mars', gx: 3, gy: 10 }
    ];
    (bs as any).depot = { tier: 10, capacity: DEPOT_TIERS[9].capacity, ores: {}, products: {}, currentTab: 'ores' };
    (bs as any).marsDepotTier = 5;

    expect(bs.getDepotCapacity('earth')).toBe(DEPOT_TIERS[9].capacity + 40);
    expect(bs.getDepotCapacity('mars')).toBe(MARS_DEPOT_TIERS[4].capacity + 40);

    (bs as any).depot.tier = 3;
    expect(bs.getDepotCapacity('earth')).toBe(DEPOT_TIERS[2].capacity + 40);
    (bs as any).marsDepotTier = 2;
    expect(bs.getDepotCapacity('mars')).toBe(MARS_DEPOT_TIERS[1].capacity + 40);
  });

  it('schreibt das tote Feld marsDepotCapacityBonus nicht mehr in den Mars-Save und ignoriert es beim Laden', () => {
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).loadMarsSaveData({ marsDepotCapacityBonus: 999, marsDepotTier: 2 });
    const save = (bs as any).getMarsSaveData();

    expect(save).not.toHaveProperty('marsDepotCapacityBonus');
    expect((bs as any).marsDepotCapacityBonus).toBeUndefined();
    expect((bs as any).marsDepotTier).toBe(2);
  });
});

describe('BaseSystem – Live-Modal-Aktualisierung bei Hintergrund-Events', () => {
  it('aktualisiert offenes Markt-Modal bei Cash-Event und behält die Scroll-Position', () => {
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    const emit = vi.fn();
    const hudUpdate = vi.fn();
    const scrollHost = { scrollTop: 185 };
    (bs as any).scene = { events: { emit }, hud: { update: hudUpdate } };
    (bs as any).modalEl = { style: { display: 'flex' }, contains: () => false };
    (bs as any).modalBodyEl = { querySelector: () => scrollHost, scrollTop: 0 };
    bs.activeBuildingModalId = 'market';
    (bs as any).openMarketModal = vi.fn(() => {
      expect(bs._isLiveModalRefresh).toBe(true);
      scrollHost.scrollTop = 0; // simuliert Neu-Render
    });

    bs.refreshActiveModalOnEvent('cash');

    expect(emit).toHaveBeenCalledWith('base_ui_state_changed', { reason: 'cash' });
    expect(hudUpdate).toHaveBeenCalledTimes(1);
    expect((bs as any).openMarketModal).toHaveBeenCalledTimes(1);
    expect(scrollHost.scrollTop).toBe(185);
    expect(bs._isLiveModalRefresh).toBe(false);
  });

  it('ignoriert nicht betroffene Modals und aktualisiert Drohnen-/Kraftwerk-Modals gezielt', () => {
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    (bs as any).scene = { events: { emit: vi.fn() }, hud: { update: vi.fn() } };
    (bs as any).modalEl = { style: { display: 'flex' }, contains: () => false };
    (bs as any).modalBodyEl = { querySelector: () => null, scrollTop: 0 };
    (bs as any).openMarsLabModal = vi.fn();
    (bs as any).openDroneModal = vi.fn();
    (bs as any).openPowerplantModal = vi.fn();

    bs.activeBuildingModalId = 'mars_lab';
    bs.refreshActiveModalOnEvent('drone');
    expect((bs as any).openMarsLabModal).not.toHaveBeenCalled();

    bs.activeBuildingModalId = 'drone_hangar';
    bs.refreshActiveModalOnEvent('drone');
    expect((bs as any).openDroneModal).toHaveBeenCalledTimes(1);

    bs.activeBuildingModalId = 'powerplant';
    bs.refreshActiveModalOnEvent('cash');
    expect((bs as any).openPowerplantModal).toHaveBeenCalledTimes(1);
  });

  it('unterbricht keine laufende Texteingabe in einem offenen Modal', () => {
    const bs = Object.create(BaseSystem.prototype) as BaseSystem;
    const fakeInput = { tagName: 'INPUT' };
    const origDoc = (globalThis as any).document;
    (globalThis as any).document = { activeElement: fakeInput };
    try {
      (bs as any).scene = { events: { emit: vi.fn() }, hud: { update: vi.fn() } };
      (bs as any).modalEl = { style: { display: 'flex' }, contains: (el: unknown) => el === fakeInput };
      (bs as any).modalBodyEl = { querySelector: () => null, scrollTop: 0 };
      bs.activeBuildingModalId = 'rocket_base';
      (bs as any).openRocketBaseModal = vi.fn();

      bs.refreshActiveModalOnEvent('cash');
      expect((bs as any).openRocketBaseModal).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).document = origDoc;
    }
  });
});
