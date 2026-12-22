/**
 * ModalManager.ts
 * Zentrales Öffnen/Schließen und Zustandsprüfung aller VEIN-Modals.
 */

import { soundFx } from '../core/SoundEffects.js';

interface ModalSceneLike {
  isPaused?: boolean;
  inputHandler?: { resetInputState?: () => void };
  player?: { isGameOver?: boolean };
  rescueModal?: { isOpen?: boolean; close?: () => void };
  emergencyRescueModal?: { close?: () => void };
  hud?: {
    isPauseMenuOpen?: boolean;
    mapModal?: { isOpen?: boolean; stopLoop?: () => void };
    tabletAppsModal?: { _clearOverclockSequence?: () => void };
  };
  baseSystem?: {
    isRefineryModalOpen?: boolean;
    isDepotModalOpen?: boolean;
    isMarsFactoryModalOpen?: boolean;
    refineryUiInterval?: ReturnType<typeof setInterval> | null;
    marsFactoryUiInterval?: ReturnType<typeof setInterval> | null;
  };
  autoSaveNow?: () => void;
}

declare global {
  interface Window {
    __game?: { scene?: { getScene?: (key: string) => ModalSceneLike | undefined } };
    _factoryGuideStep?: number;
  }
}

const MODAL_CLOSE_GRACE_MS = 100;
let lastModalCloseTimestamp = 0;

/**
 * Reihenfolge von oben (höchster z-index / zuletzt geöffnet) nach unten.
 * An document.body angehängte Dialoge werden hier explizit erkannt, damit Back/Swipe/ESC
 * niemals eine darunterliegende Ebene schließt oder gar nicht reagiert.
 */
const OVERLAY_IDS_TOP_DOWN = [
  'vein-victory-certificate-modal',
  'vein-confirm-modal',
  'vein-machine-upgrade-modal',
  'emergency-rescue-modal',
  'ore-info-backdrop',
  'vein-save-code-modal',
  'action-fab-intro-modal',
  'interactive-tutorial-choice',
  'map-modal',
  'building-modal'
] as const;

const BASE_OVERLAY_IDS = new Set<string>(['map-modal', 'building-modal']);

export function notifyModalClosed(): void {
  lastModalCloseTimestamp = Date.now();
}

/** Gibt true zurück, wenn gerade (z. B. durch einen eigenen ESC-Handler) ein Modal geschlossen wurde. */
export function wasModalJustClosed(thresholdMs = 150): boolean {
  return lastModalCloseTimestamp > 0 && (Date.now() - lastModalCloseTimestamp) <= thresholdMs;
}

function dispatchModalStateChanged(): void {
  if (typeof window === 'undefined' || typeof window.dispatchEvent !== 'function') return;
  try {
    if (typeof Event === 'undefined') return;
    window.dispatchEvent(new Event('vein-modal-state-changed'));
  } catch (_) {}
}

function isElementVisible(el: HTMLElement | null): boolean {
  if (!el) return false;
  if ((el as HTMLElement & { hidden?: boolean }).hidden) return false;
  const display = el.style ? el.style.display : '';
  return display !== 'none';
}

function getVisibleOverlayId(): string | null {
  if (typeof document === 'undefined') return null;
  for (const id of OVERLAY_IDS_TOP_DOWN) {
    const el = document.getElementById(id);
    if (isElementVisible(el)) return id;
  }
  return null;
}

function clickElementById(id: string): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById(id) as HTMLElement | null;
  if (el && typeof el.click === 'function') {
    try {
      el.click();
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}

function removeElementById(id: string): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById(id);
  if (!el) return false;
  if (el.parentNode) {
    el.parentNode.removeChild(el);
    return true;
  }
  return false;
}

/** Rohe Sichtbarkeitsprüfung ohne 100ms-Geisterklick-Schutzfrist. */
export function hasOpenModalOverlay(): boolean {
  if (typeof document === 'undefined') return false;
  const body = document.body;
  if (body && (
    body.classList.contains('modal-open') ||
    body.classList.contains('discovery-modal-open') ||
    body.classList.contains('tutorial-open')
  )) {
    return true;
  }
  if (getVisibleOverlayId()) return true;
  const actionFab = document.getElementById('hud-action-fab');
  if (actionFab && actionFab.classList.contains('open')) return true;
  return false;
}

