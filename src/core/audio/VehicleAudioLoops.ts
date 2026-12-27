import type { AudioHost } from './AudioTypes.js';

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

/**
 * Continuous vehicle & tool audio loops:
 * drive tracks, jetpack thrusters, rock drill, fuel pump, and overclock capacitor charge.
 * Uses persistent buses with smooth gain ramping to prevent clicks/pops.
 */
export class VehicleAudioLoops {
  private readonly host: AudioHost;

  jetpackGen = 0;
  jetpackActive = false;
  private jetpackNodes: JetpackNodes | null = null;
  private jetpackStopTimer: ReturnType<typeof setTimeout> | null = null;

  drillGen = 0;
  drillActive = false;
  private drillNodes: DrillNodes | null = null;
  private drillStopTimer: ReturnType<typeof setTimeout> | null = null;
  allowMenuDrill = false;

  driveGen = 0;
  driveActive = false;
  private driveNodes: DriveNodes | null = null;
  private driveStopTimer: ReturnType<typeof setTimeout> | null = null;

  refuelGen = 0;
  refuelActive = false;
  private refuelNodes: RefuelNodes | null = null;

  private overclockNodes: OverclockNodes | null = null;

  ufoMode = false;
  private ufoHoverNodes: { gain: GainNode; osc1: OscillatorNode; osc2: OscillatorNode; lfo: OscillatorNode } | null = null;
  private ufoLaserNodes: { gain: GainNode; osc: OscillatorNode; lfo: OscillatorNode } | null = null;

  constructor(host: AudioHost) {
    this.host = host;
  }

  setUfoMode(enabled: boolean) {
    const next = !!enabled;
    if (this.ufoMode === next) return;
    this.stopDrive(true);
    this.stopJetpack(true);
    this.stopDrilling(true);
    this.ufoMode = next;
  }

