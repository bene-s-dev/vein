import { describe, it, expect, afterEach, vi } from 'vitest';
import { applyMarsModalsMixin } from './MarsModals.js';
import { MARS_FACTORY_SLOT_UPGRADES, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_BLUEPRINT_RESEARCH_COSTS } from '../../config/baseConfig.js';

class MockBaseSystem {
  player: {
    cargo: string[];
    waterSamples: number;
    cash: number;
    factoryProducts: Record<string, number>;
    components: Record<string, number>;
    stats: { totalCashEarned: number };
    maxCargo: number;
    gadgets: Record<string, number>;
    cargoItemCount?: number;
    cargoCount?: number;
    freeCargoSlots?: number;
    isCargoFull?: boolean;
    level: number;
    researchedDrillTier: number;
    researchedEngineTier: number;
    researchedTankTier: number;
    researchedHullTier: number;
    researchedCargoTier: number;
    researchedSensorTier: number;
    drillTier: number;
    engineTier: number;
    tankTier: number;
    hullTier: number;
    cargoTier: number;
    sensorTier: number;
    marsResearch?: Record<string, number>;
    discoverProduct?: (key: string) => void;
  };
  scene: {
    events: { emit: ReturnType<typeof vi.fn> };
    hud?: { update: ReturnType<typeof vi.fn> };
  };
  depot: { ores: Record<string, number>; products: Record<string, number> };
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
  declare getTransitManifestItemInfo: (key: string) => any;
  declare applyRocketManifestSelection: (isEarthDeparture: boolean) => void;
  declare processMarsFactory: (now?: number) => number;
  declare getAvailableMarsMaterial: (key: string) => number;
  declare openMarsMarketModal: (tab?: string | null) => void;
  declare buyMarsFactorySlot: (line: string) => void;
  declare openMarsLabModal: () => void;
  declare getMarsBlueprintResearchState: (trackId: string) => any;
  declare researchMarsBlueprint: (trackId: string, targetTier: number) => any;
  declare getManifestCargoCapacity: () => number;
  declare renderRocketManifestSection: (isEarthDeparture: boolean) => string;
  declare setupRocketManifestListeners: (isEarthDeparture: boolean) => void;
  declare moveMarsDepotItem: (key: string, direction: string, count?: number) => void;
  declare openMarsDepotModal: () => void;
  declare renderMarsFactoryLine: (type: 'refine' | 'synthesize', catalog: Record<string, any>, isRefine: boolean) => string;

  marsDepotBuilt: boolean;

