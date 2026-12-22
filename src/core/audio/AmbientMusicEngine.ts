import type { AudioHost, SurfaceContext } from './AudioTypes.js';

/**
 * Procedural background music & ambient soundscape engine:
 * - Underground chamber strings sequencer (cello, viola, double bass) + tectonic cave rumble
 * - Surface atmosphere (wind/rain filter, Earth/Mars pad chords, day/night/Mars ambient details)
 */
export class AmbientMusicEngine {
  private readonly host: AudioHost;

  private soundtrackInitialized = false;
  private soundtrackDepth = 0;
  private ambientGain: GainNode | null = null;
  private musicDelayNode: DelayNode | null = null;
  private rumbleTimeout: ReturnType<typeof setTimeout> | null = null;
  private sequencerTimer: ReturnType<typeof setTimeout> | null = null;
  private lastDepth = 0;
  private lastSoundtrackTargetGain = -1;
  private lastSoundtrackUpdateMs = 0;

  private surfaceInitialized = false;
  private surfaceContext: SurfaceContext = { isMars: false, isNight: false };
  private surfaceChordIdx = 0;
  private lastSurfaceTargetGain = -1;
  private surfaceGain: GainNode | null = null;
  private surfaceWindFilter: BiquadFilterNode | null = null;
  private surfaceChordTimer: ReturnType<typeof setTimeout> | null = null;
  private surfaceDetailTimer: ReturnType<typeof setTimeout> | null = null;
  private lastWindFreq: number | null = null;

  constructor(host: AudioHost) {
    this.host = host;
  }

  /**
   * Startet den Soundtrack verlässlich (z. B. nach Spielstart oder Entmutung).
   */
  startSoundtrack() {
    if (this.host.musicMuted) return;
    this.host.ensureContext();
    if (!this.soundtrackInitialized) {
      this.initSoundtrack();
    }
    this.updateSoundtrack(this.lastDepth || 0);
  }

