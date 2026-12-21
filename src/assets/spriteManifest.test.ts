import { describe, it, expect } from 'vitest';
import { ATLAS_KEYS } from './spriteManifest.js';

describe('spriteManifest', () => {
  it('exports a non-empty list of atlas keys', () => {
    expect(Array.isArray(ATLAS_KEYS)).toBe(true);
    expect(ATLAS_KEYS.length).toBeGreaterThan(0);
    expect(ATLAS_KEYS).toHaveLength(7);
  });

  it('uses valid non-empty atlas_<name> string keys', () => {
    for (const key of ATLAS_KEYS) {
      expect(typeof key).toBe('string');
      expect(key).toMatch(/^atlas_[a-z0-9_]+$/);
    }
  });

  it('contains only unique atlas keys', () => {
    const uniqueKeys = new Set(ATLAS_KEYS);
    expect(uniqueKeys.size).toBe(ATLAS_KEYS.length);
  });

  it('includes all expected core VEIN atlases', () => {
    expect(ATLAS_KEYS).toEqual([
      'atlas_tiles',
      'atlas_ores_cracks',
      'atlas_items',
      'atlas_rescue',
      'atlas_player',
      'atlas_buildings',
      'atlas_misc'
    ]);
  });
});
