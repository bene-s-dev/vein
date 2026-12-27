import Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA, TILE_TYPES, getDepthTint, getOreDepthTint, getFossilVariantForDepth } from '../core/GridSystem.js';
import {
  TNT_ROMAN,
  consumeHighestTierDynamite,
  getDynamiteTierCounts,
  getTntBlastSizeForTier
} from '../config/buildingsConfig.js';
import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';

export interface PlacedTntEntry {
  gx: number;
  gy: number;
  bombX: number;
  bombY: number;
  sprite: Phaser.GameObjects.Image;
  led: Phaser.GameObjects.Arc;
  tween: Phaser.Tweens.Tween;
  blastSize: number;
  tier?: number;
}

export interface RescueWaypoint {
  gx: number;
  gy: number;
  x: number;
  y: number;
}

export interface SeismicPingCandidate {
  tile: any;
  tgy: number;
  tx: number;
  ty: number;
  bgTexKey: string | null;
  oreTexKey: string | null;
  flipX: boolean;
  delay: number;
  isShaftPing: boolean;
}

export interface SeismicLongRangeTarget {
  gx: number;
  gy: number;
  label: string;
  color: string;
  distTiles: number;
  kind: 'ore' | 'fossil' | 'water_sample';
  oreKey?: string;
}

/**
 * Langstrecken-Ortung (Richtungspfeil am Bildschirmrand) wird freigeschaltet,
 * sobald das Radar für den aktuellen Planeten voll ausgebaut ist (Erde: Stufe 10, Mars: Stufe 15).
 */
export function isLongRangeSonarUnlocked(sensorTier: number, planet: 'earth' | 'mars' | string = 'earth'): boolean {
  const tier = Number(sensorTier) || 1;
  return planet === 'mars' ? tier >= 15 : tier >= 10;
}

/**
 * Sucht im erweiterten Langstrecken-Umkreis nach dem wertvollsten noch unentdeckten Ziel
 * (Mars-Wasserprobe, Fossil oder Top-Erz) für den Sonar-Richtungspfeil.
 */
export function findBestSeismicTarget(params: {
  pGx: number;
  pGy: number;
  baseSensor: number;
  getTile: (gx: number, gy: number) => any;
  minRange?: number;
  maxRange?: number;
}): SeismicLongRangeTarget | null {
  const {
    pGx,
    pGy,
    baseSensor,
    getTile,
    minRange = 4,
    maxRange = Math.max(28, Math.min(40, Math.round(baseSensor + 16)))
  } = params;

  let best: SeismicLongRangeTarget | null = null;
  let bestScore = -1;

  for (let dy = -maxRange; dy <= maxRange; dy++) {
    const tgy = pGy + dy;
    if (tgy <= 0) continue;
    for (let dx = -maxRange; dx <= maxRange; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist < minRange || dist > maxRange) continue;
      const tgx = pGx + dx;
      const tile = getTile(tgx, tgy);
      if (!tile || tile.explored || tile.type === TILE_TYPES.EMPTY) continue;

      let baseScore = 0;
      let label = '';
      let color = '#38bdf8';
      let kind: 'ore' | 'fossil' | 'water_sample' = 'ore';
      let oreKey: string | undefined;

      if (tile.type === TILE_TYPES.MARS_WATER_SAMPLE) {
        baseScore = 120000;
        label = 'Wasserprobe';
        color = '#38bdf8';
        kind = 'water_sample';
      } else if (tile.type === TILE_TYPES.CACHE) {
        baseScore = Math.max(900, 380 + tgy * 6);
        label = getFossilVariantForDepth(tgy).name;
        color = '#fbbf24';
        kind = 'fossil';
      } else if (tile.ore && oreDataMap[tile.ore]) {
        const oreDef = oreDataMap[tile.ore];
        baseScore = Number(oreDef.value) || 0;
        label = oreDef.name || tile.ore;
        color = oreDef.color || '#38bdf8';
        kind = 'ore';
        oreKey = tile.ore;
      } else {
        continue;
      }

      // Bei gleichwertigen Zielen leicht das nähere bevorzugen
      const score = baseScore * (1 - (dist / (maxRange * 3)));
      if (score > bestScore) {
        bestScore = score;
        best = { gx: tgx, gy: tgy, label, color, distTiles: Math.round(dist), kind, oreKey };
      }
    }
  }

  return best;
}

export interface MiningCutscenesScene extends Phaser.Scene {
  currentPlanet: string;
  isPaused: boolean;
  isCutsceneActive: boolean;
  isRescueCutsceneActive: boolean;
  gridSystem: any;
  player: any;
  baseSystem: any;
  hud: any;
  placedTnt: PlacedTntEntry[];
  _seismicCooldownUntil: number;
  _camX: number;
  _camY: number;
  setupCamera(): void;
  autoSaveNow(): void;
  switchPlanet(planet: string, spawnGx?: number | null, spawnGy?: number | null): void;
}

const oreDataMap = ORE_DATA as Record<string, any>;

/**
 * Normalisiert die TNT-Sprengfeldgröße auf eine ungerade ganze Zahl >= 3 (3x3, 5x5, 7x7, ...).
 */
export function normalizeBlastSize(blastSize: number): { size: number; radius: number } {
  let size = Math.max(3, Math.round(blastSize));
  if (size % 2 === 0) size += 1;
  return { size, radius: Math.floor(size / 2) };
}

/**
 * Berechnet den TNT-Sprengschaden anhand der erforschten TNT-Stufe (1..5).
 */
export function calculateTntBlastDamage(researchedTnt?: number): number {
  const tntTier = Math.max(1, Math.min(5, researchedTnt || 1));
  return Math.round(220 * Math.pow(1.65, tntTier - 1));
}

/**
 * Liefert alle unterirdischen Gitterkoordinaten (tgy > 0) im symmetrischen TNT-Sprengradius.
 */
export function collectTntBlastCoords(
  centerGx: number,
  centerGy: number,
  blastSize: number
): Array<{ gx: number; gy: number }> {
  const cx = Math.round(centerGx);
  const cy = Math.round(centerGy);
  const { radius } = normalizeBlastSize(blastSize);
  const coords: Array<{ gx: number; gy: number }> = [];

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const tgx = cx + dx;
      const tgy = cy + dy;
      if (tgy <= 0) continue;
      coords.push({ gx: tgx, gy: tgy });
    }
  }
  return coords;
}

/**
 * Berechnet die Verzögerung eines Seismik-Sonar-Pings exakt synchron zur Cubic.easeOut-Schallwelle.
 */
export function computeSeismicWaveDelay(
  distTiles: number,
  maxRadiusPx: number,
  waveDuration: number,
  tileSize = TILE_SIZE
): number {
  const radialFrac = Math.min(0.92, Math.max(0, (distTiles * tileSize - 12) / Math.max(1, maxRadiusPx - 12)));
  return Math.round((1 - Math.cbrt(1 - radialFrac)) * waveDuration * 0.82);
}

/**
 * Scannt Kacheln im erweiterten Seismik-Ring und sammelt bis zu maxPings Sonar-Kandidaten.
 */
export function collectSeismicScanCandidates(params: {
  pGx: number;
  pGy: number;
  baseSensor: number;
  waveDuration: number;
  getTile: (gx: number, gy: number) => any;
  getShaftTexture?: (gy: number) => string;
  textureExists: (key: string) => boolean;
  maxPings?: number;
  tileSize?: number;
}): SeismicPingCandidate[] {
  const {
    pGx,
    pGy,
    baseSensor,
    waveDuration,
    getTile,
    getShaftTexture,
    textureExists,
    maxPings = 32,
    tileSize = TILE_SIZE
  } = params;

  const scanTiles = baseSensor + 3.2;
  const maxRadiusPx = scanTiles * tileSize;
  const rInt = Math.ceil(scanTiles);
  const minVisibleDist = Math.max(1.2, baseSensor * 0.85);
  const spawned: SeismicPingCandidate[] = [];

  for (let dy = -rInt; dy <= rInt; dy++) {
    for (let dx = -rInt; dx <= rInt; dx++) {
      const dist = Math.hypot(dx, dy);
      if (dist < minVisibleDist || dist > scanTiles) continue;
      const tgx = pGx + dx;
      const tgy = pGy + dy;
      if (tgy <= 0) continue;

      const tile = getTile(tgx, tgy);
      if (!tile || tile.explored) continue;

      let bgTexKey: string | null = null;
      let oreTexKey: string | null = null;

      if (tile.type === TILE_TYPES.CACHE) {
        bgTexKey = getFossilVariantForDepth(tgy).sprite;
      } else if (tile.type === TILE_TYPES.MARS_WATER_SAMPLE) {
        bgTexKey = 'tile_mars_water_sample';
      } else if (tile.type === TILE_TYPES.EMPTY && tgy >= 40) {
        // Versteckter Geoden-Hohlraum: echte Schacht-Hintergrundwand kurz sichtbar machen
        bgTexKey = getShaftTexture ? getShaftTexture(tgy) : 'tile_shaft_stone';
      } else if (tile.ore && oreDataMap[tile.ore]) {
        // Exakt dieselbe Hintergrund-Textur wie GridSystem.updateViewport (inkl. tile_dirt_ore!)
        const expectedBg = (tile.type === TILE_TYPES.DIRT) ? 'tile_dirt_ore' : tile.type;
        bgTexKey = (expectedBg && textureExists(expectedBg)) ? expectedBg : 'tile_stone';
        const candidateKey = oreDataMap[tile.ore].sprite || `ore_${tile.ore}`;
        if (textureExists(candidateKey)) {
          oreTexKey = candidateKey;
        }
      }

      if ((bgTexKey || oreTexKey) && spawned.length < maxPings) {
        const tx = tgx * tileSize + tileSize / 2;
        const ty = tgy * tileSize + tileSize / 2;
        const delay = computeSeismicWaveDelay(dist, maxRadiusPx, waveDuration, tileSize);
        const flipX = ((tgx * 7 + tgy * 13) % 2 === 0);
        const isShaftPing = tile.type === TILE_TYPES.EMPTY;
        spawned.push({ tile, tgy, tx, ty, bgTexKey, oreTexKey, flipX, delay, isShaftPing });
      }
    }
  }

  return spawned;
}

/**
 * Glättet einen Wegpunkt-Pfad, indem alle kollinearen Zwischenpunkte auf geraden Strecken entfernt werden.
 */
export function simplifyRescuePath(points: RescueWaypoint[]): RescueWaypoint[] {
  if (!points || points.length <= 2) return points ? [...points] : [];
  const result = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = result[result.length - 1];
    const curr = points[i];
    const next = points[i + 1];
    if (!prev || !curr || !next) continue;
    const dx1 = Math.sign(Math.round(curr.x - prev.x));
    const dy1 = Math.sign(Math.round(curr.y - prev.y));
    const dx2 = Math.sign(Math.round(next.x - curr.x));
    const dy2 = Math.sign(Math.round(next.y - curr.y));
    if (dx1 !== dx2 || dy1 !== dy2) {
      result.push(curr);
    }
  }
  result.push(points[points.length - 1]);
  return result;
}

/**
 * Wegfindung für die Grubenwehr:
 * 1. Strikt durch bereits freigebohrte (nicht-solide) Tunnel & Schächte über die gesamte Minenbreite.
 * 2. Falls der Spieler verschüttet/eingeschlossen ist: gewichteter kürzester Pfad (offene Tunnel
 *    Kosten 1, blockierender Fels Kosten 50), sodass die Grubenwehr so weit wie möglich durch
 *    bestehende Tunnel fährt und nur die minimal nötigen Steine mit Grubenwehr-TNT freisprengt.
 */
