import { describe, it, expect } from 'vitest';
import {
  ORE_DATA,
  EARTH_ORE_KEYS,
  MARS_ORE_KEYS,
  hashCoord,
  getDepthTint,
  getOreDepthTint,
  getFossilVariantForDepth
} from './oreConfig.js';

describe('oreConfig – Erz-Pools, Hashing, Tints & Fossilien', () => {
  it('trennt Erd- und Mars-Erzkeys sauber und erhält Legacy-Aliase', () => {
    expect(EARTH_ORE_KEYS.length).toBe(15);
    expect(MARS_ORE_KEYS).toHaveLength(5);
    expect(ORE_DATA.komet).toBe(ORE_DATA.basalt);
    expect(ORE_DATA.nebula).toBe(ORE_DATA.andesit);
    expect(ORE_DATA.supernova).toBe(ORE_DATA.ares_core);
  });

  it('liefert deterministische Hashes im Bereich [0, 1)', () => {
    const a = hashCoord(12, 345, 777);
    const b = hashCoord(12, 345, 777);
    const c = hashCoord(13, 345, 777);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
  });

  it('klemmt Tiefen-Tint-LUTs an den Grenzen (y <= 0 und y > 5000)', () => {
    expect(getDepthTint(0)).toBe(0xffffff);
    expect(getDepthTint(-50)).toBe(0xffffff);
    expect(getDepthTint(99999)).toBe(getDepthTint(5000));
    expect(getOreDepthTint(0)).toBe(0xffffff);
    expect(getOreDepthTint(99999)).toBe(getOreDepthTint(5000));
    expect(getOreDepthTint(1500)).toBeGreaterThan(getDepthTint(1500));
  });

  it('wählt Fossilien-Varianten korrekt nach Tiefen-Schwellen', () => {
    expect(getFossilVariantForDepth(0).id).toBe('ammonite');
    expect(getFossilVariantForDepth(99).id).toBe('ammonite');
    expect(getFossilVariantForDepth(100).id).toBe('trilobite');
    expect(getFossilVariantForDepth(320).id).toBe('amber');
  });
});
