import {
  LeaderboardService,
  isLeaderboardOptIn,
  setLeaderboardOptIn,
  type ClaimNameResult
} from '../core/LeaderboardService.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { maybeShowWhatsNewModal } from './WhatsNewModal.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons } from './IconHelper.js';
import { showInGameConfirm } from './MenuShell.js';
import { enableFullscreenLandscape } from '../main.js';
import { escapeHtml, sanitizePlayerName, toSafeInt, toSafeNumber } from '../utils/escape.js';

declare const __APP_VERSION__: string | undefined;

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

function safeStorageRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch (_) {}
}

function leaderboardToggleStyle(enabled: boolean): {
  background: string;
  border: string;
  borderColor: string;
  color: string;
} {
  return {
    background: enabled ? 'rgba(18, 20, 23, 0.72)' : 'rgba(250, 149, 73, 0.16)',
    border: `1px solid ${enabled ? 'rgba(255, 255, 255, 0.16)' : 'rgba(250, 149, 73, 0.55)'}`,
    borderColor: enabled ? 'rgba(255, 255, 255, 0.16)' : 'rgba(250, 149, 73, 0.55)',
    color: enabled ? '#CBD5E1' : '#FA9549'
  };
}

export class StartScreen {
  scene: any;
  container: HTMLElement | null;
  playerName: string;
  isShowing: boolean;
  refreshInterval: ReturnType<typeof setInterval> | null;
  _pendingContinue: boolean = false;
  _targetSlotId: number | null = null;
  _timeouts: Set<ReturnType<typeof setTimeout>> = new Set();

  private _schedule(fn: () => void, ms: number): ReturnType<typeof setTimeout> | null {
    if (typeof setTimeout !== 'function') return null;
    if (!this._timeouts) this._timeouts = new Set();
    const id = setTimeout(() => {
      this._timeouts?.delete(id);
      fn();
    }, ms);
    this._timeouts.add(id);
    return id;
  }

  private _clearTimeouts(): void {
    if (!this._timeouts) return;
    for (const id of this._timeouts) {
      clearTimeout(id);
    }
    this._timeouts.clear();
  }

  private _clearInteractiveHandlers(): void {
    const root: any = this.container;
    if (!root || typeof root.querySelectorAll !== 'function') return;
    try {
      root.querySelectorAll('button, input, [role="button"]').forEach((el: any) => {
        if (el.onclick) el.onclick = null;
        if (el.onkeydown) el.onkeydown = null;
      });
    } catch (_) {}
  }

  constructor(scene: any) {
    this.scene = scene;
    this.container = document.getElementById('start-screen-overlay');
    this.playerName = safeStorageGet('vein_player_name') || '';
    this.isShowing = true;
    this.refreshInterval = null;
    this.init();
  }

  init(): void {
    if (!this.container) return;
    const hud = document.getElementById('hud-overlay');
    if (hud) hud.style.display = 'none';
    const hudFab = document.getElementById('hud-action-fab');
    if (hudFab) hudFab.style.display = 'none';
    const worldLabels = document.getElementById('world-labels-layer');
    if (worldLabels) worldLabels.style.display = 'none';
    this.container.style.display = 'flex';
    this.container.style.opacity = '1';
    this.render();
    maybeShowWhatsNewModal();
  }

