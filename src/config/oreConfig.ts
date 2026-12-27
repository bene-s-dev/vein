/**
 * oreConfig.ts
 * Welt-Konstanten, Kacheltypen, Erz-Definitionen (Erde & Mars),
 * deterministisches Koordinaten-Hashing, Tiefen-Tint-LUTs & Fossilien-Varianten.
 */

export const TILE_SIZE = 32;

export const TILE_TYPES = {
  EMPTY: 'empty',
  SURFACE: 'tile_surface',
  DIRT: 'tile_dirt',
  DIRT_ORE: 'tile_dirt_ore',
  STONE: 'tile_stone',
  GAS: 'tile_gas',
  GRANITE: 'tile_granite',
  OBSIDIAN: 'tile_obsidian',
  BOULDER: 'tile_boulder',
  LAVA: 'tile_lava',
  CACHE: 'tile_cache',
  MARS_WATER_SAMPLE: 'tile_mars_water_sample',
  MARS_PROBE: 'tile_mars_probe',
  MARS_ALIEN_BLUEPRINT: 'tile_mars_alien_blueprint',
  MARS_SURFACE: 'tile_mars_surface',
  MARS_BASALT: 'tile_mars_basalt',
  MARS_ANDESIT: 'tile_mars_andesit',
  MARS_OLIVIN: 'tile_mars_olivin',
  MARS_SEDIMENT: 'tile_mars_sediment',
  // Rückwärtskompatibilität für alte Spielstände:
  MARS_REGOLITH: 'tile_mars_basalt',
  MARS_ASTEROID: 'tile_mars_andesit',
  MARS_METEORIT: 'tile_mars_olivin',
  MARS_VORTEX: 'tile_mars_sediment',
  MARS_MONOLITH: 'tile_mars_sediment'
} as const;

export type TileType = typeof TILE_TYPES[keyof typeof TILE_TYPES];

export const MINE_ENTRANCE_GX_START = 19;
export const MINE_ENTRANCE_GX_END = 20;

export interface OreDefinition {
  id: string;
  name: string;
  color: string;
  sprite: string;
  value: number;
  hardness: number;
  minDepth: number;
  rarityWeight: number;
  isMars?: boolean;
}

export interface FossilVariant {
  id: 'ammonite' | 'trilobite' | 'amber';
  name: string;
  sprite: string;
  rewardMult: number;
}

