import { describe, it, expect, beforeEach } from 'vitest';
import { TutorialModal, TUTORIAL_STORAGE_KEY } from './TutorialModal.js';

describe('TutorialModal', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); }
    };
  });

  it('tracks completion flag in localStorage via shouldShow and markCompleted', () => {
    expect(TutorialModal.shouldShow()).toBe(true);
    TutorialModal.markCompleted();
    expect(localStorage.getItem(TUTORIAL_STORAGE_KEY)).toBe('true');
    expect(TutorialModal.shouldShow()).toBe(false);
  });

  it('defines all expected world and DOM tour steps with unique IDs', () => {
    const modal = new TutorialModal({});
    const ids = modal.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('hangar');
    expect(ids).toContain('factory');
    expect(ids).toContain('gauges');
    expect(ids).toContain('pause_menu');
  });
});
