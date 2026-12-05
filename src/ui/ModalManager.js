/**
 * ModalManager.js
 * Zentrales Öffnen/Schließen und Zustandsprüfung aller VEIN-Modals.
 */

import { soundFx } from '../core/SoundEffects.js';

let lastModalCloseTimestamp = 0;

export function notifyModalClosed() {
  lastModalCloseTimestamp = Date.now();
}

export function closeActiveModal(scene) {
  notifyModalClosed();
  const sc = scene || (window.__game && window.__game.scene && window.__game.scene.getScene('MiningScene'));

  const modalEl = document.getElementById('building-modal');
  if (modalEl) {
    modalEl.classList.remove('discovery-modal-active');
    modalEl.style.display = 'none';
  }
  const closeBtn = document.getElementById('modal-close-btn');
  if (closeBtn) {
    closeBtn.classList.remove('factory-guide-pulse');
  }
  if (window._factoryGuideStep === 3) {
    try { localStorage.setItem('vein_factory_guide_done', '1'); } catch (_) { }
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
  // Emergency Rescue Modal schließen (sofern nicht Game Over)
  const rescueModal = document.getElementById('emergency-rescue-modal');
  if (rescueModal && rescueModal.style.display !== 'none') {
    const scPlayer = (sc && sc.player) || (window.__game?.scene?.getScene('MiningScene')?.player);
    if (!scPlayer || !scPlayer.isGameOver) {
      if (sc && sc.rescueModal && sc.rescueModal.close) {
        sc.rescueModal.close();
      } else if (sc && sc.emergencyRescueModal && sc.emergencyRescueModal.close) {
        sc.emergencyRescueModal.close();
      } else {
        rescueModal.style.display = 'none';
        if (sc && sc.rescueModal) sc.rescueModal.isOpen = false;
      }
    }
  }

  // Speed Dial FAB schließen falls geöffnet
  const actionFab = document.getElementById('hud-action-fab');
  if (actionFab && actionFab.classList.contains('open')) {
    actionFab.classList.remove('open');
  }

  // Karten-Loop, Overclock-Sequenz & Fabrik-Timer sicher stoppen (kein Leak / kein Screen-Hijack)
  if (sc && sc.hud && sc.hud.mapModal && sc.hud.mapModal.isOpen) {
    sc.hud.mapModal.stopLoop?.();
    sc.hud.mapModal.isOpen = false;
  }
  if (sc && sc.hud && sc.hud.tabletAppsModal) {
    sc.hud.tabletAppsModal._clearOverclockSequence?.();
  }
  soundFx.stopOverclockCharge?.();
  if (sc && sc.baseSystem) {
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
  // Tutorial schliessen falls aktiv
  const tutorialCont = document.getElementById('tutorial-container');
  if (tutorialCont && sc && sc.tutorialModal && sc.tutorialModal.close) {
    sc.tutorialModal.close();
  }

  document.body.classList.remove('modal-open');
  document.body.classList.remove('discovery-modal-open');
  document.body.classList.remove('tutorial-open');
  document.body.classList.remove('map-modal-open');

  try {
    soundFx.stopAllLoops?.();
  } catch (_) { }

  if (sc) {
    sc.isPaused = false;
    if (sc.hud) {
      sc.hud.isPauseMenuOpen = false;
    }
    if (sc.baseSystem) {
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
    if (sc.autoSaveNow) {
      sc.autoSaveNow();
    }
  }

  try {
    soundFx.playClick();
  } catch (e) { }
}

export function isModalActive() {
  if (typeof document !== 'undefined') {
    if (document.body && (
      document.body.classList.contains('modal-open') ||
      document.body.classList.contains('discovery-modal-open') ||
      document.body.classList.contains('tutorial-open')
    )) {
      return true;
    }
    const mapModal = document.getElementById('map-modal');
    if (mapModal && mapModal.style && (mapModal.style.display === 'flex' || (mapModal.style.display !== 'none' && mapModal.style.display !== ''))) {
      return true;
    }
    const modal = document.getElementById('building-modal');
    if (modal && modal.style && (modal.style.display === 'flex' || (modal.style.display !== 'none' && modal.style.display !== ''))) {
      return true;
    }
    const oreInfoBackdrop = document.getElementById('ore-info-backdrop');
    if (oreInfoBackdrop && oreInfoBackdrop.style && (oreInfoBackdrop.style.display === 'flex' || (oreInfoBackdrop.style.display !== 'none' && oreInfoBackdrop.style.display !== ''))) {
      return true;
    }
    const rescueModal = document.getElementById('emergency-rescue-modal');
    if (rescueModal && rescueModal.style && (rescueModal.style.display === 'flex' || (rescueModal.style.display !== 'none' && rescueModal.style.display !== ''))) {
      return true;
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
