/**
 * OfflineShiftCalculator.ts
 * Berechnet und verbucht Offline-Schicht-Erträge (Raffinerie, Mars-Fabrik,
 * Geothermie-Kraftwerk und Drohnen-Hangar) beim Laden eines Spielstands.
 */

import { PURCHASABLE_BUILDING_TIERS } from '../config/buildingsConfig.js';

export interface OfflineShiftReport {
  offlineSec: number;
  earthFinished: number;
  marsFinished: number;
  ppCash: number;
  droneOresAdded: number;
}

const EARTH_DRONE_ORES = new Set([
  'coal',
  'copper',
  'iron',
  'tin',
  'silver',
  'gold',
  'emerald',
  'sapphire',
  'ruby',
  'diamond'
]);

export function applyOfflineShiftRewards(
  bs: any,
  player: any,
  offlineSec: number,
  nowMs: number = Date.now()
): OfflineShiftReport {
  if (offlineSec < 60 || !bs || !player || player.isGameOver) {
    return {
      offlineSec,
      earthFinished: 0,
      marsFinished: 0,
      ppCash: 0,
      droneOresAdded: 0
    };
  }

  const earthFinished = typeof bs.processRefinery === 'function' ? (bs.processRefinery(nowMs) || 0) : 0;
  const marsFinished = typeof bs.processMarsFactory === 'function' ? (bs.processMarsFactory(nowMs) || 0) : 0;

  // Geothermie-Kraftwerk Offline-Ertrag (50% Effizienz, max. 3 Std. gekappt)
  let ppCash = 0;
  const pp = bs.purchasableBuildings?.find((b: any) => b.id === 'powerplant');
  if (pp && pp.isBuilt) {
    const curTier = Math.max(1, Math.min(3, pp.tier || 1));
    const tierCfg = bs.getPurchasableBuildingTierData?.('powerplant', curTier);
    const configTier = PURCHASABLE_BUILDING_TIERS.powerplant[curTier - 1];
    const baseIncome = tierCfg?.cashPerTick ?? configTier?.cashPerTick ?? 90;
    const mode = pp.powerMode || 'grid';
    const perTick = mode === 'grid' ? baseIncome : Math.round(baseIncome * 0.5);
    const offlineTicks = Math.min(1350, Math.floor(offlineSec / 8));
    ppCash = Math.round(offlineTicks * perTick * 0.5);
    if (ppCash > 0) {
      player.cash += ppCash;
      if (player.stats) player.stats.totalCashEarned = (player.stats.totalCashEarned || 0) + ppCash;
      pp.accumulatedCash = (pp.accumulatedCash || 0) + ppCash;
    }
  }

  // Drohnen-Hangar Offline-Lieferungen (max. 25 Erze in Depot aus entdeckten Erd-Erzen)
  let droneOresAdded = 0;
  const dh = bs.purchasableBuildings?.find((b: any) => b.id === 'drone_hangar');
  if (dh && dh.isBuilt && bs.depot && bs.depot.ores) {
    const tier = Math.max(1, Math.min(3, dh.tier || 1));
    const desiredUnits = Math.min(25, Math.floor((offlineSec / 45) * tier));
    if (desiredUnits > 0) {
      // Der Erd-Drohnen-Hangar liefert immer ins Erd-Depot (bs.depot) – auch wenn
      // der Spielstand auf dem Mars geladen wurde. Daher explizit Erd-Kapazität nutzen.
      const curTotal = typeof bs.getDepotTotalCountFor === 'function'
        ? bs.getDepotTotalCountFor('earth')
        : (
          Object.values(bs.depot.ores as Record<string, number>).reduce((a, b) => a + (b || 0), 0) +
          Object.values((bs.depot.products || {}) as Record<string, number>).reduce((a, b) => a + (b || 0), 0)
        );
      const maxCap = typeof bs.getDepotCapacityFor === 'function'
        ? bs.getDepotCapacityFor('earth')
        : (bs.getDepotCapacity ? bs.getDepotCapacity() : 500);
      const freeSpace = Math.max(0, maxCap - curTotal);
      const toAdd = Math.min(desiredUnits, freeSpace);
      if (toAdd > 0) {
        const discovered = Array.from((player.discoveredOres as Iterable<string>) || []).filter((k) =>
          EARTH_DRONE_ORES.has(k)
        );
        const pool = discovered.length > 0 ? discovered : ['coal', 'copper'];
        for (let i = 0; i < toAdd; i++) {
          const oreKey = pool[i % pool.length];
          bs.depot.ores[oreKey] = (bs.depot.ores[oreKey] || 0) + 1;
        }
        droneOresAdded = toAdd;
      }
    }
  }

  return {
    offlineSec,
    earthFinished,
    marsFinished,
    ppCash,
    droneOresAdded
  };
}
