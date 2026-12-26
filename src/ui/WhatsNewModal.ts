/**
 * WhatsNewModal.ts
 * Kompaktes "Was ist neu?"-Update-Fenster nach App-Updates.
 * Zeigt ausschließlich kurze, spieler-relevante Änderungen im Spielablauf (keine Bugfix-Listen).
 */

import { icon, refreshIcons } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { escapeHtml } from '../utils/escape.js';

declare const __APP_VERSION__: string | undefined;

export const WHATS_NEW_STORAGE_KEY = 'vein_whats_new_seen_version';

export interface WhatsNewItem {
  icon: string;
  title: string;
  text: string;
}

export interface WhatsNewEntry {
  version: string;
  items: WhatsNewItem[];
}

const WHATS_NEW_1_0_15_ITEMS: WhatsNewItem[] = [
  {
    icon: 'cpu',
    title: 'Bauteil-Hinweise (Teile-Info)',
    text: 'Alle Bauteil-Rezepte sind jetzt in der Fabrik sichtbar – noch unentdeckte Erze bleiben spoilersicher als ??? inkl. Tiefe verborgen. Tippe in Labor, Hangar oder Depot auf ein Bauteil-Badge, um direkt nachzusehen, wie du es herstellst.'
  },
  {
    icon: 'shield-check',
    title: 'Dauer-Versicherung & Minus-Konto',
    text: 'Versicherungen laufen jetzt dauerhaft weiter statt nach einer Bergung zu verfallen. Im Notfall bleibt 100 % deiner Fracht gerettet und es fällt nur eine kleine Selbstbeteiligung an. Reicht dein Guthaben dafür nicht, kann dein Konto jetzt ins Minus gehen.'
  },
  {
    icon: 'award',
    title: 'Fahrer-Level & XP-Übersicht',
    text: 'Tippe oben rechts auf deine Level-Zahl, um jederzeit deinen aktuellen Rang, XP-Fortschritt und die nächsten Freischaltungen anzusehen.'
  }
];

export const WHATS_NEW_ENTRIES: Record<string, WhatsNewEntry> = {
  '1.0.15': {
    version: '1.0.15',
    items: WHATS_NEW_1_0_15_ITEMS
  },
  '1.0.16': {
    version: '1.0.16',
    items: WHATS_NEW_1_0_15_ITEMS
  }
};

export function getCurrentAppVersion(): string {
  return typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? String(__APP_VERSION__) : '';
}

export function hasAnyExistingSave(): boolean {
  try {
    for (let slot = 1; slot <= 3; slot++) {
      const info = SaveSystem.getSlotInfo?.(slot);
      if (info && info.exists) return true;
    }
    return false;
  } catch (_) {
    return false;
  }
}

/**
 * Entscheidet, ob für `version` das Update-Fenster gezeigt werden soll.
 * - Bei Erstinstallation (kein Spielstand & noch keine Version gesehen): still als gesehen markieren, kein Popup.
 * - Bei Update (ältere Version gesehen ODER bestehender Spielstand vorhanden): Popup anzeigen, wenn ein Eintrag existiert.
 */
export function shouldShowWhatsNew(version: string, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): WhatsNewEntry | null {
  if (!version || !storage) return null;
  const entry = WHATS_NEW_ENTRIES[version];
  if (!entry || !entry.items.length) return null;

  let seen: string | null = null;
  try {
    seen = storage.getItem(WHATS_NEW_STORAGE_KEY);
  } catch (_) {
    return null;
  }

  if (seen === version) return null;

  if (!seen && !hasAnyExistingSave()) {
    try {
      storage.setItem(WHATS_NEW_STORAGE_KEY, version);
    } catch (_) {}
    return null;
  }

  return entry;
}

export function markWhatsNewSeen(version: string, storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
  if (!version || !storage) return;
  try {
    storage.setItem(WHATS_NEW_STORAGE_KEY, version);
  } catch (_) {}
}

