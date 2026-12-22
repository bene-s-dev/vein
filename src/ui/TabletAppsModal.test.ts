import { describe, it, expect, vi } from 'vitest';

vi.mock('../core/SoundEffects.js', () => ({ soundFx: {} }));
vi.mock('../core/GridSystem.js', async () => {
  const ore = await import('../config/oreConfig.js');
  return { ORE_DATA: ore.ORE_DATA };
});
vi.mock('./IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  oreIcon: () => '',
  itemDisplayIcon: () => '',
  getRefinedOreName: (k: string) => `${k}-Barren`
}));
vi.mock('./FeatureHints.js', () => ({
  showOnceFeatureHint: vi.fn(),
  renderHelpToggleButton: () => '',
  renderHelpDrawer: () => '',
  attachHelpToggles: vi.fn()
}));
vi.mock('../core/BaseSystem.js', async () => {
  const cfg = await import('../config/baseConfig.js');
  return {
    closeActiveModal: vi.fn(),
    FACTORY_PRODUCTS: cfg.FACTORY_PRODUCTS,
    PURCHASABLE_BUILDING_TIERS: cfg.PURCHASABLE_BUILDING_TIERS,
    MARS_REFINED_ORES: cfg.MARS_REFINED_ORES,
    MARS_FACTORY_PRODUCTS: cfg.MARS_FACTORY_PRODUCTS
  };
});
vi.mock('./MenuShell.js', () => ({
  renderPdaBar: () => '',
  bindPdaBar: vi.fn(),
  wrapTabletShell: (_s: any, _b: any, content: string) => content,
  armModalGhostClickGuard: vi.fn()
}));
vi.mock('../core/TrappedCheck.js', () => ({
  canTriggerEmergencySos: () => ({ allowed: true }),
  createGridTileLookup: () => () => null
}));

import { TabletAppsModal } from './TabletAppsModal.js';
import { MARS_REFINED_ORES } from '../config/baseConfig.js';

const xss = '<img src=x onerror=alert(1)>';

describe('TabletAppsModal – Fabrik-Telemetrie', () => {
  it('löst Namen der Erd-Raffinerie-Warteschlange aus dem Katalog auf und escaped unbekannte Auftragsnamen', () => {
    const baseSystem = {
      getVeinLinkSignal: () => ({ connected: true, bars: 4, minDist: 0, range: 65 }),
      refinery: {
        queue: [
          { isProduct: false, ore: 'iron', name: xss, durationMs: 10000, remainingMs: 5000 },
          { isProduct: false, ore: xss, name: xss, durationMs: 10000, remainingMs: 5000 }
        ],
        finished: [],
        fuelCoal: 1
      }
    };
    const modal = new TabletAppsModal({ currentPlanet: 'earth' }, { gy: 0 }, baseSystem);
    const html = modal.renderFactoryRemoteApp();
    expect(html).not.toContain(xss);
    expect(html).toContain('iron-Barren');
    expect(html).toContain('Barren');
  });

  it('löst Namen der Mars-Fabrik-Warteschlange aus dem Katalog statt aus persistiertem job.name auf', () => {
    const baseSystem = {
      getVeinLinkSignal: () => ({ connected: true, bars: 4, minDist: 0, range: 65 }),
      marsFactory: {
        queue: [
          { productId: 'bar_mars_basalt', productKey: 'bar_mars_basalt', name: xss, durationMs: 10000, remainingMs: 5000 }
        ],
        finished: [],
        output: {},
        fuelCoal: 0
      }
    };
    const modal = new TabletAppsModal({ currentPlanet: 'mars' }, { gy: 0 }, baseSystem);
    const html = modal.renderFactoryRemoteApp();
    expect(html).not.toContain(xss);
    expect(html).toContain(MARS_REFINED_ORES.bar_mars_basalt.name);
  });
});
