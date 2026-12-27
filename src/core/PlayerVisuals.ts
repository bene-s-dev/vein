/**
 * PlayerVisuals.ts
 * Fahrzeug-Sprite, Beleuchtung, Lackierung/Anpassung, Bohrkopf-Texturen,
 * Partikel-Emitter, Attachments sowie Gesteins- und Erz-Effekte.
 */

import Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { isModalActive } from './BaseSystem.js';
import { VEHICLE_PAINTS, LIGHT_STYLES, TABLET_THEMES } from '../config/vehicleTiers.js';
import type { Direction, Player } from './Player.js';

export interface PaintPalette {
  dark: readonly number[];
  mid: readonly number[];
  light: readonly number[];
}

export interface PlayerVisualObjects {
  sprite: Phaser.GameObjects.Image;
  workLightSprite: Phaser.GameObjects.Image;
  scannerGraphics: Phaser.GameObjects.Graphics;
  refuelBeam: Phaser.GameObjects.Graphics;
  repairArm: Phaser.GameObjects.Graphics;
  drillParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  leftThrustParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  rightThrustParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  leftHoverParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  rightHoverParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  damageSmokeParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  damageSparkParticles: Phaser.GameObjects.Particles.ParticleEmitter;
}

/** Erzeugt Sprite, Arbeitslicht, Graphics-Ebenen und Partikel-Emitter des Fahrzeugs. */
export function createPlayerVisuals(player: Player, scene: any): PlayerVisualObjects {
  const sprite = scene.add.image(player.x, player.y, player.getDrillTextureKey())
    .setDepth(10)
    .setOrigin(0.5, 0.5)
    .setInteractive({
      hitArea: new Phaser.Geom.Rectangle(-12, -12, 72, 72),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true
    });

  // Klick oder Touch auf das Bohr-Fahrzeug öffnet das Driller-Menü (Fracht & Stats)
  let lastDrillerClickTime = 0;
  sprite.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    if (isModalActive()) return;
    const canvas = player.scene.game?.canvas;
    if (pointer && pointer.event) {
      const target = pointer.event.target as HTMLElement | null;
      if (target && canvas && target !== canvas) {
        return;
      }
      if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container, .game-toast')) {
        return;
      }
      if (pointer.event.stopPropagation) {
        pointer.event.stopPropagation();
      }
    }
    const now = Date.now();
    if (now - lastDrillerClickTime < 300) return;
    lastDrillerClickTime = now;

    soundFx.playClick();
    player.scene.events.emit('open_driller_menu', 'cargo');
  });

  // Runde Glocke: Vollständige 360-Grad Rundum-Beleuchtung zentriert auf das Fahrzeug
  const workLightSprite = scene.add.image(player.x, player.y, 'worklight_dome')
    .setDepth(5.5)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setOrigin(0.5, 0.5)
    .setVisible(false);

  // Visueller Sensor-Umkreis: Graphics-Objekt, das strikt nur unter der Erde (y >= 0) gezeichnet wird
  const scannerGraphics = scene.add.graphics().setDepth(8);

  // Ladekabel / Betankungsstrahl (mit eigenem Auslegerarm)
  const refuelBeam = scene.add.graphics().setDepth(12);

  // Roboterarm für Chassis-Reparatur am Hangar
  const repairArm = scene.add.graphics().setDepth(13);

  // Partikel-Emitter für Bohren (Grau/braunes Gesteinspulver & Abrieb statt gelber Funken)
  const drillParticles = scene.add.particles(0, 0, 'particle_dust_grey', {
    speed: { min: 20, max: 75 },
    angle: { min: 0, max: 360 },
    scale: { start: 1.1, end: 0.2 },
    alpha: { start: 0.85, end: 0 },
    tint: [0xa8a29e, 0x78716c, 0x92400e, 0xb45309, 0x57534e, 0x44403c],
    lifespan: { min: 220, max: 400 },
    gravityY: 60,
    frequency: 25,
    emitting: false
  }).setDepth(11);

  // Zwei separate, kräftige blaue Jetpack-Strahlen (linker und rechter Triebwerksauslass)
  const leftThrustParticles = scene.add.particles(0, 0, 'particle_thrust', {
    speedY: { min: 70, max: 150 },
    speedX: { min: -10, max: 10 },
    scale: { start: 1.3, end: 0.1 },
    alpha: { start: 0.95, end: 0 },
    lifespan: 190,
    frequency: 25,
    emitting: false
  }).setDepth(9);

  const rightThrustParticles = scene.add.particles(0, 0, 'particle_thrust', {
    speedY: { min: 70, max: 150 },
    speedX: { min: -10, max: 10 },
    scale: { start: 1.3, end: 0.1 },
    alpha: { start: 0.95, end: 0 },
    lifespan: 190,
    frequency: 25,
    emitting: false
  }).setDepth(9);

  // Sanfte Schwebedüsen (wenn der Driller in der Luft schwebt, aber nicht hochfliegt)
  const leftHoverParticles = scene.add.particles(0, 0, 'particle_thrust', {
    speedY: { min: 25, max: 55 },
    speedX: { min: -5, max: 5 },
    scale: { start: 0.65, end: 0.08 },
    alpha: { start: 0.75, end: 0 },
    lifespan: 110,
    frequency: 32,
    emitting: false
  }).setDepth(9);

  const rightHoverParticles = scene.add.particles(0, 0, 'particle_thrust', {
    speedY: { min: 25, max: 55 },
    speedX: { min: -5, max: 5 },
    scale: { start: 0.65, end: 0.08 },
    alpha: { start: 0.75, end: 0 },
    lifespan: 110,
    frequency: 32,
    emitting: false
  }).setDepth(9);

  // Gepoolte Schadens-Partikel (nur bei < 50% Hülle Rauch, < 25% Funken – 0 Overhead bei gesunder Hülle)
  // Wichtig: maxAliveParticles (NICHT maxParticles, da maxParticles nach N Emissionen dauerhaft stoppt!)
  const damageSmokeParticles = scene.add.particles(0, 0, 'particle_dust_grey', {
    speedY: { min: -34, max: -16 },
    speedX: { min: -12, max: 12 },
    scale: { start: 1.1, end: 2.3 },
    alpha: { start: 0.8, end: 0 },
    tint: [0x94a3b8, 0x64748b, 0x475569],
    lifespan: { min: 520, max: 820 },
    maxAliveParticles: 10,
    emitting: false
  }).setDepth(14);

  const damageSparkParticles = scene.add.particles(0, 0, 'particle_dust_grey', {
    speed: { min: 40, max: 95 },
    angle: { min: 205, max: 335 },
    scale: { start: 1.15, end: 0.2 },
    alpha: { start: 1, end: 0 },
    tint: [0xfef08a, 0xfbbf24, 0xf97316],
    lifespan: { min: 200, max: 360 },
    gravityY: 165,
    maxAliveParticles: 8,
    emitting: false
  }).setDepth(15);

  return {
    sprite,
    workLightSprite,
    scannerGraphics,
    refuelBeam,
    repairArm,
    drillParticles,
    leftThrustParticles,
    rightThrustParticles,
    leftHoverParticles,
    rightHoverParticles,
    damageSmokeParticles,
    damageSparkParticles
  };
}

