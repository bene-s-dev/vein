/**
 * GridSystem.ts
 * Verwaltet das endlose 2D-Kachelraster (World Grid):
 * - Prozedurale, endlose Generierung über WorldGenerator
 * - Dunkelheit & Nebel des Krieges (Fog of War): Kacheln außerhalb des Sensor-Radius sind verdunkelt
 * - Dynamisches Culling & Sprite-Pooling
 */

import { soundFx } from './SoundEffects.js';
import { haptics } from './Haptics.js';
import { generateWorldTile, type GridTile } from './WorldGenerator.js';
import { showOnceFeatureHint } from '../ui/FeatureHints.js';
import type { PlanetId } from '../types/game.js';

import {
  TILE_SIZE,
  TILE_TYPES,
  MINE_ENTRANCE_GX_START,
  MINE_ENTRANCE_GX_END,
  hashCoord,
  ORE_DATA,
  MARS_ORE_KEYS,
  EARTH_ORE_KEYS,
  getDepthTint,
  getOreDepthTint,
  getFossilVariantForDepth
} from '../config/oreConfig.js';

export {
  TILE_SIZE,
  TILE_TYPES,
  MINE_ENTRANCE_GX_START,
  MINE_ENTRANCE_GX_END,
  hashCoord,
  ORE_DATA,
  MARS_ORE_KEYS,
  EARTH_ORE_KEYS,
  getDepthTint,
  getOreDepthTint,
  getFossilVariantForDepth
};

export type { GridTile };

export interface TileSpriteBundle {
  bgSprite: any;
  oreSprite: any;
  crackSprite: any;
  crackStage?: number;
  _lastBgTint?: number;
  _lastOreTint?: number | null;
}

const LEGACY_MARS_REPLACE_TYPES = new Set<string>([
  'tile_dirt',
  'tile_stone',
  'tile_granite',
  'tile_obsidian',
  'tile_cache',
  'tile_mars_regolith',
  'tile_mars_asteroid',
  'tile_mars_meteorit',
  'tile_mars_vortex',
  'tile_mars_monolith'
]);

export class GridSystem {
  scene: any;
  tiles: Map<string, GridTile>;
  activeSprites: Map<string, TileSpriteBundle>;
  neededKeys: Set<string>;
  exploredStamps: any[];
  exploredTiles: Set<string>;
  destroyedTiles: Set<string>;
  lastStampX: number | null;
  lastStampY: number | null;

  currentPlanet: PlanetId;
  earthDestroyedTiles: Set<string>;
  marsDestroyedTiles: Set<string>;
  earthExploredTiles: Set<string>;
  marsExploredTiles: Set<string>;
  earthTiles: Map<string, GridTile>;
  marsTiles: Map<string, GridTile>;

  fogTexture: any;
  fogImage: any;
  darkRockPattern: CanvasPattern | null;

  fogDirty: boolean;
  tilesDirty: boolean;
  fogBufferReady: boolean;
  fogBufferX: number;
  fogBufferY: number;
  fogBufferW: number;
  fogBufferH: number;

  lastCamX: number | null;
  lastCamY: number | null;
  lastCamW: number;
  lastCamH: number;
  lastPlayerX: number | null;
  lastPlayerY: number | null;
  lastLightIntensity: number | null;
  lastWorkLightOn: boolean | null;
  _lastViewportUpdateMs?: number;
  _lastTilePruneMs?: number;
  _lastFogRefreshMs?: number;
  _fogPendingRefresh?: boolean;
  _incrementalFogTiles?: number[];
  _spritePool: any[];

  constructor(scene: any) {
    this.scene = scene;

    // Dynamischer Kachel-Speicher (Map aus `${gx},${gy}` -> Tile)
    this.tiles = new Map();
    this.activeSprites = new Map();
    this.neededKeys = new Set(); // Wiederverwendbares Set gegen Garbage Collection Pressure
    this._spritePool = [];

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
  createDarkRockPattern(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;

    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, 64, 64);

    ctx.fillStyle = '#0a0e18';
    ctx.fillRect(0, 10, 64, 6);
    ctx.fillRect(0, 32, 64, 8);
    ctx.fillRect(0, 48, 64, 5);

    ctx.fillStyle = '#0d1320';
    ctx.fillRect(0, 12, 44, 2);
    ctx.fillRect(18, 34, 46, 2);
    ctx.fillRect(0, 50, 36, 1);

    ctx.fillStyle = '#111827';
    const specks: [number, number][] = [
      [6, 6], [24, 18], [48, 8], [56, 24],
      [14, 42], [36, 46], [50, 56], [26, 58]
    ];
    for (const [sx, sy] of specks) {
      ctx.fillRect(sx, sy, 2, 2);
    }

    ctx.fillStyle = '#172134';
    const micro: [number, number][] = [
      [14, 13], [36, 20], [52, 15],
      [8, 30], [28, 38], [46, 33]
    ];
    for (const [mx, my] of micro) {
      ctx.fillRect(mx, my, 1, 1);
    }

    return c;
  }

