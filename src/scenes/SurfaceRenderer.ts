import Phaser from 'phaser';

export interface WeatherDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
  alpha: number;
}

export type CloudContainer = Phaser.GameObjects.Container & { speed: number };

export interface SurfaceRendererScene extends Phaser.Scene {
  surfaceTheme: string;
  currentPlanet: string;
  player: any;
  baseSystem?: any;
}

interface MarsColonyBot {
  sprite: Phaser.GameObjects.Image;
  minX: number;
  maxX: number;
  speed: number;
  dir: number;
  pauseTimer: number;
  requiresAdvanced?: boolean;
}

export class SurfaceRenderer {
  private readonly scene: SurfaceRendererScene;

  skyElements: Phaser.GameObjects.GameObject[] = [];
  clouds: CloudContainer[] = [];
  marsColonyBots: MarsColonyBot[] = [];
  surfaceWeather?: string;
  weatherTimer = 0;
  weatherAlpha = 0;
  weatherDrops: WeatherDrop[] = [];
  weatherGfx: Phaser.GameObjects.Graphics | null = null;

  constructor(scene: SurfaceRendererScene) {
    this.scene = scene;
  }

  createSkyAndSurface(): void {
    const spanW = 200000;
    const skyHeight = 2600;
    const isNight = this.scene.surfaceTheme === 'night';
    const isMars = this.scene.currentPlanet === 'mars';

    // Bisherige Oberflächen-Elemente sauber aufräumen
    if (this.skyElements && this.skyElements.length) {
      this.skyElements.forEach(el => {
        try {
          if (el && el.destroy) el.destroy();
        } catch (_) {}
      });
    }
    this.skyElements = [];
    this.clouds = [];
    this.marsColonyBots = [];

    // 1. Himmel & Hoher Orbit (fließender Übergang von Atmosphäre zu Weltall)
    const sky = this.scene.add.graphics().setDepth(1);
    this.skyElements.push(sky);
    if (isMars) {
      if (isNight) {
        sky.fillGradientStyle(0x020104, 0x020104, 0x1f0814, 0x3b0a20, 1);
      } else {
        sky.fillGradientStyle(0x0a0408, 0x0a0408, 0x9a3412, 0xfdba74, 1);
      }
    } else {
      if (isNight) {
        sky.fillGradientStyle(0x01030a, 0x01030a, 0x0b1329, 0x172554, 1);
      } else {
        sky.fillGradientStyle(0x020a1c, 0x020a1c, 0x0284c7, 0xe0f2fe, 1);
      }
    }
    sky.fillRect(-spanW / 2, -skyHeight, spanW, skyHeight);

    // 1b. Funkelnder Sternenhimmel (in der Hochatmosphäre/Orbit immer, auf Mars auch tagsüber)
    const starGraphics = this.scene.add.graphics().setDepth(1.1);
    this.skyElements.push(starGraphics);

    const starColors = isMars
      ? [0xffffff, 0xfecdd3, 0xfde047, 0xbae6fd]
      : [0xffffff, 0xf8fafc, 0xbae6fd, 0xfef3c7];
    const starCount = 320;
    for (let i = 0; i < starCount; i++) {
      const sx = ((i * 997 + 1337) % 7600) - 3800;
      const sy = -2500 + ((i * 353 + 71) % 2380);
      const color = starColors[i % starColors.length];
      const isHighOrbit = (sy < -420);
      if (!isNight && !isMars && !isHighOrbit) continue; // Tagsüber auf Erde am Boden keine Sterne sichtbar
      let alpha = isMars && !isNight ? (0.28 + (i % 5) / 14) : (0.35 + ((i % 7) / 10));
      if (!isNight && !isMars && isHighOrbit) {
        alpha = Math.min(0.85, (-sy - 420) / 450 * 0.75);
      }
      const r = (i % 13 === 0) ? 1.8 : ((i % 5 === 0) ? 1.2 : 0.8);
      starGraphics.fillStyle(color, alpha);
      starGraphics.fillCircle(sx, sy, r);
      if (i % 23 === 0 && (isNight || isHighOrbit)) {
        starGraphics.lineStyle(1, color, alpha * 0.40);
        starGraphics.beginPath();
        starGraphics.moveTo(sx - 3, sy);
        starGraphics.lineTo(sx + 3, sy);
        starGraphics.moveTo(sx, sy - 3);
        starGraphics.lineTo(sx, sy + 3);
        starGraphics.strokePath();
      }
    }

    // 2. Weit entfernte Bergkette im Hintergrund (Tiefe 1.2)
    const mountains = this.scene.add.graphics().setDepth(1.2);
    this.skyElements.push(mountains);
    if (isMars) {
      if (isNight) {
        mountains.fillStyle(0x18070d, 0.95);
        mountains.lineStyle(1, 0x3b0d1e, 0.40);
      } else {
        mountains.fillStyle(0x7f1d1d, 0.40);
      }
    } else {
      if (isNight) {
        mountains.fillStyle(0x080e18, 0.95);
        mountains.lineStyle(1, 0x1e293b, 0.40);
      } else {
        mountains.fillStyle(0x38bdf8, 0.28);
      }
    }
    mountains.beginPath();
    mountains.moveTo(-4000, 0);
    const mPeaks = [
      { x: -3500, y: -90 }, { x: -3000, y: -60 }, { x: -2500, y: -110 }, { x: -2000, y: -75 },
      { x: -1600, y: -125 }, { x: -1200, y: -70 }, { x: -800, y: -105 }, { x: -400, y: -80 },
      { x: 0, y: -115 }, { x: 350, y: -85 }, { x: 700, y: -120 }, { x: 1100, y: -75 },
      { x: 1500, y: -110 }, { x: 1900, y: -80 }, { x: 2300, y: -130 }, { x: 2800, y: -70 },
      { x: 3300, y: -115 }, { x: 4000, y: -65 }
    ];
    for (const p of mPeaks) {
      mountains.lineTo(p.x, p.y);
    }
    mountains.lineTo(4000, 0);
    mountains.closePath();
    mountains.fillPath();
    if (isNight) {
      mountains.strokePath();
    }

    // 3. Mittlere Hügelkette / Dünen (Tiefe 1.3)
    const hills = this.scene.add.graphics().setDepth(1.3);
    this.skyElements.push(hills);
    if (isMars) {
      if (isNight) {
        hills.fillStyle(0x2d0c18, 0.60);
      } else {
        hills.fillStyle(0x991b1b, 0.50);
      }
    } else {
      if (isNight) {
        hills.fillStyle(0x064e3b, 0.45);
      } else {
        hills.fillStyle(0x166534, 0.40);
      }
    }
    hills.beginPath();
    hills.moveTo(-4000, 0);
    const hPeaks = [
      { x: -3600, y: -45 }, { x: -3100, y: -25 }, { x: -2600, y: -55 }, { x: -2100, y: -30 },
      { x: -1700, y: -50 }, { x: -1300, y: -35 }, { x: -900, y: -58 }, { x: -500, y: -30 },
      { x: -100, y: -52 }, { x: 250, y: -32 }, { x: 600, y: -56 }, { x: 950, y: -28 },
      { x: 1350, y: -54 }, { x: 1750, y: -30 }, { x: 2150, y: -58 }, { x: 2600, y: -32 },
      { x: 3100, y: -50 }, { x: 4000, y: -28 }
    ];
    for (const p of hPeaks) {
      hills.lineTo(p.x, p.y);
    }
    hills.lineTo(4000, 0);
    hills.closePath();
    hills.fillPath();

    // 4. Himmelskörper
    const celestialX = 620;
    const celestialY = -215;
    const celestial = this.scene.add.graphics().setDepth(1.4);
    this.skyElements.push(celestial);

    if (isMars) {
      if (isNight) {
        // Mars-Monde: Phobos (unregelmäßig, Krater) & Deimos (klein, fern)
        celestial.fillStyle(0x94a3b8, 0.18);
        celestial.fillCircle(celestialX - 35, celestialY - 15, 22);
        celestial.fillStyle(0xd1d5db, 0.95);
        celestial.fillCircle(celestialX - 35, celestialY - 15, 12);
        celestial.fillStyle(0x6b7280, 0.65);
        celestial.fillCircle(celestialX - 38, celestialY - 18, 3.5);
        celestial.fillCircle(celestialX - 32, celestialY - 12, 2.5);

        // Deimos
        celestial.fillStyle(0xe5e7eb, 0.88);
        celestial.fillCircle(celestialX + 70, celestialY - 45, 5);
      } else {
        // Mars-Sonne (durch feinen Staub etwas kleiner und kühler blau-weiß strahlend)
        celestial.fillStyle(0x38bdf8, 0.12);
        celestial.fillCircle(celestialX, celestialY, 55);
        celestial.fillStyle(0xbae6fd, 0.25);
        celestial.fillCircle(celestialX, celestialY, 32);
        celestial.fillStyle(0xf8fafc, 0.98);
        celestial.fillCircle(celestialX, celestialY, 13);
      }

      // Ferne Erde (+ kleiner Mond) am Mars-Himmel — Tag & Nacht sichtbar
      const earthX = celestialX + 210;
      const earthY = celestialY + 12;
      const earthR = 9.5;
      const earthAlpha = isNight ? 0.96 : 0.82;

      // Sanfter blauer Atmosphären-Halo
      celestial.fillStyle(0x38bdf8, isNight ? 0.16 : 0.10);
      celestial.fillCircle(earthX, earthY, earthR + 7);
      celestial.fillStyle(0x7dd3fc, isNight ? 0.24 : 0.15);
      celestial.fillCircle(earthX, earthY, earthR + 3);

      // Ozean-Kugel
      celestial.fillStyle(0x1d4ed8, earthAlpha);
      celestial.fillCircle(earthX, earthY, earthR);
      celestial.fillStyle(0x2563eb, earthAlpha * 0.9);
      celestial.fillCircle(earthX - 1.5, earthY - 1.5, earthR - 1.5);

      // Kontinente (grüne Landmassen)
      celestial.fillStyle(0x22c55e, earthAlpha * 0.95);
      celestial.fillEllipse(earthX - 3, earthY - 2, 6, 4.5);
      celestial.fillEllipse(earthX + 2.5, earthY + 1.5, 5.5, 4);
      celestial.fillStyle(0x4ade80, earthAlpha * 0.85);
      celestial.fillCircle(earthX - 1.5, earthY + 4, 2.2);

      // Polarkappe & Wolkenbänder
      celestial.fillStyle(0xf8fafc, earthAlpha * 0.8);
      celestial.fillEllipse(earthX - 0.5, earthY - 7.2, 5.5, 2);
      celestial.fillEllipse(earthX - 2, earthY + 0.5, 7, 1.8);
      celestial.fillEllipse(earthX + 2, earthY - 3, 5, 1.5);

      // Dezente Nachtseite (3D-Plastizität)
      celestial.fillStyle(0x020617, isNight ? 0.34 : 0.22);
      celestial.beginPath();
      celestial.arc(earthX, earthY, earthR, -Math.PI * 0.25, Math.PI * 0.65, false);
      celestial.fillPath();

      // Kleiner Erdmond im Orbit daneben
      celestial.fillStyle(0xe2e8f0, isNight ? 0.9 : 0.72);
      celestial.fillCircle(earthX + 18, earthY - 9, 2.2);
      celestial.fillStyle(0x94a3b8, isNight ? 0.55 : 0.4);
      celestial.fillCircle(earthX + 18.6, earthY - 8.6, 1.0);
    } else {
      if (isNight) {
        // Authentischer Mond
        celestial.fillStyle(0x38bdf8, 0.03);
        celestial.fillCircle(celestialX, celestialY, 56);
        celestial.fillStyle(0x93c5fd, 0.06);
        celestial.fillCircle(celestialX, celestialY, 38);
        celestial.fillStyle(0xe2e8f0, 0.10);
        celestial.fillCircle(celestialX, celestialY, 26);

        celestial.fillStyle(0xf1f5f9, 0.98);
        celestial.fillCircle(celestialX, celestialY, 20);

        celestial.fillStyle(0x94a3b8, 0.18);
        celestial.fillCircle(celestialX - 4, celestialY + 3, 17);

        celestial.fillStyle(0x94a3b8, 0.38);
        celestial.fillCircle(celestialX - 6, celestialY - 4, 5.5);
        celestial.fillCircle(celestialX - 10, celestialY - 2, 3.8);
        celestial.fillCircle(celestialX - 3, celestialY - 9, 3.2);
        celestial.fillCircle(celestialX + 5, celestialY + 2, 5.0);
        celestial.fillCircle(celestialX + 8, celestialY - 3, 3.5);
        celestial.fillCircle(celestialX + 4, celestialY + 7, 3.8);

        celestial.fillStyle(0xffffff, 0.75);
        celestial.fillCircle(celestialX - 2.5, celestialY + 6.5, 3.2);
        celestial.fillStyle(0x64748b, 0.55);
        celestial.fillCircle(celestialX - 2.0, celestialY + 7.0, 2.4);

        celestial.fillStyle(0xffffff, 0.70);
        celestial.fillCircle(celestialX + 6.5, celestialY - 6.5, 2.5);
        celestial.fillStyle(0x64748b, 0.50);
        celestial.fillCircle(celestialX + 7.0, celestialY - 6.0, 1.8);
      } else {
        // Strahlende Erde-Sonne
        celestial.fillStyle(0xfef08a, 0.12);
        celestial.fillCircle(celestialX, celestialY, 68);
        celestial.fillStyle(0xfde047, 0.28);
        celestial.fillCircle(celestialX, celestialY, 38);

        celestial.lineStyle(1.5, 0xfef08a, 0.25);
        for (let r = 0; r < 8; r++) {
          const angle = (r * Math.PI) / 4;
          celestial.beginPath();
          celestial.moveTo(celestialX + Math.cos(angle) * 22, celestialY + Math.sin(angle) * 22);
          celestial.lineTo(celestialX + Math.cos(angle) * 48, celestialY + Math.sin(angle) * 48);
          celestial.strokePath();
        }

        celestial.fillStyle(0xfffbeb, 0.98);
        celestial.fillCircle(celestialX, celestialY, 18);
      }
    }

    // 5. Wolken (Erde) bzw. sanfte Staubwisps (Mars)
    this.clouds = [];
    if (!isNight) {
      const cloudConfigs = [
        { x: -1400, y: -190, scale: 1.1, speed: 2.8 },
        { x: -1000, y: -140, scale: 0.85, speed: 3.5 },
        { x: -650,  y: -230, scale: 1.25, speed: 2.2 },
        { x: -280,  y: -170, scale: 0.9,  speed: 3.1 },
        { x: 120,   y: -220, scale: 1.15, speed: 2.6 },
        { x: 480,   y: -150, scale: 0.8,  speed: 3.8 },
        { x: 880,   y: -240, scale: 1.3,  speed: 2.0 },
        { x: 1250,  y: -180, scale: 1.0,  speed: 3.0 },
        { x: 1650,  y: -145, scale: 0.85, speed: 3.4 },
        { x: 2100,  y: -225, scale: 1.2,  speed: 2.4 },
        { x: 2550,  y: -160, scale: 0.95, speed: 3.2 }
      ];

      cloudConfigs.forEach(cfg => {
        const container = this.scene.add.container(cfg.x, cfg.y).setDepth(1.5) as CloudContainer;
        this.skyElements.push(container);
        const g = this.scene.add.graphics();

        if (isMars) {
          g.fillStyle(0xe07a5f, 0.22);
          g.fillEllipse(0, 0, 85 * cfg.scale, 18 * cfg.scale);
          g.fillStyle(0xf4a261, 0.16);
          g.fillEllipse(12 * cfg.scale, -2 * cfg.scale, 60 * cfg.scale, 12 * cfg.scale);
        } else {
          g.fillStyle(0xe2e8f0, 0.45);
          g.fillCircle(-22 * cfg.scale, 5 * cfg.scale, 16 * cfg.scale);
          g.fillCircle(0, 7 * cfg.scale, 20 * cfg.scale);
          g.fillCircle(24 * cfg.scale, 5 * cfg.scale, 15 * cfg.scale);

          g.fillStyle(0xffffff, 0.88);
          g.fillCircle(-24 * cfg.scale, 0, 16 * cfg.scale);
          g.fillCircle(-10 * cfg.scale, -8 * cfg.scale, 20 * cfg.scale);
          g.fillCircle(12 * cfg.scale, -6 * cfg.scale, 22 * cfg.scale);
          g.fillCircle(26 * cfg.scale, 2 * cfg.scale, 15 * cfg.scale);
          g.fillRoundedRect(-32 * cfg.scale, 0, 64 * cfg.scale, 14 * cfg.scale, 7 * cfg.scale);
        }

        container.add(g);
        container.speed = cfg.speed;
        this.clouds.push(container);
      });
    }

    // 6. Oberflächenkante
    if (isMars) {
      const marsSoil = isNight ? 0x27070a : 0x5a1818;
      const marsCrust = isNight ? 0x3f0e13 : 0x991b1b;
      const marsEdge = isNight ? 0x581c24 : 0xef4444;

      const r1 = this.scene.add.rectangle(0, 2, spanW, 4, marsSoil).setDepth(2);
      const r2 = this.scene.add.rectangle(0, 0, spanW, 3, marsCrust).setDepth(2.1);
      const r3 = this.scene.add.rectangle(0, -1, spanW, 1.2, marsEdge).setDepth(2.2);
      this.skyElements.push(r1, r2, r3);

      const marsDetails = this.scene.add.graphics().setDepth(2.3);
      this.skyElements.push(marsDetails);
      marsDetails.fillStyle(isNight ? 0x450a0a : 0xf87171, 0.85);
      for (let gx = -2000; gx <= 2000; gx += 32) {
        if (gx >= 13 * 32 && gx <= 17 * 32) continue; // Frei vor Mars-Schacht
        const r = (gx % 7 === 0) ? 2.5 : ((gx % 3 === 0) ? 1.8 : 1.2);
        marsDetails.fillCircle(gx, -1, r);
      }

      // Kleine autonome Kolonie-Bots an der Mars-Oberfläche (beleben die Kolonie)
      if (this.scene.textures?.exists?.('mars_colony_bot')) {
        const botConfigs = [
          { startX: 27 * 32, minX: 24 * 32, maxX: 36 * 32, speed: 24, dir: 1, requiresAdvanced: false },
          { startX: 34 * 32, minX: 30 * 32, maxX: 43 * 32, speed: 20, dir: -1, requiresAdvanced: true }
        ];
        botConfigs.forEach(cfg => {
          const botSprite = this.scene.add.image(cfg.startX, 0, 'mars_colony_bot')
            .setDepth(4.5)
            .setOrigin(0.5, 1.0);
          botSprite.setFlipX(cfg.dir < 0);
          this.skyElements.push(botSprite);
          this.marsColonyBots.push({
            sprite: botSprite,
            minX: cfg.minX,
            maxX: cfg.maxX,
            speed: cfg.speed,
            dir: cfg.dir,
            pauseTimer: 0,
            requiresAdvanced: cfg.requiresAdvanced
          });
        });
      }
    } else {
      const earthColor = isNight ? 0x1c1917 : 0x3f2e1e;
      const grassColor = isNight ? 0x064e3b : 0x16a34a;
      const grassEdgeColor = isNight ? 0x10b981 : 0x4ade80;
      const bladeColor = isNight ? 0x059669 : 0x22c55e;

      const r1 = this.scene.add.rectangle(0, 2, spanW, 4, earthColor).setDepth(2);
      const r2 = this.scene.add.rectangle(0, 0, spanW, 3, grassColor).setDepth(2.1);
      const r3 = this.scene.add.rectangle(0, -1, spanW, 1.2, grassEdgeColor).setDepth(2.2);
      this.skyElements.push(r1, r2, r3);

      const grassDetails = this.scene.add.graphics().setDepth(2.3);
      this.skyElements.push(grassDetails);
      grassDetails.lineStyle(1.4, bladeColor, 0.9);
      for (let gx = -2000; gx <= 2000; gx += 28) {
        if (gx >= 18 * 32 && gx <= 21 * 32) continue;
        const h = Phaser.Math.Between(2, 4);
        grassDetails.beginPath();
        grassDetails.moveTo(gx, -1);
        grassDetails.lineTo(gx - 1, -1 - h);
        grassDetails.moveTo(gx + 3, -1);
        grassDetails.lineTo(gx + 4, -1 - (h - 1));
        grassDetails.strokePath();
      }
    }
  }

