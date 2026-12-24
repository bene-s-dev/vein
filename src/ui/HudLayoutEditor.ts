import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { toastManager } from './ToastManager.js';
import { closeActiveModal } from '../core/BaseSystem.js';

export const HUD_LAYOUT_STORAGE_KEY = 'vein_hud_layout_v1';
export const HUD_GRID_SIZE = 16;

export function snapToHudGrid(px: number, min: number, max: number, gridSize = HUD_GRID_SIZE): number {
  const snapped = Math.round(px / gridSize) * gridSize;
  return Math.max(min, Math.min(max, snapped));
}

export interface HudElementDef {
  id: string;
  label: string;
}

export interface HudSavedPosition {
  /** Normalisierte X-Position (0..1) relativ zur Viewport-Breite */
  xPct?: number;
  /** Normalisierte Y-Position (0..1) relativ zur Viewport-Höhe */
  yPct?: number;
  /** Benutzerdefinierte Sichtbarkeit (true = ausgeblendet, false = eingeblendet) */
  hidden?: boolean;
}

export type HudLayoutMap = Record<string, HudSavedPosition>;

export const HUD_MOVABLE_ELEMENTS: readonly HudElementDef[] = [
  { id: 'card-gauges', label: 'Tank / Hülle / Fracht' },
  { id: 'hud-base-status', label: 'Depot & Fabrik' },
  { id: 'hud-minimap', label: 'Mini-Map' },
  { id: 'hud-center-depth', label: 'Tiefe' },
  { id: 'hud-nav-arrow-badge', label: 'Navi-Pfeil' },
  { id: 'card-status', label: 'Level / Geld / Menü' },
  { id: 'hud-mail-indicator', label: 'Postfach' },
  { id: 'hud-coords', label: 'Koordinaten' },
  { id: 'hud-action-fab', label: 'Werkzeug & Sonar' }
];

