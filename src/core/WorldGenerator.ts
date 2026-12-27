/**
 * WorldGenerator.ts
 * Reine, Phaser-freie prozedurale Weltgenerierung für Erde und Mars:
 * - Gesteinsschichten & Tiefen-HP
 * - Gefahren- & Schatzkacheln (Geröll, Lava, Gas, Fossilien, Mars-Wasserproben)
 * - Geologische Formationen (Kristall-Geoden, natürliche Erz-Linsen)
 * - Kumulative Erz-Generierung mit einheitlichem Tiefen-Abklingen und Risiko-Belohnung
 */

import {
  TILE_TYPES,
  MINE_ENTRANCE_GX_START,
  MINE_ENTRANCE_GX_END,
  hashCoord,
  ORE_DATA,
  MARS_ORE_KEYS,
  EARTH_ORE_KEYS,
  type OreDefinition
} from '../config/oreConfig.js';
import type { PlanetId } from '../types/game.js';

export interface GridTile {
  type: string;
  ore: string | null;
  maxHp: number;
  hp: number;
  indestructible: boolean;
  explored: boolean;
  gx?: number;
  gy?: number;
}

/**
 * Deterministische Start-Erz- & Kohle-Garantie im unmittelbaren Einstiegsbereich (3–12 m am Schacht),
 * damit neue Spieler im Tutorial garantiert genügend Kohle (Brennkammer) und Kupfer (€650-Ziel) finden.
 */
export const STARTER_ORE_GUARANTEE: Readonly<Record<string, 'coal' | 'copper'>> = {
  [`${MINE_ENTRANCE_GX_START},3`]: 'coal',
  [`${MINE_ENTRANCE_GX_START + 1},3`]: 'coal',
  [`${MINE_ENTRANCE_GX_START},4`]: 'coal',
  [`${MINE_ENTRANCE_GX_END},5`]: 'copper',
  [`${MINE_ENTRANCE_GX_START + 1},6`]: 'copper',
  [`${MINE_ENTRANCE_GX_START},7`]: 'copper',
  [`${MINE_ENTRANCE_GX_END},8`]: 'coal',
  [`${MINE_ENTRANCE_GX_START + 1},9`]: 'copper',
  [`${MINE_ENTRANCE_GX_START},10`]: 'copper',
  [`${MINE_ENTRANCE_GX_END},11`]: 'coal',
  [`${MINE_ENTRANCE_GX_START + 1},12`]: 'copper'
};

/**
 * Gemeinsame tiefenabhängige Gewichtung: flache Erze klingen in der Tiefe realistisch ab
 * (gilt einheitlich für Einzel-Erze, Erz-Linsen und Kristall-Geoden).
 */
export function getEffectiveOreWeight(key: string, data: OreDefinition, gy: number): number {
  const w0 = data.rarityWeight || 1;
  const peakDepth = data.minDepth + (data.minDepth < 100 ? 80 : 180);
  if (gy <= peakDepth) return w0;
  const decayScale = data.minDepth < 100 ? 180 : 420;
  const minFloor = key === 'coal' ? 1.2 : 0.25;
  return Math.max(minFloor, w0 * Math.exp(-(gy - peakDepth) / decayScale));
}

