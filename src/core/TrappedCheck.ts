/**
 * TrappedCheck.ts
 * Effiziente, iterative BFS-Pfadprüfung (flaches Uint8Array + Int32Array-Queue,
 * ohne Rekursion und ohne String-Key-Set-Allokationen), um festzustellen, ob der
 * Spieler untertage eingeschlossen ist oder noch einen Weg zur Oberfläche hat.
 */

import { TILE_TYPES, MINE_ENTRANCE_GX_START, MINE_ENTRANCE_GX_END } from '../config/oreConfig.js';
import { generateWorldTile } from './WorldGenerator.js';
import type { PlanetId } from '../types/game.js';

export interface TrappedCheckTile {
  type: string;
  indestructible?: boolean;
  minDrillTier?: number;
  requiredDrillTier?: number;
}

export interface IsPlayerTrappedParams {
  startX: number;
  startY: number;
  getTile: (gx: number, gy: number) => TrappedCheckTile | null | undefined;
  drillTier?: number;
  surfaceRow?: number;
  minX?: number;
  maxX?: number;
  maxY?: number;
}

export type SosAllowanceReason = 'fuel' | 'hull' | 'trapped' | 'not_needed';

export interface SosCheckResult {
  allowed: boolean;
  reason: SosAllowanceReason;
}

export interface CanTriggerEmergencySosParams extends IsPlayerTrappedParams {
  fuel: number;
  hull: number;
}

export interface GridSystemLike {
  tiles?: Map<string, TrappedCheckTile>;
  destroyedTiles?: Set<string>;
  currentPlanet?: PlanetId;
  getTile?: (gx: number, gy: number) => TrappedCheckTile | null | undefined;
}

const WORLD_MIN_GX = -1000;
const WORLD_MAX_GX = 1000;
const DEFAULT_HORIZONTAL_MARGIN = 64;
const DEFAULT_DOWNWARD_MARGIN = 32;

// Nur wirklich unzerstörbare Barrikaden blockieren. Boulder und Lava sind
// bohrbar (GridSystem.damageTile) und dürfen daher keinen "eingeschlossen"-SOS
// auslösen, solange der Spieler Bohrer, Treibstoff und Hülle hat.
const IMPASSABLE_TILE_TYPES = new Set<string>([
  TILE_TYPES.SURFACE,
  TILE_TYPES.MARS_SURFACE,
  'bedrock',
  'tile_bedrock',
  'BEDROCK'
]);

/**
 * Prüft, ob eine Kachel für den Spieler passierbar oder mit dem aktuellen Bohrer-Tier
 * abbaubar ist.
 */
export function isTileTraversable(
  tile: TrappedCheckTile | null | undefined,
  drillTier: number
): boolean {
  if (!tile) return true;

  const type = tile.type;
  if (
    type === TILE_TYPES.EMPTY
    || type === 'EMPTY'
    || type === 'STATION'
    || type.startsWith('SUBSURFACE_')
  ) {
    return true;
  }

  if (tile.indestructible) {
    return false;
  }

  if (IMPASSABLE_TILE_TYPES.has(type)) {
    return false;
  }

  const requiredTier = tile.requiredDrillTier ?? tile.minDrillTier;
  if (requiredTier !== undefined && requiredTier > drillTier) {
    return false;
  }

  return true;
}

/**
 * Erstellt eine lesende Kachel-Abfrage für GridSystem, ohne den internen
 * Tile-Cache während der BFS-Prüfung mit tausenden unbesuchten Kacheln zu füllen.
 */
export function createGridTileLookup(
  gridSystem: GridSystemLike | null | undefined
): (gx: number, gy: number) => TrappedCheckTile | null | undefined {
  if (!gridSystem) {
    return () => null;
  }

  if (gridSystem.tiles && gridSystem.currentPlanet) {
    const tiles = gridSystem.tiles;
    const destroyedTiles = gridSystem.destroyedTiles;
    const planet = gridSystem.currentPlanet;
    return (gx: number, gy: number) => {
      if (gy < 0) return null;
      const key = `${gx},${gy}`;
      const existing = tiles.get(key);
      if (existing) return existing;
      const isDestroyed = Boolean(destroyedTiles && destroyedTiles.has(key));
      return generateWorldTile(gx, gy, planet, isDestroyed, false);
    };
  }

  if (typeof gridSystem.getTile === 'function') {
    return (gx: number, gy: number) => gridSystem.getTile!(gx, gy);
  }

  return () => null;
}

