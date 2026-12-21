import { describe, it, expect } from 'vitest';
import {
  createFireNoiseGrid,
  createFireColorLUT,
  sampleFireNoise,
  getBurnerFireTop
} from './BurnerFireRenderer.js';

describe('BurnerFireRenderer – Noise, Blackbody-LUT & Flammenhöhe', () => {
  it('erzeugt deterministische 64x64 Noise-Werte im Bereich [0, 1)', () => {
    const gridA = createFireNoiseGrid(64);
    const gridB = createFireNoiseGrid(64);
    expect(gridA).toHaveLength(4096);
    expect(gridA[0]).toBe(gridB[0]);
    for (let i = 0; i < 100; i++) {
      expect(gridA[i]).toBeGreaterThanOrEqual(0);
      expect(gridA[i]).toBeLessThan(1);
    }
    const s = sampleFireNoise(gridA, -3.4, 72.8);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(1);
  });

  it('erzeugt eine 256-stufige Blackbody-LUT von dunkel (#070709) bis Weißglut', () => {
    const lut = createFireColorLUT();
    expect(lut).toHaveLength(256 * 3);
    expect([lut[0], lut[1], lut[2]]).toEqual([7, 7, 9]);
    expect(lut[255 * 3]).toBeGreaterThan(240);
    expect(lut[255 * 3 + 1]).toBeGreaterThan(240);
  });

  it('lässt den oberen Flammensaum mit steigendem Druck nach oben (kleineres y) wandern', () => {
    expect(getBurnerFireTop(0)).toBe(54);
    expect(getBurnerFireTop(0.2)).toBeGreaterThan(getBurnerFireTop(0.6));
    expect(getBurnerFireTop(0.6)).toBeGreaterThan(getBurnerFireTop(1.0));
  });
});
