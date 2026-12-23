import { describe, it, expect, vi } from 'vitest';

vi.mock('./SoundEffects.js', () => ({
  soundFx: { playClick: vi.fn(), playPurchase: vi.fn(), playNotify: vi.fn(), playOreCollect: vi.fn(), playError: vi.fn() }
}));
vi.mock('./Haptics.js', () => ({
  haptics: { mine: vi.fn(), light: vi.fn() }
}));

import { MissionSystem, MISSION_POOL, MARS_MISSION_POOL, type MissionSceneLike, type MissionPlayerLike } from './MissionSystem.js';

function createMockSceneAndPlayer(overrides: {
  level?: number;
  highestDepthReached?: number;
  depthMeters?: number;
  discoveredOres?: string[];
  planet?: string;
} = {}): { scene: MissionSceneLike; player: MissionPlayerLike } {
  const listeners = new Map<string, Array<(...args: any[]) => void>>();
  const events = {
    on: (name: string, fn: (...args: any[]) => void) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name)!.push(fn);
    },
    emit: (name: string, ...args: any[]) => {
      (listeners.get(name) || []).forEach(fn => fn(...args));
    }
  };
  const discovered = new Set(overrides.discoveredOres || ['coal', 'copper']);
  const player: MissionPlayerLike = {
    level: overrides.level ?? 1,
    cash: 0,
    highestDepthReached: overrides.highestDepthReached ?? 10,
    depthMeters: overrides.depthMeters ?? 0,
    stats: {},
    components: {},
    isOreDiscovered: (ore: string) => discovered.has(ore),
    addXp: vi.fn()
  };
  const scene: MissionSceneLike = {
    currentPlanet: overrides.planet || 'earth',
    events
  };
  return { scene, player };
}

