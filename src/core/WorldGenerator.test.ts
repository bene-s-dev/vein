import { describe, it, expect } from 'vitest';
import { generateWorldTile, getEffectiveOreWeight, STARTER_ORE_GUARANTEE } from './WorldGenerator.js';
import { ORE_DATA, TILE_TYPES, MINE_ENTRANCE_GX_START } from '../config/oreConfig.js';

describe('WorldGenerator', () => {
  it('returns null above surface, empty at mine entrance, and indestructible surface elsewhere on gy=0', () => {
    expect(generateWorldTile(15, -1, 'earth', false, false)).toBeNull();

    const entrance = generateWorldTile(MINE_ENTRANCE_GX_START, 0, 'earth', false, false);
    expect(entrance?.type).toBe(TILE_TYPES.EMPTY);

    const earthSurface = generateWorldTile(0, 0, 'earth', false, false);
    expect(earthSurface?.type).toBe(TILE_TYPES.SURFACE);
    expect(earthSurface?.indestructible).toBe(true);

    const marsSurface = generateWorldTile(0, 0, 'mars', false, false);
    expect(marsSurface?.type).toBe(TILE_TYPES.MARS_SURFACE);
    expect(marsSurface?.indestructible).toBe(true);
  });

  it('always returns empty explored tile when coordinate is already destroyed', () => {
    const tile = generateWorldTile(4, 250, 'earth', true, false);
    expect(tile).toEqual({
      type: TILE_TYPES.EMPTY,
      ore: null,
      maxHp: 0,
      hp: 0,
      indestructible: false,
      explored: true
    });
  });

  it('decays shallow ore weights in deep layers while preserving coal minimum floor', () => {
    const coalAt10 = getEffectiveOreWeight('coal', ORE_DATA.coal, 10);
    const coalAt2000 = getEffectiveOreWeight('coal', ORE_DATA.coal, 2000);
    expect(coalAt2000).toBeLessThan(coalAt10);
    expect(coalAt2000).toBeGreaterThanOrEqual(1.2);

    const copperAt2000 = getEffectiveOreWeight('copper', ORE_DATA.copper, 2000);
    expect(copperAt2000).toBeGreaterThanOrEqual(0.25);
    expect(copperAt2000).toBeLessThan(ORE_DATA.copper.rarityWeight);
  });

  it('generates deterministic Earth and Mars strata tiles', () => {
    const t1 = generateWorldTile(5, 30, 'earth', false, false);
    const t2 = generateWorldTile(5, 30, 'earth', false, false);
    expect(t1).toEqual(t2);
    expect(t1?.type).toBe(TILE_TYPES.DIRT);

    const marsDeep = generateWorldTile(5, 30, 'mars', false, false);
    expect(marsDeep?.type).toBe(TILE_TYPES.MARS_BASALT);
    expect(marsDeep!.maxHp).toBeGreaterThanOrEqual(950);
  });

  it('guarantees deterministic starter coal and copper near the Earth mine entrance', () => {
    let coalCount = 0;
    let copperCount = 0;
    for (const [coord, expectedOre] of Object.entries(STARTER_ORE_GUARANTEE)) {
      const [gx, gy] = coord.split(',').map(Number);
      const tile = generateWorldTile(gx, gy, 'earth', false, false);
      expect(tile?.ore).toBe(expectedOre);
      if (expectedOre === 'coal') coalCount++;
      if (expectedOre === 'copper') copperCount++;
    }
    expect(coalCount).toBeGreaterThanOrEqual(4);
    expect(copperCount).toBeGreaterThanOrEqual(4);
  });
});