  constructor(opts?: {
    cargo?: string[];
    waterSamples?: number;
    cash?: number;
    depotOres?: Record<string, number>;
    depotProducts?: Record<string, number>;
    earthDepotOres?: Record<string, number>;
    marsDepotOres?: Record<string, number>;
    marsDepotProducts?: Record<string, number>;
    earthDepotWaterSamples?: number;
    marsDepotWaterSamples?: number;
    factoryProducts?: Record<string, number>;
    components?: Record<string, number>;
    marsFactory?: Partial<MockBaseSystem['marsFactory']>;
    maxCargo?: number;
    gadgets?: Record<string, number>;
    level?: number;
    researchedDrillTier?: number;
    researchedEngineTier?: number;
    researchedTankTier?: number;
    researchedHullTier?: number;
    researchedCargoTier?: number;
    researchedSensorTier?: number;
    drillTier?: number;
    engineTier?: number;
    tankTier?: number;
    hullTier?: number;
    cargoTier?: number;
    sensorTier?: number;
    marsResearch?: Record<string, number>;
  }) {
    this.player = {
      cargo: opts?.cargo ?? [],
      waterSamples: opts?.waterSamples ?? 0,
      cash: opts?.cash ?? 0,
      factoryProducts: opts?.factoryProducts ?? {},
      components: opts?.components ?? {},
      stats: { totalCashEarned: 0 },
      maxCargo: opts?.maxCargo ?? 12,
      gadgets: opts?.gadgets ?? {},
      level: opts?.level ?? 1,
      researchedDrillTier: opts?.researchedDrillTier ?? 1,
      researchedEngineTier: opts?.researchedEngineTier ?? 1,
      researchedTankTier: opts?.researchedTankTier ?? 1,
      researchedHullTier: opts?.researchedHullTier ?? 1,
      researchedCargoTier: opts?.researchedCargoTier ?? 1,
      researchedSensorTier: opts?.researchedSensorTier ?? 1,
      drillTier: opts?.drillTier ?? 1,
      engineTier: opts?.engineTier ?? 1,
      tankTier: opts?.tankTier ?? 1,
      hullTier: opts?.hullTier ?? 1,
      cargoTier: opts?.cargoTier ?? 1,
      sensorTier: opts?.sensorTier ?? 1,
      marsResearch: opts?.marsResearch
    };
    // Spiegelung der echten Player-Kapazitätsgetter inklusive Wasserproben
    Object.defineProperties(this.player, {
      cargoItemCount: {
        get() {
          return (this.gadgets?.fuel_canister || 0) + (this.gadgets?.repair_kit || 0) + (this.waterSamples || 0);
        }
      },
      cargoCount: {
        get() {
          return (this.cargo ? this.cargo.length : 0) + this.cargoItemCount;
        }
      },
      freeCargoSlots: {
        get() {
          return Math.max(0, (this.maxCargo || 12) - this.cargoCount);
        }
      },
      isCargoFull: {
        get() {
          return this.cargoCount >= (this.maxCargo || 12);
        }
      }
    });
    this.scene = {
      events: { emit: vi.fn() },
      hud: { update: vi.fn() }
    };
    this.depot = { ores: opts?.depotOres ?? {}, products: opts?.depotProducts ?? {} };
    this.earthDepotOres = opts?.earthDepotOres ?? {};
    this.marsDepotOres = opts?.marsDepotOres ?? {};
    this.marsDepotProducts = opts?.marsDepotProducts ?? {};
    this.marsDepotBuilt = true;
    this.earthDepotWaterSamples = opts?.earthDepotWaterSamples ?? 0;
    this.marsDepotWaterSamples = opts?.marsDepotWaterSamples ?? 0;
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

  formatRefineryClock(_ms: number): string {
    return '00:00';
  }
}

applyMarsModalsMixin(MockBaseSystem);

describe('MarsModals Earth→Mars rocket manifest', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('getAvailableTransitOres(true) reads player.cargo + depot.ores + depot.products and migrates legacy earthDepotOres', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal', 'coal', 'iron'],
      depotOres: { coal: 3, gold: 2 },
      depotProducts: { steel_beam: 2, bar_coal: 1 },
      earthDepotOres: { coal: 4, diamond: 1 }
    });

    const available = sys.getAvailableTransitOres(true);

    expect(available).toEqual({
      coal: 9,
      iron: 1,
      gold: 2,
      diamond: 1,
      steel_beam: 2,
      bar_coal: 1
    });
    // Legacy earthDepotOres must be merged into depot.ores and cleared
    expect(sys.depot.ores).toEqual({
      coal: 7,
      gold: 2,
      diamond: 1
    });
    expect(sys.depot.products).toEqual({
      steel_beam: 2,
      bar_coal: 1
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
    expect(sys.depot.products).toEqual({});
    expect(sys.earthDepotOres).toEqual({});
  });

