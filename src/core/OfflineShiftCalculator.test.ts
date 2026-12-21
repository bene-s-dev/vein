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
});
