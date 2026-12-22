import { describe, it, expect } from 'vitest';
import {
  REFINERY_DURATIONS_SEC,
  REFINED_ORE_VALUES,
  FACTORY_PRODUCTS,
  DRILL_TIERS,
  DEPOT_TIERS,
  MARS_DEPOT_TIERS,
  HANGAR_TIERS,
  REPEATER_TIERS,
  EXPEDITION_ITEMS,
  GEOLOGIST_QUESTS,
  MARS_GEOLOGIST_QUESTS,
  MARS_REFINED_ORES,
  MARS_FACTORY_PRODUCTS,
  MARS_BLUEPRINT_RESEARCH_COSTS,
  MARS_GEOLOGIST_REWARD_MULTIPLIER,
  getMarsGeologistReward,
  getFactorySpeedMultiplier,
  getRefinerySmeltDurationMs,
  getFactoryProductDurationMs,
  getRefinedOreNetValue,
  getRepeaterRange,
  getExpeditionItemPrice,
  isExpeditionItemResearched,
  getStationMaxDepth,
  getAvailableStationCount,
  getUsableStationKey,
  getTubeStationCapacityBonus,
  getStationDismantleRefund,
  resolveGeologistQuest
} from './baseConfig.js';
import { ORE_DATA } from '../core/GridSystem.js';

describe('baseConfig – Raffinerie & Fabrik-Berechnungen', () => {
  it('skaliert Tempo-Multiplikator streng fallend und klemmt Ausreißer auf Tier 1..5', () => {
    expect(getFactorySpeedMultiplier(1)).toBe(1.0);
    expect(getFactorySpeedMultiplier(2)).toBe(0.75);
    expect(getFactorySpeedMultiplier(3)).toBe(0.55);
    expect(getFactorySpeedMultiplier(4)).toBe(0.40);
    expect(getFactorySpeedMultiplier(5)).toBe(0.25);
    expect(getFactorySpeedMultiplier(0)).toBe(1.0);
    expect(getFactorySpeedMultiplier(99)).toBe(0.25);
    expect(getFactorySpeedMultiplier(undefined)).toBe(1.0);
  });

  it('berechnet Schmelz- und Fertigungszeiten inkl. Minimum-Floor', () => {
    expect(getRefinerySmeltDurationMs('coal', 1)).toBe(8000);
    expect(getRefinerySmeltDurationMs('coal', 5)).toBe(2000);
    expect(getRefinerySmeltDurationMs('dark_matter', 1)).toBe(42000);
    expect(getRefinerySmeltDurationMs('unknown_ore', 5)).toBeGreaterThanOrEqual(300);

    expect(getFactoryProductDurationMs('steel_beam', 1)).toBe(10000);
    expect(getFactoryProductDurationMs('steel_beam', 5)).toBe(2500);
    expect(getFactoryProductDurationMs('unknown_prod', 5)).toBeGreaterThanOrEqual(500);
  });

  it('normalisiert bar_-Präfix bei getRefinedOreNetValue', () => {
    expect(getRefinedOreNetValue('iron')).toBe(REFINED_ORE_VALUES.iron);
    expect(getRefinedOreNetValue('bar_iron')).toBe(REFINED_ORE_VALUES.iron);
    expect(getRefinedOreNetValue('dark_matter')).toBe(REFINED_ORE_VALUES.dark_matter);
  });

  it('hält Handelsgüter-Margen einheitlich zwischen +24% und +32% über Barren + Kohle', () => {
    for (const [id, prod] of Object.entries(FACTORY_PRODUCTS)) {
      if (prod.isComponent) continue;
      let inputValue = (prod.fuelCoal || 0) * ORE_DATA.coal.value;
      for (const [key, qty] of Object.entries(prod.recipe)) {
        inputValue += getRefinedOreNetValue(key) * qty;
      }
      const margin = (prod.value / inputValue) - 1;
      expect(margin, `${id} Marge`).toBeGreaterThanOrEqual(0.24);
      expect(margin, `${id} Marge`).toBeLessThanOrEqual(0.32);
    }
  });
});

