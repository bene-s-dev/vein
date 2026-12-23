/**
 * PlayerStats.ts
 * Reine Spieler-Berechnungen: Tank-Effizienz (T1–T15), XP-Kurve,
 * Treibstoffverbrauch und Rückflug-Treibstoffplanung (aus Player.js ausgelagert).
 */
import { TILE_SIZE } from '../config/oreConfig.js';
import type { SubsurfaceStation } from './VeinLinkSystem.js';

export const TANK_EFFICIENCIES: readonly number[] = [
  1.0, 1.12, 1.22, 1.34, 1.48, 1.64, 1.82, 2.05, 2.35, 2.80,
  3.20, 3.60, 4.00, 4.50, 5.00
];

export interface ReturnFuelTarget {
  name: string;
  depth: number;
  gx: number;
  gy: number;
  targetY?: number;
  isSurface: boolean;
  cost: number;
}

export function getTankEfficiency(tier: number | null | undefined): number {
  const idx = Math.max(1, Math.min(TANK_EFFICIENCIES.length, Math.floor(Number(tier) || 1))) - 1;
  return TANK_EFFICIENCIES[idx] || 1.0;
}

export function computeNextLevelXp(currentXpNeeded: number, newLevel: number): number {
  const mult = newLevel >= 10 ? 1.35 : 1.75;
  return Math.round(currentXpNeeded * mult);
}

export function computeOreXpGain(oreValue: number | null | undefined): number {
  if (typeof oreValue !== 'number' || oreValue <= 0) return 5;
  return Math.max(3, Math.round(1.1 * Math.pow(oreValue, 0.62)));
}

export function computeActualFuelDrain(
  amount: number,
  fuelEfficiency = 1.0,
  isMars = false,
  vacuumThermoLevel = 0
): number {
  let eff = Math.max(0.1, fuelEfficiency || 1.0);
  if (isMars && vacuumThermoLevel > 0) {
    eff *= (1 + vacuumThermoLevel * 0.15);
  }
  return Math.max(0, amount) / eff;
}

/**
 * Berechnet die echte Steigflugzeit in Sekunden exakt nach der Physik aus
 * Player.processFlying() (linearer Boost ab 1s bis 8.0x + reale Bremskurve
 * am Ziel/Oberfläche).
 */
export function computeBoostedAscentTimeSec(distY: number, flightSpeed: number): number {
  if (distY <= 0) return 0;
  const v0 = Math.max(1, flightSpeed);
  let remaining = distY;
  let boostTimer = 0;
  let boostMult = 1.0;
  let peakLock: number | null = null;
  let timeSec = 0;
  const dt = 0.05; // 50ms-Schritte: ~200 Iterationen max., <0.01ms CPU, ~0.05s genau

  while (remaining > 0 && timeSec < 180) {
    boostTimer += dt;
    const accelSec = Math.max(0, boostTimer - 1.0);
    boostMult = Math.min(8.0, 1.0 + accelSec * 0.7);
    let effBoost = boostMult;

    if (boostTimer >= 3.0 || boostMult > 1.2 || peakLock !== null) {
      const peak = Math.max(boostMult, peakLock || 1.0);
      const boostRatio = Math.max(0, Math.min(1.0, (peak - 1.0) / 7.0));
      const brakeDist = (5 + boostRatio * 13) * TILE_SIZE;
      const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
      const brakeExponent = 1.2 + boostRatio * 0.5;

      if (remaining < brakeDist) {
        peakLock = peak;
        const progress = Math.max(0, Math.min(1, remaining / brakeDist));
        effBoost = minFactor + (peak - minFactor) * Math.pow(progress, brakeExponent);
        boostMult = Math.min(boostMult, Math.max(1.0, effBoost));
      }
    }

    const stepDist = v0 * effBoost * dt;
    if (stepDist >= remaining) {
      timeSec += remaining / (v0 * effBoost);
      remaining = 0;
    } else {
      remaining -= stepDist;
      timeSec += dt;
    }
  }
  return timeSec;
}