export function generateWorldTile(
  gx: number,
  gy: number,
  planet: PlanetId,
  isDestroyed: boolean,
  isAlreadyExplored: boolean
): GridTile | null {
  if (gy < 0) return null;

  if (isDestroyed) {
    return {
      type: TILE_TYPES.EMPTY,
      ore: null,
      maxHp: 0,
      hp: 0,
      indestructible: false,
      explored: true
    };
  }

  let type: string = TILE_TYPES.DIRT;
  let baseHp = 85;

  // ─── MARS GENERIERUNG ───────────────────────────────────────────
  if (planet === 'mars') {
    if (gy === 0) {
      if (gx >= MINE_ENTRANCE_GX_START && gx <= MINE_ENTRANCE_GX_END) {
        return {
          type: TILE_TYPES.EMPTY,
          ore: null,
          maxHp: 0,
          hp: 0,
          indestructible: false,
          explored: true
        };
      }

      return {
        type: TILE_TYPES.MARS_SURFACE,
        ore: null,
        maxHp: Infinity,
        hp: Infinity,
        indestructible: true,
        explored: true
      };
    } else if (gy <= 60) {
      // Basalt: Vulkanische Marskruste (knüpft direkt an Erd-Endgame 700 DPS an)
      type = TILE_TYPES.MARS_BASALT;
      baseHp = 950;
    } else if (gy <= 200) {
      // Andesit: Quarzreiches Tiefengestein
      const isAndesit = hashCoord(gx, gy, 101) < 0.82;
      type = isAndesit ? TILE_TYPES.MARS_ANDESIT : TILE_TYPES.MARS_BASALT;
      baseHp = isAndesit ? 2100 : 1200;
    } else if (gy <= 550) {
      // Olivin: Magnesium- und eisenreicher Mars-Mantel
      const isOlivin = hashCoord(gx, gy, 102) < 0.85;
      type = isOlivin ? TILE_TYPES.MARS_OLIVIN : TILE_TYPES.MARS_ANDESIT;
      baseHp = isOlivin ? 4800 : 2600;
    } else {
      // Karbonat-Kruste (551-900m) & Marskern (>900m)
      const isSediment = hashCoord(gx, gy, 103) < 0.90;
      type = isSediment ? TILE_TYPES.MARS_SEDIMENT : TILE_TYPES.MARS_OLIVIN;
      baseHp = isSediment ? (gy > 900 ? 18000 : 9500) : 5600;
    }
  } else {
    // ─── ERDE GENERIERUNG ─────────────────────────────────────────
    if (gy === 0) {
      if (gx >= MINE_ENTRANCE_GX_START && gx <= MINE_ENTRANCE_GX_END) {
        return {
          type: TILE_TYPES.EMPTY,
          ore: null,
          maxHp: 0,
          hp: 0,
          indestructible: false,
          explored: true
        };
      }

      return {
        type: TILE_TYPES.SURFACE,
        ore: null,
        maxHp: Infinity,
        hp: Infinity,
        indestructible: true,
        explored: true
      };
    } else if (gy <= 50) {
      type = TILE_TYPES.DIRT;
      baseHp = 48;
    } else if (gy <= 100) {
      // Sanfte Stein-Übergangszone (51-100m), damit der Einstieg in Stein keine harte Wand bildet
      const isStone = hashCoord(gx, gy, 101) < 0.78;
      type = isStone ? TILE_TYPES.STONE : TILE_TYPES.DIRT;
      baseHp = isStone ? 110 : 60;
    } else if (gy <= 180) {
      const isStone = hashCoord(gx, gy, 101) < 0.80;
      type = isStone ? TILE_TYPES.STONE : TILE_TYPES.DIRT;
      baseHp = isStone ? 160 : 65;
    } else if (gy <= 480) {
      const isGranite = hashCoord(gx, gy, 102) < 0.85;
      type = isGranite ? TILE_TYPES.GRANITE : TILE_TYPES.STONE;
      baseHp = isGranite ? 320 : 180;
    } else if (gy <= 950) {
      const isObsidian = hashCoord(gx, gy, 103) < 0.90;
      type = isObsidian ? TILE_TYPES.OBSIDIAN : TILE_TYPES.GRANITE;
      baseHp = isObsidian ? 600 : 350;
    } else if (gy <= 1600) {
      type = TILE_TYPES.OBSIDIAN;
      baseHp = 900;
    } else {
      type = TILE_TYPES.OBSIDIAN;
      baseHp = 1300;
    }
  }

  // 1b. Spezielle Gefahren- & Schatzkacheln (Geröll, Lava, Kapseln)
  const isEntranceCol = gx >= MINE_ENTRANCE_GX_START - 2 && gx <= MINE_ENTRANCE_GX_END + 2;
  let isSpecial = false;

  if (gy >= 8 && !isEntranceCol) {
    const cacheCellSize = 8;
    const cCellX = Math.floor(gx / cacheCellSize);
    const cCellY = Math.floor(gy / cacheCellSize);
    const cCandidateGx = cCellX * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 711) * cacheCellSize);
    const cCandidateGy = cCellY * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 712) * cacheCellSize);
    const hasCacheInCell = hashCoord(cCellX, cCellY, 777) < (planet === 'mars' ? 0.15 : 0.35);
    const minCacheDepth = planet === 'mars' ? 40 : 15;

    if (gy >= minCacheDepth && hasCacheInCell && gx === cCandidateGx && gy === cCandidateGy) {
      if (planet === 'mars') {
        type = TILE_TYPES.MARS_WATER_SAMPLE;
        baseHp = 650;
      } else {
        type = TILE_TYPES.CACHE;
        baseHp = 45;
      }
      isSpecial = true;
    } else if (
      planet === 'mars' &&
      gy >= 60 &&
      hashCoord(cCellX, cCellY, 779) < 0.12 &&
      gx === cCellX * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 781) * cacheCellSize) &&
      gy === cCellY * cacheCellSize + Math.floor(hashCoord(cCellX, cCellY, 782) * cacheCellSize)
    ) {
      // Verschüttete Mars-Aufklärungssonde / Datenkern
      type = TILE_TYPES.MARS_PROBE;
      baseHp = 750;
      isSpecial = true;
    } else if (planet === 'mars' && gx === MINE_ENTRANCE_GX_END + 45 && gy === 680) {
      // Einmaliger geheimer Monolith bei gx=65, gy=680 (-680 m, 45 Kacheln rechts vom Hauptschacht)
      type = TILE_TYPES.MARS_ALIEN_BLUEPRINT;
      baseHp = 950;
      isSpecial = true;
    } else if (gy >= 160 && hashCoord(gx, gy, 555) < 0.045) {
      type = TILE_TYPES.LAVA;
      baseHp = 320;
      isSpecial = true;
    } else if (gy >= 75 && hashCoord(gx, gy, 666) < 0.026) {
      type = TILE_TYPES.GAS;
      baseHp = planet === 'mars' ? 190 : 75;
      isSpecial = true;
    } else if (gy >= 12 && hashCoord(gx, gy, 444) < 0.035) {
      type = TILE_TYPES.BOULDER;
      baseHp = planet === 'mars' ? 280 : 110;
      isSpecial = true;
    }
  }

  // 1c. Geologische Formationen: Seltene Kristall-Geoden (hohle Gesteinsblasen mit Erz-Wänden)
  //     und natürliche Erz-Linsen (zusammenhängende 3-4-Block-Erzadern)
  let forcedVeinOre: string | null = null;
  if (!isSpecial && !isEntranceCol && gy >= 6) {
    const pickOreForDepth = (seedX: number, seedY: number, seedSalt: number, preferValuable = false): string | null => {
      const oreKeys = planet === 'mars' ? MARS_ORE_KEYS : EARTH_ORE_KEYS;
      const available: [string, OreDefinition][] = oreKeys
        .map((k): [string, OreDefinition] => [k, ORE_DATA[k]])
        .filter(([, data]) => Boolean(data) && gy >= data.minDepth);
      if (available.length === 0) return null;
      let pool = available;
      if (preferValuable && available.length > 2) {
        const sorted = [...available].sort((a, b) => (a[1].value || 0) - (b[1].value || 0));
        pool = sorted.slice(Math.floor(sorted.length * 0.4));
      }
      const weighted: [string, number][] = pool.map(([key, d]) => [key, Math.max(0.25, getEffectiveOreWeight(key, d, gy))]);
      const totalW = weighted.reduce((sum, [, w]) => sum + w, 0);
      let r = hashCoord(seedX, seedY, seedSalt) * totalW;
      for (const [key, w] of weighted) {
        r -= w;
        if (r <= 0) return key;
      }
      return weighted[weighted.length - 1][0];
    };

    // A2) Unterirdische Kryo-Eis-Kavernen (Mars-exklusives Mini-Biom ab 85m Tiefe, ~18% pro 22x22-Sektor)
    if (planet === 'mars' && gy >= 85) {
      const iceCell = 22;
      const icx = Math.floor(gx / iceCell);
      const icy = Math.floor(gy / iceCell);
      if (hashCoord(icx, icy, 947) < 0.18) {
        const centerGx = icx * iceCell + 3 + Math.floor(hashCoord(icx, icy, 948) * (iceCell - 6));
        const centerGy = icy * iceCell + 3 + Math.floor(hashCoord(icx, icy, 949) * (iceCell - 6));
        const dx = gx - centerGx;
        const dy = gy - centerGy;
        const manhattan = Math.abs(dx) + Math.abs(dy);
        if (manhattan <= 1) {
          return {
            gx,
            gy,
            type: TILE_TYPES.EMPTY,
            ore: null,
            hp: 0,
            maxHp: 0,
            indestructible: false,
            explored: false
          };
        } else if (Math.abs(dx) <= 2 && Math.abs(dy) <= 2) {
          if (hashCoord(gx, gy, 953) < 0.42) {
            return {
              gx,
              gy,
              type: TILE_TYPES.MARS_WATER_SAMPLE,
              ore: null,
              hp: 650,
              maxHp: 650,
              indestructible: false,
              explored: isAlreadyExplored
            };
          } else if (hashCoord(gx, gy, 955) < 0.78) {
            forcedVeinOre = pickOreForDepth(icx, icy, 957, true);
          }
        }
      }
    }

    // A) Kristall-Geoden (ab 45m Tiefe, ca. 22% Chance pro 18x18-Sektor)
    if (gy >= 45) {
      const gCell = 18;
      const gcxCell = Math.floor(gx / gCell);
      const gcyCell = Math.floor(gy / gCell);
      if (hashCoord(gcxCell, gcyCell, 913) < 0.22) {
        const centerGx = gcxCell * gCell + 2 + Math.floor(hashCoord(gcxCell, gcyCell, 914) * (gCell - 4));
        const centerGy = gcyCell * gCell + 2 + Math.floor(hashCoord(gcxCell, gcyCell, 915) * (gCell - 4));
        const dx = gx - centerGx;
        const dy = gy - centerGy;
        if (dx === 0 && dy === 0) {
          return {
            gx,
            gy,
            type: TILE_TYPES.EMPTY,
            ore: null,
            hp: 0,
            maxHp: 0,
            indestructible: false,
            explored: false
          };
        } else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) {
          if (hashCoord(gx, gy, 919) < 0.85) {
            forcedVeinOre = pickOreForDepth(gcxCell, gcyCell, 921, true);
          }
        }
      }
    }

    // B) Natürliche Erz-Linsen (zusammenhängende 3-4-Block-Adern, ~36% pro 7x7-Sektor)
    if (!forcedVeinOre) {
      const vCell = 7;
      const vcxCell = Math.floor(gx / vCell);
      const vcyCell = Math.floor(gy / vCell);
      if (hashCoord(vcxCell, vcyCell, 831) < 0.36) {
        const anchorGx = vcxCell * vCell + 1 + Math.floor(hashCoord(vcxCell, vcyCell, 832) * (vCell - 3));
        const anchorGy = vcyCell * vCell + 1 + Math.floor(hashCoord(vcxCell, vcyCell, 833) * (vCell - 3));
        const orient = Math.floor(hashCoord(vcxCell, vcyCell, 834) * 3);
        const dx = gx - anchorGx;
        const dy = gy - anchorGy;
        const inLens = (orient === 0 && dy === 0 && dx >= 0 && dx <= 2)
          || (orient === 1 && ((dx === 0 && dy === 0) || (dx === 1 && dy === 0) || (dx === 1 && dy === 1) || (dx === 2 && dy === 1)))
          || (orient === 2 && ((dx === 0 && dy === 0) || (dx === 1 && dy === 0) || (dx === 0 && dy === 1)));
        if (inLens) {
          forcedVeinOre = pickOreForDepth(vcxCell, vcyCell, 839, false);
        }
      }
    }
  }

  // 2. Kumulative Erz-Generierung (mit Risiko-Belohnung: reichere Adern direkt neben Gas/Lava)
  let ore: string | null = forcedVeinOre;
  if (!ore && !isSpecial && planet === 'earth' && gy >= 3 && gy <= 12) {
    const guaranteed = STARTER_ORE_GUARANTEE[`${gx},${gy}`];
    if (guaranteed) {
      ore = guaranteed;
    }
  }
  if (!ore && !isSpecial && gy > 0) {
    const nearHazard = (gy >= 75) && (
      hashCoord(gx + 1, gy, 666) < 0.026 || hashCoord(gx - 1, gy, 666) < 0.026 ||
      hashCoord(gx, gy + 1, 666) < 0.026 || hashCoord(gx, gy - 1, 666) < 0.026 ||
      (gy >= 160 && (
        hashCoord(gx + 1, gy, 555) < 0.045 || hashCoord(gx - 1, gy, 555) < 0.045 ||
        hashCoord(gx, gy + 1, 555) < 0.045 || hashCoord(gx, gy - 1, 555) < 0.045
      ))
    );
    const oreChance = hashCoord(gx, gy, 201);
    if (oreChance < (nearHazard ? 0.62 : 0.28)) {
      const oreKeys = planet === 'mars' ? MARS_ORE_KEYS : EARTH_ORE_KEYS;
      const availableOres: [string, OreDefinition][] = oreKeys
        .map((k): [string, OreDefinition] => [k, ORE_DATA[k]])
        .filter(([, data]) => Boolean(data) && gy >= data.minDepth);

      if (availableOres.length > 0) {
        const weightedOres: [string, number][] = availableOres.map(([key, data]) => [key, getEffectiveOreWeight(key, data, gy)]);
        const totalWeight = weightedOres.reduce((sum, [, w]) => sum + w, 0);
        let roll = hashCoord(gx, gy, 303) * totalWeight;

        for (const [key, w] of weightedOres) {
          roll -= w;
          if (roll <= 0) {
            ore = key;
            break;
          }
        }
        if (!ore) {
          ore = weightedOres[weightedOres.length - 1][0];
        }
      }
    }
  }

  let totalHp = baseHp;
  if (ore && ORE_DATA[ore]) {
    // Gestauchte Erz-Härte (1.0x bis ~2.8x statt 5.5x), damit Edelerze flott (~4-7s) abbaubar bleiben
    const effectiveHardness = 1 + Math.max(0, (ORE_DATA[ore].hardness || 1) - 1) * 0.4;
    totalHp = Math.round(baseHp * effectiveHardness);
  }

  return {
    type,
    ore,
    maxHp: totalHp,
    hp: totalHp,
    indestructible: false,
    explored: isAlreadyExplored
  };
}
