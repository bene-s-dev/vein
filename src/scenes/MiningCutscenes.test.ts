import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    BlendModes: { ADD: 1 },
    Math: {
      Distance: {
        Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1)
      }
    },
    Geom: {
      Rectangle: class Rectangle {
        static Contains = () => true;
      }
    }
  }
}));

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: {
    playSeismicPing: vi.fn(),
    playClick: vi.fn(),
    playError: vi.fn(),
    playExplosion: vi.fn()
  }
}));

vi.mock('../core/Haptics.js', () => ({
  haptics: {
    tap: vi.fn(),
    explosion: vi.fn()
  }
}));

import {
  normalizeBlastSize,
  calculateTntBlastDamage,
  collectTntBlastCoords,
  computeSeismicWaveDelay,
  collectSeismicScanCandidates,
  isLongRangeSonarUnlocked,
  findBestSeismicTarget,
  simplifyRescuePath,
  findRescueTunnelPath
} from './MiningCutscenes.js';
import { TILE_SIZE, TILE_TYPES } from '../core/GridSystem.js';

describe('MiningCutscenes TNT helpers', () => {
  it('normalizes blast size to odd integers >= 3', () => {
    expect(normalizeBlastSize(1)).toEqual({ size: 3, radius: 1 });
    expect(normalizeBlastSize(3)).toEqual({ size: 3, radius: 1 });
    expect(normalizeBlastSize(4)).toEqual({ size: 5, radius: 2 });
    expect(normalizeBlastSize(5)).toEqual({ size: 5, radius: 2 });
    expect(normalizeBlastSize(6.2)).toEqual({ size: 7, radius: 3 });
  });

  it('scales TNT blast damage by researched tier (clamped 1..5)', () => {
    expect(calculateTntBlastDamage(undefined)).toBe(220);
    expect(calculateTntBlastDamage(0)).toBe(220);
    expect(calculateTntBlastDamage(1)).toBe(220);
    expect(calculateTntBlastDamage(2)).toBe(Math.round(220 * 1.65));
    expect(calculateTntBlastDamage(5)).toBe(Math.round(220 * Math.pow(1.65, 4)));
    expect(calculateTntBlastDamage(99)).toBe(calculateTntBlastDamage(5));
  });

  it('collects symmetric blast coordinates and excludes surface rows (gy <= 0)', () => {
    const deep3x3 = collectTntBlastCoords(10, 5, 3);
    expect(deep3x3).toHaveLength(9);
    expect(deep3x3).toContainEqual({ gx: 9, gy: 4 });
    expect(deep3x3).toContainEqual({ gx: 11, gy: 6 });

    const deep5x5 = collectTntBlastCoords(10.4, 5.1, 4);
    expect(deep5x5).toHaveLength(25);

    const nearSurface = collectTntBlastCoords(10, 1, 3);
    expect(nearSurface).toHaveLength(6);
    expect(nearSurface.every(c => c.gy > 0)).toBe(true);
  });
});

describe('MiningCutscenes seismic sonar helpers', () => {
  it('computes monotonically increasing cubic-ease-out wave delays', () => {
    const maxRadiusPx = 5 * TILE_SIZE;
    const d1 = computeSeismicWaveDelay(1.5, maxRadiusPx, 680);
    const d2 = computeSeismicWaveDelay(3.0, maxRadiusPx, 680);
    const d3 = computeSeismicWaveDelay(4.8, maxRadiusPx, 680);

    expect(d1).toBeGreaterThanOrEqual(0);
    expect(d2).toBeGreaterThan(d1);
    expect(d3).toBeGreaterThan(d2);
    expect(d3).toBeLessThanOrEqual(Math.round(680 * 0.82));
  });

  it('collects unexplored ore, cache, water sample, and deep geode cavity pings in scan ring', () => {
    const tiles = new Map<string, any>([
      // Inside minVisibleDist (should be ignored)
      ['10,51', { type: TILE_TYPES.DIRT, ore: 'copper', explored: false }],
      // Explored ore (should be ignored)
      ['13,50', { type: TILE_TYPES.DIRT, ore: 'copper', explored: true }],
      // Valid dirt ore -> tile_dirt_ore
      ['13,51', { type: TILE_TYPES.DIRT, ore: 'copper', explored: false }],
      // Valid fossil cache
      ['10,53', { type: TILE_TYPES.CACHE, explored: false }],
      // Valid Mars water sample
      ['7,50', { type: TILE_TYPES.MARS_WATER_SAMPLE, explored: false }],
      // Valid deep geode cavity (gy >= 40)
      ['10,47', { type: TILE_TYPES.EMPTY, explored: false }],
      // Outside scan radius (baseSensor 1.8 + 3.2 = 5.0)
      ['16,50', { type: TILE_TYPES.STONE, ore: 'iron', explored: false }]
    ]);

    const candidates = collectSeismicScanCandidates({
      pGx: 10,
      pGy: 50,
      baseSensor: 1.8,
      waveDuration: 680,
      getTile: (gx, gy) => tiles.get(`${gx},${gy}`) ?? null,
      getShaftTexture: () => 'tile_shaft_granite',
      textureExists: (key) => key !== 'missing_tex'
    });

    expect(candidates).toHaveLength(4);

    const orePing = candidates.find(c => c.tile.ore === 'copper');
    expect(orePing?.bgTexKey).toBe('tile_dirt_ore');
    expect(orePing?.oreTexKey).toBe('ore_copper');
    expect(orePing?.isShaftPing).toBe(false);

    const cachePing = candidates.find(c => c.tile.type === TILE_TYPES.CACHE);
    expect(cachePing?.bgTexKey).toBeTruthy();

    const waterPing = candidates.find(c => c.tile.type === TILE_TYPES.MARS_WATER_SAMPLE);
    expect(waterPing?.bgTexKey).toBe('tile_mars_water_sample');

    const cavityPing = candidates.find(c => c.isShaftPing);
    expect(cavityPing?.bgTexKey).toBe('tile_shaft_granite');
  });

  it('caps seismic scan candidates at maxPings and ignores shallow empty cavities', () => {
    const candidates = collectSeismicScanCandidates({
      pGx: 10,
      pGy: 10,
      baseSensor: 1.8,
      waveDuration: 680,
      getTile: (_gx, gy) => (gy < 12 ? { type: TILE_TYPES.EMPTY, explored: false } : { type: TILE_TYPES.STONE, ore: 'copper', explored: false }),
      textureExists: () => true,
      maxPings: 5
    });

    expect(candidates).toHaveLength(5);
    expect(candidates.every(c => !c.isShaftPing)).toBe(true);
  });
});