describe('baseConfig – Geologen-Varianten & Großauftrag-Staffel', () => {
  it('gibt beim 1. Abschluss Standard-Reqs und 1x Bauteil aus', () => {
    const base = GEOLOGIST_QUESTS[0];
    const resolved = resolveGeologistQuest(base, { geologistQuestCounts: {} }, false);
    expect(resolved.rewardCompCount).toBe(1);
    expect(resolved.reqs).toEqual(base.variants![0].reqs);
    expect(resolved.rewardCash).toBe(base.rewardCash);
  });

  it('rotiert ab dem 2. Abschluss zur nächsten Variante mit ganzen Erzmengen (~1,5x) und 2x Bauteil', () => {
    const spec = GEOLOGIST_QUESTS.find(q => q.id === 'geologist_spectrometer')!;
    const resolved = resolveGeologistQuest(spec, { geologistQuestCounts: { geologist_spectrometer: 1 } }, false);
    expect(resolved.rewardCompCount).toBe(2);
    expect(resolved.title).toBe(spec.variants![1].title);
    expect(resolved.rewardCash).toBe(Math.round(spec.rewardCash * 1.5));
    for (const [ore, qty] of Object.entries(resolved.reqs)) {
      expect(Number.isInteger(qty), `${ore} muss ganzzahlig sein`).toBe(true);
      expect(qty).toBeGreaterThan(spec.variants![1].reqs[ore]);
    }
  });

  it('wendet auf Mars-Geologen-Quests weder Rotation noch 2x-Bonus an', () => {
    const mq = MARS_GEOLOGIST_QUESTS[0];
    const resolved = resolveGeologistQuest(mq, { geologistQuestCounts: { [mq.id]: 5 } }, true);
    expect(resolved.rewardCompCount).toBe(1);
    expect(resolved.reqs).toEqual(mq.reqs);
    expect(resolved.rewardCash).toBe(mq.rewardCash);
  });

  it('verwendet in Erd-Geologen-Varianten nur Erze aus gleicher oder flacherer Tiefe', () => {
    const oreMap = ORE_DATA as Record<string, { minDepth: number }>;
    for (const q of GEOLOGIST_QUESTS) {
      const maxBaseDepth = Math.max(...Object.keys(q.reqs).map(k => oreMap[k]?.minDepth ?? 0));
      for (const v of (q.variants || [])) {
        for (const ore of Object.keys(v.reqs)) {
          expect(oreMap[ore], `Unbekanntes Erz ${ore}`).toBeDefined();
          expect(oreMap[ore].minDepth, `${q.id} Variante "${v.title}" Erz ${ore}`).toBeLessThanOrEqual(maxBaseDepth);
        }
      }
    }
  });
});

