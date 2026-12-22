/**
 * RefineryLogic.ts
 * Reine Simulations- & Queue-Verarbeitungslogik für Hochofen & Industrie-Fertigung
 * (parallele Slots, Offline-Catchup, automatische Depot-/Bauteil-Einlagerung).
 */

import {
  FACTORY_PRODUCTS,
  getFactoryProductDurationMs,
  getRefinerySmeltDurationMs
} from '../config/refineryConfig.js';
import type { OreCountMap } from '../types/game.js';

export interface RefineryJob {
  id?: string;
  isProduct?: boolean;
  productId?: string | null;
  ore?: string | null;
  name?: string;
  durationMs: number;
  remainingMs: number;
  value?: number;
  finishedAt?: number;
  waitingForDepot?: boolean;
}

export interface RefineryState {
  queue: RefineryJob[];
  finished?: RefineryJob[];
  lastTimestamp: number;
  fuelCoal?: number;
  furnaceTier?: number;
  machineTier?: number;
  smeltSlots?: number;
  craftSlots?: number;
  depotFullBlocked?: boolean;
}

export interface RefineryHostLike {
  refinery: RefineryState;
  depot?: { ores: OreCountMap; products: OreCountMap; capacity?: number; tier?: number };
  player?: {
    components: OreCountMap;
    discoverProduct?: (key: string) => void;
  };
  getPowerPlantFactorySpeedMult?: () => number;
  getDepotCapacity?: () => number;
  getDepotTotalCount?: () => number;
}

export function sanitizeRefineryQueueState(refinery: RefineryState | null | undefined): void {
  if (!refinery?.queue || refinery.queue.length === 0) return;
  const fTier = refinery.furnaceTier || 1;
  const mTier = refinery.machineTier || 1;
  for (const item of refinery.queue) {
    const properDuration = (item.isProduct && item.productId)
      ? getFactoryProductDurationMs(item.productId, mTier)
      : getRefinerySmeltDurationMs(item.ore || 'coal', fTier);
    if (item.durationMs > properDuration) {
      if (item.remainingMs <= 0) {
        item.durationMs = properDuration;
        item.remainingMs = 0;
      } else {
        const ratio = item.durationMs > 0 ? (item.remainingMs / item.durationMs) : 1;
        item.durationMs = properDuration;
        item.remainingMs = Math.max(100, Math.min(properDuration, Math.round(properDuration * ratio)));
      }
    }
  }
}