  switchPlanet(planet: PlanetId): void {
    if (this.currentPlanet === planet) return;

    if (this.currentPlanet === 'earth') {
      this.earthDestroyedTiles = this.destroyedTiles;
      this.earthExploredTiles = this.exploredTiles;
      this.earthTiles = this.tiles;
    } else {
      this.marsDestroyedTiles = this.destroyedTiles;
      this.marsExploredTiles = this.exploredTiles;
      this.marsTiles = this.tiles;
    }

    for (const [, bundle] of this.activeSprites.entries()) {
      try {
        if (bundle.bgSprite) bundle.bgSprite.destroy();
        if (bundle.oreSprite) bundle.oreSprite.destroy();
        if (bundle.crackSprite) bundle.crackSprite.destroy();
      } catch (_) {}
    }
    this.activeSprites.clear();

    this.currentPlanet = planet;

    if (planet === 'mars') {
      this.destroyedTiles = this.marsDestroyedTiles;
      this.exploredTiles = this.marsExploredTiles;
      this.tiles = this.marsTiles;
      for (const [k, t] of this.tiles.entries()) {
        if (t && t.type !== TILE_TYPES.EMPTY && !t.indestructible && LEGACY_MARS_REPLACE_TYPES.has(t.type)) {
          this.tiles.delete(k);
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

  generateTile(gx: number, gy: number): GridTile | null {
    if (gy < 0) return null;

    const key = `${gx},${gy}`;
    const isDestroyed = Boolean(this.destroyedTiles && this.destroyedTiles.has(key));
    const isAlreadyExplored = Boolean(this.exploredTiles && this.exploredTiles.has(key));
    const tile = generateWorldTile(gx, gy, this.currentPlanet, isDestroyed, isAlreadyExplored);
    if (tile) {
      this.tiles.set(key, tile);
    }
    return tile;
  }

  getTile(gx: number, gy: number): GridTile | null {
    if (gy < 0) return null;
    const key = `${gx},${gy}`;
    if (this.tiles.has(key)) {
      const tile = this.tiles.get(key)!;
      if (this.currentPlanet === 'mars' && tile && tile.type !== TILE_TYPES.EMPTY && !tile.indestructible) {
        if (LEGACY_MARS_REPLACE_TYPES.has(tile.type)) {
          this.tiles.delete(key);
          return this.generateTile(gx, gy);
        }
      }
      return tile;
    }
    return this.generateTile(gx, gy);
  }

  isSolid(gx: number, gy: number): boolean {
    if (gy < 0) return false;
    const tile = this.getTile(gx, gy);
    if (!tile) return false;
    return tile.type !== TILE_TYPES.EMPTY;
  }

  getShaftTexture(gy: number): string {
    if (this.currentPlanet === 'mars') {
      return 'tile_shaft_mars';
    }
    if (gy <= 50) return 'tile_shaft_dirt';
    if (gy <= 250) return 'tile_shaft_stone';
    if (gy <= 900) return 'tile_shaft_granite';
    return 'tile_shaft_obsidian';
  }

  /**
   * Sprengt eine beliebige Kachel (inkl. Geröll, hartes Gestein, Lava/Gas) für die
   * Grubenwehr-Bergung sofort und schadensfrei frei.
   */
  forceClearTileForRescue(gx: number, gy: number): boolean {
    if (gy < 1) return false;
    const tile = this.getTile(gx, gy);
    if (!tile || tile.type === TILE_TYPES.EMPTY) return false;

    tile.hp = 0;
    tile.type = TILE_TYPES.EMPTY;
    tile.ore = null;
    tile.indestructible = false;
    tile.explored = true;
    this.fogDirty = true;
    this.tilesDirty = true;

    const key = `${gx},${gy}`;
    if (this.exploredTiles) this.exploredTiles.add(key);
    if (this.destroyedTiles) this.destroyedTiles.add(key);

    const bundle = this.activeSprites.get(key);
    if (bundle) {
      if (bundle.oreSprite) {
        this._releaseImage(bundle.oreSprite);
        bundle.oreSprite = null;
      }
      if (bundle.crackSprite) {
        this._releaseImage(bundle.crackSprite);
        bundle.crackSprite = null;
      }
      if (bundle.bgSprite) {
        const shaftTex = this.getShaftTexture(gy);
        bundle.bgSprite.setTexture(shaftTex).setDepth(1);
      }
    }
    return true;
  }

  damageTile(gx: number, gy: number, damageAmount: number):
    | { destroyed: true; ore: string | null; special: string; gx: number; gy: number }
    | { destroyed: false; hp: number; maxHp: number; progress: number }
    | null {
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
      if (this.exploredTiles) this.exploredTiles.add(`${gx},${gy}`);
      if (this.destroyedTiles) this.destroyedTiles.add(`${gx},${gy}`);
      // Inkrementelles Fog-Update statt teurem Fullscreen-Canvas-Rebuild bei jedem zerstörten Block!
      if (this.fogImage && this.fogImage.visible) {
        if (!this._incrementalFogTiles) this._incrementalFogTiles = [];
        this._incrementalFogTiles.push(gx, gy);
      } else {
        this.fogDirty = true;
      }

      if (prevType === TILE_TYPES.CACHE) {
        this.handleCacheFound(gx, gy);
        showOnceFeatureHint('fossil', this.scene);
      } else if (prevType === TILE_TYPES.MARS_WATER_SAMPLE) {
        this.handleMarsWaterSampleFound(gx, gy);
      } else if (prevType === TILE_TYPES.MARS_PROBE) {
        this.handleMarsProbeFound(gx, gy);
      } else if (prevType === TILE_TYPES.MARS_ALIEN_BLUEPRINT) {
        this.handleAlienBlueprintFound(gx, gy);
      } else if (prevType === TILE_TYPES.BOULDER) {
        if (this.scene.player) {
          this.scene.player.cash += 25;
          if (this.scene.player.stats) {
            this.scene.player.stats.totalCashEarned = (this.scene.player.stats.totalCashEarned || 0) + 25;
          }
          this.scene.player.addXp?.(8);
        }
        showOnceFeatureHint('boulder', this.scene);
      } else if (prevType === TILE_TYPES.LAVA) {
        if (this.scene.player && !this.scene.player.alienDrillerActive) {
          const dmg = 16;
          this.scene.player.takeDamage(dmg);
          this.scene.hud?.showToast(`Heiße Lava angebohrt! -${dmg} HP Hitzeschaden!`, 'danger');
        }
        showOnceFeatureHint('lava', this.scene);
      } else if (prevType === TILE_TYPES.GAS) {
        if (this.currentPlanet === 'mars' && this.scene.player) {
          // Mars-exklusives Phänomen: Kryo-Permafrost-Eistasche (Vereisung + Chance auf UR-Wasserprobe)
          if (this.scene.player.alienDrillerActive) {
            if (Math.random() < 0.35 && !this.scene.player.isCargoFull) {
              this.scene.player.waterSamples = (this.scene.player.waterSamples || 0) + 1;
              if (this.scene.player.stats) {
                this.scene.player.stats.waterSamplesFound = (this.scene.player.stats.waterSamplesFound || 0) + 1;
              }
              (this.scene as any).baseSystem?.updateMarsColonyVisuals?.();
              this.scene.hud?.showToast('❄️ Kryo-Permafrost neutralisiert · +1 UR-Wasserprobe geborgen!', 'info');
              this.scene.hud?.update?.();
            }
          } else {
            const cryoLv = this.scene.player.marsResearch?.cryoThermal || 0;
            const freezeMs = Math.max(1200, Math.round(4500 * (1 - cryoLv * 0.25)));
            (this.scene.player as any)._cryoSlowUntil = Date.now() + freezeMs;
            const dmg = Math.max(4, Math.round(10 * (1 - cryoLv * 0.2)));
            this.scene.player.takeDamage(dmg);
            if (Math.random() < 0.35 && !this.scene.player.isCargoFull) {
              this.scene.player.waterSamples = (this.scene.player.waterSamples || 0) + 1;
              if (this.scene.player.stats) {
                this.scene.player.stats.waterSamplesFound = (this.scene.player.stats.waterSamplesFound || 0) + 1;
              }
              (this.scene as any).baseSystem?.updateMarsColonyVisuals?.();
              this.scene.hud?.showToast(`❄️ Kryo-Permafrost! Bohrer ${(freezeMs / 1000).toFixed(1)}s vereist · +1 UR-Wasserprobe geborgen!`, 'info');
            } else {
              this.scene.hud?.showToast(`❄️ Kryo-Permafrost angebohrt! Bohrer ${(freezeMs / 1000).toFixed(1)}s vereist (-${dmg} HP)`, 'warning');
            }
            this.scene.hud?.update?.();
          }
        } else if (this.scene.player && !this.scene.player.alienDrillerActive) {
          const dmg = 14;
          this.scene.player.takeDamage(dmg);
          this.scene.cameras?.main?.shake?.(180, 0.012);
          haptics.explosion();
          this.scene.hud?.showToast(`Methan-Gastasche angebohrt! -${dmg} HP Druckstoß!`, 'danger');
        }
        showOnceFeatureHint('gas', this.scene);
      }

      const key = `${gx},${gy}`;
      const bundle = this.activeSprites.get(key);
      if (bundle) {
        if (bundle.oreSprite) { this._releaseImage(bundle.oreSprite); bundle.oreSprite = null; bundle._lastOreTint = null; }
        if (bundle.crackSprite) { this._releaseImage(bundle.crackSprite); bundle.crackSprite = null; }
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
            bundle.bgSprite = this._acquireImage(cx, cy, shaftTex, 1, tint);
          }
          bundle._lastBgTint = tint;
        } else if (bundle.bgSprite) {
          this._releaseImage(bundle.bgSprite);
          this.activeSprites.delete(key);
        }
      }

      const aboveTile = gy > 1 ? this.tiles.get(`${gx},${gy - 1}`) : null;
      if (aboveTile && aboveTile.type === TILE_TYPES.BOULDER && this.scene && this.scene.time) {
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

  handleCacheFound(gx: number, gy: number): void {
    const player = this.scene.player;
    if (!player) return;

    const fossil = getFossilVariantForDepth(gy);
    const worldX = gx * TILE_SIZE + TILE_SIZE / 2;
    const worldY = gy * TILE_SIZE;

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

  handleMarsWaterSampleFound(_gx: number, _gy: number): void {
    const player = this.scene.player;
    if (!player) return;

    player.waterSamples = (player.waterSamples || 0) + 1;
    player.stats = player.stats || {};
    player.stats.waterSamplesFound = (player.stats.waterSamplesFound || 0) + 1;
    (this.scene as any).baseSystem?.updateMarsColonyVisuals?.();

    soundFx.playPurchase();
    this.scene.hud?.showToast(`🧪 UR-Wasserprobe geborgen! (Bestand: ${player.waterSamples}x) · Im Biodome zum Gießen oder auf der Erde per Forscher-Mail abgebbar (€85.000 + Förderung)!`, 'success');
    this.scene.events?.emit('player_updated');
  }

  handleMarsProbeFound(_gx: number, gy: number): void {
    const player = this.scene.player;
    if (!player) return;

    const cashBonus = Math.min(65000, 18000 + Math.max(0, gy) * 35);
    const xpBonus = 120;
    player.cash = (player.cash || 0) + cashBonus;
    player.stats = player.stats || {};
    player.stats.totalCashEarned = (player.stats.totalCashEarned || 0) + cashBonus;
    player.addXp?.(xpBonus);

    let compMsg = '';
    if (Math.random() < 0.4) {
      const pool: Array<[string, string]> = [
        ['crystal_lens', 'Kristall-Linse'],
        ['titan_bolt', 'Titan-Bolzen'],
        ['plasma_regulator', 'Plasma-Injektor'],
        ['quantum_core', 'Quanten-Kern']
      ];
      const [compKey, compName] = pool[Math.floor(Math.random() * pool.length)];
      player.components = player.components || {};
      player.components[compKey] = (player.components[compKey] || 0) + 1;
      compMsg = ` · +1× ${compName}`;
    }

    soundFx.playPurchase();
    this.scene.hud?.showToast(`🛰️ Mars-Sonde geborgen! +€${cashBonus.toLocaleString('de-DE')} · +${xpBonus} XP${compMsg}`, 'success');
    this.scene.events?.emit('player_updated');
  }

  handleAlienBlueprintFound(_gx: number, _gy: number): void {
    const player = this.scene.player;
    if (!player || player.alienBlueprintFound) return;

    player.alienBlueprintFound = true;
    player.addXp?.(350);
    soundFx.playPurchase();
    this.scene.hud?.showToast(
      '🛸 UNBEKANNTER ALIEN-BAUPLAN GEBORGEN! Seltsame Schaltpläne und Hieroglyphen — im Mars-Labor erforschen, um herauszufinden, was das ist!',
      'success'
    );
    this.scene.events?.emit('player_updated');
  }

  checkBoulderFall(gx: number, gy: number): void {
    if (gy <= 0) return;
    const tile = this.tiles.get(`${gx},${gy}`);
    if (!tile || tile.type !== TILE_TYPES.BOULDER) return;

    const belowTile = this.getTile(gx, gy + 1);
    if (!belowTile || belowTile.type !== TILE_TYPES.EMPTY) return;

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

    const originKey = `${gx},${gy}`;
    const landingKey = `${gx},${targetGy}`;

    tile.type = TILE_TYPES.EMPTY;
    tile.hp = 0;
    tile.explored = true;
    this.fogDirty = true;
    // Ursprung ist nun leer (abgebaut), Landezelle ist wieder fest: Sets synchron halten,
    // damit die Landezelle nicht als zerstört/leer gespeichert wird.
    if (this.destroyedTiles) this.destroyedTiles.add(originKey);
    if (this.exploredTiles) this.exploredTiles.add(originKey);
    if (this.destroyedTiles) this.destroyedTiles.delete(landingKey);
    if (this.exploredTiles) this.exploredTiles.add(landingKey);
    this.removeSpritesAt(gx, gy);

    const startX = gx * TILE_SIZE + TILE_SIZE / 2;
    const startY = gy * TILE_SIZE + TILE_SIZE / 2;
    const targetY = targetGy * TILE_SIZE + TILE_SIZE / 2;

    const shaftTex = this.getShaftTexture(gy);
    const baseDepthTint = getDepthTint(gy);
    const pInit = this.scene?.player;
    const initLight = pInit ? this.getTileIllumination(startX, startY, pInit.x, pInit.y, pInit) : 0;
    const initLitTint = this.calculateLitTint(baseDepthTint, initLight);
    const bgSprite = this._acquireImage(startX, startY, shaftTex, 1, initLitTint);
    this.activeSprites.set(`${gx},${gy}`, { bgSprite, oreSprite: null, crackSprite: null, _lastBgTint: initLitTint });

    const fallingSprite = this.scene.add.image(startX, startY, 'tile_boulder')
      .setDepth(6)
      .setTint(initLitTint);

    const distance = targetGy - gy;
    const duration = Math.min(650, Math.max(160, distance * 110));

    this.scene.tweens.add({
      targets: fallingSprite,
      y: targetY,
      duration,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        const player = this.scene.player;
        if (player) {
          const curGy = Math.max(0, Math.floor(fallingSprite.y / TILE_SIZE));
          const curLight = this.getTileIllumination(startX, fallingSprite.y, player.x, player.y, player);
          fallingSprite.setTint(this.calculateLitTint(getDepthTint(curGy), curLight));
          if (!player.alienDrillerActive && player.gx === gx && !fallingSprite.hasHitPlayer) {
            const pY = player.y;
            if (Math.abs(fallingSprite.y - pY) < 22) {
              fallingSprite.hasHitPlayer = true;
              player.takeDamage(25);
              this.scene.cameras.main.shake(200, 0.02);
            }
          }
        }
      },
      onComplete: () => {
        fallingSprite.destroy();

        const boulderMaxHp = this.currentPlanet === 'mars' ? 280 : 110;
        const landedTile: GridTile = {
          type: TILE_TYPES.BOULDER,
          ore: null,
          maxHp: boulderMaxHp,
          hp: boulderMaxHp,
          indestructible: false,
          explored: true
        };
        this.tiles.set(`${gx},${targetGy}`, landedTile);
        this.tilesDirty = true;
        if (this.destroyedTiles) this.destroyedTiles.delete(landingKey);
        if (this.exploredTiles) this.exploredTiles.add(landingKey);
        this.fogDirty = true;
        if (this.scene.player) {
          this.scene.player.discoverSpecialTile?.(TILE_TYPES.BOULDER);
        }

        soundFx.playTileDestroy();
        this.scene.cameras.main.shake(120, 0.008);

        this.checkBoulderFall(gx, gy - 1);
      }
    });
  }

  updateCrackVisual(gx: number, gy: number, progress: number): void {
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
        bundle.crackSprite = this._acquireImage(
          gx * TILE_SIZE + TILE_SIZE / 2,
          gy * TILE_SIZE + TILE_SIZE / 2,
          `crack_${stage}`,
          5
        );
      } else {
        bundle.crackSprite.setTexture(`crack_${stage}`);
        if (!bundle.crackSprite.visible) bundle.crackSprite.setVisible(true);
      }
    }
  }

  removeSpritesAt(gx: number, gy: number): void {
    const key = `${gx},${gy}`;
    const bundle = this.activeSprites.get(key);
    if (bundle) {
      if (bundle.bgSprite) bundle.bgSprite.destroy();
      if (bundle.oreSprite) bundle.oreSprite.destroy();
      if (bundle.crackSprite) bundle.crackSprite.destroy();
      this.activeSprites.delete(key);
    }
  }

  private _acquireImage(x: number, y: number, texture: string, depth: number, tint?: number, flipX = false): any {
    const pooled = this._spritePool.pop();
    if (pooled) {
      pooled.setPosition(x, y).setTexture(texture).setDepth(depth).setFlipX(flipX).setVisible(true).setActive(true);
      if (tint !== undefined) pooled.setTint(tint);
      else pooled.clearTint();
      return pooled;
    }
    const img = this.scene.add.image(x, y, texture).setDepth(depth);
    img.setFlipX?.(flipX);
    if (tint !== undefined) img.setTint?.(tint);
    return img;
  }

  private _releaseImage(img: any): void {
    if (!img) return;
    if (this._spritePool.length < 700 && typeof img.setVisible === 'function') {
      img.setVisible(false);
      if (typeof img.setActive === 'function') img.setActive(false);
      this._spritePool.push(img);
    } else if (typeof img.destroy === 'function') {
      img.destroy();
    }
  }

  clearAllSprites(): void {
    for (const [, bundle] of this.activeSprites.entries()) {
      if (bundle.bgSprite) bundle.bgSprite.destroy();
      if (bundle.oreSprite) bundle.oreSprite.destroy();
      if (bundle.crackSprite) bundle.crackSprite.destroy();
    }
    this.activeSprites.clear();
    if (this._spritePool) {
      for (const img of this._spritePool) {
        try { img?.destroy?.(); } catch (_) {}
      }
      this._spritePool.length = 0;
    }
    this.neededKeys.clear();
    this.lastCamX = null;
    this.lastCamY = null;
    this.lastPlayerX = null;
    this.lastPlayerY = null;
    this.fogDirty = true;
    this.fogBufferReady = false;
  }

  // Berechnet die Lichtintensität (0.0 bis 1.0) für eine Kachel durch die runde Arbeitsbeleuchtungs-Glocke
  getTileIllumination(tileCenterX: number, tileCenterY: number, pX: number, pY: number, player: any): number {
    if (!player || player.gy < 0) return 0;

    const dx = tileCenterX - pX;
    const dy = tileCenterY - pY;
    const distSq = dx * dx + dy * dy;

    const workLightOn = player.workLightEnabled !== undefined
      ? !!player.workLightEnabled
      : (!!player.frontLightEnabled || !!player.rearLightEnabled || !!player.headlightsEnabled);

    if (!workLightOn) {
      if (distSq < 1600) {
        return Math.max(0, 1.0 - Math.sqrt(distSq) / 40) * 0.25;
      }
      return 0;
    }

    const BELL_RADIUS = 220;
    const BELL_RADIUS_SQ = BELL_RADIUS * BELL_RADIUS;

    if (distSq >= BELL_RADIUS_SQ) return 0;

    const dist = Math.sqrt(distSq);
    const norm = dist / BELL_RADIUS;

    const bell = Math.pow(Math.cos(norm * Math.PI * 0.5), 1.15);
    const intensity = player.lightIntensity !== undefined ? player.lightIntensity : 0.85;

    return Math.min(1.0, bell * (intensity / 0.85));
  }

  // Erhellt die Kachel-Pixel im ausgeleuchteten Bereich tatsächlich auf das Helligkeitsniveau der oberen Schichten (0xffffff)
  calculateLitTint(baseTint: number, lightFactor: number): number {
    if (lightFactor <= 0.001) return baseTint;
    if (baseTint === 0xffffff && lightFactor >= 0.99) return 0xffffff;

    const r0 = (baseTint >> 16) & 0xff;
    const g0 = (baseTint >> 8) & 0xff;
    const b0 = baseTint & 0xff;

    const targetR = 255;
    const targetG = 255;
    const targetB = 255;

    const factor = Math.min(1.0, Math.pow(lightFactor, 0.78) * 1.3);

    const r = Math.min(255, Math.round(r0 + (targetR - r0) * factor));
    const g = Math.min(255, Math.round(g0 + (targetG - g0) * factor));
    const b = Math.min(255, Math.round(b0 + (targetB - b0) * factor));

    return (r << 16) | (g << 8) | b;
  }

  updateViewport(camera: any, player: any): void {
    const camView = camera.worldView;
    const pX = player ? (player.sprite ? player.sprite.x : (player.x || 0)) : 0;
    const pY = player ? (player.sprite ? player.sprite.y : (player.y || 0)) : 0;

    let viewX = camView.x;
    let viewY = camView.y;
    let viewW = camView.width;
    let viewH = camView.height;

    if (viewW <= 32 || viewH <= 32) {
      const zoom = Math.max(0.5, camera.zoom || 1);
      const screenW = Math.max(camera.width || 0, window.innerWidth || 0, 800);
      const screenH = Math.max(camera.height || 0, window.innerHeight || 0, 600);
      viewW = screenW / zoom;
      viewH = screenH / zoom;
      viewX = pX - viewW / 2;
      viewY = pY - viewH / 2;
    }

    const viewThresholdSq = 20 * 20;
    const camDistSq = this.lastCamX !== null && this.lastCamY !== null
      ? ((viewX - this.lastCamX) ** 2 + (viewY - this.lastCamY) ** 2)
      : 99999;
    const playerDistSq = this.lastPlayerX !== null && this.lastPlayerY !== null
      ? ((pX - this.lastPlayerX) ** 2 + (pY - this.lastPlayerY) ** 2)
      : 99999;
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

    const pMoveThresholdSq = 12 * 12;
    const nowPerf = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const hadExternalFogDirty = !!this.fogDirty;
    const urgentUpdate = this.lastCamX === null || hadExternalFogDirty || this.tilesDirty || sizeChanged || lightChanged;

    if (!urgentUpdate && ((camDistSq < viewThresholdSq && playerDistSq < pMoveThresholdSq) || (this._lastViewportUpdateMs && (nowPerf - this._lastViewportUpdateMs) < 40))) {
      return;
    }

    const prevCamY = this.lastCamY;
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

    const margin = 4;
    const startCol = Math.floor(viewX / TILE_SIZE) - margin;
    const endCol = Math.ceil((viewX + viewW) / TILE_SIZE) + margin;

    const startRow = Math.max(0, Math.floor(viewY / TILE_SIZE) - margin);
    const endRow = Math.ceil((viewY + viewH) / TILE_SIZE) + margin;

    // Nicht mehr sichtbare Kacheln ZUERST in den Pool zurückgeben,
    // damit neue Zeilen direkt ohne Allokation/GC wiederverwendet werden!
    for (const [key, bundle] of this.activeSprites.entries()) {
      const commaIdx = key.indexOf(',');
      const kx = Number(key.substring(0, commaIdx));
      const ky = Number(key.substring(commaIdx + 1));
      if (kx < startCol || kx > endCol || ky < startRow || ky > endRow) {
        this._releaseImage(bundle.bgSprite);
        this._releaseImage(bundle.oreSprite);
        this._releaseImage(bundle.crackSprite);
        this.activeSprites.delete(key);
      }
    }

    this.neededKeys.clear();
    let sensorRadTiles = player ? player.sensorRadius : 3.5;
    if (player && this.currentPlanet === 'mars' && player.marsResearch?.seismicSonar) {
      sensorRadTiles += player.marsResearch.seismicSonar * 1.0;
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
            if (this.exploredTiles) this.exploredTiles.add(key);
          }
        }

        const tileLight = this.getTileIllumination(tileCenterX, tileCenterY, pX, pY, player);

        if (tile.type === TILE_TYPES.EMPTY) {
          if (y >= 0) {
            let bundle = this.activeSprites.get(key);
            const shaftTex = this.getShaftTexture(y);
            const finalShaftTint = this.calculateLitTint(depthTint, tileLight);

            if (!bundle) {
              const bgSprite = this._acquireImage(tileCenterX, tileCenterY, shaftTex, 1, finalShaftTint);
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
              if (bundle.oreSprite) {
                this._releaseImage(bundle.oreSprite);
                bundle.oreSprite = null;
                bundle._lastOreTint = null;
              }
              if (bundle.crackSprite) {
                this._releaseImage(bundle.crackSprite);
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
          const bgSprite = this._acquireImage(tileCenterX, tileCenterY, expectedBg, 2, finalTileTint);
          let oreSprite = null;

          if (tile.ore && (ORE_DATA[tile.ore] || this.scene.textures.exists(`ore_${tile.ore}`))) {
            const oreTex = ORE_DATA[tile.ore]?.sprite || `ore_${tile.ore}`;
            const flipX = ((x * 7 + y * 13) % 2 === 0);
            oreSprite = this._acquireImage(tileCenterX, tileCenterY, oreTex, 3, finalOreTint, flipX);
          }

          let crackSprite = null;
          if (tile.hp < tile.maxHp) {
            const progress = 1 - tile.hp / tile.maxHp;
            const stage = Math.min(4, Math.max(1, Math.ceil(progress * 4)));
            crackSprite = this._acquireImage(tileCenterX, tileCenterY, `crack_${stage}`, 5);
          }

          bundle = { bgSprite, oreSprite, crackSprite, _lastBgTint: finalTileTint, _lastOreTint: finalOreTint };
          this.activeSprites.set(key, bundle);
        } else {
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
              bundle.oreSprite = this._acquireImage(tileCenterX, tileCenterY, expectedOreSprite, 3, finalOreTint, flipX);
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
            this._releaseImage(bundle.oreSprite);
            bundle.oreSprite = null;
            bundle._lastOreTint = null;
          }

          if (tile.hp < tile.maxHp) {
            const progress = 1 - tile.hp / tile.maxHp;
            const stage = Math.min(4, Math.max(1, Math.ceil(progress * 4)));
            const crackKey = `crack_${stage}`;
            if (!bundle.crackSprite) {
              bundle.crackSprite = this._acquireImage(tileCenterX, tileCenterY, crackKey, 5);
            } else if (bundle.crackSprite.texture.key !== crackKey) {
              bundle.crackSprite.setTexture(crackKey);
            }
            if (!bundle.crackSprite.visible) bundle.crackSprite.setVisible(true);
          } else if (bundle.crackSprite) {
            this._releaseImage(bundle.crackSprite);
            bundle.crackSprite = null;
          }
        }
      }
    }

    // FOG OF WAR: NUR UNTER DER ERDE (y >= 0) - NIEMALS IM HIMMEL!
    // Halb-Auflösung (FOG_SCALE = 0.5 -> 16px/Tile) + großer richtungsabhängiger Puffer
    // reduziert WebGL-Texture-Uploads beim schnellen Hochfliegen um >90%.
    if (viewY + viewH <= 0) {
      if (this.fogImage.visible) this.fogImage.setVisible(false);
    } else {
      const FOG_SCALE = 0.5;
      const FOG_TILE = TILE_SIZE * FOG_SCALE;
      const PAD_X = 384;
      const PAD_Y_TOTAL = 768;
      const SAFETY = 96;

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
        Array.isArray(this._incrementalFogTiles) &&
        this._incrementalFogTiles.length > 0;

      if (canIncrementalCarve) {
        const ctx = this.fogTexture.context;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = '#000000';
        for (let i = 0; i < this._incrementalFogTiles!.length; i += 2) {
          const tx = this._incrementalFogTiles![i];
          const ty = this._incrementalFogTiles![i + 1];
          const cx = (tx * TILE_SIZE - this.fogBufferX) * FOG_SCALE;
          const cy = (ty * TILE_SIZE - this.fogBufferY) * FOG_SCALE;
          if (cx + FOG_TILE >= 0 && cy + FOG_TILE >= 0 && cx < this.fogBufferW * FOG_SCALE && cy < this.fogBufferH * FOG_SCALE) {
            ctx.fillRect(cx, cy, FOG_TILE, FOG_TILE);
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        this.fogDirty = false;
        this._incrementalFogTiles!.length = 0;
        if (!this._lastFogRefreshMs || (nowPerf - this._lastFogRefreshMs) >= 80) {
          this.fogTexture.refresh();
          this._lastFogRefreshMs = nowPerf;
          this._fogPendingRefresh = false;
        } else {
          this._fogPendingRefresh = true;
        }
      } else if (this._fogPendingRefresh && this.fogTexture && this.fogImage && this.fogImage.visible && inBuffer && (!this._lastFogRefreshMs || (nowPerf - this._lastFogRefreshMs) >= 80)) {
        this.fogTexture.refresh();
        this._lastFogRefreshMs = nowPerf;
        this._fogPendingRefresh = false;
      } else if (this.fogTexture && this.fogImage && (!inBuffer || !this.fogImage.visible || (this.fogDirty && (!this._lastFogRefreshMs || (nowPerf - this._lastFogRefreshMs) >= 100)))) {
        if (this._incrementalFogTiles) this._incrementalFogTiles.length = 0;
        const movingUp = prevCamY !== null && viewY < prevCamY - 2;
        const movingDown = prevCamY !== null && viewY > prevCamY + 2;
        const padTop = movingUp ? Math.round(PAD_Y_TOTAL * 0.78) : (movingDown ? Math.round(PAD_Y_TOTAL * 0.22) : Math.round(PAD_Y_TOTAL * 0.5));
        const padBottom = PAD_Y_TOTAL - padTop;

        const bufferX = Math.floor((viewLeft - PAD_X) / 64) * 64;
        const bufferW = Math.ceil((viewW + PAD_X * 2) / 128) * 128;
        const bufferY = Math.max(0, Math.floor((viewTop - padTop) / 64) * 64);
        const rawBottom = viewBottom + padBottom;
        const bufferH = Math.ceil(Math.max(128, rawBottom - bufferY) / 128) * 128;

        const texW = Math.max(64, Math.round(bufferW * FOG_SCALE));
        const texH = Math.max(64, Math.round(bufferH * FOG_SCALE));

        if (this.fogTexture.width !== texW || this.fogTexture.height !== texH) {
          this.fogTexture.setSize(texW, texH);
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

        ctx.clearRect(0, 0, texW, texH);
        ctx.globalCompositeOperation = 'source-over';

        if (this.darkRockPattern && typeof DOMMatrix !== 'undefined') {
          try {
            const mat = new DOMMatrix();
            mat.scaleSelf(FOG_SCALE, FOG_SCALE);
            mat.translateSelf(-bufferX, -bufferY);
            this.darkRockPattern.setTransform(mat);
            ctx.fillStyle = this.darkRockPattern;
          } catch (_) {
            ctx.fillStyle = '#070a10';
          }
        } else {
          ctx.fillStyle = '#070a10';
        }
        ctx.fillRect(0, 0, texW, texH);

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
            if (isExplored || isDestroyed || (tile && tile.explored)) {
              const cx = (x * TILE_SIZE - bufferX) * FOG_SCALE;
              const cy = (y * TILE_SIZE - bufferY) * FOG_SCALE;
              ctx.fillRect(cx, cy, FOG_TILE, FOG_TILE);
            }
          }
        }

        ctx.globalCompositeOperation = 'source-over';
        this.fogTexture.refresh();
        this._lastFogRefreshMs = nowPerf;
        this._fogPendingRefresh = false;

        this.fogDirty = false;
        this.fogBufferReady = true;
        this.fogBufferX = bufferX;
        this.fogBufferY = bufferY;
        this.fogBufferW = bufferW;
        this.fogBufferH = bufferH;
      }
    }

    // Sicherheits-Fallback: verbliebene nicht benötigte Kacheln in den Pool geben
    for (const [key, bundle] of this.activeSprites.entries()) {
      if (!this.neededKeys.has(key)) {
        this._releaseImage(bundle.bgSprite);
        this._releaseImage(bundle.oreSprite);
        this._releaseImage(bundle.crackSprite);
        this.activeSprites.delete(key);
      }
    }

    // Periodisches Pruning unbeschädigter Kacheln weit außerhalb des Viewports (verhindert RAM-/GC-Wachstum in großer Tiefe)
    if (this.tiles.size > 6000 && (!this._lastTilePruneMs || (nowPerf - this._lastTilePruneMs) >= 2500)) {
      this._lastTilePruneMs = nowPerf;
      const pruneMinCol = startCol - 80;
      const pruneMaxCol = endCol + 80;
      const pruneMinRow = Math.max(0, startRow - 80);
      const pruneMaxRow = endRow + 80;
      for (const [key, tile] of this.tiles.entries()) {
        if (this.activeSprites.has(key)) continue;
        // Nur unbeschädigte Kacheln verwerfen (deterministisch aus generateWorldTile + destroyedTiles/exploredTiles reproduzierbar)
        if (tile.hp !== undefined && tile.maxHp !== undefined && tile.hp < tile.maxHp) continue;
        const commaIdx = key.indexOf(',');
        if (commaIdx === -1) continue;
        const kx = Number(key.substring(0, commaIdx));
        const ky = Number(key.substring(commaIdx + 1));
        if (kx < pruneMinCol || kx > pruneMaxCol || ky < pruneMinRow || ky > pruneMaxRow) {
          this.tiles.delete(key);
        }
      }
    }
  }

  destroy(): void {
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
