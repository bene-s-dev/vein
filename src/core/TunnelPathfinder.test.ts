import { describe, it, expect } from 'vitest';
import { TunnelFuelGraphCache } from './TunnelPathfinder.js';

describe('TunnelFuelGraphCache – Komprimierter Tunnel-Graph & O(1)-Rückweg-Abfrage', () => {
  it('komprimiert einen 100m langen geraden Schacht auf nur wenige Graph-Knoten', () => {
    const destroyed = new Set<string>();
    for (let y = 0; y <= 100; y++) {
      destroyed.add(`20,${y}`);
    }

    const cache = new TunnelFuelGraphCache();
    const res = cache.queryReturnFuel({
      gx: 20,
      gy: 100,
      destroyedTiles: destroyed,
      subsurfaceStations: [],
      currentPlanet: 'earth',
      flightSpeed: 150,
      fuelEfficiency: 1.0
    });

    expect(res).not.toBeNull();
    expect(res!.target.isSurface).toBe(true);
    // 101 Kacheln wurden auf nur 3 Knoten komprimiert: (19,0), (20,0), (20,100)!
    expect(cache.nodeCount).toBeLessThanOrEqual(4);
    expect(res!.cost).toBeGreaterThan(10);
    expect(res!.cost).toBeLessThan(30);
  });

  it('berechnet echte Umwege durch Seitenstollen höher als direkte Luftlinie', () => {
    const destroyed = new Set<string>();
    // Schacht runter bis y=50 bei x=20
    for (let y = 0; y <= 50; y++) destroyed.add(`20,${y}`);
    // Langer Seitenstollen nach rechts bis x=45
    for (let x = 20; x <= 45; x++) destroyed.add(`${x},50`);
    // Dann wieder 30m nach oben bei x=45 (Sackgasse bei x=45, y=20 – kein direkter Durchbruch zur Oberfläche!)
    for (let y = 20; y <= 50; y++) destroyed.add(`45,${y}`);

    const cache = new TunnelFuelGraphCache();
    // Spieler ist bei (45, 20): nur 20m unter Oberfläche, aber muss erst 30m runter, 25 Blöcke links, dann 50m hoch!
    const detourRes = cache.queryReturnFuel({
      gx: 45,
      gy: 20,
      destroyedTiles: destroyed,
      subsurfaceStations: [],
      currentPlanet: 'earth',
      flightSpeed: 150,
      fuelEfficiency: 1.0
    });

    // Vergleich: direkt im Hauptschacht bei (20, 20)
    const directRes = cache.queryReturnFuel({
      gx: 20,
      gy: 20,
      destroyedTiles: destroyed,
      subsurfaceStations: [],
      currentPlanet: 'earth',
      flightSpeed: 150,
      fuelEfficiency: 1.0
    });

    expect(detourRes).not.toBeNull();
    expect(directRes).not.toBeNull();
    expect(detourRes!.cost).toBeGreaterThan(directRes!.cost * 2);
  });

  it('wählt automatisch eine erreichbare Untertage-Tankanlage, wenn sie näher durch den Tunnel liegt', () => {
    const destroyed = new Set<string>();
    for (let y = 0; y <= 200; y++) destroyed.add(`20,${y}`);

    const cache = new TunnelFuelGraphCache();
    const res = cache.queryReturnFuel({
      gx: 20,
      gy: 190,
      destroyedTiles: destroyed,
      subsurfaceStations: [
        { id: 'f1', type: 'fuel', name: 'Tiefentank 170m', gx: 20, gy: 170, depth: 170, isBuilt: true, planet: 'earth' }
      ],
      currentPlanet: 'earth',
      flightSpeed: 150,
      fuelEfficiency: 1.0
    });

    expect(res).not.toBeNull();
    expect(res!.target.isSurface).toBe(false);
    expect(res!.target.name).toBe('Tiefentank 170m');
  });

  it('bläht die Steigflug-Kosten durch Seitenstollen entlang eines geraden Schachts nicht auf', () => {
    const cleanShaft = new Set<string>();
    const branchedShaft = new Set<string>();
    for (let y = 0; y <= 100; y++) {
      cleanShaft.add(`20,${y}`);
      branchedShaft.add(`20,${y}`);
      if (y > 0 && y < 100 && y % 5 === 0) {
        branchedShaft.add(`21,${y}`);
        branchedShaft.add(`22,${y}`);
      }
    }

    const cleanCache = new TunnelFuelGraphCache();
    const branchedCache = new TunnelFuelGraphCache();
    const cleanRes = cleanCache.queryReturnFuel({
      gx: 20, gy: 100, destroyedTiles: cleanShaft, subsurfaceStations: [],
      currentPlanet: 'earth', flightSpeed: 150, fuelEfficiency: 1.0
    });
    const branchedRes = branchedCache.queryReturnFuel({
      gx: 20, gy: 100, destroyedTiles: branchedShaft, subsurfaceStations: [],
      currentPlanet: 'earth', flightSpeed: 150, fuelEfficiency: 1.0
    });

    expect(cleanRes).not.toBeNull();
    expect(branchedRes).not.toBeNull();
    expect(branchedRes!.cost).toBeCloseTo(cleanRes!.cost, 5);
  });
});
