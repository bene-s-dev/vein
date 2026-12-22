/**
 * SaveSystem.ts
 * Speichert den Spielfortschritt automatisch im localStorage.
 * Unterstützt:
 * - Mehrere Speicherstände / Slots (Slot 1, Slot 2, Slot 3)
 * - JSON Export & Import
 * - Entwicklermodus mit vollständigen Test-Presets (Early-, Mid-, Lategame)
 *   inklusive passender Schachtsysteme, abgebauten Erzen, Upgrades, Basisbauten & Finanzen.
 */

import { TILE_TYPES, TILE_SIZE, MINE_ENTRANCE_GX_START, MINE_ENTRANCE_GX_END } from './GridSystem.js';
import { MISSION_POOL } from './MissionSystem.js';
import { DRILL_DPS } from '../config/baseConfig.js';
import { SENSOR_TIERS } from '../config/vehicleTiers.js';
import { fnv1aWithSalt, xorStream, bytesToBase64Url, base64UrlToBytes, encodeSaveCode, decodeSaveCode } from './SaveCodec.js';
import { createDevPreset as buildDevPreset, generateDestroyedAndExplored as buildDestroyedAndExplored } from '../config/devPresets.js';
import { applyOfflineShiftRewards } from './OfflineShiftCalculator.js';
import { sanitizePlayerName, sanitizeCallsign } from '../utils/escape.js';

