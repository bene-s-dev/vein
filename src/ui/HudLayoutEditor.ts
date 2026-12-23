import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { toastManager } from './ToastManager.js';
import { closeActiveModal } from '../core/BaseSystem.js';

export const HUD_LAYOUT_STORAGE_KEY = 'vein_hud_layout_v1';

export interface HudElementDef {
  id: string;
  label: string;
}

export interface HudSavedPosition {
  /** Normalisierte X-Position (0..1) relativ zur Viewport-Breite */
  xPct: number;
  /** Normalisierte Y-Position (0..1) relativ zur Viewport-Höhe */
  yPct: number;
}

export type HudLayoutMap = Record<string, HudSavedPosition>;

export const HUD_MOVABLE_ELEMENTS: readonly HudElementDef[] = [
  { id: 'card-gauges', label: 'Tank / Hülle / Fracht' },
  { id: 'hud-minimap', label: 'Mini-Map' },
  { id: 'hud-center-depth', label: 'Tiefe' },
  { id: 'hud-nav-arrow-badge', label: 'Navi-Pfeil' },
  { id: 'card-status', label: 'Level / Geld / Menü' },
  { id: 'hud-mail-indicator', label: 'Postfach' },
  { id: 'hud-coords', label: 'Koordinaten' },
  { id: 'hud-action-fab', label: 'Werkzeug & Sonar' }
];

const HUD_EXCLUDED_IDS = new Set([
  'hud-sr-status',
  'mission-tracker',
  'hud-rescue-fab',
  'hud-layout-editor-bar'
]);

const HUD_DEFAULT_LABELS: Record<string, string> = Object.fromEntries(
  HUD_MOVABLE_ELEMENTS.map((e) => [e.id, e.label])
);

const VALID_ID_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{1,63}$/;

/**
 * Ermittelt dynamisch alle aktuell im DOM vorhandenen beweglichen HUD-Elemente:
 * - alle bekannten Standard-HUD-Elemente
 * - automatisch alle neuen direkten Kinder in #hud-overlay (mit ID)
 * - sowie alle Elemente mit Attribut data-hud-movable="true"
 */
export function discoverMovableHudElements(): Array<{ id: string; label: string; el: HTMLElement }> {
  if (typeof document === 'undefined') return [];
  const seen = new Set<string>();
  const result: Array<{ id: string; label: string; el: HTMLElement }> = [];

  const register = (el: HTMLElement | null) => {
    if (!el || !el.id || seen.has(el.id) || HUD_EXCLUDED_IDS.has(el.id)) return;
    if (!VALID_ID_PATTERN.test(el.id)) return;
    seen.add(el.id);
    const label =
      el.getAttribute?.('data-hud-label') ||
      HUD_DEFAULT_LABELS[el.id] ||
      el.getAttribute?.('aria-label') ||
      el.getAttribute?.('title') ||
      el.id;
    result.push({ id: el.id, label, el });
  };

  for (const def of HUD_MOVABLE_ELEMENTS) {
    register(document.getElementById(def.id));
  }

  const overlay = document.getElementById('hud-overlay');
  if (overlay && overlay.children) {
    Array.from(overlay.children).forEach((child) => register(child as HTMLElement));
  }

  if (typeof document.querySelectorAll === 'function') {
    document.querySelectorAll<HTMLElement>('[data-hud-movable="true"]').forEach((el) => register(el));
  }

  return result;
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function loadHudLayout(): HudLayoutMap {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(HUD_LAYOUT_STORAGE_KEY) : null;
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: HudLayoutMap = {};
    for (const [id, pos] of Object.entries(parsed)) {
      if (!VALID_ID_PATTERN.test(id) || HUD_EXCLUDED_IDS.has(id) || !pos || typeof pos !== 'object') continue;
      const xPct = Number((pos as any).xPct);
      const yPct = Number((pos as any).yPct);
      if (Number.isFinite(xPct) && Number.isFinite(yPct)) {
        out[id] = { xPct: clamp01(xPct), yPct: clamp01(yPct) };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveHudLayout(layout: HudLayoutMap): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const cleaned: HudLayoutMap = {};
    for (const [id, pos] of Object.entries(layout || {})) {
      if (!VALID_ID_PATTERN.test(id) || HUD_EXCLUDED_IDS.has(id) || !pos) continue;
      cleaned[id] = { xPct: clamp01(pos.xPct), yPct: clamp01(pos.yPct) };
    }
    if (Object.keys(cleaned).length === 0) {
      localStorage.removeItem(HUD_LAYOUT_STORAGE_KEY);
    } else {
      localStorage.setItem(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(cleaned));
    }
  } catch {
    // Storage-Fehler still abfangen
  }
}

export function clearHudLayout(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(HUD_LAYOUT_STORAGE_KEY);
    }
  } catch {
    // noop
  }
}