  updateClouds(delta: number): void {
    const dtSec = Math.min(0.05, delta / 1000);
    if (this.clouds && this.clouds.length) {
      for (const cloud of this.clouds) {
        cloud.x += cloud.speed * dtSec;
        if (cloud.x > 3200) {
          cloud.x = -3200;
        }
      }
    }
    if (this.marsColonyBots && this.marsColonyBots.length) {
      const bs = this.scene.baseSystem;
      const isMars = this.scene.currentPlanet === 'mars';
      for (const bot of this.marsColonyBots) {
        if (!bot.sprite || !bot.sprite.active) continue;
        const unlocked = isMars && (bot.requiresAdvanced
          ? Boolean(bs?.marsLabBuilt || bs?.marsBiodomeBuilt)
          : Boolean(bs?.marsDepotBuilt || bs?.marsFactoryBuilt || bs?.marsLabBuilt || bs?.marsBiodomeBuilt));
        bot.sprite.setVisible(unlocked);
        if (!unlocked) continue;
        if (bot.pauseTimer > 0) {
          bot.pauseTimer -= dtSec;
          continue;
        }
        bot.sprite.x += bot.dir * bot.speed * dtSec;
        if (bot.sprite.x >= bot.maxX) {
          bot.sprite.x = bot.maxX;
          bot.dir = -1;
          bot.sprite.setFlipX(true);
          bot.pauseTimer = 1.6;
        } else if (bot.sprite.x <= bot.minX) {
          bot.sprite.x = bot.minX;
          bot.dir = 1;
          bot.sprite.setFlipX(false);
          bot.pauseTimer = 1.6;
        }
      }
    }
  }