const DEFAULT_SAVE_KEY = 'deep_miner_save_v1';
const ACTIVE_SLOT_KEY = 'deep_miner_active_slot_id';

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeShortText(value: string, maxLen = 64): string {
  return value
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .replace(/[<>"]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeActiveInsurance(raw: unknown): Record<string, any> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const ins = raw as Record<string, any>;

  const hasMaxDepth = ins.maxDepth !== undefined;
  const hasTier = ins.tier !== undefined;
  const validMaxDepth = hasMaxDepth && typeof ins.maxDepth === 'number' && Number.isFinite(ins.maxDepth) && ins.maxDepth >= 0;
  const validTier = hasTier && typeof ins.tier === 'number' && Number.isFinite(ins.tier) && ins.tier >= 0;

  if (!validMaxDepth && !validTier) return null;
  if (hasMaxDepth && !validMaxDepth) return null;
  if (hasTier && !validTier) return null;

  if (ins.name !== undefined && typeof ins.name !== 'string') return null;
  if (ins.layerName !== undefined && typeof ins.layerName !== 'string') return null;

  const cleanName = typeof ins.name === 'string' ? sanitizeShortText(ins.name, 64) : '';
  const cleanLayerName = typeof ins.layerName === 'string' ? sanitizeShortText(ins.layerName, 64) : '';
  if (!cleanName && !cleanLayerName) return null;

  const result: Record<string, any> = {};
  if (validMaxDepth) result.maxDepth = Math.min(1000000, ins.maxDepth);
  if (validTier) result.tier = Math.floor(Math.min(100, ins.tier));
  if (cleanName) result.name = cleanName;
  if (cleanLayerName) result.layerName = cleanLayerName;
  if (typeof ins.layerId === 'string') result.layerId = sanitizeShortText(ins.layerId, 64);
  if (typeof ins.price === 'number' && Number.isFinite(ins.price) && ins.price >= 0) {
    result.price = Math.min(1e12, ins.price);
  }
  if (ins.planet !== undefined) {
    result.planet = ins.planet === 'mars' ? 'mars' : 'earth';
  }
  return result;
}

export interface SaveSlotInfo {
  slotId: number;
  key: string;
  exists: boolean;
  isCurrent: boolean;
  label: string;
  level?: number;
  cash?: number;
  highestDepth?: number;
  timestamp?: number;
  dateFormatted?: string;
  drillTier?: number;
  tankTier?: number;
}

export class SaveSystem {
  static isClearing = false;
  static isLoading = false;
  static hasLoadedSuccessfully = false;
  static lastLoadFailed = false;

  static getActiveSlotId(): number {
    try {
      const stored = localStorage.getItem(ACTIVE_SLOT_KEY);
      const parsed = parseInt(stored || '', 10);
      return (parsed >= 1 && parsed <= 3) ? parsed : 1;
    } catch {
      return 1;
    }
  }

  static setActiveSlotId(slotId: number | string): number {
    try {
      const id = Math.max(1, Math.min(3, parseInt(String(slotId), 10) || 1));
      localStorage.setItem(ACTIVE_SLOT_KEY, String(id));
      return id;
    } catch {
      return 1;
    }
  }

  static getSlotKey(slotId: number | string): string {
    const id = parseInt(String(slotId), 10) || 1;
    if (id === 1) return DEFAULT_SAVE_KEY;
    return `deep_miner_save_slot_${id}`;
  }

  static getSlotInfo(slotId: number): SaveSlotInfo {
    const key = SaveSystem.getSlotKey(slotId);
    const activeId = SaveSystem.getActiveSlotId();
    const isCurrent = (slotId === activeId);

    try {
      const raw = localStorage.getItem(key);
      let data: any = null;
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

  static listSlots(): SaveSlotInfo[] {
    return [
      SaveSystem.getSlotInfo(1),
      SaveSystem.getSlotInfo(2),
      SaveSystem.getSlotInfo(3)
    ];
  }

  static buildSaveDataObject(scene: any): Record<string, any> | null {
    if (!scene || !scene.player || !scene.gridSystem) return null;

    const p = scene.player;
    const gs = scene.gridSystem;
    const bs = scene.baseSystem;
    const ms = scene.missionSystem;

    // Abgebaute Kacheln ermitteln: Kombination aus gs.destroyedTiles und allen leeren Kacheln in gs.tiles (nur gy > 0)
    const destroyedSet = new Set<string>();
    if (gs.destroyedTiles) {
      gs.destroyedTiles.forEach((key: string) => {
        const parts = key.split(',');
        const gy = parseInt(parts[1], 10);
        if (gy > 0) destroyedSet.add(key);
      });
    }
    if (gs.tiles) {
      gs.tiles.forEach((tile: any, key: string) => {
        if (tile && tile.type === TILE_TYPES.EMPTY) {
          const parts = key.split(',');
          const gy = parseInt(parts[1], 10);
          if (gy > 0) destroyedSet.add(key);
        }
      });
    }
    const destroyedTiles = Array.from(destroyedSet);

    // Aufgedeckte Kacheln ermitteln (alle abgebauten Kacheln sind automatisch auch aufgedeckt)
    const preservedExplored = new Set<string>(destroyedTiles);
    if (gs.exploredTiles) {
      gs.exploredTiles.forEach((k: string) => preservedExplored.add(k));
    }
    if (gs.tiles) {
      gs.tiles.forEach((tile: any, key: string) => {
        if (tile && (tile.explored || tile.type === TILE_TYPES.EMPTY)) {
          preservedExplored.add(key);
        }
      });
    }
    const exploredTiles = Array.from(preservedExplored);

    // Gebäude-Stati speichern
    const buildingsData: any[] = [];
    if (bs && bs.purchasableBuildings) {
      bs.purchasableBuildings.forEach((pb: any) => {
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
    let missionData: any = null;
    if (ms) {
      missionData = {
        availableMissions: (ms.availableMissions || []).map((m: any) => ({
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
    let earthDestroyed: string[] = [];
    let earthExplored: string[] = [];
    let marsDestroyed: string[] = [];
    let marsExplored: string[] = [];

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

  static save(scene: any): boolean | undefined {
    if (SaveSystem.isClearing) return;
    const activeId = SaveSystem.getActiveSlotId();
    return SaveSystem.saveToSlot(scene, activeId);
  }

  static saveGame(scene: any): boolean | undefined {
    return SaveSystem.save(scene);
  }

  static saveToSlot(scene: any, slotId: number): boolean {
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

    let saveData: Record<string, any> | null = null;
    try {
      saveData = SaveSystem.buildSaveDataObject(scene);
      if (!saveData) return false;

      const jsonStr = JSON.stringify(saveData);

      // 1. ZUERST den aktuellen Hauptspielstand schreiben
      try {
        localStorage.setItem(key, jsonStr);
      } catch (writeErr) {
        console.warn(`[SaveSystem] QuotaExceededError beim Speichern auf Slot ${slotId}, bereinige Backups und Kacheln...`, writeErr);
        try {
          localStorage.removeItem(key + '_backup');
          localStorage.removeItem('deep_miner_save_v1_backup');
          localStorage.removeItem('deep_miner_save_slot_2_backup');
          localStorage.removeItem('deep_miner_save_slot_3_backup');
        } catch (_) {}

        if (saveData && saveData.grid) {
          saveData.grid.exploredStamps = [];
          const preserved = new Set<string>(saveData.grid.destroyedTiles || []);
          if (Array.isArray(saveData.grid.exploredTiles)) {
            const recent = saveData.grid.exploredTiles.slice(-10000);
            recent.forEach((k: string) => preserved.add(k));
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

  static load(scene: any): boolean {
    const activeId = SaveSystem.getActiveSlotId();
    return SaveSystem.loadSlot(scene, activeId);
  }

  static loadSlot(scene: any, slotId: number): boolean {
    if (!scene || !scene.player || !scene.gridSystem) return false;

    // Der aktive Slot wird bereits beim Erstellen der Startseite geladen.
    // Ein erneutes Laden vor dem Startknopf ist daher unnötig.
    if (scene._loadedSlotId === slotId && SaveSystem.hasLoadedSuccessfully) return true;

    const key = SaveSystem.getSlotKey(slotId);
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch (e) {
      console.warn('LocalStorage-Fehler beim Laden von Slot ' + slotId + ':', e);
    }

    let data: any = null;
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

  static loadData(
    scene: any,
    data: any,
    sourceLabel = 'Speicherstand',
    options?: { deferOfflinePersist?: boolean; resultFlags?: { offlineRewardsGranted: boolean } }
  ): boolean {
    if (!scene || !scene.player || !scene.gridSystem || !data || !data.player) return false;

    SaveSystem.isLoading = true;
    if (scene) scene.isRestoringState = true;
    let loadedSuccessfully = false;
    let offlineRewardsGranted = false;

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
      const targetGx = (typeof data.player.gx === 'number' && Number.isFinite(data.player.gx)) ? data.player.gx : 15;
      const targetGy = (typeof data.player.gy === 'number' && Number.isFinite(data.player.gy)) ? data.player.gy : -1;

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

      const rawEarthDestroyed: string[] = (data.grid && Array.isArray(data.grid.destroyedTiles)) ? data.grid.destroyedTiles : [];
      const rawEarthExplored: string[] = (data.grid && Array.isArray(data.grid.exploredTiles)) ? data.grid.exploredTiles : [];
      const rawMarsDestroyed: string[] = (data.grid && Array.isArray(data.grid.marsDestroyedTiles)) ? data.grid.marsDestroyedTiles : [];
      const rawMarsExplored: string[] = (data.grid && Array.isArray(data.grid.marsExploredTiles)) ? data.grid.marsExploredTiles : [];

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

      p.cash = clampFinite(data.player.cash, 0, 1e12, 0);
      if (p.cash === 60 && (p.highestDepthReached || 0) <= 0 && (!data.player.stats || (data.player.stats.totalTilesMined || 0) === 0)) {
        p.cash = 0;
      }
      p.level = Math.floor(clampFinite(data.player.level, 1, 9999, 1));
      p.xp = clampFinite(data.player.xp, 0, 1e12, 0);
      p.xpNeeded = clampFinite(data.player.xpNeeded, 1, 1e12, 350);
      p.highestDepthReached = Math.floor(clampFinite(data.player.highestDepthReached, 0, 1000000, 0));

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
        data.player.cargo.forEach((c: any) => {
          const oreType = typeof c === 'string' ? c : c?.type;
          if (oreType) p.discoveredOres.add(oreType);
        });
      }
      if (data.depot?.ores) {
        Object.keys(data.depot.ores).forEach((ore) => {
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
      const rawPlayerName = data.player.name || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_player_name')) || 'Fahrer';
      p.name = sanitizePlayerName(rawPlayerName, 'Fahrer');
      p.firstRescueUsed = typeof data.player.firstRescueUsed === 'boolean'
        ? data.player.firstRescueUsed
        : (typeof data.player.freeRescues === 'number' ? data.player.freeRescues <= 0 : false);
      p.freeRescues = p.firstRescueUsed ? 0 : 1;
      p.activeInsurance = sanitizeActiveInsurance(data.player.activeInsurance);
      p.archivedMails = Array.isArray(data.player.archivedMails) ? data.player.archivedMails.slice(0, 40) : [];
      p.dismissedFunMails = Array.isArray(data.player.dismissedFunMails) ? [...data.player.dismissedFunMails] : [];
      p.mailReceivedAt = (data.player.mailReceivedAt && typeof data.player.mailReceivedAt === 'object') ? { ...data.player.mailReceivedAt } : {};
      p.isDevCheatSave = !!data.player.isDevCheatSave;
      p.marsVictoryAwarded = !!data.player.marsVictoryAwarded;
      p.firstRocketCountdownPlayed = !!data.player.firstRocketCountdownPlayed;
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
          callsign: sanitizeCallsign(data.player.customization.callsign, 'VEIN-01'),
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
        ? data.grid.destroyedTiles.filter((k: string) => {
            const gy = parseInt(k.split(',')[1], 10);
            return gy > 0;
          }).length
        : 0;
      const savedTilesMined = typeof data.player.stats?.totalTilesMined === 'number'
        ? data.player.stats.totalTilesMined
        : 0;

      let resolvedTilesMined = destroyedCount;
      if (destroyedCount === 0 && savedTilesMined > 0 && (!data.grid || !Array.isArray(data.grid.destroyedTiles))) {
        resolvedTilesMined = savedTilesMined;
      }

      const resolvedOresMined: Record<string, number> = { ...(data.player.stats?.totalOresMined || {}) };
      if (Array.isArray(data.player.cargo)) {
        data.player.cargo.forEach((ore: any) => {
          const k = typeof ore === 'string' ? ore : ore?.type;
          if (k) resolvedOresMined[k] = Math.max(resolvedOresMined[k] || 0, 1);
        });
      }
      if (data.depot && data.depot.ores) {
        Object.entries(data.depot.ores as Record<string, number>).forEach(([ore, count]) => {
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
          bs.purchasableBuildings.forEach((pb: any) => {
            const savedB = (data.buildings || []).find((b: any) => b.id === pb.id);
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

        if (bs && typeof bs.setPlanet === 'function') {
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
          const found = MISSION_POOL.find((m) => m.id === data.mission.id);
          if (found) {
            ms.activeMission = found;
            ms.progress = data.mission.progress || 0;
            ms.isCompleted = !!data.mission.isCompleted;
            scene.events?.emit('mission_updated', ms.getMissionStatus());
          }
        }
      }

      // 4b. Interaktives Tutorial wiederherstellen (alte Saves ohne Feld gelten als erledigt)
      if (scene.interactiveTutorial && typeof scene.interactiveTutorial.loadSaveData === 'function') {
        scene.interactiveTutorial.loadSaveData(data.tutorial);
      }

      // Eventuell aktive Sounds sofort stoppen
      try {
        const globalSound = (globalThis as Record<string, any>).soundFx;
        if (globalSound) {
          globalSound.stopAllLoops?.();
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
        scene.events?.emit('notify', `💾 ${sourceLabel} erfolgreich geladen!`);
      } catch (_) {}

      // Offline-Schichtbericht: Wenn Spieler >= 60s weg war (kein Dev-Preset), Offline-Erträge verbuchen & anzeigen
      try {
        const savedTs = Number(data.timestamp || 0);
        const offlineSec = (Number.isFinite(savedTs) && savedTs > 0)
          ? Math.max(0, Math.min(30 * 86400, Math.floor((Date.now() - savedTs) / 1000)))
          : 0;
        const isDevPreset = String(sourceLabel || '').includes('🛠️');
        if (offlineSec >= 60 && !isDevPreset && bs && p && !p.isGameOver) {
          const report = applyOfflineShiftRewards(bs, p, offlineSec);
          if ((report.earthFinished + report.marsFinished + report.ppCash + report.droneOresAdded) > 0) {
            offlineRewardsGranted = true;
            if (options?.resultFlags) {
              options.resultFlags.offlineRewardsGranted = true;
            }
            scene.hud?.update?.(true);
            setTimeout(() => {
              scene.hud?.showOfflineShiftReport?.(report);
            }, 650);
          }
        }
      } catch (offlineErr) {
        console.warn('Offline-Schichtbericht übersprungen:', offlineErr);
      }

      // Legacy-Saves mit gespeichertem Game-Over lokal sauber zurücksetzen
      if (p.isGameOver) {
        p.isGameOver = false;
      }

      loadedSuccessfully = true;
    } catch (err) {
      console.warn('Fehler beim Einspielen von Daten:', err);
      loadedSuccessfully = false;
    } finally {
      SaveSystem.isLoading = false;
      if (scene) scene.isRestoringState = false;
    }

    if (loadedSuccessfully && offlineRewardsGranted && !options?.deferOfflinePersist) {
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.lastLoadFailed = false;
      SaveSystem.save(scene);
    }

    return loadedSuccessfully;
  }

  static deleteSlot(slotId: number): boolean {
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

  static _fnv1aWithSalt(bytes: Uint8Array): number { return fnv1aWithSalt(bytes); }
  static _xorStream(bytes: Uint8Array, seed: number): Uint8Array { return xorStream(bytes, seed); }
  static _bytesToBase64Url(bytes: Uint8Array): string { return bytesToBase64Url(bytes); }
  static _base64UrlToBytes(b64url: string): Uint8Array { return base64UrlToBytes(b64url); }
  static encodeSaveCode(jsonStrOrObj: string | Record<string, unknown>): string { return encodeSaveCode(jsonStrOrObj); }
  static decodeSaveCode(rawInput: string) { return decodeSaveCode(rawInput); }

  static exportSlotJSON(slotId: number): string | null {
    const key = SaveSystem.getSlotKey(slotId);
    return localStorage.getItem(key) || null;
  }

  static exportSlotEncrypted(slotId: number, scene: any = null): string | null {
    if (scene && SaveSystem.getActiveSlotId() === slotId) {
      try { SaveSystem.save(scene); } catch (_) {}
    }
    const json = SaveSystem.exportSlotJSON(slotId);
    if (!json) return null;
    return SaveSystem.encodeSaveCode(json);
  }

  static importSlotJSON(scene: any, slotId: number, rawStr: string): boolean {
    const key = SaveSystem.getSlotKey(slotId);
    let previousRaw: string | null = null;
    try {
      previousRaw = localStorage.getItem(key);
    } catch (_) {}

    try {
      const { data, jsonStr } = SaveSystem.decodeSaveCode(rawStr);
      const resultFlags = { offlineRewardsGranted: false };
      const loaded = SaveSystem.loadData(scene, data, `Importierter Slot ${slotId}`, {
        deferOfflinePersist: true,
        resultFlags
      });
      if (!loaded) {
        return false;
      }

      SaveSystem.setActiveSlotId(slotId);
      if (scene) scene._loadedSlotId = slotId;
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.lastLoadFailed = false;

      if (resultFlags.offlineRewardsGranted) {
        const saved = SaveSystem.saveToSlot(scene, slotId);
        if (!saved) {
          localStorage.setItem(key, jsonStr);
        }
      } else {
        localStorage.setItem(key, jsonStr);
      }
      return true;
    } catch (err) {
      console.warn('Import fehlgeschlagen:', err);
      try {
        if (previousRaw !== null && localStorage.getItem(key) !== previousRaw) {
          localStorage.setItem(key, previousRaw);
        }
      } catch (_) {}
      return false;
    }
  }

  static clear(): void {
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

  static resetToNewGame(scene: any): void {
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
  // =========================================================
  static createDevPreset(presetType: string) { return buildDevPreset(presetType); }
  static generateDestroyedAndExplored(maxDepth: number, branches: { startGy: number; endGy: number; minGx: number; maxGx: number }[]) { return buildDestroyedAndExplored(maxDepth, branches); }

  static loadDevPreset(scene: any, presetType: string): boolean {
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

    const presetNames: Record<string, string> = {
      early: 'Early-Game (85m · Schiefer)',
      mid: 'Mid-Game (360m · Granit & Gold)',
      late: 'Late-Game (3.000m · Tiefenkern)',
      endgame: 'Endgame-Komplett (1.400m · Alle Features)'
    };
    const name = presetNames[presetType] || 'Entwickler-Preset';

    return SaveSystem.loadData(scene, presetData, `🛠️ ${name}`);
  }
}