  it('überträgt Earth→Mars Produkte ins Manifest und verschiebt Auswahl in den Frachtraum, Reste in depot.products', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      depotOres: { coal: 2 },
      depotProducts: { bar_coal: 3, steel_beam: 2 },
      maxCargo: 4
    });

    expect(sys.getAvailableTransitOres(true)).toEqual({
      coal: 2,
      bar_coal: 3,
      steel_beam: 2
    });

    const barInfo = sys.getTransitManifestItemInfo('bar_coal');
    const beamInfo = sys.getTransitManifestItemInfo('steel_beam');
    expect(barInfo).not.toBeNull();
    expect(beamInfo?.name).toBe('Stahlträger');
    const html = sys.renderRocketManifestSection(true);
    expect(html).toContain(barInfo.name);
    expect(html).toContain('Stahlträger');
    expect(html).toContain('data-key="bar_coal"');
    expect(html).toContain('data-key="steel_beam"');

    const inputs = [
      { dataset: { key: 'coal' }, value: '1' },
      { dataset: { key: 'bar_coal' }, value: '2' },
      { dataset: { key: 'steel_beam' }, value: '1' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual(['coal', 'bar_coal', 'bar_coal', 'steel_beam']);
    expect(sys.depot.ores).toEqual({ coal: 1 });
    expect(sys.depot.products).toEqual({ bar_coal: 1, steel_beam: 1 });
  });

  it('überträgt Mars→Earth Produkte und Wasserproben in den Frachtraum und legt Reste in die richtigen Buckets', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      maxCargo: 6,
      marsDepotOres: { basalt: 5, karbonat: 2 },
      marsDepotProducts: { bar_mars_basalt: 2, mars_basalt_fiber: 2 }
    });
    sys.marsDepotWaterSamples = 2;

    expect(sys.getAvailableTransitOres(false)).toEqual({
      basalt: 5,
      karbonat: 2,
      bar_mars_basalt: 2,
      mars_basalt_fiber: 2,
      tile_mars_water_sample: 2
    });

    const inputs = [
      { dataset: { key: 'basalt' }, value: '3' },
      { dataset: { key: 'bar_mars_basalt' }, value: '2' },
      { dataset: { key: 'tile_mars_water_sample' }, value: '1' },
      { dataset: { key: 'karbonat' }, value: '1' },
      { dataset: { key: 'mars_basalt_fiber' }, value: '0' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(false);

    expect(sys.player.cargo).toEqual(['basalt', 'basalt', 'basalt', 'bar_mars_basalt', 'bar_mars_basalt']);
    expect(sys.player.waterSamples).toBe(1);
    expect(sys.marsDepotOres).toEqual({ basalt: 2, karbonat: 2 });
    expect(sys.marsDepotProducts).toEqual({ mars_basalt_fiber: 2 });
    expect(sys.marsDepotWaterSamples).toBe(1);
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

  it('filtert unbekannte Frachtschlüssel im Manifest und rendert feindliche Mars-Fabrik-Auftragsnamen nicht', () => {
    const xss = '<img src=x onerror=alert(1)>';
    const sys = new MockBaseSystem({
      cargo: ['coal', xss],
      marsFactory: {
        queue: [
          {
            id: 'mf_x',
            type: 'refine',
            productId: 'bar_mars_basalt',
            productKey: 'bar_mars_basalt',
            name: xss,
            durationMs: 5000,
            remainingMs: 5000
          }
        ]
      }
    });

    expect((sys as any).getTransitManifestItemInfo(xss)).toBeNull();
    const manifest = (sys as any).renderRocketManifestSection(true);
    expect(manifest).not.toContain('<img src=x');
    expect(manifest).not.toContain('data-key="<img');
    expect(manifest).toContain('Kohle');

    const factoryHtml = (sys as any).renderMarsFactoryLine('refine', MARS_REFINED_ORES, true);
    expect(factoryHtml).not.toContain('<img src=x');
    expect(factoryHtml).toContain(MARS_REFINED_ORES.bar_mars_basalt.name);
  });
});


