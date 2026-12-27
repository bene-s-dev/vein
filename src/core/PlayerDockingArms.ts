/**
 * PlayerDockingArms.ts
 * Oberflächen- & Untertage-Docking, Betankungs-/Reparatur-Geschwindigkeit
 * sowie Kinematik und Rendering der Roboterarme (Treibstoff-Ausleger & Schweißarm).
 */

import { TILE_SIZE } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { HANGAR_TIERS, MARS_HANGAR_TIERS } from './BaseSystem.js';
import { PLAYER_STATES } from '../config/vehicleTiers.js';
import type { Player } from './Player.js';

export interface RepairArmState {
  curTipX: number;
  curTipY: number;
  curMidX: number;
  curMidY: number;
  activeWeight: number;
  spotIndex: number;
  phase: 'traveling' | 'welding';
  timer: number;
  isWelding: boolean;
  lastSoundTime: number;
  isParkedDrawn?: boolean;
  lastBaseX?: number;
  lastBaseY?: number;
}

export interface FuelArmState {
  curTipX: number;
  curTipY: number;
  curMidX: number;
  curMidY: number;
  activeWeight: number;
  lastBaseX: number;
  lastBaseY: number;
  isParkedDrawn: boolean;
  isDockedOnVehicle?: boolean;
}

export interface RepairSpot {
  dx: number;
  dy: number;
}

export interface DockArmGeometry {
  dockH: number;
  dockW: number;
  dockCenterX: number;
  fuelBaseX: number;
  fuelBaseY: number;
  repairBaseX: number;
  repairBaseY: number;
}

/** 6 markante Schweißpunkte am Fahrzeug (statt kontinuierlichem Schleifen). */
export const REPAIR_SPOTS: readonly RepairSpot[] = [
  { dx: -12, dy:  1 }, // 1. Bohrkopf / Spitze vorne
  { dx:  -7, dy:  7 }, // 2. Fahrwerk / vordere Kette
  { dx:  -1, dy: -9 }, // 3. Cockpit-Dach / Panzerung
  { dx:   4, dy: -4 }, // 4. Motorblock / Mitte
  { dx:  11, dy: -7 }, // 5. Heck-Spoiler / Auspuff
  { dx:  10, dy:  7 }  // 6. Hintere Kette / Aufhängung
];

/** Lineare Interpolation (äquivalent zu Phaser.Math.Linear). */
export function lerp(a: number, b: number, t: number): number {
  return (b - a) * t + a;
}

export function createInitialRepairArmState(): RepairArmState {
  return {
    curTipX: 15 * TILE_SIZE + 32 - 8,
    curTipY: -30 + 20,
    curMidX: 15 * TILE_SIZE + 32 - 16,
    curMidY: -30 + 8,
    activeWeight: 0, // 0 = geparkt, 1 = voll am Fahrzeug
    spotIndex: 0,
    phase: 'traveling', // 'traveling' | 'welding'
    timer: 0,
    isWelding: false,
    lastSoundTime: 0
  };
}

export function createInitialFuelArmState(): FuelArmState {
  return {
    curTipX: 15 * TILE_SIZE - 36 + 6,
    curTipY: -28 + 20,
    curMidX: 15 * TILE_SIZE - 36 + 14,
    curMidY: -28 + 8,
    activeWeight: 0, // 0 = geparkt, 1 = voll am Fahrzeug
    lastBaseX: 15 * TILE_SIZE - 36,
    lastBaseY: -28,
    isParkedDrawn: false
  };
}

/** Berechnet Hangar-Dimensionen und Sockelpositionen beider Roboterarme. */
export function computeDockArmGeometry(
  dockSprite: { x: number; displayWidth: number; displayHeight: number } | null | undefined,
  hangarTier: number,
  fallbackGx = 15
): DockArmGeometry {
  let dockH = 42;
  let dockW = 64;
  if (dockSprite && dockSprite.displayHeight > 10) {
    dockH = dockSprite.displayHeight;
    dockW = dockSprite.displayWidth;
  } else if (hangarTier > 4) {
    dockH = 72;
    dockW = 112;
  } else if (hangarTier > 1) {
    dockH = 56;
    dockW = 88;
  }

  const dockCenterX = dockSprite ? dockSprite.x : (fallbackGx * TILE_SIZE);
  return {
    dockH,
    dockW,
    dockCenterX,
    fuelBaseX: Math.round(dockCenterX - dockW * 0.32),
    fuelBaseY: Math.round(-dockH + 4),
    repairBaseX: Math.round(dockCenterX + dockW * 0.30),
    repairBaseY: Math.round(-dockH + 4)
  };
}

/**
 * Maximale optische Ausladung des 2-Segment-Roboterarms:
 * T1 (oder Untertage-Pumpe): ~85px (reicht für gx=13..17)
 * T2-4: ~98px
 * T5+: ~120px
 */
export function getMaxArmReach(hangarTier: number, isCustomPump = false): number {
  if (isCustomPump) return 85;
  return hangarTier === 1 ? 85 : (hangarTier <= 4 ? 98 : 120);
}

/** Schweißintervall pro Punkt in ms, skaliert mit der Hangar-Stufe. */
export function computeRepairSpotDuration(hangarTier: number): number {
  return Math.max(380, 1400 - (hangarTier - 1) * 110);
}

