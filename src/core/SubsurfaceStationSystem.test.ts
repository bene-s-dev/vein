import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('./SoundEffects.js', () => ({
  soundFx: {
    playError: vi.fn(),
    playPurchase: vi.fn(),
    playClick: vi.fn(),
    playUpgrade: vi.fn(),
    playPneumaticDeposit: vi.fn()
  }
}));
vi.mock('../ui/IconHelper.js', () => ({
  icon: vi.fn(() => ''),
  refreshIcons: vi.fn()
}));
vi.mock('../ui/ModalManager.js', () => ({
  isModalActive: vi.fn(() => false)
}));

import { applySubsurfaceStationMixin } from './SubsurfaceStationSystem.js';
import { DEPOT_TIERS, MARS_DEPOT_TIERS } from '../config/baseConfig.js';

function createMockSprite() {
  const sprite: any = {
    x: 0,
    y: 0,
    visible: true,
    setDepth: vi.fn(function (this: any) { return this; }),
    setOrigin: vi.fn(function (this: any) { return this; }),
    setInteractive: vi.fn(function (this: any) { return this; }),
    disableInteractive: vi.fn(function (this: any) { return this; }),
    setVisible: vi.fn(function (this: any, val: boolean) { this.visible = val; return this; }),
    on: vi.fn(function (this: any) { return this; }),
    destroy: vi.fn()
  };
  return sprite;
}

function createHarness(overrides: Record<string, any> = {}) {
  class MockBaseSystem {
    scene: any;
    player: any;
    currentPlanet: 'earth' | 'mars' = 'earth';
    buildings: any[] = [];
    purchasableBuildings: any[] = [];
    marsBuildings: any[] = [];
    subsurfaceStations: any[] = [];
    depot: any = { ores: {}, products: {}, capacity: 20, tier: 1, currentTab: 'storage' };
    marsDepotTier = 1;
    marsDepotCapacityBonus = 0;

    createWorldLabel = vi.fn((worldX: number, worldY: number, text: string) => {
      const lbl: any = {
        worldX,
        worldY,
        text,
        visible: true,
        setVisible: vi.fn(function (this: any, val: boolean) { this.visible = val; return this; }),
        destroy: vi.fn()
      };
      return lbl;
    });
    showFloatingText = vi.fn();
    openModal = vi.fn();
    closeModal = vi.fn();
    openBuildModal = vi.fn();
    updateSurfaceVisuals = vi.fn();
    getActiveDepot = vi.fn(() => this.depot);
    getPneumaticCapacityBonus(planet: 'earth' | 'mars' = this.currentPlanet) {
      return (this.subsurfaceStations || []).filter(
        s => (s.type === 'pneumatic' || s.type === 'tube')
          && s.isBuilt !== false
          && (s.planet === 'mars' ? 'mars' : 'earth') === planet
      ).length * 20;
    }
    getDepotCapacity = vi.fn(() => {
      if (this.currentPlanet === 'mars') {
        const tierCap = MARS_DEPOT_TIERS.find(t => t.tier === this.marsDepotTier)?.capacity || MARS_DEPOT_TIERS[0].capacity;
        return tierCap + this.getPneumaticCapacityBonus('mars');
      }
      const tierCap = DEPOT_TIERS.find(t => t.tier === (this.depot.tier || 1))?.capacity || this.depot.capacity;
      return Math.max(tierCap, this.depot.capacity) + this.getPneumaticCapacityBonus('earth');
    });
    getDepotTotalCount = vi.fn(() =>
      Object.values(this.depot.ores || {}).reduce((acc: number, v: any) => acc + (Number(v) || 0), 0)
    );

    constructor() {
      this.scene = {
        currentPlanet: 'earth',
        events: { emit: vi.fn() },
        hud: { update: vi.fn(), showToast: vi.fn() },
        textures: { exists: vi.fn(() => true), createCanvas: vi.fn() },
        add: {
          image: vi.fn((x: number, y: number) => {
            const s = createMockSprite();
            s.x = x;
            s.y = y;
            return s;
          })
        }
      };
      this.player = {
        gx: 10,
        gy: 40,
        cash: 5000,
        fuel: 50,
        maxFuel: 100,
        maxCargo: 10,
        cargo: [],
        researchedRepeater: 1,
        researchedStationTube: 1,
        researchedStationFuel: 1,
        gadgets: {
          tube_s1: 1,
          tube_s2: 0,
          tube_s3: 0,
          fuel_s1: 1,
          fuel_s2: 0,
          fuel_s3: 0,
          vein_repeater: 1
        }
      };
      Object.assign(this, overrides);
    }
  }

  applySubsurfaceStationMixin(MockBaseSystem);
  return new MockBaseSystem() as any;
}

