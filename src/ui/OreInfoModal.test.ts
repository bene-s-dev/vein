import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn(), stopAllLoops: vi.fn() }
}));
vi.mock('./IconHelper.js', () => ({
  icon: (name: string) => `<i data-icon="${name}"></i>`,
  refreshIcons: vi.fn(),
  oreIcon: vi.fn(() => ''),
  itemDisplayIcon: vi.fn(() => ''),
  getRefinedOreName: vi.fn((k: string) => k)
}));
vi.mock('./MinerBookModal.js', () => ({
  ORE_DESCRIPTIONS: {},
  BOOK_PRODUCTS: [],
  GEOLOGICAL_LAYERS: [
    { name: 'Mutterboden', minDepth: 0, color: '#84cc16', depthRange: '0–40m' },
    { name: 'Schiefer', minDepth: 40, color: '#64748b', depthRange: '40–120m' },
    { name: 'Basalt', minDepth: 120, color: '#f97316', depthRange: '120m+' }
  ],
  MARS_GEOLOGICAL_LAYERS: [
    { name: 'Ares-Staub', minDepth: 0, color: '#ef4444', depthRange: '0–60m' },
    { name: 'Olivin-Mantel', minDepth: 60, color: '#22c55e', depthRange: '60m+' }
  ]
}));
vi.mock('../core/BaseSystem.js', () => ({
  isModalActive: vi.fn(() => false),
  notifyModalClosed: vi.fn(),
  FACTORY_PRODUCTS: {},
  COMPONENT_DATA: {},
  EXPEDITION_ITEMS: [],
  getRefinedOreNetValue: vi.fn(() => 0)
}));
vi.mock('./HUD.js', () => ({
  launchConfetti: vi.fn()
}));

import { getLayerForOre, ORE_USAGE_INFO, SPECIAL_TILE_DATA } from './OreInfoModal.js';

describe('OreInfoModal helpers & metadata', () => {
  it('resolves geological layer for Earth and Mars ores by minDepth', () => {
    expect(getLayerForOre('coal', { minDepth: 5 }).name).toBe('Mutterboden');
    expect(getLayerForOre('iron', { minDepth: 40 }).name).toBe('Schiefer');
    expect(getLayerForOre('diamond', { minDepth: 180 }).name).toBe('Basalt');
    expect(getLayerForOre('basalt', { minDepth: 10, isMars: true }).name).toBe('Ares-Staub');
    expect(getLayerForOre('olivin', { minDepth: 90, isMars: true }).name).toBe('Olivin-Mantel');
  });

  it('provides usage info and special tile metadata', () => {
    expect(ORE_USAGE_INFO.coal).toBeTruthy();
    expect(ORE_USAGE_INFO.dark_matter).toBeTruthy();
    expect(SPECIAL_TILE_DATA.tile_boulder.stats.length).toBeGreaterThan(0);
    expect(SPECIAL_TILE_DATA.tile_mars_water_sample.badge).toBe('UR-WASSERFUND');
  });
});
