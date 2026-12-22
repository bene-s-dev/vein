import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  applyOfflineShiftRewards,
  simulateOfflineDroneDeliveries,
  getOfflineDroneOrePool,
  OFFLINE_DRONE_MAX_UNITS,
  OFFLINE_EFFICIENCY
} from './OfflineShiftCalculator.js';
import {
  PURCHASABLE_BUILDING_TIERS,
  getDroneCycleSec
} from '../config/buildingsConfig.js';
import { ORE_DATA } from '../config/oreConfig.js';

function createDroneBaseSystem(
  dh: any,
  options: { discovered?: string[]; capacity?: number; currentOres?: Record<string, number>; pp?: any } = {}
) {
  return {
    purchasableBuildings: options.pp ? [dh, options.pp] : [dh],
    depot: { ores: { ...(options.currentOres || {}) } },
    getDepotCapacity: () => options.capacity ?? 5000
  };
}

function createDronePlayer(discovered: string[]) {
  return {
    cash: 0,
    isGameOver: false,
    discoveredOres: new Set(discovered)
  };
}

function targetValue(ore: string, deliveries: number): number {
  return deliveries * (ORE_DATA[ore]?.value || 0);
}

/** Kontinuierliche Online-Rate für ein Ziel-Erz (Drohnen parallel, gleiche Flugdauer). */
function onlineTargetedValue(tierIdx: number, ore: string, seconds: number, speedMult = 1): number {
  const tier = PURCHASABLE_BUILDING_TIERS.drone_hangar[tierIdx];
  const cycle = getDroneCycleSec(tier.intervalSec, ORE_DATA[ore].value, speedMult);
  return tier.drones * (seconds / cycle) * ORE_DATA[ore].value;
}

