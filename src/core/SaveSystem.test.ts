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

  it('keeps existing slot completely intact when importSlotJSON receives corrupt data or loadData fails', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    const key = SaveSystem.getSlotKey(1);
    const originalRaw = localStorage.getItem(key);
    expect(originalRaw).toBeTruthy();

    // 1. Corrupt / invalid save string
    expect(SaveSystem.importSlotJSON(scene, 1, 'VEIN1:broken_payload')).toBe(false);
    expect(localStorage.getItem(key)).toBe(originalRaw);

    // 2. Valid encoded save, but loadData fails (e.g. broken scene without gridSystem)
    const validCode = SaveSystem.encodeSaveCode({ player: { cash: 99999 } });
    const brokenScene: any = { player: scene.player, gridSystem: null };
    expect(SaveSystem.importSlotJSON(brokenScene, 1, validCode)).toBe(false);
    expect(localStorage.getItem(key)).toBe(originalRaw);
  });

  it('sanitises hostile player.name, callsign, numbers, archivedMails and activeInsurance on load', () => {
    const scene = createMockScene();
    const hostileSave = {
      version: 2,
      timestamp: Date.now(),
      player: {
        name: '<img src=x onerror=alert(1)>\u200B',
        cash: Number.NaN,
        level: -5,
        xp: Number.POSITIVE_INFINITY,
        highestDepthReached: -200,
        archivedMails: Array.from({ length: 65 }, (_, i) => `mail_${i}`),
        activeInsurance: { maxDepth: Number.NaN, name: '<script>' },
        customization: {
          paint: 'default',
          callsign: '<script>vein-99!</script>'
        }
      },
      grid: { destroyedTiles: [], exploredTiles: [] }
    };

    const encoded = SaveSystem.encodeSaveCode(hostileSave);
    expect(SaveSystem.importSlotJSON(scene, 2, encoded)).toBe(true);

    expect(scene.player.name).not.toMatch(/[<>"]/);
    expect(scene.player.name.length).toBeLessThanOrEqual(20);
    expect((scene.player as any).customization.callsign).toBe('SCRIPTVEIN-99SCR');
    expect(scene.player.cash).toBe(0);
    expect(scene.player.level).toBe(1);
    expect(scene.player.xp).toBe(0);
    expect(scene.player.highestDepthReached).toBe(0);
    expect((scene.player as any).archivedMails.length).toBe(40);
    expect((scene.player as any).activeInsurance).toBeNull();
  });

  it('grants offline shift rewards only once across reloads by persisting updated timestamp immediately', () => {
    const createOfflineScene = () => {
      const s = createMockScene();
      s.player.cash = 1000;
      (s.baseSystem as any).purchasableBuildings = [
        {
          id: 'powerplant',
          isBuilt: true,
          tier: 1,
          powerMode: 'grid',
          accumulatedCash: 0
        }
      ];
      return s;
    };

    const scene1 = createOfflineScene();
    expect(SaveSystem.saveToSlot(scene1, 1)).toBe(true);

    // Backdate saved timestamp by 1 hour so offline rewards trigger on load
    const key = SaveSystem.getSlotKey(1);
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored.timestamp = Date.now() - 3600 * 1000;
    localStorage.setItem(key, JSON.stringify(stored));

    // First load: offline rewards are granted and immediately persisted with fresh timestamp
    const reload1 = createOfflineScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(reload1, 1)).toBe(true);
    const cashAfterFirstLoad = reload1.player.cash;
    expect(cashAfterFirstLoad).toBeGreaterThan(1000);

    // Second load (simulating force-close before autosave): no duplicate offline rewards!
    const reload2 = createOfflineScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(reload2, 1)).toBe(true);
    expect(reload2.player.cash).toBe(cashAfterFirstLoad);
  });
});