describe('MiningCutscenes rescue pathfinding helpers', () => {
  it('simplifies collinear waypoints while preserving turns and endpoints', () => {
    const pts = [
      { gx: 20, gy: -1, x: 656, y: -16 },
      { gx: 20, gy: 0, x: 656, y: 16 },
      { gx: 20, gy: 1, x: 656, y: 48 },
      { gx: 20, gy: 2, x: 656, y: 80 },
      { gx: 21, gy: 2, x: 688, y: 80 },
      { gx: 22, gy: 2, x: 720, y: 80 }
    ];

    const simplified = simplifyRescuePath(pts);
    expect(simplified).toEqual([
      pts[0],
      pts[3],
      pts[5]
    ]);
  });

  it('finds BFS tunnel path through carved tiles and falls back when blocked', () => {
    const carved = new Set(['20,0', '20,1', '20,2', '21,2', '22,2']);
    const path = findRescueTunnelPath(20, -1, 22, 2, true, (gx, gy) => !carved.has(`${gx},${gy}`));

    expect(path[0]).toMatchObject({ gx: 20, gy: -1 });
    expect(path[path.length - 1]).toMatchObject({ gx: 22, gy: 2 });
    expect(path).toHaveLength(6);

    // Blocked destination falls back via weighted path to target
    const fallback = findRescueTunnelPath(20, -1, 22, 2, true, () => true);
    expect(fallback[0]).toMatchObject({ gx: 20, gy: -1 });
    expect(fallback[fallback.length - 1]).toMatchObject({ gx: 22, gy: 2 });
  });

  it('folgt freigebohrten Tunneln weit außerhalb von gx=5..45 und minimiert Durchbrüche bei Verschüttung', () => {
    const carved = new Set<string>();
    for (let y = 0; y <= 5; y++) carved.add(`20,${y}`);
    for (let x = 20; x <= 60; x++) carved.add(`${x},5`);
    const openPath = findRescueTunnelPath(20, -1, 60, 5, true, (gx, gy) => !carved.has(`${gx},${gy}`));
    expect(openPath[0]).toMatchObject({ gx: 20, gy: -1 });
    expect(openPath[openPath.length - 1]).toMatchObject({ gx: 60, gy: 5 });
    // Keine einzige solide Kachel betreten!
    const solidSteps = openPath.filter(wp => wp.gy >= 1 && !carved.has(`${wp.gx},${wp.gy}`));
    expect(solidSteps).toHaveLength(0);

    // 1 Verschüttungs-Block bei (40, 5): Pfad bleibt im Tunnel und durchbricht exakt diesen 1 Block
    carved.delete('40,5');
    const cavedInPath = findRescueTunnelPath(20, -1, 60, 5, true, (gx, gy) => !carved.has(`${gx},${gy}`));
    const blastedSteps = cavedInPath.filter(wp => wp.gy >= 1 && !carved.has(`${wp.gx},${wp.gy}`));
    expect(blastedSteps).toHaveLength(1);
    expect(blastedSteps[0]).toMatchObject({ gx: 40, gy: 5 });
  });
});

describe('MiningCutscenes long-range sonar target tracking', () => {
  it('unlocks long-range sonar arrow only when radar is maxed for current planet', () => {
    expect(isLongRangeSonarUnlocked(9, 'earth')).toBe(false);
    expect(isLongRangeSonarUnlocked(10, 'earth')).toBe(true);
    expect(isLongRangeSonarUnlocked(14, 'mars')).toBe(false);
    expect(isLongRangeSonarUnlocked(15, 'mars')).toBe(true);
  });

  it('finds the highest-value unexplored long-range target and prioritizes Mars water samples', () => {
    const tiles = new Map<string, any>([
      ['25,20', { type: TILE_TYPES.STONE, ore: 'iron', explored: false }],
      ['30,25', { type: TILE_TYPES.OBSIDIAN, ore: 'diamond', explored: false }],
      ['22,20', { type: TILE_TYPES.OBSIDIAN, ore: 'dark_matter', explored: true }]
    ]);

    const bestEarth = findBestSeismicTarget({
      pGx: 15,
      pGy: 20,
      baseSensor: 11,
      getTile: (gx, gy) => tiles.get(`${gx},${gy}`) || null
    });
    expect(bestEarth?.oreKey).toBe('diamond');
    expect(bestEarth?.gx).toBe(30);

    tiles.set('5,35', { type: TILE_TYPES.MARS_WATER_SAMPLE, ore: null, explored: false });
    const bestMars = findBestSeismicTarget({
      pGx: 15,
      pGy: 20,
      baseSensor: 25,
      getTile: (gx, gy) => tiles.get(`${gx},${gy}`) || null
    });
    expect(bestMars?.kind).toBe('water_sample');
    expect(bestMars?.label).toBe('Wasserprobe');
  });
});
