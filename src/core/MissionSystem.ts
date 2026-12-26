/**
 * MissionSystem.ts
 * Verwaltet dynamische Bergbau-Aufträge (Contracts Board),
 * max. 3 gleichzeitig verfügbare Aufträge, Fortschrittsmessung,
 * Belohnungs-Ausschüttung (Geld & XP) und automatische Nachbesetzung.
 */

import { soundFx } from './SoundEffects.js';
import { ORE_DATA } from './GridSystem.js';
import {
  FACTORY_PRODUCTS,
  MARS_FACTORY_PRODUCTS,
  MARS_REFINED_ORES
} from '../config/refineryConfig.js';
import { COMPONENT_DATA } from '../config/geologistConfig.js';
import { REFINED_ORE_DATA } from '../ui/IconHelper.js';
import {
  MISSION_POOL,
  MARS_MISSION_POOL,
  type MissionDefinition,
  type MissionRewardComp
} from '../config/missionConfig.js';

export { MISSION_POOL, MARS_MISSION_POOL };

export interface ActiveMission extends MissionDefinition {
  progress: number;
  isCompleted: boolean;
  isRerolled?: boolean;
}

export interface MissionSceneLike {
  currentPlanet?: string;
  baseSystem?: {
    currentPlanet?: string;
    refinery?: { machineTier?: number };
    marsFactory?: { machineTier?: number };
  };
  events: {
    on: (name: string, fn: (...args: any[]) => void) => void;
    emit: (name: string, ...args: any[]) => void;
  };
}

export interface MissionPlayerLike {
  level?: number;
  cash: number;
  highestDepthReached?: number;
  highestMarsDepthReached?: number;
  depthMeters?: number;
  stats?: { missionsCompleted?: number; totalCashEarned?: number };
  components?: Record<string, number>;
  isOreDiscovered?: (ore: string) => boolean;
  addXp: (amount: number) => void;
}

export interface SavedMissionsData {
  completedMissionIds?: string[];
  rerolledMissionIds?: string[];
  availableMissions?: Array<{ id: string; progress?: number; isCompleted?: boolean; isRerolled?: boolean }>;
  id?: string;
  progress?: number;
  isCompleted?: boolean;
  isRerolled?: boolean;
}

export class MissionSystem {
  scene: MissionSceneLike;
  player: MissionPlayerLike;
  completedMissionIds: Set<string>;
  rerolledMissionIds: Set<string>;
  availableMissions: ActiveMission[];
  activeMission: ActiveMission | null;
  progress: number;
  isCompleted: boolean;

  constructor(scene: MissionSceneLike, player: MissionPlayerLike) {
    this.scene = scene;
    this.player = player;

    this.completedMissionIds = new Set();
    this.rerolledMissionIds = new Set();

    this.availableMissions = [];
    this.activeMission = null;
    this.progress = 0;
    this.isCompleted = false;

    this.ensureAvailableMissions(3);

    this.scene.events.on('ore_collected', (oreType: string) => this.onOreCollected(oreType));
    this.scene.events.on('item_refined', (itemKey: string) => this.onItemProduced('REFINE_ORE', itemKey));
    this.scene.events.on('item_crafted', (itemKey: string) => this.onItemProduced('CRAFT_COMPONENT', itemKey));
    this.scene.events.on('depth_changed', (depth: number) => this.onDepthChanged(depth));
    this.scene.events.on('level_up', () => this.onLevelUp());
    this.scene.events.on('ore_discovered', () => this.onOreDiscovered());

    this.checkCurrentProgress();
  }

