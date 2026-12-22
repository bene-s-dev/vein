/**
 * OfflineShiftCalculator.ts
 * Berechnet und verbucht Offline-Schicht-Erträge (Raffinerie, Mars-Fabrik,
 * Geothermie-Kraftwerk und Drohnen-Hangar) beim Laden eines Spielstands.
 */

import {
  PURCHASABLE_BUILDING_TIERS,
  pickWeightedDroneOre,
  getDroneCycleSec,
  getPowerPlantDroneSpeedMult
} from '../config/buildingsConfig.js';
import { ORE_DATA } from '../config/oreConfig.js';

export interface OfflineShiftReport {
  offlineSec: number;
  earthFinished: number;
  marsFinished: number;
  ppCash: number;
  droneOresAdded: number;
}

/** Sicherheitsdeckel für Offline-Drohnenlieferungen. */
export const OFFLINE_DRONE_MAX_UNITS = 300;

/**
 * Offline-Effizienz der Drohnen (analog zum Kraftwerk: 50 % der Online-Rate).
 * Verhindert, dass Offline-Förderung die Online-Förderung übersteigt.
 */
export const OFFLINE_EFFICIENCY = 0.5;

export interface OfflineDroneSimulationOptions {
  offlineSec: number;
  hangarTier: number;
  pool: string[];
  targetOre?: string | null;
  speedMult?: number;
  maxDeliveries?: number;
  rand?: () => number;
}

export interface OfflineDroneSimulationResult {
  ores: string[];
  availableDroneSeconds: number;
  usedDroneSeconds: number;
}

/**
 * Simuliert Offline-Drohnenlieferungen mit derselben zyklusbasierten Logik wie
 * online: verfügbare Drohnen-Sekunden = offlineSec * droneCount * OFFLINE_EFFICIENCY,
 * jede Lieferung kostet die wertabhängige Flugdauer des gewählten Erzes
 * (getDroneCycleSec, inkl. identischem Kraftwerk-Boost).
 */
export function simulateOfflineDroneDeliveries(
  options: OfflineDroneSimulationOptions
): OfflineDroneSimulationResult {
  const tier = Math.max(1, Math.min(3, Math.floor(Number(options.hangarTier)) || 1));
  const sec = Math.max(0, Number(options.offlineSec) || 0);
  const tierData = PURCHASABLE_BUILDING_TIERS.drone_hangar[tier - 1];
  const baseInterval = tierData?.intervalSec || 18;
  const droneCount = Math.max(1, Math.min(3, tierData?.drones || tier));
  const pool = Array.isArray(options.pool) && options.pool.length > 0 ? options.pool : ['coal', 'copper'];

  const target = typeof options.targetOre === 'string' && options.targetOre !== 'auto' ? options.targetOre : null;
  const forcedOre = target && pool.includes(target) ? target : null;
  const speedMult = Math.max(0.1, Number(options.speedMult) || 1);

  const rawMaxDeliveries = options.maxDeliveries === undefined
    ? OFFLINE_DRONE_MAX_UNITS
    : Number(options.maxDeliveries);
  const maxDeliveries = Math.max(
    0,
    Math.min(
      OFFLINE_DRONE_MAX_UNITS,
      Number.isFinite(rawMaxDeliveries) ? Math.floor(rawMaxDeliveries) : 0
    )
  );

  const availableDroneSeconds = Math.max(0, sec * droneCount * OFFLINE_EFFICIENCY);
  let remainingDroneSeconds = availableDroneSeconds;
  const ores: string[] = [];

  while (ores.length < maxDeliveries) {
    const oreKey = forcedOre || pickWeightedDroneOre(
      pool,
      typeof options.rand === 'function' ? options.rand() : Math.random()
    );
    const oreValue = (ORE_DATA as Record<string, { value?: number }>)[oreKey]?.value;
    const cycleSec = getDroneCycleSec(baseInterval, oreValue ?? null, speedMult);
    if (remainingDroneSeconds + 1e-9 < cycleSec) break;
    remainingDroneSeconds -= cycleSec;
    ores.push(oreKey);
  }

  return {
    ores,
    availableDroneSeconds,
    usedDroneSeconds: availableDroneSeconds - Math.max(0, remainingDroneSeconds)
  };
}

/**
 * Gleicher Erzpool wie online: Hangar-Stufen-Erze, nur bereits entdeckte Erze,
 * inklusive Titan (T3) und ohne Mars-Erze. Fallback: Kohle/Kupfer.
 */
export function getOfflineDroneOrePool(
  hangarTier: number,
  discoveredOres: Iterable<string> | null | undefined
): string[] {
  const tier = Math.max(1, Math.min(3, Math.floor(Number(hangarTier)) || 1));
  const allowed = new Set(PURCHASABLE_BUILDING_TIERS.drone_hangar[tier - 1]?.ores || []);
  const discovered = Array.from(discoveredOres || []).filter((k) => allowed.has(k));
  return discovered.length > 0 ? discovered : ['coal', 'copper'];
}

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

  // Drohnen-Hangar Offline-Lieferungen: zyklusbasierte Simulation mit derselben
  // Flugdauer-/Erzauswahl-Logik wie online (inkl. Ziel-Erz, Gewichtung, Titan).
  let droneOresAdded = 0;
  const dh = bs.purchasableBuildings?.find((b: any) => b.id === 'drone_hangar');
  if (dh && dh.isBuilt && bs.depot && bs.depot.ores) {
    const tier = Math.max(1, Math.min(3, dh.tier || 1));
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
    const freeSpace = Math.max(0, Math.floor(maxCap - curTotal));
    if (freeSpace > 0) {
      const pool = getOfflineDroneOrePool(tier, player.discoveredOres);
      // Erd-Kraftwerk im Drohnen-Modus beschleunigt auch offline identisch zu online.
      const speedMult = pp && pp.isBuilt
        ? getPowerPlantDroneSpeedMult(pp.powerMode || 'grid', pp.tier)
        : 1;
      const { ores } = simulateOfflineDroneDeliveries({
        offlineSec,
        hangarTier: tier,
        pool,
        targetOre: dh.targetOre,
        speedMult,
        maxDeliveries: freeSpace
      });
      for (const oreKey of ores) {
        bs.depot.ores[oreKey] = (bs.depot.ores[oreKey] || 0) + 1;
      }
      droneOresAdded = ores.length;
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