function getViewportSize(): { vw: number; vh: number } {
  const vw = typeof window !== 'undefined' ? Math.max(320, window.innerWidth || 0) : 1280;
  const vh = typeof window !== 'undefined' ? Math.max(240, window.innerHeight || 0) : 720;
  return { vw, vh };
}

function applyElementPosition(el: HTMLElement, pos: HudSavedPosition, vw: number, vh: number): void {
  const rect = typeof el.getBoundingClientRect === 'function'
    ? el.getBoundingClientRect()
    : { width: 80, height: 36 };
  const margin = 4;
  const elW = Math.max(24, rect.width || 80);
  const elH = Math.max(24, rect.height || 36);
  const maxX = Math.max(margin, vw - elW - margin);
  const maxY = Math.max(margin, vh - elH - margin);
  const px = Math.round(Math.max(margin, Math.min(maxX, pos.xPct * vw)));
  const py = Math.round(Math.max(margin, Math.min(maxY, pos.yPct * vh)));
  if (typeof el.style?.setProperty === 'function') {
    el.style.setProperty('--hud-custom-x', `${px}px`);
    el.style.setProperty('--hud-custom-y', `${py}px`);
  }
  if (typeof el.classList?.add === 'function') {
    el.classList.add('hud-custom-pos');
  }
}

function resetElementPosition(el: HTMLElement): void {
  if (typeof el.classList?.remove === 'function') {
    el.classList.remove('hud-custom-pos');
  }
  if (typeof el.style?.removeProperty === 'function') {
    el.style.removeProperty('--hud-custom-x');
    el.style.removeProperty('--hud-custom-y');
  }
}

/**
 * Wendet das gespeicherte HUD-Layout (oder ein übergebenes Layout) auf alle HUD-Elemente an.
 */
export function applySavedHudLayout(explicitLayout?: HudLayoutMap): void {
  if (typeof document === 'undefined') return;
  const layout = explicitLayout ?? loadHudLayout();
  const { vw, vh } = getViewportSize();

  for (const { id, el } of discoverMovableHudElements()) {
    const pos = layout[id];
    if (pos) {
      applyElementPosition(el, pos, vw, vh);
    } else {
      resetElementPosition(el);
    }
  }
}

let activeEditorCleanup: (() => void) | null = null;

export function isHudLayoutEditorOpen(): boolean {
  return activeEditorCleanup !== null;
}

export function closeHudLayoutEditor(): void {
  if (activeEditorCleanup) {
    activeEditorCleanup();
  }
}

/**
 * Öffnet den interaktiven Drag-and-Drop HUD-Layout-Editor über dem Live-HUD.
 */
