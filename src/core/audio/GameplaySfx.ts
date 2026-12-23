import type { AudioHost } from './AudioTypes.js';

/**
 * Core gameplay, UI, mining, crafting, economy, and alert one-shot sound effects.
 */
export class GameplaySfx {
  private readonly host: AudioHost;
  private lastClickMs = 0;
  private lastTileDestroyMs = 0;
  private lastOreCollectMs = 0;
  private lastRadioSquawkMs = 0;

  constructor(host: AudioHost) {
    this.host = host;
  }

  // -----------------------------------------------------------------------
  // BLOCKZERSTÖRUNG (Satter Felsbruch + knackiger Stein-Crunch mit Pitch-Variation)
  // -----------------------------------------------------------------------
  playTileDestroy(material: 'earth' | 'stone' | 'ore' | 'rare_ore' = 'stone') {
    if (this.host.muted) return;
    const nowPerf = performance.now();
    if (this.lastTileDestroyMs && (nowPerf - this.lastTileDestroyMs) < 48) return;
    this.lastTileDestroyMs = nowPerf;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Material-Nuance + ±12% Pitch-Variation, damit nicht jeder Block identisch klingt
    const matScale = material === 'earth' ? 0.84 : (material === 'rare_ore' ? 1.12 : (material === 'ore' ? 1.05 : 1.0));
    const pitchVar = (0.88 + Math.random() * 0.24) * matScale;

    // A) Bässe & Wucht (Thump mit 4ms knackfreiem Attack)
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(118 * pitchVar, now);
    boom.frequency.exponentialRampToValueAtTime(34 * pitchVar, now + 0.16);

    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.24, now + 0.004);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    boom.connect(boomGain);
    boomGain.connect(sfxGain);
    boom.start(now);
    boom.stop(now + 0.19);
    boom.onended = () => {
      try { boom.disconnect(); boomGain.disconnect(); } catch (_) {}
    };