/** Berechnet Skalierung und Alpha der Arbeitslicht-Glocke für eine gegebene Intensität. */
export function computeWorkLightParams(lightIntensity: number | undefined): { scale: number; alpha: number } {
  const intensity = Math.max(0.1, Math.min(1.0, lightIntensity ?? 0.85));
  return {
    scale: 0.95 + 0.38 * intensity,
    alpha: Math.min(1.0, 1.0 * intensity)
  };
}

export function updateHeadlightVisibility(player: Player, dt?: number): void {
  if (!player.workLightSprite) return;

  const atSurface = player.gy <= -1 || (player.sprite && player.sprite.y <= -16);
  const isUnderground = !atSurface;
  const curX = player.sprite ? player.sprite.x : player.x;
  const curY = player.sprite ? player.sprite.y : player.y;
  const { scale, alpha } = computeWorkLightParams(player.lightIntensity);

  const isEnabled = player.workLightEnabled !== undefined
    ? player.workLightEnabled
    : (player.frontLightEnabled || player.rearLightEnabled);

  // Runde Glocke um das Fahrzeug (kräftige, weiche Ausleuchtung bei 100 %)
  // Bei kritischer Hülle (< 25 %) realistisches Wackelkontakt-Flackern:
  // lange ruhige Phasen (2–5 s) unterbrochen von 1–3 kurzen, unregelmäßigen Aussetzern.
  if (isEnabled && isUnderground) {
    let effAlpha = alpha;
    const hullRatio = player.maxHull > 0 ? (player.hull / player.maxHull) : 1;
    if (hullRatio < 0.25) {
      if (dt && dt > 0) {
        player._lightFlickerTimer = (player._lightFlickerTimer || 0) - dt;
        if (player._lightFlickerTimer <= 0) {
          if (player._lightFlickerDim) {
            // Aussetzer beendet → zurück auf hell (entweder kurze Lücke im Burst oder lange Ruhephase)
            player._lightFlickerDim = false;
            if ((player._lightFlickerBurstLeft || 0) > 0) {
              player._lightFlickerFactor = 0.82 + Math.random() * 0.18;
              player._lightFlickerTimer = 45 + Math.random() * 105;
            } else {
              player._lightFlickerFactor = 1;
              const calmMin = hullRatio < 0.1 ? 1400 : 2200;
              const calmSpan = hullRatio < 0.1 ? 2200 : 3200;
              player._lightFlickerTimer = calmMin + Math.random() * calmSpan;
            }
          } else {
            // Neuen Aussetzer starten (1–3 Stotterer pro Wackelkontakt-Burst)
            player._lightFlickerDim = true;
            if ((player._lightFlickerBurstLeft || 0) <= 0) {
              const r = Math.random();
              player._lightFlickerBurstLeft = r < 0.25 ? 1 : (r < 0.72 ? 2 : 3);
            }
            player._lightFlickerBurstLeft -= 1;
            player._lightFlickerFactor = 0.22 + Math.random() * 0.36;
            const isFinalDip = player._lightFlickerBurstLeft <= 0 && Math.random() < 0.35;
            player._lightFlickerTimer = isFinalDip
              ? (75 + Math.random() * 65)
              : (35 + Math.random() * 55);
          }
        }
      }
      effAlpha = alpha * (player._lightFlickerFactor ?? 1);
    } else {
      player._lightFlickerDim = false;
      player._lightFlickerBurstLeft = 0;
      player._lightFlickerFactor = 1;
      player._lightFlickerTimer = 0;
    }

    player.workLightSprite.setPosition(curX, curY);
    player.workLightSprite.setScale(scale);
    player.workLightSprite.setAlpha(effAlpha);
    player.workLightSprite.setVisible(true);
  } else {
    player.workLightSprite.setVisible(false);
  }
}