  private ensureUfoHoverNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.ufoHoverNodes || !ctx || !sfxGain) return this.ufoHoverNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.setValueAtTime(1.6, now);
    filter.connect(gain);

    // Klassisches waberndes Sci-Fi UFO-Summen (2 leicht verstimmte Oszillatoren + 6.5 Hz Wobble-LFO)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(175, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(262, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(6.5, now);

    const lfoGain1 = ctx.createGain();
    lfoGain1.gain.setValueAtTime(26, now);
    const lfoGain2 = ctx.createGain();
    lfoGain2.gain.setValueAtTime(38, now);

    lfo.connect(lfoGain1);
    lfoGain1.connect(osc1.frequency);
    lfo.connect(lfoGain2);
    lfoGain2.connect(osc2.frequency);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.45, now);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);

    this.ufoHoverNodes = { gain, osc1, osc2, lfo };
    return this.ufoHoverNodes;
  }

  private ensureUfoLaserNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.ufoLaserNodes || !ctx || !sfxGain) return this.ufoLaserNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.Q.setValueAtTime(2.4, now);
    filter.connect(gain);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(19, now);

    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(55, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    osc.connect(filter);
    osc.start(now);
    lfo.start(now);

    this.ufoLaserNodes = { gain, osc, lfo };
    return this.ufoLaserNodes;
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

  // -----------------------------------------------------------------------
  // 1. FAHREN (Persistenter, 100% knackfreier Bus – kein Node-Erstellen/Zerstören bei Richtungswechsel)
  // -----------------------------------------------------------------------
  private ensureDriveNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.driveNodes || !ctx || !sfxGain) return this.driveNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    // 1. Sehr tiefer, dumpfer Diesel-Kolben Grundton (38 Hz, tiefpassgefiltert bei 85 Hz)
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(38, now);

    const osc1Flt = ctx.createBiquadFilter();
    osc1Flt.type = 'lowpass';
    osc1Flt.frequency.setValueAtTime(85, now);

    const osc1Gain = ctx.createGain();
    osc1Gain.gain.setValueAtTime(0.35, now);

    osc1.connect(osc1Flt);
    osc1Flt.connect(osc1Gain);
    osc1Gain.connect(gain);
    osc1.start(now);

    // 2. Kettenabroll- und Schotterknirschen (nahtloses Brown + Pink Noise)
    const brownNoise = this.host.createNoiseBufferSource('brown');
    if (brownNoise) {
      const brownFlt = ctx.createBiquadFilter();
      brownFlt.type = 'bandpass';
      brownFlt.frequency.setValueAtTime(180, now);
      brownFlt.Q.setValueAtTime(0.8, now);

      const brownGain = ctx.createGain();
      brownGain.gain.setValueAtTime(0.45, now);

      brownNoise.connect(brownFlt);
      brownFlt.connect(brownGain);
      brownGain.connect(gain);
      brownNoise.start(now);
    }

    const pinkNoise = this.host.createNoiseBufferSource('pink');
    if (pinkNoise) {
      const pinkFlt = ctx.createBiquadFilter();
      pinkFlt.type = 'lowpass';
      pinkFlt.frequency.setValueAtTime(450, now);

      const pinkGain = ctx.createGain();
      pinkGain.gain.setValueAtTime(0.2, now);

      pinkNoise.connect(pinkFlt);
      pinkFlt.connect(pinkGain);
      pinkGain.connect(gain);
      pinkNoise.start(now);
    }

    this.driveNodes = { gain, osc1, brownNoise, pinkNoise };
    return this.driveNodes;
  }

  startDrive() {
    if (this.host.isMenuOpen()) return;
    this.host.ensureContext();
    if (!this.host.ctx) return;

    if (this.driveStopTimer) {
      clearTimeout(this.driveStopTimer);
      this.driveStopTimer = null;
    }

    if (this.ufoMode) {
      const ufo = this.ensureUfoHoverNodes();
      if (!ufo || this.driveActive) return;
      this.driveActive = true;
      this.host._smoothGainTo(ufo.gain.gain, 0.055, 0.03);
      return;
    }

    const nodes = this.ensureDriveNodes();
    if (!nodes) return;
    if (this.driveActive) return;

    this.driveActive = true;
    this.host._smoothGainTo(nodes.gain.gain, 0.065, 0.025);
  }

  stopDrive(immediate = false) {
    if (!this.driveActive && !this.driveStopTimer) return;
    const doStop = () => {
      this.driveStopTimer = null;
      if (!this.driveActive) return;
      this.driveActive = false;
      if (!this.host.ctx) return;
      if (this.driveNodes) {
        this.host._smoothGainTo(this.driveNodes.gain.gain, 0.0001, 0.022);
      }
      if (this.ufoHoverNodes && !this.jetpackActive) {
        this.host._smoothGainTo(this.ufoHoverNodes.gain.gain, 0.0001, 0.03);
      }
    };
    if (immediate) {
      if (this.driveStopTimer) {
        clearTimeout(this.driveStopTimer);
        this.driveStopTimer = null;
      }
      doStop();
    } else if (!this.driveStopTimer) {
      this.driveStopTimer = setTimeout(doStop, 55);
    }
  }

  // -----------------------------------------------------------------------
  // 2. JETPACK (Persistenter, 100% knackfreier Schubdüsen-Bus)
  // -----------------------------------------------------------------------
  private ensureJetpackNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.jetpackNodes || !ctx || !sfxGain) return this.jetpackNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    // 1. Aerodynamisches Haupt-Rauschen (Pink Noise)
    const noise = this.host.createNoiseBufferSource('pink');
    const noiseFlt = ctx.createBiquadFilter();
    noiseFlt.type = 'lowpass';
    noiseFlt.frequency.setValueAtTime(540, now);
    noiseFlt.Q.setValueAtTime(0.7, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.42, now);

    if (noise) {
      noise.connect(noiseFlt);
      noiseFlt.connect(noiseGain);
      noiseGain.connect(gain);
      noise.start(now);
    }

    // 2. Tiefes Wummern / Schubdruck (Brown Noise)
    const brownNoise = this.host.createNoiseBufferSource('brown');
    const brownFlt = ctx.createBiquadFilter();
    brownFlt.type = 'lowpass';
    brownFlt.frequency.setValueAtTime(220, now);

    const brownGain = ctx.createGain();
    brownGain.gain.setValueAtTime(0.35, now);

    if (brownNoise) {
      brownNoise.connect(brownFlt);
      brownFlt.connect(brownGain);
      brownGain.connect(gain);
      brownNoise.start(now);
    }

    this.jetpackNodes = { gain, noise, brownNoise };
    return this.jetpackNodes;
  }

  startJetpack() {
    if (this.host.isMenuOpen()) return;
    this.host.ensureContext();
    if (!this.host.ctx) return;

    if (this.jetpackStopTimer) {
      clearTimeout(this.jetpackStopTimer);
      this.jetpackStopTimer = null;
    }

    if (this.ufoMode) {
      const ufo = this.ensureUfoHoverNodes();
      if (!ufo || this.jetpackActive) return;
      this.jetpackActive = true;
      this.host._smoothGainTo(ufo.gain.gain, 0.075, 0.03);
      return;
    }

    const nodes = this.ensureJetpackNodes();
    if (!nodes) return;
    if (this.jetpackActive) return;

    this.jetpackActive = true;
    this.host._smoothGainTo(nodes.gain.gain, 0.085, 0.025);
  }

  stopJetpack(immediate = false) {
    if (!this.jetpackActive && !this.jetpackStopTimer) return;
    const doStop = () => {
      this.jetpackStopTimer = null;
      if (!this.jetpackActive) return;
      this.jetpackActive = false;
      if (!this.host.ctx) return;
      if (this.jetpackNodes) {
        this.host._smoothGainTo(this.jetpackNodes.gain.gain, 0.0001, 0.022);
      }
      if (this.ufoHoverNodes && !this.driveActive) {
        this.host._smoothGainTo(this.ufoHoverNodes.gain.gain, 0.0001, 0.03);
      }
    };
    if (immediate) {
      if (this.jetpackStopTimer) {
        clearTimeout(this.jetpackStopTimer);
        this.jetpackStopTimer = null;
      }
      doStop();
    } else if (!this.jetpackStopTimer) {
      this.jetpackStopTimer = setTimeout(doStop, 55);
    }
  }

  playJetpack() {
    if (!this.jetpackActive) this.startJetpack();
  }

  // -----------------------------------------------------------------------
  // 3. BOHREN (Persistenter, 100% knackfreier Gesteinsfräsen-Bus)
  // -----------------------------------------------------------------------
  private ensureDrillNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.drillNodes || !ctx || !sfxGain) return this.drillNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    // 1. Tiefer Fräskopf-Motor (sattes, tiefes Brummen ohne Quietschen)
    const motor = ctx.createOscillator();
    motor.type = 'triangle';
    motor.frequency.setValueAtTime(54, now);

    // 2. Zahnrad-Vibration
    const gear = ctx.createOscillator();
    gear.type = 'sawtooth';
    gear.frequency.setValueAtTime(108, now);
    const gearGain = ctx.createGain();
    gearGain.gain.setValueAtTime(0.14, now);

    // LFO für rotierenden Bohrschlag (12 Hz, sauber über lfoGain begrenzt)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(12, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(4.5, now);
    lfo.connect(lfoGain);
    lfoGain.connect(motor.frequency);
    lfoGain.connect(gear.frequency);

    // 3. Organisches, dumpfes Stein-Schleifen (Brown Noise tief gefiltert statt hohem 520-Hz-Quietschen)
    const stoneNoise = this.host.createNoiseBufferSource('brown');
    const stoneFlt = ctx.createBiquadFilter();
    stoneFlt.type = 'bandpass';
    stoneFlt.frequency.setValueAtTime(260, now);
    stoneFlt.Q.setValueAtTime(1.0, now);
    const stoneGain = ctx.createGain();
    stoneGain.gain.setValueAtTime(0.5, now);

    // Langsamer Filter-Drift verhindert monotones Brummen beim Dauerbohren
    const driftLfo = ctx.createOscillator();
    const driftGain = ctx.createGain();
    driftLfo.type = 'sine';
    driftLfo.frequency.setValueAtTime(0.65, now);
    driftGain.gain.setValueAtTime(45, now);
    driftLfo.connect(driftGain);
    driftGain.connect(stoneFlt.frequency);
    driftLfo.start(now);

    if (stoneNoise) {
      stoneNoise.connect(stoneFlt);
      stoneFlt.connect(stoneGain);
      stoneGain.connect(gain);
      stoneNoise.start(now);
    }

    const motorFlt = ctx.createBiquadFilter();
    motorFlt.type = 'lowpass';
    motorFlt.frequency.setValueAtTime(210, now);

    motor.connect(motorFlt);
    gear.connect(gearGain);
    gearGain.connect(motorFlt);
    motorFlt.connect(gain);

    motor.start(now);
    gear.start(now);
    lfo.start(now);

    this.drillNodes = { gain, motor, gear, lfo, lfoGain, stoneNoise };
    return this.drillNodes;
  }

  startDrilling(allowOnMenu = false) {
    if (!allowOnMenu && this.host.isMenuOpen()) return;
    this.host.ensureContext();
    if (!this.host.ctx) return;

    if (this.drillStopTimer) {
      clearTimeout(this.drillStopTimer);
      this.drillStopTimer = null;
    }

    this.allowMenuDrill = !!allowOnMenu;
    if (this.ufoMode) {
      const laser = this.ensureUfoLaserNodes();
      if (!laser || this.drillActive) return;
      this.drillActive = true;
      this.host._smoothGainTo(laser.gain.gain, 0.055, 0.02);
      return;
    }

    const nodes = this.ensureDrillNodes();
    if (!nodes) return;
    if (this.drillActive) return;

    this.drillActive = true;
    this.host._smoothGainTo(nodes.gain.gain, 0.08, 0.02);
  }

  stopDrilling(immediate = false) {
    this.allowMenuDrill = false;
    if (!this.drillActive && !this.drillStopTimer) return;
    const doStop = () => {
      this.drillStopTimer = null;
      if (!this.drillActive) return;
      this.drillActive = false;
      if (!this.host.ctx) return;
      if (this.drillNodes) {
        this.host._smoothGainTo(this.drillNodes.gain.gain, 0.0001, 0.02);
      }
      if (this.ufoLaserNodes) {
        this.host._smoothGainTo(this.ufoLaserNodes.gain.gain, 0.0001, 0.02);
      }
    };
    if (immediate) {
      if (this.drillStopTimer) {
        clearTimeout(this.drillStopTimer);
        this.drillStopTimer = null;
      }
      doStop();
    } else if (!this.drillStopTimer) {
      this.drillStopTimer = setTimeout(doStop, 55);
    }
  }

  stopDrill(immediate = false) {
    this.stopDrilling(immediate);
  }

  playDrillTick() {
    if (!this.drillActive) this.startDrilling();
  }

  // -----------------------------------------------------------------------
  // 4. BETANKUNG (Persistenter, 100% knackfreier Pumpen-Bus)
  // -----------------------------------------------------------------------
  private ensureRefuelNodes() {
    const { ctx, sfxGain } = this.host;
    if (this.refuelNodes || !ctx || !sfxGain) return this.refuelNodes;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.connect(sfxGain);

    // 1. Sanfter Niederfrequenz-Pumpen-Puls (52 Hz Dreieckswelle)
    const pumpOsc = ctx.createOscillator();
    pumpOsc.type = 'triangle';
    pumpOsc.frequency.setValueAtTime(52, now);

    const pumpFlt = ctx.createBiquadFilter();
    pumpFlt.type = 'lowpass';
    pumpFlt.frequency.setValueAtTime(140, now);

    const pumpGain = ctx.createGain();
    pumpGain.gain.setValueAtTime(0.55, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(4.8, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.15, now);
    lfo.connect(lfoGain);
    lfoGain.connect(pumpGain.gain);

    pumpOsc.connect(pumpFlt);
    pumpFlt.connect(pumpGain);
    pumpGain.connect(gain);
    pumpOsc.start(now);
    lfo.start(now);

    // 2. Flüssigkeits-Durchfluss im Schlauch (Pink Noise)
    const flowNoise = this.host.createNoiseBufferSource('pink');
    if (flowNoise) {
      const flowFlt = ctx.createBiquadFilter();
      flowFlt.type = 'bandpass';
      flowFlt.frequency.setValueAtTime(480, now);
      flowFlt.Q.setValueAtTime(1.6, now);

      const flowGain = ctx.createGain();
      flowGain.gain.setValueAtTime(0.48, now);

      flowNoise.connect(flowFlt);
      flowFlt.connect(flowGain);
      flowGain.connect(gain);
      flowNoise.start(now);
    }

    // 3. Dezenter Lade-Summton (176 Hz)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sine';
    humOsc.frequency.setValueAtTime(176, now);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.18, now);
    humOsc.connect(humGain);
    humGain.connect(gain);
    humOsc.start(now);

    this.refuelNodes = { gain, pumpOsc, lfo, lfoGain, flowNoise, humOsc };
    return this.refuelNodes;
  }

  startRefuel() {
    if (this.host.isMenuOpen()) return;
    this.host.ensureContext();
    if (!this.host.ctx) return;

    const nodes = this.ensureRefuelNodes();
    if (!nodes) return;
    if (this.refuelActive) return;

    this.refuelActive = true;
    const now = this.host.ctx.currentTime;
    nodes.gain.gain.setTargetAtTime(0.16, now, 0.03);
  }

  stopRefuel() {
    if (!this.refuelActive) return;
    this.refuelActive = false;
    const nodes = this.refuelNodes;
    if (!nodes || !this.host.ctx) return;

    const now = this.host.ctx.currentTime;
    nodes.gain.gain.setTargetAtTime(0, now, 0.025);
  }

  // -----------------------------------------------------------------------
  // 5. ÜBERTAKTUNG (Kontinuierlicher Auflade-Sound für SOS-Funkchip)
  // -----------------------------------------------------------------------
  startOverclockCharge(durationSec = 7.4) {
    this.stopOverclockCharge();
    this.host.ensureContext();
    const { ctx, sfxGain, muted } = this.host;
    if (!ctx || !sfxGain || muted) return;

    const now = ctx.currentTime;
    const end = now + Math.max(1, durationSec);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.11, now + 0.4);
    master.gain.linearRampToValueAtTime(0.18, end);
    master.connect(sfxGain);

    // 1. Haupt-Auflade-Ton (Kondensator-Heulen 115 Hz -> 920 Hz)
    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sine';
    mainOsc.frequency.setValueAtTime(115, now);
    mainOsc.frequency.exponentialRampToValueAtTime(920, end);
    const mainGain = ctx.createGain();
    mainGain.gain.setValueAtTime(0.55, now);
    mainOsc.connect(mainGain);
    mainGain.connect(master);

    // 2. Elektrisches Spulen-Summen (Sägezahn durch ansteigenden Tiefpass)
    const humOsc = ctx.createOscillator();
    humOsc.type = 'sawtooth';
    humOsc.frequency.setValueAtTime(58, now);
    humOsc.frequency.exponentialRampToValueAtTime(230, end);
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.setValueAtTime(180, now);
    humFilter.frequency.exponentialRampToValueAtTime(1500, end);
    humFilter.Q.setValueAtTime(3.2, now);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.32, now);
    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);

    // 3. Beschleunigendes Puls-LFO (3 Hz -> 16 Hz)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3, now);
    lfo.frequency.exponentialRampToValueAtTime(16, end);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(0.035, now);
    lfo.connect(lfoGain);
    lfoGain.connect(master.gain);

    mainOsc.start(now);
    humOsc.start(now);
    lfo.start(now);

    this.overclockNodes = { master, mainOsc, humOsc, lfo };
  }

  stopOverclockCharge() {
    const nodes = this.overclockNodes;
    if (!nodes) return;
    this.overclockNodes = null;
    try {
      if (this.host.ctx) {
        const now = this.host.ctx.currentTime;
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
