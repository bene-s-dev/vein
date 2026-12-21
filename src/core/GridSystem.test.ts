import { describe, it, expect, vi } from 'vitest';

vi.mock('./SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playMine: vi.fn(), playGemCollect: vi.fn() }
}));
vi.mock('./Haptics.js', () => ({
  haptics: { mine: vi.fn(), light: vi.fn() }
}));

import {
  GridSystem,
  TILE_TYPES,
  ORE_DATA,
  MINE_ENTRANCE_GX_START,
  MINE_ENTRANCE_GX_END,
  getFossilVariantForDepth
} from './GridSystem.js';

interface TestTile {
  type: string;
  ore: string | null;
  maxHp: number;
  hp: number;
  indestructible: boolean;
  explored: boolean;
}

function createGrid(planet: 'earth' | 'mars' = 'earth') {
  const mockImage: Record<string, any> = {};
  mockImage.setOrigin = () => mockImage;
  mockImage.setScrollFactor = () => mockImage;
  mockImage.setDepth = () => mockImage;

  const mockScene = {
    textures: {
      exists: () => false,
      remove: () => {},
      createCanvas: () => ({})
    },
    add: {
      image: () => mockImage
    }
  };
  const grid = new GridSystem(mockScene);
  grid.currentPlanet = planet;
  return {
    grid,
    gen: (gx: number, gy: number) => grid.generateTile(gx, gy) as unknown as TestTile
  };
}

describe('GridSystem – Weltgenerierung & Balancing-Invarianten', () => {
  it('erzeugt den offenen Minen-Eingang an gy = 0 und unzerstörbare Oberfläche daneben', () => {
    const { gen } = createGrid('earth');
    const entrance = gen(MINE_ENTRANCE_GX_START, 0);
    const entranceEnd = gen(MINE_ENTRANCE_GX_END, 0);
    const surface = gen(0, 0);

    expect(entrance.type).toBe(TILE_TYPES.EMPTY);
    expect(entranceEnd.type).toBe(TILE_TYPES.EMPTY);
    expect(surface.type).toBe(TILE_TYPES.SURFACE);
    expect(surface.indestructible).toBe(true);
  });

  it('nutzt die sanfte Stein-Übergangszone zwischen 51m und 100m (110 HP statt 160 HP)', () => {
    const { gen } = createGrid('earth');
    let foundTransitionStone = false;
    let foundDeepStone = false;

    for (let gx = -40; gx <= 40; gx++) {
      const tTrans = gen(gx, 70);
      if (tTrans.type === TILE_TYPES.STONE && !tTrans.ore) {
        expect(tTrans.maxHp).toBe(110);
        foundTransitionStone = true;
      }
      const tDeep = gen(gx, 140);
      if (tDeep.type === TILE_TYPES.STONE && !tDeep.ore) {
        expect(tDeep.maxHp).toBe(160);
        foundDeepStone = true;
      }
    }
    expect(foundTransitionStone).toBe(true);
    expect(foundDeepStone).toBe(true);
  });

  it('wendet die gestauchte Erz-Härte (1 + (hardness - 1) * 0.4) konsistent an', () => {
    const { gen } = createGrid('earth');
    let checked = 0;
    for (let gx = -80; gx <= 80; gx++) {
      const tile = gen(gx, 1750);
      if (tile.ore && ORE_DATA[tile.ore] && tile.type === TILE_TYPES.OBSIDIAN) {
        const expected = Math.round(1800 * (1 + (ORE_DATA[tile.ore].hardness - 1) * 0.4));
        expect(tile.maxHp).toBe(expected);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('generiert auf 1700m primär Tiefenerze statt flacher Kohle/Kupfer-Linsen', () => {
    const { gen } = createGrid('earth');
    let totalOres = 0;
    let shallowCopperCoal = 0;
    let highTierOres = 0;
    const highSet = new Set(['diamond', 'titanium', 'platinum', 'uranium', 'obsidian_gem', 'dark_matter']);

    for (let gy = 1700; gy < 1720; gy++) {
      for (let gx = -40; gx <= 40; gx++) {
        const tile = gen(gx, gy);
        if (tile.ore) {
          totalOres++;
          if (tile.ore === 'coal' || tile.ore === 'copper') shallowCopperCoal++;
          if (highSet.has(tile.ore)) highTierOres++;
        }
      }
    }
    expect(totalOres).toBeGreaterThan(100);
    expect(highTierOres).toBeGreaterThan(shallowCopperCoal);
  });

  it('trennt Mars- und Erd-Erzpools sauber', () => {
    const { gen } = createGrid('mars');
    let marsOresFound = 0;
    for (let gx = -50; gx <= 50; gx++) {
      const tile = gen(gx, 250);
      if (tile.ore) {
        expect(ORE_DATA[tile.ore].isMars).toBe(true);
        marsOresFound++;
      }
    }
    expect(marsOresFound).toBeGreaterThan(5);
  });

  it('wählt Fossilien-Varianten korrekt nach Tiefe', () => {
    expect(getFossilVariantForDepth(20).id).toBe('ammonite');
    expect(getFossilVariantForDepth(120).id).toBe('trilobite');
    expect(getFossilVariantForDepth(400).id).toBe('amber');
  });
});
