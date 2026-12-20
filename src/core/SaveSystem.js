/**
 * SaveSystem.js
 * Speichert den Spielfortschritt automatisch im localStorage.
 * Unterstützt:
 * - Mehrere Speicherstände / Slots (Slot 1, Slot 2, Slot 3)
 * - JSON Export & Import
 * - Entwicklermodus mit vollständigen Test-Presets (Early-, Mid-, Lategame)
 *   inklusive passender Schachtsysteme, abgebauten Erzen, Upgrades, Basisbauten & Finanzen.
 */

import { TILE_TYPES, TILE_SIZE, MINE_ENTRANCE_GX_START, MINE_ENTRANCE_GX_END, ORE_DATA } from './GridSystem.js';
import { MISSION_POOL } from './MissionSystem.js';
import { DRILL_TIERS, DRILL_DPS, DEPOT_TIERS, FACTORY_PRODUCTS, GEOLOGIST_QUESTS } from './BaseSystem.js';
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS } from './Player.js';
import { LeaderboardService } from './LeaderboardService.js';

const DEFAULT_SAVE_KEY = 'deep_miner_save_v1';
const ACTIVE_SLOT_KEY = 'deep_miner_active_slot_id';

export class SaveSystem {
  static isClearing = false;
  static isLoading = false;
  static hasLoadedSuccessfully = false;
  static lastLoadFailed = false;

  static getActiveSlotId() {
    try {
      const stored = localStorage.getItem(ACTIVE_SLOT_KEY);
      const parsed = parseInt(stored, 10);
      return (parsed >= 1 && parsed <= 3) ? parsed : 1;
    } catch {
      return 1;
    }
  }

  static setActiveSlotId(slotId) {
    try {
      const id = Math.max(1, Math.min(3, parseInt(slotId, 10) || 1));
      localStorage.setItem(ACTIVE_SLOT_KEY, String(id));
      return id;
    } catch {
      return 1;
    }
  }

  static getSlotKey(slotId) {
    const id = parseInt(slotId, 10) || 1;
    if (id === 1) return DEFAULT_SAVE_KEY;
    return `deep_miner_save_slot_${id}`;
  }