  async render(): Promise<void> {
    if (!this.container) return;
    const slots = SaveSystem.listSlots();
    const existingSlots = slots.filter(s => s.exists).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    const hasSave = existingSlots.length > 0;
    const activeSlot = existingSlots[0] || null;

    let expeditionButtonsHtml = '';
    if (hasSave && activeSlot) {
      // Metadaten des Fortsetzen-Buttons umwandeln und escapen, auch wenn getSlotInfo umgangen/überschrieben wird.
      const safeSlotId = toSafeInt(activeSlot.slotId, 1, 1, 3);
      const safeDepth = toSafeInt(activeSlot.highestDepth, 0, 0, Number.MAX_SAFE_INTEGER);
      const safeLevel = toSafeInt(activeSlot.level, 1, 1, Number.MAX_SAFE_INTEGER);
      const previewDepth = safeDepth > 0 ? `-${safeDepth} m` : '0 m';
      const previewMeta = escapeHtml(`Slot ${safeSlotId} · ${previewDepth} · Lv. ${safeLevel}`);
      expeditionButtonsHtml = `
        <button id="btn-start-resume-game" class="btn-buy start-screen-btn" style="min-height: 44px; padding: 4px 12px; width: 100%; clip-path: var(--chamfer-sm); flex-direction: column; gap: 1px;">
          <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; letter-spacing: 0.1em; line-height: 1.15;">
            ${icon('play', '', 14)}
            <span>WEITERSPIELEN</span>
          </span>
          <span style="font-family: var(--font-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.04em; opacity: 0.85; line-height: 1.1; text-transform: none;">
            ${previewMeta}
          </span>
        </button>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
          <button id="btn-start-open-slots" class="btn-3d-secondary start-screen-btn" style="height: 32px; width: 100%; font-size: 11.5px;">
            ${icon('folder-open', '', 12)}
            <span>SPIELSTÄNDE</span>
          </button>

          <button id="btn-start-new-game" class="btn-3d-secondary start-screen-btn" style="height: 32px; width: 100%; font-size: 11.5px;">
            ${icon('plus', '', 12)}
            <span>NEU</span>
          </button>
        </div>
      `;
    } else {
      expeditionButtonsHtml = `
        <button id="btn-start-new-game" class="btn-buy start-screen-btn" style="height: 38px; width: 100%; clip-path: var(--chamfer-sm); font-size: 13.5px; letter-spacing: 0.1em;">
          ${icon('play', '', 14)}
          <span>NEUES SPIEL</span>
        </button>

        <button id="btn-start-open-slots" class="btn-3d-secondary start-screen-btn" style="height: 32px; width: 100%; font-size: 11.5px;">
          ${icon('folder-open', '', 12)}
          <span>SPIELSTÄNDE</span>
        </button>
      `;
    }

    const soundMuted = !!soundFx.soundMuted;
    const musicMuted = !!soundFx.musicMuted;
    const lbOptIn = isLeaderboardOptIn();
    const lbToggleStyle = leaderboardToggleStyle(lbOptIn);
    const leaderboardInitialHtml = lbOptIn
      ? `<div style="color: var(--text-muted); font-size: 10.5px; text-align: center; padding: 12px 0;">
                Lade Lowscore...
              </div>`
      : this.leaderboardOptOutHtml();

    this.container.innerHTML = `
      <!-- Ton- & Musik-Schnellschalter oben rechts -->
      <div style="position: fixed; top: max(10px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); z-index: 20; display: flex; align-items: center; gap: 6px; pointer-events: auto;">
        <button type="button" id="btn-start-toggle-sfx" title="${soundMuted ? 'Soundeffekte einschalten' : 'Soundeffekte stummschalten'}" style="width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; background: rgba(18, 20, 23, 0.72); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 4px; color: ${soundMuted ? '#64748B' : '#E2E8F0'}; cursor: pointer;">
          ${icon(soundMuted ? 'volume-x' : 'volume-2', '', 16)}
        </button>
        <button type="button" id="btn-start-toggle-music" title="${musicMuted ? 'Musik einschalten' : 'Musik stummschalten'}" style="width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; background: rgba(18, 20, 23, 0.72); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 4px; color: ${musicMuted ? '#64748B' : '#E2E8F0'}; opacity: ${musicMuted ? '0.65' : '1'}; cursor: pointer; position: relative;">
          ${icon('music', '', 15)}
          ${musicMuted ? `<span style="position: absolute; width: 20px; height: 1.5px; background: #EF4444; transform: rotate(-45deg); pointer-events: none;"></span>` : ''}
        </button>
      </div>

      <!-- Dezenter Versions-Badge unten rechts (5x tippen schaltet Entwicklermodus um) -->
      <button type="button" id="start-version-badge" style="position: fixed; bottom: max(6px, env(safe-area-inset-bottom)); right: max(12px, env(safe-area-inset-right)); z-index: 10; font-family: var(--font-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.08em; color: rgba(148, 163, 184, 0.55); background: transparent; border: none; padding: 4px 6px; cursor: pointer; pointer-events: auto; user-select: none;">
        VEIN v${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.5'}
      </button>

      <div class="start-screen-card" style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; width: 100%; height: 100%; max-height: calc(100vh - 12px); box-sizing: border-box; pointer-events: none; position: relative; z-index: 2;">
        
        <!-- Freier Raum oben: lässt das VEIN-Erzlogo voll zur Geltung kommen -->
        <div style="flex: 1; pointer-events: none;"></div>

        <!-- UNTERE INDUSTRIAL-KONSOLE -->
        <div class="start-screen-box">
          
          <!-- Linker Bereich: Kampagne / Start -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div style="font-family: var(--font-display); font-size: 12px; font-weight: 700; color: #FFFFFF; text-transform: uppercase; letter-spacing: 0.12em; display: flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('compass', '', 13)} KAMPAGNE
            </div>

            ${expeditionButtonsHtml}
          </div>

          <!-- Rechter Bereich: Lowscore (optional, standardmäßig deaktiviert) -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div style="font-family: var(--font-display); font-size: 12px; font-weight: 700; color: #FFFFFF; text-transform: uppercase; letter-spacing: 0.12em; display: flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('trophy', '', 13)} LOWSCORE
            </div>

            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
              <span id="start-leaderboard-status" data-enabled="${lbOptIn ? 'true' : 'false'}" style="font-family: var(--font-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.04em; color: ${lbOptIn ? '#86EFAC' : '#94A3B8'};">
                Bestenliste: ${lbOptIn ? 'Aktiv' : 'Aus'}
              </span>
              <button type="button" id="btn-toggle-leaderboard" data-enabled="${lbOptIn ? 'true' : 'false'}" style="height: 24px; padding: 0 8px; background: ${lbToggleStyle.background}; border: ${lbToggleStyle.border}; border-radius: 3px; color: ${lbToggleStyle.color}; font-family: var(--font-mono); font-size: 9.5px; font-weight: 700; cursor: pointer; pointer-events: auto; white-space: nowrap;">
                ${lbOptIn ? 'Deaktivieren' : 'Bestenliste aktivieren'}
              </button>
            </div>

            <div id="start-leaderboard-list" class="start-leaderboard-scroll">
              ${leaderboardInitialHtml}
            </div>
          </div>
        </div>
      </div>

      <!-- Popup-Modal für Slot-Auswahl beim Laden -->
      <div id="start-slots-modal" style="display: none; position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(14, 16, 19, 0.88); backdrop-filter: blur(8px); z-index: 500; justify-content: center; align-items: center; padding: 12px; box-sizing: border-box; pointer-events: auto;">
        <div class="start-modal-dialog" style="background: #1A1D21; border: 1px solid rgba(255, 255, 255, 0.14); border-top: 2px solid var(--color-primary); clip-path: var(--chamfer-md); border-radius: 0; padding: 18px; width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 12px; pointer-events: auto;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="color: var(--color-primary);">${icon('folder-open', '', 16)}</span>
              <h3 style="margin: 0; font-family: var(--font-display); font-size: 15px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #F3F4F6;">Spielstand laden</h3>
            </div>
            <button id="btn-close-slots-modal" style="background: transparent; border: none; color: #8E95A0; cursor: pointer; padding: 4px; display: flex; align-items: center; justify-content: center;">
              ${icon('x', '', 18)}
            </button>
          </div>
          
          <div id="start-slots-list" style="display: flex; flex-direction: column; gap: 8px; max-height: 260px; overflow-y: auto;">
          </div>
        </div>
      </div>

      <!-- Popup-Modal für Spielername-Eingabe -->
      <div id="start-name-modal" style="display: none; position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(14, 16, 19, 0.88); backdrop-filter: blur(8px); z-index: 500; justify-content: center; align-items: center; padding: 12px; box-sizing: border-box; pointer-events: auto;">
        <div class="start-modal-dialog" style="background: #1A1D21; border: 1px solid rgba(255, 255, 255, 0.14); border-top: 2px solid var(--color-primary); clip-path: var(--chamfer-md); border-radius: 0; padding: 20px; width: 100%; max-width: 390px; display: flex; flex-direction: column; gap: 14px; pointer-events: auto;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="color: var(--color-primary);">${icon('id-card', '', 18)}</span>
              <h3 style="margin: 0; font-family: var(--font-display); font-size: 16px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #F3F4F6;">Spielername</h3>
            </div>
            <button id="btn-close-name-modal" style="background: transparent; border: none; color: #8E95A0; cursor: pointer; padding: 4px; display: flex; align-items: center; justify-content: center;">
              ${icon('x', '', 18)}
            </button>
          </div>
          <div style="font-size: 12px; color: #D1D5DB; line-height: 1.4;">
            Wähle deinen <strong>Spielernamen</strong> für das Fahrzeug. Mit <strong>Dienst antreten</strong> aktivierst du die optionale Online-Bestenliste und dein Name wird geprüft und übertragen. Ohne Bestenliste bleibt alles lokal.
          </div>
          <input type="text" id="modal-player-name" placeholder="Spielername..." value="${escapeHtml(this.playerName)}" maxlength="20" autofocus style="width: 100%; height: 40px; box-sizing: border-box; background: #121417; border: 1px solid rgba(250, 149, 73, 0.55); border-radius: 1px; color: #FFFFFF; padding: 0 12px; font-family: var(--font-mono); font-size: 13.5px; font-weight: 700; outline: none; pointer-events: auto !important; user-select: text !important; -webkit-user-select: text !important; cursor: text;" />
          <div id="modal-player-name-error" style="display: none; font-size: 11px; color: #f87171; font-weight: 700; margin-top: -6px;"></div>
          <div style="display: flex; gap: 8px; justify-content: space-between; align-items: center;">
            <button type="button" id="btn-random-player-name" class="btn-3d-secondary" style="height: 36px; padding: 0 12px; clip-path: var(--chamfer-sm); cursor: pointer; pointer-events: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 700;">
              ${icon('dices', '', 14)}
              <span>Zufälliger Name</span>
            </button>
            <button id="btn-confirm-name" class="btn-buy" style="height: 36px; padding: 0 18px; clip-path: var(--chamfer-sm); cursor: pointer; pointer-events: auto;">
              Dienst antreten
            </button>
          </div>
          <button type="button" id="btn-skip-leaderboard" class="btn-3d-secondary" style="height: 34px; width: 100%; clip-path: var(--chamfer-sm); cursor: pointer; pointer-events: auto; font-size: 11.5px; font-weight: 700;">
            Ohne Bestenliste spielen
          </button>
        </div>
      </div>
    `;

    refreshIcons(this.container);
    this.bindEvents();
    this.loadLeaderboard();
    this.startAutoRefresh();
  }