export function findRescueTunnelPath(
  fromGx: number,
  fromGy: number,
  toGx: number,
  toGy: number,
  isUnderground: boolean,
  isSolid: ((gx: number, gy: number) => boolean) | null,
  tileSize = TILE_SIZE
): RescueWaypoint[] {
  if (toGy <= 0 && !isUnderground) {
    return [{ gx: toGx, gy: toGy, x: toGx * tileSize + tileSize / 2, y: toGy < 0 ? -16 : toGy * tileSize + tileSize / 2 }];
  }

  const minX = Math.max(-1000, Math.min(fromGx, toGx, 5) - 60);
  const maxX = Math.min(1000, Math.max(fromGx, toGx, 45) + 60);
  const minY = -1;
  const maxY = Math.max(fromGy, toGy, 0) + 24;
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const total = width * height;

  const toIdx = (gx: number, gy: number) => (gy - minY) * width + (gx - minX);
  const inBounds = (gx: number, gy: number) => gx >= minX && gx <= maxX && gy >= minY && gy <= maxY;

  const startIdx = toIdx(fromGx, fromGy);
  const goalIdx = toIdx(toGx, toGy);

  const canEnterTile = (gx: number, gy: number): boolean => {
    if (!inBounds(gx, gy)) return false;
    if (gy === -1) return true; // Oberfläche
    if (gy === 0) return gx === 19 || gx === 20; // Schachteinstieg
    return true;
  };

  const isOpenTile = (gx: number, gy: number): boolean => {
    if (!canEnterTile(gx, gy)) return false;
    if (gy === -1) return true;
    if (gy === 0 && (gx === 19 || gx === 20)) return true;
    if (isSolid) return !isSolid(gx, gy);
    return true;
  };

  const dirs: readonly [number, number][] = [
    [0, 1],  // runter
    [1, 0],  // rechts
    [-1, 0], // links
    [0, -1]  // hoch
  ];

  const reconstruct = (parent: Int32Array): RescueWaypoint[] => {
    const out: RescueWaypoint[] = [];
    let cur = goalIdx;
    while (cur !== -1) {
      const cy = Math.floor(cur / width) + minY;
      const cx = (cur % width) + minX;
      out.push({
        gx: cx,
        gy: cy,
        x: cx * tileSize + tileSize / 2,
        y: cy < 0 ? -16 : cy * tileSize + tileSize / 2
      });
      if (cur === startIdx) break;
      cur = parent[cur];
    }
    out.reverse();
    return out;
  };

  // Phase 1: Reine BFS durch offene Tunnel (schnell, flache TypedArrays)
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  visited[startIdx] = 1;
  queue[qTail++] = startIdx;
  let reached = false;

  while (qHead < qTail) {
    const cur = queue[qHead++];
    if (cur === goalIdx) {
      reached = true;
      break;
    }
    const curGy = Math.floor(cur / width) + minY;
    const curGx = (cur % width) + minX;

    for (let i = 0; i < 4; i++) {
      const nGx = curGx + dirs[i][0];
      const nGy = curGy + dirs[i][1];
      if (!inBounds(nGx, nGy)) continue;
      const nIdx = toIdx(nGx, nGy);
      if (visited[nIdx]) continue;
      if (!isOpenTile(nGx, nGy)) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[qTail++] = nIdx;
    }
  }

  if (reached) {
    return reconstruct(parent);
  }

  // Phase 2: Spieler ist verschüttet/blockiert -> gewichtete Suche (offener Tunnel = 1, Fels = 50)
  // Nutzt einen schlanken Binary-Min-Heap für minimale Spreng-Durchbrüche.
  const SOLID_COST = 50;
  const dist = new Int32Array(total).fill(0x3fffffff);
  const wParent = new Int32Array(total).fill(-1);
  const heapIdx: number[] = [];
  const heapCost: number[] = [];

  const pushHeap = (idx: number, cost: number) => {
    let i = heapIdx.length;
    heapIdx.push(idx);
    heapCost.push(cost);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapCost[p] <= heapCost[i]) break;
      const ti = heapIdx[p]; heapIdx[p] = heapIdx[i]; heapIdx[i] = ti;
      const tc = heapCost[p]; heapCost[p] = heapCost[i]; heapCost[i] = tc;
      i = p;
    }
  };

  const popHeap = (): [number, number] => {
    const topI = heapIdx[0];
    const topC = heapCost[0];
    const lastI = heapIdx.pop()!;
    const lastC = heapCost.pop()!;
    if (heapIdx.length > 0) {
      heapIdx[0] = lastI;
      heapCost[0] = lastC;
      let i = 0;
      const len = heapIdx.length;
      while (true) {
        let smallest = i;
        const l = (i << 1) + 1;
        const r = l + 1;
        if (l < len && heapCost[l] < heapCost[smallest]) smallest = l;
        if (r < len && heapCost[r] < heapCost[smallest]) smallest = r;
        if (smallest === i) break;
        const ti = heapIdx[i]; heapIdx[i] = heapIdx[smallest]; heapIdx[smallest] = ti;
        const tc = heapCost[i]; heapCost[i] = heapCost[smallest]; heapCost[smallest] = tc;
        i = smallest;
      }
    }
    return [topI, topC];
  };

  dist[startIdx] = 0;
  pushHeap(startIdx, 0);
  let weightedReached = false;

  while (heapIdx.length > 0) {
    const [cur, curDist] = popHeap();
    if (curDist > dist[cur]) continue;
    if (cur === goalIdx) {
      weightedReached = true;
      break;
    }
    const curGy = Math.floor(cur / width) + minY;
    const curGx = (cur % width) + minX;

    for (let i = 0; i < 4; i++) {
      const nGx = curGx + dirs[i][0];
      const nGy = curGy + dirs[i][1];
      if (!canEnterTile(nGx, nGy)) continue;
      const nIdx = toIdx(nGx, nGy);
      const stepCost = isOpenTile(nGx, nGy) ? 1 : SOLID_COST;
      const nd = curDist + stepCost;
      if (nd < dist[nIdx]) {
        dist[nIdx] = nd;
        wParent[nIdx] = cur;
        pushHeap(nIdx, nd);
      }
    }
  }

  if (weightedReached) {
    return reconstruct(wParent);
  }

  // Absoluter Sicherheits-Fallback
  const path: RescueWaypoint[] = [];
  for (let gy = fromGy; gy <= toGy; gy++) {
    path.push({
      gx: fromGx,
      gy,
      x: fromGx * tileSize + tileSize / 2,
      y: gy < 0 ? -16 : gy * tileSize + tileSize / 2
    });
  }
  const stepX = toGx >= fromGx ? 1 : -1;
  for (let gx = fromGx + stepX; stepX > 0 ? gx <= toGx : gx >= toGx; gx += stepX) {
    path.push({
      gx,
      gy: toGy,
      x: gx * tileSize + tileSize / 2,
      y: toGy * tileSize + tileSize / 2
    });
  }
  return path;
}

export class MiningCutscenes {
  private readonly scene: MiningCutscenesScene;
  private activeSeismicTarget: (SeismicLongRangeTarget & { expiresAt: number; planet: string }) | null = null;
  private seismicIndicatorEl: HTMLElement | null = null;

  constructor(scene: MiningCutscenesScene) {
    this.scene = scene;
  }

  clearSeismicTargetIndicator(): void {
    this.activeSeismicTarget = null;
    if (this.seismicIndicatorEl && this.seismicIndicatorEl.parentNode) {
      this.seismicIndicatorEl.parentNode.removeChild(this.seismicIndicatorEl);
    }
    this.seismicIndicatorEl = null;
  }

  private setSeismicTargetIndicator(target: SeismicLongRangeTarget): void {
    if (typeof document === 'undefined') return;
    this.activeSeismicTarget = {
      ...target,
      expiresAt: Date.now() + 12000,
      planet: this.scene.currentPlanet || 'earth'
    };

    if (!this.seismicIndicatorEl) {
      const el = document.createElement('div');
      el.id = 'vein-sonar-target-indicator';
      el.className = 'vein-sonar-indicator';
      document.body.appendChild(el);
      this.seismicIndicatorEl = el;
    }

    this.updateSeismicTargetIndicator();
  }

  updateSeismicTargetIndicator(): void {
    const t = this.activeSeismicTarget;
    if (!t || !this.seismicIndicatorEl) return;

    const sc = this.scene;
    const now = Date.now();
    const p = sc.player;
    const cam = sc.cameras?.main;

    if (
      now >= t.expiresAt ||
      !p ||
      !cam ||
      (sc.currentPlanet || 'earth') !== t.planet ||
      p.gy < 0
    ) {
      this.clearSeismicTargetIndicator();
      return;
    }

    // Ziel bereits erreicht oder abgebaut?
    const liveTile = sc.gridSystem?.getTile?.(t.gx, t.gy);
    const pX = p.sprite ? p.sprite.x : p.x;
    const pY = p.sprite ? p.sprite.y : p.y;
    const targetWorldX = t.gx * TILE_SIZE + TILE_SIZE / 2;
    const targetWorldY = t.gy * TILE_SIZE + TILE_SIZE / 2;
    const distTiles = Math.hypot(targetWorldX - pX, targetWorldY - pY) / TILE_SIZE;

    if (distTiles <= 2.2 || !liveTile || liveTile.type === TILE_TYPES.EMPTY) {
      this.clearSeismicTargetIndicator();
      return;
    }

    const view = cam.worldView;
    const zoom = cam.zoom || 1;
    const screenW = typeof window !== 'undefined' ? window.innerWidth : 800;
    const screenH = typeof window !== 'undefined' ? window.innerHeight : 600;
    const rawSx = (targetWorldX - view.x) * zoom;
    const rawSy = (targetWorldY - view.y) * zoom;

    const cx = screenW / 2;
    const cy = screenH / 2;
    const angleRad = Math.atan2(rawSy - cy, rawSx - cx);
    const angleDeg = (angleRad * 180) / Math.PI;

    // Position an den Bildschirmrand (mit Sicherheitsabstand zu HUD-Leisten) klemmen
    const padX = 78;
    const padTop = 64;
    const padBottom = 52;
    const halfW = Math.max(40, cx - padX);
    const halfH = Math.max(40, (screenH - padTop - padBottom) / 2);
    const centerBoxY = padTop + halfH;

    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const scaleX = Math.abs(cosA) > 0.001 ? halfW / Math.abs(cosA) : 99999;
    const scaleY = Math.abs(sinA) > 0.001 ? halfH / Math.abs(sinA) : 99999;
    const edgeDist = Math.min(scaleX, scaleY);

    const onScreen = rawSx >= padX && rawSx <= screenW - padX && rawSy >= padTop && rawSy <= screenH - padBottom;
    const px = onScreen ? rawSx : cx + cosA * edgeDist;
    const py = onScreen ? Math.max(padTop, rawSy - 26) : centerBoxY + sinA * edgeDist;

    const meters = Math.max(1, Math.round(distTiles));
    const accent = t.color || '#38bdf8';

    this.seismicIndicatorEl.style.left = `${Math.round(px)}px`;
    this.seismicIndicatorEl.style.top = `${Math.round(py)}px`;
    this.seismicIndicatorEl.style.borderColor = accent;
    this.seismicIndicatorEl.innerHTML = `
      <span class="vein-sonar-arrow" style="transform: rotate(${angleDeg.toFixed(1)}deg); color: ${accent};">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
      </span>
      <span class="vein-sonar-label" style="color: ${accent};">${t.label}</span>
      <span class="vein-sonar-dist">${meters} m</span>
    `;
  }

  private _singularityCharging = false;

