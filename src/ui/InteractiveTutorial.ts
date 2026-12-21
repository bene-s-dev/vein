import { icon, refreshIcons } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { TutorialModal } from './TutorialModal.js';
import { TANK_TIERS } from '../config/vehicleTiers.js';

const FIRST_UPGRADE_COST = TANK_TIERS[1]?.cost || 1200;
const FIRST_UPGRADE_COST_STR = `€${FIRST_UPGRADE_COST.toLocaleString('de-DE')}`;

export type TutorialState = 'pending' | 'active' | 'done' | 'skipped';

export interface TutorialStepProgress {
  text: string;
  pct: number;
}

export interface InteractiveTutorialStep {
  id: string;
  icon: string;
  title: string;
  hint: string;
  getProgress: (p: any, bs?: any) => TutorialStepProgress;
  isDone: (p: any, bs?: any) => boolean;
}

export interface InteractiveTutorialSaveData {
  state: TutorialState;
  stepIndex: number;
  baselineCashEarned: number;
}

/**
 * InteractiveTutorial.ts
 * Dynamisches, mitlaufendes Live-Tutorial für neue Spiele.
 */
export class InteractiveTutorial {
  scene: any;
  state: TutorialState;
  stepIndex: number;
  baselineCashEarned: number;
  choiceEl: HTMLElement | null;
  bannerEl: HTMLElement | null;
  _lastRenderKey: string;
  _checkAccumMs: number;
  _celebrating: boolean;
  _stallElapsedMs: number;
  _lastProgressSig: string;
  _stallHintVisible: boolean;
  _shownDirectionLockTip: boolean;
  _shownTapInspectTip: boolean;
  steps: InteractiveTutorialStep[];