/** Ermittelt, ob die aktive Basis auf dem Mars liegt. */
export function isMarsBase(baseSys: any, planetOverride?: string): boolean {
  return planetOverride === 'mars'
    || baseSys?.currentPlanet === 'mars'
    || baseSys?.scene?.currentPlanet === 'mars';
}

/** Liefert die Hangar-Stufe des aktiven Planeten (Erde: hangarTier, Mars: marsHangarTier). */
export function getActiveHangarTier(baseSys: any, planetOverride?: string): number {
  if (isMarsBase(baseSys, planetOverride)) {
    return Math.max(1, Math.min(MARS_HANGAR_TIERS.length, Number(baseSys?.marsHangarTier) || 1));
  }
  return Math.max(1, Math.min(HANGAR_TIERS.length, Number(baseSys?.hangarTier) || 1));
}

/** Berechnet die Betankungsgeschwindigkeit am Hangar (rein über die Hangar-Stufe). */
export function computeChargeSpeed(baseSys: any, planetOverride?: string): number {
  if (isMarsBase(baseSys, planetOverride)) {
    const marsTier = getActiveHangarTier(baseSys, planetOverride);
    const marsData = MARS_HANGAR_TIERS[marsTier - 1] || MARS_HANGAR_TIERS[0];
    return marsData?.fuelSpeed || 6;
  }

  const tier = getActiveHangarTier(baseSys, planetOverride);
  const tierData = HANGAR_TIERS[tier - 1] || HANGAR_TIERS[0];
  return tierData.fuelSpeed || 6;
}

/** Berechnet die Reparaturgeschwindigkeit am Hangar (rein über die Hangar-Stufe). */
export function computeRepairSpeed(baseSys: any, planetOverride?: string): number {
  if (isMarsBase(baseSys, planetOverride)) {
    const marsTier = getActiveHangarTier(baseSys, planetOverride);
    const marsData = MARS_HANGAR_TIERS[marsTier - 1] || MARS_HANGAR_TIERS[0];
    return marsData?.repairSpeed || 12;
  }

  const tier = getActiveHangarTier(baseSys, planetOverride);
  const tierData = HANGAR_TIERS[tier - 1] || HANGAR_TIERS[0];
  return tierData.repairSpeed || 12;
}

