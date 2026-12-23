/**
 * TunnelPathfinder.ts
 * Komprimierter Tunnel-Graph (nur Kreuzungen, Ecken, Sackgassen & Ziele als Knoten)
 * mit Caching + Multi-Source-Dijkstra für exakte, O(1)-abfragbare Rückweg-Treibstoffkosten.
 */

import { TILE_SIZE, MINE_ENTRANCE_GX_START, MINE_ENTRANCE_GX_END } from '../config/oreConfig.js';
import { computeBoostedAscentTimeSec, type ReturnFuelTarget } from './PlayerStats.js';
import type { SubsurfaceStation } from './VeinLinkSystem.js';

interface GraphEdge {
  to: number;
  dx: number; // Ziel.gx - Start.gx
  dy: number; // Ziel.gy - Start.gy
  tiles: number;
}

interface GraphNode {
  id: number;
  gx: number;
  gy: number;
  edges: GraphEdge[];
}

interface SegmentRef {
  nodeA: number;
  nodeB: number;
  distFromA: number;
  distFromB: number;
  isVertical: boolean;
  /** true wenn nodeA.gy < nodeB.gy (A liegt weiter oben als B) */
  aIsHigher: boolean;
}

interface CachedTargetResult {
  /** Basis-Treibstoffkosten (vor Division durch efficiency, ohne Reserve) */
  baseFuel: number;
  target: Omit<ReturnFuelTarget, 'cost'>;
}

export interface TunnelFuelQueryParams {
  gx: number;
  gy: number;
  spriteY?: number | null;
  destroyedTiles: ReadonlySet<string> | null | undefined;
  subsurfaceStations: readonly SubsurfaceStation[] | null | undefined;
  currentPlanet: 'earth' | 'mars';
  flightSpeed: number;
  fuelEfficiency: number;
  marsVacuumFuelLevel?: number;
}

export interface TunnelFuelResult {
  cost: number;
  target: ReturnFuelTarget;
}

const DIRS: ReadonlyArray<[number, number]> = [
  [0, -1], // UP
  [0, 1],  // DOWN
  [-1, 0], // LEFT
  [1, 0]   // RIGHT
];

function coordKey(gx: number, gy: number): string {
  return `${gx},${gy}`;
}

/**
 * Berechnet die Basis-Treibstoffkosten (vor / efficiency) für ein gerades Tunnel-Segment
 * von (fromGx, fromGy) nach (toGx, toGy).
 */
export function computeSegmentBaseFuel(
  fromGx: number,
  fromGy: number,
  toGx: number,
  toGy: number,
  flightSpeed: number
): number {
  const dx = Math.abs(toGx - fromGx);
  const dy = toGy - fromGy; // negativ = nach oben (Steigflug), positiv = nach unten
  if (dx > 0 && dy === 0) {
    return dx * 0.3;
  }
  if (dy < 0) {
    const distPx = Math.abs(dy) * TILE_SIZE;
    return computeBoostedAscentTimeSec(distPx, flightSpeed) * 1.8;
  }
  if (dy > 0) {
    return dy * 0.12;
  }
  return 0;
}

export class TunnelFuelGraphCache {
  private _cacheKey = '';
  private _nodes: GraphNode[] = [];
  private _nodeIdByKey = new Map<string, number>();
  private _segmentByTile = new Map<string, SegmentRef>();
  private _bestFromNode: Array<CachedTargetResult | null> = [];
  private _flightSpeed = 140;

  /** Anzahl komprimierter Graph-Knoten (nützlich für Tests/Diagnose). */
  get nodeCount(): number {
    return this._nodes.length;
  }

  invalidate(): void {
    this._cacheKey = '';
    this._nodes = [];
    this._nodeIdByKey.clear();
    this._segmentByTile.clear();
    this._bestFromNode = [];
  }