  constructor(scene: any) {
    this.scene = scene;
    this.state = 'done';
    this.stepIndex = 0;
    this.baselineCashEarned = 0;
    this.choiceEl = null;
    this.bannerEl = null;
    this._lastRenderKey = '';
    this._checkAccumMs = 0;
    this._celebrating = false;
    this._stallElapsedMs = 0;
    this._lastProgressSig = '';
    this._stallHintVisible = false;
    this._shownDirectionLockTip = false;
    this._shownTapInspectTip = false;

    this.steps = [
      {
        id: 'dig',
        icon: 'pickaxe',
        title: 'Schacht betreten & bohren',
        hint: 'Fahre nach rechts zum Schacht-Eingang und grabe dich mindestens 3 m tief in die Erde.',
        getProgress: (p) => {
          const depth = p?.getDepth ? p.getDepth() : Math.max(0, Math.floor(p?.gy || 0));
          const mined = p?.stats?.totalTilesMined || 0;
          const pct = Math.min(100, Math.round((Math.max(depth, Math.min(3, mined)) / 3) * 100));
          return { text: `${Math.min(3, depth)} / 3 m`, pct };
        },
        isDone: (p) => {
          const depth = p?.getDepth ? p.getDepth() : Math.max(0, Math.floor(p?.gy || 0));
          return depth >= 3 || (p?.stats?.totalTilesMined || 0) >= 4;
        }
      },
      {
        id: 'mine_ore',
        icon: 'gem',
        title: 'Erste Erze fördern',
        hint: 'Grabe weiter nach Kohle oder Kupfer und sammle mindestens 5 Erze.',
        getProgress: (p) => {
          const cargo = p?.cargo?.length || 0;
          const minedOres = Object.values((p?.stats?.totalOresMined || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
          const count = Math.max(cargo, minedOres);
          return { text: `${Math.min(5, count)} / 5 Erze`, pct: Math.min(100, Math.round((count / 5) * 100)) };
        },
        isDone: (p) => {
          const cargo = p?.cargo?.length || 0;
          const minedOres = Object.values((p?.stats?.totalOresMined || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
          return cargo >= 5 || minedOres >= 5;
        }
      },
      {
        id: 'surface',
        icon: 'alert-triangle',
        title: 'UMKEHREN! & Auftanken',
        hint: 'Oben rechts blinkt „UMKEHREN!“ – dein Tank erreicht die rote Rückkehr-Reserve. Fliege jetzt hoch und parke am Hangar zum Auftanken.',
        getProgress: (p) => {
          const depth = p?.getDepth ? p.getDepth() : Math.max(0, Math.floor(p?.gy || 0));
          const fuelPct = p?.maxFuel ? Math.round(((p.fuel || 0) / p.maxFuel) * 100) : 100;
          if (depth > 0) {
            return { text: `Tiefe: ${depth} m`, pct: 30 };
          }
          return { text: `Tank: ${fuelPct}%`, pct: Math.min(100, Math.max(45, fuelPct)) };
        },
        isDone: (p) => {
          const fuelPct = p?.maxFuel ? ((p.fuel || 0) / p.maxFuel) * 100 : 100;
          return (p?.gy ?? 0) <= 0 && fuelPct >= 85;
        }
      },
      {
        id: 'fuel_burner',
        icon: 'flame',
        title: 'Brennkammer mit Kohle laden',
        hint: 'Öffne die Fabrik und tippe links auf +1 KOHLE oder ALLE, um die Brennkammer zu zünden.',
        getProgress: (p, bs) => {
          const loaded = bs?.refinery?.fuelCoal || 0;
          const active = (bs?.refinery?.queue?.length || 0) + (bs?.refinery?.activeProcesses?.length || 0);
          const done = loaded > 0 || active > 0 || this._hasRefinedProduct(p, bs);
          return { text: done ? 'Brennkammer aktiv' : '0 / 1 Kohle geladen', pct: done ? 100 : 0 };
        },
        isDone: (p, bs) =>
          (bs?.refinery?.fuelCoal || 0) > 0 ||
          (bs?.refinery?.queue?.length || 0) > 0 ||
          (bs?.refinery?.activeProcesses?.length || 0) > 0 ||
          this._hasRefinedProduct(p, bs)
      },
      {
        id: 'refine',
        icon: 'factory',
        title: 'Erstes Erz schmelzen',
        hint: 'Starte rechts im Hochofen eine Schmelze (z. B. Kupfer-Barren oder Kohle-Brikett).',
        getProgress: (p, bs) => {
          if (this._hasRefinedProduct(p, bs)) {
            return { text: '1 / 1 Barren', pct: 100 };
          }
          const active = (bs?.refinery?.queue?.length || 0) + (bs?.refinery?.activeProcesses?.length || 0);
          if (active > 0) {
            return { text: 'Schmelze läuft...', pct: 65 };
          }
          return { text: '0 / 1 Barren', pct: 0 };
        },
        isDone: (p, bs) => this._hasRefinedProduct(p, bs)
      },
      {
        id: 'sell',
        icon: 'coins',
        title: `Verkaufen & ${FIRST_UPGRADE_COST_STR} ansparen`,
        hint: `Verkaufe deine veredelten Barren und Erze an der Erz-Börse (Markt), bis du ${FIRST_UPGRADE_COST_STR} für dein erstes Upgrade hast.`,
        getProgress: (p) => {
          const cash = Math.floor(p?.cash || 0);
          return {
            text: `€${cash.toLocaleString('de-DE')} / ${FIRST_UPGRADE_COST_STR}`,
            pct: Math.min(100, Math.round((cash / FIRST_UPGRADE_COST) * 100))
          };
        },
        isDone: (p) => {
          const hasSold = (p?.stats?.totalCashEarned || 0) > this.baselineCashEarned;
          return hasSold && (p?.cash || 0) >= FIRST_UPGRADE_COST;
        }
      },
      {
        id: 'research',
        icon: 'microscope',
        title: 'Upgrade im Labor erforschen',
        hint: `Öffne das Labor und erforsche z. B. Kerosin-Tank Mk.II (${FIRST_UPGRADE_COST_STR} – braucht keine Bauteile beim Einbau).`,
        getProgress: (p) => {
          const done = this._hasAnyResearch(p) || this._hasAnyMountedUpgrade(p);
          return { text: done ? '1 / 1 erforscht' : '0 / 1 erforscht', pct: done ? 100 : 0 };
        },
        isDone: (p) => this._hasAnyResearch(p) || this._hasAnyMountedUpgrade(p)
      },
      {
        id: 'mount',
        icon: 'wrench',
        title: 'Upgrade im Hangar einbauen',
        hint: 'Öffne den Hangar und baue dein neues Upgrade ein.',
        getProgress: (p) => {
          const done = this._hasAnyMountedUpgrade(p);
          return { text: done ? '1 / 1 eingebaut' : '0 / 1 eingebaut', pct: done ? 100 : 0 };
        },
        isDone: (p) => this._hasAnyMountedUpgrade(p)
      }
    ];
  }

  _hasAnyResearch(p: any): boolean {
    if (!p) return false;
    return (
      (p.researchedDrillTier || 1) > 1 ||
      (p.researchedTankTier || 1) > 1 ||
      (p.researchedHullTier || 1) > 1 ||
      (p.researchedEngineTier || 1) > 1 ||
      (p.researchedCargoTier || 1) > 1 ||
      (p.researchedSensorTier || 1) > 1
    );
  }

  _hasAnyMountedUpgrade(p: any): boolean {
    if (!p) return false;
    return (
      (p.drillTier || 1) > 1 ||
      (p.tankTier || 1) > 1 ||
      (p.hullTier || 1) > 1 ||
      (p.engineTier || 1) > 1 ||
      (p.cargoTier || 1) > 1 ||
      (p.sensorTier || 1) > 1
    );
  }

  _hasRefinedProduct(p: any, bs: any): boolean {
    const finished = (bs?.refinery?.finished?.length || 0) + (bs?.refinery?.completedItems?.length || 0);
    if (finished > 0) return true;
    const playerProds = Object.values((p?.factoryProducts || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
    if (playerProds > 0) return true;
    const depotProds = Object.values((bs?.depot?.products || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
    return depotProds > 0;
  }

  getSaveData(): InteractiveTutorialSaveData {
    return {
      state: this.state,
      stepIndex: this.stepIndex,
      baselineCashEarned: this.baselineCashEarned
    };
  }

  loadSaveData(data: Partial<InteractiveTutorialSaveData> | null | undefined): void {
    if (!data || typeof data !== 'object') {
      this.state = 'done';
      this.stepIndex = this.steps.length;
      return;
    }
    this.state = (data.state as TutorialState) || 'done';
    this.stepIndex = Math.max(0, Math.min(this.steps.length, Number(data.stepIndex) || 0));
    this.baselineCashEarned = Number(data.baselineCashEarned) || 0;
  }

  startNewGamePrompt(): void {
    this.state = 'pending';
    this.stepIndex = 0;
    this.baselineCashEarned = this.scene?.player?.stats?.totalCashEarned || 0;
    this.showChoiceModal();
  }

  resumeIfActive(): void {
    if (this.state === 'pending') {
      this.showChoiceModal();
    } else if (this.state === 'active') {
      this.renderBanner(true);
    }
  }

  showChoiceModal(): void {
    this.removeChoiceModal();
    if (typeof document === 'undefined') return;

    if (this.scene) {
      this.scene.isPaused = true;
    }
    soundFx.stopAllLoops?.();
    document.body.classList.add('tutorial-open');

    const el = document.createElement('div');
    el.id = 'interactive-tutorial-choice';
    el.className = 'tut-choice-backdrop';
    el.innerHTML = `
      <div class="tut-choice-card" role="dialog" aria-modal="true">
        <div class="tut-choice-eyebrow">
          ${icon('compass', '', 14)}
          <span>VEIN CORP. · SCHICHT-EINWEISUNG</span>
        </div>
        <h2 class="tut-choice-title">Willkommen im Sektor!</h2>

        <div class="tut-choice-actions">
          <button id="btn-tut-start-guided" class="tut-choice-btn tut-choice-primary">
            <div class="tut-choice-btn-icon">${icon('pickaxe', '', 20)}</div>
            <div class="tut-choice-btn-text">
              <strong>Es ist mein erster Tag im Bergbau</strong>
            </div>
            <div class="tut-choice-btn-arrow">${icon('chevron-right', '', 18)}</div>
          </button>

          <button id="btn-tut-skip-guided" class="tut-choice-btn tut-choice-secondary">
            <div class="tut-choice-btn-icon">${icon('zap', '', 18)}</div>
            <div class="tut-choice-btn-text">
              <strong>Ich bin erfahren</strong>
            </div>
            <div class="tut-choice-btn-arrow">${icon('chevron-right', '', 18)}</div>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(el);
    this.choiceEl = el;
    refreshIcons(el);

    el.querySelector('#btn-tut-start-guided')?.addEventListener('click', () => {
      soundFx.playClick?.();
      this.startTourThenGuidedTutorial();
    });

    el.querySelector('#btn-tut-skip-guided')?.addEventListener('click', () => {
      soundFx.playClick?.();
      this.skipTutorial();
    });
  }

  removeChoiceModal(): void {
    if (this.choiceEl && this.choiceEl.parentNode) {
      this.choiceEl.parentNode.removeChild(this.choiceEl);
    }
    this.choiceEl = null;
    if (typeof document !== 'undefined') {
      document.body.classList.remove('tutorial-open');
      if (this.scene && !document.body.classList.contains('modal-open')) {
        this.scene.isPaused = false;
      }
    }
  }

  /**
   * "Erster Tag im Bergbau": erst die kurze Kamera-Tour über die Basis-Gebäude,
   * danach beginnt das aktive Live-Tutorial. "Ich bin erfahren" überspringt beides.
   */
  startTourThenGuidedTutorial(): void {
    this.removeChoiceModal();
    if (typeof document === 'undefined') {
      this.beginGuidedTutorial();
      return;
    }
    const tour = new TutorialModal(this.scene);
    tour.onFinish = () => this.beginGuidedTutorial();
    tour.show();
  }

  beginGuidedTutorial(): void {
    this.removeChoiceModal();
    this.state = 'active';
    this.stepIndex = 0;
    this.baselineCashEarned = this.scene?.player?.stats?.totalCashEarned || 0;
    this._lastRenderKey = '';
    this.renderBanner(true);
    SaveSystem.save(this.scene);
  }

  skipTutorial(): void {
    TutorialModal.markCompleted();
    this.removeChoiceModal();
    this.removeBanner();
    this.state = 'skipped';
    SaveSystem.save(this.scene);
  }

  completeTutorial(): void {
    if (this._celebrating) return;
    this._celebrating = true;
    this.state = 'done';
    this.stepIndex = this.steps.length;

    const p = this.scene?.player;
    if (p) {
      p.cash = (p.cash || 0) + 150;
      if (p.stats) {
        p.stats.totalCashEarned = (p.stats.totalCashEarned || 0) + 150;
      }
    }
    soundFx.playUpgrade?.();
    this.scene?.hud?.showToast?.('Einarbeitung abgeschlossen! +€150 Einstiegsprämie – Glück auf!', 'success');
    this.scene?.hud?.update?.(true);
    this.showCompletionTip();
    SaveSystem.save(this.scene);
  }

  showCompletionTip(): void {
    if (typeof document === 'undefined') return;
    this.removeBanner();
    const el = document.createElement('div');
    el.id = 'interactive-tutorial-banner';
    el.className = 'tut-live-banner';
    el.innerHTML = `
      <div class="tut-live-card" style="border-color: rgba(16, 185, 129, 0.55);">
        <div class="tut-live-head">
          <div class="tut-live-title-wrap">
            <span class="tut-live-badge" style="background: #10B981; color: #0B1115;">FERTIG</span>
            <span class="tut-live-icon" style="color: #10B981;">${icon('check-circle', '', 14)}</span>
            <span class="tut-live-title">Einarbeitung abgeschlossen!</span>
          </div>
          <button id="btn-tut-finish-ok" class="tut-live-skip" style="color: #10B981; border-color: rgba(16, 185, 129, 0.45); font-weight: 700;">Verstanden</button>
        </div>
        <div class="tut-live-hint">Tipp: Tippe jederzeit auf dein <strong>Fahrzeug</strong> fürs Tablet &amp; <strong>Logbuch</strong> (Erze, Schichten &amp; Meilensteine) oder auf <strong>Gebäude</strong> an der Oberfläche. Glück auf!</div>
      </div>
    `;
    document.body.appendChild(el);
    this.bannerEl = el;
    refreshIcons(el);

    el.querySelector('#btn-tut-finish-ok')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playClick?.();
      this.removeBanner();
    });
  }

  _isTouchDevice(): boolean {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(pointer: coarse)').matches;
  }

  getStallHint(stepId: string): string | null {
    const isTouch = this._isTouchDevice();
    switch (stepId) {
      case 'dig':
      case 'mine_ore':
        return isTouch
          ? 'Tipp: Halte den Joystick kurz in eine Richtung gedrückt, um den Tempomat / Dauerbohren einzurasten.'
          : 'Tipp: Fahre mit D / → nach rechts zum offenen Schacht und bohre mit S / ↓ nach unten.';
      case 'surface':
        return isTouch
          ? 'Tipp: Halte den Jetpack-Button (oder Joystick nach oben), um schnell an die Oberfläche zu steigen.'
          : 'Tipp: Halte W oder ↑ gedrückt, um mit dem Triebwerk nach oben zum Hangar zu fliegen.';
      case 'fuel_burner':
      case 'refine':
        return 'Tipp: Öffne die Fabrik über das Gebäude rechts vom Schacht oder die linke Basis-Leiste.';
      case 'sell':
        return 'Tipp: Öffne die Erzbörse (Markt) und verkaufe Barren & Erze. Reicht es noch nicht, drehe eine kurze Runde nach Kupfer.';
      case 'research':
        return 'Tipp: Öffne das Labor über die linke Basis-Leiste und wähle „Kerosin-Tank Mk.II“.';
      case 'mount':
        return 'Tipp: Öffne den Hangar (Tab „Werkstatt“) und tippe beim Kerosin-Tank auf „Montieren“.';
      default:
        return null;
    }
  }

  update(delta: number): void {
    if (this.state !== 'active' || this._celebrating) return;

    const stepDelta = delta || 16;
    this._checkAccumMs += stepDelta;
    if (this._checkAccumMs < 180) return;
    const elapsedSinceLastCheck = this._checkAccumMs;
    this._checkAccumMs = 0;

    const p = this.scene?.player;
    const bs = this.scene?.baseSystem;
    if (!p) return;

    const step = this.steps[this.stepIndex];
    if (!step) {
      this.completeTutorial();
      return;
    }

    // Schutznetz im Umkehr-Tutorial-Schritt: Spieler strandet beim ersten Üben nicht mit 0 L
    if (step.id === 'surface' && p.fuel < 2.5) {
      p.fuel = 2.5;
    }

    // Einmalige kontextuelle Tipps während des ersten Tauchgangs
    const depth = p?.getDepth ? p.getDepth() : Math.max(0, Math.floor(p?.gy || 0));
    if (!this._shownDirectionLockTip && this._isTouchDevice() && (step.id === 'dig' || step.id === 'mine_ore') && depth >= 2) {
      this._shownDirectionLockTip = true;
      this.scene?.hud?.showToast?.('Tipp: Joystick kurz halten rastet Tempomat & Dauerbohren ein!', 'info', 4500);
    }
    const minedOresCount = Object.values((p?.stats?.totalOresMined || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
    const oreCount = Math.max(p?.cargo?.length || 0, minedOresCount);
    if (!this._shownTapInspectTip && step.id === 'mine_ore' && oreCount >= 1) {
      this._shownTapInspectTip = true;
      this.scene?.hud?.showToast?.('Tipp: Tippe im Schacht auf ein Erz, um Wert & Infos zu sehen!', 'info', 4500);
    }

    if (step.isDone(p, bs)) {
      soundFx.playOreCollect?.();
      this.stepIndex++;
      this._stallElapsedMs = 0;
      this._stallHintVisible = false;
      this._lastProgressSig = '';
      const nextStep = this.steps[this.stepIndex];

      if (nextStep?.id === 'surface' && (p.gy || 0) > 0 && p.maxFuel) {
        const retPct = p.getReturnFuelPercent ? p.getReturnFuelPercent() : 14;
        const targetPct = Math.max(8, Math.min(80, retPct + 2.2));
        const targetFuel = p.maxFuel * (targetPct / 100);
        if (p.fuel > targetFuel) {
          p.fuel = targetFuel;
        }
        if (this.scene?.hud) {
          this.scene.hud.warnedPointOfNoReturn = false;
          this.scene.hud.update(true);
        }
      }

      if (nextStep?.id === 'sell') {
        this.baselineCashEarned = p.stats?.totalCashEarned || 0;
      }

      if (this.stepIndex >= this.steps.length) {
        this.completeTutorial();
        return;
      }

      this.scene?.hud?.showToast?.(`Schritt erledigt! Weiter: ${nextStep.title}`, 'info');
      SaveSystem.save(this.scene);
      this.renderBanner(true);
      return;
    }

    // Stillstands-Erkennung: nach 12s ohne Fortschritt kontextuelle Hilfe im Banner einblenden
    const prog = step.getProgress(p, bs);
    const sig = `${this.stepIndex}|${prog.text}|${prog.pct}`;
    if (sig !== this._lastProgressSig) {
      this._lastProgressSig = sig;
      this._stallElapsedMs = 0;
      this._stallHintVisible = false;
    } else {
      this._stallElapsedMs += elapsedSinceLastCheck;
      if (!this._stallHintVisible && this._stallElapsedMs >= 12000) {
        this._stallHintVisible = true;
      }
    }

    this.syncHudHighlight();
    this.renderBanner(false);
  }

  syncHudHighlight(): void {
    if (typeof document === 'undefined') return;
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.classList.remove('tut-highlight-pulse');
  }

  renderBanner(force = false): void {
    if (this.state !== 'active' || typeof document === 'undefined') return;
    const step = this.steps[this.stepIndex];
    if (!step) return;

    const p = this.scene?.player;
    const bs = this.scene?.baseSystem;
    const prog = step.getProgress(p, bs);
    const stallHint = this._stallHintVisible ? this.getStallHint(step.id) : null;
    const key = `${this.stepIndex}|${prog.text}|${prog.pct}|${stallHint ? '1' : '0'}`;
    if (!force && key === this._lastRenderKey && this.bannerEl) return;
    this._lastRenderKey = key;

    if (!this.bannerEl) {
      const el = document.createElement('div');
      el.id = 'interactive-tutorial-banner';
      el.className = 'tut-live-banner';
      document.body.appendChild(el);
      this.bannerEl = el;
    }

    const total = this.steps.length;
    const currentNum = this.stepIndex + 1;

    this.bannerEl.innerHTML = `
      <div class="tut-live-card">
        <div class="tut-live-head">
          <div class="tut-live-step-badge">SCHRITT ${currentNum}/${total}</div>
          <div class="tut-live-title">
            ${icon(step.icon, '', 13)}
            <span>${step.title}</span>
          </div>
          <span class="tut-live-prog-text">${prog.text}</span>
          <button id="btn-tut-live-skip" class="tut-live-skip" title="Tutorial überspringen">Überspringen</button>
        </div>
        <div class="tut-live-hint">${step.hint}</div>
        ${stallHint ? `<div class="tut-live-hint" style="color: #fbbf24; margin-top: 2px;">${stallHint}</div>` : ''}
        <div class="tut-live-bar">
          <div class="tut-live-bar-fill" style="width: ${prog.pct}%;"></div>
        </div>
      </div>
    `;

    refreshIcons(this.bannerEl);
    this.bannerEl.querySelector('#btn-tut-live-skip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playClick?.();
      this.skipTutorial();
    });
  }

  removeBanner(): void {
    if (this.bannerEl && this.bannerEl.parentNode) {
      this.bannerEl.parentNode.removeChild(this.bannerEl);
    }
    this.bannerEl = null;
    this._lastRenderKey = '';
    if (typeof document !== 'undefined') {
      document.getElementById('btn-pause')?.classList.remove('tut-highlight-pulse');
    }
  }

  destroy(): void {
    this.removeChoiceModal();
    this.removeBanner();
  }
}