export function checkDocking(player: Player, delta: number): void {
  if (player.scene?.isCutsceneActive || player.scene?.isRescueCutsceneActive || (player.sprite && player.sprite.visible === false)) {
    if (player.repairArm) player.repairArm.clear();
    if (player.refuelBeam) player.refuelBeam.clear();
    if (player.repairArmState) {
      player.repairArmState.isWelding = false;
      player.repairArmState.activeWeight = 0;
      player.repairArmState.isParkedDrawn = false;
    }
    if (player.fuelArmState) {
      player.fuelArmState.activeWeight = 0;
      player.fuelArmState.isParkedDrawn = false;
    }
    return;
  }

  // Sobald sich der Spieler an der Oberfläche befindet (gy <= -1)
  const isAtSurface = (player.gy <= -1);
  const isMarsSurface = isMarsBase(player.scene?.baseSystem, player.scene?.currentPlanet);
  const isNearHangar = isAtSurface && (isMarsSurface
    ? (player.gx >= 23 && player.gx <= 27)
    : (player.gx >= 13 && player.gx <= 17));
  const isVehicleStationary = (player.state !== PLAYER_STATES.MOVING && player.state !== PLAYER_STATES.FLYING);
  const isParkedAtHangar = isNearHangar && isVehicleStationary;

  // Untertage: gezielt gebaute Tankanlage in der Nähe suchen (auch wenn direkt gegenüber ein Förder-Schacht steht!)
  const baseSys = player.scene?.baseSystem;
  const activePlanet = isMarsSurface ? 'mars' : 'earth';
  let fuelStation: any = null;
  if (!isAtSurface && baseSys) {
    if (Array.isArray(baseSys.subsurfaceStations) && baseSys.subsurfaceStations.length > 0) {
      let bestFuelDist = 2.5;
      for (const st of baseSys.subsurfaceStations) {
        if (!st || !st.isBuilt) continue;
        if (st.type !== 'fuel' && st.type !== 'geothermal') continue;
        const stPlanet = st.planet === 'mars' ? 'mars' : 'earth';
        if (stPlanet !== activePlanet) continue;
        const d = Math.hypot((st.gx || 0) - player.gx, (st.gy || 0) - player.gy);
        if (d <= bestFuelDist) {
          bestFuelDist = d;
          fuelStation = st;
        }
      }
    }
    if (!fuelStation && typeof baseSys.getNearbyStation === 'function') {
      const nearby = baseSys.getNearbyStation(player.gx, player.gy, 2.5);
      if (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal') && nearby.isBuilt) {
        fuelStation = nearby;
      }
    }
  }
  const isUndergroundFuel = !!fuelStation;
  const isParkedAtUndergroundFuel = isUndergroundFuel && isVehicleStationary;

  if (isAtSurface) {
    if (!player.isDocked) {
      player.isDocked = true;
    }

    // Rumpfreparatur: Nur wenn der Roboterarm den Bohrer optisch erreicht und aktiv schweißt
    const isRepairWelding = isParkedAtHangar && player.repairArmState && player.repairArmState.isWelding;
    if (isRepairWelding && player.hull < player.maxHull) {
      const repairSpeed = player.getRepairSpeed();
      player.hull = Math.min(player.maxHull, player.hull + (delta / 1000) * repairSpeed);
      if (player.hull >= player.maxHull - 0.05) {
        player.hull = player.maxHull;
        if (player.repairArmState) player.repairArmState.isWelding = false;
      }
    }

    // Betankung über Kabel am Hangar (erst wenn die Düse physisch am Fahrzeug eingerastet ist)
    const isFuelReady = isParkedAtHangar && player.fuelArmState && player.fuelArmState.isDockedOnVehicle;
    const chargeSpeed = player.getChargeSpeed();
    const wasFuelFull = player.fuel >= player.maxFuel;

    if (isFuelReady && player.fuel < player.maxFuel) {
      player.fuel = Math.min(player.maxFuel, player.fuel + (delta / 1000) * chargeSpeed);
      if (player.fuel >= player.maxFuel - 0.05) {
        player.fuel = player.maxFuel;
      }

      // Tank-Sound aktivieren, solange aktiv Treibstoff fließt
      if (soundFx && !soundFx._refuelActive && soundFx.startRefuel) {
        soundFx.startRefuel();
      }

      // Wenn das Tanken gerade fertiggestellt wurde
      if (player.fuel >= player.maxFuel && !wasFuelFull) {
        if (soundFx) {
          if (soundFx.stopRefuel) soundFx.stopRefuel();
          if (soundFx.playRefuelComplete) soundFx.playRefuelComplete();
        }
        // Falls Hülle nahezu fertig repariert ist, zusammen abschließen
        if (player.hull >= player.maxHull - 2.0) {
          player.hull = player.maxHull;
          if (player.repairArmState) player.repairArmState.isWelding = false;
        }
        player.scene.events.emit('notify', '⛽ Treibstoff-Tank vollständig aufgeladen (100%)');
      }
    } else {
      // Nicht am Tanken oder Tank bereits voll: Tank-Sound sofort beenden!
      if (soundFx && soundFx._refuelActive && soundFx.stopRefuel && !isParkedAtUndergroundFuel) {
        soundFx.stopRefuel();
      }
    }
  } else {
    if (player.isDocked) {
      player.isDocked = false;
    }
    if (!isParkedAtUndergroundFuel && soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
  }

  // Untertage-Tankanlage: Betankung über den mechanischen Tankarm
  if (isParkedAtUndergroundFuel) {
    const isUndergroundFuelReady = player.fuelArmState && player.fuelArmState.activeWeight > 0.8;
    const undergroundChargeSpeed = 12; // 12 L/s Durchfluss
    const wasFuelFull = player.fuel >= player.maxFuel;

    if (isUndergroundFuelReady && player.fuel < player.maxFuel) {
      player.fuel = Math.min(player.maxFuel, player.fuel + (delta / 1000) * undergroundChargeSpeed);
      if (player.fuel >= player.maxFuel - 0.05) {
        player.fuel = player.maxFuel;
      }

      if (soundFx && !soundFx._refuelActive && soundFx.startRefuel) {
        soundFx.startRefuel();
      }

      if (player.fuel >= player.maxFuel && !wasFuelFull) {
        if (soundFx) {
          if (soundFx.stopRefuel) soundFx.stopRefuel();
          if (soundFx.playRefuelComplete) soundFx.playRefuelComplete();
        }
        player.scene.events.emit('notify', '⛽ Untertage-Tankanlage: Treibstoff-Tank vollständig aufgeladen (100%)');
      }
    } else if (player.fuel >= player.maxFuel) {
      if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
        soundFx.stopRefuel();
      }
    }
  }

  // Beide Roboterarme fahren nur aus, solange das Fahrzeug am Hangar bzw. an der Station STEHT und Treibstoff benötigt
  const shouldDeployFuel = (isParkedAtHangar || isParkedAtUndergroundFuel) && (player.fuel < player.maxFuel);
  const shouldDeployRepair = isParkedAtHangar && (player.hull < player.maxHull);

  if (!shouldDeployFuel && soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
    soundFx.stopRefuel();
  }

  const customPumpBase = (isParkedAtUndergroundFuel && fuelStation) ? {
    x: fuelStation.gx * TILE_SIZE + 16,
    y: fuelStation.gy * TILE_SIZE - 4
  } : null;

  player.updateFuelArm(shouldDeployFuel, delta, customPumpBase);
  player.updateRepairArm(shouldDeployRepair, delta);
}

