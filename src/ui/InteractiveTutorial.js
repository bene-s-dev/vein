import { icon, refreshIcons } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { SaveSystem } from '../core/SaveSystem.js';

/**
 * InteractiveTutorial.js
 * Dynamisches, mitlaufendes Live-Tutorial für neue Spiele:
 * 1. Auswahl-Dialog beim Neustart ("Mein erster Tag im Bergbau" vs. "Ich bin erfahren")
 * 2. Schwebender, nicht-blockierender Aufgaben-Tracker, der erst weiterschaltet,
 *    wenn der Spieler den jeweiligen Schritt im echten Spiel wirklich erledigt hat:
 *    - Schritt 1: Schacht betreten & bohren (mind. 3 m Tiefe)
 *    - Schritt 2: Erste Erze fördern (mind. 3 Erze im Frachtraum)
 *    - Schritt 3: Zur Oberfläche fliegen (0 m)
 *    - Schritt 4: Erze an der Erz-Börse verkaufen
 *    - Schritt 5: Erstes Upgrade im Labor oder Hangar kaufen
 */
export class InteractiveTutorial {
  constructor(scene) {
    this.scene = scene;
    this.state = 'done'; // 'pending' | 'active' | 'done' | 'skipped'
    this.stepIndex = 0;
    this.baselineCashEarned = 0;
    this.choiceEl = null;
    this.bannerEl = null;
    this._lastRenderKey = '';
    this._checkAccumMs = 0;
    this._celebrating = false;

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
          const minedOres = Object.values(p?.stats?.totalOresMined || {}).reduce((s, n) => s + (n || 0), 0);
          const count = Math.max(cargo, minedOres);
          return { text: `${Math.min(5, count)} / 5 Erze`, pct: Math.min(100, Math.round((count / 5) * 100)) };
        },
        isDone: (p) => {
          const cargo = p?.cargo?.length || 0;
          const minedOres = Object.values(p?.stats?.totalOresMined || {}).reduce((s, n) => s + (n || 0), 0);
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
        id: 'refine',
        icon: 'flame',
        title: 'Erz in der Fabrik veredeln',
        hint: 'Öffne die Fabrik, lege links Kohle in die Brennkammer und schmelze mindestens 1 Erz zum Barren ein.',
        getProgress: (p, bs) => {
          if (this._hasRefinedProduct(p, bs)) {
            return { text: '1 / 1 Barren', pct: 100 };
          }
          const active = (bs?.refinery?.queue?.length || 0) + (bs?.refinery?.activeProcesses?.length || 0);
          if (active > 0) {
            return { text: 'Schmelze läuft...', pct: 65 };
          }
          if ((bs?.refinery?.fuelCoal || 0) > 0) {
            return { text: 'Brennkammer an · Erz starten', pct: 30 };
          }
          return { text: '0 / 1 Barren', pct: 0 };
        },
        isDone: (p, bs) => this._hasRefinedProduct(p, bs)
      },
      {
        id: 'sell',
        icon: 'coins',
        title: 'Verkaufen & €450 ansparen',
        hint: 'Verkaufe deine veredelten Barren und Erze an der Erz-Börse (Markt), bis du €450 für dein erstes Upgrade hast.',
        getProgress: (p) => {
          const cash = Math.floor(p?.cash || 0);
          return {
            text: `€${cash.toLocaleString('de-DE')} / €450`,
            pct: Math.min(100, Math.round((cash / 450) * 100))
          };
        },
        isDone: (p) => {
          const hasSold = (p?.stats?.totalCashEarned || 0) > this.baselineCashEarned;
          return hasSold && (p?.cash || 0) >= 450;
        }
      },
      {
        id: 'research',
        icon: 'microscope',
        title: 'Upgrade im Labor erforschen',
        hint: 'Öffne das Labor und erforsche z. B. Kerosin-Tank Mk.II (€450 – braucht keine Bauteile beim Einbau).',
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
      },
      {
        id: 'logbook',
        icon: 'book-open',
        title: 'Logbuch entdecken',
        hint: 'Tippe auf deinen Bohrer, um das Tablet zu öffnen, und wähle links den Reiter Logbuch. Dort findest du alle entdeckten Erze, Schichten & Meilensteine.',
        getProgress: () => {
          const done = !!this.scene?._minerBookOpened;
          return { text: done ? 'Geöffnet' : 'Bohrer → Logbuch', pct: done ? 100 : 0 };
        },
        isDone: () => !!this.scene?._minerBookOpened
      }
    ];
  }

  _hasAnyResearch(p) {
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

  _hasAnyMountedUpgrade(p) {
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

  _hasRefinedProduct(p, bs) {
    const finished = (bs?.refinery?.finished?.length || 0) + (bs?.refinery?.completedItems?.length || 0);
    if (finished > 0) return true;
    const playerProds = Object.values(p?.factoryProducts || {}).reduce((s, n) => s + (n || 0), 0);
    if (playerProds > 0) return true;
    const depotProds = Object.values(bs?.depot?.products || {}).reduce((s, n) => s + (n || 0), 0);
    return depotProds > 0;
  }

  getSaveData() {
    return {
      state: this.state,
      stepIndex: this.stepIndex,
      baselineCashEarned: this.baselineCashEarned
    };
  }

  loadSaveData(data) {
    if (!data || typeof data !== 'object') {
      // Bestehende Spielstände ohne Tutorial-Feld nicht stören
      this.state = 'done';
      this.stepIndex = this.steps.length;
      return;
    }
    this.state = data.state || 'done';
    this.stepIndex = Math.max(0, Math.min(this.steps.length, Number(data.stepIndex) || 0));
    this.baselineCashEarned = Number(data.baselineCashEarned) || 0;
  }

  startNewGamePrompt() {
    this.state = 'pending';
    this.stepIndex = 0;
    this.baselineCashEarned = this.scene?.player?.stats?.totalCashEarned || 0;
    this.showChoiceModal();
  }

  resumeIfActive() {
    if (this.state === 'pending') {
      this.showChoiceModal();
    } else if (this.state === 'active') {
      this.renderBanner(true);
    }
  }

  showChoiceModal() {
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
      soundFx.playButtonClick?.();
      this.beginGuidedTutorial();
    });

    el.querySelector('#btn-tut-skip-guided')?.addEventListener('click', () => {
      soundFx.playButtonClick?.();
      this.skipTutorial();
    });
  }

  removeChoiceModal() {
    if (this.choiceEl && this.choiceEl.parentNode) {
      this.choiceEl.parentNode.removeChild(this.choiceEl);
    }
    this.choiceEl = null;
    document.body.classList.remove('tutorial-open');
    if (this.scene && !document.body.classList.contains('modal-open')) {
      this.scene.isPaused = false;
    }
  }

  beginGuidedTutorial() {
    this.removeChoiceModal();
    this.state = 'active';
    this.stepIndex = 0;
    this.baselineCashEarned = this.scene?.player?.stats?.totalCashEarned || 0;
    this._lastRenderKey = '';
    this.renderBanner(true);
    SaveSystem.save(this.scene);
  }

  skipTutorial() {
    this.removeChoiceModal();
    this.removeBanner();
    this.state = 'skipped';
    SaveSystem.save(this.scene);
  }

  completeTutorial() {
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

  showCompletionTip() {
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
        <div class="tut-live-hint">Tipp: Tippe jederzeit direkt auf <strong>Gebäude</strong> oder dein <strong>Fahrzeug</strong>, um Menüs und das Tablet zu öffnen. Glück auf!</div>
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

  update(delta) {
    if (this.state !== 'active' || this._celebrating) return;

    this._checkAccumMs += (delta || 16);
    if (this._checkAccumMs < 180) return;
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

    if (step.isDone(p, bs)) {
      soundFx.playCollect?.();
      this.stepIndex++;
      const nextStep = this.steps[this.stepIndex];

      // Sobald Schritt "UMKEHREN! & Auftanken" startet: Tank gezielt an die rote Rückkehr-Reserve setzen,
      // damit die UMKEHREN!-Warnung oben rechts zwangsläufig aufleuchtet und direkt erklärt wird!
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

      // Basis-Einnahmen für den Verkaufs-Schritt frisch merken, sobald Schritt 5 beginnt
      if (nextStep?.id === 'sell') {
        this.baselineCashEarned = p.stats?.totalCashEarned || 0;
      }

      // Vor dem Logbuch-Schritt Flag frisch zurücksetzen, damit der Spieler das Logbuch bewusst öffnet
      if (nextStep?.id === 'logbook' && this.scene) {
        this.scene._minerBookOpened = false;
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

    // HUD-Highlight (Menü-Button oben rechts) während des Logbuch-Schritts
    this.syncHudHighlight();

    this.renderBanner(false);
  }

  syncHudHighlight() {
    if (typeof document === 'undefined') return;
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.classList.remove('tut-highlight-pulse');
  }

  renderBanner(force = false) {
    if (this.state !== 'active' || typeof document === 'undefined') return;
    const step = this.steps[this.stepIndex];
    if (!step) return;

    const p = this.scene?.player;
    const bs = this.scene?.baseSystem;
    const prog = step.getProgress(p, bs);
    const key = `${this.stepIndex}|${prog.text}|${prog.pct}`;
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
        <div class="tut-live-bar">
          <div class="tut-live-bar-fill" style="width: ${prog.pct}%;"></div>
        </div>
      </div>
    `;

    refreshIcons(this.bannerEl);
    this.bannerEl.querySelector('#btn-tut-live-skip')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playButtonClick?.();
      this.skipTutorial();
    });
  }

  removeBanner() {
    if (this.bannerEl && this.bannerEl.parentNode) {
      this.bannerEl.parentNode.removeChild(this.bannerEl);
    }
    this.bannerEl = null;
    this._lastRenderKey = '';
    if (typeof document !== 'undefined') {
      document.getElementById('btn-pause')?.classList.remove('tut-highlight-pulse');
    }
  }

  destroy() {
    this.removeChoiceModal();
    this.removeBanner();
  }
}