  /**
   * Singularitätskanone (exklusiv für die Fortschrittliche Xeno-Fräse statt Sonar):
   * Lädt vor dem UFO eine wachsende schwarze Kugel mit blauen Blitzen (~1,05 s) auf
   * und feuert dann einen 20 Kacheln langen Strahl in aktueller Laser-Breite (3 / 5 / 7 Reihen).
   */
  triggerSingularityCannon(): boolean {
    const sc = this.scene;
    if (!sc.player || !sc.gridSystem || sc.isPaused || sc.isCutsceneActive || sc.isRescueCutsceneActive) return false;
    const p = sc.player;
    if (!p.alienDrillerActive) return false;
    if (p.gy < 1) {
      sc.hud?.showToast?.('Singularitätskanone nur unter Tage einsatzbereit!', 'warning');
      return false;
    }
    if (this._singularityCharging) return false;

    const now = Date.now();
    const cooldownMs = 12000;
    if (sc._seismicCooldownUntil && now < sc._seismicCooldownUntil) {
      return false;
    }
    sc._seismicCooldownUntil = now + cooldownMs;
    this._singularityCharging = true;

    const dir = p.currentDirection || p.lastHorizontalDirection || 'RIGHT';
    const isVert = dir === 'UP' || dir === 'DOWN';
    const signX = dir === 'RIGHT' ? 1 : (dir === 'LEFT' ? -1 : 0);
    const signY = dir === 'DOWN' ? 1 : (dir === 'UP' ? -1 : 0);

    const chargeMs = 1150;
    soundFx.playSingularityCharge?.(chargeMs / 1000);
    haptics.tap();

    const gfx = sc.add.graphics().setDepth(22);
    const chargeState = { progress: 0 };

    const getOrbOrigin = () => {
      const sx = p.sprite ? p.sprite.x : p.x;
      const sy = p.sprite ? p.sprite.y : p.y;
      return {
        ox: sx + signX * 28,
        oy: isVert ? (sy + signY * 24) : (sy + 1)
      };
    };

    // Persistente Energie-Partikel, die spiralförmig in die schwarze Kugel eingesogen werden
    const vortexParticles = Array.from({ length: 22 }, () => ({
      angle: Math.random() * Math.PI * 2,
      dist: 18 + Math.random() * 34,
      speed: 0.9 + Math.random() * 1.4,
      spin: (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 3.0),
      size: 1.2 + Math.random() * 1.8,
      hue: Math.random() < 0.35 ? 0xe0f2fe : (Math.random() < 0.7 ? 0x38bdf8 : 0x2563eb)
    }));

    // Persistente Lichtbögen mit kurzer Lebensdauer & Bloom (wie im EuvLaserRenderer der Mars-Fabrik)
    interface ChargeArc {
      relPts: Array<{ x: number; y: number }>;
      life: number;
      maxLife: number;
      thickness: number;
    }
    const activeArcs: ChargeArc[] = [];
    let nextArcMs = 0;
    let lastTickMs = (sc.time?.now || Date.now());

    const spawnChargeArc = (radius: number, prog: number) => {
      const ang = Math.random() * Math.PI * 2;
      const isOrbitArc = Math.random() < 0.45;
      const pts: Array<{ x: number; y: number }> = [];
      const segs = 5 + Math.floor(Math.random() * 3);
      if (isOrbitArc) {
        // Gebogener Lichtbogen, der um den Ereignishorizont der schwarzen Kugel tanzt
        const span = 0.9 + Math.random() * 1.3;
        const rBase = radius + 2.5 + Math.random() * 5;
        for (let i = 0; i <= segs; i++) {
          const f = i / segs;
          const a = ang + f * span;
          const jit = (i === 0 || i === segs) ? 0 : (Math.random() - 0.5) * (5 + prog * 6);
          pts.push({ x: Math.cos(a) * (rBase + jit), y: Math.sin(a) * (rBase + jit) });
        }
      } else {
        // Einschlagender Blitz von außen direkt in den Rand der schwarzen Kugel
        const outerR = radius * 2.4 + 14 + Math.random() * 16;
        const innerR = Math.max(2, radius * 0.9);
        const endAng = ang + (Math.random() - 0.5) * 0.45;
        const sx = Math.cos(ang) * outerR;
        const sy = Math.sin(ang) * outerR;
        const ex = Math.cos(endAng) * innerR;
        const ey = Math.sin(endAng) * innerR;
        const dx = ex - sx;
        const dy = ey - sy;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;
        for (let i = 0; i <= segs; i++) {
          const f = i / segs;
          const jit = (i === 0 || i === segs) ? 0 : (Math.random() - 0.5) * (9 + prog * 10);
          pts.push({ x: sx + dx * f + nx * jit, y: sy + dy * f + ny * jit });
        }
      }
      activeArcs.push({
        relPts: pts,
        life: 0,
        maxLife: 75 + Math.random() * 95,
        thickness: 1.1 + prog * 1.3
      });
    };

    const drawGlowingArc = (
      g: Phaser.GameObjects.Graphics,
      ox: number,
      oy: number,
      pts: Array<{ x: number; y: number }>,
      alpha: number,
      thickness: number
    ) => {
      if (pts.length < 2) return;
      // Breiter tiefblauer Bloom
      g.lineStyle(thickness * 4.2, 0x2563eb, 0.22 * alpha);
      g.beginPath();
      g.moveTo(ox + pts[0].x, oy + pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(ox + pts[i].x, oy + pts[i].y);
      g.strokePath();
      // Mittlerer elektrischer Cyan-Bogen
      g.lineStyle(thickness * 2.0, 0x38bdf8, 0.65 * alpha);
      g.beginPath();
      g.moveTo(ox + pts[0].x, oy + pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(ox + pts[i].x, oy + pts[i].y);
      g.strokePath();
      // Weiß-heißer Kern
      g.lineStyle(Math.max(0.8, thickness * 0.85), 0xe0f2fe, 0.98 * alpha);
      g.beginPath();
      g.moveTo(ox + pts[0].x, oy + pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(ox + pts[i].x, oy + pts[i].y);
      g.strokePath();
    };

    const drawBeamBolt = (
      g: Phaser.GameObjects.Graphics,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      jitter: number,
      segs: number,
      alpha: number
    ) => {
      const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const off = (Math.random() - 0.5) * 2 * jitter;
        pts.push({ x: x1 + dx * t + nx * off, y: y1 + dy * t + ny * off });
      }
      pts.push({ x: x2, y: y2 });

      g.lineStyle(4.5, 0x2563eb, 0.28 * alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.strokePath();

      g.lineStyle(2.0, 0x38bdf8, 0.72 * alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.strokePath();

      g.lineStyle(1.0, 0xe0f2fe, 0.96 * alpha);
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
      g.strokePath();
    };

    sc.tweens.add({
      targets: chargeState,
      progress: 1,
      duration: chargeMs,
      ease: 'Quad.easeIn',
      onUpdate: () => {
        if (!gfx || !gfx.scene) return;
        const nowTick = sc.time?.now || Date.now();
        const dtMs = Math.min(45, Math.max(4, nowTick - lastTickMs));
        const dtSec = dtMs / 1000;
        lastTickMs = nowTick;

        gfx.clear();
        const prog = chargeState.progress;
        const { ox, oy } = getOrbOrigin();

        // Sanftes Wachstum + dramatisches Implosions-Zusammenziehen kurz vor dem Schuss (prog > 0.88)
        const baseRadius = 2.5 + Math.pow(prog, 0.85) * 13.5;
        const snapFactor = prog > 0.88 ? (1 - ((prog - 0.88) / 0.12) * 0.28) : 1;
        const pulse = 1 + Math.sin(nowTick * 0.035) * (0.04 + prog * 0.05);
        const radius = baseRadius * snapFactor * pulse;

        // 1. Mehrschichtiger tiefblauer / cyanfarbener Plasma-Bloom
        gfx.fillStyle(0x1d4ed8, 0.12 + prog * 0.22);
        gfx.fillCircle(ox, oy, radius * 2.6);
        gfx.fillStyle(0x0ea5e9, 0.18 + prog * 0.28);
        gfx.fillCircle(ox, oy, radius * 1.85);
        gfx.fillStyle(0x7dd3fc, 0.25 + prog * 0.35);
        gfx.fillCircle(ox, oy, radius * 1.32);

        // 2. Rotierende Akkretions-/Gravitationsringe (elliptisch gekippt für echten 3D-Raum-Effekt)
        const rotA = nowTick * 0.008;
        const ringR = radius * 1.65 + 4;
        for (let rIdx = 0; rIdx < 2; rIdx++) {
          const tilt = rotA * (rIdx === 0 ? 1 : -1.35) + rIdx * 1.4;
          const cosT = Math.cos(tilt);
          const sinT = Math.sin(tilt);
          const rx = ringR * (rIdx === 0 ? 1.0 : 0.82);
          const ry = rx * 0.36;
          gfx.lineStyle(1.4 + prog * 0.8, rIdx === 0 ? 0x38bdf8 : 0x60a5fa, 0.45 + prog * 0.4);
          gfx.beginPath();
          const steps = 18;
          for (let s = 0; s <= steps; s++) {
            const th = (s / steps) * Math.PI * 2;
            const lx = Math.cos(th) * rx;
            const ly = Math.sin(th) * ry;
            const px = ox + lx * cosT - ly * sinT;
            const py = oy + lx * sinT + ly * cosT;
            if (s === 0) gfx.moveTo(px, py);
            else gfx.lineTo(px, py);
          }
          gfx.strokePath();
        }

        // 3. Spiralförmig eingesogene Energie-Funken (Sog-Effekt in die Singularität)
        for (const vp of vortexParticles) {
          vp.angle += vp.spin * (1 + prog * 1.6) * dtSec;
          vp.dist -= (26 + prog * 68) * vp.speed * dtSec;
          if (vp.dist < radius * 0.7) {
            vp.dist = radius * 2.2 + 16 + Math.random() * 24;
            vp.angle = Math.random() * Math.PI * 2;
          }
          const px = ox + Math.cos(vp.angle) * vp.dist;
          const py = oy + Math.sin(vp.angle) * vp.dist;
          const tailAng = vp.angle - vp.spin * 0.05;
          const tx = ox + Math.cos(tailAng) * (vp.dist + 3.5);
          const ty = oy + Math.sin(tailAng) * (vp.dist + 3.5);
          gfx.lineStyle(vp.size, vp.hue, 0.55 + prog * 0.4);
          gfx.beginPath();
          gfx.moveTo(tx, ty);
          gfx.lineTo(px, py);
          gfx.strokePath();
        }

        // 4. Organische blaue Schweiß-/Plasma-Blitze (persistent über 75-170ms wie im Mars-Werk)
        nextArcMs -= dtMs;
        if (nextArcMs <= 0) {
          spawnChargeArc(radius, prog);
          if (prog > 0.55 && Math.random() < 0.5) spawnChargeArc(radius, prog);
          nextArcMs = Math.max(24, 95 - prog * 68);
        }
        for (let i = activeArcs.length - 1; i >= 0; i--) {
          const arc = activeArcs[i];
          arc.life += dtMs;
          if (arc.life >= arc.maxLife) {
            activeArcs.splice(i, 1);
            continue;
          }
          const a = Math.pow(1 - arc.life / arc.maxLife, 0.65);
          drawGlowingArc(gfx, ox, oy, arc.relPts, a, arc.thickness);
        }

        // 5. Tiefschwarze Singularitäts-Kugel mit messerscharfem blau-weißem Ereignishorizont
        gfx.fillStyle(0x020617, 1.0);
        gfx.fillCircle(ox, oy, radius);
        gfx.lineStyle(2.2, 0x38bdf8, 0.95);
        gfx.strokeCircle(ox, oy, radius + 0.9);
        gfx.lineStyle(1.0, 0xe0f2fe, 0.92);
        gfx.strokeCircle(ox, oy, radius);

        // Kurz vor Abschuss: gleißender weißer Zündpunkt im Kern
        if (prog > 0.86) {
          const flash = (prog - 0.86) / 0.14;
          gfx.fillStyle(0xe0f2fe, flash * 0.85);
          gfx.fillCircle(ox, oy, radius * 0.65 * flash);
        }
      },
      onComplete: () => {
        if (!sc.player || !sc.gridSystem || (sc as any)._isShutdown) {
          this._singularityCharging = false;
          gfx?.destroy?.();
          return;
        }

        // Phase 2: Kurzes, heftiges Blitzen & Rumoren direkt vor dem UFO (~220ms) vor dem eigentlichen Durchbrennen
        soundFx.playSingularityPreFlash?.();
        haptics.mine?.(true);
        sc.cameras?.main?.shake?.(220, 0.009);

        const preFlashState = { t: 0 };
        sc.tweens.add({
          targets: preFlashState,
          t: 1,
          duration: 220,
          ease: 'Linear',
          onUpdate: () => {
            if (!gfx || !gfx.scene) return;
            gfx.clear();
            const { ox, oy } = getOrbOrigin();
            const f = preFlashState.t;
            const strobe = Math.sin(f * Math.PI * 6) > -0.25 ? 1 : 0.45;
            const coreR = 12.5 * (1 - f * 0.25);

            // Greller elektrischer Mündungsblitz vor dem UFO
            gfx.fillStyle(0x2563eb, 0.35 * strobe);
            gfx.fillCircle(ox, oy, 36 + f * 12);
            gfx.fillStyle(0x7dd3fc, 0.55 * strobe);
            gfx.fillCircle(ox, oy, 22 + f * 6);
            gfx.fillStyle(0xffffff, 0.85 * strobe);
            gfx.fillCircle(ox, oy, 14);

            // 7 wilde, grelle Blitz-Entladungen rund um die Mündung
            for (let b = 0; b < 7; b++) {
              const ang = Math.random() * Math.PI * 2;
              const reach = 26 + Math.random() * 26;
              drawBeamBolt(
                gfx,
                ox,
                oy,
                ox + Math.cos(ang) * reach,
                oy + Math.sin(ang) * reach,
                7,
                4,
                0.95
              );
            }

            // Verdichteter schwarzer Kern mit weißem Rand
            gfx.fillStyle(0x020617, 1.0);
            gfx.fillCircle(ox, oy, coreR);
            gfx.lineStyle(2.5, 0xffffff, 0.95);
            gfx.strokeCircle(ox, oy, coreR + 0.8);
          },
          onComplete: () => {
            this._singularityCharging = false;
            if (!sc.player || !sc.gridSystem || (sc as any)._isShutdown) {
              gfx?.destroy?.();
              return;
            }

            const halfW = typeof p.getXenoLaserHalfWidth === 'function' ? p.getXenoLaserHalfWidth() : 1;
            const rows = halfW * 2 + 1;
            const rangeTiles = 200;
            const pGx = Math.round(p.gx);
            const pGy = Math.round(p.gy);
            let cargoFullNotified = false;
            let oresCollected = 0;
            let carvedStep = 0;
            let finishNotified = false;
            // Eingesaugte Erz-Partikel, die aus dem Strahl-Korridor zurück ins UFO strömen
            const oreStreamParticles: Array<{
              startDist: number;
              startLat: number;
              color: number;
              size: number;
              spawnAt: number;
              dur: number;
              swirl: number;
            }> = [];

            const carveUpToStep = (targetStep: number, _curFireT = 0) => {
              const clamped = Math.min(rangeTiles, targetStep);
              if (clamped <= carvedStep) return;
              let batchXp = 0;
              for (let step = carvedStep + 1; step <= clamped; step++) {
                for (let off = -halfW; off <= halfW; off++) {
                  const tgx = isVert ? (pGx + off) : (pGx + signX * step);
                  const tgy = isVert ? (pGy + signY * step) : (pGy + off);
                  if (tgy < 1) continue;
                  if (!sc.gridSystem.isSolid(tgx, tgy)) continue;
                  const tile = sc.gridSystem.getTile(tgx, tgy);
                  if (!tile || tile.type === TILE_TYPES.EMPTY || tile.indestructible) continue;
                  const res = sc.gridSystem.damageTile(tgx, tgy, Math.max(999999, (tile.hp || 1000) + 10));
                  if (res && res.destroyed) {
                    if (p.stats) p.stats.totalTilesMined = (p.stats.totalTilesMined || 0) + 1;
                    batchXp++;
                    if (res.ore) {
                      p.discoverOre?.(res.ore);
                      if (!p.isCargoFull) {
                        p.collectOre?.(res.ore);
                        oresCollected++;
                        if (oreStreamParticles.length < 75) {
                          const hex = ORE_DATA[res.ore]?.color || '#38bdf8';
                          const colInt = parseInt(String(hex).replace('#', ''), 16);
                          oreStreamParticles.push({
                            startDist: Math.min(540, Math.max(70, step * TILE_SIZE + (Math.random() - 0.5) * 32)),
                            startLat: off * TILE_SIZE + (Math.random() - 0.5) * 22,
                            color: Number.isNaN(colInt) ? 0x38bdf8 : colInt,
                            size: 2.2 + Math.random() * 2.2,
                            spawnAt: 0.03 + Math.random() * 0.48,
                            dur: 0.34 + Math.random() * 0.24,
                            swirl: (Math.random() - 0.5) * 28
                          });
                        }
                      } else if (!cargoFullNotified) {
                        cargoFullNotified = true;
                        p.collectOre?.(res.ore);
                      }
                    }
                  }
                }
              }
              carvedStep = clamped;
              if (batchXp > 0) p.addXp?.(batchXp);
              if (carvedStep >= rangeTiles && !finishNotified) {
                finishNotified = true;
                const oreLabel = oresCollected === 1 ? 'Erz' : 'Erze';
                sc.hud?.showToast?.(`⚡ Singularitätskanone abgefeuert! ${oresCollected} ${oreLabel} gesammelt`, 'success');
                sc.events?.emit?.('player_updated');
              }
            };

            // Sound, Haptik & Shake starten sofort ohne 1.400-Blöcke-Synchron-Spike!
            soundFx.playSingularityFire?.();
            haptics.explosion();
            sc.cameras?.main?.shake?.(380, 0.017);

            // Strahl brennt sich explosiv nach vorne & frisst die 200 Blöcke progressiv über ~220ms weg (0 Frame-Hänger!)
            const { ox, oy } = getOrbOrigin();
            const sxBase = p.sprite ? p.sprite.x : p.x;
            const syBase = p.sprite ? p.sprite.y : p.y;
            const fullBeamLen = rangeTiles * TILE_SIZE;
            const beamW = Math.max(26, rows * TILE_SIZE * 0.78);
            const fireState = { t: 0 };

            sc.tweens.add({
              targets: fireState,
              t: 1,
              duration: 3000,
              ease: 'Linear',
              onUpdate: () => {
                if (!gfx || !gfx.scene) return;
                gfx.clear();
                const t = fireState.t;
                // Progressiv die Blöcke wegbrennen (~240ms -> ~15 Reihen/Frame, <1ms CPU)
                carveUpToStep(Math.ceil(Math.min(1, t / 0.08) * rangeTiles), t);
                // Erste ~140ms (t: 0..0.047): Strahl schießt/brennt rasant nach vorne; glüht bis ~680ms (t: 0.23) aus
                const extend = Math.min(1, t / 0.047);
                const easeExtend = 1 - Math.pow(1 - extend, 2.2);
                const a = t < 0.047 ? 1 : Math.max(0, 1 - (t - 0.047) / 0.185);
                const curLen = Math.max(48, Math.min(fullBeamLen, 900) * easeExtend + (extend >= 1 ? fullBeamLen : 0));
                const endX = ox + signX * Math.min(fullBeamLen, curLen);
                const endY = oy + signY * Math.min(fullBeamLen, curLen);
                const curW = beamW * (0.35 + 0.65 * a);

                // Hilfsfunktion: Trichterförmiger Energiestrahl (schmal am UFO -> breit nach vorne auffächernd)
                const drawFunnel = (
                  startHalfW: number,
                  endHalfW: number,
                  color: number,
                  alpha: number,
                  fromX: number,
                  fromY: number,
                  toX: number,
                  toY: number
                ) => {
                  const px = isVert ? 1 : 0;
                  const py = isVert ? 0 : 1;
                  gfx.fillStyle(color, alpha);
                  gfx.beginPath();
                  gfx.moveTo(fromX - px * startHalfW, fromY - py * startHalfW);
                  gfx.lineTo(fromX + px * startHalfW, fromY + py * startHalfW);
                  gfx.lineTo(toX + px * endHalfW, toY + py * endHalfW);
                  gfx.lineTo(toX - px * endHalfW, toY - py * endHalfW);
                  gfx.closePath();
                  gfx.fillPath();
                };

                // Trichter startet schmal direkt aus dem UFO und fächert sich über ~280px auf volle Laser-Breite (3/5/7 Reihen) auf
                const funnelStartX = sxBase + signX * 14;
                const funnelStartY = isVert ? (syBase + signY * 8) : (syBase + 1);
                const flareDist = Math.min(curLen, 280);
                const flareEndX = funnelStartX + signX * flareDist;
                const flareEndY = funnelStartY + signY * flareDist;
                const halfMaxW = curW * 0.56;

                if (a > 0.01) {
                  // 1. Äußerer tiefblauer Energie-Trichter
                  drawFunnel(8 * a, halfMaxW * 1.25, 0x1d4ed8, 0.28 * a, funnelStartX, funnelStartY, flareEndX, flareEndY);
                  if (curLen > flareDist) {
                    drawFunnel(halfMaxW * 1.25, halfMaxW * 1.35, 0x1d4ed8, 0.24 * a, flareEndX, flareEndY, endX, endY);
                  }

                  // 2. Elektrischer Cyan-Plasma-Trichter
                  drawFunnel(5 * a, halfMaxW * 0.85, 0x38bdf8, 0.68 * a, funnelStartX, funnelStartY, flareEndX, flareEndY);
                  if (curLen > flareDist) {
                    drawFunnel(halfMaxW * 0.85, halfMaxW * 0.92, 0x38bdf8, 0.62 * a, flareEndX, flareEndY, endX, endY);
                  }

                  // 3. Gleißender weiß-blauer Kern-Trichter
                  drawFunnel(2.5 * a, halfMaxW * 0.42, 0xe0f2fe, 0.94 * a, funnelStartX, funnelStartY, flareEndX, flareEndY);
                  if (curLen > flareDist) {
                    drawFunnel(halfMaxW * 0.42, halfMaxW * 0.46, 0xe0f2fe, 0.88 * a, flareEndX, flareEndY, endX, endY);
                  }

                  // 4. Schwarzer Singularitäts-Trichter im Zentrum
                  drawFunnel(1.4 * a, Math.max(4, halfMaxW * 0.18), 0x020617, 0.92 * a, funnelStartX, funnelStartY, flareEndX, flareEndY);
                  if (curLen > flareDist) {
                    drawFunnel(Math.max(4, halfMaxW * 0.18), Math.max(4, halfMaxW * 0.2), 0x020617, 0.88 * a, flareEndX, flareEndY, endX, endY);
                  }

                  // 7 blaue Lichtbögen, die trichterförmig aus verschiedenen Stellen des UFOs nach vorne auffächern
                  const boltReach = Math.min(curLen, 680);
                  for (let b = 0; b < 7; b++) {
                    const spreadFrac = (b / 6) - 0.5; // -0.5 .. +0.5 über die volle Trichterbreite
                    const startBack = 4 + (b % 3) * 6;
                    const startLat = spreadFrac * (isVert ? 20 : 10);
                    const bx1 = sxBase + signX * (15 - startBack) + (isVert ? startLat : 0);
                    const by1 = (isVert ? (syBase + signY * (9 - startBack * 0.5)) : (syBase + 1)) + (isVert ? 0 : startLat);

                    const endReach = boltReach * (0.58 + ((b * 37) % 42) / 100);
                    const funnelScale = Math.min(1, endReach / 260);
                    const endLat = spreadFrac * (halfMaxW * 2.05) * (0.35 + 0.65 * funnelScale) + (Math.random() - 0.5) * 14;
                    const bx2 = funnelStartX + signX * endReach + (isVert ? endLat : 0);
                    const by2 = funnelStartY + signY * endReach + (isVert ? 0 : endLat);

                    drawBeamBolt(gfx, bx1, by1, bx2, by2, 10 * a + 3, 8, a);
                  }
                }

                // Brennende Strahlspitze beim Vorbrennen
                if (extend < 1) {
                  gfx.fillStyle(0x7dd3fc, 0.85);
                  gfx.fillCircle(endX, endY, curW * 0.45);
                  gfx.fillStyle(0xffffff, 0.98);
                  gfx.fillCircle(endX, endY, curW * 0.24);
                }

                // Expandierender Schockwellen-Ring an der Mündung + abklingende schwarze Kugel
                if (a > 0.01) {
                  gfx.lineStyle(2.6 * a, 0x7dd3fc, 0.88 * a);
                  gfx.strokeCircle(ox, oy, 14 + t * 52);
                  gfx.fillStyle(0x38bdf8, 0.55 * a);
                  gfx.fillCircle(ox, oy, 18 * a);
                  gfx.fillStyle(0x020617, a);
                  gfx.fillCircle(ox, oy, 11 * a);
                }

                // Farbige Erz-Partikel strömen aus dem zerschossenen Korridor zurück ins UFO!
                const curUfoX = p.sprite ? p.sprite.x : sxBase;
                const curUfoY = p.sprite ? p.sprite.y : syBase;
                for (let pi = 0; pi < oreStreamParticles.length; pi++) {
                  const op = oreStreamParticles[pi];
                  const localT = (t - op.spawnAt) / op.dur;
                  if (localT <= 0 || localT >= 1) continue;
                  // Beschleunigt zum UFO hin eingesogen (Quad.easeIn)
                  const pull = localT * localT;
                  const remain = 1 - pull;
                  const dist = op.startDist * remain;
                  const lat = op.startLat * remain + Math.sin(localT * Math.PI) * op.swirl * remain;
                  const px = curUfoX + signX * dist + (isVert ? lat : 0);
                  const py = curUfoY + signY * dist + (isVert ? 0 : lat);

                  // Kleiner Schweif in Flugrichtung zurück zum UFO
                  const prevPull = Math.max(0, (localT - 0.08) * (localT - 0.08));
                  const prevRem = 1 - prevPull;
                  const prevDist = op.startDist * prevRem;
                  const prevLat = op.startLat * prevRem + Math.sin(Math.max(0, localT - 0.08) * Math.PI) * op.swirl * prevRem;
                  const tx = curUfoX + signX * prevDist + (isVert ? prevLat : 0);
                  const ty = curUfoY + signY * prevDist + (isVert ? 0 : prevLat);

                  const pAlpha = Math.min(1, localT * 4) * (1 - Math.max(0, (localT - 0.8) / 0.2));
                  gfx.lineStyle(Math.max(1.2, op.size * 0.65), op.color, 0.55 * pAlpha);
                  gfx.beginPath(); gfx.moveTo(tx, ty); gfx.lineTo(px, py); gfx.strokePath();

                  const sz = op.size * (0.6 + 0.4 * remain);
                  gfx.fillStyle(op.color, 0.95 * pAlpha);
                  gfx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz);
                  gfx.fillStyle(0xffffff, 0.8 * pAlpha);
                  gfx.fillRect(px - sz * 0.22, py - sz * 0.22, sz * 0.44, sz * 0.44);
                }
              },
              onComplete: () => {
                carveUpToStep(rangeTiles);
                gfx?.destroy?.();
              }
            });
          }
        });
      }
    });

    return true;
  }

  /**
   * Seismik-Puls (20s Cooldown): Sendet eine runde Schallwelle vom Bohrer aus und lässt
   * wertvolle Erze, Kapseln und Geoden-Hohlräume bis +3 Kacheln über den Sensor-Radius hinaus für ~8s aufblinken.
   */
  triggerSeismicPing(): boolean {
    const sc = this.scene;
    if (!sc.player || !sc.gridSystem || sc.isPaused || sc.isCutsceneActive || sc.isRescueCutsceneActive) return false;
    const p = sc.player;
    if (p.alienDrillerActive) {
      return this.triggerSingularityCannon();
    }
    if (p.gy < 0) return false;

    const now = Date.now();
    const cooldownMs = 20000;
    if (sc._seismicCooldownUntil && now < sc._seismicCooldownUntil) {
      return false;
    }
    sc._seismicCooldownUntil = now + cooldownMs;

    soundFx.playSeismicPing?.();
    haptics.tap();
    if (p.stats) {
      p.stats.sonarPings = (p.stats.sonarPings || 0) + 1;
    }

    const cx = p.sprite ? p.sprite.x : p.x;
    const cy = p.sprite ? p.sprite.y : p.y;
    const baseSensor = p.sensorRadius || 1.8;
    const scanTiles = baseSensor + 3.2;
    const maxRadiusPx = scanTiles * TILE_SIZE;

    // 1. Sich ausbreitende Seismik-Schallwelle (über Fog-of-War auf Depth 30)
    const waveDuration = 680;
    const wave = sc.add.circle(cx, cy, 12, 0x38bdf8, 0.06)
      .setStrokeStyle(2.2, 0x38bdf8, 0.85)
      .setDepth(30);
    sc.tweens.add({
      targets: wave,
      scale: maxRadiusPx / 12,
      alpha: 0,
      duration: waveDuration,
      ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy()
    });

    // 2. Kacheln im erweiterten Ring scannen & Sonar-Pings für ~8s anzeigen
    const pGx = Math.round((cx - TILE_SIZE / 2) / TILE_SIZE);
    const pGy = Math.round((cy - TILE_SIZE / 2) / TILE_SIZE);
    const spawned = collectSeismicScanCandidates({
      pGx,
      pGy,
      baseSensor,
      waveDuration,
      getTile: (gx, gy) => sc.gridSystem.getTile(gx, gy),
      getShaftTexture: sc.gridSystem.getShaftTexture
        ? (gy: number) => sc.gridSystem.getShaftTexture(gy)
        : undefined,
      textureExists: (key: string) => sc.textures.exists(key)
    });

    spawned.forEach(({ tile, tgy, tx, ty, bgTexKey, oreTexKey, flipX, delay, isShaftPing }) => {
      sc.time.delayedCall(delay, () => {
        if (!sc.scene?.isActive?.() || !tile || tile.explored) return;
        if (!isShaftPing && tile.type === TILE_TYPES.EMPTY) return;

        const baseTargets: Phaser.GameObjects.Image[] = [];
        let bg: Phaser.GameObjects.Image | null = null;
        let oreImg: Phaser.GameObjects.Image | null = null;

        // Exakt die echte Gesteins- & Erz-Kachel über dem Fog-of-War aufblenden (inkl. Worklight-Glocke!)
        if (bgTexKey && sc.textures.exists(bgTexKey)) {
          bg = sc.add.image(tx, ty, bgTexKey)
            .setDepth(30)
            .setAlpha(0);
          baseTargets.push(bg);
        }
        if (oreTexKey && sc.textures.exists(oreTexKey)) {
          oreImg = sc.add.image(tx, ty, oreTexKey)
            .setDepth(31)
            .setFlipX(flipX)
            .setAlpha(0);
          baseTargets.push(oreImg);
        }

        if (baseTargets.length === 0) return;

        // Exakter Nachbau der additiven Arbeitslicht-Glocke (worklight_dome auf Depth 5.5),
        // da Sonar-Kacheln über dem Fog-of-War (Depth 6) liegen und sonst ohne Glockenlicht dunkler/kühler wirken
        const lightOverlay = sc.add.rectangle(tx, ty, TILE_SIZE, TILE_SIZE, 0xfff8e2, 1)
          .setDepth(31.5)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0);

        const rawDepthTint = (tile.type === TILE_TYPES.LAVA) ? 0xffffff : getDepthTint(tgy);
        const rawOreTint = getOreDepthTint(tgy);

        let cleanedUp = false;
        let activeTween: Phaser.Tweens.Tween | null = null;
        const cleanup = () => {
          if (cleanedUp) return;
          cleanedUp = true;
          if (activeTween) {
            try { activeTween.stop(); } catch (_) {}
            activeTween = null;
          }
          baseTargets.forEach(obj => { if (obj && obj.scene) obj.destroy(); });
          if (lightOverlay && lightOverlay.scene) lightOverlay.destroy();
        };

        const syncSonarAppearance = (sonarAlpha: number) => {
          if (cleanedUp) return;
          // Falls Kachel inzwischen normal aufgedeckt oder abgebaut wurde: Overlay sofort entfernen
          if (!sc.scene?.isActive?.() || tile.explored || (!isShaftPing && tile.type === TILE_TYPES.EMPTY)) {
            cleanup();
            return;
          }

          const liveX = p.sprite ? p.sprite.x : p.x;
          const liveY = p.sprite ? p.sprite.y : p.y;
          const tileLight = sc.gridSystem.getTileIllumination
            ? sc.gridSystem.getTileIllumination(tx, ty, liveX, liveY, p)
            : 0;
          const finalTileTint = (tile.type === TILE_TYPES.LAVA)
            ? 0xffffff
            : (sc.gridSystem.calculateLitTint ? sc.gridSystem.calculateLitTint(rawDepthTint, tileLight) : rawDepthTint);
          const finalOreTint = sc.gridSystem.calculateLitTint
            ? sc.gridSystem.calculateLitTint(rawOreTint, tileLight)
            : rawOreTint;

          if (bg) {
            bg.setTint(finalTileTint);
            bg.setAlpha(sonarAlpha);
          }
          if (oreImg) {
            oreImg.setTint(finalOreTint);
            oreImg.setAlpha(sonarAlpha);
          }

          const workLightOn = p.workLightSprite && p.workLightSprite.visible;
          let domeAlpha = 0;
          if (workLightOn) {
            const intensity = Math.max(0.1, Math.min(1.0, p.lightIntensity ?? 0.85));
            const domeScale = p.workLightSprite.scaleX || (0.95 + 0.38 * intensity);
            const domeRadius = 220 * domeScale;
            const d = Math.hypot(tx - liveX, ty - liveY);
            if (d < domeRadius) {
              const norm = d / domeRadius;
              const bell = Math.pow(Math.cos(norm * Math.PI * 0.5), 1.25);
              const core = Math.pow(Math.cos(norm * Math.PI * 0.5), 2.8);
              const profile = 0.65 * bell + 0.35 * core;
              domeAlpha = 0.28 * profile * Math.min(1.0, intensity);

              const baseR = 255;
              const baseG = Math.round(248 + 7 * profile);
              const baseB = Math.round(226 + 29 * profile);
              const lt = p.workLightSprite.isTinted ? (p.workLightSprite.tintTopLeft & 0xffffff) : 0xffffff;
              const r = Math.round((baseR * ((lt >> 16) & 0xff)) / 255);
              const g = Math.round((baseG * ((lt >> 8) & 0xff)) / 255);
              const b = Math.round((baseB * (lt & 0xff)) / 255);
              lightOverlay.setFillStyle((r << 16) | (g << 8) | b, 1);
            }
          }
          lightOverlay.setAlpha(domeAlpha * sonarAlpha);
        };

        const animState = { a: 0, hold: 0 };
        syncSonarAppearance(0);

        activeTween = sc.tweens.add({
          targets: animState,
          a: 1,
          duration: 100,
          ease: 'Cubic.easeOut',
          onUpdate: () => syncSonarAppearance(animState.a),
          onComplete: () => {
            if (cleanedUp) return;
            activeTween = sc.tweens.add({
              targets: animState,
              hold: 1,
              duration: 6500,
              onUpdate: () => syncSonarAppearance(1),
              onComplete: () => {
                if (cleanedUp) return;
                activeTween = sc.tweens.add({
                  targets: animState,
                  a: 0,
                  duration: 1200,
                  ease: 'Sine.easeIn',
                  onUpdate: () => syncSonarAppearance(animState.a),
                  onComplete: cleanup
                });
              }
            });
          }
        });
      });
    });

    // 3. Ab voll ausgebautem Radar (Erde Stufe 10, Mars Stufe 15): Langstrecken-Ortung mit Richtungspfeil
    if (isLongRangeSonarUnlocked(p.sensorTier || 1, sc.currentPlanet || 'earth')) {
      const bestTarget = findBestSeismicTarget({
        pGx,
        pGy,
        baseSensor,
        getTile: (gx, gy) => sc.gridSystem.getTile(gx, gy)
      });
      if (bestTarget) {
        this.setSeismicTargetIndicator(bestTarget);
      }
    }

    sc.hud?.update?.(true);
    return true;
  }

  useDynamite(): boolean {
    const sc = this.scene;
    if (!sc.player) return false;
    if (!sc.player.gadgets) sc.player.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    const tntCounts = getDynamiteTierCounts(sc.player.gadgets, sc.player.researchedTnt || 1);
    const totalDynamite = tntCounts[1] + tntCounts[2] + tntCounts[3] + tntCounts[4] + tntCounts[5];
    if (totalDynamite <= 0) {
      sc.hud?.showToast('Kein Dynamit im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }

    const currentY = sc.player.sprite ? sc.player.sprite.y : (sc.player.gy * TILE_SIZE + TILE_SIZE / 2);
    if (currentY <= -8 || sc.player.gy < 0) {
      sc.hud?.showToast('Dynamit kann nur unter Tage platziert werden!', 'warning');
      soundFx.playError();
      return false;
    }

    // Exakte ganzzahlige Gitterkoordinaten (verhindert Fehltreffer bei Float-Werten im Flug)
    const pX = sc.player.sprite ? sc.player.sprite.x : sc.player.x;
    const pY = sc.player.sprite ? sc.player.sprite.y : sc.player.y;
    const gx = Math.round((pX - TILE_SIZE / 2) / TILE_SIZE);
    const gy = Math.max(1, Math.round((pY - TILE_SIZE / 2) / TILE_SIZE));

    if (!sc.placedTnt) sc.placedTnt = [];

    // Prüfen, ob an dieser Position bereits eine Ladung scharf liegt
    const alreadyPlaced = sc.placedTnt.some(b => b.gx === gx && b.gy === gy);
    if (alreadyPlaced) {
      sc.hud?.showToast('An dieser Stelle liegt bereits eine Sprengladung!', 'info');
      soundFx.playError();
      return false;
    }

    const usedTier = consumeHighestTierDynamite(sc.player.gadgets, sc.player.researchedTnt || 1);
    if (usedTier === null) {
      sc.hud?.showToast('Kein Dynamit im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }

    const bombX = gx * TILE_SIZE + TILE_SIZE / 2;
    const bombY = gy * TILE_SIZE + TILE_SIZE / 2;

    // Kompaktes Dynamit-Bündel sauber auf dem Stollenboden platzieren
    const bombSprite = sc.add.image(bombX, bombY + 3, 'item_dynamite')
      .setDepth(15)
      .setScale(0.68);

    // Kleine Scharfschaltungs-LED am Fernzünder (blinkt statt das Dynamit aufzublähen)
    const ledIndicator = sc.add.circle(bombX, bombY - 1.5, 1.8, 0xef4444, 0.95)
      .setDepth(16);

    const tween = sc.tweens.add({
      targets: ledIndicator,
      scaleX: 1.35,
      scaleY: 1.35,
      alpha: 0.25,
      yoyo: true,
      repeat: -1,
      duration: 420,
      ease: 'Sine.easeInOut'
    });

    const blastSize = getTntBlastSizeForTier(usedTier);

    const tntEntry: PlacedTntEntry = {
      gx,
      gy,
      bombX,
      bombY,
      sprite: bombSprite,
      led: ledIndicator,
      tween,
      blastSize,
      tier: usedTier
    };

    sc.placedTnt.push(tntEntry);

    soundFx.playClick();
    sc.hud?.showToast(`💣 TNT Mk.${TNT_ROMAN[usedTier]} (${blastSize}×${blastSize}) platziert (${sc.placedTnt.length}x scharf - Zünden per Aktions-Button)`, 'info');
    sc.events.emit('player_updated');
    sc.hud?.update();
    return true;
  }

  detonateAllTnt(): boolean {
    const sc = this.scene;
    if (!sc.placedTnt || sc.placedTnt.length === 0) {
      sc.hud?.showToast('Keine scharfen TNT-Ladungen platziert!', 'info');
      soundFx.playError();
      return false;
    }

    const bombsToExplode = [...sc.placedTnt];
    sc.placedTnt = [];

    // Sofort HUD aktualisieren
    sc.events.emit('player_updated');
    sc.hud?.update();

    // Detonations-Kaskade (schnelle Kaskade von 75ms zwischen Ladungen für kinoreife Action)
    bombsToExplode.forEach((bomb, index) => {
      sc.time.delayedCall(index * 75, () => {
        try {
          if (bomb.tween) bomb.tween.stop();
          if (bomb.led) bomb.led.destroy();
          if (bomb.sprite) bomb.sprite.destroy();
          this.explodeDynamite(bomb.gx, bomb.gy, bomb.blastSize, bomb.tier);
        } catch (err) {
          console.error('Fehler bei Detonation:', err);
        }
      });
    });

    return true;
  }

  explodeDynamite(centerGx: number, centerGy: number, blastSize = 3, tntTier?: number): void {
    const sc = this.scene;
    try {
      centerGx = Math.round(centerGx);
      centerGy = Math.round(centerGy);
      const bombX = centerGx * TILE_SIZE + TILE_SIZE / 2;
      const bombY = centerGy * TILE_SIZE + TILE_SIZE / 2;

      // Immer ungerade Kachel-Dimension sicherstellen (3x3, 5x5, 7x7, ...)
      const { size, radius } = normalizeBlastSize(blastSize);

      // Sound & Erschütterung (skaliert dynamisch mit Sprengkraft)
      soundFx.playExplosion();
      haptics.explosion();
      if (sc.player?.stats) {
        sc.player.stats.tntDetonated = (sc.player.stats.tntDetonated || 0) + 1;
      }
      const shakeIntensity = 0.024 + (size - 3) * 0.003;
      sc.cameras.main.shake(380 + (size - 3) * 30, Math.min(0.05, shakeIntensity));

      // Explosions-Flash (visuell skaliert mit Feldgröße)
      const flashRadius = size * 18;
      const blast = sc.add.circle(bombX, bombY, flashRadius, 0xfef08a, 0.95).setDepth(20);
      sc.tweens.add({
        targets: blast,
        scale: 1.6,
        alpha: 0,
        duration: 320,
        onComplete: () => blast.destroy()
      });

      // Sekundär-Flammenwelle
      const blastFire = sc.add.circle(bombX, bombY, flashRadius * 0.7, 0xf97316, 0.85).setDepth(21);
      sc.tweens.add({
        targets: blastFire,
        scale: 1.8,
        alpha: 0,
        duration: 260,
        onComplete: () => blastFire.destroy()
      });

      let oresCollected = 0;
      let oresLost = 0;

      const blastDmg = calculateTntBlastDamage(tntTier ?? sc.player?.researchedTnt);

      // Kacheln im symmetrischen Radius um die Bombe (3x3 bis 11x11) sprengen
      const blastCoords = collectTntBlastCoords(centerGx, centerGy, size);
      for (const { gx: tgx, gy: tgy } of blastCoords) {
        const tile = sc.gridSystem.getTile(tgx, tgy);
        if (tile && tile.type !== 'empty' && !tile.indestructible) {
          const oreKey = tile.ore || null;
          const res = sc.gridSystem.damageTile(tgx, tgy, blastDmg);
          if (res && res.destroyed) {
            if (sc.player.stats) {
              sc.player.stats.totalTilesMined = (sc.player.stats.totalTilesMined || 0) + 1;
            }
            if (oreKey) {
              if (!sc.player.isCargoFull) {
                if (sc.player.discoverOre) {
                  sc.player.discoverOre(oreKey);
                }
                if (sc.player.stats) {
                  if (!sc.player.stats.totalOresMined) sc.player.stats.totalOresMined = {};
                  sc.player.stats.totalOresMined[oreKey] = (sc.player.stats.totalOresMined[oreKey] || 0) + 1;
                }
                sc.player.collectOre(oreKey);
                oresCollected++;
              } else {
                oresLost++;
              }
            }
          }
        }
      }

      if (oresLost > 0) {
        sc.hud?.showToast(`Laderaum voll – ${oresLost}× Erz durch Sprengung verloren`, 'warning');
      }

      // Sofortige visuelle Aktualisierung der Kacheln und des Nebels
      sc.gridSystem.fogDirty = true;
      sc.gridSystem.lastCamX = null;
      sc.gridSystem.updateViewport(sc.cameras.main, sc.player);

      // Spieler-Schaden wenn noch im Explosionsradius
      const curPx = sc.player.sprite ? sc.player.sprite.x : sc.player.x;
      const curPy = sc.player.sprite ? sc.player.sprite.y : sc.player.y;
      const curGx = Math.round((curPx - TILE_SIZE / 2) / TILE_SIZE);
      const curGy = Math.round((curPy - TILE_SIZE / 2) / TILE_SIZE);

      if (Math.abs(curGx - centerGx) <= radius && Math.abs(curGy - centerGy) <= radius) {
        sc.player.takeDamage(20 + radius * 5);
      }
      sc.events.emit('player_updated');

      // Geröll über dem Krater prüfen
      for (let dx = -radius; dx <= radius; dx++) {
        sc.gridSystem.checkBoulderFall(centerGx + dx, centerGy - radius - 1);
      }
    } catch (err) {
      console.error('Dynamite explosion error:', err);
    }
  }

  /**
   * Realistische Rettungsfahrzeug-Sequenz:
   * 1. Berechnet mittels Breitensuche (BFS) den exakten, befahrbaren Tunnel-Pfad vom Schacht
   *    (Oberfläche / Stollen) bis zum havarierten Driller durch alle freigelegten Kacheln.
   * 2. Das Rettungsfahrzeug fährt/fliegt diesen gegrabenen Tunneln entlang (mit Ketten- oder Jetpack-Sound,
   *    automatischer Blickrichtungs- und Track-Animation).
   * 3. Dockt mit Schleppkabel am Driller an.
   * 4. Zieht den Driller auf demselben Tunnelpfad wieder zurück nach oben an die Oberfläche.
   * 5. Übergibt den Driller sanft an das Hangar-Dock und fährt mit Ketten nach links weg.
   */
  playRescueCutscene(message = 'Bergung erfolgreich'): void {
    const sc = this.scene;
    if (sc.isRescueCutsceneActive) return;
    sc.isRescueCutsceneActive = true;

    const p = sc.player;
    if (!p || !p.sprite) {
      p?.teleportToSurface(message);
      sc.isRescueCutsceneActive = false;
      return;
    }

    let crawlerTimer: Phaser.Time.TimerEvent | null = null;
    let thrusterParticles: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
    let rescueSprite: Phaser.GameObjects.Sprite | null = null;
    let activeMoveStep: ((time: number, delta: number) => void) | null = null;
    let safetyWatchdog: Phaser.Time.TimerEvent | null = null;
    let beaconGlow: Phaser.GameObjects.Image | null = null;
    let beaconCore: Phaser.GameObjects.Image | null = null;
    let beaconUpdate: (() => void) | null = null;

    const cleanupBeacon = () => {
      if (beaconUpdate) {
        sc.events.off('postupdate', beaconUpdate);
        beaconUpdate = null;
      }
      if (beaconGlow) {
        try { beaconGlow.destroy(); } catch (_) {}
        beaconGlow = null;
      }
      if (beaconCore) {
        try { beaconCore.destroy(); } catch (_) {}
        beaconCore = null;
      }
    };

    const stopActivePathMovement = () => {
      if (activeMoveStep) {
        sc.events.off('update', activeMoveStep);
        activeMoveStep = null;
      }
    };

    try {
      // 1. Spieler-Bewegung und Steuerung sofort sperren & bisherige Sounds anhalten
      p.state = 'IDLE';
      sc.tweens.killTweensOf(p.sprite);
      soundFx.stopAllLoops?.();
      soundFx.stopJetpack?.();
      soundFx.stopDrilling?.();
      soundFx.stopDrive?.();
      if (p.leftThrustParticles) p.leftThrustParticles.stop();
      if (p.rightThrustParticles) p.rightThrustParticles.stop();
      if (p.leftHoverParticles) p.leftHoverParticles.stop();
      if (p.rightHoverParticles) p.rightHoverParticles.stop();
      if (p.drillParticles) p.drillParticles.stop();

      // Exakte Kachelkoordinaten des Spielers
      const playerGx = Math.floor(p.sprite.x / TILE_SIZE);
      const playerGy = Math.floor(p.sprite.y / TILE_SIZE);
      const isUnderground = (playerGy > 0) || (playerGy === 0 && p.sprite.y > -8);

      const shaftGx = 20;
      const startSurfaceGx = Math.max(shaftGx + 5, Math.min(32, playerGx + 6));
      const surfaceGy = -1;
      const surfaceY = -16;
      const startX = startSurfaceGx * TILE_SIZE + TILE_SIZE / 2;
      const startY = surfaceY;

      // Sicherheits-Watchdog: Skaliert mit der Tiefe (45s bis 120s), falls etwas unerwartetes passiert
      const watchdogTime = Math.max(45000, Math.min(120000, playerGy * 60));
      safetyWatchdog = sc.time.delayedCall(watchdogTime, () => {
        if (sc.isRescueCutsceneActive) {
          console.warn('[RescueCutscene] Watchdog ausgelöst - Fallback Bergung');
          stopActivePathMovement();
          try {
            cleanupBeacon();
            if (crawlerTimer) crawlerTimer.remove();
            if (thrusterParticles) thrusterParticles.destroy();
            if (rescueSprite) rescueSprite.destroy();
          } catch (_) {}
          sc.tweens.killTweensOf(p.sprite);
          sc.isRescueCutsceneActive = false;
          p.teleportToSurface(message);
        }
      });

      // Tunnelpfad von der Schachtmündung (gx: 20, gy: -1) bis zum havarierten Driller
      const tunnelPath = findRescueTunnelPath(
        shaftGx,
        surfaceGy,
        playerGx,
        playerGy,
        isUnderground,
        sc.gridSystem ? (gx: number, gy: number) => sc.gridSystem.isSolid(gx, gy) : null
      );

      // Gesamter Anfahrtspfad
      const descentPath: RescueWaypoint[] = [];
      if (isUnderground) {
        descentPath.push({
          gx: startSurfaceGx,
          gy: surfaceGy,
          x: startX,
          y: surfaceY
        });
        descentPath.push({
          gx: shaftGx,
          gy: surfaceGy,
          x: shaftGx * TILE_SIZE + TILE_SIZE / 2,
          y: surfaceY
        });
        for (const wp of tunnelPath) {
          if (wp.gx === shaftGx && wp.gy === surfaceGy) continue;
          descentPath.push(wp);
        }
      } else {
        descentPath.push({
          gx: startSurfaceGx,
          gy: surfaceGy,
          x: startX,
          y: surfaceY
        });
        if (p.sprite.y < surfaceY - 10) {
          descentPath.push({
            gx: playerGx,
            gy: surfaceGy,
            x: p.sprite.x,
            y: surfaceY
          });
          descentPath.push({
            gx: playerGx,
            gy: playerGy,
            x: p.sprite.x,
            y: p.sprite.y
          });
        } else {
          descentPath.push({
            gx: playerGx,
            gy: surfaceGy,
            x: p.sprite.x,
            y: surfaceY
          });
        }
      }

      // Auf dem Mars rückt der autonome ARES-Bergungsroboter aus statt der Erd-Grubenwehr
      const isMarsRescue = (sc.currentPlanet || sc.baseSystem?.currentPlanet) === 'mars';
      const rescueSpritePrefix = isMarsRescue ? 'mars_rescue_bot' : 'rescue_crawler';

      // Rettungsfahrzeug / Mars-Roboter Sprite erzeugen
      rescueSprite = sc.add.sprite(startX, startY, `${rescueSpritePrefix}_left`)
        .setDepth(14)
        .setOrigin(0.5, 0.5);

      // Weiches, auf- und abschwellendes Signal-Licht (Erde: Blaulicht, Mars: Orange-Cyan Telemetrie-Bake)
      beaconGlow = sc.add.image(startX, startY - 11.5, 'worklight_dome')
        .setDepth(15)
        .setOrigin(0.5, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(isMarsRescue ? 0xf97316 : 0x2563eb)
        .setScale(0.24)
        .setAlpha(0.15);

      beaconCore = sc.add.image(startX, startY - 11.5, 'worklight_dome')
        .setDepth(15.1)
        .setOrigin(0.5, 0.5)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(isMarsRescue ? 0x38bdf8 : 0x60a5fa)
        .setScale(0.08)
        .setAlpha(0.25);

      const beaconStart = sc.time.now;
      beaconUpdate = () => {
        if (!beaconGlow || !rescueSprite || !rescueSprite.active) {
          cleanupBeacon();
          return;
        }
        const elapsed = (sc.time.now - beaconStart) / 1000;
        const bx = rescueSprite.x;
        const by = rescueSprite.y - (isMarsRescue ? 7 : 11.5);

        // Weiches, kontinuierliches Auf- und Abschwellen (Sinus-Puls ~1,3 Hz)
        const pulse = 0.5 - 0.5 * Math.cos(elapsed * 8.2);
        const smooth = Math.pow(pulse, 1.35);

        beaconGlow.setPosition(bx, by);
        beaconGlow.setScale(0.19 + smooth * 0.13);
        beaconGlow.setAlpha(0.14 + smooth * 0.62);

        if (beaconCore) {
          beaconCore.setPosition(bx, by);
          beaconCore.setScale(0.055 + smooth * 0.045);
          beaconCore.setAlpha(0.22 + smooth * 0.68);
        }
      };
      sc.events.on('postupdate', beaconUpdate);

      // Blaue Flugdüsen-Partikel für das Rettungsfahrzeug
      thrusterParticles = sc.add.particles(0, 0, 'particle_thrust', {
        speedY: { min: 80, max: 150 },
        speedX: { min: -10, max: 10 },
        scale: { start: 1.15, end: 0.1 },
        alpha: { start: 0.95, end: 0 },
        lifespan: 190,
        frequency: 20,
        emitting: false
      }).setDepth(13);

      const updateThrusterPos = () => {
        if (!rescueSprite || !rescueSprite.active || !thrusterParticles) return;
        thrusterParticles.setPosition(rescueSprite.x, rescueSprite.y + 13);
      };

      // Kamera direkt und ruckelfrei auf das startende Bergungsfahrzeug ausrichten
      const cam = sc.cameras.main;
      cam.stopFollow();
      cam.centerOn(startX, startY);
      if (sc.gridSystem) {
        sc.gridSystem.updateViewport(cam, p);
      }
      cam.startFollow(rescueSprite, false, 1, 1);

      // Ketten-Lauf-Animation (nur wenn tatsächlich horizontal gefahren wird, nicht beim Fliegen/Stillstand)
      let crawlerFacing = 'left';
      let trackStep = 0;
      let isDrivingHorizontally = false;
      crawlerTimer = sc.time.addEvent({
        delay: 80,
        loop: true,
        callback: () => {
          if (!rescueSprite || !rescueSprite.active || !isDrivingHorizontally) return;
          trackStep = (trackStep + 1) % 4;
          rescueSprite.setTexture(`${rescueSpritePrefix}_${crawlerFacing}_track_${trackStep}`);
        }
      });

      // Sound-Management während der Bewegung
      let currentSoundState: string | null = null;
      const setSoundMode = (mode: string | null) => {
        if (mode !== 'drive') {
          isDrivingHorizontally = false;
        }
        if (currentSoundState === mode) return;
        currentSoundState = mode;
        if (mode === 'fly') {
          soundFx.stopDrive?.();
          soundFx.startJetpack?.();
          thrusterParticles?.start();
        } else if (mode === 'drive') {
          soundFx.stopJetpack?.();
          soundFx.startDrive?.();
          thrusterParticles?.stop();
        } else {
          soundFx.stopJetpack?.();
          soundFx.stopDrive?.();
          thrusterParticles?.stop();
        }
      };

      // Helfer für butterweiche, kontinuierliche Pfad-Bewegung pro Frame mit 3s-Beschleunigung & Bremsung
      const followPathSmoothly = (
        spriteToMove: Phaser.GameObjects.Sprite,
        rawWaypoints: RescueWaypoint[],
        onDirectionChange: ((dx: number, dy: number) => void) | null,
        onStep: ((x: number, y: number) => void) | null,
        onFinished: (() => void) | null
      ) => {
        const waypoints = simplifyRescuePath(rawWaypoints);
        let wpIndex = 0;

        const updateDirectionForSegment = (fromX: number, fromY: number, toX: number, toY: number) => {
          const dx = toX - fromX;
          const dy = toY - fromY;
          if (onDirectionChange) {
            onDirectionChange(dx, dy);
          }
        };

        if (waypoints.length > 0) {
          updateDirectionForSegment(spriteToMove.x, spriteToMove.y, waypoints[0].x, waypoints[0].y);
        }

        // Geschwindigkeits- und Beschleunigungsparameter (analog zur 3s-Logik des Bohrers):
        const SURFACE_SPEED = 250;          // Ruhige, kontrollierte Fahrt an der Erdoberfläche
        const UNDERGROUND_BASE_SPEED = 280; // Basis-Geschwindigkeit unter Tage
        let continuousUndergroundTime = 0;
        let undergroundBoostMult = 1.0;
        let peakBoostMult = 1.0;

        const moveStep = (_time: number, delta: number) => {
          if (!spriteToMove || !spriteToMove.active) {
            stopActivePathMovement();
            return;
          }

          const dtSec = Math.min(0.05, delta / 1000);
          const isAtSurface = (spriteToMove.y <= 0);

          // 1. Geschwindigkeitsberechnung mit 3-Sekunden-Boost-Stufen
          let currentSpeed = SURFACE_SPEED;

          if (isAtSurface) {
            // An der Erdoberfläche: kein Überschall, ruhige Fahrt mit Ketten
            continuousUndergroundTime = 0;
            undergroundBoostMult = 1.0;
            currentSpeed = SURFACE_SPEED;
          } else {
            // Unter Tage: alle 3 Sekunden kontinuierlicher Fahrt erhöht sich die Stufe (1.0 -> 1.9 -> 3.61 -> 6.86 -> max 8.0)
            continuousUndergroundTime += dtSec;
            const boostStage = Math.floor(continuousUndergroundTime / 3.0);
            const targetBoost = Math.min(8.0, Math.pow(1.9, boostStage));
            undergroundBoostMult += (targetBoost - undergroundBoostMult) * Math.min(1, dtSec * 2.5);
            peakBoostMult = Math.max(peakBoostMult, undergroundBoostMult);
            currentSpeed = UNDERGROUND_BASE_SPEED * undergroundBoostMult;
          }

          // 2. Vorausschau & Bremsen:
          // A) Verbleibende Gesamtdistanz zum Ziel auf dem aktuellen Pfad berechnen
          let remainingDistToGoal = 0;
          if (wpIndex < waypoints.length) {
            remainingDistToGoal += Phaser.Math.Distance.Between(
              spriteToMove.x, spriteToMove.y,
              waypoints[wpIndex].x, waypoints[wpIndex].y
            );
            for (let i = wpIndex; i < waypoints.length - 1; i++) {
              remainingDistToGoal += Phaser.Math.Distance.Between(
                waypoints[i].x, waypoints[i].y,
                waypoints[i + 1].x, waypoints[i + 1].y
              );
            }
          }

          // B) Ziel-Bremsung bei Annäherung an das Etappenziel (z. B. Havarist oder Hangar)
          const boostRatio = Math.max(0, Math.min(1.0, (peakBoostMult - 1.0) / 7.0));
          const brakeDist = (6 + boostRatio * 12) * TILE_SIZE; // 192px bis 576px Bremsweg je nach erreichter Spitze
          if (remainingDistToGoal < brakeDist) {
            const progress = Math.max(0, remainingDistToGoal / brakeDist);
            const minRatio = isAtSurface ? 0.45 : Math.max(0.2, 0.65 - boostRatio * 0.35);
            const brakeFactor = minRatio + (1.0 - minRatio) * Math.pow(progress, 0.75);
            currentSpeed = Math.max(120, currentSpeed * brakeFactor);
          }

          // C) Oberflächen-Bremse beim Aufstieg:
          // Sobald das Bergungsfahrzeug aus dem Schacht nach oben kommt, bremst es vor der Oberfläche sanft auf Oberflächen-Speed ab
          const isHeadingToSurface = waypoints.slice(wpIndex).some(wp => wp.y <= 0);
          if (!isAtSurface && isHeadingToSurface && spriteToMove.y < 380) {
            const distToSurface = Math.max(0, spriteToMove.y - surfaceY);
            const surfBrakeDist = 380;
            const surfProgress = Math.max(0, Math.min(1, distToSurface / surfBrakeDist));
            const blendedSpeed = SURFACE_SPEED + (currentSpeed - SURFACE_SPEED) * Math.pow(surfProgress, 0.75);
            currentSpeed = Math.min(currentSpeed, blendedSpeed);
          }

          // 3. Bewegung entlang der Wegpunkte abtragen
          let remainingMove = currentSpeed * dtSec;

          while (remainingMove > 0 && wpIndex < waypoints.length) {
            const target = waypoints[wpIndex];
            const curX = spriteToMove.x;
            const curY = spriteToMove.y;
            const dist = Phaser.Math.Distance.Between(curX, curY, target.x, target.y);

            if (dist <= remainingMove) {
              spriteToMove.setPosition(target.x, target.y);
              remainingMove -= dist;
              wpIndex++;
              if (wpIndex < waypoints.length) {
                updateDirectionForSegment(target.x, target.y, waypoints[wpIndex].x, waypoints[wpIndex].y);
              }
            } else {
              const ratio = dist > 0 ? (remainingMove / dist) : 1;
              spriteToMove.setPosition(curX + (target.x - curX) * ratio, curY + (target.y - curY) * ratio);
              remainingMove = 0;
            }
          }

          updateThrusterPos();
          if (onStep) {
            onStep(spriteToMove.x, spriteToMove.y);
          }

          if (wpIndex >= waypoints.length) {
            stopActivePathMovement();
            if (onFinished) onFinished();
          }
        };

        stopActivePathMovement();
        activeMoveStep = moveStep;
        sc.events.on('update', moveStep);
      };

      const handleDirectionChange = (dx: number, dy: number) => {
        if (Math.abs(dx) > Math.abs(dy)) {
          crawlerFacing = dx > 0 ? 'right' : 'left';
          isDrivingHorizontally = true;
          setSoundMode('drive');
        } else if (dy > 0) {
          isDrivingHorizontally = false;
          setSoundMode('drive');
        } else {
          isDrivingHorizontally = false;
          setSoundMode('fly');
        }
        if (rescueSprite && rescueSprite.active) {
          rescueSprite.setTexture(`${rescueSpritePrefix}_${crawlerFacing}_track_${trackStep}`);
        }
      };

      // Grubenwehr-TNT: sprengt bei Verschüttung jeden blockierenden Stein auf dem Weg sofort frei
      let lastRescueBlastMs = 0;
      const blastTileIfBlocked = (gx: number, gy: number) => {
        if (gy < 1 || !sc.gridSystem || !sc.gridSystem.isSolid(gx, gy)) return;
        const cleared = (sc.gridSystem as any).forceClearTileForRescue?.(gx, gy);
        if (!cleared) return;

        const wx = gx * TILE_SIZE + TILE_SIZE / 2;
        const wy = gy * TILE_SIZE + TILE_SIZE / 2;
        const nowMs = Date.now();
        if (nowMs - lastRescueBlastMs >= 160) {
          lastRescueBlastMs = nowMs;
          soundFx.playExplosion?.();
          haptics.explosion();
          sc.cameras.main.shake(110, 0.006);
        }

        const blastRing = sc.add.circle(wx, wy, 10, 0xf97316, 0.85).setDepth(16);
        const blastCore = sc.add.circle(wx, wy, 6, 0xfef08a, 0.95).setDepth(17);
        sc.tweens.add({
          targets: blastRing,
          scale: 2.3,
          alpha: 0,
          duration: 240,
          ease: 'Cubic.easeOut',
          onComplete: () => blastRing.destroy()
        });
        sc.tweens.add({
          targets: blastCore,
          scale: 1.6,
          alpha: 0,
          duration: 160,
          ease: 'Quad.easeOut',
          onComplete: () => blastCore.destroy()
        });
      };

      // Phase 1: Anfahrt zum Havaristen mit 3s-Beschleunigung, butterweicher Bremsung & Grubenwehr-TNT
      crawlerFacing = 'left';
      setSoundMode('drive');

      let lastDirX = 0;
      let lastDirY = 0;
      followPathSmoothly(
        rescueSprite,
        descentPath,
        (dx, dy) => {
          lastDirX = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0;
          lastDirY = Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0;
          handleDirectionChange(dx, dy);
        },
        (rx, ry) => {
          if (ry < 0) return;
          const cgx = Math.floor(rx / TILE_SIZE);
          const cgy = Math.floor(ry / TILE_SIZE);
          blastTileIfBlocked(cgx, cgy);
          if (lastDirX !== 0 || lastDirY !== 0) {
            blastTileIfBlocked(cgx + lastDirX, cgy + lastDirY);
          }
        },
        () => {
          // Phase 2: Ankunft & Abschleppseil ankoppeln (Bohrer bleibt voll sichtbar!)
          setSoundMode(null);
          soundFx.playClick?.();

          if (rescueSprite && rescueSprite.x < p.sprite.x) {
            crawlerFacing = 'left';
          } else {
            crawlerFacing = 'right';
          }
          if (rescueSprite && rescueSprite.active) {
            rescueSprite.setTexture(`${rescueSpritePrefix}_${crawlerFacing}_track_${trackStep}`);
          }

          p.sprite.setDepth(13);
          p.sprite.setVisible(true);
          p.sprite.setAlpha(1);
          p.sprite.setScale(1);

          const towCable = sc.add.graphics().setDepth(13.5);
          const drawTowCable = () => {
            if (!towCable || !towCable.active || !rescueSprite?.active || !p?.sprite?.active) return;
            towCable.clear();
            towCable.lineStyle(2.2, isMarsRescue ? 0x38bdf8 : 0x94a3b8, 0.95);
            towCable.beginPath();
            towCable.moveTo(rescueSprite.x, rescueSprite.y + 4);
            towCable.lineTo(p.sprite.x, p.sprite.y + 2);
            towCable.strokePath();
            // Abschlepphaken / Magnet-Greifer
            towCable.fillStyle(0xFA9549, 1);
            towCable.fillCircle(p.sprite.x, p.sprite.y + 2, 2.6);
          };
          drawTowCable();

          // Schleppt den Bohrer realistisch im Abstand von ~34 px hinter dem Rettungsfahrzeug her
          const TOW_DIST = 34;
          const updateTowedDriller = (curX: number, curY: number) => {
            const dx = p.sprite.x - curX;
            const dy = p.sprite.y - curY;
            const dist = Math.hypot(dx, dy);
            if (dist > TOW_DIST) {
              const ratio = TOW_DIST / dist;
              p.sprite.setPosition(curX + dx * ratio, curY + dy * ratio);
            }
            // Spieler-Koordinaten live mitführen, damit die Meteranzeige im HUD während der Rettung exakt mitzählt
            p.x = p.sprite.x;
            p.y = p.sprite.y;
            p.gx = Math.floor(p.sprite.x / TILE_SIZE);
            p.gy = Math.max(-1, Math.floor(p.sprite.y / TILE_SIZE));
            p.syncAttachments?.();
            if (Math.abs(dx) > 4) {
              p.setVisualDirection?.(dx > 0 ? 'LEFT' : 'RIGHT');
            }
            drawTowCable();
          };

          sc.time.delayedCall(350, () => {
            soundFx.playPurchase?.();

            // Phase 3 & 4: Abschleppen zurück an die Oberfläche / zum Hangar
            const hangarGx = isMarsRescue ? 25 : 15;
            const hangarGy = -1;
            const hangarX = hangarGx * TILE_SIZE + TILE_SIZE / 2;
            const hangarY = hangarGy * TILE_SIZE + TILE_SIZE / 2;

            const arriveAtHangar = () => {
              setSoundMode(null);
              cam.stopFollow();
              if (towCable && towCable.active) {
                towCable.clear();
                towCable.destroy();
              }

              crawlerFacing = 'left';
              if (rescueSprite && rescueSprite.active) {
                rescueSprite.setTexture(`${rescueSpritePrefix}_left_track_0`);
              }

              cam.pan(hangarX, hangarY, 450, 'Sine.easeInOut');

              sc.time.delayedCall(150, () => {
                setSoundMode(null);
                soundFx.playClick?.();

                // Phase 5: Seil abkoppeln & Bohrer sanft am Hangar abstellen (kein automatisches Tanken!)
                sc.tweens.add({
                  targets: p.sprite,
                  x: hangarX,
                  y: hangarY,
                  duration: 380,
                  ease: 'Quad.easeOut',
                  onComplete: () => {
                    p.sprite.setDepth(10);
                    p.sprite.setVisible(true);
                    p.sprite.setAlpha(1);
                    p.sprite.setScale(1);
                    p.isGameOver = false;
                    p.gx = hangarGx;
                    p.gy = hangarGy;
                    p.x = hangarX;
                    p.y = hangarY;
                    p.sprite.setPosition(hangarX, hangarY);
                    p.setVisualDirection('RIGHT');
                    p.state = 'IDLE';

                    cam.stopFollow();
                    sc._camX = p.sprite.x;
                    sc._camY = p.sprite.y;
                    cam.centerOn(sc._camX, sc._camY);
                    if (sc.gridSystem) {
                      sc.gridSystem.updateViewport(cam, p);
                    }

                    if (sc.events) {
                      sc.events.emit('notify', message);
                    }

                    stopActivePathMovement();
                    if (safetyWatchdog) {
                      safetyWatchdog.remove();
                      safetyWatchdog = null;
                    }

                    sc.isRescueCutsceneActive = false;
                  }
                });

                // Rettungsfahrzeug fährt nach links aus dem Bildschirm
                sc.time.delayedCall(350, () => {
                  crawlerFacing = 'left';
                  setSoundMode('drive');

                  sc.tweens.add({
                    targets: rescueSprite,
                    x: -350,
                    duration: 3200,
                    ease: 'Quad.easeIn',
                    onComplete: () => {
                      setSoundMode(null);
                      cleanupBeacon();
                      if (crawlerTimer) crawlerTimer.remove();
                      if (thrusterParticles) thrusterParticles.destroy();
                      if (rescueSprite) rescueSprite.destroy();
                    }
                  });
                });
              });
            };

            if (!isUnderground && rescueSprite) {
              const directPath: RescueWaypoint[] = [
                { gx: playerGx, gy: surfaceGy, x: rescueSprite.x, y: surfaceY },
                { gx: hangarGx, gy: hangarGy, x: hangarX - 36, y: hangarY }
              ];
              followPathSmoothly(
                rescueSprite,
                directPath,
                handleDirectionChange,
                updateTowedDriller,
                () => arriveAtHangar()
              );
            } else if (rescueSprite) {
              const ascentRaw = [...tunnelPath].reverse();
              const surfaceWaypoint: RescueWaypoint = {
                gx: shaftGx,
                gy: surfaceGy,
                x: shaftGx * TILE_SIZE + TILE_SIZE / 2,
                y: surfaceY
              };
              const ascentPath: RescueWaypoint[] = [];
              for (const wp of ascentRaw) {
                ascentPath.push(wp);
              }
              if (!ascentPath.some(w => w.gx === shaftGx && w.gy === surfaceGy)) {
                ascentPath.push(surfaceWaypoint);
              }
              // Wegpunkt leicht links vom Hangar, damit der geschleppte Bohrer direkt im Hangar landet
              ascentPath.push({
                gx: hangarGx,
                gy: hangarGy,
                x: hangarX - 36,
                y: hangarY
              });

              followPathSmoothly(
                rescueSprite,
                ascentPath,
                handleDirectionChange,
                updateTowedDriller,
                () => arriveAtHangar()
              );
            }
          });
        }
      );
    } catch (err) {
      console.error('[RescueCutscene] Fehler bei Bergung:', err);
      stopActivePathMovement();
      try {
        cleanupBeacon();
        if (crawlerTimer) crawlerTimer.remove();
        if (thrusterParticles) thrusterParticles.destroy();
        if (rescueSprite) rescueSprite.destroy();
        if (safetyWatchdog) safetyWatchdog.remove();
      } catch (_) {}
      sc.tweens.killTweensOf(p.sprite);
      p.sprite.setVisible(true);
      p.sprite.setAlpha(1);
      p.sprite.setScale(1);
      p.sprite.setDepth(10);
      sc.isRescueCutsceneActive = false;
      p.teleportToSurface(message);
    }
  }

  startInterplanetaryFlight(targetPlanet: string): void {
    const sc = this.scene;
    if (sc.isCutsceneActive) return;
    sc.isCutsceneActive = true;

    try {
      // 1. Modals & UI-Fenster schließen
      try {
        if (sc.baseSystem && typeof sc.baseSystem.closeModal === 'function') {
          sc.baseSystem.closeModal();
        }
        const modalEl = document.getElementById('building-modal');
        if (modalEl) modalEl.style.display = 'none';
        document.body.classList.remove('modal-open');
      } catch (_) {}

      // 2. Sounds & Bewegungen anhalten
      soundFx.stopAllLoops?.(true);
      if (sc.player) {
        sc.player.state = 'idle';
        if (sc.player.sprite) sc.tweens.killTweensOf(sc.player.sprite);
        sc.player.setVehicleVisible?.(false);
      }

      const isToMars = (targetPlanet === 'mars');
      if (isToMars && sc.player) {
        sc.player.hasFlownToMars = true;
      }

      // Exakte Lande- und Startkoordinaten für die gewaltige 2.5x Ariane-5 (160x224 Basis, 64x192 Schiff):
      // Auf der Erde: Raketenbasis bei gx=60 (px=1920), Rakete mittig auf dem Starttisch bei x=1946, y=-116
      const earthRocketX = 60 * TILE_SIZE + 26; // 1946
      const earthRocketY = -116;

      // Auf dem Mars: Weltraumhafen links außerhalb bei gx=-4 (px=-128), Rakete mittig auf dem Landepad bei x=-102, y=-114
      const marsRocketX = -4 * TILE_SIZE + 26; // -102
      const marsRocketY = -114;

      const launchX = isToMars ? earthRocketX : marsRocketX;
      const launchY = isToMars ? earthRocketY : marsRocketY;

      const destX = isToMars ? marsRocketX : earthRocketX;
      const destY = isToMars ? marsRocketY : earthRocketY;

      // Spielerposition nach der Landung: Sicher neben der Start-/Landeplattform
      const destPlayerGx = isToMars ? 1 : 56;
      const destPlayerX = destPlayerGx * TILE_SIZE + TILE_SIZE / 2;

      // Startbasis sofort leeren (keine Rakete bleibt stehen) & Zielbasis leeren
      if (sc.baseSystem) {
        sc.baseSystem.setRocketBaseEmpty(true);
        sc.baseSystem.setSpaceportEmpty(true);
      }

      const screenW = Math.max(sc.scale.width || 0, window.innerWidth || 0, 800);
      const screenH = Math.max(sc.scale.height || 0, window.innerHeight || 0, 600);

      // 3. Kameragrenzen temporär aufheben & exakt auf den späteren Start-Offset (launchY + 40) zentrieren
      //    (verhindert den 40px-Kamerasprung im Moment des Abhebens!)
      sc.cameras.main.removeBounds();
      sc.cameras.main.stopFollow();
      sc.cameras.main.centerOn(launchX, launchY + 40);

      // 4. Rakete auf Startrampe spawnen
      const rocket = sc.add.image(launchX, launchY, 'cutscene_rocket')
        .setDepth(250)
        .setOrigin(0.5, 0.5)
        .setScale(1.0);

      const exhaustGfx = sc.add.graphics().setDepth(249);
      let exhaustMode = 'launch'; // 'launch', 'brake', 'off'
      const exhaustState = { power: 0 };

      const updateWorldExhaust = () => {
        exhaustGfx.clear();
        if (!rocket || !rocket.active || exhaustMode === 'off') return;
        const pwr = Math.max(0.05, Math.min(1.0, exhaustState.power || 1.0));
        const rx = rocket.x;
        const ry = rocket.y;
        // Ariane-5 Düsenaustrittskante liegt bei ry + (184 - 96) = ry + 88;
        // 4px nach oben (ry + 84) hinter die Düse (Depth 249 < 250), damit kein Spalt entsteht.
        const nozzleY = ry + 84;

        if (exhaustMode === 'launch') {
          // 1. ZENTRALES VULCAIN-2 KRYOGENTRIEBWERK (rx, exakt auf Düsenbreite zugeschnitten)
          exhaustGfx.fillStyle(0x38bdf8, 0.55 * pwr);
          exhaustGfx.fillTriangle(rx - 5.5 * pwr, nozzleY, rx + 5.5 * pwr, nozzleY, rx, nozzleY + (125 + Math.random() * 26) * pwr);
          exhaustGfx.fillStyle(0xffffff, 0.95 * pwr);
          exhaustGfx.fillTriangle(rx - 3.0 * pwr, nozzleY, rx + 3.0 * pwr, nozzleY, rx, nozzleY + (72 + Math.random() * 16) * pwr);
          if (pwr > 0.45) {
            exhaustGfx.fillStyle(0xffffff, 0.9 * pwr);
            exhaustGfx.fillCircle(rx, nozzleY + 22 * pwr, 2.0 * pwr);
            exhaustGfx.fillCircle(rx, nozzleY + 44 * pwr, 1.5 * pwr);
          }

          // 2. BEIDE FESTSTOFF-BOOSTER (EAP) LINKS & RECHTS (schlank & passgenau zur Düse)
          const boosterOffsets = [-20, 20];
          boosterOffsets.forEach(bx => {
            const px = rx + bx;
            exhaustGfx.fillStyle(0xef4444, 0.45 * pwr);
            exhaustGfx.fillTriangle(px - 7.0 * pwr, nozzleY, px + 7.0 * pwr, nozzleY, px, nozzleY + (175 + Math.random() * 35) * pwr);
            exhaustGfx.fillStyle(0xf97316, 0.85 * pwr);
            exhaustGfx.fillTriangle(px - 5.0 * pwr, nozzleY, px + 5.0 * pwr, nozzleY, px, nozzleY + (128 + Math.random() * 28) * pwr);
            exhaustGfx.fillStyle(0xfef08a, 0.95 * pwr);
            exhaustGfx.fillTriangle(px - 3.2 * pwr, nozzleY, px + 3.2 * pwr, nozzleY, px, nozzleY + (76 + Math.random() * 18) * pwr);
            exhaustGfx.fillStyle(0xffffff, 1.0 * pwr);
            exhaustGfx.fillTriangle(px - 1.8 * pwr, nozzleY, px + 1.8 * pwr, nozzleY, px, nozzleY + (42 + Math.random() * 12) * pwr);
            if (pwr > 0.5) {
              exhaustGfx.fillStyle(0xffffff, 0.9 * pwr);
              exhaustGfx.fillCircle(px, nozzleY + 20 * pwr, 2.0 * pwr);
              exhaustGfx.fillCircle(px, nozzleY + 40 * pwr, 1.5 * pwr);
              exhaustGfx.fillCircle(px, nozzleY + 58 * pwr, 1.1 * pwr);
            }
          });
        } else if (exhaustMode === 'brake') {
          // Bremsraketen: Blaues Ionenplasma passgenau an allen 3 Düsen
          [-20, 0, 20].forEach(bx => {
            const px = rx + bx;
            exhaustGfx.fillStyle(0x0284c7, 0.55);
            exhaustGfx.fillTriangle(px - 5.0, nozzleY, px + 5.0, nozzleY, px, nozzleY + 62 + Math.random() * 18);
            exhaustGfx.fillStyle(0x38bdf8, 0.90);
            exhaustGfx.fillTriangle(px - 3.2, nozzleY, px + 3.2, nozzleY, px, nozzleY + 40 + Math.random() * 12);
            exhaustGfx.fillStyle(0xffffff, 1.0);
            exhaustGfx.fillTriangle(px - 1.6, nozzleY, px + 1.6, nozzleY, px, nozzleY + 22 + Math.random() * 8);
          });
        }
      };

      // Flammen werden frame-genau in den Tween-onUpdate-Callbacks aktualisiert (kein 30ms-Versatz)
      let exhaustTimer: Phaser.Time.TimerEvent | null = null;
      updateWorldExhaust();

      // 5. Schwarzer Übergangs-Layer (Depth 400, ScrollFactor 0)
      const blackFade = sc.add.graphics().setDepth(400).setScrollFactor(0);
      blackFade.fillStyle(0x000000, 1);
      blackFade.fillRect(-screenW, -screenH, screenW * 3, screenH * 3);
      blackFade.setAlpha(0);

      // 6. Dezenter Skip-Button unten rechts (kein oberes Banner-Fenster mehr!)
      const hudContainer = sc.add.container(0, 0).setDepth(450).setScrollFactor(0);

      const skipBtn = sc.add.graphics();
      skipBtn.fillStyle(0x14181f, 0.86);
      skipBtn.lineStyle(1, 0x475569, 0.85);
      const sW = 136;
      const sH = 32;
      const sX = screenW - sW - 20;
      const sY = screenH - sH - 20;
      skipBtn.fillRoundedRect(sX, sY, sW, sH, 2);
      skipBtn.strokeRoundedRect(sX, sY, sW, sH, 2);
      hudContainer.add(skipBtn);

      const skipText = sc.add.text(sX + sW / 2, sY + sH / 2, 'ÜBERSPRINGEN', {
        fontFamily: 'Rajdhani, Inter, system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        letterSpacing: 1,
        color: '#cbd5e1'
      }).setOrigin(0.5);
      hudContainer.add(skipText);

      skipBtn.setInteractive(new Phaser.Geom.Rectangle(sX, sY, sW, sH), Phaser.Geom.Rectangle.Contains);

      let cutsceneDone = false;
      let switchCompleted = false;
      const countdownTimers: Phaser.Time.TimerEvent[] = [];

      const finishCutscene = () => {
        if (cutsceneDone) return;
        cutsceneDone = true;

        countdownTimers.forEach(t => { try { t.remove(false); } catch (_) {} });
        soundFx.stopCountdownSpeech?.();
        soundFx.stopRocketLandingBurn?.();

        sc.tweens.killTweensOf(rocket);
        sc.tweens.killTweensOf(exhaustState);
        sc.tweens.killTweensOf(blackFade);
        sc.tweens.killTweensOf(sc.cameras.main);
        sc.cameras.main.resetFX?.();

        (exhaustTimer as Phaser.Time.TimerEvent | null)?.remove();
        exhaustGfx?.destroy();
        blackFade?.destroy();
        rocket?.destroy();
        hudContainer?.destroy();

        if (!switchCompleted) {
          switchCompleted = true;
          sc.switchPlanet(targetPlanet, destPlayerGx, -1);
        }

        if (sc.player) {
          sc.player.gx = destPlayerGx;
          sc.player.gy = -1;
          sc.player.x = destPlayerX;
          sc.player.y = -16;
          if (sc.player.sprite) {
            sc.player.sprite.setPosition(destPlayerX, -16);
          }
          sc.player.setVehicleVisible?.(true);
          sc.player.syncAttachments?.();
        }

        sc.setupCamera();
        if (sc.gridSystem) {
          sc.gridSystem.fogDirty = true;
          sc.gridSystem.fogBufferReady = false;
          sc.gridSystem.updateViewport(sc.cameras.main, sc.player);
        }

        sc.isCutsceneActive = false;

        // Nach Abschluss / Überspringen der Landung: Zielbasis hat die Rakete angedockt
        if (sc.baseSystem) {
          if (isToMars) {
            sc.baseSystem.setRocketBaseEmpty(true);
            sc.baseSystem.setSpaceportEmpty(false);
          } else {
            sc.baseSystem.setRocketBaseEmpty(false);
            sc.baseSystem.setSpaceportEmpty(true);
          }
        }

        sc.autoSaveNow();

        if (isToMars) {
          sc.events.emit('notify', '🚀 LANDUNG ERFOLGREICH: Willkommen auf dem Mars! Baue das Mars-Depot & erforsche kosmische Erze!');
        } else {
          sc.events.emit('notify', '🚀 LANDUNG ERFOLGREICH: Willkommen zurück auf der Heimatbasis Erde!');
        }
      };

      skipBtn.on('pointerdown', finishCutscene);

      // =========================================================================
      // PHASE 0: ENGLISCHER NASA-COUNTDOWN (Ten, Nine, ..., One, Ignition!)
      // =========================================================================
      exhaustMode = 'off';
      exhaustGfx.clear();

      const startRocketAscent = () => {
        if (cutsceneDone || !rocket || !rocket.active) return;
        sc.tweens.killTweensOf(exhaustState);
        exhaustMode = 'launch';
        exhaustState.power = 1.0;
        updateWorldExhaust();
        soundFx.playRocketLaunch?.();
        haptics.explosion();
        if (isToMars) {
          sc.cameras.main.shake(1800, 0.0045);
        }
        const ascendY = launchY - 1100;

        sc.tweens.add({
          targets: rocket,
          y: ascendY,
          duration: 2400,
          ease: 'Cubic.easeIn',
          onUpdate: () => {
            if (cutsceneDone || !rocket || !rocket.active) return;
            updateWorldExhaust();
            sc.cameras.main.centerOn(launchX, rocket.y + 40);
          },
          onComplete: () => {
            if (cutsceneDone) return;

            // =========================================================================
            // PHASE 2: KURZ SCHWARZ & KAMERA HOCH ÜBER DEM ZIELPLATZ PLATZIEREN (0.9s)
            // =========================================================================
            exhaustMode = 'off';
            exhaustGfx.clear();

            sc.tweens.add({
              targets: blackFade,
              alpha: 1,
              duration: 400,
              ease: 'Linear',
              onComplete: () => {
                if (cutsceneDone) return;

                if (!switchCompleted) {
                  switchCompleted = true;
                  sc.switchPlanet(targetPlanet, destPlayerGx, -1);
                }

                const highSkyY = -1950;
                rocket.setPosition(destX, highSkyY);
                sc.cameras.main.centerOn(destX, highSkyY + 40);
                exhaustMode = 'brake';

                sc.time.delayedCall(150, () => {
                  if (cutsceneDone) return;

                  sc.tweens.add({
                    targets: blackFade,
                    alpha: 0,
                    duration: 450,
                    ease: 'Linear'
                  });

                  // =========================================================================
                  // PHASE 3: RAKETE LANDET LANGSAM MIT KAMERASCHWENK SENKRECHT (3.8s)
                  // =========================================================================
                  soundFx.playRocketLandingBurn?.(3.75);
                  sc.tweens.add({
                    targets: rocket,
                    y: destY,
                    duration: 3800,
                    ease: 'Sine.easeOut',
                    onUpdate: () => {
                      if (cutsceneDone || !rocket || !rocket.active) return;
                      updateWorldExhaust();
                      sc.cameras.main.centerOn(destX, rocket.y + 40);
                    },
                    onComplete: () => {
                      if (cutsceneDone) return;

                      if (!isToMars) {
                        sc.cameras.main.shake(300, 0.006);
                      }
                      soundFx.playRocketTouchdown?.();
                      exhaustMode = 'off';
                      exhaustGfx.clear();

                      if (sc.baseSystem) {
                        if (isToMars) {
                          sc.baseSystem.setSpaceportEmpty(false);
                        } else {
                          sc.baseSystem.setRocketBaseEmpty(false);
                        }
                      }

                      sc.tweens.add({
                        targets: rocket,
                        alpha: 0,
                        duration: 300,
                        ease: 'Linear',
                        onComplete: () => {
                          finishCutscene();
                        }
                      });
                    }
                  });
                });
              }
            });
          }
        });
      };

      const shouldPlayCountdown = isToMars && !sc.player?.firstRocketCountdownPlayed;

      if (shouldPlayCountdown) {
        if (sc.player) sc.player.firstRocketCountdownPlayed = true;
        const countdownSteps = [
          { num: 10, word: 'Ten' },
          { num: 9,  word: 'Nine' },
          { num: 8,  word: 'Eight' },
          { num: 7,  word: 'Seven' },
          { num: 6,  word: 'Six' },
          { num: 5,  word: 'Five' },
          { num: 4,  word: 'Four' },
          { num: 3,  word: 'Three' },
          { num: 2,  word: 'Two' },
          { num: 1,  word: 'One' },
          { num: 0,  word: 'Ignition!' }
        ];

        const countdownLabel = sc.add.text(screenW / 2, Math.max(44, screenH * 0.14), 'T-10', {
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '26px',
          fontStyle: 'bold',
          color: '#FA9549',
          stroke: '#090d16',
          strokeThickness: 5
        }).setOrigin(0.5);
        hudContainer.add(countdownLabel);

        // TTS-Engine lautlos aufwärmen + 450ms Vorlauf vor "Ten", damit der erste Laut nicht verzerrt/abgeschnitten klingt
        soundFx.warmUpCountdownSpeech?.();

        countdownSteps.forEach((step, idx) => {
          const timer = sc.time.delayedCall(450 + idx * 850, () => {
            if (cutsceneDone) return;
            countdownLabel.setText(step.num > 0 ? `T-${step.num}` : 'IGNITION');
            countdownLabel.setColor(step.num <= 3 ? '#EF4444' : '#FA9549');
            soundFx.playCountdownBeep?.(step.num);
            soundFx.speakCountdownWord?.(step.word);

            if (step.num === 3) {
              // Sanftes, flüssiges Hochfahren der Triebwerke bei T-3 bis T-0 (60 FPS statt Standbild!)
              exhaustMode = 'launch';
              exhaustState.power = 0.15;
              sc.tweens.add({
                targets: exhaustState,
                power: 1.0,
                duration: 2500,
                ease: 'Quad.easeIn',
                onUpdate: () => {
                  if (!cutsceneDone && exhaustMode === 'launch') {
                    updateWorldExhaust();
                  }
                }
              });
            } else if (step.num === 0) {
              sc.tweens.add({
                targets: countdownLabel,
                alpha: 0,
                duration: 450,
                ease: 'Linear'
              });
              // Ignition -> Abheben!
              startRocketAscent();
            }
          });
          countdownTimers.push(timer);
        });
      } else {
        // Bei allen weiteren Flügen (und Rückflügen zur Erde): kurzes flüssiges Zünden (0.6s) + Abheben
        exhaustMode = 'launch';
        exhaustState.power = 0.15;
        sc.tweens.add({
          targets: exhaustState,
          power: 1.0,
          duration: 600,
          ease: 'Quad.easeIn',
          onUpdate: () => {
            if (!cutsceneDone && exhaustMode === 'launch') {
              updateWorldExhaust();
            }
          },
          onComplete: () => {
            if (!cutsceneDone) startRocketAscent();
          }
        });
      }
    } catch (err) {
      console.error('CRITICAL: Error in startInterplanetaryFlight:', err);
      sc.isCutsceneActive = false;
      sc.setupCamera();
      if (sc.player) sc.player.setVehicleVisible?.(true);
    }
  }
}
