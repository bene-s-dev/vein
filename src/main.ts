import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { MiningScene } from './scenes/MiningScene.js';
import { refreshIcons } from './ui/IconHelper.js';
import { closeActiveModal, isModalActive } from './core/BaseSystem.js';

/**
 * Scaling & Responsive Konfiguration:
 * Phaser.Scale.RESIZE passt das Spielfeld dynamisch an jede Displaygröße an (Mobile & Desktop),
 * ohne künstliche Verzerrungen, Streckungen oder schwarze Balken.
 */
const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  pixelArt: true,
  roundPixels: false,
  antialias: false,
  powerPreference: 'high-performance',
  backgroundColor: '#07090e',
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.NO_CENTER,
    width: '100%',
    height: '100%'
  },
  input: {
    activePointers: 3,
    windowEvents: false,
    touch: {
      capture: true
    }
  },
  fps: {
    min: 10,
    target: 60,
    smoothStep: true
  },
  scene: [BootScene, MenuScene, MiningScene]
};

function initMobileSwipeBackHandler(): void {
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let swipeAllowed = false;

  window.addEventListener('touchstart', (e: TouchEvent) => {
    swipeAllowed = false;
    if (!isModalActive()) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName?.toUpperCase?.() || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      swipeAllowed = touchStartX <= 36;
    }
  }, { passive: true, capture: true });

  window.addEventListener('touchend', (e: TouchEvent) => {
    if (!swipeAllowed || !isModalActive()) return;
    swipeAllowed = false;
    if (e.changedTouches && e.changedTouches.length === 1) {
      const touchEndX = e.changedTouches[0].clientX;
      const touchEndY = e.changedTouches[0].clientY;
      const deltaX = touchEndX - touchStartX;
      const deltaY = touchEndY - touchStartY;
      const duration = Date.now() - touchStartTime;

      if (deltaX > 60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3 && duration < 650) {
        closeActiveModal();
      }
    }
  }, { passive: true, capture: true });

  const modalBodyObserver = new MutationObserver(() => {
    if (isModalActive() && !window.history.state?.veinModal) {
      try {
        window.history.pushState({ veinModal: true }, '');
      } catch (_) {}
    }
  });
  modalBodyObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.addEventListener('popstate', () => {
    if (isModalActive()) {
      closeActiveModal();
    }
  });
}

function shieldUiElements(): void {
  const events = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend'];

  events.forEach((eventType) => {
    document.addEventListener(eventType, (e) => {
      const canvas = (window as any).__game?.canvas;
      if (!e.target) return;
      if (canvas && e.target !== canvas) {
        e.stopPropagation();
      }
    }, { capture: false, passive: false });
  });

  const selectors = [
    '#building-modal',
    '#hud-overlay',
    '#orientation-tip',
    '#mission-tracker',
    '#hud-action-fab',
    '#hud-action-dial',
    '#toast-container',
    '#ore-info-backdrop',
    '#emergency-rescue-modal',
    '.emergency-rescue-backdrop',
    '.emergency-rescue-window',
    '.modal-backdrop',
    '.modal-window',
    '.modal-content',
    '.hud-card',
    '.fab-item-row',
    '.btn-fab-item',
    '.btn-fab-main',
    '.fab-label',
    '.ore-info-window',
    'button',
    'input',
    'select',
    'textarea'
  ];

  selectors.forEach((sel) => {
    document.querySelectorAll(sel).forEach((el) => {
      events.forEach((eventType) => {
        el.addEventListener(eventType, (e) => {
          e.stopPropagation();
        }, { passive: false });
      });
    });
  });
}

function initModalObserver(): void {
  const modal = document.getElementById('building-modal');
  const titleEl = document.getElementById('modal-title');
  const centerTitleEl = document.getElementById('hud-center-menu-title');

  function syncMenuTitle() {
    if (!titleEl || !centerTitleEl) return;
    if (centerTitleEl.innerHTML !== titleEl.innerHTML) {
      centerTitleEl.innerHTML = titleEl.innerHTML;
    }
  }

  if (modal) {
    const obs = new MutationObserver(() => {
      const isOpen = modal.style.display === 'flex' || (modal.style.display !== 'none' && modal.style.display !== '');
      document.body.classList.toggle('modal-open', isOpen);
      if (isOpen) {
        syncMenuTitle();
      }
    });
    obs.observe(modal, { attributes: true, attributeFilter: ['style'] });
  }

  if (titleEl) {
    let isSyncing = false;
    const titleObs = new MutationObserver(() => {
      if (isSyncing) return;
      isSyncing = true;
      syncMenuTitle();
      isSyncing = false;
    });
    titleObs.observe(titleEl, { childList: true, subtree: true, characterData: true });
  }
  const closeBtn = document.getElementById('modal-close-btn');
  if (closeBtn) {
    ['pointerdown', 'click'].forEach((evt) => {
      closeBtn.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        closeActiveModal();
      });
    });
  }
}

export async function enableFullscreenLandscape(): Promise<void> {
  if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(pointer: coarse)').matches) {
    return;
  }
  try {
    const doc = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    const anyDoc = document as Document & { webkitFullscreenElement?: Element };
    if (!document.fullscreenElement && !anyDoc.webkitFullscreenElement) {
      if (doc.requestFullscreen) {
        await doc.requestFullscreen({ navigationUI: 'hide' });
      } else if (doc.webkitRequestFullscreen) {
        await doc.webkitRequestFullscreen();
      }
    }
  } catch (_) {}

  try {
    const orientation = window.screen?.orientation as ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
    if (orientation && orientation.lock) {
      await orientation.lock('landscape');
    }
  } catch (_) {}
}

async function initGame(): Promise<void> {
  enableFullscreenLandscape();

  const triggerOnGesture = () => {
    enableFullscreenLandscape();
  };
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, triggerOnGesture, { once: true, passive: true });
  });

  const btnForceLandscape = document.getElementById('btn-force-landscape');
  if (btnForceLandscape) {
    btnForceLandscape.addEventListener('click', () => {
      enableFullscreenLandscape();
      const tip = document.getElementById('orientation-tip');
      if (tip) tip.style.display = 'none';
    });
  }

  (window as any).__veinSetBootProgress?.(55, 'STARTE ENGINE...');
  refreshIcons();
  shieldUiElements();
  initModalObserver();
  initMobileSwipeBackHandler();

  const isNativeApp = Boolean((window as any).Capacitor?.isNativePlatform?.());
  if (!isNativeApp && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  (window as any).__game = new Phaser.Game(config);

  const syncMobileViewport = () => {
    try {
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
      const w = window.visualViewport?.width || window.innerWidth;
      const h = window.visualViewport?.height || window.innerHeight;
      if (w > 0 && h > 0 && (window as any).__game?.scale) {
        (window as any).__game.scale.resize(Math.round(w), Math.round(h));
      }
    } catch (_) {}
  };
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncMobileViewport);
    window.visualViewport.addEventListener('scroll', syncMobileViewport);
  }
  window.addEventListener('orientationchange', () => setTimeout(syncMobileViewport, 120));
  document.addEventListener('fullscreenchange', () => setTimeout(syncMobileViewport, 80));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => { initGame(); });
} else {
  initGame();
}
