import { describe, it, expect, vi } from 'vitest';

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

import { InputHandler } from './InputHandler.js';

function createMockKey() {
  return { isDown: false, on: vi.fn() };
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
    _cursors: cursors
  };
}

describe('InputHandler', () => {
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
});