describe('OfflineShiftCalculator', () => {
  it('returns zero rewards when offline < 60s or player is game over', () => {
    const bs = { purchasableBuildings: [] };
    const player = { cash: 100, isGameOver: false };
    expect(applyOfflineShiftRewards(bs, player, 45)).toEqual({
      offlineSec: 45,
      earthFinished: 0,
      marsFinished: 0,
      ppCash: 0,
      droneOresAdded: 0
    });

    expect(applyOfflineShiftRewards(bs, { cash: 100, isGameOver: true }, 600).ppCash).toBe(0);
  });

  it('caps geothermal powerplant offline earnings at 3 hours (1350 ticks) and applies mode factor', () => {
    const pp = { id: 'powerplant', isBuilt: true, tier: 1, powerMode: 'grid', accumulatedCash: 0 };
    const bs = { purchasableBuildings: [pp] };
    const player = { cash: 0, isGameOver: false, stats: { totalCashEarned: 0 } };

    // 10 hours offline -> capped at 1350 ticks * 90 * 0.5 = 60750
    const report = applyOfflineShiftRewards(bs, player, 36000);
    expect(report.ppCash).toBe(60750);
    expect(player.cash).toBe(60750);
    expect(pp.accumulatedCash).toBe(60750);

    // Non-grid mode halves perTick
    const ppFactory = { id: 'powerplant', isBuilt: true, tier: 1, powerMode: 'factory', accumulatedCash: 0 };
    const reportHalf = applyOfflineShiftRewards(
      { purchasableBuildings: [ppFactory] },
      { cash: 0, isGameOver: false, stats: { totalCashEarned: 0 } },
      800 // 100 ticks * 45 * 0.5 = 2250
    );
    expect(reportHalf.ppCash).toBe(2250);
  });

  it('uses live PURCHASABLE_BUILDING_TIERS cashPerTick for powerplant tiers 1 (90), 2 (320), and 3 (1100) in grid mode', () => {
    const cases = [
      { tier: 1, expectedPerTick: 90, expectedCash: 4500 },   // 100 ticks * 90 * 0.5
      { tier: 2, expectedPerTick: 320, expectedCash: 16000 }, // 100 ticks * 320 * 0.5
      { tier: 3, expectedPerTick: 1100, expectedCash: 55000 } // 100 ticks * 1100 * 0.5
    ];

    for (const { tier, expectedCash } of cases) {
      const pp = { id: 'powerplant', isBuilt: true, tier, powerMode: 'grid', accumulatedCash: 0 };
      const bs = { purchasableBuildings: [pp] };
      const player = { cash: 0, isGameOver: false, stats: { totalCashEarned: 0 } };

      const report = applyOfflineShiftRewards(bs, player, 800); // 100 ticks
      expect(report.ppCash).toBe(expectedCash);
      expect(player.cash).toBe(expectedCash);
      expect(pp.accumulatedCash).toBe(expectedCash);
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('nutzt 50 % Offline-Effizienz und einen 300-Lieferungen-Sicherheitsdeckel', () => {
    expect(OFFLINE_EFFICIENCY).toBe(0.5);
    expect(OFFLINE_DRONE_MAX_UNITS).toBe(300);

    // T3 Titan-Ziel: 3h * 3 Drohnen * 0.5 = 16200 Drohnen-Sekunden
    const tier = PURCHASABLE_BUILDING_TIERS.drone_hangar[2];
    const cycle = getDroneCycleSec(tier.intervalSec, ORE_DATA.titanium.value, 1);
    const result = simulateOfflineDroneDeliveries({
      offlineSec: 3 * 3600,
      hangarTier: 3,
      pool: ['titanium'],
      targetOre: 'titanium'
    });
    expect(result.availableDroneSeconds).toBe(16200);
    expect(result.ores).toHaveLength(Math.floor(16200 / cycle));
    expect(result.ores.every((ore) => ore === 'titanium')).toBe(true);
    expect(result.usedDroneSeconds).toBeCloseTo(Math.floor(16200 / cycle) * cycle, 6);
    expect(result.usedDroneSeconds).toBeLessThanOrEqual(result.availableDroneSeconds);
  });

  it('nutzt denselben Erzpool wie online (Hangarstufe, entdeckte Erze inkl. Titan, keine Mars-Erze)', () => {
    expect(getOfflineDroneOrePool(1, new Set(['coal', 'iron', 'titanium', 'basalt'])))
      .toEqual(['coal', 'iron']);
    expect(getOfflineDroneOrePool(3, new Set(['iron', 'gold', 'titanium', 'basalt'])))
      .toEqual(['iron', 'gold', 'titanium']);
    expect(getOfflineDroneOrePool(2, new Set(['titanium', 'basalt'])))
      .toEqual(['coal', 'copper']);
  });

  it('fügt Offline-Drohnenerze bis zur freien Erd-Depot-Kapazität hinzu (Pool gewichtet/zielgesteuert)', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 2 };
    const ores: Record<string, number> = { coal: 495 };
    const bs = {
      purchasableBuildings: [dh],
      depot: { ores },
      getDepotCapacity: () => 500
    };
    const player = createDronePlayer(['iron', 'gold', 'basalt']); // basalt is Mars, should be ignored

    vi.spyOn(Math, 'random').mockReturnValue(0); // Eisen hat das höchste Gewicht
    const report = applyOfflineShiftRewards(bs, player, 3600);
    // Freiraum 5 begrenzt die zyklusbasierte Förderung auf 5 Einheiten
    expect(report.droneOresAdded).toBe(5);
    expect(bs.depot.ores.iron).toBe(5);
    expect((bs.depot.ores as Record<string, number>).basalt).toBeUndefined();
  });

  it('zieht bei T3 auch Titan heran, wenn es entdeckt wurde (zyklusbasiert)', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 3 };
    const bs = createDroneBaseSystem(dh, { capacity: 1000 });
    const player = createDronePlayer(['iron', 'titanium']);

    vi.spyOn(Math, 'random').mockReturnValue(0.99999); // wählt titanium
    const report = applyOfflineShiftRewards(bs, player, 3600);
    const cycle = getDroneCycleSec(
      PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec,
      ORE_DATA.titanium.value,
      1
    );
    const expected = Math.floor((3600 * 3 * OFFLINE_EFFICIENCY) / cycle);
    expect(report.droneOresAdded).toBe(expected);
    expect(bs.depot.ores.titanium).toBe(expected);
    expect(expected).toBeLessThan(300);
  });

  it('respektiert targetOre offline und kappt bei 300 Einheiten', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 3, targetOre: 'gold' };
    const bs = createDroneBaseSystem(dh, { capacity: 5000 });
    const player = createDronePlayer(['iron', 'gold', 'titanium']);

    const report = applyOfflineShiftRewards(bs, player, 36000);
    expect(report.droneOresAdded).toBe(300);
    expect(bs.depot.ores.gold).toBe(300);
    expect(bs.depot.ores.iron).toBeUndefined();
  });

  it('wendet den Erd-Kraftwerk-Drohnenboost offline identisch zu online an', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 3, targetOre: 'titanium' };
    const pp = { id: 'powerplant', isBuilt: true, tier: 3, powerMode: 'drones' };
    const bs = createDroneBaseSystem(dh, { capacity: 5000, pp });
    const player = createDronePlayer(['titanium']);

    const report = applyOfflineShiftRewards(bs, player, 3600);
    const boostedCycle = getDroneCycleSec(
      PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec,
      ORE_DATA.titanium.value,
      1.6
    );
    const expected = Math.floor((3600 * 3 * OFFLINE_EFFICIENCY) / boostedCycle);
    expect(report.droneOresAdded).toBe(expected);

    // Ohne Boost wären es deutlich weniger Lieferungen.
    const unboostedCycle = getDroneCycleSec(
      PURCHASABLE_BUILDING_TIERS.drone_hangar[2].intervalSec,
      ORE_DATA.titanium.value,
      1
    );
    expect(expected).toBeGreaterThan(Math.floor((3600 * 3 * OFFLINE_EFFICIENCY) / unboostedCycle));
  });

  it('vergleicht Titan-Ziel 3h offline gegen die Online-Rate (<= ~50 %, kein Exploit)', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 3, targetOre: 'titanium' };
    const bs = createDroneBaseSystem(dh, { capacity: 5000 });
    const player = createDronePlayer(['iron', 'titanium']);
    const seconds = 3 * 3600;

    const report = applyOfflineShiftRewards(bs, player, seconds);
    const offlineValue = targetValue('titanium', report.droneOresAdded);
    const onlineValue = onlineTargetedValue(2, 'titanium', seconds, 1);

    expect(report.droneOresAdded).toBe(23);
    expect(offlineValue).toBe(23 * ORE_DATA.titanium.value);
    expect(offlineValue).toBeLessThanOrEqual(onlineValue * 0.5);
    expect(offlineValue).toBeGreaterThan(onlineValue * 0.45);
  });

  it('vergleicht Kohle-Ziel offline gegen die Online-Rate (billiges Erz nicht überbelohnt)', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 1, targetOre: 'coal' };
    const bs = createDroneBaseSystem(dh, { capacity: 5000 });
    const player = createDronePlayer(['coal']);
    const seconds = 600;

    const report = applyOfflineShiftRewards(bs, player, seconds);
    const cycle = getDroneCycleSec(
      PURCHASABLE_BUILDING_TIERS.drone_hangar[0].intervalSec,
      ORE_DATA.coal.value,
      1
    );
    const expected = Math.floor((seconds * 1 * OFFLINE_EFFICIENCY) / cycle);
    const offlineValue = targetValue('coal', report.droneOresAdded);
    const onlineValue = onlineTargetedValue(0, 'coal', seconds, 1);

    expect(cycle).toBe(4.5); // Mindestdauer greift bei Kohle
    expect(report.droneOresAdded).toBe(expected);
    expect(offlineValue).toBeLessThanOrEqual(onlineValue * 0.5);
    expect(offlineValue).toBeGreaterThan(onlineValue * 0.4);

    // 3h Kohle-Ziel bleibt trotz 4.5s-Zyklus am 300er-Deckel und klar unter online.
    const longBs = createDroneBaseSystem(dh, { capacity: 5000 });
    const longReport = applyOfflineShiftRewards(longBs, createDronePlayer(['coal']), 3 * 3600);
    expect(longReport.droneOresAdded).toBe(OFFLINE_DRONE_MAX_UNITS);
    expect(targetValue('coal', longReport.droneOresAdded))
      .toBeLessThanOrEqual(onlineTargetedValue(0, 'coal', 3 * 3600, 1) * 0.5);
  });

  it('nutzt bei aktivem Planeten Mars explizit Erd-Depot-Kapazität und -Füllstand', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 2 };
    const ores: Record<string, number> = { coal: 8 };
    const products: Record<string, number> = { bar_iron: 1 };
    const bs = {
      currentPlanet: 'mars',
      purchasableBuildings: [dh],
      depot: { ores, products },
      getDepotCapacity: () => 0, // Mars-Depot (aktiv) wäre komplett voll
      getDepotTotalCount: () => 999,
      getDepotCapacityFor: (planet: string) => (planet === 'earth' ? 10 : 0),
      getDepotTotalCountFor: (planet: string) => (planet === 'earth' ? 9 : 999)
    };
    const player = createDronePlayer(['iron']);

    const report = applyOfflineShiftRewards(bs, player, 3600);
    expect(report.droneOresAdded).toBe(1);
    expect(bs.depot.ores.iron).toBe(1);
    expect(bs.depot.ores.coal).toBe(8);
  });
});
