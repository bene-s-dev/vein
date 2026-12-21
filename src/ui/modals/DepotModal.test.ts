import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: {
    playClick: vi.fn(),
    playPurchase: vi.fn(),
    playUpgrade: vi.fn(),
    stopAllLoops: vi.fn()
  }
}));
vi.mock('../IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  COMPONENT_ICONS: {},
  oreIcon: () => '',
  ORE_COLORS: {},
  REFINED_ORE_DATA: {},
  getRefinedOreName: (k: string) => k,
  refinedItemIcon: () => '',
  itemDisplayIcon: () => '',
  drillerVehicleIcon: () => ''
}));
vi.mock('../OreInfoModal.js', () => ({
  showOreInfoModal: vi.fn(),
  showGoodsInfoModal: vi.fn()
}));
vi.mock('../MissionsProgressModal.js', () => ({ INSURANCE_PLANS: [] }));
vi.mock('../MenuShell.js', () => ({
  renderBaseTerminalBar: () => '',
  bindBaseTerminalBar: vi.fn(),
  wrapWithSideRail: (_a: string, b: string) => b,
  showInGameConfirm: vi.fn()
}));

import { applyDepotModalMixin } from './DepotModal.js';
import { DEPOT_TIERS } from '../../config/baseConfig.js';

function createDepotHost() {
  class Host {
    scene = { hud: { update: vi.fn() }, events: { emit: vi.fn() } };
    player: any = {
      cash: 10000,
      cargo: ['coal', 'iron', 'bar_iron', 'copper'],
      factoryProducts: { iron_tube: 2 },
      components: { iron_tube: 5, bronze_gear: 5 },
      maxCargo: 6,
      get freeCargoSlots() {
        return Math.max(0, this.maxCargo - this.cargo.length);
      },
      get isCargoFull() {
        return this.cargo.length >= this.maxCargo;
      }
    };
    depot: any = {
      ores: { coal: 2 },
      products: { bar_copper: 1 },
      capacity: 6,
      tier: 1
    };
    modalEl = null;
    modalTitleEl = null;
    modalBodyEl = null;
    getDepotCapacity() {
      return this.depot.capacity;
    }
    getDepotTotalCount() {
      const o = Object.values(this.depot.ores as Record<string, number>).reduce((s, v) => s + v, 0);
      const p = Object.values(this.depot.products as Record<string, number>).reduce((s, v) => s + v, 0);
      return o + p;
    }
    getDepotTotalValue() {
      return 0;
    }
    updateBuildingVisuals = vi.fn();
  }
  applyDepotModalMixin(Host);
  return new Host() as any;
}

describe('DepotModal – Lager-Transfer & Ausbau-Logik', () => {
  it('lagert mit depositAllOres nur Roherze bis zur Kapazitätsgrenze ein und belässt Barren im Frachtraum', () => {
    const host = createDepotHost();
    // Depot hat 3 belegt (2 coal + 1 bar_copper), Kapazität 6 -> 3 Plätze frei
    // Cargo hat ['coal', 'iron', 'bar_iron', 'copper'] -> 3 Roherze + 1 Barren
    host.depositAllOres();

    expect(host.player.cargo).toEqual(['bar_iron']);
    expect(host.depot.ores.coal).toBe(3);
    expect(host.depot.ores.iron).toBe(1);
    expect(host.depot.ores.copper).toBe(1);
  });

  it('überträgt Produkte aus factoryProducts und bar_* aus cargo ins Depot bis Kapazitätsgrenze', () => {
    const host = createDepotHost();
    // 3 Plätze frei -> 2 iron_tube aus factoryProducts + 1 bar_iron aus cargo
    host.depositAllProducts();

    expect(host.player.factoryProducts.iron_tube).toBe(0);
    expect(host.depot.products.iron_tube).toBe(2);
    expect(host.depot.products.bar_iron).toBe(1);
    expect(host.player.cargo).toEqual(['coal', 'iron', 'copper']);
  });

  it('entnimmt Erze mit withdrawOre nur solange Platz im Bohrer-Frachtraum ist', () => {
    const host = createDepotHost();
    // maxCargo 6, aktuell 4 -> 2 freie Plätze
    host.withdrawOre('coal', 5);

    expect(host.depot.ores.coal).toBe(0);
    expect(host.player.cargo.filter((k: string) => k === 'coal')).toHaveLength(3);
  });

  it('baut das Depot aus und zieht Kosten ab, lehnt aber bei Geldmangel ab', () => {
    const host = createDepotHost();
    const tier2 = DEPOT_TIERS.find(t => t.tier === 2)!;

    host.player.cash = tier2.costCash - 1;
    host.upgradeDepot();
    expect(host.depot.tier).toBe(1);

    host.player.cash = tier2.costCash + 500;
    host.upgradeDepot();
    expect(host.depot.tier).toBe(2);
    expect(host.depot.capacity).toBe(tier2.capacity);
    expect(host.player.cash).toBe(500);
    expect(host.updateBuildingVisuals).toHaveBeenCalledTimes(1);
  });
});