  private buildCacheKey(
    planet: 'earth' | 'mars',
    destroyedTiles: ReadonlySet<string>,
    stations: readonly SubsurfaceStation[],
    flightSpeed: number
  ): string {
    const fuelStationsKey = stations
      .filter((st) => (st.planet === 'mars' ? 'mars' : 'earth') === planet && (st.type === 'fuel' || st.type === 'geothermal') && st.isBuilt !== false)
      .map((st) => `${Math.round(st.gx)},${Math.round(st.gy)}`)
      .sort()
      .join(';');
    return `${planet}|${destroyedTiles.size}|${Math.round(flightSpeed)}|${fuelStationsKey}`;
  }

  private ensureBuilt(
    planet: 'earth' | 'mars',
    destroyedTiles: ReadonlySet<string>,
    stations: readonly SubsurfaceStation[],
    flightSpeed: number
  ): void {
    const nextKey = this.buildCacheKey(planet, destroyedTiles, stations, flightSpeed);
    if (nextKey === this._cacheKey && this._nodes.length > 0) return;

    this._cacheKey = nextKey;
    this._flightSpeed = Math.max(1, flightSpeed || 140);
    this._nodes = [];
    this._nodeIdByKey.clear();
    this._segmentByTile.clear();
    this._bestFromNode = [];

    // 1. Alle offenen Tunnel-Kacheln sammeln (gegrabene Kacheln + Schachteinstieg + Tankanlagen)
    const openSet = new Set<string>(destroyedTiles);
    for (let egx = MINE_ENTRANCE_GX_START; egx <= MINE_ENTRANCE_GX_END; egx++) {
      openSet.add(coordKey(egx, 0));
    }

    const targetMetaByKey = new Map<string, Omit<ReturnFuelTarget, 'cost'>>();
    const surfaceTarget: Omit<ReturnFuelTarget, 'cost'> = {
      name: 'Hangar (Oberfläche)',
      depth: 0,
      gx: planet === 'mars' ? 25 : 19.5,
      gy: -1,
      isSurface: true
    };
    for (let egx = MINE_ENTRANCE_GX_START; egx <= MINE_ENTRANCE_GX_END; egx++) {
      targetMetaByKey.set(coordKey(egx, 0), surfaceTarget);
    }

    for (const st of stations) {
      const stPlanet = st.planet === 'mars' ? 'mars' : 'earth';
      if (stPlanet !== planet || st.isBuilt === false) continue;
      if (st.type !== 'fuel' && st.type !== 'geothermal') continue;
      const sgx = Math.round(st.gx);
      const sgy = Math.round(st.gy);
      const k = coordKey(sgx, sgy);
      openSet.add(k);
      targetMetaByKey.set(k, {
        name: st.name || 'Tankanlage',
        depth: st.depth || sgy,
        gx: st.gx,
        gy: st.gy,
        isSurface: false
      });
    }

    // 2. Komprimierte Graph-Knoten bestimmen:
    //    Nur Kreuzungen (Grad != 2), Ecken (2 nicht-gegenüberliegende Nachbarn) & Zielpunkte!
    const parseKey = (k: string): [number, number] => {
      const c = k.indexOf(',');
      return [Number(k.substring(0, c)), Number(k.substring(c + 1))];
    };

    const addNode = (gx: number, gy: number, key: string): number => {
      const existing = this._nodeIdByKey.get(key);
      if (existing !== undefined) return existing;
      const id = this._nodes.length;
      this._nodes.push({ id, gx, gy, edges: [] });
      this._nodeIdByKey.set(key, id);
      return id;
    };

    for (const key of openSet) {
      const [gx, gy] = parseKey(key);
      if (gy < 0) continue;
      if (targetMetaByKey.has(key)) {
        addNode(gx, gy, key);
        continue;
      }
      const up = openSet.has(coordKey(gx, gy - 1));
      const down = openSet.has(coordKey(gx, gy + 1));
      const left = openSet.has(coordKey(gx - 1, gy));
      const right = openSet.has(coordKey(gx + 1, gy));
      const deg = (up ? 1 : 0) + (down ? 1 : 0) + (left ? 1 : 0) + (right ? 1 : 0);
      const isStraightVertical = deg === 2 && up && down;
      const isStraightHorizontal = deg === 2 && left && right;
      if (!isStraightVertical && !isStraightHorizontal) {
        addNode(gx, gy, key);
      }
    }

    // 3. Gerade Tunnel-Segmente zwischen Knoten zu einzelnen Kanten komprimieren
    const visitedDirEdges = new Set<string>();
    for (const node of this._nodes) {
      for (const [ddx, ddy] of DIRS) {
        const edgeStartKey = `${node.id}:${ddx},${ddy}`;
        if (visitedDirEdges.has(edgeStartKey)) continue;

        let cx = node.gx + ddx;
        let cy = node.gy + ddy;
        let cKey = coordKey(cx, cy);
        if (!openSet.has(cKey)) continue;

        const intermediate: Array<{ key: string; dist: number }> = [];
        let steps = 1;
        let targetNodeId = this._nodeIdByKey.get(cKey);

        while (targetNodeId === undefined) {
          intermediate.push({ key: cKey, dist: steps });
          cx += ddx;
          cy += ddy;
          steps++;
          cKey = coordKey(cx, cy);
          if (!openSet.has(cKey)) break;
          targetNodeId = this._nodeIdByKey.get(cKey);
        }

        if (targetNodeId === undefined) continue;

        visitedDirEdges.add(edgeStartKey);
        visitedDirEdges.add(`${targetNodeId}:${-ddx},${-ddy}`);

        const targetNode = this._nodes[targetNodeId];
        node.edges.push({
          to: targetNodeId,
          dx: targetNode.gx - node.gx,
          dy: targetNode.gy - node.gy,
          tiles: steps
        });
        targetNode.edges.push({
          to: node.id,
          dx: node.gx - targetNode.gx,
          dy: node.gy - targetNode.gy,
          tiles: steps
        });

        const isVertical = ddx === 0;
        const aIsHigher = node.gy < targetNode.gy;
        for (const mid of intermediate) {
          this._segmentByTile.set(mid.key, {
            nodeA: node.id,
            nodeB: targetNodeId,
            distFromA: mid.dist,
            distFromB: steps - mid.dist,
            isVertical,
            aIsHigher
          });
        }
      }
    }

    // 4. Multi-Source-Dijkstra RÜCKWÄRTS von allen Zielen (Oberfläche + Tankanlagen)
    const n = this._nodes.length;
    const dist = new Float64Array(n);
    dist.fill(Infinity);
    const bestTarget: Array<Omit<ReturnFuelTarget, 'cost'> | null> = new Array(n).fill(null);
    const settled = new Uint8Array(n);

    for (const [key, meta] of targetMetaByKey.entries()) {
      const nid = this._nodeIdByKey.get(key);
      if (nid === undefined) continue;
      // Vom Schachteinstieg (gy=0) bis zur Oberfläche (y=-16) ist es 1 Kachel Steigflug
      const startCost = meta.isSurface ? computeSegmentBaseFuel(0, 0, 0, -1, this._flightSpeed) : 0;
      if (startCost < dist[nid]) {
        dist[nid] = startCost;
        bestTarget[nid] = meta;
      }
    }

    // Da n typischerweise 10..100 Knoten beträgt, ist einfaches O(V^2 + E) extrem schnell und GC-frei
    for (let iter = 0; iter < n; iter++) {
      let u = -1;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        if (!settled[i] && dist[i] < bestD) {
          bestD = dist[i];
          u = i;
        }
      }
      if (u === -1) break;
      settled[u] = 1;
      const uNode = this._nodes[u];
      const uTarget = bestTarget[u];

      // Rückwärts-Relaxation: Spieler fährt von Nachbar v -> u -> Ziel!
      for (const edge of uNode.edges) {
        const v = edge.to;
        if (settled[v]) continue;
        const vNode = this._nodes[v];
        const moveCostVtoU = computeSegmentBaseFuel(vNode.gx, vNode.gy, uNode.gx, uNode.gy, this._flightSpeed);
        const candDist = bestD + moveCostVtoU;
        if (candDist < dist[v]) {
          dist[v] = candDist;
          bestTarget[v] = uTarget;
        }
      }
    }

