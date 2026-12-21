import { describe, it, expect } from 'vitest';
import { createDevPreset, generateDestroyedAndExplored } from './devPresets.js';

describe('devPresets – Entwickler-Spielstände & Schacht-Generator', () => {
  it.each(['early', 'mid', 'late', 'endgame', 'mars'])('erzeugt gültigen Spielstand für Preset "%s"', (preset) => {
    const data = createDevPreset(preset);
    expect(data).not.toBeNull();
    expect(data!.player).toBeDefined();
    expect(data!.player.cash).toBeGreaterThan(0);
    expect(data!.grid).toBeDefined();
    expect(Array.isArray(data!.grid.destroyedTiles)).toBe(true);
    expect(data!.grid.destroyedTiles.length).toBeGreaterThan(10);
  });

  it('erzeugt konsistente Schacht-Koordinaten und Fog-of-War-Stamps', () => {
    const res = generateDestroyedAndExplored(30, [{ startGy: 10, endGy: 12, minGx: 15, maxGx: 24 }]);
    expect(res.destroyedTiles).toContain('20,1');
    expect(res.destroyedTiles).toContain('16,11');
    expect(res.exploredTiles.length).toBeGreaterThan(res.destroyedTiles.length);
    expect(Array.isArray(res.exploredStamps)).toBe(true);
  });
});