  static getSlotInfo(slotId) {
    const key = SaveSystem.getSlotKey(slotId);
    const activeId = SaveSystem.getActiveSlotId();
    const isCurrent = (slotId === activeId);

    try {
      let raw = localStorage.getItem(key);
      let data = null;
      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch (_) {}
      }
      if (!data || !data.player) {
        try {
          const backupRaw = localStorage.getItem(key + '_backup');
          if (backupRaw) {
            data = JSON.parse(backupRaw);
          }
        } catch (_) {}
      }

      if (!data || !data.player) {
        return {
          slotId,
          key,
          exists: false,
          isCurrent,
          label: `Slot ${slotId}`
        };
      }

      const p = data.player;
      const date = data.timestamp ? new Date(data.timestamp) : null;
      const dateFormatted = date
        ? `${date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} ${date.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`
        : 'Unbekannt';

      return {
        slotId,
        key,
        exists: true,
        isCurrent,
        label: `Slot ${slotId}${slotId === 1 ? ' (Hauptspiel)' : ''}`,
        level: p.level || 1,
        cash: typeof p.cash === 'number' ? p.cash : 0,
        highestDepth: p.highestDepthReached || 0,
        timestamp: data.timestamp || 0,
        dateFormatted,
        drillTier: p.drillTier || 1,
        tankTier: p.tankTier || 1
      };
    } catch (err) {
      console.warn('Fehler beim Auslesen von Slot', slotId, err);
      return {
        slotId,
        key,
        exists: false,
        isCurrent,
        label: `Slot ${slotId}`
      };
    }
  }

  static listSlots() {
    return [
      SaveSystem.getSlotInfo(1),
      SaveSystem.getSlotInfo(2),
      SaveSystem.getSlotInfo(3)
    ];
  }

  static buildSaveDataObject(scene) {
    if (!scene || !scene.player || !scene.gridSystem) return null;

    const p = scene.player;
    const gs = scene.gridSystem;
    const bs = scene.baseSystem;
    const ms = scene.missionSystem;

    // Abgebaute Kacheln ermitteln: Kombination aus gs.destroyedTiles und allen leeren Kacheln in gs.tiles (nur gy > 0)
    const destroyedSet = new Set();
    if (gs.destroyedTiles) {
      gs.destroyedTiles.forEach((key) => {
        const parts = key.split(',');
        const gy = parseInt(parts[1], 10);
        if (gy > 0) destroyedSet.add(key);
      });
    }
    if (gs.tiles) {
      gs.tiles.forEach((tile, key) => {
        if (tile && tile.type === TILE_TYPES.EMPTY) {
          const parts = key.split(',');
          const gy = parseInt(parts[1], 10);
          if (gy > 0) destroyedSet.add(key);
        }
      });
    }
    const destroyedTiles = Array.from(destroyedSet);

    // Aufgedeckte Kacheln ermitteln (alle abgebauten Kacheln sind automatisch auch aufgedeckt)
    const preservedExplored = new Set(destroyedTiles);
    if (gs.exploredTiles) {
      gs.exploredTiles.forEach(k => preservedExplored.add(k));
    }
    if (gs.tiles) {
      gs.tiles.forEach((tile, key) => {
        if (tile && (tile.explored || tile.type === TILE_TYPES.EMPTY)) {
          preservedExplored.add(key);
        }
      });
    }
    const exploredTiles = Array.from(preservedExplored);

    // Gebäude-Stati speichern
    const buildingsData = [];
    if (bs && bs.purchasableBuildings) {
      bs.purchasableBuildings.forEach((pb) => {
        buildingsData.push({
          id: pb.id,
          tier: pb.tier || 1,
          isBuilt: !!pb.isBuilt,
          storedOres: pb.storedOres || [],
          accumulatedCash: pb.accumulatedCash || 0,
          targetOre: pb.targetOre || 'auto',
          autoTransfer: !!pb.autoTransfer,
          coalTarget: pb.coalTarget || 'depot',
          powerMode: pb.powerMode || 'grid'
        });
      });
    }

    // Missionsdaten speichern (max 3 Kontrakte auf dem Board)
    let missionData = null;
    if (ms) {
      missionData = {
        availableMissions: (ms.availableMissions || []).map(m => ({
          id: m.id,
          progress: m.progress || 0,
          isCompleted: !!m.isCompleted,
          isRerolled: !!m.isRerolled
        })),
        completedMissionIds: ms.completedMissionIds ? Array.from(ms.completedMissionIds) : [],
        rerolledMissionIds: ms.rerolledMissionIds ? Array.from(ms.rerolledMissionIds) : [],
        id: ms.activeMission ? ms.activeMission.id : null,
        progress: ms.progress || 0,
        isCompleted: !!ms.isCompleted
      };
    }

    const savedPlanet = scene.currentPlanet || gs.currentPlanet || 'earth';
    let earthDestroyed = [];
    let earthExplored = [];
    let marsDestroyed = [];
    let marsExplored = [];

    if (savedPlanet === 'mars') {
      marsDestroyed = destroyedTiles;
      marsExplored = exploredTiles;
      earthDestroyed = Array.from(gs.earthDestroyedTiles || []);
      earthExplored = Array.from(gs.earthExploredTiles || []);
    } else {
      earthDestroyed = destroyedTiles;
      earthExplored = exploredTiles;
      marsDestroyed = Array.from(gs.marsDestroyedTiles || []);
      marsExplored = Array.from(gs.marsExploredTiles || []);
    }

    return {
      version: 2,
      timestamp: Date.now(),
      planet: savedPlanet,
      player: {
        cash: p.cash,
        level: p.level,
        xp: p.xp,
        xpNeeded: p.xpNeeded,
        highestDepthReached: p.highestDepthReached || 0,
        gx: (p.sprite && typeof p.sprite.x === 'number') ? Math.round((p.sprite.x - TILE_SIZE / 2) / TILE_SIZE) : (typeof p.gx === 'number' ? p.gx : 15),
        gy: (p.sprite && typeof p.sprite.y === 'number') ? (p.sprite.y <= -8 ? -1 : Math.round((p.sprite.y - TILE_SIZE / 2) / TILE_SIZE)) : (typeof p.gy === 'number' ? p.gy : -1),
        fuel: p.fuel,
        maxFuel: p.maxFuel,
        fuelEfficiency: p.fuelEfficiency,
        tankTier: p.tankTier,
        researchedTankTier: p.researchedTankTier || p.tankTier || 1,
        batteryTier: p.batteryTier || 1,
        hull: p.hull,
        maxHull: p.maxHull,
        hullTier: p.hullTier,
        researchedHullTier: p.researchedHullTier || p.hullTier || 1,
        drillPower: p.drillPower,
        drillTier: p.drillTier,
        researchedDrillTier: p.researchedDrillTier || p.drillTier || 1,
        engineTier: p.engineTier || 1,
        researchedEngineTier: p.researchedEngineTier || p.engineTier || 1,
        discoveredOres: Array.from(p.discoveredOres || []),
        discoveredProducts: Array.from(p.discoveredProducts || []),
        discoveredSpecialTiles: Array.from(p.discoveredSpecialTiles || []),
        seenGeologistQuests: Array.from(p.seenGeologistQuests || []),
        geologistQuestCounts: { ...(p.geologistQuestCounts || {}) },
        completedMarsGeologistQuestIds: Array.from(p.completedMarsGeologistQuestIds || []),
        waterSamples: typeof p.waterSamples === 'number' ? p.waterSamples : 0,
        hasFlownToMars: !!p.hasFlownToMars,
        maxCargo: p.maxCargo,
        cargoTier: p.cargoTier,
        researchedCargoTier: p.researchedCargoTier || p.cargoTier || 1,
        cargo: [...(p.cargo || [])],
        components: { ...(p.components || {}) },
        factoryProducts: { ...(p.factoryProducts || {}) },
        sensorTier: p.sensorTier,
        researchedSensorTier: p.researchedSensorTier || p.sensorTier || 1,
        researchedTnt: p.researchedTnt || 0,
        researchedEmergency: p.researchedEmergency || 0,
        researchedStationFuel: p.researchedStationFuel || 0,
        researchedStationTube: p.researchedStationTube || 0,
        researchedRepeater: p.researchedRepeater || 1,
        marsResearch: { ...(p.marsResearch || {}) },
        marsCargoResearchBonusApplied: p.marsCargoResearchBonusApplied || 0,
        sensorRadius: p.sensorRadius,
        name: p.name || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_player_name')) || 'Fahrer',
        freeRescues: typeof p.freeRescues === 'number' ? p.freeRescues : 1,
        firstRescueUsed: !!p.firstRescueUsed,
        activeInsurance: p.activeInsurance ? { ...p.activeInsurance } : null,
        isGameOver: !!p.isGameOver,
        hasPurchasedDynamite: !!p.hasPurchasedDynamite,
        workLightEnabled: p.workLightEnabled !== undefined ? !!p.workLightEnabled : true,
        frontLightEnabled: p.frontLightEnabled !== undefined ? !!p.frontLightEnabled : true,
        rearLightEnabled: p.rearLightEnabled !== undefined ? !!p.rearLightEnabled : true,
        lightIntensity: typeof p.lightIntensity === 'number' ? p.lightIntensity : 0.85,
        directionLockEnabled: p.directionLockEnabled !== undefined ? !!p.directionLockEnabled : true,
        autoDrillEnabled: p.autoDrillEnabled !== undefined ? !!p.autoDrillEnabled : true,
        headlightsEnabled: p.headlightsEnabled !== undefined ? !!p.headlightsEnabled : true,
        stats: {
          totalTilesMined: p.stats?.totalTilesMined || 0,
          totalOresMined: { ...(p.stats?.totalOresMined || {}) },
          totalCashEarned: typeof p.stats?.totalCashEarned === 'number' ? p.stats.totalCashEarned : (p.cash || 0),
          missionsCompleted: p.stats?.missionsCompleted || 0,
          researchCompleted: p.stats?.researchCompleted || 0,
          cachesOpened: p.stats?.cachesOpened || 0,
          fossilsByType: { ...(p.stats?.fossilsByType || {}) },
          tntDetonated: p.stats?.tntDetonated || 0,
          sonarPings: p.stats?.sonarPings || 0,
          playTimeSeconds: Math.floor(p.stats?.playTimeSeconds || 0)
        },
        gadgets: { ...(p.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 }) },
        archivedMails: Array.isArray(p.archivedMails) ? p.archivedMails.slice(0, 40) : [],
        dismissedFunMails: Array.isArray(p.dismissedFunMails) ? [...p.dismissedFunMails] : [],
        mailReceivedAt: (p.mailReceivedAt && typeof p.mailReceivedAt === 'object') ? { ...p.mailReceivedAt } : {},
        isDevCheatSave: !!p.isDevCheatSave,
        marsVictoryAwarded: !!p.marsVictoryAwarded,
        firstRocketCountdownPlayed: !!p.firstRocketCountdownPlayed,
        lotteryState: p.lotteryState ? { ...p.lotteryState } : { round: 1, ticketsLeft: 3, nextAvailableAt: 0 },
        customization: p.customization ? { ...p.customization, unlockedPaints: [...(p.customization.unlockedPaints || ['default'])], paintPricingVersion: 1 } : null
      },
      grid: {
        destroyedTiles: earthDestroyed,
        exploredTiles: earthExplored,
        marsDestroyedTiles: marsDestroyed,
        marsExploredTiles: marsExplored,
        exploredStamps: (gs.exploredStamps || []).slice(-8000)
      },
      buildings: buildingsData,
      mars: bs && bs.getMarsSaveData ? bs.getMarsSaveData() : null,
      refinery: bs && bs.getRefinerySaveData ? bs.getRefinerySaveData() : null,
      depot: bs && bs.getDepotSaveData ? bs.getDepotSaveData() : null,
      hangar: bs && bs.getHangarSaveData ? bs.getHangarSaveData() : { tier: bs?.hangarTier || 1 },
      subsurfaceStations: bs && bs.getSubsurfaceSaveData ? bs.getSubsurfaceSaveData() : [],
      mission: missionData,
      tutorial: scene.interactiveTutorial ? scene.interactiveTutorial.getSaveData() : null
    };
  }

  static save(scene) {
    if (SaveSystem.isClearing) return;
    const activeId = SaveSystem.getActiveSlotId();
    return SaveSystem.saveToSlot(scene, activeId);
  }

  static saveGame(scene) {
    return SaveSystem.save(scene);
  }

  static saveToSlot(scene, slotId) {
    if (SaveSystem.isClearing || SaveSystem.isLoading) return false;
    if (!scene || !scene.player || !scene.gridSystem) return false;

    const key = SaveSystem.getSlotKey(slotId);

    // Schutz vor Datenverlust: Wenn der letzte Ladevorgang für einen existierenden Spielstand fehlschlug,
    // darf dieser bestehende Spielstand keinesfalls durch ein uninitialisiertes Neuspiel überschrieben werden!
    if (SaveSystem.lastLoadFailed) {
      try {
        const existingRaw = localStorage.getItem(key);
        if (existingRaw) {
          console.warn(`[SaveSystem] Speichern auf Slot ${slotId} blockiert, um bestehende Daten nach Ladefehler zu schützen.`);
          return false;
        }
      } catch (_) {}
    }

    let saveData = null;
    try {
      saveData = SaveSystem.buildSaveDataObject(scene);
      if (!saveData) return false;

      const jsonStr = JSON.stringify(saveData);

      // 1. ZUERST den aktuellen Hauptspielstand schreiben
      try {
        localStorage.setItem(key, jsonStr);
      } catch (writeErr) {
        console.warn(`[SaveSystem] QuotaExceededError beim Speichern auf Slot ${slotId}, bereinige Backups und Kacheln...`, writeErr);
        // Bei QuotaExceeded sofort alle Backups entfernen, um Platz zu schaffen
        try {
          localStorage.removeItem(key + '_backup');
          localStorage.removeItem('deep_miner_save_v1_backup');
          localStorage.removeItem('deep_miner_save_slot_2_backup');
          localStorage.removeItem('deep_miner_save_slot_3_backup');
        } catch (_) {}

        // ExploredTiles im Notfall schonend reduzieren
        if (saveData && saveData.grid) {
          saveData.grid.exploredStamps = [];
          const preserved = new Set(saveData.grid.destroyedTiles || []);
          if (Array.isArray(saveData.grid.exploredTiles)) {
            const recent = saveData.grid.exploredTiles.slice(-10000);
            recent.forEach(k => preserved.add(k));
          }
          saveData.grid.exploredTiles = Array.from(preserved);
        }
        const reducedJson = JSON.stringify(saveData);
        localStorage.setItem(key, reducedJson);
        console.info('[SaveSystem] Speichern nach Quota-Bereinigung erfolgreich!');
      }

      // 2. Rollierendes Backup erst NACH erfolgreichem Hauptspeichern anlegen (nur wenn handlich)
      try {
        if (jsonStr.length < 500000) {
          localStorage.setItem(key + '_backup', jsonStr);
        }
      } catch (_) {}

      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.lastLoadFailed = false;
      return true;
    } catch (err) {
      console.error('Kritischer Fehler beim Speichern auf Slot ' + slotId + ':', err);
      return false;
    }
  }

  static load(scene) {
    const activeId = SaveSystem.getActiveSlotId();
    return SaveSystem.loadSlot(scene, activeId);
  }

  static loadSlot(scene, slotId) {
    if (!scene || !scene.player || !scene.gridSystem) return false;

    // Der aktive Slot wird bereits beim Erstellen der Startseite geladen.
    // Ein erneutes Laden vor dem Startknopf ist daher unnötig.
    if (scene._loadedSlotId === slotId && SaveSystem.hasLoadedSuccessfully) return true;

    const key = SaveSystem.getSlotKey(slotId);
    let raw = null;
    try {
      raw = localStorage.getItem(key);
    } catch (e) {
      console.warn('LocalStorage-Fehler beim Laden von Slot ' + slotId + ':', e);
    }

    let data = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch (parseErr) {
        console.warn(`Hauptspeicherstand für Slot ${slotId} defekt, prüfe Backup...`, parseErr);
      }
    }

    // Wenn Hauptspeicherstand fehlt oder defekt ist, Backup prüfen
    if (!data || !data.player) {
      try {
        const backupRaw = localStorage.getItem(key + '_backup');
        if (backupRaw) {
          const backupData = JSON.parse(backupRaw);
          if (backupData && backupData.player) {
            console.info(`[SaveSystem] Slot ${slotId} erfolgreich aus Backup wiederhergestellt!`);
            data = backupData;
          }
        }
      } catch (_) {}
    }

    if (!data || !data.player) {
      if (!raw) {
        // Frischer, leerer Slot (kein Fehler)
        scene._loadedSlotId = slotId;
        SaveSystem.hasLoadedSuccessfully = true;
        SaveSystem.lastLoadFailed = false;
      } else {
        SaveSystem.lastLoadFailed = true;
      }
      return false;
    }

    SaveSystem.setActiveSlotId(slotId);
    scene._loadedSlotId = slotId;
    const success = SaveSystem.loadData(scene, data, `Slot ${slotId}`);
    if (success) {
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.lastLoadFailed = false;
    } else {
      SaveSystem.lastLoadFailed = true;
    }
    return success;
  }

  static loadData(scene, data, sourceLabel = 'Speicherstand') {
    if (!scene || !scene.player || !scene.gridSystem || !data || !data.player) return false;

    SaveSystem.isLoading = true;
    if (scene) scene.isRestoringState = true;

    try {
      const p = scene.player;
      const gs = scene.gridSystem;
      const bs = scene.baseSystem;
      const ms = scene.missionSystem;

      // Gespeicherten Planeten sofort ermitteln & setzen
      const savedPlanet = data.planet || 'earth';
      scene.currentPlanet = savedPlanet;
      if (gs) gs.currentPlanet = savedPlanet;
      if (bs) bs.currentPlanet = savedPlanet;

      // Gespeicherte Spielerposition vorab erfassen (Standard: Basis an der Oberfläche gx: 15, gy: -1)
      const targetGx = typeof data.player.gx === 'number' ? data.player.gx : 15;
      const targetGy = typeof data.player.gy === 'number' ? data.player.gy : -1;

      // 1. Raster & Welt-Zustand komplett zurücksetzen und neu befüllen
      if (gs.clearAllSprites) {
        gs.clearAllSprites();
      }
      if (!gs.earthTiles) gs.earthTiles = new Map();
      if (!gs.marsTiles) gs.marsTiles = new Map();
      gs.earthTiles.clear();
      gs.marsTiles.clear();
      gs.tiles.clear();
      if (gs.exploredTiles) gs.exploredTiles.clear();
      if (gs.destroyedTiles) gs.destroyedTiles.clear();
      gs.exploredStamps = [];
      gs.fogDirty = true;
      gs.fogBufferReady = false;
      gs.lastCamX = null;
      gs.lastCamY = null;
      gs.lastPlayerX = null;
      gs.lastPlayerY = null;

      const rawEarthDestroyed = (data.grid && Array.isArray(data.grid.destroyedTiles)) ? data.grid.destroyedTiles : [];
      const rawEarthExplored = (data.grid && Array.isArray(data.grid.exploredTiles)) ? data.grid.exploredTiles : [];
      const rawMarsDestroyed = (data.grid && Array.isArray(data.grid.marsDestroyedTiles)) ? data.grid.marsDestroyedTiles : [];
      const rawMarsExplored = (data.grid && Array.isArray(data.grid.marsExploredTiles)) ? data.grid.marsExploredTiles : [];

      gs.earthDestroyedTiles = new Set(rawEarthDestroyed);
      gs.earthExploredTiles = new Set(rawEarthExplored);
      gs.marsDestroyedTiles = new Set(rawMarsDestroyed);
      gs.marsExploredTiles = new Set(rawMarsExplored);

      // Earth-Tiles mit zerstörten/abgebauten Kacheln vorbefüllen
      rawEarthDestroyed.forEach((key) => {
        const parts = key.split(',');
        const tgx = parseInt(parts[0], 10);
        const tgy = parseInt(parts[1], 10);
        if (tgy === 0 && (tgx < MINE_ENTRANCE_GX_START || tgx > MINE_ENTRANCE_GX_END)) return;
        gs.earthTiles.set(key, {
          type: TILE_TYPES.EMPTY,
          ore: null,
          hp: 0,
          maxHp: 0,
          indestructible: false,
          explored: true
        });
      });

      // Mars-Tiles mit zerstörten/abgebauten Kacheln vorbefüllen
      rawMarsDestroyed.forEach((key) => {
        const parts = key.split(',');
        const tgx = parseInt(parts[0], 10);
        const tgy = parseInt(parts[1], 10);
        if (tgy === 0 && (tgx < MINE_ENTRANCE_GX_START || tgx > MINE_ENTRANCE_GX_END)) return;
        gs.marsTiles.set(key, {
          type: TILE_TYPES.EMPTY,
          ore: null,
          hp: 0,
          maxHp: 0,
          indestructible: false,
          explored: true
        });
      });

      // Aufgedeckte Kacheln für beide Planeten markieren
      rawEarthExplored.forEach((key) => {
        const t = gs.earthTiles.get(key);
        if (t) t.explored = true;
      });
      rawMarsExplored.forEach((key) => {
        const t = gs.marsTiles.get(key);
        if (t) t.explored = true;
      });

      // Aktive Zeiger auf den aktuellen Planeten ausrichten
      if (savedPlanet === 'mars') {
        gs.tiles = gs.marsTiles;
        gs.destroyedTiles = gs.marsDestroyedTiles;
        gs.exploredTiles = gs.marsExploredTiles;
      } else {
        gs.tiles = gs.earthTiles;
        gs.destroyedTiles = gs.earthDestroyedTiles;
        gs.exploredTiles = gs.earthExploredTiles;
      }



      p.cash = typeof data.player.cash === 'number' ? data.player.cash : 0;
      if (p.cash === 60 && (p.highestDepthReached || 0) <= 0 && (!data.player.stats || (data.player.stats.totalTilesMined || 0) === 0)) {
        p.cash = 0;
      }
      p.level = data.player.level || 1;
      p.xp = data.player.xp || 0;
      p.xpNeeded = data.player.xpNeeded || 350;
      p.highestDepthReached = data.player.highestDepthReached || 0;

      p.tankTier = data.player.tankTier || 1;
      p.researchedTankTier = data.player.researchedTankTier || p.tankTier;
      if (p.upgradeTank) {
        p.upgradeTank(p.tankTier);
      }
      const rawSavedFuel = typeof data.player.fuel === 'number' ? data.player.fuel : p.maxFuel;
      p.fuel = (p.tankTier === 1 && rawSavedFuel >= 39.5) ? p.maxFuel : Math.min(p.maxFuel, rawSavedFuel);
      p.batteryTier = data.player.batteryTier || 1;

      p.hullTier = data.player.hullTier || 1;
      p.researchedHullTier = data.player.researchedHullTier || p.hullTier;
      if (p.upgradeHull) {
        p.upgradeHull(p.hullTier);
      }

      p.drillTier = data.player.drillTier || 1;
      p.researchedDrillTier = data.player.researchedDrillTier || p.drillTier;
      const parsedPower = parseFloat(data.player.drillPower);
      p.drillPower = (!isNaN(parsedPower) && parsedPower > 0) ? parsedPower : (DRILL_DPS[(p.drillTier || 1) - 1] || 38);
      if (p.updateDrillTexture) {
        p.updateDrillTexture();
      }

      p.engineTier = data.player.engineTier || 1;
      p.researchedEngineTier = data.player.researchedEngineTier || p.engineTier;
      if (p.upgradeEngine) {
        p.upgradeEngine(p.engineTier);
      }

      p.cargoTier = data.player.cargoTier || 1;
      p.researchedCargoTier = data.player.researchedCargoTier || p.cargoTier;
      if (p.upgradeCargo) {
        p.upgradeCargo(p.cargoTier);
      }
      p.cargo = Array.isArray(data.player.cargo) ? [...data.player.cargo] : [];

      p.sensorTier = data.player.sensorTier || 1;
      p.researchedSensorTier = data.player.researchedSensorTier || p.sensorTier;
      const sensorData = SENSOR_TIERS[p.sensorTier - 1] || SENSOR_TIERS[0];
      p.sensorRadius = sensorData.radius || 1.8;

      p.discoveredOres = new Set(data.player.discoveredOres && data.player.discoveredOres.length ? data.player.discoveredOres : []);
      if (Array.isArray(data.player.cargo)) {
        data.player.cargo.forEach(c => {
          const oreType = typeof c === 'string' ? c : c?.type;
          if (oreType) p.discoveredOres.add(oreType);
        });
      }
      if (data.depot?.ores) {
        Object.keys(data.depot.ores).forEach(ore => {
          if (data.depot.ores[ore] > 0) p.discoveredOres.add(ore);
        });
      }
      p.discoveredProducts = new Set(data.player.discoveredProducts && data.player.discoveredProducts.length ? data.player.discoveredProducts : []);
      p.discoveredSpecialTiles = new Set(Array.isArray(data.player.discoveredSpecialTiles) ? data.player.discoveredSpecialTiles : []);
      p.seenGeologistQuests = new Set(Array.isArray(data.player.seenGeologistQuests) ? data.player.seenGeologistQuests : []);
      p.geologistQuestCounts = (data.player.geologistQuestCounts && typeof data.player.geologistQuestCounts === 'object') ? { ...data.player.geologistQuestCounts } : {};
      p.completedMarsGeologistQuestIds = new Set(Array.isArray(data.player.completedMarsGeologistQuestIds) ? data.player.completedMarsGeologistQuestIds : []);
      p.waterSamples = typeof data.player.waterSamples === 'number' ? data.player.waterSamples : 0;
      p.hasFlownToMars = !!data.player.hasFlownToMars || savedPlanet === 'mars' || data.planet === 'mars';

      p.hull = Math.min(p.maxHull, typeof data.player.hull === 'number' ? data.player.hull : p.maxHull);
      p.name = data.player.name || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_player_name')) || 'Fahrer';
      p.firstRescueUsed = typeof data.player.firstRescueUsed === 'boolean'
        ? data.player.firstRescueUsed
        : (typeof data.player.freeRescues === 'number' ? data.player.freeRescues <= 0 : false);
      p.freeRescues = p.firstRescueUsed ? 0 : 1;
      p.activeInsurance = data.player.activeInsurance || null;
      p.archivedMails = Array.isArray(data.player.archivedMails) ? data.player.archivedMails : [];
      p.dismissedFunMails = Array.isArray(data.player.dismissedFunMails) ? [...data.player.dismissedFunMails] : [];
      p.mailReceivedAt = (data.player.mailReceivedAt && typeof data.player.mailReceivedAt === 'object') ? { ...data.player.mailReceivedAt } : {};
      p.isDevCheatSave = !!data.player.isDevCheatSave;
      p.marsVictoryAwarded = !!data.player.marsVictoryAwarded;
      p.firstRocketCountdownPlayed = !!data.player.firstRocketCountdownPlayed;
      p.lotteryState = data.player.lotteryState && typeof data.player.lotteryState === 'object'
        ? {
            round: Math.max(1, Number(data.player.lotteryState.round) || 1),
            ticketsLeft: Math.max(0, Math.min(3, Number(data.player.lotteryState.ticketsLeft ?? 3))),
            nextAvailableAt: Number(data.player.lotteryState.nextAvailableAt) || 0
          }
        : { round: 1, ticketsLeft: 3, nextAvailableAt: 0 };
      if (data.player.customization) {
        const savedPaint = data.player.customization.paint || 'default';
        const hasPricingMigration = Number(data.player.customization.paintPricingVersion) >= 1;
        const migratedUnlocked = hasPricingMigration && Array.isArray(data.player.customization.unlockedPaints)
          ? [...new Set(['default', ...data.player.customization.unlockedPaints])]
          : [...new Set(['default', savedPaint])];
        p.customization = {
          paint: savedPaint,
          unlockedPaints: migratedUnlocked,
          paintPricingVersion: 1,
          lightStyle: data.player.customization.lightStyle || 'halogen',
          callsign: data.player.customization.callsign || 'VEIN-01',
          tabletTheme: data.player.customization.tabletTheme || 'orange'
        };
      }
      p.applyCustomization?.();
      p.isGameOver = !!data.player.isGameOver;

      p.components = { ...(data.player.components || {}) };
      p.factoryProducts = { ...(data.player.factoryProducts || {}) };
      p.hasPurchasedDynamite = !!data.player.hasPurchasedDynamite;
      p.researchedTnt = typeof data.player.researchedTnt === 'number' ? data.player.researchedTnt : 0;
      p.researchedEmergency = typeof data.player.researchedEmergency === 'number' ? data.player.researchedEmergency : 0;
      p.researchedStationFuel = data.player.researchedStationFuel || 0;
      p.researchedStationTube = data.player.researchedStationTube || 0;
      p.researchedRepeater = Math.max(1, Number(data.player.researchedRepeater) || 1);
      p.marsResearch = { ...(p.marsResearch || {}), ...(data.player.marsResearch || {}) };

      const dynamiteCount = Math.max(0, Number(data.player.gadgets?.dynamite) || 0);
      const fuelCanisterCount = Math.max(0, Number(data.player.gadgets?.fuel_canister) || 0);
      const repairKitCount = Math.max(0, Number(data.player.gadgets?.repair_kit) || 0);
      const repeaterCount = Math.max(0, Number(data.player.gadgets?.vein_repeater) || 0);

      p.gadgets = {
        dynamite: dynamiteCount,
        fuel_canister: fuelCanisterCount,
        repair_kit: repairKitCount,
        vein_repeater: repeaterCount,
        tube_s1: data.player.gadgets?.tube_s1 ?? 0,
        tube_s2: data.player.gadgets?.tube_s2 ?? 0,
        tube_s3: data.player.gadgets?.tube_s3 ?? 0,
        fuel_s1: data.player.gadgets?.fuel_s1 ?? 0,
        fuel_s2: data.player.gadgets?.fuel_s2 ?? 0,
        fuel_s3: data.player.gadgets?.fuel_s3 ?? 0
      };

      // Abgebaute Kacheln unter Tage zählen (ohne Oberflächenkacheln gy <= 0)
      const destroyedCount = Array.isArray(data.grid?.destroyedTiles)
        ? data.grid.destroyedTiles.filter(k => {
            const gy = parseInt(k.split(',')[1], 10);
            return gy > 0;
          }).length
        : 0;
      const savedTilesMined = typeof data.player.stats?.totalTilesMined === 'number'
        ? data.player.stats.totalTilesMined
        : 0;

      // Kacheln abgebaut ermitteln: Niemals Schachttiefe hineinmischen!
      // Wenn der Wert durch den alten Tiefen-Bug künstlich auf 500 aufgebläht war,
      // mit den tatsächlich in der Welt zerstörten Kacheln korrigieren.
      let resolvedTilesMined = destroyedCount;
      if (destroyedCount === 0 && savedTilesMined > 0 && (!data.grid || !Array.isArray(data.grid.destroyedTiles))) {
        resolvedTilesMined = savedTilesMined;
      }

      const resolvedOresMined = { ...(data.player.stats?.totalOresMined || {}) };
      // Plausibilitäts-Abgleich mit vorhandenem Cargo & Depot
      if (Array.isArray(data.player.cargo)) {
        data.player.cargo.forEach(ore => {
          const k = typeof ore === 'string' ? ore : ore?.type;
          if (k) resolvedOresMined[k] = Math.max(resolvedOresMined[k] || 0, 1);
        });
      }
      if (data.depot && data.depot.ores) {
        Object.entries(data.depot.ores).forEach(([ore, count]) => {
          if (count > 0) {
            resolvedOresMined[ore] = Math.max(resolvedOresMined[ore] || 0, count);
          }
        });
      }

      p.stats = {
        totalTilesMined: resolvedTilesMined,
        totalOresMined: resolvedOresMined,
        totalCashEarned: typeof data.player.stats?.totalCashEarned === 'number'
          ? Math.max(data.player.stats.totalCashEarned, p.cash || 0)
          : (p.cash || 0),
        missionsCompleted: data.player.stats?.missionsCompleted || 0,
        researchCompleted: data.player.stats?.researchCompleted || 0,
        cachesOpened: data.player.stats?.cachesOpened || 0,
        fossilsByType: { ...(data.player.stats?.fossilsByType || {}) },
        tntDetonated: data.player.stats?.tntDetonated || 0,
        sonarPings: data.player.stats?.sonarPings || 0,
        playTimeSeconds: Math.floor(data.player.stats?.playTimeSeconds || 0)
      };

      // Spielerposition & Bewegungszustand absolut sauber synchronisieren
      p.gx = targetGx;
      p.gy = targetGy;
      p.x = p.gx * TILE_SIZE + TILE_SIZE / 2;
      p.y = (p.gy <= -1) ? -16 : (p.gy * TILE_SIZE + TILE_SIZE / 2);
      p.moveTargetGx = targetGx;
      p.moveTargetGy = targetGy;
      p.moveTargetX = p.x;
      p.moveTargetY = p.y;
      p.state = 'idle';
      if (scene.tweens && p.sprite) {
        scene.tweens.killTweensOf(p.sprite);
      }
      // WICHTIG: Zuerst das Sprite auf die gespeicherte Position setzen, BEVOR syncAttachments aufgerufen wird!
      if (p.sprite) {
        p.sprite.setPosition(p.x, p.y);
        p.sprite.setAlpha(1);
        p.sprite.setVisible(true);
      }
      p.syncAttachments?.();
      p.updateDrillTexture?.();
      p._lastEmittedDepth = -1;
      p.highestDepthReached = Math.max(p.highestDepthReached || 0, Math.floor(targetGy));
      if (typeof data.player.workLightEnabled === 'boolean') {
        p.workLightEnabled = data.player.workLightEnabled;
      } else if (typeof data.player.headlightsEnabled === 'boolean') {
        p.workLightEnabled = data.player.headlightsEnabled;
      } else if (typeof data.player.frontLightEnabled === 'boolean') {
        p.workLightEnabled = data.player.frontLightEnabled;
      } else {
        p.workLightEnabled = true;
      }
      p.frontLightEnabled = p.workLightEnabled;
      p.rearLightEnabled = p.workLightEnabled;
      if (typeof data.player.lightIntensity === 'number') {
        p.lightIntensity = data.player.lightIntensity;
      } else {
        p.lightIntensity = 0.85;
      }
      if (typeof data.player.directionLockEnabled === 'boolean') {
        p.directionLockEnabled = data.player.directionLockEnabled;
      } else {
        p.directionLockEnabled = true;
      }
      if (typeof data.player.autoDrillEnabled === 'boolean') {
        p.autoDrillEnabled = data.player.autoDrillEnabled;
      } else {
        p.autoDrillEnabled = true;
      }
      p.updateHeadlightVisibility?.();
      if (p.scannerRing) p.scannerRing.setPosition(p.x, p.y);

      if (scene.cameras && scene.cameras.main && p.sprite) {
        scene.cameras.main.centerOn(p.sprite.x, p.sprite.y);
        scene.cameras.main.startFollow(p.sprite, false, 1, 1);
        if (scene.setupCamera) {
          scene.setupCamera();
        }
      }

      // 3. Gebäude-Ausbau
      if (bs) {
        if (bs.purchasableBuildings) {
          bs.purchasableBuildings.forEach((pb) => {
            const savedB = (data.buildings || []).find(b => b.id === pb.id);
            const isBuilt = savedB ? !!savedB.isBuilt : false;
            pb.isBuilt = isBuilt;
            pb.tier = Math.max(1, Math.min(3, Number(savedB?.tier) || 1));
            pb.storedOres = savedB?.storedOres || [];
            pb.accumulatedCash = savedB?.accumulatedCash || 0;
            if (pb.id === 'drone_hangar') {
              pb.targetOre = savedB?.targetOre || 'auto';
              pb.autoTransfer = !!savedB?.autoTransfer;
              pb.coalTarget = savedB?.coalTarget === 'factory' ? 'factory' : 'depot';
            }
            if (pb.id === 'powerplant') {
              pb.powerMode = ['factory', 'drones', 'grid'].includes(savedB?.powerMode) ? savedB.powerMode : 'grid';
            }
            if (pb.sprite) {
              pb.sprite.setTexture(isBuilt ? pb.spriteKey : 'building_plot');
              pb.sprite.setAlpha(isBuilt ? 1.0 : 0.85);
            }
            if (pb.textLabel) {
              const isLocked = pb.levelReq && (bs.player?.level || 1) < pb.levelReq;
              const tierStr = isBuilt && pb.tier > 1 ? ` Lvl ${pb.tier}` : '';
              let labelText = isBuilt ? `${pb.label || pb.title}${tierStr}` : `BAUPLATZ: ${pb.label || pb.title}`;
              let textColor = isBuilt ? '#ffffff' : '#fb923c';
              if (isLocked && !isBuilt) {
                labelText = `🔒 SPERRGEBIET (ab Level ${pb.levelReq})`;
                textColor = '#94a3b8';
              }
              pb.textLabel.setText(labelText);
              pb.textLabel.setColor(textColor);
            }
          });
          bs.updatePurchasableBuildingLabels?.();
        }

        if (data.refinery && bs.loadRefinerySaveData) {
          bs.loadRefinerySaveData(data.refinery);
        } else if (bs.refinery) {
          bs.refinery.tier = 1;
          bs.refinery.activeProcesses = [];
          bs.refinery.completedItems = [];
        }

        if (data.depot && bs.loadDepotSaveData) {
          bs.loadDepotSaveData(data.depot);
        } else if (bs.depot) {
          bs.depot.tier = 1;
          bs.depot.capacity = 10;
          bs.depot.ores = {};
          bs.depot.products = {};
        }

        if (data.hangar && bs.loadHangarSaveData) {
          bs.loadHangarSaveData(data.hangar);
        } else if (bs) {
          bs.hangarTier = data.hangar?.tier || 1;
          bs.updateHangarBuildingLabel?.();
          bs.updateBuildingVisuals?.();
        }

        if (data.subsurfaceStations && bs.loadSubsurfaceSaveData) {
          bs.loadSubsurfaceSaveData(data.subsurfaceStations);
        }

        if (data.mars && bs.loadMarsSaveData) {
          bs.loadMarsSaveData(data.mars);
        }

        if (bs) {
          bs.setPlanet(savedPlanet);
        }
        scene.createSkyAndSurface?.();

        bs.updateBuildingVisuals?.();
        bs.updateSurfaceVisuals?.();
      }

      // 4. Missionsfortschritt
      if (ms && data.mission) {
        if (typeof ms.restoreSavedMissions === 'function') {
          ms.restoreSavedMissions(data.mission);
        } else {
          const found = MISSION_POOL.find(m => m.id === data.mission.id);
          if (found) {
            ms.activeMission = found;
            ms.progress = data.mission.progress || 0;
            ms.isCompleted = !!data.mission.isCompleted;
            scene.events.emit('mission_updated', ms.getMissionStatus());
          }
        }
      }

      // 4b. Interaktives Tutorial wiederherstellen (alte Saves ohne Feld gelten als erledigt)
      if (scene.interactiveTutorial && typeof scene.interactiveTutorial.loadSaveData === 'function') {
        scene.interactiveTutorial.loadSaveData(data.tutorial);
      }

      // Eventuell aktive Sounds sofort stoppen
      try {
        if (typeof soundFx !== 'undefined' && soundFx) {
          soundFx.stopAllLoops?.();
        }
      } catch (_) {}

      // HUD synchronisieren
      try {
        if (scene.hud) {
          scene.hud._lastDepth = -1;
          scene.hud.update();
        }
      } catch (hudErr) {
        console.warn('HUD-Update beim Laden übersprungen:', hudErr);
      }

      // Viewport & Nebel sofort frisch für neue Position & Spielstand rendern
      try {
        gs.fogDirty = true;
        gs.fogBufferReady = false;
        if (scene.cameras && scene.cameras.main) {
          if (scene.setupCamera) {
            scene.setupCamera();
          }
          gs.updateViewport(scene.cameras.main, p);
        }
      } catch (vpErr) {
        console.warn('Viewport-Update beim Laden übersprungen:', vpErr);
      }

      try {
        scene.events.emit('notify', `💾 ${sourceLabel} erfolgreich geladen!`);
      } catch (_) {}

      // Offline-Schichtbericht: Wenn Spieler >= 60s weg war (kein Dev-Preset), Offline-Erträge verbuchen & anzeigen
      try {
        const savedTs = Number(data.timestamp || 0);
        const offlineSec = savedTs > 0 ? Math.floor((Date.now() - savedTs) / 1000) : 0;
        const isDevPreset = String(sourceLabel || '').includes('🛠️');
        if (offlineSec >= 60 && !isDevPreset && bs && p && !p.isGameOver) {
          const earthFinished = typeof bs.processRefinery === 'function' ? (bs.processRefinery(Date.now()) || 0) : 0;
          const marsFinished = typeof bs.processMarsFactory === 'function' ? (bs.processMarsFactory(Date.now()) || 0) : 0;

          // Geothermie-Kraftwerk Offline-Ertrag (50% Effizienz, max. 3 Std. gekappt)
          let ppCash = 0;
          const pp = bs.purchasableBuildings?.find(b => b.id === 'powerplant');
          if (pp && pp.isBuilt) {
            const curTier = Math.max(1, Math.min(3, pp.tier || 1));
            const tierCfg = bs.getPurchasableBuildingTierData?.('powerplant', curTier);
            const baseIncome = tierCfg?.cashPerTick || (curTier === 1 ? 90 : curTier === 2 ? 210 : 420);
            const mode = pp.powerMode || 'grid';
            const perTick = mode === 'grid' ? baseIncome : Math.round(baseIncome * 0.5);
            const offlineTicks = Math.min(1350, Math.floor(offlineSec / 8));
            ppCash = Math.round(offlineTicks * perTick * 0.5);
            if (ppCash > 0) {
              p.cash += ppCash;
              if (p.stats) p.stats.totalCashEarned = (p.stats.totalCashEarned || 0) + ppCash;
              pp.accumulatedCash = (pp.accumulatedCash || 0) + ppCash;
            }
          }

          // Drohnen-Hangar Offline-Lieferungen (max. 25 Erze in Depot aus entdeckten Erd-Erzen)
          let droneOresAdded = 0;
          const dh = bs.purchasableBuildings?.find(b => b.id === 'drone_hangar');
          if (dh && dh.isBuilt && bs.depot && bs.depot.ores) {
            const tier = Math.max(1, Math.min(3, dh.tier || 1));
            const desiredUnits = Math.min(25, Math.floor((offlineSec / 45) * tier));
            if (desiredUnits > 0) {
              const curTotal = Object.values(bs.depot.ores).reduce((a, b) => a + (b || 0), 0);
              const maxCap = bs.getDepotCapacity ? bs.getDepotCapacity() : 500;
              const freeSpace = Math.max(0, maxCap - curTotal);
              const toAdd = Math.min(desiredUnits, freeSpace);
              if (toAdd > 0) {
                const discovered = Array.from(p.discoveredOres || []).filter(k =>
                  ['coal', 'copper', 'iron', 'tin', 'silver', 'gold', 'emerald', 'sapphire', 'ruby', 'diamond'].includes(k)
                );
                const pool = discovered.length > 0 ? discovered : ['coal', 'copper'];
                for (let i = 0; i < toAdd; i++) {
                  const oreKey = pool[i % pool.length];
                  bs.depot.ores[oreKey] = (bs.depot.ores[oreKey] || 0) + 1;
                }
                droneOresAdded = toAdd;
              }
            }
          }

          if ((earthFinished + marsFinished + ppCash + droneOresAdded) > 0) {
            scene.hud?.update?.(true);
            setTimeout(() => {
              scene.hud?.showOfflineShiftReport?.({
                offlineSec,
                earthFinished,
                marsFinished,
                ppCash,
                droneOresAdded
              });
            }, 650);
          }
        }
      } catch (offlineErr) {
        console.warn('Offline-Schichtbericht übersprungen:', offlineErr);
      }

      // Falls beim Speichern ein Game-Over aktiv war, prüfen ob der Admin in Supabase freigeschaltet hat
      if (p.isGameOver) {
        LeaderboardService.checkGameOver(p.name).then(isStillGameOver => {
          if (isStillGameOver === false) {
            p.isGameOver = false;
            SaveSystem.save(scene);
            if (scene.playRescueCutscene) {
              scene.playRescueCutscene('Bergung erfolgreich');
            } else {
              p.teleportToSurface('Bergung erfolgreich');
            }
          } else if (scene.rescueModal) {
            scene.rescueModal.open();
          }
        }).catch(() => {
          if (scene.rescueModal) scene.rescueModal.open();
        });
      }

      return true;
    } catch (err) {
      console.warn('Fehler beim Einspielen von Daten:', err);
      return false;
    } finally {
      SaveSystem.isLoading = false;
      if (scene) scene.isRestoringState = false;
    }
  }

  static deleteSlot(slotId) {
    try {
      const key = SaveSystem.getSlotKey(slotId);
      localStorage.removeItem(key);
      localStorage.removeItem(key + '_backup');
      return true;
    } catch (e) {
      console.warn(e);
      return false;
    }
  }

  static _fnv1aWithSalt(bytes) {
    // 32-bit FNV-1a Prüfsumme über Nutzdaten + VEIN-Salt (erkennt Manipulationen & abgeschnittene Codes)
    let hash = 0x811c9dc5;
    const salt = 'VEIN#B4S3-2026!K3Y';
    for (let i = 0; i < bytes.length; i++) {
      hash ^= bytes[i];
      hash = Math.imul(hash, 0x01000193);
    }
    for (let i = 0; i < salt.length; i++) {
      hash ^= salt.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  static _xorStream(bytes, seed) {
    // Deterministischer Mulberry32-Schlüsselstrom (synchron, plattformunabhängig, WebView-kompatibel)
    const out = new Uint8Array(bytes.length);
    let a = (seed ^ 0x5645494e) >>> 0;
    for (let i = 0; i < bytes.length; i++) {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      const keyByte = ((t ^ (t >>> 14)) >>> 0) & 0xff;
      out[i] = bytes[i] ^ keyByte;
    }
    return out;
  }

  static _bytesToBase64Url(bytes) {
    // Chunked Konvertierung verhindert Stack-Overflow bei großen Spielständen
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const sub = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, sub);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  static _base64UrlToBytes(b64url) {
    const clean = String(b64url || '').replace(/\s+/g, '');
    let b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  static encodeSaveCode(jsonStrOrObj) {
    const jsonStr = typeof jsonStrOrObj === 'string' ? jsonStrOrObj : JSON.stringify(jsonStrOrObj);
    const plainBytes = new TextEncoder().encode(jsonStr);
    const checksum = SaveSystem._fnv1aWithSalt(plainBytes);
    const cipherBytes = SaveSystem._xorStream(plainBytes, checksum);

    const packed = new Uint8Array(4 + cipherBytes.length);
    packed[0] = (checksum >>> 24) & 0xff;
    packed[1] = (checksum >>> 16) & 0xff;
    packed[2] = (checksum >>> 8) & 0xff;
    packed[3] = checksum & 0xff;
    packed.set(cipherBytes, 4);

    return `VEIN1:${SaveSystem._bytesToBase64Url(packed)}`;
  }

  static decodeSaveCode(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) {
      throw new Error('Leerer Spielstand-Code.');
    }

    // Abwärtskompatibilität: Unverschlüsselte Legacy-.json-Dateien weiterhin akzeptieren
    if (trimmed.startsWith('{')) {
      const data = JSON.parse(trimmed);
      if (!data || !data.player) {
        throw new Error('Ungültiges JSON-Spielstand-Format.');
      }
      return { data, jsonStr: trimmed };
    }

    if (!trimmed.startsWith('VEIN1:')) {
      throw new Error('Unbekanntes Format. Erwartet wird ein VEIN1-Code oder eine .vein/.json-Datei.');
    }

    const payloadB64 = trimmed.slice(6);
    const packed = SaveSystem._base64UrlToBytes(payloadB64);
    if (packed.length < 6) {
      throw new Error('Spielstand-Code ist beschädigt oder abgeschnitten.');
    }

    const expectedChecksum = (
      ((packed[0] << 24) >>> 0) |
      (packed[1] << 16) |
      (packed[2] << 8) |
      packed[3]
    ) >>> 0;

    const cipherBytes = packed.subarray(4);
    const plainBytes = SaveSystem._xorStream(cipherBytes, expectedChecksum);
    const actualChecksum = SaveSystem._fnv1aWithSalt(plainBytes);

    if (actualChecksum !== expectedChecksum) {
      throw new Error('Prüfsumme fehlerhaft – Code wurde verändert oder unvollständig kopiert.');
    }

    const jsonStr = new TextDecoder().decode(plainBytes);
    const data = JSON.parse(jsonStr);
    if (!data || !data.player) {
      throw new Error('Ungültiger Spielstand-Inhalt.');
    }
    return { data, jsonStr };
  }

  static exportSlotJSON(slotId) {
    const key = SaveSystem.getSlotKey(slotId);
    return localStorage.getItem(key) || null;
  }

  static exportSlotEncrypted(slotId, scene = null) {
    if (scene && SaveSystem.getActiveSlotId() === slotId) {
      try { SaveSystem.save(scene); } catch (_) {}
    }
    const json = SaveSystem.exportSlotJSON(slotId);
    if (!json) return null;
    return SaveSystem.encodeSaveCode(json);
  }

  static importSlotJSON(scene, slotId, rawStr) {
    try {
      const { data, jsonStr } = SaveSystem.decodeSaveCode(rawStr);
      const key = SaveSystem.getSlotKey(slotId);
      localStorage.setItem(key, jsonStr);
      SaveSystem.setActiveSlotId(slotId);
      return SaveSystem.loadData(scene, data, `Importierter Slot ${slotId}`);
    } catch (err) {
      console.warn('Import fehlgeschlagen:', err);
      return false;
    }
  }

  static clear() {
    SaveSystem.isClearing = true;
    try {
      const activeKey = SaveSystem.getSlotKey(SaveSystem.getActiveSlotId());
      localStorage.removeItem(activeKey);
      localStorage.removeItem(activeKey + '_backup');
      localStorage.removeItem('vein_factory_guide_done');
    } catch (e) {
      console.warn(e);
    }
  }

  static resetToNewGame(scene) {
    if (!scene) return;
    SaveSystem.isClearing = true;

    // 1. Storage des aktiven Slots leeren
    try {
      const activeKey = SaveSystem.getSlotKey(SaveSystem.getActiveSlotId());
      localStorage.removeItem(activeKey);
      localStorage.removeItem(activeKey + '_backup');
      localStorage.removeItem('vein_factory_guide_done');
    } catch (e) {
      console.warn(e);
    }

    // 2. Spieler komplett auf saubere Standardwerte (alle Tiers 1, keine Forschungen) zurücksetzen
    if (scene.player && typeof scene.player.resetToDefault === 'function') {
      scene.player.resetToDefault();
    }

    // 3. GridSystem komplett leeren (frische unberührte Welt auf der Erde)
    scene.currentPlanet = 'earth';
    if (scene.gridSystem) {
      const gs = scene.gridSystem;
      gs.currentPlanet = 'earth';
      gs.tiles.clear();
      if (gs.destroyedTiles) gs.destroyedTiles.clear();
      if (gs.exploredTiles) gs.exploredTiles.clear();
      if (gs.exploredStamps) gs.exploredStamps = [];
      gs.earthTiles = gs.tiles;
      gs.earthDestroyedTiles = gs.destroyedTiles;
      gs.earthExploredTiles = gs.exploredTiles;
      gs.marsTiles = new Map();
      gs.marsDestroyedTiles = new Set();
      gs.marsExploredTiles = new Set();
      if (gs.clearAllSprites) gs.clearAllSprites();
      gs.fogDirty = true;
      gs.fogBufferReady = false;
      gs.lastCamX = null;
      gs.lastCamY = null;
    }

    // 4. BaseSystem (Hangar, Depot, Fabrik, Gebäude, Stationen) zurücksetzen
    if (scene.baseSystem && typeof scene.baseSystem.resetToDefault === 'function') {
      scene.baseSystem.resetToDefault();
    }

    // 5. MissionSystem zurücksetzen
    if (scene.missionSystem && typeof scene.missionSystem.resetAll === 'function') {
      scene.missionSystem.resetAll();
    }

    // 6. Kamera, Rekordmarken & HUD zurücksetzen
    scene._lastSubmittedLeaderboardDepth = 0;
    if (typeof scene.setupCamera === 'function') {
      scene.setupCamera();
    }
    if (scene.hud) {
      scene.hud._lastDepth = -1;
      if (typeof scene.hud.update === 'function') {
        scene.hud.update();
      }
    }
    if (scene.gridSystem && scene.cameras?.main && scene.player) {
      scene.gridSystem.updateViewport(scene.cameras.main, scene.player);
    }

    SaveSystem.isClearing = false;
    SaveSystem.hasLoadedSuccessfully = true;
    SaveSystem.lastLoadFailed = false;

    // 7. Sauberen Anfangsspielstand sofort abspeichern
    SaveSystem.save(scene);
  }

  // =========================================================
  // ENTWICKLERMODUS: PRESET GENERATOR
  // Erstellt fiktiven, detailgetreuen Spielfortschritt inklusive
  // abgebauter Erde & Schächte, passender Upgrades, Geld & Inventar
  // =========================================================
  static createDevPreset(presetType) {
    const now = Date.now();

    if (presetType === 'early') {
      // 🟢 Early-Game: Tiefe ~85m, Schieferzone, Tier-2-Upgrades
      const maxDepth = 85;
      const branches = [
        { startGy: 11, endGy: 13, minGx: 13, maxGx: 26 }, // Kohle-Flöz
        { startGy: 25, endGy: 27, minGx: 14, maxGx: 28 }, // Kupfer-Stollen
        { startGy: 43, endGy: 45, minGx: 12, maxGx: 25 }, // Erstes Eisen-Abbaugebiet
        { startGy: 63, endGy: 65, minGx: 15, maxGx: 27 }, // Schiefer-Suchstollen
        { startGy: 79, endGy: 81, minGx: 16, maxGx: 25 }  // Zinn-Kammer am Grund
      ];
      const gridData = SaveSystem.generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 4,
          xp: 450,
          xpNeeded: 900,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 70,
          maxFuel: 70,
          fuelEfficiency: 1.12,
          tankTier: 2,
          researchedTankTier: 2,
          batteryTier: 1,
          hull: 90,
          maxHull: 90,
          hullTier: 2,
          researchedHullTier: 2,
          drillPower: 52,
          drillTier: 2,
          researchedDrillTier: 2,
          engineTier: 2,
          researchedEngineTier: 2,
          discoveredOres: ['coal', 'copper', 'iron', 'tin'],
          discoveredProducts: ['bar_coal', 'bar_copper', 'bar_iron', 'steel_beam', 'bronze_ingot', 'iron_tube', 'microprocessor'],
          maxCargo: 18,
          cargoTier: 2,
          researchedCargoTier: 2,
          cargo: ['coal', 'coal', 'copper', 'iron'],
          components: { iron_tube: 2, microprocessor: 1 },
          factoryProducts: { steel_beam: 2, bronze_ingot: 1 },
          sensorTier: 2,
          researchedSensorTier: 2,
          sensorRadius: 2.4,
          freeRescues: 3,
          researchedTnt: 1,
          gadgets: { dynamite: 5, fuel_canister: 3, repair_kit: 3 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['coal', 'copper'], accumulatedCash: 350 },
          { id: 'powerplant', isBuilt: false }
        ],
        refinery: {
          tier: 1,
          activeProcesses: [],
          completedItems: [{ id: 'bar_iron', name: 'Eisen-Barren', value: 88, timestamp: now - 5000 }]
        },
        depot: {
          tier: 2,
          capacity: 25,
          ores: { coal: 8, copper: 6, iron: 4, tin: 2 },
          products: { bar_coal: 4, bar_copper: 3, steel_beam: 2 }
        },
        hangar: {
          tier: 1
        },
        mission: {
          id: 'tier2_iron_strike',
          progress: 2,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'mine_coal_depth']
        }
      };
    } else if (presetType === 'mid') {
      // 🟡 Mid-Game: Tiefe ~360m, Granit & Gold, Tier-5-Laser, Fabrik Stufe 3
      const maxDepth = 360;
      const branches = [
        { startGy: 13, endGy: 15, minGx: 12, maxGx: 26 },
        { startGy: 27, endGy: 29, minGx: 10, maxGx: 28 },
        { startGy: 46, endGy: 48, minGx: 11, maxGx: 27 },
        { startGy: 71, endGy: 73, minGx: 9, maxGx: 29 },
        { startGy: 116, endGy: 118, minGx: 8, maxGx: 30 }, // Schiefer-Großstollen
        { startGy: 151, endGy: 153, minGx: 12, maxGx: 29 }, // Silber-Flöz
        { startGy: 206, endGy: 208, minGx: 10, maxGx: 28 }, // Granit-Vortrieb
        { startGy: 236, endGy: 238, minGx: 8, maxGx: 32 }, // Reiche Gold-Kammer
        { startGy: 291, endGy: 293, minGx: 11, maxGx: 29 }, // Tiefe Goldadern
        { startGy: 346, endGy: 348, minGx: 10, maxGx: 30 }  // Smaragd-Halle
      ];
      const gridData = SaveSystem.generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 8,
          xp: 3400,
          xpNeeded: 5800,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 235,
          maxFuel: 235,
          fuelEfficiency: 1.48,
          tankTier: 5,
          researchedTankTier: 5,
          batteryTier: 1,
          hull: 365,
          maxHull: 365,
          hullTier: 5,
          researchedHullTier: 5,
          drillPower: 115,
          drillTier: 5,
          researchedDrillTier: 5,
          engineTier: 5,
          researchedEngineTier: 5,
          discoveredOres: ['coal', 'copper', 'iron', 'tin', 'silver', 'gold', 'emerald', 'sapphire'],
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens',
            'microprocessor', 'capacitor', 'spectrometer'
          ],
          maxCargo: 38,
          cargoTier: 5,
          researchedCargoTier: 5,
          cargo: ['silver', 'gold', 'emerald'],
          components: {
            iron_tube: 5,
            bronze_gear: 4,
            silver_coil: 3,
            crystal_lens: 1,
            microprocessor: 4,
            capacitor: 3,
            spectrometer: 2
          },
          factoryProducts: {
            steel_beam: 6,
            bronze_ingot: 5,
            circuit_board: 3,
            sapphire_glass: 2
          },
          sensorTier: 5,
          researchedSensorTier: 5,
          sensorRadius: 4.5,
          freeRescues: 1,
          firstRescueUsed: false,
          researchedTnt: 3,
          gadgets: { dynamite: 12, fuel_canister: 6, repair_kit: 6 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['iron', 'silver'], accumulatedCash: 1450 },
          { id: 'powerplant', isBuilt: false }
        ],
        refinery: {
          tier: 3,
          activeProcesses: [],
          completedItems: [
            { id: 'bar_gold', name: 'Gold-Barren', value: 345, timestamp: now - 8000 },
            { id: 'circuit_board', name: 'Elektronik-Platine', value: 1150, timestamp: now - 3000 }
          ]
        },
        depot: {
          tier: 5,
          capacity: 350,
          ores: { coal: 35, copper: 28, iron: 22, tin: 18, silver: 14, gold: 10, emerald: 5, sapphire: 3 },
          products: { bar_coal: 12, bar_copper: 10, bar_iron: 8, bar_silver: 6, bar_gold: 5, steel_beam: 5, bronze_ingot: 4, circuit_board: 3 }
        },
        hangar: {
          tier: 4
        },
        mission: {
          id: 'deep_gold_strike',
          progress: 5,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master']
        }
      };
    } else {
      // 🟣 Late-Game: Hauptschacht bis 2.995m (direkt bis zur 3.000m Balrog-Easter-Egg-Halle)
      const maxDepth = 2995;
      const branches = [
        { startGy: 15, endGy: 17, minGx: 10, maxGx: 28 },
        { startGy: 45, endGy: 47, minGx: 10, maxGx: 28 },
        { startGy: 95, endGy: 97, minGx: 9, maxGx: 30 },
        { startGy: 160, endGy: 162, minGx: 10, maxGx: 30 },
        { startGy: 240, endGy: 242, minGx: 8, maxGx: 32 },
        { startGy: 350, endGy: 352, minGx: 10, maxGx: 30 },
        { startGy: 490, endGy: 492, minGx: 10, maxGx: 30 },
        { startGy: 620, endGy: 622, minGx: 8, maxGx: 32 }, // Obsidian & Rubin
        { startGy: 780, endGy: 782, minGx: 10, maxGx: 30 },
        { startGy: 860, endGy: 862, minGx: 8, maxGx: 32 }, // Diamant-Hauptlager
        { startGy: 980, endGy: 982, minGx: 10, maxGx: 30 },
        { startGy: 1070, endGy: 1072, minGx: 8, maxGx: 32 }, // Titan-Bruchfeld
        { startGy: 1130, endGy: 1133, minGx: 9, maxGx: 31 }  // Tiefenkern-Halle
      ];
      const gridData = SaveSystem.generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 1,
        timestamp: now,
        player: {
          cash: 1000000,
          level: 15,
          xp: 28000,
          xpNeeded: 40000,
          highestDepthReached: maxDepth,
          gx: 20,
          gy: 0,
          fuel: 850,
          maxFuel: 850,
          fuelEfficiency: 2.35,
          tankTier: 9,
          researchedTankTier: 9,
          batteryTier: 1,
          hull: 1265,
          maxHull: 1265,
          hullTier: 9,
          researchedHullTier: 9,
          drillPower: 500,
          drillTier: 9,
          researchedDrillTier: 9,
          engineTier: 9,
          researchedEngineTier: 9,
          discoveredOres: Object.keys(ORE_DATA),
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold', 'bar_titanium', 'bar_platinum',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass', 'polished_gem', 'titan_plate', 'obsidian_matrix', 'fusion_rod',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens', 'titan_bolt', 'quantum_core',
            'microprocessor', 'capacitor', 'spectrometer', 'plasma_regulator', 'graviton_core', 'quantum_processor'
          ],
          maxCargo: 132,
          cargoTier: 9,
          researchedCargoTier: 9,
          cargo: ['titanium', 'platinum', 'uranium'],
          components: {
            iron_tube: 12,
            bronze_gear: 10,
            silver_coil: 8,
            crystal_lens: 5,
            titan_bolt: 4,
            quantum_core: 2,
            microprocessor: 8,
            capacitor: 6,
            spectrometer: 5,
            plasma_regulator: 4,
            graviton_core: 3,
            quantum_processor: 2
          },
          factoryProducts: {
            steel_beam: 16,
            bronze_ingot: 12,
            circuit_board: 10,
            sapphire_glass: 8,
            polished_gem: 5,
            titan_plate: 4,
            obsidian_matrix: 2
          },
          sensorTier: 9,
          researchedSensorTier: 9,
          sensorRadius: 9.0,
          freeRescues: 3,
          researchedTnt: 7,
          gadgets: { dynamite: 25, fuel_canister: 10, repair_kit: 10 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava']
        },
        grid: gridData,
        buildings: [
          { id: 'drone_hangar', isBuilt: true, storedOres: ['gold', 'diamond', 'titanium'], accumulatedCash: 6800 },
          { id: 'powerplant', isBuilt: true },
          { id: 'rocket_base', isBuilt: true }
        ],
        refinery: {
          tier: 5,
          activeProcesses: [],
          completedItems: [
            { id: 'titan_plate', name: 'Titan-Panzerung', value: 9800, timestamp: now - 12000 },
            { id: 'obsidian_matrix', name: 'Obsidian-Superleiter', value: 19500, timestamp: now - 4000 }
          ]
        },
        depot: {
          tier: 8,
          capacity: 1500,
          ores: {
            coal: 95, copper: 75, iron: 65, tin: 45, silver: 40, gold: 35,
            emerald: 28, sapphire: 22, ruby: 18, diamond: 14, titanium: 10, platinum: 7, uranium: 4
          },
          products: {
            bar_coal: 25, bar_copper: 20, bar_iron: 18, bar_silver: 14, bar_gold: 12, bar_titanium: 8, bar_platinum: 5,
            steel_beam: 12, bronze_ingot: 10, circuit_board: 8, sapphire_glass: 6, polished_gem: 4, titan_plate: 3
          }
        },
        hangar: {
          tier: 8
        },
        mission: {
          id: 'deep_core_master',
          progress: 8,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master', 'deep_gold_strike', 'obsidian_descent']
        }
      };
    }

    if (presetType === 'endgame') {
      // 🔵 Endgame / Alles freigeschaltet: Alle neuen Features, 3 Drohnen, Kraftwerk Mk.III, Repeater, Mars-Startbasis
      const maxDepth = 1400;
      const branches = [
        { startGy: 18, endGy: 20, minGx: 12, maxGx: 28 },
        { startGy: 85, endGy: 88, minGx: 10, maxGx: 30 },
        { startGy: 238, endGy: 244, minGx: 12, maxGx: 28 },
        { startGy: 520, endGy: 525, minGx: 8, maxGx: 32 },
        { startGy: 980, endGy: 985, minGx: 10, maxGx: 30 },
        { startGy: 1385, endGy: 1392, minGx: 12, maxGx: 28 }
      ];
      const gridData = SaveSystem.generateDestroyedAndExplored(maxDepth, branches);

      return {
        version: 2,
        timestamp: now,
        planet: 'earth',
        player: {
          cash: 2500000,
          level: 16,
          xp: 45000,
          xpNeeded: 60000,
          highestDepthReached: maxDepth,
          gx: 15,
          gy: -1,
          fuel: 1250,
          maxFuel: 1250,
          fuelEfficiency: 2.8,
          tankTier: 10,
          researchedTankTier: 10,
          batteryTier: 1,
          hull: 1600,
          maxHull: 1600,
          hullTier: 10,
          researchedHullTier: 10,
          drillPower: 720,
          drillTier: 10,
          researchedDrillTier: 10,
          engineTier: 10,
          researchedEngineTier: 10,
          discoveredOres: Object.keys(ORE_DATA),
          discoveredProducts: [
            'bar_coal', 'bar_copper', 'bar_iron', 'bar_tin', 'bar_silver', 'bar_gold', 'bar_titanium', 'bar_platinum',
            'steel_beam', 'bronze_ingot', 'circuit_board', 'sapphire_glass', 'polished_gem', 'titan_plate', 'obsidian_matrix', 'fusion_rod',
            'iron_tube', 'bronze_gear', 'silver_coil', 'crystal_lens', 'titan_bolt', 'quantum_core',
            'microprocessor', 'capacitor', 'spectrometer', 'plasma_regulator', 'graviton_core', 'quantum_processor'
          ],
          maxCargo: 160,
          cargoTier: 10,
          researchedCargoTier: 10,
          cargo: ['gold', 'diamond', 'titanium', 'platinum', 'uranium'],
          components: {
            iron_tube: 20,
            bronze_gear: 18,
            silver_coil: 15,
            crystal_lens: 12,
            titan_bolt: 10,
            quantum_core: 8,
            microprocessor: 14,
            capacitor: 12,
            spectrometer: 10,
            plasma_regulator: 8,
            graviton_core: 6,
            quantum_processor: 6,
            mars_basalt_fiber: 8,
            mars_andesit_plate: 6,
            mars_olivin_lens: 4
          },
          factoryProducts: {
            steel_beam: 20,
            bronze_ingot: 16,
            circuit_board: 14,
            sapphire_glass: 10,
            polished_gem: 8,
            titan_plate: 6,
            obsidian_matrix: 4,
            fusion_rod: 4
          },
          sensorTier: 10,
          researchedSensorTier: 10,
          sensorRadius: 10.0,
          freeRescues: 3,
          researchedTnt: 7,
          researchedEmergency: 1,
          researchedStationFuel: 3,
          researchedStationTube: 3,
          researchedRepeater: 4,
          hasFlownToMars: true,
          waterSamples: 10,
          gadgets: { dynamite: 25, fuel_canister: 6, repair_kit: 6, vein_repeater: 5 },
          discoveredSpecialTiles: ['tile_boulder', 'tile_cache', 'tile_lava', 'tile_gas'],
          customization: {
            paint: 'default',
            unlockedPaints: ['default', 'green', 'blue', 'pink', 'black'],
            lightStyle: 'led',
            callsign: 'VEIN-PRIME',
            tabletTheme: 'orange'
          }
        },
        grid: gridData,
        buildings: [
          {
            id: 'drone_hangar',
            tier: 3,
            isBuilt: true,
            storedOres: ['gold', 'diamond', 'titanium', 'platinum'],
            accumulatedCash: 0,
            targetOre: 'coal',
            autoTransfer: true,
            coalTarget: 'factory'
          },
          {
            id: 'powerplant',
            tier: 3,
            isBuilt: true,
            storedOres: [],
            accumulatedCash: 48500,
            powerMode: 'factory'
          },
          {
            id: 'rocket_base',
            tier: 1,
            isBuilt: true,
            storedOres: [],
            accumulatedCash: 0
          }
        ],
        subsurfaceStations: [
          { id: 'rep_dev_1', type: 'repeater', name: 'VEIN-Link Repeater', gx: 19, gy: 120, depth: 120, usedItem: 'vein_repeater', isBuilt: true },
          { id: 'rep_dev_2', type: 'repeater', name: 'VEIN-Link Repeater', gx: 19, gy: 320, depth: 320, usedItem: 'vein_repeater', isBuilt: true },
          { id: 'fuel_dev_1', type: 'fuel', name: 'Tankanlage', gx: 17, gy: 240, depth: 240, isBuilt: true },
          { id: 'tube_dev_1', type: 'pneumatic', name: 'Förder-Schacht', gx: 22, gy: 240, depth: 240, isBuilt: true }
        ],
        refinery: {
          machineTier: 6,
          smeltSlots: 3,
          craftSlots: 3,
          fuelCoal: 80,
          queue: [],
          finished: [],
          lastTimestamp: now
        },
        depot: {
          tier: 10,
          capacity: 2500,
          ores: {
            coal: 140, copper: 110, iron: 95, tin: 70, silver: 60, gold: 50,
            emerald: 35, sapphire: 30, ruby: 24, diamond: 20, titanium: 16, platinum: 12, uranium: 8, dark_matter: 4
          },
          products: {
            bar_coal: 35, bar_copper: 28, bar_iron: 24, bar_silver: 18, bar_gold: 16, bar_titanium: 12, bar_platinum: 8,
            steel_beam: 16, bronze_ingot: 14, circuit_board: 12, sapphire_glass: 10, polished_gem: 8, titan_plate: 6, obsidian_matrix: 4
          }
        },
        hangar: {
          tier: 10
        },
        tutorial: {
          state: 'done',
          stepIndex: 8,
          baselineCashEarned: 0
        },
        mission: {
          id: 'deep_core_master',
          progress: 12,
          isCompleted: false,
          completedMissionIds: ['mine_first_ores', 'tier2_iron_strike', 'schist_depth_master', 'deep_gold_strike', 'obsidian_descent']
        }
      };
    }
  }

  static generateDestroyedAndExplored(maxDepth, branches) {
    const destroyed = new Set();
    const explored = new Set();

    // 1. Senkrechter Hauptschacht: gx 19 und 20 von der Oberfläche bis maxDepth
    for (let gy = 1; gy <= maxDepth; gy++) {
      destroyed.add(`19,${gy}`);
      destroyed.add(`20,${gy}`);
      for (let dx = -3; dx <= 3; dx++) {
        explored.add(`${19 + dx},${gy}`);
      }
    }

    // 2. Abzweigende Abbau-Stollen und Kammern
    branches.forEach((b) => {
      const { startGy, endGy, minGx, maxGx } = b;
      for (let gy = startGy; gy <= endGy && gy <= maxDepth; gy++) {
        for (let gx = minGx; gx <= maxGx; gx++) {
          destroyed.add(`${gx},${gy}`);
          for (let dx = -2; dx <= 2; dx++) {
            for (let dy = -2; dy <= 2; dy++) {
              explored.add(`${gx + dx},${gy + dy}`);
            }
          }
        }
      }
    });

    return {
      destroyedTiles: Array.from(destroyed),
      exploredTiles: Array.from(explored),
      exploredStamps: []
    };
  }

  static loadDevPreset(scene, presetType) {
    const presetData = SaveSystem.createDevPreset(presetType);
    if (!presetData) return false;
    if (presetData.player) {
      presetData.player.isDevCheatSave = true;
    }
    if (presetData.player && typeof presetData.player.cash !== 'number') {
      presetData.player.cash = 1000000;
    } else if (presetData.player && presetType !== 'endgame') {
      presetData.player.cash = 1000000;
    }

    // In den aktuellen aktiven Slot schreiben
    const activeId = SaveSystem.getActiveSlotId();
    const key = SaveSystem.getSlotKey(activeId);
    try {
      localStorage.setItem(key, JSON.stringify(presetData));
    } catch (e) {
      console.warn('Konnte Preset nicht im Slot sichern:', e);
    }

    const presetNames = {
      early: 'Early-Game (85m · Schiefer)',
      mid: 'Mid-Game (360m · Granit & Gold)',
      late: 'Late-Game (3.000m · Tiefenkern)',
      endgame: 'Endgame-Komplett (1.400m · Alle Features)'
    };
    const name = presetNames[presetType] || 'Entwickler-Preset';

    return SaveSystem.loadData(scene, presetData, `🛠️ ${name}`);
  }
}