  startAutoRefresh(): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
    }
    this.refreshInterval = setInterval(() => {
      if (this.isShowing) {
        this.loadLeaderboard();
      }
    }, 15000);
  }

  leaderboardOptOutHtml(): string {
    return `
      <div style="color: #94a3b8; font-size: 10.5px; text-align: center; padding: 10px 8px; line-height: 1.45;">
        Bestenliste ist aus. Es werden keine Namen oder Scores übertragen.
        <div style="margin-top: 6px; color: #64748B;">
          Aktiviere sie oben, um teilzunehmen.
        </div>
      </div>
    `;
  }

  updateLeaderboardToggleUi(): void {
    const enabled = isLeaderboardOptIn();
    const statusEl = document.getElementById('start-leaderboard-status') as HTMLElement | null;
    if (statusEl) {
      statusEl.textContent = `Bestenliste: ${enabled ? 'Aktiv' : 'Aus'}`;
      statusEl.setAttribute?.('data-enabled', enabled ? 'true' : 'false');
      if (statusEl.style) statusEl.style.color = enabled ? '#86EFAC' : '#94A3B8';
    }
    const toggleBtn = document.getElementById('btn-toggle-leaderboard') as HTMLElement | null;
    if (toggleBtn) {
      toggleBtn.textContent = enabled ? 'Deaktivieren' : 'Bestenliste aktivieren';
      toggleBtn.setAttribute?.('data-enabled', enabled ? 'true' : 'false');
      const toggleStyle = leaderboardToggleStyle(enabled);
      if (toggleBtn.style) {
        toggleBtn.style.background = toggleStyle.background;
        toggleBtn.style.border = toggleStyle.border;
        toggleBtn.style.borderColor = toggleStyle.borderColor;
        toggleBtn.style.color = toggleStyle.color;
      }
    }
  }

  async loadLeaderboard(): Promise<void> {
    const listEl = document.getElementById('start-leaderboard-list');
    if (!listEl) return;

    this.updateLeaderboardToggleUi();

    // Ohne explizites Opt-in erfolgt kein Bestenlisten-Fetch.
    if (!isLeaderboardOptIn()) {
      listEl.innerHTML = this.leaderboardOptOutHtml();
      return;
    }

    try {
      const scores = await LeaderboardService.fetchTopScores(10);
      if (!isLeaderboardOptIn()) {
        listEl.innerHTML = this.leaderboardOptOutHtml();
        this.updateLeaderboardToggleUi();
        return;
      }

      if (scores === null) {
        listEl.innerHTML = `<div style="color: #94a3b8; font-size: 10.5px; text-align: center; padding: 15px 0;">Bereit zur Verbindung</div>`;
        return;
      }

      if (scores.length === 0) {
        listEl.innerHTML = `
          <div style="color: #94a3b8; font-size: 11px; text-align: center; padding: 20px 10px;">
            Noch keine Einträge vorhanden.
          </div>
        `;
        return;
      }

      listEl.innerHTML = scores.map((s, idx) => {
        const isTop1 = idx === 0;
        const depthVal = toSafeInt(s.depth, 0, 0, Number.MAX_SAFE_INTEGER);
        const levelVal = toSafeInt(s.level, 1, 1, Number.MAX_SAFE_INTEGER);

        return `
          <div style="display: flex; justify-content: space-between; align-items: center; background: #1A1D21; border: 1px solid ${isTop1 ? 'rgba(250, 149, 73, 0.5)' : 'rgba(255,255,255,0.08)'}; border-radius: 1px; padding: 5px 8px; font-size: 11px;">
            <div style="display: flex; align-items: center; gap: 7px; min-width: 0;">
              <span style="display: inline-flex; justify-content: center; align-items: center; width: 17px; height: 17px; border-radius: 1px; background: ${isTop1 ? 'var(--color-primary)' : '#22262C'}; color: ${isTop1 ? '#121417' : '#D1D5DB'}; font-family: var(--font-mono); font-size: 9.5px; font-weight: 700; flex-shrink: 0;">
                ${idx + 1}
              </span>
              <span style="color: #F3F4F6; font-weight: 600; white-space: normal; word-break: break-word; line-height: 1.2;">
                ${escapeHtml(s.name || 'Fahrer')}
              </span>
              <span style="font-family: var(--font-mono); font-size: 9.5px; color: #8E95A0;">LV.${levelVal}</span>
            </div>
            <strong style="color: var(--color-primary); font-family: var(--font-mono); font-weight: 700; font-size: 11px; margin-left: 8px; flex-shrink: 0; font-variant-numeric: tabular-nums;">
              ${depthVal > 0 ? `-${depthVal}` : '0'}m
            </strong>
          </div>
        `;
      }).join('');
    } catch (e) {
      listEl.innerHTML = `<div style="color: #f87171; font-size: 10.5px; text-align: center; padding: 10px 0;">Konnte Lowscore nicht laden</div>`;
    }
  }

  bindEvents(): void {
    // 0. Ton- & Musik-Schnellschalter oben rechts
    const btnSfx = document.getElementById('btn-start-toggle-sfx');
    if (btnSfx) {
      btnSfx.onclick = () => {
        const nowMuted = soundFx.toggleSoundMute();
        if (!nowMuted) soundFx.playClick();
        btnSfx.title = nowMuted ? 'Soundeffekte einschalten' : 'Soundeffekte stummschalten';
        btnSfx.style.color = nowMuted ? '#64748B' : '#E2E8F0';
        btnSfx.innerHTML = icon(nowMuted ? 'volume-x' : 'volume-2', '', 16);
        refreshIcons(btnSfx);
      };
    }

    const btnMusic = document.getElementById('btn-start-toggle-music');
    if (btnMusic) {
      btnMusic.onclick = () => {
        const nowMuted = soundFx.toggleMusicMute();
        soundFx.playClick();
        btnMusic.title = nowMuted ? 'Musik einschalten' : 'Musik stummschalten';
        btnMusic.style.color = nowMuted ? '#64748B' : '#E2E8F0';
        btnMusic.style.opacity = nowMuted ? '0.65' : '1';
        btnMusic.innerHTML = `${icon('music', '', 15)}${nowMuted ? `<span style="position: absolute; width: 20px; height: 1.5px; background: #EF4444; transform: rotate(-45deg); pointer-events: none;"></span>` : ''}`;
        refreshIcons(btnMusic);
      };
    }

    // 0b. Bestenliste explizit aktivieren/deaktivieren
    const toggleLeaderboardBtn = document.getElementById('btn-toggle-leaderboard');
    if (toggleLeaderboardBtn) {
      toggleLeaderboardBtn.onclick = () => {
        soundFx.playClick();
        const next = !isLeaderboardOptIn();
        setLeaderboardOptIn(next);
        this.updateLeaderboardToggleUi();
        const listEl = document.getElementById('start-leaderboard-list');
        if (!next) {
          if (listEl) listEl.innerHTML = this.leaderboardOptOutHtml();
        } else {
          if (listEl) {
            listEl.innerHTML = `<div style="color: var(--text-muted); font-size: 10.5px; text-align: center; padding: 12px 0;">Lade Lowscore...</div>`;
          }
          void this.loadLeaderboard();
        }
      };
    }

    // 1. Direkt Weiterspielen
    const btnResume = document.getElementById('btn-start-resume-game');
    if (btnResume) {
      btnResume.onclick = () => {
        enableFullscreenLandscape();
        soundFx.playClick();
        const existingSlots = SaveSystem.listSlots().filter(s => s.exists);
        existingSlots.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        const targetSlot = existingSlots.length > 0 ? existingSlots[0].slotId : SaveSystem.getActiveSlotId();
        SaveSystem.setActiveSlotId(targetSlot);
        if (this.scene && !this.scene.isMenuScene) {
          SaveSystem.loadSlot(this.scene, targetSlot);
        }
        this.startSession(true, targetSlot);
      };
    }

    // 2. Slot-Auswahl Dialog öffnen
    const btnSlots = document.getElementById('btn-start-open-slots') || document.getElementById('btn-start-continue-game');
    if (btnSlots) {
      btnSlots.onclick = () => {
        enableFullscreenLandscape();
        soundFx.playClick();
        this.openSlotsModal();
      };
    }

    // 3. Neues Spiel starten
    const btnNew = document.getElementById('btn-start-new-game');
    if (btnNew) {
      btnNew.onclick = async () => {
        enableFullscreenLandscape();
        soundFx.playClick();
        const slots = SaveSystem.listSlots();
        const activeId = SaveSystem.getActiveSlotId();
        const curSlot = slots.find(s => s.slotId === activeId);
        if (curSlot && curSlot.exists) {
          const ok = await showInGameConfirm({
            title: 'Spielstand überschreiben?',
            message: `In ${curSlot.label} existiert bereits ein Spielstand.\nMöchtest du wirklich ein neues Spiel starten und diesen überschreiben?`,
            confirmLabel: 'Überschreiben',
            cancelLabel: 'Abbrechen',
            danger: true,
            iconName: 'alert-triangle'
          });
          if (!ok) return;
        }
        this.openNameModal(false, null);
      };
    }

    const closeSlotsBtn = document.getElementById('btn-close-slots-modal');
    if (closeSlotsBtn) {
      closeSlotsBtn.onclick = () => {
        soundFx.playClick();
        const modal = document.getElementById('start-slots-modal');
        if (modal) modal.style.display = 'none';
      };
    }

    const versionBadge = document.getElementById('start-version-badge');
    if (versionBadge) {
      let vTaps = 0;
      let vTimer: ReturnType<typeof setTimeout> | null = null;
      versionBadge.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        vTaps++;
        if (vTimer) clearTimeout(vTimer);
        if (vTaps >= 5) {
          vTaps = 0;
          const currentlyOn = safeStorageGet('vein_dev_mode') === '1';
          const nextState = !currentlyOn;
          if (nextState) safeStorageSet('vein_dev_mode', '1');
          else safeStorageRemove('vein_dev_mode');
          soundFx.playClick?.();
          const msg = nextState
            ? 'Entwicklermodus freigeschaltet! Hinweis: Nutzung schließt den Spielstand vom Online-Highscore aus.'
            : 'Entwicklermodus ausgeblendet.';
          const toast = document.createElement('div');
          toast.style.cssText = 'position:fixed;bottom:34px;right:14px;z-index:25000;background:#121417;border:1px solid rgba(250,149,73,0.65);color:#F8FAFC;font-family:var(--font-mono);font-size:11px;font-weight:700;padding:8px 12px;border-radius:4px;max-width:340px;box-shadow:0 8px 24px rgba(0,0,0,0.6);';
          toast.textContent = msg;
          document.body.appendChild(toast);
          this._schedule(() => toast.remove(), 4200);
          return;
        }
        vTimer = this._schedule(() => { vTaps = 0; }, 1500);
      };
    }

    const closeNameBtn = document.getElementById('btn-close-name-modal');
    if (closeNameBtn) {
      closeNameBtn.onclick = () => {
        soundFx.playClick();
        const modal = document.getElementById('start-name-modal');
        if (modal) modal.style.display = 'none';
        this.updateLeaderboardToggleUi();
        void this.loadLeaderboard();
      };
    }

    const inputName = document.getElementById('modal-player-name');
    if (inputName) {
      inputName.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const confirmBtn = document.getElementById('btn-confirm-name');
          if (confirmBtn) confirmBtn.click();
        }
      };
    }

    const randomNameBtn = document.getElementById('btn-random-player-name');
    if (randomNameBtn) {
      randomNameBtn.onclick = () => {
        const prefixes = ['Tiefen', 'Quarz', 'Granit', 'Titan', 'Magma', 'Basalt', 'Kern', 'Stollen', 'Erz', 'Schiefer', 'Kobalt', 'Vulkan', 'Ares', 'Krusten'];
        const suffixes = ['Bohrer', 'Pilot', 'Fuchs', 'Jäger', 'Pionier', 'Scout', 'Wolf', 'Sucher', 'Kumpel', 'Miner', 'Meister', 'Ass'];
        const pre = prefixes[Math.floor(Math.random() * prefixes.length)];
        const suf = suffixes[Math.floor(Math.random() * suffixes.length)];
        const num = String(Math.floor(10 + Math.random() * 89));
        const generated = `${pre}${suf}${num}`.slice(0, 20);
        const input = document.getElementById('modal-player-name') as HTMLInputElement | null;
        const errEl = document.getElementById('modal-player-name-error');
        if (input) {
          input.value = generated;
          input.style.borderColor = 'rgba(250, 149, 73, 0.55)';
          input.focus();
        }
        if (errEl) errEl.style.display = 'none';
      };
    }

    const skipLeaderboardBtn = document.getElementById('btn-skip-leaderboard') as HTMLButtonElement | null;
    if (skipLeaderboardBtn) {
      skipLeaderboardBtn.onclick = () => {
        const input = document.getElementById('modal-player-name') as HTMLInputElement | null;
        const typed = sanitizePlayerName(input?.value || '', '');
        const storedFallback = sanitizePlayerName(this.playerName || '', '');
        const localName = typed.length >= 2
          ? typed
          : (storedFallback.length >= 2 ? storedFallback : 'Fahrer_01');
        soundFx.playClick();
        // Kein claimName, kein Opt-in: Name wird nur lokal für das Fahrzeug gespeichert.
        setLeaderboardOptIn(false);
        this.playerName = localName;
        safeStorageSet('vein_player_name', localName);
        if (this._targetSlotId) {
          SaveSystem.setActiveSlotId(this._targetSlotId);
        }
        const modal = document.getElementById('start-name-modal');
        if (modal) modal.style.display = 'none';
        this.startSession(this._pendingContinue || false);
      };
    }

    const confirmBtn = document.getElementById('btn-confirm-name') as HTMLButtonElement | null;
    if (confirmBtn) {
      confirmBtn.onclick = async () => {
        const input = document.getElementById('modal-player-name') as HTMLInputElement | null;
        const errEl = document.getElementById('modal-player-name-error');
        const chosen = sanitizePlayerName(input?.value || '', '');

        const showErr = (msg: string): void => {
          soundFx.playError?.();
          if (errEl) {
            errEl.textContent = msg;
            errEl.style.display = 'block';
          }
          if (input) input.style.borderColor = '#ef4444';
        };

        if (chosen.length < 2) {
          showErr('Bitte gib mindestens 2 Zeichen als Spielernamen ein.');
          return;
        }

        // Bestätigung im Bestenlisten-Flow ist das explizite Opt-in. Vorherigen
        // Zustand merken, damit ein abgelehnter/fehlgeschlagener Claim das Opt-in
        // nicht dauerhaft aktiviert zurücklässt.
        const previousOptIn = isLeaderboardOptIn();
        const revertOptIn = (): void => {
          if (isLeaderboardOptIn() !== previousOptIn) {
            setLeaderboardOptIn(previousOptIn);
          }
          this.updateLeaderboardToggleUi();
        };
        if (!previousOptIn) {
          setLeaderboardOptIn(true);
        }
        this.updateLeaderboardToggleUi();
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Prüfe Spielername...';
        if (errEl) errEl.style.display = 'none';
        if (input) input.style.borderColor = 'rgba(250, 149, 73, 0.55)';

        let check: ClaimNameResult | null = null;
        try {
          check = await LeaderboardService.claimName(chosen);
        } catch (_) {
          revertOptIn();
          showErr('Spielername konnte nicht geprüft werden. Bitte versuche es erneut.');
          return;
        } finally {
          // Button darf auch bei Timeout/Exception nie dauerhaft deaktiviert bleiben.
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Dienst antreten';
        }

        if (!check || !check.ok) {
          revertOptIn();
          showErr(check?.error || 'Dieser Spielername ist bereits vergeben – bitte wähle einen anderen!');
          return;
        }

        // Verzögerte/Offline-Claims sind kein bestätigter Erfolg: lokalen Namen beibehalten,
        // aber den Spieler informieren, dass die Ranglistenprüfung noch aussteht.
        const deferred = check.offline === true ||
          check.verified === false ||
          check.status === 'offline' ||
          check.status === 'unknown';
        if (deferred) {
          this.showStartNotice(check.error || 'Rangliste derzeit nicht erreichbar – Name wird später geprüft.');
        }

        soundFx.playClick();
        this.playerName = chosen;
        safeStorageSet('vein_player_name', chosen);
        if (this._targetSlotId) {
          SaveSystem.setActiveSlotId(this._targetSlotId);
        }
        const modal = document.getElementById('start-name-modal');
        if (modal) modal.style.display = 'none';
        this.startSession(this._pendingContinue || false);
      };
    }
  }

  showStartNotice(message: string, tone: 'warning' | 'error' = 'warning'): void {
    if (typeof document === 'undefined' || !document.body) return;
    try {
      const notice = document.createElement('div');
      notice.setAttribute?.('role', 'status');
      notice.style.cssText = `position:fixed;bottom:34px;right:14px;z-index:25000;background:#121417;border:1px solid ${tone === 'error' ? 'rgba(239,68,68,0.75)' : 'rgba(250,149,73,0.65)'};color:#F8FAFC;font-family:var(--font-mono);font-size:11px;font-weight:700;padding:8px 12px;border-radius:4px;max-width:340px;box-shadow:0 8px 24px rgba(0,0,0,0.6);`;
      notice.textContent = message;
      document.body.appendChild(notice);
      this._schedule(() => notice.remove?.(), 4600);
    } catch (_) {}
  }

  openSlotsModal(): void {
    const modal = document.getElementById('start-slots-modal');
    const listEl = document.getElementById('start-slots-list');
    if (!modal || !listEl) return;

    const slots = SaveSystem.listSlots();
    listEl.innerHTML = slots.map(s => {
      const safeSlotId = toSafeInt(s.slotId, 1, 1, 3);
      const safeLabel = escapeHtml(s.label || `Slot ${safeSlotId}`);
      if (!s.exists) {
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(18, 20, 23, 0.7); border: 1px dashed rgba(255, 255, 255, 0.15); border-radius: 10px; padding: 10px 12px; gap: 8px;">
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <div style="color: #cbd5e1; font-weight: 700; font-size: 12.5px;">${safeLabel}</div>
              <div style="color: #64748b; font-size: 10.5px;">Freier Speicherplatz (Leer)</div>
            </div>
            <button class="btn-buy btn-start-slot" data-slot="${safeSlotId}" style="height: 30px; padding: 0 12px; font-size: 11px; font-weight: 800; border-radius: 7px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; pointer-events: auto;">
              ${icon('play', '', 12)}
              <span>Neu starten</span>
            </button>
          </div>
        `;
      }

      // Rohe localStorage-/Spielstand-Metadaten aus Importen sind unvertrauenswürdig; Zahlen umwandeln und Strings escapen.
      const safeHighestDepth = toSafeInt(s.highestDepth, 0, 0, Number.MAX_SAFE_INTEGER);
      const safeLevel = toSafeInt(s.level, 1, 1, Number.MAX_SAFE_INTEGER);
      const safeCash = toSafeNumber(s.cash, 0, 0, Number.MAX_SAFE_INTEGER);
      const safeDate = escapeHtml(s.dateFormatted || 'Unbekannt');

      return `
        <div class="start-slot-item" style="display: flex; justify-content: space-between; align-items: center; background: rgba(26, 29, 33, 0.8); border: 1.5px solid ${s.isCurrent ? 'rgba(250, 149, 73, 0.7)' : 'rgba(255, 255, 255, 0.12)'}; border-radius: 10px; padding: 10px 12px; gap: 8px; cursor: pointer; transition: all 0.2s;" data-slot="${safeSlotId}">
          <div style="display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="color: #f8fafc; font-weight: 800; font-size: 13px;">${safeLabel}</span>
              ${s.isCurrent ? `<span style="background: rgba(250, 149, 73, 0.2); color: #FA9549; font-size: 9px; font-weight: 800; padding: 1px 6px; border-radius: 99px;">Aktiv</span>` : ''}
            </div>
            <div style="color: #94a3b8; font-size: 11px; white-space: normal; line-height: 1.3;">
              Tiefe: <strong style="color: #FA9549; font-variant-numeric: tabular-nums;">${safeHighestDepth > 0 ? `-${safeHighestDepth}` : '0'}m</strong> · Lv.${safeLevel} · €${safeCash.toLocaleString()} · ${safeDate}
            </div>
          </div>
          <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
            <button class="btn-buy btn-load-slot" data-slot="${safeSlotId}" style="height: 30px; padding: 0 12px; font-size: 11px; font-weight: 800; border-radius: 7px; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; pointer-events: auto;">
              ${icon('play', '', 12)}
              <span>Spiel laden</span>
            </button>
            <button class="btn-3d-danger btn-delete-slot" data-slot="${safeSlotId}" style="height: 30px; width: 30px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 7px; cursor: pointer; pointer-events: auto;" title="Diesen Slot löschen">
              ${icon('trash-2', '', 12)}
            </button>
          </div>
        </div>
      `;
    }).join('');

    refreshIcons(listEl);

    // Klick auf "Spiel laden"
    listEl.querySelectorAll<HTMLElement>('.btn-load-slot').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        soundFx.playClick();
        SaveSystem.setActiveSlotId(slotId);
        if (this.scene && !this.scene.isMenuScene) {
          SaveSystem.loadSlot(this.scene, slotId);
        }
        modal.style.display = 'none';
        this.startSession(true, slotId);
      };
    });

    // Klick auf ganze Zeile für bestehenden Slot
    listEl.querySelectorAll<HTMLElement>('.start-slot-item').forEach(el => {
      el.onclick = () => {
        const slotId = parseInt(el.getAttribute('data-slot') || '1', 10);
        soundFx.playClick();
        SaveSystem.setActiveSlotId(slotId);
        if (this.scene && !this.scene.isMenuScene) {
          SaveSystem.loadSlot(this.scene, slotId);
        }
        modal.style.display = 'none';
        this.startSession(true, slotId);
      };
    });

    // Klick auf "Neu starten" bei leerem Slot
    listEl.querySelectorAll<HTMLElement>('.btn-start-slot').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        soundFx.playClick();
        SaveSystem.setActiveSlotId(slotId);
        modal.style.display = 'none';
        this.openNameModal(false, slotId);
      };
    });

    // Klick auf "Löschen"
    listEl.querySelectorAll<HTMLElement>('.btn-delete-slot').forEach(btn => {
      btn.onclick = async (e: MouseEvent) => {
        e.stopPropagation();
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const ok = await showInGameConfirm({
          title: `Slot ${slotId} leeren?`,
          message: `Möchtest du den Spielstand in Slot ${slotId} wirklich unwiderruflich löschen?`,
          confirmLabel: 'Löschen',
          cancelLabel: 'Abbrechen',
          danger: true,
          iconName: 'trash-2'
        });
        if (ok) {
          SaveSystem.deleteSlot(slotId);
          soundFx.playClick();
          this.openSlotsModal();
          this.render();
        }
      };
    });

    modal.style.display = 'flex';
  }

  openNameModal(continueSave: boolean = false, targetSlotId: number | null = null): void {
    this._pendingContinue = continueSave;
    this._targetSlotId = targetSlotId;
    const modal = document.getElementById('start-name-modal');
    if (modal) {
      modal.style.display = 'flex';
      const input = document.getElementById('modal-player-name') as HTMLInputElement | null;
      if (input) {
        input.value = this.playerName || '';
        this._schedule(() => {
          input.focus();
          try {
            input.select();
          } catch (_) {}
        }, 50);
      }
    }
  }

  startSession(continueSave: boolean = false, explicitSlotId: number | null = null): void {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }

    const slotId = explicitSlotId || this._targetSlotId || SaveSystem.getActiveSlotId();
    SaveSystem.setActiveSlotId(slotId);

    if (!continueSave) {
      const finalName = sanitizePlayerName(this.playerName, 'Fahrer_01');
      safeStorageSet('vein_player_name', finalName);
      safeStorageRemove('vein_last_submitted_depth');
      safeStorageRemove('vein_seen_action_fab_intro');
      safeStorageRemove('vein_factory_guide_done');
    }

    // Branchenstandard-Szenenwechsel: MenuScene sauber beenden und MiningScene frisch starten
    if (this.scene?.isMenuScene) {
      this.hide();
      this.scene.scene.start('MiningScene', {
        slotId,
        isNewGame: !continueSave,
        showTutorial: !continueSave
      });
      return;
    }

    if (!continueSave) {
      const finalName = sanitizePlayerName(this.playerName, 'Fahrer_01');
      SaveSystem.resetToNewGame(this.scene);
      if (this.scene && this.scene.player) {
        this.scene.player.name = finalName;
      }
      SaveSystem.save(this.scene);
    } else if (this.scene?.player?.name) {
      this.playerName = this.scene.player.name;
      safeStorageSet('vein_player_name', this.playerName);
    }

    this.hide();
  }

  hide(): void {
    this.isShowing = false;
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
    this._clearTimeouts();
    this._clearInteractiveHandlers();
    const hudOverlay = document.getElementById('hud-overlay');
    if (hudOverlay) hudOverlay.style.display = '';
    const hudFab = document.getElementById('hud-action-fab');
    if (hudFab) hudFab.style.display = '';
    const worldLabels = document.getElementById('world-labels-layer');
    if (worldLabels) worldLabels.style.display = '';

    if (this.container) {
      this.container.style.opacity = '0';
      this.container.style.pointerEvents = 'none';
      this.container.style.display = 'none';
    }

    soundFx.startSoundtrack?.();

    if (this.scene && !this.scene.isMenuScene) {
      this.scene.inStartScreen = false;
      this.scene.isPaused = false;
      if (this.scene.setupCamera) {
        this.scene.setupCamera();
      }
      if (this.scene.player?.sprite) {
        this.scene.cameras.main?.centerOn(this.scene.player.sprite.x, this.scene.player.sprite.y);
      }
      if (this.scene.gridSystem) {
        this.scene.gridSystem.fogDirty = true;
        this.scene.gridSystem.fogBufferReady = false;
        this.scene.gridSystem.lastCamX = null;
        this.scene.gridSystem.lastCamY = null;
        this.scene.gridSystem.updateViewport(this.scene.cameras.main, this.scene.player);
      }
      if (this.scene.baseSystem && this.scene.baseSystem.updateWorldLabels) {
        this.scene.baseSystem.updateWorldLabels();
      }
      if (this.scene.hud) {
        this.scene.hud._lastDepth = -1;
        this.scene.hud.update(true);
      }
    }
  }

  show(): void {
    this.isShowing = true;
    if (!this.scene?.isMenuScene) {
      soundFx.stopAllLoops?.();
    }
    const hudOverlay = document.getElementById('hud-overlay');
    if (hudOverlay) hudOverlay.style.display = 'none';
    const hudFab = document.getElementById('hud-action-fab');
    if (hudFab) hudFab.style.display = 'none';
    const worldLabels = document.getElementById('world-labels-layer');
    if (worldLabels) worldLabels.style.display = 'none';

    if (this.container) {
      this.container.style.display = 'flex';
      this.container.style.opacity = '1';
      this.container.style.pointerEvents = 'auto';
    }
    if (this.scene) {
      this.scene.inStartScreen = true;
      this.scene.isPaused = true;
    }
    this.render();
    maybeShowWhatsNewModal();
  }
}