function unpauseIfNoOverlayRemains(sc?: ModalSceneLike): void {
  if (!sc) return;
  if (hasOpenModalOverlay()) {
    // Falls ein darunterliegendes Modal weiterhin offen ist, bleibt die Szene pausiert.
    if (typeof document !== 'undefined' && document.body) {
      const buildingEl = document.getElementById('building-modal');
      const oreInfoEl = document.getElementById('ore-info-backdrop');
      const rescueEl = document.getElementById('emergency-rescue-modal');
      if ((isElementVisible(buildingEl) || isElementVisible(oreInfoEl) || isElementVisible(rescueEl)) &&
          !document.body.classList.contains('modal-open')) {
        document.body.classList.add('modal-open');
      }
    }
    return;
  }
  sc.isPaused = false;
  sc.inputHandler?.resetInputState?.();
}

function closeTopOverlay(id: string, sc?: ModalSceneLike): void {
  switch (id) {
    case 'vein-confirm-modal': {
      // Über den Abbrechen-Button schließen, damit das Promise sauber mit false aufgelöst wird.
      if (!clickElementById('btn-vein-confirm-cancel')) {
        removeElementById('vein-confirm-modal');
      }
      break;
    }
    case 'vein-victory-certificate-modal': {
      if (!clickElementById('btn-close-cert-x') && !clickElementById('btn-close-cert-ok')) {
        removeElementById('vein-victory-certificate-modal');
      }
      break;
    }
    case 'vein-machine-upgrade-modal': {
      if (!clickElementById('btn-upg-cancel') && !clickElementById('btn-upg-close-x')) {
        removeElementById('vein-machine-upgrade-modal');
      }
      break;
    }
    case 'emergency-rescue-modal': {
      const scPlayer = sc?.player || (typeof window !== 'undefined' ? window.__game?.scene?.getScene?.('MiningScene')?.player : undefined);
      const rescueModal = typeof document !== 'undefined' ? document.getElementById('emergency-rescue-modal') : null;
      if (!scPlayer || !scPlayer.isGameOver) {
        if (sc?.rescueModal?.close) {
          sc.rescueModal.close();
        } else if (sc?.emergencyRescueModal?.close) {
          sc.emergencyRescueModal.close();
        } else {
          if (rescueModal) rescueModal.style.display = 'none';
          if (sc?.rescueModal) sc.rescueModal.isOpen = false;
        }
      }
      break;
    }
    case 'ore-info-backdrop': {
      // Eigene Close-Buttons aufrufen, damit der OreInfo-Escape-Listener sauber entfernt wird.
      if (!clickElementById('btn-ore-info-ok') &&
          !clickElementById('btn-goods-info-ok') &&
          !clickElementById('btn-ore-info-x') &&
          !clickElementById('btn-goods-info-x')) {
        const backdrop = typeof document !== 'undefined' ? document.getElementById('ore-info-backdrop') : null;
        if (backdrop) backdrop.style.display = 'none';
      }
      break;
    }
    case 'vein-save-code-modal': {
      if (!clickElementById('btn-close-save-code-modal')) {
        removeElementById('vein-save-code-modal');
      }
      break;
    }
    case 'action-fab-intro-modal': {
      if (!clickElementById('btn-action-fab-intro-ok')) {
        removeElementById('action-fab-intro-modal');
        if (typeof document !== 'undefined') document.body.classList.remove('discovery-modal-open');
      }
      break;
    }
    case 'interactive-tutorial-choice': {
      removeElementById('interactive-tutorial-choice');
      if (typeof document !== 'undefined') document.body.classList.remove('tutorial-open');
      break;
    }
    default:
      break;
  }
  unpauseIfNoOverlayRemains(sc);
}