/**
 * Prüft mittels iterativer 4-Nachbarn-BFS (flaches Uint8Array + Int32Array-Queue),
 * ob der Spieler von (startX, startY) noch eine passierbare Kachel bei y <= surfaceRow
 * erreichen kann.
 *
 * Rückgabe:
 * - `false`: Spieler ist an der Oberfläche oder es existiert ein Fluchtweg.
 * - `true`: Spieler ist vollständig eingeschlossen.
 */
export function isPlayerTrapped(params: IsPlayerTrappedParams): boolean {
  const surfaceRow = params.surfaceRow ?? 0;
  const startX = Math.floor(params.startX);
  const startY = Math.floor(params.startY);

  if (startY <= surfaceRow) {
    return false;
  }

  const drillTier = params.drillTier ?? 1;
  const minX = params.minX ?? Math.max(
    WORLD_MIN_GX,
    Math.min(startX, MINE_ENTRANCE_GX_START) - DEFAULT_HORIZONTAL_MARGIN
  );
  const maxX = params.maxX ?? Math.min(
    WORLD_MAX_GX,
    Math.max(startX, MINE_ENTRANCE_GX_END) + DEFAULT_HORIZONTAL_MARGIN
  );
  const maxY = params.maxY ?? (startY + DEFAULT_DOWNWARD_MARGIN);

  if (startX < minX || startX > maxX || startY > maxY) {
    return false;
  }

  const width = maxX - minX + 1;
  const height = maxY - surfaceRow + 1;
  if (width <= 0 || height <= 0) {
    return false;
  }

  const totalCells = width * height;
  const visited = new Uint8Array(totalCells);
  const queue = new Int32Array(totalCells);

  const startIdx = (startY - surfaceRow) * width + (startX - minX);
  visited[startIdx] = 1;
  queue[0] = startIdx;

  let head = 0;
  let tail = 1;

  // 4-Nachbarn-Reihenfolge: Zuerst nach oben (y-1), dann links, rechts, unten
  const dx = [0, -1, 1, 0];
  const dy = [-1, 0, 0, 1];
  const getTile = params.getTile;

  while (head < tail) {
    const idx = queue[head++];
    const iy = Math.floor(idx / width);
    const ix = idx - iy * width;
    const gx = ix + minX;
    const gy = iy + surfaceRow;

    for (let d = 0; d < 4; d++) {
      const nx = gx + dx[d];
      const ny = gy + dy[d];

      if (nx < minX || nx > maxX || ny > maxY) {
        continue;
      }

      if (ny < surfaceRow) {
        return false;
      }

      const nIdx = (ny - surfaceRow) * width + (nx - minX);
      if (visited[nIdx]) {
        continue;
      }

      const tile = getTile(nx, ny);
      if (!isTileTraversable(tile, drillTier)) {
        visited[nIdx] = 1;
        continue;
      }

      if (ny <= surfaceRow) {
        return false;
      }

      visited[nIdx] = 1;
      queue[tail++] = nIdx;
    }
  }

  return true;
}

/**
 * Entscheidet, ob der Tablet-SOS-Notruf ausgelöst werden darf:
 * - Leerer Tank (`fuel <= 0`) -> erlaubt (`'fuel'`)
 * - Zerstörte Hülle (`hull <= 0`) -> erlaubt (`'hull'`)
 * - Eingeschlossen ohne Fluchtweg zur Oberfläche -> erlaubt (`'trapped'`)
 * - Sonst -> gesperrt (`'not_needed'`)
 */
export function canTriggerEmergencySos(params: CanTriggerEmergencySosParams): SosCheckResult {
  if (params.fuel <= 0) {
    return { allowed: true, reason: 'fuel' };
  }
  if (params.hull <= 0) {
    return { allowed: true, reason: 'hull' };
  }
  if (isPlayerTrapped(params)) {
    return { allowed: true, reason: 'trapped' };
  }
  return { allowed: false, reason: 'not_needed' };
}
