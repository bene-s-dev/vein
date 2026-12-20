/**
 * GridSystem.js
 * Verwaltet das endlose 2D-Kachelraster (World Grid):
 * - Prozedurale, endlose Generierung nach unten und in beide horizontalen Richtungen
 * - Kumulatives Erzsystem (tiefere Ebenen behalten alte Erze + neue seltene Schätze)
 * - Dunkelheit & Nebel des Krieges (Fog of War): Kacheln außerhalb des Sensor-Radius sind verdunkelt
 * - Dynamisches Culling & Sprite-Pooling
 */

import { soundFx } from './SoundEffects.js';
import { haptics } from './Haptics.js';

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
};

export const MINE_ENTRANCE_GX_START = 19;
export const MINE_ENTRANCE_GX_END = 20;

// Deterministischer Hash für unendliche, konsistente Geländegenerierung
function hashCoord(gx, gy, seed = 1337) {
  let h = (gx * 374761393 + gy * 668265263 + seed * 999983) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------
// ORE DATA (Erz-Eigenschaften)
// ---------------------------------------------------------
export const ORE_DATA = {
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
    value: 7500,
    hardness: 4.3,
    minDepth: 1100,
    rarityWeight: 1.3
  },
  platinum: {
    id: 'platinum',
    name: 'Platin',
    color: '#f1f5f9',
    sprite: 'ore_platinum',
    value: 11500,
    hardness: 4.6,
    minDepth: 1300,
    rarityWeight: 1.2
  },
  uranium: {
    id: 'uranium',
    name: 'Uran',
    color: '#4ade80',
    sprite: 'ore_uranium',
    value: 17000,
    hardness: 4.9,
    minDepth: 1450,
    rarityWeight: 1.1
  },
  obsidian_gem: {
    id: 'obsidian_gem',
    name: 'Obsidian-Kern',
    color: '#818cf8',
    sprite: 'ore_obsidian_gem',
    value: 25000,
    hardness: 5.2,
    minDepth: 1600,
    rarityWeight: 1.0
  },
  dark_matter: {
    id: 'dark_matter',
    name: 'Dunkle Materie',
    color: '#c084fc',
    sprite: 'ore_dark_matter',
    value: 42000,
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

export const MARS_ORE_KEYS = ['basalt', 'andesit', 'olivin', 'karbonat', 'ares_core'];
export const EARTH_ORE_KEYS = Object.keys(ORE_DATA).filter(k => !ORE_DATA[k].isMars);

const MAX_DEPTH_LUT = 5000;
const DEPTH_TINT_LUT = new Uint32Array(MAX_DEPTH_LUT + 1);
const ORE_DEPTH_TINT_LUT = new Uint32Array(MAX_DEPTH_LUT + 1);

for (let y = 0; y <= MAX_DEPTH_LUT; y++) {
  if (y === 0) {
    DEPTH_TINT_LUT[y] = 0xffffff;
    ORE_DEPTH_TINT_LUT[y] = 0xffffff;
  } else {
    const t = Math.min(1.0, y / 1500);
    // Behalte eine gut erkennbare Mindestgrundhelligkeit, damit tiefe Schichten nicht in absoluter Dunkelheit versinken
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

/**
 * Tiefen-Fading: Sanfter Farbübergang von Hellbraun (Erdoberfläche) bis tiefstes Schwarz bei 1500m+
 * Extrem energiesparend & performant via vorberechnetem Uint32Array LUT
 */
export function getDepthTint(y) {
  if (y <= 0) return 0xffffff;
  if (y <= MAX_DEPTH_LUT) return DEPTH_TINT_LUT[y];
  return DEPTH_TINT_LUT[MAX_DEPTH_LUT];
}

/**
 * Erze behalten auch im dunklen Tiefenraum eine dezent glimmende Resthelligkeit
 * Extrem energiesparend & performant via vorberechnetem Uint32Array LUT
 */
export function getOreDepthTint(y) {
  if (y <= 0) return 0xffffff;
  if (y <= MAX_DEPTH_LUT) return ORE_DEPTH_TINT_LUT[y];
  return ORE_DEPTH_TINT_LUT[MAX_DEPTH_LUT];
}

export function getFossilVariantForDepth(gy = 0) {
  if (gy >= 320) {
    return { id: 'amber', name: 'Urzeit-Bernstein', sprite: 'tile_fossil_amber', rewardMult: 1.85 };
  }
  if (gy >= 100) {
    return { id: 'trilobite', name: 'Trilobit', sprite: 'tile_fossil_trilobite', rewardMult: 1.35 };
  }
  return { id: 'ammonite', name: 'Ammonit', sprite: 'tile_cache', rewardMult: 1.0 };
}

export class GridSystem {
  constructor(scene) {
    this.scene = scene;

    // Dynamischer Kachel-Speicher (Map aus `${gx},${gy}` -> Tile)
    this.tiles = new Map();
    this.activeSprites = new Map();
    this.neededKeys = new Set(); // Wiederverwendbares Set gegen Garbage Collection Pressure

    // Verfolgung aller besuchten Positionen (wo man schon war bleibt hell angezeigt)
    this.exploredStamps = [];
    this.exploredTiles = new Set();
    this.destroyedTiles = new Set();
    this.lastStampX = null;
    this.lastStampY = null;

    // Planeten-Zustände (Erde & Mars haben separate Tunnel- und Kacheldaten)
    this.currentPlanet = 'earth';
    this.earthDestroyedTiles = this.destroyedTiles;
    this.marsDestroyedTiles = new Set();
    this.earthExploredTiles = this.exploredTiles;
    this.marsExploredTiles = new Set();
    this.earthTiles = this.tiles;
    this.marsTiles = new Map();

    // Kreisrunde Fog-of-War Textur auf Depth 6 (in World Space verankert!)
    // Vorhandene Textur aus vorheriger MiningScene-Instanz zuerst entfernen, da createCanvas sonst null zurückgibt!
    const initialWidth = 1024;
    const initialHeight = 768;
    if (scene.textures.exists('fog_of_war_overlay')) {
      scene.textures.remove('fog_of_war_overlay');
    }
    this.fogTexture = scene.textures.createCanvas('fog_of_war_overlay', initialWidth, initialHeight);
    this.fogImage = scene.add.image(0, 0, 'fog_of_war_overlay')
      .setOrigin(0, 0)
      .setScrollFactor(1)
      .setDepth(6);
    this.darkRockPattern = null;

    // Intelligentes Dirty-Tracking & Viewport-Pufferung für drastische Akku- und CPU-Ersparnis
    this.fogDirty = true;
    this.tilesDirty = true;
    this.fogBufferReady = false;
    this.fogBufferX = 0;
    this.fogBufferY = 0;
    this.fogBufferW = 0;
    this.fogBufferH = 0;

    this.lastCamX = null;
    this.lastCamY = null;
    this.lastCamW = 0;
    this.lastCamH = 0;
    this.lastPlayerX = null;
    this.lastPlayerY = null;
    this.lastLightIntensity = null;
    this.lastWorkLightOn = null;
  }

  // Erzeugt eine dezente, elegante Gesteinstextur für unerforschtes Erdreich (leichte Struktur)
  createDarkRockPattern() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');

    // Basis: Dunkles, tiefes Slate-Navy
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, 64, 64);

    // Subtile Gesteinsschichten (Sediment-Streifen)
    ctx.fillStyle = '#0a0e18';
    ctx.fillRect(0, 10, 64, 6);
    ctx.fillRect(0, 32, 64, 8);
    ctx.fillRect(0, 48, 64, 5);

    // Feine Mineral-Linien
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(0, 12, 44, 2);
    ctx.fillRect(18, 34, 46, 2);
    ctx.fillRect(0, 50, 36, 1);

    // Subtile mineralische Einschlüsse / Korn-Struktur
    ctx.fillStyle = '#111827';
    const specks = [
      [6, 6], [24, 18], [48, 8], [56, 24],
      [14, 42], [36, 46], [50, 56], [26, 58]
    ];
    for (const [sx, sy] of specks) {
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.fillStyle = '#172134';
    const micro = [
      [14, 13], [36, 20], [52, 15],
      [8, 30], [28, 38], [46, 33]
    ];
    for (const [mx, my] of micro) {
      ctx.fillRect(mx, my, 1, 1);
    }

    return c;
  }

  switchPlanet(planet) {
    if (this.currentPlanet === planet) return;

    // Aktuellen Planeten-Zustand per Referenztausch sichern (kein teures Klonen großer Maps/Sets)
    if (this.currentPlanet === 'earth') {
      this.earthDestroyedTiles = this.destroyedTiles;
      this.earthExploredTiles = this.exploredTiles;
      this.earthTiles = this.tiles;
    } else {
      this.marsDestroyedTiles = this.destroyedTiles;
      this.marsExploredTiles = this.exploredTiles;
      this.marsTiles = this.tiles;
    }

    // Aktive Kachel-Sprites auf dem Bildschirm sauber entfernen
    for (const [key, bundle] of this.activeSprites.entries()) {
      try {
        if (bundle.bgSprite) bundle.bgSprite.destroy();
        if (bundle.oreSprite) bundle.oreSprite.destroy();
        if (bundle.crackSprite) bundle.crackSprite.destroy();
      } catch (_) {}
    }
    this.activeSprites.clear();

    this.currentPlanet = planet;

    // Gespeicherte Kacheln für den Zielplaneten aktivieren
    if (planet === 'mars') {
      this.destroyedTiles = this.marsDestroyedTiles;
      this.exploredTiles = this.marsExploredTiles;
      this.tiles = this.marsTiles;
      // Alte Erde- oder Alt-Mars-Kacheln aus der Map bereinigen, damit neue Gesteine generiert werden
      for (const [k, t] of this.tiles.entries()) {
        if (t && t.type !== TILE_TYPES.EMPTY && !t.indestructible) {
          if (['tile_dirt', 'tile_stone', 'tile_granite', 'tile_obsidian', 'tile_cache', 'tile_mars_regolith', 'tile_mars_asteroid', 'tile_mars_meteorit', 'tile_mars_vortex', 'tile_mars_monolith'].includes(t.type)) {
            this.tiles.delete(k);
          }
        }
      }
    } else {
      this.destroyedTiles = this.earthDestroyedTiles;
      this.exploredTiles = this.earthExploredTiles;
      this.tiles = this.earthTiles;
    }

    this.fogDirty = true;
    this.tilesDirty = true;
    this.fogBufferReady = false;
  }

  generateTile(gx, gy) {
    // Über der Oberfläche ist freier Himmel/Luft
    if (gy < 0) {
      return null;
    }

    const key = `${gx},${gy}`;
    // Wenn die Kachel bereits abgebaut wurde, immer als leer und aufgedeckt zurückgeben
    if (this.destroyedTiles && this.destroyedTiles.has(key)) {
      const emptyTile = {
        type: TILE_TYPES.EMPTY,
        ore: null,
        maxHp: 0,
        hp: 0,
        indestructible: false,
        explored: true
      };
      this.tiles.set(key, emptyTile);
      return emptyTile;
    }

    let type = TILE_TYPES.DIRT;
    let baseHp = 85;

    // ─── MARS GENERIERUNG ───────────────────────────────────────────
    if (this.currentPlanet === 'mars') {
      if (gy === 0) {
        if (gx >= MINE_ENTRANCE_GX_START && gx <= MINE_ENTRANCE_GX_END) {
          const entranceTile = {
            type: TILE_TYPES.EMPTY,
            ore: null,
            maxHp: 0,
            hp: 0,
            indestructible: false,
            explored: true
          };
          this.tiles.set(key, entranceTile);
          return entranceTile;
        }

        const surfaceTile = {
          type: TILE_TYPES.MARS_SURFACE,
          ore: null,
          maxHp: Infinity,
          hp: Infinity,
          indestructible: true,
          explored: true
        };
        this.tiles.set(key, surfaceTile);
        return surfaceTile;
      } else if (gy <= 60) {
        // Basalt: Vulkanische Marskruste (knüpft direkt an Erd-Endgame 700 DPS an)
        type = TILE_TYPES.MARS_BASALT;
        baseHp = 950;
      } else if (gy <= 200) {
        // Andesit: Quarzreiches Tiefengestein
        const isAndesit = hashCoord(gx, gy, 101) < 0.82;
        type = isAndesit ? TILE_TYPES.MARS_ANDESIT : TILE_TYPES.MARS_BASALT;
        baseHp = isAndesit ? 2100 : 1200;
      } else if (gy <= 550) {
        // Olivin: Magnesium- und eisenreicher Mars-Mantel
        const isOlivin = hashCoord(gx, gy, 102) < 0.85;
        type = isOlivin ? TILE_TYPES.MARS_OLIVIN : TILE_TYPES.MARS_ANDESIT;
        baseHp = isOlivin ? 4800 : 2600;
      } else {
        // Karbonat-Kruste (551-900m) & Marskern (>900m)
        const isSediment = hashCoord(gx, gy, 103) < 0.90;
        type = isSediment ? TILE_TYPES.MARS_SEDIMENT : TILE_TYPES.MARS_OLIVIN;
        baseHp = isSediment ? (gy > 900 ? 18000 : 9500) : 5600;
      }
    } else {
      // ─── ERDE GENERIERUNG ─────────────────────────────────────────
      if (gy === 0) {
        if (gx >= MINE_ENTRANCE_GX_START && gx <= MINE_ENTRANCE_GX_END) {
          const entranceTile = {
            type: TILE_TYPES.EMPTY,
            ore: null,
            maxHp: 0,
            hp: 0,
            indestructible: false,
            explored: true
          };
          this.tiles.set(key, entranceTile);
          return entranceTile;
        }

        const surfaceTile = {
          type: TILE_TYPES.SURFACE,
          ore: null,
          maxHp: Infinity,
          hp: Infinity,
          indestructible: true,
          explored: true
        };
        this.tiles.set(key, surfaceTile);
        return surfaceTile;
      } else if (gy <= 50) {
        type = TILE_TYPES.DIRT;
        baseHp = 48;
      } else if (gy <= 100) {
        // Sanfte Stein-Übergangszone (51-100m), damit der Einstieg in Stein keine harte Wand bildet
        const isStone = hashCoord(gx, gy, 101) < 0.78;
        type = isStone ? TILE_TYPES.STONE : TILE_TYPES.DIRT;
        baseHp = isStone ? 110 : 60;
      } else if (gy <= 180) {
        const isStone = hashCoord(gx, gy, 101) < 0.80;
        type = isStone ? TILE_TYPES.STONE : TILE_TYPES.DIRT;
        baseHp = isStone ? 160 : 65;
      } else if (gy <= 480) {
        const isGranite = hashCoord(gx, gy, 102) < 0.85;
        type = isGranite ? TILE_TYPES.GRANITE : TILE_TYPES.STONE;
        baseHp = isGranite ? 320 : 180;
      } else if (gy <= 950) {
        const isObsidian = hashCoord(gx, gy, 103) < 0.90;
        type = isObsidian ? TILE_TYPES.OBSIDIAN : TILE_TYPES.GRANITE;
        baseHp = isObsidian ? 600 : 350;
      } else if (gy <= 1600) {
        type = TILE_TYPES.OBSIDIAN;
        baseHp = 1100;
      } else {
        type = TILE_TYPES.OBSIDIAN;
        baseHp = 1800;
      }
    }

    // 1b. Spezielle Gefahren- & Schatzkacheln (Geröll, Lava, Kapseln)
    const isEntranceCol = gx >= MINE_ENTRANCE_GX_START - 2 && gx <= MINE_ENTRANCE_GX_END + 2;
    let isSpecial = false;

    if (gy >= 8 && !isEntranceCol) {
      const cacheCellSize = 8;
      const cCellX = Math.floor(gx / cacheCellSize);
      const cCellY = Math.floor(gy / cacheCellSize);
      const cCandidateGx = cCellX * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 711) * cacheCellSize);
      const cCandidateGy = cCellY * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 712) * cacheCellSize);
      const hasCacheInCell = hashCoord(cCellX, cCellY, 777) < (this.currentPlanet === 'mars' ? 0.15 : 0.35);
      const minCacheDepth = this.currentPlanet === 'mars' ? 40 : 15;

      if (gy >= minCacheDepth && hasCacheInCell && gx === cCandidateGx && gy === cCandidateGy) {
        if (this.currentPlanet === 'mars') {
          type = TILE_TYPES.MARS_WATER_SAMPLE;
          baseHp = 650;
        } else {
          type = TILE_TYPES.CACHE;
          baseHp = 45;
        }
        isSpecial = true;
      } else if (gy >= 160 && hashCoord(gx, gy, 555) < 0.045) {
        type = TILE_TYPES.LAVA;
        baseHp = 320;
        isSpecial = true;
      } else if (gy >= 75 && hashCoord(gx, gy, 666) < 0.026) {
        type = TILE_TYPES.GAS;
        baseHp = (this.currentPlanet === 'mars') ? 190 : 75;
        isSpecial = true;
      } else if (gy >= 12 && hashCoord(gx, gy, 444) < 0.035) {
        type = TILE_TYPES.BOULDER;
        baseHp = (this.currentPlanet === 'mars') ? 280 : 110;
        isSpecial = true;
      }
    }

    // Gemeinsame tiefenabhängige Gewichtung: flache Erze klingen in der Tiefe realistisch ab
    // (gilt einheitlich für Einzel-Erze, Erz-Linsen und Kristall-Geoden)
    const getEffectiveOreWeight = (key, data) => {
      const w0 = data.rarityWeight || 1;
      const peakDepth = data.minDepth + (data.minDepth < 100 ? 80 : 180);
      if (gy <= peakDepth) return w0;
      const decayScale = data.minDepth < 100 ? 180 : 420;
      const minFloor = key === 'coal' ? 1.2 : 0.25;
      return Math.max(minFloor, w0 * Math.exp(-(gy - peakDepth) / decayScale));
    };

    // 1c. Geologische Formationen: Seltene Kristall-Geoden (hohle Gesteinsblasen mit Erz-Wänden)
    //     und natürliche Erz-Linsen (zusammenhängende 3-4-Block-Erzadern)
    let forcedVeinOre = null;
    if (!isSpecial && !isEntranceCol && gy >= 6) {
      const pickOreForDepth = (seedX, seedY, seedSalt, preferValuable = false) => {
        const oreKeys = (this.currentPlanet === 'mars') ? MARS_ORE_KEYS : EARTH_ORE_KEYS;
        const available = oreKeys
          .map(k => [k, ORE_DATA[k]])
          .filter(([, data]) => data && gy >= data.minDepth);
        if (available.length === 0) return null;
        // Für Geoden die oberen 60% wertvollsten Erze der aktuellen Tiefe bevorzugen
        let pool = available;
        if (preferValuable && available.length > 2) {
          const sorted = [...available].sort((a, b) => (a[1].value || 0) - (b[1].value || 0));
          pool = sorted.slice(Math.floor(sorted.length * 0.4));
        }
        const weighted = pool.map(([key, d]) => [key, Math.max(0.25, getEffectiveOreWeight(key, d))]);
        const totalW = weighted.reduce((sum, [, w]) => sum + w, 0);
        let r = hashCoord(seedX, seedY, seedSalt) * totalW;
        for (const [key, w] of weighted) {
          r -= w;
          if (r <= 0) return key;
        }
        return weighted[weighted.length - 1][0];
      };

      // A) Kristall-Geoden (ab 45m Tiefe, ca. 22% Chance pro 18x18-Sektor)
      if (gy >= 45) {
        const gCell = 18;
        const gcxCell = Math.floor(gx / gCell);
        const gcyCell = Math.floor(gy / gCell);
        if (hashCoord(gcxCell, gcyCell, 913) < 0.22) {
          const centerGx = gcxCell * gCell + 2 + Math.floor(hashCoord(gcxCell, gcyCell, 914) * (gCell - 4));
          const centerGy = gcyCell * gCell + 2 + Math.floor(hashCoord(gcxCell, gcyCell, 915) * (gCell - 4));
          const dx = gx - centerGx;
          const dy = gy - centerGy;
          if (dx === 0 && dy === 0) {
            // Natürlicher Hohlraum im Inneren der Geode
            const geodeHollow = {
              gx,
              gy,
              type: TILE_TYPES.EMPTY,
              ore: null,
              hp: 0,
              maxHp: 0,
              indestructible: false,
              explored: false
            };
            this.tiles.set(`${gx},${gy}`, geodeHollow);
            return geodeHollow;
          } else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
            // Kristall-ausgekleidete Geoden-Wand (85% gefüllt mit demselben wertvollen Erz)
            if (hashCoord(gx, gy, 919) < 0.85) {
              forcedVeinOre = pickOreForDepth(gcxCell, gcyCell, 921, true);
            }
          }
        }
      }

      // B) Natürliche Erz-Linsen (zusammenhängende 3-4-Block-Adern, ~36% pro 7x7-Sektor)
      if (!forcedVeinOre) {
        const vCell = 7;
        const vcxCell = Math.floor(gx / vCell);
        const vcyCell = Math.floor(gy / vCell);
        if (hashCoord(vcxCell, vcyCell, 831) < 0.36) {
          const anchorGx = vcxCell * vCell + 1 + Math.floor(hashCoord(vcxCell, vcyCell, 832) * (vCell - 3));
          const anchorGy = vcyCell * vCell + 1 + Math.floor(hashCoord(vcxCell, vcyCell, 833) * (vCell - 3));
          const orient = Math.floor(hashCoord(vcxCell, vcyCell, 834) * 3); // 0=horizontal, 1=diagonal, 2=L-Linse
          const dx = gx - anchorGx;
          const dy = gy - anchorGy;
          const inLens = (orient === 0 && dy === 0 && dx >= 0 && dx <= 2)
            || (orient === 1 && ((dx === 0 && dy === 0) || (dx === 1 && dy === 0) || (dx === 1 && dy === 1) || (dx === 2 && dy === 1)))
            || (orient === 2 && ((dx === 0 && dy === 0) || (dx === 1 && dy === 0) || (dx === 0 && dy === 1)));
          if (inLens) {
            forcedVeinOre = pickOreForDepth(vcxCell, vcyCell, 839, false);
          }
        }
      }
    }

    // 2. Kumulative Erz-Generierung (mit Risiko-Belohnung: reichere Adern direkt neben Gas/Lava)
    let ore = forcedVeinOre;
    if (!ore && !isSpecial && gy > 0) {
      const nearHazard = (gy >= 75) && (
        hashCoord(gx + 1, gy, 666) < 0.026 || hashCoord(gx - 1, gy, 666) < 0.026 ||
        hashCoord(gx, gy + 1, 666) < 0.026 || hashCoord(gx, gy - 1, 666) < 0.026 ||
        (gy >= 160 && (
          hashCoord(gx + 1, gy, 555) < 0.045 || hashCoord(gx - 1, gy, 555) < 0.045 ||
          hashCoord(gx, gy + 1, 555) < 0.045 || hashCoord(gx, gy - 1, 555) < 0.045
        ))
      );
      const oreChance = hashCoord(gx, gy, 201);
      if (oreChance < (nearHazard ? 0.62 : 0.28)) {
        const oreKeys = (this.currentPlanet === 'mars') ? MARS_ORE_KEYS : EARTH_ORE_KEYS;
        const availableOres = oreKeys
          .map(k => [k, ORE_DATA[k]])
          .filter(([, data]) => data && gy >= data.minDepth);

        if (availableOres.length > 0) {
          const weightedOres = availableOres.map(([key, data]) => [key, getEffectiveOreWeight(key, data)]);
          const totalWeight = weightedOres.reduce((sum, [, w]) => sum + w, 0);
          let roll = hashCoord(gx, gy, 303) * totalWeight;

          for (const [key, w] of weightedOres) {
            roll -= w;
            if (roll <= 0) {
              ore = key;
              break;
            }
          }
          if (!ore) {
            ore = weightedOres[weightedOres.length - 1][0];
          }
        }
      }
    }

    let totalHp = baseHp;
    if (ore && ORE_DATA[ore]) {
      // Gestauchte Erz-Härte (1.0x bis ~2.8x statt 5.5x), damit Edelerze flott (~4-7s) abbaubar bleiben
      const effectiveHardness = 1 + Math.max(0, (ORE_DATA[ore].hardness || 1) - 1) * 0.4;
      totalHp = Math.round(baseHp * effectiveHardness);
    }
    const isAlreadyExplored = this.exploredTiles ? this.exploredTiles.has(key) : false;

    const tile = {
      type,
      ore,
      maxHp: totalHp,
      hp: totalHp,
      indestructible: false,
      explored: isAlreadyExplored
    };

    this.tiles.set(key, tile);
    return tile;
  }

  getTile(gx, gy) {
    if (gy < 0) return null;
    const key = `${gx},${gy}`;
    if (this.tiles.has(key)) {
      const tile = this.tiles.get(key);
      if (this.currentPlanet === 'mars' && tile && tile.type !== TILE_TYPES.EMPTY && !tile.indestructible) {
        if (['tile_dirt', 'tile_stone', 'tile_granite', 'tile_obsidian', 'tile_cache', 'tile_mars_regolith', 'tile_mars_asteroid', 'tile_mars_meteorit', 'tile_mars_vortex', 'tile_mars_monolith'].includes(tile.type)) {
          this.tiles.delete(key);
          return this.generateTile(gx, gy);
        }
      }
      return tile;
    }
    return this.generateTile(gx, gy);
  }

  isSolid(gx, gy) {
    if (gy < 0) return false;
    const tile = this.getTile(gx, gy);
    if (!tile) return false;
    return tile.type !== TILE_TYPES.EMPTY;
  }

  getShaftTexture(gy) {
    if (this.currentPlanet === 'mars') {
      return 'tile_shaft_mars';
    }
    if (gy <= 50) return 'tile_shaft_dirt';
    if (gy <= 250) return 'tile_shaft_stone';
    if (gy <= 900) return 'tile_shaft_granite';
    return 'tile_shaft_obsidian';
  }

  damageTile(gx, gy, damageAmount) {
    const tile = this.getTile(gx, gy);
    if (!tile || tile.type === TILE_TYPES.EMPTY || tile.indestructible || gy === 0) {
      return null;
    }

    tile.hp -= damageAmount;
    const progress = 1 - Math.max(0, tile.hp) / tile.maxHp;

    if (tile.hp <= 0) {
      const destroyedOre = tile.ore;
      const prevType = tile.type;
      tile.hp = 0;
      tile.type = TILE_TYPES.EMPTY;
      tile.ore = null;
      tile.explored = true;
      this.fogDirty = true;
      if (this.exploredTiles) this.exploredTiles.add(`${gx},${gy}`);
      if (this.destroyedTiles) this.destroyedTiles.add(`${gx},${gy}`);

      // Spezielle Beute- & Gefahreneffekte
      if (prevType === TILE_TYPES.CACHE) {
        this.handleCacheFound(gx, gy);
      } else if (prevType === TILE_TYPES.MARS_WATER_SAMPLE) {
        this.handleMarsWaterSampleFound(gx, gy);
      } else if (prevType === TILE_TYPES.BOULDER) {
        if (this.scene.player) {
          this.scene.player.cash += 25;
          this.scene.player.addXp?.(8);
          // Keine Toast dazu zeigen (Infos im Bergmann-Buch)
        }
      } else if (prevType === TILE_TYPES.LAVA) {
        if (this.scene.player) {
          const dmg = 16;
          this.scene.player.takeDamage(dmg);
          this.scene.hud?.showToast(`Heiße Lava angebohrt! -${dmg} HP Hitzeschaden!`, 'danger');
        }
      } else if (prevType === TILE_TYPES.GAS) {
        if (this.scene.player) {
          const dmg = 14;
          this.scene.player.takeDamage(dmg);
          this.scene.cameras?.main?.shake?.(180, 0.012);
          haptics.explosion();
          this.scene.hud?.showToast(`Methan-Gastasche angebohrt! -${dmg} HP Druckstoß!`, 'danger');
        }
      }

      // Anstatt eines leeren schwarzen Lochs: Strukturierte Schacht-Hintergrundwand setzen!
      const key = `${gx},${gy}`;
      const bundle = this.activeSprites.get(key);
      if (bundle) {
        if (bundle.oreSprite) { bundle.oreSprite.destroy(); bundle.oreSprite = null; }
        if (bundle.crackSprite) { bundle.crackSprite.destroy(); bundle.crackSprite = null; }
        if (gy >= 0) {
          const shaftTex = this.getShaftTexture(gy);
          const depthTint = getDepthTint(gy);
          const p = this.scene?.player;
          const cx = gx * TILE_SIZE + TILE_SIZE / 2;
          const cy = gy * TILE_SIZE + TILE_SIZE / 2;
          const tileLight = p ? this.getTileIllumination(cx, cy, p.x, p.y, p) : 0;
          const tint = this.calculateLitTint(depthTint, tileLight);
          if (bundle.bgSprite) {
            bundle.bgSprite.setTexture(shaftTex).setDepth(1).setTint(tint);
          } else {
            bundle.bgSprite = this.scene.add.image(cx, cy, shaftTex)
              .setDepth(1)
              .setTint(tint);
          }
          bundle._lastBgTint = tint;
        } else if (bundle.bgSprite) {
          bundle.bgSprite.destroy();
          this.activeSprites.delete(key);
        }
      }

      // Prüfen, ob über dieser Kachel instabiles Geröll liegt, das nun herabstürzt!
      if (this.scene && this.scene.time) {
        this.scene.time.delayedCall(160, () => {
          this.checkBoulderFall(gx, gy - 1);
        });
      }

      return {
        destroyed: true,
        ore: destroyedOre,
        special: prevType,
        gx,
        gy
      };
    } else {
      this.updateCrackVisual(gx, gy, progress);
      return {
        destroyed: false,
        hp: tile.hp,
        maxHp: tile.maxHp,
        progress
      };
    }
  }

  handleCacheFound(gx, gy) {
    const player = this.scene.player;
    if (!player) return;

    const fossil = getFossilVariantForDepth(gy);
    const worldX = gx * TILE_SIZE + TILE_SIZE / 2;
    const worldY = gy * TILE_SIZE;

    // Fossilien liefern eine Forschungsprämie (€) oder Erfahrungs-XP (skaliert mit Seltenheit/Tiefe)
    if (Math.random() < 0.5) {
      const cashBonus = Math.floor((380 + gy * 4.8 + Math.pow(gy, 1.45) * 0.5) * fossil.rewardMult);
      player.cash += cashBonus;
      if (player.stats) {
        player.stats.totalCashEarned = (player.stats.totalCashEarned || 0) + cashBonus;
      }
      const formatted = `${fossil.name} · +€${cashBonus.toLocaleString('de-DE')}`;
      this.scene.baseSystem?.showFloatingText(worldX, worldY, formatted, '#34d399');
    } else {
      const xpBonus = Math.max(25, Math.floor((28 + gy * 0.45) * fossil.rewardMult));
      player.addXp?.(xpBonus);
      const formatted = `${fossil.name} · +${xpBonus.toLocaleString('de-DE')} XP`;
      this.scene.baseSystem?.showFloatingText(worldX, worldY, formatted, '#fbbf24');
    }

    soundFx.playPurchase();
    haptics.tap();
    if (player.stats) {
      player.stats.cachesOpened = (player.stats.cachesOpened || 0) + 1;
      if (!player.stats.fossilsByType) player.stats.fossilsByType = {};
      player.stats.fossilsByType[fossil.id] = (player.stats.fossilsByType[fossil.id] || 0) + 1;
    }
    this.scene.events?.emit('player_updated');
  }

  handleMarsWaterSampleFound(gx, gy) {
    const player = this.scene.player;
    if (!player) return;

    // Kein direktes Geld! Probe wird im Forschungskontingent / Inventar gesichert
    player.waterSamples = (player.waterSamples || 0) + 1;
    player.stats = player.stats || {};
    player.stats.waterSamplesFound = (player.stats.waterSamplesFound || 0) + 1;

    soundFx.playPurchase();
    this.scene.hud?.showToast(`🧪 Extraterrestrische Wasserprobe geborgen! (Bestand: ${player.waterSamples}x) · Auf der Erde per Forscher-Mail abgebbar (€85.000/Stk)!`, 'success');
    this.scene.events?.emit('player_updated');
  }

  checkBoulderFall(gx, gy) {
    if (gy <= 0) return;
    const tile = this.tiles.get(`${gx},${gy}`);
    if (!tile || tile.type !== TILE_TYPES.BOULDER) return;

    const belowTile = this.getTile(gx, gy + 1);
    if (!belowTile || belowTile.type !== TILE_TYPES.EMPTY) return;

    // Tiefsten leeren Zielblock ermitteln
    let targetGy = gy + 1;
    while (targetGy < gy + 150) {
      const nextBelow = this.getTile(gx, targetGy + 1);
      if (nextBelow && nextBelow.type === TILE_TYPES.EMPTY) {
        targetGy++;
      } else {
        break;
      }
    }

    if (targetGy <= gy) return;

    // Ursprüngliche Position leeren
    tile.type = TILE_TYPES.EMPTY;
    tile.hp = 0;
    tile.explored = true;
    this.fogDirty = true;
    this.removeSpritesAt(gx, gy);

    // Schachtwand an alter Position setzen
    const shaftTex = this.getShaftTexture(gy);
    const tint = getDepthTint(gy);
    const bgSprite = this.scene.add.image(gx * TILE_SIZE + TILE_SIZE / 2, gy * TILE_SIZE + TILE_SIZE / 2, shaftTex)
      .setDepth(1)
      .setTint(tint);
    this.activeSprites.set(`${gx},${gy}`, { bgSprite, oreSprite: null, crackSprite: null });

    // Fallender Felsbrocken
    const startX = gx * TILE_SIZE + TILE_SIZE / 2;
    const startY = gy * TILE_SIZE + TILE_SIZE / 2;
    const targetY = targetGy * TILE_SIZE + TILE_SIZE / 2;

    const fallingSprite = this.scene.add.image(startX, startY, 'tile_boulder')
      .setDepth(6)
      .setTint(getDepthTint(gy));

    const distance = targetGy - gy;
    const duration = Math.min(650, Math.max(160, distance * 110));

    this.scene.tweens.add({
      targets: fallingSprite,
      y: targetY,
      duration,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        // Kollision mit Driller prüfen
        const player = this.scene.player;
        if (player && player.gx === gx && !fallingSprite.hasHitPlayer) {
          const pY = player.y;
          if (Math.abs(fallingSprite.y - pY) < 22) {
            fallingSprite.hasHitPlayer = true;
            player.takeDamage(25);
            this.scene.cameras.main.shake(200, 0.02);
          }
        }
      },
      onComplete: () => {
        fallingSprite.destroy();

        // Zielkachel wird zum Felsbrocken
        const landedTile = {
          type: TILE_TYPES.BOULDER,
          ore: null,
          maxHp: 110,
          hp: 110,
          indestructible: false,
          explored: true
        };
        this.tiles.set(`${gx},${targetGy}`, landedTile);
        this.fogDirty = true;
        if (this.scene.player) {
          this.scene.player.discoverSpecialTile?.(TILE_TYPES.BOULDER);
        }

        // Aufprallgeräusch & Erschütterung
        soundFx.playTileDestroy();
        this.scene.cameras.main.shake(120, 0.008);

        // Kettenreaktion: Felsbrocken über dem ursprünglichen Block prüfen
        this.checkBoulderFall(gx, gy - 1);
      }
    });
  }

  updateCrackVisual(gx, gy, progress) {
    const key = `${gx},${gy}`;
    const bundle = this.activeSprites.get(key);
    if (!bundle) return;

    let stage = 0;
    if (progress > 0.75) stage = 4;
    else if (progress > 0.50) stage = 3;
    else if (progress > 0.25) stage = 2;
    else if (progress > 0.05) stage = 1;

    if (stage > 0 && bundle.crackStage !== stage) {
      bundle.crackStage = stage;
      if (!bundle.crackSprite) {
        bundle.crackSprite = this.scene.add.image(
          gx * TILE_SIZE + TILE_SIZE / 2,
          gy * TILE_SIZE + TILE_SIZE / 2,
          `crack_${stage}`
        ).setDepth(5);
      } else {
        bundle.crackSprite.setTexture(`crack_${stage}`);
        if (!bundle.crackSprite.visible) bundle.crackSprite.setVisible(true);
      }
    }
  }

  removeSpritesAt(gx, gy) {
    const key = `${gx},${gy}`;
    const bundle = this.activeSprites.get(key);
    if (bundle) {
      if (bundle.bgSprite) bundle.bgSprite.destroy();
      if (bundle.oreSprite) bundle.oreSprite.destroy();
      if (bundle.crackSprite) bundle.crackSprite.destroy();
      this.activeSprites.delete(key);
    }
  }

  clearAllSprites() {
    for (const [key, bundle] of this.activeSprites.entries()) {
      if (bundle.bgSprite) bundle.bgSprite.destroy();
      if (bundle.oreSprite) bundle.oreSprite.destroy();
      if (bundle.crackSprite) bundle.crackSprite.destroy();
    }
    this.activeSprites.clear();
    this.neededKeys.clear();
    this.lastCamX = null;
    this.lastCamY = null;
    this.lastPlayerX = null;
    this.lastPlayerY = null;
    this.fogDirty = true;
    this.fogBufferReady = false;
  }

  // Berechnet die Lichtintensität (0.0 bis 1.0) für eine Kachel durch die runde Arbeitsbeleuchtungs-Glocke
  getTileIllumination(tileCenterX, tileCenterY, pX, pY, player) {
    if (!player || player.gy < 0) return 0; // Über Tage herrscht natürliches Tageslicht

    const dx = tileCenterX - pX;
    const dy = tileCenterY - pY;
    const distSq = dx * dx + dy * dy;

    const workLightOn = player.workLightEnabled !== undefined
      ? !!player.workLightEnabled
      : (!!player.frontLightEnabled || !!player.rearLightEnabled || !!player.headlightsEnabled);

    if (!workLightOn) {
      // 1. Not-Cockpitlicht direkt am Fahrzeug wenn Arbeitsbeleuchtung ausgeschaltet ist (~40px)
      if (distSq < 1600) {
        return Math.max(0, 1.0 - Math.sqrt(distSq) / 40) * 0.25;
      }
      return 0;
    }

    // 2. Runde Glocke um das Fahrzeug (360-Grad Arbeitsbeleuchtung)
    const BELL_RADIUS = 220; // ~6.9 Kacheln Radius (ca. 14x14 Kacheln Arbeitsbereich)
    const BELL_RADIUS_SQ = BELL_RADIUS * BELL_RADIUS;

    if (distSq >= BELL_RADIUS_SQ) return 0;

    const dist = Math.sqrt(distSq);
    const norm = dist / BELL_RADIUS;

    // Harmonische Glockenkurve: Breites, tageslichthelles Zentrum und weicher Auslauf zum Rand
    const bell = Math.pow(Math.cos(norm * Math.PI * 0.5), 1.15);
    const intensity = player.lightIntensity !== undefined ? player.lightIntensity : 0.85;

    return Math.min(1.0, bell * (intensity / 0.85));
  }

  // Erhellt die Kachel-Pixel im ausgeleuchteten Bereich tatsächlich auf das Helligkeitsniveau der oberen Schichten (0xffffff)
  calculateLitTint(baseTint, lightFactor) {
    if (lightFactor <= 0.001) return baseTint;
    if (baseTint === 0xffffff && lightFactor >= 0.99) return 0xffffff;

    const r0 = (baseTint >> 16) & 0xff;
    const g0 = (baseTint >> 8) & 0xff;
    const b0 = baseTint & 0xff;

    // Zielhelligkeit: Reines, tageslichthelles Weiß wie an der Erdoberfläche / in den oberen Schichten
    const targetR = 255;
    const targetG = 255;
    const targetB = 255;

    // Dynamische, kraftvolle Helligkeitskurve (bereits im Halbschatten deutlich sichtbar erhellt)
    const factor = Math.min(1.0, Math.pow(lightFactor, 0.78) * 1.3);

    const r = Math.min(255, Math.round(r0 + (targetR - r0) * factor));
    const g = Math.min(255, Math.round(g0 + (targetG - g0) * factor));
    const b = Math.min(255, Math.round(b0 + (targetB - b0) * factor));

    return (r << 16) | (g << 8) | b;
  }

  updateViewport(camera, player) {
    const camView = camera.worldView;
    const pX = player ? (player.sprite ? player.sprite.x : (player.x || 0)) : 0;
    const pY = player ? (player.sprite ? player.sprite.y : (player.y || 0)) : 0;

    let viewX = camView.x;
    let viewY = camView.y;
    let viewW = camView.width;
    let viewH = camView.height;

    // Robuster Fallback, falls worldView noch nicht final berechnet wurde (z.B. erster Frame auf Mobile)
    if (viewW <= 32 || viewH <= 32) {
      const zoom = Math.max(0.5, camera.zoom || 1);
      const screenW = Math.max(camera.width || 0, window.innerWidth || 0, 800);
      const screenH = Math.max(camera.height || 0, window.innerHeight || 0, 600);
      viewW = screenW / zoom;
      viewH = screenH / zoom;
      viewX = pX - viewW / 2;
      viewY = pY - viewH / 2;
    }

    const viewThresholdSq = 20 * 20; // 20px Bewegungsschwelle (4-Tile-Puffer verhindert jedes Pop-in)
    const camDistSq = this.lastCamX !== null ? ((viewX - this.lastCamX) ** 2 + (viewY - this.lastCamY) ** 2) : 99999;
    const playerDistSq = this.lastPlayerX !== null ? ((pX - this.lastPlayerX) ** 2 + (pY - this.lastPlayerY) ** 2) : 99999;
    const sizeChanged = viewW !== this.lastCamW || viewH !== this.lastCamH;

    const workLightOn = player
      ? (player.workLightEnabled !== undefined
          ? !!player.workLightEnabled
          : (!!player.frontLightEnabled || !!player.rearLightEnabled || !!player.headlightsEnabled))
      : false;
    const lightIntensity = player ? (player.lightIntensity !== undefined ? player.lightIntensity : 0.85) : 0;
    const lightChanged = this.lastLightIntensity !== lightIntensity ||
                         this.lastWorkLightOn !== workLightOn ||
                         this.tilesDirty;

    const pMoveThresholdSq = 12 * 12; // 12px Bewegungsschwelle für sanfte, flüssige Beleuchtung ohne CPU-Spikes
    const nowPerf = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const hadExternalFogDirty = !!this.fogDirty;
    const urgentUpdate = this.lastCamX === null || hadExternalFogDirty || this.tilesDirty || sizeChanged || lightChanged;

    // Nur überspringen, wenn kein dringendes Update ansteht und Schwelle/Drosselung greift
    if (!urgentUpdate && ((camDistSq < viewThresholdSq && playerDistSq < pMoveThresholdSq) || (this._lastViewportUpdateMs && (nowPerf - this._lastViewportUpdateMs) < 40))) {
      return;
    }

    this._lastViewportUpdateMs = nowPerf;
    this.lastCamX = viewX;
    this.lastCamY = viewY;
    this.lastCamW = viewW;
    this.lastCamH = viewH;
    this.lastPlayerX = pX;
    this.lastPlayerY = pY;
    this.lastLightIntensity = lightIntensity;
    this.lastWorkLightOn = workLightOn;
    this.tilesDirty = false;

    const margin = 4; // 4 Kacheln (128px) Puffer pro Seite: null Pop-in, aber ~55% weniger aktive Sprites/GC!
    const startCol = Math.floor(viewX / TILE_SIZE) - margin;
    const endCol = Math.ceil((viewX + viewW) / TILE_SIZE) + margin;

    const startRow = Math.max(0, Math.floor(viewY / TILE_SIZE) - margin);
    const endRow = Math.ceil((viewY + viewH) / TILE_SIZE) + margin;

    this.neededKeys.clear();
    let sensorRadTiles = player ? player.sensorRadius : 3.5;
    if (player && this.currentPlanet === 'mars' && player.marsResearch?.seismicSonar) {
      sensorRadTiles += player.marsResearch.seismicSonar * 1.0; // Stufe 1: +1.0, Stufe 2: +2.0, Stufe 3: +3.0
    }
    const sensorRadPx = sensorRadTiles * TILE_SIZE;
    const sensorThreshold = sensorRadPx + 6;
    const sensorThresholdSq = sensorThreshold * sensorThreshold;

    for (let y = startRow; y <= endRow; y++) {
      const depthTint = getDepthTint(y);
      const oreTint = getOreDepthTint(y);

      for (let x = startCol; x <= endCol; x++) {
        const tile = this.getTile(x, y);
        if (!tile) continue;

        const key = `${x},${y}`;
        this.neededKeys.add(key);

        const tileCenterX = x * TILE_SIZE + TILE_SIZE / 2;
        const tileCenterY = y * TILE_SIZE + TILE_SIZE / 2;
        const dx = tileCenterX - pX;
        const dy = tileCenterY - pY;

        if (dx * dx + dy * dy <= sensorThresholdSq) {
          if (!tile.explored) {
            tile.explored = true;
            this.fogDirty = true;
            if (!this._incrementalFogTiles) this._incrementalFogTiles = [];
            this._incrementalFogTiles.push(x, y);
          }
          if (this.exploredTiles) this.exploredTiles.add(key);
        }

        // Dynamische Beleuchtungsberechnung für die Kachel
        const tileLight = this.getTileIllumination(tileCenterX, tileCenterY, pX, pY, player);

        // 1. Ausgegrabene Hohlräume unter der Erde (y >= 0): Schacht-Hintergrundwand rendern!
        if (tile.type === TILE_TYPES.EMPTY) {
          if (y >= 0) {
            let bundle = this.activeSprites.get(key);
            const shaftTex = this.getShaftTexture(y);
            const finalShaftTint = this.calculateLitTint(depthTint, tileLight);

            if (!bundle) {
              const bgSprite = this.scene.add.image(tileCenterX, tileCenterY, shaftTex)
                .setDepth(1)
                .setTint(finalShaftTint);
              bundle = { bgSprite, oreSprite: null, crackSprite: null, _lastBgTint: finalShaftTint };
              this.activeSprites.set(key, bundle);
            } else {
              if (bundle.bgSprite && bundle.bgSprite.texture.key !== shaftTex) {
                bundle.bgSprite.setTexture(shaftTex).setDepth(1);
              }
              if (bundle.bgSprite && bundle._lastBgTint !== finalShaftTint) {
                bundle.bgSprite.setTint(finalShaftTint);
                bundle._lastBgTint = finalShaftTint;
              }
              // Sicherstellen, dass keine Erze oder Risse in abgebauten Kacheln schweben
              if (bundle.oreSprite) {
                bundle.oreSprite.destroy();
                bundle.oreSprite = null;
                bundle._lastOreTint = null;
              }
              if (bundle.crackSprite) {
                bundle.crackSprite.destroy();
                bundle.crackSprite = null;
              }
              if (!bundle.bgSprite.visible) bundle.bgSprite.setVisible(true);
            }
          }
          continue;
        }

        let bundle = this.activeSprites.get(key);
        const tileTint = (tile.type === TILE_TYPES.LAVA) ? 0xffffff : depthTint;
        const expectedBg = (tile.type === TILE_TYPES.DIRT && tile.ore)
          ? 'tile_dirt_ore'
          : (tile.type === TILE_TYPES.CACHE ? getFossilVariantForDepth(y).sprite : tile.type);
        const finalTileTint = (tile.type === TILE_TYPES.LAVA) ? 0xffffff : this.calculateLitTint(tileTint, tileLight);
        const finalOreTint = this.calculateLitTint(oreTint, tileLight);

        if (!bundle) {
          const bgSprite = this.scene.add.image(tileCenterX, tileCenterY, expectedBg)
            .setDepth(2)
            .setTint(finalTileTint);
          let oreSprite = null;

          if (tile.ore && (ORE_DATA[tile.ore] || this.scene.textures.exists(`ore_${tile.ore}`))) {
            const oreTex = ORE_DATA[tile.ore]?.sprite || `ore_${tile.ore}`;
            const flipX = ((x * 7 + y * 13) % 2 === 0);
            oreSprite = this.scene.add.image(tileCenterX, tileCenterY, oreTex)
              .setDepth(3)
              .setTint(finalOreTint)
              .setFlipX(flipX);
          }

          let crackSprite = null;
          if (tile.hp < tile.maxHp) {
            const progress = 1 - tile.hp / tile.maxHp;
            let stage = Math.min(4, Math.max(1, Math.ceil(progress * 4)));
            crackSprite = this.scene.add.image(tileCenterX, tileCenterY, `crack_${stage}`).setDepth(5);
          }

          bundle = { bgSprite, oreSprite, crackSprite, _lastBgTint: finalTileTint, _lastOreTint: finalOreTint };
          this.activeSprites.set(key, bundle);
        } else {
          // Sprite existiert bereits: Typ, Erz und Risse mit aktuellem Kachelzustand synchronisieren
          if (bundle.bgSprite.texture.key !== expectedBg) {
            bundle.bgSprite.setTexture(expectedBg).setDepth(2);
          }
          if (bundle.bgSprite && bundle._lastBgTint !== finalTileTint) {
            bundle.bgSprite.setTint(finalTileTint);
            bundle._lastBgTint = finalTileTint;
          }
          if (!bundle.bgSprite.visible) bundle.bgSprite.setVisible(true);

          const expectedOreSprite = tile.ore ? (ORE_DATA[tile.ore]?.sprite || `ore_${tile.ore}`) : null;
          if (expectedOreSprite) {
            const flipX = ((x * 7 + y * 13) % 2 === 0);
            if (!bundle.oreSprite) {
              bundle.oreSprite = this.scene.add.image(tileCenterX, tileCenterY, expectedOreSprite)
                .setDepth(3)
                .setTint(finalOreTint)
                .setFlipX(flipX);
              bundle._lastOreTint = finalOreTint;
            } else {
              if (bundle.oreSprite.texture.key !== expectedOreSprite) {
                bundle.oreSprite.setTexture(expectedOreSprite).setFlipX(flipX);
              }
              if (bundle._lastOreTint !== finalOreTint) {
                bundle.oreSprite.setTint(finalOreTint);
                bundle._lastOreTint = finalOreTint;
              }
            }
            if (!bundle.oreSprite.visible) bundle.oreSprite.setVisible(true);
          } else if (bundle.oreSprite) {
            bundle.oreSprite.destroy();
            bundle.oreSprite = null;
            bundle._lastOreTint = null;
          }

          if (tile.hp < tile.maxHp) {
            const progress = 1 - tile.hp / tile.maxHp;
            let stage = Math.min(4, Math.max(1, Math.ceil(progress * 4)));
            const crackKey = `crack_${stage}`;
            if (!bundle.crackSprite) {
              bundle.crackSprite = this.scene.add.image(tileCenterX, tileCenterY, crackKey).setDepth(5);
            } else if (bundle.crackSprite.texture.key !== crackKey) {
              bundle.crackSprite.setTexture(crackKey);
            }
            if (!bundle.crackSprite.visible) bundle.crackSprite.setVisible(true);
          } else if (bundle.crackSprite) {
            bundle.crackSprite.destroy();
            bundle.crackSprite = null;
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // FOG OF WAR: NUR UNTER DER ERDE (y >= 0) - NIEMALS IM HIMMEL!
    // Pufferung im World-Space: Canvas wird nur neu gezeichnet & zur GPU geladen,
    // wenn neue Kacheln aufgedeckt wurden oder die Kamera den Puffer verlässt!
    // ------------------------------------------------------------------
    if (viewY + viewH <= 0) {
      // Komplett im Himmel: Nebel unsichtbar schalten
      if (this.fogImage.visible) this.fogImage.setVisible(false);
    } else {
      const PAD_X = 256;
      const PAD_Y = 192;
      const SAFETY = 80;

      const viewLeft = viewX;
      const viewRight = viewX + viewW;
      const viewTop = Math.max(0, viewY);
      const viewBottom = viewY + viewH;

      const inBuffer = this.fogBufferReady &&
        this.fogBufferX <= (viewLeft - SAFETY) &&
        (this.fogBufferX + this.fogBufferW) >= (viewRight + SAFETY) &&
        this.fogBufferY <= Math.max(0, viewTop - SAFETY) &&
        (this.fogBufferY + this.fogBufferH) >= (viewBottom + SAFETY);

      const canIncrementalCarve = !hadExternalFogDirty &&
        inBuffer &&
        this.fogImage &&
        this.fogImage.visible &&
        this.fogTexture &&
        this.fogDirty &&
        Array.isArray(this._incrementalFogTiles) &&
        this._incrementalFogTiles.length > 0;

      if (canIncrementalCarve) {
        // Schnelles inkrementelles Ausstanzen nur der neu entdeckten Kacheln (vermeidet 6MB Komplett-Redraw)
        const ctx = this.fogTexture.context;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
        for (let i = 0; i < this._incrementalFogTiles.length; i += 2) {
          const tx = this._incrementalFogTiles[i];
          const ty = this._incrementalFogTiles[i + 1];
          const cx = tx * TILE_SIZE - this.fogBufferX;
          const cy = ty * TILE_SIZE - this.fogBufferY;
          if (cx + TILE_SIZE >= 0 && cy + TILE_SIZE >= 0 && cx < this.fogBufferW && cy < this.fogBufferH) {
            ctx.fillRect(cx, cy, TILE_SIZE, TILE_SIZE);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        this.fogTexture.refresh();
        this.fogDirty = false;
        this._incrementalFogTiles.length = 0;
      } else if (this.fogTexture && this.fogImage && (!inBuffer || this.fogDirty || !this.fogImage.visible)) {
        // Neu puffern & rendern
        if (this._incrementalFogTiles) this._incrementalFogTiles.length = 0;
        const bufferX = Math.floor((viewLeft - PAD_X) / 64) * 64;
        const bufferW = Math.ceil((viewW + PAD_X * 2) / 128) * 128;
        const bufferY = Math.max(0, Math.floor((viewTop - PAD_Y) / 64) * 64);
        const rawBottom = viewBottom + PAD_Y;
        const bufferH = Math.ceil(Math.max(128, rawBottom - bufferY) / 128) * 128;

        if (this.fogTexture.width !== bufferW || this.fogTexture.height !== bufferH) {
          this.fogTexture.setSize(bufferW, bufferH);
          this.darkRockPattern = null;
        }

        this.fogImage.setPosition(bufferX, bufferY);
        this.fogImage.setDisplaySize(bufferW, bufferH);
        this.fogImage.setVisible(true);

        const ctx = this.fogTexture.context;
        ctx.imageSmoothingEnabled = false;
        if (!this.darkRockPattern) {
          const patCanvas = this.createDarkRockPattern();
          this.darkRockPattern = ctx.createPattern(patCanvas, 'repeat');
        }

        ctx.clearRect(0, 0, bufferW, bufferH);
        ctx.globalCompositeOperation = 'source-over';

        if (this.darkRockPattern && typeof DOMMatrix !== 'undefined') {
          try {
            const mat = new DOMMatrix();
            mat.translateSelf(-bufferX, -bufferY);
            this.darkRockPattern.setTransform(mat);
            ctx.fillStyle = this.darkRockPattern;
          } catch (err) {
            ctx.fillStyle = '#070a10';
          }
        } else {
          ctx.fillStyle = '#070a10';
        }
        ctx.fillRect(0, 0, bufferW, bufferH);

        // Licht in die Dunkelheit stanzen
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';

        const carveStartCol = Math.floor(bufferX / TILE_SIZE);
        const carveEndCol = Math.ceil((bufferX + bufferW) / TILE_SIZE);
        const carveStartRow = Math.max(0, Math.floor(bufferY / TILE_SIZE));
        const carveEndRow = Math.ceil((bufferY + bufferH) / TILE_SIZE);

        for (let y = carveStartRow; y <= carveEndRow; y++) {
          for (let x = carveStartCol; x <= carveEndCol; x++) {
            const key = `${x},${y}`;
            const isExplored = this.exploredTiles && this.exploredTiles.has(key);
            const isDestroyed = this.destroyedTiles && this.destroyedTiles.has(key);
            const tile = this.tiles.get(key);
            if (isExplored || isDestroyed || (tile && (tile.explored || tile.type === TILE_TYPES.EMPTY))) {
              const cx = x * TILE_SIZE - bufferX;
              const cy = y * TILE_SIZE - bufferY;
              ctx.fillRect(cx, cy, TILE_SIZE, TILE_SIZE);
            }
          }
        }

        ctx.globalCompositeOperation = 'source-over';
        this.fogTexture.refresh();

        this.fogDirty = false;
        this.fogBufferReady = true;
        this.fogBufferX = bufferX;
        this.fogBufferY = bufferY;
        this.fogBufferW = bufferW;
        this.fogBufferH = bufferH;
      }
    }

    // Nicht mehr sichtbare Kacheln bereinigen (Culling)
    for (const [key, bundle] of this.activeSprites.entries()) {
      if (!this.neededKeys.has(key)) {
        if (bundle.bgSprite) bundle.bgSprite.destroy();
        if (bundle.oreSprite) bundle.oreSprite.destroy();
        if (bundle.crackSprite) bundle.crackSprite.destroy();
        this.activeSprites.delete(key);
      }
    }
  }

  destroy() {
    this.clearAllSprites();
    if (this.fogImage) {
      try { this.fogImage.destroy(); } catch (_) {}
      this.fogImage = null;
    }
    if (this.scene?.textures?.exists('fog_of_war_overlay')) {
      try { this.scene.textures.remove('fog_of_war_overlay'); } catch (_) {}
    }
    this.fogTexture = null;
    this.darkRockPattern = null;
  }
}