  isMissionReachable(m: MissionDefinition | null | undefined): boolean {
    if (!m || !m.id) return false;
    if (this.completedMissionIds && this.completedMissionIds.has(m.id)) return false;

    const pLevel = this.player?.level || 1;
    if ((m.minLevel || 1) > pLevel) return false;

    const isMarsPool = this.getMissionPool() === MARS_MISSION_POOL;
    const planetHighestDepth = isMarsPool
      ? (this.player?.highestMarsDepthReached || 0)
      : (this.player?.highestDepthReached || 0);
    const maxDepthReached = Math.max(
      planetHighestDepth,
      this.player?.depthMeters || 0
    );

    if (m.type === 'COLLECT_ORE') {
      const oreKey = m.targetOre || '';
      const isMarsPool = this.getMissionPool() === MARS_MISSION_POOL;
      const oreRecord = (ORE_DATA as Record<string, { minDepth?: number; isMars?: boolean }>)[oreKey];
      const oreMeta = isMarsPool && !oreRecord ? { minDepth: 0, isMars: true } : oreRecord;
      if (!oreMeta) return false;

      const isDiscovered = this.player?.isOreDiscovered ? this.player.isOreDiscovered(oreKey) : false;
      if (isDiscovered) return true;

      const minOreDepth = oreMeta.minDepth ?? 0;
      return maxDepthReached >= minOreDepth;
    }

    if (m.type === 'REFINE_ORE' || m.type === 'CRAFT_COMPONENT') {
      const oreKey = m.requiredOre || '';
      const isMarsPool = this.getMissionPool() === MARS_MISSION_POOL;
      if (m.type === 'CRAFT_COMPONENT' && m.minMachineTier && !isMarsPool) {
        const machineTier = this.scene?.baseSystem?.refinery?.machineTier ?? 1;
        if (machineTier < m.minMachineTier) return false;
      }
      if (!oreKey) return true;
      const oreRecord = (ORE_DATA as Record<string, { minDepth?: number; isMars?: boolean }>)[oreKey];
      const oreMeta = isMarsPool && !oreRecord ? { minDepth: 0, isMars: true } : oreRecord;
      if (!oreMeta) return false;
      const isDiscovered = this.player?.isOreDiscovered ? this.player.isOreDiscovered(oreKey) : false;
      if (isDiscovered) return true;
      return maxDepthReached >= (oreMeta.minDepth ?? 0);
    }

    if (m.type === 'REACH_DEPTH') {
      const allowedTargetDepth = Math.max(35, Math.round(maxDepthReached * 1.5 + 20));
      return (m.targetDepth || 0) <= allowedTargetDepth;
    }

    return true;
  }

  getMissionPool(): MissionDefinition[] {
    const planet = this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet || 'earth';
    return planet === 'mars' ? MARS_MISSION_POOL : MISSION_POOL;
  }

  getAvailableCandidates(excludeIds: string[] = []): MissionDefinition[] {
    return this.getMissionPool().filter(m => {
      if (excludeIds.includes(m.id)) return false;
      // Einmal ersetzte Verträge dürfen nicht später wieder als frischer Auftrag erscheinen.
      if (this.rerolledMissionIds && this.rerolledMissionIds.has(m.id)) return false;
      return this.isMissionReachable(m);
    });
  }

  ensureAvailableMissions(maxSlots = 3): void {
    if (!Array.isArray(this.availableMissions)) this.availableMissions = [];
    if (!this.completedMissionIds) this.completedMissionIds = new Set();

    this.availableMissions = this.availableMissions.filter(m => {
      if (!m || !m.id) return false;
      if (this.completedMissionIds.has(m.id)) return false;
      return this.isMissionReachable(m);
    });

    while (this.availableMissions.length < maxSlots) {
      const currentIds = this.availableMissions.map(m => m.id);
      const candidates = this.getAvailableCandidates(currentIds);
      if (candidates.length === 0) break;

      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      this.availableMissions.push({
        ...chosen,
        progress: 0,
        isCompleted: false,
        isRerolled: false
      });
    }

    this.syncActiveMission();
  }

  syncActiveMission(): void {
    const ready = this.availableMissions.find(m => m.isCompleted);
    this.activeMission = ready || this.availableMissions[0] || null;

    if (this.activeMission) {
      this.progress = this.activeMission.progress || 0;
      this.isCompleted = !!this.activeMission.isCompleted;
    } else {
      this.progress = 0;
      this.isCompleted = false;
    }
  }

  checkCurrentProgress(): void {
    if (!Array.isArray(this.availableMissions)) return;

    const isMarsPool = this.getMissionPool() === MARS_MISSION_POOL;
    const planetHighestDepth = isMarsPool
      ? (this.player.highestMarsDepthReached || 0)
      : (this.player.highestDepthReached || 0);
    const currentDepth = Math.max(
      planetHighestDepth,
      this.player.depthMeters || 0
    );

    let anyChanged = false;
    this.availableMissions.forEach(m => {
      if (m.type === 'REACH_DEPTH' && !m.isCompleted && m.targetDepth) {
        if (currentDepth > (m.progress || 0)) {
          m.progress = currentDepth;
          if (m.progress >= m.targetDepth) {
            m.progress = m.targetDepth;
            m.isCompleted = true;
          }
          anyChanged = true;
        }
      }
    });

    if (anyChanged) {
      this.syncActiveMission();
      this.scene.events.emit('mission_updated', this.getMissionStatus());
    }
  }