describe('baseConfig – Stationen, Repeater & Expedition-Items', () => {
  it('berechnet Repeater-Reichweite korrekt und klemmt ungültige Stufen', () => {
    expect(getRepeaterRange({ researchedRepeater: 1 })).toBe(REPEATER_TIERS[0].range);
    expect(getRepeaterRange({ researchedRepeater: 4 })).toBe(REPEATER_TIERS[3].range);
    expect(getRepeaterRange({ researchedRepeater: 99 })).toBe(REPEATER_TIERS[3].range);
    expect(getRepeaterRange(null)).toBe(REPEATER_TIERS[0].range);
  });

  it('skaliert Dynamit-, Kanister- und Repair-Kit-Preise dynamisch', () => {
    const tnt = EXPEDITION_ITEMS.find(i => i.key === 'dynamite');
    const can = EXPEDITION_ITEMS.find(i => i.key === 'fuel_canister');
    const rep = EXPEDITION_ITEMS.find(i => i.key === 'repair_kit');

    expect(getExpeditionItemPrice({ researchedTnt: 1 }, tnt)).toBe(400);
    expect(getExpeditionItemPrice({ researchedTnt: 3 }, tnt)).toBeGreaterThan(getExpeditionItemPrice({ researchedTnt: 2 }, tnt));
    expect(getExpeditionItemPrice({ tankTier: 5 }, can)).toBe(160 + 4 * 140);
    expect(getExpeditionItemPrice({ hullTier: 4 }, rep)).toBe(240 + 3 * 180);
  });

  it('prüft Stations-Bautiefen und Alt-Spielstand-Fallback (s2/s3)', () => {
    expect(getStationMaxDepth({ researchedStationFuel: 0 }, 'fuel')).toBe(0);
    expect(getStationMaxDepth({ researchedStationFuel: 1 }, 'fuel')).toBe(180);
    expect(getStationMaxDepth({ researchedStationFuel: 2 }, 'fuel')).toBe(950);
    expect(getStationMaxDepth({ researchedStationFuel: 3 }, 'fuel')).toBe(99999);

    const legacyPlayer = {
      researchedStationTube: 1,
      gadgets: { tube_s1: 2, tube_s2: 1, tube_s3: 1 }
    };
    expect(getAvailableStationCount(legacyPlayer, 'tube', 120)).toBe(4);
    expect(getAvailableStationCount(legacyPlayer, 'tube', 500)).toBe(2);
    expect(getAvailableStationCount(legacyPlayer, 'tube', 1200)).toBe(1);
    expect(getUsableStationKey(legacyPlayer, 'tube', 120)).toBe('tube_s1');
    expect(getUsableStationKey(legacyPlayer, 'tube', 500)).toBe('tube_s2');
    expect(getUsableStationKey(legacyPlayer, 'tube', 1200)).toBe('tube_s3');

    const tntItem = EXPEDITION_ITEMS.find(i => i.key === 'dynamite');
    expect(isExpeditionItemResearched({ researchedTnt: 0 }, tntItem)).toBe(false);
    expect(isExpeditionItemResearched({ researchedTnt: 1 }, tntItem)).toBe(true);
  });

  it('kappt den Förder-Schacht-Kapazitätsbonus bei 2 Stationen (+40 pro Planet) und erstattet nur 50 % beim Abbau', () => {
    expect(getTubeStationCapacityBonus(0)).toBe(0);
    expect(getTubeStationCapacityBonus(1)).toBe(20);
    expect(getTubeStationCapacityBonus(2)).toBe(40);
    expect(getTubeStationCapacityBonus(3)).toBe(40);
    expect(getTubeStationCapacityBonus(10)).toBe(40);
    expect(getTubeStationCapacityBonus(-1)).toBe(0);

    expect(getStationDismantleRefund(650)).toBe(325);
    expect(getStationDismantleRefund(350)).toBe(175);
    expect(getStationDismantleRefund(0)).toBe(0);
    expect(getStationDismantleRefund(Number.NaN)).toBe(0);

    const tubeItem = EXPEDITION_ITEMS.find(i => i.key === 'tube_s1');
    expect(tubeItem?.desc).toContain('max. +40 pro Planet');
  });

  it('setzt die neuen Depot-Kapazitätstabellen für Erde und Mars bei unveränderten Kosten', () => {
    expect(DEPOT_TIERS.map(t => t.capacity)).toEqual([10, 25, 75, 180, 420, 800, 1300, 2000, 3000, 4500]);
    expect(DEPOT_TIERS.map(t => t.costCash)).toEqual([0, 850, 2600, 6800, 16500, 36000, 75000, 160000, 320000, 620000]);
    expect(MARS_DEPOT_TIERS.map(t => t.capacity)).toEqual([250, 700, 1500, 3000, 5500]);
    expect(MARS_DEPOT_TIERS.map(t => t.costCash)).toEqual([0, 450000, 1100000, 2500000, 5500000]);
  });

  it('garantiert monotone Kosten bei Bohrer-, Depot-, Hangar- und Mars-Produktwerten', () => {
    for (let i = 1; i < 10; i++) {
      expect(DRILL_TIERS[i].cost).toBeGreaterThan(DRILL_TIERS[i - 1].cost);
    }
    for (let tier = 11; tier <= 15; tier++) {
      expect(DRILL_TIERS[tier - 1].cost).toBe(MARS_BLUEPRINT_RESEARCH_COSTS[tier]);
    }

    for (let i = 1; i < DEPOT_TIERS.length; i++) {
      expect(DEPOT_TIERS[i].costCash).toBeGreaterThan(DEPOT_TIERS[i - 1].costCash);
      expect(DEPOT_TIERS[i].capacity).toBeGreaterThan(DEPOT_TIERS[i - 1].capacity);
    }
    for (let i = 1; i < HANGAR_TIERS.length; i++) {
      expect(HANGAR_TIERS[i].costCash).toBeGreaterThan(HANGAR_TIERS[i - 1].costCash);
      expect(HANGAR_TIERS[i].fuelSpeed).toBeGreaterThan(HANGAR_TIERS[i - 1].fuelSpeed);
    }

    // Mars-Barren sind wertvoller als 2x Mars-Roherz
    expect(MARS_REFINED_ORES.bar_mars_basalt.value).toBeGreaterThan(ORE_DATA.basalt.value * 2);
    expect(MARS_FACTORY_PRODUCTS.mars_basalt_fiber.value).toBeGreaterThan(MARS_REFINED_ORES.bar_mars_basalt.value * 2);
    expect(Object.keys(REFINERY_DURATIONS_SEC).length).toBeGreaterThanOrEqual(15);
  });
});

