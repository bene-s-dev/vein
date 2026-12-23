import { describe, it, expect } from 'vitest';
import {
  TANK_EFFICIENCIES,
  getTankEfficiency,
  computeNextLevelXp,
  computeOreXpGain,
  computeActualFuelDrain,
  computeBoostedAscentTimeSec,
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
    expect(deepPlan.cost).toBeGreaterThan(0.6);
  });

  it('berücksichtigt den Steigflug-Boost inkl. realer Bremskurve und knapper Reserve in der Rückflug-Berechnung', () => {
    // 300m Tiefe (9600 px) bei 140 px/s: ungeboostet 68.6s, mit Boost + Bremskurve ~16-18s
    const boostedTime = computeBoostedAscentTimeSec(9600, 140);
    expect(boostedTime).toBeGreaterThan(15);
    expect(boostedTime).toBeLessThan(20);

    const plan = computeReturnFuelPlan({
      gx: 20,
      gy: 300,
      fuelEfficiency: 1.0,
      flightSpeed: 140
    });
    // Echter Verbrauch ~17s * 1.8 = ~31L, mit 8%-Reserve + 1L -> ~34-38L (statt ~145L ungeboostet)
    expect(plan.cost).toBeGreaterThan(30);
    expect(plan.cost).toBeLessThan(42);
  });

  it('berücksichtigt currentPlanet, Mars-Hangar und Mars-Tankanlagen im Rückflugplan', () => {
    const marsSurface = computeReturnFuelPlan({ gx: 25, gy: -1, currentPlanet: 'mars' });
    expect(marsSurface.cost).toBe(0);
    expect(marsSurface.target.gx).toBe(25);

    const earthSurface = computeReturnFuelPlan({ gx: 20, gy: -1, currentPlanet: 'earth' });
    expect(earthSurface.target.gx).toBe(19.5);

    const marsStation = { id: 'm1', type: 'fuel', gx: 20, gy: 300, name: 'Mars Tank', planet: 'mars' as const };
    const atMarsStation = computeReturnFuelPlan({
      gx: 20,
      gy: 300,
      nearbyStation: marsStation,
      currentPlanet: 'mars'
    });
    expect(atMarsStation.cost).toBe(0);
    expect(atMarsStation.target.name).toBe('Mars Tank');

    // Eine Mars-Station darf im Erd-Plan nicht als 0-Kosten-Ziel gelten.
    const crossPlanet = computeReturnFuelPlan({
      gx: 20,
      gy: 300,
      nearbyStation: marsStation,
      currentPlanet: 'earth'
    });
    expect(crossPlanet.cost).toBeGreaterThan(0);
    expect(crossPlanet.target.isSurface).toBe(true);

    const deepMarsPlan = computeReturnFuelPlan({
      gx: 20,
      gy: 450,
      fuelEfficiency: 1.5,
      flightSpeed: 200,
      currentPlanet: 'mars',
      subsurfaceStations: [
        { id: 'mf', type: 'fuel', gx: 20, gy: 400, name: 'Mars 400m', planet: 'mars' },
        { id: 'ef', type: 'fuel', gx: 20, gy: 410, name: 'Erde 410m', planet: 'earth' }
      ]
    });
    expect(deepMarsPlan.target.isSurface).toBe(false);
    expect(deepMarsPlan.target.name).toBe('Mars 400m');
  });
});
