/**
 * VeinLinkSystem.ts
 * Funknetz-Mesh-Ausbreitung (VEIN-Link / ARES-Link), Untertage-Stationen-Suche
 * und Expeditions-Ausrüstungs-Kauflogik (aus BaseSystem.js ausgelagert).
 */

import {
  EXPEDITION_ITEMS,
  addTieredDynamite,
  getRepeaterRange,
  getExpeditionItemPrice,
  getPlanetGadgetDisplayName,
  isExpeditionItemResearched,
  type ExpeditionPlayerLike
} from '../config/buildingsConfig.js';
import { soundFx } from './SoundEffects.js';

export interface SubsurfaceStation {
  id: string;
  type: string;
  gx: number;
  gy: number;
  depth?: number;
  name?: string;
  isBuilt?: boolean;
  planet?: 'earth' | 'mars';
}

export function getStationPlanet(station: { planet?: 'earth' | 'mars' } | null | undefined): 'earth' | 'mars' {
  return station?.planet === 'mars' ? 'mars' : 'earth';
}

export interface VeinLinkSignal {
  bars: number;
  connected: boolean;
  minDist: number;
  sourceLabel: string;
  statusText: string;
  range: number;
  repeaterRange?: number;
  repeaterCount?: number;
  connectedRepeaterCount?: number;
}

export interface VeinLinkPlayerLike extends ExpeditionPlayerLike {
  gx?: number;
  gy?: number;
  cash: number;
  isCargoFull?: boolean;
  hasPurchasedDynamite?: boolean;
}

export function getPneumaticStationCost(depthMeters = 0): number {
  const d = Math.max(0, depthMeters || 0);
  if (d <= 180) return 350;
  if (d <= 950) return 1800;
  return 7500;
}

export function getGeothermalStationCost(depthMeters = 0): number {
  const d = Math.max(0, depthMeters || 0);
  if (d <= 180) return 500;
  if (d <= 950) return 2600;
  return 11000;
}

export function findNearbyStation(
  stations: readonly SubsurfaceStation[] | null | undefined,
  gx: number,
  gy: number,
  maxDist = 2.4,
  currentPlanet?: 'earth' | 'mars'
): SubsurfaceStation | null {
  if (!stations || stations.length === 0) return null;
  let closest: SubsurfaceStation | null = null;
  let minDist = maxDist;
  for (const st of stations) {
    if (!st || st.isBuilt === false) continue;
    if (currentPlanet && getStationPlanet(st) !== currentPlanet) continue;
    const dist = Math.hypot(st.gx - gx, st.gy - gy);
    if (dist <= minDist) {
      minDist = dist;
      closest = st;
    }
  }
  return closest;
}

/**
 * Berechnet die realistische VEIN-Link / ARES-Link Funkverbindung zwischen
 * Oberfläche (65 m), Repeater-Mesh-Kette (65 / 110 / 175 / 260 m) und Tablet.
 */
