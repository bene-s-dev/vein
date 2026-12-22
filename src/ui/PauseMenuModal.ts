import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { closeActiveModal } from '../core/BaseSystem.js';
import * as BaseSystemModule from '../core/BaseSystem.js';
import { icon, refreshIcons } from './IconHelper.js';
import { toastManager } from './ToastManager.js';
import { showInGameConfirm } from './MenuShell.js';
import { escapeHtml, toSafeInt, toSafeNumber } from '../utils/escape.js';

declare const __APP_VERSION__: string | undefined;

export interface PauseMenuHost {
  scene: any;
  player: any;
  mapModal: any;
  minerBookModal: any;
  isPauseMenuOpen?: boolean;
  devModeUnlocked?: boolean;
  update(force?: boolean | number): void;
}

/** Deutsche Sicherheitsabfrage: akzeptiert nur "löschen" (Groß-/Kleinschreibung egal). */
export function isResetConfirmationMatch(value: string): boolean {
  return typeof value === 'string' && value.trim().normalize('NFC').toLowerCase() === 'löschen';
}

/** Erkennt grobe Touch-/Pointer-Geräte für kontextabhängige Hilfetexte. */
export function isTouchPointerDevice(): boolean {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
}

/** Hinweis, wenn der Browser den Zugriff auf die Zwischenablage blockiert. */
export function getClipboardBlockedMessage(isTouchDevice: boolean): string {
  return isTouchDevice
    ? 'Zwischenablage-Zugriff blockiert – bitte den Code manuell einfügen (auf dem Touch-Gerät lange auf das Textfeld tippen → Einfügen).'
    : 'Zwischenablage-Zugriff blockiert – bitte den Code manuell mit Strg+V einfügen.';
}

export class PauseMenuModal {
  private host: PauseMenuHost;

  constructor(host: PauseMenuHost) {
    this.host = host;
  }

  private get scene() {
    return this.host.scene;
  }

  private get player() {
    return this.host.player;
  }

  togglePauseMenu(): void {
    const modalEl = document.getElementById('building-modal');
    const modalAwareActive = typeof (BaseSystemModule as any)?.isModalActive === 'function' && (BaseSystemModule as any).isModalActive();
    const isModalOpen = modalAwareActive ||
                        (modalEl && modalEl.style.display && modalEl.style.display !== 'none') ||
                        (this.host.mapModal && this.host.mapModal.isOpen) ||
                        document.body.classList.contains('modal-open');
    if (isModalOpen) {
      closeActiveModal(this.scene);
    } else {
      this.openPauseMenu();
    }
  }

  closePauseMenu(): void {
    closeActiveModal(this.scene);
  }

  openPauseMenu(): void {
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    this.host.isPauseMenuOpen = true;

    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('pause', '', 18)}
        <span>SPIELMENÜ</span>
      </div>
    `;

    const activeSlot = SaveSystem.getActiveSlotId ? SaveSystem.getActiveSlotId() : 1;
    const isMars = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    const hasMarsUnlocked = isMars || !!this.player?.hasFlownToMars;
    const sectorLabel = isMars ? 'MARS-SEKTOR' : (hasMarsUnlocked ? 'ERDE-BASIS' : 'BASIS');
    const curDepth = Math.max(0, Math.floor((this.player?.gy || 0) >= 0 ? (this.player.gy + 1) : 0));

    bodyEl.innerHTML = `
      <div class="vein-modal-stack vein-modal-stack--narrow">
        <!-- Dezente Status-Zeile -->
        <div class="vein-status-bar">
          <span>${sectorLabel} · ${curDepth > 0 ? `-${curDepth}m` : 'OBERFLÄCHE'}</span>
          <span style="color: #FA9549; font-weight: 700;">SLOT ${activeSlot}</span>
        </div>

        <!-- Primäre Aktion: Weiterspielen -->
        <button id="btn-menu-resume" class="btn-buy" style="height: 44px; min-height: 44px; width: 100%; font-size: 13.5px; font-weight: 800; letter-spacing: 0.1em; display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
          ${icon('play', '', 16)}
          <span>WEITERSPIELEN</span>
        </button>