export function updateFuelArm(
  player: Player,
  shouldDeploy: boolean,
  delta: number,
  customPumpBase: { x: number; y: number } | null = null
): void {
  if (!player.refuelBeam) {
    if (player.fuelArmState) {
      player.fuelArmState.activeWeight = 0;
      player.fuelArmState.isDockedOnVehicle = false;
    }
    return;
  }

  const cam = player.scene?.cameras?.main;
  const isSurfaceInView = (player.gy <= 6) || (cam && cam.worldView && cam.worldView.top <= 10);
  if (!isSurfaceInView && !customPumpBase) {
    if (player.fuelArmState) {
      player.fuelArmState.activeWeight = 0;
      player.fuelArmState.isDockedOnVehicle = false;
      player.fuelArmState.isParkedDrawn = true;
    }
    player.refuelBeam.clear();
    return;
  }

  // Sockelkoordinaten exakt an die tatsächliche Hangar-Größe & Dachkante binden:
  const baseSys = player.scene?.baseSystem;
  const onMars = isMarsBase(baseSys, player.scene?.currentPlanet);
  const dockBuilding = onMars
    ? baseSys?.marsBuildings?.find((b: any) => b.id === 'mars_hangar')
    : baseSys?.buildings?.find((b: any) => b.id === 'dock');
  const dockSprite = dockBuilding?.sprite;
  const hTier = getActiveHangarTier(baseSys, player.scene?.currentPlanet);
  const geom = computeDockArmGeometry(dockSprite, hTier, onMars ? 25 : 15);

  const pumpBaseX = customPumpBase ? customPumpBase.x : geom.fuelBaseX;
  const pumpBaseY = customPumpBase ? customPumpBase.y : geom.fuelBaseY;

  if (!player.fuelArmState) {
    player.fuelArmState = {
      curTipX: pumpBaseX + 4,
      curTipY: pumpBaseY + 12,
      curMidX: pumpBaseX + 8,
      curMidY: pumpBaseY + 6,
      activeWeight: 0,
      isParkedDrawn: false,
      lastBaseX: pumpBaseX,
      lastBaseY: pumpBaseY
    };
  }

  // Bei Wechsel der Station oder Hangar-Upgrade Sockelpositionen synchronisieren
  const baseDist = Math.hypot(
    (player.fuelArmState.lastBaseX != null ? player.fuelArmState.lastBaseX : pumpBaseX) - pumpBaseX,
    (player.fuelArmState.lastBaseY != null ? player.fuelArmState.lastBaseY : pumpBaseY) - pumpBaseY
  );
  if (baseDist > 10) {
    player.fuelArmState.curTipX = pumpBaseX + 4;
    player.fuelArmState.curTipY = pumpBaseY + 12;
    player.fuelArmState.curMidX = pumpBaseX + 8;
    player.fuelArmState.curMidY = pumpBaseY + 6;
    player.fuelArmState.activeWeight = 0;
    player.fuelArmState.isDockedOnVehicle = false;
    player.fuelArmState.lastBaseX = pumpBaseX;
    player.fuelArmState.lastBaseY = pumpBaseY;
    player.fuelArmState.isParkedDrawn = false;
  }

  if (!shouldDeploy) {
    if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
  }

  player.refuelBeam.clear();

  const now = Date.now();
  const dt = Math.min(0.05, (delta || 16) / 1000);

  // Park-Position an der Tanksäule (Arm sauber angeklappt, oberhalb des Bodens bei y <= -14)
  const parkTipX = pumpBaseX + 4;
  const parkTipY = pumpBaseY + 14;
  const parkMidX = pumpBaseX + 10;
  const parkMidY = pumpBaseY + 6;

  // Zielposition: Wenn aktiv am Fahrzeug
  let targetTipX, targetTipY, targetMidX, targetMidY;
  let isWithinReach = false;

  const maxFuelArmReach = getMaxArmReach(hTier, !!customPumpBase);

  if (shouldDeploy) {
    let portX, portY;
    if (customPumpBase) {
      const vehX = player.sprite ? player.sprite.x : (player.gx * TILE_SIZE + 16);
      const vehY = player.sprite ? player.sprite.y : (player.gy * TILE_SIZE + 16);
      const sideOffset = vehX >= pumpBaseX ? -12 : 12;
      portX = vehX + sideOffset;
      portY = vehY - 4;
    } else {
      const vehX = player.sprite ? player.sprite.x : (player.gx * TILE_SIZE + 16);
      const vehY = player.sprite ? player.sprite.y : (player.gy * TILE_SIZE + 16);
      portX = vehX - 12;
      portY = vehY - 4;
    }

    // Optische Distanz vom Sockel zum Tankanschluss am Bohrer
    const distToPortFromBase = Math.hypot(portX - pumpBaseX, portY - pumpBaseY);
    isWithinReach = distToPortFromBase <= maxFuelArmReach;

    if (isWithinReach) {
      targetTipX = portX;
      targetTipY = portY;
      targetMidX = (pumpBaseX + targetTipX) / 2 - 3;
      targetMidY = Math.min(pumpBaseY, targetTipY) - 14;

      const deploySpeed = customPumpBase ? 4.5 : (3.5 + hTier * 0.7);
      player.fuelArmState.activeWeight = lerp(player.fuelArmState.activeWeight, 1.0, dt * deploySpeed);
    } else {
      // Zu weit weg: Arm bleibt eingeklappt an der Tanksäule geparkt!
      targetTipX = parkTipX;
      targetTipY = parkTipY;
      targetMidX = parkMidX;
      targetMidY = parkMidY;

      const deploySpeed = 4.5;
      player.fuelArmState.activeWeight = lerp(player.fuelArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
    }
  } else {
    // Wenn Tank voll oder Auto weiterfährt: Sofort zur Parkposition zurückfahren!
    targetTipX = parkTipX;
    targetTipY = parkTipY;
    targetMidX = parkMidX;
    targetMidY = parkMidY;

    const deploySpeed = 4.5;
    player.fuelArmState.activeWeight = lerp(player.fuelArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
  }

  // Sanftes Nachführen der Gelenke (kinematisches Nachziehen, kein Springen oder Strecken)
  const lerpSpeed = 6.0;
  player.fuelArmState.curTipX = lerp(player.fuelArmState.curTipX, targetTipX, dt * lerpSpeed);
  player.fuelArmState.curTipY = lerp(player.fuelArmState.curTipY, targetTipY, dt * lerpSpeed);
  player.fuelArmState.curMidX = lerp(player.fuelArmState.curMidX, targetMidX, dt * lerpSpeed);
  player.fuelArmState.curMidY = lerp(player.fuelArmState.curMidY, targetMidY, dt * lerpSpeed);

  const curTipX = player.fuelArmState.curTipX;
  const curTipY = player.fuelArmState.curTipY;
  const curMidX = player.fuelArmState.curMidX;
  const curMidY = player.fuelArmState.curMidY;

  // Physische Verbindung erst prüfen: Nur wenn der Stutzen in Reichweite ist und die Düse dort anliegt
  const vehRefX = player.sprite ? player.sprite.x : player.gx * TILE_SIZE + 16;
  const vehRefY = player.sprite ? player.sprite.y : player.gy * TILE_SIZE + 16;
  const portRefX = shouldDeploy ? (customPumpBase ? vehRefX + (vehRefX >= pumpBaseX ? -12 : 12) : vehRefX - 12) : parkTipX;
  const portRefY = shouldDeploy ? vehRefY - 4 : parkTipY;
  const distToPort = Math.hypot(curTipX - portRefX, curTipY - portRefY);
  const isPhysicallyConnected = shouldDeploy && isWithinReach && distToPort < 7.0 && player.fuelArmState.activeWeight > 0.85;
  player.fuelArmState.isDockedOnVehicle = isPhysicallyConnected;
  const isActivelyRefueling = isPhysicallyConnected && (player.fuel < player.maxFuel);

  // 2. Sockel & Drehscheibe an der Tanksäule
  player.refuelBeam.fillStyle(0x1e293b, 1);
  player.refuelBeam.fillRect(pumpBaseX - 5, pumpBaseY - 4, 10, 8);
  player.refuelBeam.fillStyle(0xd97706, 1); // Industrie-Orange für Treibstofftechnik
  player.refuelBeam.fillCircle(pumpBaseX, pumpBaseY, 3.5);

  // 3. Ausleger-Segment 1 (von Säule zu Kniegelenk)
  player.refuelBeam.lineStyle(3.6, 0x334155, 1);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
  player.refuelBeam.lineTo(curMidX, curMidY);
  player.refuelBeam.strokePath();

  // Hydraulik-Akzentlinie auf Ausleger
  player.refuelBeam.lineStyle(1.4, 0x94a3b8, 0.9);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
  player.refuelBeam.lineTo(curMidX, curMidY);
  player.refuelBeam.strokePath();

  // 4. Knie-Gelenk
  player.refuelBeam.fillStyle(0x0f172a, 1);
  player.refuelBeam.fillCircle(curMidX, curMidY, 3.5);
  player.refuelBeam.fillStyle(isPhysicallyConnected ? 0x0284c7 : 0x64748b, 1);
  player.refuelBeam.fillCircle(curMidX, curMidY, 1.8);

  // 5. Ausleger-Segment 2 (vom Kniegelenk zum Düsenkopf)
  player.refuelBeam.lineStyle(2.8, 0x475569, 1);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(curMidX, curMidY);
  player.refuelBeam.lineTo(curTipX, curTipY);
  player.refuelBeam.strokePath();

  // Teleskopzylinder-Akzent
  player.refuelBeam.lineStyle(1.2, 0xe2e8f0, 0.85);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(curMidX, curMidY);
  player.refuelBeam.lineTo(curTipX, curTipY);
  player.refuelBeam.strokePath();

  // 6. Durchhängendes Betankungskabel (gehalten vom Auslegerarm)
  const cableDist = Math.hypot(curTipX - pumpBaseX, curTipY - pumpBaseY);
  const sag = Math.min(18, 4 + cableDist * 0.14);
  const cp1X = pumpBaseX + (curTipX - pumpBaseX) * 0.35;
  const cp1Y = Math.max(pumpBaseY, curTipY) + sag;
  const cp2X = pumpBaseX + (curTipX - pumpBaseX) * 0.70;
  const cp2Y = Math.max(pumpBaseY, curTipY) + sag;

  // Äußerer robuster Gummimantel
  player.refuelBeam.lineStyle(3.4, 0x090d16, 0.95);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
  for (let t = 0.05; t <= 1.0; t += 0.05) {
    const u = 1 - t;
    const qx = u * u * u * pumpBaseX + 3 * u * u * t * cp1X + 3 * u * t * t * cp2X + t * t * t * curTipX;
    const qy = u * u * u * pumpBaseY + 3 * u * u * t * cp1Y + 3 * u * t * t * cp2Y + t * t * t * curTipY;
    player.refuelBeam.lineTo(qx, qy);
  }
  player.refuelBeam.strokePath();

  // Betankungskabel-Ader (konstante Industriefarbe)
  const hoseColor = 0x334155;
  player.refuelBeam.lineStyle(1.8, hoseColor, 0.95);
  player.refuelBeam.beginPath();
  player.refuelBeam.moveTo(pumpBaseX, pumpBaseY);
  for (let t = 0.05; t <= 1.0; t += 0.05) {
    const u = 1 - t;
    const qx = u * u * u * pumpBaseX + 3 * u * u * t * cp1X + 3 * u * t * t * cp2X + t * t * t * curTipX;
    const qy = u * u * u * pumpBaseY + 3 * u * u * t * cp1Y + 3 * u * t * t * cp2Y + t * t * t * curTipY;
    player.refuelBeam.lineTo(qx, qy);
  }
  player.refuelBeam.strokePath();

  // 7. Betankungsdüse & Haltekopf am Ende des Arms
  player.refuelBeam.fillStyle(0x1e293b, 1);
  player.refuelBeam.fillRect(curTipX - 3, curTipY - 3, 6, 6);
  player.refuelBeam.fillStyle(0x475569, 1);
  player.refuelBeam.fillRect(curTipX - 2, curTipY - 2, 4, 4);

  // Status-LED an der Düse: Grün blinkend beim Tanken, Grün statisch beim Abkoppeln/Voll, Blau im Standby
  const ledColor = isActivelyRefueling ? 0x10b981 : (player.fuelArmState.activeWeight > 0.15 ? 0x38bdf8 : 0x0284c7);
  const ledAlpha = isActivelyRefueling ? (0.6 + 0.4 * Math.sin(now * 0.008)) : (0.4 + 0.3 * Math.sin(now * 0.003));
  player.refuelBeam.fillStyle(ledColor, ledAlpha);
  player.refuelBeam.fillCircle(curTipX, curTipY, 2.0);

  if (!shouldDeploy && player.fuelArmState.activeWeight < 0.02 && Math.abs(curTipX - parkTipX) < 1.0 && Math.abs(curTipY - parkTipY) < 1.0) {
    player.fuelArmState.isParkedDrawn = true;
  } else {
    player.fuelArmState.isParkedDrawn = false;
  }
}

export function updateRepairArm(player: Player, shouldDeploy: boolean, delta: number): void {
  if (!player.repairArm) {
    if (player.repairArmState) {
      player.repairArmState.activeWeight = 0;
      player.repairArmState.isWelding = false;
      player.repairArmState.phase = 'traveling';
    }
    return;
  }

  const cam = player.scene?.cameras?.main;
  const isSurfaceInView = (player.gy <= 6) || (cam && cam.worldView && cam.worldView.top <= 10);
  if (!isSurfaceInView) {
    if (player.repairArmState) {
      player.repairArmState.activeWeight = 0;
      player.repairArmState.isWelding = false;
      player.repairArmState.phase = 'traveling';
      player.repairArmState.timer = 0;
      player.repairArmState.isParkedDrawn = true;
    }
    player.repairArm.clear();
    return;
  }

  // Roboterarm-Sockel exakt an die tatsächliche Hangar-Größe & Dachkante binden:
  const baseSys = player.scene?.baseSystem;
  const onMars = isMarsBase(baseSys, player.scene?.currentPlanet);
  const dockBuilding = onMars
    ? baseSys?.marsBuildings?.find((b: any) => b.id === 'mars_hangar')
    : baseSys?.buildings?.find((b: any) => b.id === 'dock');
  const dockSprite = dockBuilding?.sprite;
  const hTier = getActiveHangarTier(baseSys, player.scene?.currentPlanet);
  const geom = computeDockArmGeometry(dockSprite, hTier, onMars ? 25 : 15);

  const armBaseX = geom.repairBaseX;
  const armBaseY = geom.repairBaseY;

  if (!player.repairArmState) {
    player.repairArmState = {
      curTipX: armBaseX - 6,
      curTipY: armBaseY + 12,
      curMidX: armBaseX - 12,
      curMidY: armBaseY + 5,
      activeWeight: 0,
      spotIndex: 0,
      phase: 'traveling', // 'traveling' | 'welding'
      timer: 0,
      isWelding: false,
      lastSoundTime: 0,
      isParkedDrawn: false,
      lastBaseX: armBaseX,
      lastBaseY: armBaseY
    };
  }

  // Bei Hangar-Upgrade, Planetenwechsel oder Slot-Laden Sockelpositionen sofort synchronisieren (verhindert gestreckten Arm über die Map!)
  const hadLastBase = player.repairArmState.lastBaseX != null && player.repairArmState.lastBaseY != null;
  if (!hadLastBase) {
    player.repairArmState.lastBaseX = armBaseX;
    player.repairArmState.lastBaseY = armBaseY;
  }
  const armBaseDist = Math.hypot(
    (player.repairArmState.lastBaseX ?? armBaseX) - armBaseX,
    (player.repairArmState.lastBaseY ?? armBaseY) - armBaseY
  );
  const tipDistFromBase = Math.hypot(
    player.repairArmState.curTipX - armBaseX,
    player.repairArmState.curTipY - armBaseY
  );
  if (armBaseDist > 6 || tipDistFromBase > getMaxArmReach(hTier) + 24) {
    player.repairArmState.curTipX = armBaseX - 6;
    player.repairArmState.curTipY = armBaseY + 14;
    player.repairArmState.curMidX = armBaseX - 12;
    player.repairArmState.curMidY = armBaseY + 6;
    player.repairArmState.isWelding = false;
    player.repairArmState.phase = 'traveling';
    player.repairArmState.timer = 0;
    player.repairArmState.lastBaseX = armBaseX;
    player.repairArmState.lastBaseY = armBaseY;
    player.repairArmState.isParkedDrawn = false;
  }

  if (!shouldDeploy) {
    player.repairArmState.isWelding = false;
  }

  player.repairArm.clear();

  const now = Date.now();
  const dt = Math.min(0.05, (delta || 16) / 1000);

  if (typeof player.repairArmState.spotIndex !== 'number' || isNaN(player.repairArmState.spotIndex)) {
    player.repairArmState.spotIndex = 0;
  }
  if (!player.repairArmState.phase) {
    player.repairArmState.phase = 'traveling';
  }
  if (typeof player.repairArmState.timer !== 'number' || isNaN(player.repairArmState.timer)) {
    player.repairArmState.timer = 0;
  }
  if (typeof player.repairArmState.isWelding !== 'boolean') {
    player.repairArmState.isWelding = false;
  }

  const isConnected = player.repairArmState.activeWeight > 0.75;
  const isStationary = shouldDeploy && (player.hull < player.maxHull);

  // Park-Position am Hangar-Dach (Arm sauber oberhalb des Bodens eingeklappt bei y <= -20)
  const parkTipX = armBaseX - 6;
  const parkTipY = armBaseY + 14;
  const parkMidX = armBaseX - 12;
  const parkMidY = armBaseY + 6;

  let targetTipX = parkTipX;
  let targetTipY = parkTipY;
  let targetMidX = parkMidX;
  let targetMidY = parkMidY;

  const maxRepairArmReach = getMaxArmReach(hTier, false);

  if (isStationary) {
    const vehX = player.sprite ? player.sprite.x : (player.gx * TILE_SIZE + 16);
    const vehY = player.sprite ? player.sprite.y : (player.gy * TILE_SIZE + 16);

    const spotIdx = Math.abs(player.repairArmState.spotIndex || 0) % REPAIR_SPOTS.length;
    const spot = REPAIR_SPOTS[spotIdx] || REPAIR_SPOTS[0];
    const spotX = vehX + spot.dx;
    const spotY = vehY + spot.dy;

    const distToSpotFromBase = Math.hypot(spotX - armBaseX, spotY - armBaseY);
    const isWithinReach = distToSpotFromBase <= maxRepairArmReach;

    if (isWithinReach) {
      const distToSpot = Math.hypot(player.repairArmState.curTipX - spotX, player.repairArmState.curTipY - spotY);

      if (player.repairArmState.phase === 'traveling') {
        player.repairArmState.isWelding = false;
        targetTipX = spotX;
        targetTipY = spotY;

        // Schweißen startet NUR, wenn der Arm den Punkt tatsächlich optisch erreichen kann!
        if (isConnected && distToSpot < 3.5) {
          player.repairArmState.phase = 'welding';
          player.repairArmState.timer = 0;
          player.repairArmState.isWelding = true;
        }
      } else if (player.repairArmState.phase === 'welding') {
        player.repairArmState.isWelding = true;
        player.repairArmState.timer += delta;

        // Am Punkt fixieren mit ganz feinem Schweiß-Mikrozittern (+/- 0.4px)
        const microJitterX = (Math.random() - 0.5) * 0.8;
        const microJitterY = (Math.random() - 0.5) * 0.8;
        targetTipX = spotX + microJitterX;
        targetTipY = spotY + microJitterY;

        // Schweißintervall pro Punkt an Hangar-Stufe anpassen
        const spotDuration = computeRepairSpotDuration(hTier);
        if (player.repairArmState.timer >= spotDuration) {
          player.repairArmState.spotIndex = (player.repairArmState.spotIndex + 1) % REPAIR_SPOTS.length;
          player.repairArmState.phase = 'traveling';
          player.repairArmState.timer = 0;
          player.repairArmState.isWelding = false;
        }
      }

      // Ellbogen-Gelenk kinematischer Zwischenpunkt
      targetMidX = (armBaseX + targetTipX) / 2 + 5;
      targetMidY = Math.min(armBaseY, targetTipY) - 15;

      const deploySpeed = 3.5 + hTier * 0.7;
      player.repairArmState.activeWeight = lerp(player.repairArmState.activeWeight, 1.0, dt * deploySpeed);
    } else {
      // Außer Reichweite: Arm bleibt in der Parkposition eingeklappt!
      player.repairArmState.isWelding = false;
      player.repairArmState.phase = 'traveling';
      player.repairArmState.timer = 0;

      targetTipX = parkTipX;
      targetTipY = parkTipY;
      targetMidX = parkMidX;
      targetMidY = parkMidY;

      const deploySpeed = 3.5 + hTier * 0.7;
      player.repairArmState.activeWeight = lerp(player.repairArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
    }
  } else {
    // Wenn Hülle repariert oder Auto weiterfährt: Sofort zur Parkposition zurückfahren!
    player.repairArmState.isWelding = false;
    player.repairArmState.phase = 'traveling';
    player.repairArmState.timer = 0;
    player.repairArmState.lastSoundTime = 0;

    targetTipX = parkTipX;
    targetTipY = parkTipY;
    targetMidX = parkMidX;
    targetMidY = parkMidY;

    const deploySpeed = 3.5 + hTier * 0.7;
    player.repairArmState.activeWeight = lerp(player.repairArmState.activeWeight, 0.0, dt * (deploySpeed * 1.2));
  }

  // Kinematische Nachführung der Gelenke
  const moveSpeed = player.repairArmState.isWelding ? (14.0 + hTier * 1.5) : (7.0 + hTier * 1.0);
  player.repairArmState.curTipX = lerp(player.repairArmState.curTipX, targetTipX, dt * moveSpeed);
  player.repairArmState.curTipY = lerp(player.repairArmState.curTipY, targetTipY, dt * moveSpeed);
  player.repairArmState.curMidX = lerp(player.repairArmState.curMidX, targetMidX, dt * moveSpeed);
  player.repairArmState.curMidY = lerp(player.repairArmState.curMidY, targetMidY, dt * moveSpeed);

  const curTipX = player.repairArmState.curTipX;
  const curTipY = player.repairArmState.curTipY;
  const curMidX = player.repairArmState.curMidX;
  const curMidY = player.repairArmState.curMidY;

  // 2. Sockel & Drehscheibe an der Hangar-Überdachung
  player.repairArm.fillStyle(0x1e293b, 1);
  player.repairArm.fillRect(armBaseX - 5, armBaseY - 4, 10, 7);
  player.repairArm.fillStyle(0x0284c7, 1);
  player.repairArm.fillCircle(armBaseX, armBaseY, 3.5);

  // 3. Segment 1: Hauptausleger (Arm von Basis zu Gelenk)
  player.repairArm.lineStyle(3.5, 0x334155, 1);
  player.repairArm.beginPath();
  player.repairArm.moveTo(armBaseX, armBaseY);
  player.repairArm.lineTo(curMidX, curMidY);
  player.repairArm.strokePath();

  // Warnstreifen / Farb-Akzent auf Hauptausleger
  player.repairArm.lineStyle(1.6, 0xf59e0b, 0.9);
  player.repairArm.beginPath();
  player.repairArm.moveTo(armBaseX, armBaseY);
  player.repairArm.lineTo(curMidX, curMidY);
  player.repairArm.strokePath();

  // 4. Ellbogen-Gelenk
  player.repairArm.fillStyle(0x0f172a, 1);
  player.repairArm.fillCircle(curMidX, curMidY, 3.5);
  player.repairArm.fillStyle(player.repairArmState.isWelding ? 0x38bdf8 : isConnected ? 0x10b981 : 0x64748b, 1);
  player.repairArm.fillCircle(curMidX, curMidY, 1.8);

  // 5. Segment 2: Unterarm (vom Gelenk zum Schweißkopf)
  player.repairArm.lineStyle(2.8, 0x475569, 1);
  player.repairArm.beginPath();
  player.repairArm.moveTo(curMidX, curMidY);
  player.repairArm.lineTo(curTipX, curTipY);
  player.repairArm.strokePath();

  // Hydraulikzylinder-Akzent
  player.repairArm.lineStyle(1.2, 0xe2e8f0, 0.85);
  player.repairArm.beginPath();
  player.repairArm.moveTo(curMidX, curMidY);
  player.repairArm.lineTo(curTipX, curTipY);
  player.repairArm.strokePath();

  // 6. Schweißkopf / Werkzeugdüse
  player.repairArm.fillStyle(0x1e293b, 1);
  player.repairArm.fillRect(curTipX - 2, curTipY - 3, 4, 5);

  // 7. Effekte: 1,5s Schweißanimation an diesem Punkt (kompakt & dezent skaliert)
  if (player.repairArmState.isWelding && shouldDeploy && player.hull < player.maxHull) {
    // 1. Zarter Schweißlichtbogen-Aura (hellblau / cyan)
    const arcRadius = 1.6 + Math.random() * 1.6;
    player.repairArm.fillStyle(0x38bdf8, 0.6);
    player.repairArm.fillCircle(curTipX, curTipY, arcRadius);

    // 2. Glühender Heißer Kern (weiß)
    player.repairArm.fillStyle(0xffffff, 0.95);
    player.repairArm.fillCircle(curTipX, curTipY, 1.0);

    // 3. Zweiter innerer Lichtblitz
    player.repairArm.fillStyle(0xe0f2fe, 0.9);
    player.repairArm.fillCircle(curTipX, curTipY, 0.6);

    // 4. Sprühende Schweißfunken (feine, kurze Funkenbahnen)
    const sparkCount = 3 + Math.floor(Math.random() * 3);
    for (let s = 0; s < sparkCount; s++) {
      const angle = Math.random() * Math.PI * 2;
      const sparkDist = 2.5 + Math.random() * 4.5;
      const sparkColor = (Math.random() > 0.4) ? 0xfacc15 : (Math.random() > 0.5 ? 0xf97316 : 0xffffff);
      const sparkAlpha = 0.7 + Math.random() * 0.3;

      player.repairArm.lineStyle(0.8, sparkColor, sparkAlpha);
      player.repairArm.beginPath();
      player.repairArm.moveTo(curTipX, curTipY);
      player.repairArm.lineTo(curTipX + Math.cos(angle) * sparkDist, curTipY + Math.sin(angle) * sparkDist);
      player.repairArm.strokePath();
    }

    // 5. Akustisches Schweiß-Zischen
    if (now - (player.repairArmState.lastSoundTime || 0) > 120) {
      player.repairArmState.lastSoundTime = now;
      if (soundFx && soundFx.playWeldSparks) {
        soundFx.playWeldSparks();
      }
    }
  } else if (player.repairArmState.activeWeight > 0.15) {
    // Beim Fahren / Spot-Wechsel: Ziel-Sensor-LED (blau-türkis)
    player.repairArm.fillStyle(0x06b6d4, 0.9);
    player.repairArm.fillCircle(curTipX, curTipY, 1.6);
  } else {
    // Inaktiv / Standby am Dach: Dezente Standby-LED
    const pulse = 0.4 + 0.3 * Math.sin(now * 0.003);
    player.repairArm.fillStyle(0x0284c7, pulse);
    player.repairArm.fillCircle(curTipX, curTipY, 1.4);
  }

  if (!shouldDeploy && player.repairArmState.activeWeight < 0.01 && Math.abs(curTipX - parkTipX) < 0.4 && Math.abs(curTipY - parkTipY) < 0.4) {
    player.repairArmState.isParkedDrawn = true;
  } else {
    player.repairArmState.isParkedDrawn = false;
  }
}
