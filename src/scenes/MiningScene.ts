import Phaser from 'phaser';
import { GridSystem, TILE_SIZE, ORE_DATA, TILE_TYPES, getDepthTint, getOreDepthTint, getFossilVariantForDepth } from '../core/GridSystem.js';
import { Player } from '../core/Player.js';
import { InputHandler } from '../core/InputHandler.js';
import { BaseSystem } from '../core/BaseSystem.js';
import { MissionSystem } from '../core/MissionSystem.js';
import { HUD } from '../ui/HUD.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { InteractiveTutorial } from '../ui/InteractiveTutorial.js';
import { LeaderboardService } from '../core/LeaderboardService.js';
import { EmergencyRescueModal } from '../ui/EmergencyRescueModal.js';

export interface MiningLaunchData {
  slotId?: number;
  isNewGame?: boolean;
  showTutorial?: boolean;
}

interface PlacedTntEntry {
  gx: number;
  gy: number;
  bombX: number;
  bombY: number;
  sprite: Phaser.GameObjects.Image;
  led: Phaser.GameObjects.Arc;
  tween: Phaser.Tweens.Tween;
  blastSize: number;
}

interface WeatherDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
  alpha: number;
}

interface RescueWaypoint {
  gx: number;
  gy: number;
  x: number;
  y: number;
}

type CloudContainer = Phaser.GameObjects.Container & { speed: number };

const oreDataMap = ORE_DATA as Record<string, any>;

export class MiningScene extends Phaser.Scene {
  _launchData: MiningLaunchData = {};
  inStartScreen = false;
  isPaused = false;
  _loadedSlotId: number | null = null;
  currentPlanet = 'earth';
  isCutsceneActive = false;
  isRescueCutsceneActive = false;
  isRestoringState = false;
  gridSystem: any = null;
  surfaceTheme = 'day';
  skyElements: Phaser.GameObjects.GameObject[] = [];
  clouds: CloudContainer[] = [];
  _balrogSprites?: any[];
  player: any = null;
  inputHandler: any = null;
  missionSystem: any = null;
  baseSystem: any = null;
  hud: any = null;
  rescueModal: any = null;
  placedTnt: PlacedTntEntry[] = [];
  interactiveTutorial: any = null;
  _lastSubmittedLeaderboardDepth = 0;
  _camX = 0;
  _camY = 0;
  _playTimeAccum = 0;
  _lastGeoLayerKey?: string;
  autoSaveTimer = 0;
  _wasDeepUnderground = false;
  surfaceWeather?: string;
  _weatherTimer = 0;
  _weatherAlpha = 0;
  _weatherDrops: WeatherDrop[] = [];
  _weatherGfx: Phaser.GameObjects.Graphics | null = null;
  _seismicCooldownUntil = 0;
  _minerBookOpened?: boolean;

  constructor() {
    super('MiningScene');
  }

  init(data: MiningLaunchData = {}): void {
    this._launchData = data || {};
  }

  create(): void {
    this.inStartScreen = false;
    this.isPaused = false;
    this._loadedSlotId = null;

    // 1. GridSystem initialisieren (endlose Welt nach unten & in beide Richtungen)
    this.currentPlanet = 'earth';
    this.isCutsceneActive = false;
    this.gridSystem = new GridSystem(this);

    // 2. Himmel & Sternenhintergrund (endlose Weite mit Tag-/Nacht-Unterstützung)
    this.surfaceTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('vein_surface_theme')) || 'day';
    this.skyElements = [];
    this.createSkyAndSurface();
    if (this._balrogSprites) {
      const showBalrog = (this.currentPlanet !== 'mars');
      this._balrogSprites.forEach(s => s?.setVisible?.(showBalrog));
    }

    // 3. Spieler-Fahrzeug platzieren (auf der Basis an der Oberfläche gx: 15, gy: -1)
    this.player = new Player(this, this.gridSystem, 15, -1);

    // 4. Input-Handler (Tastatur + Touch)
    this.inputHandler = new InputHandler(this);

    // 5. Missions- & Auftrags-System
    this.missionSystem = new MissionSystem(this, this.player);

    // 6. Oberflächen-Gebäude (Hangar, Erzbörse, Raffinerie, Labor)
    this.baseSystem = new BaseSystem(this, this.player, this.missionSystem);

    // 7. HUD
    this.hud = new HUD(this, this.player, this.missionSystem);
    this.rescueModal = new EmergencyRescueModal(this, this.player);
    (window as any).__activeMiningScene = this;

    this.events.on('fuel_empty', () => {
      this.checkFuelStatusAndShowRescue();
    });

    // 8. Kamera vorab initialisieren (korrekte Screen-Dimensionen & Zoom)
    this.setupCamera();

    // 8b. Dynamisches Live-Tutorial & TNT-Liste vor Load/Reset initialisieren
    this.placedTnt = [];
    this.interactiveTutorial = new InteractiveTutorial(this);

    // 9. Gewählten Spielstand sauber laden (oder frisches Spiel starten)
    const launch = this._launchData || {};
    if (launch.slotId) {
      SaveSystem.setActiveSlotId(launch.slotId);
    }
    if (launch.isNewGame) {
      SaveSystem.resetToNewGame(this);
      if (this.player) {
        try {
          const savedName = localStorage.getItem('vein_player_name');
          if (savedName) this.player.name = savedName;
        } catch (_) {}
      }
      SaveSystem.save(this);
    } else if (launch.slotId) {
      SaveSystem.loadSlot(this, launch.slotId);
    } else {
      SaveSystem.load(this);
    }

    // Initialen Status der Mission an HUD senden
    this.events.emit('mission_updated', this.missionSystem.getMissionStatus());