describe('MarsModals rocket manifest – Frachtraumkapazität', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('begrenzt Earth→Mars Auswahl auf maxCargo minus Gadget-Plätze und verliert/dupliziert keine Items', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal', 'coal', 'iron'],
      waterSamples: 1,
      depotOres: { coal: 5, gold: 4 },
      maxCargo: 4,
      gadgets: { fuel_canister: 1 } // 1 belegter Platz -> 3 freie Manifest-Plätze
    });
    sys.earthDepotWaterSamples = 1;
    expect(sys.getManifestCargoCapacity()).toBe(3);

    const inputs = [
      { dataset: { key: 'coal', available: '7', max: '3' }, value: '5' },
      { dataset: { key: 'iron', available: '1', max: '1' }, value: '1' },
      { dataset: { key: 'gold', available: '4', max: '3' }, value: '2' },
      { dataset: { key: 'tile_mars_water_sample', available: '2', max: '2' }, value: '2' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    // Reihenfolge der Inputs: coal wird auf 3 gekappt, danach ist kein Platz mehr.
    expect(sys.player.cargo).toEqual(['coal', 'coal', 'coal']);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.depot.ores).toEqual({ coal: 4, iron: 1, gold: 4 });
    expect(sys.earthDepotWaterSamples).toBe(2);
    expect(sys.player.cargo.length).toBeLessThanOrEqual(sys.getManifestCargoCapacity());
    // Erhaltung: 7 coal = 3 cargo + 4 depot, 2 samples = 0 + 2
    expect(sys.player.cargo.filter(k => k === 'coal').length + (sys.depot.ores.coal || 0)).toBe(7);
  });

  it('berücksichtigt Wasserproben innerhalb der Kapazität und erhält alle Bestände', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal', 'coal'],
      waterSamples: 1,
      depotOres: { coal: 5 },
      maxCargo: 3
    });
    sys.earthDepotWaterSamples = 1;

    const inputs = [
      { dataset: { key: 'coal', available: '7', max: '3' }, value: '2' },
      { dataset: { key: 'tile_mars_water_sample', available: '2', max: '2' }, value: '2' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual(['coal', 'coal']);
    expect(sys.player.waterSamples).toBe(1); // 1 von 2 Proben passt noch in den Frachtraum
    expect(sys.depot.ores).toEqual({ coal: 5 });
    expect(sys.earthDepotWaterSamples).toBe(1);
  });

  it('begrenzt Mars→Earth Transfers (Depot + Produkte + Wasserproben) auf maxCargo', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      maxCargo: 3,
      marsDepotOres: { basalt: 5, karbonat: 2 },
      marsDepotProducts: { bar_mars_basalt: 2 }
    });
    sys.marsDepotWaterSamples = 2;

    const inputs = [
      { dataset: { key: 'basalt', available: '5', max: '3' }, value: '5' },
      { dataset: { key: 'bar_mars_basalt', available: '2', max: '2' }, value: '2' },
      { dataset: { key: 'karbonat', available: '2', max: '2' }, value: '1' },
      { dataset: { key: 'tile_mars_water_sample', available: '2', max: '2' }, value: '2' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(false);

    expect(sys.player.cargo).toEqual(['basalt', 'basalt', 'basalt']);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.marsDepotOres).toEqual({ basalt: 2, karbonat: 2 });
    expect(sys.marsDepotProducts).toEqual({ bar_mars_basalt: 2 });
    expect(sys.marsDepotWaterSamples).toBe(2);
  });

  it('kappt das Manifest bei komplett durch Gadgets belegtem Frachtraum auf 0 Kapazität', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      maxCargo: 4,
      gadgets: { fuel_canister: 2, repair_kit: 2 },
      depotOres: { coal: 3 },
      depotProducts: { steel_beam: 2 }
    });
    sys.earthDepotWaterSamples = 1;

    expect(sys.getManifestCargoCapacity()).toBe(0);
    const html = sys.renderRocketManifestSection(true);
    expect(html).toContain('/ 0 Stk.');
    expect(html).toContain('data-max="0"');

    const inputs = [
      { dataset: { key: 'coal' }, value: '3' },
      { dataset: { key: 'steel_beam' }, value: '2' },
      { dataset: { key: 'tile_mars_water_sample' }, value: '1' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual([]);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.depot.ores).toEqual({ coal: 3 });
    expect(sys.depot.products).toEqual({ steel_beam: 2 });
    expect(sys.earthDepotWaterSamples).toBe(1);
  });

  it('ignoriert manipulierte Werte, unbekannte Keys und Prototype-Keys beim Anwenden', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      depotOres: { coal: 2 },
      depotProducts: { steel_beam: 1 },
      maxCargo: 10
    });
    const inputs = [
      { dataset: { key: 'coal', max: '9999' }, value: '9999' },
      { dataset: { key: 'steel_beam', max: '9999' }, value: '-5' },
      { dataset: { key: 'unknown_item', max: '9999' }, value: '9999' },
      { dataset: { key: '__proto__' }, value: '9999' },
      { dataset: { key: 'constructor' }, value: '9999' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual(['coal', 'coal']);
    expect(sys.depot.ores).toEqual({});
    expect(sys.depot.products).toEqual({ steel_beam: 1 });
  });

  it('summiert doppelte Manifest-Inputs für denselben Key und respektiert Bestand und Kapazität', () => {
    const sys = new MockBaseSystem({
      cargo: [],
      maxCargo: 4,
      depotOres: { coal: 3 },
      depotProducts: { steel_beam: 2 }
    });
    const inputs = [
      { dataset: { key: 'coal' }, value: '2' },
      { dataset: { key: 'coal' }, value: '2' },
      { dataset: { key: 'steel_beam' }, value: '2' },
      { dataset: { key: 'steel_beam' }, value: '1' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    // 2 coal + 1 coal (Bestand) + 1 steel_beam (Restkapazität) = 4
    expect(sys.player.cargo).toEqual(['coal', 'coal', 'coal', 'steel_beam']);
    expect(sys.depot.ores).toEqual({});
    expect(sys.depot.products).toEqual({ steel_beam: 1 });
  });

  it('zählt Wasserproben nicht doppelt in der Manifestkapazität und transferiert sie korrekt', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal'],
      waterSamples: 1,
      maxCargo: 3,
      gadgets: { fuel_canister: 1 },
      depotOres: { coal: 2 }
    });
    sys.earthDepotWaterSamples = 1;

    // 3 max - 1 Gadget = 2 Manifestplätze; die vorhandene Probe belegt darin einen Platz, wird aber nicht erneut abgezogen.
    expect(sys.getManifestCargoCapacity()).toBe(2);

    const inputs = [
      { dataset: { key: 'coal' }, value: '2' },
      { dataset: { key: 'tile_mars_water_sample' }, value: '1' }
    ];
    vi.stubGlobal('document', { querySelectorAll: () => inputs });

    sys.applyRocketManifestSelection(true);

    expect(sys.player.cargo).toEqual(['coal', 'coal']);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.depot.ores).toEqual({ coal: 1 });
    expect(sys.earthDepotWaterSamples).toBe(2);
    expect(sys.player.cargoCount).toBe(3);
    expect(sys.player.isCargoFull).toBe(true);
  });

  it('bewegt Wasserproben nur innerhalb der Frachtkapazität und blockiert Auslagerung bei vollem Frachtraum', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal'],
      waterSamples: 0,
      maxCargo: 2,
      gadgets: { fuel_canister: 1 },
      marsDepotWaterSamples: 2
    });
    sys.openMarsDepotModal = vi.fn();
    sys.marsDepotBuilt = true;

    // 1 Erz + 1 Gadget = voll -> keine Wasserprobe auslagerbar
    expect(sys.player.freeCargoSlots).toBe(0);
    expect(sys.player.isCargoFull).toBe(true);
    sys.moveMarsDepotItem('tile_mars_water_sample', 'withdraw', 1);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.marsDepotWaterSamples).toBe(2);

    // Erz entladen -> 1 Platz frei, Probe einlagern erlaubt
    sys.player.cargo = [];
    expect(sys.player.freeCargoSlots).toBe(1);
    sys.moveMarsDepotItem('tile_mars_water_sample', 'withdraw', 1);
    expect(sys.player.waterSamples).toBe(1);
    expect(sys.marsDepotWaterSamples).toBe(1);
    expect(sys.player.cargoCount).toBe(2);
    expect(sys.player.isCargoFull).toBe(true);

    // Frachtraum nun voll -> weitere Probe wird abgelehnt
    sys.moveMarsDepotItem('tile_mars_water_sample', 'withdraw', 1);
    expect(sys.player.waterSamples).toBe(1);
    expect(sys.marsDepotWaterSamples).toBe(1);

    // Zurückeinlagern gibt den Platz wieder frei
    sys.moveMarsDepotItem('tile_mars_water_sample', 'deposit', 1);
    expect(sys.player.waterSamples).toBe(0);
    expect(sys.marsDepotWaterSamples).toBe(2);
    expect(sys.player.freeCargoSlots).toBe(1);
  });

  it('rendert Manifest-Inputs mit Kapazitäts-Maxima und Kapazitätsanzeige', () => {
    const sys = new MockBaseSystem({
      cargo: ['coal'],
      depotOres: { coal: 4 },
      maxCargo: 4,
      gadgets: { fuel_canister: 2 } // 2 Plätze frei
    });
    const html = sys.renderRocketManifestSection(true);
    expect(html).toContain('data-available="5"');
    expect(html).toContain('data-max="2"');
    expect(html).toContain('max="2"');
    expect(html).toContain('/ 2 Stk.');
  });

  it('Plus/Max/All-Buttons respektieren die gemeinsame Frachtraumkapazität', () => {
    class FakeInput {
      dataset: Record<string, string>;
      value = '0';
      addEventListener = vi.fn();
      constructor(dataset: Record<string, string>) { this.dataset = dataset; }
    }
    const coal = new FakeInput({ key: 'coal', available: '5', max: '2' });
    const gold = new FakeInput({ key: 'gold', available: '5', max: '2' });
    const inputs = [coal, gold];
    const plusCoal = { dataset: { key: 'coal' } } as any;
    const plusGold = { dataset: { key: 'gold' } } as any;
    const maxGold = { dataset: { key: 'gold' } } as any;
    const selectAll = { onclick: null as any };
    const selectNone = { onclick: null as any };

    vi.stubGlobal('document', {
      querySelectorAll: (sel: string) => {
        if (sel === '.manifest-input') return inputs;
        if (sel === '.btn-manifest-plus') return [plusCoal, plusGold];
        if (sel === '.btn-manifest-max') return [maxGold];
        return [];
      },
      querySelector: (sel: string) => {
        if (sel.includes('coal')) return coal;
        if (sel.includes('gold')) return gold;
        return null;
      },
      getElementById: (id: string) => {
        if (id === 'btn-manifest-select-all') return selectAll;
        if (id === 'btn-manifest-select-none') return selectNone;
        return null;
      }
    });

    const sys = new MockBaseSystem({ maxCargo: 2 });
    sys.setupRocketManifestListeners(true);

    plusCoal.onclick();
    plusCoal.onclick();
    plusCoal.onclick(); // wird bei 2 gekappt
    expect(coal.value).toBe('2');

    plusGold.onclick(); // kein Platz mehr
    expect(gold.value).toBe('0');

    selectNone.onclick();
    expect(coal.value).toBe('0');
    expect(gold.value).toBe('0');

    selectAll.onclick();
    expect(Number(coal.value) + Number(gold.value)).toBe(2);
    expect(coal.value).toBe('2');

    maxGold.onclick();
    expect(coal.value).toBe('2');
    expect(gold.value).toBe('0');
  });
});