        <!-- Direkt-Schalter: Ton, Musik, Haptik (Branchenstandard, feste Größe ohne Sprung) -->
        <div class="vein-btn-grid-3">
          <button id="btn-quick-sfx" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${soundFx.soundMuted ? 'opacity: 0.58; border-color: rgba(255,255,255,0.12);' : 'opacity: 1; border-color: rgba(250,149,73,0.55);'}">
            ${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 14)}
            <span>Ton: ${soundFx.soundMuted ? 'Aus' : 'An'}</span>
          </button>
          <button id="btn-quick-music" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${soundFx.musicMuted ? 'opacity: 0.58; border-color: rgba(255,255,255,0.12);' : 'opacity: 1; border-color: rgba(250,149,73,0.55);'}">
            ${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 14)}
            <span>Musik: ${soundFx.musicMuted ? 'Aus' : 'An'}</span>
          </button>
          <button id="btn-quick-haptics" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${haptics.isEnabled() ? 'opacity: 1; border-color: rgba(250,149,73,0.55);' : 'opacity: 0.58; border-color: rgba(255,255,255,0.12);'}">
            ${icon('smartphone', '', 14)}
            <span>Haptik: ${haptics.isEnabled() ? 'An' : 'Aus'}</span>
          </button>
        </div>

        <!-- Haupt-Einträge -->
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <button id="btn-menu-settings" class="btn-action" style="height: 48px; width: 100%; justify-content: flex-start; padding: 0 14px; gap: 12px; text-transform: none; letter-spacing: 0;">
            <span style="color: var(--color-primary); display: inline-flex;">${icon('settings', '', 17)}</span>
            <div style="display: flex; flex-direction: column; text-align: left; line-height: 1.2;">
              <span style="font-family: var(--font-display); font-size: 13.5px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700;">Einstellungen &amp; Spielstände</span>
              <span style="opacity: 0.72; font-family: var(--font-family); font-size: 10.5px; font-weight: 500;">Vollbild, Slots &amp; Spielstand-Transfer</span>
            </div>
          </button>

          <button id="btn-menu-about" class="btn-action" style="height: 48px; width: 100%; justify-content: flex-start; padding: 0 14px; gap: 12px; text-transform: none; letter-spacing: 0;">
            <span style="color: var(--color-primary); display: inline-flex;">${icon('info', '', 17)}</span>
            <div style="display: flex; flex-direction: column; text-align: left; line-height: 1.2;">
              <span style="font-family: var(--font-display); font-size: 13.5px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700;">Über &amp; Datenschutz</span>
              <span style="opacity: 0.72; font-family: var(--font-family); font-size: 10.5px; font-weight: 500;">Benevolent Games, Version &amp; Lizenzen</span>
            </div>
          </button>
        </div>

        <!-- Optisch abgesetzter Ausgang zur Startseite -->
        <div style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
          <button id="btn-menu-startscreen" class="btn-3d-secondary" style="height: 40px; min-height: 40px; width: 100%; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
            ${icon('home', '', 15)}
            <span>Speichern &amp; Zur Startseite</span>
          </button>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const resumeBtn = document.getElementById('btn-menu-resume');
    if (resumeBtn) {
      resumeBtn.onclick = () => {
        soundFx.playClick?.();
        closeActiveModal(this.scene);
      };
    }

    const styleQuickToggle = (btn: HTMLElement, isOn: boolean) => {
      btn.style.opacity = isOn ? '1' : '0.58';
      btn.style.borderColor = isOn ? 'rgba(250,149,73,0.55)' : 'rgba(255,255,255,0.12)';
    };

    const qSfx = document.getElementById('btn-quick-sfx');
    if (qSfx) {
      qSfx.onclick = () => {
        soundFx.toggleSoundMute();
        qSfx.innerHTML = `${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 14)}<span>Ton: ${soundFx.soundMuted ? 'Aus' : 'An'}</span>`;
        styleQuickToggle(qSfx, !soundFx.soundMuted);
        refreshIcons(qSfx);
      };
    }

    const qMusic = document.getElementById('btn-quick-music');
    if (qMusic) {
      qMusic.onclick = () => {
        soundFx.toggleMusicMute();
        qMusic.innerHTML = `${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 14)}<span>Musik: ${soundFx.musicMuted ? 'Aus' : 'An'}</span>`;
        styleQuickToggle(qMusic, !soundFx.musicMuted);
        refreshIcons(qMusic);
      };
    }

    const qHaptics = document.getElementById('btn-quick-haptics');
    if (qHaptics) {
      qHaptics.onclick = () => {
        const on = haptics.toggle();
        qHaptics.innerHTML = `${icon('smartphone', '', 14)}<span>Haptik: ${on ? 'An' : 'Aus'}</span>`;
        styleQuickToggle(qHaptics, on);
        refreshIcons(qHaptics);
      };
    }

    const settingsBtn = document.getElementById('btn-menu-settings');
    if (settingsBtn) {
      settingsBtn.onclick = () => this.openSettingsView();
    }

    const bookBtn = document.getElementById('btn-menu-book') || document.getElementById('btn-menu-guide');
    if (bookBtn) {
      bookBtn.onclick = () => this.host.minerBookModal.open('ores');
    }

    const aboutBtn = document.getElementById('btn-menu-about');
    if (aboutBtn) {
      aboutBtn.onclick = () => this.openAboutView();
    }

    const startscreenBtn = document.getElementById('btn-menu-startscreen');
    if (startscreenBtn) {
      startscreenBtn.onclick = () => {
        soundFx.playClick();
        const saved = SaveSystem.save(this.scene);
        if (!saved) {
          soundFx.playError?.();
          toastManager.show({ text: SaveSystem.lastSaveError || 'Speichern fehlgeschlagen – Spielstand konnte nicht gesichert werden.', type: 'danger', duration: 5000 });
          return;
        }
        closeActiveModal(this.scene);
        this.scene.scene.start('MenuScene');
      };
    }

    modalEl.style.display = 'flex';
  }

  openSettingsView(): void {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('settings', '', 18)}
        <span>EINSTELLUNGEN</span>
      </div>
    `;

    const slots = SaveSystem.listSlots();

    // Slot-Metadaten als unvertrauenswürdig behandeln (rohe localStorage-/Spielstandswerte aus Importen).
    const slotsHtml = slots.map(s => {
      const safeSlotId = toSafeInt(s.slotId, 1, 1, 3);
      const safeLabel = escapeHtml(s.label || `Slot ${safeSlotId}`);
      const safeDate = escapeHtml(s.dateFormatted || 'Unbekannt');
      const safeLevel = toSafeInt(s.level, 1, 1, Number.MAX_SAFE_INTEGER);
      const safeCash = toSafeNumber(s.cash, 0, 0, Number.MAX_SAFE_INTEGER);
      const safeDepth = toSafeInt(s.highestDepth, 0, 0, Number.MAX_SAFE_INTEGER);
      return `
      <div class="vein-slot-row ${s.isCurrent ? 'is-active' : ''}">
        <div style="display: flex; flex-direction: column; gap: 3px; min-width: 170px;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <strong style="font-family: var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; color: #F3F4F6; font-size: 13px;">${safeLabel}</strong>
            ${s.isCurrent ? '<span style="background: var(--color-primary-dim); border: 1px solid rgba(250, 149, 73, 0.45); color: var(--color-primary); font-family: var(--font-mono); font-size: 9px; font-weight: 700; padding: 1px 6px; border-radius: 1px;">AKTIV</span>' : ''}
          </div>
          <div style="font-family: var(--font-mono); font-size: 10.5px; color: ${s.exists ? '#8E95A0' : '#555C68'}; font-variant-numeric: tabular-nums;">
            ${s.exists
              ? `LV.${safeLevel} · €${safeCash.toLocaleString('de-DE')} · ${safeDepth > 0 ? `-${safeDepth}` : '0'}m · <span style="color: #555C68;">${safeDate}</span>`
              : 'Freier Speicherplatz'
            }
          </div>
        </div>
        <div class="vein-btn-row" style="gap: 6px;">
          ${s.exists ? `
            <button class="btn-slot-load btn-action" data-slot="${safeSlotId}" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;" title="Spielstand laden">
              ${icon('play', '', 12)} Spiel laden
            </button>
            <button class="btn-slot-delete btn-3d-danger" data-slot="${safeSlotId}" style="height: 30px; width: 30px; padding: 0; justify-content: center; display: inline-flex; align-items: center; border: none; border-radius: 6px;" title="Diesen Slot löschen">
              ${icon('trash-2', '', 12)}
            </button>
          ` : `
            <button class="btn-slot-start btn-buy" data-slot="${safeSlotId}" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;" title="Neues Spiel in diesem Slot starten">
              ${icon('play', '', 12)} Neu starten
            </button>
          `}
        </div>
      </div>
    `;
    }).join('');

    const isDevUnlocked = !!(this.host.devModeUnlocked || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_dev_mode') === '1'));

    bodyEl.innerHTML = `
      <div class="vein-modal-stack">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 6px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <!-- Audio (Soundeffekte & Musik getrennt) -->
        <div class="vein-card">
          <strong class="vein-section-head">
            ${icon('volume-2', '', 13)}
            AUDIO
          </strong>
          <div class="vein-grid-auto--wide">
            <!-- Soundeffekte -->
            <div class="vein-card--inset">
              <div class="vein-stat-row">
                <div style="min-width: 0;">
                  <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Soundeffekte</strong>
                  <span id="val-sfx-vol" style="color: #94a3b8; font-size: 10.5px; font-family: var(--font-mono);">${soundFx.soundMuted ? 'Aus' : `${Math.round((soundFx.sfxVolume ?? 1) * 100)}%`}</span>
                </div>
                <button id="btn-toggle-sound" class="${soundFx.soundMuted ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 68px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px; flex-shrink: 0;">
                  ${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 13)}
                  <span>${soundFx.soundMuted ? 'Aus' : 'An'}</span>
                </button>
              </div>
              <input id="slider-sfx-vol" type="range" min="0" max="100" step="5" value="${soundFx.soundMuted ? 0 : Math.round((soundFx.sfxVolume ?? 1) * 100)}" style="width: 100%; accent-color: var(--color-primary, #FA9549); cursor: pointer;" />
            </div>

            <!-- Musik / Soundtrack -->
            <div class="vein-card--inset">
              <div class="vein-stat-row">
                <div style="min-width: 0;">
                  <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Musik &amp; Ambiente</strong>
                  <span id="val-music-vol" style="color: #94a3b8; font-size: 10.5px; font-family: var(--font-mono);">${soundFx.musicMuted ? 'Aus' : `${Math.round((soundFx.musicVolume ?? 1) * 100)}%`}</span>
                </div>
                <button id="btn-toggle-music" class="${soundFx.musicMuted ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 68px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px; flex-shrink: 0;">
                  ${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 13)}
                  <span>${soundFx.musicMuted ? 'Aus' : 'An'}</span>
                </button>
              </div>
              <input id="slider-music-vol" type="range" min="0" max="100" step="5" value="${soundFx.musicMuted ? 0 : Math.round((soundFx.musicVolume ?? 1) * 100)}" style="width: 100%; accent-color: var(--color-primary, #FA9549); cursor: pointer;" />
            </div>
          </div>
        </div>

        <!-- Anzeige & Steuerung -->
        <div class="vein-card">
          <strong class="vein-section-head">
            ${icon('sliders', '', 13)}
            ANZEIGE &amp; STEUERUNG
          </strong>
          <div class="vein-grid-auto">
            <!-- Haptik / Vibration -->
            <div class="vein-card--inset" style="flex-direction: row; justify-content: space-between; align-items: center;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Haptik</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Vibration</span>
              </div>
              <button id="btn-toggle-haptics" class="${haptics.isEnabled() ? 'btn-action' : 'btn-3d-secondary'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px; flex-shrink: 0;">
                ${icon('smartphone', '', 13)}
                <span>${haptics.isEnabled() ? 'An' : 'Aus'}</span>
              </button>
            </div>

            <!-- Vollbild -->
            <div class="vein-card--inset" style="flex-direction: row; justify-content: space-between; align-items: center;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Vollbild</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Ansicht</span>
              </div>
              <button id="btn-toggle-fullscreen" class="${document.fullscreenElement ? 'btn-3d-success' : 'btn-action'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px; flex-shrink: 0;">
                ${icon(document.fullscreenElement ? 'minimize' : 'maximize', '', 13)}
                <span>${document.fullscreenElement ? 'Aus' : 'An'}</span>
              </button>
            </div>

            <!-- Oberfläche / Tageszeit (Tag & Nacht) -->
            <div class="vein-card--inset" style="flex-direction: row; justify-content: space-between; align-items: center;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Oberfläche</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Tag / Nacht</span>
              </div>
              <button id="btn-toggle-time-of-day" class="${(this.scene?.surfaceTheme === 'night') ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px; flex-shrink: 0;" title="Zwischen Tag und Nacht umschalten">
                ${icon((this.scene?.surfaceTheme === 'night') ? 'moon' : 'sun', '', 13)}
                <span>${(this.scene?.surfaceTheme === 'night') ? 'Nacht' : 'Tag'}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 1. Spiele -->
        <div class="vein-card">
          <div class="vein-stat-row">
            <strong class="vein-section-head" style="color: #f8fafc; font-size: 12.5px;">
              ${icon('database', '', 14)}
              SPIELE
            </strong>
          </div>

          <!-- Slots Liste -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${slotsHtml}
          </div>

          <!-- Backup / Verschlüsselter Transfer (.vein Datei & Code) -->
          <div style="display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
            <div style="font-size: 10px; color: #94a3b8; display: flex; align-items: center; gap: 5px;">
              ${icon('lock', '', 11)}
              <span>Verschlüsselter Transfer (.vein-Datei oder Code für Gerätewechsel)</span>
            </div>
            <input type="file" id="input-import-file" accept=".vein,.json,.txt" style="display: none;" />
            <div class="vein-btn-grid-2">
              <button id="btn-export-json" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('download', '', 12)} .vein-Datei speichern
              </button>
              <button id="btn-import-json" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('upload', '', 12)} Datei laden (.vein)
              </button>
              <button id="btn-copy-save-code" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('copy', '', 12)} Code kopieren
              </button>
              <button id="btn-paste-save-code" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('clipboard-paste', '', 12)} Code einfügen
              </button>
            </div>
          </div>
        </div>

        ${isDevUnlocked ? `
        <!-- 2. Entwicklermodus (Dev-Test-Presets) -->
        <div class="vein-card vein-card--accent" style="background: linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(16, 185, 129, 0.08));">
          <div>
            <strong class="vein-section-head" style="color: #fbbf24; font-size: 12.5px;">
              ${icon('wrench', '', 14)}
              Entwicklermodus · Test-Presets
            </strong>
            <span style="color: #cbd5e1; font-size: 11px; display: block; margin-top: 2px; line-height: 1.4;">
              Starte direkt in höheren Spielstufen mit fiktivem Spielfortschritt: <strong>abgebautes Schacht- &amp; Stollennetz</strong>, passende Bohrer-Upgrades, Finanzen, Basis-Bauten &amp; Erze!
            </span>
            <div class="vein-card--danger" style="margin-top: 8px; padding: 6px 9px; flex-direction: row; align-items: center; gap: 6px; color: #fca5a5; font-size: 10.5px; font-weight: 700; line-height: 1.35;">
              ${icon('shield-alert', '', 14)}
              <span>Hinweis: Die Nutzung von Test-Presets oder Entwickler-Cheats schließt diesen Spielstand dauerhaft vom Online-Highscore aus.</span>
            </div>
          </div>

          <!-- Presets Grid -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div class="vein-slot-row" style="border-color: rgba(16, 185, 129, 0.35);">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟢</span>
                  <strong style="color: #34d399; font-size: 12px;">Frühspiel (85m Tiefe · Schiefer)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 4 · €1.000.000 · Wolfram-Bohrer (Tier 2) · 70L Tank · 85m Schacht mit Stollen
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="early" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Frühspiel laden
              </button>
            </div>

            <div class="vein-slot-row" style="border-color: rgba(245, 158, 11, 0.35);">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟡</span>
                  <strong style="color: #fbbf24; font-size: 12px;">Mittelspiel (360m Tiefe · Granit &amp; Gold)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 8 · €1.000.000 · Laser-Fräse (Tier 5) · 235L Tank · Fabrik Stufe 3 · 360m Stollen
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="mid" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Mittelspiel laden
              </button>
            </div>

            <div class="vein-slot-row" style="border-color: rgba(168, 85, 247, 0.35);">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟣</span>
                  <strong style="color: #c084fc; font-size: 12px;">Spätspiel (3.000m · Tiefenkern)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 15 · €1.000.000 · Quantenfräse (Tier 9) · 850L Tank · Alle Erze · Hauptschacht bis 3.000m
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="late" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Spätspiel laden
              </button>
            </div>

            <div class="vein-slot-row" style="border-color: rgba(56, 189, 248, 0.45);">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #38bdf8; font-size: 12px;">Endspiel-Komplett (1.400m · Alle neuen Features)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 16 · €2.500.000 · Tier 10 Max · 3 Drohnen (Kohle→Fabrik) · Kraftwerk Mk.III · Repeater Mk.IV · Mars bereit
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="endgame" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Endspiel laden
              </button>
            </div>

            <!-- Schnell-Guthaben- & Entwickler-Cheats -->
            <div class="vein-btn-row" style="margin-top: 4px;">
              <button id="btn-dev-add-million" class="btn-buy" style="flex: 1; height: 34px; padding: 0 10px; font-size: 11px; font-weight: 700; background: linear-gradient(135deg, #10b981 0%, #059669 100%); border-color: #34d399; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                ${icon('coins', '', 13)} +€1.000.000 &amp; Bauteile
              </button>
              <button id="btn-dev-unlock-all" class="btn-buy" style="flex: 1; height: 34px; padding: 0 10px; font-size: 11px; font-weight: 700; background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%); border-color: #a78bfa; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                ${icon('sparkles', '', 13)} Alle Baupläne freischalten
              </button>
            </div>
          </div>
        </div>
        ` : ''}

        <!-- 3. Spielstand zurücksetzen -->
        <div class="vein-card">
          <div class="vein-stat-row">
            <div>
              <strong style="color: #f8fafc; font-size: 12px; display: block;">Aktiven Spielstand zurücksetzen</strong>
              <span style="color: #94a3b8; font-size: 10.5px;">Löscht den aktuellen Speicherplatz vollständig</span>
            </div>
            <button id="btn-reset-save" class="btn-3d-danger" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px;">
              ${icon('rotate-ccw', '', 12)} Zurücksetzen
            </button>
          </div>

          <!-- Sicherheitsabfrage mit Eingabe von "löschen" -->
          <div id="box-delete-confirm" class="vein-card--danger" style="display: none; margin-top: 6px;">
            <div style="display: flex; align-items: center; gap: 6px; color: #f87171; font-weight: 700; font-size: 12px;">
              ${icon('alert-triangle', '', 14)}
              <span>Sicherheitsabfrage: Spielstand löschen</span>
            </div>
            <div style="font-size: 11.5px; color: #cbd5e1; line-height: 1.4;">
              Der Fortschritt von <strong style="color: #ffffff;">Slot ${SaveSystem.getActiveSlotId()}</strong> geht verloren. Tippe zur Bestätigung <strong style="color: #ffffff; background: rgba(0, 0, 0, 0.5); padding: 2px 6px; border-radius: 4px; font-family: monospace;">löschen</strong> ein:
            </div>
            <div class="vein-btn-row" style="margin-top: 4px;">
              <input type="text" id="input-confirm-delete" placeholder="löschen" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" style="flex: 1; height: 34px; background: rgba(18, 20, 23, 0.9); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 6px; color: #ffffff; padding: 0 10px; font-size: 13px; font-weight: 700; outline: none;" />
              <button id="btn-confirm-delete-action" class="btn-3d-danger" disabled style="height: 34px; padding: 0 14px; font-size: 12px; font-weight: 800; opacity: 0.35; cursor: not-allowed; white-space: nowrap; border: none; border-radius: 6px;">
                Löschen
              </button>
              <button id="btn-cancel-delete" class="btn-action" style="height: 34px; padding: 0 12px; font-size: 12px; white-space: nowrap; border: none; border-radius: 6px;">
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    const toggleSoundBtn = document.getElementById('btn-toggle-sound');
    const sliderSfx = document.getElementById('slider-sfx-vol') as HTMLInputElement | null;
    const valSfx = document.getElementById('val-sfx-vol');
    const syncSfxUi = () => {
      const pct = soundFx.soundMuted ? 0 : Math.round((soundFx.sfxVolume ?? 1) * 100);
      if (valSfx) valSfx.textContent = soundFx.soundMuted ? 'Aus' : `${pct}%`;
      if (sliderSfx) sliderSfx.value = String(pct);
      if (toggleSoundBtn) {
        toggleSoundBtn.innerHTML = `${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 13)}<span>${soundFx.soundMuted ? 'Aus' : 'An'}</span>`;
        toggleSoundBtn.className = soundFx.soundMuted ? 'btn-3d-secondary' : 'btn-action';
        refreshIcons(toggleSoundBtn);
      }
    };
    if (toggleSoundBtn) {
      toggleSoundBtn.onclick = () => {
        if (soundFx.soundMuted && (soundFx.sfxVolume ?? 1) <= 0.01) soundFx.setSfxVolume(0.8);
        else soundFx.toggleSoundMute();
        syncSfxUi();
      };
    }
    if (sliderSfx) {
      sliderSfx.oninput = (e: Event) => {
        soundFx.setSfxVolume(Number((e.target as HTMLInputElement).value) / 100);
        syncSfxUi();
      };
    }

    const toggleMusicBtn = document.getElementById('btn-toggle-music');
    const sliderMusic = document.getElementById('slider-music-vol') as HTMLInputElement | null;
    const valMusic = document.getElementById('val-music-vol');
    const syncMusicUi = () => {
      const pct = soundFx.musicMuted ? 0 : Math.round((soundFx.musicVolume ?? 1) * 100);
      if (valMusic) valMusic.textContent = soundFx.musicMuted ? 'Aus' : `${pct}%`;
      if (sliderMusic) sliderMusic.value = String(pct);
      if (toggleMusicBtn) {
        toggleMusicBtn.innerHTML = `${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 13)}<span>${soundFx.musicMuted ? 'Aus' : 'An'}</span>`;
        toggleMusicBtn.className = soundFx.musicMuted ? 'btn-3d-secondary' : 'btn-action';
        refreshIcons(toggleMusicBtn);
      }
    };
    if (toggleMusicBtn) {
      toggleMusicBtn.onclick = () => {
        if (soundFx.musicMuted && (soundFx.musicVolume ?? 1) <= 0.01) soundFx.setMusicVolume(0.8);
        else soundFx.toggleMusicMute();
        syncMusicUi();
      };
    }
    if (sliderMusic) {
      sliderMusic.oninput = (e: Event) => {
        soundFx.setMusicVolume(Number((e.target as HTMLInputElement).value) / 100);
        syncMusicUi();
      };
    }

    const toggleHapticsBtn = document.getElementById('btn-toggle-haptics');
    if (toggleHapticsBtn) {
      toggleHapticsBtn.onclick = () => {
        const enabled = haptics.toggle();
        toggleHapticsBtn.innerHTML = `
          ${icon('smartphone', '', 13)}
          <span>${enabled ? 'An' : 'Aus'}</span>
        `;
        toggleHapticsBtn.className = enabled ? 'btn-action' : 'btn-3d-secondary';
        refreshIcons(toggleHapticsBtn);
      };
    }

    const toggleFullscreenBtn = document.getElementById('btn-toggle-fullscreen');
    if (toggleFullscreenBtn) {
      toggleFullscreenBtn.onclick = async () => {
        try {
          if (!document.fullscreenElement) {
            if (document.documentElement.requestFullscreen) {
              await document.documentElement.requestFullscreen();
            } else if ((document.documentElement as any).webkitRequestFullscreen) {
              await (document.documentElement as any).webkitRequestFullscreen();
            }
          } else {
            if (document.exitFullscreen) {
              await document.exitFullscreen();
            } else if ((document as any).webkitExitFullscreen) {
              await (document as any).webkitExitFullscreen();
            }
          }
        } catch (err) {
          console.warn('Fullscreen toggle failed:', err);
        }
        const isFs = !!document.fullscreenElement;
        toggleFullscreenBtn.innerHTML = `
          ${icon(isFs ? 'minimize' : 'maximize', '', 13)}
          <span>${isFs ? 'Beenden' : 'An'}</span>
        `;
        toggleFullscreenBtn.className = isFs ? 'btn-3d-success' : 'btn-action';
        refreshIcons(toggleFullscreenBtn);
      };
    }

    const toggleTimeBtn = document.getElementById('btn-toggle-time-of-day');
    if (toggleTimeBtn) {
      toggleTimeBtn.onclick = () => {
        try {
          soundFx.playClick();
        } catch (_) {}
        const sc = this.scene;
        if (sc && sc.toggleSurfaceTheme) {
          const nextTheme = sc.toggleSurfaceTheme();
          const isNightNow = nextTheme === 'night';
          toggleTimeBtn.innerHTML = `
            ${icon(isNightNow ? 'moon' : 'sun', '', 13)}
            <span>${isNightNow ? 'Nacht' : 'Tag'}</span>
          `;
          toggleTimeBtn.className = isNightNow ? 'btn-3d-secondary' : 'btn-action';
          refreshIcons(toggleTimeBtn);
        }
      };
    }

    // Slots Aktionen
    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-start').forEach(btn => {
      btn.onclick = async () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const ok = await showInGameConfirm({
          title: `Neues Spiel in Slot ${slotId}`,
          message: `Neues Spiel in Slot ${slotId} starten? Dein aktueller Spielfortschritt wird zuvor gesichert.`,
          confirmLabel: 'Starten',
          cancelLabel: 'Abbrechen',
          danger: false,
          iconName: 'play'
        });
        if (ok) {
          SaveSystem.save(this.scene);
          SaveSystem.setActiveSlotId(slotId);
          SaveSystem.resetToNewGame(this.scene);
          if (!SaveSystem.hasLoadedSuccessfully || SaveSystem.lastSaveError) {
            soundFx.playError?.();
            toastManager.show({ text: SaveSystem.lastSaveError || `Neues Spiel in Slot ${slotId} konnte nicht gespeichert werden.`, type: 'danger', duration: 5000 });
          }
          soundFx.playPurchase();
          closeActiveModal(this.scene);
          if (this.scene) {
            this.scene.isPaused = false;
            this.scene.events.emit('notify', `Neues Spiel in Slot ${slotId} gestartet!`);
          }
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-load').forEach(btn => {
      btn.onclick = () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const currentActive = SaveSystem.getActiveSlotId();
        if (slotId !== currentActive) {
          SaveSystem.save(this.scene);
        }
        if (SaveSystem.loadSlot(this.scene, slotId, { suppressNotify: true })) {
          soundFx.playPurchase();
          closeActiveModal(this.scene);
          if (this.scene) {
            this.scene.isPaused = false;
            this.scene.events.emit('notify', `Slot ${slotId} geladen!`);
          }
        } else {
          soundFx.playError?.();
          toastManager.show({ text: `Slot ${slotId} konnte nicht geladen werden (beschädigt oder neuere Version).`, type: 'danger', duration: 5000 });
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-save').forEach(btn => {
      btn.onclick = () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        if (SaveSystem.saveToSlot(this.scene, slotId)) {
          SaveSystem.setActiveSlotId(slotId);
          if (this.scene) this.scene._loadedSlotId = slotId;
          soundFx.playClick();
          this.scene.events.emit('notify', `💾 Spielstand in Slot ${slotId} gesichert!`);
          this.openSettingsView();
        } else {
          soundFx.playError?.();
          toastManager.show({ text: SaveSystem.lastSaveError || `Spielstand in Slot ${slotId} konnte nicht gesichert werden.`, type: 'danger', duration: 5000 });
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-delete').forEach(btn => {
      btn.onclick = async () => {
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
          const deletedActive = slotId === SaveSystem.getActiveSlotId() || this.scene?._loadedSlotId === slotId;
          SaveSystem.deleteSlot(slotId);
          if (deletedActive && this.scene) {
            // Geladenen Slot-Cache verwerfen und verhindern, dass Autosave den gelöschten Slot neu anlegt.
            this.scene._loadedSlotId = null;
            SaveSystem.hasLoadedSuccessfully = false;
          }
          soundFx.playClick();
          toastManager.show({
            text: deletedActive
              ? `Slot ${slotId} gelöscht – Autosave pausiert, bis du einen Slot lädst oder speicherst.`
              : `Slot ${slotId} gelöscht!`,
            type: 'info',
            duration: 4000
          });
          this.openSettingsView();
        }
      };
    });

    // Entwicklermodus Presets
    bodyEl.querySelectorAll<HTMLElement>('.btn-dev-preset').forEach(btn => {
      btn.onclick = async () => {
        const preset = btn.getAttribute('data-preset') || '';
        const ok = await showInGameConfirm({
          title: `Preset [${preset.toUpperCase()}] laden?`,
          message: `Dein aktueller Slot wird mit diesem Test-Spielfortschritt überschrieben.`,
          confirmLabel: 'Überschreiben',
          cancelLabel: 'Abbrechen',
          danger: true,
          iconName: 'alert-triangle'
        });
        if (ok) {
          SaveSystem.loadDevPreset(this.scene, preset);
          ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
          this.openSettingsView();
        }
      };
    });

    const addMillionBtn = document.getElementById('btn-dev-add-million');
    if (addMillionBtn) {
      addMillionBtn.onclick = () => {
        if (this.player) {
          this.player.isDevCheatSave = true;
          this.player.cash = (this.player.cash || 0) + 1000000;
          if (!this.player.components) this.player.components = {};
          const devComps = [
            'iron_tube', 'bronze_gear', 'microprocessor', 'capacitor',
            'silver_coil', 'crystal_lens', 'plasma_regulator', 'spectrometer',
            'titan_bolt', 'graviton_core', 'quantum_core', 'quantum_processor'
          ];
          devComps.forEach(key => {
            this.player.components[key] = (this.player.components[key] || 0) + 50;
          });
          soundFx.playPurchase();
          this.scene.events.emit('notify', '💰 +€1.000.000 & 50x alle Bauteile gutgeschrieben!');
          this.host.update(0);
          this.openSettingsView();
        }
      };
    }

    const unlockAllBtn = document.getElementById('btn-dev-unlock-all');
    if (unlockAllBtn) {
      unlockAllBtn.onclick = () => {
        if (this.player) {
          this.player.isDevCheatSave = true;
          this.player.researchedTankTier = 10;
          this.player.researchedHullTier = 10;
          this.player.researchedDrillTier = 10;
          this.player.researchedEngineTier = 10;
          this.player.researchedCargoTier = 10;
          this.player.researchedSensorTier = 10;
          this.player.researchedTnt = 3;
          this.player.researchedStationTube = 3;
          this.player.researchedStationFuel = 3;
          ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
          this.scene.events.emit('notify', '🔬 Alle Baupläne im Labor erforscht!');
          this.host.update(0);
          this.openSettingsView();
        }
      };
    }

    // Verschlüsselte .vein-Datei exportieren
    const exportBtn = document.getElementById('btn-export-json');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const slotId = SaveSystem.getActiveSlotId();
        const encrypted = SaveSystem.exportSlotEncrypted(slotId, this.scene);
        if (!encrypted) {
          toastManager.show('Kein Spielstand im aktiven Slot vorhanden.');
          return;
        }
        const blob = new Blob([encrypted], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vein-save-slot${slotId}.vein`;
        a.click();
        URL.revokeObjectURL(url);
        soundFx.playClick();
        toastManager.show(`Verschlüsselte Datei vein-save-slot${slotId}.vein gespeichert!`);
      };
    }

    // Datei importieren (.vein kodiert ODER Legacy .json)
    const importBtn = document.getElementById('btn-import-json');
    const importFileInput = document.getElementById('input-import-file') as HTMLInputElement | null;
    if (importBtn && importFileInput) {
      importBtn.onclick = () => {
        importFileInput.value = '';
        importFileInput.click();
      };

      importFileInput.onchange = (e: Event) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          const content = evt.target?.result;
          if (content && typeof content === 'string') {
            const activeId = SaveSystem.getActiveSlotId();
            if (SaveSystem.importSlotJSON(this.scene, activeId, content)) {
              ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
              haptics.levelUp();
              toastManager.show(`Spielstand erfolgreich in Slot ${activeId} importiert!`);
              this.openPauseMenu();
            } else {
              soundFx.playError?.();
              haptics.error();
              toastManager.show('Fehler: Datei ist kein gültiger oder ein beschädigter VEIN-Spielstand.');
            }
          }
        };
        reader.readAsText(file);
      };
    }

    // 1-Klick Verschlüsselten Code kopieren
    const copyCodeBtn = document.getElementById('btn-copy-save-code');
    if (copyCodeBtn) {
      copyCodeBtn.onclick = async () => {
        const slotId = SaveSystem.getActiveSlotId();
        const encrypted = SaveSystem.exportSlotEncrypted(slotId, this.scene);
        if (!encrypted) {
          toastManager.show('Kein Spielstand im aktiven Slot vorhanden.');
          return;
        }
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(encrypted);
            soundFx.playPurchase?.();
            haptics.tap();
            toastManager.show('Verschlüsselter VEIN-Speichercode in die Zwischenablage kopiert!');
            return;
          }
        } catch (_) {}
        this.openSaveCodeModal('export', encrypted);
      };
    }

    // Verschlüsselten Code einfügen & laden
    const pasteCodeBtn = document.getElementById('btn-paste-save-code');
    if (pasteCodeBtn) {
      pasteCodeBtn.onclick = () => {
        soundFx.playClick?.();
        this.openSaveCodeModal('import');
      };
    }

    // Spielstand zurücksetzen
    const resetSaveBtn = document.getElementById('btn-reset-save');
    const deleteBox = document.getElementById('box-delete-confirm');
    const deleteInput = document.getElementById('input-confirm-delete') as HTMLInputElement | null;
    const deleteConfirmBtn = document.getElementById('btn-confirm-delete-action') as HTMLButtonElement | null;
    const deleteCancelBtn = document.getElementById('btn-cancel-delete');

    if (resetSaveBtn && deleteBox) {
      resetSaveBtn.onclick = () => {
        deleteBox.style.display = 'flex';
        resetSaveBtn.style.display = 'none';
        if (deleteInput) {
          deleteInput.value = '';
          deleteInput.focus();
        }
      };
    }

    if (deleteCancelBtn && deleteBox && resetSaveBtn) {
      deleteCancelBtn.onclick = () => {
        deleteBox.style.display = 'none';
        resetSaveBtn.style.display = 'flex';
        if (deleteInput) deleteInput.value = '';
      };
    }

    if (deleteInput && deleteConfirmBtn) {
      const checkMatch = () => {
        const isMatch = isResetConfirmationMatch(deleteInput.value);
        deleteConfirmBtn.disabled = !isMatch;
        deleteConfirmBtn.style.opacity = isMatch ? '1' : '0.35';
        deleteConfirmBtn.style.cursor = isMatch ? 'pointer' : 'not-allowed';
        return isMatch;
      };

      const executeDelete = () => {
        if (checkMatch()) {
          deleteConfirmBtn.innerText = 'Wird gelöscht...';
          deleteConfirmBtn.disabled = true;
          SaveSystem.clear();
          try {
            window.location.reload();
          } catch (reloadErr) {
            // Bei blockiertem Reload dürfen Speichern/Buttons nicht dauerhaft deaktiviert bleiben.
            console.warn('Reload nach Löschen fehlgeschlagen:', reloadErr);
            SaveSystem.isClearing = false;
            deleteConfirmBtn.innerText = 'Löschen';
            deleteConfirmBtn.disabled = false;
            toastManager.show({ text: 'Neu laden blockiert – Spielstand gelöscht, Speichern wieder aktiv.', type: 'warning', duration: 5000 });
          }
        }
      };

      ['keydown', 'keyup', 'keypress'].forEach((evt) => {
        deleteInput.addEventListener(evt, (e: Event) => {
          e.stopPropagation();
          if (evt === 'keydown' && (e as KeyboardEvent).key === 'Enter' && checkMatch()) {
            executeDelete();
          }
        });
      });

      deleteInput.addEventListener('input', checkMatch);
      deleteConfirmBtn.onclick = executeDelete;
    }
  }

  openGuideView(activeTab = 'controls'): void {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('book-open', '', 18)}
        <span>ERKLÄRUNGEN &amp; ANLEITUNG</span>
      </div>
    `;

    const tabs = [
      { id: 'controls', label: 'Steuerung', icon: 'gamepad-2' },
      { id: 'base', label: 'Gebäude', icon: 'building-2' },
      { id: 'refinery', label: 'Erze & Fabrik', icon: 'factory' },
      { id: 'tips', label: 'Profi-Tipps', icon: 'lightbulb' }
    ];

    const tabButtonsHtml = tabs.map(t => `
      <button class="register-tab guide-tab-btn ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">
        ${icon(t.icon, '', 13)}
        <span>${t.label}</span>
      </button>
    `).join('');

    let contentHtml = '';

    if (activeTab === 'controls') {
      contentHtml = `
        <div class="vein-card">
          <div class="vein-section-head" style="color: #FA9549;">Steuerung &amp; Bedienung</div>
          <div class="vein-stat-row" style="font-size: 11.5px;">
            <span style="color: #cbd5e1;">Fahren &amp; Bohren</span>
            <span style="color: #94a3b8;">Joystick berühren &amp; ziehen</span>
          </div>
          <div class="vein-stat-row" style="font-size: 11.5px;">
            <span style="color: #cbd5e1;">Jetpack-Aufstieg</span>
            <span style="color: #94a3b8;">Joystick nach oben ziehen</span>
          </div>
          <div class="vein-stat-row" style="font-size: 11.5px;">
            <span style="color: #cbd5e1;">Tablet &amp; Fahrzeug-Menü</span>
            <span style="color: #94a3b8;">Status-Anzeige oben links oder Menü-Button</span>
          </div>
          <div class="vein-stat-row" style="font-size: 11.5px;">
            <span style="color: #cbd5e1;">Gebäude betreten</span>
            <span style="color: #94a3b8;">Vor das Gebäude fahren oder antippen</span>
          </div>
        </div>
      `;
    } else if (activeTab === 'base') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549; display: flex; align-items: center; gap: 5px;">${icon('mail', '', 14)} Tablet-Postfach &amp; Aufträge</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Hier landen alle Aufträge von Konzernleitung und Geologen. Bei bestehendem VEIN-Link Signal auch direkt unter Tage abrufbar.</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #fbbf24; display: flex; align-items: center; gap: 5px;">${icon('coins', '', 14)} Erzbörse</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Verkaufe geförderte Rohstoffe und Fabrik-Erzeugnisse. Bietet freie Mengenauswahl und Sofort-Verkauf aller Erze.</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #34d399; display: flex; align-items: center; gap: 5px;">${icon('wrench', '', 14)} Hangar (Werkstatt, Ausrüstung &amp; Versicherung)</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Montage erforschter Module, Kauf von Ausrüstung (Repeater, Notfallsets, Stationen) sowie optionaler Bergungsschutz. Automatisches Auftanken und Reparieren an der Plattform.</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #fb923c; display: flex; align-items: center; gap: 5px;">${icon('factory', '', 14)} Fabrik &amp; Raffinerie</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Schmelze Roherze zu Barren oder kombiniere Erze zu Industrie-Bauteilen wie Stahl-Rohren, Bronze-Getrieben und Platinen.</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #c084fc; display: flex; align-items: center; gap: 5px;">${icon('microscope', '', 14)} Labor</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Erforsche neue Fahrzeug-Module sowie Infrastruktur (Sprengtechnik, Notfallsets, Funk-Repeater und Untertage-Stationen).</div>
          </div>
        </div>
      `;
    } else if (activeTab === 'refinery') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549;">Tiefenschichten &amp; Mineralien</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.5;">
              • <strong>0–50 m (Humus):</strong> Kohle, Kupfer, Eisen<br>
              • <strong>50–180 m (Schiefer):</strong> Eisen, Zinn, Silber<br>
              • <strong>180–480 m (Granit):</strong> Silber, Gold, Smaragd<br>
              • <strong>480–950 m (Obsidian):</strong> Saphir, Rubin, Diamant<br>
              • <strong>&gt;950 m (Urgestein):</strong> Titan, Platin, Uran, Dunkelmaterie
            </div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #fb923c;">Fabrikstrecke (3 Stationen)</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">
              1. <strong>Zufuhr:</strong> Erze unten einwerfen oder Produkt-Herstellung anstoßen.<br>
              2. <strong>Hochofen:</strong> Schmilzt Ware vollautomatisch mit Timer und Ladebalken.<br>
              3. <strong>Ausgang:</strong> Fertige Barren abholen (für die Börse) oder direkt per Sofort-Verkauf zu Geld machen.
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'tips') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #10b981; display: flex; align-items: center; gap: 5px;">${icon('fuel', '', 14)} Treibstoff &amp; Betankung</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Fahren, Steigflug und insbesondere das Bohren durch Gestein verbrauchen Treibstoff. Parke an der Hangar-Plattform an der Oberfläche – das Tankkabel füllt deinen Tank kostenlos auf.</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549; display: flex; align-items: center; gap: 5px;">${icon('wind', '', 14)} Steigflug &amp; Schubdüsen</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Halte <strong>W</strong> oder <strong>↑</strong> gedrückt, um mit dem Triebwerk aufzusteigen. Der Aufstieg verbraucht Treibstoff – plane deine Rückkehr rechtzeitig!</div>
          </div>
          <div class="vein-card--inset">
            <div style="font-size: 12px; font-weight: 700; color: #f87171; display: flex; align-items: center; gap: 5px;">${icon('shield-alert', '', 14)} 3 Kostenlose Notfall-Rettungen</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Wenn dein Tank tief unten leer wird oder du festsitzt, öffne das Spielmenü und nutze die Notfall-Rettung. Die ersten 3 Rettungen sind gratis!</div>
          </div>
        </div>
      `;
    }

    bodyEl.innerHTML = `
      <div class="vein-modal-stack">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 6px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <div class="register-tab-container" style="display: flex; flex-direction: column; width: 100%; gap: 0 !important; row-gap: 0 !important;">
          <div class="register-tab-bar" style="width: 100%;">
            ${tabButtonsHtml}
          </div>
          <div class="register-tab-panel">
            ${contentHtml}
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    bodyEl.querySelectorAll<HTMLElement>('.guide-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const tabId = btn.getAttribute('data-tab') || 'controls';
        this.openGuideView(tabId);
      };
    });
  }

  openAboutView(): void {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('info', '', 18)}
        <span>ÜBER DAS SPIEL</span>
      </div>
    `;

    const isDevUnlocked = !!(this.host.devModeUnlocked || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_dev_mode') === '1'));

    bodyEl.innerHTML = `
      <div class="vein-modal-stack vein-modal-stack--medium">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 6px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <!-- Spiel-Header / App-Info -->
        <div class="vein-card" style="padding: 18px; text-align: center; align-items: center; gap: 6px;">
          <div style="width: 54px; height: 54px; border-radius: 10px; overflow: hidden; border: 1px solid rgba(250, 149, 73, 0.55); box-shadow: 0 4px 16px rgba(0,0,0,0.45);">
            <img src="/icon.png" alt="VEIN Icon" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
          </div>
          <div style="font-family: var(--font-display); font-size: 22px; font-weight: 800; letter-spacing: 0.16em; color: #f8fafc; text-transform: uppercase; line-height: 1.1;">
            VEIN
          </div>
          <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #94a3b8; text-transform: uppercase;">
            Benevolent Games
          </div>
          <div id="about-version-entry" style="margin-top: 2px; display: inline-block; padding: 3px 10px; background: rgba(250, 149, 73, 0.12); border: 1px solid rgba(250, 149, 73, 0.3); border-radius: 2px; font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: #FA9549; cursor: pointer; user-select: none; transition: all 0.15s ease;" title="Tippe hier">
            Version ${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.5'}
          </div>
          <div id="about-dev-status" style="margin-top: 6px; font-size: 10.5px; color: #fbbf24; font-weight: 700; display: ${isDevUnlocked ? 'block' : 'none'};">
            Entwicklermodus aktiv · Hinweis: Nutzung schließt den Spielstand vom Online-Highscore aus.
          </div>
        </div>

        <!-- Rechtliches & Datenschutz -->
        <div class="vein-card" style="gap: 8px;">
          <div class="vein-section-head" style="color: #f8fafc; font-size: 12.5px;">
            ${icon('shield-check', '', 15)}
            <span>RECHTLICHES &amp; DATENSCHUTZ</span>
          </div>
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer" class="vein-stat-row" style="padding: 8px 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); border-radius: 4px; color: #e2e8f0; text-decoration: none; font-weight: 600;">
            <span>Datenschutzerklärung</span>
            <span style="color: #FA9549; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700;">Öffnen ${icon('external-link', '', 13)}</span>
          </a>
        </div>

        <!-- Lizenzen & Open-Source-Rechtshinweise -->
        <div class="vein-card" style="gap: 12px;">
          <div class="vein-section-head" style="color: #f8fafc; font-size: 12.5px;">
            ${icon('file-text', '', 15)}
            <span>OPEN-SOURCE-LIZENZEN &amp; RECHTSHINWEISE</span>
          </div>
          <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">
            Dieses Spiel verwendet quelloffene Komponenten gemäß den jeweiligen Lizenzbestimmungen:
          </div>

          <div class="vein-card--inset" style="gap: 6px;">
            <div class="vein-stat-row" style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Phaser (v4.2.1)</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">MIT License</span>
            </div>
            <pre class="vein-license-pre">The MIT License (MIT)

Copyright (c) 2026 Richard Davey, Phaser Studio Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</pre>
          </div>

          <div class="vein-card--inset" style="gap: 6px;">
            <div class="vein-stat-row" style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Lucide Icons</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">ISC / MIT License</span>
            </div>
            <pre class="vein-license-pre">ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.</pre>
          </div>

          <div class="vein-card--inset" style="gap: 4px;">
            <div class="vein-stat-row" style="border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Rajdhani · Space Grotesk · JetBrains Mono</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">SIL OFL 1.1</span>
            </div>
            <div style="font-size: 9.5px; color: #94a3b8; line-height: 1.4;">
              Lokal eingebundene Open-Source-Schriftarten unter der SIL Open Font License 1.1 (kein externer Font-Server-Abruf).
            </div>
          </div>

          <div style="padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 10.5px; color: #64748b; text-align: center;">
            © 2026 Benevolent Games. Alle Rechte vorbehalten.
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    // Geheimes 5-fach Tippen auf die Versionsanzeige
    const versionEl = document.getElementById('about-version-entry');
    const devStatusEl = document.getElementById('about-dev-status');
    if (versionEl) {
      let clickCount = 0;
      let clickTimer: ReturnType<typeof setTimeout> | null = null;

      versionEl.onclick = () => {
        clickCount++;
        if (clickTimer) clearTimeout(clickTimer);

        versionEl.style.transform = 'scale(0.92)';
        setTimeout(() => {
          versionEl.style.transform = 'scale(1)';
        }, 100);

        if (clickCount >= 5) {
          clickCount = 0;
          const currentlyOn = !!(this.host.devModeUnlocked || localStorage.getItem('vein_dev_mode') === '1');
          const nextState = !currentlyOn;
          this.host.devModeUnlocked = nextState;
          try {
            if (nextState) localStorage.setItem('vein_dev_mode', '1');
            else localStorage.removeItem('vein_dev_mode');
          } catch (e) {
            console.warn(e);
          }
          if (devStatusEl) {
            devStatusEl.style.display = nextState ? 'block' : 'none';
          }
          if (nextState) {
            ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
            toastManager.show('Entwicklermodus freigeschaltet! Hinweis: Nutzung schließt den Spielstand vom Online-Highscore aus.');
          } else {
            soundFx.playClick?.();
            toastManager.show('Entwicklermodus ausgeblendet.');
          }
          return;
        }

        clickTimer = setTimeout(() => {
          clickCount = 0;
        }, 1500);
      };
    }
  }

  /**
   * Sauberes In-Game-Modal zum Einfügen (oder manuellen Kopieren) eines kodierten VEIN1-Speichercodes.
   */
  openSaveCodeModal(mode = 'import', presetCode = ''): void {
    const existing = document.getElementById('vein-save-code-modal');
    if (existing) existing.remove();

    const isImport = mode === 'import';
    const overlay = document.createElement('div');
    overlay.id = 'vein-save-code-modal';
    overlay.className = 'vein-overlay-backdrop';

    overlay.innerHTML = `
      <div class="vein-save-code-dialog">
        <div class="vein-stat-row">
          <div style="display:flex; align-items:center; gap:7px;">
            <span style="color:#FA9549; display:inline-flex;">${icon(isImport ? 'clipboard-paste' : 'copy', '', 16)}</span>
            <strong style="font-size:13px; letter-spacing:0.4px; text-transform:uppercase;">${isImport ? 'VEIN-Speichercode einfügen' : 'VEIN-Speichercode kopieren'}</strong>
          </div>
          <button id="btn-close-save-code-modal" style="width:28px; height:28px; border-radius:4px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.05); color:#CBD5E1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">${icon('x', '', 14)}</button>
        </div>
        <div style="font-size:11.5px; color:#94A3B8; line-height:1.45;">
          ${isImport
            ? 'Füge hier deinen prüfsummengesicherten <code style="color:#FDE68A;">VEIN1:...</code> Code ein, um deinen Spielstand direkt in den aktiven Slot zu laden.'
            : 'Markiere und kopiere diesen prüfsummengesicherten Code, um deinen Spielstand auf ein anderes Gerät zu übertragen.'}
        </div>
        <textarea id="vein-save-code-textarea" class="vein-save-code-textarea" rows="5" spellcheck="false" placeholder="VEIN1:...">${presetCode ? presetCode.replace(/</g, '&lt;') : ''}</textarea>
        <div id="vein-save-code-error" class="vein-card--danger" style="display:none; font-size:11px; color:#FCA5A5; padding:6px 9px;"></div>
        <div class="vein-btn-row vein-btn-row--end">
          ${isImport ? `
            <button id="btn-paste-from-clipboard" class="btn-3d-secondary" style="height:32px; padding:0 12px; font-size:11px; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:5px;">
              ${icon('clipboard', '', 12)} Zwischenablage
            </button>
            <button id="btn-confirm-save-code-import" class="btn-buy" style="height:32px; padding:0 14px; font-size:11.5px; font-weight:800; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:6px;">
              ${icon('check', '', 13)} Spielstand laden
            </button>
          ` : `
            <button id="btn-select-save-code" class="btn-buy" style="height:32px; padding:0 14px; font-size:11.5px; font-weight:800; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:6px;">
              ${icon('copy', '', 13)} Alles markieren
            </button>
          `}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    refreshIcons(overlay);

    const textarea = overlay.querySelector<HTMLTextAreaElement>('#vein-save-code-textarea');
    const errEl = overlay.querySelector<HTMLElement>('#vein-save-code-error');
    const close = () => {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const closeBtn = overlay.querySelector<HTMLElement>('#btn-close-save-code-modal');
    if (closeBtn) closeBtn.onclick = close;
    overlay.addEventListener('click', (e: MouseEvent) => {
      if (e.target === overlay) close();
    });

    if (isImport) {
      if (textarea) textarea.focus();
      const clipBtn = overlay.querySelector<HTMLElement>('#btn-paste-from-clipboard');
      if (clipBtn) {
        clipBtn.onclick = async () => {
          try {
            if (navigator.clipboard && navigator.clipboard.readText) {
              const txt = await navigator.clipboard.readText();
              if (textarea) textarea.value = txt;
              if (errEl) errEl.style.display = 'none';
            }
          } catch (_) {
            if (errEl) {
              errEl.textContent = getClipboardBlockedMessage(isTouchPointerDevice());
              errEl.style.display = 'block';
            }
          }
        };
      }
      const confirmBtn = overlay.querySelector<HTMLElement>('#btn-confirm-save-code-import');
      if (confirmBtn) {
        confirmBtn.onclick = async () => {
          const raw = textarea ? textarea.value.trim() : '';
          try {
            SaveSystem.decodeSaveCode(raw);
          } catch (decodeErr: any) {
            soundFx.playError?.();
            haptics.error();
            if (errEl) {
              errEl.textContent = decodeErr?.message || 'Ungültiger Speichercode.';
              errEl.style.display = 'block';
            }
            return;
          }
          const activeId = SaveSystem.getActiveSlotId();
          const existing = SaveSystem.getSlotInfo ? SaveSystem.getSlotInfo(activeId) : null;
          if (existing && existing.exists) {
            const confirmed = await showInGameConfirm({
              title: `Slot ${activeId} überschreiben?`,
              message: `Der vorhandene Spielstand in Slot ${activeId} wird durch den importierten Code ersetzt.`,
              confirmLabel: 'Importieren',
              cancelLabel: 'Abbrechen',
              danger: true,
              iconName: 'alert-triangle'
            });
            if (!confirmed) return;
          }
          if (SaveSystem.importSlotJSON(this.scene, activeId, raw)) {
            ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
            haptics.levelUp();
            close();
            toastManager.show(`Spielstand erfolgreich in Slot ${activeId} geladen!`);
            this.openPauseMenu();
          } else {
            soundFx.playError?.();
            haptics.error();
            if (errEl) {
              errEl.textContent = SaveSystem.lastImportError || 'Spielstand konnte nicht geladen werden.';
              errEl.style.display = 'block';
            }
          }
        };
      }
    } else {
      const selBtn = overlay.querySelector<HTMLElement>('#btn-select-save-code');
      if (selBtn && textarea) {
        selBtn.onclick = () => {
          textarea.focus();
          textarea.select();
          try { document.execCommand('copy'); } catch (_) {}
          toastManager.show('Code markiert!');
        };
      }
    }
  }
}