export function processRefineryTick(host: RefineryHostLike, now = Date.now()): number {
  sanitizeRefineryQueueState(host.refinery);
  const rawElapsed = Math.max(0, now - host.refinery.lastTimestamp);
  host.refinery.lastTimestamp = now;
  const speedMult = host.getPowerPlantFactorySpeedMult ? host.getPowerPlantFactorySpeedMult() : 1;
  const elapsedMs = rawElapsed * speedMult;

  const ensureDepotProducts = (): OreCountMap => {
    if (!host.depot) host.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    if (!host.depot.products) host.depot.products = {};
    return host.depot.products;
  };

  const hasDepotSpace = (): boolean => {
    const cap = host.getDepotCapacity ? host.getDepotCapacity() : Infinity;
    const used = host.getDepotTotalCount ? host.getDepotTotalCount() : 0;
    return used < cap;
  };

  // Migration: unverarbeitete fertige Alt-Items direkt ins Depot übertragen
  if (host.refinery.finished && host.refinery.finished.length > 0) {
    const products = ensureDepotProducts();
    const remainingFinished: RefineryJob[] = [];
    for (const item of host.refinery.finished) {
      const key = item.isProduct ? item.productId : (item.ore ? 'bar_' + item.ore : null);
      if (!key) continue;
      const prodDef = item.isProduct ? FACTORY_PRODUCTS[key] : undefined;
      if (prodDef && prodDef.isComponent && prodDef.compKey && host.player) {
        host.player.components[prodDef.compKey] = (host.player.components[prodDef.compKey] || 0) + 1;
      } else if (hasDepotSpace()) {
        products[key] = (products[key] || 0) + 1;
      } else {
        remainingFinished.push(item);
      }
    }
    host.refinery.finished = remainingFinished;
  }

  if (host.refinery.queue.length === 0) {
    host.refinery.depotFullBlocked = false;
    return 0;
  }

  let finishedCount = 0;
  const smeltSlots = Math.max(1, Math.min(3, Number(host.refinery.smeltSlots) || 1));
  const craftSlots = Math.max(1, Math.min(3, Number(host.refinery.craftSlots) || 1));

  const smeltQueue = host.refinery.queue.filter(item => !item.isProduct);
  const craftQueue = host.refinery.queue.filter(item => item.isProduct);

  const completeReadySmeltJobs = (): void => {
    for (let i = 0; i < Math.min(smeltSlots, smeltQueue.length); ) {
      const job = smeltQueue[i];
      if (job.remainingMs <= 0) {
        if (hasDepotSpace()) {
          smeltQueue.splice(i, 1);
          job.waitingForDepot = false;
          const products = ensureDepotProducts();
          const barKey = 'bar_' + job.ore;
          products[barKey] = (products[barKey] || 0) + 1;
          host.player?.discoverProduct?.(barKey);
          finishedCount++;
          continue;
        } else {
          job.remainingMs = 0;
          job.waitingForDepot = true;
        }
      } else if (job.waitingForDepot) {
        job.waitingForDepot = false;
      }
      i++;
    }
  };

  // 1. Schmelzofen-Linie (bis zu smeltSlots parallel)
  completeReadySmeltJobs();
  let remSmeltTime = elapsedMs;
  while (remSmeltTime > 0 && smeltQueue.length > 0) {
    const activeCount = Math.min(smeltSlots, smeltQueue.length);
    let minActiveRemaining = Infinity;
    for (let i = 0; i < activeCount; i++) {
      if (smeltQueue[i].remainingMs > 0 && smeltQueue[i].remainingMs < minActiveRemaining) {
        minActiveRemaining = smeltQueue[i].remainingMs;
      }
    }
    if (!isFinite(minActiveRemaining)) break;

    const step = Math.min(remSmeltTime, minActiveRemaining);
    for (let i = 0; i < activeCount; i++) {
      if (smeltQueue[i].remainingMs > 0) {
        smeltQueue[i].remainingMs = Math.max(0, smeltQueue[i].remainingMs - step);
      }
    }
    remSmeltTime -= step;

    completeReadySmeltJobs();
  }

  host.refinery.depotFullBlocked = smeltQueue.some((job, idx) => idx < smeltSlots && !!job.waitingForDepot);

  // 2. Industriemaschine-Linie (bis zu craftSlots parallel)
  let remCraftTime = elapsedMs;
  while (remCraftTime > 0 && craftQueue.length > 0) {
    const activeCount = Math.min(craftSlots, craftQueue.length);
    let minActiveRemaining = Infinity;
    for (let i = 0; i < activeCount; i++) {
      if (craftQueue[i].remainingMs < minActiveRemaining) {
        minActiveRemaining = craftQueue[i].remainingMs;
      }
    }
    if (!isFinite(minActiveRemaining) || minActiveRemaining <= 0) minActiveRemaining = 1;

    const step = Math.min(remCraftTime, minActiveRemaining);
    for (let i = 0; i < activeCount; i++) {
      craftQueue[i].remainingMs -= step;
    }
    remCraftTime -= step;

    for (let i = activeCount - 1; i >= 0; i--) {
      if (craftQueue[i].remainingMs <= 0) {
        const completed = craftQueue.splice(i, 1)[0];
        const products = ensureDepotProducts();
        const prodId = completed.productId || '';
        const prodDef = FACTORY_PRODUCTS[prodId];
        if (prodDef && prodDef.isComponent && prodDef.compKey && host.player) {
          host.player.components[prodDef.compKey] = (host.player.components[prodDef.compKey] || 0) + 1;
        } else if (prodId) {
          products[prodId] = (products[prodId] || 0) + 1;
        }
        if (prodId) host.player?.discoverProduct?.(prodId);
        finishedCount++;
      }
    }
  }

  host.refinery.queue = [...smeltQueue, ...craftQueue];
  return finishedCount;
}