  updateSurfaceWeather(delta: number): void {
    if (!this.scene.cameras?.main) return;
    const dt = Math.min(0.05, Math.max(0.001, (delta || 16) / 1000));

    // Wetter-Zustand initialisieren & periodisch sanft wechseln
    if (!this.surfaceWeather) {
      this.surfaceWeather = Math.random() < 0.4 ? 'rain' : 'clear';
      this.weatherTimer = 85 + Math.random() * 95;
      this.weatherAlpha = this.surfaceWeather === 'rain' ? 0.8 : 0;
      this.weatherDrops = [];
    }

    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.surfaceWeather = (this.surfaceWeather === 'rain') ? 'clear' : 'rain';
      this.weatherTimer = this.surfaceWeather === 'rain'
        ? (65 + Math.random() * 65)
        : (100 + Math.random() * 110);
    }

    const cam = this.scene.cameras.main;
    const playerGy = this.scene.player ? (this.scene.player.gy || 0) : 0;
    const surfaceVisible = (cam.worldView.top < 16) && (playerGy <= 4);
    const targetAlpha = (this.surfaceWeather === 'rain' && surfaceVisible) ? 1 : 0;
    this.weatherAlpha += (targetAlpha - this.weatherAlpha) * Math.min(1, dt * 1.4);