/**
 * Performance-schonendes Hüllen-Schadensfeedback direkt am Bohrer:
 * - Hülle >= 50%: sofortiger Abbruch (0 Partikel, 0 Kosten)
 * - Hülle < 50%: dezente Rauchfahne alle ~440ms (gepoolter Emitter)
 * - Hülle < 25%: zusätzliche Funken alle ~340ms
 */
export function updateVehicleDamageVisuals(player: Player, dtMs: number): void {
  if (!player.sprite?.visible || dtMs <= 0) return;
  const hullRatio = player.maxHull > 0 ? (player.hull / player.maxHull) : 1;
  if (hullRatio >= 0.5) return;

  const curX = player.sprite.x;
  const curY = player.sprite.y;

  const smokeInterval = hullRatio < 0.25 ? 240 : 380;
  player._damageSmokeTimer = (player._damageSmokeTimer || 0) + dtMs;
  if (player._damageSmokeTimer >= smokeInterval) {
    player._damageSmokeTimer = 0;
    player.damageSmokeParticles?.emitParticleAt(
      curX + (Math.random() - 0.5) * 10,
      curY - 10,
      2
    );
  }

  if (hullRatio < 0.25) {
    player._damageSparkTimer = (player._damageSparkTimer || 0) + dtMs;
    if (player._damageSparkTimer >= 300) {
      player._damageSparkTimer = 0;
      player.damageSparkParticles?.emitParticleAt(
        curX + (Math.random() - 0.5) * 14,
        curY - 4,
        3
      );
    }
  }
}

