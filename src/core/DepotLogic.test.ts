import { describe, it, expect } from 'vitest';
import {
  computeDepotTotalCount,
  computeDepotTotalValue,
  computeDepotCapacity,
  computeAvailableComponentCount,
  consumeComponentAcrossInventories
} from './DepotLogic.js';
import { ORE_DATA } from '../config/oreConfig.js';
import { FACTORY_PRODUCTS, REFINED_ORE_VALUES } from '../config/refineryConfig.js';

describe('DepotLogic – Lagerzählung, Bewertung, Kapazität & Bauteil-Entnahme', () => {
  it('summiert Erze, Produkte und Wasserproben im Depot korrekt', () => {
    const total = computeDepotTotalCount({
      ores: { coal: 4, iron: 6 },
      products: { bar_iron: 3, steel_beam: 2 },
      waterSamples: 2
    });
    expect(total).toBe(17);
    expect(computeDepotTotalCount(null)).toBe(0);
  });

  it('berechnet den Gesamtwert aus Roherzen, Barren und Handelsgütern', () => {
    const val = computeDepotTotalValue({
      ores: { iron: 2 },
      products: { bar_iron: 3, steel_beam: 1 }
    });
    const expected = ORE_DATA.iron.value * 2 + REFINED_ORE_VALUES.iron * 3 + FACTORY_PRODUCTS.steel_beam.value;
    expect(val).toBe(expected);
  });

  it('berechnet Erd- und Mars-Kapazitäten inkl. Mars-Bonus korrekt', () => {
    expect(computeDepotCapacity({ isMars: false, earthTier: 1 })).toBe(10);
    expect(computeDepotCapacity({ isMars: false, earthTier: 2, earthCapacity: 45 })).toBe(45);
    expect(computeDepotCapacity({ isMars: true, marsTier: 2, marsCapacityBonus: 40 })).toBe(740);
  });

  it('zählt und verbraucht Bauteile über alle 3 Quellen in fester Priorität (components -> depot -> cargo)', () => {
    const player = {
      components: { iron_tube: 1 },
      cargo: ['coal', 'iron_tube', 'iron', 'iron_tube']
    };
    const depot = { products: { iron_tube: 2 } };

    expect(computeAvailableComponentCount(player, depot, 'iron_tube')).toBe(5);

    consumeComponentAcrossInventories(player, depot, 'iron_tube', 4);
    expect(player.components.iron_tube).toBe(0);
    expect(depot.products.iron_tube).toBe(0);
    expect(player.cargo).toEqual(['coal', 'iron', 'iron_tube']);
    expect(computeAvailableComponentCount(player, depot, 'iron_tube')).toBe(1);
  });
});