export function closeActiveModal(scene?: ModalSceneLike | null): void {
  notifyModalClosed();
  const sc: ModalSceneLike | undefined = scene || (typeof window !== 'undefined' ? window.__game?.scene?.getScene?.('MiningScene') : undefined);

  if (typeof document !== 'undefined') {
    const topId = getVisibleOverlayId();
    if (topId && !BASE_OVERLAY_IDS.has(topId)) {
      closeTopOverlay(topId, sc);
      dispatchModalStateChanged();
      return;
    }
  }

  if (typeof document !== 'undefined') {
    const modalEl = document.getElementById('building-modal');
    if (modalEl) {
      modalEl.classList.remove('discovery-modal-active');
      modalEl.style.display = 'none';
    }
    const closeBtn = document.getElementById('modal-close-btn');
    if (closeBtn) {
      closeBtn.classList.remove('factory-guide-pulse');
    }
    if (typeof window !== 'undefined' && window._factoryGuideStep === 3) {
      try { localStorage.setItem('vein_factory_guide_done', '1'); } catch (_) {}
      window._factoryGuideStep = 0;
    }
    const floatingContainer = document.getElementById('modal-floating-actions');
    if (floatingContainer) {
      floatingContainer.innerHTML = '';
      floatingContainer.style.display = 'none';
    }
    const oreBackdrop = document.getElementById('ore-info-backdrop');
    if (oreBackdrop) {
      oreBackdrop.style.display = 'none';
    }
    const mapModalEl = document.getElementById('map-modal');
    if (mapModalEl) {
      mapModalEl.style.display = 'none';
    }
    const upgradeOverlay = document.getElementById('vein-machine-upgrade-modal');
    if (upgradeOverlay && upgradeOverlay.parentNode) {
      upgradeOverlay.parentNode.removeChild(upgradeOverlay);
    }

    const rescueModal = document.getElementById('emergency-rescue-modal');
    if (rescueModal && rescueModal.style.display !== 'none') {
      const scPlayer = sc?.player || (typeof window !== 'undefined' ? window.__game?.scene?.getScene?.('MiningScene')?.player : undefined);
      if (!scPlayer || !scPlayer.isGameOver) {
        if (sc?.rescueModal?.close) {
          sc.rescueModal.close();
        } else if (sc?.emergencyRescueModal?.close) {
          sc.emergencyRescueModal.close();
        } else {
          rescueModal.style.display = 'none';
          if (sc?.rescueModal) sc.rescueModal.isOpen = false;
        }
      }
    }

    const actionFab = document.getElementById('hud-action-fab');
    if (actionFab && actionFab.classList.contains('open')) {
      actionFab.classList.remove('open');
    }

    document.body.classList.remove('modal-open', 'discovery-modal-open', 'tutorial-open', 'map-modal-open');
  }

  if (sc?.hud?.mapModal?.isOpen) {
    sc.hud.mapModal.stopLoop?.();
    sc.hud.mapModal.isOpen = false;
  }
  sc?.hud?.tabletAppsModal?._clearOverclockSequence?.();
  (soundFx as { stopOverclockCharge?: () => void }).stopOverclockCharge?.();

  if (sc?.baseSystem) {
    sc.baseSystem.isRefineryModalOpen = false;
    sc.baseSystem.isDepotModalOpen = false;
    sc.baseSystem.isMarsFactoryModalOpen = false;
    if (sc.baseSystem.refineryUiInterval) {
      clearInterval(sc.baseSystem.refineryUiInterval);
      sc.baseSystem.refineryUiInterval = null;
    }
    if (sc.baseSystem.marsFactoryUiInterval) {
      clearInterval(sc.baseSystem.marsFactoryUiInterval);
      sc.baseSystem.marsFactoryUiInterval = null;
    }
  }

  try {
    (soundFx as { stopAllLoops?: () => void }).stopAllLoops?.();
  } catch (_) {}

  if (sc) {
    sc.isPaused = false;
    sc.inputHandler?.resetInputState?.();
    if (sc.hud) {
      sc.hud.isPauseMenuOpen = false;
    }
    sc.autoSaveNow?.();
  }

  try {
    soundFx.playClick();
  } catch (_) {}

  dispatchModalStateChanged();
}

export function isModalActive(): boolean {
  if (hasOpenModalOverlay()) {
    return true;
  }
  if (Date.now() - lastModalCloseTimestamp < MODAL_CLOSE_GRACE_MS) {
    return true;
  }
  return false;
}
