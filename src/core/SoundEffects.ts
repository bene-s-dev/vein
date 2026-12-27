/**
 * SoundEffects.ts
 * Clean orchestrator for the Web Audio API sound system.
 *
 * Manages:
 * - Master bus with DynamicsCompressor + SFX/Music gain routing & persistence
 * - Auto-unlock on user interaction, menu watchers & global UI button clicks
 * - Seamless loop noise buffer generation (brown, pink, white)
 * - Delegation to modular subsystems under ./audio/:
 *   - VehicleAudioLoops (drive, jetpack, drill, refuel, overclock loops)
 *   - GameplaySfx (mining, ore chimes, UI clicks, economy, crafting, alerts)
 *   - SpaceAndEventSfx (explosions, rocket flight, countdown, artifacts, items)
 *   - AmbientMusicEngine (underground strings, cave rumble, Earth/Mars surface ambience)
 */

import type { AudioHost, NoiseType, SurfaceContext } from './audio/AudioTypes.js';
import { AmbientMusicEngine } from './audio/AmbientMusicEngine.js';
import { GameplaySfx } from './audio/GameplaySfx.js';
import { SpaceAndEventSfx } from './audio/SpaceAndEventSfx.js';
import { VehicleAudioLoops } from './audio/VehicleAudioLoops.js';

export type { NoiseType, SurfaceContext };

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

export class SoundManager implements AudioHost {
  ctx: AudioContext | null;
  masterGain: GainNode | null;
  sfxGain: GainNode | null;
  musicMasterGain: GainNode | null;
  sfxVolume: number;
  musicVolume: number;
  compressor: DynamicsCompressorNode | null;
  initialized: boolean;
  initFailed: boolean;
  soundMuted: boolean;
  musicMuted: boolean;

  _noiseBuffers: Record<NoiseType, AudioBuffer | null>;

  private readonly _loops: VehicleAudioLoops;
  private readonly _gameplaySfx: GameplaySfx;
  private readonly _spaceSfx: SpaceAndEventSfx;
  private readonly _music: AmbientMusicEngine;

  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicMasterGain = null;
    this.sfxVolume = 1.0;
    this.musicVolume = 1.0;
    const sv = parseFloat(safeStorageGet('vein_sfx_vol') ?? '');
    const mv = parseFloat(safeStorageGet('vein_music_vol') ?? '');
    if (!isNaN(sv)) this.sfxVolume = Math.max(0, Math.min(1, sv));
    if (!isNaN(mv)) this.musicVolume = Math.max(0, Math.min(1, mv));
    this.compressor = null;
    this.initialized = false;
    this.initFailed = false;
    this.soundMuted = false;
    this.musicMuted = false;

    // Gespeicherte Audio-Einstellungen laden
    this.soundMuted = safeStorageGet('vein_sound_muted') === '1';
    this.musicMuted = safeStorageGet('vein_music_muted') === '1';

    // Buffer-Cache
    this._noiseBuffers = {
      brown: null,
      pink: null,
      white: null
    };

    // Subsystems
    this._loops = new VehicleAudioLoops(this);
    this._gameplaySfx = new GameplaySfx(this);
    this._spaceSfx = new SpaceAndEventSfx(this);
    this._music = new AmbientMusicEngine(this);

