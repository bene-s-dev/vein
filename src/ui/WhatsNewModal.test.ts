import { describe, it, expect, vi, beforeEach } from 'vitest';

const slotsState = vi.hoisted(() => ({ slots: [] as Array<{ exists: boolean }> }));

vi.mock('../core/SaveSystem.js', () => ({
  SaveSystem: {
    getSlotInfo: (slot: number) => slotsState.slots[slot - 1] ?? { exists: false }
  }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn()
}));
vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn() }
}));

import {
  WHATS_NEW_STORAGE_KEY,
  shouldShowWhatsNew,
  markWhatsNewSeen
} from './WhatsNewModal.js';

function makeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k); },
    setItem: (k: string, v: string) => { map.set(k, String(v)); }
  };
}

describe('WhatsNewModal', () => {
  beforeEach(() => {
    slotsState.slots = [];
  });

  it('skips popup on fresh install without existing saves and marks version seen', () => {
    const storage = makeStorage();
    expect(shouldShowWhatsNew('1.0.15', storage)).toBeNull();
    expect(storage.getItem(WHATS_NEW_STORAGE_KEY)).toBe('1.0.15');
  });

  it('shows popup when updating with an existing save slot', () => {
    const storage = makeStorage();
    slotsState.slots = [{ exists: true }];
    const entry = shouldShowWhatsNew('1.0.15', storage);
    expect(entry).not.toBeNull();
    expect(entry?.version).toBe('1.0.15');
    expect(entry?.items.length).toBeGreaterThanOrEqual(2);

    markWhatsNewSeen('1.0.15', storage);
    expect(shouldShowWhatsNew('1.0.15', storage)).toBeNull();
  });

  it('shows popup when upgrading from an older seen version', () => {
    const storage = makeStorage();
    storage.setItem(WHATS_NEW_STORAGE_KEY, '1.0.14');
    const entry = shouldShowWhatsNew('1.0.15', storage);
    expect(entry?.version).toBe('1.0.15');
  });

  it('returns null for versions without a changelog entry', () => {
    const storage = makeStorage();
    storage.setItem(WHATS_NEW_STORAGE_KEY, '1.0.14');
    expect(shouldShowWhatsNew('1.0.99', storage)).toBeNull();
  });
});
