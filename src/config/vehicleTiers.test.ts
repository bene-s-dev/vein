import { describe, it, expect } from 'vitest';
import {
  TANK_TIERS,
  HULL_TIERS,
  ENGINE_TIERS,
  CARGO_TIERS,
  SENSOR_TIERS,
  LEVEL_BONUS_REWARDS
} from './vehicleTiers.js';
import { MARS_BLUEPRINT_RESEARCH_COSTS } from './refineryConfig.js';

describe('vehicleTiers – Upgrade-Kurven & Spielbarkeit', () => {
  const tracks: Array<[string, ReadonlyArray<{ tier: number; cost: number; level: number } & Record<string, any>>, string]> = [
    ['TANK_TIERS', TANK_TIERS, 'maxFuel'],
    ['HULL_TIERS', HULL_TIERS, 'maxHull'],
    ['ENGINE_TIERS', ENGINE_TIERS, 'flightSpeed'],
    ['CARGO_TIERS', CARGO_TIERS, 'maxCargo'],
    ['SENSOR_TIERS', SENSOR_TIERS, 'radius']
  ];

  it.each(tracks)('%s hat 15 steigende Stufen; Erd-Kosten bis T10 steigen monoton, T11–15 spiegeln die Mars-Bauplankosten', (_name, arr, statKey) => {
    expect(arr).toHaveLength(15);
    for (let i = 1; i < arr.length; i++) {
      expect(arr[i].tier).toBe(i + 1);
      expect(arr[i][statKey]).toBeGreaterThan(arr[i - 1][statKey]);
      expect(arr[i].level).toBeGreaterThanOrEqual(arr[i - 1].level);
    }
    for (let i = 1; i < 10; i++) {
      expect(arr[i].cost).toBeGreaterThan(arr[i - 1].cost);
    }
    for (let tier = 11; tier <= 15; tier++) {
      expect(arr[tier - 1].cost).toBe(MARS_BLUEPRINT_RESEARCH_COSTS[tier]);
    }
  });

  it('deckelt ENGINE_TIERS moveDuration bei >= 25 ms für saubere Mobile-Steuerbarkeit', () => {
    for (const tier of ENGINE_TIERS) {
      expect(tier.moveDuration).toBeGreaterThanOrEqual(25);
    }
    expect(ENGINE_TIERS[ENGINE_TIERS.length - 1].moveDuration).toBe(25);
  });

  it('definiert steigende Level-Prämien von Level 2 bis 20', () => {
    for (let lvl = 3; lvl <= 20; lvl++) {
      expect(LEVEL_BONUS_REWARDS[lvl]).toBeGreaterThan(LEVEL_BONUS_REWARDS[lvl - 1]);
    }
  });
});
