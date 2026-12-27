import type { AudioHost } from './AudioTypes.js';

/**
 * Explosions, spaceflight/rocket sequence, countdown speech, artifacts,
 * pneumatic deposit, and special item/event sound effects.
 */
export class SpaceAndEventSfx {
  private readonly host: AudioHost;

  constructor(host: AudioHost) {
    this.host = host;
  }

  playExplosion() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Tiefer Sinus-Sub-Drop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(25, now + 0.5);

    oscGain.gain.setValueAtTime(0.35, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    osc.connect(oscGain);
    oscGain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.65);

    // Weißes/Braunes Rauschen für Detonationsschock
    const src = this.host.createNoiseBufferSource('brown') || this.host.createNoiseBufferSource('white');
    if (src) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.linearRampToValueAtTime(120, now + 0.6);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.4, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(sfxGain);
      src.start(now);
      src.stop(now + 0.65);
    }
  }

  /**
   * Auflade-Sound der Singularitätskanone (steigendes Gravitations-Brummen + elektrisches Knistern).
   */
  playSingularityCharge(durationSec = 1.05) {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.4, durationSec);

    // 1. Tiefer ansteigender Singularitäts-Sub-Sweep
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(52, now);
    sub.frequency.exponentialRampToValueAtTime(240, now + dur);

    const subFlt = ctx.createBiquadFilter();
    subFlt.type = 'lowpass';
    subFlt.frequency.setValueAtTime(160, now);
    subFlt.frequency.exponentialRampToValueAtTime(1400, now + dur);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.22, now + dur * 0.85);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.04);

    sub.connect(subFlt);
    subFlt.connect(subGain);
    subGain.connect(sfxGain);
    sub.start(now);
    sub.stop(now + dur + 0.06);

    // 2. Hochfrequenter Plasma-/Blitz-Lade-Oszillator mit LFO-Zittern
    const arc = ctx.createOscillator();
    const arcLfo = ctx.createOscillator();
    const arcLfoGain = ctx.createGain();
    const arcGain = ctx.createGain();

    arc.type = 'triangle';
    arc.frequency.setValueAtTime(220, now);
    arc.frequency.exponentialRampToValueAtTime(1180, now + dur);

    arcLfo.type = 'sine';
    arcLfo.frequency.setValueAtTime(16, now);
    arcLfo.frequency.linearRampToValueAtTime(42, now + dur);
    arcLfoGain.gain.setValueAtTime(45, now);

    arcGain.gain.setValueAtTime(0.001, now);
    arcGain.gain.linearRampToValueAtTime(0.11, now + dur * 0.9);
    arcGain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.04);

    arcLfo.connect(arcLfoGain);
    arcLfoGain.connect(arc.frequency);
    arc.connect(arcGain);
    arcGain.connect(sfxGain);

    arc.start(now);
    arcLfo.start(now);
    arc.stop(now + dur + 0.06);
    arcLfo.stop(now + dur + 0.06);

    // 3. Elektrisches Blitz-Knistern (Bandpass-White-Noise)
    const crackle = this.host.createNoiseBufferSource('white');
    if (crackle) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1800, now);
      bp.frequency.exponentialRampToValueAtTime(4200, now + dur);
      bp.Q.setValueAtTime(3.2, now);

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.09, now + dur * 0.85);
      cg.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.03);

      crackle.connect(bp);
      bp.connect(cg);
      cg.connect(sfxGain);
      crackle.start(now);
      crackle.stop(now + dur + 0.05);
    }
  }

  /**
   * Kurzes, intensives Blitzen & Rumoren direkt vor dem Abschuss der Singularitätskanone (~220ms).
   */
  playSingularityPreFlash() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // 1. Kurzes, fieses Tiefen-Rumoren (75 Hz -> 48 Hz)
    const rumbleOsc = ctx.createOscillator();
    const rg = ctx.createGain();
    rumbleOsc.type = 'sawtooth';
    rumbleOsc.frequency.setValueAtTime(78, now);
    rumbleOsc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);

    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(0.32, now + 0.025);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    rumbleOsc.connect(lp);
    lp.connect(rg);
    rg.connect(sfxGain);
    rumbleOsc.start(now);
    rumbleOsc.stop(now + 0.25);

    // 2. Zwei scharfe elektrische Blitz-Peitschen (bei t=0 und t=0.09s)
    [0, 0.09].forEach((offset, idx) => {
      const t = now + offset;
      const zap = this.host.createNoiseBufferSource('white');
      if (zap) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(idx === 0 ? 3200 : 4600, t);
        bp.Q.setValueAtTime(2.0, t);

        const zg = ctx.createGain();
        zg.gain.setValueAtTime(0.001, t);
        zg.gain.linearRampToValueAtTime(0.24, t + 0.006);
        zg.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);

        zap.connect(bp);
        bp.connect(zg);
        zg.connect(sfxGain);
        zap.start(t);
        zap.stop(t + 0.1);
      }
    });
  }

  /**
   * Abschuss-Sound der Singularitätskanone:
   * Massiver Sci-Fi-Gravitations-Schock + reißender Plasma-Laser + ausklingendes,
   * dumpfer werdendes Durchbrechen durch 200 Blöcke Gestein tief in den Berg.
   */
  playSingularityFire() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // 1. Brutaler Sub-Bass-Einschlag (Gravitations-Schockwelle)
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(260, now);
    bass.frequency.exponentialRampToValueAtTime(24, now + 0.85);

    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(0.58, now + 0.012);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    bass.connect(bassGain);
    bassGain.connect(sfxGain);
    bass.start(now);
    bass.stop(now + 1.0);

    // 2. Kranker, verstimmter Dual-Sawtooth Alien-Plasma-Rip (reißender Kanonenstrahl)
    const ripFreqs: Array<[number, number, number]> = [
      [1680, 82, 0.24],
      [1140, 58, 0.20]
    ];
    for (const [fStart, fEnd, peak] of ripFreqs) {
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, now);
      osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.62);

      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2400, now);
      flt.frequency.exponentialRampToValueAtTime(190, now + 0.68);
      flt.Q.setValueAtTime(2.4, now);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

      osc.connect(flt);
      flt.connect(g);
      g.connect(sfxGain);
      osc.start(now);
      osc.stop(now + 0.78);
    }

    // 3. Langes, dumpfes Berg-Grollen / Nachhall tief in den 200-Blöcke-Korridor (3.6s)
    const rumble = this.host.createNoiseBufferSource('brown');
    if (rumble) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1500, now);
      lp.frequency.exponentialRampToValueAtTime(85, now + 3.4);

      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.001, now);
      rg.gain.linearRampToValueAtTime(0.46, now + 0.02);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

      rumble.connect(lp);
      lp.connect(rg);
      rg.connect(sfxGain);
      rumble.start(now);
      rumble.stop(now + 3.7);
    }

    // 4. Durch-den-Berg-Burst-Kaskade: 20 aufeinanderfolgende Gesteins-Zerberst-Impulse über ~3.4s,
    //    die stark ausfaden & immer dumpfer werden, während der Strahl 200 Blöcke weit in den Berg rast!
    const burstCount = 20;
    let tOff = 0.045;
    for (let i = 0; i < burstCount; i++) {
      const frac = i / (burstCount - 1); // 0 = direkt vor dem UFO, 1 = 200 Blöcke tief im Berg
      const tStart = now + tOff;
      tOff += 0.055 + frac * 0.145; // zieht sich zunehmend in die Ferne

      const burstVol = 0.36 * Math.pow(1 - frac * 0.94, 1.9);
      const cutoff = Math.max(140, Math.round(2400 * Math.pow(1 - frac * 0.92, 1.75)));
      const burstDur = 0.14 + frac * 0.18;

      // Gesteins-Knacken (Noise-Burst)
      const rockSrc = this.host.createNoiseBufferSource(i % 2 === 0 ? 'white' : 'pink') || this.host.createNoiseBufferSource('brown');
      if (rockSrc) {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(cutoff, tStart);
        bp.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.35), tStart + burstDur);
        bp.Q.setValueAtTime(1.1 + frac * 0.8, tStart);

        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, tStart);
        ng.gain.linearRampToValueAtTime(burstVol, tStart + 0.008);
        ng.gain.exponentialRampToValueAtTime(0.0001, tStart + burstDur);

        rockSrc.connect(bp);
        bp.connect(ng);
        ng.connect(sfxGain);
        rockSrc.start(tStart);
        rockSrc.stop(tStart + burstDur + 0.03);
      }

      // Tiefer Fels-Thump pro Durchbruch
      const thump = ctx.createOscillator();
      const tg = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(130 - frac * 65, tStart);
      thump.frequency.exponentialRampToValueAtTime(32, tStart + burstDur);

      tg.gain.setValueAtTime(0.0001, tStart);
      tg.gain.linearRampToValueAtTime(burstVol * 0.65, tStart + 0.006);
      tg.gain.exponentialRampToValueAtTime(0.0001, tStart + burstDur);

      thump.connect(tg);
      tg.connect(sfxGain);
      thump.start(tStart);
      thump.stop(tStart + burstDur + 0.03);
    }
  }

  /**
   * Authentischer Mission-Control-Countdown-Beep (step: 10..1, 0 = Ignition).
   */
  playCountdownBeep(step = 10) {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const isFinalThree = step <= 3 && step >= 1;
    const isIgnition = step === 0;

    // 1. Mission-Control Telemetrie-Ton (NASA Quindar-Stil)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = isIgnition ? 'triangle' : 'sine';
    const freq = isIgnition ? 1318.5 : (isFinalThree ? 1046.5 : 880);
    const dur = isIgnition ? 0.34 : (isFinalThree ? 0.14 : 0.10);

    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isIgnition ? 0.16 : 0.095, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // 2. Bei 3, 2, 1: Tiefes Triebwerks-Vorwärm-Grollen aufbauen
    if (isFinalThree || isIgnition) {
      const rumble = this.host.createNoiseBufferSource('brown');
      if (rumble) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(isIgnition ? 340 : (140 + (4 - step) * 45), now);
        const rg = ctx.createGain();
        const peak = isIgnition ? 0.32 : (0.08 + (4 - step) * 0.04);
        const rDur = isIgnition ? 0.65 : 0.45;
        rg.gain.setValueAtTime(0.0001, now);
        rg.gain.linearRampToValueAtTime(peak, now + 0.06);
        rg.gain.exponentialRampToValueAtTime(0.0001, now + rDur);
        rumble.connect(lp);
        lp.connect(rg);
        rg.connect(sfxGain);
        rumble.start(now);
        rumble.stop(now + rDur + 0.03);
      }
    }
  }

  /**
   * Spricht ein einzelnes englisches Countdown-Wort über die Web Speech API (NASA Mission Control).
   */
  private _cachedEnVoice: SpeechSynthesisVoice | null | undefined = undefined;

  private _resolveEnVoice(): SpeechSynthesisVoice | null {
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
      const synth = window.speechSynthesis;
      if (this._cachedEnVoice !== undefined && this._cachedEnVoice !== null) return this._cachedEnVoice;
      const voices = synth.getVoices ? synth.getVoices() : [];
      if (voices.length > 0) {
        this._cachedEnVoice = voices.find(v => /en[-_]US/i.test(v.lang) && /Daniel|Alex|Aaron|Fred|Google US English|Samantha/i.test(v.name))
          || voices.find(v => /^en[-_]US/i.test(v.lang))
          || voices.find(v => /^en/i.test(v.lang))
          || null;
      }
      return this._cachedEnVoice || null;
    } catch (_) {
      return null;
    }
  }

  /**
   * Wärmt die Browser-/OS-Sprachsynthese vor dem ersten Countdown-Wort ("Ten") lautlos auf,
   * damit Stimmliste & Audio-Pipeline bereit sind und "Ten" nicht verzerrt oder abgeschnitten klingt.
   */
  warmUpCountdownSpeech() {
    if (this.host.muted) return;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const synth = window.speechSynthesis;
      const voice = this._resolveEnVoice();
      if (synth.speaking || synth.pending) synth.cancel();
      const primer = new SpeechSynthesisUtterance(' ');
      primer.lang = 'en-US';
      primer.volume = 0;
      primer.rate = 1.0;
      primer.pitch = 1.0;
      if (voice) primer.voice = voice;
      synth.speak(primer);
    } catch (_) {}
  }

  speakCountdownWord(word: string | number) {
    if (this.host.muted) return;
    try {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      const utt = new SpeechSynthesisUtterance(String(word));
      utt.lang = 'en-US';
      utt.rate = word === 'Ignition!' ? 0.92 : 0.96;
      utt.pitch = 0.94;
      utt.volume = 0.92;
      const voice = this._resolveEnVoice();
      if (voice) utt.voice = voice;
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
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Kraftvolles Triebwerks-Grollen (Sub-Bass + ansteigendes Brummen)
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(45, now);
    subOsc.frequency.linearRampToValueAtTime(85, now + 3.0);

    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(120, now);
    subFilter.frequency.linearRampToValueAtTime(320, now + 2.5);

    subGain.gain.setValueAtTime(0.01, now);
    subGain.gain.linearRampToValueAtTime(0.35, now + 0.8);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(sfxGain);
    subOsc.start(now);
    subOsc.stop(now + 3.6);

    // Braunes Triebwerks-Rauschen (Feuerstrahl)
    const src = this.host.createNoiseBufferSource('brown') || this.host.createNoiseBufferSource('white');
    if (src) {
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(250, now);
      nFilter.frequency.linearRampToValueAtTime(600, now + 2.5);
      nFilter.Q.value = 1.2;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.02, now);
      nGain.gain.linearRampToValueAtTime(0.45, now + 0.7);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 3.5);

      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(sfxGain);
      src.start(now);
      src.stop(now + 3.6);
    }
  }

  playSpaceWhoosh() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.8);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.8);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.25, now + 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 2.0);
  }

  playAtmosphericReentry() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const src = this.host.createNoiseBufferSource('brown') || this.host.createNoiseBufferSource('white');
    if (src) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, now);
      filter.frequency.linearRampToValueAtTime(180, now + 2.2);
      filter.Q.value = 2.0;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.32, now + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.4);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(sfxGain);
      src.start(now);
      src.stop(now + 2.5);
    }
  }

  private _landingBurnNodes: Array<{ stop: () => void }> = [];

  stopRocketLandingBurn() {
    if (!this._landingBurnNodes.length) return;
    for (const node of this._landingBurnNodes) {
      try { node.stop(); } catch (_) {}
    }
    this._landingBurnNodes = [];
  }

  /** Brems-Triebwerksstrahl während des senkrechten Landeanflugs (ca. 3.8 s). */
  playRocketLandingBurn(durationSec = 3.7) {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    this.stopRocketLandingBurn();
    const dur = Math.max(0.8, durationSec);
    const now = ctx.currentTime;

    // 1. Tiefer Bremsdüsen-Bass (leicht abfallende Drehzahl beim Abbremsen)
    const subOsc = ctx.createOscillator();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(72, now);
    subOsc.frequency.linearRampToValueAtTime(42, now + dur);

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(240, now);
    subFilter.frequency.linearRampToValueAtTime(110, now + dur);

    subGain.gain.setValueAtTime(0.01, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.35);
    subGain.gain.setValueAtTime(0.22, now + Math.max(0.5, dur - 0.55));
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    subOsc.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(sfxGain);
    subOsc.start(now);
    subOsc.stop(now + dur + 0.05);
    this._landingBurnNodes.push(subOsc);

    // 2. Kraftvolles Bremsstrahl-Rauschen (Ionendüsen / Retro-Schub)
    const src = this.host.createNoiseBufferSource('brown') || this.host.createNoiseBufferSource('white');
    if (src) {
      src.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(520, now);
      nFilter.frequency.linearRampToValueAtTime(210, now + dur);
      nFilter.Q.value = 1.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.01, now);
      nGain.gain.linearRampToValueAtTime(0.36, now + 0.3);
      nGain.gain.setValueAtTime(0.32, now + Math.max(0.5, dur - 0.5));
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(sfxGain);
      src.start(now);
      src.stop(now + dur + 0.05);
      this._landingBurnNodes.push(src);
    }
  }

  playRocketTouchdown() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Tiefer Rumpel-Impuls
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.45);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.52);

    // Druckluft-Zischen (Pneumatische Landestützen)
    const src = this.host.createNoiseBufferSource('white');
    if (src) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1200, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.18, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(sfxGain);
      src.start(now);
      src.stop(now + 0.65);
    }
  }

  playItemUse() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.18);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playArtifactFind() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // 1. Zischender Druckluft-Saugsound (Bandpass-Rauschen swept nach oben)
    const noise = this.host.createNoiseBufferSource('pink') || this.host.createNoiseBufferSource('white');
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
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Warmer harmonischer Erdwärme-Ladeton (Sinus 160Hz mit Phasing)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.4);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }
}
