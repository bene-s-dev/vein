/**
 * SoundEffects.js
 * Professionelles, bugfreies Sound-Design mit der Web Audio API.
 *
 * Highlights:
 * - Master-Bus mit DynamicsCompressor (verhindert Übersteuern & Audio-Clipping)
 * - Auto-Resume bei Benutzerinteraktion (verhindert stummen AudioContext)
 * - Generierte Loop-Buffer (Rosa, Braun & Weiss) für Zero-Allocation-Performance
 * - Generations-basiertes State-Tracking für Fahren, Jetpack & Bohren:
 *   Kein Verschlucken, Knacken, Hängenbleiben oder Ghost-Oscillator-Leaks mehr!
 * - Audiophiler Klang: Satter Felsbruch, kristallklare Erz-Chimes, kerniger Bohrer,
 *   weicher Kettenantrieb und kraftvoller Jetpack-Schub.
 */

type NoiseType = 'brown' | 'pink' | 'white';

interface SurfaceContext {
  isMars?: boolean;
  isNight?: boolean;
  isRaining?: boolean;
}

interface DriveNodes {
  gain: GainNode;
  osc1: OscillatorNode;
  brownNoise: AudioBufferSourceNode | null;
  pinkNoise: AudioBufferSourceNode | null;
}

interface JetpackNodes {
  gain: GainNode;
  noise: AudioBufferSourceNode | null;
  brownNoise: AudioBufferSourceNode | null;
}

interface DrillNodes {
  gain: GainNode;
  motor: OscillatorNode;
  gear: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  stoneNoise: AudioBufferSourceNode | null;
}

interface RefuelNodes {
  gain: GainNode;
  pumpOsc: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  flowNoise: AudioBufferSourceNode | null;
  humOsc: OscillatorNode;
}

interface OverclockNodes {
  master: GainNode;
  mainOsc: OscillatorNode;
  humOsc: OscillatorNode;
  lfo: OscillatorNode;
}

class SoundManager {
  ctx: AudioContext | null;
  masterGain: GainNode | null;
  sfxGain: GainNode | null;
  musicMasterGain: GainNode | null;
  sfxVolume: number;
  musicVolume: number;
  compressor: DynamicsCompressorNode | null;
  initialized: boolean;
  soundMuted: boolean;
  musicMuted: boolean;

  _noiseBuffers: Record<NoiseType, AudioBuffer | null>;

  _jetpackGen: number;
  _jetpackActive: boolean;
  _jetpackNodes: JetpackNodes | null;
  _jetpackStopTimer: ReturnType<typeof setTimeout> | null;

  _drillGen: number;
  _drillActive: boolean;
  _drillNodes: DrillNodes | null;
  _drillStopTimer: ReturnType<typeof setTimeout> | null;
  _allowMenuDrill = false;

  _driveGen: number;
  _driveActive: boolean;
  _driveNodes: DriveNodes | null;
  _driveStopTimer: ReturnType<typeof setTimeout> | null;

  _refuelGen: number;
  _refuelActive: boolean;
  _refuelNodes: RefuelNodes | null;
  _refuelStopTimer: ReturnType<typeof setTimeout> | null;

  _soundtrackInitialized: boolean;
  _soundtrackDepth: number;
  _ambientGain: GainNode | null;
  _musicDelayNode: DelayNode | null = null;
  _rumbleTimer: ReturnType<typeof setTimeout> | null;
  _rumbleTimeout: ReturnType<typeof setTimeout> | null = null;
  _sequencerTimer: ReturnType<typeof setTimeout> | null = null;
  _voices: unknown[];
  _lastDepth: number;
  _lastClickMs: number;
  _lastTileDestroyMs = 0;
  _lastOreCollectMs = 0;
  _lastSoundtrackTargetGain: number;
  _lastSoundtrackUpdateMs: number;

  _surfaceInitialized = false;
  _surfaceContext: SurfaceContext = { isMars: false, isNight: false };
  _surfaceChordIdx = 0;
  _lastSurfaceTargetGain = -1;
  _surfaceGain: GainNode | null = null;
  _surfaceWindFilter: BiquadFilterNode | null = null;
  _surfaceChordTimer: ReturnType<typeof setTimeout> | null = null;
  _surfaceDetailTimer: ReturnType<typeof setTimeout> | null = null;
  _lastWindFreq: number | null = null;
  _overclockNodes: OverclockNodes | null = null;

  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicMasterGain = null;
    this.sfxVolume = 1.0;
    this.musicVolume = 1.0;
    try {
      if (typeof localStorage !== 'undefined') {
        const sv = parseFloat(localStorage.getItem('vein_sfx_vol') ?? '');
        const mv = parseFloat(localStorage.getItem('vein_music_vol') ?? '');
        if (!isNaN(sv)) this.sfxVolume = Math.max(0, Math.min(1, sv));
        if (!isNaN(mv)) this.musicVolume = Math.max(0, Math.min(1, mv));
      }
    } catch (_) {}
    this.compressor = null;
    this.initialized = false;
    this.soundMuted = false;
    this.musicMuted = false;

    // Gespeicherte Audio-Einstellungen laden
    try {
      if (typeof localStorage !== 'undefined') {
        this.soundMuted = localStorage.getItem('vein_sound_muted') === '1';
        this.musicMuted = localStorage.getItem('vein_music_muted') === '1';
      }
    } catch (_) {}

    // Buffer-Cache
    this._noiseBuffers = {
      brown: null,
      pink: null,
      white: null
    };

    // Generations-Zähler & Zustände für kontinuierliche Sounds
    this._jetpackGen = 0;
    this._jetpackActive = false;
    this._jetpackNodes = null;
    this._jetpackStopTimer = null;

    this._drillGen = 0;
    this._drillActive = false;
    this._drillNodes = null;
    this._drillStopTimer = null;

    this._driveGen = 0;
    this._driveActive = false;
    this._driveNodes = null;
    this._driveStopTimer = null;

    this._refuelGen = 0;
    this._refuelActive = false;
    this._refuelNodes = null;
    this._refuelStopTimer = null;

    // Subterranean Strings & Ambient Soundscape
    this._soundtrackInitialized = false;
    this._soundtrackDepth = 0;
    this._ambientGain = null;
    this._rumbleTimer = null;
    this._voices = [];
    this._lastDepth = 0;
    this._lastClickMs = 0;
    this._lastSoundtrackTargetGain = -1;
    this._lastSoundtrackUpdateMs = 0;