export function maybeShowWhatsNewModal(versionOverride?: string): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const version = versionOverride ?? getCurrentAppVersion();
  const entry = shouldShowWhatsNew(version);
  if (!entry) return false;

  const existing = document.getElementById('vein-whats-new-modal');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }

  const overlay = document.createElement('div');
  overlay.id = 'vein-whats-new-modal';
  overlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: rgba(10, 12, 16, 0.86)',
    'backdrop-filter: blur(8px)',
    '-webkit-backdrop-filter: blur(8px)',
    'z-index: 26000',
    'display: flex',
    'justify-content: center',
    'align-items: center',
    'padding: 14px',
    'box-sizing: border-box',
    'pointer-events: auto'
  ].join('; ');

  const itemsHtml = entry.items.map(item => `
    <div style="
      background: rgba(18, 20, 24, 0.85);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 6px;
      padding: 11px 13px;
      display: flex;
      gap: 11px;
      align-items: flex-start;
    ">
      <div style="
        width: 30px;
        height: 30px;
        border-radius: 6px;
        background: rgba(250, 149, 73, 0.14);
        border: 1px solid rgba(250, 149, 73, 0.3);
        color: #FA9549;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        margin-top: 1px;
      ">
        ${icon(item.icon, '', 15)}
      </div>
      <div style="min-width: 0; flex: 1;">
        <div style="font-size: 13px; font-weight: 800; color: #F8FAFC; margin-bottom: 3px;">
          ${escapeHtml(item.title)}
        </div>
        <div style="font-size: 11.5px; color: #CBD5E1; line-height: 1.45;">
          ${escapeHtml(item.text)}
        </div>
      </div>
    </div>
  `).join('');

  overlay.innerHTML = `
    <div role="dialog" aria-modal="true" aria-labelledby="whats-new-title" style="
      background: #1A1D21;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-top: 2px solid #FA9549;
      clip-path: var(--chamfer-md);
      padding: 16px 18px;
      width: 100%;
      max-width: 460px;
      max-height: 86vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 22px 50px rgba(0, 0, 0, 0.75);
      pointer-events: auto;
    ">
      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; border-bottom: 1px solid rgba(255, 255, 255, 0.08); padding-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="color: #FA9549; display: inline-flex;">${icon('sparkles', '', 17)}</span>
          <h3 id="whats-new-title" style="margin: 0; font-family: var(--font-display); font-size: 15px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: #F8FAFC;">
            Was ist neu?
          </h3>
          <span style="font-family: var(--font-mono); font-size: 10px; font-weight: 700; color: #FA9549; background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.3); padding: 2px 6px; border-radius: 3px;">
            v${escapeHtml(entry.version)}
          </span>
        </div>
        <button type="button" id="btn-whats-new-close" aria-label="Schließen" style="background: transparent; border: none; color: #8E95A0; cursor: pointer; padding: 4px; display: inline-flex; align-items: center; justify-content: center;">
          ${icon('x', '', 17)}
        </button>
      </div>

      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${itemsHtml}
      </div>

      <button type="button" id="btn-whats-new-ok" class="btn-3d" style="
        height: 38px;
        width: 100%;
        font-size: 12.5px;
        font-weight: 800;
        border-radius: 2px;
        cursor: pointer;
      ">
        Verstanden
      </button>
    </div>
  `;

  document.body.appendChild(overlay);
  refreshIcons(overlay);

  const dismiss = () => {
    soundFx.playClick?.();
    markWhatsNewSeen(entry.version);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  };

  const okBtn = overlay.querySelector<HTMLButtonElement>('#btn-whats-new-ok');
  const closeBtn = overlay.querySelector<HTMLButtonElement>('#btn-whats-new-close');
  if (okBtn) okBtn.onclick = dismiss;
  if (closeBtn) closeBtn.onclick = dismiss;
  overlay.onclick = (e: MouseEvent) => {
    if (e.target === overlay) dismiss();
  };

  return true;
}