export function openHudLayoutEditor(scene?: any): void {
  if (typeof document === 'undefined') return;
  if (activeEditorCleanup) activeEditorCleanup();

  // Offenes Einstellungs-Modal schließen, damit das Live-HUD frei sichtbar ist
  closeActiveModal();
  document.body.classList.remove('modal-open');
  const prevPaused = Boolean(scene?.isPaused);
  if (scene) scene.isPaused = true;

  const hudOverlay = document.getElementById('hud-overlay');
  const prevHudDisplay = hudOverlay ? hudOverlay.style.display : '';
  if (hudOverlay && hudOverlay.style.display === 'none') {
    hudOverlay.style.display = 'block';
  }

  document.body.classList.add('hud-editing-active');

  const initialLayout = loadHudLayout();
  const draftLayout: HudLayoutMap = { ...initialLayout };
  applySavedHudLayout(draftLayout);

  // Temporäre Sichtbarkeit & Drag-Handler pro Element merken
  const prevStyles = new Map<HTMLElement, { display: string; visibility: string; opacity: string }>();
  const dragCleanups: Array<() => void> = [];
  const labelNodes: HTMLElement[] = [];

  // Klicks auf HUD-Buttons während des Editierens global in Capture-Phase abfangen
  const blockClickInCapture = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('#hud-layout-editor-bar')) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  };
  document.addEventListener('click', blockClickInCapture, true);

  for (const { id, label, el } of discoverMovableHudElements()) {
    const def = { id, label };

    prevStyles.set(el, {
      display: el.style.display,
      visibility: el.style.visibility,
      opacity: el.style.opacity
    });

    // Auch aktuell ausgeblendete HUD-Elemente (z.B. Postfach, Werkzeug-FAB, Navi) sichtbar machen
    const computed = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(el)
      : null;
    if (el.style.display === 'none' || computed?.display === 'none') {
      el.style.display = def.id === 'hud-action-fab' || def.id === 'hud-mail-indicator' || def.id === 'hud-nav-arrow-badge'
        ? 'flex'
        : 'block';
    }
    el.style.visibility = 'visible';
    el.style.opacity = '1';
    el.classList.add('hud-editable-item');

    const tag = document.createElement('span');
    tag.className = 'hud-edit-tag';
    tag.textContent = def.label;
    el.appendChild(tag);
    labelNodes.push(tag);

    let dragging = false;
    let activePointerId = -1;
    let offsetX = 0;
    let offsetY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      dragging = true;
      activePointerId = e.pointerId;
      const rect = el.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      el.classList.add('is-dragging');
      try { el.setPointerCapture?.(e.pointerId); } catch { /* noop */ }
      haptics.tap();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      const { vw, vh } = getViewportSize();
      const rect = el.getBoundingClientRect();
      const margin = 4;
      const maxX = Math.max(margin, vw - Math.max(24, rect.width) - margin);
      const maxY = Math.max(margin, vh - Math.max(24, rect.height) - margin);
      const nextX = Math.max(margin, Math.min(maxX, e.clientX - offsetX));
      const nextY = Math.max(margin, Math.min(maxY, e.clientY - offsetY));

      el.style.setProperty('--hud-custom-x', `${Math.round(nextX)}px`);
      el.style.setProperty('--hud-custom-y', `${Math.round(nextY)}px`);
      el.classList.add('hud-custom-pos');

      draftLayout[def.id] = {
        xPct: clamp01(nextX / vw),
        yPct: clamp01(nextY / vh)
      };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = false;
      activePointerId = -1;
      el.classList.remove('is-dragging');
      try { el.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
    };

    el.addEventListener('pointerdown', onPointerDown, true);
    el.addEventListener('pointermove', onPointerMove, true);
    el.addEventListener('pointerup', onPointerUp, true);
    el.addEventListener('pointercancel', onPointerUp, true);

    dragCleanups.push(() => {
      el.removeEventListener('pointerdown', onPointerDown, true);
      el.removeEventListener('pointermove', onPointerMove, true);
      el.removeEventListener('pointerup', onPointerUp, true);
      el.removeEventListener('pointercancel', onPointerUp, true);
    });
  }

  // Steuerleiste unten/Mitte
  const bar = document.createElement('div');
  bar.id = 'hud-layout-editor-bar';
  bar.innerHTML = `
    <span class="hud-editor-hint">HUD-Elemente frei verschieben</span>
    <div class="hud-editor-actions">
      <button type="button" id="btn-hud-edit-reset" class="btn-3d-secondary">Zurücksetzen</button>
      <button type="button" id="btn-hud-edit-cancel" class="btn-3d-secondary">Abbrechen</button>
      <button type="button" id="btn-hud-edit-save" class="btn-buy">Speichern</button>
    </div>
  `;
  document.body.appendChild(bar);

  const cleanup = () => {
    activeEditorCleanup = null;
    document.removeEventListener('click', blockClickInCapture, true);
    for (const fn of dragCleanups) fn();
    for (const tag of labelNodes) {
      if (tag.parentNode) tag.parentNode.removeChild(tag);
    }
    for (const [el, prev] of prevStyles.entries()) {
      el.classList.remove('hud-editable-item', 'is-dragging');
      el.style.display = prev.display;
      el.style.visibility = prev.visibility;
      el.style.opacity = prev.opacity;
    }
    if (bar.parentNode) bar.parentNode.removeChild(bar);
    document.body.classList.remove('hud-editing-active');
    if (hudOverlay && prevHudDisplay === 'none') {
      hudOverlay.style.display = 'none';
    }
    if (scene) scene.isPaused = prevPaused;
    scene?.hud?.update?.(true);
  };

  activeEditorCleanup = cleanup;

  const btnReset = bar.querySelector<HTMLButtonElement>('#btn-hud-edit-reset');
  if (btnReset) {
    btnReset.onclick = () => {
      soundFx.playClick();
      for (const key of Object.keys(draftLayout)) delete draftLayout[key];
      applySavedHudLayout({});
      toastManager.show('HUD auf Standard-Positionen zurückgesetzt (noch nicht gespeichert).');
    };
  }

  const btnCancel = bar.querySelector<HTMLButtonElement>('#btn-hud-edit-cancel');
  if (btnCancel) {
    btnCancel.onclick = () => {
      soundFx.playClick();
      applySavedHudLayout(initialLayout);
      cleanup();
    };
  }

  const btnSave = bar.querySelector<HTMLButtonElement>('#btn-hud-edit-save');
  if (btnSave) {
    btnSave.onclick = () => {
      saveHudLayout(draftLayout);
      applySavedHudLayout(draftLayout);
      soundFx.playPurchase?.();
      haptics.tap();
      cleanup();
      toastManager.show('HUD-Layout gespeichert!');
    };
  }
}