    // Vor Schließen des Fensters, Tab-Wechsel oder App-Minimieren automatisch sichern (auch iOS Safari)
    const handleAutoSave = () => {
      if (!SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
        SaveSystem.save(this);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleAutoSave();
      }
    };
    window.addEventListener('beforeunload', handleAutoSave);
    window.addEventListener('pagehide', handleAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 10. Kamera nach dem Laden sauber auf den Spieler zentrieren & Viewport sofort rendern
    this.setupCamera();
    this.gridSystem.fogDirty = true;
    this.gridSystem.fogBufferReady = false;
    this.gridSystem.updateViewport(this.cameras.main, this.player);

    // 11. Resize-Listener
    const handleResize = (gameSize: Phaser.Structs.Size) => {
      if (!this.scene?.isActive('MiningScene') || !this.cameras?.main) return;
      this.cameras.main.setViewport(0, 0, gameSize.width, gameSize.height);
      this.setupCamera();
      this.gridSystem?.updateViewport(this.cameras.main, this.player);
    };
    this.scale.on('resize', handleResize);

    // 12. HUD & Welt-Labels einblenden (Startmenü lebt jetzt sauber getrennt in MenuScene)
    this.inStartScreen = false;
    this.isPaused = false;
    const hudOverlay = document.getElementById('hud-overlay');
    if (hudOverlay) hudOverlay.style.display = 'flex';
    const hudFab = document.getElementById('hud-action-fab');
    if (hudFab) hudFab.style.display = '';
    const worldLabels = document.getElementById('world-labels-layer');
    if (worldLabels) worldLabels.style.display = 'block';
    this.hud?.update?.(true);

    if (launch.isNewGame || launch.showTutorial) {
      this.time.delayedCall(250, () => {
        if (!this.scene?.isActive('MiningScene')) return;
        this.interactiveTutorial?.startNewGamePrompt();
      });
    } else {
      this.time.delayedCall(250, () => {
        if (!this.scene?.isActive('MiningScene')) return;
        this.interactiveTutorial?.resumeIfActive();
      });
    }

    // Bei Rückkehr zur MenuScene sauber aufräumen
    this.events.once('shutdown', () => {
      soundFx.stopAllLoops?.(true);
      this.interactiveTutorial?.destroy();
      this.baseSystem?.closeModal?.();
      this.gridSystem?.destroy?.();
      this.scale.off('resize', handleResize);
      window.removeEventListener('beforeunload', handleAutoSave);
      window.removeEventListener('pagehide', handleAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    });

    // Bisher an Supabase übermittelte Rekordtiefe laden
    this._lastSubmittedLeaderboardDepth = parseInt(localStorage.getItem('vein_last_submitted_depth') || '0', 10);
  }

  autoSaveNow() {
    if (!SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
      SaveSystem.save(this);
    }
  }

  toggleSurfaceTheme() {
    const nextTheme = this.surfaceTheme === 'night' ? 'day' : 'night';
    this.setSurfaceTheme(nextTheme);
    return nextTheme;
  }

  setSurfaceTheme(theme: string): void {
    this.surfaceTheme = theme;
    try {
      localStorage.setItem('vein_surface_theme', theme);
    } catch (_) {}
    this.createSkyAndSurface();
    if (this._balrogSprites) {
      const showBalrog = (this.currentPlanet !== 'mars');
      this._balrogSprites.forEach(s => s?.setVisible?.(showBalrog));
    }
  }

  createSkyAndSurface() {
    const spanW = 200000;
    const skyHeight = 2600;
    const isNight = this.surfaceTheme === 'night';
    const isMars = this.currentPlanet === 'mars';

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

    // 1. Himmel & Hoher Orbit (fließender Übergang von Atmosphäre zu Weltall)
    const sky = this.add.graphics().setDepth(1);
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
    const starGraphics = this.add.graphics().setDepth(1.1);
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
    const mountains = this.add.graphics().setDepth(1.2);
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
    const hills = this.add.graphics().setDepth(1.3);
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
    const celestial = this.add.graphics().setDepth(1.4);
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
        const container = this.add.container(cfg.x, cfg.y).setDepth(1.5) as CloudContainer;
        this.skyElements.push(container);
        const g = this.add.graphics();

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

      const r1 = this.add.rectangle(0, 2, spanW, 4, marsSoil).setDepth(2);
      const r2 = this.add.rectangle(0, 0, spanW, 3, marsCrust).setDepth(2.1);
      const r3 = this.add.rectangle(0, -1, spanW, 1.2, marsEdge).setDepth(2.2);
      this.skyElements.push(r1, r2, r3);

      const marsDetails = this.add.graphics().setDepth(2.3);
      this.skyElements.push(marsDetails);
      marsDetails.fillStyle(isNight ? 0x450a0a : 0xf87171, 0.85);
      for (let gx = -2000; gx <= 2000; gx += 32) {
        if (gx >= 13 * 32 && gx <= 17 * 32) continue; // Frei vor Mars-Schacht
        const r = (gx % 7 === 0) ? 2.5 : ((gx % 3 === 0) ? 1.8 : 1.2);
        marsDetails.fillCircle(gx, -1, r);
      }
    } else {
      const earthColor = isNight ? 0x1c1917 : 0x3f2e1e;
      const grassColor = isNight ? 0x064e3b : 0x16a34a;
      const grassEdgeColor = isNight ? 0x10b981 : 0x4ade80;
      const bladeColor = isNight ? 0x059669 : 0x22c55e;

      const r1 = this.add.rectangle(0, 2, spanW, 4, earthColor).setDepth(2);
      const r2 = this.add.rectangle(0, 0, spanW, 3, grassColor).setDepth(2.1);
      const r3 = this.add.rectangle(0, -1, spanW, 1.2, grassEdgeColor).setDepth(2.2);
      this.skyElements.push(r1, r2, r3);

      const grassDetails = this.add.graphics().setDepth(2.3);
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

  setupCamera() {
    const cam = this.cameras.main;

    const screenW = Math.max(this.scale.width || 0, window.innerWidth || 0, document.documentElement.clientWidth || 0);
    const screenH = Math.max(this.scale.height || 0, window.innerHeight || 0, document.documentElement.clientHeight || 0);

    // Viewport und Display-Größe der Kamera zwingend setzen (verhindert 1px-Glitch auf Mobile)
    cam.setViewport(0, 0, screenW, screenH);
    cam.setSize(screenW, screenH);

    // Endlose Kamera-Grenzen nach links, rechts und in die Tiefe
    cam.setBounds(-100000, -280, 200000, 500000);
    cam.roundPixels = false;
    cam.followOffset.set(0, 0);
    cam.stopFollow();
    if (this.player && this.player.sprite) {
      this._camX = this.player.sprite.x;
      this._camY = this.player.sprite.y;
      cam.centerOn(this._camX, this._camY);
    }

    const isPortrait = screenH > screenW;

    // Intelligente Zoom-Berechnung, eingerastet auf saubere 0.25-Schritte gegen Pixel-Verziehen
    let zoom;
    if (isPortrait) {
      zoom = screenW / 432;
    } else if (screenH <= 480) {
      zoom = screenH / 330;
    } else if (screenW < 1000) {
      zoom = screenW / 680;
    } else {
      zoom = screenW / 820;
    }

    zoom = Math.max(0.75, Math.min(2.0, Math.round(zoom * 4) / 4));
    cam.setZoom(zoom);

    if (this.player && this.player.sprite) {
      cam.centerOn(this.player.sprite.x, this.player.sprite.y);
    }

    // WorldView sofort synchron berechnen, damit Viewport-Culling und Fog-Buffer stets akkurat sind
    if ((cam as any).preRender) {
      (cam as any).preRender();
    }
  }

  update(time: number, delta: number): void {
    if (typeof document !== 'undefined' && document.hidden) {
      soundFx.stopAllLoops?.();
      return;
    }

    // Soundtrack dynamisch an Tiefe anpassen (auch während Modals, Depot oder im Schacht)
    const currentDepth = this.player ? (this.player.depthMeters || 0) : 0;
    this.updateSurfaceWeather?.(delta);
    soundFx.updateSoundtrack?.(currentDepth, {
      isMars: this.currentPlanet === 'mars',
      isNight: this.surfaceTheme === 'night',
      isRaining: this.surfaceWeather === 'rain' && (this._weatherAlpha || 0) > 0.15
    });

    if (this.inStartScreen) {
      soundFx.stopAllLoops?.();
      return;
    }

    // Spielzeit sekundengenau mitzählen (nur solange aktiv im Spiel)
    if (this.player && !this.isPaused && delta > 0 && delta < 2000) {
      this._playTimeAccum = (this._playTimeAccum || 0) + delta;
      if (this._playTimeAccum >= 1000) {
        const secs = Math.floor(this._playTimeAccum / 1000);
        this._playTimeAccum -= secs * 1000;
        if (this.player.stats) {
          this.player.stats.playTimeSeconds = (this.player.stats.playTimeSeconds || 0) + secs;
        }
      }
    }

    const isMovementBlocked = (typeof document !== 'undefined' && (
      document.body.classList.contains('modal-open') ||
      document.body.classList.contains('tutorial-open') ||
      document.body.classList.contains('discovery-modal-open')
    )) || !!this.isRescueCutsceneActive || !!this.isCutsceneActive || this.isPaused;

    // Notfall-Bergung / Game Over prüfen
    if (this.player && !this.isRescueCutsceneActive && !this.isCutsceneActive) {
      this.checkFuelStatusAndShowRescue();
    }

    let activeInputDir = null;
    if (!isMovementBlocked && !this.player?.isGameOver) {
      activeInputDir = this.inputHandler.getDirection();
      this.player.update(delta, activeInputDir);
    } else if (!this.isRescueCutsceneActive && !this.isCutsceneActive) {
      soundFx.stopAllLoops?.(true);
      // Tanken & Reparatur weiterlaufen lassen, auch wenn Bewegung blockiert oder Menüs offen sind
      if (this.player && !this.player.isGameOver) {
        this.player.checkDocking(delta);
      }
    }

    // Framerate-unabhängige, ruckelfreie Kamera-Nachführung (schluckt rAF-Jitter auf 60/90/120Hz Displays)
    if (this.cameras?.main && this.player?.sprite && !this.isRescueCutsceneActive && !this.isCutsceneActive && !this.isRestoringState) {
      const cam = this.cameras.main;
      if (cam.followOffset.x !== 0 || cam.followOffset.y !== 0) {
        cam.followOffset.set(0, 0);
      }
      const tx = this.player.sprite.x;
      const ty = this.player.sprite.y;
      if (typeof this._camX !== 'number' || typeof this._camY !== 'number' || Math.hypot(tx - this._camX, ty - this._camY) > 320) {
        this._camX = tx;
        this._camY = ty;
      } else {
        const dtCam = Math.min(0.05, Math.max(0.001, (delta || 16.67) / 1000));
        const alpha = 1 - Math.exp(-22 * dtCam);
        const dx = tx - this._camX;
        const dy = ty - this._camY;
        this._camX = Math.abs(dx) < 0.05 ? tx : this._camX + dx * alpha;
        this._camY = Math.abs(dy) < 0.05 ? ty : this._camY + dy * alpha;
      }
      cam.centerOn(this._camX, this._camY);
    }

    // Minimalistisches Schicht-Banner beim Betreten einer neuen geologischen Zone
    if (this.player && !this.isRestoringState && !this.isRescueCutsceneActive && !this.isCutsceneActive) {
      const isMars = this.currentPlanet === 'mars';
      let layerKey = isMars ? 'mars_0' : 'earth_0';
      let layerTitle = '';
      let layerSub = '';
      if (isMars) {
        if (currentDepth >= 1000) { layerKey = 'mars_4'; layerTitle = 'ARES-KERN'; layerSub = 'AB 1.000 M · SINGULARITÄTSZONE'; }
        else if (currentDepth >= 550) { layerKey = 'mars_3'; layerTitle = 'OLIVIN-MANTEL'; layerSub = 'AB 550 M · MARS-TIEFENZONE'; }
        else if (currentDepth >= 200) { layerKey = 'mars_2'; layerTitle = 'ANDESIT-KRUSTE'; layerSub = 'AB 200 M · VESTIGIAL-SCHICHT'; }
        else if (currentDepth >= 50) { layerKey = 'mars_1'; layerTitle = 'BASALT-SCHICHT'; layerSub = 'AB 50 M · VULKAN-BASALT'; }
      } else {
        if (currentDepth >= 1200) { layerKey = 'earth_4'; layerTitle = 'URGESTEIN'; layerSub = 'AB 1.200 M · ERDKERN-ZONE'; }
        else if (currentDepth >= 600) { layerKey = 'earth_3'; layerTitle = 'OBSIDIAN-ZONE'; layerSub = 'AB 600 M · VULKANGESTEIN'; }
        else if (currentDepth >= 200) { layerKey = 'earth_2'; layerTitle = 'GRANIT-SCHICHT'; layerSub = 'AB 200 M · HOCHDRUCKGESTEIN'; }
        else if (currentDepth >= 50) { layerKey = 'earth_1'; layerTitle = 'SCHIEFER-SCHICHT'; layerSub = 'AB 50 M · TIEFENGESTEIN'; }
      }
      if (this._lastGeoLayerKey === undefined) {
        this._lastGeoLayerKey = layerKey;
      } else if (this._lastGeoLayerKey !== layerKey) {
        this._lastGeoLayerKey = layerKey;
        if (layerTitle) {
          this.hud?.showLayerBanner?.(layerTitle, layerSub);
        }
      }
    }

    // Basis-System, NPC & Gebäude-Funktionen aktualisieren (Produktion läuft weiter)
    if (this.baseSystem && this.baseSystem.update) {
      this.baseSystem.update(delta);
    }

    // Automatisches Speichern alle 10 Sekunden (bevorzugt in ruhigen Momenten, um Frame-Spikes beim Fliegen/Fahren zu vermeiden)
    this.autoSaveTimer = (this.autoSaveTimer || 0) + delta;
    const isPlayerIdleForSave = !this.player || this.player.state === 'idle' || this.player.state === 'docking';
    if (this.autoSaveTimer >= 10000 && (isPlayerIdleForSave || this.autoSaveTimer >= 18000)) {
      this.autoSaveTimer = 0;
      if (!SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
        const runSave = () => {
          if (!SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
            SaveSystem.save(this);
            this.checkAndSubmitLeaderboard();
          }
        };
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(runSave, { timeout: 1500 });
        } else {
          setTimeout(runSave, 0);
        }
      }
    }

    // Sofort-Speichern beim Wiederauftauchen an die Oberfläche
    const isAtSurface = this.player && (this.player.gy <= 0 || (this.player.sprite && this.player.sprite.y <= -8));
    if (isAtSurface && this._wasDeepUnderground) {
      this._wasDeepUnderground = false;
      this.autoSaveNow();
    } else if (!isAtSurface && this.player && this.player.gy >= 2) {
      this._wasDeepUnderground = true;
    }

    // Viewport Culling & Sensor-Erz-Scanner (bei geöffnetem Vollbild-Modal pausiert, im Tutorial aktiv)
    const isFullscreenModalOpen = typeof document !== 'undefined' && document.body.classList.contains('modal-open');
    if (!isFullscreenModalOpen) {
      this.gridSystem.updateViewport(this.cameras.main, this.player);
    }

    // Sanfte Wolkendrift am Tageshimmel
    if (this.clouds && this.clouds.length) {
      const dtSec = Math.min(0.05, delta / 1000);
      for (const cloud of this.clouds) {
        cloud.x += cloud.speed * dtSec;
        if (cloud.x > 3200) {
          cloud.x = -3200;
        }
      }
    }

    // HUD & Live-Tutorial synchronisieren
    this.hud.update();
    this.interactiveTutorial?.update(delta);
  }

  updateSurfaceWeather(delta: number): void {
    if (!this.cameras?.main) return;
    const dt = Math.min(0.05, Math.max(0.001, (delta || 16) / 1000));

    // Wetter-Zustand initialisieren & periodisch sanft wechseln
    if (!this.surfaceWeather) {
      this.surfaceWeather = Math.random() < 0.4 ? 'rain' : 'clear';
      this._weatherTimer = 85 + Math.random() * 95;
      this._weatherAlpha = this.surfaceWeather === 'rain' ? 0.8 : 0;
      this._weatherDrops = [];
    }

    this._weatherTimer -= dt;
    if (this._weatherTimer <= 0) {
      this.surfaceWeather = (this.surfaceWeather === 'rain') ? 'clear' : 'rain';
      this._weatherTimer = this.surfaceWeather === 'rain'
        ? (65 + Math.random() * 65)
        : (100 + Math.random() * 110);
    }

    const cam = this.cameras.main;
    const playerGy = this.player ? (this.player.gy || 0) : 0;
    const surfaceVisible = (cam.worldView.top < 16) && (playerGy <= 4);
    const targetAlpha = (this.surfaceWeather === 'rain' && surfaceVisible) ? 1 : 0;
    this._weatherAlpha += (targetAlpha - this._weatherAlpha) * Math.min(1, dt * 1.4);

    if (!this._weatherGfx) {
      this._weatherGfx = this.add.graphics().setDepth(18);
    }
    this._weatherGfx.clear();
    if (this._weatherAlpha < 0.02) return;

    const isMars = this.currentPlanet === 'mars';
    const left = cam.worldView.left - 60;
    const right = cam.worldView.right + 60;
    const top = Math.min(-260, cam.worldView.top - 30);
    const groundY = 2; // Bodenkante (darunter kein Regen)
    const count = isMars ? 42 : 68;

    if (this._weatherDrops.length !== count) {
      this._weatherDrops = Array.from({ length: count }, () => ({
        x: left + Math.random() * (right - left),
        y: top + Math.random() * (groundY - top),
        speed: isMars ? (110 + Math.random() * 95) : (340 + Math.random() * 160),
        len: isMars ? (10 + Math.random() * 14) : (9 + Math.random() * 7),
        alpha: 0.45 + Math.random() * 0.55
      }));
    }

    const baseColor = isMars ? 0xfdba74 : 0xbae6fd;
    const baseAlpha = (isMars ? 0.22 : 0.34) * this._weatherAlpha;

    for (let i = 0; i < this._weatherDrops.length; i++) {
      const d = this._weatherDrops[i];
      if (isMars) {
        d.x += d.speed * dt;
        d.y += Math.sin(d.x * 0.02 + i) * 14 * dt;
        if (d.x > right) {
          d.x = left - 10;
          d.y = top + Math.random() * (groundY - top - 6);
        }
        if (d.y > groundY - 3) d.y = groundY - 3;
        this._weatherGfx.lineStyle(1.4, baseColor, baseAlpha * d.alpha);
        this._weatherGfx.beginPath();
        this._weatherGfx.moveTo(d.x, d.y);
        this._weatherGfx.lineTo(d.x - d.len, d.y - 1.2);
        this._weatherGfx.strokePath();
      } else {
        d.x -= d.speed * 0.16 * dt;
        d.y += d.speed * dt;
        if (d.y >= groundY) {
          // Winziger Regentropfen-Aufprall am Boden
          this._weatherGfx.fillStyle(0xe0f2fe, baseAlpha * 0.75);
          this._weatherGfx.fillRect(d.x - 1.5, groundY - 1, 3, 1);
          d.x = left + Math.random() * (right - left + 80);
          d.y = top - Math.random() * 30;
        }
        if (d.x < left - 30) d.x = right + 10;
        if (d.y > top && d.y < groundY) {
          const endY = Math.min(groundY, d.y + d.len);
          const endX = d.x - (endY - d.y) * 0.16;
          this._weatherGfx.lineStyle(1, baseColor, baseAlpha * d.alpha);
          this._weatherGfx.beginPath();
          this._weatherGfx.moveTo(d.x, d.y);
          this._weatherGfx.lineTo(endX, endY);
          this._weatherGfx.strokePath();
        }
      }
    }
  }

  /**
   * Seismik-Puls (20s Cooldown): Sendet eine runde Schallwelle vom Bohrer aus und lässt
   * wertvolle Erze, Kapseln und Geoden-Hohlräume bis +3 Kacheln über den Sensor-Radius hinaus für ~8s aufblinken.
   */
  triggerSeismicPing() {
    if (!this.player || !this.gridSystem || this.isPaused || this.isCutsceneActive || this.isRescueCutsceneActive) return false;
    const p = this.player;
    if (p.gy < 0) return false;

    const now = Date.now();
    const cooldownMs = 20000;
    if (this._seismicCooldownUntil && now < this._seismicCooldownUntil) {
      return false;
    }
    this._seismicCooldownUntil = now + cooldownMs;

    soundFx.playSeismicPing?.();
    haptics.tap();
    if (p.stats) {
      p.stats.sonarPings = (p.stats.sonarPings || 0) + 1;
    }

    const cx = p.sprite ? p.sprite.x : p.x;
    const cy = p.sprite ? p.sprite.y : p.y;
    const baseSensor = p.sensorRadius || 1.8;
    const scanTiles = baseSensor + 3.2;
    const maxRadiusPx = scanTiles * TILE_SIZE;

    // 1. Sich ausbreitende Seismik-Schallwelle (über Fog-of-War auf Depth 30)
    const waveDuration = 680;
    const wave = this.add.circle(cx, cy, 12, 0x38bdf8, 0.06)
      .setStrokeStyle(2.2, 0x38bdf8, 0.85)
      .setDepth(30);
    this.tweens.add({
      targets: wave,
      scale: maxRadiusPx / 12,
      alpha: 0,
      duration: waveDuration,
      ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy()
    });

    // 2. Kacheln im erweiterten Ring scannen & Sonar-Pings für ~8s anzeigen
    const rInt = Math.ceil(scanTiles);
    const pGx = Math.round((cx - TILE_SIZE / 2) / TILE_SIZE);
    const pGy = Math.round((cy - TILE_SIZE / 2) / TILE_SIZE);
    const minVisibleDist = Math.max(1.2, baseSensor * 0.85);
    const spawned: Array<{
      tile: any;
      tgy: number;
      tx: number;
      ty: number;
      bgTexKey: string | null;
      oreTexKey: string | null;
      flipX: boolean;
      delay: number;
      isShaftPing: boolean;
    }> = [];

    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dx = -rInt; dx <= rInt; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist < minVisibleDist || dist > scanTiles) continue;
        const tgx = pGx + dx;
        const tgy = pGy + dy;
        if (tgy <= 0) continue;

        const tile = this.gridSystem.getTile(tgx, tgy);
        if (!tile || tile.explored) continue;

        let bgTexKey = null;
        let oreTexKey = null;

        if (tile.type === TILE_TYPES.CACHE) {
          bgTexKey = getFossilVariantForDepth(tgy).sprite;
        } else if (tile.type === TILE_TYPES.MARS_WATER_SAMPLE) {
          bgTexKey = 'tile_mars_water_sample';
        } else if (tile.type === TILE_TYPES.EMPTY && tgy >= 40) {
          // Versteckter Geoden-Hohlraum: echte Schacht-Hintergrundwand kurz sichtbar machen
          bgTexKey = this.gridSystem.getShaftTexture ? this.gridSystem.getShaftTexture(tgy) : 'tile_shaft_stone';
        } else if (tile.ore && oreDataMap[tile.ore]) {
          // Exakt dieselbe Hintergrund-Textur wie GridSystem.updateViewport (inkl. tile_dirt_ore!)
          const expectedBg = (tile.type === TILE_TYPES.DIRT) ? 'tile_dirt_ore' : tile.type;
          bgTexKey = (expectedBg && this.textures.exists(expectedBg)) ? expectedBg : 'tile_stone';
          const candidateKey = oreDataMap[tile.ore].sprite || `ore_${tile.ore}`;
          if (this.textures.exists(candidateKey)) {
            oreTexKey = candidateKey;
          }
        }

        if ((bgTexKey || oreTexKey) && spawned.length < 32) {
          const tx = tgx * TILE_SIZE + TILE_SIZE / 2;
          const ty = tgy * TILE_SIZE + TILE_SIZE / 2;
          // Exakt synchron zur Cubic.easeOut-Schallwelle (ohne nachzuhinken)
          const radialFrac = Math.min(0.92, Math.max(0, (dist * TILE_SIZE - 12) / Math.max(1, maxRadiusPx - 12)));
          const delay = Math.round((1 - Math.cbrt(1 - radialFrac)) * waveDuration * 0.82);
          const flipX = ((tgx * 7 + tgy * 13) % 2 === 0);
          const isShaftPing = tile.type === TILE_TYPES.EMPTY;
          spawned.push({ tile, tgy, tx, ty, bgTexKey, oreTexKey, flipX, delay, isShaftPing });
        }
      }
    }

    spawned.forEach(({ tile, tgy, tx, ty, bgTexKey, oreTexKey, flipX, delay, isShaftPing }) => {
      this.time.delayedCall(delay, () => {
        if (!this.scene?.isActive?.() || !tile || tile.explored) return;
        if (!isShaftPing && tile.type === TILE_TYPES.EMPTY) return;

        const baseTargets: Phaser.GameObjects.Image[] = [];
        let bg: Phaser.GameObjects.Image | null = null;
        let oreImg: Phaser.GameObjects.Image | null = null;

        // Exakt die echte Gesteins- & Erz-Kachel über dem Fog-of-War aufblenden (inkl. Worklight-Glocke!)
        if (bgTexKey && this.textures.exists(bgTexKey)) {
          bg = this.add.image(tx, ty, bgTexKey)
            .setDepth(30)
            .setAlpha(0);
          baseTargets.push(bg);
        }
        if (oreTexKey && this.textures.exists(oreTexKey)) {
          oreImg = this.add.image(tx, ty, oreTexKey)
            .setDepth(31)
            .setFlipX(flipX)
            .setAlpha(0);
          baseTargets.push(oreImg);
        }

        if (baseTargets.length === 0) return;

        // Exakter Nachbau der additiven Arbeitslicht-Glocke (worklight_dome auf Depth 5.5),
        // da Sonar-Kacheln über dem Fog-of-War (Depth 6) liegen und sonst ohne Glockenlicht dunkler/kühler wirken
        const lightOverlay = this.add.rectangle(tx, ty, TILE_SIZE, TILE_SIZE, 0xfff8e2, 1)
          .setDepth(31.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0);

        const rawDepthTint = (tile.type === TILE_TYPES.LAVA) ? 0xffffff : getDepthTint(tgy);
        const rawOreTint = getOreDepthTint(tgy);

        let cleanedUp = false;
        let activeTween: Phaser.Tweens.Tween | null = null;
        const cleanup = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          if (activeTween) {
            try { activeTween.stop(); } catch (_) {}
            activeTween = null;
          }
          baseTargets.forEach(obj => { if (obj && obj.scene) obj.destroy(); });
          if (lightOverlay && lightOverlay.scene) lightOverlay.destroy();
        };

        const syncSonarAppearance = (sonarAlpha: number) => {
          if (cleanedUp) return;
          // Falls Kachel inzwischen normal aufgedeckt oder abgebaut wurde: Overlay sofort entfernen
          if (!this.scene?.isActive?.() || tile.explored || (!isShaftPing && tile.type === TILE_TYPES.EMPTY)) {
            cleanup();
            return;
          }

          const liveX = p.sprite ? p.sprite.x : p.x;
          const liveY = p.sprite ? p.sprite.y : p.y;
          const tileLight = this.gridSystem.getTileIllumination
            ? this.gridSystem.getTileIllumination(tx, ty, liveX, liveY, p)
            : 0;
          const finalTileTint = (tile.type === TILE_TYPES.LAVA)
            ? 0xffffff
            : (this.gridSystem.calculateLitTint ? this.gridSystem.calculateLitTint(rawDepthTint, tileLight) : rawDepthTint);
          const finalOreTint = this.gridSystem.calculateLitTint
            ? this.gridSystem.calculateLitTint(rawOreTint, tileLight)
            : rawOreTint;

          if (bg) {
            bg.setTint(finalTileTint);
            bg.setAlpha(sonarAlpha);
          }
          if (oreImg) {
            oreImg.setTint(finalOreTint);
            oreImg.setAlpha(sonarAlpha);
          }

          const workLightOn = p.workLightSprite && p.workLightSprite.visible;
          let domeAlpha = 0;
          if (workLightOn) {
            const intensity = Math.max(0.1, Math.min(1.0, p.lightIntensity ?? 0.85));
            const domeScale = p.workLightSprite.scaleX || (0.95 + 0.38 * intensity);
            const domeRadius = 220 * domeScale;
            const d = Math.hypot(tx - liveX, ty - liveY);
            if (d < domeRadius) {
              const norm = d / domeRadius;
              const bell = Math.pow(Math.cos(norm * Math.PI * 0.5), 1.25);
              const core = Math.pow(Math.cos(norm * Math.PI * 0.5), 2.8);
              const profile = 0.65 * bell + 0.35 * core;
              domeAlpha = 0.28 * profile * Math.min(1.0, intensity);

              const baseR = 255;
              const baseG = Math.round(248 + 7 * profile);
              const baseB = Math.round(226 + 29 * profile);
              const lt = p.workLightSprite.isTinted ? (p.workLightSprite.tintTopLeft & 0xffffff) : 0xffffff;
              const r = Math.round((baseR * ((lt >> 16) & 0xff)) / 255);
              const g = Math.round((baseG * ((lt >> 8) & 0xff)) / 255);
              const b = Math.round((baseB * (lt & 0xff)) / 255);
              lightOverlay.setFillStyle((r << 16) | (g << 8) | b, 1);
            }
          }
          lightOverlay.setAlpha(domeAlpha * sonarAlpha);
        };

        const animState = { a: 0, hold: 0 };
        syncSonarAppearance(0);

        activeTween = this.tweens.add({
          targets: animState,
          a: 1,
          duration: 100,
          ease: 'Cubic.easeOut',
          onUpdate: () => syncSonarAppearance(animState.a),
          onComplete: () => {
            if (cleanedUp) return;
            activeTween = this.tweens.add({
              targets: animState,
              hold: 1,
              duration: 6500,
              onUpdate: () => syncSonarAppearance(1),
              onComplete: () => {
                if (cleanedUp) return;
                activeTween = this.tweens.add({
                  targets: animState,
                  a: 0,
                  duration: 1200,
                  ease: 'Sine.easeIn',
                  onUpdate: () => syncSonarAppearance(animState.a),
                  onComplete: cleanup
                });
              }
            });
          }
        });
      });
    });

    this.hud?.update?.(true);
    return true;
  }

  useDynamite() {
    if (!this.player) return false;
    if (!this.player.gadgets) this.player.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if ((this.player.gadgets.dynamite || 0) <= 0) {
      this.hud?.showToast('Kein Dynamit im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }

    const currentY = this.player.sprite ? this.player.sprite.y : (this.player.gy * TILE_SIZE + TILE_SIZE / 2);
    if (currentY <= -8 || this.player.gy < 0) {
      this.hud?.showToast('Dynamit kann nur unter Tage platziert werden!', 'warning');
      soundFx.playError();
      return false;
    }

    // Exakte ganzzahlige Gitterkoordinaten (verhindert Fehltreffer bei Float-Werten im Flug)
    const pX = this.player.sprite ? this.player.sprite.x : this.player.x;
    const pY = this.player.sprite ? this.player.sprite.y : this.player.y;
    const gx = Math.round((pX - TILE_SIZE / 2) / TILE_SIZE);
    const gy = Math.max(1, Math.round((pY - TILE_SIZE / 2) / TILE_SIZE));

    if (!this.placedTnt) this.placedTnt = [];

    // Prüfen, ob an dieser Position bereits eine Ladung scharf liegt
    const alreadyPlaced = this.placedTnt.some(b => b.gx === gx && b.gy === gy);
    if (alreadyPlaced) {
      this.hud?.showToast('An dieser Stelle liegt bereits eine Sprengladung!', 'info');
      soundFx.playError();
      return false;
    }

    this.player.gadgets.dynamite--;

    const bombX = gx * TILE_SIZE + TILE_SIZE / 2;
    const bombY = gy * TILE_SIZE + TILE_SIZE / 2;

    // Dynamit-Sprite scharf im Schacht platzieren
    const bombSprite = this.add.image(bombX, bombY, 'item_dynamite')
      .setDepth(15)
      .setScale(0.95);

    // Scharfschaltungs-LED (rotes Pulsieren signalisiert Fernzündungs-Bereitschaft)
    const ledIndicator = this.add.circle(bombX, bombY - 10, 3.5, 0xef4444, 0.95)
      .setDepth(16);

    const tween = this.tweens.add({
      targets: [bombSprite, ledIndicator],
      scaleX: 1.12,
      scaleY: 1.12,
      alpha: 0.85,
      yoyo: true,
      repeat: -1,
      duration: 500,
      ease: 'Sine.easeInOut'
    });

    const blastSize = this.player.getTntBlastSize ? this.player.getTntBlastSize() : 3;

    const tntEntry = {
      gx,
      gy,
      bombX,
      bombY,
      sprite: bombSprite,
      led: ledIndicator,
      tween,
      blastSize
    };

    this.placedTnt.push(tntEntry);

    soundFx.playClick();
    this.hud?.showToast(`💣 TNT platziert (${this.placedTnt.length}x scharf - Zünden per Aktions-Button)`, 'info');
    this.events.emit('player_updated');
    this.hud?.update();
    return true;
  }

  detonateAllTnt() {
    if (!this.placedTnt || this.placedTnt.length === 0) {
      this.hud?.showToast('Keine scharfen TNT-Ladungen platziert!', 'info');
      soundFx.playError();
      return false;
    }

    const bombsToExplode = [...this.placedTnt];
    this.placedTnt = [];

    // Sofort HUD aktualisieren
    this.events.emit('player_updated');
    this.hud?.update();

    // Detonations-Kaskade (schnelle Kaskade von 75ms zwischen Ladungen für kinoreife Action)
    bombsToExplode.forEach((bomb, index) => {
      this.time.delayedCall(index * 75, () => {
        try {
          if (bomb.tween) bomb.tween.stop();
          if (bomb.led) bomb.led.destroy();
          if (bomb.sprite) bomb.sprite.destroy();
          this.explodeDynamite(bomb.gx, bomb.gy, bomb.blastSize);
        } catch (err) {
          console.error('Fehler bei Detonation:', err);
        }
      });
    });

    return true;
  }

  explodeDynamite(centerGx: number, centerGy: number, blastSize = 3): void {
    try {
      centerGx = Math.round(centerGx);
      centerGy = Math.round(centerGy);
      const bombX = centerGx * TILE_SIZE + TILE_SIZE / 2;
      const bombY = centerGy * TILE_SIZE + TILE_SIZE / 2;

      // Immer ungerade Kachel-Dimension sicherstellen (3x3, 5x5, 7x7, ...)
      let size = Math.max(3, Math.round(blastSize));
      if (size % 2 === 0) size += 1;
      const radius = Math.floor(size / 2);

      // Sound & Erschütterung (skaliert dynamisch mit Sprengkraft)
      soundFx.playExplosion();
      haptics.explosion();
      if (this.player?.stats) {
        this.player.stats.tntDetonated = (this.player.stats.tntDetonated || 0) + 1;
      }
      const shakeIntensity = 0.024 + (size - 3) * 0.003;
      this.cameras.main.shake(380 + (size - 3) * 30, Math.min(0.05, shakeIntensity));

      // Explosions-Flash (visuell skaliert mit Feldgröße)
      const flashRadius = size * 18;
      const blast = this.add.circle(bombX, bombY, flashRadius, 0xfef08a, 0.95).setDepth(20);
      this.tweens.add({
        targets: blast,
        scale: 1.6,
        alpha: 0,
        duration: 320,
        onComplete: () => blast.destroy()
      });

      // Sekundär-Flammenwelle
      const blastFire = this.add.circle(bombX, bombY, flashRadius * 0.7, 0xf97316, 0.85).setDepth(21);
      this.tweens.add({
        targets: blastFire,
        scale: 1.8,
        alpha: 0,
        duration: 260,
        onComplete: () => blastFire.destroy()
      });

      let oresCollected = 0;
      let oresLost = 0;

      const tntTier = Math.max(1, Math.min(5, this.player?.researchedTnt || 1));
      const blastDmg = Math.round(220 * Math.pow(1.65, tntTier - 1));

      // Kacheln im symmetrischen Radius um die Bombe (3x3 bis 11x11) sprengen
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const tgx = centerGx + dx;
          const tgy = centerGy + dy;

          // Oberfläche gy <= 0 Fundamente nicht sprengen
          if (tgy <= 0) continue;

          const tile = this.gridSystem.getTile(tgx, tgy);
          if (tile && tile.type !== 'empty' && !tile.indestructible) {
            const oreKey = tile.ore || null;
            const res = this.gridSystem.damageTile(tgx, tgy, blastDmg);
            if (res && res.destroyed) {
              if (this.player.stats) {
                this.player.stats.totalTilesMined = (this.player.stats.totalTilesMined || 0) + 1;
              }
              if (oreKey) {
                if (!this.player.isCargoFull) {
                  if (this.player.discoverOre) {
                    this.player.discoverOre(oreKey);
                  }
                  if (this.player.stats) {
                    if (!this.player.stats.totalOresMined) this.player.stats.totalOresMined = {};
                    this.player.stats.totalOresMined[oreKey] = (this.player.stats.totalOresMined[oreKey] || 0) + 1;
                  }
                  this.player.collectOre(oreKey);
                  oresCollected++;
                } else {
                  oresLost++;
                }
              }
            }
          }
        }
      }

      if (oresLost > 0) {
        this.hud?.showToast(`Laderaum voll – ${oresLost}× Erz durch Sprengung verloren`, 'warning');
      }

      // Sofortige visuelle Aktualisierung der Kacheln und des Nebels
      this.gridSystem.fogDirty = true;
      this.gridSystem.lastCamX = null;
      this.gridSystem.updateViewport(this.cameras.main, this.player);

      // Spieler-Schaden wenn noch im Explosionsradius
      const curPx = this.player.sprite ? this.player.sprite.x : this.player.x;
      const curPy = this.player.sprite ? this.player.sprite.y : this.player.y;
      const curGx = Math.round((curPx - TILE_SIZE / 2) / TILE_SIZE);
      const curGy = Math.round((curPy - TILE_SIZE / 2) / TILE_SIZE);

      if (Math.abs(curGx - centerGx) <= radius && Math.abs(curGy - centerGy) <= radius) {
        this.player.takeDamage(20 + radius * 5);
      }
      this.events.emit('player_updated');

      // Geröll über dem Krater prüfen
      for (let dx = -radius; dx <= radius; dx++) {
        this.gridSystem.checkBoulderFall(centerGx + dx, centerGy - radius - 1);
      }
    } catch (err) {
      console.error('Dynamite explosion error:', err);
    }
  }

  /**
   * Sendet den aktuellen Tiefenrekord alle 30 Sekunden an Supabase,
   * jedoch AUSSCHLIESSLICH dann, wenn ein neuer Tiefenrekord aufgestellt wurde.
   */
  checkAndSubmitLeaderboard() {
    if (!this.player || this.inStartScreen || this.player.isDevCheatSave) return;
    const currentMax = Math.max(0, Math.round(this.player.highestDepthReached || 0));
    const lastSubmitted = this._lastSubmittedLeaderboardDepth || 0;

    if (currentMax > 0 && currentMax > lastSubmitted) {
      this._lastSubmittedLeaderboardDepth = currentMax;
      try {
        localStorage.setItem('vein_last_submitted_depth', String(currentMax));
      } catch (_) {}

      const name = this.player.name || localStorage.getItem('vein_player_name') || 'Fahrer';
      const level = this.player.level || 1;

      LeaderboardService.submitScore(name, currentMax, level).then((ok) => {
        if (ok) {
          console.log(`[Leaderboard] Neuer Tiefenrekord an Supabase übermittelt: ${name} – ${currentMax}m (Lv.${level})`);
        }
      }).catch((err) => {
        console.warn('[Leaderboard] Fehler beim Senden an Supabase:', err);
      });
    }
  }

  /**
   * Prüft ob der Treibstoff unter Tage leer ist oder Game Over vorliegt,
   * und öffnet das Rettungs-/Game-Over-Modal.
   */
  checkFuelStatusAndShowRescue() {
    if (!this.player || this.inStartScreen || this.isRescueCutsceneActive) return;
    const isFuelEmpty = (this.player.fuel <= 0.05);
    const isActivelyRefueling = this.player.fuelArmState && this.player.fuelArmState.isDockedOnVehicle;
    const atSurface = this.player.gy <= -1 || (this.player.sprite && this.player.sprite.y <= -16);

    // Rettungsmodal öffnet bei Game Over oder bei leerem Tank unter Tage (an der Oberfläche ist Verbrauch aus)
    if (this.player.isGameOver || (isFuelEmpty && !isActivelyRefueling && !atSurface)) {
      if (this.rescueModal && !this.rescueModal.isOpen) {
        this.rescueModal.open();
      }
    }
  }

  /**
   * Realistische Rettungsfahrzeug-Sequenz:
   * 1. Berechnet mittels Breitensuche (BFS) den exakten, befahrbaren Tunnel-Pfad vom Schacht
   *    (Oberfläche / Stollen) bis zum havarierten Driller durch alle freigelegten Kacheln.
   * 2. Das Rettungsfahrzeug fährt/fliegt diesen gegrabenen Tunneln entlang (mit Ketten- oder Jetpack-Sound,
   *    automatischer Blickrichtungs- und Track-Animation).
   * 3. Dockt mit Schleppkabel am Driller an.
   * 4. Zieht den Driller auf demselben Tunnelpfad wieder zurück nach oben an die Oberfläche.
   * 5. Übergibt den Driller sanft an das Hangar-Dock und fährt mit Ketten nach links weg.
   */
  playRescueCutscene(message = 'Bergung erfolgreich') {
    if (this.isRescueCutsceneActive) return;
    this.isRescueCutsceneActive = true;

    const p = this.player;
    if (!p || !p.sprite) {
      p?.teleportToSurface(message);
      this.isRescueCutsceneActive = false;
      return;
    }

    let crawlerTimer: Phaser.Time.TimerEvent | null = null;
    let thrusterParticles: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
    let rescueSprite: Phaser.GameObjects.Sprite | null = null;
    let activeMoveStep: ((time: number, delta: number) => void) | null = null;
    let safetyWatchdog: Phaser.Time.TimerEvent | null = null;
    let beaconGlow: Phaser.GameObjects.Image | null = null;
    let beaconCore: Phaser.GameObjects.Image | null = null;
    let beaconUpdate: (() => void) | null = null;

    const cleanupBeacon = () => {
      if (beaconUpdate) {
        this.events.off('postupdate', beaconUpdate);
        beaconUpdate = null;
      }
      if (beaconGlow) {
        try { beaconGlow.destroy(); } catch (_) {}
        beaconGlow = null;
      }
      if (beaconCore) {
        try { beaconCore.destroy(); } catch (_) {}
        beaconCore = null;
      }
    };

    const stopActivePathMovement = () => {
      if (activeMoveStep) {
        this.events.off('update', activeMoveStep);
        activeMoveStep = null;
      }
    };

    try {
      // 1. Spieler-Bewegung und Steuerung sofort sperren & bisherige Sounds anhalten
      p.state = 'IDLE';
      this.tweens.killTweensOf(p.sprite);
      soundFx.stopAllLoops?.();
      soundFx.stopJetpack?.();
      soundFx.stopDrilling?.();
      soundFx.stopDrive?.();
      if (p.leftThrustParticles) p.leftThrustParticles.stop();
      if (p.rightThrustParticles) p.rightThrustParticles.stop();
      if (p.leftHoverParticles) p.leftHoverParticles.stop();
      if (p.rightHoverParticles) p.rightHoverParticles.stop();
      if (p.drillParticles) p.drillParticles.stop();

      // Exakte Kachelkoordinaten des Spielers
      const playerGx = Math.floor(p.sprite.x / TILE_SIZE);
      const playerGy = Math.floor(p.sprite.y / TILE_SIZE);
      const isUnderground = (playerGy > 0) || (playerGy === 0 && p.sprite.y > -8);

      const shaftGx = 20;
      const startSurfaceGx = Math.max(shaftGx + 5, Math.min(32, playerGx + 6));
      const surfaceGy = -1;
      const surfaceY = -16;
      const startX = startSurfaceGx * TILE_SIZE + TILE_SIZE / 2;
      const startY = surfaceY;

      // Sicherheits-Watchdog: Skaliert mit der Tiefe (45s bis 120s), falls etwas unerwartetes passiert
      const watchdogTime = Math.max(45000, Math.min(120000, playerGy * 60));
      safetyWatchdog = this.time.delayedCall(watchdogTime, () => {
        if (this.isRescueCutsceneActive) {
          console.warn('[RescueCutscene] Watchdog ausgelöst - Fallback Bergung');
          stopActivePathMovement();
          try {
            cleanupBeacon();
            if (crawlerTimer) crawlerTimer.remove();
            if (thrusterParticles) thrusterParticles.destroy();
            if (rescueSprite) rescueSprite.destroy();
          } catch (_) {}
          this.tweens.killTweensOf(p.sprite);
          this.isRescueCutsceneActive = false;
          p.teleportToSurface(message);
        }
      });

      // BFS-Wegfindung STRIKT durch nicht-solide Kacheln (gegrabene Tunnel & Schächte)
      const findTunnelPath = (fromGx: number, fromGy: number, toGx: number, toGy: number): RescueWaypoint[] => {
        if (toGy <= 0 && !isUnderground) {
          return [{ gx: toGx, gy: toGy, x: toGx * TILE_SIZE + TILE_SIZE / 2, y: toGy < 0 ? -16 : toGy * TILE_SIZE + TILE_SIZE / 2 }];
        }

        const queue: [number, number][] = [[fromGx, fromGy]];
        let qHead = 0;
        const visited = new Set<string>();
        const parent = new Map<string, [number, number]>();
        const startKey = `${fromGx},${fromGy}`;
        visited.add(startKey);

        const isWalkable = (gx: number, gy: number): boolean => {
          if (gx < 5 || gx > 45) return false;
          if (gy < -1 || gy > toGy + 10) return false;
          if (gy === -1) return true; // Über der Oberfläche
          if (gy === 0 && (gx === 19 || gx === 20)) return true; // Schachteinstieg
          if (this.gridSystem) {
            return !this.gridSystem.isSolid(gx, gy);
          }
          return true;
        };

        let reached = false;
        const dirs = [
          { dx: 0, dy: 1 },  // runter
          { dx: 1, dy: 0 },  // rechts
          { dx: -1, dy: 0 }, // links
          { dx: 0, dy: -1 }  // hoch
        ];

        let iterations = 0;
        while (qHead < queue.length && iterations < 45000) {
          iterations++;
          const [curGx, curGy] = queue[qHead++];
          if (curGx === toGx && curGy === toGy) {
            reached = true;
            break;
          }

          for (const d of dirs) {
            const nGx = curGx + d.dx;
            const nGy = curGy + d.dy;
            const nKey = `${nGx},${nGy}`;
            if (!visited.has(nKey) && isWalkable(nGx, nGy)) {
              visited.add(nKey);
              parent.set(nKey, [curGx, curGy]);
              queue.push([nGx, nGy]);
            }
          }
        }

        const path: RescueWaypoint[] = [];
        if (reached) {
          let curr: [number, number] | undefined = [toGx, toGy];
          while (curr) {
            const [cgx, cgy] = curr;
            path.unshift({
              gx: cgx,
              gy: cgy,
              x: cgx * TILE_SIZE + TILE_SIZE / 2,
              y: cgy < 0 ? -16 : cgy * TILE_SIZE + TILE_SIZE / 2
            });
            const pKey = `${cgx},${cgy}`;
            curr = parent.get(pKey);
          }
        } else {
          // Fallback: Entlang des Schachts (gx 20) hinab und dann waagerecht
          for (let gy = fromGy; gy <= toGy; gy++) {
            path.push({
              gx: fromGx,
              gy,
              x: fromGx * TILE_SIZE + TILE_SIZE / 2,
              y: gy < 0 ? -16 : gy * TILE_SIZE + TILE_SIZE / 2
            });
          }
          const stepX = toGx >= fromGx ? 1 : -1;
          for (let gx = fromGx + stepX; stepX > 0 ? gx <= toGx : gx >= toGx; gx += stepX) {
            path.push({
              gx,
              gy: toGy,
              x: gx * TILE_SIZE + TILE_SIZE / 2,
              y: toGy * TILE_SIZE + TILE_SIZE / 2
            });
          }
        }
        return path;
      };

      // Tunnelpfad von der Schachtmündung (gx: 20, gy: -1) bis zum havarierten Driller
      const tunnelPath = findTunnelPath(shaftGx, surfaceGy, playerGx, playerGy);

      // Gesamter Anfahrtspfad
      const descentPath: RescueWaypoint[] = [];
      if (isUnderground) {
        descentPath.push({
          gx: startSurfaceGx,
          gy: surfaceGy,
          x: startX,
          y: surfaceY
        });
        descentPath.push({
          gx: shaftGx,
          gy: surfaceGy,
          x: shaftGx * TILE_SIZE + TILE_SIZE / 2,
          y: surfaceY
        });
        for (const wp of tunnelPath) {
          if (wp.gx === shaftGx && wp.gy === surfaceGy) continue;
          descentPath.push(wp);
        }
      } else {
        descentPath.push({
          gx: startSurfaceGx,
          gy: surfaceGy,
          x: startX,
          y: surfaceY
        });
        if (p.sprite.y < surfaceY - 10) {
          descentPath.push({
            gx: playerGx,
            gy: surfaceGy,
            x: p.sprite.x,
            y: surfaceY
          });
          descentPath.push({
            gx: playerGx,
            gy: playerGy,
            x: p.sprite.x,
            y: p.sprite.y
          });
        } else {
          descentPath.push({
            gx: playerGx,
            gy: surfaceGy,
            x: p.sprite.x,
            y: surfaceY
          });
        }
      }

      // Rotes Rettungsfahrzeug Sprite erzeugen
      rescueSprite = this.add.sprite(startX, startY, 'rescue_crawler_left')
        .setDepth(14)
        .setOrigin(0.5, 0.5);

      // Weiches, auf- und abschwellendes Blaulicht (wie das Arbeitslicht des Bohrers, nur kompakter & blau)
      beaconGlow = this.add.image(startX, startY - 11.5, 'worklight_dome')
        .setDepth(15)
        .setOrigin(0.5, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x2563eb)
        .setScale(0.24)
        .setAlpha(0.15);

      beaconCore = this.add.image(startX, startY - 11.5, 'worklight_dome')
        .setDepth(15.1)
        .setOrigin(0.5, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0x60a5fa)
        .setScale(0.08)
        .setAlpha(0.25);

      const beaconStart = this.time.now;
      beaconUpdate = () => {
        if (!beaconGlow || !rescueSprite || !rescueSprite.active) {
          cleanupBeacon();
          return;
        }
        const elapsed = (this.time.now - beaconStart) / 1000;
        const bx = rescueSprite.x;
        const by = rescueSprite.y - 11.5;

        // Weiches, kontinuierliches Auf- und Abschwellen (Sinus-Puls ~1,3 Hz)
        const pulse = 0.5 - 0.5 * Math.cos(elapsed * 8.2);
        const smooth = Math.pow(pulse, 1.35);

        beaconGlow.setPosition(bx, by);
        beaconGlow.setScale(0.19 + smooth * 0.13);
        beaconGlow.setAlpha(0.14 + smooth * 0.62);

        if (beaconCore) {
          beaconCore.setPosition(bx, by);
          beaconCore.setScale(0.055 + smooth * 0.045);
          beaconCore.setAlpha(0.22 + smooth * 0.68);
        }
      };
      this.events.on('postupdate', beaconUpdate);

      // Blaue Flugdüsen-Partikel für das Rettungsfahrzeug
      thrusterParticles = this.add.particles(0, 0, 'particle_thrust', {
        speedY: { min: 80, max: 150 },
        speedX: { min: -10, max: 10 },
        scale: { start: 1.15, end: 0.1 },
        alpha: { start: 0.95, end: 0 },
        lifespan: 190,
        frequency: 20,
        emitting: false
      }).setDepth(13);

      const updateThrusterPos = () => {
        if (!rescueSprite || !rescueSprite.active || !thrusterParticles) return;
        thrusterParticles.setPosition(rescueSprite.x, rescueSprite.y + 13);
      };

      // Kamera direkt und ruckelfrei auf das startende Bergungsfahrzeug ausrichten
      const cam = this.cameras.main;
      cam.stopFollow();
      cam.centerOn(startX, startY);
      if (this.gridSystem) {
        this.gridSystem.updateViewport(cam, p);
      }
      cam.startFollow(rescueSprite, false, 1, 1);

      // Ketten-Lauf-Animation
      let crawlerFacing = 'left';
      let trackStep = 0;
      crawlerTimer = this.time.addEvent({
        delay: 80,
        loop: true,
        callback: () => {
          if (!rescueSprite || !rescueSprite.active) return;
          trackStep = (trackStep + 1) % 4;
          rescueSprite.setTexture(`rescue_crawler_${crawlerFacing}_track_${trackStep}`);
        }
      });

      // Sound-Management während der Bewegung
      let currentSoundState: string | null = null;
      const setSoundMode = (mode: string | null) => {
        if (currentSoundState === mode) return;
        currentSoundState = mode;
        if (mode === 'fly') {
          soundFx.stopDrive?.();
          soundFx.startJetpack?.();
          thrusterParticles?.start();
        } else if (mode === 'drive') {
          soundFx.stopJetpack?.();
          soundFx.startDrive?.();
          thrusterParticles?.stop();
        } else {
          soundFx.stopJetpack?.();
          soundFx.stopDrive?.();
          thrusterParticles?.stop();
        }
      };

      // Pfad glätten: Alle kollinearen Zwischenpunkte auf geraden Strecken entfernen
      const simplifyPath = (points: RescueWaypoint[]): RescueWaypoint[] => {
        if (!points || points.length <= 2) return points ? [...points] : [];
        const result = [points[0]];
        for (let i = 1; i < points.length - 1; i++) {
          const prev = result[result.length - 1];
          const curr = points[i];
          const next = points[i + 1];
          if (!prev || !curr || !next) continue;
          const dx1 = Math.sign(Math.round(curr.x - prev.x));
          const dy1 = Math.sign(Math.round(curr.y - prev.y));
          const dx2 = Math.sign(Math.round(next.x - curr.x));
          const dy2 = Math.sign(Math.round(next.y - curr.y));
          if (dx1 !== dx2 || dy1 !== dy2) {
            result.push(curr);
          }
        }
        result.push(points[points.length - 1]);
        return result;
      };

      // Helfer für butterweiche, kontinuierliche Pfad-Bewegung pro Frame mit 3s-Beschleunigung & Bremsung
      const followPathSmoothly = (
        spriteToMove: Phaser.GameObjects.Sprite,
        rawWaypoints: RescueWaypoint[],
        onDirectionChange: ((dx: number, dy: number) => void) | null,
        onStep: ((x: number, y: number) => void) | null,
        onFinished: (() => void) | null
      ) => {
        const waypoints = simplifyPath(rawWaypoints);
        let wpIndex = 0;

        const updateDirectionForSegment = (fromX: number, fromY: number, toX: number, toY: number) => {
          const dx = toX - fromX;
          const dy = toY - fromY;
          if (onDirectionChange) {
            onDirectionChange(dx, dy);
          }
        };

        if (waypoints.length > 0) {
          updateDirectionForSegment(spriteToMove.x, spriteToMove.y, waypoints[0].x, waypoints[0].y);
        }

        // Geschwindigkeits- und Beschleunigungsparameter (analog zur 3s-Logik des Bohrers):
        const SURFACE_SPEED = 250;          // Ruhige, kontrollierte Fahrt an der Erdoberfläche
        const UNDERGROUND_BASE_SPEED = 280; // Basis-Geschwindigkeit unter Tage
        let continuousUndergroundTime = 0;
        let undergroundBoostMult = 1.0;
        let peakBoostMult = 1.0;

        const moveStep = (time: number, delta: number) => {
          if (!spriteToMove || !spriteToMove.active) {
            stopActivePathMovement();
            return;
          }

          const dtSec = Math.min(0.05, delta / 1000);
          const isAtSurface = (spriteToMove.y <= 0);

          // 1. Geschwindigkeitsberechnung mit 3-Sekunden-Boost-Stufen
          let currentSpeed = SURFACE_SPEED;

          if (isAtSurface) {
            // An der Erdoberfläche: kein Überschall, ruhige Fahrt mit Ketten
            continuousUndergroundTime = 0;
            undergroundBoostMult = 1.0;
            currentSpeed = SURFACE_SPEED;
          } else {
            // Unter Tage: alle 3 Sekunden kontinuierlicher Fahrt erhöht sich die Stufe (1.0 -> 1.9 -> 3.61 -> 6.86 -> max 8.0)
            continuousUndergroundTime += dtSec;
            const boostStage = Math.floor(continuousUndergroundTime / 3.0);
            const targetBoost = Math.min(8.0, Math.pow(1.9, boostStage));
            undergroundBoostMult += (targetBoost - undergroundBoostMult) * Math.min(1, dtSec * 2.5);
            peakBoostMult = Math.max(peakBoostMult, undergroundBoostMult);
            currentSpeed = UNDERGROUND_BASE_SPEED * undergroundBoostMult;
          }

          // 2. Vorausschau & Bremsen:
          // A) Verbleibende Gesamtdistanz zum Ziel auf dem aktuellen Pfad berechnen
          let remainingDistToGoal = 0;
          if (wpIndex < waypoints.length) {
            remainingDistToGoal += Phaser.Math.Distance.Between(
              spriteToMove.x, spriteToMove.y,
              waypoints[wpIndex].x, waypoints[wpIndex].y
            );
            for (let i = wpIndex; i < waypoints.length - 1; i++) {
              remainingDistToGoal += Phaser.Math.Distance.Between(
                waypoints[i].x, waypoints[i].y,
                waypoints[i + 1].x, waypoints[i + 1].y
              );
            }
          }

          // B) Ziel-Bremsung bei Annäherung an das Etappenziel (z. B. Havarist oder Hangar)
          const boostRatio = Math.max(0, Math.min(1.0, (peakBoostMult - 1.0) / 7.0));
          const brakeDist = (6 + boostRatio * 12) * TILE_SIZE; // 192px bis 576px Bremsweg je nach erreichter Spitze
          if (remainingDistToGoal < brakeDist) {
            const progress = Math.max(0, remainingDistToGoal / brakeDist);
            const minRatio = isAtSurface ? 0.45 : Math.max(0.2, 0.65 - boostRatio * 0.35);
            const brakeFactor = minRatio + (1.0 - minRatio) * Math.pow(progress, 0.75);
            currentSpeed = Math.max(120, currentSpeed * brakeFactor);
          }

          // C) Oberflächen-Bremse beim Aufstieg:
          // Sobald das Bergungsfahrzeug aus dem Schacht nach oben kommt, bremst es vor der Oberfläche sanft auf Oberflächen-Speed ab
          const isHeadingToSurface = waypoints.slice(wpIndex).some(wp => wp.y <= 0);
          if (!isAtSurface && isHeadingToSurface && spriteToMove.y < 380) {
            const distToSurface = Math.max(0, spriteToMove.y - surfaceY);
            const surfBrakeDist = 380;
            const surfProgress = Math.max(0, Math.min(1, distToSurface / surfBrakeDist));
            const blendedSpeed = SURFACE_SPEED + (currentSpeed - SURFACE_SPEED) * Math.pow(surfProgress, 0.75);
            currentSpeed = Math.min(currentSpeed, blendedSpeed);
          }

          // 3. Bewegung entlang der Wegpunkte abtragen
          let remainingMove = currentSpeed * dtSec;

          while (remainingMove > 0 && wpIndex < waypoints.length) {
            const target = waypoints[wpIndex];
            const curX = spriteToMove.x;
            const curY = spriteToMove.y;
            const dist = Phaser.Math.Distance.Between(curX, curY, target.x, target.y);

            if (dist <= remainingMove) {
              spriteToMove.setPosition(target.x, target.y);
              remainingMove -= dist;
              wpIndex++;
              if (wpIndex < waypoints.length) {
                updateDirectionForSegment(target.x, target.y, waypoints[wpIndex].x, waypoints[wpIndex].y);
              }
            } else {
              const ratio = dist > 0 ? (remainingMove / dist) : 1;
              spriteToMove.setPosition(curX + (target.x - curX) * ratio, curY + (target.y - curY) * ratio);
              remainingMove = 0;
            }
          }

          updateThrusterPos();
          if (onStep) {
            onStep(spriteToMove.x, spriteToMove.y);
          }

          if (wpIndex >= waypoints.length) {
            stopActivePathMovement();
            if (onFinished) onFinished();
          }
        };

        stopActivePathMovement();
        activeMoveStep = moveStep;
        this.events.on('update', moveStep);
      };

      const handleDirectionChange = (dx: number, dy: number) => {
        if (Math.abs(dx) > Math.abs(dy)) {
          crawlerFacing = dx > 0 ? 'right' : 'left';
          setSoundMode('drive');
        } else if (dy > 0) {
          setSoundMode('drive');
        } else {
          setSoundMode('fly');
        }
        if (rescueSprite && rescueSprite.active) {
          rescueSprite.setTexture(`rescue_crawler_${crawlerFacing}_track_${trackStep}`);
        }
      };

      // Phase 1: Anfahrt zum Havaristen mit 3s-Beschleunigung und butterweicher Bremsung
      crawlerFacing = 'left';
      setSoundMode('drive');

      followPathSmoothly(
        rescueSprite,
        descentPath,
        handleDirectionChange,
        null,
        () => {
          // Phase 2: Ankunft & Abschleppseil ankoppeln (Bohrer bleibt voll sichtbar!)
          setSoundMode(null);
          soundFx.playClick?.();

          if (rescueSprite && rescueSprite.x < p.sprite.x) {
            crawlerFacing = 'left';
          } else {
            crawlerFacing = 'right';
          }
          if (rescueSprite && rescueSprite.active) {
            rescueSprite.setTexture(`rescue_crawler_${crawlerFacing}_track_${trackStep}`);
          }

          p.sprite.setDepth(13);
          p.sprite.setVisible(true);
          p.sprite.setAlpha(1);
          p.sprite.setScale(1);

          const towCable = this.add.graphics().setDepth(13.5);
          const drawTowCable = () => {
            if (!towCable || !towCable.active || !rescueSprite?.active || !p?.sprite?.active) return;
            towCable.clear();
            towCable.lineStyle(2.2, 0x94a3b8, 0.95);
            towCable.beginPath();
            towCable.moveTo(rescueSprite.x, rescueSprite.y + 4);
            towCable.lineTo(p.sprite.x, p.sprite.y + 2);
            towCable.strokePath();
            // Abschlepphaken (Industrie-Orange)
            towCable.fillStyle(0xFA9549, 1);
            towCable.fillCircle(p.sprite.x, p.sprite.y + 2, 2.6);
          };
          drawTowCable();

          // Schleppt den Bohrer realistisch im Abstand von ~34 px hinter dem Rettungsfahrzeug her
          const TOW_DIST = 34;
          const updateTowedDriller = (curX: number, curY: number) => {
            const dx = p.sprite.x - curX;
            const dy = p.sprite.y - curY;
            const dist = Math.hypot(dx, dy);
            if (dist > TOW_DIST) {
              const ratio = TOW_DIST / dist;
              p.sprite.setPosition(curX + dx * ratio, curY + dy * ratio);
            }
            // Spieler-Koordinaten live mitführen, damit die Meteranzeige im HUD während der Rettung exakt mitzählt
            p.x = p.sprite.x;
            p.y = p.sprite.y;
            p.gx = Math.floor(p.sprite.x / TILE_SIZE);
            p.gy = Math.max(-1, Math.floor(p.sprite.y / TILE_SIZE));
            p.syncAttachments?.();
            if (Math.abs(dx) > 4) {
              p.setVisualDirection?.(dx > 0 ? 'LEFT' : 'RIGHT');
            }
            drawTowCable();
          };

          this.time.delayedCall(350, () => {
            soundFx.playPurchase?.();

            // Phase 3 & 4: Abschleppen zurück an die Oberfläche / zum Hangar
            const isMarsRescue = (this.currentPlanet || this.baseSystem?.currentPlanet) === 'mars';
            const hangarGx = isMarsRescue ? 25 : 15;
            const hangarGy = -1;
            const hangarX = hangarGx * TILE_SIZE + TILE_SIZE / 2;
            const hangarY = hangarGy * TILE_SIZE + TILE_SIZE / 2;

            const arriveAtHangar = () => {
              setSoundMode(null);
              cam.stopFollow();
              if (towCable && towCable.active) {
                towCable.clear();
                towCable.destroy();
              }

              crawlerFacing = 'left';
              if (rescueSprite && rescueSprite.active) {
                rescueSprite.setTexture(`rescue_crawler_left_track_0`);
              }

              cam.pan(hangarX, hangarY, 450, 'Sine.easeInOut');

              this.time.delayedCall(150, () => {
                setSoundMode(null);
                soundFx.playClick?.();

                // Phase 5: Seil abkoppeln & Bohrer sanft am Hangar abstellen (kein automatisches Tanken!)
                this.tweens.add({
                  targets: p.sprite,
                  x: hangarX,
                  y: hangarY,
                  duration: 380,
                  ease: 'Quad.easeOut',
                  onComplete: () => {
                    p.sprite.setDepth(10);
                    p.sprite.setVisible(true);
                    p.sprite.setAlpha(1);
                    p.sprite.setScale(1);
                    p.isGameOver = false;
                    p.gx = hangarGx;
                    p.gy = hangarGy;
                    p.x = hangarX;
                    p.y = hangarY;
                    p.sprite.setPosition(hangarX, hangarY);
                    p.setVisualDirection('RIGHT');
                    p.state = 'IDLE';

                    cam.stopFollow();
                    this._camX = p.sprite.x;
                    this._camY = p.sprite.y;
                    cam.centerOn(this._camX, this._camY);
                    if (this.gridSystem) {
                      this.gridSystem.updateViewport(cam, p);
                    }

                    if (this.events) {
                      this.events.emit('notify', message);
                    }

                    stopActivePathMovement();
                    if (safetyWatchdog) {
                      safetyWatchdog.remove();
                      safetyWatchdog = null;
                    }

                    this.isRescueCutsceneActive = false;
                  }
                });

                // Rettungsfahrzeug fährt nach links aus dem Bildschirm
                this.time.delayedCall(350, () => {
                  crawlerFacing = 'left';
                  setSoundMode('drive');

                  this.tweens.add({
                    targets: rescueSprite,
                    x: -350,
                    duration: 3200,
                    ease: 'Quad.easeIn',
                    onComplete: () => {
                      setSoundMode(null);
                      cleanupBeacon();
                      if (crawlerTimer) crawlerTimer.remove();
                      if (thrusterParticles) thrusterParticles.destroy();
                      if (rescueSprite) rescueSprite.destroy();
                    }
                  });
                });
              });
            };

            if (!isUnderground && rescueSprite) {
              const directPath: RescueWaypoint[] = [
                { gx: playerGx, gy: surfaceGy, x: rescueSprite.x, y: surfaceY },
                { gx: hangarGx, gy: hangarGy, x: hangarX - 36, y: hangarY }
              ];
              followPathSmoothly(
                rescueSprite,
                directPath,
                handleDirectionChange,
                updateTowedDriller,
                () => arriveAtHangar()
              );
            } else if (rescueSprite) {
              const ascentRaw = [...tunnelPath].reverse();
              const surfaceWaypoint: RescueWaypoint = {
                gx: shaftGx,
                gy: surfaceGy,
                x: shaftGx * TILE_SIZE + TILE_SIZE / 2,
                y: surfaceY
              };
              const ascentPath: RescueWaypoint[] = [];
              for (const wp of ascentRaw) {
                ascentPath.push(wp);
              }
              if (!ascentPath.some(w => w.gx === shaftGx && w.gy === surfaceGy)) {
                ascentPath.push(surfaceWaypoint);
              }
              // Wegpunkt leicht links vom Hangar, damit der geschleppte Bohrer direkt im Hangar landet
              ascentPath.push({
                gx: hangarGx,
                gy: hangarGy,
                x: hangarX - 36,
                y: hangarY
              });

              followPathSmoothly(
                rescueSprite,
                ascentPath,
                handleDirectionChange,
                updateTowedDriller,
                () => arriveAtHangar()
              );
            }
          });
        }
      );
    } catch (err) {
      console.error('[RescueCutscene] Fehler bei Bergung:', err);
      stopActivePathMovement();
      try {
        cleanupBeacon();
        if (crawlerTimer) crawlerTimer.remove();
        if (thrusterParticles) thrusterParticles.destroy();
        if (rescueSprite) rescueSprite.destroy();
        if (safetyWatchdog) safetyWatchdog.remove();
      } catch (_) {}
      this.tweens.killTweensOf(p.sprite);
      p.sprite.setVisible(true);
      p.sprite.setAlpha(1);
      p.sprite.setScale(1);
      p.sprite.setDepth(10);
      this.isRescueCutsceneActive = false;
      p.teleportToSurface(message);
    }
  }

  switchPlanet(planet: string, spawnGx: number | null = null, spawnGy: number | null = null): void {
    this.currentPlanet = planet;

    if (this.gridSystem) {
      this.gridSystem.switchPlanet(planet);
    }
    if (planet === 'mars' && this.player) {
      this.player.hasFlownToMars = true;
    }
    if (this.baseSystem) {
      this.baseSystem.setPlanet(planet);
    }
    this.createSkyAndSurface();
    if (this._balrogSprites) {
      const showBalrog = (this.currentPlanet !== 'mars');
      this._balrogSprites.forEach(s => s?.setVisible?.(showBalrog));
    }

    const targetGx = (spawnGx !== null) ? spawnGx : (planet === 'mars' ? 15 : 60);
    const targetGy = (spawnGy !== null) ? spawnGy : -1;

    if (this.player) {
      this.player.gx = targetGx;
      this.player.gy = targetGy;
      this.player.x = targetGx * TILE_SIZE + TILE_SIZE / 2;
      this.player.y = -16;
      this.player.moveTargetGx = targetGx;
      this.player.moveTargetGy = targetGy;
      this.player.moveTargetX = this.player.x;
      this.player.moveTargetY = this.player.y;
      this.player.state = 'idle';
      if (this.player.sprite) {
        this.player.sprite.setPosition(this.player.x, this.player.y);
      }
      this.player.updateDrillTexture?.();
      this.player.syncAttachments?.();
    }

    if (!this.isCutsceneActive) {
      this.setupCamera();
      if (this.gridSystem) {
        this.gridSystem.fogDirty = true;
        this.gridSystem.fogBufferReady = false;
        this.gridSystem.updateViewport(this.cameras.main, this.player);
      }
    }
  }

  startInterplanetaryFlight(targetPlanet: string): void {
    if (this.isCutsceneActive) return;
    this.isCutsceneActive = true;

    try {
      // 1. Modals & UI-Fenster schließen
      try {
        if (this.baseSystem && typeof this.baseSystem.closeModal === 'function') {
          this.baseSystem.closeModal();
        }
        const modalEl = document.getElementById('building-modal');
        if (modalEl) modalEl.style.display = 'none';
        document.body.classList.remove('modal-open');
      } catch (_) {}

      // 2. Sounds & Bewegungen anhalten
      soundFx.stopAllLoops?.(true);
      if (this.player) {
        this.player.state = 'idle';
        if (this.player.sprite) this.tweens.killTweensOf(this.player.sprite);
        this.player.setVehicleVisible?.(false);
      }

      const isToMars = (targetPlanet === 'mars');
      if (isToMars && this.player) {
        this.player.hasFlownToMars = true;
      }

      // Exakte Lande- und Startkoordinaten für die gewaltige 2.5x Ariane-5 (160x224 Basis, 64x192 Schiff):
      // Auf der Erde: Raketenbasis bei gx=60 (px=1920), Rakete mittig auf dem Starttisch bei x=1946, y=-116
      const earthRocketX = 60 * TILE_SIZE + 26; // 1946
      const earthRocketY = -116;

      // Auf dem Mars: Weltraumhafen bei gx=15 (px=480), Rakete mittig auf dem Landepad bei x=506, y=-114
      const marsRocketX = 15 * TILE_SIZE + 26; // 506
      const marsRocketY = -114;

      const launchX = isToMars ? earthRocketX : marsRocketX;
      const launchY = isToMars ? earthRocketY : marsRocketY;

      const destX = isToMars ? marsRocketX : earthRocketX;
      const destY = isToMars ? marsRocketY : earthRocketY;

      // Spielerposition nach der Landung: Sicher neben der Start-/Landeplattform
      const destPlayerGx = isToMars ? 18 : 56;
      const destPlayerX = destPlayerGx * TILE_SIZE + TILE_SIZE / 2;

      // Startbasis sofort leeren (keine Rakete bleibt stehen) & Zielbasis leeren
      if (this.baseSystem) {
        this.baseSystem.setRocketBaseEmpty(true);
        this.baseSystem.setSpaceportEmpty(true);
      }

      const screenW = Math.max(this.scale.width || 0, window.innerWidth || 0, 800);
      const screenH = Math.max(this.scale.height || 0, window.innerHeight || 0, 600);

      // 3. Kameragrenzen temporär aufheben, damit die Kamera frei in den Himmel steigen & schwenken kann
      this.cameras.main.removeBounds();
      this.cameras.main.stopFollow();
      this.cameras.main.centerOn(launchX, launchY);

      // 4. Rakete auf Startrampe spawnen
      const rocket = this.add.image(launchX, launchY, 'cutscene_rocket')
        .setDepth(250)
        .setOrigin(0.5, 0.5)
        .setScale(1.0);

      const exhaustGfx = this.add.graphics().setDepth(249);
      let exhaustMode = 'launch'; // 'launch', 'brake', 'off'

      const updateWorldExhaust = () => {
        exhaustGfx.clear();
        if (!rocket || !rocket.active || exhaustMode === 'off') return;
        const rx = rocket.x;
        const ry = rocket.y;
        // Ariane-5 Düsenaustrittskante liegt bei ry + (184 - 96) = ry + 88;
        // 4px nach oben (ry + 84) hinter die Düse (Depth 249 < 250), damit kein Spalt entsteht.
        const nozzleY = ry + 84;

        if (exhaustMode === 'launch') {
          // 1. ZENTRALES VULCAIN-2 KRYOGENTRIEBWERK (rx, weiß-bläulicher Kern)
          exhaustGfx.fillStyle(0x38bdf8, 0.55);
          exhaustGfx.fillTriangle(rx - 9, nozzleY, rx + 9, nozzleY, rx, nozzleY + 140 + Math.random() * 35);
          exhaustGfx.fillStyle(0xffffff, 0.95);
          exhaustGfx.fillTriangle(rx - 5, nozzleY, rx + 5, nozzleY, rx, nozzleY + 80 + Math.random() * 20);
          exhaustGfx.fillStyle(0xffffff, 0.9);
          exhaustGfx.fillCircle(rx, nozzleY + 25, 3.0);
          exhaustGfx.fillCircle(rx, nozzleY + 50, 2.2);

          // 2. BEIDE MASSIVEN FESTSTOFF-BOOSTER (EAP) LINKS & RECHTS (Kräftige lodernde Feststoff-Flammen)
          const boosterOffsets = [-20, 20];
          boosterOffsets.forEach(bx => {
            const px = rx + bx;
            // Äußere lodernde Korona (Rot)
            exhaustGfx.fillStyle(0xef4444, 0.45);
            exhaustGfx.fillTriangle(px - 13, nozzleY, px + 13, nozzleY, px, nozzleY + 200 + Math.random() * 45);
            // Kräftiger Hauptstrahl (Orange)
            exhaustGfx.fillStyle(0xf97316, 0.85);
            exhaustGfx.fillTriangle(px - 9, nozzleY, px + 9, nozzleY, px, nozzleY + 145 + Math.random() * 35);
            // Heißer Kern (Gelb/Weiß)
            exhaustGfx.fillStyle(0xfef08a, 0.95);
            exhaustGfx.fillTriangle(px - 5.5, nozzleY, px + 5.5, nozzleY, px, nozzleY + 85 + Math.random() * 25);
            exhaustGfx.fillStyle(0xffffff, 1.0);
            exhaustGfx.fillTriangle(px - 3, nozzleY, px + 3, nozzleY, px, nozzleY + 45 + Math.random() * 15);
            // Mach-Diamanten
            exhaustGfx.fillStyle(0xffffff, 0.9);
            exhaustGfx.fillCircle(px, nozzleY + 22, 3.0);
            exhaustGfx.fillCircle(px, nozzleY + 44, 2.2);
            exhaustGfx.fillCircle(px, nozzleY + 66, 1.6);
          });
        } else if (exhaustMode === 'brake') {
          // Bremsraketen: Blaues Ionenplasma an allen 3 Düsen
          [-20, 0, 20].forEach(bx => {
            const px = rx + bx;
            exhaustGfx.fillStyle(0x0284c7, 0.55);
            exhaustGfx.fillTriangle(px - 8, nozzleY, px + 8, nozzleY, px, nozzleY + 70 + Math.random() * 20);
            exhaustGfx.fillStyle(0x38bdf8, 0.90);
            exhaustGfx.fillTriangle(px - 5, nozzleY, px + 5, nozzleY, px, nozzleY + 45 + Math.random() * 15);
            exhaustGfx.fillStyle(0xffffff, 1.0);
            exhaustGfx.fillTriangle(px - 2.5, nozzleY, px + 2.5, nozzleY, px, nozzleY + 25 + Math.random() * 10);
          });
        }
      };

      // Flammen werden frame-genau in den Tween-onUpdate-Callbacks aktualisiert (kein 30ms-Versatz)
      let exhaustTimer: Phaser.Time.TimerEvent | null = null;
      updateWorldExhaust();

      // 5. Schwarzer Übergangs-Layer (Depth 400, ScrollFactor 0)
      const blackFade = this.add.graphics().setDepth(400).setScrollFactor(0);
      blackFade.fillStyle(0x000000, 1);
      blackFade.fillRect(-screenW, -screenH, screenW * 3, screenH * 3);
      blackFade.setAlpha(0);

      // 6. Dezenter Skip-Button unten rechts (kein oberes Banner-Fenster mehr!)
      const hudContainer = this.add.container(0, 0).setDepth(450).setScrollFactor(0);

      const skipBtn = this.add.graphics();
      skipBtn.fillStyle(0x14181f, 0.86);
      skipBtn.lineStyle(1, 0x475569, 0.85);
      const sW = 136;
      const sH = 32;
      const sX = screenW - sW - 20;
      const sY = screenH - sH - 20;
      skipBtn.fillRoundedRect(sX, sY, sW, sH, 2);
      skipBtn.strokeRoundedRect(sX, sY, sW, sH, 2);
      hudContainer.add(skipBtn);

      const skipText = this.add.text(sX + sW / 2, sY + sH / 2, 'ÜBERSPRINGEN', {
        fontFamily: 'Rajdhani, Inter, system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        letterSpacing: 1,
        color: '#cbd5e1'
      }).setOrigin(0.5);
      hudContainer.add(skipText);

      skipBtn.setInteractive(new Phaser.Geom.Rectangle(sX, sY, sW, sH), Phaser.Geom.Rectangle.Contains);

      let cutsceneDone = false;
      let switchCompleted = false;
      const countdownTimers: Phaser.Time.TimerEvent[] = [];

      const finishCutscene = () => {
        if (cutsceneDone) return;
        cutsceneDone = true;

        countdownTimers.forEach(t => { try { t.remove(false); } catch (_) {} });
        soundFx.stopCountdownSpeech?.();

        this.tweens.killTweensOf(rocket);
        this.tweens.killTweensOf(blackFade);
        this.tweens.killTweensOf(this.cameras.main);
        this.cameras.main.resetFX?.();

        (exhaustTimer as Phaser.Time.TimerEvent | null)?.remove();
        exhaustGfx?.destroy();
        blackFade?.destroy();
        rocket?.destroy();
        hudContainer?.destroy();

        if (!switchCompleted) {
          switchCompleted = true;
          this.switchPlanet(targetPlanet, destPlayerGx, -1);
        }

        if (this.player) {
          this.player.gx = destPlayerGx;
          this.player.gy = -1;
          this.player.x = destPlayerX;
          this.player.y = -16;
          if (this.player.sprite) {
            this.player.sprite.setPosition(destPlayerX, -16);
          }
          this.player.setVehicleVisible?.(true);
          this.player.syncAttachments?.();
        }

        this.setupCamera();
        if (this.gridSystem) {
          this.gridSystem.fogDirty = true;
          this.gridSystem.fogBufferReady = false;
          this.gridSystem.updateViewport(this.cameras.main, this.player);
        }

        this.isCutsceneActive = false;

        // Nach Abschluss / Überspringen der Landung: Zielbasis hat die Rakete angedockt
        if (this.baseSystem) {
          if (isToMars) {
            this.baseSystem.setRocketBaseEmpty(true);
            this.baseSystem.setSpaceportEmpty(false);
          } else {
            this.baseSystem.setRocketBaseEmpty(false);
            this.baseSystem.setSpaceportEmpty(true);
          }
        }

        this.autoSaveNow();

        if (isToMars) {
          this.events.emit('notify', '🚀 LANDUNG ERFOLGREICH: Willkommen auf dem Mars! Baue das Mars-Depot & erforsche kosmische Erze!');
        } else {
          this.events.emit('notify', '🚀 LANDUNG ERFOLGREICH: Willkommen zurück auf der Heimatbasis Erde!');
        }
      };

      skipBtn.on('pointerdown', finishCutscene);

      // =========================================================================
      // PHASE 0: ENGLISCHER NASA-COUNTDOWN (Ten, Nine, ..., One, Ignition!)
      // =========================================================================
      exhaustMode = 'off';
      exhaustGfx.clear();

      const startRocketAscent = () => {
        if (cutsceneDone || !rocket || !rocket.active) return;
        exhaustMode = 'launch';
        updateWorldExhaust();
        soundFx.playRocketLaunch?.();
        haptics.explosion();
        if (isToMars) {
          this.cameras.main.shake(1800, 0.006);
        }
        const ascendY = launchY - 1100;

        this.tweens.add({
          targets: rocket,
          y: ascendY,
          duration: 2000,
          ease: 'Quad.easeIn',
          onUpdate: () => {
            if (cutsceneDone || !rocket || !rocket.active) return;
            updateWorldExhaust();
            this.cameras.main.centerOn(launchX, rocket.y + 40);
          },
          onComplete: () => {
            if (cutsceneDone) return;

            // =========================================================================
            // PHASE 2: KURZ SCHWARZ & KAMERA HOCH ÜBER DEM ZIELPLATZ PLATZIEREN (0.9s)
            // =========================================================================
            exhaustMode = 'off';
            exhaustGfx.clear();

            this.tweens.add({
              targets: blackFade,
              alpha: 1,
              duration: 400,
              ease: 'Linear',
              onComplete: () => {
                if (cutsceneDone) return;

                if (!switchCompleted) {
                  switchCompleted = true;
                  this.switchPlanet(targetPlanet, destPlayerGx, -1);
                }

                const highSkyY = -1950;
                rocket.setPosition(destX, highSkyY);
                this.cameras.main.centerOn(destX, highSkyY + 40);
                exhaustMode = 'brake';

                this.time.delayedCall(150, () => {
                  if (cutsceneDone) return;

                  this.tweens.add({
                    targets: blackFade,
                    alpha: 0,
                    duration: 450,
                    ease: 'Linear'
                  });

                  // =========================================================================
                  // PHASE 3: RAKETE LANDET LANGSAM MIT KAMERASCHWENK SENKRECHT (3.8s)
                  // =========================================================================
                  this.tweens.add({
                    targets: rocket,
                    y: destY,
                    duration: 3800,
                    ease: 'Sine.easeOut',
                    onUpdate: () => {
                      if (cutsceneDone || !rocket || !rocket.active) return;
                      updateWorldExhaust();
                      this.cameras.main.centerOn(destX, rocket.y + 40);
                    },
                    onComplete: () => {
                      if (cutsceneDone) return;

                      if (!isToMars) {
                        this.cameras.main.shake(300, 0.006);
                      }
                      soundFx.playRocketTouchdown?.();
                      exhaustMode = 'off';
                      exhaustGfx.clear();

                      if (this.baseSystem) {
                        if (isToMars) {
                          this.baseSystem.setSpaceportEmpty(false);
                        } else {
                          this.baseSystem.setRocketBaseEmpty(false);
                        }
                      }

                      this.tweens.add({
                        targets: rocket,
                        alpha: 0,
                        duration: 300,
                        ease: 'Linear',
                        onComplete: () => {
                          finishCutscene();
                        }
                      });
                    }
                  });
                });
              }
            });
          }
        });
      };

      const shouldPlayCountdown = isToMars && !this.player?.firstRocketCountdownPlayed;

      if (shouldPlayCountdown) {
        if (this.player) this.player.firstRocketCountdownPlayed = true;
        const countdownSteps = [
          { num: 10, word: 'Ten' },
          { num: 9,  word: 'Nine' },
          { num: 8,  word: 'Eight' },
          { num: 7,  word: 'Seven' },
          { num: 6,  word: 'Six' },
          { num: 5,  word: 'Five' },
          { num: 4,  word: 'Four' },
          { num: 3,  word: 'Three' },
          { num: 2,  word: 'Two' },
          { num: 1,  word: 'One' },
          { num: 0,  word: 'Ignition!' }
        ];

        countdownSteps.forEach((step, idx) => {
          const timer = this.time.delayedCall(idx * 850, () => {
            if (cutsceneDone) return;
            soundFx.playCountdownBeep?.(step.num);
            soundFx.speakCountdownWord?.(step.word);

            if (step.num <= 3 && step.num >= 1) {
              // Ruhige Vorzündung ohne Wackeln
              exhaustMode = 'launch';
              updateWorldExhaust();
            } else if (step.num === 0) {
              // Ignition -> Abheben!
              startRocketAscent();
            }
          });
          countdownTimers.push(timer);
        });
      } else {
        // Bei allen weiteren Flügen (und Rückflügen zur Erde) sofort abheben
        startRocketAscent();
      }
    } catch (err) {
      console.error('CRITICAL: Error in startInterplanetaryFlight:', err);
      this.isCutsceneActive = false;
      this.setupCamera();
      if (this.player) this.player.setVehicleVisible?.(true);
    }
  }
}

