import { describe, it, expect } from 'vitest';
import { applyOfflineShiftRewards } from './OfflineShiftCalculator.js';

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

  it('adds drone hangar ores respecting depot capacity and max 25 units cap', () => {
    const dh = { id: 'drone_hangar', isBuilt: true, tier: 2 };
    const ores: Record<string, number> = { coal: 495 };
    const bs = {
      purchasableBuildings: [dh],
      depot: { ores },
      getDepotCapacity: () => 500
    };
    const player = {
      cash: 0,
      isGameOver: false,
      discoveredOres: new Set(['iron', 'gold', 'basalt']) // basalt is Mars, should be ignored
    };

    const report = applyOfflineShiftRewards(bs, player, 3600);
    // Free space is 5, so capped at 5
    expect(report.droneOresAdded).toBe(5);
    expect(bs.depot.ores.iron).toBe(3);
    expect(bs.depot.ores.gold).toBe(2);
    expect((bs.depot.ores as Record<string, number>).basalt).toBeUndefined();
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
    const player = {
      cash: 0,
      isGameOver: false,
      discoveredOres: new Set(['iron'])
    };

    const report = applyOfflineShiftRewards(bs, player, 3600);
    expect(report.droneOresAdded).toBe(1);
    expect(bs.depot.ores.iron).toBe(1);
    expect(bs.depot.ores.coal).toBe(8);
  });
});
