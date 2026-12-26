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
  batchCompletedMs?: number;
}

export interface RefineryHostLike {
  scene?: { events?: { emit?: (name: string, ...args: any[]) => void } };
  refinery: RefineryState;
  depot?: { ores: OreCountMap; products: OreCountMap; capacity?: number; tier?: number };
  player?: {
    components: OreCountMap;
    discoverProduct?: (key: string) => void;
  };
  getPowerPlantFactorySpeedMult?: () => number;
  getDepotCapacity?: () => number;
  getDepotTotalCount?: () => number;
  getDepotCapacityFor?: (planet: 'earth' | 'mars') => number;
  getDepotTotalCountFor?: (planet: 'earth' | 'mars') => number;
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

  // Die Erd-Raffinerie schreibt immer in das Erd-Depot (`host.depot`).
  // Kapazität und Füllstand müssen daher explizit für die Erde abgefragt werden,
  // auch wenn der Spieler sich gerade auf dem Mars befindet.
  const hasDepotSpace = (): boolean => {
    const cap = host.getDepotCapacityFor
      ? host.getDepotCapacityFor('earth')
      : (host.getDepotCapacity ? host.getDepotCapacity() : Infinity);
    const used = host.getDepotTotalCountFor
      ? host.getDepotTotalCountFor('earth')
      : (host.getDepotTotalCount ? host.getDepotTotalCount() : 0);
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
          host.refinery.batchCompletedMs = (host.refinery.batchCompletedMs || 0) + Math.max(0, Number(job.durationMs) || 0);
          const products = ensureDepotProducts();
          const barKey = 'bar_' + job.ore;
          products[barKey] = (products[barKey] || 0) + 1;
          host.player?.discoverProduct?.(barKey);
          host.scene?.events?.emit?.('item_refined', barKey);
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

  const smeltDepotBlocked = smeltQueue.some((job, idx) => idx < smeltSlots && !!job.waitingForDepot);

  // 2. Industriemaschine-Linie (bis zu craftSlots parallel)
  // Handelsgüter landen im Depot und müssen dieselbe Kapazitätsprüfung wie Barren
  // durchlaufen; Montage-Bauteile landen in player.components und sind nicht limitiert.
  const completeReadyCraftJobs = (): void => {
    for (let i = 0; i < Math.min(craftSlots, craftQueue.length); ) {
      const job = craftQueue[i];
      const prodId = job.productId || '';
      const prodDef = prodId ? FACTORY_PRODUCTS[prodId] : undefined;
      const isComponent = !!(prodDef && prodDef.isComponent && prodDef.compKey && host.player);

      if (job.remainingMs <= 0) {
        if (isComponent) {
          craftQueue.splice(i, 1);
          job.waitingForDepot = false;
          host.refinery.batchCompletedMs = (host.refinery.batchCompletedMs || 0) + Math.max(0, Number(job.durationMs) || 0);
          host.player!.components[prodDef!.compKey!] = (host.player!.components[prodDef!.compKey!] || 0) + 1;
          host.player?.discoverProduct?.(prodId);
          host.scene?.events?.emit?.('item_crafted', prodId);
          finishedCount++;
          continue;
        }
        if (!prodId) {
          craftQueue.splice(i, 1);
          job.waitingForDepot = false;
          host.refinery.batchCompletedMs = (host.refinery.batchCompletedMs || 0) + Math.max(0, Number(job.durationMs) || 0);
          finishedCount++;
          continue;
        }
        if (hasDepotSpace()) {
          craftQueue.splice(i, 1);
          job.waitingForDepot = false;
          host.refinery.batchCompletedMs = (host.refinery.batchCompletedMs || 0) + Math.max(0, Number(job.durationMs) || 0);
          const products = ensureDepotProducts();
          products[prodId] = (products[prodId] || 0) + 1;
          host.player?.discoverProduct?.(prodId);
          host.scene?.events?.emit?.('item_crafted', prodId);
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

  completeReadyCraftJobs();
  let remCraftTime = elapsedMs;
  while (remCraftTime > 0 && craftQueue.length > 0) {
    const activeCount = Math.min(craftSlots, craftQueue.length);
    let minActiveRemaining = Infinity;
    for (let i = 0; i < activeCount; i++) {
      if (craftQueue[i].remainingMs > 0 && craftQueue[i].remainingMs < minActiveRemaining) {
        minActiveRemaining = craftQueue[i].remainingMs;
      }
    }
    if (!isFinite(minActiveRemaining)) break;

    const step = Math.min(remCraftTime, minActiveRemaining);
    for (let i = 0; i < activeCount; i++) {
      if (craftQueue[i].remainingMs > 0) {
        craftQueue[i].remainingMs = Math.max(0, craftQueue[i].remainingMs - step);
      }
    }
    remCraftTime -= step;

    completeReadyCraftJobs();
  }

  const craftDepotBlocked = craftQueue.some((job, idx) => idx < craftSlots && !!job.waitingForDepot);
  host.refinery.depotFullBlocked = smeltDepotBlocked || craftDepotBlocked;

  host.refinery.queue = [...smeltQueue, ...craftQueue];
  return finishedCount;
}
