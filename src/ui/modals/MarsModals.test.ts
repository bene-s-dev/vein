import { describe, it, expect, afterEach, vi } from 'vitest';
import { applyMarsModalsMixin } from './MarsModals.js';
import { MARS_FACTORY_SLOT_UPGRADES, MARS_REFINED_ORES } from '../../config/baseConfig.js';

class MockBaseSystem {
  player: {
    cargo: string[];
    waterSamples: number;
    cash: number;
    factoryProducts: Record<string, number>;
    components: Record<string, number>;
    stats: { totalCashEarned: number };
    discoverProduct?: (key: string) => void;
  };
  scene: {
    events: { emit: ReturnType<typeof vi.fn> };
    hud?: { update: ReturnType<typeof vi.fn> };
  };
  depot: { ores: Record<string, number> };
  earthDepotOres: Record<string, number>;
  marsDepotOres: Record<string, number>;
  marsDepotProducts: Record<string, number>;
  earthDepotWaterSamples: number;
  marsDepotWaterSamples: number;
  marsFactory: {
    queue: any[];
    finished: any[];
    output: Record<string, number>;
    fuelCoal: number;
    machineTier: number;
    smeltSlots: number;
    craftSlots: number;
    lastTimestamp: number;
  };
  activeMarsMarketTab: string;
  modalBodyEl: HTMLElement | null;
  lastModalContent: string;

  declare getAvailableTransitOres: (isEarthDeparture: boolean) => Record<string, number>;
  declare applyRocketManifestSelection: (isEarthDeparture: boolean) => void;
  declare processMarsFactory: (now?: number) => number;
  declare getAvailableMarsMaterial: (key: string) => number;
  declare openMarsMarketModal: (tab?: string | null) => void;
  declare buyMarsFactorySlot: (line: string) => void;

  constructor(opts?: {
    cargo?: string[];
    waterSamples?: number;
    cash?: number;
    depotOres?: Record<string, number>;
    earthDepotOres?: Record<string, number>;
    marsDepotOres?: Record<string, number>;
    marsDepotProducts?: Record<string, number>;
    factoryProducts?: Record<string, number>;
    components?: Record<string, number>;
    marsFactory?: Partial<MockBaseSystem['marsFactory']>;
  }) {
    this.player = {
      cargo: opts?.cargo ?? [],
      waterSamples: opts?.waterSamples ?? 0,
      cash: opts?.cash ?? 0,
      factoryProducts: opts?.factoryProducts ?? {},
      components: opts?.components ?? {},
      stats: { totalCashEarned: 0 }
    };
    this.scene = {
      events: { emit: vi.fn() },
      hud: { update: vi.fn() }
    };
    this.depot = { ores: opts?.depotOres ?? {} };
    this.earthDepotOres = opts?.earthDepotOres ?? {};
    this.marsDepotOres = opts?.marsDepotOres ?? {};
    this.marsDepotProducts = opts?.marsDepotProducts ?? {};
    this.earthDepotWaterSamples = 0;
    this.marsDepotWaterSamples = 0;
    this.marsFactory = {
      queue: [],
      finished: [],
      output: {},
      fuelCoal: 0,
      machineTier: 1,
      smeltSlots: 1,
      craftSlots: 1,
      lastTimestamp: 1000,
      ...(opts?.marsFactory ?? {})
    };
    this.activeMarsMarketTab = 'ores';
    this.modalBodyEl = null;
    this.lastModalContent = '';
  }

  openModal(_title: string, content: string) {
    this.lastModalContent = content;
  }

  getAvailableCompCount(key: string): number {
    return this.player.components[key] || 0;
  }

  consumeComponent(key: string, count: number) {
    this.player.components[key] = Math.max(0, (this.player.components[key] || 0) - count);
  }

  renderMarsFactoryModalBody() {
    // no-op for unit tests
  }
}

applyMarsModalsMixin(MockBaseSystem);

describe('MarsModals Earth→Mars rocket manifest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getAvailableTransitOres(true) reads from player.cargo + depot.ores and migrates legacy earthDepotOres', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal', 'coal', 'iron'],
      depotOres: { coal: 3, gold: 2 },
      earthDepotOres: { coal: 4, diamond: 1 }
    });

    const available = sys.getAvailableTransitOres(true);

    expect(available).toEqual({
      coal: 9,
      iron: 1,
      gold: 2,
      diamond: 1
    });
    // Legacy earthDepotOres must be merged into depot.ores and cleared
    expect(sys.depot.ores).toEqual({
      coal: 7,
      gold: 2,
      diamond: 1
    });
    expect(sys.earthDepotOres).toEqual({});
  });

  it('applyRocketManifestSelection(true) moves unselected Earth cargo into depot.ores and loads selected ores into player.cargo', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal', 'coal', 'iron'],
      depotOres: { coal: 5, gold: 4 },
      earthDepotOres: { silver: 2 }
    });

    const mockInputs = [
      { dataset: { key: 'coal', max: '7' }, value: '2' },
      { dataset: { key: 'iron', max: '1' }, value: '0' },
      { dataset: { key: 'gold', max: '4' }, value: '3' },
      { dataset: { key: 'silver', max: '2' }, value: '1' }
    ];

    vi.stubGlobal('document', {
      querySelectorAll: () => mockInputs
    });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual(['coal', 'coal', 'gold', 'gold', 'gold', 'silver']);
    expect(sys.depot.ores).toEqual({
      coal: 5,
      iron: 1,
      gold: 1,
      silver: 1
    });
    expect(sys.earthDepotOres).toEqual({});
  });
});

