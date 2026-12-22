import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));
vi.mock('./SoundEffects.js', () => ({
  soundFx: {
    _refuelActive: false,
    startRefuel: vi.fn(),
    stopRefuel: vi.fn(),
    playRefuelComplete: vi.fn(),
    playWeldSparks: vi.fn()
  }
}));
vi.mock('./BaseSystem.js', async () => {
  // Produktionskonstanten statt hartkodierter Kopien verwenden, damit Änderungen nicht driften.
  const { HANGAR_TIERS } = await import('../config/buildingsConfig.js');
  const { MARS_HANGAR_TIERS } = await import('../ui/modals/MarsModals.js');
  return { HANGAR_TIERS, MARS_HANGAR_TIERS };
});

import {
  REPAIR_SPOTS,
  lerp,
  createInitialRepairArmState,
  createInitialFuelArmState,
  computeDockArmGeometry,
  getMaxArmReach,
  computeRepairSpotDuration,
  computeChargeSpeed,
  computeRepairSpeed,
  checkDocking,
  updateFuelArm,
  updateRepairArm
} from './PlayerDockingArms.js';
import { soundFx } from './SoundEffects.js';
import { PLAYER_STATES } from '../config/vehicleTiers.js';
import { TILE_SIZE } from './GridSystem.js';

function createMockGraphics() {
  return {
    clear: vi.fn(),
    fillStyle: vi.fn(),
    fillRect: vi.fn(),
    fillCircle: vi.fn(),
    lineStyle: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    strokePath: vi.fn()
  };
}

function createMockPlayer(overrides: Record<string, any> = {}): any {
  const eventsEmit = vi.fn();
  const baseSystem = {
    currentPlanet: 'earth',
    hangarTier: 1,
    marsHangarTier: 1,
    buildings: [],
    marsBuildings: [],
    purchasableBuildings: [],
    getNearbyStation: vi.fn(() => null)
  };
  const player: any = {
    gx: 15,
    gy: -1,
    x: 15 * TILE_SIZE + 16,
    y: -1 * TILE_SIZE + 16,
    state: PLAYER_STATES.IDLE,
    isDocked: false,
    fuel: 30,
    maxFuel: 60,
    hull: 20,
    maxHull: 50,
    sprite: { x: 15 * TILE_SIZE + 16, y: -1 * TILE_SIZE + 16 },
    refuelBeam: createMockGraphics(),
    repairArm: createMockGraphics(),
    repairArmState: createInitialRepairArmState(),
    fuelArmState: createInitialFuelArmState(),
    scene: {
      currentPlanet: 'earth',
      baseSystem,
      cameras: { main: { worldView: { top: -100 } } },
      events: { emit: eventsEmit }
    },
    getChargeSpeed() {
      return computeChargeSpeed(this.scene.baseSystem, this.scene.currentPlanet);
    },
    getRepairSpeed() {
      return computeRepairSpeed(this.scene.baseSystem, this.scene.currentPlanet);
    },
    updateFuelArm: vi.fn(),
    updateRepairArm: vi.fn(),
    ...overrides
  };
  return player;
}

