import { describe, it, expect, beforeEach } from 'vitest';
import { SaveSystem } from './SaveSystem.js';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); }
  };
}

function createMockScene() {
  return {
    currentPlanet: 'earth',
    events: { emit: () => {} },
    player: {
      cash: 4200,
      level: 5,
      xp: 120,
      xpNeeded: 500,
      highestDepthReached: 140,
      gx: 15,
      gy: -1,
      fuel: 80,
      maxFuel: 100,
      fuelEfficiency: 1,
      tankTier: 2,
      hull: 100,
      maxHull: 100,
      hullTier: 2,
      drillPower: 65,
      drillTier: 2,
      engineTier: 2,
      cargoTier: 2,
      maxCargo: 16,
      cargo: ['iron', 'gold'],
      sensorTier: 2,
      sensorRadius: 3.5,
      discoveredOres: new Set(['iron', 'gold']),
      discoveredProducts: new Set<string>(),
      discoveredSpecialTiles: new Set<string>(),
      seenGeologistQuests: new Set<string>(),
      geologistQuestCounts: { geo_iron: 2 } as Record<string, number>,
      completedMarsGeologistQuestIds: new Set<string>(),
      components: { iron_tube: 3 },
      factoryProducts: {},
      stats: { totalTilesMined: 25, totalOresMined: { iron: 10 }, totalCashEarned: 4200 },
      gadgets: { dynamite: 1, fuel_canister: 0, repair_kit: 0 },
      name: 'Tester'
    },
    gridSystem: {
      currentPlanet: 'earth',
      tiles: new Map(),
      destroyedTiles: new Set(['15,1', '15,2']),
      exploredTiles: new Set(['15,1', '15,2', '15,3']),
      exploredStamps: []
    },
    baseSystem: {
      purchasableBuildings: [],
      setPlanet: () => {}
    }
  };
}

describe('SaveSystem', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = createMemoryStorage();
    SaveSystem.isClearing = false;
    SaveSystem.isLoading = false;
    SaveSystem.hasLoadedSuccessfully = false;
    SaveSystem.lastLoadFailed = false;
  });

  it('clamps active slot IDs to 1..3 and maps slot keys properly', () => {
    expect(SaveSystem.setActiveSlotId(0)).toBe(1);
    expect(SaveSystem.setActiveSlotId(9)).toBe(3);
    expect(SaveSystem.getActiveSlotId()).toBe(3);
    expect(SaveSystem.getSlotKey(1)).toBe('deep_miner_save_v1');
    expect(SaveSystem.getSlotKey(2)).toBe('deep_miner_save_slot_2');
  });

  it('saves and restores geologistQuestCounts, customization migration, and tiles cleanly', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    const freshScene = createMockScene();
    freshScene.player.cash = 0;
    freshScene.player.geologistQuestCounts = {};
    SaveSystem.hasLoadedSuccessfully = false;

    expect(SaveSystem.loadSlot(freshScene, 1)).toBe(true);
    expect(freshScene.player.cash).toBe(4200);
    expect(freshScene.player.geologistQuestCounts).toEqual({ geo_iron: 2 });
    expect(freshScene.gridSystem.destroyedTiles.has('15,2')).toBe(true);
  });

  it('recovers from backup when primary slot JSON is corrupted and blocks overwrite after total failure', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 2)).toBe(true);

    // Corrupt primary slot; backup should recover
    localStorage.setItem(SaveSystem.getSlotKey(2), '{corrupt');
    const target = createMockScene();
    target.player.cash = 0;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 2)).toBe(true);
    expect(target.player.cash).toBe(4200);

    // Corrupt both primary and backup -> load fails and blocks overwriting existing raw data
    localStorage.setItem(SaveSystem.getSlotKey(2), '{corrupt');
    localStorage.setItem(SaveSystem.getSlotKey(2) + '_backup', '{corrupt');
    const target2 = createMockScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target2, 2)).toBe(false);
    expect(SaveSystem.lastLoadFailed).toBe(true);
    expect(SaveSystem.saveToSlot(target2, 2)).toBe(false);
  });
});