describe('MarsModals Exo-Bauplan-Forschung – Tier- und Level-Gates', () => {
  it('verweigert T11-Forschung bei fehlendem Erd-Bauplan (verhindert Math.max(10)-Sprung)', () => {
    const sys = new MockBaseSystem({
      cash: 10000000,
      level: 20,
      researchedTankTier: 1,
      tankTier: 1
    });
    const state = sys.getMarsBlueprintResearchState('tank');
    expect(state.curRes).toBe(1);
    expect(state.earthGateMet).toBe(false);
    expect(state.nextTierNum).toBe(2);
    expect(state.canResearch).toBe(false);

    const result = sys.researchMarsBlueprint('tank', 11);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('earth_prereq');
    expect(sys.player.cash).toBe(10000000);
    expect(sys.player.researchedTankTier).toBe(1);
  });

  it('verweigert T11-Forschung bei zu niedrigem Spielerlevel und zieht kein Geld ab', () => {
    const sys = new MockBaseSystem({
      cash: 1000000,
      level: 10,
      researchedTankTier: 10,
      tankTier: 10
    });
    const state = sys.getMarsBlueprintResearchState('tank');
    expect(state.curRes).toBe(10);
    expect(state.earthGateMet).toBe(true);
    expect(state.nextTierNum).toBe(11);
    expect(state.requiredLevel).toBe(11);
    expect(state.levelMet).toBe(false);
    expect(state.canResearch).toBe(false);

    const result = sys.researchMarsBlueprint('tank', 11);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('level');
    expect(sys.player.cash).toBe(1000000);
    expect(sys.player.researchedTankTier).toBe(10);
  });

  it('erlaubt sequentielle T11-Forschung ab Level 11 und gate-t T12 bis Level 12', () => {
    const sys = new MockBaseSystem({
      cash: 500000,
      level: 11,
      researchedTankTier: 10,
      tankTier: 10
    });

    // Sprung auf T12 ist nicht erlaubt
    expect(sys.researchMarsBlueprint('tank', 12).reason).toBe('tier_sequence');

    const ok = sys.researchMarsBlueprint('tank', 11);
    expect(ok.ok).toBe(true);
    expect(sys.player.cash).toBe(320000); // 500.000 - 180.000
    expect(sys.player.researchedTankTier).toBe(11);

    // T12 benötigt Level 12 (Tier-11-Objekt hat level: 11, Tier-12 level: 12)
    const blocked = sys.researchMarsBlueprint('tank', 12);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe('level');
    expect(sys.player.cash).toBe(320000);
    expect(sys.player.researchedTankTier).toBe(11);
  });

  it('zeigt im Mars-Labor die Sperre anstatt eines T11-Kaufbuttons', () => {
    const sys = new MockBaseSystem({
      cash: 10000000,
      level: 10,
      researchedTankTier: 10,
      tankTier: 10
    });
    sys.openMarsLabModal();
    expect(sys.lastModalContent).toContain('Level 11 erforderlich');
    expect(sys.lastModalContent).toContain('LEVEL 11 NÖTIG');
    expect(sys.lastModalContent).toMatch(/btn-research-blueprint[^>]*disabled/);

    const lowTier = new MockBaseSystem({
      cash: 10000000,
      level: 20,
      researchedTankTier: 1,
      tankTier: 1
    });
    lowTier.openMarsLabModal();
    expect(lowTier.lastModalContent).toContain('Erd-Labor erforderlich');
    expect(lowTier.lastModalContent).not.toContain('data-track="tank" data-tier="11"');
  });
});