describe('PlayerDockingArms – Geometrie, Geschwindigkeiten & Kinematik', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (soundFx as any)._refuelActive = false;
  });

  it('berechnet Hangar-Dimensionen und Arm-Sockel aus Sprite oder Tier-Fallback', () => {
    const t1 = computeDockArmGeometry(null, 1);
    expect(t1.dockH).toBe(42);
    expect(t1.dockW).toBe(64);
    expect(t1.dockCenterX).toBe(15 * TILE_SIZE);
    expect(t1.fuelBaseX).toBe(Math.round(15 * TILE_SIZE - 64 * 0.32));
    expect(t1.repairBaseX).toBe(Math.round(15 * TILE_SIZE + 64 * 0.30));

    const t3 = computeDockArmGeometry(null, 3);
    expect(t3.dockH).toBe(56);
    expect(t3.dockW).toBe(88);

    const t5 = computeDockArmGeometry(null, 5);
    expect(t5.dockH).toBe(72);
    expect(t5.dockW).toBe(112);

    const fromSprite = computeDockArmGeometry({ x: 500, displayWidth: 100, displayHeight: 60 }, 1);
    expect(fromSprite.dockW).toBe(100);
    expect(fromSprite.dockH).toBe(60);
    expect(fromSprite.fuelBaseX).toBe(468);
    expect(fromSprite.repairBaseX).toBe(530);
    expect(fromSprite.fuelBaseY).toBe(-56);
  });

  it('skaliert Armreichweite, Schweißintervall und lineare Interpolation korrekt', () => {
    expect(getMaxArmReach(1, false)).toBe(85);
    expect(getMaxArmReach(3, false)).toBe(98);
    expect(getMaxArmReach(6, false)).toBe(120);
    expect(getMaxArmReach(6, true)).toBe(85);

    expect(computeRepairSpotDuration(1)).toBe(1400);
    expect(computeRepairSpotDuration(5)).toBe(960);
    expect(computeRepairSpotDuration(20)).toBe(380);

    expect(lerp(10, 20, 0.25)).toBe(12.5);
    expect(REPAIR_SPOTS).toHaveLength(6);
  });

  it('wendet Kraftwerk-Multiplikatoren auf Betankungs- und Reparaturgeschwindigkeit an', () => {
    expect(computeChargeSpeed({ hangarTier: 1, buildings: [] })).toBe(6);
    expect(computeRepairSpeed({ hangarTier: 1, buildings: [] })).toBe(12);

    const withUnbuiltPP = {
      hangarTier: 2,
      purchasableBuildings: [{ id: 'powerplant', isBuilt: false, tier: 3 }]
    };
    expect(computeChargeSpeed(withUnbuiltPP)).toBe(12);
    expect(computeRepairSpeed(withUnbuiltPP)).toBe(24);

    const withPP3 = {
      hangarTier: 2,
      purchasableBuildings: [{ id: 'powerplant', isBuilt: true, tier: 3 }]
    };
    expect(computeChargeSpeed(withPP3)).toBe(42);
    expect(computeRepairSpeed(withPP3)).toBe(72);
  });

  it('nutzt auf dem Mars die Exo-Hangar-Stufe (marsHangarTier) statt der Erd-Hangar-Stufe', () => {
    const marsBase = {
      currentPlanet: 'mars',
      hangarTier: 1,
      marsHangarTier: 3,
      purchasableBuildings: [{ id: 'powerplant', isBuilt: true, tier: 3 }]
    };
    expect(computeChargeSpeed(marsBase)).toBe(28);
    expect(computeRepairSpeed(marsBase)).toBe(56);

    const marsBaseT2 = { currentPlanet: 'mars', hangarTier: 10, marsHangarTier: 2 };
    expect(computeChargeSpeed(marsBaseT2)).toBe(14);
    expect(computeRepairSpeed(marsBaseT2)).toBe(28);

    // Erde bleibt unverändert (inkl. Kraftwerk-Multiplikator)
    const earthBase = {
      currentPlanet: 'earth',
      hangarTier: 2,
      marsHangarTier: 3,
      purchasableBuildings: [{ id: 'powerplant', isBuilt: true, tier: 3 }]
    };
    expect(computeChargeSpeed(earthBase)).toBe(42);
    expect(computeRepairSpeed(earthBase)).toBe(72);
  });

  it('betankt und repariert auf dem Mars am Exo-Hangar mit der Mars-Stufe', () => {
    const makeMarsPlayer = (marsHangarTier: number) => {
      const player = createMockPlayer({ gx: 25, gy: -1, fuel: 30, maxFuel: 60, hull: 20, maxHull: 50 });
      player.scene.currentPlanet = 'mars';
      player.scene.baseSystem.currentPlanet = 'mars';
      player.scene.baseSystem.marsHangarTier = marsHangarTier;
      player.scene.baseSystem.hangarTier = 1;
      player.fuelArmState.isDockedOnVehicle = true;
      player.repairArmState.isWelding = true;
      return player;
    };

    const marsT3 = makeMarsPlayer(3);
    checkDocking(marsT3, 1000);
    expect(marsT3.fuel).toBe(58); // 28 L/s statt 6 L/s
    expect(marsT3.hull).toBe(50); // 56 HP/s, gedeckelt auf maxHull

    const marsT1 = makeMarsPlayer(1);
    checkDocking(marsT1, 1000);
    expect(marsT1.fuel).toBe(36); // 6 L/s
    expect(marsT1.hull).toBe(32); // 12 HP/s
  });

  it('skaliert Mars-Schweißintervall und Arm-Reichweite mit marsHangarTier', () => {
    const makeMarsRepairPlayer = (marsHangarTier: number) => {
      const sprite = { x: 25 * TILE_SIZE + 16, y: -1 * TILE_SIZE + 16 };
      const player = createMockPlayer({ gx: 25, gy: -1, hull: 20, maxHull: 50, sprite });
      player.scene.currentPlanet = 'mars';
      player.scene.baseSystem.currentPlanet = 'mars';
      player.scene.baseSystem.marsHangarTier = marsHangarTier;
      player.scene.baseSystem.hangarTier = 1;
      player.repairArmState.activeWeight = 0.95;
      player.repairArmState.phase = 'traveling';
      player.repairArmState.curTipX = sprite.x + REPAIR_SPOTS[0].dx;
      player.repairArmState.curTipY = sprite.y + REPAIR_SPOTS[0].dy;
      return player;
    };

    const marsT3 = makeMarsRepairPlayer(3);
    updateRepairArm(marsT3, true, 16);
    expect(marsT3.repairArmState.phase).toBe('welding');
    updateRepairArm(marsT3, true, 1180); // computeRepairSpotDuration(3) = 1180ms
    expect(marsT3.repairArmState.phase).toBe('traveling');
    expect(marsT3.repairArmState.spotIndex).toBe(1);

    const marsT1 = makeMarsRepairPlayer(1);
    updateRepairArm(marsT1, true, 16);
    expect(marsT1.repairArmState.phase).toBe('welding');
    updateRepairArm(marsT1, true, 1180); // T1 braucht 1400ms
    expect(marsT1.repairArmState.phase).toBe('welding');
    expect(marsT1.repairArmState.spotIndex).toBe(0);
  });

  it('tankt und repariert am Oberflächen-Hangar nur im Stand mit gekoppelten Armen', () => {
    const player = createMockPlayer({ fuel: 58, maxFuel: 60, hull: 45, maxHull: 50 });
    player.fuelArmState.isDockedOnVehicle = true;
    player.repairArmState.isWelding = true;

    checkDocking(player, 1000);

    expect(player.isDocked).toBe(true);
    expect(player.fuel).toBe(60);
    expect(player.hull).toBe(50);
    expect(player.repairArmState.isWelding).toBe(false);
    expect(soundFx.playRefuelComplete).toHaveBeenCalledTimes(1);
    expect(player.scene.events.emit).toHaveBeenCalledWith(
      'notify',
      expect.stringContaining('100%')
    );
    expect(player.updateFuelArm).toHaveBeenCalledWith(false, 1000, null);
    expect(player.updateRepairArm).toHaveBeenCalledWith(false, 1000);
  });

  it('fährt Arme während der Fahrt nicht aus und betankt an Untertage-Stationen', () => {
    const movingPlayer = createMockPlayer({ state: PLAYER_STATES.MOVING });
    checkDocking(movingPlayer, 100);
    expect(movingPlayer.updateFuelArm).toHaveBeenCalledWith(false, 100, null);
    expect(movingPlayer.updateRepairArm).toHaveBeenCalledWith(false, 100);

    const station = { type: 'fuel', isBuilt: true, gx: 20, gy: 40 };
    const undergroundPlayer = createMockPlayer({
      gx: 20,
      gy: 40,
      fuel: 40,
      maxFuel: 60
    });
    undergroundPlayer.scene.baseSystem.getNearbyStation = vi.fn(() => station);
    undergroundPlayer.fuelArmState.activeWeight = 0.9;

    checkDocking(undergroundPlayer, 500);

    expect(undergroundPlayer.isDocked).toBe(false);
    expect(undergroundPlayer.fuel).toBe(46); // 12 L/s * 0.5s
    expect(undergroundPlayer.updateFuelArm).toHaveBeenCalledWith(true, 500, {
      x: 20 * TILE_SIZE + 16,
      y: 40 * TILE_SIZE - 4
    });
    expect(undergroundPlayer.updateRepairArm).toHaveBeenCalledWith(false, 500);
  });

  it('fährt Arme auf dem Mars am Exo-Hangar aus und wechselt Schweißpunkte nach Ablauf des Timers', () => {
    const marsPlayer = createMockPlayer({ gx: 25, gy: -1, hull: 20, maxHull: 50 });
    marsPlayer.scene.currentPlanet = 'mars';
    marsPlayer.scene.baseSystem.currentPlanet = 'mars';
    marsPlayer.scene.baseSystem.marsHangarTier = 3;
    marsPlayer.scene.baseSystem.hangarTier = 1;
    marsPlayer.sprite = { x: 25 * TILE_SIZE + 16, y: -1 * TILE_SIZE + 16 };
    marsPlayer.fuelArmState.activeWeight = 0;
    marsPlayer.repairArmState.activeWeight = 0.7;

    updateFuelArm(marsPlayer, true, 16, null);
    updateRepairArm(marsPlayer, true, 16);

    expect(marsPlayer.fuelArmState.activeWeight).toBeGreaterThan(0);
    expect(marsPlayer.repairArmState.activeWeight).toBeGreaterThan(0.7);

    const earthPlayer = createMockPlayer({ hull: 20, maxHull: 50 });
    const spot0 = REPAIR_SPOTS[0];
    earthPlayer.repairArmState.activeWeight = 0.95;
    earthPlayer.repairArmState.curTipX = earthPlayer.sprite.x + spot0.dx;
    earthPlayer.repairArmState.curTipY = earthPlayer.sprite.y + spot0.dy;
    earthPlayer.repairArmState.phase = 'traveling';

    // Erster Tick erreicht den Punkt -> wechselt auf 'welding'
    updateRepairArm(earthPlayer, true, 16);
    expect(earthPlayer.repairArmState.phase).toBe('welding');
    expect(earthPlayer.repairArmState.isWelding).toBe(true);

    // Nach Ablauf von 1400ms (Hangar T1) -> wechselt auf nächsten Schweißpunkt
    updateRepairArm(earthPlayer, true, 1400);
    expect(earthPlayer.repairArmState.phase).toBe('traveling');
    expect(earthPlayer.repairArmState.spotIndex).toBe(1);
    expect(earthPlayer.repairArmState.isWelding).toBe(false);
  });

  it('löscht veraltete Docking-/Schweiß-Flags bei Mars- und Off-Screen-Early-Returns', () => {
    const marsPlayer = createMockPlayer();
    marsPlayer.scene.currentPlanet = 'mars';
    marsPlayer.fuelArmState.activeWeight = 0.9;
    marsPlayer.fuelArmState.isDockedOnVehicle = true;
    marsPlayer.repairArmState.activeWeight = 0.9;
    marsPlayer.repairArmState.isWelding = true;
    marsPlayer.repairArmState.phase = 'welding';

    updateFuelArm(marsPlayer, true, 16, null);
    updateRepairArm(marsPlayer, true, 16);

    expect(marsPlayer.fuelArmState.isDockedOnVehicle).toBe(false);
    expect(marsPlayer.fuelArmState.activeWeight).toBeLessThan(0.9);
    expect(marsPlayer.repairArmState.isWelding).toBe(false);
    expect(marsPlayer.repairArmState.phase).toBe('traveling');

    const offscreenPlayer = createMockPlayer({ gy: 100 });
    offscreenPlayer.scene.cameras.main.worldView.top = 500;
    offscreenPlayer.fuelArmState.activeWeight = 0.9;
    offscreenPlayer.fuelArmState.isDockedOnVehicle = true;
    offscreenPlayer.repairArmState.activeWeight = 0.9;
    offscreenPlayer.repairArmState.isWelding = true;
    offscreenPlayer.repairArmState.phase = 'welding';

    updateFuelArm(offscreenPlayer, true, 16, null);
    updateRepairArm(offscreenPlayer, true, 16);

    expect(offscreenPlayer.fuelArmState.isDockedOnVehicle).toBe(false);
    expect(offscreenPlayer.fuelArmState.activeWeight).toBe(0);
    expect(offscreenPlayer.repairArmState.isWelding).toBe(false);
    expect(offscreenPlayer.repairArmState.phase).toBe('traveling');
  });

  it('betankt/repariert auf dem Mars nicht über veraltete Flags am Erd-Hangar', () => {
    const marsPlayer = createMockPlayer({ gx: 15, gy: -1, fuel: 30, maxFuel: 60, hull: 20, maxHull: 50 });
    marsPlayer.scene.currentPlanet = 'mars';
    marsPlayer.fuelArmState.isDockedOnVehicle = true;
    marsPlayer.repairArmState.isWelding = true;

    checkDocking(marsPlayer, 1000);

    expect(marsPlayer.fuel).toBe(30);
    expect(marsPlayer.hull).toBe(20);
  });
});
