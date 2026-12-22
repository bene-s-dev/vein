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

import { BaseSystem, MARS_HANGAR_TIERS } from './BaseSystem.js';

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
      { tier: 1, name: 'Exo-Servicebasis I', fuelSpeed: 6, repairSpeed: 12, cost: 0 },
      { tier: 2, name: 'Druckluft-Servicebasis II', fuelSpeed: 14, repairSpeed: 28, cost: 18000 },
      { tier: 3, name: 'Ares-Quantenwerkstatt III', fuelSpeed: 28, repairSpeed: 56, cost: 75000 }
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
      cash: 20000,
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
    expect(lastOpenedContent).toContain('18.000');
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
