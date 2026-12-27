import Phaser from 'phaser';
import { GridSystem, TILE_SIZE } from '../core/GridSystem.js';
import { Player } from '../core/Player.js';
import { InputHandler } from '../core/InputHandler.js';
import { BaseSystem } from '../core/BaseSystem.js';
import { MissionSystem } from '../core/MissionSystem.js';
import { HUD } from '../ui/HUD.js';
import { applySavedHudLayout } from '../ui/HudLayoutEditor.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { InteractiveTutorial } from '../ui/InteractiveTutorial.js';
import { LeaderboardService } from '../core/LeaderboardService.js';
import type { LeaderboardSubmissionState, RejectedSubmission } from '../core/LeaderboardService.js';
import * as LeaderboardModule from '../core/LeaderboardService.js';
import { sanitizePlayerName } from '../utils/escape.js';
import { EmergencyRescueModal } from '../ui/EmergencyRescueModal.js';
import { SurfaceRenderer, type CloudContainer, type WeatherDrop } from './SurfaceRenderer.js';
import { MiningCutscenes, type PlacedTntEntry } from './MiningCutscenes.js';

export interface MiningLaunchData {
  slotId?: number;
  isNewGame?: boolean;
  showTutorial?: boolean;
}

function safeStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch (_) {}
}