describe('MarsModals – Ares-Kernbarren & Bauplan-Kosten aus der Config', () => {
  it('leitet bar_mars_ares in Schmelz- und Synthese-UI aus MARS_REFINED_ORES/MARS_FACTORY_PRODUCTS ab', () => {
    const sys = new MockBaseSystem({
      marsDepotOres: { ares_core: 2 },
      marsDepotProducts: { bar_mars_ares: 1 }
    });

    const refineHtml = sys.renderMarsFactoryLine('refine', MARS_REFINED_ORES, true);
    expect(refineHtml).toContain(MARS_REFINED_ORES.bar_mars_ares.name);
    expect(refineHtml).toContain('data-key="bar_mars_ares"');
    expect(refineHtml).toContain('2x Ares-Kernkristall');
    expect(refineHtml).toContain('48.0s');

    const synthHtml = sys.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, false);
    expect(synthHtml).toContain(MARS_FACTORY_PRODUCTS.mars_plasma_core.name);
    expect(synthHtml).toContain('1x Ares-Kernbarren');
    expect(synthHtml).toContain('data-key="mars_plasma_core"');

    expect(sys.getAvailableMarsMaterial('bar_mars_ares')).toBe(1);
    expect(sys.getAvailableMarsMaterial('ares_core')).toBe(2);
  });

  it('zeigt die reduzierten T11-Bauplankosten (Option B) im Mars-Labor', () => {
    expect(MARS_BLUEPRINT_RESEARCH_COSTS).toEqual({
      11: 180000,
      12: 320000,
      13: 620000,
      14: 1100000,
      15: 1900000
    });
    const sys = new MockBaseSystem({
      cash: 320000,
      level: 11,
      researchedTankTier: 10,
      tankTier: 10
    });
    const state = sys.getMarsBlueprintResearchState('tank');
    expect(state.cost).toBe(180000);
    expect(state.canResearch).toBe(true);
    const result = sys.researchMarsBlueprint('tank', 11);
    expect(result.ok).toBe(true);
    expect(result.cost).toBe(180000);
    expect(sys.player.cash).toBe(140000);
  });
});
