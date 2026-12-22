import { describe, it, expect, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('../../core/SoundEffects.js', () => ({
  soundFx: {
    playClick: vi.fn(),
    playPurchase: vi.fn(),
    playCashCascade: vi.fn()
  }
}));
vi.mock('../../core/Haptics.js', () => ({
  haptics: { vibrate: vi.fn() }
}));
vi.mock('../IconHelper.js', () => ({
  icon: () => '',
  refreshIcons: vi.fn(),
  COMPONENT_ICONS: {},
  oreIcon: () => '',
  ORE_COLORS: {},
  REFINED_ORE_DATA: {},
  getRefinedOreName: (k: string) => k,
  refinedItemIcon: () => '',
  itemDisplayIcon: () => '',
  drillerVehicleIcon: () => ''
}));
vi.mock('../OreInfoModal.js', () => ({ showOreInfoModal: vi.fn() }));
vi.mock('../MissionsProgressModal.js', () => ({ INSURANCE_PLANS: [] }));
vi.mock('../MenuShell.js', () => ({
  renderBaseTerminalBar: () => '',
  bindBaseTerminalBar: vi.fn(),
  wrapWithSideRail: (_a: string, b: string) => b,
  showInGameConfirm: vi.fn()
}));

import { applyMarketModalMixin, getOreSellPrice } from './MarketModal.js';
import { ORE_DATA } from '../../core/GridSystem.js';
import { FACTORY_PRODUCTS, getRefinedOreNetValue } from '../../config/baseConfig.js';

function createMarketHost(overrides: Record<string, any> = {}) {
  class Host {
    scene = { hud: { update: vi.fn() }, events: { emit: vi.fn() } };
    player: any = {
      cash: 0,
      cargo: ['coal', 'coal', 'iron'],
      factoryProducts: { bar_iron: 2, iron_tube: 1 },
      waterSamples: 1,
      stats: { totalCashEarned: 0, waterSamplesSold: 0 }
    };
    depot: any = {
      ores: { coal: 3, copper: 2 },
      products: { bar_iron: 3, iron_tube: 2 }
    };
    earthDepotWaterSamples = 2;
    constructor() {
      Object.assign(this, overrides);
    }
  }
  applyMarketModalMixin(Host);
  return new Host() as any;
}

describe('MarketModal – Verkaufslogik (Erze, Produkte, Wasserproben)', () => {
  it('verkauft Erze zuerst aus dem Frachtraum und den Rest aus dem Depot', () => {
    const host = createMarketHost();
    const earned = host.sellMarketOreFromPlayerOrDepot('coal', 4);

    expect(earned).toBe(4 * ORE_DATA.coal.value);
    expect(host.player.cargo).toEqual(['iron']);
    expect(host.depot.ores.coal).toBe(1);
    expect(host.player.cash).toBe(earned);
    expect(host.player.stats.totalCashEarned).toBe(earned);
  });

  it('begrenzt den Erzverkauf auf die tatsächlich vorhandene Gesamtmenge', () => {
    const host = createMarketHost();
    const earned = host.sellMarketOreFromPlayerOrDepot('iron', 99);

    expect(earned).toBe(1 * ORE_DATA.iron.value);
    expect(host.player.cargo).toEqual(['coal', 'coal']);
  });

  it('verkauft mit sellAllMarketOres alle Erze aus Frachtraum und Depot', () => {
    const host = createMarketHost();
    const expected =
      2 * ORE_DATA.coal.value +
      1 * ORE_DATA.iron.value +
      3 * ORE_DATA.coal.value +
      2 * ORE_DATA.copper.value;

    const res = host.sellAllMarketOres();

    expect(res).toEqual({ totalEarned: expected, totalCount: 8 });
    expect(host.player.cargo).toEqual([]);
    expect(host.depot.ores).toEqual({});
    expect(host.player.cash).toBe(expected);
  });

  it('verkauft Barren und Fabrikprodukte zuerst aus Spieler-Inventar, dann aus Depot', () => {
    const host = createMarketHost();
    const barEarned = host.sellMarketProductFromPlayerOrDepot('bar_iron', 4);
    expect(barEarned).toBe(4 * getRefinedOreNetValue('iron'));
    expect(host.player.factoryProducts.bar_iron).toBe(0);
    expect(host.depot.products.bar_iron).toBe(1);

    const tubeEarned = host.sellMarketProductFromPlayerOrDepot('iron_tube', 2);
    expect(tubeEarned).toBe(2 * FACTORY_PRODUCTS.iron_tube.value);
    expect(host.player.factoryProducts.iron_tube).toBe(0);
    expect(host.depot.products.iron_tube).toBe(1);
  });

  it('verkauft Mars-Wasserproben für €85.000/Stk zuerst vom Spieler, dann aus Erd-Depot', () => {
    const host = createMarketHost();
    const earned = host.sellMarsWaterSamples(2);

    expect(earned).toBe(170000);
    expect(host.player.waterSamples).toBe(0);
    expect(host.earthDepotWaterSamples).toBe(1);
    expect(host.player.stats.waterSamplesSold).toBe(2);
    expect(host.player.cash).toBe(170000);
  });

  it('berechnet mit getOreSellPrice 2× während eines Börsen-Booms und 1× für andere Erze', () => {
    const playerWithBoom = {
      getOreSellMultiplier: (oreKey: string) => (oreKey === 'coal' ? 2 : 1)
    };

    expect(getOreSellPrice(playerWithBoom, 'coal', 100)).toBe(200);
    expect(getOreSellPrice(playerWithBoom, 'iron', 100)).toBe(100);
    expect(getOreSellPrice(null, 'coal', 100)).toBe(100);
  });

  it('zahlt in sellMarketOreFromPlayerOrDepot den 2× Börsen-Boom-Preis aus', () => {
    const host = createMarketHost();
    host.player.getOreSellMultiplier = (oreKey: string) => (oreKey === 'coal' ? 2 : 1);

    const earned = host.sellMarketOreFromPlayerOrDepot('coal', 4);
    const expected = 4 * Math.round(ORE_DATA.coal.value * 2);

    expect(earned).toBe(expected);
    expect(host.player.cash).toBe(expected);
    expect(host.player.stats.totalCashEarned).toBe(expected);
  });

  it('formatiert Geldbeträge in der Börsenansicht deutsch mit Punkt als Tausendertrenner', () => {
    const captured: string[] = [];
    const fakeDocument = {
      querySelectorAll: vi.fn(() => []),
      getElementById: vi.fn(() => null)
    } as unknown as Document;
    const origDocument = (globalThis as any).document;
    (globalThis as any).document = fakeDocument;
    try {
      const host = createMarketHost({
        modalBodyEl: { querySelectorAll: () => [] },
        openModal: (_title: string, content: string) => captured.push(content),
        setFloatingAction: () => {}
      });
      host.player.cargo = Array(100).fill('coal');
      host.player.factoryProducts = {};
      host.depot = { ores: {}, products: {} };

      host.openMarketModal('ores');

      expect(captured).toHaveLength(1);
      expect(captured[0]).toContain('€2.500');
      expect(captured[0]).not.toContain('2,500');
    } finally {
      if (origDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = origDocument;
    }
  });

  it('zahlt in sellAllMarketOres den 2× Boom-Preis aus und bewahrt Nicht-Erz-Items im Frachtraum', () => {
    const host = createMarketHost();
    host.player.cargo = ['coal', 'mystery_relic', 'iron', 'unknown_key'];
    host.player.getOreSellMultiplier = (oreKey: string) => (oreKey === 'coal' ? 2 : 1);

    const expected =
      Math.round(ORE_DATA.coal.value * 2) * 1 +
      ORE_DATA.iron.value * 1 +
      Math.round(ORE_DATA.coal.value * 2) * 3 +
      ORE_DATA.copper.value * 2;

    const res = host.sellAllMarketOres();

    expect(res).toEqual({ totalEarned: expected, totalCount: 7 });
    expect(host.player.cash).toBe(expected);
    expect(host.player.cargo).toEqual(['mystery_relic', 'unknown_key']);
    expect(host.depot.ores).toEqual({});
  });
});