function isLeaderboardOptedIn(): boolean {
  try {
    const mod: any = LeaderboardModule as any;
    if (typeof mod?.isLeaderboardOptIn === 'function') return !!mod.isLeaderboardOptIn();
    const svc: any = LeaderboardService as any;
    if (typeof svc?.isOptedIn === 'function') return !!svc.isOptedIn();
    if (typeof svc?.isLeaderboardOptIn === 'function') return !!svc.isLeaderboardOptIn();
  } catch (_) {}
  // Fail-closed: ohne nachweisbares Opt-in keine Bestenlisten-Kommunikation.
  return false;
}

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
  _leaderboardSubmitInFlight = false;
  _lastSurfacedLeaderboardRejectionKey = '';
  _pendingIdleSaveId: number | null = null;
  _pendingAutosaveTimeoutId: ReturnType<typeof setTimeout> | null = null;
  _isShutdown = false;
  _lastSaveFailureToastAt = 0;
  _lastSaveFailureMessage = '';
  _camX = 0;
  _camY = 0;
  _playTimeAccum = 0;
  _lastGeoLayerKey?: string;
  autoSaveTimer = 0;
  _wasDeepUnderground = false;
  _seismicCooldownUntil = 0;
  _minerBookOpened?: boolean;

  surfaceRenderer: SurfaceRenderer;
  cutscenes: MiningCutscenes;

  constructor() {
    super('MiningScene');
    this.surfaceRenderer = new SurfaceRenderer(this);
    this.cutscenes = new MiningCutscenes(this);
  }

  get skyElements(): Phaser.GameObjects.GameObject[] {
    return this.surfaceRenderer.skyElements;
  }
  set skyElements(value: Phaser.GameObjects.GameObject[]) {
    this.surfaceRenderer.skyElements = value;
  }

  get clouds(): CloudContainer[] {
    return this.surfaceRenderer.clouds;
  }
  set clouds(value: CloudContainer[]) {
    this.surfaceRenderer.clouds = value;
  }

  get surfaceWeather(): string | undefined {
    return this.surfaceRenderer.surfaceWeather;
  }
  set surfaceWeather(value: string | undefined) {
    this.surfaceRenderer.surfaceWeather = value;
  }

  get _weatherTimer(): number {
    return this.surfaceRenderer.weatherTimer;
  }
  set _weatherTimer(value: number) {
    this.surfaceRenderer.weatherTimer = value;
  }

  get _weatherAlpha(): number {
    return this.surfaceRenderer.weatherAlpha;
  }
  set _weatherAlpha(value: number) {
    this.surfaceRenderer.weatherAlpha = value;
  }

  get _weatherDrops(): WeatherDrop[] {
    return this.surfaceRenderer.weatherDrops;
  }
  set _weatherDrops(value: WeatherDrop[]) {
    this.surfaceRenderer.weatherDrops = value;
  }

  get _weatherGfx(): Phaser.GameObjects.Graphics | null {
    return this.surfaceRenderer.weatherGfx;
  }
  set _weatherGfx(value: Phaser.GameObjects.Graphics | null) {
    this.surfaceRenderer.weatherGfx = value;
  }

  init(data: MiningLaunchData = {}): void {
    this._launchData = data || {};
  }

  create(): void {
    this._isShutdown = false;
    this._cancelPendingAutosave();
    this._leaderboardSubmitInFlight = false;
    this.inStartScreen = false;
    this.isPaused = false;
    this._loadedSlotId = null;

    // 1. GridSystem initialisieren (endlose Welt nach unten & in beide Richtungen)
    this.currentPlanet = 'earth';
    this.isCutsceneActive = false;
    this.gridSystem = new GridSystem(this);

    // 2. Himmel & Sternenhintergrund (endlose Weite mit Tag-/Nacht-Unterstützung)
    this.surfaceTheme = safeStorageGet('vein_surface_theme') || 'day';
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
        const savedName = safeStorageGet('vein_player_name');
        if (savedName) this.player.name = savedName;
      }
      if (SaveSystem.hasLoadedSuccessfully) {
        const saved = SaveSystem.save(this);
        if (!saved) this._reportSaveFailure('Neues Spiel konnte nicht gespeichert werden');
      } else {
        this._reportSaveFailure('Neues Spiel konnte nicht initialisiert werden');
      }
    } else if (launch.slotId) {
      const loaded = SaveSystem.loadSlot(this, launch.slotId);
      if (!loaded && SaveSystem.lastLoadFailed) {
        this._reportSaveFailure('Spielstand konnte nicht geladen werden', 'Slot beschädigt oder aus neuerer Version – bitte Backup/Slot prüfen.');
      } else if (SaveSystem.lastSaveError) {
        this._reportSaveFailure('Speichern fehlgeschlagen');
      }
    } else {
      const loaded = SaveSystem.load(this);
      if (!loaded && SaveSystem.lastLoadFailed) {
        this._reportSaveFailure('Spielstand konnte nicht geladen werden', 'Slot beschädigt oder aus neuerer Version – bitte Backup/Slot prüfen.');
      } else if (SaveSystem.lastSaveError) {
        this._reportSaveFailure('Speichern fehlgeschlagen');
      }
    }

    // Initialen Status der Mission an HUD senden
    this.events.emit('mission_updated', this.missionSystem.getMissionStatus());

    // Vor Schließen des Fensters, Tab-Wechsel oder App-Minimieren automatisch sichern (auch iOS Safari)
    const handleAutoSave = () => {
      if (this._isShutdown || SaveSystem.isClearing || this.inStartScreen || !SaveSystem.hasLoadedSuccessfully) return;
      const saved = SaveSystem.save(this);
      if (!saved) this._reportSaveFailure('Autosave fehlgeschlagen');
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleAutoSave();
      } else if (document.visibilityState === 'visible') {
        this._retryPendingLeaderboard();
      }
    };
    const handleOnline = () => {
      this._retryPendingLeaderboard();
      this.checkAndSubmitLeaderboard();
    };
    window.addEventListener('beforeunload', handleAutoSave);
    window.addEventListener('pagehide', handleAutoSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    this._retryPendingLeaderboard();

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
    applySavedHudLayout();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => applySavedHudLayout());
    }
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
      this._isShutdown = true;
      // Ausstehende Idle-/Timeout-Autosaves abbrechen, damit eine beendete Szene
      // nach dem Shutdown nicht in einen neu gewählten Slot schreibt.
      this._cancelPendingAutosave();
      soundFx.stopAllLoops?.(true);
      this.cutscenes?.clearSeismicTargetIndicator?.();
      this.interactiveTutorial?.destroy();
      this.baseSystem?.closeModal?.();
      this.baseSystem?.destroy?.();
      this.inputHandler?.destroy?.();
      this.hud?.destroy?.();
      this.gridSystem?.destroy?.();
      this.scale.off('resize', handleResize);
      window.removeEventListener('beforeunload', handleAutoSave);
      window.removeEventListener('pagehide', handleAutoSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
    });

    // Bisher ans Leaderboard übermittelte Rekordtiefe laden
    const storedDepth = parseInt(safeStorageGet('vein_last_submitted_depth') || '0', 10);
    this._lastSubmittedLeaderboardDepth = Number.isFinite(storedDepth) ? Math.max(0, storedDepth) : 0;
  }

  private _reportSaveFailure(context: string, overrideMessage?: string) {
    const message = overrideMessage || SaveSystem.lastSaveError || 'Speicherung fehlgeschlagen (Speicher voll oder blockiert).';
    const now = Date.now();
    if (message === this._lastSaveFailureMessage && now - this._lastSaveFailureToastAt < 30000) return;
    this._lastSaveFailureMessage = message;
    this._lastSaveFailureToastAt = now;
    const text = `${context}: ${message}`;
    if (this.hud && typeof this.hud.showToast === 'function') {
      this.hud.showToast(text, 'danger', 6000);
    } else {
      this.events?.emit?.('notify', `⚠️ ${text}`);
    }
  }

  private _cancelPendingAutosave() {
    if (this._pendingIdleSaveId !== null) {
      try {
        const win = window as any;
        if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(this._pendingIdleSaveId);
      } catch (_) {}
      this._pendingIdleSaveId = null;
    }
    if (this._pendingAutosaveTimeoutId !== null) {
      clearTimeout(this._pendingAutosaveTimeoutId);
      this._pendingAutosaveTimeoutId = null;
    }
  }

  private _retryPendingLeaderboard() {
    if (!isLeaderboardOptedIn()) return;
    try {
      const fn: any = (LeaderboardModule as any)?.retryPendingSubmission || (LeaderboardService as any)?.retryPendingSubmission;
      if (typeof fn === 'function') void fn();
    } catch (_) {}
  }

  autoSaveNow() {
    if (this._isShutdown || this.isRestoringState) return;
    if (!SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
      const saved = SaveSystem.save(this);
      if (!saved) this._reportSaveFailure('Autosave fehlgeschlagen');
    }
  }

  toggleSurfaceTheme() {
    const nextTheme = this.surfaceTheme === 'night' ? 'day' : 'night';
    this.setSurfaceTheme(nextTheme);
    return nextTheme;
  }

  setSurfaceTheme(theme: string): void {
    this.surfaceTheme = theme;
    safeStorageSet('vein_surface_theme', theme);
    this.createSkyAndSurface();
    if (this._balrogSprites) {
      const showBalrog = (this.currentPlanet !== 'mars');
      this._balrogSprites.forEach(s => s?.setVisible?.(showBalrog));
    }
  }

  createSkyAndSurface() {
    this.surfaceRenderer.createSkyAndSurface();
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

  update(_time: number, delta: number): void {
    if (typeof document !== 'undefined' && document.hidden) {
      soundFx.stopAllLoops?.();
      return;
    }

    // Soundtrack dynamisch an Tiefe anpassen (auch während Modals, Depot oder im Schacht)
    const currentDepth = this.player ? (this.player.depthMeters || 0) : 0;
    const isModalOverlayOpen = typeof document !== 'undefined' && document.body.classList.contains('modal-open');
    if (!isModalOverlayOpen && !this.isPaused && (this.player?.gy ?? 0) <= 6) {
      this.updateSurfaceWeather?.(delta);
    }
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

    // Exakte, subpixel-synchrone Kamera-Nachführung ohne Math.round-Zittern oder 28px-Snap-Sprünge
    if (this.cameras?.main && this.player?.sprite && !this.isRescueCutsceneActive && !this.isCutsceneActive && !this.isRestoringState) {
      const cam = this.cameras.main;
      if (cam.followOffset.x !== 0 || cam.followOffset.y !== 0) {
        cam.followOffset.set(0, 0);
      }
      this._camX = this.player.sprite.x;
      this._camY = this.player.sprite.y;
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

    this.cutscenes?.updateSeismicTargetIndicator?.();

    // Automatisches Speichern alle 10 Sekunden (bevorzugt in ruhigen Momenten, um Frame-Spikes beim Fliegen/Fahren zu vermeiden)
    this.autoSaveTimer = (this.autoSaveTimer || 0) + delta;
    const isPlayerIdleForSave = !this.player || this.player.state === 'idle' || this.player.state === 'docking';
    const isAutosaveBlocked = this.isPaused || this.isRestoringState || this.isCutsceneActive || this.isRescueCutsceneActive ||
      (typeof document !== 'undefined' && (
        document.body.classList.contains('modal-open') ||
        document.body.classList.contains('discovery-modal-open') ||
        document.body.classList.contains('tutorial-open')
      ));
    if (!isAutosaveBlocked && this.autoSaveTimer >= 30000 && (isPlayerIdleForSave || this.autoSaveTimer >= 45000)) {
      this.autoSaveTimer = 0;
      if (!this._isShutdown && !SaveSystem.isClearing && !this.inStartScreen && SaveSystem.hasLoadedSuccessfully) {
        const runSave = () => {
          this._pendingIdleSaveId = null;
          this._pendingAutosaveTimeoutId = null;
          if (this._isShutdown || SaveSystem.isClearing || this.inStartScreen || !SaveSystem.hasLoadedSuccessfully) return;
          if (this.scene && typeof this.scene.isActive === 'function' && !this.scene.isActive('MiningScene')) return;
          const saved = SaveSystem.save(this);
          if (!saved) this._reportSaveFailure('Autosave fehlgeschlagen');
          this.checkAndSubmitLeaderboard();
        };
        if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
          this._pendingIdleSaveId = window.requestIdleCallback(runSave, { timeout: 1500 });
        } else {
          this._pendingAutosaveTimeoutId = setTimeout(runSave, 0);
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

    // Sanfte Wolkendrift am Tageshimmel (nur sichtbar an der Oberfläche & ohne Vollbild-Modal)
    if (!isFullscreenModalOpen && !this.isPaused && (this.player?.gy ?? 0) <= 6) {
      this.surfaceRenderer.updateClouds(delta);
    }

    // HUD & Live-Tutorial synchronisieren
    this.hud.update();
    this.interactiveTutorial?.update(delta);
  }

  updateSurfaceWeather(delta: number): void {
    this.surfaceRenderer.updateSurfaceWeather(delta);
  }

  triggerSeismicPing() {
    return this.cutscenes.triggerSeismicPing();
  }

  useDynamite() {
    return this.cutscenes.useDynamite();
  }

  detonateAllTnt() {
    return this.cutscenes.detonateAllTnt();
  }

  explodeDynamite(centerGx: number, centerGy: number, blastSize = 3): void {
    this.cutscenes.explodeDynamite(centerGx, centerGy, blastSize);
  }

  /**
   * Sendet den aktuellen Tiefenrekord alle 30 Sekunden ans Leaderboard,
   * jedoch AUSSCHLIESSLICH dann, wenn ein neuer Tiefenrekord aufgestellt wurde.
   */
  private _getLeaderboardSubmissionState(): LeaderboardSubmissionState | null {
    try {
      const mod: any = LeaderboardModule as any;
      if (typeof mod?.getLeaderboardSubmissionState === 'function') {
        return mod.getLeaderboardSubmissionState() as LeaderboardSubmissionState;
      }
      const svc: any = LeaderboardService as any;
      if (typeof svc?.getSubmissionState === 'function') {
        return svc.getSubmissionState() as LeaderboardSubmissionState;
      }
      if (typeof svc?.getLeaderboardSubmissionState === 'function') {
        return svc.getLeaderboardSubmissionState() as LeaderboardSubmissionState;
      }
    } catch (_) {}
    return null;
  }

  private _surfaceLeaderboardRejectionOnce(rejected: RejectedSubmission): void {
    const key = `${rejected.name}|${rejected.depth}|${rejected.level}|${rejected.rejectedAt}`;
    if (this._lastSurfacedLeaderboardRejectionKey === key) return;
    this._lastSurfacedLeaderboardRejectionKey = key;
    const message = `Bestenliste: ${rejected.error || 'Score abgelehnt.'}`;
    if (this.hud && typeof this.hud.showToast === 'function') {
      this.hud.showToast(message, 'warning', 6000);
    } else {
      this.events?.emit?.('notify', message);
    }
  }

  checkAndSubmitLeaderboard() {
    if (!isLeaderboardOptedIn()) return;
    if (!this.player || this.inStartScreen || this.player.isDevCheatSave) return;
    if (this._leaderboardSubmitInFlight) return;
    const currentMax = Math.max(0, Math.round(this.player.highestDepthReached || 0));
    const persistedMarker = parseInt(safeStorageGet('vein_last_submitted_depth') || '0', 10) || 0;
    const lastSubmitted = Math.max(this._lastSubmittedLeaderboardDepth || 0, persistedMarker);
    this._lastSubmittedLeaderboardDepth = lastSubmitted;

    if (currentMax <= 0 || currentMax <= lastSubmitted) return;

    const rawName = this.player.name || safeStorageGet('vein_player_name') || 'Fahrer';
    const name = sanitizePlayerName(rawName, 'Fahrer');
    const level = this.player.level || 1;

    // Dieselbe bereits permanent abgelehnte Submission nicht bei jedem Autosave
    // erneut senden. Erst ein tieferer Rekord, ein anderer Name oder eine
    // explizite Aktion (z. B. Opt-in neu setzen) darf sie wieder versuchen.
    const rejected = this._getLeaderboardSubmissionState()?.rejected;
    if (rejected && rejected.name === name && currentMax <= rejected.depth) {
      this._surfaceLeaderboardRejectionOnce(rejected);
      return;
    }

    this._leaderboardSubmitInFlight = true;

    // LeaderboardService persistiert fehlgeschlagene Versuche in seiner Warteschlange;
    // den lokalen Bestätigungsmarker erst nach bestätigtem 2xx-Erfolg fortschreiben.
    LeaderboardService.submitScore(name, currentMax, level).then((ok) => {
      if (ok && !this._isShutdown && isLeaderboardOptedIn()) {
        const newMarker = Math.max(this._lastSubmittedLeaderboardDepth || 0, currentMax);
        this._lastSubmittedLeaderboardDepth = newMarker;
        safeStorageSet('vein_last_submitted_depth', String(newMarker));
        console.log(`[Leaderboard] Neuer Tiefenrekord ans Leaderboard übermittelt: ${name} – ${currentMax}m (Lv.${level})`);
      } else if (!ok && !this._isShutdown && isLeaderboardOptedIn()) {
        const latestRejected = this._getLeaderboardSubmissionState()?.rejected;
        if (latestRejected && latestRejected.name === name && latestRejected.depth === currentMax) {
          this._surfaceLeaderboardRejectionOnce(latestRejected);
        }
      }
    }).catch((err) => {
      console.warn('[Leaderboard] Fehler beim Senden ans Leaderboard:', err);
    }).finally(() => {
      this._leaderboardSubmitInFlight = false;
    });
  }

  /**
   * Prüft ob der Treibstoff unter Tage leer ist und weist dezent auf Reserve-Kanister
   * bzw. den Grubenwehr-Notruf im Tablet (SOS) hin – kein automatisches Popup mehr.
   */
  checkFuelStatusAndShowRescue() {
    if (!this.player || this.inStartScreen || this.isRescueCutsceneActive) return;
    const isFuelEmpty = (this.player.fuel <= 0.05);
    const isActivelyRefueling = this.player.fuelArmState && this.player.fuelArmState.isDockedOnVehicle;
    const atSurface = this.player.gy <= -1 || (this.player.sprite && this.player.sprite.y <= -16);

    if (isFuelEmpty && !isActivelyRefueling && !atSurface) {
      const rescueLabel = this.currentPlanet === 'mars' ? 'ARES-Bergungsroboter' : 'Grubenwehr';
      this.hud?.showToast(
        `⛽ Tank leer! Nutze einen Kanister oder rufe im Tablet (SOS) die ${rescueLabel}.`,
        'warning'
      );
    }
  }

  playRescueCutscene(message = 'Bergung erfolgreich') {
    this.cutscenes.playRescueCutscene(message);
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
      // Roboterarme (Reparatur & Tanken) beim Planetenwechsel sofort leeren und auf neuen Hangar-Sockel zurücksetzen
      this.player.repairArm?.clear();
      this.player.refuelBeam?.clear();
      if (this.player.repairArmState) {
        this.player.repairArmState.isWelding = false;
        this.player.repairArmState.activeWeight = 0;
        this.player.repairArmState.isParkedDrawn = false;
        this.player.repairArmState.lastBaseX = -9999;
        this.player.repairArmState.lastBaseY = -9999;
      }
      if (this.player.fuelArmState) {
        this.player.fuelArmState.activeWeight = 0;
        this.player.fuelArmState.isParkedDrawn = false;
        this.player.fuelArmState.isDockedOnVehicle = false;
        this.player.fuelArmState.lastBaseX = -9999;
        this.player.fuelArmState.lastBaseY = -9999;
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
    this.cutscenes.startInterplanetaryFlight(targetPlanet);
  }
}
