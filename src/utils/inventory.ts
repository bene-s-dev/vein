/**
 * Shared Inventory- & Ressourcen-Helfer für Frachtraum + Depot.
 */
import type { OreCountMap } from '../types/game.js';

export function countCargoItems(cargo: readonly (string | null | undefined)[] | null | undefined): OreCountMap {
  const counts: OreCountMap = {};
  if (!Array.isArray(cargo)) return counts;
  for (let i = 0; i < cargo.length; i++) {
    const key = cargo[i];
    if (key) counts[key] = (counts[key] || 0) + 1;
  }
  return counts;
}

export function getCombinedOreCount(
  cargoCounts: OreCountMap | null | undefined,
  depotOres: OreCountMap | null | undefined,
  oreKey: string | null | undefined
): number {
  if (!oreKey) return 0;
  const inCargo = (cargoCounts && Number(cargoCounts[oreKey])) || 0;
  const inDepot = (depotOres && Number(depotOres[oreKey])) || 0;
  return Math.max(0, inCargo) + Math.max(0, inDepot);
}

export function hasAllRequiredOres(
  reqs: OreCountMap | null | undefined,
  cargoCounts: OreCountMap | null | undefined,
  depotOres: OreCountMap | null | undefined
): boolean {
  if (!reqs || typeof reqs !== 'object') return true;
  return Object.entries(reqs).every(([ore, needed]) =>
    getCombinedOreCount(cargoCounts, depotOres, ore) >= (Number(needed) || 0)
  );
}