  private hasVeinLinkSignal(): boolean {
    const bs = (this.scene as any)?.baseSystem;
    if (bs && typeof bs.getVeinLinkSignal === 'function') {
      return bs.getVeinLinkSignal().connected !== false;
    }
    return true;
  }

  onOreCollected(oreType: string): void {
    if (!Array.isArray(this.availableMissions)) return;

    let anyChanged = false;
    this.availableMissions.forEach(m => {
      if (m.type === 'COLLECT_ORE' && m.targetOre === oreType && !m.isCompleted && m.targetCount) {
        m.progress = (m.progress || 0) + 1;
        if (m.progress >= m.targetCount) {
          m.progress = m.targetCount;
          m.isCompleted = true;
          if (this.hasVeinLinkSignal()) {
            (soundFx as { playOreCollect?: (lvl: number) => void }).playOreCollect?.(3);
            this.scene.events.emit('notify', `🎉 AUFTRAG ERFÜLLT: ${m.title}! Belohnung im Postfach abholen.`);
          }
        }
        anyChanged = true;
      }
    });

    const prevCount = this.availableMissions.length;
    if (prevCount < 3) {
      this.ensureAvailableMissions(3);
      if (this.availableMissions.length > prevCount) anyChanged = true;
    }

    if (anyChanged) {
      this.syncActiveMission();
      this.scene.events.emit('mission_updated', this.getMissionStatus());
    }
  }

  onItemProduced(expectedType: 'REFINE_ORE' | 'CRAFT_COMPONENT', itemKey: string): void {
    if (!Array.isArray(this.availableMissions) || !itemKey) return;

    let anyChanged = false;
    this.availableMissions.forEach(m => {
      if (m.type === expectedType && m.targetItem === itemKey && !m.isCompleted && m.targetCount) {
        m.progress = (m.progress || 0) + 1;
        if (m.progress >= m.targetCount) {
          m.progress = m.targetCount;
          m.isCompleted = true;
          if (this.hasVeinLinkSignal()) {
            (soundFx as { playOreCollect?: (lvl: number) => void }).playOreCollect?.(3);
            this.scene.events.emit('notify', `🎉 AUFTRAG ERFÜLLT: ${m.title}! Belohnung im Postfach abholen.`);
          }
        }
        anyChanged = true;
      }
    });

    if (anyChanged) {
      this.syncActiveMission();
      this.scene.events.emit('mission_updated', this.getMissionStatus());
    }
  }

  getMissionTargetLabel(m: MissionDefinition): string {
    if (m.type === 'COLLECT_ORE') {
      const oreRecord = m.targetOre
        ? (ORE_DATA as Record<string, { name?: string }>)[m.targetOre]
        : null;
      return oreRecord?.name || 'Erze';
    }
    if (m.type === 'REFINE_ORE') {
      const key = m.targetItem || '';
      const rawKey = key.startsWith('bar_') ? key.slice(4) : key;
      const earthRef = (REFINED_ORE_DATA as Record<string, { name?: string }>)[rawKey];
      const marsRef = (MARS_REFINED_ORES as Record<string, { name?: string }>)[key];
      return marsRef?.name || earthRef?.name || 'Barren';
    }
    if (m.type === 'CRAFT_COMPONENT') {
      const key = m.targetItem || '';
      const earthProd = (FACTORY_PRODUCTS as Record<string, { name?: string }>)[key];
      const marsProd = (MARS_FACTORY_PRODUCTS as Record<string, { name?: string }>)[key];
      const compMeta = (COMPONENT_DATA as Record<string, { name?: string }>)[key];
      return marsProd?.name || earthProd?.name || compMeta?.name || 'Bauteil';
    }
    return 'Meter';
  }

  onOreDiscovered(): void {
    const prevCount = this.availableMissions.length;
    if (prevCount < 3) {
      this.ensureAvailableMissions(3);
      if (this.availableMissions.length > prevCount) {
        this.syncActiveMission();
        this.scene.events.emit('mission_updated', this.getMissionStatus());
      }
    }
  }

  onLevelUp(): void {
    const prevCount = this.availableMissions.length;
    if (prevCount < 3) {
      this.ensureAvailableMissions(3);
      if (this.availableMissions.length > prevCount) {
        this.syncActiveMission();
        this.scene.events.emit('mission_updated', this.getMissionStatus());
        if (this.hasVeinLinkSignal()) {
          this.scene.events.emit('notify', `📋 Neue Aufträge für Level ${this.player.level} freigeschaltet!`);
        }
      }
    }
  }