    // Auto-Unlock Listener & Globale Sound-Bindungen
    this._setupAutoUnlock();
    this._setupMenuWatchers();
    this._setupGlobalButtonSounds();
  }

  // Kompatibilitäts-Getter für Player.js
  get _refuelRunning() {
    return this._refuelActive;
  }
  set _refuelRunning(val) {
    this._refuelActive = !!val;
  }

  get _jetpackRunning() {
    return this._jetpackActive;
  }
  set _jetpackRunning(val) {
    this._jetpackActive = !!val;
  }

  get _drillRunning() {
    return this._drillActive;
  }
  set _drillRunning(val) {
    this._drillActive = !!val;
  }

  get _driveRunning() {
    return this._driveActive;
  }
  set _driveRunning(val) {
    this._driveActive = !!val;
  }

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

  /**
   * Stoppt alle kontinuierlichen Soundeffekte (Fahren, Fliegen, Bohren, Betanken)
   * sofort und ohne Knacken.
   */
  stopAllLoops(keepRefuel = false) {
    this.stopDrive(true);
    this.stopJetpack(true);
    this.stopDrill(true);
    if (!keepRefuel) {
      this.stopRefuel();
    }
  }

  _setupMenuWatchers() {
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

  _setupAutoUnlock() {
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

  _setupGlobalButtonSounds() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    // Fängt verlässlich alle interaktiven UI-Buttons im gesamten Spiel ab (Modals, Tabs, Menüs, HUD)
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

  init() {
    if (this.initialized) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx({ latencyHint: 'playback' });
      } catch (_) {
        this.ctx = new AudioCtx();
      }

      // Master Compressor gegen Clipping & Lautsprecher-Übersteuerung
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(10, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);
      this.compressor.connect(this.ctx.destination);

      // Master Gain für Gesamtlautstärke (genug Headroom gegen DAC-Clipping)
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.78, this.ctx.currentTime);
      this.masterGain.connect(this.compressor);

      // SFX Gain Bus (Soundeffekte: Bohren, Triebwerk, UI, Abbau)
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.setValueAtTime(this.soundMuted ? 0.0001 : Math.max(0.0001, this.sfxVolume), this.ctx.currentTime);
      this.sfxGain.connect(this.masterGain);

      // Music Master Gain Bus (Streicher-Soundtrack & Höhlengrollen)
      this.musicMasterGain = this.ctx.createGain();
      this.musicMasterGain.gain.setValueAtTime(this.musicMuted ? 0.0001 : Math.max(0.0001, this.musicVolume), this.ctx.currentTime);
      this.musicMasterGain.connect(this.masterGain);

      // Statische Noise-Buffer vorbereiten (2 Sekunden)
      this._generateNoiseBuffers();

      this.initialized = true;
    } catch (e) {
      console.warn('AudioContext Initialisierung fehlgeschlagen:', e);
    }
  }

  ensureContext() {
    if (!this.initialized) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _makeSeamlessLoopBuffer(data: Float32Array) {
    const len = data.length;
    if (len < 4096) return;
    // 1. DC-Offset entfernen & sauber auf [-0.92, 0.92] begrenzen (verhindert Clipping)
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
    // 2. Nahtloses Equal-Power Crossfade am Loop-Übergang (verhindert Knacken alle 2s!)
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
    const length = sampleRate * 2; // 2 Sekunden Loop

    // 1. Brown Noise (sehr tief, warmes Rumpeln)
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

    // 2. Pink Noise (angenehmes 1/f Rauschen)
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

  get muted() {
    return this.soundMuted;
  }

  set muted(val) {
    this.soundMuted = !!val;
  }

  toggleSoundMute() {
    this.soundMuted = !this.soundMuted;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('vein_sound_muted', this.soundMuted ? '1' : '0');
      }
    } catch (_) {}
    if (this.sfxGain && this.ctx) {
      this._smoothGainTo(this.sfxGain.gain, this.soundMuted ? 0.0001 : Math.max(0.0001, this.sfxVolume), 0.035);
    }
    return this.soundMuted;
  }

  setSfxVolume(vol: number | string) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    this.soundMuted = this.sfxVolume <= 0.001;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('vein_sfx_vol', String(this.sfxVolume));
        localStorage.setItem('vein_sound_muted', this.soundMuted ? '1' : '0');
      }
    } catch (_) {}
    if (this.sfxGain && this.ctx) {
      this._smoothGainTo(this.sfxGain.gain, this.soundMuted ? 0.0001 : this.sfxVolume, 0.03);
    }
    return this.sfxVolume;
  }

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('vein_music_muted', this.musicMuted ? '1' : '0');
      }
    } catch (_) {}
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
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('vein_music_vol', String(this.musicVolume));
        localStorage.setItem('vein_music_muted', this.musicMuted ? '1' : '0');
      }
    } catch (_) {}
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
  // 1. FAHREN (Persistenter, 100% knackfreier Bus – kein Node-Erstellen/Zerstören bei Richtungswechsel)
  // -----------------------------------------------------------------------
  _ensureDriveNodes() {
    if (this._driveNodes || !this.ctx || !this.sfxGain) return this._driveNodes;
    const now = this.ctx.currentTime;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(this.sfxGain);

    // 1. Sehr tiefer, dumpfer Diesel-Kolben Grundton (38 Hz, tiefpassgefiltert bei 85 Hz)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(38, now);

    const osc1Flt = this.ctx.createBiquadFilter();
    osc1Flt.type = 'lowpass';
    osc1Flt.frequency.setValueAtTime(85, now);

    const osc1Gain = this.ctx.createGain();
    osc1Gain.gain.setValueAtTime(0.35, now);

    osc1.connect(osc1Flt);
    osc1Flt.connect(osc1Gain);
    osc1Gain.connect(gain);
    osc1.start(now);

    // 2. Kettenabroll- und Schotterknirschen (nahtloses Brown + Pink Noise)
    const brownNoise = this.createNoiseBufferSource('brown');
    if (brownNoise) {
      const brownFlt = this.ctx.createBiquadFilter();
      brownFlt.type = 'bandpass';
      brownFlt.frequency.setValueAtTime(180, now);
      brownFlt.Q.setValueAtTime(0.8, now);

      const brownGain = this.ctx.createGain();
      brownGain.gain.setValueAtTime(0.45, now);

      brownNoise.connect(brownFlt);
      brownFlt.connect(brownGain);
      brownGain.connect(gain);
      brownNoise.start(now);
    }

    const pinkNoise = this.createNoiseBufferSource('pink');
    if (pinkNoise) {
      const pinkFlt = this.ctx.createBiquadFilter();
      pinkFlt.type = 'lowpass';
      pinkFlt.frequency.setValueAtTime(450, now);

      const pinkGain = this.ctx.createGain();
      pinkGain.gain.setValueAtTime(0.2, now);

      pinkNoise.connect(pinkFlt);
      pinkFlt.connect(pinkGain);
      pinkGain.connect(gain);
      pinkNoise.start(now);
    }

    this._driveNodes = { gain, osc1, brownNoise, pinkNoise };
    return this._driveNodes;
  }

  startDrive() {
    if (this.isMenuOpen()) return;
    this.ensureContext();
    if (!this.ctx) return;

    if (this._driveStopTimer) {
      clearTimeout(this._driveStopTimer);
      this._driveStopTimer = null;
    }

    const nodes = this._ensureDriveNodes();
    if (!nodes) return;
    if (this._driveActive) return;

    this._driveActive = true;
    this._smoothGainTo(nodes.gain.gain, 0.065, 0.025);
  }

  stopDrive(immediate = false) {
    if (!this._driveActive && !this._driveStopTimer) return;
    const doStop = () => {
      this._driveStopTimer = null;
      if (!this._driveActive) return;
      this._driveActive = false;
      const nodes = this._driveNodes;
      if (!nodes || !this.ctx) return;
      this._smoothGainTo(nodes.gain.gain, 0.0001, 0.022);
    };
    if (immediate) {
      if (this._driveStopTimer) {
        clearTimeout(this._driveStopTimer);
        this._driveStopTimer = null;
      }
      doStop();
    } else if (!this._driveStopTimer) {
      this._driveStopTimer = setTimeout(doStop, 55);
    }
  }

  // -----------------------------------------------------------------------
  // 2. JETPACK (Persistenter, 100% knackfreier Schubdüsen-Bus)
  // -----------------------------------------------------------------------
  _ensureJetpackNodes() {
    if (this._jetpackNodes || !this.ctx || !this.sfxGain) return this._jetpackNodes;
    const now = this.ctx.currentTime;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(this.sfxGain);

    // 1. Aerodynamisches Haupt-Rauschen (Pink Noise)
    const noise = this.createNoiseBufferSource('pink');
    const noiseFlt = this.ctx.createBiquadFilter();
    noiseFlt.type = 'lowpass';
    noiseFlt.frequency.setValueAtTime(540, now);
    noiseFlt.Q.setValueAtTime(0.7, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.42, now);

    if (noise) {
      noise.connect(noiseFlt);
      noiseFlt.connect(noiseGain);
      noiseGain.connect(gain);
      noise.start(now);
    }

    // 2. Tiefes Wummern / Schubdruck (Brown Noise)
    const brownNoise = this.createNoiseBufferSource('brown');
    const brownFlt = this.ctx.createBiquadFilter();
    brownFlt.type = 'lowpass';
    brownFlt.frequency.setValueAtTime(220, now);

    const brownGain = this.ctx.createGain();
    brownGain.gain.setValueAtTime(0.35, now);

    if (brownNoise) {
      brownNoise.connect(brownFlt);
      brownFlt.connect(brownGain);
      brownGain.connect(gain);
      brownNoise.start(now);
    }

    this._jetpackNodes = { gain, noise, brownNoise };
    return this._jetpackNodes;
  }

  startJetpack() {
    if (this.isMenuOpen()) return;
    this.ensureContext();
    if (!this.ctx) return;

    if (this._jetpackStopTimer) {
      clearTimeout(this._jetpackStopTimer);
      this._jetpackStopTimer = null;
    }

    const nodes = this._ensureJetpackNodes();
    if (!nodes) return;
    if (this._jetpackActive) return;

    this._jetpackActive = true;
    this._smoothGainTo(nodes.gain.gain, 0.085, 0.025);
  }

  stopJetpack(immediate = false) {
    if (!this._jetpackActive && !this._jetpackStopTimer) return;
    const doStop = () => {
      this._jetpackStopTimer = null;
      if (!this._jetpackActive) return;
      this._jetpackActive = false;
      const nodes = this._jetpackNodes;
      if (!nodes || !this.ctx) return;
      this._smoothGainTo(nodes.gain.gain, 0.0001, 0.022);
    };
    if (immediate) {
      if (this._jetpackStopTimer) {
        clearTimeout(this._jetpackStopTimer);
        this._jetpackStopTimer = null;
      }
      doStop();
    } else if (!this._jetpackStopTimer) {
      this._jetpackStopTimer = setTimeout(doStop, 55);
    }
  }

  playJetpack() {
    if (!this._jetpackActive) this.startJetpack();
  }

  // -----------------------------------------------------------------------
  // 3. BOHREN (Persistenter, 100% knackfreier Gesteinsfräsen-Bus)
  // -----------------------------------------------------------------------
  _ensureDrillNodes() {
    if (this._drillNodes || !this.ctx || !this.sfxGain) return this._drillNodes;
    const now = this.ctx.currentTime;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(this.sfxGain);

    // 1. Tiefer Fräskopf-Motor (Dreieckswelle)
    const motor = this.ctx.createOscillator();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(68, now);

    // 2. Zahnrad-Vibration
    const gear = this.ctx.createOscillator();
    gear.type = 'sawtooth';
    gear.frequency.setValueAtTime(136, now);
    const gearGain = this.ctx.createGain();
    gearGain.gain.setValueAtTime(0.18, now);

    // LFO für rotierenden Bohrschlag (12 Hz, sauber über lfoGain begrenzt)
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(12, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(6, now);
    lfo.connect(lfoGain);
    lfoGain.connect(motor.frequency);
    lfoGain.connect(gear.frequency);

    // 3. Authentisches, organisches Stein-Schleifen (Brown Noise durch langsam driftenden Bandpass)
    const stoneNoise = this.createNoiseBufferSource('brown');
    const stoneFlt = this.ctx.createBiquadFilter();
    stoneFlt.type = 'bandpass';
    stoneFlt.frequency.setValueAtTime(520, now);
    stoneFlt.Q.setValueAtTime(1.8, now);
    const stoneGain = this.ctx.createGain();
    stoneGain.gain.setValueAtTime(0.46, now);

    // Langsamer Filter-Drift verhindert monotones Brummen beim Dauerbohren
    const driftLfo = this.ctx.createOscillator();
    const driftGain = this.ctx.createGain();
    driftLfo.type = 'sine';
    driftLfo.frequency.setValueAtTime(0.65, now);
    driftGain.gain.setValueAtTime(95, now);
    driftLfo.connect(driftGain);
    driftGain.connect(stoneFlt.frequency);
    driftLfo.start(now);

    if (stoneNoise) {
      stoneNoise.connect(stoneFlt);
      stoneFlt.connect(stoneGain);
      stoneGain.connect(gain);
      stoneNoise.start(now);
    }

    const motorFlt = this.ctx.createBiquadFilter();
    motorFlt.type = 'lowpass';
    motorFlt.frequency.setValueAtTime(320, now);

    motor.connect(motorFlt);
    gear.connect(gearGain);
    gearGain.connect(motorFlt);
    motorFlt.connect(gain);

    motor.start(now);
    gear.start(now);
    lfo.start(now);

    this._drillNodes = { gain, motor, gear, lfo, lfoGain, stoneNoise };
    return this._drillNodes;
  }

  startDrilling(allowOnMenu = false) {
    if (!allowOnMenu && this.isMenuOpen()) return;
    this.ensureContext();
    if (!this.ctx) return;

    if (this._drillStopTimer) {
      clearTimeout(this._drillStopTimer);
      this._drillStopTimer = null;
    }

    this._allowMenuDrill = !!allowOnMenu;
    const nodes = this._ensureDrillNodes();
    if (!nodes) return;
    if (this._drillActive) return;

    this._drillActive = true;
    this._smoothGainTo(nodes.gain.gain, 0.08, 0.02);
  }

  stopDrilling(immediate = false) {
    this._allowMenuDrill = false;
    if (!this._drillActive && !this._drillStopTimer) return;
    const doStop = () => {
      this._drillStopTimer = null;
      if (!this._drillActive) return;
      this._drillActive = false;
      const nodes = this._drillNodes;
      if (!nodes || !this.ctx) return;
      this._smoothGainTo(nodes.gain.gain, 0.0001, 0.02);
    };
    if (immediate) {
      if (this._drillStopTimer) {
        clearTimeout(this._drillStopTimer);
        this._drillStopTimer = null;
      }
      doStop();
    } else if (!this._drillStopTimer) {
      this._drillStopTimer = setTimeout(doStop, 55);
    }
  }

  stopDrill(immediate = false) {
    this.stopDrilling(immediate);
  }

  playDrillTick() {
    if (!this._drillActive) this.startDrilling();
  }

  // -----------------------------------------------------------------------
  // 4. BLOCKZERSTÖRUNG (Satter Felsbruch + knackiger Stein-Crunch mit Pitch-Variation)
  // -----------------------------------------------------------------------
  playTileDestroy() {
    if (this.muted) return;
    const nowPerf = performance.now();
    if (this._lastTileDestroyMs && (nowPerf - this._lastTileDestroyMs) < 48) return;
    this._lastTileDestroyMs = nowPerf;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Zufällige ±12% Pitch-Variation, damit nicht jeder Block identisch klingt
    const pitchVar = 0.88 + Math.random() * 0.24;

    // A) Bässe & Wucht (Thump mit 4ms knackfreiem Attack)
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(118 * pitchVar, now);
    boom.frequency.exponentialRampToValueAtTime(34 * pitchVar, now + 0.16);

    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    boom.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boom.start(now);
    boom.stop(now + 0.19);
    boom.onended = () => {
      try { boom.disconnect(); boomGain.disconnect(); } catch (_) {}
    };

    // B) Schutt & Bruch-Splitter (Brown Noise Burst)
    const noise = this.createNoiseBufferSource('brown');
    if (noise) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(620 * pitchVar, now);
      flt.frequency.exponentialRampToValueAtTime(95, now + 0.19);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.20, now + 0.004);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);

      noise.connect(flt);
      flt.connect(noiseGain);
      noiseGain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.21);
      noise.onended = () => {
        try { noise.disconnect(); flt.disconnect(); noiseGain.disconnect(); } catch (_) {}
      };
    }

    // C) Kurzer, knackiger Gesteins-Crunch (24ms hoher Splitter-Impuls)
    const crunch = this.createNoiseBufferSource('white');
    if (crunch) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 * pitchVar, now);
      bp.Q.setValueAtTime(2.2, now);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.085, now + 0.002);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      crunch.connect(bp);
      bp.connect(cGain);
      cGain.connect(this.sfxGain);
      crunch.start(now);
      crunch.stop(now + 0.032);
      crunch.onended = () => {
        try { crunch.disconnect(); bp.disconnect(); cGain.disconnect(); } catch (_) {}
      };
    }
  }

  // -----------------------------------------------------------------------
  // 5. ERZ / KRISTALL AUFSAMMELN (Harmonische Mineral-Chimes ohne Combo-Leiern)
  // -----------------------------------------------------------------------
  playOreCollect(rarity = 1) {
    if (this.muted) return;
    const nowPerf = performance.now();
    if (this._lastOreCollectMs && (nowPerf - this._lastOreCollectMs) < 45) return;
    this._lastOreCollectMs = nowPerf;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;

    // Harmonische Tonleiter (C-Dur Pentatonik nach Seltenheit 1..5)
    const scale = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];
    const r = Math.max(1, Math.min(5, Math.round(rarity || 1)));
    const baseIndex = Math.min(scale.length - 2, r - 1);
    const f1 = scale[baseIndex];
    const f2 = scale[baseIndex + 1];

    // Primärton (klarer Sinus)
    const osc1 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f1, now);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.11, now + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc1.connect(gain1);
    gain1.connect(this.sfxGain);
    osc1.start(now);
    osc1.stop(now + 0.23);
    osc1.onended = () => {
      try { osc1.disconnect(); gain1.disconnect(); } catch (_) {}
    };

    // Sekundärton (zarte Glocken-Oberwelle 32ms verzögert)
    const osc2 = this.ctx.createOscillator();
    const gain2 = this.ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f2, now + 0.032);
    gain2.gain.setValueAtTime(0.0001, now + 0.032);
    gain2.gain.linearRampToValueAtTime(0.075, now + 0.037);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc2.connect(gain2);
    gain2.connect(this.sfxGain);
    osc2.start(now + 0.032);
    osc2.stop(now + 0.27);
    osc2.onended = () => {
      try { osc2.disconnect(); gain2.disconnect(); } catch (_) {}
    };

    // 3. Kristall-Sparkle-Ton bei seltenen Erzen (Gold, Smaragd, Diamant, Mars-Kerne...)
    if (r >= 3) {
      const osc3 = this.ctx.createOscillator();
      const gain3 = this.ctx.createGain();
      osc3.type = 'triangle';
      osc3.frequency.setValueAtTime(f2 * 1.5, now + 0.068);
      gain3.gain.setValueAtTime(0.0001, now + 0.068);
      gain3.gain.linearRampToValueAtTime(0.048, now + 0.074);
      gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc3.connect(gain3);
      gain3.connect(this.sfxGain);
      osc3.start(now + 0.068);
      osc3.stop(now + 0.35);
      osc3.onended = () => {
        try { osc3.disconnect(); gain3.disconnect(); } catch (_) {}
      };
    }
  }

  playGemCollect(rarity = 1) {
    this.playOreCollect(rarity);
  }

  // -----------------------------------------------------------------------
  // 6. UI KLICK (Sehr dezent, weich & unaufdringlich)
  // -----------------------------------------------------------------------
  playClick() {
    if (this.muted) return;
    const nowMs = performance.now();
    if (this._lastClickMs && (nowMs - this._lastClickMs) < 120) return;
    this._lastClickMs = nowMs;

    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.015);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.018);
      osc.onended = () => {
        try { osc.disconnect(); gain.disconnect(); } catch (_) {}
      };
    } catch (_) {}
  }

  // -----------------------------------------------------------------------
  // 7. KAUF / DEPOT-EINLAGERUNG (Zweiklang "Ka-Ching" Tech)
  // -----------------------------------------------------------------------
  /**
   * Tiefer, kristallklarer Seismik-/Sonar-Ping für den Untertage-Scan.
   */
  playSeismicPing() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // 1. Sub-Impuls (seismischer Bodenstoß, satt & tief)
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.24, now + 0.01);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    sub.connect(subG);
    subG.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.34);

    // 2. Tiefer, ruhiger Untertage-Sonar-Ping (460Hz -> 340Hz)
    const ping = this.ctx.createOscillator();
    const pingG = this.ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(460, now + 0.02);
    ping.frequency.exponentialRampToValueAtTime(340, now + 0.78);
    pingG.gain.setValueAtTime(0.0001, now + 0.02);
    pingG.gain.linearRampToValueAtTime(0.11, now + 0.035);
    pingG.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
    ping.connect(pingG);
    pingG.connect(this.sfxGain);
    ping.start(now + 0.02);
    ping.stop(now + 0.88);
  }

  /**
   * Warmer, satter Kassen-/Gutschrift-Sound beim Verkaufen (tief, klar, niemals schrill).
   */
  playCashCascade(itemCount = 1) {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // 1. Kurzer, satter mechanischer Kassen-Klack (tief & trocken)
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(190, now);
    clickOsc.frequency.exponentialRampToValueAtTime(75, now + 0.045);
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.14, now + 0.004);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    clickOsc.connect(clickGain);
    clickGain.connect(sfxGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.06);

    // 2. Warmer, aufsteigender Dur-Akkord im angenehmen Mittelbereich (E4 -> A4 -> C#5 -> E5)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1350, now);
    lp.connect(sfxGain);

    const notes = itemCount >= 4 ? [329.63, 440.0, 554.37, 659.25] : [392.0, 523.25];
    notes.forEach((freq, i) => {
      const t = now + 0.035 + i * 0.062;
      const isLast = i === notes.length - 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const peak = isLast ? 0.13 : 0.085;
      const dur = isLast ? 0.34 : 0.16;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(gain);
      gain.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    });
  }

  playPurchase() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const notes = [659.25, 880.00, 1174.66]; // E5 -> A5 -> D6

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + i * 0.045;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.09, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.22);

      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(startTime);
      osc.stop(startTime + 0.22);
    });
  }

  // -----------------------------------------------------------------------
  // 8. MODUL-UPGRADE / FORSCHUNG (Triumphaler Level-Up Akkord)
  // -----------------------------------------------------------------------
  playUpgrade() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Aufsteigender Dur-7 Akkord (C5 - E5 - G5 - C6)
    const chord = [523.25, 659.25, 783.99, 1046.50];

    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + i * 0.055;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.12, startTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.38);

      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(startTime);
      osc.stop(startTime + 0.38);
    });
  }

  // -----------------------------------------------------------------------
  // 9. SCHMELZOFEN & FERTIGUNG (Harmonischer Amboss-Chime / Fertig-Klang)
  // -----------------------------------------------------------------------
  playSmelt() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // 1. Feiner Amboss-Anschlag (kurzer Klopfton)
    const tap = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tap.type = 'triangle';
    tap.frequency.setValueAtTime(520, now);
    tap.frequency.exponentialRampToValueAtTime(240, now + 0.04);
    tapGain.gain.setValueAtTime(0.08, now);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    tap.connect(tapGain);
    tapGain.connect(sfxGain);
    tap.start(now);
    tap.stop(now + 0.05);

    // 2. Warmer, harmonischer Metall-Zweiklang (A5 -> E6) mit kristallklarem Ausklingen
    const tones = [
      { freq: 880.00, delay: 0, gain: 0.07, decay: 0.28 },      // Vorstufe A5
      { freq: 1318.51, delay: 0.05, gain: 0.11, decay: 0.50 },  // Glanzton E6 (Quinte)
      { freq: 2637.02, delay: 0.05, gain: 0.035, decay: 0.32 }  // Kristalliner Oberton E7 (Oktave)
    ];

    tones.forEach(({ freq, delay, gain, decay }) => {
      const startTime = now + delay;
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      oscGain.gain.setValueAtTime(gain, startTime);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

      osc.connect(oscGain);
      oscGain.connect(sfxGain);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.02);
    });
  }

  // -----------------------------------------------------------------------
  // 10. OFEN / BRENNKAMMER (Feuerstoss)
  // -----------------------------------------------------------------------
  playFurnace() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const fire = this.createNoiseBufferSource('brown');
    if (fire) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(320, now);
      flt.frequency.linearRampToValueAtTime(580, now + 0.25);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      fire.connect(flt);
      flt.connect(gain);
      gain.connect(this.sfxGain);
      fire.start(now);
      fire.stop(now + 0.26);
    }
  }

  // Schwerer metallischer Register-/Schalter-Klack für die Fabrik-Konsole
  playMetalClack() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.055);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    const click = this.createNoiseBufferSource('white');
    if (click) {
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.setValueAtTime(2.4, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      click.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.sfxGain);
      click.start(now);
      click.stop(now + 0.04);
    }
  }

  // Kohle nachlegen + kurzes Zischen/Aufflammen in der Brennkammer
  playCoalFeed() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Dumpfer Klappen-Schlag
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    tGain.gain.setValueAtTime(0.16, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    thud.connect(tGain);
    tGain.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.1);

    // Kurzes Aufflammen / Zischen
    const hiss = this.createNoiseBufferSource('pink');
    if (hiss) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(700, now + 0.02);
      flt.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
      const hGain = this.ctx.createGain();
      hGain.gain.setValueAtTime(0.001, now);
      hGain.gain.linearRampToValueAtTime(0.09, now + 0.05);
      hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      hiss.connect(flt);
      flt.connect(hGain);
      hGain.connect(this.sfxGain);
      hiss.start(now);
      hiss.stop(now + 0.25);
    }
  }

  // -----------------------------------------------------------------------
  // 11. FEHLER / WARNUNG (Sanfter Tech-Doppelton)
  // -----------------------------------------------------------------------
  playError() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(160, now + 0.08);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (_) {}
    };
  }

  // -----------------------------------------------------------------------
  // 11b. LADERAUM VOLL / ERZ VERFÄLLT (Dezenter, klar erkennbarer Doppelton)
  // -----------------------------------------------------------------------
  playCargoFull() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Zwei warme, abfallende Töne (G4 -> C4) – deutlich hörbar, aber nicht aufdringlich
    const steps = [
      { freq: 392.0, offset: 0.0, dur: 0.09, vol: 0.12 },
      { freq: 261.63, offset: 0.095, dur: 0.14, vol: 0.13 }
    ];

    steps.forEach(({ freq, offset, dur, vol }) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(900, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(flt);
      flt.connect(gain);
      gain.connect(sfxGain);

      osc.start(t);
      osc.stop(t + dur + 0.015);

      osc.onended = () => {
        try { osc.disconnect(); flt.disconnect(); gain.disconnect(); } catch (_) {}
      };
    });
  }

  // -----------------------------------------------------------------------
  // 12. SCHADEN (Karosserie-Aufprall / Kratzen)
  // -----------------------------------------------------------------------
  playDamage() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;

    const clank = this.ctx.createOscillator();
    const clankGain = this.ctx.createGain();
    clank.type = 'sawtooth';
    clank.frequency.setValueAtTime(140, now);
    clank.frequency.exponentialRampToValueAtTime(40, now + 0.14);

    clankGain.gain.setValueAtTime(0.16, now);
    clankGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    clank.connect(clankGain);
    clankGain.connect(this.sfxGain);
    clank.start(now);
    clank.stop(now + 0.14);
  }

  // -----------------------------------------------------------------------
  // 13. COCKPIT TANKALARM / RÜCKKEHR-WARNUNG (Harmonischer Sci-Fi Bordcomputer Chime)
  // -----------------------------------------------------------------------
  playCockpitAlarm() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // Zwei edle, melodische Chime-Impulse (E5 -> B5, Quinte aufsteigend)
    // Klingt wie ein moderner Raumschiff-Bordcomputer: klar verständlich, elegant & wohlklingend
    const pulses = [
      { freq: 659.25, timeOffset: 0.0 },  // E5
      { freq: 987.77, timeOffset: 0.16 }  // B5
    ];

    pulses.forEach(({ freq, timeOffset }) => {
      const t = now + timeOffset;
      const duration = 0.28;

      // 1. Warmer Grundton (Kombination aus Sine und weichem Triangle)
      const osc = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const subTone = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      // Zweiter Oszillator für sanften Glocken-Oberton (Oktave + dezente Schwebung)
      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(freq * 2, t);

      // Sub-Ton für akustische Fülle im Cockpit (eine Oktave tiefer)
      subTone.type = 'sine';
      subTone.frequency.setValueAtTime(freq * 0.5, t);

      // Warmer Tiefpassfilter, nimmt jegliche scharfe Härte
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);
      filter.frequency.exponentialRampToValueAtTime(1400, t + duration);
      filter.Q.setValueAtTime(1.5, t);

      // Glockenartige Hüllkurve: Knackfreier 5ms Attack, langes warmes Ausklingen
      noteGain.gain.setValueAtTime(0.0001, t);
      noteGain.gain.linearRampToValueAtTime(0.18, t + 0.006);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      osc.connect(filter);
      oscHarmonic.connect(filter);
      subTone.connect(filter);
      filter.connect(noteGain);
      noteGain.connect(sfxGain);

      osc.start(t);
      oscHarmonic.start(t);
      subTone.start(t);

      const stopT = t + duration + 0.02;
      osc.stop(stopT);
      oscHarmonic.stop(stopT);
      subTone.stop(stopT);
    });
  }

  // -----------------------------------------------------------------------
  // 14. SCHWEISSEN (Lichtbogen-Zischen & Knistern)
  // -----------------------------------------------------------------------
  playWeldSparks() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const noise = this.createNoiseBufferSource('pink');
    if (noise) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2200 + (Math.random() - 0.5) * 800, now);
      flt.Q.setValueAtTime(3.5, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      noise.connect(flt);
      flt.connect(gain);
      gain.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 0.09);
    }
  }

  // -----------------------------------------------------------------------
  // 15. BETANKUNG (Persistenter, 100% knackfreier Pumpen-Bus)
  // -----------------------------------------------------------------------
  _ensureRefuelNodes() {
    if (this._refuelNodes || !this.ctx || !this.sfxGain) return this._refuelNodes;
    const now = this.ctx.currentTime;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(this.sfxGain);

    // 1. Sanfter Niederfrequenz-Pumpen-Puls (52 Hz Dreieckswelle)
    const pumpOsc = this.ctx.createOscillator();
    pumpOsc.type = 'triangle';
    pumpOsc.frequency.setValueAtTime(52, now);

    const pumpFlt = this.ctx.createBiquadFilter();
    pumpFlt.type = 'lowpass';
    pumpFlt.frequency.setValueAtTime(140, now);

    const pumpGain = this.ctx.createGain();
    pumpGain.gain.setValueAtTime(0.55, now);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.8, now);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(0.15, now);
    lfo.connect(lfoGain);
    lfoGain.connect(pumpGain.gain);

    pumpOsc.connect(pumpFlt);
    pumpFlt.connect(pumpGain);
    pumpGain.connect(gain);
    pumpOsc.start(now);
    lfo.start(now);

    // 2. Flüssigkeits-Durchfluss im Schlauch (Pink Noise)
    const flowNoise = this.createNoiseBufferSource('pink');
    if (flowNoise) {
      const flowFlt = this.ctx.createBiquadFilter();
      flowFlt.type = 'bandpass';
      flowFlt.frequency.setValueAtTime(480, now);
      flowFlt.Q.setValueAtTime(1.6, now);

      const flowGain = this.ctx.createGain();
      flowGain.gain.setValueAtTime(0.48, now);

      flowNoise.connect(flowFlt);
      flowFlt.connect(flowGain);
      flowGain.connect(gain);
      flowNoise.start(now);
    }

    // 3. Dezenter Lade-Summton (176 Hz)
    const humOsc = this.ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.setValueAtTime(176, now);
    const humGain = this.ctx.createGain();
    humGain.gain.setValueAtTime(0.18, now);
    humOsc.connect(humGain);
    humGain.connect(gain);
    humOsc.start(now);

    this._refuelNodes = { gain, pumpOsc, lfo, lfoGain, flowNoise, humOsc };
    return this._refuelNodes;
  }

  startRefuel() {
    if (this.isMenuOpen()) return;
    this.ensureContext();
    if (!this.ctx) return;

    const nodes = this._ensureRefuelNodes();
    if (!nodes) return;
    if (this._refuelActive) return;

    this._refuelActive = true;
    const now = this.ctx.currentTime;
    nodes.gain.gain.setTargetAtTime(0.16, now, 0.03);
  }

  stopRefuel() {
    if (!this._refuelActive) return;
    this._refuelActive = false;
    const nodes = this._refuelNodes;
    if (!nodes || !this.ctx) return;

    const now = this.ctx.currentTime;
    nodes.gain.gain.setTargetAtTime(0, now, 0.025);
  }

  playRefuelComplete() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Harmonischer Aufwärts-Doppelakkord (C6 1046.5 Hz -> E6 1318.5 Hz) als klares "Voll!"-Signal
    const tones = [
      { freq: 1046.50, delay: 0.0, gain: 0.09, decay: 0.22 },
      { freq: 1318.51, delay: 0.08, gain: 0.12, decay: 0.35 }
    ];

    tones.forEach(({ freq, delay, gain: vol, decay }) => {
      const startTime = now + delay;
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      oscGain.gain.setValueAtTime(vol, startTime);
      oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

      osc.connect(oscGain);
      oscGain.connect(sfxGain);
      osc.start(startTime);
      osc.stop(startTime + decay + 0.02);
    });
  }

  playExplosion() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Tiefer Sinus-Sub-Drop
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 0.5);

    oscGain.gain.setValueAtTime(0.35, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.65);

    // Weißes/Braunes Rauschen für Detonationsschock
    const src = this.createNoiseBufferSource('brown') || this.createNoiseBufferSource('white');
    if (src) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.linearRampToValueAtTime(120, now + 0.6);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.4, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.65);
    }
  }

  /**
   * Authentischer Mission-Control-Countdown-Beep (step: 10..1, 0 = Ignition).
   */
  playCountdownBeep(step = 10) {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const isFinalThree = step <= 3 && step >= 1;
    const isIgnition = step === 0;

    // 1. Mission-Control Telemetrie-Ton (NASA Quindar-Stil)
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isIgnition ? 'triangle' : 'sine';
    const freq = isIgnition ? 1318.5 : (isFinalThree ? 1046.5 : 880);
    const dur = isIgnition ? 0.34 : (isFinalThree ? 0.14 : 0.10);

    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isIgnition ? 0.16 : 0.095, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // 2. Bei 3, 2, 1: Tiefes Triebwerks-Vorwärm-Grollen aufbauen
    if (isFinalThree || isIgnition) {
      const rumble = this.createNoiseBufferSource('brown');
      if (rumble) {
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(isIgnition ? 340 : (140 + (4 - step) * 45), now);
        const rg = this.ctx.createGain();
        const peak = isIgnition ? 0.32 : (0.08 + (4 - step) * 0.04);
        const rDur = isIgnition ? 0.65 : 0.45;
        rg.gain.setValueAtTime(0.0001, now);
        rg.gain.linearRampToValueAtTime(peak, now + 0.06);
        rg.gain.exponentialRampToValueAtTime(0.0001, now + rDur);
        rumble.connect(lp);
        lp.connect(rg);
        rg.connect(this.sfxGain);
        rumble.start(now);
        rumble.stop(now + rDur + 0.03);
      }
    }
  }

  /**
   * Spricht ein einzelnes englisches Countdown-Wort über die Web Speech API (NASA Mission Control).
   */
  speakCountdownWord(word: string | number) {
    if (this.muted) return;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const utt = new SpeechSynthesisUtterance(String(word));
      utt.lang = 'en-US';
      utt.rate = word === 'Ignition!' ? 0.92 : 0.98;
      utt.pitch = 0.84;
      utt.volume = 0.92;
      const voices = synth.getVoices ? synth.getVoices() : [];
      const enVoice = voices.find(v => /en[-_]US/i.test(v.lang) && /Daniel|Alex|Aaron|Fred|Google US English|Samantha/i.test(v.name))
        || voices.find(v => /^en/i.test(v.lang));
      if (enVoice) utt.voice = enVoice;
      synth.speak(utt);
    } catch (_) {}
  }

  stopCountdownSpeech() {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  playRocketLaunch() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Kraftvolles Triebwerks-Grollen (Sub-Bass + ansteigendes Brummen)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(45, now);
    subOsc.frequency.linearRampToValueAtTime(85, now + 3.0);

    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(120, now);
    subFilter.frequency.linearRampToValueAtTime(320, now + 2.5);

    subGain.gain.setValueAtTime(0.01, now);
    subGain.gain.linearRampToValueAtTime(0.35, now + 0.8);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(this.sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 3.6);

    // Braunes Triebwerks-Rauschen (Feuerstrahl)
    const src = this.createNoiseBufferSource('brown') || this.createNoiseBufferSource('white');
    if (src) {
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(250, now);
      nFilter.frequency.linearRampToValueAtTime(600, now + 2.5);
      nFilter.Q.value = 1.2;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.02, now);
      nGain.gain.linearRampToValueAtTime(0.45, now + 0.7);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);

      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 3.6);
    }
  }

  playSpaceWhoosh() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.8);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.8);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.25, now + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  playAtmosphericReentry() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const src = this.createNoiseBufferSource('brown') || this.createNoiseBufferSource('white');
    if (src) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, now);
      filter.frequency.linearRampToValueAtTime(180, now + 2.2);
      filter.Q.value = 2.0;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 2.5);
    }
  }

  playRocketTouchdown() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Tiefer Rumpel-Impuls
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.45);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.52);

    // Druckluft-Zischen (Pneumatische Landestützen)
    const src = this.createNoiseBufferSource('white');
    if (src) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1200, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.65);
    }
  }

  _getNoiseBuffer(type: NoiseType = 'brown'): AudioBuffer | null {
    return this._noiseBuffers[type] || this._noiseBuffers.brown || null;
  }

  playItemUse() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playArtifactFind() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Mystischer, erhabener Akkord (C5, G5, C6)
    const freqs = [523.25, 783.99, 1046.50];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0.16, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.6);

      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.65);
    });
  }

  playPneumaticDeposit() {
    if (this.muted) return;
    this.ensureContext();
    const ctx = this.ctx;
    const sfxGain = this.sfxGain;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // 1. Zischender Druckluft-Saugsound (Bandpass-Rauschen swept nach oben)
    const noise = this.createNoiseBufferSource('pink') || this.createNoiseBufferSource('white');
    if (noise) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(350, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.35);
      filter.Q.value = 3.5;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.35, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(sfxGain);
      noise.start(now);
      noise.stop(now + 0.5);
    }

    // 2. Befriedigender pneumatischer "Plop/Ding"-Bestätigungston (Aufsteigende Quinte)
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.15 + i * 0.1);

      gain.gain.setValueAtTime(0.2, now + 0.15 + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15 + i * 0.1 + 0.3);

      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(now + 0.15 + i * 0.1);
      osc.stop(now + 0.15 + i * 0.1 + 0.35);
    });
  }

  playGeothermalRefuel() {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    // Warmer harmonischer Erdwärme-Ladeton (Sinus 160Hz mit Phasing)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.4);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }
  // -----------------------------------------------------------------------
  // UNTERTAGE SOUNDTRACK: Echte musikalische Streicher (Celli, Bratschen, Bässe) & Melodielinien
  // -----------------------------------------------------------------------
  _initSoundtrack() {
    if (this._soundtrackInitialized || !this.ctx || !this.masterGain || !this.musicMasterGain) return;
    this._soundtrackInitialized = true;

    try {
      // Übergeordneter Musik-Bus mit Fader
      this._ambientGain = this.ctx.createGain();
      this._ambientGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

      // Warmer Streicher-Master-Filter mit leichter Resonanz (verhindert scharfe Höhen, simuliert Holzresonanzkörper)
      const celloBodyFilter = this.ctx.createBiquadFilter();
      celloBodyFilter.type = 'lowpass';
      celloBodyFilter.frequency.setValueAtTime(1400, this.ctx.currentTime);
      celloBodyFilter.Q.setValueAtTime(1.8, this.ctx.currentTime);

      // Reverb-artiger sanfter Raumklang (Feedback Delay für weite Kathedralen-/Höhlen-Akustik)
      const delayNode = this.ctx.createDelay(1.2);
      delayNode.delayTime.setValueAtTime(0.48, this.ctx.currentTime);
      const feedbackGain = this.ctx.createGain();
      feedbackGain.gain.setValueAtTime(0.38, this.ctx.currentTime);
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(800, this.ctx.currentTime);

      delayNode.connect(delayFilter);
      delayFilter.connect(feedbackGain);
      feedbackGain.connect(delayNode);
      delayFilter.connect(this._ambientGain);

      this._ambientGain.connect(celloBodyFilter);
      celloBodyFilter.connect(this.musicMasterGain);

      this._musicDelayNode = delayNode;

      // Startet die musikalische Partitur-Schleife (Orchestrierte Akkordfolgen & sanfte Cello-Soli)
      this._startMusicSequencer();

      // Kontinuierliches, unregelmäßiges Fels- und Höhlengrollen
      this._scheduleNextRumble();

      // Oberflächen-Atmosphäre (sanfter Wind + Natur/Mars-Details + warme Home-Base-Klänge)
      this._initSurfaceAmbience();
    } catch (err) {
      console.warn('Soundtrack-Initialisierung fehlgeschlagen:', err);
    }
  }

  /**
   * Initialisiert den Oberflächen-Audio-Bus (Wind-Brise, Tag/Nacht/Mars-Details & warme Home-Base-Akkorde).
   * Hängt direkt an musicMasterGain (wird über den Musik-Schalter mitgesteuert).
   */
  _initSurfaceAmbience() {
    if (!this.ctx || !this.musicMasterGain || this._surfaceInitialized) return;
    this._surfaceInitialized = true;
    this._surfaceContext = { isMars: false, isNight: false };
    this._surfaceChordIdx = 0;
    this._lastSurfaceTargetGain = -1;

    try {
      this._surfaceGain = this.ctx.createGain();
      this._surfaceGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this._surfaceGain.connect(this.musicMasterGain);

      // 1. Weiche Pink-Noise-Wind-Brise (4s geloopte Textur, minimalste CPU-Last)
      const sampleRate = this.ctx.sampleRate;
      const len = sampleRate * 4;
      const noiseBuf = this.ctx.createBuffer(1, len, sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
      this._makeSeamlessLoopBuffer(data);

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      this._surfaceWindFilter = this.ctx.createBiquadFilter();
      this._surfaceWindFilter.type = 'bandpass';
      this._surfaceWindFilter.frequency.setValueAtTime(420, this.ctx.currentTime);
      this._surfaceWindFilter.Q.setValueAtTime(1.2, this.ctx.currentTime);

      // Langsame Brise-Modulation (0.11 Hz)
      const windLfo = this.ctx.createOscillator();
      const windLfoGain = this.ctx.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.11, this.ctx.currentTime);
      windLfoGain.gain.setValueAtTime(110, this.ctx.currentTime);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(this._surfaceWindFilter.frequency);

      const windGain = this.ctx.createGain();
      windGain.gain.setValueAtTime(0.075, this.ctx.currentTime);

      windSrc.connect(this._surfaceWindFilter);
      this._surfaceWindFilter.connect(windGain);
      windGain.connect(this._surfaceGain);

      windSrc.start();
      windLfo.start();

      // 2. Sanfte, warme Home-Base-Klänge & Natur-/Mars-Details planen
      this._scheduleSurfaceChord();
      this._scheduleSurfaceDetail();
    } catch (err) {
      console.warn('Oberflächen-Atmosphäre fehlgeschlagen:', err);
    }
  }

  _playSurfacePadNote(freq: number, startTime: number, duration: number, peakGain = 0.045) {
    if (!this.ctx || !this._surfaceGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime); // zarter Oberton

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, startTime);
    lp.frequency.exponentialRampToValueAtTime(420, startTime + duration);

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.85, startTime);
    g2.gain.setValueAtTime(0.15, startTime);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(env);
    env.connect(this._surfaceGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
    osc1.onended = () => {
      try { osc1.disconnect(); osc2.disconnect(); g1.disconnect(); g2.disconnect(); lp.disconnect(); env.disconnect(); } catch (_) {}
    };
  }

  _scheduleSurfaceChord() {
    const delayMs = 5200 + Math.random() * 2800;
    this._surfaceChordTimer = setTimeout(() => {
      try {
        const atSurface = (this._lastDepth || 0) <= 0.5;
        if (!this.muted && !this.musicMuted && atSurface && this.ctx && this._surfaceGain && this.ctx.state === 'running') {
          const isMars = !!this._surfaceContext?.isMars;
          // Warme, beruhigende "Zuhause"-Akkorde (Erde: Cadd9 -> Fmaj7 -> Am7 -> G6; Mars: sphärischer)
          const earthChords = [
            [261.63, 329.63, 392.00, 587.33], // Cadd9
            [174.61, 261.63, 329.63, 440.00], // Fmaj7
            [220.00, 261.63, 329.63, 392.00], // Am7
            [196.00, 293.66, 329.63, 493.88]  // G6
          ];
          const marsChords = [
            [146.83, 220.00, 261.63, 329.63], // Dm9
            [116.54, 174.61, 220.00, 293.66], // Bbmaj7
            [130.81, 196.00, 220.00, 329.63]  // C6
          ];
          const seq = isMars ? marsChords : earthChords;
          const chord = seq[this._surfaceChordIdx % seq.length];
          this._surfaceChordIdx++;

          const now = this.ctx.currentTime + 0.05;
          chord.forEach((f, idx) => {
            this._playSurfacePadNote(f, now + idx * 0.24, 4.4, idx === 0 ? 0.058 : 0.044);
          });
        }
      } catch (_) {}
      this._scheduleSurfaceChord();
    }, delayMs);
  }

  _scheduleSurfaceDetail() {
    const delayMs = 4200 + Math.random() * 5200;
    this._surfaceDetailTimer = setTimeout(() => {
      try {
        const atSurface = (this._lastDepth || 0) <= 0.5;
        if (!this.muted && !this.musicMuted && atSurface && this.ctx && this._surfaceGain && this.ctx.state === 'running') {
          const now = this.ctx.currentTime + 0.03;
          const isMars = !!this._surfaceContext?.isMars;
          const isNight = !!this._surfaceContext?.isNight;

          if (isMars) {
            // Leiser, sphärischer Mars-Funk-/Kuppel-Impuls
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.018, now + 0.06);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
            osc.connect(g);
            g.connect(this._surfaceGain);
            osc.start(now);
            osc.stop(now + 1.15);
            osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
          } else if (isNight) {
            // Dezentes Grillen-Zirpen in der Ferne (3 kurze Pulse)
            for (let p = 0; p < 3; p++) {
              const t = now + p * 0.11;
              const osc = this.ctx.createOscillator();
              const g = this.ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(4150 + Math.random() * 180, t);
              g.gain.setValueAtTime(0.0001, t);
              g.gain.linearRampToValueAtTime(0.009, t + 0.015);
              g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
              osc.connect(g);
              g.connect(this._surfaceGain);
              osc.start(t);
              osc.stop(t + 0.08);
              osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
            }
          } else {
            // Zarter, ferner Vogel-Doppelzwitscher am Tag
            const baseF = 2400 + Math.random() * 750;
            for (let c = 0; c < 2; c++) {
              const t = now + c * 0.17;
              const osc = this.ctx.createOscillator();
              const g = this.ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(baseF, t);
              osc.frequency.exponentialRampToValueAtTime(baseF * (c === 0 ? 1.28 : 0.88), t + 0.11);
              g.gain.setValueAtTime(0.0001, t);
              g.gain.linearRampToValueAtTime(0.014, t + 0.02);
              g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
              osc.connect(g);
              g.connect(this._surfaceGain);
              osc.start(t);
              osc.stop(t + 0.14);
              osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
            }
          }
        }
      } catch (_) {}
      this._scheduleSurfaceDetail();
    }, delayMs);
  }

  /**
   * Erzeugt einen warmen, akustisch reichen Streicherklang (Bogenstrich-Attack, Vibrato, Holzresonanz).
   */
  _playStringNote(freq: number, startTime: number, duration: number, velocity = 0.5, isLead = false) {
    if (!this.ctx || !this._ambientGain) return;
    const now = startTime;

    // CPU-schonende Stimmen-Architektur für ruckelfreies WebAudio auf Mobilgeräten:
    // Lead-Melodie: 2 verstimmte Oszillatoren + Vibrato + eigener Formant-Filter;
    // Begleit-Pads/Bass: 1 warmer Oszillator direkt durch den gemeinsamen celloBodyFilter (~60% weniger Audio-Thread-Last!)
    const osc1 = this.ctx.createOscillator();
    osc1.type = isLead ? 'sawtooth' : (freq < 90 ? 'triangle' : 'sawtooth');
    osc1.frequency.setValueAtTime(freq, now);

    let osc2 = null;
    if (isLead) {
      osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, now);
      osc1.detune.setValueAtTime(-4, now);
      osc2.detune.setValueAtTime(4, now);
    }

    let formantFilter = null;
    if (isLead) {
      formantFilter = this.ctx.createBiquadFilter();
      formantFilter.type = 'lowpass';
      const baseCutoff = 950;
      formantFilter.frequency.setValueAtTime(baseCutoff * 0.6, now);
      formantFilter.frequency.linearRampToValueAtTime(baseCutoff * 1.25, now + duration * 0.35);
      formantFilter.frequency.linearRampToValueAtTime(baseCutoff * 0.7, now + duration);
      formantFilter.Q.setValueAtTime(2.0, now);
    }

    let vibrato = null;
    let vibratoGain = null;
    if (isLead) {
      vibrato = this.ctx.createOscillator();
      vibratoGain = this.ctx.createGain();
      vibrato.frequency.setValueAtTime(4.6, now);
      vibratoGain.gain.setValueAtTime(0.0001, now);
      vibratoGain.gain.setValueAtTime(0.0001, now + 0.6);
      vibratoGain.gain.linearRampToValueAtTime(6.0, now + 1.6);
      vibrato.connect(vibratoGain);
      vibratoGain.connect(osc1.detune);
    }

    // Knackfreie Hüllkurve
    const noteGain = this.ctx.createGain();
    const attack = Math.min(isLead ? 0.7 : 1.2, duration * 0.35);
    const release = Math.min(isLead ? 1.4 : 2.0, duration * 0.4);
    const sustainEnd = Math.max(now + attack + 0.05, now + duration - release);
    const peakGain = velocity * (isLead ? 0.075 : 0.055);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(peakGain, now + attack);
    noteGain.gain.linearRampToValueAtTime(peakGain * 0.85, sustainEnd);
    noteGain.gain.linearRampToValueAtTime(0.0001, now + duration);

    if (formantFilter) {
      osc1.connect(formantFilter);
      if (osc2) osc2.connect(formantFilter);
      formantFilter.connect(noteGain);
    } else {
      osc1.connect(noteGain);
    }

    noteGain.connect(this._ambientGain);

    let sendGain = null;
    if (this._musicDelayNode) {
      sendGain = this.ctx.createGain();
      sendGain.gain.setValueAtTime(isLead ? 0.36 : 0.28, now);
      noteGain.connect(sendGain);
      sendGain.connect(this._musicDelayNode);
    }

    const stopTime = now + duration + 0.08;
    osc1.start(now);
    if (osc2) osc2.start(now);
    if (vibrato) vibrato.start(now);

    osc1.stop(stopTime);
    if (osc2) osc2.stop(stopTime);
    if (vibrato) vibrato.stop(stopTime);

    osc1.onended = () => {
      try { osc1.disconnect(); } catch (_) {}
      try { if (osc2) osc2.disconnect(); } catch (_) {}
      try { if (vibrato) vibrato.disconnect(); } catch (_) {}
      try { if (vibratoGain) vibratoGain.disconnect(); } catch (_) {}
      try { if (formantFilter) formantFilter.disconnect(); } catch (_) {}
      try { noteGain.disconnect(); } catch (_) {}
      try { if (sendGain) sendGain.disconnect(); } catch (_) {}
    };
  }

  /**
   * Endlos spielender, ruhiger Soundtrack-Sequenzer.
   * Läuft vorausschauend (Web Audio scheduling) und spielt melancholische,
   * wunderschöne Moll-Akkorde und langsame Cello-Melodien.
   */
  _startMusicSequencer() {
    // Akkordprogression (Kammermusik für Höhlenforscher in D-Moll):
    // 1. Dm9  (D - F - A - C - E)      - Ruhig, tief, geheimnisvoll
    // 2. Bbmaj7 (Bb - D - F - A)       - Wehmütig, erhaben, warm
    // 3. Gm9  (G - Bb - D - F - A)     - Gemütlich, getragen
    // 4. Asus4 -> A7 (A - D - E -> C#) - Epische Höhlenmelancholie
    // 5. Fmaj7 (F - A - C - E)         - Aufblühendes Licht im Fels
    // 6. C/E -> Dm (C - E - G -> D - F)- Zurückkehrende Geborgenheit
    const chords = [
      {
        bass: 73.42,  // D2 (Cello Bass)
        sub: 36.71,   // D1 (Kontrabass)
        pads: [110.0, 146.83, 174.61, 220.0], // A2, D3, F3, A3
        leadMelody: [
          { note: 220.0, offset: 0.5, dur: 3.5 },  // A3
          { note: 261.63, offset: 4.0, dur: 3.0 }, // C4
          { note: 246.94, offset: 7.2, dur: 2.8 }  // B3
        ],
        duration: 11
      },
      {
        bass: 58.27,  // Bb1
        sub: 29.14,   // Bb0
        pads: [116.54, 146.83, 174.61, 220.0], // Bb2, D3, F3, A3
        leadMelody: [
          { note: 220.0, offset: 0.6, dur: 4.0 },  // A3
          { note: 174.61, offset: 4.5, dur: 3.2 }, // F3
          { note: 146.83, offset: 7.8, dur: 3.0 }  // D3
        ],
        duration: 11
      },
      {
        bass: 98.00,  // G2
        sub: 49.00,   // G1
        pads: [116.54, 146.83, 174.61, 220.0], // Bb2, D3, F3, A3
        leadMelody: [
          { note: 196.0, offset: 0.4, dur: 3.2 },  // G3
          { note: 220.0, offset: 3.8, dur: 2.8 },  // A3
          { note: 261.63, offset: 6.8, dur: 4.0 }  // C4
        ],
        duration: 11
      },
      {
        bass: 55.00,  // A1
        sub: 27.50,   // A0
        pads: [110.0, 146.83, 164.81, 220.0], // A2, D3, E3, A3
        leadMelody: [
          { note: 293.66, offset: 0.5, dur: 3.8 }, // D4
          { note: 277.18, offset: 4.5, dur: 3.5 }, // C#4
          { note: 220.0, offset: 8.0, dur: 2.8 }   // A3
        ],
        duration: 11
      },
      {
        bass: 87.31,  // F2
        sub: 43.65,   // F1
        pads: [130.81, 164.81, 174.61, 220.0], // C3, E3, F3, A3
        leadMelody: [
          { note: 261.63, offset: 0.5, dur: 3.5 }, // C4
          { note: 329.63, offset: 4.2, dur: 3.2 }, // E4
          { note: 293.66, offset: 7.5, dur: 3.2 }  // D4
        ],
        duration: 11
      },
      {
        bass: 73.42,  // D2
        sub: 36.71,   // D1
        pads: [110.0, 130.81, 146.83, 174.61], // A2, C3, D3, F3
        leadMelody: [
          { note: 220.0, offset: 0.5, dur: 4.0 },  // A3
          { note: 174.61, offset: 4.8, dur: 3.5 }, // F3
          { note: 146.83, offset: 8.2, dur: 3.5 }  // D3
        ],
        duration: 12
      }
    ];

    if (!this.ctx) return;
    let chordIndex = 0;
    let nextChordTime = this.ctx.currentTime + 0.1;

    const scheduleLoop = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      // Keine Oszillatoren erzeugen, wenn Musik stumm, Tab im Hintergrund, Context pausiert oder Spieler an der Oberfläche ist
      const isAudible = !this.musicMuted
        && this.ctx.state === 'running'
        && (typeof document === 'undefined' || !document.hidden)
        && (this._lastDepth || 0) > 0.5;

      if (!isAudible) {
        nextChordTime = now + 0.3;
        this._sequencerTimer = setTimeout(scheduleLoop, 1500);
        return;
      }

      if (nextChordTime < now) {
        nextChordTime = now + 0.1;
      }

      // Max. 1 Akkord vorausschauend planen (6s Lookahead statt 14s → halbiert parallele Stimmen)
      while (nextChordTime < now + 6) {
        const chord = chords[chordIndex % chords.length];
        const t = nextChordTime;
        const dur = chord.duration;

        // 1. Tiefes Kontrabass-Fundament (Sub)
        this._playStringNote(chord.sub, t, dur + 0.8, 0.45, false);

        // 2. Cello-Grundton
        this._playStringNote(chord.bass, t + 0.1, dur + 0.7, 0.55, false);

        // 3. Schwebende Streicher-Harmonie (Bratschen & Celli)
        chord.pads.forEach((padFreq, idx) => {
          this._playStringNote(padFreq, t + 0.2 + idx * 0.15, dur + 0.6, 0.36, false);
        });

        // 4. Sanftes Cello-Melodiespiel im Vordergrund
        if (chord.leadMelody) {
          chord.leadMelody.forEach(m => {
            this._playStringNote(m.note, t + m.offset, m.dur, 0.62, true);
          });
        }

        nextChordTime += dur;
        chordIndex++;
      }

      // Regelmäßige Prüfung alle 3 Sekunden
      this._sequencerTimer = setTimeout(scheduleLoop, 3000);
    };

    scheduleLoop();
  }

  // Zufälliges tiefes, gruseliges Untertage-Grollen (Rumble)
  _scheduleNextRumble() {
    if (this._rumbleTimeout) clearTimeout(this._rumbleTimeout);
    // Zufälliges Intervall zwischen 18 und 36 Sekunden
    const delay = 18000 + Math.random() * 18000;
    this._rumbleTimeout = setTimeout(() => {
      this._playSubterraneanRumble();
      this._scheduleNextRumble();
    }, delay);
  }

  _playSubterraneanRumble() {
    if (this.muted || this.musicMuted || !this.ctx || !this._ambientGain || !this.musicMasterGain || (this._lastDepth || 0) < 3) return;
    try {
      const now = this.ctx.currentTime;
      const duration = 5.0 + Math.random() * 3.5;

      // 1. Tiefes tektonisches Reiben (akustisches Grollen)
      const noise = this.createNoiseBufferSource('brown');
      if (noise) {
        const noiseFilter = this.ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        const startFreq = 40 + Math.random() * 25;
        noiseFilter.frequency.setValueAtTime(startFreq, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(startFreq + 40, now + duration * 0.4);
        noiseFilter.frequency.exponentialRampToValueAtTime(28, now + duration);
        noiseFilter.Q.setValueAtTime(3.8, now);

        const noiseGain = this.ctx.createGain();
        const maxGain = (0.06 + Math.random() * 0.04) * Math.min(1.0, this._soundtrackDepth);
        noiseGain.gain.setValueAtTime(0.0001, now);
        noiseGain.gain.linearRampToValueAtTime(maxGain, now + duration * 0.35);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(this.musicMasterGain);

        noise.start(now);
        noise.stop(now + duration);
        noise.onended = () => {
          try { noise.disconnect(); } catch (_) {}
          try { noiseFilter.disconnect(); } catch (_) {}
          try { noiseGain.disconnect(); } catch (_) {}
        };
      }

      // 2. Gruseliger Erdschwingungs-Bauch (26Hz bis 50Hz)
      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(28, now);
      subOsc.frequency.exponentialRampToValueAtTime(48, now + duration * 0.38);
      subOsc.frequency.exponentialRampToValueAtTime(22, now + duration);

      const subGain = this.ctx.createGain();
      const maxSubGain = (0.07 + Math.random() * 0.04) * Math.min(1.0, this._soundtrackDepth);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(maxSubGain, now + duration * 0.3);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      subOsc.connect(subGain);
      subGain.connect(this.musicMasterGain);

      subOsc.start(now);
      subOsc.stop(now + duration);
      subOsc.onended = () => {
        try { subOsc.disconnect(); } catch (_) {}
        try { subGain.disconnect(); } catch (_) {}
      };
    } catch (e) {
      console.warn('Rumble-Fehler:', e);
    }
  }

  /**
   * Startet den Soundtrack verlässlich (z. B. nach Spielstart oder Entmutung).
   */
  startSoundtrack() {
    if (this.musicMuted) return;
    this.ensureContext();
    if (!this._soundtrackInitialized) {
      this._initSoundtrack();
    }
    this.updateSoundtrack(this._lastDepth || 0);
  }

  /**
   * Wird im Spielzyklus aufgerufen.
   * Regelt den Übergang: An der Oberfläche stumm, unter Tage langsames atmosphärisches Einfaden.
   * @param {number} depthMeters - Aktuelle Tiefe in Metern
   */
  updateSoundtrack(depthMeters = 0, surfaceContext: SurfaceContext | null = null) {
    this._lastDepth = depthMeters;
    if (surfaceContext) {
      this._surfaceContext = {
        isMars: !!surfaceContext.isMars,
        isNight: !!surfaceContext.isNight,
        isRaining: !!surfaceContext.isRaining
      };
    }
    if (!this.initialized) return;
    if (!this._soundtrackInitialized && !this.musicMuted) {
      this._initSoundtrack();
    }
    if (!this._ambientGain || !this.ctx) return;

    // Ziel-Lautstärke für Untertage-Streicher & Oberflächen-Atmosphäre berechnen
    let targetGain = 0.0001;
    let timeConst = 1.2;
    let surfaceTargetGain = 0.0001;
    let surfaceTimeConst = 1.0;

    if (this.musicMuted) {
      targetGain = 0.0001;
      surfaceTargetGain = 0.0001;
      timeConst = 0.35;
      surfaceTimeConst = 0.35;
      this._soundtrackDepth = 0;
    } else if (depthMeters <= 0.5) {
      targetGain = 0.0001;
      timeConst = 1.2;
      this._soundtrackDepth = 0;
      surfaceTargetGain = 0.24;
      surfaceTimeConst = 1.4;
    } else {
      const depthProgress = Math.min(1.0, Math.max(0, depthMeters - 0.5) / 22);
      this._soundtrackDepth = depthProgress;
      targetGain = 0.03 + depthProgress * 0.11;
      timeConst = 2.0;
      surfaceTargetGain = 0.0001;
      surfaceTimeConst = 0.75;
    }

    // Wind- & Regen-Klangfarbe sanft an Mars / Regen / Nacht / Tag anpassen
    if (this._surfaceWindFilter && this._surfaceContext) {
      const nowW = this.ctx.currentTime;
      const isEarthRain = !this._surfaceContext.isMars && this._surfaceContext.isRaining;
      const desiredFreq = this._surfaceContext.isMars
        ? (this._surfaceContext.isRaining ? 720 : 560)
        : (isEarthRain ? 1450 : (this._surfaceContext.isNight ? 290 : 420));
      const desiredQ = this._surfaceContext.isMars
        ? 2.4
        : (isEarthRain ? 0.65 : (this._surfaceContext.isNight ? 1.5 : 1.2));
      if (this._lastWindFreq !== desiredFreq) {
        this._lastWindFreq = desiredFreq;
        try {
          this._surfaceWindFilter.frequency.setTargetAtTime(desiredFreq, nowW, 0.8);
          this._surfaceWindFilter.Q.setTargetAtTime(desiredQ, nowW, 0.8);
        } catch (_) {}
      }
    }

    // WICHTIG: Nur bei echter Änderung & gedrosselt (max. alle 150ms) ins AudioParam schreiben!
    // Verhindert 60fps AudioParam-Queue-Überlauf (Hauptursache für Knacken nach kurzer Spielzeit).
    const nowMs = performance.now();
    const undergroundChanged = Math.abs(targetGain - this._lastSoundtrackTargetGain) >= 0.002;
    const surfaceChanged = Math.abs(surfaceTargetGain - (this._lastSurfaceTargetGain ?? -1)) >= 0.002;
    if ((!undergroundChanged && !surfaceChanged) || (nowMs - this._lastSoundtrackUpdateMs) < 150) {
      return;
    }
    this._lastSoundtrackTargetGain = targetGain;
    this._lastSurfaceTargetGain = surfaceTargetGain;
    this._lastSoundtrackUpdateMs = nowMs;

    this._smoothGainTo(this._ambientGain.gain, targetGain, timeConst);
    if (this._surfaceGain) {
      this._smoothGainTo(this._surfaceGain.gain, surfaceTargetGain, surfaceTimeConst);
    }
  }

  /**
   * Kontinuierlicher Auflade-Sound (Kondensator-/Turbinen-Hochlauf) für die SOS-Funkchip-Übertaktung.
   */
  startOverclockCharge(durationSec = 7.4) {
    this.stopOverclockCharge();
    this.ensureContext();
    if (!this.ctx || !this.sfxGain || this.muted) return;

    const now = this.ctx.currentTime;
    const end = now + Math.max(1, durationSec);

    const master = this.ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.11, now + 0.4);
    master.gain.linearRampToValueAtTime(0.18, end);
    master.connect(this.sfxGain);

    // 1. Haupt-Auflade-Ton (Kondensator-Heulen 115 Hz -> 920 Hz)
    const mainOsc = this.ctx.createOscillator();
    mainOsc.type = 'sine';
    mainOsc.frequency.setValueAtTime(115, now);
    mainOsc.frequency.exponentialRampToValueAtTime(920, end);
    const mainGain = this.ctx.createGain();
    mainGain.gain.setValueAtTime(0.55, now);
    mainOsc.connect(mainGain);
    mainGain.connect(master);

    // 2. Elektrisches Spulen-Summen (Sägezahn durch ansteigenden Tiefpass)
    const humOsc = this.ctx.createOscillator();
    humOsc.type = 'sawtooth';
    humOsc.frequency.setValueAtTime(58, now);
    humOsc.frequency.exponentialRampToValueAtTime(230, end);
    const humFilter = this.ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.setValueAtTime(180, now);
    humFilter.frequency.exponentialRampToValueAtTime(1500, end);
    humFilter.Q.setValueAtTime(3.2, now);
    const humGain = this.ctx.createGain();
    humGain.gain.setValueAtTime(0.32, now);
    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);

    // 3. Beschleunigendes Puls-LFO (3 Hz -> 16 Hz)
    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3, now);
    lfo.frequency.exponentialRampToValueAtTime(16, end);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(0.035, now);
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);

    mainOsc.start(now);
    humOsc.start(now);
    lfo.start(now);

    this._overclockNodes = { master, mainOsc, humOsc, lfo };
  }

  stopOverclockCharge() {
    const nodes = this._overclockNodes;
    if (!nodes) return;
    this._overclockNodes = null;
    try {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        nodes.master.gain.cancelScheduledValues(now);
        nodes.master.gain.setTargetAtTime(0.0001, now, 0.03);
      }
      setTimeout(() => {
        try {
          nodes.mainOsc.stop();
          nodes.humOsc.stop();
          nodes.lfo.stop();
          nodes.master.disconnect();
        } catch (_) {}
      }, 140);
    } catch (_) {}
  }
}

export const soundFx = new SoundManager();
