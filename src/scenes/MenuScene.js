import Phaser from 'phaser';
import { StartScreen } from '../ui/StartScreen.js';
import { soundFx } from '../core/SoundEffects.js';

/**
 * MenuScene.js
 * Branchenstandard-Startszene (Attract-Mode-Loop), vollständig entkoppelt von MiningScene:
 * - Rendert KEIN GridSystem, KEIN BaseSystem, KEIN HUD und lädt KEINE Spielwelt.
 * - Zeichnet das VEIN-Signatur-Erz-Logo (Gold, Diamant, Rubin, Smaragd) direkt aus echten Spiel-Texturen.
 * - Lässt einen animierten Bohrer waagerecht durch eine eigene Deko-Erzschicht unter dem Logo fräsen.
 */
export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.isMenuScene = true;
    this.inStartScreen = true;
    this.isPaused = false;

    // HUD & Welt-Labels auf der Startseite ausblenden
    const hudOverlay = document.getElementById('hud-overlay');
    if (hudOverlay) hudOverlay.style.display = 'none';
    const hudFab = document.getElementById('hud-action-fab');
    if (hudFab) hudFab.style.display = 'none';
    const worldLabels = document.getElementById('world-labels-layer');
    if (worldLabels) worldLabels.style.display = 'none';

    this.sceneObjects = [];
    this.tunnelBlocks = [];
    this.exploredCols = new Set();
    this.fogCanvasTex = null;
    this.fogImage = null;
    this.darkRockPattern = null;
    this.sparks = [];
    this.logoOreSprites = [];
    this.drillAnimTimer = 0;
    this.drillFrame = 0;
    this.twinkleTimer = 0;

    this.buildDiorama();

    this.startScreen = new StartScreen(this);

    // Bohrer-Sound auf der Startseite starten (nach StartScreen, inkl. Autoplay-Unlock bei erster Interaktion)
    this._startMenuDrillAudio = () => {
      if (!this.scene?.isActive('MenuScene') || this.drillPassDone) return;
      soundFx.ensureContext?.();
      if (soundFx.ctx && soundFx.ctx.state === 'suspended') {
        soundFx.ctx.resume().then(() => {
          if (this.scene?.isActive('MenuScene') && !this.drillPassDone) {
            soundFx.startDrilling?.(true);
          }
        }).catch(() => {});
      } else {
        soundFx.startDrilling?.(true);
      }
    };
    this._startMenuDrillAudio();
    window.addEventListener('pointerdown', this._startMenuDrillAudio, { passive: true });
    window.addEventListener('touchstart', this._startMenuDrillAudio, { passive: true });
    window.addEventListener('click', this._startMenuDrillAudio, { passive: true });
    window.addEventListener('keydown', this._startMenuDrillAudio, { passive: true });

    this.scale.on('resize', this.handleResize, this);
    this.events.once('shutdown', () => {
      window.removeEventListener('pointerdown', this._startMenuDrillAudio);
      window.removeEventListener('touchstart', this._startMenuDrillAudio);
      window.removeEventListener('click', this._startMenuDrillAudio);
      window.removeEventListener('keydown', this._startMenuDrillAudio);
      soundFx.stopDrilling?.();
      this.scale.off('resize', this.handleResize, this);
      this.clearDiorama();
      if (this.startScreen) {
        this.startScreen.hide();
      }
    });
  }

  handleResize() {
    if (!this.scene?.isActive('MenuScene')) return;
    this.buildDiorama();
  }

  clearDiorama() {
    this.sceneObjects.forEach(obj => {
      try { obj?.destroy(); } catch (_) {}
    });
    this.sceneObjects = [];
    this.tunnelBlocks = [];
    this.exploredCols = new Set();
    this.logoOreSprites = [];
    this.sparks.forEach(s => {
      try { s.rect?.destroy(); } catch (_) {}
    });
    this.sparks = [];
    this.driller = null;
    this.workLight = null;
    this.fogImage = null;
    this.darkRockPattern = null;
    if (this.textures.exists('menu_fog_of_war')) {
      this.textures.remove('menu_fog_of_war');
    }
    this.fogCanvasTex = null;
  }

  createDarkRockPattern() {
    // Exakt dasselbe Dunkelgesteins-Muster wie im echten GridSystem Fog of War
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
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
    const specks = [
      [6, 6], [24, 18], [48, 8], [56, 24],
      [14, 42], [36, 46], [50, 56], [26, 58]
    ];
    for (const [sx, sy] of specks) ctx.fillRect(sx, sy, 2, 2);
    ctx.fillStyle = '#172134';
    const micro = [
      [14, 13], [36, 20], [52, 15],
      [8, 30], [28, 38], [46, 33]
    ];
    for (const [mx, my] of micro) ctx.fillRect(mx, my, 1, 1);
    return c;
  }

  redrawFogCanvas() {
    if (!this.fogCanvasTex) return;
    const ctx = this.fogCanvasTex.context;
    const w = this.fogCanvasTex.width;
    const h = this.fogCanvasTex.height;
    const tile = this.tileSize;
    const cy = this.tunnelY;

    ctx.imageSmoothingEnabled = true;
    if (!this.darkRockPattern) {
      this.darkRockPattern = ctx.createPattern(this.createDarkRockPattern(), 'repeat');
    }

    // 1. Kompletten Untergrund mit undurchsichtigem Fog-of-War-Gestein überdecken
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = this.darkRockPattern || '#070a10';
    ctx.fillRect(0, 0, w, h);

    // 2. Organisch & fließend mit der exakten Bohrer-Position ausstanzen (hinter dem Bohrer wieder dunkel)
    const lightX = (this.drillerX ?? -tile * 2) + tile * 0.45;
    const outerR = tile * 3.1;
    const innerR = tile * 1.35;

    ctx.globalCompositeOperation = 'destination-out';

    if (!this.drillPassDone) {
      const radGrad = ctx.createRadialGradient(lightX, cy, innerR, lightX, cy, outerR);
      radGrad.addColorStop(0.0, 'rgba(0,0,0,1)');
      radGrad.addColorStop(0.58, 'rgba(0,0,0,0.85)');
      radGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(lightX, cy, outerR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    this.fogCanvasTex.refresh();
  }

  buildDiorama() {
    this.clearDiorama();

    const w = Math.max(320, this.scale.width || window.innerWidth);
    const h = Math.max(280, this.scale.height || window.innerHeight);

    // Kachelgröße responsiv an Displaybreite & -höhe anpassen (Logo braucht 20x5 Tiles)
    let tile = 32;
    if (w < 820) {
      tile = Math.min(32, Math.max(14, Math.floor((w - 28) / 22)));
    }
    if (h < 460) {
      tile = Math.min(tile, Math.max(14, Math.floor((h * 0.34) / 5)));
    }
    this.tileSize = tile;
    const scale = tile / 32;

    // 1. Gesteins-Hintergrund (echtes tile_stone unter dem Fog of War)
    const bg = this.add.tileSprite(0, 0, w, h, 'tile_stone')
      .setOrigin(0, 0)
      .setTileScale(scale, scale)
      .setDepth(1);
    this.sceneObjects.push(bg);

    // 2. VEIN Signatur-Erz-Logo (20x5 Tiles zentriert im oberen Bereich – immer über dem Fog sichtbar)
    const logoCols = 20;
    const logoWidth = logoCols * tile;
    const logoStartX = Math.floor((w - logoWidth) / 2);
    const logoStartY = Math.max(Math.round(tile * 0.9), Math.round(h * 0.08));

    const letters = [
      {
        col: 0,
        ore: 'ore_gold',
        cells: [[0, 0], [4, 0], [0, 1], [4, 1], [1, 2], [3, 2], [1, 3], [3, 3], [2, 4]]
      },
      {
        col: 6,
        ore: 'ore_diamond',
        cells: [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [0, 2], [1, 2], [2, 2], [0, 3], [0, 4], [1, 4], [2, 4], [3, 4]]
      },
      {
        col: 11,
        ore: 'ore_ruby',
        cells: [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2], [1, 3], [0, 4], [1, 4], [2, 4]]
      },
      {
        col: 15,
        ore: 'ore_emerald',
        cells: [[0, 0], [4, 0], [0, 1], [1, 1], [4, 1], [0, 2], [2, 2], [4, 2], [0, 3], [3, 3], [4, 3], [0, 4], [4, 4]]
      }
    ];

    letters.forEach(letter => {
      letter.cells.forEach(([dc, dr]) => {
        const x = logoStartX + (letter.col + dc) * tile + tile / 2;
        const y = logoStartY + dr * tile + tile / 2;
        const stone = this.add.image(x, y, 'tile_stone').setDisplaySize(tile, tile).setDepth(12);
        const ore = this.add.image(x, y, letter.ore).setDisplaySize(tile, tile).setDepth(13);
        this.sceneObjects.push(stone, ore);
        this.logoOreSprites.push(ore);
      });
    });

    // 3. Waagerechte Erzschicht direkt unter dem VEIN-Logo (alle Erze von Anfang an bei Alpha 1 vorhanden,
    //    echt verdeckt durch das undurchsichtige Fog-of-War-Canvas auf Depth 8!)
    const tunnelY = logoStartY + 5 * tile + Math.round(tile * 1.65);
    this.tunnelY = Math.min(tunnelY, Math.round(h * 0.56));
    const colsAcross = Math.ceil(w / tile) + 2;
    const orePalette = ['ore_gold', 'ore_diamond', 'ore_ruby', 'ore_emerald', 'ore_copper', 'ore_silver'];
    const oreColors = {
      ore_gold: 0xfbbf24,
      ore_diamond: 0x38bdf8,
      ore_ruby: 0xef4444,
      ore_emerald: 0x10b981,
      ore_copper: 0xea580c,
      ore_silver: 0xe2e8f0
    };

    for (let c = 0; c < colsAcross; c++) {
      const bx = c * tile + tile / 2;
      const by = this.tunnelY;

      // Auch in den Nachbarreihen ober- und unterhalb des Tunnels liegen echte Erze unter dem Fog of War
      [-1, 1].forEach((dr) => {
        const hasSideOre = ((c * 7 + (dr > 0 ? 3 : 1)) % 5 === 0);
        if (hasSideOre) {
          const sideOreKey = orePalette[(c + (dr > 0 ? 2 : 4)) % orePalette.length];
          const sideOre = this.add.image(bx, by + dr * tile, sideOreKey)
            .setDisplaySize(tile, tile)
            .setDepth(5);
          this.sceneObjects.push(sideOre);
        }
      });

      const hasOre = (c % 3 === 1) || (c % 5 === 2);
      const oreKey = hasOre ? orePalette[c % orePalette.length] : null;

      // Gegrabener dunkler Schacht hinter dem Bohrer (erst sichtbar nach dem Abbau)
      const shaftGfx = this.add.graphics().setDepth(4).setVisible(false);
      const x0 = bx - tile / 2;
      const y0 = by - tile / 2;
      shaftGfx.fillStyle(0x070a0f, 0.94);
      shaftGfx.fillRect(x0, y0, tile, tile);
      shaftGfx.fillStyle(0x020408, 0.95);
      shaftGfx.fillRect(x0, y0, tile, Math.max(2, Math.round(tile * 0.14)));
      shaftGfx.fillStyle(0x1e2530, 0.65);
      shaftGfx.fillRect(x0, y0 + tile - Math.max(2, Math.round(tile * 0.12)), tile, Math.max(2, Math.round(tile * 0.12)));
      if (c % 4 === 0) {
        shaftGfx.fillStyle(0x2a211b, 0.85);
        shaftGfx.fillRect(x0 + Math.round(tile * 0.12), y0 + 2, Math.max(2, Math.round(tile * 0.14)), tile - 4);
      }

      // Echter Gesteinsblock + Erz von Anfang an voll sichtbar (alpha 1), verdeckt durch echten Fog of War
      const rockSprite = this.add.image(bx, by, 'tile_stone').setDisplaySize(tile, tile).setDepth(5);
      const oreSprite = oreKey
        ? this.add.image(bx, by, oreKey).setDisplaySize(tile, tile).setDepth(6)
        : null;
      this.sceneObjects.push(shaftGfx, rockSprite);
      if (oreSprite) this.sceneObjects.push(oreSprite);

      this.tunnelBlocks.push({
        col: c,
        x: bx,
        y: by,
        shaftGfx,
        rockSprite,
        oreSprite,
        sparkColor: oreKey ? (oreColors[oreKey] || 0xfa9549) : 0x94a3b8,
        mined: false
      });
    }

    // 4. Echter Fog-of-War Canvas (identisch zu GridSystem.js: deckt alles ab, Bohrer stanzt Kacheln aus!)
    const cw = Math.ceil(w);
    const ch = Math.ceil(h);
    this.fogCanvasTex = this.textures.createCanvas('menu_fog_of_war', cw, ch);
    this.fogImage = this.add.image(0, 0, 'menu_fog_of_war')
      .setOrigin(0, 0)
      .setDepth(8);
    this.sceneObjects.push(this.fogImage);
    this.redrawFogCanvas();

    // Dezente untere Vignette für Lesbarkeit des Start-Panels
    const vig = this.add.graphics().setDepth(9);
    vig.fillGradientStyle(0x05070a, 0x05070a, 0x05070a, 0x05070a, 0.0, 0.0, 0.78, 0.78);
    vig.fillRect(0, h * 0.62, w, h * 0.38);
    this.sceneObjects.push(vig);

    // 4. Animierter Bohrer + Lichtglocke (fährt waagerecht von links nach rechts)
    const drillTex = this.textures.exists('player_drill_t6_right_0')
      ? 'player_drill_t6_right_0'
      : 'player_drill_right';
    this.drillerX = -tile * 1.5;
    this.drillPassDone = false;
    this.drillerSpeed = Math.max(58, tile * 2.4);

    if (this.textures.exists('worklight_dome')) {
      this.workLight = this.add.image(this.drillerX, this.tunnelY, 'worklight_dome')
        .setDepth(9.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(scale * 0.55)
        .setAlpha(0.75);
      this.sceneObjects.push(this.workLight);
    }

    this.driller = this.add.image(this.drillerX, this.tunnelY, drillTex)
      .setDepth(10)
      .setScale(scale * 1.05);
    this.sceneObjects.push(this.driller);
  }

  spawnRockSparks(x, y, color) {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const size = 2 + Math.random() * 2.5;
      const rect = this.add.rectangle(x, y, size, size, color, 0.95).setDepth(11);
      const angle = (Math.random() - 0.5) * Math.PI * 1.3 + Math.PI;
      const speed = 35 + Math.random() * 65;
      this.sparks.push({
        rect,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25
      });
    }
  }

  resetTunnelLoop() {
    this.drillerX = -this.tileSize * 2;
    this.tunnelBlocks.forEach(b => {
      b.mined = false;
      b.shaftGfx?.setVisible(false);
      b.rockSprite.setVisible(true);
      if (b.oreSprite) b.oreSprite.setVisible(true);
    });
  }

  update(_time, delta) {
    const dt = Math.min(0.05, (delta || 16) / 1000);
    const w = this.scale.width || window.innerWidth;

    // 1. Bohrer genau einmal waagerecht von links nach rechts durch den Tunnel bewegen
    if (this.driller && !this.drillPassDone) {
      this.drillerX += this.drillerSpeed * dt;
      const wobbleY = Math.sin(_time * 0.025) * 0.9;
      this.driller.setPosition(this.drillerX, this.tunnelY + wobbleY);
      if (this.workLight) {
        this.workLight.setPosition(this.drillerX + this.tileSize * 0.3, this.tunnelY);
      }

      // Bohrer-Spiral-Animation
      this.drillAnimTimer += dt;
      if (this.drillAnimTimer >= 0.07) {
        this.drillAnimTimer = 0;
        this.drillFrame = (this.drillFrame + 1) % 6;
        const key = `player_drill_t6_right_${this.drillFrame}`;
        if (this.textures.exists(key)) {
          this.driller.setTexture(key);
        }
      }

      // Echten Fog of War fließend & pixelgenau mit der Bohrer-Position ausstanzen
      this.redrawFogCanvas();

      const tipX = this.drillerX + this.tileSize * 0.45;
      for (let i = 0; i < this.tunnelBlocks.length; i++) {
        const b = this.tunnelBlocks[i];
        if (b.mined) continue;

        if (tipX >= b.x - this.tileSize * 0.25) {
          b.mined = true;
          b.shaftGfx?.setVisible(true);
          b.rockSprite.setVisible(false);
          if (b.oreSprite) b.oreSprite.setVisible(false);
          this.spawnRockSparks(b.x, b.y, b.sparkColor);
        }
      }

      // Nach einem Durchlauf sauber rechts ausfahren, Bohrer-Sound stoppen und Szene stehen lassen
      if (this.drillerX > w + this.tileSize * 2.5) {
        this.drillPassDone = true;
        this.driller.setVisible(false);
        if (this.workLight) this.workLight.setVisible(false);
        soundFx.stopDrilling?.();
        this.redrawFogCanvas();
      }
    }

    // 2. Partikel / Funken updaten
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.rect.destroy();
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += 180 * dt;
      s.rect.x += s.vx * dt;
      s.rect.y += s.vy * dt;
      s.rect.setAlpha(Math.max(0, 1 - s.life / s.maxLife));
    }

    // 3. Dezentes Glitzern einzelner Erz-Kacheln im VEIN-Logo
    this.twinkleTimer += dt;
    if (this.twinkleTimer >= 0.45 && this.logoOreSprites.length > 0) {
      this.twinkleTimer = 0;
      const idx = Math.floor(Math.random() * this.logoOreSprites.length);
      const sprite = this.logoOreSprites[idx];
      if (sprite && sprite.active) {
        this.tweens.add({
          targets: sprite,
          alpha: { from: 1, to: 0.72 },
          duration: 240,
          yoyo: true,
          ease: 'Sine.easeInOut'
        });
      }
    }
  }
}