describe('MissionSystem – Auftragsvergabe, Fortschritt & Belohnung', () => {
  it('vergibt initial bis zu 3 erreichbare Stufe-1-Aufträge ohne Spoiler', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 10, discoveredOres: ['coal'] });
    const ms = new MissionSystem(scene, player);

    expect(ms.availableMissions.length).toBeGreaterThan(0);
    expect(ms.availableMissions.length).toBeLessThanOrEqual(3);
    for (const m of ms.availableMissions) {
      expect(m.minLevel || 1).toBeLessThanOrEqual(1);
    }
  });

  it('zählt Erz-Aufträge bei ore_collected hoch und schließt sie mit Belohnung ab', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 5, discoveredOres: ['coal'] });
    const ms = new MissionSystem(scene, player);
    const oreMission = ms.availableMissions.find(m => m.type === 'COLLECT_ORE')!;
    expect(oreMission).toBeDefined();

    for (let i = 0; i < (oreMission.targetCount || 0); i++) {
      scene.events.emit('ore_collected', oreMission.targetOre);
    }
    expect(oreMission.isCompleted).toBe(true);

    const claimed = ms.claimReward(oreMission.id);
    expect(claimed).toBe(true);
    expect(player.cash).toBe(oreMission.rewardCash);
    expect(player.addXp).toHaveBeenCalledWith(oreMission.rewardXp);
    expect(ms.completedMissionIds.has(oreMission.id)).toBe(true);
    expect(ms.availableMissions.some(m => m.id === oreMission.id)).toBe(false);
  });

  it('schließt Tiefen-Aufträge bei depth_changed ab', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 15, discoveredOres: ['coal', 'copper'] });
    const ms = new MissionSystem(scene, player);
    ms.availableMissions = [{
      id: 'depth_pioneer_1',
      title: 'Tiefenbohrung I',
      desc: 'Test',
      type: 'REACH_DEPTH',
      targetDepth: 25,
      rewardCash: 260,
      rewardXp: 180,
      minLevel: 1,
      progress: 0,
      isCompleted: false
    }];

    player.depthMeters = 25;
    player.highestDepthReached = 25;
    scene.events.emit('depth_changed', 25);

    expect(ms.availableMissions[0].isCompleted).toBe(true);
  });

  it('erlaubt Reroll höchstens 1x pro Auftrag', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 45, discoveredOres: ['coal', 'copper', 'iron'] });
    const ms = new MissionSystem(scene, player);
    const target = ms.availableMissions.find(m => !m.isCompleted);
    expect(target).toBeDefined();
    expect(ms.canRerollMission(target)).toBe(true);

    ms.rerollMission(target!.id);
    const replacement = ms.availableMissions.find(m => m.isRerolled);
    expect(replacement).toBeDefined();
    expect(replacement!.id).not.toBe(target!.id);
    expect(ms.canRerollMission(replacement)).toBe(false);
  });

  it('wechselt auf dem Mars sauber auf den MARS_MISSION_POOL', () => {
    const { scene, player } = createMockSceneAndPlayer({ planet: 'mars', level: 11, highestDepthReached: 80, discoveredOres: ['basalt', 'andesit'] });
    const ms = new MissionSystem(scene, player);
    expect(ms.getMissionPool()).toBe(MARS_MISSION_POOL);
    expect(ms.availableMissions.length).toBeGreaterThan(0);
    expect(ms.availableMissions.every(m => m.id.startsWith('mars_'))).toBe(true);
  });

  it('rerollt standardmäßig keine abgeschlossenen Verträge und ersetzt den offenen Auftrag', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 45, discoveredOres: ['coal', 'copper', 'iron'] });
    const ms = new MissionSystem(scene, player);
    const pool = ms.getMissionPool().filter(m => ms.isMissionReachable(m));
    expect(pool.length).toBeGreaterThanOrEqual(3);

    const completed = { ...pool[0], progress: 0, isCompleted: true, isRerolled: false };
    const open = { ...pool[1], progress: 0, isCompleted: false, isRerolled: false };
    ms.availableMissions = [completed, open];
    ms.syncActiveMission();

    expect(ms.canRerollMission(completed)).toBe(false);
    ms.rerollMission(completed.id);
    expect(ms.availableMissions[0].id).toBe(completed.id);
    expect(ms.availableMissions[0].isCompleted).toBe(true);
    expect(ms.rerolledMissionIds.has(completed.id)).toBe(false);

    ms.assignNewMission();
    expect(ms.availableMissions[0].id).toBe(completed.id);
    expect(ms.availableMissions[0].isCompleted).toBe(true);
    expect(ms.rerolledMissionIds.has(open.id)).toBe(true);
    expect(ms.availableMissions[1].id).not.toBe(open.id);
    expect(ms.availableMissions[1].isRerolled).toBe(true);
  });

  it('nimmt einmal ersetzte Verträge nicht wieder als frische Kandidaten in den Pool auf', () => {
    const { scene, player } = createMockSceneAndPlayer({ level: 1, highestDepthReached: 45, discoveredOres: ['coal', 'copper', 'iron'] });
    const ms = new MissionSystem(scene, player);
    const target = ms.availableMissions.find(m => !m.isCompleted);
    expect(target).toBeDefined();
    const originalId = target!.id;

    ms.rerollMission(originalId);

    expect(ms.rerolledMissionIds.has(originalId)).toBe(true);
    expect(ms.getAvailableCandidates().some(m => m.id === originalId)).toBe(false);
    // Auch nach einem weiteren Board-Refill bleibt der ersetzte Vertrag ausgeschlossen.
    ms.ensureAvailableMissions(3);
    expect(ms.availableMissions.some(m => m.id === originalId)).toBe(false);
  });

  it('unterstützt REFINE_ORE- und CRAFT_COMPONENT-Aufträge inklusive minMachineTier-Prüfung und Events', () => {
    const { scene, player } = createMockSceneAndPlayer({
      level: 3,
      highestDepthReached: 180,
      discoveredOres: ['coal', 'copper', 'iron', 'tin', 'silver']
    });
    scene.baseSystem = { currentPlanet: 'earth', refinery: { machineTier: 1 } };
    const ms = new MissionSystem(scene, player);

    const refineCopper = MISSION_POOL.find(m => m.id === 'refine_copper_bars')!;
    const craftTubes = MISSION_POOL.find(m => m.id === 'craft_iron_tubes')!;
    const craftCoils = MISSION_POOL.find(m => m.id === 'craft_silver_coils')!;

    expect(ms.isMissionReachable(refineCopper)).toBe(true);
    expect(ms.isMissionReachable(craftTubes)).toBe(true);
    // Silber-Spulen brauchen Industriemaschine Stufe 2 -> bei Stufe 1 gesperrt
    expect(ms.isMissionReachable(craftCoils)).toBe(false);
    (scene.baseSystem as any).refinery.machineTier = 2;
    expect(ms.isMissionReachable(craftCoils)).toBe(true);

    ms.availableMissions = [
      { ...refineCopper, progress: 0, isCompleted: false },
      { ...craftTubes, progress: 0, isCompleted: false }
    ];
    ms.syncActiveMission();

    scene.events.emit('item_refined', 'bar_copper');
    scene.events.emit('item_refined', 'bar_copper');
    expect(ms.availableMissions[0].progress).toBe(2);
    expect(ms.availableMissions[0].isCompleted).toBe(false);
    expect(ms.getMissionStatus()?.targetText).toContain('2/3');

    scene.events.emit('item_refined', 'bar_copper');
    expect(ms.availableMissions[0].isCompleted).toBe(true);

    scene.events.emit('item_crafted', 'iron_tube');
    scene.events.emit('item_crafted', 'iron_tube');
    expect(ms.availableMissions[1].isCompleted).toBe(true);
  });
});