  onDepthChanged(depth: number): void {
    if (!Array.isArray(this.availableMissions)) return;

    let anyChanged = false;
    this.availableMissions.forEach(m => {
      if (m.type === 'REACH_DEPTH' && !m.isCompleted && m.targetDepth) {
        const cur = m.progress || 0;
        if (depth > cur) {
          m.progress = depth;
          if (m.progress >= m.targetDepth) {
            m.progress = m.targetDepth;
            m.isCompleted = true;
            if (this.hasVeinLinkSignal()) {
              (soundFx as { playOreCollect?: (lvl: number) => void }).playOreCollect?.(3);
              this.scene.events.emit('notify', `🎉 TIEFENZIEL ERREICHT (${m.targetDepth}m): ${m.title}! Belohnung im Postfach abholen.`);
            }
          }
          anyChanged = true;
        }
      }
    });

    const prevCount = this.availableMissions.length;
    if (prevCount < 3) {
      this.ensureAvailableMissions(3);
      if (this.availableMissions.length > prevCount) {
        anyChanged = true;
        const newlyAdded = this.availableMissions[this.availableMissions.length - 1];
        if (newlyAdded && this.hasVeinLinkSignal()) {
          this.scene.events.emit('notify', `📋 Neuer Auftrag verfügbar: ${newlyAdded.title}`);
        }
      }
    }

    if (anyChanged) {
      this.syncActiveMission();
      this.scene.events.emit('mission_updated', this.getMissionStatus());
    }
  }

  claimReward(missionId: string | null = null): boolean {
    if (!Array.isArray(this.availableMissions)) return false;

    const target = missionId
      ? this.availableMissions.find(m => m.id === missionId)
      : this.availableMissions.find(m => m.isCompleted);

    if (!target || !target.isCompleted) return false;

    const cash = target.rewardCash;
    const xp = target.rewardXp;

    this.player.cash += cash;
    if (this.player.stats) {
      this.player.stats.missionsCompleted = (this.player.stats.missionsCompleted || 0) + 1;
      this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + cash;
    }
    this.player.addXp(xp);

    let compMsg = '';
    if (target.rewardComp) {
      const compObj = target.rewardComp as MissionRewardComp;
      const compKey = compObj.key;
      const count = compObj.count || 1;
      const compName = compObj.name || compKey;
      if (!this.player.components) this.player.components = {};
      this.player.components[compKey] = (this.player.components[compKey] || 0) + count;
      compMsg = `, +${count}x ${compName}`;
    }

    soundFx.playPurchase();
    this.scene.events.emit('notify', `💰 Belohnung erhalten: +€${cash.toLocaleString('de-DE')}, +${xp} XP${compMsg}!`);

    if (!this.completedMissionIds) this.completedMissionIds = new Set();
    this.completedMissionIds.add(target.id);

    const index = this.availableMissions.findIndex(m => m.id === target.id);
    if (index !== -1) this.availableMissions.splice(index, 1);

    this.ensureAvailableMissions(3);
    this.syncActiveMission();
    this.scene.events.emit('mission_updated', this.getMissionStatus());
    this.scene.events.emit('player_updated');
    return true;
  }

  canRerollMission(mission: ActiveMission | null | undefined): boolean {
    if (!mission || !mission.id) return false;
    if (mission.isCompleted) return false;
    if (mission.isRerolled) return false;
    if (this.rerolledMissionIds && this.rerolledMissionIds.has(mission.id)) return false;
    return true;
  }