    // B) Schutt & Bruch-Splitter (Brown Noise Burst)
    const noise = this.host.createNoiseBufferSource('brown');
    if (noise) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(620 * pitchVar, now);
      flt.frequency.exponentialRampToValueAtTime(95, now + 0.19);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.20, now + 0.004);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);

      noise.connect(flt);
      flt.connect(noiseGain);
      noiseGain.connect(sfxGain);
      noise.start(now);
      noise.stop(now + 0.21);
      noise.onended = () => {
        try { noise.disconnect(); flt.disconnect(); noiseGain.disconnect(); } catch (_) {}
      };
    }

    // C) Kurzer, knackiger Gesteins-Crunch (24ms hoher Splitter-Impuls)
    const crunch = this.host.createNoiseBufferSource('white');
    if (crunch) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 * pitchVar, now);
      bp.Q.setValueAtTime(2.2, now);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.085, now + 0.002);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      crunch.connect(bp);
      bp.connect(cGain);
      cGain.connect(sfxGain);
      crunch.start(now);
      crunch.stop(now + 0.032);
      crunch.onended = () => {
        try { crunch.disconnect(); bp.disconnect(); cGain.disconnect(); } catch (_) {}
      };
    }

    // D) Dezenter metallisch/kristalliner Klang-Akzent beim Durchbrechen einer Erzader
    if (material === 'ore' || material === 'rare_ore') {
      const ping = ctx.createOscillator();
      const pingGain = ctx.createGain();
      ping.type = material === 'rare_ore' ? 'sine' : 'triangle';
      const baseHz = material === 'rare_ore' ? 1480 : 1040;
      ping.frequency.setValueAtTime(baseHz * (0.95 + Math.random() * 0.1), now);
      ping.frequency.exponentialRampToValueAtTime(baseHz * 1.18, now + 0.065);
      pingGain.gain.setValueAtTime(0.0001, now);
      pingGain.gain.linearRampToValueAtTime(material === 'rare_ore' ? 0.085 : 0.055, now + 0.003);
      pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      ping.connect(pingGain);
      pingGain.connect(sfxGain);
      ping.start(now);
      ping.stop(now + 0.08);
      ping.onended = () => {
        try { ping.disconnect(); pingGain.disconnect(); } catch (_) {}
      };
    }
  }

  // -----------------------------------------------------------------------
  // FUNK-KNACKSEN (VEIN-Link Signalverlust / Wiederverbindung unter Tage)
  // -----------------------------------------------------------------------
  playRadioSquawk(connected: boolean) {
    if (this.host.muted) return;
    const nowPerf = performance.now();
    if (this.lastRadioSquawkMs && (nowPerf - this.lastRadioSquawkMs) < 600) return;
    this.lastRadioSquawkMs = nowPerf;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // A) Kurzes Bandpass-Funkrauschen (55ms Squelch)
    const staticSrc = this.host.createNoiseBufferSource('white');
    if (staticSrc) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(connected ? 2100 : 1650, now);
      bp.Q.setValueAtTime(4.2, now);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, now);
      sGain.gain.linearRampToValueAtTime(0.075, now + 0.004);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

      staticSrc.connect(bp);
      bp.connect(sGain);
      sGain.connect(sfxGain);
      staticSrc.start(now);
      staticSrc.stop(now + 0.06);
      staticSrc.onended = () => {
        try { staticSrc.disconnect(); bp.disconnect(); sGain.disconnect(); } catch (_) {}
      };
    }

    // B) Kurzer Funk-Quittungston (aufsteigend bei Verbindung, abfallend bei Abriss)
    const beep = ctx.createOscillator();
    const bGain = ctx.createGain();
    beep.type = 'sine';
    beep.frequency.setValueAtTime(connected ? 880 : 760, now + 0.015);
    beep.frequency.exponentialRampToValueAtTime(connected ? 1240 : 460, now + 0.055);
    bGain.gain.setValueAtTime(0.0001, now + 0.015);
    bGain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    beep.connect(bGain);
    bGain.connect(sfxGain);
    beep.start(now + 0.015);
    beep.stop(now + 0.07);
    beep.onended = () => {
      try { beep.disconnect(); bGain.disconnect(); } catch (_) {}
    };
  }

  // -----------------------------------------------------------------------
  // ERZ / KRISTALL AUFSAMMELN (Harmonische Mineral-Chimes ohne Combo-Leiern)
  // -----------------------------------------------------------------------
  playOreCollect(rarity = 1) {
    if (this.host.muted) return;
    const nowPerf = performance.now();
    if (this.lastOreCollectMs && (nowPerf - this.lastOreCollectMs) < 45) return;
    this.lastOreCollectMs = nowPerf;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // Harmonische Tonleiter (C-Dur Pentatonik nach Seltenheit 1..5)
    const scale = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];
    const r = Math.max(1, Math.min(5, Math.round(rarity || 1)));
    const baseIndex = Math.min(scale.length - 2, r - 1);
    const f1 = scale[baseIndex];
    const f2 = scale[baseIndex + 1];

    // Primärton (klarer Sinus)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(f1, now);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.linearRampToValueAtTime(0.11, now + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc1.connect(gain1);
    gain1.connect(sfxGain);
    osc1.start(now);
    osc1.stop(now + 0.23);
    osc1.onended = () => {
      try { osc1.disconnect(); gain1.disconnect(); } catch (_) {}
    };

    // Sekundärton (zarte Glocken-Oberwelle 32ms verzögert)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f2, now + 0.032);
    gain2.gain.setValueAtTime(0.0001, now + 0.032);
    gain2.gain.linearRampToValueAtTime(0.075, now + 0.037);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    osc2.connect(gain2);
    gain2.connect(sfxGain);
    osc2.start(now + 0.032);
    osc2.stop(now + 0.27);
    osc2.onended = () => {
      try { osc2.disconnect(); gain2.disconnect(); } catch (_) {}
    };

    // 3. Kristall-Sparkle-Ton bei seltenen Erzen (Gold, Smaragd, Diamant, Mars-Kerne...)
    if (r >= 3) {
      const osc3 = ctx.createOscillator();
      const gain3 = ctx.createGain();
      osc3.type = 'triangle';
      osc3.frequency.setValueAtTime(f2 * 1.5, now + 0.068);
      gain3.gain.setValueAtTime(0.0001, now + 0.068);
      gain3.gain.linearRampToValueAtTime(0.048, now + 0.074);
      gain3.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc3.connect(gain3);
      gain3.connect(sfxGain);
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
  // UI KLICK (Sehr dezent, weich & unaufdringlich)
  // -----------------------------------------------------------------------
  playClick() {
    if (this.host.muted) return;
    const nowMs = performance.now();
    if (this.lastClickMs && (nowMs - this.lastClickMs) < 120) return;
    this.lastClickMs = nowMs;

    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.015);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

      osc.connect(gain);
      gain.connect(sfxGain);

      osc.start(now);
      osc.stop(now + 0.018);
      osc.onended = () => {
        try { osc.disconnect(); gain.disconnect(); } catch (_) {}
      };
    } catch (_) {}
  }

  /**
   * Tiefer, kristallklarer Seismik-/Sonar-Ping für den Untertage-Scan.
   */
  playSeismicPing() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // 1. Sub-Impuls (seismischer Bodenstoß, satt & tief)
    const sub = ctx.createOscillator();
    const subG = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    subG.gain.setValueAtTime(0.0001, now);
    subG.gain.linearRampToValueAtTime(0.24, now + 0.01);
    subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    sub.connect(subG);
    subG.connect(sfxGain);
    sub.start(now);
    sub.stop(now + 0.34);

    // 2. Tiefer, ruhiger Untertage-Sonar-Ping (460Hz -> 340Hz)
    const ping = ctx.createOscillator();
    const pingG = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(460, now + 0.02);
    ping.frequency.exponentialRampToValueAtTime(340, now + 0.78);
    pingG.gain.setValueAtTime(0.0001, now + 0.02);
    pingG.gain.linearRampToValueAtTime(0.11, now + 0.035);
    pingG.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
    ping.connect(pingG);
    pingG.connect(sfxGain);
    ping.start(now + 0.02);
    ping.stop(now + 0.88);
  }

  /**
   * Warmer, satter Kassen-/Gutschrift-Sound beim Verkaufen (tief, klar, niemals schrill).
   */
  playCashCascade(itemCount = 1) {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
  // MODUL-UPGRADE / FORSCHUNG (Triumphaler Level-Up Akkord)
  // -----------------------------------------------------------------------
  playUpgrade() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
  // SCHMELZOFEN & FERTIGUNG (Harmonischer Amboss-Chime / Fertig-Klang)
  // -----------------------------------------------------------------------
  playSmelt() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
  // OFEN / BRENNKAMMER (Feuerstoss)
  // -----------------------------------------------------------------------
  playFurnace() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const fire = this.host.createNoiseBufferSource('brown');
    if (fire) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(320, now);
      flt.frequency.linearRampToValueAtTime(580, now + 0.25);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      fire.connect(flt);
      flt.connect(gain);
      gain.connect(sfxGain);
      fire.start(now);
      fire.stop(now + 0.26);
    }
  }

  // Schwerer metallischer Register-/Schalter-Klack für die Fabrik-Konsole
  playMetalClack() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.055);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);

    const click = this.host.createNoiseBufferSource('white');
    if (click) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.setValueAtTime(2.4, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
      click.connect(bp);
      bp.connect(nGain);
      nGain.connect(sfxGain);
      click.start(now);
      click.stop(now + 0.04);
    }
  }

  // Kohle nachlegen + kurzes Zischen/Aufflammen in der Brennkammer
  playCoalFeed() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    // Dumpfer Klappen-Schlag
    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.08);
    tGain.gain.setValueAtTime(0.16, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    thud.connect(tGain);
    tGain.connect(sfxGain);
    thud.start(now);
    thud.stop(now + 0.1);

    // Kurzes Aufflammen / Zischen
    const hiss = this.host.createNoiseBufferSource('pink');
    if (hiss) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(700, now + 0.02);
      flt.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.001, now);
      hGain.gain.linearRampToValueAtTime(0.09, now + 0.05);
      hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      hiss.connect(flt);
      flt.connect(hGain);
      hGain.connect(sfxGain);
      hiss.start(now);
      hiss.stop(now + 0.25);
    }
  }

  // -----------------------------------------------------------------------
  // FEHLER / WARNUNG (Sanfter Tech-Doppelton)
  // -----------------------------------------------------------------------
  playError() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(160, now + 0.08);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      try { osc.disconnect(); gain.disconnect(); } catch (_) {}
    };
  }

  // -----------------------------------------------------------------------
  // LADERAUM VOLL / ERZ VERFÄLLT (Dezenter, klar erkennbarer Doppelton)
  // -----------------------------------------------------------------------
  playCargoFull() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
  // SCHADEN (Karosserie-Aufprall / Kratzen)
  // -----------------------------------------------------------------------
  playDamage() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    const clank = ctx.createOscillator();
    const clankGain = ctx.createGain();
    clank.type = 'sawtooth';
    clank.frequency.setValueAtTime(140, now);
    clank.frequency.exponentialRampToValueAtTime(40, now + 0.14);

    clankGain.gain.setValueAtTime(0.16, now);
    clankGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    clank.connect(clankGain);
    clankGain.connect(sfxGain);
    clank.start(now);
    clank.stop(now + 0.14);
  }

  // -----------------------------------------------------------------------
  // COCKPIT TANKALARM / RÜCKKEHR-WARNUNG (Harmonischer Sci-Fi Bordcomputer Chime)
  // -----------------------------------------------------------------------
  playCockpitAlarm() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;

    // Zwei edle, melodische Chime-Impulse (E5 -> B5, Quinte aufsteigend)
    const pulses = [
      { freq: 659.25, timeOffset: 0.0 },  // E5
      { freq: 987.77, timeOffset: 0.16 }  // B5
    ];

    pulses.forEach(({ freq, timeOffset }) => {
      const t = now + timeOffset;
      const duration = 0.28;

      const osc = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const subTone = ctx.createOscillator();
      const noteGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      oscHarmonic.type = 'triangle';
      oscHarmonic.frequency.setValueAtTime(freq * 2, t);

      subTone.type = 'sine';
      subTone.frequency.setValueAtTime(freq * 0.5, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);
      filter.frequency.exponentialRampToValueAtTime(1400, t + duration);
      filter.Q.setValueAtTime(1.5, t);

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
  // SCHWEISSEN (Lichtbogen-Zischen & Knistern)
  // -----------------------------------------------------------------------
  playWeldSparks() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
    if (!ctx || !sfxGain) return;

    const now = ctx.currentTime;
    const noise = this.host.createNoiseBufferSource('pink');
    if (noise) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2200 + (Math.random() - 0.5) * 800, now);
      flt.Q.setValueAtTime(3.5, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

      noise.connect(flt);
      flt.connect(gain);
      gain.connect(sfxGain);
      noise.start(now);
      noise.stop(now + 0.09);
    }
  }

  playRefuelComplete() {
    if (this.host.muted) return;
    this.host.ensureContext();
    const { ctx, sfxGain } = this.host;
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
}
