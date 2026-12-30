/**
 * Player.js
 * Verwaltet das Bergbau-Fahrzeug mit dynamischer Ausrichtung (Bohrkopf in Fahrtrichtung),
 * Fahren nach oben, automatischem Auftanken in der Basis, XP- & Level-System.
 */

import type Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA, TILE_TYPES } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import {
  getTankEfficiency,
  computeNextLevelXp,
  computeOreXpGain,
  computeActualFuelDrain,
  computeReturnFuelPlan
} from './PlayerStats.js';
import { TunnelFuelGraphCache } from './TunnelPathfinder.js';
import { haptics } from './Haptics.js';
import { FACTORY_PRODUCTS, GEOLOGIST_QUESTS, getRefinedOreNetValue, DRILL_DPS, DRILL_TIERS } from './BaseSystem.js';
import {
  createInitialRepairArmState,
  createInitialFuelArmState,
  computeChargeSpeed,
  computeRepairSpeed,
  checkDocking as checkPlayerDocking,
  updateFuelArm as updatePlayerFuelArm,
  updateRepairArm as updatePlayerRepairArm
} from './PlayerDockingArms.js';
import type { RepairArmState, FuelArmState } from './PlayerDockingArms.js';
import {
  createPlayerVisuals,
  updateHeadlightVisibility as updatePlayerHeadlightVisibility,
  applyCustomization as applyPlayerCustomization,
  drawScanner as drawPlayerScanner,
  syncAttachments as syncPlayerAttachments,
  setVehicleVisible as setPlayerVehicleVisible,
  getDrillTextureKey as getPlayerDrillTextureKey,
  getPaintedTextureKey as getPlayerPaintedTextureKey,
  updateDrillTexture as updatePlayerDrillTexture,
  updateMarsRoverGroundVisual as updatePlayerMarsRoverGroundVisual,
  setVisualDirection as setPlayerVisualDirection,
  getDrillBitPosition as getPlayerDrillBitPosition,
  spawnTileDebris as spawnPlayerTileDebris,
  spawnRareOreBurst as spawnPlayerRareOreBurst,
  updateVehicleDamageVisuals as updatePlayerDamageVisuals
} from './PlayerVisuals.js';

import { PLAYER_STATES, RANK_NAMES, LEVEL_BONUS_REWARDS, VEHICLE_PAINTS, LIGHT_STYLES, TABLET_THEMES, TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS } from "../config/vehicleTiers.js";
export { PLAYER_STATES, RANK_NAMES, LEVEL_BONUS_REWARDS, VEHICLE_PAINTS, LIGHT_STYLES, TABLET_THEMES, TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS };
export type { RepairArmState, FuelArmState };

function readStoredPlayerName(fallback: string): string {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    return localStorage.getItem('vein_player_name') || fallback;
  } catch (_) {
    return fallback;
  }
}

const RARE_ORE_KEYS = new Set([
  'gold', 'emerald', 'sapphire', 'ruby', 'diamond',
  'titanium', 'platinum', 'uranium', 'obsidian_gem', 'dark_matter',
  'olivin', 'karbonat', 'ares_core'
]);

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export interface ActiveResearchJob {
  trackId: string;
  targetTier: number;
  tierName: string;
  stat: string;
  startedAt: number;
  endsAt: number;
  depotTab: 'upgrades' | 'shop';
  scrollTargetId: string;
  planet: 'earth' | 'mars';
}

export interface ResearchMailEntry {
  id: string;
  trackId: string;
  targetTier: number;
  tierName: string;
  stat: string;
  depotTab: 'upgrades' | 'shop';
  scrollTargetId: string;
  completedAt: number;
  planet: 'earth' | 'mars';
}

export interface PlayerStatsData {
  totalTilesMined: number;
  totalOresMined: Record<string, number>;
  totalCashEarned: number;
  missionsCompleted: number;
  researchCompleted: number;
  totalCrafted?: Record<string, number>;
}

export interface PlayerGadgets {
  dynamite: number;
  fuel_canister: number;
  repair_kit: number;
}

export interface PlayerMarsResearch {
  vacuumThermo: number;
  seismicSonar: number;
  cryoThermal: number;
  shuttleCargo: number;
}

export interface PlayerCustomization {
  paint: string;
  unlockedPaints: string[];
  paintPricingVersion: number;
  lightStyle: string;
  callsign: string;
  tabletTheme: string;
}

export interface DrillTarget {
  gx: number;
  gy: number;
}

export class Player {
  scene: any;
  gridSystem: any;
  gx: number;
  gy: number;
  x: number;
  y: number;
  drillTier: number;
  currentDirection: Direction;
  lastHorizontalDirection: 'LEFT' | 'RIGHT';
  sprite: Phaser.GameObjects.Image;
  drillFrame: number;
  drillAnimTimer: number;
  _cryoSlowUntil?: number;
  _cryoTintActive?: boolean;
  trackFrame = 0;
  trackAnimTimer = 0;

  discoveredOres: Set<string>;
  discoveredProducts: Set<string>;
  discoveredSpecialTiles: Set<string>;
  seenGeologistQuests: Set<string>;
  geologistQuestCounts: Record<string, number>;

  waterSamples: number;
  hasFlownToMars: boolean;

  workLightEnabled: boolean;
  frontLightEnabled: boolean;
  rearLightEnabled: boolean;
  lightIntensity: number;
  directionLockEnabled = true;
  directionLockUserToggled = false;
  autoDrillEnabled = true;

  workLightSprite: Phaser.GameObjects.Image;
  frontLightSprite: Phaser.GameObjects.Image;
  rearLightSprite: Phaser.GameObjects.Image;
  headlightSprite: Phaser.GameObjects.Image;
  headlight: Phaser.GameObjects.Image;
  scannerRing?: Phaser.GameObjects.GameObject & { setPosition: (x: number, y: number) => unknown; setVisible: (v: boolean) => unknown };

  maxFuel: number;
  fuel: number;
  fuelEfficiency: number;
  tankTier: number;
  researchedTankTier: number;
  batteryTier: number;

  engineTier: number;
  researchedEngineTier: number;
  moveDuration: number;
  flightSpeed: number;
  flightBoostMult: number;
  flightBoostTimer: number;
  _descentBoostTimer: number;
  _descentBoostMult: number;
  _activeFlightPeakBoost: number | null = null;
  _lastFuelStationStopId: string | null = null;
  alienBlueprintFound = false;
  alienBlueprintResearched = false;
  alienDrillerUnlocked = false;
  alienDrillerActive = false;
  xenoLaserTier = 1;
  researchedXenoLaserTier = 1;
  xenoLaserGfx: Phaser.GameObjects.Graphics | null = null;
  _xenoLaserHoldUntil = 0;
  _xenoLaserDir: Direction = 'RIGHT';
  _lastXenoDebrisMs = 0;
  _lastXenoDestroySfxMs = 0;
  _lastXenoGemSfxMs = 0;
  _activeDescentPeakBoost: number | null = null;

  moveTargetGx: number;
  moveTargetGy: number;
  moveTargetX: number;
  moveTargetY: number;
  moveSpeed: number;

  maxCargo: number;
  cargo: string[];
  cargoTier: number;
  researchedCargoTier: number;

  drillPower: number;
  researchedDrillTier: number;

  factoryProducts: Record<string, number>;

  maxHull: number;
  hull: number;
  _hullBrokenToastShown: boolean;
  hullTier: number;
  researchedHullTier: number;

  name: string;
  firstRescueUsed: boolean;
  activeInsurance: any;
  isGameOver: boolean;
  freeRescues: number;
  hasPurchasedDynamite = false;

  _cash?: number;

  level: number;
  xp: number;
  xpNeeded: number;
  highestDepthReached: number;
  highestMarsDepthReached: number;
  _lastEmittedDepth = -1;

  components: Record<string, number>;
  marsResearch: PlayerMarsResearch;
  gadgets: PlayerGadgets;
  earthGadgets: PlayerGadgets;
  marsGadgets: PlayerGadgets;
  _gadgetsPlanet: 'earth' | 'mars';

  researchedTnt: number;
  researchedEmergency: number;
  researchedStationFuel: number;
  researchedStationTube: number;
  researchedRepeater: number;
  activeResearchJobs: ActiveResearchJob[];
  researchMails: ResearchMailEntry[];
  archivedMails: string[];
  dismissedFunMails: string[];
  readMailIds: string[];
  mailReceivedAt: Record<string, number>;
  isDevCheatSave: boolean;
  marsVictoryAwarded: boolean;
  customization: PlayerCustomization;

  sensorTier: number;
  researchedSensorTier: number;
  sensorRadius: number;
  scannerGraphics: Phaser.GameObjects.Graphics;
  refuelBeam: Phaser.GameObjects.Graphics;
  repairArm: Phaser.GameObjects.Graphics;
  repairArmState: RepairArmState;
  fuelArmState: FuelArmState;

  stats: PlayerStatsData;
  state: string;
  drillTarget: DrillTarget | null;
  isDocked: boolean;
  lastInputDir: Direction | null;

  drillParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  leftThrustParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  rightThrustParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  leftHoverParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  rightHoverParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  damageSmokeParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  damageSparkParticles: Phaser.GameObjects.Particles.ParticleEmitter;
  _damageSmokeTimer = 0;
  _damageSparkTimer = 0;
  _lightFlickerTimer = 0;
  _lightFlickerDim = false;
  _lightFlickerBurstLeft = 0;
  _lightFlickerFactor = 1;

  _lastSyncX?: number;
  _lastSyncY?: number;
  marsRoverGround = false;
  lavaCheckTimer = 0;
  flySoundTimer = 0;
  returnFuelTarget: any = null;
  _tunnelFuelCache = new TunnelFuelGraphCache();

  constructor(scene: any, gridSystem: any, startGx = 15, startGy = -1) {
    this.scene = scene;
    this.gridSystem = gridSystem;

    // Raster-Koordinaten
    this.gx = startGx;
    this.gy = startGy;

    // Pixel-Position
    this.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
    this.y = this.gy * TILE_SIZE + TILE_SIZE / 2;

    // Bohrkopf-Stufe (Standard: 1 = Meißel) & Ausrichtung
    this.drillTier = 1;
    this.currentDirection = 'RIGHT';
    this.lastHorizontalDirection = 'RIGHT';

    const visuals = createPlayerVisuals(this, scene);
    this.sprite = visuals.sprite;

    // Animierter Bohrkopf (6-stufige Archimedes-Spiral-Drehung)
    this.drillFrame = 0;
    this.drillAnimTimer = 0;

    // Set aller bisher entdeckten Erze (wird beim ersten Fund feierlich mit Konfetti freigeschaltet)
    this.discoveredOres = new Set();
    // Set aller bisher hergestellten/entdeckten Fabrikprodukte und Barren
    this.discoveredProducts = new Set();
    // Set aller bisher entdeckten Spezialfelder (Felsbrocken, Kapseln, Lava)
    this.discoveredSpecialTiles = new Set();
    // Set aller bisher im Büro eingesehenen Steinforscher-Aufträge
    this.seenGeologistQuests = new Set();
    this.geologistQuestCounts = {};

    // Extraterrestrische Wasserproben (vom Mars) & Marsflug-Status
    this.waterSamples = 0;
    this.hasFlownToMars = false;
    this.alienBlueprintFound = false;
    this.alienBlueprintResearched = false;
    this.alienDrillerUnlocked = false;
    this.alienDrillerActive = false;
    this.xenoLaserTier = 1;
    this.researchedXenoLaserTier = 1;
    (soundFx as any).setUfoAudioMode?.(false);

    // Fahrzeug-Arbeitsbeleuchtung (Runde Glocke um das Fahrzeug)
    this.workLightEnabled = true;
    this.frontLightEnabled = true;
    this.rearLightEnabled = true;
    this.lightIntensity = 0.85;

    // Runde Glocke & abwärtskompatible Referenzen für bestehenden Code
    this.workLightSprite = visuals.workLightSprite;
    this.frontLightSprite = visuals.workLightSprite;
    this.rearLightSprite = visuals.workLightSprite;
    this.headlightSprite = visuals.workLightSprite;
    this.headlight = visuals.workLightSprite;

    // Fahrzeug-Werte & Stats (ausbalancierte Wirtschaft)
    this.maxFuel = 60;
    this.fuel = 60;
    this.fuelEfficiency = 1.0;
    this.tankTier = 1;
    this.researchedTankTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.batteryTier = 1;

    // Antrieb & Geschwindigkeit (am Anfang dynamisch & beherrschbar, upgradebar)
    this.engineTier = 1;
    this.researchedEngineTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.moveDuration = 230; // 230ms pro Kachel (synchronisiert mit Stufe 1, ruhigeres & präzises Manövrieren)
    this.flightSpeed = 140;  // 140 px/s Steigflug (ca. 4.4 Kacheln/s)
    this.flightBoostMult = 1.0;   // Aktueller Boost-Multiplikator (steigt bei längerem Aufstieg)
    this.flightBoostTimer = 0;    // Kontinuierliche Flugzeit in Sekunden (seit letzter Richtungsänderung)
    this._descentBoostTimer = 0;  // Kontinuierliche Abstiegszeit in Sekunden
    this._descentBoostMult  = 1.0; // Aktueller Boost-Multiplikator für Abstieg

    this.moveTargetGx = this.gx;
    this.moveTargetGy = this.gy;
    this.moveTargetX = this.x;
    this.moveTargetY = this.y;
    this.moveSpeed = Math.max(80, TILE_SIZE / ((this.moveDuration || 230) / 1000));

    this.maxCargo = 12;
    this.cargo = [];
    this.cargoTier = 1;
    this.researchedCargoTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    this.drillPower = 38; // Ausbalanciert: 48 HP / 38 DPS = ca. 1.25s pro Erdblock
    this.drillTier = 1;
    this.researchedDrillTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    // Fabrik-Werkstoffe (Industrieerzeugnisse)
    this.factoryProducts = {
      steel_beam: 0,
      bronze_ingot: 0,
      circuit_board: 0,
      sapphire_glass: 0,
      polished_gem: 0,
      titan_plate: 0,
      obsidian_matrix: 0,
      fusion_rod: 0,
      // Mars-Veredelung (Raffinierte Erze / Barren)
      bar_mars_basalt: 0,
      bar_mars_andesit: 0,
      bar_mars_olivin: 0,
      bar_mars_karbonat: 0
    };

    this.maxHull = 50;
    this.hull = 50;
    this._hullBrokenToastShown = false;
    this.hullTier = 1;
    this.researchedHullTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)

