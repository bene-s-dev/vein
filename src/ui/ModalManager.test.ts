import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), stopAllLoops: vi.fn(), stopOverclockCharge: vi.fn() }
}));

import { closeActiveModal, isModalActive, notifyModalClosed } from './ModalManager.js';

describe('ModalManager', () => {
  it('resettet Scene-Flags & Timer beim Schließen sauber', () => {
    const stopLoop = vi.fn();
    const autoSaveNow = vi.fn();
    const timer = setInterval(() => {}, 10000);
    const scene = {
      isPaused: true,
      hud: {
        isPauseMenuOpen: true,
        mapModal: { isOpen: true, stopLoop }
      },
      baseSystem: {
        isRefineryModalOpen: true,
        isDepotModalOpen: true,
        isMarsFactoryModalOpen: true,
        refineryUiInterval: timer,
        marsFactoryUiInterval: null
      },
      autoSaveNow
    };

    closeActiveModal(scene);

    expect(scene.isPaused).toBe(false);
    expect(scene.hud.isPauseMenuOpen).toBe(false);
    expect(scene.hud.mapModal.isOpen).toBe(false);
    expect(stopLoop).toHaveBeenCalledOnce();
    expect(scene.baseSystem.isRefineryModalOpen).toBe(false);
    expect(scene.baseSystem.refineryUiInterval).toBeNull();
    expect(autoSaveNow).toHaveBeenCalledOnce();
  });

  it('hält nach notifyModalClosed eine kurze 100ms-Schutzfrist in isModalActive', () => {
    notifyModalClosed();
    expect(isModalActive()).toBe(true);
  });
});