export function applyCustomization(player: Player): void {
  const c = player.customization || {
    paint: 'default',
    unlockedPaints: ['default'],
    paintPricingVersion: 1,
    lightStyle: 'halogen',
    callsign: 'VEIN-01',
    tabletTheme: 'orange'
  };
  const paint = VEHICLE_PAINTS.find(p => p.id === c.paint) || VEHICLE_PAINTS[0];
  if (player.customization && player.customization.paint !== paint.id) {
    player.customization.paint = paint.id;
  }
  if (player.sprite) {
    // Kein Gesamt-Tint auf dem Sprite, damit Cockpit-Fenster, Ketten & Bohrer ihre Originalfarben behalten!
    player.sprite.clearTint();
    player.updateDrillTexture();
  }
  const light = LIGHT_STYLES.find(l => l.id === c.lightStyle) || LIGHT_STYLES[0];
  if (player.workLightSprite && light.tint) {
    player.workLightSprite.setTint(light.tint);
  }
  const theme = TABLET_THEMES.find(t => t.id === c.tabletTheme) || TABLET_THEMES[0];
  if (typeof document !== 'undefined' && document.documentElement) {
    // Globale UI bleibt immer VEIN-Orange; nur im Tablet (.vein-tablet-bezel) gilt --tablet-accent
    document.documentElement.style.setProperty('--tablet-accent', theme.hex);
    document.documentElement.style.setProperty('--tablet-accent-rgb', theme.rgb);
  }
}

export function drawScanner(player: Player): void {
  if (player.scannerGraphics) {
    player.scannerGraphics.clear();
  }
}

export function syncAttachments(player: Player): void {
  const curX = player.sprite.x;
  const curY = player.sprite.y;
  player.x = curX;
  player.y = curY;

  if (player.frontLightSprite) {
    player.updateHeadlightVisibility();
  }

  if (player._lastSyncX !== curX || player._lastSyncY !== curY) {
    player._lastSyncX = curX;
    player._lastSyncY = curY;

    const n1X = curX - 7;
    const n1Y = curY + 15;
    const n2X = curX + 7;
    const n2Y = curY + 15;

    if (player.leftThrustParticles) player.leftThrustParticles.setPosition(n1X, n1Y);
    if (player.rightThrustParticles) player.rightThrustParticles.setPosition(n2X, n2Y);
    if (player.leftHoverParticles) player.leftHoverParticles.setPosition(n1X, n1Y);
    if (player.rightHoverParticles) player.rightHoverParticles.setPosition(n2X, n2Y);
  }
}

export function setVehicleVisible(player: Player, visible: boolean): void {
  if (player.sprite) player.sprite.setVisible(visible);
  if (player.frontLightSprite) player.frontLightSprite.setVisible(visible);
  if (player.scannerRing) player.scannerRing.setVisible(visible);
  if (player.repairArm) {
    if (!visible) player.repairArm.clear();
    player.repairArm.setVisible(visible);
  }
  if (player.refuelBeam) {
    if (!visible) player.refuelBeam.clear();
    player.refuelBeam.setVisible(visible);
  }
  if (!visible) {
    if (player.repairArmState) {
      player.repairArmState.isWelding = false;
      player.repairArmState.activeWeight = 0;
      player.repairArmState.isParkedDrawn = false;
    }
    if (player.fuelArmState) {
      player.fuelArmState.activeWeight = 0;
      player.fuelArmState.isParkedDrawn = false;
      player.fuelArmState.isDockedOnVehicle = false;
    }
    if (player.leftThrustParticles) player.leftThrustParticles.stop();
    if (player.rightThrustParticles) player.rightThrustParticles.stop();
    if (player.leftHoverParticles) player.leftHoverParticles.stop();
    if (player.rightHoverParticles) player.rightHoverParticles.stop();
    if (player.drillParticles) player.drillParticles.stop();
  }
}

/**
 * Liefert die geordnete Kandidatenliste für die Bohrkopf-Textur
 * (vom spezifischsten Schlüssel bis zum allgemeinen Fallback).
 */