    if (!this.weatherGfx) {
      this.weatherGfx = this.scene.add.graphics().setDepth(18);
    }
    this.weatherGfx.clear();
    if (this.weatherAlpha < 0.02) return;

    const isMars = this.scene.currentPlanet === 'mars';
    const left = cam.worldView.left - 60;
    const right = cam.worldView.right + 60;
    const top = Math.min(-260, cam.worldView.top - 30);
    const groundY = 2; // Bodenkante (darunter kein Regen / Staubsturm)
    const count = isMars ? 76 : 68;

    if (this.weatherDrops.length !== count) {
      this.weatherDrops = Array.from({ length: count }, () => ({
        x: left + Math.random() * (right - left),
        y: top + Math.random() * (groundY - top),
        speed: isMars ? (210 + Math.random() * 170) : (340 + Math.random() * 160),
        len: isMars ? (14 + Math.random() * 22) : (9 + Math.random() * 7),
        alpha: 0.45 + Math.random() * 0.55
      }));
    }

    // Mars-Staubsturm: warmer rötlicher Staubschleier über der Oberfläche (unter Tage klar!)
    if (isMars) {
      const hazeH = Math.max(0, groundY - top);
      if (hazeH > 0) {
        this.weatherGfx.fillStyle(0xc2410c, 0.14 * this.weatherAlpha);
        this.weatherGfx.fillRect(left, top, right - left, hazeH);
        this.weatherGfx.fillStyle(0xfdba74, 0.09 * this.weatherAlpha);
        this.weatherGfx.fillRect(left, groundY - 56, right - left, 56);
      }
    }