export function computeVeinLinkSignal(params: {
  player: VeinLinkPlayerLike | null | undefined;
  stations: readonly SubsurfaceStation[] | null | undefined;
  isMars?: boolean;
  currentPlanet?: 'earth' | 'mars';
}): VeinLinkSignal {
  const { player: p, stations } = params;
  const activePlanet: 'earth' | 'mars' = params.currentPlanet ?? (params.isMars ? 'mars' : 'earth');
  const isMars = activePlanet === 'mars';
  const baseLabel = isMars ? 'ARES-BASIS' : 'VEIN-BASIS';
  const surfaceRange = 65;
  const repeaterRange = getRepeaterRange(p);

  if (!p || (p.gy ?? 0) <= 0) {
    return { bars: 4, connected: true, minDist: 0, sourceLabel: baseLabel, statusText: 'STARK', range: repeaterRange };
  }

  const repeaters = (stations || []).filter(
    s => s.type === 'repeater' && s.isBuilt !== false && getStationPlanet(s) === activePlanet
  );

  // Mesh-Ketten-Ausbreitung (BFS ab Oberfläche <= 65 m, zwischen Repeatern <= repeaterRange)
  const connectedSet = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of repeaters) {
      if (connectedSet.has(r.id)) continue;
      if ((r.gy || 0) <= surfaceRange) {
        connectedSet.add(r.id);
        changed = true;
        continue;
      }
      for (const other of repeaters) {
        if (!connectedSet.has(other.id)) continue;
        if (Math.hypot((r.gx || 0) - (other.gx || 0), (r.gy || 0) - (other.gy || 0)) <= repeaterRange) {
          connectedSet.add(r.id);
          changed = true;
          break;
        }
      }
    }
  }

  let minDist = Math.max(0, p.gy || 0);
  let bestRatio = minDist / surfaceRange;
  let sourceLabel = baseLabel;
  let activeRange = surfaceRange;
  let idx = 0;
  for (const r of repeaters) {
    idx++;
    if (!connectedSet.has(r.id)) continue;
    const d = Math.hypot((p.gx || 0) - (r.gx || 0), (p.gy || 0) - (r.gy || 0));
    const ratio = d / repeaterRange;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      minDist = d;
      sourceLabel = `REPEATER #${idx}`;
      activeRange = repeaterRange;
    }
  }

  let bars = 0;
  let statusText = 'KEIN EMPFANG';
  if (bestRatio <= 0.38) { bars = 4; statusText = 'STARK'; }
  else if (bestRatio <= 0.65) { bars = 3; statusText = 'GUT'; }
  else if (bestRatio <= 0.85) { bars = 2; statusText = 'SCHWACH'; }
  else if (bestRatio <= 1.0) { bars = 1; statusText = 'GRENZBEREICH'; }

  // Mars-exklusives Phänomen: Elektromagnetische Störzonen ab 180m Tiefe
  // (schwächt ARES-Link um 1 Balken; ab Seismischem Mars-Sonar Stufe 2 abgeschirmt)
  const marsSonarLv = (p as any).marsResearch?.seismicSonar || 0;
  if (isMars && (p.gy || 0) >= 180 && bars > 0 && marsSonarLv < 2) {
    const emField = Math.sin((p.gx || 0) * 0.14 + (p.gy || 0) * 0.09);
    if (emField > 0.74) {
      bars = Math.max(1, bars - 1);
      statusText = 'EM-STÖRUNG';
    }
  }

  return {
    bars,
    connected: bars > 0,
    minDist: Math.round(minDist),
    sourceLabel: bars > 0 ? sourceLabel : 'OFFLINE',
    statusText,
    range: activeRange,
    repeaterRange,
    repeaterCount: repeaters.length,
    connectedRepeaterCount: connectedSet.size
  };
}

export function purchaseExpeditionGadget(
  player: VeinLinkPlayerLike | null | undefined,
  scene: { events: { emit: (name: string, payload?: unknown) => void }; hud?: { update: () => void } },
  key: string,
  fallbackPrice = 0
): boolean {
  if (!player) return false;
  const itemData = EXPEDITION_ITEMS.find(i => i.key === key);
  if (itemData && !isExpeditionItemResearched(player, itemData)) {
    soundFx.playError();
    scene.events.emit('notify', `🔒 ${itemData.name} muss zuerst im LABOR erforscht werden!`);
    return false;
  }
  const needsCargoSpace = (key === 'fuel_canister' || key === 'repair_kit');
  if (needsCargoSpace && player.isCargoFull) {
    soundFx.playError();
    scene.events.emit('notify', 'Bohrer-Inventar voll! Treibstoffkanister & Reparatur-Sets brauchen je 1 Platz.');
    return false;
  }
  const isMars = (scene as any)?.currentPlanet === 'mars' || (scene as any)?.baseSystem?.currentPlanet === 'mars';
  const effectivePrice = itemData ? getExpeditionItemPrice(player, itemData, isMars) : fallbackPrice;
  if (player.cash < effectivePrice) {
    soundFx.playError();
    scene.events.emit('notify', '⚠️ Nicht genug Geld!');
    return false;
  }
  player.cash -= effectivePrice;
  player.gadgets = player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
  if (key === 'dynamite') {
    const tntTier = Math.max(1, Math.min(5, player.researchedTnt || 1));
    addTieredDynamite(player.gadgets, tntTier, 1, tntTier);
    player.hasPurchasedDynamite = true;
  } else {
    player.gadgets[key] = (player.gadgets[key] || 0) + 1;
  }
  soundFx.playPurchase();
  scene.events.emit('player_updated');
  scene.hud?.update();
  const tntTier = Math.max(1, Math.min(5, player.researchedTnt || 1));
  const itemName = getPlanetGadgetDisplayName(
    key,
    itemData ? itemData.name : key,
    isMars,
    key === 'dynamite' ? tntTier : undefined
  );
  scene.events.emit('notify', `Gekauft: 1x ${itemName} für €${effectivePrice.toLocaleString()}`);
  return true;
}
