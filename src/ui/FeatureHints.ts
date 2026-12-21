import { icon } from './IconHelper.js';
import { toastManager } from './ToastManager.js';
import { soundFx } from '../core/SoundEffects.js';

export const SEEN_HINTS_STORAGE_KEY = 'vein_seen_feature_hints_v1';

export type FeatureHintKey =
  | 'fossil'
  | 'boulder'
  | 'gas'
  | 'lava'
  | 'geologist'
  | 'drone_hangar'
  | 'powerplant'
  | 'vein_link';

export const FEATURE_HINT_TEXTS: Readonly<Record<FeatureHintKey, string>> = {
  fossil: 'Fossil entdeckt! Liefert Bonus-€ oder XP – alle Funde siehst du im Logbuch.',
  boulder: 'Instabiles Geröll: Bohrst du darunter weg, stürzt der Brocken herab (25 HP Schaden).',
  gas: 'Methan-Gastasche! Verursacht Druckstoß – aber direkt daneben liegen deutlich reichere Erzadern.',
  lava: 'Magma-Kammer! Heißes Gestein kostet Hülle – direkt daneben warten aber besonders reiche Adern.',
  geologist: 'Geologe: Gib Erze aus Frachtraum & Depot ab, um seltene High-Tech-Bauteile zu erhalten.',
  drone_hangar: 'Drohnen-Hangar: Fördert entdeckte Erze automatisch ins Depot (auch offline) und kann Kohle direkt in die Fabrik liefern.',
  powerplant: 'Geothermie-Kraftwerk: Wähle zwischen Netz-Verkauf (€), Fabrik-Boost oder Drohnen-Boost.',
  vein_link: 'VEIN-Link: Platziere Funk-Repeater im Schacht, damit Untertage-Stationen verbunden bleiben.'
};

function readSeenHints(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_HINTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenHints(seen: Set<string>): void {
  try {
    localStorage.setItem(SEEN_HINTS_STORAGE_KEY, JSON.stringify(Array.from(seen)));
  } catch (_) {}
}

/**
 * Zeigt einen kompakten 1-Satz-Hinweis pro Feature genau einmal im Spielverlauf.
 * Gibt true zurück, wenn der Hinweis tatsächlich ausgelöst wurde.
 */
export function showOnceFeatureHint(key: FeatureHintKey, scene?: any): boolean {
  const text = FEATURE_HINT_TEXTS[key];
  if (!text) return false;
  const seen = readSeenHints();
  if (seen.has(key)) return false;

  seen.add(key);
  writeSeenHints(seen);

  if (scene?.hud?.showToast) {
    scene.hud.showToast(text, 'info', 4800);
  } else {
    toastManager.showToast(text, 'info', 4800);
  }
  return true;
}

/**
 * Erzeugt einen dezenten „?“-Button für komplexe Menüs.
 */
export function renderHelpToggleButton(drawerId: string): string {
  return `
    <button type="button" class="vein-help-btn" data-help-target="${drawerId}" aria-expanded="false" title="Kurzinfo anzeigen">
      ${icon('help-circle', '', 14)}
    </button>
  `;
}

/**
 * Erzeugt eine kompakte, eingeklappte 3-Zeilen-Kurzinfo (erst bei Klick auf „?“ sichtbar).
 */
export function renderHelpDrawer(drawerId: string, lines: readonly string[]): string {
  return `
    <div id="${drawerId}" class="vein-help-drawer" hidden>
      ${lines.map((line) => `<div class="vein-help-line">${line}</div>`).join('')}
    </div>
  `;
}

/**
 * Aktiviert alle „?“-Kurzinfo-Buttons innerhalb eines Modal-Containers.
 */
export function attachHelpToggles(root: Document | Element | null): void {
  if (!root || typeof (root as Element).querySelectorAll !== 'function') return;
  (root as Element).querySelectorAll<HTMLElement>('.vein-help-btn[data-help-target]').forEach((btn) => {
    btn.onclick = (e: MouseEvent) => {
      e.stopPropagation();
      const targetId = btn.getAttribute('data-help-target');
      if (!targetId) return;
      const drawer = (root as Element).querySelector<HTMLElement>(`#${targetId}`) || document.getElementById(targetId);
      if (!drawer) return;
      const willOpen = drawer.hasAttribute('hidden');
      if (willOpen) {
        drawer.removeAttribute('hidden');
        btn.classList.add('is-open');
        btn.setAttribute('aria-expanded', 'true');
      } else {
        drawer.setAttribute('hidden', '');
        btn.classList.remove('is-open');
        btn.setAttribute('aria-expanded', 'false');
      }
      soundFx.playClick?.();
    };
  });
}