export function resolveDrillTextureCandidates(
  drillTier: number,
  currentDirection: Direction | string,
  lastHorizontalDirection: 'LEFT' | 'RIGHT' | string,
  frame: number | null = null,
  isTrackFrame = false
): string[] {
  const prefix = 'player_drill';
  const tier = Math.max(1, Math.min(10, drillTier || 1));
  const dir = (currentDirection || 'RIGHT').toLowerCase();
  const hDir = (lastHorizontalDirection || 'RIGHT').toLowerCase();
  const candidates: string[] = [];

  if (isTrackFrame && frame !== null && frame !== undefined) {
    if (dir === 'down' || dir === 'up') {
      candidates.push(`${prefix}_t${tier}_${dir}_${hDir}_track_${frame}`);
    }
    candidates.push(`${prefix}_t${tier}_${dir}_track_${frame}`);
    candidates.push(`${prefix}_${dir}_track_${frame}`);
    return candidates;
  }

  if (dir === 'down' || dir === 'up') {
    const hKey = (frame !== null && frame !== undefined)
      ? `${prefix}_t${tier}_${dir}_${hDir}_${frame}`
      : `${prefix}_t${tier}_${dir}_${hDir}`;
    candidates.push(hKey);
  }

  const key = (frame !== null && frame !== undefined)
    ? `${prefix}_t${tier}_${dir}_${frame}`
    : `${prefix}_t${tier}_${dir}`;
  candidates.push(key);
  candidates.push(`${prefix}_${dir}${frame !== null && frame !== undefined ? `_${frame}` : ''}`);
  return candidates;
}

