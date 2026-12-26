import { describe, it, expect } from 'vitest';
import { createDevPreset, generateDestroyedAndExplored } from './devPresets.js';

describe('devPresets – Entwickler-Spielstand (Vollausbau) & Schacht-Generator', () => {
  it('erzeugt gültigen Vollausbau-Spielstand für Preset "maxed" (Erde & Mars)', () => {
    const data = createDevPreset('maxed');
    expect(data).not.toBeNull();
    expect(data!.player).toBeDefined();
    expect(data!.player.cash).toBeGreaterThan(0);
    expect(data!.player.drillTier).toBe(15);
    expect(data!.player.tankTier).toBe(15);
    expect(data!.player.hullTier).toBe(15);
    expect(data!.player.engineTier).toBe(15);
    expect(data!.player.cargoTier).toBe(15);
    expect(data!.player.sensorTier).toBe(15);
    expect(data!.player.marsResearch).toEqual({
      vacuumThermo: 3,
      seismicSonar: 3,
      cryoThermal: 3,
      shuttleCargo: 3
    });
    expect(data!.mars?.marsDepotBuilt).toBe(true);
    expect(data!.mars?.marsDepotTier).toBe(3);
    expect(data!.mars?.marsHangarTier).toBe(3);
    expect(data!.mars?.marsFactory?.machineTier).toBe(5);
    expect(data!.grid).toBeDefined();
    expect(Array.isArray(data!.grid.destroyedTiles)).toBe(true);
    expect(data!.grid.destroyedTiles.length).toBeGreaterThan(10);
    expect(Array.isArray(data!.grid.marsDestroyedTiles)).toBe(true);
    expect(data!.grid.marsDestroyedTiles.length).toBeGreaterThan(10);
  });

  it('liefert null für entfernte Presets', () => {
    expect(createDevPreset('early')).toBeNull();
    expect(createDevPreset('mid')).toBeNull();
    expect(createDevPreset('late')).toBeNull();
    expect(createDevPreset('endgame')).toBeNull();
  });

  it('erzeugt konsistente Schacht-Koordinaten und Fog-of-War-Stamps', () => {
    const res = generateDestroyedAndExplored(30, [{ startGy: 10, endGy: 12, minGx: 15, maxGx: 24 }]);
    expect(res.destroyedTiles).toContain('20,1');
    expect(res.destroyedTiles).toContain('16,11');
    expect(res.exploredTiles.length).toBeGreaterThan(res.destroyedTiles.length);
    expect(Array.isArray(res.exploredStamps)).toBe(true);
  });
});
