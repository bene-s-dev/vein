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
import { DRILL_DPS, DRILL_TIERS } from '../config/baseConfig.js';
import { SENSOR_TIERS, TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS } from '../config/vehicleTiers.js';
import { fnv1aWithSalt, xorStream, bytesToBase64Url, base64UrlToBytes, encodeSaveCode, decodeSaveCode } from './SaveCodec.js';
import { createDevPreset as buildDevPreset, generateDestroyedAndExplored as buildDestroyedAndExplored } from '../config/devPresets.js';
import { applyOfflineShiftRewards } from './OfflineShiftCalculator.js';
import { sanitizePlayerName, sanitizeCallsign } from '../utils/escape.js';

const DEFAULT_SAVE_KEY = 'deep_miner_save_v1';
const ACTIVE_SLOT_KEY = 'deep_miner_active_slot_id';

export const CURRENT_SAVE_VERSION = 2;

interface PreparedSaveResult {
  ok: boolean;
  data?: Record<string, any>;
  reason?: string;
  newerVersion?: boolean;
  sourceVersion: number;
}

interface BoulderSaveEntry {
  key: string;
  hp: number;
  maxHp: number;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeGetStorageItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function normalizeSlotId(slotId: number | string): number {
  const parsed = parseInt(String(slotId), 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.min(3, parsed));
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014;
}

const TILE_KEY_RE = /^-?\d+,-?\d+$/;

function isValidTileKey(value: unknown): value is string {
  return typeof value === 'string' && TILE_KEY_RE.test(value);
}

function validateTileArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (!isValidTileKey(item)) return null;
    out.push(item);
  }
  return out;
}

function sanitizeStringArray(value: unknown, maxLen = 128): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const clean = item.slice(0, maxLen);
      if (clean) out.push(clean);
    }
  }
  return out;
}

function sanitizeCountMap(value: unknown, maxValue = 1e12): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isPlainObject(value)) return out;
  for (const [key, raw] of Object.entries(value)) {
    if (!key || key.length > 128) continue;
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
      out[key] = Math.min(maxValue, Math.floor(raw));
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0) out[key] = Math.min(maxValue, Math.floor(n));
    }
  }
  return out;
}

function sanitizeMarsResearch(raw: unknown): Record<string, number> {
  const src = isPlainObject(raw) ? raw : {};
  return {
    vacuumThermo: clampInt(src.vacuumThermo, 0, 3, 0),
    seismicSonar: clampInt(src.seismicSonar, 0, 3, 0),
    cryoThermal: clampInt(src.cryoThermal, 0, 3, 0),
    shuttleCargo: clampInt(src.shuttleCargo, 0, 3, 0)
  };
}

function sanitizeCargoArray(raw: unknown, maxCargo: number): any[] {
  if (!Array.isArray(raw)) return [];
  const limit = Math.max(0, Math.floor(maxCargo));
  const out: any[] = [];
  for (const item of raw) {
    if (out.length >= limit) break;
    if (typeof item === 'string') {
      if (item.length > 0 && item.length <= 64) out.push(item);
    } else if (isPlainObject(item) && typeof item.type === 'string' && item.type.length > 0 && item.type.length <= 64) {
      const clean: Record<string, any> = { type: item.type };
      if (typeof item.count === 'number' && Number.isFinite(item.count) && item.count > 0) {
        clean.count = Math.min(1e9, Math.floor(item.count));
      }
      out.push(clean);
    }
  }
  return out;
}

function countMinedTiles(raw: unknown): number {
  if (!Array.isArray(raw)) return 0;
  let count = 0;
  for (const key of raw) {
    if (typeof key !== 'string') continue;
    const gy = parseInt(key.split(',')[1], 10);
    if (Number.isFinite(gy) && gy > 0) count++;
  }
  return count;
}

function normalizeBoulderEntries(raw: unknown, defaultMaxHp = 110): BoulderSaveEntry[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  const out: BoulderSaveEntry[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      if (!isValidTileKey(item)) return null;
      const maxHp = defaultMaxHp;
      out.push({ key: item, hp: maxHp, maxHp });
    } else if (isPlainObject(item) && isValidTileKey(item.key)) {
      const maxHp = clampFinite(item.maxHp, 1, 1e9, defaultMaxHp);
      const hp = clampFinite(item.hp, 0, maxHp, maxHp);
      out.push({ key: item.key, hp, maxHp });
    } else {
      return null;
    }
  }
  return out;
}

const STATION_TYPES = new Set(['pneumatic', 'tube', 'fuel', 'geothermal', 'repeater']);
const STATION_ITEMS = new Set(['vein_repeater', 'tube_s1', 'tube_s2', 'tube_s3', 'fuel_s1', 'fuel_s2', 'fuel_s3']);
const STATION_NAMES = new Set(['VEIN-Link Repeater', 'ARES-Link Repeater', 'Förder-Schacht', 'Tankanlage']);

function sanitizeStationId(value: unknown, index: number): string {
  if (typeof value === 'string') {
    const clean = value.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
    if (clean) return clean;
  }
  return `station_${index}`;
}

function sanitizeSubsurfaceStationEntry(raw: unknown, index: number): Record<string, any> | null {
  if (!isPlainObject(raw)) return null;
  const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
  const type = STATION_TYPES.has(rawType) ? rawType : '';
  const usedItem = typeof raw.usedItem === 'string' && STATION_ITEMS.has(raw.usedItem) ? raw.usedItem : undefined;
  const id = sanitizeStationId(raw.id, index);
  const gx = clampInt(raw.gx, -1000000, 1000000, 0);
  const gy = clampInt(raw.gy, -1000000, 1000000, 0);
  const depth = clampInt(raw.depth, 0, 1000000, Math.max(0, gy));
  const costCash = clampFinite(raw.costCash, 0, 1e12, 0);
  const rawName = typeof raw.name === 'string' ? sanitizeShortText(raw.name, 64) : '';
  const name = STATION_NAMES.has(rawName) ? rawName : '';
  const planet = raw.planet === 'mars' ? 'mars' : 'earth';
  const isBuilt = raw.isBuilt === true;
  const station: Record<string, any> = {
    id,
    type,
    name,
    depth,
    gx,
    gy,
    costCash,
    isBuilt,
    planet
  };
  if (usedItem) station.usedItem = usedItem;
  return station;
}

function validateObjectArray(value: unknown): Record<string, any>[] | null {
  if (!Array.isArray(value)) return null;
  const out: Record<string, any>[] = [];
  for (const item of value) {
    if (!isPlainObject(item)) return null;
    out.push({ ...item });
  }
  return out;
}

/**
 * Validiert ein rohes Save-Objekt und erzeugt eine normalisierte/migrierte Kopie,
 * ohne die laufende Szene zu verändern. Strukturell defekte Hauptspielstände liefern
 * { ok: false }, damit der Aufrufer auf das Backup zurückfallen kann.
 */
