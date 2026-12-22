import { describe, it, expect } from 'vitest';
import {
  isPlayerTrapped,
  canTriggerEmergencySos,
  type TrappedCheckTile
} from './TrappedCheck.js';
import { TILE_TYPES } from '../config/oreConfig.js';

function createGridLookup(
  rows: TrappedCheckTile[][]
): (gx: number, gy: number) => TrappedCheckTile | null {
  return (gx: number, gy: number) => {
    if (gy < 0 || gy >= rows.length) return null;
    const row = rows[gy];
    if (gx < 0 || gx >= row.length) return null;
    return row[gx];
  };
}

function makeFilledGrid(
  cols: number,
  rows: number,
  fill: TrappedCheckTile
): TrappedCheckTile[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ ...fill }))
  );
}

describe('TrappedCheck', () => {
  it('returns false immediately when player is at or above surfaceRow', () => {
    const grid = makeFilledGrid(5, 5, { type: 'bedrock', indestructible: true });
    const getTile = createGridLookup(grid);

    expect(
      isPlayerTrapped({ startX: 2, startY: 0, surfaceRow: 0, minX: 0, maxX: 4, maxY: 4, getTile })
    ).toBe(false);

    expect(
      isPlayerTrapped({ startX: 2, startY: -1, surfaceRow: 0, minX: 0, maxX: 4, maxY: 4, getTile })
    ).toBe(false);
  });

  it('returns false when an open tunnel or drillable dirt path reaches the surface', () => {
    // Row 0 is indestructible surface except entrance at x=2
    const grid = makeFilledGrid(5, 6, { type: TILE_TYPES.DIRT, indestructible: false });
    for (let x = 0; x < 5; x++) {
      grid[0][x] = x === 2
        ? { type: TILE_TYPES.EMPTY, indestructible: false }
        : { type: TILE_TYPES.SURFACE, indestructible: true };
    }
    grid[3][2] = { type: TILE_TYPES.EMPTY, indestructible: false };

    const getTile = createGridLookup(grid);

    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 5,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 5,
        getTile
      })
    ).toBe(false);
  });

  it('liefert true, wenn rundum unzerstörbarer Fels oder zu hartes Erz den Weg blockiert', () => {
    const grid = makeFilledGrid(5, 5, { type: TILE_TYPES.EMPTY, indestructible: false });
    // (2, 2) mit nicht bohrbaren Barrikaden umschließen
    grid[1][2] = { type: 'bedrock', indestructible: true };
    grid[3][2] = { type: 'bedrock', indestructible: true };
    grid[2][1] = { type: TILE_TYPES.OBSIDIAN, requiredDrillTier: 5 };
    grid[2][3] = { type: 'bedrock', indestructible: true };

    const getTile = createGridLookup(grid);

    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 2,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile
      })
    ).toBe(true);
  });

  it('behandelt bohrbare Boulder und Lava als begehbare Fluchtwege', () => {
    const makePocket = (barrier: TrappedCheckTile) => {
      const grid = makeFilledGrid(5, 5, { type: TILE_TYPES.EMPTY, indestructible: false });
      grid[0][0] = { type: TILE_TYPES.SURFACE, indestructible: true };
      grid[0][1] = { type: TILE_TYPES.SURFACE, indestructible: true };
      grid[0][2] = { type: TILE_TYPES.EMPTY, indestructible: false };
      grid[0][3] = { type: TILE_TYPES.SURFACE, indestructible: true };
      grid[0][4] = { type: TILE_TYPES.SURFACE, indestructible: true };
      grid[1][2] = { ...barrier };
      grid[3][2] = { ...barrier };
      grid[2][1] = { ...barrier };
      grid[2][3] = { ...barrier };
      return grid;
    };

    const boulderPocket = makePocket({ type: TILE_TYPES.BOULDER, indestructible: false });
    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 2,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: createGridLookup(boulderPocket)
      })
    ).toBe(false);
    expect(
      canTriggerEmergencySos({
        fuel: 40,
        hull: 50,
        startX: 2,
        startY: 2,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: createGridLookup(boulderPocket)
      })
    ).toEqual({ allowed: false, reason: 'not_needed' });

    const lavaPocket = makePocket({ type: TILE_TYPES.LAVA, indestructible: false });
    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 2,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: createGridLookup(lavaPocket)
      })
    ).toBe(false);
  });

  it('is trapped by high-tier ore at drillTier 1, but passable when drillTier is sufficient', () => {
    const grid = makeFilledGrid(5, 5, { type: TILE_TYPES.EMPTY, indestructible: false });
    // Seal off (2, 3) with bedrock on 3 sides and a tier-4 ore cap above
    grid[2][2] = { type: TILE_TYPES.OBSIDIAN, requiredDrillTier: 4 };
    grid[3][1] = { type: 'bedrock', indestructible: true };
    grid[3][3] = { type: 'bedrock', indestructible: true };
    grid[4][2] = { type: 'bedrock', indestructible: true };

    const getTile = createGridLookup(grid);

    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 3,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile
      })
    ).toBe(true);

    expect(
      isPlayerTrapped({
        startX: 2,
        startY: 3,
        drillTier: 4,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile
      })
    ).toBe(false);
  });

  it('canTriggerEmergencySos allows on fuel <= 0, hull <= 0, or trapped, and blocks when healthy with open path', () => {
    const openGrid = makeFilledGrid(5, 5, { type: TILE_TYPES.DIRT, indestructible: false });
    openGrid[0][2] = { type: TILE_TYPES.EMPTY, indestructible: false };
    const openLookup = createGridLookup(openGrid);

    // Healthy with open path -> blocked
    expect(
      canTriggerEmergencySos({
        fuel: 40,
        hull: 50,
        startX: 2,
        startY: 3,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: openLookup
      })
    ).toEqual({ allowed: false, reason: 'not_needed' });

    // Empty fuel -> allowed ('fuel')
    expect(
      canTriggerEmergencySos({
        fuel: 0,
        hull: 50,
        startX: 2,
        startY: 3,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: openLookup
      })
    ).toEqual({ allowed: true, reason: 'fuel' });

    // Broken hull -> allowed ('hull')
    expect(
      canTriggerEmergencySos({
        fuel: 40,
        hull: 0,
        startX: 2,
        startY: 3,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: openLookup
      })
    ).toEqual({ allowed: true, reason: 'hull' });

    // Healthy but trapped -> allowed ('trapped')
    const trappedGrid = makeFilledGrid(5, 5, { type: 'bedrock', indestructible: true });
    trappedGrid[2][2] = { type: TILE_TYPES.EMPTY, indestructible: false };
    expect(
      canTriggerEmergencySos({
        fuel: 40,
        hull: 50,
        startX: 2,
        startY: 2,
        drillTier: 1,
        surfaceRow: 0,
        minX: 0,
        maxX: 4,
        maxY: 4,
        getTile: createGridLookup(trappedGrid)
      })
    ).toEqual({ allowed: true, reason: 'trapped' });
  });
});
