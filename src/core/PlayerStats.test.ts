import { describe, it, expect } from 'vitest';
import {
  TANK_EFFICIENCIES,
  getTankEfficiency,
  computeNextLevelXp,
  computeOreXpGain,
  computeActualFuelDrain,
  computeReturnFuelPlan
} from './PlayerStats.js';
import { TANK_TIERS } from '../config/vehicleTiers.js';

describe('PlayerStats – Tank-Effizienz, XP & Rückflug-Treibstoff', () => {
  it('garantiert streng steigende effektive Tank-Reichweite über alle 15 Stufen (inkl. Mars T11–15)', () => {
    expect(TANK_EFFICIENCIES).toHaveLength(TANK_TIERS.length);
    let prevRange = 0;
    for (const t of TANK_TIERS) {
      const eff = getTankEfficiency(t.tier);
      const effRange = t.maxFuel * eff;
      expect(effRange, `Tank T${t.tier}`).toBeGreaterThan(prevRange);
      prevRange = effRange;
    }
    expect(getTankEfficiency(11)).toBe(3.2);
    expect(getTankEfficiency(15)).toBe(5.0);
  });

  it('skaliert XP-Kurve und Erz-XP-Werte konsistent', () => {
    expect(computeNextLevelXp(350, 2)).toBe(613);
    expect(computeNextLevelXp(30828, 10)).toBe(41618);
    expect(computeOreXpGain(25)).toBeGreaterThanOrEqual(3);
    expect(computeOreXpGain(42000)).toBeGreaterThan(computeOreXpGain(120));
    expect(computeOreXpGain(0)).toBe(5);
  });

  it('berücksichtigt Mars-Vakuum-Forschung beim Treibstoffverbrauch', () => {
    const earthDrain = computeActualFuelDrain(10, 2.0, false, 3);
    const marsDrain = computeActualFuelDrain(10, 2.0, true, 3);
    expect(earthDrain).toBeCloseTo(5.0, 5);
    expect(marsDrain).toBeCloseTo(10 / (2.0 * 1.45), 5);
  });

  it('berechnet Rückflugkosten korrekt (Oberfläche = 0, nahe Tankanlage = 0, tiefe Wahl der günstigsten Station)', () => {
    const surfacePlan = computeReturnFuelPlan({ gx: 20, gy: -1 });
    expect(surfacePlan.cost).toBe(0);
    expect(surfacePlan.target.isSurface).toBe(true);

    const atStation = computeReturnFuelPlan({
      gx: 20,
      gy: 300,
      nearbyStation: { id: 'f1', type: 'fuel', gx: 20, gy: 300, name: 'Tankpunkt Alpha' }
    });
    expect(atStation.cost).toBe(0);
    expect(atStation.target.name).toBe('Tankpunkt Alpha');

    const deepPlan = computeReturnFuelPlan({
      gx: 20,
      gy: 450,
      fuelEfficiency: 1.5,
      flightSpeed: 200,
      subsurfaceStations: [
        { id: 'f1', type: 'fuel', gx: 20, gy: 400, name: 'Tiefentank 400m' }
      ]
    });
    expect(deepPlan.target.isSurface).toBe(false);
    expect(deepPlan.target.name).toBe('Tiefentank 400m');
    expect(deepPlan.cost).toBeGreaterThan(1.6);
  });
});