    this._bestFromNode = new Array(n);
    for (let i = 0; i < n; i++) {
      this._bestFromNode[i] = Number.isFinite(dist[i]) && bestTarget[i]
        ? { baseFuel: dist[i], target: bestTarget[i]! }
        : null;
    }
  }

  /**
   * O(1)-Abfrage der echten Rückweg-Treibstoffkosten durch das gegrabene Tunnelsystem.
   * Gibt null zurück, wenn der Spieler nicht in einem mit der Oberfläche/Station verbundenen Tunnel steht.
   */
  queryReturnFuel(params: TunnelFuelQueryParams): TunnelFuelResult | null {
    const {
      gx,
      gy,
      destroyedTiles,
      subsurfaceStations,
      currentPlanet,
      flightSpeed,
      fuelEfficiency,
      marsVacuumFuelLevel = 0
    } = params;

    if (!destroyedTiles || destroyedTiles.size === 0 || gy < 0) return null;

    const stations = subsurfaceStations || [];
    this.ensureBuilt(currentPlanet, destroyedTiles, stations, flightSpeed);

    const rgx = Math.round(gx);
    const rgy = Math.round(gy);
    const key = coordKey(rgx, rgy);

    const marsBonus = currentPlanet === 'mars' && marsVacuumFuelLevel > 0 ? (1 + marsVacuumFuelLevel * 0.15) : 1.0;
    const efficiency = Math.max(0.1, (fuelEfficiency || 1.0) * marsBonus);
    const baseReserve = 1.0;

    const finalize = (baseFuel: number, targetMeta: Omit<ReturnFuelTarget, 'cost'>): TunnelFuelResult => {
      const cost = ((baseFuel / efficiency) * 1.08) + baseReserve;
      return {
        cost,
        target: { ...targetMeta, cost }
      };
    };

    // Fall 1: Spieler steht direkt auf einem Graph-Knoten -> O(1)
    const directNodeId = this._nodeIdByKey.get(key);
    if (directNodeId !== undefined) {
      const res = this._bestFromNode[directNodeId];
      return res ? finalize(res.baseFuel, res.target) : null;
    }

    // Fall 2: Spieler steht auf einem geraden Tunnel-Segment zwischen nodeA und nodeB -> O(1)
    const seg = this._segmentByTile.get(key);
    if (seg) {
      const nodeA = this._nodes[seg.nodeA];
      const nodeB = this._nodes[seg.nodeB];
      const resA = this._bestFromNode[seg.nodeA];
      const resB = this._bestFromNode[seg.nodeB];

      let bestBase = Infinity;
      let bestMeta: Omit<ReturnFuelTarget, 'cost'> | null = null;

      if (resA) {
        const cA = computeSegmentBaseFuel(rgx, rgy, nodeA.gx, nodeA.gy, this._flightSpeed) + resA.baseFuel;
        if (cA < bestBase) {
          bestBase = cA;
          bestMeta = resA.target;
        }
      }
      if (resB) {
        const cB = computeSegmentBaseFuel(rgx, rgy, nodeB.gx, nodeB.gy, this._flightSpeed) + resB.baseFuel;
        if (cB < bestBase) {
          bestBase = cB;
          bestMeta = resB.target;
        }
      }

      return bestMeta ? finalize(bestBase, bestMeta) : null;
    }

    // Fall 3: Spieler steht 1 Kachel neben einem offenen Tunnel (z. B. beim Übergang)
    let bestAdjBase = Infinity;
    let bestAdjMeta: Omit<ReturnFuelTarget, 'cost'> | null = null;
    for (const [ddx, ddy] of DIRS) {
      const nKey = coordKey(rgx + ddx, rgy + ddy);
      const nid = this._nodeIdByKey.get(nKey);
      if (nid !== undefined && this._bestFromNode[nid]) {
        const stepCost = computeSegmentBaseFuel(rgx, rgy, rgx + ddx, rgy + ddy, this._flightSpeed);
        const total = stepCost + this._bestFromNode[nid]!.baseFuel;
        if (total < bestAdjBase) {
          bestAdjBase = total;
          bestAdjMeta = this._bestFromNode[nid]!.target;
        }
      }
    }
    return bestAdjMeta ? finalize(bestAdjBase, bestAdjMeta) : null;
  }
}
