import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Input: {
      Keyboard: {
        KeyCodes: {
          W: 87, A: 65, S: 83, D: 68, ESC: 27, P: 80, B: 66, T: 84,
          ONE: 49, TWO: 50, THREE: 51, F: 70, R: 82, E: 69, Z: 90,
          SPACE: 32, L: 76, M: 77, Q: 81
        }
      }
    }
  }
}));

vi.mock('./BaseSystem.js', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    isModalActive: vi.fn(() => false),
    closeActiveModal: vi.fn(),
    notifyModalClosed: vi.fn()
  };
});

vi.mock('../ui/ModalManager.js', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    wasModalJustClosed: vi.fn(() => false)
  };
});

import { InputHandler } from './InputHandler.js';
import { isModalActive, closeActiveModal } from './BaseSystem.js';
import { wasModalJustClosed } from '../ui/ModalManager.js';

function createMockKey() {
  const handlers = new Map<string, Array<() => void>>();
  return {
    isDown: false,
    on: vi.fn((event: string, cb: () => void) => {
      const list = handlers.get(event) || [];
      list.push(cb);
      handlers.set(event, list);
    }),
    emit: (event: string) => {
      for (const cb of handlers.get(event) || []) cb();
    }
  };
}

function createMockScene(playerOverrides: Record<string, any> = {}, hudOverrides: Record<string, any> = {}) {
  const keys = new Map<number, any>();
  const cursors = {
    left: createMockKey(),
    right: createMockKey(),
    up: createMockKey(),
    down: createMockKey()
  };
  return {
    player: {
      fuel: 50,
      gx: 15,
      gy: 10,
      state: 'idle',
      stopFlying: vi.fn(),
      ...playerOverrides
    },
    hud: hudOverrides,
    input: {
      on: vi.fn(),
      keyboard: {
        createCursorKeys: () => cursors,
        addKey: (code: number) => {
          const k = createMockKey();
          keys.set(code, k);
          return k;
        },
        removeCapture: vi.fn()
      }
    },
    _cursors: cursors,
    _keys: keys
  };
}

