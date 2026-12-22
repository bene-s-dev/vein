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
  tutorialModal?: { close?: () => void };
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

let lastModalCloseTimestamp = 0;

export function notifyModalClosed(): void {
  lastModalCloseTimestamp = Date.now();
}

export function closeActiveModal(scene?: ModalSceneLike | null): void {
  notifyModalClosed();
  const sc: ModalSceneLike | undefined = scene || (typeof window !== 'undefined' ? window.__game?.scene?.getScene?.('MiningScene') : undefined);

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

    const tutorialCont = document.getElementById('tutorial-container');
    if (tutorialCont && sc?.tutorialModal?.close) {
      sc.tutorialModal.close();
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
}

export function isModalActive(): boolean {
  if (typeof document !== 'undefined') {
    if (document.body && (
      document.body.classList.contains('modal-open') ||
      document.body.classList.contains('discovery-modal-open') ||
      document.body.classList.contains('tutorial-open')
    )) {
      return true;
    }
    const ids = ['map-modal', 'building-modal', 'ore-info-backdrop', 'emergency-rescue-modal'];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el && el.style && (el.style.display === 'flex' || (el.style.display !== 'none' && el.style.display !== ''))) {
        return true;
      }
    }
    const tutorialCont = document.getElementById('tutorial-container');
    if (tutorialCont && tutorialCont.parentNode) {
      return true;
    }
    const actionFab = document.getElementById('hud-action-fab');
    if (actionFab && actionFab.classList.contains('open')) {
      return true;
    }
  }
  if (Date.now() - lastModalCloseTimestamp < 100) {
    return true;
  }
  return false;
}
