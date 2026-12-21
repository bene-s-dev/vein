import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: {
    playClick: vi.fn(),
    playPurchase: vi.fn(),
    playFurnace: vi.fn(),
    playCoalFeed: vi.fn()
  }
}));
vi.mock('../IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  COMPONENT_ICONS: {},
  oreIcon: () => '',
  ORE_COLORS: {},
  REFINED_ORE_DATA: {},
  getRefinedOreName: (k: string) => `${k}-Barren`,
  refinedItemIcon: () => '',
  itemDisplayIcon: () => '',
  drillerVehicleIcon: () => ''
}));
vi.mock('../OreInfoModal.js', () => ({ showOreInfoModal: vi.fn() }));
vi.mock('../MissionsProgressModal.js', () => ({ INSURANCE_PLANS: [] }));
vi.mock('../MenuShell.js', () => ({
  renderBaseTerminalBar: () => '',
  bindBaseTerminalBar: vi.fn(),
  wrapWithSideRail: (_a: string, b: string) => b,
  showInGameConfirm: vi.fn()
}));
vi.mock('./BurnerFireRenderer.js', () => ({ startBurnerFireLoop: vi.fn() }));

import { applyRefineryModalMixin } from './RefineryModal.js';

function createRefineryHost() {
  class Host {
    scene = { hud: { update: vi.fn() }, events: { emit: vi.fn() } };
    player: any = {
      cash: 5000,
      cargo: ['iron'],
      factoryProducts: {},
      isCargoFull: false
    };
    depot: any = { ores: {}, products: {}, capacity: 2, tier: 1 };
    refinery: any = {
      queue: [
        { id: 's1', isProduct: false, ore: 'coal', name: 'Kohle', durationMs: 5000, remainingMs: 4000, value: 10 },
        { id: 's2', isProduct: false, ore: 'iron', name: 'Eisen', durationMs: 5000, remainingMs: 5000, value: 20 },
        { id: 's3', isProduct: false, ore: 'copper', name: 'Kupfer', durationMs: 5000, remainingMs: 5000, value: 15 }
      ],
      finished: [
        { id: 'f1', isProduct: false, ore: 'iron', name: 'Eisen-Barren', value: 50 },
        { id: 'f2', isProduct: true, productId: 'iron_tube', name: 'Stahl-Rohr', value: 120 },
        { id: 'f3', isProduct: false, ore: 'copper', name: 'Kupfer-Barren', value: 40 }
      ],
      lastTimestamp: Date.now(),
      fuelCoal: 2,
      furnaceTier: 1,
      machineTier: 1,
      smeltSlots: 1,
      craftSlots: 1
    };
    getDepotCapacity() {
      return this.depot.capacity;
    }
    getDepotTotalCount() {
      const o = Object.values(this.depot.ores as Record<string, number>).reduce((s, v) => s + v, 0);
      const p = Object.values(this.depot.products as Record<string, number>).reduce((s, v) => s + v, 0);
      return o + p;
    }
    updateBuildingVisuals = vi.fn();
    renderRefineryModalBody = vi.fn();
  }
  applyRefineryModalMixin(Host);
  return new Host() as any;
}

describe('RefineryModal – Formatierung, Warteschlange & Depot-Transfer', () => {
  it('formatiert Zeiten und Countdown-Uhren sauber', () => {
    const host = createRefineryHost();
    expect(host.formatRefineryTime(0)).toBe('0s');
    expect(host.formatRefineryTime(4500)).toBe('5s');
    expect(host.formatRefineryTime(65000)).toBe('1m 05s');
    expect(host.formatRefineryClock(0)).toBe('00:00');
    expect(host.formatRefineryClock(65000)).toBe('01:05');
  });

  it('verschiebt nur wartende Aufträge (nicht aktive Slots) und erstattet bei Abbruch Material & Kohle', () => {
    const host = createRefineryHost();
    // s1 ist aktiv (smeltSlots = 1), s2 und s3 warten -> s3 nach oben verschieben
    host.moveRefineryQueueItem('smelt', 's3', -1);
    expect(host.refinery.queue.map((j: any) => j.id)).toEqual(['s1', 's3', 's2']);

    // s2 abbrechen -> 1x Kohle in Brennkammer und 1x iron in cargo erstattet
    host.cancelRefineryQueueItem('s2');
    expect(host.refinery.queue.map((j: any) => j.id)).toEqual(['s1', 's3']);
    expect(host.refinery.fuelCoal).toBe(3);
    expect(host.player.cargo).toEqual(['iron', 'iron']);
  });

  it('überträgt fertige Waren bis zur Depot-Kapazität und belässt den Überhang in refinery.finished', () => {
    const host = createRefineryHost();
    host.transferFinishedToStorage();

    expect(host.depot.products.bar_iron).toBe(1);
    expect(host.depot.products.iron_tube).toBe(1);
    expect(host.refinery.finished).toHaveLength(1);
    expect(host.refinery.finished[0].id).toBe('f3');
  });

  it('migriert bei loadRefinerySaveData fehlendes furnaceTier aus machineTier', () => {
    const host = createRefineryHost();
    host.loadRefinerySaveData({
      fuelCoal: 5,
      machineTier: 3,
      smeltSlots: 2,
      craftSlots: 1,
      queue: [],
      finished: [],
      lastTimestamp: Date.now()
    });
    expect(host.refinery.machineTier).toBe(3);
    expect(host.refinery.furnaceTier).toBe(3);
    expect(host.refinery.smeltSlots).toBe(2);
  });
});