function prepareSaveData(raw: unknown): PreparedSaveResult {
  if (!isPlainObject(raw)) return { ok: false, reason: 'Spielstand ist kein Objekt.', sourceVersion: 0 };
  if (!isPlainObject(raw.player)) return { ok: false, reason: 'Spielstand enthält keine Spielerdaten.', sourceVersion: 0 };

  let declaredVersion = 0;
  if (raw.version !== undefined) {
    if (typeof raw.version !== 'number' || !Number.isFinite(raw.version)) {
      return { ok: false, reason: 'Ungültige Spielstand-Version.', sourceVersion: 0 };
    }
    declaredVersion = Math.trunc(raw.version);
    if (declaredVersion > CURRENT_SAVE_VERSION) {
      return {
        ok: false,
        reason: `Spielstand stammt aus einer neueren Version (v${declaredVersion}) und kann nicht sicher geladen werden.`,
        newerVersion: true,
        sourceVersion: declaredVersion
      };
    }
  }

  const gridRaw = raw.grid;
  if (gridRaw !== undefined && !isPlainObject(gridRaw)) {
    return { ok: false, reason: 'Ungültige Rasterdaten.', sourceVersion: declaredVersion };
  }
  const gridSrc = isPlainObject(gridRaw) ? gridRaw : {};
  const grid: Record<string, any> = { ...gridSrc };
  for (const field of ['destroyedTiles', 'exploredTiles', 'marsDestroyedTiles', 'marsExploredTiles']) {
    if (gridSrc[field] === undefined) {
      grid[field] = [];
    } else {
      const arr = validateTileArray(gridSrc[field]);
      if (!arr) return { ok: false, reason: `Ungültige Kachelliste (${field}).`, sourceVersion: declaredVersion };
      grid[field] = arr;
    }
  }
  grid.exploredStamps = Array.isArray(gridSrc.exploredStamps) ? gridSrc.exploredStamps.slice(-8000) : [];
  const boulders = normalizeBoulderEntries(gridSrc.boulderTiles, 110);
  if (!boulders) return { ok: false, reason: 'Ungültige Boulder-Liste.', sourceVersion: declaredVersion };
  const marsBoulders = normalizeBoulderEntries(gridSrc.marsBoulderTiles, 280);
  if (!marsBoulders) return { ok: false, reason: 'Ungültige Mars-Boulder-Liste.', sourceVersion: declaredVersion };
  grid.boulderTiles = boulders;
  grid.marsBoulderTiles = marsBoulders;

  let buildings: Record<string, any>[] = [];
  if (raw.buildings !== undefined) {
    const parsedBuildings = validateObjectArray(raw.buildings);
    if (!parsedBuildings) return { ok: false, reason: 'Ungültige Gebäudedaten.', sourceVersion: declaredVersion };
    buildings = parsedBuildings;
  }

  let refinery: any = raw.refinery ?? null;
  if (refinery !== null) {
    if (!isPlainObject(refinery)) return { ok: false, reason: 'Ungültige Raffineriedaten.', sourceVersion: declaredVersion };
    const copy = { ...refinery };
    for (const field of ['queue', 'finished']) {
      if (copy[field] !== undefined) {
        const parsed = validateObjectArray(copy[field]);
        if (!parsed) return { ok: false, reason: `Ungültige Raffinerieliste (${field}).`, sourceVersion: declaredVersion };
        copy[field] = parsed;
      }
    }
    refinery = copy;
  }

  let mars: any = raw.mars ?? null;
  if (mars !== null) {
    if (!isPlainObject(mars)) return { ok: false, reason: 'Ungültige Marsdaten.', sourceVersion: declaredVersion };
    const copy = { ...mars };
    if (copy.marsFactory !== undefined && copy.marsFactory !== null) {
      if (!isPlainObject(copy.marsFactory)) return { ok: false, reason: 'Ungültige Mars-Fabrikdaten.', sourceVersion: declaredVersion };
      const mf = { ...copy.marsFactory };
      for (const field of ['queue', 'finished']) {
        if (mf[field] !== undefined) {
          const parsed = validateObjectArray(mf[field]);
          if (!parsed) return { ok: false, reason: `Ungültige Mars-Fabrikl–iste (${field}).`, sourceVersion: declaredVersion };
          mf[field] = parsed;
        }
      }
      copy.marsFactory = mf;
    }
    for (const mapField of ['earthDepotOres', 'marsDepotOres', 'marsDepotProducts']) {
      if (copy[mapField] !== undefined) {
        if (!isPlainObject(copy[mapField])) {
          return { ok: false, reason: `Ungültige Mars-Lagerdaten (${mapField}).`, sourceVersion: declaredVersion };
        }
        copy[mapField] = sanitizeCountMap(copy[mapField], 1e12);
      }
    }
    mars = copy;
  }

  let depot: any = raw.depot ?? null;
  if (depot !== null) {
    if (!isPlainObject(depot)) return { ok: false, reason: 'Ungültige Depotdaten.', sourceVersion: declaredVersion };
    if ((depot.ores !== undefined && !isPlainObject(depot.ores)) ||
        (depot.products !== undefined && !isPlainObject(depot.products))) {
      return { ok: false, reason: 'Ungültige Depotbestände.', sourceVersion: declaredVersion };
    }
    depot = { ...depot };
    if (depot.ores !== undefined) depot.ores = sanitizeCountMap(depot.ores, 1e12);
    if (depot.products !== undefined) depot.products = sanitizeCountMap(depot.products, 1e12);
  }

  if (raw.hangar !== undefined && raw.hangar !== null && !isPlainObject(raw.hangar)) {
    return { ok: false, reason: 'Ungültige Hangardaten.', sourceVersion: declaredVersion };
  }
  let mission: any = raw.mission ?? null;
  if (mission !== null) {
    if (!isPlainObject(mission)) {
      return { ok: false, reason: 'Ungültige Missionsdaten.', sourceVersion: declaredVersion };
    }
    const copy = { ...mission };
    for (const field of ['availableMissions']) {
      if (copy[field] !== undefined) {
        const parsed = validateObjectArray(copy[field]);
        if (!parsed) return { ok: false, reason: `Ungültige Missionsliste (${field}).`, sourceVersion: declaredVersion };
        copy[field] = parsed;
      }
    }
    for (const field of ['completedMissionIds', 'rerolledMissionIds']) {
      if (copy[field] !== undefined) {
        if (!Array.isArray(copy[field]) || copy[field].some((v: unknown) => typeof v !== 'string')) {
          return { ok: false, reason: `Ungültige Missions-ID-Liste (${field}).`, sourceVersion: declaredVersion };
        }
        copy[field] = [...copy[field]];
      }
    }
    mission = copy;
  }
  let subsurfaceStations: any[] = [];
  if (raw.subsurfaceStations !== undefined) {
    if (!Array.isArray(raw.subsurfaceStations)) return { ok: false, reason: 'Ungültige Stationsdaten.', sourceVersion: declaredVersion };
    subsurfaceStations = raw.subsurfaceStations
      .map((s: unknown, index: number) => sanitizeSubsurfaceStationEntry(s, index))
      .filter((s: Record<string, any> | null): s is Record<string, any> => s !== null);
  }

  const planet = raw.planet === 'mars' ? 'mars' : 'earth';
  const timestamp = clampFinite(raw.timestamp, 0, Number.MAX_SAFE_INTEGER, 0);
  const normalized: Record<string, any> = {
    ...raw,
    version: CURRENT_SAVE_VERSION,
    timestamp,
    planet,
    player: { ...raw.player },
    grid,
    buildings,
    refinery,
    mars,
    depot,
    mission,
    subsurfaceStations
  };

  return { ok: true, data: normalized, sourceVersion: declaredVersion };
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
  if (typeof ins.deductible === 'number' && Number.isFinite(ins.deductible) && ins.deductible >= 0) {
    result.deductible = Math.round(Math.min(1e9, ins.deductible));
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
  static failedSlotIds = new Set<number>();
  static deletedSlotIds = new Set<number>();
  static lastSaveError: string | null = null;
  static lastSaveErrorSlot: number | null = null;
  static lastImportError: string | null = null;
  static lastLoadRestoredFromBackupSlot: number | null = null;
  static _lastLoadedScene: any = null;

  static _isSlotWriteBlocked(slotId: number): boolean {
    if (!SaveSystem.lastLoadFailed) return false;
    if (SaveSystem.failedSlotIds.size === 0) return true;
    return SaveSystem.failedSlotIds.has(slotId);
  }

  static getSessionSlotId(scene: any): number {
    const loaded = scene && typeof scene._loadedSlotId === 'number' ? scene._loadedSlotId : null;
    if (loaded !== null && loaded >= 1 && loaded <= 3) return Math.floor(loaded);
    return SaveSystem.getActiveSlotId();
  }

  static _prepareSaveData(raw: unknown): PreparedSaveResult {
    return prepareSaveData(raw);
  }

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
    const id = normalizeSlotId(slotId);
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
      const timestamp = clampFinite(data.timestamp, 0, Number.MAX_SAFE_INTEGER, 0);
      const date = timestamp > 0 ? new Date(timestamp) : null;
      const hasValidDate = !!date && !Number.isNaN(date.getTime());
      const dateFormatted = hasValidDate
        ? `${date!.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} ${date!.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`
        : 'Unbekannt';

      return {
        slotId,
        key,
        exists: true,
        isCurrent,
        label: `Slot ${slotId}${slotId === 1 ? ' (Hauptspiel)' : ''}`,
        level: clampInt(p.level, 1, 9999, 1),
        cash: clampFinite(p.cash, -1e9, 1e12, 0),
        highestDepth: clampInt(p.highestDepthReached, 0, 1000000, 0),
        timestamp,
        dateFormatted,
        drillTier: clampInt(p.drillTier, 1, 9999, 1),
        tankTier: clampInt(p.tankTier, 1, 9999, 1)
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

    // Abgebaute Kacheln ermitteln: Kombination aus gs.destroyedTiles und allen leeren Kacheln in gs.tiles (nur gy > 0).
    // gs.tiles wird dabei in einem einzigen Durchlauf gescannt; die Einfügereihenfolge bleibt exakt erhalten.
    const destroyedSet = new Set<string>();
    const emptyPositiveTileKeys: string[] = [];
    const exploredFromTiles: string[] = [];
    if (gs.destroyedTiles) {
      gs.destroyedTiles.forEach((key: string) => {
        const commaIdx = key.indexOf(',');
        if (commaIdx === -1) return;
        const gy = parseInt(key.substring(commaIdx + 1), 10);
        if (gy > 0) destroyedSet.add(key);
      });
    }
    if (gs.tiles) {
      gs.tiles.forEach((tile: any, key: string) => {
        if (!tile) return;
        const isEmpty = tile.type === TILE_TYPES.EMPTY;
        if (isEmpty) {
          const commaIdx = key.indexOf(',');
          if (commaIdx !== -1) {
            const gy = parseInt(key.substring(commaIdx + 1), 10);
            if (gy > 0) emptyPositiveTileKeys.push(key);
          }
        }
        if (tile.explored || isEmpty) exploredFromTiles.push(key);
      });
    }
    for (const key of emptyPositiveTileKeys) destroyedSet.add(key);
    const destroyedTiles = Array.from(destroyedSet);

    // Aufgedeckte Kacheln ermitteln (alle abgebauten Kacheln sind automatisch auch aufgedeckt)
    const preservedExplored = new Set<string>(destroyedTiles);
    if (gs.exploredTiles) {
      gs.exploredTiles.forEach((k: string) => preservedExplored.add(k));
    }
    for (const key of exploredFromTiles) preservedExplored.add(key);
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
          disabledOres: Array.isArray(pb.disabledOres) ? [...pb.disabledOres] : [],
          autoTransfer: !!pb.autoTransfer,
          coalTarget: pb.coalTarget || 'depot',
          droneConfigs: Array.isArray(pb.droneConfigs)
            ? pb.droneConfigs.slice(0, 3).map((cfg: any) => ({
                targetOre: typeof cfg?.targetOre === 'string' ? cfg.targetOre : 'auto',
                disabledOres: Array.isArray(cfg?.disabledOres)
                  ? cfg.disabledOres.filter((o: unknown): o is string => typeof o === 'string')
                  : [],
                autoTransfer: !!cfg?.autoTransfer,
                coalTarget: cfg?.coalTarget === 'factory' ? 'factory' : 'depot'
              }))
            : undefined,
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

    // Gelandete (und teils beschädigte) Boulder brauchen eine explizite persistierte
    // Darstellung; sonst wird die Landezelle als leere Kachel wiederhergestellt.
    const collectBoulders = (map: any, isMars: boolean): BoulderSaveEntry[] => {
      const out: BoulderSaveEntry[] = [];
      if (!map || typeof map.forEach !== 'function') return out;
      const defaultMaxHp = isMars ? 280 : 110;
      map.forEach((tile: any, key: string) => {
        if (!tile || tile.type !== TILE_TYPES.BOULDER || !isValidTileKey(key)) return;
        if (tile.indestructible) return;
        if (tile.explored === false) return;
        const maxHp = clampFinite(tile.maxHp, 1, 1e9, defaultMaxHp);
        const hp = clampFinite(tile.hp, 0, maxHp, maxHp);
        out.push({ key, hp, maxHp });
      });
      return out;
    };
    const earthBoulderSource = gs.earthTiles || (savedPlanet === 'earth' ? gs.tiles : null);
    const marsBoulderSource = gs.marsTiles || (savedPlanet === 'mars' ? gs.tiles : null);
    const earthBoulders = collectBoulders(earthBoulderSource, false);
    const marsBoulders = collectBoulders(marsBoulderSource, true);

    return {
      version: CURRENT_SAVE_VERSION,
      timestamp: Date.now(),
      planet: savedPlanet,
      player: {
        cash: p.cash,
        level: p.level,
        xp: p.xp,
        xpNeeded: p.xpNeeded,
        highestDepthReached: p.highestDepthReached || 0,
        highestMarsDepthReached: p.highestMarsDepthReached || 0,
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
        name: p.name || safeGetStorageItem('vein_player_name') || 'Fahrer',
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
        directionLockUserToggled: !!p.directionLockUserToggled,
        autoDrillEnabled: p.autoDrillEnabled !== undefined ? !!p.autoDrillEnabled : true,
        headlightsEnabled: p.headlightsEnabled !== undefined ? !!p.headlightsEnabled : true,
        stats: {
          totalTilesMined: p.stats?.totalTilesMined || 0,
          totalOresMined: { ...(p.stats?.totalOresMined || {}) },
          totalCashEarned: typeof p.stats?.totalCashEarned === 'number' ? p.stats.totalCashEarned : Math.max(0, p.cash || 0),
          missionsCompleted: p.stats?.missionsCompleted || 0,
          researchCompleted: p.stats?.researchCompleted || 0,
          cachesOpened: p.stats?.cachesOpened || 0,
          fossilsByType: { ...(p.stats?.fossilsByType || {}) },
          tntDetonated: p.stats?.tntDetonated || 0,
          sonarPings: p.stats?.sonarPings || 0,
          playTimeSeconds: Math.floor(p.stats?.playTimeSeconds || 0),
          waterSamplesFound: p.stats?.waterSamplesFound || 0,
          waterSamplesSold: p.stats?.waterSamplesSold || 0
        },
        gadgets: { ...(p.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 }) },
        earthGadgets: { ...((scene.currentPlanet === 'mars' ? p.earthGadgets : p.gadgets) || { dynamite: 0, fuel_canister: 0, repair_kit: 0 }) },
        marsGadgets: { ...((scene.currentPlanet === 'mars' ? p.gadgets : p.marsGadgets) || { dynamite: 0, fuel_canister: 0, repair_kit: 0 }) },
        archivedMails: Array.isArray(p.archivedMails) ? p.archivedMails.slice(0, 40) : [],
        activeResearchJobs: Array.isArray(p.activeResearchJobs) ? p.activeResearchJobs.slice(0, 20).map((j: any) => ({ ...j })) : [],
        researchMails: Array.isArray(p.researchMails) ? p.researchMails.slice(0, 30).map((m: any) => ({ ...m })) : [],
        dismissedFunMails: Array.isArray(p.dismissedFunMails) ? [...p.dismissedFunMails] : [],
        readMailIds: Array.isArray(p.readMailIds) ? p.readMailIds.slice(-250) : [],
        mailReceivedAt: (p.mailReceivedAt && typeof p.mailReceivedAt === 'object') ? { ...p.mailReceivedAt } : {},
        isDevCheatSave: !!p.isDevCheatSave,
        marsVictoryAwarded: !!p.marsVictoryAwarded,
        alienBlueprintFound: !!p.alienBlueprintFound,
        alienBlueprintResearched: !!p.alienBlueprintResearched,
        alienDrillerUnlocked: !!p.alienDrillerUnlocked,
        alienDrillerActive: !!p.alienDrillerActive,
        xenoLaserTier: Math.max(1, Math.min(3, Number(p.xenoLaserTier) || 1)),
        researchedXenoLaserTier: Math.max(1, Math.min(3, Number(p.researchedXenoLaserTier) || 1)),
        firstRocketCountdownPlayed: !!p.firstRocketCountdownPlayed,
        customization: p.customization ? { ...p.customization, unlockedPaints: [...(p.customization.unlockedPaints || ['default'])], paintPricingVersion: 1 } : null
      },
      grid: {
        destroyedTiles: earthDestroyed,
        exploredTiles: earthExplored,
        marsDestroyedTiles: marsDestroyed,
        marsExploredTiles: marsExplored,
        exploredStamps: (gs.exploredStamps || []).slice(-8000),
        boulderTiles: earthBoulders,
        marsBoulderTiles: marsBoulders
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

  static save(scene: any): boolean {
    if (SaveSystem.isClearing || SaveSystem.isLoading) return false;
    const sessionId = SaveSystem.getSessionSlotId(scene);
    // Autosave darf einen vom Spieler explizit gelöschten Slot niemals wiederbeleben.
    if (SaveSystem.deletedSlotIds.has(sessionId)) return false;
    return SaveSystem.saveToSlot(scene, sessionId);
  }

  static saveGame(scene: any): boolean {
    return SaveSystem.save(scene);
  }

  static saveToSlot(scene: any, slotId: number): boolean {
    if (SaveSystem.isClearing || SaveSystem.isLoading) return false;
    if (!scene || !scene.player || !scene.gridSystem) return false;

    const id = normalizeSlotId(slotId);
    const key = SaveSystem.getSlotKey(id);
    SaveSystem.lastSaveErrorSlot = id;

    // Schutz vor Datenverlust: Wenn das Laden dieses bestehenden Spielstands fehlschlug,
    // darf er nicht durch ein uninitialisiertes Neuspiel überschrieben werden. Andere Slots bleiben speicherbar.
    if (SaveSystem._isSlotWriteBlocked(id)) {
      try {
        const existingRaw = localStorage.getItem(key);
        if (existingRaw) {
          SaveSystem.lastSaveError = `Slot ${id} ist nach einem Ladefehler schreibgeschützt.`;
          console.warn(`[SaveSystem] Speichern auf Slot ${id} blockiert, um bestehende Daten nach Ladefehler zu schützen.`);
          return false;
        }
      } catch (_) {}
    }

    try {
      const saveData = SaveSystem.buildSaveDataObject(scene);
      if (!saveData) {
        SaveSystem.lastSaveError = 'Spielstand konnte nicht erstellt werden.';
        return false;
      }
      saveData.version = CURRENT_SAVE_VERSION;
      // Einmalig serialisieren und dieselbe JSON-Payload für Haupt- und Backup-Slot verwenden.
      const jsonStr = JSON.stringify(saveData);
      let persistedJson = jsonStr;
      let written = false;

      // 1. ZUERST den aktuellen Hauptspielstand schreiben
      try {
        localStorage.setItem(key, jsonStr);
        written = true;
      } catch (writeErr) {
        if (isQuotaError(writeErr)) {
          console.warn(`[SaveSystem] Quota überschritten beim Speichern auf Slot ${id}, versuche Bereinigung...`, writeErr);
          // Nur das Backup dieses Slots anfassen - niemals andere Slots - und die
          // aufgedeckte Karte nie stillschweigend kürzen.
          // Wichtig: Das alte Backup wird vor dem Retry entfernt, aber bei einem
          // endgültigen Schreibfehler wiederhergestellt, damit es nicht verloren geht.
          const backupKey = key + '_backup';
          let previousBackup: string | null = null;
          let backupReadable = false;
          try {
            previousBackup = localStorage.getItem(backupKey);
            backupReadable = true;
          } catch (_) {}
          let backupRemoved = false;
          if (backupReadable) {
            try {
              localStorage.removeItem(backupKey);
              backupRemoved = true;
            } catch (_) {}
          }
          const restorePreviousBackup = () => {
            if (!backupRemoved || previousBackup === null) return;
            try {
              localStorage.setItem(backupKey, previousBackup);
            } catch (restoreErr) {
              console.warn('[SaveSystem] Altes Backup konnte nach fehlgeschlagenem Speichern nicht wiederhergestellt werden:', restoreErr);
            }
          };
          try {
            localStorage.setItem(key, jsonStr);
            written = true;
          } catch (secondErr) {
            if (isQuotaError(secondErr)) {
              try {
                const reducedData = {
                  ...saveData,
                  grid: { ...(saveData.grid || {}), exploredStamps: [] }
                };
                const reducedJson = JSON.stringify(reducedData);
                localStorage.setItem(key, reducedJson);
                persistedJson = reducedJson;
                written = true;
                console.info('[SaveSystem] Speichern nach Quota-Bereinigung (nur exploredStamps verworfen) erfolgreich!');
              } catch (thirdErr) {
                restorePreviousBackup();
                console.error('Kritischer Fehler beim Speichern auf Slot ' + id + ':', thirdErr);
                SaveSystem.lastSaveError = 'Speicher voll – Spielstand konnte nicht gespeichert werden.';
                return false;
              }
            } else {
              restorePreviousBackup();
              console.error('Kritischer Fehler beim Speichern auf Slot ' + id + ':', secondErr);
              SaveSystem.lastSaveError = 'Speicherzugriff fehlgeschlagen – Spielstand konnte nicht gespeichert werden.';
              return false;
            }
          }
        } else {
          console.error('Kritischer Fehler beim Speichern auf Slot ' + id + ':', writeErr);
          SaveSystem.lastSaveError = 'Speicherzugriff fehlgeschlagen – Spielstand konnte nicht gespeichert werden.';
          return false;
        }
      }
      if (!written) return false;

      // 2. Rollierendes Backup NACH erfolgreichem Hauptspeichern anlegen (auch für große Spielstände,
      // damit das Backup nicht dauerhaft veraltet).
      try {
        localStorage.setItem(key + '_backup', persistedJson);
      } catch (backupErr) {
        console.warn('[SaveSystem] Backup konnte nicht geschrieben werden:', backupErr);
      }

      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.failedSlotIds.delete(id);
      SaveSystem.deletedSlotIds.delete(id);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
      return true;
    } catch (err) {
      console.error('Kritischer Fehler beim Speichern auf Slot ' + id + ':', err);
      SaveSystem.lastSaveError = 'Spielstand konnte nicht gespeichert werden.';
      return false;
    }
  }

  static load(scene: any): boolean {
    const activeId = SaveSystem.getActiveSlotId();
    return SaveSystem.loadSlot(scene, activeId);
  }

  static loadSlot(scene: any, slotId: number, options?: { suppressNotify?: boolean }): boolean {
    if (!scene || !scene.player || !scene.gridSystem) return false;

    const id = normalizeSlotId(slotId);
    SaveSystem.lastSaveError = null;
    SaveSystem.lastSaveErrorSlot = null;
    if (!SaveSystem.lastLoadFailed) SaveSystem.failedSlotIds.clear();
    SaveSystem.lastLoadRestoredFromBackupSlot = null;

    const key = SaveSystem.getSlotKey(id);
    let raw: string | null = null;
    let backupRaw: string | null = null;
    try {
      raw = localStorage.getItem(key);
    } catch (e) {
      console.warn('LocalStorage-Fehler beim Laden von Slot ' + id + ':', e);
    }
    try {
      backupRaw = localStorage.getItem(key + '_backup');
    } catch (_) {}

    const isAbsent = (value: string | null): boolean => value === null || value === '';

    const attempt = (candidateRaw: string | null, fromBackup: boolean): 'ok' | 'empty' | 'corrupt' | 'newer' | 'loadfail' => {
      if (candidateRaw === null || candidateRaw === '') return 'empty';
      let parsed: unknown;
      try {
        parsed = JSON.parse(candidateRaw);
      } catch (parseErr) {
        console.warn(`${fromBackup ? 'Backup' : 'Hauptspeicherstand'} für Slot ${id} ist defektes JSON.`, parseErr);
        return 'corrupt';
      }
      // Vor dem Anfassen der laufenden Szene validieren + in einen Kandidaten migrieren.
      const prepared = prepareSaveData(parsed);
      if (!prepared.ok) {
        console.warn(`${fromBackup ? 'Backup' : 'Hauptspeicherstand'} für Slot ${id} ungültig: ${prepared.reason || 'unbekannt'}`);
        return prepared.newerVersion ? 'newer' : 'corrupt';
      }
      const ok = SaveSystem.loadData(scene, prepared.data, fromBackup ? `Slot ${id} (Backup)` : `Slot ${id}`, {
        persistSlotId: id,
        sourceVersion: prepared.sourceVersion,
        suppressNotify: options?.suppressNotify
      });
      return ok ? 'ok' : 'loadfail';
    };

    let result = attempt(raw, false);
    let restoredFromBackup = false;
    if (result === 'newer') {
      // Einen Spielstand einer neueren Spielversion niemals mit diesem Build herabstufen/überschreiben.
      SaveSystem.failedSlotIds.add(id);
      SaveSystem.lastLoadFailed = true;
      return false;
    }
    if (result !== 'ok') {
      const backupResult = attempt(backupRaw, true);
      if (backupResult === 'ok') {
        result = 'ok';
        restoredFromBackup = true;
        SaveSystem.lastLoadRestoredFromBackupSlot = id;
        console.info(`[SaveSystem] Slot ${id} erfolgreich aus Backup wiederhergestellt!`);
      } else if (backupResult === 'newer') {
        SaveSystem.failedSlotIds.add(id);
        SaveSystem.lastLoadFailed = true;
        return false;
      }
    }

    if (result === 'ok') {
      SaveSystem.setActiveSlotId(id);
      scene._loadedSlotId = id;
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.failedSlotIds.delete(id);
      SaveSystem.deletedSlotIds.delete(id);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
      if (restoredFromBackup) {
        // Haupt- und Backup-Spielstand aus der validierten geladenen Szene reparieren, damit
        // ein fehlender/defekter Hauptspielstand den Slot nicht dauerhaft im Ein-Kopie-Zustand lässt.
        try {
          const repaired = SaveSystem.saveToSlot(scene, id);
          if (!repaired) {
            console.warn(`[SaveSystem] Backup für Slot ${id} geladen, aber Reparatur des Hauptslots fehlgeschlagen.`);
          }
        } catch (repairErr) {
          console.warn(`[SaveSystem] Backup für Slot ${id} geladen, aber Reparatur fehlgeschlagen:`, repairErr);
        }
      }
      return true;
    }

    if (result === 'empty' && isAbsent(raw) && isAbsent(backupRaw)) {
      // Frischer/leerer Slot: nur als frisch behandeln, wenn weder Haupt- noch Backup-Spielstand existieren.
      scene._loadedSlotId = id;
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.failedSlotIds.delete(id);
      SaveSystem.deletedSlotIds.delete(id);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
      return false;
    }

    // Haupt- und Backup-Spielstand fehlgeschlagen: vorhandene Rohdaten nur dieses Slots schützen.
    SaveSystem.failedSlotIds.add(id);
    SaveSystem.lastLoadFailed = true;
    return false;
  }

  static loadData(
    scene: any,
    data: any,
    sourceLabel = 'Speicherstand',
    options?: {
      deferOfflinePersist?: boolean;
      persistSlotId?: number;
      sourceVersion?: number;
      suppressNotify?: boolean;
      deferOfflineReport?: boolean;
      resultFlags?: {
        offlineRewardsGranted: boolean;
        offlineStateAdvanced?: boolean;
        offlinePersistFailed?: boolean;
        offlineReport?: any;
      };
    }
  ): boolean {
    if (!scene || !scene.player || !scene.gridSystem || !data || !data.player) return false;

    // Vor dem Anfassen laufender Szenenzustände validieren/migrieren.
    const prepared = prepareSaveData(data);
    if (!prepared.ok || !prepared.data) return false;
    const sourceVersion = typeof options?.sourceVersion === 'number' ? options.sourceVersion : prepared.sourceVersion;
    data = prepared.data;

    SaveSystem.isLoading = true;
    if (scene) scene.isRestoringState = true;
    let loadedSuccessfully = false;
    let offlineStateAdvanced = false;
    const nowMs = Date.now();
    let savedRefineryTimestamp: number | undefined;
    let savedMarsFactoryTimestamp: number | undefined;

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
      // Roboterarme (Tank & Reparatur) sofort für den geladenen Planeten zurücksetzen
      if (p) {
        p.repairArm?.clear?.();
        p.refuelBeam?.clear?.();
        if (p.repairArmState) {
          p.repairArmState.isWelding = false;
          p.repairArmState.activeWeight = 0;
          p.repairArmState.isParkedDrawn = false;
          p.repairArmState.lastBaseX = -9999;
          p.repairArmState.lastBaseY = -9999;
        }
        if (p.fuelArmState) {
          p.fuelArmState.activeWeight = 0;
          p.fuelArmState.isParkedDrawn = false;
          p.fuelArmState.isDockedOnVehicle = false;
          p.fuelArmState.lastBaseX = -9999;
          p.fuelArmState.lastBaseY = -9999;
        }
      }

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

      // Persistierte Boulder-Kacheln wiederherstellen (inkl. gelandeter/teils beschädigter Boulder).
      const restoreBoulders = (
        entries: any,
        map: Map<string, any>,
        destroyedSet: Set<string>,
        exploredSet: Set<string>,
        isMars: boolean
      ) => {
        if (!Array.isArray(entries)) return;
        const defaultMaxHp = isMars ? 280 : 110;
        for (const entry of entries) {
          if (!entry || !isValidTileKey(entry.key)) continue;
          const maxHp = clampFinite(entry.maxHp, 1, 1e9, defaultMaxHp);
          const hp = clampFinite(entry.hp, 0, maxHp, maxHp);
          const key = entry.key;
          map.set(key, {
            type: TILE_TYPES.BOULDER,
            ore: null,
            hp,
            maxHp,
            indestructible: false,
            explored: true
          });
          destroyedSet.delete(key);
          exploredSet.add(key);
        }
      };
      restoreBoulders(data.grid?.boulderTiles, gs.earthTiles, gs.earthDestroyedTiles, gs.earthExploredTiles, false);
      restoreBoulders(data.grid?.marsBoulderTiles, gs.marsTiles, gs.marsDestroyedTiles, gs.marsExploredTiles, true);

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

      p.cash = clampFinite(data.player.cash, -1e9, 1e12, 0);
      // Nur Legacy-Migrationsheuristik; niemals stillschweigend 60 Bargeld bei aktuellen Spielständen löschen.
      if (sourceVersion < 2 && p.cash === 60 && (data.player.highestDepthReached || 0) <= 0 && (!data.player.stats || (data.player.stats.totalTilesMined || 0) === 0)) {
        p.cash = 0;
      }
      p.level = clampInt(data.player.level, 1, 9999, 1);
      p.xp = clampFinite(data.player.xp, 0, 1e12, 0);
      p.xpNeeded = clampFinite(data.player.xpNeeded, 1, 1e12, 350);
      p.highestDepthReached = clampInt(data.player.highestDepthReached, 0, 1000000, 0);
      p.highestMarsDepthReached = clampInt(data.player.highestMarsDepthReached, 0, 1000000, 0);

      // Mars-Forschung VOR der Neuberechnung abgeleiteter Frachtwerte wiederherstellen.
      p.marsResearch = sanitizeMarsResearch(data.player.marsResearch);
      p.marsCargoResearchBonusApplied = clampInt(data.player.marsCargoResearchBonusApplied, 0, 3, 0);

      const maxTankTier = TANK_TIERS.length;
      const maxHullTier = HULL_TIERS.length;
      const maxDrillTier = DRILL_TIERS.length;
      const maxEngineTier = ENGINE_TIERS.length;
      const maxCargoTier = CARGO_TIERS.length;
      const maxSensorTier = SENSOR_TIERS.length;

      p.tankTier = clampInt(data.player.tankTier, 1, maxTankTier, 1);
      p.researchedTankTier = clampInt(data.player.researchedTankTier, 1, maxTankTier, p.tankTier);
      if (p.upgradeTank) {
        p.upgradeTank(p.tankTier);
      }
      const rawSavedFuel = clampFinite(data.player.fuel, 0, p.maxFuel, p.maxFuel);
      p.fuel = (p.tankTier === 1 && rawSavedFuel >= 39.5) ? p.maxFuel : rawSavedFuel;
      p.batteryTier = clampInt(data.player.batteryTier, 1, 10, 1);

      p.hullTier = clampInt(data.player.hullTier, 1, maxHullTier, 1);
      p.researchedHullTier = clampInt(data.player.researchedHullTier, 1, maxHullTier, p.hullTier);
      if (p.upgradeHull) {
        p.upgradeHull(p.hullTier);
      }

      p.drillTier = clampInt(data.player.drillTier, 1, maxDrillTier, 1);
      p.researchedDrillTier = clampInt(data.player.researchedDrillTier, 1, maxDrillTier, p.drillTier);
      const parsedPower = typeof data.player.drillPower === 'number' ? data.player.drillPower : parseFloat(data.player.drillPower);
      p.drillPower = clampFinite(parsedPower, 1, 1e9, DRILL_DPS[(p.drillTier || 1) - 1] || 38);
      if (p.updateDrillTexture) {
        p.updateDrillTexture();
      }

      p.engineTier = clampInt(data.player.engineTier, 1, maxEngineTier, 1);
      p.researchedEngineTier = clampInt(data.player.researchedEngineTier, 1, maxEngineTier, p.engineTier);
      if (p.upgradeEngine) {
        p.upgradeEngine(p.engineTier);
      }

      p.cargoTier = clampInt(data.player.cargoTier, 1, maxCargoTier, 1);
      p.researchedCargoTier = clampInt(data.player.researchedCargoTier, 1, maxCargoTier, p.cargoTier);
      if (p.upgradeCargo) {
        p.upgradeCargo(p.cargoTier);
      }
      const resolvedCargo = sanitizeCargoArray(data.player.cargo, p.maxCargo);
      p.cargo = resolvedCargo;

      p.sensorTier = clampInt(data.player.sensorTier, 1, maxSensorTier, 1);
      p.researchedSensorTier = clampInt(data.player.researchedSensorTier, 1, maxSensorTier, p.sensorTier);
      const sensorData = SENSOR_TIERS[p.sensorTier - 1] || SENSOR_TIERS[0];
      p.sensorRadius = clampFinite(data.player.sensorRadius, 0.5, 100, sensorData.radius || 1.8);

      p.discoveredOres = new Set(sanitizeStringArray(data.player.discoveredOres));
      resolvedCargo.forEach((c: any) => {
        const oreType = typeof c === 'string' ? c : c?.type;
        if (oreType) p.discoveredOres.add(oreType);
      });
      if (isPlainObject(data.depot?.ores)) {
        Object.keys(data.depot.ores).forEach((ore) => {
          if (typeof data.depot.ores[ore] === 'number' && data.depot.ores[ore] > 0) p.discoveredOres.add(ore);
        });
      }
      p.discoveredProducts = new Set(sanitizeStringArray(data.player.discoveredProducts));
      p.discoveredSpecialTiles = new Set(sanitizeStringArray(data.player.discoveredSpecialTiles));
      p.seenGeologistQuests = new Set(sanitizeStringArray(data.player.seenGeologistQuests));
      p.geologistQuestCounts = sanitizeCountMap(data.player.geologistQuestCounts, 1e9);
      p.completedMarsGeologistQuestIds = new Set(sanitizeStringArray(data.player.completedMarsGeologistQuestIds));
      p.waterSamples = clampInt(data.player.waterSamples, 0, 1e9, 0);
      p.hasFlownToMars = !!data.player.hasFlownToMars || savedPlanet === 'mars' || data.planet === 'mars';

      p.hull = clampFinite(data.player.hull, 0, p.maxHull, p.maxHull);
      const rawPlayerName = (typeof data.player.name === 'string' && data.player.name) || safeGetStorageItem('vein_player_name') || 'Fahrer';
      p.name = sanitizePlayerName(rawPlayerName, 'Fahrer');
      p.firstRescueUsed = typeof data.player.firstRescueUsed === 'boolean'
        ? data.player.firstRescueUsed
        : (typeof data.player.freeRescues === 'number' ? data.player.freeRescues <= 0 : false);
      p.freeRescues = p.firstRescueUsed ? 0 : 1;
      p.activeInsurance = sanitizeActiveInsurance(data.player.activeInsurance);
      p.archivedMails = Array.isArray(data.player.archivedMails) ? data.player.archivedMails.slice(0, 40) : [];
      p.activeResearchJobs = Array.isArray(data.player.activeResearchJobs)
        ? data.player.activeResearchJobs
            .filter((j: any) => j && typeof j.trackId === 'string' && Number.isFinite(Number(j.endsAt)))
            .slice(0, 20)
            .map((j: any) => ({
              trackId: sanitizeShortText(j.trackId, 40) || 'tank',
              targetTier: clampInt(j.targetTier, 1, 20, 1),
              tierName: sanitizeShortText(j.tierName, 120) || 'Technologie',
              stat: sanitizeShortText(j.stat, 60) || '',
              startedAt: Number.isFinite(Number(j.startedAt)) ? Number(j.startedAt) : Date.now(),
              endsAt: Number(j.endsAt),
              depotTab: j.depotTab === 'shop' ? 'shop' : 'upgrades',
              scrollTargetId: sanitizeShortText(j.scrollTargetId, 80) || 'depot-card-tank',
              planet: j.planet === 'mars' ? 'mars' : 'earth'
            }))
        : [];
      p.researchMails = Array.isArray(data.player.researchMails)
        ? data.player.researchMails
            .filter((m: any) => m && typeof m.id === 'string' && typeof m.trackId === 'string')
            .slice(0, 30)
            .map((m: any) => ({
              id: sanitizeShortText(m.id, 80) || `res_${Date.now()}`,
              trackId: sanitizeShortText(m.trackId, 40) || 'tank',
              targetTier: clampInt(m.targetTier, 1, 20, 1),
              tierName: sanitizeShortText(m.tierName, 120) || 'Technologie',
              stat: sanitizeShortText(m.stat, 60) || '',
              depotTab: m.depotTab === 'shop' ? 'shop' : 'upgrades',
              scrollTargetId: sanitizeShortText(m.scrollTargetId, 80) || 'depot-card-tank',
              completedAt: Number.isFinite(Number(m.completedAt)) ? Number(m.completedAt) : Date.now(),
              planet: m.planet === 'mars' ? 'mars' : 'earth'
            }))
        : [];
      p.dismissedFunMails = Array.isArray(data.player.dismissedFunMails) ? data.player.dismissedFunMails.slice(0, 200) : [];
      p.readMailIds = Array.isArray(data.player.readMailIds)
        ? data.player.readMailIds
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 120)
          .slice(-250)
        : [];
      if (scene.hud?.missionsModal) {
        scene.hud.missionsModal.readMailIds = new Set(p.readMailIds);
      }
      p.mailReceivedAt = isPlainObject(data.player.mailReceivedAt) ? { ...data.player.mailReceivedAt } : {};
      p.isDevCheatSave = !!data.player.isDevCheatSave;
      p.marsVictoryAwarded = !!data.player.marsVictoryAwarded;
      p.alienBlueprintFound = !!data.player.alienBlueprintFound;
      p.alienBlueprintResearched = !!(data.player.alienBlueprintResearched || data.player.alienDrillerUnlocked);
      p.alienDrillerUnlocked = !!data.player.alienDrillerUnlocked;
      p.alienDrillerActive = !!(data.player.alienDrillerActive && p.alienDrillerUnlocked);
      p.xenoLaserTier = Math.max(1, Math.min(3, Number(data.player.xenoLaserTier) || 1));
      p.researchedXenoLaserTier = Math.max(p.xenoLaserTier, Math.min(3, Number(data.player.researchedXenoLaserTier) || 1));
      if (typeof p.setAlienDrillerActive === 'function') {
        p.setAlienDrillerActive(p.alienDrillerActive);
      }
      p.firstRocketCountdownPlayed = !!data.player.firstRocketCountdownPlayed;
      if (isPlainObject(data.player.customization)) {
        const cust = data.player.customization;
        const savedPaint = typeof cust.paint === 'string' && cust.paint ? sanitizeShortText(cust.paint, 64) || 'default' : 'default';
        const hasPricingMigration = Number(cust.paintPricingVersion) >= 1;
        const savedUnlocked = Array.isArray(cust.unlockedPaints)
          ? cust.unlockedPaints.filter((p: unknown): p is string => typeof p === 'string').map((p: string) => sanitizeShortText(p, 64)).filter(Boolean)
          : [];
        const migratedUnlocked = hasPricingMigration
          ? [...new Set(['default', ...savedUnlocked])]
          : [...new Set(['default', savedPaint])];
        p.customization = {
          paint: savedPaint,
          unlockedPaints: migratedUnlocked,
          paintPricingVersion: 1,
          lightStyle: typeof cust.lightStyle === 'string' && cust.lightStyle ? sanitizeShortText(cust.lightStyle, 32) : 'halogen',
          callsign: sanitizeCallsign(cust.callsign, 'VEIN-01'),
          tabletTheme: typeof cust.tabletTheme === 'string' && cust.tabletTheme ? sanitizeShortText(cust.tabletTheme, 32) : 'orange'
        };
      } else {
        p.customization = {
          paint: 'default',
          unlockedPaints: ['default'],
          paintPricingVersion: 1,
          lightStyle: 'halogen',
          callsign: 'VEIN-01',
          tabletTheme: 'orange'
        };
      }
      p.applyCustomization?.();
      p.isGameOver = !!data.player.isGameOver;

      p.components = sanitizeCountMap(data.player.components, 1e9);
      p.factoryProducts = sanitizeCountMap(data.player.factoryProducts, 1e9);
      p.hasPurchasedDynamite = !!data.player.hasPurchasedDynamite;
      p.researchedTnt = clampInt(data.player.researchedTnt, 0, 7, 0);
      p.researchedEmergency = clampInt(data.player.researchedEmergency, 0, 1, 0);
      p.researchedStationFuel = clampInt(data.player.researchedStationFuel, 0, 3, 0);
      p.researchedStationTube = clampInt(data.player.researchedStationTube, 0, 3, 0);
      p.researchedRepeater = clampInt(data.player.researchedRepeater, 1, 4, 1);

      const sanitizeGadgetBucket = (rawObj: unknown): Record<string, number> => {
        const rawG = isPlainObject(rawObj) ? rawObj : {};
        const dyn1 = clampInt(rawG.dynamite_1, 0, 1e9, 0);
        const dyn2 = clampInt(rawG.dynamite_2, 0, 1e9, 0);
        const dyn3 = clampInt(rawG.dynamite_3, 0, 1e9, 0);
        const dyn4 = clampInt(rawG.dynamite_4, 0, 1e9, 0);
        const dyn5 = clampInt(rawG.dynamite_5, 0, 1e9, 0);
        const tieredDynSum = dyn1 + dyn2 + dyn3 + dyn4 + dyn5;
        const legacyDyn = clampInt(rawG.dynamite, 0, 1e9, 0);
        const migratedTier = clampInt(p.researchedTnt, 1, 5, 1);
        const out: Record<string, number> = {
          dynamite: tieredDynSum > 0 ? tieredDynSum : legacyDyn,
          dynamite_1: dyn1,
          dynamite_2: dyn2,
          dynamite_3: dyn3,
          dynamite_4: dyn4,
          dynamite_5: dyn5,
          fuel_canister: clampInt(rawG.fuel_canister, 0, 1e9, 0),
          repair_kit: clampInt(rawG.repair_kit, 0, 1e9, 0),
          vein_repeater: clampInt(rawG.vein_repeater, 0, 1e9, 0),
          tube_s1: clampInt(rawG.tube_s1, 0, 1e9, 0),
          tube_s2: clampInt(rawG.tube_s2, 0, 1e9, 0),
          tube_s3: clampInt(rawG.tube_s3, 0, 1e9, 0),
          fuel_s1: clampInt(rawG.fuel_s1, 0, 1e9, 0),
          fuel_s2: clampInt(rawG.fuel_s2, 0, 1e9, 0),
          fuel_s3: clampInt(rawG.fuel_s3, 0, 1e9, 0)
        };
        if (tieredDynSum === 0 && legacyDyn > 0) {
          out[`dynamite_${migratedTier}`] = legacyDyn;
        }
        return out;
      };
      const earthGadgetsBucket = sanitizeGadgetBucket(
        isPlainObject(data.player.earthGadgets)
          ? data.player.earthGadgets
          : (savedPlanet === 'earth' ? data.player.gadgets : {})
      );
      const marsGadgetsBucket = sanitizeGadgetBucket(
        isPlainObject(data.player.marsGadgets)
          ? data.player.marsGadgets
          : (savedPlanet === 'mars' ? data.player.gadgets : {})
      );
      p.earthGadgets = earthGadgetsBucket as any;
      p.marsGadgets = marsGadgetsBucket as any;
      p._gadgetsPlanet = savedPlanet;
      p.gadgets = (savedPlanet === 'mars' ? marsGadgetsBucket : earthGadgetsBucket) as any;

      // Lebenszeit-Statistiken sind maßgeblich; nur für Legacy-Spielstände ohne Statistiken ableiten.
      const rawStats = isPlainObject(data.player.stats) ? data.player.stats : {};
      const hasSavedTilesMined = typeof rawStats.totalTilesMined === 'number' && Number.isFinite(rawStats.totalTilesMined) && rawStats.totalTilesMined >= 0;
      const derivedTilesMined = countMinedTiles(data.grid?.destroyedTiles) + countMinedTiles(data.grid?.marsDestroyedTiles);
      const resolvedTilesMined = hasSavedTilesMined
        ? clampInt(rawStats.totalTilesMined, 0, 1e12, 0)
        : derivedTilesMined;

      let resolvedOresMined: Record<string, number>;
      if (isPlainObject(rawStats.totalOresMined)) {
        resolvedOresMined = sanitizeCountMap(rawStats.totalOresMined, 1e12);
      } else {
        resolvedOresMined = {};
        resolvedCargo.forEach((ore: any) => {
          const k = typeof ore === 'string' ? ore : ore?.type;
          if (k) resolvedOresMined[k] = Math.max(resolvedOresMined[k] || 0, 1);
        });
        if (isPlainObject(data.depot?.ores)) {
          Object.entries(data.depot.ores as Record<string, unknown>).forEach(([ore, count]) => {
            if (typeof count === 'number' && count > 0) {
              resolvedOresMined[ore] = Math.max(resolvedOresMined[ore] || 0, Math.floor(count));
            }
          });
        }
      }
      const savedCashEarned = clampFinite(rawStats.totalCashEarned, 0, 1e12, Math.max(0, p.cash || 0));

      p.stats = {
        totalTilesMined: resolvedTilesMined,
        totalOresMined: resolvedOresMined,
        totalCashEarned: Math.max(savedCashEarned, Math.max(0, p.cash || 0)),
        missionsCompleted: clampInt(rawStats.missionsCompleted, 0, 1e12, 0),
        researchCompleted: clampInt(rawStats.researchCompleted, 0, 1e12, 0),
        cachesOpened: clampInt(rawStats.cachesOpened, 0, 1e12, 0),
        fossilsByType: sanitizeCountMap(rawStats.fossilsByType, 1e12),
        tntDetonated: clampInt(rawStats.tntDetonated, 0, 1e12, 0),
        sonarPings: clampInt(rawStats.sonarPings, 0, 1e12, 0),
        playTimeSeconds: clampInt(rawStats.playTimeSeconds, 0, 1e12, 0),
        waterSamplesFound: Math.max(
          clampInt(rawStats.waterSamplesFound, 0, 1e12, 0),
          clampInt(rawStats.waterSamplesSold, 0, 1e12, 0),
          p.waterSamples || 0
        ),
        waterSamplesSold: clampInt(rawStats.waterSamplesSold, 0, 1e12, 0)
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
      p.lightIntensity = clampFinite(data.player.lightIntensity, 0.1, 1.0, 0.85);
      p.directionLockUserToggled = !!data.player.directionLockUserToggled;
      if (typeof data.player.directionLockEnabled === 'boolean') {
        // Alte Saves konnten durch einen früheren Bug directionLockEnabled=false enthalten;
        // nur explizite Nutzer-Deaktivierung beibehalten.
        p.directionLockEnabled = data.player.directionLockEnabled || !p.directionLockUserToggled;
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
            pb.tier = clampInt(savedB?.tier, 1, 3, 1);
            pb.storedOres = Array.isArray(savedB?.storedOres) ? savedB.storedOres.slice(0, 500) : [];
            pb.accumulatedCash = clampFinite(savedB?.accumulatedCash, 0, 1e12, 0);
            if (pb.id === 'drone_hangar') {
              pb.targetOre = savedB?.targetOre || 'auto';
              pb.disabledOres = Array.isArray(savedB?.disabledOres)
                ? savedB.disabledOres.filter((o: unknown): o is string => typeof o === 'string')
                : [];
              pb.autoTransfer = !!savedB?.autoTransfer;
              pb.coalTarget = savedB?.coalTarget === 'factory' ? 'factory' : 'depot';
              pb.droneConfigs = Array.isArray(savedB?.droneConfigs)
                ? savedB.droneConfigs.slice(0, 3).map((cfg: any) => ({
                    targetOre: typeof cfg?.targetOre === 'string' ? cfg.targetOre : 'auto',
                    disabledOres: Array.isArray(cfg?.disabledOres)
                      ? cfg.disabledOres.filter((o: unknown): o is string => typeof o === 'string')
                      : [],
                    autoTransfer: !!cfg?.autoTransfer,
                    coalTarget: cfg?.coalTarget === 'factory' ? 'factory' : 'depot'
                  }))
                : undefined;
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

        // Loader rufen process*(Date.now()) intern weiter auf. Ihnen einen synthetischen
        // aktuellen Zeitstempel übergeben, damit sie Offline-Zeit nicht vorzeitig
        // verarbeiten/melden; den gespeicherten Zeitstempel unten wiederherstellen und den
        // einmaligen OfflineShiftCalculator-Durchlauf die Aufholung konsistent behandeln lassen.
        savedRefineryTimestamp = typeof data.refinery?.lastTimestamp === 'number' && Number.isFinite(data.refinery.lastTimestamp)
          ? data.refinery.lastTimestamp
          : undefined;
        savedMarsFactoryTimestamp = typeof data.mars?.marsFactory?.lastTimestamp === 'number' && Number.isFinite(data.mars.marsFactory.lastTimestamp)
          ? data.mars.marsFactory.lastTimestamp
          : undefined;
        if (data.refinery && bs.loadRefinerySaveData) {
          const refineryForLoad = { ...data.refinery, lastTimestamp: nowMs };
          bs.loadRefinerySaveData(refineryForLoad);
          if (savedRefineryTimestamp !== undefined && bs.refinery) {
            bs.refinery.lastTimestamp = savedRefineryTimestamp;
          }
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
          const marsForLoad = data.mars?.marsFactory && typeof data.mars.marsFactory === 'object'
            ? { ...data.mars, marsFactory: { ...data.mars.marsFactory, lastTimestamp: nowMs } }
            : data.mars;
          bs.loadMarsSaveData(marsForLoad);
          if (savedMarsFactoryTimestamp !== undefined && bs.marsFactory) {
            bs.marsFactory.lastTimestamp = savedMarsFactoryTimestamp;
          }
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

      if (!options?.suppressNotify) {
        try {
          scene.events?.emit('notify', `💾 ${sourceLabel} erfolgreich geladen!`);
        } catch (_) {}
      }

      // Offline-Schichtbericht: Wenn Spieler >= 60s weg war (kein Dev-Preset), Offline-Erträge verbuchen & anzeigen
      try {
        const savedTs = Number(data.timestamp || 0);
        const offlineSec = (Number.isFinite(savedTs) && savedTs > 0)
          ? Math.max(0, Math.min(30 * 86400, Math.floor((nowMs - savedTs) / 1000)))
          : 0;
        const isDevPreset = String(sourceLabel || '').includes('🛠️');
        const canApplyOffline = offlineSec >= 60 && !isDevPreset && !!bs && !!p && !p.isGameOver;
        if (canApplyOffline) {
          const report = applyOfflineShiftRewards(bs, p, offlineSec, nowMs);
          // Jedes verarbeitete Offline-Fenster verschiebt Subsystem-Zeitstempel, daher muss es
          // persistiert werden, auch wenn keine Erträge entstanden (verhindert erneutes Abspielen von Teilfortschritt).
          offlineStateAdvanced = true;
          if (options?.resultFlags) {
            options.resultFlags.offlineStateAdvanced = true;
          }
          if ((report.earthFinished + report.marsFinished + report.ppCash + report.droneOresAdded) > 0) {
            if (options?.resultFlags) {
              options.resultFlags.offlineRewardsGranted = true;
              options.resultFlags.offlineReport = report;
            }
            if (!options?.deferOfflineReport) {
              scene.hud?.update?.(true);
              setTimeout(() => {
                scene.hud?.showOfflineShiftReport?.(report);
              }, 650);
            }
          }
        } else if (bs) {
          // Bisheriges Verhalten für kurze Abwesenheiten/Presets/Game-Over-Spielstände beibehalten:
          // abgelaufene Warteschlangen weiterverarbeiten, ohne den Offline-Bericht zu gewähren.
          try { bs.processRefinery?.(nowMs); } catch (_) {}
          try { bs.processMarsFactory?.(nowMs); } catch (_) {}
        }
      } catch (offlineErr) {
        console.warn('Offline-Schichtbericht übersprungen:', offlineErr);
      }

      // Legacy-Saves mit gespeichertem Game-Over lokal sauber zurücksetzen
      if (p.isGameOver) {
        p.isGameOver = false;
      }

      loadedSuccessfully = true;
      SaveSystem._lastLoadedScene = scene;
    } catch (err) {
      console.warn('Fehler beim Einspielen von Daten:', err);
      loadedSuccessfully = false;
    } finally {
      SaveSystem.isLoading = false;
      if (scene) scene.isRestoringState = false;
    }

    if (loadedSuccessfully) {
      // Ein erfolgreiches Laden darf keine veralteten Speicherfehler aus einem vorherigen Vorgang hinterlassen.
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
    }

    // Immer persistieren, wenn Offline-Zeit-Zustand fortgeschritten ist (nicht nur bei Erträgen),
    // damit ein Force-Close Raffinerie-/Mars-Aufholung nicht erneut abspielen kann. Der Import
    // ruft dies mit deferOfflinePersist auf und schreibt den vollständig normalisierten Spielstand selbst transaktional.
    const shouldPersistMigration = loadedSuccessfully &&
      sourceVersion < CURRENT_SAVE_VERSION &&
      options?.persistSlotId !== undefined &&
      !options?.deferOfflinePersist;
    if (loadedSuccessfully && (offlineStateAdvanced || shouldPersistMigration) && !options?.deferOfflinePersist) {
      const targetSlot = normalizeSlotId(options?.persistSlotId ?? SaveSystem.getSessionSlotId(scene));
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.failedSlotIds.delete(targetSlot);
      SaveSystem.deletedSlotIds.delete(targetSlot);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      const persisted = SaveSystem.saveToSlot(scene, targetSlot);
      if (!persisted) {
        if (options?.resultFlags) options.resultFlags.offlinePersistFailed = true;
      }
    }

    return loadedSuccessfully;
  }

  static deleteSlot(slotId: number): boolean {
    try {
      const id = normalizeSlotId(slotId);
      const key = SaveSystem.getSlotKey(id);
      localStorage.removeItem(key);
      localStorage.removeItem(key + '_backup');
      SaveSystem.failedSlotIds.delete(id);
      SaveSystem.deletedSlotIds.add(id);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      const loadedScene = SaveSystem._lastLoadedScene;
      const wasLoadedSlot = !!loadedScene && loadedScene._loadedSlotId === id;
      if (wasLoadedSlot) {
        // Veralteten Geladen-Slot-Cache für die laufende Szene invalidieren.
        loadedScene._loadedSlotId = null;
      }
      if (id === SaveSystem.getActiveSlotId() || wasLoadedSlot) {
        // Verhindern, dass Autosave einen gelöschten aktiven Slot sofort wiederbelebt.
        SaveSystem.hasLoadedSuccessfully = false;
      }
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
    try {
      const key = SaveSystem.getSlotKey(slotId);
      return localStorage.getItem(key) || null;
    } catch (err) {
      console.warn('Export konnte nicht gelesen werden:', err);
      return null;
    }
  }

  static exportSlotEncrypted(slotId: number, scene: any = null): string | null {
    if (scene && SaveSystem.getSessionSlotId(scene) === normalizeSlotId(slotId)) {
      try { SaveSystem.save(scene); } catch (_) {}
    }
    const json = SaveSystem.exportSlotJSON(slotId);
    if (!json) return null;
    try {
      return SaveSystem.encodeSaveCode(json);
    } catch (err) {
      console.warn('Export konnte nicht kodiert werden:', err);
      return null;
    }
  }

  static importSlotJSON(scene: any, slotId: number, rawStr: string): boolean {
    SaveSystem.lastImportError = null;
    SaveSystem.lastSaveError = null;
    SaveSystem.lastSaveErrorSlot = null;
    if (!scene || !scene.player || !scene.gridSystem) {
      SaveSystem.lastImportError = 'Spielstand kann hier nicht geladen werden.';
      return false;
    }
    const id = normalizeSlotId(slotId);
    const key = SaveSystem.getSlotKey(id);
    const backupKey = key + '_backup';
    let previousRaw: string | null = null;
    let previousBackup: string | null = null;
    try { previousRaw = localStorage.getItem(key); } catch (_) {}
    try { previousBackup = localStorage.getItem(backupKey); } catch (_) {}

    // Vor dem Anfassen von Storage oder laufender Szene dekodieren + validieren.
    let decoded: { data: Record<string, any>; jsonStr: string };
    try {
      decoded = SaveSystem.decodeSaveCode(rawStr) as { data: Record<string, any>; jsonStr: string };
    } catch (decodeErr: any) {
      SaveSystem.lastImportError = decodeErr?.message || 'Ungültiger Spielstand-Code.';
      console.warn('Import fehlgeschlagen:', decodeErr);
      return false;
    }
    const prepared = prepareSaveData(decoded.data);
    if (!prepared.ok || !prepared.data) {
      SaveSystem.lastImportError = prepared.reason || 'Ungültiger Spielstand-Inhalt.';
      return false;
    }

    // Aktuelle In-Memory-Sitzung sichern, damit ein fehlgeschlagener Persistenz-Schreibvorgang zurückgerollt werden kann.
    let sceneSnapshot: Record<string, any> | null = null;
    try {
      sceneSnapshot = SaveSystem.buildSaveDataObject(scene);
    } catch (_) {
      sceneSnapshot = null;
    }
    const previousActiveSlot = SaveSystem.getActiveSlotId();
    const previousLoadedSlot = scene._loadedSlotId ?? null;
    const previousHasLoaded = SaveSystem.hasLoadedSuccessfully;
    const previousLastLoadFailed = SaveSystem.lastLoadFailed;
    const previousFailedSlots = new Set(SaveSystem.failedSlotIds);
    const previousDeletedSlots = new Set(SaveSystem.deletedSlotIds);

    let sceneMutated = false;
    let wrotePrimary = false;
    let wroteBackup = false;
    try {
      const resultFlags: { offlineRewardsGranted: boolean; offlineStateAdvanced?: boolean; offlineReport?: any } = {
        offlineRewardsGranted: false,
        offlineStateAdvanced: false
      };
      sceneMutated = true;
      const loaded = SaveSystem.loadData(scene, prepared.data, `Importierter Slot ${id}`, {
        deferOfflinePersist: true,
        deferOfflineReport: true,
        suppressNotify: true,
        sourceVersion: prepared.sourceVersion,
        resultFlags
      });
      if (!loaded) {
        throw new Error('Spielstand konnte nicht angewendet werden.');
      }

      // Einen normalisierten, frisch bereinigten Snapshot (inkl. Offline-Erträge und frischem
      // Zeitstempel) statt des rohen importierten JSON persistieren.
      const finalData = SaveSystem.buildSaveDataObject(scene);
      if (!finalData) throw new Error('Spielstand konnte nicht serialisiert werden.');
      finalData.version = CURRENT_SAVE_VERSION;
      finalData.timestamp = Date.now();
      const finalJson = JSON.stringify(finalData);

      localStorage.setItem(key, finalJson);
      wrotePrimary = true;
      try {
        localStorage.setItem(backupKey, finalJson);
        wroteBackup = true;
      } catch (backupErr) {
        console.warn('[SaveSystem] Import-Backup konnte nicht geschrieben werden:', backupErr);
      }

      // Sitzungszustand erst nach erfolgreichem Speichern übernehmen.
      SaveSystem.setActiveSlotId(id);
      scene._loadedSlotId = id;
      SaveSystem.hasLoadedSuccessfully = true;
      SaveSystem.failedSlotIds.delete(id);
      SaveSystem.deletedSlotIds.delete(id);
      SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
      SaveSystem.lastImportError = null;
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
      if (resultFlags.offlineReport) {
        const report = resultFlags.offlineReport;
        scene.hud?.update?.(true);
        setTimeout(() => {
          scene.hud?.showOfflineShiftReport?.(report);
        }, 650);
      }
      return true;
    } catch (err: any) {
      SaveSystem.lastImportError = err?.message || 'Import fehlgeschlagen.';
      console.warn('Import fehlgeschlagen:', err);
      let storageRollbackFailed = false;
      try {
        if (wroteBackup) {
          if (previousBackup !== null) localStorage.setItem(backupKey, previousBackup); else localStorage.removeItem(backupKey);
        }
        if (wrotePrimary) {
          if (previousRaw !== null) localStorage.setItem(key, previousRaw); else localStorage.removeItem(key);
        }
      } catch (_) {
        storageRollbackFailed = true;
      }
      try { SaveSystem.setActiveSlotId(previousActiveSlot); } catch (_) {}
      scene._loadedSlotId = previousLoadedSlot;
      SaveSystem.hasLoadedSuccessfully = previousHasLoaded;
      SaveSystem.failedSlotIds = previousFailedSlots;
      SaveSystem.deletedSlotIds = previousDeletedSlots;
      SaveSystem.lastLoadFailed = previousLastLoadFailed;
      let rollbackSucceeded = !sceneMutated;
      if (sceneMutated) {
        if (sceneSnapshot) {
          try {
            rollbackSucceeded = SaveSystem.loadData(scene, sceneSnapshot, 'Import-Wiederherstellung', {
              deferOfflinePersist: true,
              suppressNotify: true
            });
          } catch (rollbackErr) {
            console.warn('Import-Rollback fehlgeschlagen:', rollbackErr);
            rollbackSucceeded = false;
          }
        }
      }
      if (!rollbackSucceeded || storageRollbackFailed) {
        // Nach einem fehlgeschlagenen Rollback niemals zu lassen, dass Autosave/saveToSlot die Originaldaten überschreiben.
        SaveSystem.failedSlotIds.add(id);
        SaveSystem.lastLoadFailed = true;
        SaveSystem.hasLoadedSuccessfully = false;
        SaveSystem.lastSaveError = 'Import-Rollback fehlgeschlagen – Slot ist schreibgeschützt.';
        SaveSystem.lastSaveErrorSlot = id;
      } else {
        SaveSystem.hasLoadedSuccessfully = previousHasLoaded;
        SaveSystem.lastSaveError = null;
        SaveSystem.lastSaveErrorSlot = null;
      }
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
    const activeId = normalizeSlotId(SaveSystem.getActiveSlotId());
    SaveSystem.lastSaveError = null;
    SaveSystem.lastSaveErrorSlot = null;
    SaveSystem.isClearing = true;
    let resetFailed = false;
    scene._loadedSlotId = null;

    try {
      // 1. Storage des aktiven Slots leeren
      try {
        const activeKey = SaveSystem.getSlotKey(activeId);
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
    } catch (err) {
      resetFailed = true;
      console.error('Fehler beim Zurücksetzen des Spielstands:', err);
      SaveSystem.lastSaveError = 'Neustart fehlgeschlagen – Speichern bleibt sicher deaktiviert.';
      SaveSystem.lastSaveErrorSlot = activeId;
    } finally {
      // Nach einer Ausnahme isClearing niemals auf true hängen lassen.
      SaveSystem.isClearing = false;
    }

    if (resetFailed) {
      scene._loadedSlotId = null;
      SaveSystem.hasLoadedSuccessfully = false;
      return;
    }

    SaveSystem.hasLoadedSuccessfully = true;
    SaveSystem.failedSlotIds.delete(activeId);
    SaveSystem.deletedSlotIds.delete(activeId);
    SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
    scene._loadedSlotId = activeId;

    // 7. Sauberen Anfangsspielstand sofort abspeichern
    if (!SaveSystem.save(scene)) {
      SaveSystem.lastSaveError = SaveSystem.lastSaveError || 'Anfangsspielstand konnte nicht gespeichert werden.';
    }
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

    const prepared = prepareSaveData(presetData);
    if (!prepared.ok || !prepared.data) return false;

    const presetNames: Record<string, string> = {
      maxed: 'Vollausbau (Alles erreicht)'
    };
    const name = presetNames[presetType] || 'Entwickler-Preset';

    const loaded = SaveSystem.loadData(scene, prepared.data, `🛠️ ${name}`, {
      sourceVersion: prepared.sourceVersion,
      suppressNotify: false
    });
    if (!loaded) return false;

    // Geladen-Slot-Cache mit dem Slot synchron halten, in den das Preset geschrieben wurde.
    const activeId = normalizeSlotId(SaveSystem.getActiveSlotId());
    const key = SaveSystem.getSlotKey(activeId);
    try {
      const saveData = SaveSystem.buildSaveDataObject(scene) || prepared.data;
      saveData.version = CURRENT_SAVE_VERSION;
      saveData.timestamp = Date.now();
      const json = JSON.stringify(saveData);
      localStorage.setItem(key, json);
      try { localStorage.setItem(key + '_backup', json); } catch (_) {}
      SaveSystem.lastSaveError = null;
      SaveSystem.lastSaveErrorSlot = null;
    } catch (e) {
      SaveSystem.lastSaveError = 'Preset konnte nicht im Slot gesichert werden.';
      SaveSystem.lastSaveErrorSlot = activeId;
      console.warn('Konnte Preset nicht im Slot sichern:', e);
    }

    scene._loadedSlotId = activeId;
    SaveSystem.hasLoadedSuccessfully = true;
    SaveSystem.failedSlotIds.delete(activeId);
    SaveSystem.deletedSlotIds.delete(activeId);
    SaveSystem.lastLoadFailed = SaveSystem.failedSlotIds.size > 0;
    return true;
  }
}