    // Auto-Unlock Listener & Globale Sound-Bindungen
    this._setupAutoUnlock();
    this._setupMenuWatchers();
    this._setupGlobalButtonSounds();
  }

  // -----------------------------------------------------------------------
  // Kompatibilitäts-Getter/-Setter für Player.ts & externe Aufrufer
  // -----------------------------------------------------------------------
  get _refuelActive() { return this._loops.refuelActive; }
  set _refuelActive(val: boolean) { this._loops.refuelActive = !!val; }
  get _refuelRunning() { return this._loops.refuelActive; }
  set _refuelRunning(val: boolean) { this._loops.refuelActive = !!val; }

  get _jetpackActive() { return this._loops.jetpackActive; }
  set _jetpackActive(val: boolean) { this._loops.jetpackActive = !!val; }
  get _jetpackRunning() { return this._loops.jetpackActive; }
  set _jetpackRunning(val: boolean) { this._loops.jetpackActive = !!val; }

  get _drillActive() { return this._loops.drillActive; }
  set _drillActive(val: boolean) { this._loops.drillActive = !!val; }
  get _drillRunning() { return this._loops.drillActive; }
  set _drillRunning(val: boolean) { this._loops.drillActive = !!val; }

  get _driveActive() { return this._loops.driveActive; }
  set _driveActive(val: boolean) { this._loops.driveActive = !!val; }
  get _driveRunning() { return this._loops.driveActive; }
  set _driveRunning(val: boolean) { this._loops.driveActive = !!val; }

  get muted() { return this.soundMuted; }
  set muted(val: boolean) { this.soundMuted = !!val; }

  /**
   * Prüft zuverlässig, ob sich das Spiel in einem Menü, Dialog, Tutorial
   * oder Pause-Zustand befindet.
   */
  isMenuOpen() {
    if (typeof document === 'undefined') return false;
    if (document.body) {
      const cls = document.body.classList;
      if (
        cls.contains('modal-open') ||
        cls.contains('tutorial-open') ||
        cls.contains('discovery-modal-open') ||
        cls.contains('menu-open') ||
        cls.contains('in-menu')
      ) {
        return true;
      }
    }
    const bModal = document.getElementById('building-modal');
    if (bModal && bModal.style && bModal.style.display && bModal.style.display !== 'none') {
      return true;
    }
    const oreBackdrop = document.getElementById('ore-info-backdrop');
    if (oreBackdrop && oreBackdrop.style && oreBackdrop.style.display && oreBackdrop.style.display !== 'none') {
      return true;
    }
    const startScreen = document.getElementById('start-screen');
    if (startScreen && startScreen.style && startScreen.style.display !== 'none' && !startScreen.classList.contains('hidden')) {
      return true;
    }
    if (typeof window !== 'undefined' && (window as any).__game && (window as any).__game.scene) {
      try {
        const scene = (window as any).__game.scene.getScene('MiningScene');
        if (scene && (scene.isPaused || scene.inStartScreen)) {
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  private _setupMenuWatchers() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const checkAndStop = () => {
      if (this.isMenuOpen()) {
        this.stopAllLoops(true);
      }
    };

    const attach = () => {
      if (!document.body) return;
      try {
        const observer = new MutationObserver(() => {
          checkAndStop();
        });
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

        const bModal = document.getElementById('building-modal');
        if (bModal) {
          observer.observe(bModal, { attributes: true, attributeFilter: ['style', 'class'] });
        }
        const oreBackdrop = document.getElementById('ore-info-backdrop');
        if (oreBackdrop) {
          observer.observe(oreBackdrop, { attributes: true, attributeFilter: ['style', 'class'] });
        }
      } catch (_) {}

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stopAllLoops();
          this.stopOverclockCharge();
          if (this.ctx && this.ctx.state === 'running') {
            this.ctx.suspend().catch(() => {});
          }
        } else if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      });
      window.addEventListener('blur', () => {
        this.stopAllLoops();
        this.stopOverclockCharge();
      });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attach);
    } else {
      attach();
    }
  }

  private _setupAutoUnlock() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.musicMuted) {
        this.startSoundtrack();
      }
      const events = ['pointerdown', 'keydown', 'touchstart', 'click'];
      events.forEach((evt) => {
        document.removeEventListener(evt, unlock, true);
        window.removeEventListener(evt, unlock, true);
      });
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'click'];
    events.forEach((evt) => {
      document.addEventListener(evt, unlock, { capture: true, passive: true });
      window.addEventListener(evt, unlock, { capture: true, passive: true });
    });
  }

  private _setupGlobalButtonSounds() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const CLICKABLE_SELECTOR = 'button, [role="button"], .btn-action, .btn-secondary, .btn-primary, .btn-danger, .btn-close, .btn-buy, .btn-slot-load, .register-tab, .tab-btn, .modal-close-btn, .clickable, .dialog-btn, .start-slot-item, .hud-btn, .action-btn';

    const handleInteraction = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || typeof target.closest !== 'function') return;
      const btn = target.closest(CLICKABLE_SELECTOR) as (HTMLElement & { disabled?: boolean; _lastSoundMs?: number }) | null;
      if (!btn) return;
      if (btn.disabled || btn.classList.contains('disabled') || btn.getAttribute('aria-disabled') === 'true') {
        return;
      }
      const now = performance.now();
      if (btn._lastSoundMs && (now - btn._lastSoundMs) < 320) return;
      btn._lastSoundMs = now;
      this.playClick();
    };

    document.addEventListener('click', handleInteraction, { capture: true, passive: true });
  }

  // -----------------------------------------------------------------------
  // AudioContext Initialisierung, Noise-Buffer & Gain-Helfer
  // -----------------------------------------------------------------------
  init() {
    if (this.initialized || this.initFailed) return;
    if (typeof window === 'undefined') return;
    let createdCtx: AudioContext | null = null;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.initFailed = true;
        return;
      }

      try {
        createdCtx = new AudioCtx({ latencyHint: 'playback' });
      } catch (_) {
        createdCtx = new AudioCtx();
      }
      const ctx = createdCtx;

      // Master Compressor gegen Clipping & Lautsprecher-Übersteuerung
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, ctx.currentTime);
      compressor.knee.setValueAtTime(10, ctx.currentTime);
      compressor.ratio.setValueAtTime(8, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);
      compressor.connect(ctx.destination);

      // Master Gain für Gesamtlautstärke
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.78, ctx.currentTime);
      masterGain.connect(compressor);

      // SFX Gain Bus
      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(this.soundMuted ? 0.0001 : Math.max(0.0001, this.sfxVolume), ctx.currentTime);
      sfxGain.connect(masterGain);

      // Music Master Gain Bus
      const musicMasterGain = ctx.createGain();
      musicMasterGain.gain.setValueAtTime(this.musicMuted ? 0.0001 : Math.max(0.0001, this.musicVolume), ctx.currentTime);
      musicMasterGain.connect(masterGain);

      this.ctx = ctx;
      this.compressor = compressor;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.musicMasterGain = musicMasterGain;
      this._generateNoiseBuffers();
      this.initialized = true;
    } catch (e) {
      // Ein einmaliger Fehler deaktiviert Audio dauerhaft: kein Retry/Leak pro Interaktion.
      this.initFailed = true;
      this.initialized = false;
      this.ctx = null;
      this.compressor = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.musicMasterGain = null;
      this._noiseBuffers = { brown: null, pink: null, white: null };
      try {
        const closePromise = createdCtx && typeof createdCtx.close === 'function' ? createdCtx.close() : null;
        if (closePromise && typeof (closePromise as Promise<void>).catch === 'function') {
          (closePromise as Promise<void>).catch(() => {});
        }
      } catch (_) {}
      console.warn('AudioContext Initialisierung fehlgeschlagen:', e);
    }
  }

  ensureContext() {
    if (!this.initialized && !this.initFailed) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        this.ctx.resume().catch(() => {});
      } catch (_) {}
    }
  }

  _makeSeamlessLoopBuffer(data: Float32Array) {
    const len = data.length;
    if (len < 4096) return;
    let mean = 0;
    for (let i = 0; i < len; i++) mean += data[i];
    mean /= len;
    let peak = 0.0001;
    for (let i = 0; i < len; i++) {
      const v = data[i] - mean;
      data[i] = v;
      const a = Math.abs(v);
      if (a > peak) peak = a;
    }
    const scale = peak > 0.9 ? (0.9 / peak) : 1.0;
    if (scale !== 1.0) {
      for (let i = 0; i < len; i++) data[i] *= scale;
    }
    const fadeLen = Math.min(2048, Math.floor(len / 8));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const idxEnd = len - fadeLen + i;
      data[idxEnd] = data[idxEnd] * (1 - t) + data[i] * t;
    }
  }

  _generateNoiseBuffers() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;

    // 1. Brown Noise
    const brownBuf = this.ctx.createBuffer(1, length, sampleRate);
    const brownData = brownBuf.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      brownData[i] = lastOut * 3.0;
    }
    this._makeSeamlessLoopBuffer(brownData);
    this._noiseBuffers.brown = brownBuf;

    // 2. Pink Noise
    const pinkBuf = this.ctx.createBuffer(1, length, sampleRate);
    const pinkData = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      pinkData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    this._makeSeamlessLoopBuffer(pinkData);
    this._noiseBuffers.pink = pinkBuf;

    // 3. White Noise
    const whiteBuf = this.ctx.createBuffer(1, length, sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = (Math.random() * 2 - 1) * 0.25;
    }
    this._noiseBuffers.white = whiteBuf;
  }

  _smoothGainTo(gainParam: AudioParam | null | undefined, target: number, timeConst = 0.03) {
    if (!gainParam || !this.ctx) return;
    const now = this.ctx.currentTime;
    const safeTarget = Math.max(0.0001, target);
    try {
      if (typeof gainParam.cancelAndHoldAtTime === 'function') {
        gainParam.cancelAndHoldAtTime(now);
      } else {
        const cur = Math.max(0.0001, gainParam.value || 0.0001);
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(cur, now);
      }
      gainParam.setTargetAtTime(safeTarget, now, Math.max(0.008, timeConst));
    } catch (_) {}
  }

  _rampGainTo(gainParam: AudioParam | null | undefined, target: number, rampSec = 0.05) {
    if (!gainParam || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      if (typeof gainParam.cancelAndHoldAtTime === 'function') {
        gainParam.cancelAndHoldAtTime(now);
      } else {
        const cur = Math.max(0.0001, gainParam.value || 0.0001);
        gainParam.cancelScheduledValues(now);
        gainParam.setValueAtTime(cur, now);
      }
      gainParam.linearRampToValueAtTime(Math.max(0.0001, target), now + Math.max(0.01, rampSec));
    } catch (_) {}
  }

  _disposeNodes(nodes: Record<string, AudioNode | null | undefined> | null) {
    if (!nodes) return;
    Object.values(nodes).forEach((node) => {
      if (!node) return;
      try { if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') (node as AudioScheduledSourceNode).stop(); } catch (_) {}
      try { if (typeof node.disconnect === 'function') node.disconnect(); } catch (_) {}
    });
  }

  createNoiseBufferSource(type: NoiseType = 'brown'): AudioBufferSourceNode | null {
    if (!this.ctx) return null;
    const buf = this._noiseBuffers[type] || this._noiseBuffers.brown;
    if (!buf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    return src;
  }

  _getNoiseBuffer(type: NoiseType = 'brown'): AudioBuffer | null {
    return this._noiseBuffers[type] || this._noiseBuffers.brown || null;
  }

  // -----------------------------------------------------------------------
  // Lautstärke & Mute-Steuerung
  // -----------------------------------------------------------------------
  toggleSoundMute() {
    this.soundMuted = !this.soundMuted;
    safeStorageSet('vein_sound_muted', this.soundMuted ? '1' : '0');
    if (this.sfxGain && this.ctx) {
      this._smoothGainTo(this.sfxGain.gain, this.soundMuted ? 0.0001 : Math.max(0.0001, this.sfxVolume), 0.035);
    }
    return this.soundMuted;
  }

  setSfxVolume(vol: number | string) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this.soundMuted = this.sfxVolume <= 0.001;
    safeStorageSet('vein_sfx_vol', String(this.sfxVolume));
    safeStorageSet('vein_sound_muted', this.soundMuted ? '1' : '0');
    if (this.sfxGain && this.ctx) {
      this._smoothGainTo(this.sfxGain.gain, this.soundMuted ? 0.0001 : this.sfxVolume, 0.03);
    }
    return this.sfxVolume;
  }

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    safeStorageSet('vein_music_muted', this.musicMuted ? '1' : '0');
    if (this.musicMasterGain && this.ctx) {
      this._smoothGainTo(this.musicMasterGain.gain, this.musicMuted ? 0.0001 : Math.max(0.0001, this.musicVolume), 0.08);
    }
    if (!this.musicMuted) {
      this.startSoundtrack();
    }
    return this.musicMuted;
  }

  setMusicVolume(vol: number | string) {
    this.musicVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this.musicMuted = this.musicVolume <= 0.001;
    safeStorageSet('vein_music_vol', String(this.musicVolume));
    safeStorageSet('vein_music_muted', this.musicMuted ? '1' : '0');
    if (this.musicMasterGain && this.ctx) {
      this._smoothGainTo(this.musicMasterGain.gain, this.musicMuted ? 0.0001 : this.musicVolume, 0.04);
    }
    if (!this.musicMuted) {
      this.startSoundtrack();
    }
    return this.musicVolume;
  }

  toggleMute() {
    return this.toggleSoundMute();
  }

  // -----------------------------------------------------------------------
  // Delegation: Vehicle & Tool Continuous Loops
  // -----------------------------------------------------------------------
  stopAllLoops(keepRefuel = false) { this._loops.stopAllLoops(keepRefuel); }
  setUfoAudioMode(enabled: boolean) { this._loops.setUfoMode(enabled); }
  startDrive() { this._loops.startDrive(); }
  stopDrive(immediate = false) { this._loops.stopDrive(immediate); }
  startJetpack() { this._loops.startJetpack(); }
  stopJetpack(immediate = false) { this._loops.stopJetpack(immediate); }
  playJetpack() { this._loops.playJetpack(); }
  startDrilling(allowOnMenu = false) { this._loops.startDrilling(allowOnMenu); }
  stopDrilling(immediate = false) { this._loops.stopDrilling(immediate); }
  stopDrill(immediate = false) { this._loops.stopDrill(immediate); }
  playDrillTick() { this._loops.playDrillTick(); }
  startRefuel() { this._loops.startRefuel(); }
  stopRefuel() { this._loops.stopRefuel(); }
  startOverclockCharge(durationSec = 7.4) { this._loops.startOverclockCharge(durationSec); }
  stopOverclockCharge() { this._loops.stopOverclockCharge(); }

  // -----------------------------------------------------------------------
  // Delegation: Core Gameplay & UI SFX
  // -----------------------------------------------------------------------
  playTileDestroy(material?: 'earth' | 'stone' | 'ore' | 'rare_ore') { this._gameplaySfx.playTileDestroy(material); }
  playRadioSquawk(connected: boolean) { this._gameplaySfx.playRadioSquawk(connected); }
  playOreCollect(rarity = 1) { this._gameplaySfx.playOreCollect(rarity); }
  playGemCollect(rarity = 1) { this._gameplaySfx.playGemCollect(rarity); }
  playClick() { this._gameplaySfx.playClick(); }
  playSeismicPing() { this._gameplaySfx.playSeismicPing(); }
  playCashCascade(itemCount = 1) { this._gameplaySfx.playCashCascade(itemCount); }
  playPurchase() { this._gameplaySfx.playPurchase(); }
  playUpgrade() { this._gameplaySfx.playUpgrade(); }
  playSmelt() { this._gameplaySfx.playSmelt(); }
  playFurnace() { this._gameplaySfx.playFurnace(); }
  playMetalClack() { this._gameplaySfx.playMetalClack(); }
  playCoalFeed() { this._gameplaySfx.playCoalFeed(); }
  playError() { this._gameplaySfx.playError(); }
  playCargoFull() { this._gameplaySfx.playCargoFull(); }
  playDamage() { this._gameplaySfx.playDamage(); }
  playCockpitAlarm() { this._gameplaySfx.playCockpitAlarm(); }
  playWeldSparks() { this._gameplaySfx.playWeldSparks(); }
  playRefuelComplete() { this._gameplaySfx.playRefuelComplete(); }

  // -----------------------------------------------------------------------
  // Delegation: Space, Explosions & Special Event SFX
  // -----------------------------------------------------------------------
  playExplosion() { this._spaceSfx.playExplosion(); }
  playSingularityCharge(durationSec = 1.05) { this._spaceSfx.playSingularityCharge(durationSec); }
  playSingularityPreFlash() { this._spaceSfx.playSingularityPreFlash(); }
  playSingularityFire() { this._spaceSfx.playSingularityFire(); }
  playCountdownBeep(step = 10) { this._spaceSfx.playCountdownBeep(step); }
  warmUpCountdownSpeech() { this._spaceSfx.warmUpCountdownSpeech(); }
  speakCountdownWord(word: string | number) { this._spaceSfx.speakCountdownWord(word); }
  stopCountdownSpeech() { this._spaceSfx.stopCountdownSpeech(); }
  playRocketLaunch() { this._spaceSfx.playRocketLaunch(); }
  playRocketLandingBurn(durationSec = 3.7) { this._spaceSfx.playRocketLandingBurn(durationSec); }
  stopRocketLandingBurn() { this._spaceSfx.stopRocketLandingBurn(); }
  playSpaceWhoosh() { this._spaceSfx.playSpaceWhoosh(); }
  playAtmosphericReentry() { this._spaceSfx.playAtmosphericReentry(); }
  playRocketTouchdown() { this._spaceSfx.playRocketTouchdown(); }
  playItemUse() { this._spaceSfx.playItemUse(); }
  playArtifactFind() { this._spaceSfx.playArtifactFind(); }
  playPneumaticDeposit() { this._spaceSfx.playPneumaticDeposit(); }
  playGeothermalRefuel() { this._spaceSfx.playGeothermalRefuel(); }

  // -----------------------------------------------------------------------
  // Delegation: Ambient & Underground Soundtrack
  // -----------------------------------------------------------------------
  startSoundtrack() { this._music.startSoundtrack(); }
  updateSoundtrack(depthMeters = 0, surfaceContext: SurfaceContext | null = null) {
    this._music.updateSoundtrack(depthMeters, surfaceContext);
  }
}

export const soundFx = new SoundManager();