  /**
   * Wird im Spielzyklus aufgerufen.
   * Regelt den Übergang: An der Oberfläche stumm, unter Tage langsames atmosphärisches Einfaden.
   */
  updateSoundtrack(depthMeters = 0, surfaceContext: SurfaceContext | null = null) {
    this.lastDepth = depthMeters;
    if (surfaceContext) {
      this.surfaceContext = {
        isMars: !!surfaceContext.isMars,
        isNight: !!surfaceContext.isNight,
        isRaining: !!surfaceContext.isRaining
      };
    }
    if (!this.host.initialized) return;
    if (!this.soundtrackInitialized && !this.host.musicMuted) {
      this.initSoundtrack();
    }
    if (!this.ambientGain || !this.host.ctx) return;

    // Ziel-Lautstärke für Untertage-Streicher & Oberflächen-Atmosphäre berechnen
    let targetGain = 0.0001;
    let timeConst = 1.2;
    let surfaceTargetGain = 0.0001;
    let surfaceTimeConst = 1.0;

    if (this.host.musicMuted) {
      targetGain = 0.0001;
      surfaceTargetGain = 0.0001;
      timeConst = 0.35;
      surfaceTimeConst = 0.35;
      this.soundtrackDepth = 0;
    } else if (depthMeters <= 0.5) {
      targetGain = 0.0001;
      timeConst = 1.2;
      this.soundtrackDepth = 0;
      surfaceTargetGain = 0.24;
      surfaceTimeConst = 1.4;
    } else {
      const depthProgress = Math.min(1.0, Math.max(0, depthMeters - 0.5) / 22);
      this.soundtrackDepth = depthProgress;
      targetGain = 0.03 + depthProgress * 0.11;
      timeConst = 2.0;
      surfaceTargetGain = 0.0001;
      surfaceTimeConst = 0.75;
    }

    // Wind- & Regen-Klangfarbe sanft an Mars / Regen / Nacht / Tag anpassen
    if (this.surfaceWindFilter && this.surfaceContext) {
      const nowW = this.host.ctx.currentTime;
      const isEarthRain = !this.surfaceContext.isMars && this.surfaceContext.isRaining;
      const desiredFreq = this.surfaceContext.isMars
        ? (this.surfaceContext.isRaining ? 720 : 560)
        : (isEarthRain ? 1450 : (this.surfaceContext.isNight ? 290 : 420));
      const desiredQ = this.surfaceContext.isMars
        ? 2.4
        : (isEarthRain ? 0.65 : (this.surfaceContext.isNight ? 1.5 : 1.2));
      if (this.lastWindFreq !== desiredFreq) {
        this.lastWindFreq = desiredFreq;
        try {
          this.surfaceWindFilter.frequency.setTargetAtTime(desiredFreq, nowW, 0.8);
          this.surfaceWindFilter.Q.setTargetAtTime(desiredQ, nowW, 0.8);
        } catch (_) {}
      }
    }

    // WICHTIG: Nur bei echter Änderung & gedrosselt (max. alle 150ms) ins AudioParam schreiben!
    // Verhindert 60fps AudioParam-Queue-Überlauf (Hauptursache für Knacken nach kurzer Spielzeit).
    const nowMs = performance.now();
    const undergroundChanged = Math.abs(targetGain - this.lastSoundtrackTargetGain) >= 0.002;
    const surfaceChanged = Math.abs(surfaceTargetGain - (this.lastSurfaceTargetGain ?? -1)) >= 0.002;
    if ((!undergroundChanged && !surfaceChanged) || (nowMs - this.lastSoundtrackUpdateMs) < 150) {
      return;
    }
    this.lastSoundtrackTargetGain = targetGain;
    this.lastSurfaceTargetGain = surfaceTargetGain;
    this.lastSoundtrackUpdateMs = nowMs;

    this.host._smoothGainTo(this.ambientGain.gain, targetGain, timeConst);
    if (this.surfaceGain) {
      this.host._smoothGainTo(this.surfaceGain.gain, surfaceTargetGain, surfaceTimeConst);
    }
  }

  // -----------------------------------------------------------------------
  // UNTERTAGE SOUNDTRACK: Echte musikalische Streicher (Celli, Bratschen, Bässe) & Melodielinien
  // -----------------------------------------------------------------------
  private initSoundtrack() {
    const { ctx, masterGain, musicMasterGain } = this.host;
    if (this.soundtrackInitialized || !ctx || !masterGain || !musicMasterGain) return;
    this.soundtrackInitialized = true;

    try {
      this.ambientGain = ctx.createGain();
      this.ambientGain.gain.setValueAtTime(0.0001, ctx.currentTime);

      // Warmer Streicher-Master-Filter mit leichter Resonanz (simuliert Holzresonanzkörper)
      const celloBodyFilter = ctx.createBiquadFilter();
      celloBodyFilter.type = 'lowpass';
      celloBodyFilter.frequency.setValueAtTime(1400, ctx.currentTime);
      celloBodyFilter.Q.setValueAtTime(1.8, ctx.currentTime);

      // Reverb-artiger sanfter Raumklang (Feedback Delay für weite Kathedralen-/Höhlen-Akustik)
      const delayNode = ctx.createDelay(1.2);
      delayNode.delayTime.setValueAtTime(0.48, ctx.currentTime);
      const feedbackGain = ctx.createGain();
      feedbackGain.gain.setValueAtTime(0.38, ctx.currentTime);
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(800, ctx.currentTime);

      delayNode.connect(delayFilter);
      delayFilter.connect(feedbackGain);
      feedbackGain.connect(delayNode);
      delayFilter.connect(this.ambientGain);

      this.ambientGain.connect(celloBodyFilter);
      celloBodyFilter.connect(musicMasterGain);

      this.musicDelayNode = delayNode;

      this.startMusicSequencer();
      this.scheduleNextRumble();
      this.initSurfaceAmbience();
    } catch (err) {
      console.warn('Soundtrack-Initialisierung fehlgeschlagen:', err);
    }
  }

