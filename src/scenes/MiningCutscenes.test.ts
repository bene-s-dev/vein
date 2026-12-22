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
    playExplosion: vi.fn(),
    playGemCollect: vi.fn(),
    playCargoFull: vi.fn()
  }
}));

vi.mock('../core/Haptics.js', () => ({
  haptics: {
    tap: vi.fn(),
    explosion: vi.fn()
  }
}));

import {
  MiningCutscenes,
  normalizeBlastSize,
  calculateTntBlastDamage,
  getTntOreCap,
  TNT_ORE_CAP_BY_TIER,
  TNT_ORE_XP_MULTIPLIER,
  collectTntBlastCoords,
  computeSeismicWaveDelay,
  collectSeismicScanCandidates,
  isLongRangeSonarUnlocked,
  findBestSeismicTarget,
  simplifyRescuePath,
  findRescueTunnelPath
} from './MiningCutscenes.js';
import { TILE_SIZE, TILE_TYPES } from '../core/GridSystem.js';
import { EXPEDITION_ITEMS, getExpeditionItemPrice } from '../config/buildingsConfig.js';
import { Player } from '../core/Player.js';
import { MissionSystem } from '../core/MissionSystem.js';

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

  it('kappt die TNT-Erzausbeute pro Stufe auf 4/8/12/16/20', () => {
    expect([...TNT_ORE_CAP_BY_TIER]).toEqual([4, 8, 12, 16, 20]);
    expect(TNT_ORE_XP_MULTIPLIER).toBe(0.25);
    expect(getTntOreCap(undefined)).toBe(4);
    expect(getTntOreCap(0)).toBe(4);
    expect(getTntOreCap(1)).toBe(4);
    expect(getTntOreCap(2)).toBe(8);
    expect(getTntOreCap(3)).toBe(12);
    expect(getTntOreCap(4)).toBe(16);
    expect(getTntOreCap(5)).toBe(20);
    expect(getTntOreCap(99)).toBe(20);
  });

  it('berechnet TNT-Preise nach 400 * 3.5^(tier-1)', () => {
    const tnt = EXPEDITION_ITEMS.find(i => i.key === 'dynamite')!;
    expect(tnt.price).toBe(400);
    expect(getExpeditionItemPrice({ researchedTnt: 1 }, tnt)).toBe(400);
    expect(getExpeditionItemPrice({ researchedTnt: 2 }, tnt)).toBe(1400);
    expect(getExpeditionItemPrice({ researchedTnt: 3 }, tnt)).toBe(4900);
    expect(getExpeditionItemPrice({ researchedTnt: 4 }, tnt)).toBe(17150);
    expect(getExpeditionItemPrice({ researchedTnt: 5 }, tnt)).toBe(60025);
    expect(getExpeditionItemPrice({ researchedTnt: 99 }, tnt)).toBe(60025);
  });

  it('zerstört Kacheln jenseits des Erz-Caps ohne Erz/EP und gibt klares Feedback', () => {
    const tiles = new Map<string, any>();
    const centerGx = 10;
    const centerGy = 10;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        tiles.set(`${centerGx + dx},${centerGy + dy}`, { type: 'stone', ore: 'iron', indestructible: false });
      }
    }
    const damageTile = vi.fn((gx: number, gy: number) => {
      const key = `${gx},${gy}`;
      const tile = tiles.get(key);
      if (!tile) return null;
      tile.type = 'empty';
      return { destroyed: true, ore: tile.ore };
    });
    const collectOre = vi.fn();
    const showToast = vi.fn();
    const player: any = {
      researchedTnt: 2, // Cap 8 bei 5x5-Feld (25 Erz)
      isCargoFull: false,
      stats: {},
      discoverOre: vi.fn(),
      collectOre,
      sprite: { x: 5000, y: 5000 },
      x: 5000,
      y: 5000,
      takeDamage: vi.fn()
    };
    const scene: any = {
      currentPlanet: 'earth',
      player,
      gridSystem: {
        getTile: (gx: number, gy: number) => tiles.get(`${gx},${gy}`) || null,
        damageTile,
        updateViewport: vi.fn(),
        checkBoulderFall: vi.fn(),
        fogDirty: false,
        lastCamX: null
      },
      hud: { showToast },
      events: { emit: vi.fn() },
      add: { circle: () => ({ setDepth: () => ({ destroy: vi.fn() }), destroy: vi.fn() }) },
      tweens: { add: (cfg: any) => cfg.onComplete?.() },
      cameras: { main: { shake: vi.fn() } }
    };
    const cutscenes = new MiningCutscenes(scene);
    cutscenes.explodeDynamite(centerGx, centerGy, 5);

    // Alle 25 Kacheln brechen, aber nur 8 Erze werden geborgen
    expect(damageTile).toHaveBeenCalledTimes(25);
    expect(collectOre).toHaveBeenCalledTimes(8);
    for (const call of collectOre.mock.calls) {
      expect(call[0]).toBe('iron');
      expect(call[1]).toEqual({ xpMultiplier: 0.25, skipMissionCredit: true });
    }
    expect(player.stats.totalTilesMined).toBe(25);
    expect(showToast).toHaveBeenCalledWith('8 von 25 Erz geborgen – Rest zerstört', 'warning');
  });

  it('TNT-Erz zählt Statistik genau einmal und schaltet keine COLLECT_ORE-Mission weiter (echter Player-Pfad)', () => {
    const tiles = new Map<string, any>();
    const centerGx = 10;
    const centerGy = 10;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        tiles.set(`${centerGx + dx},${centerGy + dy}`, { type: 'stone', ore: 'iron', indestructible: false });
      }
    }

    const listeners = new Map<string, Array<(...args: any[]) => void>>();
    const events = {
      on: (name: string, fn: (...args: any[]) => void) => {
        if (!listeners.has(name)) listeners.set(name, []);
        listeners.get(name)!.push(fn);
      },
      emit: (name: string, ...args: any[]) => {
        (listeners.get(name) || []).forEach((fn) => fn(...args));
      }
    };

    const player = Object.create(Player.prototype) as any;
    player.cargo = [];
    player.waterSamples = 0;
    player.maxCargo = 100;
    player.discoveredOres = new Set();
    player.researchedTnt = 2; // Cap 8
    player.level = 1;
    player.cash = 0;
    player.highestDepthReached = 0;
    player.gy = 0;
    player.components = {};
    player.stats = { totalTilesMined: 0, totalOresMined: {}, totalCashEarned: 0, missionsCompleted: 0, researchCompleted: 0 };
    player.addXp = vi.fn();
    player.takeDamage = vi.fn();
    player.sprite = { x: 5000, y: 5000 };
    player.x = 5000;
    player.y = 5000;

    const showToast = vi.fn();
    const scene: any = {
      currentPlanet: 'earth',
      isRestoringState: true,
      player,
      events,
      gridSystem: {
        getTile: (gx: number, gy: number) => tiles.get(`${gx},${gy}`) || null,
        damageTile: (gx: number, gy: number) => {
          const key = `${gx},${gy}`;
          const tile = tiles.get(key);
          if (!tile) return null;
          tile.type = 'empty';
          return { destroyed: true, ore: tile.ore };
        },
        updateViewport: vi.fn(),
        checkBoulderFall: vi.fn(),
        fogDirty: false,
        lastCamX: null
      },
      hud: { showToast },
      add: { circle: () => ({ setDepth: () => ({ destroy: vi.fn() }), destroy: vi.fn() }) },
      tweens: { add: (cfg: any) => cfg.onComplete?.() },
      cameras: { main: { shake: vi.fn() } }
    };
    player.scene = scene;

    const missionSystem = new MissionSystem(scene, player);
    missionSystem.availableMissions = [{
      id: 'tnt_iron_test',
      title: 'Eisen sammeln',
      desc: 'Test',
      type: 'COLLECT_ORE',
      targetOre: 'iron',
      targetCount: 5,
      rewardCash: 100,
      rewardXp: 10,
      minLevel: 1,
      progress: 0,
      isCompleted: false
    }];

    const cutscenes = new MiningCutscenes(scene);
    cutscenes.explodeDynamite(centerGx, centerGy, 5);

    // 8 Erze geborgen: Statistik genau einmal (nicht zusätzlich in der Cutscene), Mission bleibt bei 0.
    expect(player.cargo).toHaveLength(8);
    expect(player.stats.totalOresMined.iron).toBe(8);
    expect(player.discoveredOres.has('iron')).toBe(true);
    const missionAfterTnt = missionSystem.availableMissions.find((m) => m.id === 'tnt_iron_test')!;
    expect(missionAfterTnt.progress).toBe(0);
    expect(missionAfterTnt.isCompleted).toBe(false);

    // Normaler Abbau-Pfad rechnet die Mission weiterhin genau einmal an.
    player.collectOre('iron');
    const missionAfterNormal = missionSystem.availableMissions.find((m) => m.id === 'tnt_iron_test')!;
    expect(missionAfterNormal.progress).toBe(1);
    expect(player.stats.totalOresMined.iron).toBe(9);
  });

  it('behält bei vollem Laderaum das bisherige Verhalten bei (Erz geht verloren)', () => {
    const tiles = new Map<string, any>();
    const centerGx = 10;
    const centerGy = 10;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        tiles.set(`${centerGx + dx},${centerGy + dy}`, { type: 'stone', ore: 'iron', indestructible: false });
      }
    }
    const collectOre = vi.fn();
    const showToast = vi.fn();
    const player: any = {
      researchedTnt: 2,
      isCargoFull: true,
      stats: {},
      discoverOre: vi.fn(),
      collectOre,
      sprite: { x: 5000, y: 5000 },
      x: 5000,
      y: 5000,
      takeDamage: vi.fn()
    };
    const scene: any = {
      currentPlanet: 'earth',
      player,
      gridSystem: {
        getTile: (gx: number, gy: number) => tiles.get(`${gx},${gy}`) || null,
        damageTile: (gx: number, gy: number) => {
          const key = `${gx},${gy}`;
          const tile = tiles.get(key);
          if (!tile) return null;
          tile.type = 'empty';
          return { destroyed: true, ore: tile.ore };
        },
        updateViewport: vi.fn(),
        checkBoulderFall: vi.fn(),
        fogDirty: false,
        lastCamX: null
      },
      hud: { showToast },
      events: { emit: vi.fn() },
      add: { circle: () => ({ setDepth: () => ({ destroy: vi.fn() }), destroy: vi.fn() }) },
      tweens: { add: (cfg: any) => cfg.onComplete?.() },
      cameras: { main: { shake: vi.fn() } }
    };
    const cutscenes = new MiningCutscenes(scene);
    cutscenes.explodeDynamite(centerGx, centerGy, 5);

    expect(collectOre).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith('Laderaum voll – 25× Erz durch Sprengung verloren', 'warning');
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

    // Blocked destination falls back to vertical shaft then horizontal leg
    const fallback = findRescueTunnelPath(20, -1, 22, 2, true, () => true);
    expect(fallback[0]).toMatchObject({ gx: 20, gy: -1 });
    expect(fallback[fallback.length - 1]).toMatchObject({ gx: 22, gy: 2 });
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
