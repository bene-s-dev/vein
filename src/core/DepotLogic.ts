/**
 * DepotLogic.ts
 * Reine Depot-, Lagerwert-, Kapazitäts- und Bauteil-Verbrauchslogik
 * (aus BaseSystem.js ausgelagert).
 */

import { ORE_DATA } from '../config/oreConfig.js';
import { DEPOT_TIERS, MARS_DEPOT_TIERS } from '../config/buildingsConfig.js';
import { FACTORY_PRODUCTS, getRefinedOreNetValue } from '../config/refineryConfig.js';
import type { OreCountMap } from '../types/game.js';

export interface DepotStateLike {
  ores?: OreCountMap;
  products?: OreCountMap;
  waterSamples?: number;
  tier?: number;
  capacity?: number;
}

export interface ComponentInventoryPlayerLike {
  components?: OreCountMap;
  cargo?: string[];
}

export function computeDepotTotalCount(depot: DepotStateLike | null | undefined): number {
  if (!depot) return 0;
  let count = Object.values(depot.ores || {}).reduce((sum, c) => sum + (c || 0), 0);
  count += Object.values(depot.products || {}).reduce((sum, c) => sum + (c || 0), 0);
  return count + (depot.waterSamples || 0);
}

export function computeDepotTotalValue(depot: DepotStateLike | null | undefined): number {
  if (!depot) return 0;
  let val = 0;
  if (depot.ores) {
    for (const [k, c] of Object.entries(depot.ores)) {
      if (c > 0 && ORE_DATA[k]) val += ORE_DATA[k].value * c;
    }
  }
  if (depot.products) {
    for (const [k, c] of Object.entries(depot.products)) {
      if (c > 0) {
        if (FACTORY_PRODUCTS[k]) {
          val += FACTORY_PRODUCTS[k].value * c;
        } else if (k.startsWith('bar_')) {
          const rawKey = k.replace('bar_', '');
          val += getRefinedOreNetValue(rawKey) * c;
        }
      }
    }
  }
  return val;
}

export function computeDepotCapacity(params: {
  isMars: boolean;
  earthTier?: number;
  earthCapacity?: number;
  marsTier?: number;
  marsCapacityBonus?: number;
}): number {
  if (params.isMars) {
    const tier = Math.max(1, Math.min(MARS_DEPOT_TIERS.length, params.marsTier || 1));
    const baseCap = MARS_DEPOT_TIERS.find(t => t.tier === tier)?.capacity || MARS_DEPOT_TIERS[0].capacity;
    return baseCap + (params.marsCapacityBonus || 0);
  }
  const tier = Math.max(1, Math.min(DEPOT_TIERS.length, params.earthTier || 1));
  const tierInfo = DEPOT_TIERS.find(t => t.tier === tier) || DEPOT_TIERS[0];
  return Math.max(tierInfo.capacity, params.earthCapacity || tierInfo.capacity);
}

export function computeAvailableComponentCount(
  player: ComponentInventoryPlayerLike | null | undefined,
  depot: DepotStateLike | null | undefined,
  compKey: string | null | undefined
): number {
  if (!compKey) return 0;
  const inComps = (player?.components && player.components[compKey]) || 0;
  const inCargo = Array.isArray(player?.cargo) ? player.cargo.filter(k => k === compKey).length : 0;
  const inDepot = (depot?.products && depot.products[compKey]) || 0;
  return inComps + inCargo + inDepot;
}

export function consumeComponentAcrossInventories(
  player: ComponentInventoryPlayerLike | null | undefined,
  depot: DepotStateLike | null | undefined,
  compKey: string | null | undefined,
  count: number
): void {
  if (!compKey || count <= 0) return;
  let needed = count;

  // 1. Aus player.components entnehmen
  if (player?.components && player.components[compKey]) {
    const take = Math.min(needed, player.components[compKey]);
    player.components[compKey] -= take;
    needed -= take;
  }
  // 2. Aus depot.products entnehmen
  if (needed > 0 && depot?.products && depot.products[compKey]) {
    const take = Math.min(needed, depot.products[compKey]);
    depot.products[compKey] -= take;
    needed -= take;
  }
  // 3. Aus player.cargo entnehmen
  if (needed > 0 && Array.isArray(player?.cargo)) {
    const remainingCargo: string[] = [];
    for (const item of player.cargo) {
      if (item === compKey && needed > 0) {
        needed--;
      } else {
        remainingCargo.push(item);
      }
    }
    player.cargo = remainingCargo;
  }
}