  /**
   * Initialisiert den Oberflächen-Audio-Bus (Wind-Brise, Tag/Nacht/Mars-Details & warme Home-Base-Akkorde).
   * Hängt direkt an musicMasterGain (wird über den Musik-Schalter mitgesteuert).
   */
  private initSurfaceAmbience() {
    const { ctx, musicMasterGain } = this.host;
    if (!ctx || !musicMasterGain || this.surfaceInitialized) return;
    this.surfaceInitialized = true;
    this.surfaceContext = { isMars: false, isNight: false };
    this.surfaceChordIdx = 0;
    this.lastSurfaceTargetGain = -1;

    try {
      this.surfaceGain = ctx.createGain();
      this.surfaceGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      this.surfaceGain.connect(musicMasterGain);

      // 1. Weiche Pink-Noise-Wind-Brise (4s geloopte Textur, minimalste CPU-Last)
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 4;
      const noiseBuf = ctx.createBuffer(1, len, sampleRate);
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
      this.host._makeSeamlessLoopBuffer(data);

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;

      this.surfaceWindFilter = ctx.createBiquadFilter();
      this.surfaceWindFilter.type = 'bandpass';
      this.surfaceWindFilter.frequency.setValueAtTime(420, ctx.currentTime);
      this.surfaceWindFilter.Q.setValueAtTime(1.2, ctx.currentTime);

      // Langsame Brise-Modulation (0.11 Hz)
      const windLfo = ctx.createOscillator();
      const windLfoGain = ctx.createGain();
      windLfo.type = 'sine';
      windLfo.frequency.setValueAtTime(0.11, ctx.currentTime);
      windLfoGain.gain.setValueAtTime(110, ctx.currentTime);
      windLfo.connect(windLfoGain);
      windLfoGain.connect(this.surfaceWindFilter.frequency);

      const windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.075, ctx.currentTime);

      windSrc.connect(this.surfaceWindFilter);
      this.surfaceWindFilter.connect(windGain);
      windGain.connect(this.surfaceGain);

      windSrc.start();
      windLfo.start();

      // 2. Sanfte, warme Home-Base-Klänge & Natur-/Mars-Details planen
      this.scheduleSurfaceChord();
      this.scheduleSurfaceDetail();
    } catch (err) {
      console.warn('Oberflächen-Atmosphäre fehlgeschlagen:', err);
    }
  }

  private playSurfacePadNote(freq: number, startTime: number, duration: number, peakGain = 0.045) {
    const { ctx } = this.host;
    if (!ctx || !this.surfaceGain) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime); // zarter Oberton

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, startTime);
    lp.frequency.exponentialRampToValueAtTime(420, startTime + duration);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    g1.gain.setValueAtTime(0.85, startTime);
    g2.gain.setValueAtTime(0.15, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(lp);
    g2.connect(lp);
    lp.connect(env);
    env.connect(this.surfaceGain);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
    osc1.onended = () => {
      try { osc1.disconnect(); osc2.disconnect(); g1.disconnect(); g2.disconnect(); lp.disconnect(); env.disconnect(); } catch (_) {}
    };
  }

  private scheduleSurfaceChord() {
    const delayMs = 5200 + Math.random() * 2800;
    this.surfaceChordTimer = setTimeout(() => {
      try {
        const atSurface = (this.lastDepth || 0) <= 0.5;
        const { ctx, muted, musicMuted } = this.host;
        if (!muted && !musicMuted && atSurface && ctx && this.surfaceGain && ctx.state === 'running') {
          const isMars = !!this.surfaceContext?.isMars;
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
          const chord = seq[this.surfaceChordIdx % seq.length];
          this.surfaceChordIdx++;

          const now = ctx.currentTime + 0.05;
          chord.forEach((f, idx) => {
            this.playSurfacePadNote(f, now + idx * 0.24, 4.4, idx === 0 ? 0.058 : 0.044);
          });
        }
      } catch (_) {}
      this.scheduleSurfaceChord();
    }, delayMs);
  }

  private scheduleSurfaceDetail() {
    const delayMs = 4200 + Math.random() * 5200;
    this.surfaceDetailTimer = setTimeout(() => {
      try {
        const atSurface = (this.lastDepth || 0) <= 0.5;
        const { ctx, muted, musicMuted } = this.host;
        if (!muted && !musicMuted && atSurface && ctx && this.surfaceGain && ctx.state === 'running') {
          const now = ctx.currentTime + 0.03;
          const isMars = !!this.surfaceContext?.isMars;
          const isNight = !!this.surfaceContext?.isNight;

          if (isMars) {
            // Leiser, sphärischer Mars-Funk-/Kuppel-Impuls
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.018, now + 0.06);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
            osc.connect(g);
            g.connect(this.surfaceGain);
            osc.start(now);
            osc.stop(now + 1.15);
            osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
          } else if (isNight) {
            // Dezentes Grillen-Zirpen in der Ferne (3 kurze Pulse)
            for (let p = 0; p < 3; p++) {
              const t = now + p * 0.11;
              const osc = ctx.createOscillator();
              const g = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(4150 + Math.random() * 180, t);
              g.gain.setValueAtTime(0.0001, t);
              g.gain.linearRampToValueAtTime(0.009, t + 0.015);
              g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
              osc.connect(g);
              g.connect(this.surfaceGain);
              osc.start(t);
              osc.stop(t + 0.08);
              osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
            }
          } else {
            // Zarter, ferner Vogel-Doppelzwitscher am Tag
            const baseF = 2400 + Math.random() * 750;
            for (let c = 0; c < 2; c++) {
              const t = now + c * 0.17;
              const osc = ctx.createOscillator();
              const g = ctx.createGain();
              osc.type = 'sine';
              osc.frequency.setValueAtTime(baseF, t);
              osc.frequency.exponentialRampToValueAtTime(baseF * (c === 0 ? 1.28 : 0.88), t + 0.11);
              g.gain.setValueAtTime(0.0001, t);
              g.gain.linearRampToValueAtTime(0.014, t + 0.02);
              g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
              osc.connect(g);
              g.connect(this.surfaceGain);
              osc.start(t);
              osc.stop(t + 0.14);
              osc.onended = () => { try { osc.disconnect(); g.disconnect(); } catch (_) {} };
            }
          }
        }
      } catch (_) {}
      this.scheduleSurfaceDetail();
    }, delayMs);
  }

  /**
   * Erzeugt einen warmen, akustisch reichen Streicherklang (Bogenstrich-Attack, Vibrato, Holzresonanz).
   */
  private playStringNote(freq: number, startTime: number, duration: number, velocity = 0.5, isLead = false) {
    const { ctx } = this.host;
    if (!ctx || !this.ambientGain) return;
    const now = startTime;

    const osc1 = ctx.createOscillator();
    osc1.type = isLead ? 'sawtooth' : (freq < 90 ? 'triangle' : 'sawtooth');
    osc1.frequency.setValueAtTime(freq, now);

    let osc2: OscillatorNode | null = null;
    if (isLead) {
      osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, now);
      osc1.detune.setValueAtTime(-4, now);
      osc2.detune.setValueAtTime(4, now);
    }

    let formantFilter: BiquadFilterNode | null = null;
    if (isLead) {
      formantFilter = ctx.createBiquadFilter();
      formantFilter.type = 'lowpass';
      const baseCutoff = 950;
      formantFilter.frequency.setValueAtTime(baseCutoff * 0.6, now);
      formantFilter.frequency.linearRampToValueAtTime(baseCutoff * 1.25, now + duration * 0.35);
      formantFilter.frequency.linearRampToValueAtTime(baseCutoff * 0.7, now + duration);
      formantFilter.Q.setValueAtTime(2.0, now);
    }

    let vibrato: OscillatorNode | null = null;
    let vibratoGain: GainNode | null = null;
    if (isLead) {
      vibrato = ctx.createOscillator();
      vibratoGain = ctx.createGain();
      vibrato.frequency.setValueAtTime(4.6, now);
      vibratoGain.gain.setValueAtTime(0.0001, now);
      vibratoGain.gain.setValueAtTime(0.0001, now + 0.6);
      vibratoGain.gain.linearRampToValueAtTime(6.0, now + 1.6);
      vibrato.connect(vibratoGain);
      vibratoGain.connect(osc1.detune);
    }

    const noteGain = ctx.createGain();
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

    noteGain.connect(this.ambientGain);

    let sendGain: GainNode | null = null;
    if (this.musicDelayNode) {
      sendGain = ctx.createGain();
      sendGain.gain.setValueAtTime(isLead ? 0.36 : 0.28, now);
      noteGain.connect(sendGain);
      sendGain.connect(this.musicDelayNode);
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
   * Endlos spielender, ruhiger Soundtrack-Sequenzer (Kammermusik in D-Moll).
   */
  private startMusicSequencer() {
    const chords = [
      {
        bass: 73.42,  // D2 (Cello Bass)
        sub: 36.71,   // D1 (Kontrabass)
        pads: [110.0, 146.83, 174.61, 220.0], // A2, D3, F3, A3
        leadMelody: [
          { note: 220.0, offset: 0.5, dur: 3.5 },
          { note: 261.63, offset: 4.0, dur: 3.0 },
          { note: 246.94, offset: 7.2, dur: 2.8 }
        ],
        duration: 11
      },
      {
        bass: 58.27,  // Bb1
        sub: 29.14,   // Bb0
        pads: [116.54, 146.83, 174.61, 220.0],
        leadMelody: [
          { note: 220.0, offset: 0.6, dur: 4.0 },
          { note: 174.61, offset: 4.5, dur: 3.2 },
          { note: 146.83, offset: 7.8, dur: 3.0 }
        ],
        duration: 11
      },
      {
        bass: 98.00,  // G2
        sub: 49.00,   // G1
        pads: [116.54, 146.83, 174.61, 220.0],
        leadMelody: [
          { note: 196.0, offset: 0.4, dur: 3.2 },
          { note: 220.0, offset: 3.8, dur: 2.8 },
          { note: 261.63, offset: 6.8, dur: 4.0 }
        ],
        duration: 11
      },
      {
        bass: 55.00,  // A1
        sub: 27.50,   // A0
        pads: [110.0, 146.83, 164.81, 220.0],
        leadMelody: [
          { note: 293.66, offset: 0.5, dur: 3.8 },
          { note: 277.18, offset: 4.5, dur: 3.5 },
          { note: 220.0, offset: 8.0, dur: 2.8 }
        ],
        duration: 11
      },
      {
        bass: 87.31,  // F2
        sub: 43.65,   // F1
        pads: [130.81, 164.81, 174.61, 220.0],
        leadMelody: [
          { note: 261.63, offset: 0.5, dur: 3.5 },
          { note: 329.63, offset: 4.2, dur: 3.2 },
          { note: 293.66, offset: 7.5, dur: 3.2 }
        ],
        duration: 11
      },
      {
        bass: 73.42,  // D2
        sub: 36.71,   // D1
        pads: [110.0, 130.81, 146.83, 174.61],
        leadMelody: [
          { note: 220.0, offset: 0.5, dur: 4.0 },
          { note: 174.61, offset: 4.8, dur: 3.5 },
          { note: 146.83, offset: 8.2, dur: 3.5 }
        ],
        duration: 12
      }
    ];

    if (!this.host.ctx) return;
    let chordIndex = 0;
    let nextChordTime = this.host.ctx.currentTime + 0.1;

    const scheduleLoop = () => {
      const { ctx, musicMuted } = this.host;
      if (!ctx) return;
      const now = ctx.currentTime;

      const isAudible = !musicMuted
        && ctx.state === 'running'
        && (typeof document === 'undefined' || !document.hidden)
        && (this.lastDepth || 0) > 0.5;

      if (!isAudible) {
        nextChordTime = now + 0.3;
        this.sequencerTimer = setTimeout(scheduleLoop, 1500);
        return;
      }

      if (nextChordTime < now) {
        nextChordTime = now + 0.1;
      }

      while (nextChordTime < now + 6) {
        const chord = chords[chordIndex % chords.length];
        const t = nextChordTime;
        const dur = chord.duration;

        this.playStringNote(chord.sub, t, dur + 0.8, 0.45, false);
        this.playStringNote(chord.bass, t + 0.1, dur + 0.7, 0.55, false);

        chord.pads.forEach((padFreq, idx) => {
          this.playStringNote(padFreq, t + 0.2 + idx * 0.15, dur + 0.6, 0.36, false);
        });

        if (chord.leadMelody) {
          chord.leadMelody.forEach(m => {
            this.playStringNote(m.note, t + m.offset, m.dur, 0.62, true);
          });
        }

        nextChordTime += dur;
        chordIndex++;
      }

      this.sequencerTimer = setTimeout(scheduleLoop, 3000);
    };

    scheduleLoop();
  }

  private scheduleNextRumble() {
    if (this.rumbleTimeout) clearTimeout(this.rumbleTimeout);
    const delay = 18000 + Math.random() * 18000;
    this.rumbleTimeout = setTimeout(() => {
      this.playSubterraneanRumble();
      this.scheduleNextRumble();
    }, delay);
  }

  private playSubterraneanRumble() {
    const { ctx, muted, musicMuted, musicMasterGain } = this.host;
    if (muted || musicMuted || !ctx || !this.ambientGain || !musicMasterGain || (this.lastDepth || 0) < 3) return;
    try {
      const now = ctx.currentTime;
      const duration = 5.0 + Math.random() * 3.5;

      // 1. Tiefes tektonisches Reiben (akustisches Grollen)
      const noise = this.host.createNoiseBufferSource('brown');
      if (noise) {
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'lowpass';
        const startFreq = 40 + Math.random() * 25;
        noiseFilter.frequency.setValueAtTime(startFreq, now);
        noiseFilter.frequency.exponentialRampToValueAtTime(startFreq + 40, now + duration * 0.4);
        noiseFilter.frequency.exponentialRampToValueAtTime(28, now + duration);
        noiseFilter.Q.setValueAtTime(3.8, now);

        const noiseGain = ctx.createGain();
        const maxGain = (0.06 + Math.random() * 0.04) * Math.min(1.0, this.soundtrackDepth);
        noiseGain.gain.setValueAtTime(0.0001, now);
        noiseGain.gain.linearRampToValueAtTime(maxGain, now + duration * 0.35);
        noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(musicMasterGain);

        noise.start(now);
        noise.stop(now + duration);
        noise.onended = () => {
          try { noise.disconnect(); } catch (_) {}
          try { noiseFilter.disconnect(); } catch (_) {}
          try { noiseGain.disconnect(); } catch (_) {}
        };
      }

      // 2. Gruseliger Erdschwingungs-Bauch (26Hz bis 50Hz)
      const subOsc = ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(28, now);
      subOsc.frequency.exponentialRampToValueAtTime(48, now + duration * 0.38);
      subOsc.frequency.exponentialRampToValueAtTime(22, now + duration);

      const subGain = ctx.createGain();
      const maxSubGain = (0.07 + Math.random() * 0.04) * Math.min(1.0, this.soundtrackDepth);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(maxSubGain, now + duration * 0.3);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      subOsc.connect(subGain);
      subGain.connect(musicMasterGain);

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
}