export function getDrillTextureKey(
  player: Player,
  frame: number | null = null,
  isTrackFrame = false,
  _forceGroundRover = false
): string {
  if (player.alienDrillerActive) {
    const dir = String(player.currentDirection || 'RIGHT').toLowerCase();
    const xenoKey = `xeno_driller_${dir}`;
    if (player.scene?.textures?.exists?.(xenoKey)) return xenoKey;
    if (player.scene?.textures?.exists?.('xeno_driller_right')) return 'xeno_driller_right';
  }
  const candidates = resolveDrillTextureCandidates(
    player.drillTier || 1,
    player.currentDirection || 'RIGHT',
    player.lastHorizontalDirection || 'RIGHT',
    frame,
    isTrackFrame
  );
  for (let i = 0; i < candidates.length - 1; i++) {
    if (player.scene?.textures?.exists(candidates[i])) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

/**
 * Färbt einen einzelnen warmen gelb/amberfarbenen Karosserie-Pixel anhand der Lackpalette um.
 * Gibt `null` zurück, wenn der Pixel nicht zur Karosserie gehört (z. B. Cockpit-Fenster, Rücklicht, Transparenz).
 */
export function recolorBodyPixel(
  r: number,
  g: number,
  b: number,
  a: number,
  palette: PaintPalette
): [number, number, number] | null {
  if (a < 20) return null;

  // Warme Gelb-/Amber-/Braun-Töne der Karosserie (#fbbf24, #f59e0b, #d97706, #92400e, #78350f)
  // Schließt blaues Fenster (b >= r), rotes Rücklicht (g ≈ b) und Xenon-Licht (b >= 90) aus!
  if (!(r > b + 45 && g >= b + 15 && b < 90 && r >= g * 0.95)) {
    return null;
  }

  const { dark, mid, light } = palette;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const t = Math.max(0, Math.min(1, (lum - 0.22) / 0.56));
  let nr, ng, nb;
  if (t < 0.55) {
    const k = t / 0.55;
    nr = dark[0] + (mid[0] - dark[0]) * k;
    ng = dark[1] + (mid[1] - dark[1]) * k;
    nb = dark[2] + (mid[2] - dark[2]) * k;
  } else {
    const k = (t - 0.55) / 0.45;
    nr = mid[0] + (light[0] - mid[0]) * k;
    ng = mid[1] + (light[1] - mid[1]) * k;
    nb = mid[2] + (light[2] - mid[2]) * k;
  }
  return [Math.round(nr), Math.round(ng), Math.round(nb)];
}

export function getPaintedTextureKey(player: Player, baseKey: string): string {
  if (baseKey.startsWith('xeno_driller_')) return baseKey;
  const paintId = player.customization?.paint || 'default';
  const paint = VEHICLE_PAINTS.find(p => p.id === paintId) || VEHICLE_PAINTS[0];
  if (!paint.palette || !player.scene?.textures) return baseKey;

  const paintedKey = `${baseKey}__paint_${paint.id}`;
  if (player.scene.textures.exists(paintedKey)) return paintedKey;
  if (!player.scene.textures.exists(baseKey)) return baseKey;

  const srcImg = player.scene.textures.get(baseKey)?.getSourceImage();
  if (!srcImg || !srcImg.width || !srcImg.height) return baseKey;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = srcImg.width;
    canvas.height = srcImg.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return baseKey;
    ctx.drawImage(srcImg, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    const w = canvas.width;

    // Nur die gelbe/amberfarbene Karosserie (x: 9..39, y: 6..21) umfärben –
    // Cockpit-Fenster (blau/cyan), Scheinwerfer, Rücklicht, Ketten & Bohrer bleiben 100% unverändert!
    for (let y = 6; y <= 21 && y < canvas.height; y++) {
      for (let x = 9; x <= 39 && x < w; x++) {
        const i = (y * w + x) * 4;
        const recolored = recolorBodyPixel(d[i], d[i + 1], d[i + 2], d[i + 3], paint.palette);
        if (recolored) {
          d[i] = recolored[0];
          d[i + 1] = recolored[1];
          d[i + 2] = recolored[2];
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    player.scene.textures.addCanvas(paintedKey, canvas);
    return paintedKey;
  } catch (_) {
    return baseKey;
  }
}

export function updateDrillTexture(player: Player, frame: number | null = null, isTrackFrame = false): void {
  if (!player.sprite) return;
  const isMars = (player.scene?.currentPlanet === 'mars');
  const onGround = isMars && !player.isHoveringInAir();
  const baseKey = player.getDrillTextureKey(frame, isTrackFrame, onGround);
  const key = player.getPaintedTextureKey(baseKey);
  player.marsRoverGround = onGround;
  player.sprite.setTexture(key);
}

export function updateMarsRoverGroundVisual(player: Player, frame: number | null = null, isTrackFrame = false): void {
  if (player.scene?.currentPlanet !== 'mars' || !player.sprite) return;
  const onGround = !player.isHoveringInAir();
  if (player.marsRoverGround === onGround) return;
  player.updateDrillTexture(frame, isTrackFrame);
}

export function setVisualDirection(player: Player, dir: Direction): void {
  player.currentDirection = dir;
  if (dir === 'LEFT' || dir === 'RIGHT') {
    player.lastHorizontalDirection = dir;
  }
  player.sprite.setAngle(0);
  player.sprite.setFlipX(false);
  player.updateDrillTexture();
  player.updateHeadlightVisibility();
}

/** Berechnet die Pixelposition der Bohrkopf-Spitze relativ zur Sprite-Mitte. */
export function computeDrillBitPosition(
  spriteX: number,
  spriteY: number,
  dx: number,
  dy: number
): { x: number; y: number } {
  let drillX = spriteX;
  let drillY = spriteY;

  if (dy > 0) {
    // Bohren nach unten: Bohrkopf an Unterkante des Bohrers (bündig mit Ketten bei y=31)
    drillX = spriteX;
    drillY = spriteY + 15;
  } else if (dy < 0) {
    // Bohren nach oben: Bohrkopf an Oberkante (y=0)
    drillX = spriteX;
    drillY = spriteY - 16;
  } else if (dx > 0) {
    // Bohren nach rechts: Bohrkopf an rechter Spitze (x=48, y=15.5)
    drillX = spriteX + 24;
    drillY = spriteY - 0.5;
  } else if (dx < 0) {
    // Bohren nach links: Bohrkopf an linker Spitze (x=0, y=15.5)
    drillX = spriteX - 24;
    drillY = spriteY - 0.5;
  }
  return { x: drillX, y: drillY };
}

export function getDrillBitPosition(player: Player, targetGx: number, targetGy: number): { x: number; y: number } {
  return computeDrillBitPosition(player.sprite.x, player.sprite.y, targetGx - player.gx, targetGy - player.gy);
}

/** Liefert schicht- und erzspezifische Farben für authentische Pixel-Krümel. */
export function getDebrisPalette(gy: number, isMars: boolean, oreKey?: string | null): number[] {
  let base: number[];
  if (isMars) {
    base = gy < 150 ? [0x9a3412, 0x7c2d12, 0xc2410c] : [0x57534e, 0x44403c, 0x78350f];
  } else if (gy < 50) {
    base = [0x78553a, 0x5c402b, 0x8d6748]; // Humus / Erde
  } else if (gy < 200) {
    base = [0x475569, 0x334155, 0x64748b]; // Schiefer
  } else if (gy < 600) {
    base = [0x6b7280, 0x4b5563, 0x9ca3af]; // Granit
  } else {
    base = [0x312e81, 0x1e1b4b, 0x4c1d95]; // Obsidian / Urgestein
  }

  if (oreKey && ORE_DATA[oreKey]?.color) {
    const oreInt = parseInt(String(ORE_DATA[oreKey].color).replace('#', ''), 16);
    if (!Number.isNaN(oreInt)) {
      return [oreInt, base[0], oreInt, base[1], 0xffffff];
    }
  }
  return base;
}

export function spawnTileDebris(player: Player, gx: number, gy: number, oreKey?: string | null): void {
  if (!player.scene || !player.scene.add || !player.scene.tweens) return;
  const cx = gx * TILE_SIZE + TILE_SIZE / 2;
  const cy = gy * TILE_SIZE + TILE_SIZE / 2;
  const isMars = player.scene.currentPlanet === 'mars';
  const palette = getDebrisPalette(gy, isMars, oreKey);

  const count = 5;
  for (let i = 0; i < count; i++) {
    const col = palette[i % palette.length];
    const sz = i % 2 === 0 ? 3 : 2;
    const startX = cx + (Math.random() - 0.5) * 14;
    const startY = cy + (Math.random() - 0.5) * 10;
    const chip = player.scene.add.rectangle(startX, startY, sz, sz, col, 0.95).setDepth(19);

    const vx = (Math.random() - 0.5) * 28;
    const dropY = 14 + Math.random() * 18;
    const dur = 240 + Math.random() * 120;

    player.scene.tweens.add({
      targets: chip,
      x: startX + vx,
      y: startY + dropY,
      alpha: 0,
      angle: (Math.random() - 0.5) * 160,
      duration: dur,
      ease: 'Quad.easeIn',
      onComplete: () => chip.destroy()
    });
  }
}

export function spawnRareOreBurst(player: Player, gx: number, gy: number, oreKey: string): void {
  if (!player.scene || !player.scene.add || !player.scene.tweens) return;
  const cx = gx * TILE_SIZE + TILE_SIZE / 2;
  const cy = gy * TILE_SIZE + TILE_SIZE / 2;
  const hexStr = ORE_DATA[oreKey]?.color || '#fbbf24';
  const colorInt = parseInt(hexStr.replace('#', ''), 16) || 0xfbbf24;

  // Dezenter Mikro-Shake für spürbares "Juice"-Feedback bei wertvollen Funden
  player.scene.cameras?.main?.shake?.(85, 0.0026);

  // 10 farbige Glitzer-Partikel in der Erzfarbe
  const count = 10;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = 14 + Math.random() * 20;
    const size = i % 3 === 0 ? 4 : 3;
    const spark = player.scene.add.rectangle(cx, cy, size, size, i % 4 === 0 ? 0xffffff : colorInt, 0.95)
      .setDepth(22);

    player.scene.tweens.add({
      targets: spark,
      x: cx + Math.cos(angle) * dist,
      y: cy + Math.sin(angle) * dist - 4,
      alpha: 0,
      scale: 0.25,
      angle: (Math.random() - 0.5) * 180,
      duration: 280 + Math.random() * 140,
      ease: 'Cubic.easeOut',
      onComplete: () => spark.destroy()
    });
  }
}