export function hashCoord(gx: number, gy: number, seed = 1337): number {
  let h = (gx * 374761393 + gy * 668265263 + seed * 999983) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const ORE_DATA: Record<string, OreDefinition> = {
  coal: {
    id: 'coal',
    name: 'Kohle',
    color: '#09090b',
    sprite: 'ore_coal',
    value: 25,
    hardness: 1.0,
    minDepth: 0,
    rarityWeight: 18.0
  },
  copper: {
    id: 'copper',
    name: 'Kupfer',
    color: '#b87333',
    sprite: 'ore_copper',
    value: 55,
    hardness: 1.3,
    minDepth: 5,
    rarityWeight: 14.0
  },
  iron: {
    id: 'iron',
    name: 'Eisen',
    color: '#8b9bb4',
    sprite: 'ore_iron',
    value: 120,
    hardness: 1.7,
    minDepth: 18,
    rarityWeight: 10.0
  },
  tin: {
    id: 'tin',
    name: 'Zinn',
    color: '#cbd5e1',
    sprite: 'ore_tin',
    value: 210,
    hardness: 2.0,
    minDepth: 65,
    rarityWeight: 7.5
  },
  silver: {
    id: 'silver',
    name: 'Silber',
    color: '#e2e8f0',
    sprite: 'ore_silver',
    value: 380,
    hardness: 2.3,
    minDepth: 130,
    rarityWeight: 5.5
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    color: '#fbbf24',
    sprite: 'ore_gold',
    value: 650,
    hardness: 2.6,
    minDepth: 220,
    rarityWeight: 4.2
  },
  emerald: {
    id: 'emerald',
    name: 'Smaragd',
    color: '#10b981',
    sprite: 'ore_emerald',
    value: 1100,
    hardness: 3.0,
    minDepth: 340,
    rarityWeight: 3.0
  },
  sapphire: {
    id: 'sapphire',
    name: 'Saphir',
    color: '#3b82f6',
    sprite: 'ore_sapphire',
    value: 1800,
    hardness: 3.3,
    minDepth: 490,
    rarityWeight: 2.4
  },
  ruby: {
    id: 'ruby',
    name: 'Rubin',
    color: '#ef4444',
    sprite: 'ore_ruby',
    value: 2900,
    hardness: 3.6,
    minDepth: 680,
    rarityWeight: 1.9
  },
  diamond: {
    id: 'diamond',
    name: 'Diamant',
    color: '#38bdf8',
    sprite: 'ore_diamond',
    value: 4800,
    hardness: 4.0,
    minDepth: 890,
    rarityWeight: 1.5
  },
  titanium: {
    id: 'titanium',
    name: 'Titan',
    color: '#94a3b8',
    sprite: 'ore_titanium',
    value: 5600,
    hardness: 4.3,
    minDepth: 1100,
    rarityWeight: 1.3
  },
  platinum: {
    id: 'platinum',
    name: 'Platin',
    color: '#f1f5f9',
    sprite: 'ore_platinum',
    value: 7400,
    hardness: 4.6,
    minDepth: 1300,
    rarityWeight: 1.2
  },
  uranium: {
    id: 'uranium',
    name: 'Uran',
    color: '#4ade80',
    sprite: 'ore_uranium',
    value: 9800,
    hardness: 4.9,
    minDepth: 1450,
    rarityWeight: 1.1
  },
  obsidian_gem: {
    id: 'obsidian_gem',
    name: 'Obsidian-Kern',
    color: '#818cf8',
    sprite: 'ore_obsidian_gem',
    value: 13500,
    hardness: 5.2,
    minDepth: 1600,
    rarityWeight: 1.0
  },
  dark_matter: {
    id: 'dark_matter',
    name: 'Dunkle Materie',
    color: '#c084fc',
    sprite: 'ore_dark_matter',
    value: 19500,
    hardness: 5.5,
    minDepth: 1700,
    rarityWeight: 1.0
  },
  // --- MARS-MINERALIEN & ERZE ---
  basalt: {
    id: 'basalt',
    name: 'Basalt',
    color: '#64748b',
    sprite: 'ore_basalt',
    value: 6000,
    hardness: 2.2,
    minDepth: 5,
    rarityWeight: 14.0,
    isMars: true
  },
  andesit: {
    id: 'andesit',
    name: 'Andesit',
    color: '#94a3b8',
    sprite: 'ore_andesit',
    value: 12500,
    hardness: 3.2,
    minDepth: 60,
    rarityWeight: 9.5,
    isMars: true
  },
  olivin: {
    id: 'olivin',
    name: 'Olivin',
    color: '#84cc16',
    sprite: 'ore_olivin',
    value: 25000,
    hardness: 4.8,
    minDepth: 200,
    rarityWeight: 6.0,
    isMars: true
  },
  karbonat: {
    id: 'karbonat',
    name: 'Karbonat',
    color: '#f59e0b',
    sprite: 'ore_karbonat',
    value: 50000,
    hardness: 6.5,
    minDepth: 550,
    rarityWeight: 3.8,
    isMars: true
  },
  ares_core: {
    id: 'ares_core',
    name: 'Ares-Kernkristall',
    color: '#c084fc',
    sprite: 'ore_supernova',
    value: 105000,
    hardness: 8.5,
    minDepth: 900,
    rarityWeight: 2.4,
    isMars: true
  }
};

// Aliase für bestehende Spielstände (Abwärtskompatibilität)
ORE_DATA.komet = ORE_DATA.basalt;
ORE_DATA.nebula = ORE_DATA.andesit;
ORE_DATA.pulsar = ORE_DATA.olivin;
ORE_DATA.supernova = ORE_DATA.ares_core;
ORE_DATA.quasar = ORE_DATA.karbonat;
ORE_DATA.kosmos = ORE_DATA.karbonat;
ORE_DATA.antimaterie = ORE_DATA.ares_core;

export const MARS_ORE_KEYS: readonly string[] = ['basalt', 'andesit', 'olivin', 'karbonat', 'ares_core'];
export const EARTH_ORE_KEYS: readonly string[] = Object.keys(ORE_DATA).filter(k => !ORE_DATA[k].isMars);

const MAX_DEPTH_LUT = 5000;
const DEPTH_TINT_LUT = new Uint32Array(MAX_DEPTH_LUT + 1);
const ORE_DEPTH_TINT_LUT = new Uint32Array(MAX_DEPTH_LUT + 1);

for (let y = 0; y <= MAX_DEPTH_LUT; y++) {
  if (y === 0) {
    DEPTH_TINT_LUT[y] = 0xffffff;
    ORE_DEPTH_TINT_LUT[y] = 0xffffff;
  } else {
    const t = Math.min(1.0, y / 1500);
    const base = Math.max(0.14, 1.0 - t);
    const r = Math.round(250 * Math.pow(base, 1.15));
    const g = Math.round(220 * Math.pow(base, 1.30));
    const b = Math.round(190 * Math.pow(base, 1.45));
    DEPTH_TINT_LUT[y] = (r << 16) | (g << 8) | b;

    const factor = Math.max(0.40, 1.0 - t * 0.60);
    const v = Math.round(255 * factor);
    ORE_DEPTH_TINT_LUT[y] = (v << 16) | (v << 8) | v;
  }
}

export function getDepthTint(y: number): number {
  if (y <= 0) return 0xffffff;
  if (y <= MAX_DEPTH_LUT) return DEPTH_TINT_LUT[y];
  return DEPTH_TINT_LUT[MAX_DEPTH_LUT];
}

export function getOreDepthTint(y: number): number {
  if (y <= 0) return 0xffffff;
  if (y <= MAX_DEPTH_LUT) return ORE_DEPTH_TINT_LUT[y];
  return ORE_DEPTH_TINT_LUT[MAX_DEPTH_LUT];
}

export function getFossilVariantForDepth(gy = 0): FossilVariant {
  if (gy >= 320) {
    return { id: 'amber', name: 'Urzeit-Bernstein', sprite: 'tile_fossil_amber', rewardMult: 1.85 };
  }
  if (gy >= 100) {
    return { id: 'trilobite', name: 'Trilobit', sprite: 'tile_fossil_trilobite', rewardMult: 1.35 };
  }
  return { id: 'ammonite', name: 'Ammonit', sprite: 'tile_cache', rewardMult: 1.0 };
}