/** Elemente, die nicht komplett ausgeblendet werden dürfen (z. B. Menü-Zugang) */
const HUD_ALWAYS_VISIBLE_IDS = new Set(['card-status']);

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
      const entry: HudSavedPosition = {};
      const xPct = Number((pos as any).xPct);
      const yPct = Number((pos as any).yPct);
      if (Number.isFinite(xPct) && Number.isFinite(yPct)) {
        entry.xPct = clamp01(xPct);
        entry.yPct = clamp01(yPct);
      }
      if (typeof (pos as any).hidden === 'boolean' && !HUD_ALWAYS_VISIBLE_IDS.has(id)) {
        entry.hidden = (pos as any).hidden;
      }
      if (entry.xPct !== undefined || entry.hidden !== undefined) {
        out[id] = entry;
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
      const entry: HudSavedPosition = {};
      if (typeof pos.xPct === 'number' && typeof pos.yPct === 'number' && Number.isFinite(pos.xPct) && Number.isFinite(pos.yPct)) {
        entry.xPct = clamp01(pos.xPct);
        entry.yPct = clamp01(pos.yPct);
      }
      if (typeof pos.hidden === 'boolean' && !HUD_ALWAYS_VISIBLE_IDS.has(id)) {
        entry.hidden = pos.hidden;
      }
      if (entry.xPct !== undefined || entry.hidden !== undefined) {
        cleaned[id] = entry;
      }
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

function isElementDefaultHidden(el: HTMLElement): boolean {
  return el.getAttribute?.('data-hud-default-hidden') === 'true';
}

function isElementHiddenInLayout(el: HTMLElement, id: string, layout: HudLayoutMap): boolean {
  if (HUD_ALWAYS_VISIBLE_IDS.has(id)) return false;
  const entry = layout[id];
  if (entry && typeof entry.hidden === 'boolean') return entry.hidden;
  return isElementDefaultHidden(el);
}

function applyElementPosition(el: HTMLElement, pos: HudSavedPosition, vw: number, vh: number): void {
  if (typeof pos.xPct !== 'number' || typeof pos.yPct !== 'number') {
    resetElementPosition(el);
    return;
  }
  const rect = typeof el.getBoundingClientRect === 'function'
    ? el.getBoundingClientRect()
    : { width: 80, height: 36 };
  const margin = 4;
  const elW = Math.max(24, rect.width || 80);
  const elH = Math.max(24, rect.height || 36);
  const maxX = Math.max(margin, vw - elW - margin);
  const maxY = Math.max(margin, vh - elH - margin);
  const px = snapToHudGrid(pos.xPct * vw, margin, maxX);
  const py = snapToHudGrid(pos.yPct * vh, margin, maxY);
  if (typeof el.style?.setProperty === 'function') {
    el.style.setProperty('--hud-custom-x', `${px}px`);
    el.style.setProperty('--hud-custom-y', `${py}px`);
  }
  if (typeof el.classList?.add === 'function') {
    el.classList.add('hud-custom-pos');
  }
  if (el.id === 'hud-action-fab' && typeof el.classList?.toggle === 'function') {
    el.classList.toggle('hud-dial-left', pos.xPct < 0.45);
  }
}

function resetElementPosition(el: HTMLElement): void {
  if (typeof el.classList?.remove === 'function') {
    el.classList.remove('hud-custom-pos', 'hud-dial-left');
  }
  if (typeof el.style?.removeProperty === 'function') {
    el.style.removeProperty('--hud-custom-x');
    el.style.removeProperty('--hud-custom-y');
  }
}

/**
 * Wendet das gespeicherte HUD-Layout (Positionen & Sichtbarkeiten) auf alle HUD-Elemente an.
 */
export function applySavedHudLayout(explicitLayout?: HudLayoutMap): void {
  if (typeof document === 'undefined') return;
  const layout = explicitLayout ?? loadHudLayout();
  const { vw, vh } = getViewportSize();

  for (const { id, el } of discoverMovableHudElements()) {
    const pos = layout[id];
    if (pos && typeof pos.xPct === 'number' && typeof pos.yPct === 'number') {
      applyElementPosition(el, pos, vw, vh);
    } else {
      resetElementPosition(el);
    }
    const hidden = isElementHiddenInLayout(el, id, layout);
    if (hidden) {
      el.classList?.add?.('hud-user-hidden');
    } else {
      el.classList?.remove?.('hud-user-hidden');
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
  const draftLayout: HudLayoutMap = {};
  for (const [k, v] of Object.entries(initialLayout)) {
    draftLayout[k] = { ...v };
  }
  applySavedHudLayout(draftLayout);

  // Temporäre Sichtbarkeit & Drag-Handler pro Element merken
  const prevStyles = new Map<HTMLElement, { display: string; visibility: string; opacity: string }>();
  const dragCleanups: Array<() => void> = [];
  const labelNodes: HTMLElement[] = [];
  const syncToggleVisuals: Array<() => void> = [];

  // Klicks auf HUD-Buttons während des Editierens global in Capture-Phase abfangen
  const blockClickInCapture = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest?.('#hud-layout-editor-bar') || target?.closest?.('.hud-vis-toggle')) return;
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

    // Auch aktuell ausgeblendete HUD-Elemente (z.B. Postfach, Werkzeug-FAB, Navi, Depot & Fabrik) sichtbar machen
    const computed = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
      ? window.getComputedStyle(el)
      : null;
    if (el.style.display === 'none' || computed?.display === 'none') {
      el.style.display = def.id === 'hud-action-fab' || def.id === 'hud-mail-indicator' || def.id === 'hud-nav-arrow-badge' || def.id === 'hud-base-status'
        ? 'flex'
        : 'block';
    }
    el.style.visibility = 'visible';
    el.style.opacity = '';
    el.classList.add('hud-editable-item');

    const tag = document.createElement('div');
    tag.className = 'hud-edit-tag';
    const tagLabel = document.createElement('span');
    tagLabel.textContent = def.label;
    tag.appendChild(tagLabel);

    const canToggleVisibility = !HUD_ALWAYS_VISIBLE_IDS.has(def.id);
    let toggleBtn: HTMLButtonElement | null = null;
    if (canToggleVisibility) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'hud-vis-toggle';
      toggleBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });
      toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const curHidden = isElementHiddenInLayout(el, def.id, draftLayout);
        const nextHidden = !curHidden;
        draftLayout[def.id] = { ...(draftLayout[def.id] || {}), hidden: nextHidden };
        saveHudLayout(draftLayout);
        soundFx.playClick();
        haptics.tap();
        updateVisVisual();
      });
      tag.appendChild(toggleBtn);
    }

    const updateVisVisual = () => {
      const hidden = isElementHiddenInLayout(el, def.id, draftLayout);
      el.classList.toggle('is-hidden-in-hud', hidden);
      if (toggleBtn) {
        toggleBtn.textContent = hidden ? 'AUS' : 'AN';
        toggleBtn.classList.toggle('is-off', hidden);
      }
    };
    updateVisVisual();
    syncToggleVisuals.push(updateVisVisual);

    el.appendChild(tag);
    labelNodes.push(tag);

    let dragging = false;
    let activePointerId = -1;
    let offsetX = 0;
    let offsetY = 0;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('.hud-vis-toggle')) return;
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
      const nextX = snapToHudGrid(e.clientX - offsetX, margin, maxX);
      const nextY = snapToHudGrid(e.clientY - offsetY, margin, maxY);

      if (typeof el.style?.setProperty === 'function') {
        el.style.setProperty('--hud-custom-x', `${nextX}px`);
        el.style.setProperty('--hud-custom-y', `${nextY}px`);
      }
      el.classList?.add?.('hud-custom-pos');

      const nextXPct = clamp01(nextX / vw);
      draftLayout[def.id] = {
        ...(draftLayout[def.id] || {}),
        xPct: nextXPct,
        yPct: clamp01(nextY / vh)
      };
      if (def.id === 'hud-action-fab') {
        el.classList?.toggle?.('hud-dial-left', nextXPct < 0.45);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = false;
      activePointerId = -1;
      el.classList.remove('is-dragging');
      try { el.releasePointerCapture?.(e.pointerId); } catch { /* noop */ }
      saveHudLayout(draftLayout);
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
      el.classList.remove('hud-editable-item', 'is-dragging', 'is-hidden-in-hud');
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
      syncToggleVisuals.forEach((fn) => fn());
      toastManager.show('HUD auf Standard zurückgesetzt (noch nicht gespeichert).');
    };
  }

  const btnCancel = bar.querySelector<HTMLButtonElement>('#btn-hud-edit-cancel');
  if (btnCancel) {
    btnCancel.onclick = () => {
      soundFx.playClick();
      saveHudLayout(initialLayout);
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