    // Rettung & Versicherung
    this.name = readStoredPlayerName('Fahrer');
    this.firstRescueUsed = false;
    this.activeInsurance = null;
    this.isGameOver = false;
    this.freeRescues = 1;

    this.cash = 0; // Startet mit 0 Geld

    // Level- und XP-System (saubere Progression: Start bei Level 1)
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 350;
    this.highestDepthReached = 0;
    this.highestMarsDepthReached = 0;

    // Spezial-Bauteile für High-Tier Upgrades (vom Steinsammler)
    this.components = {
      hydraulic_part: 0,  // Hydraulik-Zylinder (Sammler-Belohnung)
      titan_alloy: 0,     // Titan-Legierung (Sammler-Belohnung)
      laser_lens: 0,      // Kristall-Fokuslinse (Sammler-Belohnung)
      quantum_chip: 0,    // Quanten-Steuerkern (Sammler-Belohnung)
      // Fabrik-Montage-Bauteile (hergestellt in der Fabrik)
      iron_tube: 0,       // Stahl-Rohr: 2x Eisen + 1x Kupfer → Tier 2
      bronze_gear: 0,     // Bronze-Getriebe: 2x Zinn + 1x Eisen → Tier 3
      silver_coil: 0,     // Silber-Spule: 2x Silber + 1x Gold → Tier 4-5
      crystal_lens: 0,    // Kristall-Linse: 1x Saphir + 1x Smaragd → Tier 6-7
      titan_bolt: 0,      // Titan-Bolzen: 2x Titan + 1x Platin → Tier 8-9
      quantum_core: 0,    // Quanten-Kern: 1x Uran + 1x Obsidian-Kern → Tier 10
      // Forscher- / Geologen-Elektronik (Belohnung vom Steineforscher)
      microprocessor: 0,   // Mikroprozessor → Tier 2
      capacitor: 0,        // Druck-Kondensator → Tier 3
      spectrometer: 0,     // Sensor-Spektrometer → Tier 4-5
      plasma_regulator: 0, // Plasma-Injektor → Tier 6-7
      graviton_core: 0,    // Gravitations-Modulator → Tier 8-9
      quantum_processor: 0, // Quanten-Prozessor → Tier 10
      // Mars-Fabrik Synthese-Bauteile (hergestellt in der Mars-Fabrik)
      mars_basalt_fiber: 0, // Basaltfaser-Gewebe → Tier 11
      mars_andesit_plate: 0, // Silikat-Hochleistungskeramik → Tier 12
      mars_olivin_lens: 0,  // Kristalline Laser-Fokusoptik → Tier 13
      mars_carbon_core: 0,  // Synthetische Fusionszelle → Tier 14
      mars_plasma_core: 0   // Ares-Singularitätskern → Tier 15
    };

    // Mars-Forschungstechnologien (Ares-Labor)
    this.marsResearch = {
      vacuumThermo: 0,  // Vakuum-Thermodynamik (Treibstoffersparnis auf Mars)
      seismicSonar: 0,  // Seismischer Mars-Sonar (Aufdecken von Mars-Adern)
      cryoThermal: 0,   // Kryo-Thermal-Isolierung (Schutz vor Kälte/Rumpfschaden)
      shuttleCargo: 0   // Shuttle-Frachtraum-Kompression (Mehr Mars-Erze pro Flug zur Erde)
    };