    const baseColor = isMars ? 0xfdba74 : 0xbae6fd;
    const baseAlpha = (isMars ? 0.42 : 0.34) * this.weatherAlpha;

    for (let i = 0; i < this.weatherDrops.length; i++) {
      const d = this.weatherDrops[i];
      if (isMars) {
        d.x += d.speed * dt;
        d.y += Math.sin(d.x * 0.018 + i) * 24 * dt;
        if (d.x > right) {
          d.x = left - 16;
          d.y = top + Math.random() * (groundY - top - 4);
        }
        if (d.y > groundY - 2) d.y = groundY - 2;
        this.weatherGfx.lineStyle(i % 4 === 0 ? 2.0 : 1.3, i % 3 === 0 ? 0xfb923c : baseColor, baseAlpha * d.alpha);
        this.weatherGfx.beginPath();
        this.weatherGfx.moveTo(d.x, d.y);
        this.weatherGfx.lineTo(d.x - d.len, d.y - 1.8);
        this.weatherGfx.strokePath();
      } else {
        d.x -= d.speed * 0.16 * dt;
        d.y += d.speed * dt;
        if (d.y >= groundY) {
          // Winziger Regentropfen-Aufprall am Boden
          this.weatherGfx.fillStyle(0xe0f2fe, baseAlpha * 0.75);
          this.weatherGfx.fillRect(d.x - 1.5, groundY - 1, 3, 1);
          d.x = left + Math.random() * (right - left + 80);
          d.y = top - Math.random() * 30;
        }
        if (d.x < left - 30) d.x = right + 10;
        if (d.y > top && d.y < groundY) {
          const endY = Math.min(groundY, d.y + d.len);
          const endX = d.x - (endY - d.y) * 0.16;
          this.weatherGfx.lineStyle(1, baseColor, baseAlpha * d.alpha);
          this.weatherGfx.beginPath();
          this.weatherGfx.moveTo(d.x, d.y);
          this.weatherGfx.lineTo(endX, endY);
          this.weatherGfx.strokePath();
        }
      }
    }
  }
}