export function computeReturnFuelPlan(params: {
  gx: number;
  gy: number;
  spriteY?: number | null;
  fuelEfficiency?: number;
  flightSpeed?: number;
  marsVacuumFuelLevel?: number;
  nearbyStation?: SubsurfaceStation | null;
  subsurfaceStations?: readonly SubsurfaceStation[] | null;
  currentPlanet?: 'earth' | 'mars';
}): { cost: number; target: ReturnFuelTarget } {
  const {
    gx,
    gy,
    spriteY = null,
    fuelEfficiency = 1.0,
    flightSpeed: rawFlightSpeed = 120,
    marsVacuumFuelLevel = 0,
    nearbyStation = null,
    subsurfaceStations = [],
    currentPlanet
  } = params;

  const activePlanet: 'earth' | 'mars' = currentPlanet === 'mars' ? 'mars' : 'earth';
  const matchesPlanet = (st: SubsurfaceStation) => (st.planet === 'mars' ? 'mars' : 'earth') === activePlanet;
  const surfaceHangarGx = activePlanet === 'mars' ? 25 : 19.5;

  const marsBonus = activePlanet === 'mars' && marsVacuumFuelLevel > 0 ? (1 + marsVacuumFuelLevel * 0.15) : 1.0;
  const efficiency = Math.max(0.1, (fuelEfficiency || 1.0) * marsBonus);
  const baseReserve = 1.0;
  const atSurface = gy <= -1 || (spriteY !== null && spriteY <= -16);

  if (atSurface) {
    const target: ReturnFuelTarget = { name: 'Hangar (Oberfläche)', depth: 0, gx: surfaceHangarGx, gy: -1, isSurface: true, cost: 0 };
    return { cost: 0, target };
  }

  if (
    nearbyStation &&
    matchesPlanet(nearbyStation) &&
    (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal') &&
    nearbyStation.isBuilt !== false
  ) {
    const target: ReturnFuelTarget = {
      name: nearbyStation.name || 'Tankanlage',
      depth: nearbyStation.depth || Math.round(nearbyStation.gy),
      gx: nearbyStation.gx,
      gy: nearbyStation.gy,
      isSurface: false,
      cost: 0
    };
    return { cost: 0, target };
  }

  const currentY = spriteY !== null ? spriteY : (gy * TILE_SIZE + TILE_SIZE / 2);
  const flightSpeed = Math.max(1, rawFlightSpeed || 120);

  const candidates: Array<Omit<ReturnFuelTarget, 'cost'> & { targetY: number }> = [
    {
      name: 'Hangar (Oberfläche)',
      depth: 0,
      gx: surfaceHangarGx,
      gy: -1,
      targetY: -16,
      isSurface: true
    }
  ];

  for (const st of (subsurfaceStations || [])) {
    if (matchesPlanet(st) && (st.type === 'fuel' || st.type === 'geothermal') && st.isBuilt !== false) {
      candidates.push({
        name: st.name || 'Tankanlage',
        depth: st.depth || Math.round(st.gy),
        gx: st.gx,
        gy: st.gy,
        targetY: st.gy * TILE_SIZE + TILE_SIZE / 2,
        isSurface: false
      });
    }
  }

  let bestTarget: ReturnFuelTarget | null = null;
  let minCost = Infinity;

  for (const cand of candidates) {
    const tilesX = Math.abs(gx - cand.gx);
    const horizontalFuel = tilesX * (0.3 / efficiency);

    let verticalFuel = 0;
    if (cand.targetY < currentY) {
      const distY = currentY - cand.targetY;
      const flightTimeSec = computeBoostedAscentTimeSec(distY, flightSpeed);
      verticalFuel = flightTimeSec * (1.8 / efficiency);
    } else {
      const distY = cand.targetY - currentY;
      verticalFuel = (distY / TILE_SIZE) * (0.12 / efficiency);
    }

    const totalCost = ((verticalFuel + horizontalFuel) * 1.08) + baseReserve;
    if (totalCost < minCost) {
      minCost = totalCost;
      bestTarget = { ...cand, cost: totalCost };
    }
  }

  return {
    cost: minCost,
    target: bestTarget || { ...candidates[0], cost: minCost }
  };
}