  rerollMission(missionId: string | null = null): void {
    if (!Array.isArray(this.availableMissions) || this.availableMissions.length === 0) return;

    let index = -1;
    if (missionId) {
      index = this.availableMissions.findIndex(m => m.id === missionId);
    } else {
      // Standard-Reroll (z. B. assignNewMission): aktiven, noch offenen Auftrag
      // bevorzugen; niemals einen abgeschlossenen Vertrag ersetzen.
      if (this.activeMission && !this.activeMission.isCompleted) {
        index = this.availableMissions.findIndex(
          m => m.id === this.activeMission!.id && !m.isCompleted
        );
      }
      if (index === -1) {
        index = this.availableMissions.findIndex(m => !m.isCompleted && this.canRerollMission(m));
      }
      if (index === -1) {
        index = this.availableMissions.findIndex(m => !m.isCompleted);
      }
    }
    if (index === -1) return;

    const currentMission = this.availableMissions[index];
    if (currentMission.isCompleted) {
      (soundFx as { playError?: () => void }).playError?.();
      this.scene.events.emit('notify', '⚠️ Abgeschlossene Aufträge können nicht ersetzt werden.');
      return;
    }
    if (!this.canRerollMission(currentMission)) {
      (soundFx as { playError?: () => void }).playError?.();
      this.scene.events.emit('notify', '⚠️ Dieser Auftrag wurde bereits einmal ersetzt.');
      return;
    }

    const currentIds = this.availableMissions.map(m => m.id);
    const candidates = this.getAvailableCandidates(currentIds);

    if (candidates.length === 0) {
      (soundFx as { playError?: () => void }).playError?.();
      this.scene.events.emit('notify', 'Keine weiteren erreichbaren Aufträge für diese Schicht verfügbar.');
      return;
    }

    if (!this.rerolledMissionIds) this.rerolledMissionIds = new Set();
    this.rerolledMissionIds.add(currentMission.id);

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    this.availableMissions[index] = {
      ...chosen,
      progress: 0,
      isCompleted: false,
      isRerolled: true
    };
    soundFx.playClick();
    this.syncActiveMission();
    this.scene.events.emit('mission_updated', this.getMissionStatus());
    this.scene.events.emit('notify', `Neuer Auftrag erhalten: ${chosen.title}`);
  }

  assignNewMission(): void {
    this.rerollMission();
  }

  restoreSavedMissions(data: SavedMissionsData | null | undefined): void {
    if (!data) return;

    this.completedMissionIds = new Set(data.completedMissionIds || []);
    this.rerolledMissionIds = new Set(data.rerolledMissionIds || []);

    const activePool = this.getMissionPool();
    if (Array.isArray(data.availableMissions) && data.availableMissions.length > 0) {
      this.availableMissions = [];
      data.availableMissions.slice(0, 3).forEach(saved => {
        if (this.completedMissionIds.has(saved.id)) return;
        const base = activePool.find(m => m.id === saved.id);
        if (base && this.isMissionReachable(base)) {
          this.availableMissions.push({
            ...base,
            progress: saved.progress || 0,
            isCompleted: !!saved.isCompleted,
            isRerolled: !!saved.isRerolled
          });
        }
      });
    } else if (data.id) {
      if (!this.completedMissionIds.has(data.id)) {
        const base = activePool.find(m => m.id === data.id);
        if (base && this.isMissionReachable(base)) {
          this.availableMissions = [{
            ...base,
            progress: data.progress || 0,
            isCompleted: !!data.isCompleted,
            isRerolled: !!data.isRerolled
          }];
        }
      }
    }

    this.ensureAvailableMissions(3);
    this.checkCurrentProgress();
    this.scene.events.emit('mission_updated', this.getMissionStatus());
  }

  resetAll(): void {
    this.completedMissionIds = new Set();
    this.rerolledMissionIds = new Set();
    this.availableMissions = [];
    this.activeMission = null;
    this.progress = 0;
    this.isCompleted = false;
    this.ensureAvailableMissions(3);
    this.checkCurrentProgress();
    this.scene.events.emit('mission_updated', this.getMissionStatus());
  }

  getMissionStatus() {
    this.syncActiveMission();
    if (!this.activeMission) return null;

    let targetText = '';
    if (this.activeMission.type === 'COLLECT_ORE') {
      targetText = `Ziel: ${this.progress}/${this.activeMission.targetCount} ${this.getMissionTargetLabel(this.activeMission)}`;
    } else if (this.activeMission.type === 'REFINE_ORE') {
      targetText = `Veredelt: ${this.progress}/${this.activeMission.targetCount} ${this.getMissionTargetLabel(this.activeMission)}`;
    } else if (this.activeMission.type === 'CRAFT_COMPONENT') {
      targetText = `Gefertigt: ${this.progress}/${this.activeMission.targetCount} ${this.getMissionTargetLabel(this.activeMission)}`;
    } else if (this.activeMission.type === 'REACH_DEPTH') {
      targetText = `Ziel: ${this.progress}/${this.activeMission.targetDepth} Meter`;
    }

    return {
      id: this.activeMission.id,
      title: this.activeMission.title,
      desc: this.activeMission.desc,
      rewardCash: this.activeMission.rewardCash,
      rewardXp: this.activeMission.rewardXp,
      rewardComp: this.activeMission.rewardComp || null,
      type: this.activeMission.type,
      targetOre: this.activeMission.targetOre,
      targetText,
      progress: this.progress,
      targetCount: this.activeMission.targetDepth || this.activeMission.targetCount,
      isCompleted: this.isCompleted
    };
  }
}