describe('MarsModals B8 & B9 – Mars factory slots & refined goods market', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('MARS_FACTORY_SLOT_UPGRADES has Mars-scaled prices (>= 150,000 €) and component costs', () => {
    for (const line of [MARS_FACTORY_SLOT_UPGRADES.smelt, MARS_FACTORY_SLOT_UPGRADES.craft]) {
      expect(line).toHaveLength(2);
      for (const upgrade of line) {
        expect(upgrade.cost).toBeGreaterThanOrEqual(150000);
        expect(upgrade.costCash).toBeGreaterThanOrEqual(150000);
        expect(upgrade.costCash).toBe(upgrade.cost);
        expect(Object.keys(upgrade.costComp || {}).length).toBeGreaterThan(0);
      }
    }
    expect(MARS_FACTORY_SLOT_UPGRADES.smelt[0]).toMatchObject({
      slot: 2,
      costCash: 180000,
      costComp: { mars_basalt_fiber: 2 }
    });
    expect(MARS_FACTORY_SLOT_UPGRADES.smelt[1]).toMatchObject({
      slot: 3,
      costCash: 650000,
      costComp: { mars_andesit_plate: 2 }
    });
    expect(MARS_FACTORY_SLOT_UPGRADES.craft[0]).toMatchObject({
      slot: 2,
      costCash: 280000,
      costComp: { mars_basalt_fiber: 2 }
    });
    expect(MARS_FACTORY_SLOT_UPGRADES.craft[1]).toMatchObject({
      slot: 3,
      costCash: 950000,
      costComp: { mars_olivin_lens: 2 }
    });
  });

  it('buyMarsFactorySlot enforces Mars-scaled cash and component costs', () => {
    vi.stubGlobal('document', { getElementById: () => null });
    const sys = new MockBaseSystem({
      cash: 200000,
      components: { mars_basalt_fiber: 1 }
    });

    // Missing 1x mars_basalt_fiber -> should not upgrade
    sys.buyMarsFactorySlot('smelt');
    expect(sys.marsFactory.smeltSlots).toBe(1);
    expect(sys.player.cash).toBe(200000);

    // Add missing component -> upgrade succeeds
    sys.player.components.mars_basalt_fiber = 2;
    sys.buyMarsFactorySlot('smelt');
    expect(sys.marsFactory.smeltSlots).toBe(2);
    expect(sys.player.cash).toBe(20000);
    expect(sys.player.components.mars_basalt_fiber).toBe(0);
  });

  it('processMarsFactory deposits finished Mars refined bars into marsDepotProducts so they are sellable at Mars Market without leaking into Earth factoryProducts', () => {
    const sys = new MockBaseSystem({
      cash: 0,
      marsFactory: {
        lastTimestamp: 1000,
        output: { bar_mars_andesit: 1 }, // legacy output
        queue: [
          {
            id: 'mf_1',
            type: 'refine',
            productId: 'bar_mars_basalt',
            productKey: 'bar_mars_basalt',
            name: MARS_REFINED_ORES.bar_mars_basalt.name,
            durationMs: 5000,
            remainingMs: 5000
          }
        ]
      },
      factoryProducts: { bar_mars_olivin: 1 } // legacy leaked Earth factoryProducts entry
    });

    const finished = sys.processMarsFactory(7000);
    expect(finished).toBe(1);
    expect(sys.marsDepotProducts.bar_mars_basalt).toBe(1);
    // Must not leak newly refined bar into Earth factoryProducts
    expect(sys.player.factoryProducts.bar_mars_basalt).toBeUndefined();
    expect(sys.getAvailableMarsMaterial('bar_mars_basalt')).toBe(1);

    // Open Mars Market on 'goods' tab with mocked sell-all button
    let sellAllHandler: (() => void) | null = null;
    vi.stubGlobal('document', {
      getElementById: (id: string) =>
        id === 'btn-mars-sell-all'
          ? { addEventListener: (_ev: string, fn: () => void) => { sellAllHandler = fn; } }
          : null
    });

    sys.openMarsMarketModal('goods');

    // Legacy marsFactory.output and player.factoryProducts Mars bars migrated cleanly into marsDepotProducts
    expect(sys.marsDepotProducts).toEqual({
      bar_mars_basalt: 1,
      bar_mars_andesit: 1,
      bar_mars_olivin: 1
    });
    expect(sys.marsFactory.output.bar_mars_andesit).toBeUndefined();
    expect(sys.player.factoryProducts.bar_mars_olivin).toBeUndefined();
    expect(sys.lastModalContent).toContain(MARS_REFINED_ORES.bar_mars_basalt.name);

    // Trigger "Alles verkaufen" and verify exact configured payout
    expect(sellAllHandler).not.toBeNull();
    sellAllHandler!();

    const expectedRevenue =
      MARS_REFINED_ORES.bar_mars_basalt.value +
      MARS_REFINED_ORES.bar_mars_andesit.value +
      MARS_REFINED_ORES.bar_mars_olivin.value;
    expect(sys.player.cash).toBe(expectedRevenue);
    expect(sys.marsDepotProducts.bar_mars_basalt).toBe(0);
    expect(sys.marsDepotProducts.bar_mars_andesit).toBe(0);
    expect(sys.marsDepotProducts.bar_mars_olivin).toBe(0);
  });
});