    // Notfall-Kits & Gadgets getrennt für Erde und Mars (aktiver Planet liegt in this.gadgets)
    this.earthGadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };
    this.marsGadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };
    this._gadgetsPlanet = 'earth';
    this.gadgets = this.earthGadgets;

    // Im Labor erforschte Technologien für Ausrüstung & Infrastruktur
    this.researchedTnt = 0; // Sprengtechnik & TNT (Stufe 0..7: 3x3 bis 15x15)
    this.researchedEmergency = 0; // Notfallausrüstung (Kanister & Rep.-Kit, Stufe 0..1)
    this.researchedStationFuel = 0; // Untertage-Tankanlagen (Stufe 0..3)
    this.researchedStationTube = 0; // Untertage-Förderschächte (Stufe 0..3)
    this.researchedRepeater = 1; // VEIN-Link Repeater Reichweite (Stufe 1..4)
    this.activeResearchJobs = [];
    this.researchMails = [];
    this.archivedMails = [];
    this.dismissedFunMails = [];
    this.readMailIds = [];
    this.mailReceivedAt = {};
    this.isDevCheatSave = false;
    this.marsVictoryAwarded = false;
    this.customization = {
      paint: 'default',
      unlockedPaints: ['default'],
      paintPricingVersion: 1,
      lightStyle: 'halogen',
      callsign: 'VEIN-01',
      tabletTheme: 'orange'
    };

    // Sensor-Modul (Erze im Umkreis sichtbar machen)
    this.sensorTier = 1;
    this.researchedSensorTier = 1; // Im Labor erforschter Bauplan (Montage im Hangar erforderlich)
    this.sensorRadius = 1.8; // in Kacheln (synchron mit SENSOR_TIERS[0])

    // Visueller Sensor-Umkreis, Betankungsstrahl & Roboterarm
    this.scannerGraphics = visuals.scannerGraphics;
    this.refuelBeam = visuals.refuelBeam;
    this.repairArm = visuals.repairArm;

    // Sanfte kinematische Roboterarme am Hangar (gleitende Bewegung statt Springen)
    this.repairArmState = createInitialRepairArmState();
    this.fuelArmState = createInitialFuelArmState();

    // Spiel-Statistiken
    this.stats = {
      totalTilesMined: 0,
      totalOresMined: {},
      totalCashEarned: 0,
      missionsCompleted: 0,
      researchCompleted: 0
    };

    // Zustand
    this.state = PLAYER_STATES.IDLE;
    this.drillTarget = null;
    this.isDocked = false;
    this.lastInputDir = null;

    // Partikel-Emitter für Bohren, Jetpack & Schwebedüsen
    this.drillParticles = visuals.drillParticles;
    this.leftThrustParticles = visuals.leftThrustParticles;
    this.rightThrustParticles = visuals.rightThrustParticles;
    this.leftHoverParticles = visuals.leftHoverParticles;
    this.rightHoverParticles = visuals.rightHoverParticles;
    this.damageSmokeParticles = visuals.damageSmokeParticles;
    this.damageSparkParticles = visuals.damageSparkParticles;
  }

  resetToDefault() {
    this.name = readStoredPlayerName('Fahrer_01');
    this.cargo = [];
    this.cash = 0;
    this.discoveredOres = new Set();
    this.seenGeologistQuests = new Set();
    this.geologistQuestCounts = {};
    this.discoveredSpecialTiles = new Set();
    this.discoveredProducts = new Set();
    this.waterSamples = 0;
    this.hasFlownToMars = false;
    this.alienBlueprintFound = false;
    this.alienBlueprintResearched = false;
    this.alienDrillerUnlocked = false;
    this.alienDrillerActive = false;
    this.xenoLaserTier = 1;
    this.researchedXenoLaserTier = 1;
    (soundFx as any).setUfoAudioMode?.(false);
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 350;
    this.highestDepthReached = 0;
    this.highestMarsDepthReached = 0;

    // Fahrzeug-Tiers & Erforschter Status im Labor (sauber auf Stufe 1 zurücksetzen)
    this.drillTier = 1;
    this.researchedDrillTier = 1;
    this.cargoTier = 1;
    this.researchedCargoTier = 1;
    this.hullTier = 1;
    this.researchedHullTier = 1;
    this.engineTier = 1;
    this.researchedEngineTier = 1;
    this.tankTier = 1;
    this.researchedTankTier = 1;
    this.sensorTier = 1;
    this.researchedSensorTier = 1;
    this.batteryTier = 1;

    // Infrastruktur-Forschung (0 = noch nicht erforscht)
    this.researchedTnt = 0;
    this.researchedEmergency = 0;
    this.researchedStationFuel = 0;
    this.researchedStationTube = 0;
    this.researchedRepeater = 1;
    this.activeResearchJobs = [];
    this.researchMails = [];
    this.archivedMails = [];
    this.dismissedFunMails = [];
    this.readMailIds = [];
    this.mailReceivedAt = {};
    this.isDevCheatSave = false;
    this.marsVictoryAwarded = false;
    this.customization = {
      paint: 'default',
      unlockedPaints: ['default'],
      paintPricingVersion: 1,
      lightStyle: 'halogen',
      callsign: 'VEIN-01',
      tabletTheme: 'orange'
    };
    this.applyCustomization();

    // Fahrzeug-Attribute
    this.drillPower = 38;
    this.maxCargo = 12;
    this.maxHull = 50;
    this.hull = 50;
    this._hullBrokenToastShown = false;
    this.maxFuel = 60;
    this.fuel = 60;
    this.fuelEfficiency = 1.0;
    this.moveDuration = 230;
    this.flightSpeed = 140;
    this.flightBoostMult = 1.0;
    this.flightBoostTimer = 0;
    this.moveSpeed = Math.max(80, TILE_SIZE / (this.moveDuration / 1000));
    this.sensorRadius = 1.8;

    // Sicherheit & Rettung
    this.freeRescues = 1;
    this.firstRescueUsed = false;
    this.activeInsurance = null;
    this.isGameOver = false;
    this.hasPurchasedDynamite = false;

    // Gadgets & Komponenten getrennt für Erde und Mars
    this.earthGadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };
    this.marsGadgets = {
      dynamite: 0,
      fuel_canister: 0,
      repair_kit: 0
    };
    this._gadgetsPlanet = 'earth';
    this.gadgets = this.earthGadgets;

    this.components = {
      hydraulic_part: 0,
      titan_alloy: 0,
      laser_lens: 0,
      quantum_chip: 0,
      iron_tube: 0,
      bronze_gear: 0,
      silver_coil: 0,
      crystal_lens: 0,
      titan_bolt: 0,
      quantum_core: 0,
      microprocessor: 0,
      capacitor: 0,
      spectrometer: 0,
      plasma_regulator: 0,
      graviton_core: 0,
      quantum_processor: 0,
      mars_basalt_fiber: 0,
      mars_andesit_plate: 0,
      mars_olivin_lens: 0,
      mars_carbon_core: 0,
      mars_plasma_core: 0
    };

    this.factoryProducts = {
      steel_beam: 0,
      bronze_ingot: 0,
      circuit_board: 0,
      sapphire_glass: 0,
      polished_gem: 0,
      titan_plate: 0,
      obsidian_matrix: 0,
      fusion_rod: 0,
      bar_mars_basalt: 0,
      bar_mars_andesit: 0,
      bar_mars_olivin: 0,
      bar_mars_karbonat: 0
    };

    this.stats = {
      totalTilesMined: 0,
      totalOresMined: {},
      totalCashEarned: 0,
      missionsCompleted: 0,
      researchCompleted: 0
    };

    // Subsysteme & Texturen aktualisieren
    this.upgradeDrill(1);
    this.upgradeEngine(1);
    this.upgradeHull(1);
    this.upgradeCargo(1);
    this.upgradeTank(1);
    this.upgradeSensor(1, 1.8);

    // Position an der Oberfläche
    this.gx = 15;
    this.gy = -1;
    this.x = 15 * TILE_SIZE + TILE_SIZE / 2;
    this.y = -1 * TILE_SIZE + TILE_SIZE / 2;
    this.moveTargetGx = this.gx;
    this.moveTargetGy = this.gy;
    this.moveTargetX = this.x;
    this.moveTargetY = this.y;
    this.state = 'idle';
    this._lastEmittedDepth = -1;
    this._tunnelFuelCache?.invalidate();

    if (this.scene?.tweens && this.sprite) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.sprite) {
      this.sprite.setPosition(this.x, this.y);
    }
    if (this.frontLightSprite) {
      this.updateHeadlightVisibility();
    }
    if (this.scannerRing) {
      this.scannerRing.setPosition(this.x, this.y);
    }
    this.syncAttachments?.();
  }

  setWorkLight(enabled: boolean) {
    this.workLightEnabled = !!enabled;
    this.frontLightEnabled = this.workLightEnabled;
    this.rearLightEnabled = this.workLightEnabled;
    this.updateHeadlightVisibility();
    if (this.scene?.gridSystem) this.scene.gridSystem.tilesDirty = true;
    (soundFx as { play?: (name: string) => void }).play?.('click');
  }

  setFrontLight(enabled: boolean) {
    this.setWorkLight(enabled);
  }

  setRearLight(enabled: boolean) {
    this.setWorkLight(enabled);
  }

  setLightIntensity(intensity: number | string) {
    this.lightIntensity = Math.max(0.1, Math.min(1.0, Number(intensity) || 0.85));
    this.updateHeadlightVisibility();
    if (this.scene?.gridSystem) this.scene.gridSystem.tilesDirty = true;
  }

  setDirectionLock(enabled: boolean) {
    this.directionLockEnabled = !!enabled;
    this.directionLockUserToggled = true;
    if (!this.directionLockEnabled && this.scene?.inputHandler?.lockedDirection) {
      this.scene.inputHandler.cancelLock();
    }
    (soundFx as { play?: (name: string) => void }).play?.('click');
  }

  setAutoDrill(enabled: boolean) {
    this.autoDrillEnabled = !!enabled;
    (soundFx as { play?: (name: string) => void }).play?.('click');
  }

  setHeadlights(enabled: boolean) {
    this.setWorkLight(enabled);
  }

  get headlightsEnabled() {
    return this.workLightEnabled !== undefined ? !!this.workLightEnabled : (this.frontLightEnabled || this.rearLightEnabled);
  }

  updateHeadlightVisibility(_dt?: number) {
    updatePlayerHeadlightVisibility(this, _dt);
  }

  get depthMeters() {
    return Math.max(0, Math.floor(this.gy));
  }

  get rankTitle() {
    const idx = Math.min(RANK_NAMES.length - 1, Math.max(0, this.level - 1));
    return `LVL ${this.level}: ${RANK_NAMES[idx]}`;
  }

  get cargoItemCount() {
    // Wasserproben belegen wie Erze/Gadgets einen Frachtplatz (Manifest & Kapazitätsprüfungen).
    return (this.gadgets?.fuel_canister || 0) + (this.gadgets?.repair_kit || 0) + (this.waterSamples || 0);
  }

  get cargoCount() {
    return (this.cargo ? this.cargo.length : 0) + this.cargoItemCount;
  }

  get freeCargoSlots() {
    return Math.max(0, (this.maxCargo || 12) - this.cargoCount);
  }

  get isCargoFull() {
    return this.cargoCount >= (this.maxCargo || 12);
  }

  getVehicleName() {
    const raw = (this.customization?.callsign || '').trim();
    return raw || 'VEIN-01';
  }

  applyCustomization() {
    applyPlayerCustomization(this);
  }

  upgradeSensor(newTier: number, newRadius?: number) {
    this.sensorTier = newTier;
    const tierData = SENSOR_TIERS[newTier - 1] || SENSOR_TIERS[0];
    this.sensorRadius = newRadius || tierData.radius || 1.8;
    this.drawScanner();
  }

  upgradeEngine(tier: number) {
    this.engineTier = tier;
    const data = ENGINE_TIERS[tier - 1] || ENGINE_TIERS[0];
    const baseMove = data.moveDuration || 230;
    const baseFlight = data.flightSpeed || 140;
    this.moveDuration = this.alienDrillerActive ? Math.max(58, Math.round(baseMove * 0.82)) : baseMove;
    this.flightSpeed = this.alienDrillerActive ? Math.round(baseFlight * 1.35) : baseFlight;
    this.moveSpeed = Math.max(80, TILE_SIZE / (this.moveDuration / 1000));
  }

  drawScanner() {
    drawPlayerScanner(this);
  }

  syncAttachments() {
    syncPlayerAttachments(this);
    if (this.alienDrillerActive && (this.state === PLAYER_STATES.DRILLING || Date.now() < this._xenoLaserHoldUntil)) {
      this.renderXenoLaserOverlay();
    }
  }

  setVehicleVisible(visible: boolean) {
    setPlayerVehicleVisible(this, visible);
  }

  update(delta: number, inputDir: Direction | null) {
    if (soundFx && soundFx.isMenuOpen?.()) {
      soundFx.stopAllLoops?.(true);
      if (this.state === PLAYER_STATES.DRILLING) {
        this.cancelDrilling();
      }
      // Tanken weiter ermöglichen, auch wenn das Menü offen ist
      this.checkDocking(delta);
      return;
    }

    this.lastInputDir = inputDir;

    // Automatischer Steigflug stoppen wenn Oberfläche erreicht (gy <= -1 bzw. y <= -16) oder kein Sprit mehr
    if ((this.gy <= -1 || this.sprite?.y <= -16 || this.fuel <= 0) && this.scene.inputHandler?.isAutoAscending) {
      this.scene.inputHandler.cancelAutoAscend();
    }
    // Automatischer Sinkflug stoppen wenn kein Sprit mehr
    if (this.fuel <= 0 && this.scene.inputHandler?.isAutoDescending) {
      this.scene.inputHandler.cancelAutoDescend();
    }

    if (this.hull > 0) {
      this._hullBrokenToastShown = false;
    }

    this.syncAttachments();
    this.updateMarsRoverGroundVisual();
    // Scheinwerfer-Richtung einmal pro Frame mit delta glätten
    if (this.frontLightSprite) this.updateHeadlightVisibility(delta);
    updatePlayerDamageVisuals(this, delta);

    if (this.state === PLAYER_STATES.FLYING) {
      // Voller Steigflug: Große Düsenstrahlen an, sanfte Schwebedüsen aus
      if (this.leftHoverParticles?.emitting) this.leftHoverParticles.stop();
      if (this.rightHoverParticles?.emitting) this.rightHoverParticles.stop();
    } else {
      // Nicht im Steigflug: Große Düsenstrahlen sicher stoppen
      if (this.leftThrustParticles?.emitting) this.leftThrustParticles.stop();
      if (this.rightThrustParticles?.emitting) this.rightThrustParticles.stop();

      // Prüfen ob Driller in der Luft schwebt (kein Boden unter den Ketten; beim Alien-UFO keine blauen Düsen!)
      const isHovering = !this.alienDrillerActive && this.state !== PLAYER_STATES.DRILLING && this.isHoveringInAir();
      if (isHovering) {
        if (!this.leftHoverParticles?.emitting) {
          this.leftHoverParticles?.start();
          this.rightHoverParticles?.start();
        }
      } else {
        if (this.leftHoverParticles?.emitting) {
          this.leftHoverParticles?.stop();
          this.rightHoverParticles?.stop();
        }
      }
    }

    const isXenoLaserActive = this.alienDrillerActive && (this.state === PLAYER_STATES.DRILLING || Date.now() < this._xenoLaserHoldUntil);
    if (!isXenoLaserActive) {
      if (this.xenoLaserGfx) {
        this.xenoLaserGfx.clear();
      }
      // Sicherstellen, dass der UFO-Laser-Sound sauber ausgeht, sobald nicht mehr gelasert wird
      if (this.state !== PLAYER_STATES.DRILLING && soundFx._drillActive) {
        soundFx.stopDrilling();
      }
    }

    // Prüfen ob Spieler an der Oberfläche ist und auftankt
    this.checkDocking(delta);

    // Lava-Nähe Hitze-Gefahr (ab 140m Tiefe)
    if (this.gy >= 140 && this.state !== PLAYER_STATES.DOCKING) {
      this.checkLavaProximity(delta);
    }

    // Kontinuierliche, butterweiche Bewegung über Delta-Ticks (ohne Tween-Hänger)
    if (this.state === PLAYER_STATES.MOVING) {
      this.processMoving(delta, inputDir);
      return;
    }

    // Wenn gerade kontinuierlich flüssig nach oben geflogen wird
    if (this.state === PLAYER_STATES.FLYING) {
      this.processFlying(delta, inputDir);
      return;
    }

    // Wenn gerade gebohrt wird
    if (this.state === PLAYER_STATES.DRILLING) {
      if (!this.drillTarget) {
        this.cancelDrilling();
      } else {
        // Wenn der Spieler eine ANDERE Richtung eingibt/tippt:
        // Aktuelles Bohren sofort abbrechen und in die neue Richtung steuern/bohren!
        if (inputDir) {
          const dx = this.drillTarget.gx - this.gx;
          const dy = this.drillTarget.gy - this.gy;
          let currentDrillDir = null;
          if (dy > 0) currentDrillDir = 'DOWN';
          else if (dy < 0) currentDrillDir = 'UP';
          else if (dx > 0) currentDrillDir = 'RIGHT';
          else if (dx < 0) currentDrillDir = 'LEFT';

          if (currentDrillDir && inputDir !== currentDrillDir) {
            this.cancelDrilling();
            this.handleInput(inputDir);
            return;
          }
        }

        // Wenn keine neue Richtung angegeben wird (z. B. losgelassen):
        // Ungestört weiterbohren, bis der Block zerstört ist!
        this.processDrilling(delta);
        return;
      }
    }

    // Eingaben verarbeiten
    if (inputDir) {
      const handled = this.handleInput(inputDir);
      if (handled && this.state === PLAYER_STATES.MOVING) {
        this.processMoving(delta, inputDir);
      }
    }
  }

  get cash() {
    return this._cash !== undefined ? this._cash : 10;
  }

  set cash(val) {
    this._cash = Math.max(0, Math.round(Number(val) || 0));
  }

  getChargeSpeed() {
    return computeChargeSpeed(this.scene?.baseSystem, this.scene?.currentPlanet);
  }

  getRepairSpeed() {
    return computeRepairSpeed(this.scene?.baseSystem, this.scene?.currentPlanet);
  }

  getTankData() {
    const tier = Math.max(1, Math.min(TANK_TIERS.length, this.tankTier || 1));
    return TANK_TIERS[tier - 1];
  }

  upgradeTank(tier: number) {
    this.tankTier = tier;
    const data = TANK_TIERS[tier - 1] || TANK_TIERS[0];
    const prevMax = this.maxFuel || 60;
    this.maxFuel = data.maxFuel + (this.alienDrillerActive ? 5000 : 0);
    this.fuelEfficiency = getTankEfficiency(tier);
    this.fuel = Math.min(this.maxFuel, Math.max(0, this.fuel + Math.max(0, this.maxFuel - prevMax)));
  }

  getHullData() {
    const tier = Math.max(1, Math.min(HULL_TIERS.length, this.hullTier || 1));
    return HULL_TIERS[tier - 1];
  }

  upgradeHull(tier: number) {
    this.hullTier = tier;
    const data = HULL_TIERS[tier - 1] || HULL_TIERS[0];
    const prevMax = this.maxHull || 100;
    this.maxHull = data.maxHull + (this.alienDrillerActive ? 5000 : 0);
    this.hull = Math.min(this.maxHull, Math.max(0, this.hull + Math.max(0, this.maxHull - prevMax)));
  }

  getEngineData() {
    const tier = Math.max(1, Math.min(ENGINE_TIERS.length, this.engineTier || 1));
    return ENGINE_TIERS[tier - 1];
  }

  getCargoData() {
    const tier = Math.max(1, Math.min(CARGO_TIERS.length, this.cargoTier || 1));
    return CARGO_TIERS[tier - 1];
  }

  getDrillData() {
    const tier = Math.max(1, Math.min(DRILL_TIERS.length, this.drillTier || 1));
    return DRILL_TIERS[tier - 1];
  }

  getDrillTextureKey(frame: number | null = null, isTrackFrame = false, _forceGroundRover = false) {
    return getPlayerDrillTextureKey(this, frame, isTrackFrame, _forceGroundRover);
  }

  getPaintedTextureKey(baseKey: string) {
    return getPlayerPaintedTextureKey(this, baseKey);
  }

  updateDrillTexture(frame: number | null = null, isTrackFrame = false) {
    updatePlayerDrillTexture(this, frame, isTrackFrame);
  }

  updateMarsRoverGroundVisual(frame: number | null = null, isTrackFrame = false) {
    updatePlayerMarsRoverGroundVisual(this, frame, isTrackFrame);
  }

  upgradeDrill(tier: number) {
    this.drillTier = Math.max(1, Math.min(DRILL_TIERS.length, tier || 1));
    const basePower = DRILL_DPS[this.drillTier - 1] || 38;
    this.drillPower = this.alienDrillerActive ? Math.round(basePower * 2.5) : basePower;
    this.updateDrillTexture();
  }

  upgradeCargo(tier: number) {
    this.cargoTier = tier;
    const cargoData = CARGO_TIERS[(this.cargoTier || 1) - 1] || CARGO_TIERS[0];
    const researchTier = this.marsResearch?.shuttleCargo || 0;
    const mult = researchTier === 1 ? 1.10 : (researchTier === 2 ? 1.20 : (researchTier >= 3 ? 1.35 : 1.0));
    this.maxCargo = Math.round(cargoData.maxCargo * mult) + (this.alienDrillerActive ? 500 : 0);
  }

  getXenoLaserHalfWidth(): number {
    const tier = Math.max(1, Math.min(3, Number(this.xenoLaserTier) || 1));
    return tier; // Stufe 1 -> ±1 (3 Reihen), Stufe 2 -> ±2 (5 Reihen), Stufe 3 -> ±3 (7 Reihen)
  }

  setAlienDrillerActive(active: boolean) {
    this.alienDrillerActive = !!(active && this.alienDrillerUnlocked);
    this.upgradeDrill(this.drillTier || 1);
    this.upgradeCargo(this.cargoTier || 1);
    this.upgradeTank(this.tankTier || 1);
    this.upgradeHull(this.hullTier || 1);
    this.upgradeEngine(this.engineTier || 1);
    if (this.alienDrillerActive) {
      this.leftThrustParticles?.stop();
      this.rightThrustParticles?.stop();
      this.leftHoverParticles?.stop();
      this.rightHoverParticles?.stop();
    } else {
      this.xenoLaserGfx?.clear();
    }
    (soundFx as any).setUfoAudioMode?.(this.alienDrillerActive);
    this.updateDrillTexture();
  }

  hasArtifact(_id: string) {
    return false;
  }

  addArtifact(_id: string) {
    return false;
  }

  getTntBlastSize() {
    const tier = Math.max(1, Math.min(5, this.researchedTnt || 1));
    return 1 + 2 * tier; // Tier 1 -> 3x3, Tier 2 -> 5x5, Tier 3 -> 7x7, Tier 4 -> 9x9, Tier 5 -> 11x11
  }

  /** Wechselt das aktive Ausrüstungs-Inventar sauber zwischen Erde und Mars. */
  syncGadgetsForPlanet(planet: 'earth' | 'mars') {
    const target: 'earth' | 'mars' = planet === 'mars' ? 'mars' : 'earth';
    if (!this.earthGadgets) this.earthGadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if (!this.marsGadgets) this.marsGadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    const prev: 'earth' | 'mars' = this._gadgetsPlanet === 'mars' ? 'mars' : 'earth';
    if (this.gadgets) {
      if (prev === 'mars') this.marsGadgets = this.gadgets;
      else this.earthGadgets = this.gadgets;
    }
    this._gadgetsPlanet = target;
    this.gadgets = target === 'mars' ? this.marsGadgets : this.earthGadgets;
  }

  useDynamite() {
    return this.scene?.useDynamite?.();
  }

  detonateAllTnt() {
    return this.scene?.detonateAllTnt?.();
  }

  useFuelCanister() {
    if (!this.gadgets) this.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if ((this.gadgets.fuel_canister || 0) <= 0) {
      this.scene.hud?.showToast('Kein Treibstoff-Kanister im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }
    if (this.fuel >= this.maxFuel) {
      this.scene.hud?.showToast('Treibstofftank ist bereits voll!', 'info');
      return false;
    }
    this.gadgets.fuel_canister--;
    const refillAmount = Math.round(20 + (this.maxFuel || 60) * 0.25);
    const added = Math.min(refillAmount, this.maxFuel - this.fuel);
    this.fuel += added;
    soundFx.playItemUse();
    this.scene.hud?.showToast(`⛽ +${Math.round(added)}L Notfall-Treibstoff nachgefüllt!`, 'success');
    this.scene.events?.emit('player_updated');
    return true;
  }

  useRepairKit() {
    if (!this.gadgets) this.gadgets = { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    if ((this.gadgets.repair_kit || 0) <= 0) {
      this.scene.hud?.showToast('Kein Reparatur-Kit im Vorrat!', 'warning');
      soundFx.playError();
      return false;
    }
    if (this.hull >= this.maxHull) {
      this.scene.hud?.showToast('Panzerung ist bereits intakt!', 'info');
      return false;
    }
    this.gadgets.repair_kit--;
    const repairAmount = Math.round(30 + (this.maxHull || 50) * 0.35);
    const repaired = Math.min(repairAmount, this.maxHull - this.hull);
    this.hull += repaired;
    soundFx.playItemUse();
    this.scene.hud?.showToast(`🧰 +${Math.round(repaired)} HP Notfall-Reparatur durchgeführt!`, 'success');
    this.scene.events?.emit('player_updated');
    return true;
  }

  checkLavaProximity(delta: number) {
    if (this.alienDrillerActive) return;
    this.lavaCheckTimer = (this.lavaCheckTimer || 0) + delta;
    if (this.lavaCheckTimer < 1100) return;
    this.lavaCheckTimer = 0;

    const neighbors = [
      { gx: this.gx + 1, gy: this.gy },
      { gx: this.gx - 1, gy: this.gy },
      { gx: this.gx, gy: this.gy + 1 },
      { gx: this.gx, gy: this.gy - 1 }
    ];

    let nearLava = false;
    for (const n of neighbors) {
      const tile = this.gridSystem.getTile(n.gx, n.gy);
      if (tile && tile.type === 'tile_lava') {
        nearLava = true;
        break;
      }
    }

    if (nearLava) {
      const heatDmg = Math.round(10 + Math.min(35, (this.gy || 0) * 0.02));
      this.takeDamage(heatDmg);
      this.scene.hud?.showToast(`🔥 Gluthitze nahe Magma-Ader! -${heatDmg} HP`, 'danger');
    }
  }

  getSensorData() {
    const tier = Math.max(1, Math.min(SENSOR_TIERS.length, this.sensorTier || 1));
    return SENSOR_TIERS[tier - 1];
  }

  checkDocking(delta: number) {
    checkPlayerDocking(this, delta);
  }

  updateFuelArm(shouldDeploy: boolean, delta: number, customPumpBase: { x: number; y: number } | null = null) {
    updatePlayerFuelArm(this, shouldDeploy, delta, customPumpBase);
  }

  updateRepairArm(shouldDeploy: boolean, delta: number) {
    updatePlayerRepairArm(this, shouldDeploy, delta);
  }

  handleInput(dir: Direction) {
    if (soundFx && soundFx._refuelActive && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    const atSurface = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);
    // Am Schachteinstieg (gy = 0) ist ein Nothochklettern zur Oberfläche auch ohne
    // Treibstoff erlaubt, damit ein leerer Tank dort nicht zum Soft-Lock wird.
    const canEscapeEntrance = this.gy === 0 && dir === 'UP';
    if (this.fuel <= 0 && !atSurface && !canEscapeEntrance) {
      soundFx.stopDrive();
      return false; // Kein Treibstoff unter Tage
    }
    // Ohne Treibstoff gar nicht erst in den Schacht einfahren
    if (this.fuel <= 0 && dir === 'DOWN' && this.gy <= -1) {
      soundFx.stopDrive();
      this.scene.events?.emit('notify', 'Kein Treibstoff – Schachteinstieg gesperrt. Tanke am Hangar auf.');
      if (this.scene.inputHandler?.lockedDirection === 'DOWN') {
        this.scene.inputHandler.cancelLock();
      }
      return false;
    }

    if (this.state === PLAYER_STATES.IDLE) {
      this.resetSpeedBoosts();
    } else {
      if (dir !== 'UP') {
        this.flightBoostTimer = 0;
        this.flightBoostMult = 1.0;
      }
      if (dir !== 'DOWN') {
        this._descentBoostTimer = 0;
        this._descentBoostMult = 1.0;
      }
    }

    let targetGx = this.gx;
    let targetGy = this.gy;

    // Richtungs-Textur & Bohrkopf anpassen
    if (dir === 'LEFT') {
      targetGx--;
      this.setVisualDirection('LEFT');
    } else if (dir === 'RIGHT') {
      targetGx++;
      this.setVisualDirection('RIGHT');
    } else if (dir === 'DOWN') {
      targetGy++;
      this.setVisualDirection('DOWN');
    } else if (dir === 'UP') {
      // Wenn das Fahrzeug bereits an der Oberfläche ist (gy <= -1 oder y <= -16),
      // kann es nicht in die Luft / den Himmel fliegen!
      if (this.sprite.y <= -16 || this.gy <= -1) {
        soundFx.stopDrive();
        if (this.scene.inputHandler?.lockedDirection === 'UP') {
          this.scene.inputHandler.cancelLock();
        }
        return false;
      }

      // Rettungsweg aus dem Schachteinstieg (gy = 0): Auch mit leerem Tank kann
      // das Fahrzeug ein Feld nach oben auf die Oberfläche zurückfahren (nur wenn gy=0 tatsächlich frei ist).
      if (this.gy === 0 && this.fuel <= 0 && !this.gridSystem.isSolid(this.gx, 0)) {
        soundFx.stopDrive();
        this.setVisualDirection('UP');
        this.moveTo(this.gx, -1);
        return true;
      }

      // Prüfen ob die Kachel direkt über dem Bohrer feste Erde / Erz ist
      const checkGy = Math.floor((this.sprite.y - TILE_SIZE / 2 - 2) / TILE_SIZE);
      if (checkGy >= 0 && this.gridSystem.isSolid(this.gx, checkGy)) {
        // NACH OBEN BOHREN!
        const tile = this.gridSystem.getTile(this.gx, checkGy);
        if (!tile || tile.indestructible || checkGy === 0) {
          soundFx.stopDrive();
          if (this.scene.inputHandler?.lockedDirection === 'UP') {
            this.scene.inputHandler.cancelLock();
          }
          return false;
        }

        soundFx.stopDrive();
        this.setVisualDirection('UP');
        this.startDrilling(this.gx, checkGy);
        return true;
      }

      // Wenn frei: Flüssigen Flug starten (Ketten und Bohrer stehen still!)
      soundFx.stopDrive();
      if (soundFx._drillActive) soundFx.stopDrilling(true);
      this._xenoLaserHoldUntil = 0;
      this.xenoLaserGfx?.clear();
      this.state = PLAYER_STATES.FLYING;
      this.trackFrame = 0;
      this.trackAnimTimer = 0;
      this.updateDrillTexture();
      this.flySoundTimer = 0;
      soundFx.startJetpack();
      return true;
    }

    // Grenzprüfung Weltbreite (Oberfläche umfasst alle Gebäude von Drohnen-Hangar gx -16 bis Kraftwerk gx 42; Untertage prozedural endlos)
    const minGx = targetGy <= 0 ? -60 : -1000;
    const maxGx = targetGy <= 0 ? 70 : 1000;
    if (targetGx < minGx || targetGx > maxGx) {
      soundFx.stopDrive();
      if (this.scene.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return false;
    }

    // Prüfen ob Zielfeld solid ist (für LINKS, RECHTS, UNTEN)
    const isTargetSolid = this.gridSystem.isSolid(targetGx, targetGy);

    if (!isTargetSolid) {
      // Freies Feld: normale Fahrt
      soundFx.startDrive();
      this.moveTo(targetGx, targetGy);
      this.consumeFuel(0.3);
      return true;
    } else {
      // Festes Feld: Bohren
      soundFx.stopDrive();
      const tile = this.gridSystem.getTile(targetGx, targetGy);
      if (!tile || tile.indestructible || targetGy === 0) {
        if (this.scene.inputHandler?.lockedDirection === dir) {
          this.scene.inputHandler.cancelLock();
        }
        return false;
      }

      this.startDrilling(targetGx, targetGy);
      return true;
    }
  }

  processFlying(delta: number, inputDir: Direction | null) {
    const inputHandler = this.scene.inputHandler;
    const isUpActive = (inputDir === 'UP') ||
      (inputHandler && (inputHandler.cursors?.up?.isDown || inputHandler.wasd?.W?.isDown || inputHandler.flyButtonPressed || inputHandler.touchDirection === 'UP' || inputHandler.isAutoAscending));

    // Wenn kein Treibstoff mehr vorhanden ist oder Aufstieg beendet wurde
    if (this.fuel <= 0 || !isUpActive) {
      // Boost zurücksetzen wenn Taste losgelassen
      this.resetSpeedBoosts();
      this.stopFlying();
      return;
    }

    const dt = Math.min(delta, 100) / 1000;

    // ── Vertikaler Geschwindigkeits-Boost (kontinuierlich linear bis 8×) ────
    this.flightBoostTimer += dt;
    const flightAccelSec = Math.max(0, this.flightBoostTimer - 1.0);
    this.flightBoostMult = Math.min(8.0, 1.0 + flightAccelSec * 0.7);

    // ── Oberflächen- & Decken-Bremse ────────────────────────────────────────
    // Die Verlangsamung zum Flugende dem erreichten Speed anpassen!
    let effectiveBoost = this.flightBoostMult;

    // Nächste gebaute Untertage-Tankanlage direkt am Schacht über dem Fahrzeug finden (zum Abbremsen & Anhalten)
    // Nur anhalten, wenn der aktuelle Tank (inkl. 12% Sicherheitspuffer) NICHT sicher bis zur Oberfläche reicht!
    const activePlanet = this.scene?.currentPlanet === 'mars' ? 'mars' : 'earth';
    const subStations = (this.scene?.baseSystem as any)?.subsurfaceStations;
    let upcomingFuelStation: { id: string; gx: number; gy: number; stopY: number } | null = null;
    if (Array.isArray(subStations) && subStations.length > 0 && this.fuel < this.maxFuel * 0.98) {
      const surfacePlan = computeReturnFuelPlan({
        gx: this.gx,
        gy: this.gy,
        spriteY: this.sprite?.y ?? null,
        fuelEfficiency: this.fuelEfficiency,
        flightSpeed: this.flightSpeed,
        marsVacuumFuelLevel: this.marsResearch?.vacuumThermo || 0,
        nearbyStation: null,
        subsurfaceStations: [],
        currentPlanet: activePlanet
      });
      const needsRefuelForSurface = this.fuel < (surfacePlan.cost * 1.12 + 2);
      if (needsRefuelForSurface) {
        let bestFuelDistY = Infinity;
        for (const st of subStations) {
          if (!st || !st.isBuilt) continue;
          if (st.type !== 'fuel' && st.type !== 'geothermal') continue;
          const stPlanet = st.planet === 'mars' ? 'mars' : 'earth';
          if (stPlanet !== activePlanet) continue;
          if (Math.abs((st.gx || 0) - this.gx) > 2) continue;
          const stId = String(st.id || `${st.gx},${st.gy}`);
          const stopY = st.gy * TILE_SIZE + TILE_SIZE / 2;
          if (this._lastFuelStationStopId === stId) {
            // Erst wieder aktivieren, wenn Spieler sich deutlich von der Station entfernt hat
            if (Math.abs(this.sprite.y - stopY) > TILE_SIZE * 3) {
              this._lastFuelStationStopId = null;
            } else {
              continue;
            }
          }
          const distY = this.sprite.y - stopY;
          if (distY > 0 && distY < bestFuelDistY) {
            bestFuelDistY = distY;
            upcomingFuelStation = { id: stId, gx: st.gx, gy: st.gy, stopY };
          }
        }
      }
    }

    if (this.flightBoostTimer >= 3.0 || this.flightBoostMult > 1.2 || this._activeFlightPeakBoost) {
      // Höchstgeschwindigkeit während des Bremsvorgangs festhalten, damit der Bremsweg nicht mitten im Bremsen schrumpft
      const peakSpeed = Math.max(this.flightBoostMult, this._activeFlightPeakBoost || 1.0);
      const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));

      // Bremsweg skaliert dynamisch mit dem erreichten Speed:
      // Bei leichtem Boost (~1.9x): ca. 6.7 Kacheln (~214px)
      // Bei maximalem Boost (8.0x): volle 18 Kacheln (576px)
      const brakeTiles = 5 + boostRatio * 13;
      const BRAKE_DIST = brakeTiles * TILE_SIZE;

      // Bremsstärke und Mindestgeschwindigkeit am Touchdown skaliert mit dem Speed:
      // Bei niedrigem Speed sanft auf ~0.85x abfangen (kein Kriechen aus weiter Ferne)
      // Bei Höchstgeschwindigkeit kraftvoll bis auf 0.18x herunterbremsen
      const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
      const brakeExponent = 1.2 + boostRatio * 0.5;

      let nearestStopDist = Infinity;

      // 1. Distanz zur Erdoberfläche (Erdoberfläche-Niveau gy = -1, y = -16)
      const surfaceStopY = -16;
      if (this.sprite.y > surfaceStopY) {
        nearestStopDist = this.sprite.y - surfaceStopY;
      }

      // 2. Distanz zu festen Deckenkacheln im Schacht / Stollen
      const currentHeadGy = Math.floor((this.sprite.y - TILE_SIZE / 2) / TILE_SIZE);
      const headLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
      const headRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
      const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

      for (let dy = 1; dy <= maxCheckTiles; dy++) {
        const checkGy = currentHeadGy - dy;
        if (checkGy >= 0) {
          if (this.gridSystem.isSolid(headLeftGx, checkGy) || this.gridSystem.isSolid(headRightGx, checkGy)) {
            // Unterkante des festen Blocks: (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2
            const ceilingBottomY = (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2;
            const distToCeiling = this.sprite.y - ceilingBottomY;
            if (distToCeiling < nearestStopDist) {
              nearestStopDist = distToCeiling;
            }
            break;
          }
        }
      }

      // 3. Distanz zur nächsten Untertage-Tankanlage im Schacht (sanftes Abbremsen vor Halt)
      if (upcomingFuelStation) {
        const distToFuel = this.sprite.y - upcomingFuelStation.stopY;
        if (distToFuel > 0 && distToFuel < nearestStopDist) {
          nearestStopDist = distToFuel;
        }
      }

      if (nearestStopDist < BRAKE_DIST) {
        this._activeFlightPeakBoost = peakSpeed;
        const progress = Math.max(0, Math.min(1, Math.max(0, nearestStopDist) / BRAKE_DIST));
        const brakeFactor = Math.pow(progress, brakeExponent);
        effectiveBoost = minFactor + (peakSpeed - minFactor) * brakeFactor;
        // Internen Flug-Boost abbauen, damit nach der Landung kein Rest-Boost verbleibt
        this.flightBoostMult = Math.min(this.flightBoostMult, Math.max(1.0, effectiveBoost));
      } else {
        this._activeFlightPeakBoost = null;
      }
    } else {
      this._activeFlightPeakBoost = null;
    }

    const isMarsPlanet = this.scene?.currentPlanet === 'mars';
    const baseSpeed = (this.flightSpeed || 140) * (isMarsPlanet ? 1.22 : 1.0);
    const effectiveSpeed = baseSpeed * effectiveBoost;

    // Treibstoffverbrauch konstant – auf dem Mars dank 0,38g spürbar sparsamer beim Aufsteigen!
    this.consumeFuel(dt * (isMarsPlanet ? 1.25 : 1.8));

    // Zwei sichtbare blaue Jetpack-Strahlen unter dem Fahrgestell (nicht beim Alien-UFO!)
    if (!this.alienDrillerActive) {
      const n1X = this.sprite.x - 7;
      const n1Y = this.sprite.y + 15;
      const n2X = this.sprite.x + 7;
      const n2Y = this.sprite.y + 15;

      this.leftThrustParticles.setPosition(n1X, n1Y);
      this.rightThrustParticles.setPosition(n2X, n2Y);

      if (!this.leftThrustParticles.emitting) {
        this.leftThrustParticles.start();
        this.rightThrustParticles.start();
      }
    } else if (this.leftThrustParticles?.emitting) {
      this.leftThrustParticles.stop();
      this.rightThrustParticles.stop();
    }

    // Jetpack-Sound dauerhaft laufen lassen (ohne ständiges Neu-Initialisieren)
    if (!soundFx._jetpackActive) {
      soundFx.startJetpack();
    }

    // Flüssiger Aufstieg mit dynamischer Boost-Geschwindigkeit
    const dy = effectiveSpeed * dt;
    const nextY = this.sprite.y - dy;

    // Horizontale Steuerung während des Flugs (konsistente Geschwindigkeit wie Steigflug)
    let isSteeringHoriz = false;
    if (inputHandler) {
      const isLeft = inputHandler.cursors?.left?.isDown || inputHandler.wasd?.A?.isDown || inputHandler.touchDirection === 'LEFT';
      const isRight = inputHandler.cursors?.right?.isDown || inputHandler.wasd?.D?.isDown || inputHandler.touchDirection === 'RIGHT';
      const horizSpeed = baseSpeed * dt;

      const topGy = Math.floor((this.sprite.y - 10) / TILE_SIZE);
      const bottomGy = Math.floor((this.sprite.y + 10) / TILE_SIZE);

      if (isLeft) {
        isSteeringHoriz = true;
        const nextX = this.sprite.x - horizSpeed;
        const leftGx = Math.floor((nextX - 10) / TILE_SIZE);
        const minGx = this.sprite.y <= -16 ? -60 : -1000;
        const canMoveLeft = leftGx >= minGx && (
          this.sprite.y <= -16 ||
          ((topGy < 0 || !this.gridSystem.isSolid(leftGx, topGy)) &&
           (bottomGy < 0 || !this.gridSystem.isSolid(leftGx, bottomGy)))
        );
        if (canMoveLeft) {
          this.sprite.x = nextX;
          this.x = nextX;
          this.gx = Math.round((this.x - TILE_SIZE / 2) / TILE_SIZE);
          this.setVisualDirection('LEFT');
        }
      } else if (isRight) {
        isSteeringHoriz = true;
        const nextX = this.sprite.x + horizSpeed;
        const rightGx = Math.floor((nextX + 10) / TILE_SIZE);
        const maxGx = this.sprite.y <= -16 ? 70 : 1000;
        const canMoveRight = rightGx <= maxGx && (
          this.sprite.y <= -16 ||
          ((topGy < 0 || !this.gridSystem.isSolid(rightGx, topGy)) &&
           (bottomGy < 0 || !this.gridSystem.isSolid(rightGx, bottomGy)))
        );
        if (canMoveRight) {
          this.sprite.x = nextX;
          this.x = nextX;
          this.gx = Math.round((this.x - TILE_SIZE / 2) / TILE_SIZE);
          this.setVisualDirection('RIGHT');
        }
      }
    }

    // Sanfte Zentrierung im Schacht bei geradem Aufstieg (verhindert Hängenbleiben an Schachtwänden)
    if (!isSteeringHoriz && this.sprite.y > -16) {
      const targetCenterX = this.gx * TILE_SIZE + TILE_SIZE / 2;
      const diffX = targetCenterX - this.sprite.x;
      if (Math.abs(diffX) > 0.4) {
        this.sprite.x += Math.sign(diffX) * Math.min(Math.abs(diffX), baseSpeed * 0.3 * dt);
        this.x = this.sprite.x;
      }
    }

    // Gesweepte Kollisionsprüfung mit allen Deckenkacheln zwischen aktuellem Kopf und nextY
    // (verhindert Tunneling durch gy = 0 / Oberflächenkruste oder feste Decken bei hohem Flugtempo!)
    const prevHeadY = this.sprite.y - TILE_SIZE / 2;
    const nextHeadY = nextY - TILE_SIZE / 2;
    const startCheckGy = Math.floor((prevHeadY - 0.001) / TILE_SIZE);
    const endCheckGy = Math.floor(nextHeadY / TILE_SIZE);
    const headLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
    const headRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);

    let hitCheckGy: number | null = null;
    if (this.sprite.y > -16) {
      const scanTop = Math.max(0, endCheckGy);
      for (let scanGy = startCheckGy; scanGy >= scanTop; scanGy--) {
        if (
          this.gridSystem.isSolid(headLeftGx, scanGy) ||
          this.gridSystem.isSolid(headRightGx, scanGy)
        ) {
          hitCheckGy = scanGy;
          break;
        }
      }
    }

    if (hitCheckGy !== null) {
      const checkGy = hitCheckGy;
      // Decke berührt: Sanft direkt unter der festen Kachel stoppen
      const clampedY = (checkGy + 1) * TILE_SIZE + TILE_SIZE / 2;
      this.sprite.y = clampedY;
      this.y = clampedY;
      this.gy = Math.round((this.y - TILE_SIZE / 2) / TILE_SIZE);

      // Wenn Spieler weiter nach oben steuert: nahtlos Deckenbohren einleiten (niemals in Oberflächenkruste gy=0)!
      const tile = this.gridSystem.getTile(this.gx, checkGy);
      const canDrill = isUpActive && this.gridSystem.isSolid(this.gx, checkGy) && tile && !tile.indestructible && checkGy > 0;

      if (canDrill) {
        this.flySoundTimer = 0;
        soundFx.stopJetpack();
        if (soundFx && soundFx.stopRefuel) {
          soundFx.stopRefuel();
        }
        if (this.leftThrustParticles) {
          this.leftThrustParticles.stop();
        }
        if (this.rightThrustParticles) {
          this.rightThrustParticles.stop();
        }
        this.setVisualDirection('UP');
        this.startDrilling(this.gx, checkGy);
      } else {
        this.stopFlying();
        if (this.scene?.inputHandler?.lockedDirection === 'UP') {
          this.scene.inputHandler.cancelLock();
        }
      }
      return;
    }

    // Automatischer Halt direkt neben einer Untertage-Tankanlage im Schacht (wenn Treibstoff benötigt wird)
    if (upcomingFuelStation && this.sprite.y >= upcomingFuelStation.stopY && nextY <= upcomingFuelStation.stopY) {
      this.sprite.y = upcomingFuelStation.stopY;
      this.y = upcomingFuelStation.stopY;
      this.gy = upcomingFuelStation.gy;
      this._lastFuelStationStopId = upcomingFuelStation.id;
      this.resetSpeedBoosts();
      this.stopFlying();
      if (this.scene?.inputHandler?.lockedDirection === 'UP') {
        this.scene.inputHandler.cancelLock();
      }
      this.checkDepthProgress();
      return;
    }

    // Erreichen der Erdoberfläche (Boden-Niveau gy = -1, y = -16)
    if (nextY <= -16) {
      this.sprite.y = -16;
      this.y = -16;
      this.gy = -1;
      this.resetSpeedBoosts();
      this.stopFlying();
      this.checkDepthProgress();
      return;
    }

    // Kontinuierliche Positionsänderung mit konstanter Geschwindigkeit
    this.sprite.y = nextY;
    this.y = nextY;
    this.gy = (this.y - TILE_SIZE / 2) / TILE_SIZE;
    this.leftThrustParticles?.setPosition(this.sprite.x - 7, this.sprite.y + 15);
    this.rightThrustParticles?.setPosition(this.sprite.x + 7, this.sprite.y + 15);
    this.syncAttachments();
    this.checkDepthProgress();
  }

  isHoveringInAir() {
    if (!this.sprite) return false;

    // Erdoberfläche:
    if (this.sprite.y <= -15) {
      // Über dem Schachteinstieg (gx 19-20) schwebt der Bohrer über dem Abgrund
      return (this.gx >= 19 && this.gx <= 20);
    }

    // Unter Tage: prüfen ob unter den Ketten feste Kacheln liegen
    const footY = this.sprite.y + 17;
    const checkGy = Math.floor(footY / TILE_SIZE);
    if (checkGy < 0) return true;

    const leftGx = Math.floor((this.sprite.x - 8) / TILE_SIZE);
    const rightGx = Math.floor((this.sprite.x + 8) / TILE_SIZE);

    const solidGround = (this.gridSystem && (this.gridSystem.isSolid(leftGx, checkGy) || this.gridSystem.isSolid(rightGx, checkGy)));
    return !solidGround;
  }

  resetSpeedBoosts() {
    this.flightBoostTimer = 0;
    this.flightBoostMult = 1.0;
    this._descentBoostTimer = 0;
    this._descentBoostMult = 1.0;
    this._activeFlightPeakBoost = null;
    this._activeDescentPeakBoost = null;
  }

  stopFlying() {
    this.resetSpeedBoosts();
    this.flySoundTimer = 0;
    soundFx.stopJetpack();
    if (soundFx && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    if (this.leftThrustParticles) {
      this.leftThrustParticles.stop();
    }
    if (this.rightThrustParticles) {
      this.rightThrustParticles.stop();
    }

    // Wenn automatischer Steigflug aktiv war, sauber lösen
    if (this.scene?.inputHandler?.isAutoAscending) {
      this.scene.inputHandler.cancelAutoAscend();
    }

    // Präzise Kachel-Zentrierung beim Beenden des Flugs oder Sinkflugs (stets sauber auf Kachelzentrum einrasten)
    if (this.sprite.y <= -16 || this.gy <= -1) {
      this.sprite.y = -16;
      this.y = -16;
      this.gy = -1;
      this.gx = Math.round((this.sprite.x - TILE_SIZE / 2) / TILE_SIZE);
      this.sprite.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
      this.x = this.sprite.x;
    } else {
      this.gx = Math.round((this.sprite.x - TILE_SIZE / 2) / TILE_SIZE);
      this.gy = Math.round((this.sprite.y - TILE_SIZE / 2) / TILE_SIZE);
      this.sprite.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
      this.sprite.y = this.gy * TILE_SIZE + TILE_SIZE / 2;
      this.x = this.sprite.x;
      this.y = this.sprite.y;
    }

    this.state = PLAYER_STATES.IDLE;
    this.syncAttachments();
    this.checkDepthProgress();
  }

  setVisualDirection(dir: Direction) {
    setPlayerVisualDirection(this, dir);
  }

  moveTo(targetGx: number, targetGy: number, duration: number | null = null) {
    if (this.scene?.tweens) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.state === PLAYER_STATES.IDLE) {
      this.resetSpeedBoosts();
    } else if (targetGy <= this.gy) {
      this._descentBoostTimer = 0;
      this._descentBoostMult = 1.0;
    }
    this.flightBoostTimer = 0;
    this.flightBoostMult = 1.0;
    this.state = PLAYER_STATES.MOVING;
    this.moveTargetGx = targetGx;
    this.moveTargetGy = targetGy;
    this.moveTargetX = targetGx * TILE_SIZE + TILE_SIZE / 2;
    this.moveTargetY = (targetGy <= -1) ? -16 : (targetGy * TILE_SIZE + TILE_SIZE / 2);

    // Orthogonale Begradigung: Falls das Fahrzeug leicht versetzt auf einer Achse anfährt
    // (z. B. nach Beenden des Schwebens), die Querachse sofort bündig ausrichten,
    // damit die gefahrene Strecke immer EXAKT 32 Pixel beträgt und keine zufälligen Verzögerungen auftreten!
    if (targetGx !== this.gx) {
      this.sprite.y = this.moveTargetY;
      this.y = this.moveTargetY;
    } else if (targetGy !== this.gy) {
      this.sprite.x = this.moveTargetX;
      this.x = this.moveTargetX;
    }

    const moveDur = duration !== null ? duration : (this.moveDuration || 230);
    this.moveSpeed = Math.max(80, TILE_SIZE / (moveDur / 1000));
  }

  processMoving(delta: number, inputDir: Direction | null) {
    // Animierte Ketten nur bei horizontaler Fahrt auf festem Untergrund, geschwindigkeitsproportional
    const onGround = !this.isHoveringInAir();
    const isHorizontalMove = Math.abs(this.moveTargetX - this.sprite.x) > 0.1;
    if (onGround && isHorizontalMove) {
      const speedPxPerSec = Math.max(80, this.moveSpeed || 200);
      const frameIntervalMs = Math.max(32, Math.min(110, Math.round(14500 / speedPxPerSec)));
      this.trackAnimTimer = (this.trackAnimTimer || 0) + delta;
      if (this.trackAnimTimer >= frameIntervalMs) {
        this.trackAnimTimer = this.trackAnimTimer % frameIntervalMs;
        this.trackFrame = ((this.trackFrame || 0) + 1) % 4;
        this.updateDrillTexture(this.trackFrame, true);
      }
    } else if (!onGround) {
      if (this.trackFrame !== 0) {
        this.trackFrame = 0;
        this.updateDrillTexture();
      }
    }

    const dt = Math.min(delta, 100) / 1000;

    // Abstiegs-Boost: Alle 3 Sekunden DOWN-Fahrt wird schneller (max. 8×)
    const activeDir = inputDir || this.lastInputDir || (this.scene.inputHandler ? this.scene.inputHandler.getDirection() : null);
    const isMovingDown = (activeDir === 'DOWN') || (this.moveTargetGy > this.gy);

    if (isMovingDown) {
      const isMarsGrav = this.scene?.currentPlanet === 'mars';
      this._descentBoostTimer = (this._descentBoostTimer || 0) + dt;
      const descentAccelSec = Math.max(0, this._descentBoostTimer - (isMarsGrav ? 1.4 : 1.0));
      this._descentBoostMult = Math.min(isMarsGrav ? 5.5 : 8.0, (isMarsGrav ? 0.82 : 1.0) + descentAccelSec * (isMarsGrav ? 0.45 : 0.7));
    } else {
      this._descentBoostTimer = 0;
      this._descentBoostMult = 1.0;
    }

    let descentMult = isMovingDown ? (this._descentBoostMult || 1.0) : 1.0;

    // ── Abbremsen zum Flug-/Abstiegs-Ende nach unten ─────────────────────────
    // Die Verlangsamung zum Flugende dem erreichten Speed anpassen!
    if (isMovingDown && (this._descentBoostTimer >= 3.0 || this._descentBoostMult > 1.2 || this._activeDescentPeakBoost)) {
      const peakSpeed = Math.max(this._descentBoostMult || 1.0, this._activeDescentPeakBoost || 1.0);
      const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));

      const brakeTiles = 5 + boostRatio * 13;
      const BRAKE_DIST = brakeTiles * TILE_SIZE;
      const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
      const brakeExponent = 1.2 + boostRatio * 0.5;

      // Vorausschau für festen Boden
      let distToGround = Infinity;
      const targetGx = this.moveTargetGx;
      const leftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
      const rightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
      const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

      for (let dy = 1; dy <= maxCheckTiles; dy++) {
        const checkGy = this.moveTargetGy + dy;
        if (checkGy >= 0) {
          if (this.gridSystem.isSolid(targetGx, checkGy) || this.gridSystem.isSolid(leftGx, checkGy) || this.gridSystem.isSolid(rightGx, checkGy)) {
            const solidTopY = checkGy * TILE_SIZE;
            distToGround = solidTopY - (this.sprite.y + TILE_SIZE / 2);
            break;
          }
        }
      }

      if (distToGround < BRAKE_DIST) {
        this._activeDescentPeakBoost = peakSpeed;
        const progress = Math.max(0, Math.min(1, Math.max(0, distToGround) / BRAKE_DIST));
        const brakeFactor = Math.pow(progress, brakeExponent);
        const targetMult = minFactor + (peakSpeed - minFactor) * brakeFactor;
        descentMult = Math.min(descentMult, targetMult);
        this._descentBoostMult = Math.min(this._descentBoostMult, Math.max(1.0, descentMult));
      } else {
        this._activeDescentPeakBoost = null;
      }
    } else {
      this._activeDescentPeakBoost = null;
    }

    let step = (this.moveSpeed || 200) * dt * descentMult;

    while (step > 0 && this.state === PLAYER_STATES.MOVING) {
      const dx = this.moveTargetX - this.sprite.x;
      const dy = this.moveTargetY - this.sprite.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 0.001 || step >= dist) {
        // Zielkachel exakt erreicht
        this.sprite.setPosition(this.moveTargetX, this.moveTargetY);
        this.gx = this.moveTargetGx;
        this.gy = this.moveTargetGy;
        this.x = this.moveTargetX;
        this.y = this.moveTargetY;
        this.syncAttachments();
        this.checkDepthProgress();

        step -= dist;

        // Nahtlose Weiterfahrt prüfen (kein 1-Frame-Hänger zwischen Kacheln!)
        const nextDir = inputDir || (this.scene.inputHandler ? this.scene.inputHandler.getDirection() : this.lastInputDir);
        const atSurfaceMoving = this.gy <= -1 || (this.sprite && this.sprite.y <= -16);
        const canEscapeEntranceMoving = this.gy === 0 && this.fuel <= 0 && nextDir === 'UP';
        if (nextDir && (this.fuel > 0 || atSurfaceMoving || canEscapeEntranceMoving)) {
          let nextGx = this.gx;
          let nextGy = this.gy;
          if (nextDir === 'LEFT') nextGx--;
          else if (nextDir === 'RIGHT') nextGx++;
          else if (nextDir === 'DOWN') nextGy++;
          else if (nextDir === 'UP') {
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            this.handleInput(nextDir);
            break;
          }

          // Ohne Treibstoff nicht nahtlos vom Oberflächenrand in den Schacht fahren
          if (nextDir === 'DOWN' && this.gy <= -1 && nextGy === 0 && this.fuel <= 0) {
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            if (this.scene.inputHandler?.lockedDirection === 'DOWN') {
              this.scene.inputHandler.cancelLock();
            }
            break;
          }

          const minGx = nextGy <= 0 ? -60 : -1000;
          const maxGx = nextGy <= 0 ? 70 : 1000;
          if (nextGx < minGx || nextGx > maxGx) {
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            if (this.scene.inputHandler?.lockedDirection) {
              this.scene.inputHandler.cancelLock();
            }
            break;
          }

          const isTargetSolid = this.gridSystem.isSolid(nextGx, nextGy);
          if (!isTargetSolid) {
            // Freies Nachbarfeld: Nahtlos im selben Frame weiterfahren
            if (nextDir !== 'DOWN') {
              this._descentBoostTimer = 0;
              this._descentBoostMult = 1.0;
            } else if (this._descentBoostTimer >= 3.0 || this._descentBoostMult > 1.2 || this._activeDescentPeakBoost) {
              const peakSpeed = Math.max(this._descentBoostMult || 1.0, this._activeDescentPeakBoost || 1.0);
              const boostRatio = Math.max(0, Math.min(1.0, (peakSpeed - 1.0) / 7.0));
              const brakeTiles = 5 + boostRatio * 13;
              const BRAKE_DIST = brakeTiles * TILE_SIZE;
              const minFactor = Math.max(0.18, 0.95 - boostRatio * 0.77);
              const brakeExponent = 1.2 + boostRatio * 0.5;

              let lookDist = Infinity;
              const curLeftGx = Math.floor((this.sprite.x - 7) / TILE_SIZE);
              const curRightGx = Math.floor((this.sprite.x + 7) / TILE_SIZE);
              const maxCheckTiles = Math.min(24, Math.ceil(brakeTiles) + 2);

              for (let dyCheck = 1; dyCheck <= maxCheckTiles; dyCheck++) {
                const cGy = nextGy + dyCheck;
                if (cGy >= 0 && (this.gridSystem.isSolid(nextGx, cGy) || this.gridSystem.isSolid(curLeftGx, cGy) || this.gridSystem.isSolid(curRightGx, cGy))) {
                  lookDist = cGy * TILE_SIZE - (this.sprite.y + TILE_SIZE / 2);
                  break;
                }
              }

              if (lookDist < BRAKE_DIST) {
                this._activeDescentPeakBoost = peakSpeed;
                const p = Math.max(0, Math.min(1, Math.max(0, lookDist) / BRAKE_DIST));
                const bf = Math.pow(p, brakeExponent);
                const tm = minFactor + (peakSpeed - minFactor) * bf;
                descentMult = Math.min(descentMult, tm);
                this._descentBoostMult = Math.min(this._descentBoostMult, Math.max(1.0, descentMult));
                step = Math.min(step, (this.moveSpeed || 200) * dt * descentMult);
              } else {
                this._activeDescentPeakBoost = null;
              }
            }
            this.setVisualDirection(nextDir);
            this.moveTargetGx = nextGx;
            this.moveTargetGy = nextGy;
            this.moveTargetX = nextGx * TILE_SIZE + TILE_SIZE / 2;
            this.moveTargetY = nextGy * TILE_SIZE + TILE_SIZE / 2;
            const moveDur = this.moveDuration || 230;
            this.moveSpeed = Math.max(80, TILE_SIZE / (moveDur / 1000));
            this.consumeFuel(0.3);
            soundFx.startDrive();
          } else {
            // Feste Wand / Gestein: Anhalten oder Bohren starten
            this.state = PLAYER_STATES.IDLE;
            this.resetSpeedBoosts();
            soundFx.stopDrive();
            if (this.autoDrillEnabled !== false) {
              this.handleInput(nextDir);
            } else if (this.scene.inputHandler?.lockedDirection) {
              this.scene.inputHandler.cancelLock();
            }
            break;
          }
        } else {
          // Keine Richtungstaste aktiv: sauber an Kachelmitte anhalten
          this.state = PLAYER_STATES.IDLE;
          this.resetSpeedBoosts();
          this.trackFrame = 0;
          this.updateDrillTexture();
          soundFx.stopDrive();
          break;
        }
      } else {
        // Noch unterwegs zur aktuellen Kachelmitte
        this.sprite.x += (dx / dist) * step;
        this.sprite.y += (dy / dist) * step;
        this.syncAttachments();
        step = 0;
      }
    }

    if (this.state !== PLAYER_STATES.MOVING && this.state !== PLAYER_STATES.DRILLING) {
      if (this.trackFrame !== 0) {
        this.trackFrame = 0;
        this.updateDrillTexture();
      }
    }
  }

  getDrillBitPosition(targetGx: number, targetGy: number) {
    return getPlayerDrillBitPosition(this, targetGx, targetGy);
  }

  startDrilling(targetGx: number, targetGy: number) {
    this.resetSpeedBoosts();
    if (targetGy === 0) {
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    if (this.hull <= 0) {
      if (!this._hullBrokenToastShown) {
        this._hullBrokenToastShown = true;
        this.scene.hud?.showToast('⚠️ Karosserie kritisch beschädigt (0 HP)! Bohrer blockiert – zur Basis zurückkehren oder Reparatur-Kit nutzen!', 'danger');
      }
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    const tile = this.gridSystem.getTile(targetGx, targetGy);
    if (!tile || tile.indestructible) {
      if (this.scene?.inputHandler?.lockedDirection) {
        this.scene.inputHandler.cancelLock();
      }
      return;
    }
    // Sicherheit: nicht bohren wenn der Block schon leer ist (bereits abgebaut)!
    if (!this.gridSystem.isSolid(targetGx, targetGy)) return;

    if (tile.type && [
      TILE_TYPES.BOULDER,
      TILE_TYPES.CACHE,
      TILE_TYPES.LAVA,
      TILE_TYPES.GAS,
      TILE_TYPES.MARS_WATER_SAMPLE
    ].includes(tile.type)) {
      this.discoverSpecialTile(tile.type);
    }

    this.state = PLAYER_STATES.DRILLING;
    this.drillTarget = { gx: targetGx, gy: targetGy };

    const bit = this.getDrillBitPosition(targetGx, targetGy);
    this.drillParticles.setPosition(bit.x, bit.y);
    this.drillParticles.start();
    soundFx.startDrilling();

    // Richtung passend zum Zielblock setzen
    const dx = targetGx - this.gx;
    const dy = targetGy - this.gy;
    if (dy > 0) this.setVisualDirection('DOWN');
    else if (dy < 0) this.setVisualDirection('UP');
    else if (dx > 0) this.setVisualDirection('RIGHT');
    else if (dx < 0) this.setVisualDirection('LEFT');
  }

  processDrilling(delta: number) {
    if (!this.drillTarget) {
      this.cancelDrilling();
      return;
    }

    if (this.fuel <= 0 || this.hull <= 0) {
      this.cancelDrilling();
      return;
    }

    // Spürbarer Treibstoffverbrauch während des schweren Bohrvorgangs durch Gestein
    this.consumeFuel(1.5 * (delta / 1000));

    // Animierte Bohrkopf-Drehung (Spiral-Wendeln wechseln flüssig alle 28ms über 6 Frames)
    this.drillAnimTimer = (this.drillAnimTimer || 0) + delta;
    if (this.drillAnimTimer >= 28) {
      this.drillAnimTimer = 0;
      this.drillFrame = ((this.drillFrame || 0) + 1) % 6;
      this.updateDrillTexture(this.drillFrame);
    }

    // Geräusch: kontinuierlicher Schleifer (startDrilling kümmert sich darum)
    // Kein per-frame playDrillTick() nötig

    // Kryo-Vereisung (Mars-Permafrost): bremst Bohrleistung vorübergehend ab
    const isCryoSlowed = (this._cryoSlowUntil || 0) > Date.now();
    if (isCryoSlowed && !this._cryoTintActive) {
      this._cryoTintActive = true;
      this.sprite?.setTint?.(0x7dd3fc);
    } else if (!isCryoSlowed && this._cryoTintActive) {
      this._cryoTintActive = false;
      this.sprite?.clearTint?.();
    }

    const cryoMult = isCryoSlowed ? 0.55 : 1.0;
    const damage = this.drillPower * cryoMult * (delta / 1000);
    const result = this.gridSystem.damageTile(this.drillTarget.gx, this.drillTarget.gy, damage);

    // XENO-FRÄSE: Nachbarblöcke (3 / 5 / 7 Reihen je nach Ausbaustufe) parallel live weglasern!
    if (this.alienDrillerActive && this.drillTarget) {
      const tx = this.drillTarget.gx;
      const ty = this.drillTarget.gy;
      const isVert = tx === this.gx;
      this._xenoLaserDir = isVert ? (ty > this.gy ? 'DOWN' : 'UP') : (tx > this.gx ? 'RIGHT' : 'LEFT');
      this._xenoLaserHoldUntil = Date.now() + 140;

      const halfW = this.getXenoLaserHalfWidth();
      for (let off = -halfW; off <= halfW; off++) {
        if (off === 0) continue;
        const sgx = isVert ? tx + off : tx;
        const sgy = isVert ? ty : ty + off;
        if (sgy < 1) continue;
        const sideTile = this.gridSystem.getTile(sgx, sgy);
        if (sideTile && !sideTile.indestructible && this.gridSystem.isSolid(sgx, sgy)) {
          const sideRes = this.gridSystem.damageTile(sgx, sgy, damage * 0.95);
          if (sideRes && sideRes.destroyed) {
            const nowDebris = Date.now();
            if (nowDebris - this._lastXenoDebrisMs >= 110) {
              this._lastXenoDebrisMs = nowDebris;
              this.spawnTileDebris(sgx, sgy, sideRes.ore);
            }
            this.stats.totalTilesMined = (this.stats.totalTilesMined || 0) + 1;
            this.addXp(1);
            if (sideRes.ore) {
              this.discoverOre(sideRes.ore);
              this.collectOre(sideRes.ore);
            }
          }
        }
      }
      if (this.drillParticles?.emitting) {
        this.drillParticles.stop();
      }
    }

    if (!result) {
      this.cancelDrilling();
      return;
    }

    if (result.destroyed) {
      const nowDestroyMs = Date.now();
      if (this.alienDrillerActive) {
        this._xenoLaserHoldUntil = nowDestroyMs + 140;
      } else {
        this.xenoLaserGfx?.clear();
        soundFx.stopDrilling();
      }
      this.drillParticles.stop();
      this.updateDrillTexture();
      this.sprite.x = this.x;
      this.sprite.y = this.y;

      const isRareOre = !!(result.ore && RARE_ORE_KEYS.has(result.ore));
      if (!this.alienDrillerActive || nowDestroyMs - this._lastXenoDestroySfxMs >= 130) {
        this._lastXenoDestroySfxMs = nowDestroyMs;
        const material: 'earth' | 'stone' | 'ore' | 'rare_ore' = isRareOre
          ? 'rare_ore'
          : (result.ore ? 'ore' : ((this.drillTarget?.gy ?? 0) < 50 ? 'earth' : 'stone'));
        soundFx.playTileDestroy(material);
        haptics.mine(isRareOre);
      }
      if (this.drillTarget) {
        const nowDebris = Date.now();
        if (!this.alienDrillerActive || nowDebris - this._lastXenoDebrisMs >= 110) {
          this._lastXenoDebrisMs = nowDebris;
          this.spawnTileDebris(this.drillTarget.gx, this.drillTarget.gy, result.ore);
          if (isRareOre) {
            this.spawnRareOreBurst(this.drillTarget.gx, this.drillTarget.gy, result.ore);
          }
        }
      }

      // Statistik: Kachel abgebaut
      this.stats.totalTilesMined = (this.stats.totalTilesMined || 0) + 1;

      // Geringe XP für einfachen Kachelabbau
      this.addXp(1);

      if (result.ore) {
        this.discoverOre(result.ore);
        this.collectOre(result.ore);
      }

      // XENO-FRÄSE: Falls Nachbarblöcke (3 / 5 / 7 Reihen) beim finalen Tick noch stehen, direkt sauber mit abräumen
      if (this.alienDrillerActive && this.drillTarget) {
        const isVerticalDrill = this.drillTarget.gx === this.gx;
        const halfW = this.getXenoLaserHalfWidth();
        for (let off = -halfW; off <= halfW; off++) {
          if (off === 0) continue;
          const sideGx = isVerticalDrill ? this.drillTarget.gx + off : this.drillTarget.gx;
          const sideGy = isVerticalDrill ? this.drillTarget.gy : this.drillTarget.gy + off;
          if (sideGy >= 1 && this.gridSystem.isSolid(sideGx, sideGy)) {
            const sideTile = this.gridSystem.getTile(sideGx, sideGy);
            if (sideTile && !sideTile.indestructible) {
              const sideRes = this.gridSystem.damageTile(sideGx, sideGy, Math.max(999999, (sideTile.hp || 1000) + 10));
              if (sideRes && sideRes.destroyed) {
                const nowDebris = Date.now();
                if (nowDebris - this._lastXenoDebrisMs >= 110) {
                  this._lastXenoDebrisMs = nowDebris;
                  this.spawnTileDebris(sideGx, sideGy, sideRes.ore);
                }
                this.stats.totalTilesMined = (this.stats.totalTilesMined || 0) + 1;
                this.addXp(1);
                if (sideRes.ore) {
                  this.discoverOre(sideRes.ore);
                  this.collectOre(sideRes.ore);
                }
              }
            }
          }
        }
      }

      const nextGx = this.drillTarget.gx;
      const nextGy = this.drillTarget.gy;
      this.drillTarget = null;
      this.moveTo(nextGx, nextGy, this.moveDuration);
    }
  }

  spawnTileDebris(gx: number, gy: number, oreKey?: string | null) {
    spawnPlayerTileDebris(this, gx, gy, oreKey);
  }

  spawnRareOreBurst(gx: number, gy: number, oreKey: string) {
    spawnPlayerRareOreBurst(this, gx, gy, oreKey);
  }

  /** Rendert die 3 hin- und herwedelnden roten Alien-Schneidlaser mittig hinter dem UFO (depth 9.5) direkt in die Steine. */
  renderXenoLaserOverlay() {
    if (!this.sprite || !this.scene?.add?.graphics) return;
    if (!this.xenoLaserGfx) {
      this.xenoLaserGfx = this.scene.add.graphics().setDepth(9.5);
    }
    const g = this.xenoLaserGfx;
    if (!g) return;
    g.clear();

    const dir = this.drillTarget
      ? (this.drillTarget.gx === this.gx
          ? (this.drillTarget.gy > this.gy ? 'DOWN' : 'UP')
          : (this.drillTarget.gx > this.gx ? 'RIGHT' : 'LEFT'))
      : (this._xenoLaserDir || this.currentDirection || 'RIGHT');

    const isVert = dir === 'DOWN' || dir === 'UP';
    const signX = dir === 'RIGHT' ? 1 : (dir === 'LEFT' ? -1 : 0);
    const signY = dir === 'DOWN' ? 1 : (dir === 'UP' ? -1 : 0);
    const nowSec = (this.scene?.time?.now || Date.now()) / 1000;

    // Im vorderen Teil des UFOs hinter der Panzerung (depth 9.5) starten,
    // sodass der Strahlbeginn verdeckt bleibt und die Strahlen sauber vorne austreten
    const originX = this.sprite.x + signX * 16;
    const originY = isVert ? (this.sprite.y + signY * 4.5) : (this.sprite.y + 1);
    const halfW = this.getXenoLaserHalfWidth();
    const refGx = this.drillTarget ? (this.drillTarget.gx - signX) : (this.state === PLAYER_STATES.MOVING ? this.moveTargetGx : this.gx);
    const refGy = this.drillTarget ? (this.drillTarget.gy - signY) : (this.state === PLAYER_STATES.MOVING ? this.moveTargetGy : this.gy);

    const beams: Array<{ ox: number; oy: number; tgx: number; tgy: number }> = [];
    for (let off = -halfW; off <= halfW; off++) {
      const tgx = isVert ? (refGx + off) : (refGx + signX);
      const tgy = isVert ? (refGy + signY) : (refGy + off);
      // Niemals in den Himmel (gy < 1), in die Oberflächenkruste (gy === 0) oder in leere/unzerstörbare Kacheln lasern
      if (tgy < 1) continue;
      if (!this.gridSystem?.isSolid?.(tgx, tgy)) continue;
      const tile = this.gridSystem.getTile?.(tgx, tgy);
      if (!tile || tile.indestructible) continue;
      beams.push({ ox: originX, oy: originY, tgx, tgy });
    }
    if (beams.length === 0) return;

    const pts: Array<{ ox: number; oy: number; ix: number; iy: number }> = [];
    for (let bi = 0; bi < beams.length; bi++) {
      const b = beams[bi];
      const sweep = Math.sin(nowSec * 15 + bi * 2.15) * 11;
      const depthSweep = Math.cos(nowSec * 10 + bi * 1.4) * 5;
      const tileCenterX = b.tgx * TILE_SIZE + TILE_SIZE / 2;
      const tileCenterY = b.tgy * TILE_SIZE + TILE_SIZE / 2;
      pts.push({
        ox: b.ox,
        oy: b.oy,
        ix: isVert ? (tileCenterX + sweep) : (tileCenterX - signX * (4 - depthSweep)),
        iy: isVert ? (tileCenterY - signY * (4 - depthSweep)) : (tileCenterY + sweep)
      });
    }

    // Alle 3 roten Schneidlaser gebündelt zeichnen (nur 3 WebGL-Draw-Calls statt 30+)
    g.lineStyle(5.5, 0xef4444, 0.28);
    g.beginPath();
    for (const p of pts) { g.moveTo(p.ox, p.oy); g.lineTo(p.ix, p.iy); }
    g.strokePath();

    g.lineStyle(2.2, 0xf87171, 0.95);
    g.beginPath();
    for (const p of pts) { g.moveTo(p.ox, p.oy); g.lineTo(p.ix, p.iy); }
    g.strokePath();

    g.lineStyle(0.9, 0xffffff, 1.0);
    g.beginPath();
    for (const p of pts) { g.moveTo(p.ox, p.oy); g.lineTo(p.ix, p.iy); }
    g.strokePath();

    // Kleinteilige Mikro-Funken per fillRect (extrem schnell in WebGL, kein Circle-Tessellation-Overhead)
    const tickStep = Math.floor(nowSec * 28);
    for (let bi = 0; bi < pts.length; bi++) {
      const { ix, iy } = pts[bi];
      g.fillStyle(0xef4444, 0.55);
      g.fillRect(ix - 3, iy - 3, 6, 6);
      g.fillStyle(0xfef08a, 0.95);
      g.fillRect(ix - 1.5, iy - 1.5, 3, 3);
      g.fillStyle(0xffffff, 1.0);
      g.fillRect(ix - 0.8, iy - 0.8, 1.6, 1.6);

      for (let s = 0; s < 5; s++) {
        const ang = (nowSec * 19 + bi * 2.3 + s * 1.25) % (Math.PI * 2);
        const dist = 2.5 + ((s * 2.4 + (tickStep % 6)) % 7);
        const sx = ix + Math.cos(ang) * dist;
        const sy = iy + Math.sin(ang) * dist;
        g.fillStyle(s % 3 === 0 ? 0xffffff : (s % 3 === 1 ? 0xfef08a : 0xfb923c), 0.95);
        g.fillRect(sx - 0.8, sy - 0.8, 1.6, 1.6);
      }
    }
  }

  cancelDrilling() {
    this.resetSpeedBoosts();
    this.state = PLAYER_STATES.IDLE;
    this.drillTarget = null;
    this._xenoLaserHoldUntil = 0;
    this.xenoLaserGfx?.clear();
    this.drillParticles.stop();
    soundFx.stopDrilling();
    this.updateDrillTexture();
    this.sprite.x = this.x;
    this.sprite.y = this.y;
    this.syncAttachments();
  }

  discoverOre(oreType: string) {
    if (!oreType || !ORE_DATA[oreType]) return false;
    if (!this.discoveredOres) this.discoveredOres = new Set();
    if (this.discoveredOres.has(oreType)) return false;

    this.discoveredOres.add(oreType);
    if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
      this.scene.events.emit('ore_discovered', oreType);
    }
    return true;
  }

  collectOre(oreType: string) {
    if (!oreType || !ORE_DATA[oreType]) return;

    // Entdeckungs-Event bei erstem Fund ausführen (auch wenn Laderaum voll sein sollte)
    this.discoverOre(oreType);

    // Statistik: Erzabbau verlässlich erfassen (auch wenn Laderaum voll ist)
    if (!this.stats.totalOresMined) this.stats.totalOresMined = {};
    this.stats.totalOresMined[oreType] = (this.stats.totalOresMined[oreType] || 0) + 1;

    if (this.isCargoFull) {
      this.scene.events.emit('notify', 'Laderaum voll! Kann Erz nicht aufnehmen.');
      soundFx.playCargoFull?.();
      return;
    }

    this.cargo.push(oreType);

    const data = ORE_DATA[oreType];
    const xpGain = computeOreXpGain(data?.value);
    this.addXp(xpGain);

    const val = data ? (data.value || 25) : 25;
    const rarity = val > 8000 ? 5 : val > 2000 ? 4 : val > 450 ? 3 : val > 120 ? 2 : 1;
    const nowGemMs = Date.now();
    if (!this.alienDrillerActive || nowGemMs - this._lastXenoGemSfxMs >= 110) {
      this._lastXenoGemSfxMs = nowGemMs;
      soundFx.playGemCollect(rarity);
    }

    if (this.scene && this.scene.events) {
      this.scene.events.emit('ore_collected', oreType);
    }
  }

  isOreDiscovered(oreKey: string) {
    if (!this.discoveredOres) this.discoveredOres = new Set();
    if (this.discoveredOres.has(oreKey)) return true;
    if (this.cargo && this.cargo.includes(oreKey)) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    if (this.scene?.baseSystem?.depot?.ores?.[oreKey] > 0) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    if (this.stats?.totalOresMined?.[oreKey] > 0) {
      this.discoveredOres.add(oreKey);
      return true;
    }
    return false;
  }

  isProductDiscovered(prodId: string) {
    if (!this.discoveredProducts) this.discoveredProducts = new Set();
    if (this.discoveredProducts.has(prodId)) return true;
    if ((this.factoryProducts?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.components?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if (this.cargo && this.cargo.includes(prodId)) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.scene?.baseSystem?.depot?.products?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.scene?.baseSystem?.depot?.bars?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }
    if ((this.stats?.totalCrafted?.[prodId] || 0) > 0) {
      this.discoveredProducts.add(prodId);
      return true;
    }

    // 1. Schmelz-Barren: Freigeschaltet, sobald das Roherz entdeckt wurde
    if (prodId.startsWith('bar_')) {
      const ore = prodId.replace('bar_', '');
      if (this.isOreDiscovered(ore)) {
        this.discoveredProducts.add(prodId);
        return true;
      }
    }

    // 2. Fabrik-Produkte & Montage-Bauteile: Freigeschaltet, sobald alle Erze des Rezepts entdeckt sind
    if (FACTORY_PRODUCTS && FACTORY_PRODUCTS[prodId]) {
      const recipe = FACTORY_PRODUCTS[prodId].recipe || {};
      const allOresFound = Object.keys(recipe).length > 0 && Object.keys(recipe).every(matKey => {
        const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
        return this.isOreDiscovered(rawKey);
      });
      if (allOresFound) {
        this.discoveredProducts.add(prodId);
        return true;
      }
    }

    // 3. Forscher-Bauteile: Freigeschaltet, sobald alle Erze der Forscher-Aufgabe entdeckt sind
    if (GEOLOGIST_QUESTS) {
      const quest = GEOLOGIST_QUESTS.find(q => q.rewardComp && q.rewardComp.key === prodId);
      if (quest && quest.reqs) {
        const allReqsFound = Object.keys(quest.reqs).length > 0 && Object.keys(quest.reqs).every(ore => this.isOreDiscovered(ore));
        if (allReqsFound) {
          this.discoveredProducts.add(prodId);
          return true;
        }
      }
    }

    return false;
  }

  discoverProduct(prodId: string) {
    if (!this.discoveredProducts) this.discoveredProducts = new Set();
    if (!this.discoveredProducts.has(prodId)) {
      this.discoveredProducts.add(prodId);
      if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
        this.scene.events.emit('product_discovered', prodId);
      }
    }
  }

  discoverSpecialTile(type: string) {
    if (!this.discoveredSpecialTiles) this.discoveredSpecialTiles = new Set();
    if (this.discoveredSpecialTiles.has(type)) return false;
    this.discoveredSpecialTiles.add(type);
    if (!this.scene?.isRestoringState && this.scene && this.scene.events) {
      this.scene.events.emit('special_tile_discovered', type);
    }
    return true;
  }

  isSpecialTileDiscovered(type: string) {
    if (!this.discoveredSpecialTiles) this.discoveredSpecialTiles = new Set();
    return this.discoveredSpecialTiles.has(type);
  }

  checkDepthProgress() {
    const depthMeters = this.depthMeters;
    const isMars = this.scene?.currentPlanet === 'mars';
    if (isMars) {
      if (depthMeters > (this.highestMarsDepthReached || 0)) {
        this.highestMarsDepthReached = depthMeters;
      }
    } else if (depthMeters > this.highestDepthReached) {
      this.highestDepthReached = depthMeters;
    }
    if (this._lastEmittedDepth !== depthMeters) {
      this._lastEmittedDepth = depthMeters;
      if (this.scene && this.scene.events) {
        this.scene.events.emit('depth_changed', depthMeters);
      }
    }
  }

  addXp(amount: number) {
    this.xp += amount;
    while (this.xp >= this.xpNeeded && this.level < 20) {
      this.xp -= this.xpNeeded;
      this.level++;
      this.xpNeeded = computeNextLevelXp(this.xpNeeded, this.level);
      const bonusCash = LEVEL_BONUS_REWARDS[this.level] || (this.level * 2500);
      this.cash += bonusCash;
      if (this.stats) {
        this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + bonusCash;
      }
      soundFx.playPurchase();
      haptics.levelUp();
      this.scene.events.emit('notify', `LEVEL AUFSTIEG: Du bist jetzt ${this.rankTitle}! (+€${bonusCash.toLocaleString('de-DE')} Beförderungs-Prämie)`);
      if (this.level === 10) {
        this.scene.events.emit('notify', 'GEHEIMAKTE DEKLASSIFIZIERT: Das Sperrgebiet im Osten wurde freigegeben! Du kannst nun die Raketen-Startbasis errichten.');
      }
      this.scene.events.emit('level_up', this.level);
      this.scene.events.emit('player_updated');
      this.scene.baseSystem?.updatePurchasableBuildingLabels?.();
    }
  }

  refuel() {
    this.fuel = this.maxFuel;
  }

  consumeFuel(amount: number) {
    // An der Erdoberfläche (gy <= -1 bzw. y <= -16) ist der Spritverbrauch komplett aus!
    if (this.gy <= -1 || (this.sprite && this.sprite.y <= -16)) {
      return true;
    }
    const actualAmount = computeActualFuelDrain(
      amount,
      this.fuelEfficiency,
      this.scene?.currentPlanet === 'mars',
      this.marsResearch?.vacuumThermo || 0
    );
    const oldFuel = this.fuel;
    this.fuel = Math.max(0, this.fuel - actualAmount);
    if (oldFuel > 0 && this.fuel <= 0) {
      if (this.scene && this.scene.events) {
        this.scene.events.emit('fuel_empty');
      }
    }
    return this.fuel > 0;
  }

  getReturnFuelCost() {
    const nearbyStation = this.scene?.baseSystem?.getNearbyStation
      ? this.scene.baseSystem.getNearbyStation(this.gx, this.gy, 2.4)
      : null;
    const currentPlanet = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars' ? 'mars' : 'earth';
    const spriteY = this.sprite ? this.sprite.y : null;
    const atSurface = this.gy <= -1 || (spriteY !== null && spriteY <= -16);
    const isAtNearbyFuel = nearbyStation
      && (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal')
      && nearbyStation.isBuilt !== false
      && ((nearbyStation.planet === 'mars' ? 'mars' : 'earth') === currentPlanet);

    if (!atSurface && !isAtNearbyFuel && this.gridSystem?.destroyedTiles) {
      const tunnelPlan = this._tunnelFuelCache.queryReturnFuel({
        gx: this.gx,
        gy: this.gy,
        spriteY,
        destroyedTiles: this.gridSystem.destroyedTiles,
        subsurfaceStations: this.scene?.baseSystem?.subsurfaceStations || [],
        currentPlanet,
        flightSpeed: this.flightSpeed || 140,
        fuelEfficiency: this.fuelEfficiency || 1.0,
        marsVacuumFuelLevel: this.marsResearch?.vacuumThermo || 0
      });
      if (tunnelPlan) {
        this.returnFuelTarget = tunnelPlan.target;
        return tunnelPlan.cost;
      }
    }

    const plan = computeReturnFuelPlan({
      gx: this.gx,
      gy: this.gy,
      spriteY,
      fuelEfficiency: this.fuelEfficiency,
      flightSpeed: this.flightSpeed,
      marsVacuumFuelLevel: this.marsResearch?.vacuumThermo || 0,
      nearbyStation,
      subsurfaceStations: this.scene?.baseSystem?.subsurfaceStations || [],
      currentPlanet
    });
    this.returnFuelTarget = plan.target;
    return plan.cost;
  }

  getReturnFuelTarget() {
    if (!this.returnFuelTarget) {
      this.getReturnFuelCost();
    }
    return this.returnFuelTarget;
  }

  getReturnFuelPercent() {
    const cost = this.getReturnFuelCost();
    const max = Math.max(1, this.maxFuel || 60);
    return Math.min(100, Math.max(0, (cost / max) * 100));
  }

  takeDamage(amount: number) {
    let actualDamage = amount;
    if (this.scene?.currentPlanet === 'mars' && this.marsResearch?.cryoThermal) {
      const reduction = Math.min(0.6, this.marsResearch.cryoThermal * 0.2); // Stufe 1: -20%, Stufe 2: -40%, Stufe 3: -60%
      actualDamage = Math.max(1, Math.round(amount * (1 - reduction)));
    }
    this.hull = Math.max(0, this.hull - actualDamage);
    soundFx.playDamage();
    if (this.hull <= 0 && !this._hullBrokenToastShown) {
      this._hullBrokenToastShown = true;
      this.scene.hud?.showToast('⚠️ Karosserie kritisch beschädigt (0 HP)! Bohrer blockiert – zur Basis zurückkehren oder Reparatur-Kit nutzen!', 'danger');
    }
  }

  repairHull() {
    this.hull = this.maxHull;
    this._hullBrokenToastShown = false;
  }

  refuelTank() {
    this.fuel = this.maxFuel;
  }

  getOreSellMultiplier(_oreKey: string) {
    return 1.0;
  }

  sellCargo() {
    let total = 0;
    for (const ore of this.cargo) {
      if (ORE_DATA[ore]) {
        const mult = this.getOreSellMultiplier(ore);
        total += Math.round(ORE_DATA[ore].value * mult);
      }
    }
    this.cash += total;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + total;
    this.cargo = [];
    this.scene?.events?.emit('player_updated');
    return total;
  }

  sellSpecificOre(oreType: string, amount = 1) {
    let count = 0;
    const remaining = [];
    for (const ore of this.cargo) {
      if (ore === oreType && count < amount) {
        count++;
      } else {
        remaining.push(ore);
      }
    }
    this.cargo = remaining;
    const val = ORE_DATA[oreType] ? ORE_DATA[oreType].value : 0;
    const mult = this.getOreSellMultiplier(oreType);
    const totalEarned = Math.round(count * val * mult);
    this.cash += totalEarned;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + totalEarned;
    this.scene?.events?.emit('player_updated');
    return { count, totalEarned };
  }

  consumeOre(oreType: string, amount = 1) {
    let count = 0;
    const remaining = [];
    for (const ore of this.cargo) {
      if (ore === oreType && count < amount) {
        count++;
      } else {
        remaining.push(ore);
      }
    }
    this.cargo = remaining;
    return count;
  }

  sellFactoryProduct(productId: string, amount = 1, unitValue = 0) {
    if (!this.factoryProducts) this.factoryProducts = {};
    const available = this.factoryProducts[productId] || 0;
    const count = Math.max(0, Math.min(available, amount));
    if (count <= 0) return 0;
    this.factoryProducts[productId] -= count;
    let val = unitValue;
    if (val <= 0) {
      if (FACTORY_PRODUCTS[productId]) {
        val = FACTORY_PRODUCTS[productId].value;
      } else if (productId.startsWith('bar_')) {
        const rawKey = productId.replace('bar_', '');
        val = getRefinedOreNetValue(rawKey);
      } else {
        val = ORE_DATA[productId]?.value || 0;
      }
    }
    const totalEarned = Math.round(count * val);
    this.cash += totalEarned;
    this.stats.totalCashEarned = (this.stats.totalCashEarned || 0) + totalEarned;
    this.scene?.events?.emit('player_updated');
    return totalEarned;
  }

  hasFactoryProducts() {
    if (!this.factoryProducts) return false;
    return Object.values(this.factoryProducts).some(v => v > 0);
  }

  hasComponents(reqs: Record<string, number> = {}) {
    for (const [key, amt] of Object.entries(reqs)) {
      if ((this.components[key] || 0) < amt) return false;
    }
    return true;
  }

  consumeComponents(reqs: Record<string, number> = {}) {
    for (const [key, amt] of Object.entries(reqs)) {
      this.components[key] = Math.max(0, (this.components[key] || 0) - amt);
    }
  }

  addComponent(key: string, amt = 1) {
    this.components[key] = (this.components[key] || 0) + amt;
  }

  teleportToSurface(message = 'Bergung erfolgreich') {
    this.resetSpeedBoosts();
    this.isGameOver = false;
    if (this.scene) {
      this.scene.isRescueCutsceneActive = false;
    }

    // 1. Alle laufenden Tweens auf dem Sprite abbrechen und Sichtbarkeit garantieren
    if (this.scene && this.scene.tweens) {
      this.scene.tweens.killTweensOf(this.sprite);
    }
    if (this.sprite) {
      this.sprite.setVisible(true);
      this.sprite.setAlpha(1);
      this.sprite.setScale(1);
      this.sprite.setDepth(10);
    }

    // 2. Partikel und Sounds stoppen
    this.flySoundTimer = 0;
    soundFx.stopJetpack();
    soundFx.stopDrilling();
    soundFx.stopDrive();
    if (soundFx && soundFx.stopRefuel) {
      soundFx.stopRefuel();
    }
    if (this.leftThrustParticles) this.leftThrustParticles.stop();
    if (this.rightThrustParticles) this.rightThrustParticles.stop();
    if (this.leftHoverParticles) this.leftHoverParticles.stop();
    if (this.rightHoverParticles) this.rightHoverParticles.stop();
    if (this.drillParticles) this.drillParticles.stop();
    this.cancelDrilling();

    // 3. Exakte aktive Basis-Koordinaten an der Oberfläche
    const isMars = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    this.gx = isMars ? 25 : 15;
    this.gy = -1;
    this.x = this.gx * TILE_SIZE + TILE_SIZE / 2;
    this.y = this.gy * TILE_SIZE + TILE_SIZE / 2;

    this.sprite.setPosition(this.x, this.y);
    this.setVisualDirection('RIGHT');
    this.state = PLAYER_STATES.IDLE;

    // 4. Kamera und Viewport sofort an die Basis binden & Follow reaktivieren (Auftanken erfolgt oben am Hangar)
    if (this.scene && this.scene.cameras && this.scene.cameras.main) {
      const cam = this.scene.cameras.main;
      cam.stopFollow();
      if (this.scene) {
        this.scene._camX = this.x;
        this.scene._camY = this.y;
      }
      cam.centerOn(this.x, this.y);
      if (this.gridSystem) {
        this.gridSystem.updateViewport(cam, this);
      }
    }

    soundFx.playJetpack();
    if (this.scene && this.scene.events) {
      this.scene.events.emit('notify', message);
    }
  }
}
