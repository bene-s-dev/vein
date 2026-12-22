import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SaveSystem, CURRENT_SAVE_VERSION } from './SaveSystem.js';
import { TILE_TYPES } from './GridSystem.js';

const originalLocalStorage = (globalThis as any).localStorage;

function resetSaveSystemStatics() {
  SaveSystem.isClearing = false;
  SaveSystem.isLoading = false;
  SaveSystem.hasLoadedSuccessfully = false;
  SaveSystem.lastLoadFailed = false;
  SaveSystem.failedSlotIds = new Set<number>();
  SaveSystem.deletedSlotIds = new Set<number>();
  SaveSystem.lastSaveError = null;
  SaveSystem.lastSaveErrorSlot = null;
  SaveSystem.lastImportError = null;
  SaveSystem.lastLoadRestoredFromBackupSlot = null;
  SaveSystem._lastLoadedScene = null;
}

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); }
  };
}

function createMockScene(): any {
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
    resetSaveSystemStatics();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = originalLocalStorage;
    resetSaveSystemStatics();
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

  it('serialisiert den Spielstand nur einmal und schreibt identisches JSON in Haupt- und Backup-Slot', () => {
    const scene = createMockScene();
    const base = createMemoryStorage();
    const writes: Array<{ key: string; value: string }> = [];
    (globalThis as any).localStorage = {
      getItem: base.getItem,
      removeItem: base.removeItem,
      clear: base.clear,
      setItem: (k: string, v: string) => { writes.push({ key: k, value: v }); base.setItem(k, v); }
    };

    const stringifySpy = vi.spyOn(JSON, 'stringify');
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    const payloadCalls = stringifySpy.mock.calls.filter(([value]) =>
      !!value && typeof value === 'object' && 'grid' in (value as any) && 'player' in (value as any)
    );
    expect(payloadCalls).toHaveLength(1);
    const key = SaveSystem.getSlotKey(1);
    expect(writes.map(w => w.key)).toEqual([key, key + '_backup']);
    expect(writes[0].value).toBe(writes[1].value);
  });

  it('leitet destroyed/explored Kacheln in einem Scan mit stabiler Reihenfolge aus gs.tiles ab', () => {
    const scene = createMockScene();
    scene.gridSystem.destroyedTiles = new Set(['2,2', '0,-1']);
    scene.gridSystem.exploredTiles = new Set(['3,3']);
    scene.gridSystem.tiles = new Map<string, any>([
      ['1,1', { type: TILE_TYPES.EMPTY }],
      ['1,0', { type: TILE_TYPES.EMPTY }],
      ['4,4', { type: TILE_TYPES.STONE, explored: true }],
      ['5,5', { type: TILE_TYPES.EMPTY, explored: false }],
      ['6,6', { type: TILE_TYPES.GRANITE, explored: false }]
    ]);
    const data = SaveSystem.buildSaveDataObject(scene)!;
    expect(data.grid.destroyedTiles).toEqual(['2,2', '1,1', '5,5']);
    expect(data.grid.exploredTiles).toEqual(['2,2', '1,1', '5,5', '3,3', '1,0', '4,4']);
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

  it('fällt bei strukturell ungültigem Hauptspielstand auf das Backup zurück, ohne die Szene zu verändern oder andere Slots zu blockieren', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 2)).toBe(true);
    const key = SaveSystem.getSlotKey(2);
    const backupRaw = localStorage.getItem(key + '_backup')!;
    expect(backupRaw).toBeTruthy();

    const badPrimary = JSON.parse(backupRaw);
    badPrimary.player.cash = 99999;
    badPrimary.buildings = {};
    localStorage.setItem(key, JSON.stringify(badPrimary));
    SaveSystem.setActiveSlotId(1);

    const target = createMockScene();
    target.player.cash = 111;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 2)).toBe(true);
    expect(target.player.cash).toBe(4200);
    expect(SaveSystem.getActiveSlotId()).toBe(2);

    // Auch eine nicht-string-förmige Kachel-Liste gilt als defekt -> Backup-Wiederherstellung.
    const badTiles = JSON.parse(backupRaw);
    badTiles.player.cash = 88888;
    badTiles.grid.destroyedTiles = [null];
    localStorage.setItem(key, JSON.stringify(badTiles));
    localStorage.setItem(key + '_backup', backupRaw);
    const target2 = createMockScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target2, 2)).toBe(true);
    expect(target2.player.cash).toBe(4200);

    // Kompletter Fehlschlag lässt die Szene unverändert und blockiert nur den eigenen Slot.
    localStorage.setItem(key, '{corrupt');
    localStorage.setItem(key + '_backup', '{"version":99,"player":{"cash":5}}');
    SaveSystem.setActiveSlotId(1);
    const target3 = createMockScene();
    target3.player.cash = 333;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target3, 2)).toBe(false);
    expect(target3.player.cash).toBe(333);
    expect(SaveSystem.getActiveSlotId()).toBe(1);
    expect(SaveSystem.saveToSlot(createMockScene(), 1)).toBe(true);
  });

  it('liest/schreibt CURRENT_SAVE_VERSION, migriert Legacy-Spielstände und lehnt neuere Versionen ab', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    const saved = JSON.parse(localStorage.getItem(SaveSystem.getSlotKey(1))!);
    expect(saved.version).toBe(CURRENT_SAVE_VERSION);

    // Legacy-v1-Spielstand wird beim Laden über einen Slot migriert und als aktuelle Version persistiert.
    const key3 = SaveSystem.getSlotKey(3);
    localStorage.setItem(key3, JSON.stringify({
      version: 1,
      timestamp: Date.now(),
      player: { cash: 60, level: 1, stats: { totalTilesMined: 0 } },
      grid: { destroyedTiles: [], exploredTiles: [] }
    }));
    const legacyScene = createMockScene();
    legacyScene.player.cash = 0;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(legacyScene, 3)).toBe(true);
    expect(legacyScene.player.cash).toBe(0); // nur für Legacy geltende Bargeld-Sondermigration
    expect(JSON.parse(localStorage.getItem(key3)!).version).toBe(CURRENT_SAVE_VERSION);

    // Aktueller Spielstand mit 60 Bargeld bleibt erhalten.
    const currentScene = createMockScene();
    SaveSystem.loadData(currentScene, {
      version: CURRENT_SAVE_VERSION,
      timestamp: Date.now(),
      player: { cash: 60, level: 1, stats: { totalTilesMined: 0 } },
      grid: { destroyedTiles: [], exploredTiles: [] }
    });
    expect(currentScene.player.cash).toBe(60);

    // Neuere Version wird abgelehnt, nicht überschrieben und nicht herabgestuft.
    const key2 = SaveSystem.getSlotKey(2);
    const newerRaw = JSON.stringify({ version: CURRENT_SAVE_VERSION + 1, timestamp: Date.now(), player: { cash: 777 }, grid: {} });
    localStorage.setItem(key2, newerRaw);
    SaveSystem.setActiveSlotId(1);
    const newerScene = createMockScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(newerScene, 2)).toBe(false);
    expect(SaveSystem.saveToSlot(createMockScene(), 2)).toBe(false);
    expect(localStorage.getItem(key2)).toBe(newerRaw);

    // Import einer neueren Version wird ohne Veränderung des Speichers abgelehnt.
    const existingRaw = localStorage.getItem(SaveSystem.getSlotKey(1));
    const newerCode = SaveSystem.encodeSaveCode({ version: CURRENT_SAVE_VERSION + 1, player: { cash: 5 }, grid: {} });
    expect(SaveSystem.importSlotJSON(createMockScene(), 1, newerCode)).toBe(false);
    expect(localStorage.getItem(SaveSystem.getSlotKey(1))).toBe(existingRaw);
  });

  it('stellt Mars-Forschung vor der Ableitung von maxCargo wieder her und bewahrt gespeicherte Felder', () => {
    const scene = createMockScene();
    (scene.player as any).marsResearch = { vacuumThermo: 1, seismicSonar: 2, cryoThermal: 0, shuttleCargo: 2 };
    (scene.player as any).upgradeCargo = function (tier: number) {
      this.cargoTier = tier;
      const research = this.marsResearch?.shuttleCargo || 0;
      const mult = research === 1 ? 1.1 : research === 2 ? 1.2 : research >= 3 ? 1.35 : 1.0;
      this.maxCargo = Math.round((10 * tier) * mult);
    };
    (scene.player as any).cargo = ['iron', 'gold'];
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    const target = createMockScene();
    (target.player as any).marsResearch = { shuttleCargo: 0 };
    (target.player as any).upgradeCargo = function (tier: number) {
      this.cargoTier = tier;
      const research = this.marsResearch?.shuttleCargo || 0;
      const mult = research === 1 ? 1.1 : research === 2 ? 1.2 : research >= 3 ? 1.35 : 1.0;
      this.maxCargo = Math.round((10 * tier) * mult);
    };
    const raw = JSON.parse(localStorage.getItem(SaveSystem.getSlotKey(1))!);
    raw.player.cargo = Array.from({ length: 30 }, () => 'iron');
    raw.player.maxCargo = 999999; // veralteter/abgeleiteter Wert darf die korrekte Ableitung nicht überschreiben
    localStorage.setItem(SaveSystem.getSlotKey(1), JSON.stringify(raw));

    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 1)).toBe(true);
    expect(target.player.marsResearch.shuttleCargo).toBe(2);
    expect(target.player.maxCargo).toBe(24); // Stufe 2 => 20 * 1.2, berechnet nach Wiederherstellung der Forschung
    expect(target.player.cargo.length).toBe(24);
  });

  it('Löschen des aktiven Slots verhindert Auto-Save-Wiederbelebung und invalidiert den Geladen-Slot-Zustand', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    SaveSystem.setActiveSlotId(1);
    SaveSystem.hasLoadedSuccessfully = true;
    scene._loadedSlotId = 1;

    expect(SaveSystem.deleteSlot(1)).toBe(true);
    expect(localStorage.getItem(SaveSystem.getSlotKey(1))).toBeNull();
    expect(SaveSystem.save(scene)).toBe(false);
    expect(localStorage.getItem(SaveSystem.getSlotKey(1))).toBeNull();
  });

  it('save() nutzt den Sitzungs-Slot der Szene statt eines global geänderten aktiven Slots', () => {
    const scene = createMockScene();
    scene._loadedSlotId = 1;
    SaveSystem.setActiveSlotId(2);
    (scene.player as any).cash = 7777;
    expect(SaveSystem.save(scene)).toBe(true);
    expect(JSON.parse(localStorage.getItem(SaveSystem.getSlotKey(1))!).player.cash).toBe(7777);
    expect(localStorage.getItem(SaveSystem.getSlotKey(2))).toBeNull();
  });

  it('transaktionaler Import rollt Szene/Speicher bei Schreibfehler zurück und persistiert bereinigtes normalisiertes JSON', () => {
    const base = createMemoryStorage();
    const key = SaveSystem.getSlotKey(1);
    let failKey: string | null = null;
    const storage = {
      getItem: (k: string) => base.getItem(k),
      removeItem: (k: string) => base.removeItem(k),
      clear: () => base.clear(),
      setItem: (k: string, v: string) => {
        if (failKey && k === failKey) {
          const err: any = new Error('quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
        base.setItem(k, v);
      }
    };
    (globalThis as any).localStorage = storage;
    const scene = createMockScene();
    (scene.baseSystem as any).purchasableBuildings = [
      { id: 'powerplant', isBuilt: false, tier: 1, powerMode: 'grid', accumulatedCash: 0, storedOres: [] }
    ];
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    const originalRaw = storage.getItem(key);
    SaveSystem.setActiveSlotId(1);
    SaveSystem.hasLoadedSuccessfully = true;
    expect(scene.player.cash).toBe(4200);

    const importedCode = SaveSystem.encodeSaveCode({
      version: 1,
      timestamp: Date.now() - 3600 * 1000,
      player: { cash: 99999, name: '<b>Evil</b>', level: 5 },
      buildings: [{ id: 'powerplant', isBuilt: true, tier: 1, powerMode: 'grid', accumulatedCash: 0 }],
      grid: { destroyedTiles: [], exploredTiles: [] }
    });

    failKey = key;
    expect(SaveSystem.importSlotJSON(scene, 1, importedCode)).toBe(false);
    expect(storage.getItem(key)).toBe(originalRaw);
    expect(scene.player.cash).toBe(4200); // Szene zurückgerollt
    expect(SaveSystem.getActiveSlotId()).toBe(1);
    expect(SaveSystem.hasLoadedSuccessfully).toBe(true);

    // Erfolgreicher Import persistiert normalisierte/bereinigte Daten mit frischem Zeitstempel, nicht die rohe Eingabe.
    failKey = null;
    expect(SaveSystem.importSlotJSON(scene, 1, importedCode)).toBe(true);
    const storedRaw = storage.getItem(key)!;
    const stored = JSON.parse(storedRaw);
    expect(stored.version).toBe(CURRENT_SAVE_VERSION);
    expect(stored.player.name).not.toContain('<');
    expect(stored.player.cash).toBeGreaterThan(99999); // Offline-Kraftwerk-Erträge enthalten
    expect(stored.timestamp).toBeGreaterThan(Date.now() - 5000);
  });

  it('Raffinerie- und Mars-Fabrik-Offline-Aufholung wird gemeldet, sofort persistiert und nicht dupliziert', () => {
    const createFactoryScene = () => {
      const s = createMockScene();
      s.player.cash = 1000;
      const bs: any = s.baseSystem;
      bs.notified = 0;
      bs.refinery = { queue: [] as any[], finished: [] as any[], lastTimestamp: Date.now(), fuelCoal: 0, furnaceTier: 1, machineTier: 1, smeltSlots: 1, craftSlots: 1 };
      bs.marsFactory = { queue: [] as any[], finished: [] as any[], output: {}, lastTimestamp: Date.now(), fuelCoal: 0, machineTier: 1, smeltSlots: 1, craftSlots: 1 };
      bs.processRefinery = function (now = Date.now()) {
        const elapsed = Math.max(0, now - this.refinery.lastTimestamp);
        this.refinery.lastTimestamp = now;
        let finished = 0;
        const remaining: any[] = [];
        for (const job of this.refinery.queue) {
          const rem = (job.remainingMs || 0) - elapsed;
          if (rem <= 0) { finished++; this.refinery.finished.push({ id: job.id, isProduct: false, ore: job.ore, name: job.name, value: 10, finishedAt: now }); }
          else remaining.push({ ...job, remainingMs: rem });
        }
        this.refinery.queue = remaining;
        return finished;
      };
      bs.processMarsFactory = function (now = Date.now()) {
        const elapsed = Math.max(0, now - this.marsFactory.lastTimestamp);
        this.marsFactory.lastTimestamp = now;
        let finished = 0;
        const remaining: any[] = [];
        for (const job of this.marsFactory.queue) {
          const rem = (job.remainingMs || 0) - elapsed;
          if (rem <= 0) { finished++; this.marsFactory.finished.push({ id: job.id }); }
          else remaining.push({ ...job, remainingMs: rem });
        }
        this.marsFactory.queue = remaining;
        return finished;
      };
      bs.loadRefinerySaveData = function (saved: any) {
        this.refinery = {
          queue: (saved.queue || []).map((j: any) => ({ ...j })),
          finished: (saved.finished || []).map((j: any) => ({ ...j })),
          lastTimestamp: saved.lastTimestamp ?? Date.now(),
          fuelCoal: saved.fuelCoal || 0,
          furnaceTier: saved.furnaceTier || 1,
          machineTier: saved.machineTier || 1,
          smeltSlots: saved.smeltSlots || 1,
          craftSlots: saved.craftSlots || 1
        };
        const off = this.processRefinery(Date.now());
        if (off > 0) this.notified++;
      };
      bs.getRefinerySaveData = function () {
        this.processRefinery(Date.now());
        return {
          queue: this.refinery.queue.map((j: any) => ({ ...j })),
          finished: this.refinery.finished.map((j: any) => ({ ...j })),
          lastTimestamp: this.refinery.lastTimestamp,
          fuelCoal: this.refinery.fuelCoal,
          furnaceTier: this.refinery.furnaceTier,
          machineTier: this.refinery.machineTier,
          smeltSlots: this.refinery.smeltSlots,
          craftSlots: this.refinery.craftSlots
        };
      };
      bs.loadMarsSaveData = function (saved: any) {
        if (!saved?.marsFactory) return;
        this.marsFactory = {
          queue: (saved.marsFactory.queue || []).map((j: any) => ({ ...j })),
          finished: (saved.marsFactory.finished || []).map((j: any) => ({ ...j })),
          output: { ...(saved.marsFactory.output || {}) },
          lastTimestamp: saved.marsFactory.lastTimestamp ?? Date.now(),
          fuelCoal: saved.marsFactory.fuelCoal || 0,
          machineTier: saved.marsFactory.machineTier || 1,
          smeltSlots: saved.marsFactory.smeltSlots || 1,
          craftSlots: saved.marsFactory.craftSlots || 1
        };
        const off = this.processMarsFactory(Date.now());
        if (off > 0) this.notified++;
      };
      bs.getMarsSaveData = function () {
        this.processMarsFactory(Date.now());
        return { marsFactory: { ...this.marsFactory, queue: this.marsFactory.queue.map((j: any) => ({ ...j })), finished: this.marsFactory.finished.map((j: any) => ({ ...j })) } };
      };
      return s;
    };

    const scene1 = createFactoryScene();
    (scene1 as any).hud = { update: () => {}, showOfflineShiftReport: () => {} };
    expect(SaveSystem.saveToSlot(scene1, 1)).toBe(true);
    const key = SaveSystem.getSlotKey(1);
    const stored = JSON.parse(localStorage.getItem(key)!);
    const oldTs = Date.now() - 3600 * 1000;
    stored.timestamp = oldTs;
    stored.refinery.lastTimestamp = oldTs;
    stored.refinery.queue = [{ id: 'r1', isProduct: false, ore: 'iron', productId: null, name: 'Eisen', durationMs: 1000, remainingMs: 1000, value: 10 }];
    stored.refinery.finished = [];
    stored.mars = {
      marsFactory: {
        queue: [{ id: 'm1', type: 'refine', productId: 'bar_mars_basalt', name: 'Basaltbarren', durationMs: 1000, remainingMs: 1000 }],
        finished: [],
        output: {},
        fuelCoal: 0,
        machineTier: 1,
        smeltSlots: 1,
        craftSlots: 1,
        lastTimestamp: oldTs
      }
    };
    localStorage.setItem(key, JSON.stringify(stored));

    const reload1 = createFactoryScene();
    (reload1 as any).hud = { update: () => {}, showOfflineShiftReport: () => {} };
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(reload1, 1)).toBe(true);
    expect((reload1.baseSystem as any).notified).toBe(0); // Loader haben Offline-Zeit nicht verarbeitet
    expect((reload1.baseSystem as any).refinery.finished.length).toBe(1);
    expect((reload1.baseSystem as any).marsFactory.finished.length).toBe(1);
    expect((reload1.baseSystem as any).refinery.queue.length).toBe(0);
    expect((reload1.baseSystem as any).marsFactory.queue.length).toBe(0);

    const persisted = JSON.parse(localStorage.getItem(key)!);
    expect(persisted.timestamp).toBeGreaterThan(oldTs + 3000 * 1000);
    expect(persisted.refinery.queue.length).toBe(0);
    expect(persisted.refinery.finished.length).toBe(1);
    expect(persisted.mars.marsFactory.queue.length).toBe(0);
    expect(persisted.mars.marsFactory.finished.length).toBe(1);

    const reload2 = createFactoryScene();
    (reload2 as any).hud = { update: () => {}, showOfflineShiftReport: () => {} };
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(reload2, 1)).toBe(true);
    expect((reload2.baseSystem as any).refinery.finished.length).toBe(1);
    expect((reload2.baseSystem as any).marsFactory.finished.length).toBe(1);
  });

  it('resetToNewGame aktualisiert den Geladen-Slot-Cache, damit ein zuvor geladener Slot statt eines falschen Erfolgs neu lädt', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    SaveSystem.setActiveSlotId(2);
    SaveSystem.resetToNewGame(scene);
    expect(scene._loadedSlotId).toBe(2);

    // Erneutes Laden von Slot 1 muss tatsächlich die Daten von Slot 1 laden.
    scene.player.cash = 1;
    expect(SaveSystem.loadSlot(scene, 1)).toBe(true);
    expect(scene.player.cash).toBe(4200);
    expect(SaveSystem.getActiveSlotId()).toBe(1);
  });

  it('Quota-Retry löscht nur das Backup des Ziel-Slots und bewahrt die aufgedeckte Karte', () => {
    const base = createMemoryStorage();
    const key = SaveSystem.getSlotKey(1);
    let failNext = false;
    const storage = {
      getItem: (k: string) => base.getItem(k),
      removeItem: (k: string) => base.removeItem(k),
      clear: () => base.clear(),
      setItem: (k: string, v: string) => {
        if (failNext && k === key) {
          failNext = false;
          const err: any = new Error('quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
        base.setItem(k, v);
      }
    };
    (globalThis as any).localStorage = storage;
    const scene = createMockScene();
    const explored: string[] = [];
    for (let i = 0; i < 10050; i++) explored.push(`1,${i + 1}`);
    scene.gridSystem.exploredTiles = new Set(explored);
    scene.gridSystem.destroyedTiles = new Set(['1,1']);

    storage.setItem(SaveSystem.getSlotKey(2) + '_backup', 'other-slot-backup');
    storage.setItem(key + '_backup', 'old-own-backup');
    failNext = true;
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    expect(storage.getItem(SaveSystem.getSlotKey(2) + '_backup')).toBe('other-slot-backup');
    const saved = JSON.parse(storage.getItem(key)!);
    expect(saved.grid.exploredTiles.length).toBeGreaterThan(10000);
  });

  it('bewahrt das alte Backup, wenn beim Quota-Retry alle Schreibvorgänge fehlschlagen', () => {
    const base = createMemoryStorage();
    const key = SaveSystem.getSlotKey(1);
    let writeAttempts = 0;
    const storage = {
      getItem: (k: string) => base.getItem(k),
      removeItem: (k: string) => base.removeItem(k),
      clear: () => base.clear(),
      setItem: (k: string, v: string) => {
        if (k === key) {
          writeAttempts++;
          const err: any = new Error('quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
        base.setItem(k, v);
      }
    };
    (globalThis as any).localStorage = storage;
    base.setItem(key, 'old-primary');
    base.setItem(key + '_backup', 'old-backup');

    expect(SaveSystem.saveToSlot(createMockScene(), 1)).toBe(false);

    expect(writeAttempts).toBe(3); // Initialschreibversuch + Retry + reduzierter Retry
    expect(base.getItem(key)).toBe('old-primary');
    expect(base.getItem(key + '_backup')).toBe('old-backup');
    expect(SaveSystem.lastSaveError).toBe('Speicher voll – Spielstand konnte nicht gespeichert werden.');
  });

  it('begrenzt ungültige Stufen/Treibstoff/Hülle/Forschung/Planet/Fracht/Statistiken sicher', () => {
    const scene = createMockScene();
    (scene.player as any).upgradeCargo = function (tier: number) {
      this.cargoTier = tier;
      const research = this.marsResearch?.shuttleCargo || 0;
      const mult = research === 1 ? 1.1 : research === 2 ? 1.2 : research >= 3 ? 1.35 : 1.0;
      this.maxCargo = Math.round((10 * tier) * mult);
    };
    const loaded = SaveSystem.loadData(scene, {
      version: CURRENT_SAVE_VERSION,
      timestamp: Date.now(),
      planet: 'moon',
      player: {
        cash: 1234,
        level: -10,
        tankTier: 999,
        researchedTankTier: 1e309,
        hullTier: -3,
        researchedHullTier: 999,
        drillTier: 9999,
        engineTier: -2,
        researchedEngineTier: 1e9,
        cargoTier: 2,
        researchedCargoTier: -1,
        sensorTier: 777,
        researchedSensorTier: 1e9,
        fuel: -50,
        hull: -25,
        researchedTnt: -4,
        researchedEmergency: 99,
        researchedStationFuel: 999,
        researchedStationTube: -2,
        researchedRepeater: 999,
        marsResearch: { shuttleCargo: 99, vacuumThermo: -1, seismicSonar: 1e9, cryoThermal: 2 },
        gadgets: { dynamite: Infinity, fuel_canister: -2, repair_kit: 1.9, tube_s1: 'bad', fuel_s3: 3.7 },
        components: { iron_tube: -5, bronze_gear: 2.9 },
        factoryProducts: [] as any,
        discoveredOres: { length: 1 },
        discoveredProducts: 'bad',
        cargo: Array.from({ length: 100 }, () => 'iron'),
        lightIntensity: 500,
        stats: {
          totalTilesMined: 700,
          totalOresMined: { iron: 5, gold: -2 },
          totalCashEarned: Infinity,
          missionsCompleted: -4,
          playTimeSeconds: Infinity
        }
      },
      grid: {
        destroyedTiles: ['15,1', '15,2'],
        exploredTiles: [],
        marsDestroyedTiles: ['15,1', '15,2', '15,3'],
        marsExploredTiles: []
      }
    });
    expect(loaded).toBe(true);
    expect(scene.currentPlanet).toBe('earth');
    expect(scene.player.cash).toBe(1234);
    expect(scene.player.level).toBe(1);
    expect(scene.player.tankTier).toBeLessThanOrEqual(15);
    expect(scene.player.tankTier).toBeGreaterThanOrEqual(1);
    expect(scene.player.researchedTankTier).toBeLessThanOrEqual(15);
    expect(scene.player.hullTier).toBeGreaterThanOrEqual(1);
    expect(scene.player.drillTier).toBeLessThanOrEqual(15);
    expect(scene.player.engineTier).toBeGreaterThanOrEqual(1);
    expect(scene.player.cargoTier).toBe(2);
    expect(scene.player.researchedCargoTier).toBeGreaterThanOrEqual(1);
    expect(scene.player.sensorTier).toBeLessThanOrEqual(15);
    expect(scene.player.fuel).toBe(0);
    expect(scene.player.hull).toBe(0);
    expect(scene.player.researchedTnt).toBe(0);
    expect(scene.player.researchedEmergency).toBe(1);
    expect(scene.player.researchedStationFuel).toBe(3);
    expect(scene.player.researchedStationTube).toBe(0);
    expect(scene.player.researchedRepeater).toBe(4);
    expect(scene.player.marsResearch).toEqual({ vacuumThermo: 0, seismicSonar: 3, cryoThermal: 2, shuttleCargo: 3 });
    expect(scene.player.maxCargo).toBe(Math.round(20 * 1.35));
    expect(scene.player.cargo.length).toBe(scene.player.maxCargo);
    expect(scene.player.gadgets.dynamite).toBe(0);
    expect(scene.player.gadgets.fuel_canister).toBe(0);
    expect(scene.player.gadgets.repair_kit).toBe(1);
    expect(scene.player.gadgets.tube_s1).toBe(0);
    expect(scene.player.gadgets.fuel_s3).toBe(3);
    expect(scene.player.components).toEqual({ bronze_gear: 2 });
    expect(Array.from(scene.player.discoveredOres)).toEqual(['iron']);
    expect(scene.player.lightIntensity).toBe(1);
    expect(scene.player.stats.totalTilesMined).toBe(700); // gespeicherte Statistiken sind maßgeblich, nicht nur die Erd-Zählung
    expect(scene.player.stats.totalOresMined).toEqual({ iron: 5 });
    expect(Number.isFinite(scene.player.stats.totalCashEarned)).toBe(true);
    expect(scene.player.stats.missionsCompleted).toBe(0);
    expect(Number.isFinite(scene.player.stats.playTimeSeconds)).toBe(true);
  });

  it('Ausnahme während resetToNewGame lässt isClearing nicht hängen', () => {
    const scene = createMockScene();
    (scene.baseSystem as any).resetToDefault = () => { throw new Error('boom'); };
    SaveSystem.resetToNewGame(scene);
    expect(SaveSystem.isClearing).toBe(false);
    expect(SaveSystem.hasLoadedSuccessfully).toBe(false);
  });

  it('persistiert gelandete Boulder (und HP) über Speichern/Laden hinweg', () => {
    const scene = createMockScene();
    scene.gridSystem.tiles = new Map<string, any>();
    scene.gridSystem.tiles.set('5,21', {
      type: TILE_TYPES.BOULDER,
      ore: null,
      maxHp: 110,
      hp: 70,
      indestructible: false,
      explored: true
    });
    scene.gridSystem.earthTiles = scene.gridSystem.tiles;
    scene.gridSystem.destroyedTiles = new Set(['5,20']);
    scene.gridSystem.exploredTiles = new Set(['5,20', '5,21']);
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    const target = createMockScene();
    target.gridSystem.tiles = new Map();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 1)).toBe(true);
    const boulder = target.gridSystem.tiles.get('5,21') as any;
    expect(boulder?.type).toBe(TILE_TYPES.BOULDER);
    expect(boulder?.hp).toBe(70);
    expect(boulder?.maxHp).toBe(110);
    expect(target.gridSystem.destroyedTiles.has('5,21')).toBe(false);
  });

  it('lädt Backup-only-Slots, repariert Haupt-/Backup-Spielstand und behandelt einen Slot nur dann als frisch, wenn beide fehlen', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 3)).toBe(true);
    const key = SaveSystem.getSlotKey(3);
    const backupRaw = localStorage.getItem(key + '_backup');
    expect(backupRaw).toBeTruthy();

    // Hauptspielstand fehlt komplett, Backup ist gültig -> laden und beide Kopien reparieren.
    localStorage.removeItem(key);
    SaveSystem.lastSaveError = 'old error';
    SaveSystem.lastSaveErrorSlot = 3;
    const target = createMockScene();
    target.player.cash = 0;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 3)).toBe(true);
    expect(target.player.cash).toBe(4200);
    expect(SaveSystem.lastLoadRestoredFromBackupSlot).toBe(3);
    expect(SaveSystem.lastLoadFailed).toBe(false);
    expect(SaveSystem.failedSlotIds.has(3)).toBe(false);
    expect(JSON.parse(localStorage.getItem(key)!).player.cash).toBe(4200);
    expect(localStorage.getItem(key + '_backup')).toBeTruthy();
    expect(SaveSystem.lastSaveError).toBeNull();
    expect(SaveSystem.lastSaveErrorSlot).toBeNull();
    expect(SaveSystem.saveToSlot(target, 3)).toBe(true);

    // Leerer Hauptspielstand-String + gültiges Backup werden ebenfalls wiederhergestellt.
    localStorage.setItem(key, '');
    const target2 = createMockScene();
    target2.player.cash = 0;
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target2, 3)).toBe(true);
    expect(target2.player.cash).toBe(4200);

    // Beide fehlen -> frischer Slot (kein Fehler, nicht schreibgeschützt).
    localStorage.removeItem(key);
    localStorage.removeItem(key + '_backup');
    const target3 = createMockScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target3, 3)).toBe(false);
    expect(SaveSystem.lastLoadFailed).toBe(false);
    expect(SaveSystem.failedSlotIds.has(3)).toBe(false);
  });

  it('getSlotInfo zwingt bösartige localStorage-Metadaten in endliche sichere Zahlen', () => {
    const key = SaveSystem.getSlotKey(2);
    localStorage.setItem(key, JSON.stringify({
      timestamp: '<img src=x onerror=alert(1)>',
      player: {
        level: '<img src=x onerror=alert(2)>',
        cash: '<img src=x onerror=alert(3)>',
        highestDepthReached: '999<script>',
        drillTier: {},
        tankTier: '<svg onload=alert(4)>'
      }
    }));
    const info = SaveSystem.getSlotInfo(2);
    expect(info.exists).toBe(true);
    expect(info.level).toBe(1);
    expect(info.cash).toBe(0);
    expect(info.highestDepth).toBe(0);
    expect(info.timestamp).toBe(0);
    expect(info.drillTier).toBe(1);
    expect(info.tankTier).toBe(1);
    expect(info.dateFormatted).toBe('Unbekannt');
  });

  it('löscht veraltete lastSaveError/lastSaveErrorSlot bei erfolgreichem Laden, Import und Neustart', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    SaveSystem.lastSaveError = 'stale error';
    SaveSystem.lastSaveErrorSlot = 1;
    const target = createMockScene();
    SaveSystem.hasLoadedSuccessfully = false;
    expect(SaveSystem.loadSlot(target, 1)).toBe(true);
    expect(SaveSystem.lastSaveError).toBeNull();
    expect(SaveSystem.lastSaveErrorSlot).toBeNull();

    SaveSystem.lastSaveError = 'stale import error';
    SaveSystem.lastSaveErrorSlot = 2;
    SaveSystem.hasLoadedSuccessfully = false;
    const imported = SaveSystem.encodeSaveCode({ version: CURRENT_SAVE_VERSION, player: { cash: 123 }, grid: {} });
    expect(SaveSystem.importSlotJSON(target, 2, imported)).toBe(true);
    expect(SaveSystem.lastSaveError).toBeNull();
    expect(SaveSystem.lastSaveErrorSlot).toBeNull();

    SaveSystem.lastSaveError = 'stale reset error';
    SaveSystem.lastSaveErrorSlot = 2;
    SaveSystem.resetToNewGame(target);
    expect(target._loadedSlotId).toBe(2);
    expect(SaveSystem.lastSaveError).toBeNull();
    expect(SaveSystem.lastSaveErrorSlot).toBeNull();
  });

  it('markiert den betroffenen Slot als fehlgeschlagen und blockiert Überschreiben, wenn ein Import-Rollback fehlschlägt', () => {
    const base = createMemoryStorage();
    const key = SaveSystem.getSlotKey(1);
    let failKey: string | null = null;
    const storage = {
      getItem: (k: string) => base.getItem(k),
      removeItem: (k: string) => base.removeItem(k),
      clear: () => base.clear(),
      setItem: (k: string, v: string) => {
        if (failKey && k === failKey) {
          const err: any = new Error('quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
        base.setItem(k, v);
      }
    };
    (globalThis as any).localStorage = storage;
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);
    const originalRaw = storage.getItem(key);
    SaveSystem.setActiveSlotId(1);

    const importedCode = SaveSystem.encodeSaveCode({
      version: CURRENT_SAVE_VERSION,
      player: { cash: 99999 },
      grid: { destroyedTiles: [], exploredTiles: [] }
    });
    const originalLoadData = SaveSystem.loadData;
    const loadSpy = vi.spyOn(SaveSystem, 'loadData').mockImplementation(function (this: any, s: any, d: any, sourceLabel?: string, options?: any) {
      if (sourceLabel === 'Import-Wiederherstellung') return false;
      return originalLoadData.call(SaveSystem, s, d, sourceLabel, options);
    });

    failKey = key;
    expect(SaveSystem.importSlotJSON(scene, 1, importedCode)).toBe(false);
    loadSpy.mockRestore();
    failKey = null;

    expect(SaveSystem.failedSlotIds.has(1)).toBe(true);
    expect(SaveSystem.lastLoadFailed).toBe(true);
    expect(SaveSystem.hasLoadedSuccessfully).toBe(false);
    expect(SaveSystem.lastSaveErrorSlot).toBe(1);
    expect(storage.getItem(key)).toBe(originalRaw);
    expect(SaveSystem.saveToSlot(createMockScene(), 1)).toBe(false);
    expect(SaveSystem.save(scene)).toBe(false);
    expect(storage.getItem(key)).toBe(originalRaw);
  });

  it('nutzt Mars-Standard-HP für Legacy-String-Boulder-Einträge', () => {
    const scene = createMockScene();
    const loaded = SaveSystem.loadData(scene, {
      version: CURRENT_SAVE_VERSION,
      timestamp: Date.now(),
      planet: 'mars',
      player: { cash: 0, level: 1, xp: 0, xpNeeded: 350 },
      grid: {
        destroyedTiles: [],
        exploredTiles: [],
        marsDestroyedTiles: [],
        marsExploredTiles: [],
        boulderTiles: ['5,21'],
        marsBoulderTiles: ['6,22']
      }
    });
    expect(loaded).toBe(true);
    const marsBoulder = scene.gridSystem.marsTiles.get('6,22') as any;
    expect(marsBoulder).toMatchObject({ type: TILE_TYPES.BOULDER, maxHp: 280, hp: 280 });
    const earthBoulder = scene.gridSystem.earthTiles.get('5,21') as any;
    expect(earthBoulder).toMatchObject({ type: TILE_TYPES.BOULDER, maxHp: 110, hp: 110 });
  });

  it('bereinigt nicht vertrauenswürdige Untertage-Stationsfelder beim Vorbereiten/Laden des Spielstands', () => {
    const scene = createMockScene();
    const loadSubsurfaceSaveData = vi.fn();
    (scene.baseSystem as any).loadSubsurfaceSaveData = loadSubsurfaceSaveData;
    const loaded = SaveSystem.loadData(scene, {
      version: CURRENT_SAVE_VERSION,
      timestamp: Date.now(),
      planet: 'earth',
      player: { cash: 0, level: 1 },
      subsurfaceStations: [
        {
          id: 'tube_1',
          type: 'pneumatic',
          name: '<img src=x onerror=alert(1)>',
          depth: '<img src=x onerror=alert(2)>',
          gx: '<img src=x>',
          gy: '12',
          costCash: '<img src=x onerror=alert(3)>',
          isBuilt: true,
          planet: 'mars"><script>alert(4)</script>',
          usedItem: '<img src=x>'
        },
        {
          id: 'fuel_1',
          type: 'fuel',
          name: 'Tankanlage',
          depth: 40,
          gx: 3,
          gy: 40,
          costCash: 500,
          isBuilt: true,
          planet: 'earth',
          usedItem: 'fuel_s1'
        }
      ],
      grid: { destroyedTiles: [], exploredTiles: [] }
    });
    expect(loaded).toBe(true);
    expect(loadSubsurfaceSaveData).toHaveBeenCalledTimes(1);
    const stations = loadSubsurfaceSaveData.mock.calls[0][0];
    expect(stations).toHaveLength(2);
    expect(stations[0]).toMatchObject({
      id: 'tube_1',
      type: 'pneumatic',
      name: '',
      depth: 12,
      gx: 0,
      gy: 12,
      costCash: 0,
      isBuilt: true,
      planet: 'earth'
    });
    expect(stations[0].usedItem).toBeUndefined();
    expect(stations[1]).toMatchObject({
      id: 'fuel_1',
      type: 'fuel',
      name: 'Tankanlage',
      depth: 40,
      gx: 3,
      gy: 40,
      costCash: 500,
      isBuilt: true,
      planet: 'earth',
      usedItem: 'fuel_s1'
    });
  });

  it('unterdrückt doppelte Benachrichtigungen bei kontrolliertem Laden und Import', () => {
    const scene = createMockScene();
    expect(SaveSystem.saveToSlot(scene, 1)).toBe(true);

    const events: Array<{ name: string; args: unknown[] }> = [];
    const target = createMockScene();
    target.events = { emit: (name: string, ...args: unknown[]) => events.push({ name, args }) };
    SaveSystem.hasLoadedSuccessfully = false;

    expect(SaveSystem.loadSlot(target, 1)).toBe(true);
    expect(events.filter(e => e.name === 'notify')).toHaveLength(1);

    events.length = 0;
    expect(SaveSystem.loadSlot(target, 1, { suppressNotify: true })).toBe(true);
    expect(events.filter(e => e.name === 'notify')).toHaveLength(0);

    events.length = 0;
    const imported = SaveSystem.encodeSaveCode({ version: CURRENT_SAVE_VERSION, player: { cash: 123 }, grid: {} });
    expect(SaveSystem.importSlotJSON(target, 1, imported)).toBe(true);
    expect(events.filter(e => e.name === 'notify')).toHaveLength(0);
  });
});