describe('SubsurfaceStationSystem', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('save/load roundtrip preserves stations, resolves legacy types, and cleans up old sprites', () => {
    const sys = createHarness();
    const oldSprite = createMockSprite();
    const oldLabel = { destroy: vi.fn() };
    sys.subsurfaceStations = [
      { id: 'old_1', type: 'fuel', gx: 1, gy: 10, isBuilt: true, sprite: oldSprite, textLabel: oldLabel }
    ];

    const savedPayload = [
      { id: 'tube_1', type: 'pneumatic', name: 'Förder-Schacht', depth: 50, gx: 10, gy: 50, costCash: 350, usedItem: 'tube_s1', isBuilt: true },
      { id: 'geo_legacy', type: 'geothermal', gx: 12, gy: 80, isBuilt: true },
      { id: 'rep_99', type: 'unknown', usedItem: 'vein_repeater', gx: 14, gy: 60, isBuilt: true, planet: 'mars' },
      { id: 'unbuilt_1', type: 'tube', gx: 16, gy: 70, isBuilt: false }
    ];

    sys.loadSubsurfaceSaveData(savedPayload);

    expect(oldSprite.destroy).toHaveBeenCalledTimes(1);
    expect(oldLabel.destroy).toHaveBeenCalledTimes(1);
    expect(sys.subsurfaceStations).toHaveLength(4);

    // Legacy normalization & planet preservation
    expect(sys.subsurfaceStations[0].planet).toBe('earth');
    expect(sys.subsurfaceStations[1]).toMatchObject({ type: 'fuel', name: 'Tankanlage', depth: 80, costCash: 500, planet: 'earth' });
    expect(sys.subsurfaceStations[2]).toMatchObject({ type: 'repeater', name: 'VEIN-Link Repeater', usedItem: 'vein_repeater', costCash: 220, planet: 'mars' });
    // Mars station should be hidden while on Earth
    expect(sys.subsurfaceStations[2].sprite.setVisible).toHaveBeenCalledWith(false);
    expect(sys.subsurfaceStations[2].textLabel.setVisible).toHaveBeenCalledWith(false);
    // Unbuilt station should not have a spawned sprite
    expect(sys.subsurfaceStations[3].sprite).toBeUndefined();
    expect(sys.subsurfaceStations[0].sprite).toBeDefined();

    const exported = sys.getSubsurfaceSaveData();
    expect(exported).toHaveLength(4);
    expect(exported[0]).toEqual({
      id: 'tube_1',
      type: 'pneumatic',
      name: 'Förder-Schacht',
      depth: 50,
      isBuilt: true,
      gx: 10,
      gy: 50,
      costCash: 350,
      usedItem: 'tube_s1',
      planet: 'earth'
    });
    expect(exported[2].planet).toBe('mars');
    expect(exported[0]).not.toHaveProperty('sprite');
    expect(exported[0]).not.toHaveProperty('textLabel');
  });

  it('rejects station placement above 5m depth and on occupied tiles', () => {
    const sys = createHarness();
    sys.player.gy = 3;

    sys.buildPneumaticStationAtPlayer();
    sys.buildFuelStationAtPlayer();
    sys.buildRepeaterAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(0);

    // Move underground and occupy the tile
    sys.player.gx = 10;
    sys.player.gy = 30;
    sys.subsurfaceStations = [{ id: 'existing', type: 'fuel', gx: 10, gy: 30, isBuilt: true }];

    sys.buildPneumaticStationAtPlayer();
    sys.buildRepeaterAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(1);
    expect(sys.player.gadgets.tube_s1).toBe(1);
    expect(sys.player.gadgets.vein_repeater).toBe(1);
  });

  it('validates station depth rating before placing pneumatic and fuel stations', () => {
    const sys = createHarness();
    // tube_s1 and fuel_s1 are shallow tier (max depth 180m)
    sys.player.gy = 400;

    sys.buildPneumaticStationAtPlayer();
    sys.buildFuelStationAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(0);
    expect(sys.player.gadgets.tube_s1).toBe(1);
    expect(sys.player.gadgets.fuel_s1).toBe(1);

    // Within S1 depth range -> succeeds
    sys.player.gy = 100;
    sys.buildPneumaticStationAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(1);
    expect(sys.subsurfaceStations[0].type).toBe('pneumatic');
    expect(sys.subsurfaceStations[0].planet).toBe('earth');
    expect(sys.player.gadgets.tube_s1).toBe(0);
    expect(sys.depot.capacity).toBe(20); // base tier capacity stays untouched
    expect(sys.getDepotCapacity()).toBe(40); // 20 base + 20 dynamic station bonus
  });

  it('requires active VEIN-Link signal to place a repeater and refunds it on pickup', () => {
    const sys = createHarness();
    // At 120m with no repeaters, signal is disconnected (surface range is 65m)
    sys.player.gy = 120;
    sys.buildRepeaterAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(0);
    expect(sys.player.gadgets.vein_repeater).toBe(1);

    // At 50m, surface signal is connected
    sys.player.gy = 50;
    sys.buildRepeaterAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(1);
    expect(sys.subsurfaceStations[0].type).toBe('repeater');
    expect(sys.player.gadgets.vein_repeater).toBe(0);

    // Picking up the repeater returns it to gadgets and destroys visuals
    const rep = sys.subsurfaceStations[0];
    const spriteDestroy = rep.sprite.destroy;
    const labelDestroy = rep.textLabel.destroy;
    sys.pickupRepeaterStation(rep);

    expect(spriteDestroy).toHaveBeenCalledTimes(1);
    expect(labelDestroy).toHaveBeenCalledTimes(1);
    expect(sys.subsurfaceStations).toHaveLength(0);
    expect(sys.player.gadgets.vein_repeater).toBe(1);
  });

  it('transfers raw ores up to free depot capacity while preserving bars in cargo', () => {
    const sys = createHarness();
    sys.depot.capacity = 3;
    sys.getDepotCapacity = vi.fn(() => 3);
    sys.depot.ores = { iron: 1 }; // 2 free slots
    sys.player.cargo = ['copper', 'bar_iron', 'gold', 'silver'];

    sys.depositOresAtStation({ id: 'tube_1', type: 'pneumatic', gx: 10, gy: 40, planet: 'earth' });

    expect(sys.depot.ores).toEqual({ iron: 1, copper: 1, gold: 1 });
    // bar_iron preserved + remaining silver that didn't fit
    expect(sys.player.cargo).toEqual(['bar_iron', 'silver']);
  });

  it('dismantling a pneumatic station refunds cash and removes only its planet capacity bonus', () => {
    const sys = createHarness();
    sys.depot.tier = 1;
    sys.depot.capacity = DEPOT_TIERS[0].capacity;
    const sprite = createMockSprite();
    const label = { destroy: vi.fn() };
    const st = { id: 'tube_1', type: 'pneumatic', name: 'Förder-Schacht', gx: 10, gy: 40, planet: 'earth' as const, isBuilt: true, sprite, textLabel: label };
    sys.subsurfaceStations = [st];

    expect(sys.getDepotCapacity()).toBe(DEPOT_TIERS[0].capacity + 20);
    sys.dismantleSubsurfaceStation(st, 350);

    expect(sprite.destroy).toHaveBeenCalledTimes(1);
    expect(label.destroy).toHaveBeenCalledTimes(1);
    expect(sys.subsurfaceStations).toHaveLength(0);
    expect(sys.player.cash).toBe(5350);
    expect(sys.getDepotCapacity()).toBe(DEPOT_TIERS[0].capacity);
    expect(sys.closeModal).toHaveBeenCalledTimes(1);
  });

  it('isolates Earth and Mars stations for nearby lookup, placement, and signal', () => {
    const sys = createHarness();
    sys.subsurfaceStations = [
      { id: 'earth_fuel', type: 'fuel', gx: 10, gy: 50, isBuilt: true, planet: 'earth' },
      { id: 'earth_rep', type: 'repeater', gx: 10, gy: 60, isBuilt: true, planet: 'earth' }
    ];

    // Switch to Mars at the exact same coordinates
    sys.currentPlanet = 'mars';
    sys.scene.currentPlanet = 'mars';
    sys.player.gx = 10;
    sys.player.gy = 50;

    // Earth station is ignored on Mars
    expect(sys.getNearbyStation(10, 50, 2.4)).toBeNull();

    // Placement on Mars at (10, 50) succeeds despite Earth station at (10, 50)
    sys.buildFuelStationAtPlayer();
    expect(sys.subsurfaceStations).toHaveLength(3);
    expect(sys.subsurfaceStations[2].planet).toBe('mars');
    expect(sys.getNearbyStation(10, 50, 2.4)?.id).toBe(sys.subsurfaceStations[2].id);

    // Earth repeater at 60m does not provide signal on Mars at 100m
    sys.player.gy = 100;
    expect(sys.getVeinLinkSignal().connected).toBe(false);
  });

  it('adds and removes +20 Mars capacity on Mars pneumatic build/dismantle without affecting Earth, and preserves Earth bonus on depot upgrade', () => {
    const sys = createHarness();
    sys.depot.tier = 1;
    sys.depot.capacity = DEPOT_TIERS[0].capacity;
    sys.player.gadgets.tube_s1 = 2;

    // Build Earth pneumatic station
    sys.player.gx = 10;
    sys.player.gy = 40;
    sys.buildPneumaticStationAtPlayer();
    expect(sys.getDepotCapacity()).toBe(DEPOT_TIERS[0].capacity + 20);
    expect(sys.marsDepotCapacityBonus).toBe(0);

    // Upgrade Earth depot tier -> Earth station bonus (+20) is preserved
    const tier2 = DEPOT_TIERS[1];
    sys.depot.tier = tier2.tier;
    sys.depot.capacity = tier2.capacity;
    expect(sys.getDepotCapacity()).toBe(tier2.capacity + 20);

    // Switch to Mars and build + dismantle Mars pneumatic station
    sys.currentPlanet = 'mars';
    sys.scene.currentPlanet = 'mars';
    const marsBaseCap = MARS_DEPOT_TIERS[0].capacity;
    sys.buildPneumaticStationAtPlayer();
    expect(sys.marsDepotCapacityBonus).toBe(20);
    expect(sys.getDepotCapacity()).toBe(marsBaseCap + 20);

    const marsTube = sys.subsurfaceStations.find((s: any) => s.planet === 'mars' && s.type === 'pneumatic');
    sys.dismantleSubsurfaceStation(marsTube, 350);
    expect(sys.marsDepotCapacityBonus).toBe(0);
    expect(sys.getDepotCapacity()).toBe(marsBaseCap);

    // Earth capacity is completely untouched by Mars dismantle
    sys.currentPlanet = 'earth';
    sys.scene.currentPlanet = 'earth';
    expect(sys.getDepotCapacity()).toBe(tier2.capacity + 20);
  });
});