describe('baseConfig – Missionen, Mars-Geologie, Ares-Kette & Bauplan-Kosten', () => {
  it('berechnet Mars-Geologen-Belohnungen mit 1,5x Rohstoffwert ohne Wasserproben', () => {
    for (const q of MARS_GEOLOGIST_QUESTS) {
      const raw = Object.entries(q.reqs)
        .filter(([ore]) => ore !== 'tile_mars_water_sample')
        .reduce((sum, [ore, count]) => sum + count * ORE_DATA[ore].value, 0);
      expect(q.rewardCash, q.id).toBe(Math.round(raw * MARS_GEOLOGIST_REWARD_MULTIPLIER));
      expect(q.rewardCash, q.id).toBe(getMarsGeologistReward(q.reqs));
    }
    const total = MARS_GEOLOGIST_QUESTS.reduce((sum, q) => sum + q.rewardCash, 0);
    expect(total).toBe(1708500);
    expect(MARS_GEOLOGIST_QUESTS.find(q => q.id === 'mars_sample_basalt')?.rewardCash).toBe(36000);
    expect(MARS_GEOLOGIST_QUESTS.find(q => q.id === 'mars_sample_singularity')?.rewardCash).toBe(997500);
  });

  it('definiert die Ares-Kernbarren-Kette (bar_mars_ares -> mars_plasma_core)', () => {
    const aresBar = MARS_REFINED_ORES.bar_mars_ares;
    expect(aresBar).toBeDefined();
    expect(aresBar.recipe).toEqual({ ares_core: 2 });
    expect(aresBar.durationSec).toBe(48);
    expect(aresBar.value).toBe(300000);
    expect(aresBar.value).toBeGreaterThan(ORE_DATA.ares_core.value * 2);

    const plasmaCore = MARS_FACTORY_PRODUCTS.mars_plasma_core;
    expect(plasmaCore.recipe).toEqual({
      bar_mars_ares: 1,
      bar_mars_karbonat: 2,
      bar_mars_olivin: 2,
      bar_mars_andesit: 1
    });
    expect(plasmaCore.value).toBe(1150000);
    expect(plasmaCore.durationSec).toBe(42);
    expect(plasmaCore.desc).toContain('Ares-Kern');
  });

  it('setzt die Mars-Bauplan-Forschungskosten auf Option B (Summe 4,12 Mio. pro Track)', () => {
    expect(MARS_BLUEPRINT_RESEARCH_COSTS).toEqual({
      11: 180000,
      12: 320000,
      13: 620000,
      14: 1100000,
      15: 1900000
    });
    const sum = Object.values(MARS_BLUEPRINT_RESEARCH_COSTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(4120000);
  });
});