describe('InputHandler', () => {
  beforeEach(() => {
    vi.mocked(isModalActive).mockReturnValue(false);
    vi.mocked(closeActiveModal).mockClear();
    vi.mocked(wasModalJustClosed).mockReturnValue(false);
  });

  it('prioritizes mobile fly button over locked, touch, and keyboard inputs', () => {
    const scene = createMockScene();
    const ih = new InputHandler(scene);
    ih.flyButtonPressed = true;
    ih.touchDirection = 'DOWN';
    expect(ih.getDirection()).toBe('UP');
  });

  it('cancels locked direction when fuel hits 0, surface is reached, or waypoint is reached', () => {
    const scene = createMockScene({ fuel: 0 });
    const ih = new InputHandler(scene);
    ih.lockedDirection = 'DOWN';
    expect(ih.getDirection()).toBeNull();
    expect(ih.lockedDirection).toBeNull();

    scene.player.fuel = 40;
    scene.player.gy = -1;
    ih.lockedDirection = 'UP';
    expect(ih.getDirection()).toBeNull();

    scene.player.gy = 25;
    scene.hud = { activeWaypoint: { gx: 15, gy: 25 } };
    ih.lockedDirection = 'DOWN';
    expect(ih.getDirection()).toBeNull();
  });

  it('reads keyboard cursor keys when no touch/lock is active', () => {
    const scene = createMockScene();
    const ih = new InputHandler(scene);
    scene._cursors.right.isDown = true;
    expect(ih.getDirection()).toBe('RIGHT');
  });

  it('clears stuck activePointerId, touch, lock, and fly state via resetInputState()', () => {
    const scene = createMockScene();
    const ih = new InputHandler(scene);
    ih.activePointerId = 42;
    ih.touchDirection = 'DOWN';
    ih.lockedDirection = 'DOWN';
    ih.flyButtonPressed = true;

    ih.resetInputState();
    expect(ih.activePointerId).toBeNull();
    expect(ih.touchDirection).toBeNull();
    expect(ih.lockedDirection).toBeNull();
    expect(ih.flyButtonPressed).toBe(false);
    expect(ih.getDirection()).toBeNull();
  });

  it('cleans up window listeners and input state via destroy() without throwing', () => {
    const addEventListener = vi.fn();
    const removeEventListener = vi.fn();
    vi.stubGlobal('window', { addEventListener, removeEventListener });

    try {
      const scene = createMockScene();
      const ih = new InputHandler(scene);
      ih.activePointerId = 7;
      ih.touchDirection = 'LEFT';
      ih.lockedDirection = 'DOWN';
      ih.flyButtonPressed = true;

      expect(addEventListener).toHaveBeenCalledTimes(5);
      expect(() => ih.destroy()).not.toThrow();
      expect(removeEventListener).toHaveBeenCalledTimes(5);
      expect(ih.activePointerId).toBeNull();
      expect(ih.touchDirection).toBeNull();
      expect(ih.lockedDirection).toBeNull();
      expect(ih.flyButtonPressed).toBe(false);

      // Idempotent second call
      expect(() => ih.destroy()).not.toThrow();
      expect(removeEventListener).toHaveBeenCalledTimes(5);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('entfernt Fly-Button-, Scene-Input- und Window-Listener bei destroy()', () => {
    const flyAdd = vi.fn();
    const flyRemove = vi.fn();
    const flyBtn = { addEventListener: flyAdd, removeEventListener: flyRemove, classList: { add: vi.fn(), remove: vi.fn() } };
    const windowAdd = vi.fn();
    const windowRemove = vi.fn();
    vi.stubGlobal('window', { addEventListener: windowAdd, removeEventListener: windowRemove });
    vi.stubGlobal('document', {
      getElementById: (id: string) => (id === 'btn-mobile-fly' ? flyBtn : null),
      activeElement: null
    });
    try {
      const scene = createMockScene();
      const off = vi.fn();
      (scene.input as any).off = off;
      const ih = new InputHandler(scene);
      expect(flyAdd).toHaveBeenCalledTimes(6);
      expect(windowAdd).toHaveBeenCalledTimes(5);
      expect(scene.input.on).toHaveBeenCalledTimes(5);

      ih.destroy();
      expect(flyRemove).toHaveBeenCalledTimes(6);
      expect(windowRemove).toHaveBeenCalledTimes(5);
      expect(off).toHaveBeenCalledTimes(5);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('bricht eine aktive Tempomat-Sperre bei Live-Tastatureingabe sofort ab', () => {
    const scene = createMockScene();
    const ih = new InputHandler(scene);
    ih.lockedDirection = 'DOWN';
    ih.isAutoDescending = true;

    scene._cursors.right.isDown = true;
    expect(ih.getDirection()).toBe('RIGHT');
    expect(ih.lockedDirection).toBeNull();
    expect(ih.isAutoDescending).toBe(false);

    ih.lockedDirection = 'LEFT';
    scene._cursors.right.isDown = false;
    ih.wasd.W.isDown = true;
    expect(ih.getDirection()).toBe('UP');
    expect(ih.lockedDirection).toBeNull();
  });

  it('schließt bei ESC/P ein Nicht-Gebäude-Modal, statt das Pausenmenü zu öffnen', () => {
    const openPauseMenu = vi.fn();
    const scene = createMockScene({}, { openPauseMenu });
    new InputHandler(scene);
    vi.mocked(isModalActive).mockReturnValue(true);

    // Rescue-Modal, Ore-Info, Confirm etc. gelten über isModalActive als offenes Modal.
    scene._keys.get(27).emit('down');
    expect(closeActiveModal).toHaveBeenCalledTimes(1);
    expect(closeActiveModal).toHaveBeenLastCalledWith(scene);
    expect(openPauseMenu).not.toHaveBeenCalled();

    scene._keys.get(80).emit('down');
    expect(closeActiveModal).toHaveBeenCalledTimes(2);
    expect(openPauseMenu).not.toHaveBeenCalled();
  });

  it('öffnet das Pausenmenü bei ESC/P nur, wenn kein Modal oder Overlay aktiv ist', () => {
    const openPauseMenu = vi.fn();
    const scene = createMockScene({}, { openPauseMenu });
    new InputHandler(scene);
    vi.mocked(isModalActive).mockReturnValue(false);

    scene._keys.get(27).emit('down');
    expect(closeActiveModal).not.toHaveBeenCalled();
    expect(openPauseMenu).toHaveBeenCalledTimes(1);

    openPauseMenu.mockClear();
    scene._keys.get(80).emit('down');
    expect(openPauseMenu).toHaveBeenCalledTimes(1);
  });

  it('ignoriert dasselbe Tastenereignis, wenn ein Modal sich über seinen eigenen ESC-Listener selbst geschlossen hat', () => {
    const openPauseMenu = vi.fn();
    const scene = createMockScene({}, { openPauseMenu });
    new InputHandler(scene);
    vi.mocked(isModalActive).mockReturnValue(true);
    vi.mocked(wasModalJustClosed).mockReturnValue(true);

    scene._keys.get(27).emit('down');
    expect(closeActiveModal).not.toHaveBeenCalled();
    expect(openPauseMenu).not.toHaveBeenCalled();
  });
});
