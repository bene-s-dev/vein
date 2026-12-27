/**
 * BaseSystem.js
 * Verwaltet die Oberflächen-Gebäude (Hangar, Erzbörse, Raffinerie, Tech-Labor),
 * den Steinsammler-NPC (Auftraggeber für Upgrade-Bauteile),
 * kaufbare Neubauten (Drohnen-Hangar, Quanten-Teleporter, Geothermie-Kraftwerk)
 * und das erweiterte Tech-Upgrade-System.
 */

import Phaser from 'phaser';
import { TILE_SIZE } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { refreshIcons } from '../ui/IconHelper.js';
import { showGoodsInfoModal } from '../ui/OreInfoModal.js';
import { renderBaseTerminalBar, bindBaseTerminalBar, wrapWithSideRail } from '../ui/MenuShell.js';

// Dauer für das Einschmelzen einzelner Erze in Sekunden
// Ohne Maschinen-Upgrade dauert die Basis-Verarbeitung ca. 10 Sekunden; tiefere Steine brauchen deutlich länger.
import { notifyModalClosed, closeActiveModal, isModalActive } from "../ui/ModalManager.js";
import { countCargoItems } from "../utils/inventory.js";
import {
  computeDepotTotalCount,
  computeDepotTotalValue,
  computeDepotCapacity,
  computeAvailableComponentCount,
  consumeComponentAcrossInventories
} from "./DepotLogic.js";
export { notifyModalClosed, closeActiveModal, isModalActive };
import { REFINERY_DURATIONS_SEC, getFactorySpeedMultiplier, getRefinerySmeltDurationMs, getFactoryProductDurationMs, REFINED_ORE_VALUES, getRefinedOreNetValue, DRILL_TIERS, DRILL_DPS, DRILL_DATA, DEPOT_TIERS, HANGAR_TIERS, PURCHASABLE_BUILDING_TIERS, REPEATER_TIERS, getRepeaterRange, EXPEDITION_ITEMS, getExpeditionItemPrice, isExpeditionItemResearched, getStationMaxDepth, getAvailableStationCount, getUsableStationKey, MAX_TUBE_CAPACITY_BONUS, getTubeStationCapacityBonus, COMPONENT_DATA, GEOLOGIST_QUESTS, resolveGeologistQuest, MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_FURNACE_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES, FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS, getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS } from "../config/baseConfig.js";
export { REFINERY_DURATIONS_SEC, getFactorySpeedMultiplier, getRefinerySmeltDurationMs, getFactoryProductDurationMs, REFINED_ORE_VALUES, getRefinedOreNetValue, DRILL_TIERS, DRILL_DPS, DRILL_DATA, DEPOT_TIERS, HANGAR_TIERS, PURCHASABLE_BUILDING_TIERS, REPEATER_TIERS, getRepeaterRange, EXPEDITION_ITEMS, getExpeditionItemPrice, isExpeditionItemResearched, getStationMaxDepth, getAvailableStationCount, getUsableStationKey, MAX_TUBE_CAPACITY_BONUS, getTubeStationCapacityBonus, COMPONENT_DATA, GEOLOGIST_QUESTS, resolveGeologistQuest, MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_FURNACE_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES, FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS, getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS };

import { applyMarketModalMixin } from "../ui/modals/MarketModal.js";
import { applyDepotModalMixin } from "../ui/modals/DepotModal.js";
import { applyLabAndBuildModalMixin } from "../ui/modals/LabAndBuildModal.js";
import { applyDronePowerModalMixin } from "../ui/modals/DronePowerModal.js";
import { applyMarsModalsMixin, MARS_HANGAR_TIERS } from "../ui/modals/MarsModals.js";
export { MARS_HANGAR_TIERS };
import { applyRefineryModalMixin } from "../ui/modals/RefineryModal.js";
import { applyHangarModalMixin } from "../ui/modals/HangarModal.js";
import { applySubsurfaceStationMixin } from "./SubsurfaceStationSystem.js";

export interface WorldLabel {
  worldX: number;
  worldY: number;
  el: HTMLDivElement;
  visible: boolean;
  setVisible: (val: boolean) => WorldLabel;
  setText: (newText: string) => WorldLabel;
  setColor: (newColor: string) => WorldLabel;
  setY: (newY: number) => WorldLabel;
  setX: (newX: number) => WorldLabel;
  destroy: () => void;
}

export interface BuildingEntry {
  id: string;
  title: string;
  label: string;
  iconName?: string;
  desc?: string;
  spriteKey: string;
  gx: number;
  height: number;
  currentHeight?: number;
  tier?: number;
  maxTier?: number;
  costCash?: number;
  costComp?: any;
  isBuilt?: boolean;
  isRocketEmpty?: boolean;
  levelReq?: number;
  storedOres?: any[];
  targetOre?: string;
  disabledOres?: string[];
  autoTransfer?: boolean;
  coalTarget?: string;
  droneConfigs?: Array<{
    targetOre?: string;
    disabledOres?: string[];
    autoTransfer?: boolean;
    coalTarget?: 'depot' | 'factory';
  }>;
  powerMode?: string;
  timer?: number;
  accumulatedCash?: number;
  sprite?: Phaser.GameObjects.Image;
  textLabel?: WorldLabel;
  action: () => void;
}

export interface SubsurfaceStation {
  id: string;
  type: string;
  name?: string;
  depth?: number;
  gx: number;
  gy: number;
  usedItem?: string;
  costCash?: number;
  isBuilt?: boolean;
  planet?: 'earth' | 'mars';
  sprite?: Phaser.GameObjects.Image | null;
  textLabel?: WorldLabel | null;
}

// Mixin-Methoden, die über apply*ModalMixin(BaseSystem) an den Prototype gebunden werden
export interface BaseSystem {
  openLabModal: () => void;
  renderHangarGearTabHtml: () => string;
  openMarketModal: () => void;
  openDepotModal: (tab?: string | null, focusElementId?: string | null) => void;
  openFactoryModal: () => void;
  openRefineryModal: () => void;
  openDroneModal: () => void;
  openPowerplantModal: () => void;
  openRocketBaseModal: () => void;
  openBuildModal: (pb: BuildingEntry) => void;
  openMarsMarketModal: () => void;
  openMarsDepotModal: () => void;
  openMarsFactoryModal: () => void;
  openSpaceportModal: () => void;
  openMarsHqModal: () => void;
  openMarsColonyModal: () => void;
  openMarsBiodomeModal: () => void;
  tickMarsBiodome: (now?: number) => void;
  getMarsColonyProgress: () => { doneCount: number; totalCount: number; hasWater: boolean; chapters: Array<{ id: number; title: string; desc: string; done: boolean; reward: string }> };
  openMarsHangarModal: () => void;
  openMarsLabModal: () => void;
  processRefinery: (now?: number) => number;
  renderRefineryModalBody: () => void;
  processMarsFactory: (now?: number) => number;
  renderMarsFactoryModalBody: () => void;
  updateDroneFleet: (pb: BuildingEntry, dt: number) => void;
  clearDroneVisuals: () => void;
  updatePowerPlantVisuals: (pb: BuildingEntry, dt: number) => void;
  // HangarModalMixin
  renderHangarInsuranceStrip: (isMars?: boolean) => string;
  openHangarModal: () => void;
  openDockModal: (tab?: string | null) => void;
  updateHangarBuildingLabel: () => void;
  getHangarSaveData: () => { tier: number; marsTier: number };
  loadHangarSaveData: (data: any) => void;
  getDrillerUpgradeTracks: () => any[];
  renderVehiclePaintCard: () => string;
  bindVehiclePaintHandlers: (container: HTMLElement | null, onReopen?: () => void) => void;
  renderVehicleSwitchCard: () => string;
  bindVehicleSwitchHandlers: (container: HTMLElement | null, onReopen?: () => void) => void;
  renderDrillerUpgradeCards: (prefix?: string) => string;
  bindDrillerMountHandlers: (prefix?: string, onMountedCallback?: (() => void) | null) => void;
  // SubsurfaceStationMixin
  initSubsurfaceStations: () => void;
  getPneumaticCost: (depthMeters: number) => number;
  getGeothermalCost: (depthMeters: number) => number;
  getAvailableStationCount: (player: any, type: 'tube' | 'fuel', depthMeters: number) => number;
  getUsableStationKey: (player: any, type: 'tube' | 'fuel', depthMeters: number) => string | null;
  buyGadget: (key: string, price: number) => boolean;
  getNearbyStation: (gx: number, gy: number, maxDist?: number) => SubsurfaceStation | undefined;
  ensureRepeaterTexture: () => void;
  getRepeaterRange: () => number;
  getVeinLinkSignal: () => any;
  buildRepeaterAtPlayer: () => void;
  spawnStationInWorld: (st: SubsurfaceStation) => SubsurfaceStation;
  buildPneumaticStationAtPlayer: () => void;
  buildFuelStationAtPlayer: () => void;
  buildGeothermalStationAtPlayer: () => void;
  depositOresAtStation: (station: SubsurfaceStation) => void;
  updateSubsurfaceStations: (_delta: number) => void;
  handleStationInteraction: (targetStation?: SubsurfaceStation) => void;
  openSubsurfaceStationModal: (station: SubsurfaceStation) => void;
  pickupRepeaterStation: (station: SubsurfaceStation) => void;
  dismantleSubsurfaceStation: (station: SubsurfaceStation, purchasePrice: number) => void;
  getSubsurfaceSaveData: () => any[];
  loadSubsurfaceSaveData: (data: any) => void;
}

export class BaseSystem {
  scene: any;
  player: any;
  missionSystem: any;
  currentPlanet: 'earth' | 'mars' = 'earth';

  _lastWorldLabelsCamKey?: string;

  buildings: BuildingEntry[];
  purchasableBuildings: BuildingEntry[];

  marsDepotBuilt: boolean;
  marsDepotTier: number;
  marsFactoryBuilt: boolean;
  marsLabBuilt: boolean;
  marsBiodomeBuilt: boolean;
  marsBuildings: BuildingEntry[];
  marsBiodomeSprite: Phaser.GameObjects.Image | null;
  marsBiodomeLabel: any;
  marsConnectorGfx: Phaser.GameObjects.Graphics | null;
  marsBiodome: {
    waterFed: number;
    grantCash: number;
    lastGrantTick: number;
    moisture: number;
    cultures: string[];
    harvestCash: number;
    harvestXp: number;
    witheredNotice?: boolean;
    lowMoistureWarned?: boolean;
  };
  _lastBiodomeTickMs?: number;
  earthDepotOres: Record<string, number>;
  marsDepotOres: Record<string, number>;
  marsDepotProducts: Record<string, number>;
  earthDepotWaterSamples: number;
  marsDepotWaterSamples: number;

  marsFactory: {
    queue: any[];
    finished: any[];
    output: Record<string, number>;
    lastTimestamp: number;
    fuelCoal: number;
    machineTier: number;
    smeltSlots: number;
    craftSlots: number;
    batchCompletedMs?: number;
  };
  isMarsFactoryModalOpen: boolean;
  marsFactoryUiInterval: ReturnType<typeof setInterval> | null;
  activeBuildingModalId: string | null;
  _isLiveModalRefresh: boolean;

  modalEl: HTMLElement | null;
  modalTitleEl: HTMLElement | null;
  modalBodyEl: HTMLElement | null;
  _modalCooldownTimer?: ReturnType<typeof setTimeout>;
  _modalListeners: Array<{ target: EventTarget; type: string; handler: EventListener }> = [];
  _visibilityHandler: (() => void) | null = null;
  _postUpdateHandler: (() => void) | null = null;
  activeDockTab?: string;

  refinery: {
    queue: any[];
    finished: any[];
    activeProcesses?: any[];
    completedItems?: any[];
    lastTimestamp: number;
    fuelCoal: number;
    furnaceTier: number;
    machineTier: number;
    smeltSlots: number;
    craftSlots: number;
    batchCompletedMs?: number;
  };
  isRefineryModalOpen: boolean;
  refineryUiInterval: ReturnType<typeof setInterval> | null;

  depot: {
    ores: Record<string, number>;
    products: Record<string, number>;
    bars?: Record<string, number>;
    capacity: number;
    tier: number;
    currentTab: string;
  };
  hangarTier: number;
  marsHangarTier: number;

  subsurfaceStations: SubsurfaceStation[];
  activeStationAction: any;
  geothermalAudioTimer: number;
  worldLabelsList: WorldLabel[];
  worldLabelsContainer: HTMLElement | null;
  _hasPostUpdateListener = false;

  officeBubble?: Phaser.GameObjects.Image;
  earthMineEntrance?: Phaser.GameObjects.Image;
  earthVeinLinkBeacon?: Phaser.GameObjects.Arc;
  earthMineEntranceText?: WorldLabel;
  marsMineFlag?: Phaser.GameObjects.Image;
  marsMineEntranceText?: WorldLabel;
  factorySmokeEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;
  surfaceVisuals?: { lanterns: Phaser.GameObjects.Image[] };
  droneUnits?: any[];

  constructor(scene: any, player: any, missionSystem: any) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;

    // Unterirdische Basislager & Stationen (Förderschächte & Geothermie-Zapfsäulen)

    // Basis-Gebäude (Standard an der Oberfläche)
    this.buildings = [
      {
        id: 'lab',
        title: 'LABOR',
        label: 'LABOR',
        iconName: 'microscope',
        spriteKey: 'building_lab',
        gx: -9,
        height: 72,
        action: () => this.openLabModal()
      },
      {
        id: 'office',
        title: 'BÜRO',
        label: 'BÜRO',
        iconName: 'laptop-minimal',
        spriteKey: 'building_office',
        gx: -3,
        height: 70,
        action: () => {
          if (this.scene.hud && this.scene.hud.missionsModal) {
            this.scene.hud.missionsModal.open('active');
          }
        }
      },
      {
        id: 'market',
        title: 'ERZBÖRSE',
        label: 'ERZBÖRSE',
        iconName: 'coins',
        spriteKey: 'building_market',
        gx: 3,
        height: 68,
        action: () => this.openMarketModal()
      },
      {
        id: 'depot',
        title: 'DEPOT',
        label: 'DEPOT',
        iconName: 'warehouse',
        spriteKey: 'building_depot',
        gx: 9,
        height: 70,
        action: () => this.openDepotModal()
      },
      {
        id: 'dock',
        title: 'HANGAR',
        label: 'HANGAR',
        iconName: 'wrench',
        spriteKey: 'building_dock',
        gx: 15,
        height: 72,
        action: () => this.openDockModal()
      },
      {
        id: 'factory',
        title: 'FABRIK',
        label: 'FABRIK',
        iconName: 'factory',
        spriteKey: 'building_factory',
        gx: 26,
        height: 72,
        action: () => this.openFactoryModal()
      }
    ];

    // Kaufbare Erweiterungs-Gebäude mit neuen Funktionen - ohne Emojis
    this.purchasableBuildings = [
      {
        id: 'drone_hangar',
        title: 'DROHNEN-HANGAR',
        label: 'DROHNEN-HANGAR',
        iconName: 'bot',
        desc: 'Startet autonome Bergbau-Drohnen, die periodisch Erze an die Oberfläche schaffen.',
        spriteKey: 'building_drone_hangar',
        gx: -16,
        height: 70,
        tier: 1,
        maxTier: 3,
        costCash: PURCHASABLE_BUILDING_TIERS.drone_hangar[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.drone_hangar[0].costComp,
        isBuilt: false,
        storedOres: [],
        targetOre: 'auto',
        autoTransfer: false,
        coalTarget: 'depot',
        timer: 0,
        action: () => this.openDroneModal()
      },

      {
        id: 'powerplant',
        title: 'KRAFTWERK',
        label: 'KRAFTWERK',
        iconName: 'zap',
        desc: 'Generiert Strom fürs Basis-Netz und beschleunigt wahlweise Fabrik, Drohnen oder Stromverkauf (+ Hangar-Turbo).',
        spriteKey: 'building_powerplant',
        gx: 42,
        height: 76,
        tier: 1,
        maxTier: 3,
        costCash: PURCHASABLE_BUILDING_TIERS.powerplant[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.powerplant[0].costComp,
        isBuilt: false,
        powerMode: 'grid',
        timer: 0,
        accumulatedCash: 0,
        action: () => this.openPowerplantModal()
      },

      {
        id: 'rocket_base',
        title: 'RAKETEN-STARTBASIS',
        label: 'RAKETEN-STARTBASIS',
        iconName: 'rocket',
        desc: 'Orbitaler Starttisch und Schwerlastrakete für bemannte Expeditionen zum roten Planeten Mars.',
        spriteKey: 'building_rocket_base',
        gx: 60,
        height: 224,
        tier: 1,
        maxTier: 1,
        costCash: PURCHASABLE_BUILDING_TIERS.rocket_base[0].costCash,
        costComp: PURCHASABLE_BUILDING_TIERS.rocket_base[0].costComp,
        isBuilt: false,
        levelReq: 10,
        action: () => this.openRocketBaseModal()
      }
    ];

    // Mars-Gebäudestati und vollständiges, planetenspezifisches Depot
    this.marsDepotBuilt = false;
    this.marsDepotTier = 1;
    this.marsFactoryBuilt = false;
    this.marsLabBuilt = false;
    this.marsBiodomeBuilt = false;
    this.marsBuildings = [];
    this.marsBiodomeSprite = null;
    this.marsBiodomeLabel = null;
    this.marsConnectorGfx = null;
    this.marsBiodome = {
      waterFed: 0,
      grantCash: 0,
      lastGrantTick: Date.now(),
      moisture: 60,
      cultures: [],
      harvestCash: 0,
      harvestXp: 0,
      witheredNotice: false
    };
    this.earthDepotOres = {};
    this.marsDepotOres = {};
    this.marsDepotProducts = {};
    this.earthDepotWaterSamples = 0;
    this.marsDepotWaterSamples = 0;

    // Mars-Fabrik Zustand – gleicher Produktionskern und gleiche Bedienlogik wie die Erde-Fabrik
    this.marsFactory = {
      queue: [],
      finished: [],
      output: {},
      lastTimestamp: Date.now(),
      fuelCoal: 0,
      machineTier: 1,
      smeltSlots: 1,
      craftSlots: 1
    };
    this.isMarsFactoryModalOpen = false;
    this.activeBuildingModalId = null;
    this._isLiveModalRefresh = false;
    this.marsFactoryUiInterval = null;

    this.modalEl = document.getElementById('building-modal');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalBodyEl = document.getElementById('modal-body');

    // Raffinerie-Zustand (Berechnung über Geräte-Uhrzeit, auch offline)
    this.refinery = {
      queue: [], // [{ id, ore, name, durationMs, remainingMs, value }]
      finished: [], // [{ id, ore, name, value, finishedAt }]
      lastTimestamp: Date.now(),
      fuelCoal: 0,    // Manuell geladene Kohle in der Brennkammer
      furnaceTier: 1, // Ausbaustufe des Hochofens (1-5, nur Schmelzzeit)
      machineTier: 1, // Ausbaustufe der Fertigungsmaschine (1-5, Fertigungszeit & Rezepte)
      smeltSlots: 1,  // Parallele Schmelzofen-Slots (1-3)
      craftSlots: 1   // Parallele Industrie-Slots (1-3)
    };
    this.isRefineryModalOpen = false;
    this.refineryUiInterval = null;

    // Rohstoff- & Waren-Depot (Zwischenlager an der Oberfläche)
    this.depot = {
      ores: {},        // { coal: 0, copper: 0, ... }
      products: {},    // { steel_beam: 0, ... }
      capacity: 10,    // Stufe 1: 10 Lagerplätze
      tier: 1,
      currentTab: 'ores' // 'ores' | 'products' | 'upgrade'
    };
    // Hangar-Ausbaustufen (global für Erde, planetenspezifisch für Mars)
    this.hangarTier = 1;
    this.marsHangarTier = 1;

    // Unterirdische Infrastruktur (Frei platzierbare Förder-Schächte & Geothermie-Zapfsäulen)
    this.subsurfaceStations = [];
    this.activeStationAction = null;
    this.geothermalAudioTimer = 0;
    this.worldLabelsList = [];
    this.worldLabelsContainer = null;

    this.initWorldLabelsLayer();
    this.initWorldSprites();
    this.initPurchasableWorldSprites();
    this.initSubsurfaceStations();
    this.initSurfaceVisualUpgrades();
    this.initSteinsammler();
    this.initSmokeParticles();
    this.initEvents();
  }

  initWorldLabelsLayer() {
    this.worldLabelsList = [];
    let container = document.getElementById('world-labels-layer');
    if (!container) {
      const gameContainer = document.getElementById('game-container') || document.body;
      container = document.createElement('div');
      container.id = 'world-labels-layer';
      container.style.cssText = 'position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 6;';
      gameContainer.appendChild(container);
    }
    container.innerHTML = '';
    this.worldLabelsContainer = container;

    // Post-update Hook: Garantiert, dass die Labels NACH dem Phaser CameraManager
    // auf den exakten Frame-Stand des Viewports positioniert werden (0ms Lag, absolut wackelfrei)
    if (this.scene && this.scene.events && !this._hasPostUpdateListener) {
      this._hasPostUpdateListener = true;
      if (this._postUpdateHandler && typeof this.scene.events.off === 'function') {
        this.scene.events.off('postupdate', this._postUpdateHandler);
      }
      this._postUpdateHandler = () => this.updateWorldLabels();
      this.scene.events.on('postupdate', this._postUpdateHandler);
    }
  }

  createWorldLabel(worldX: number, worldY: number, text: string, color = '#ffffff', onClick: (() => void) | null = null): WorldLabel {
    if (!this.worldLabelsContainer || !this.worldLabelsContainer.parentNode) {
      this.initWorldLabelsLayer();
    }

    const el = document.createElement('div');
    el.className = 'world-badge-label';
    el.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11.5px;
      font-weight: 800;
      letter-spacing: 0.5px;
      color: ${color};
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0 !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
      white-space: nowrap;
      user-select: none;
      pointer-events: auto;
      cursor: ${onClick ? 'pointer' : 'default'};
      display: none;
      transform: translate3d(-9999px, -9999px, 0) translate(-50%, -50%);
      transition: none !important;
      will-change: transform;
    `;
    el.textContent = text;

    if (onClick) {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof isModalActive === 'function' && isModalActive()) return;
        onClick();
      });
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
    }

    if (this.worldLabelsContainer) {
      this.worldLabelsContainer.appendChild(el);
    }

    const labelObj: WorldLabel = {
      worldX,
      worldY,
      el,
      visible: true,
      setVisible: (val: boolean) => {
        labelObj.visible = !!val;
        if (!val) {
          el.style.display = 'none';
        }
        return labelObj;
      },
      setText: (newText: string) => {
        el.textContent = newText;
        return labelObj;
      },
      setColor: (newColor: string) => {
        el.style.color = newColor;
        return labelObj;
      },
      setY: (newY: number) => {
        labelObj.worldY = newY;
        return labelObj;
      },
      setX: (newX: number) => {
        labelObj.worldX = newX;
        return labelObj;
      },
      destroy: () => {
        if (el.parentNode) el.parentNode.removeChild(el);
        if (this.worldLabelsList) {
          const idx = this.worldLabelsList.indexOf(labelObj);
          if (idx !== -1) this.worldLabelsList.splice(idx, 1);
        }
      }
    };

    if (!this.worldLabelsList) this.worldLabelsList = [];
    this.worldLabelsList.push(labelObj);
    return labelObj;
  }

  updateWorldLabels(force = false) {
    if (!this.worldLabelsList || this.worldLabelsList.length === 0) return;
    const cam = this.scene?.cameras?.main;
    if (!cam || !cam.worldView) return;
    const wv = cam.worldView;
    const zoom = cam.zoom;
    const cw = cam.width;
    const ch = cam.height;
    const camKey = `${Math.round(wv.x * 2)}|${Math.round(wv.y * 2)}|${Math.round(zoom * 100)}|${cw}|${ch}|${this.worldLabelsList.length}|${this.currentPlanet}`;
    if (!force && this._lastWorldLabelsCamKey === camKey) return;
    this._lastWorldLabelsCamKey = camKey;

    for (let i = 0; i < this.worldLabelsList.length; i++) {
      const lbl = this.worldLabelsList[i];
      if (!lbl.visible) {
        if (lbl.el.style.display !== 'none') lbl.el.style.display = 'none';
        continue;
      }
      const sx = (lbl.worldX - wv.x) * zoom;
      const sy = (lbl.worldY - wv.y) * zoom;
      if (sx < -140 || sx > cw + 140 || sy < -80 || sy > ch + 80) {
        if (lbl.el.style.display !== 'none') lbl.el.style.display = 'none';
      } else {
        if (lbl.el.style.display !== 'block') lbl.el.style.display = 'block';
        const tf = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (lbl.el.style.transform !== tf) lbl.el.style.transform = tf;
      }
    }
  }

  initWorldSprites() {
    this.buildings.forEach((b) => {
      const px = b.gx * TILE_SIZE;
      const py = 0; // Graslinie y = 0

      const sprite = this.scene.add.image(px, py, b.spriteKey)
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const onTrigger = (pointer?: Phaser.Input.Pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target as HTMLElement | null;
          if (target && canvas && target !== canvas) {
            return;
          }
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        if (pointer && this.player && this.player.sprite) {
          const pDist = Math.hypot(pointer.worldX - this.player.x, pointer.worldY - this.player.y);
          if (pDist <= 28) {
            return;
          }
        }
        b.action();
      };

      const label = b.label || b.title;
      const text = this.createWorldLabel(px, -b.height - 14, label, '#ffffff', () => onTrigger());

      sprite.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
        onTrigger(pointer);
      });

      b.sprite = sprite;
      b.textLabel = text;

      // Sprechblase über dem Büro für den Steinforscher (wenn neuer Auftrag oder Abgabe bereit)
      if (b.id === 'office') {
        const bubbleX = px;
        const bubbleY = -b.height - 30;
        this.officeBubble = this.scene.add.image(bubbleX, bubbleY, 'speech_bubble')
          .setDepth(22)
          .setOrigin(0.5, 0.5)
          .setVisible(false)
          .setInteractive({ useHandCursor: true });

        this.scene.tweens.add({
          targets: this.officeBubble,
          y: '-=4',
          yoyo: true,
          repeat: -1,
          duration: 900,
          ease: 'Sine.easeInOut'
        });

        const onTriggerOfficeBubble = (pointer?: Phaser.Input.Pointer) => {
          if (isModalActive()) return;
          const canvas = this.scene.game?.canvas;
          if (pointer && pointer.event) {
            const target = pointer.event.target as HTMLElement | null;
            if (target && canvas && target !== canvas) return;
            if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
              return;
            }
          }
          if (this.scene.hud && this.scene.hud.missionsModal) {
            this.scene.hud.missionsModal.open('geologist');
          }
        };

        this.officeBubble?.on('pointerup', (pointer: Phaser.Input.Pointer) => {
          if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
          onTriggerOfficeBubble(pointer);
        });
      }
    });

    this.updateOfficeBubble();

    this.updateHangarBuildingLabel();
    this.updateBuildingVisuals();

    // Feste Gruben-Überdachung beim Minen-Schachteinstieg (gx: 19..20, x=640) inkl. VEIN-Link Sendemast
    const entranceX = 20 * TILE_SIZE;
    this.earthMineEntrance = this.scene.add.image(entranceX, 0, 'building_mine_entrance')
      .setDepth(11) // Über dem Bohrfahrzeug (Tiefe 10)
      .setOrigin(0.5, 1.0);

    // Dezent pulsierende grüne Funk-LED an der Spitze des VEIN-Link Sendemasts
    this.earthVeinLinkBeacon = this.scene.add.circle(entranceX + 38, -63, 2.4, 0x10b981, 0.9)
      .setDepth(12);
    this.scene.tweens.add({
      targets: this.earthVeinLinkBeacon,
      alpha: { from: 0.25, to: 1.0 },
      scale: { from: 0.85, to: 1.35 },
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.earthMineEntranceText = this.createWorldLabel(entranceX, -74, 'SCHACHTEINGANG', '#ffffff');
  }

  initPurchasableWorldSprites() {
    this.purchasableBuildings.forEach((pb) => {
      const px = pb.gx * TILE_SIZE;
      const py = 0;

      const sprite = this.scene.add.image(px, py, pb.isBuilt ? pb.spriteKey : 'building_plot')
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const isLocked = pb.levelReq && (this.player.level || 1) < pb.levelReq;
      const tierStr = (pb.isBuilt && (pb.tier || 1) > 1) ? ` Lvl ${pb.tier}` : '';
      let labelText = pb.isBuilt ? `${pb.label || pb.title}${tierStr}` : `BAUPLATZ: ${pb.label || pb.title}`;
      let textColor = pb.isBuilt ? '#ffffff' : '#fb923c';

      if (isLocked && !pb.isBuilt) {
        labelText = `🔒 SPERRGEBIET (ab Level ${pb.levelReq})`;
        textColor = '#94a3b8';
      }

      const onTriggerPb = (pointer?: Phaser.Input.Pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target as HTMLElement | null;
          if (target && canvas && target !== canvas) {
            return;
          }
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        if (!pb.isBuilt) {
          if (pb.levelReq && (this.player.level || 1) < pb.levelReq) {
            this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${pb.levelReq} freigegeben.`, 'warning');
            soundFx.playError?.();
            return;
          }
          this.openBuildModal(pb);
        } else {
          pb.action();
        }
      };

      const text = this.createWorldLabel(px, -pb.height - 14, labelText, textColor, () => onTriggerPb());

      sprite.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
        onTriggerPb(pointer);
      });

      pb.sprite = sprite;
      pb.textLabel = text;
    });
  }

  updatePurchasableBuildingLabels() {
    if (!this.purchasableBuildings) return;
    this.purchasableBuildings.forEach((pb) => {
      if (!pb.textLabel) return;
      const isLocked = pb.levelReq && (this.player.level || 1) < pb.levelReq;
      const tierStr = (pb.isBuilt && (pb.tier || 1) > 1) ? ` Lvl ${pb.tier}` : '';
      let labelText = pb.isBuilt ? `${pb.label || pb.title}${tierStr}` : `BAUPLATZ: ${pb.label || pb.title}`;
      let textColor = pb.isBuilt ? '#ffffff' : '#fb923c';

      if (isLocked && !pb.isBuilt) {
        labelText = `🔒 SPERRGEBIET (ab Level ${pb.levelReq})`;
        textColor = '#94a3b8';
      }

      pb.textLabel.setText(labelText);
      pb.textLabel.setColor(textColor);
    });
  }

  initSteinsammler() {
    // Steinforscher ist nun dauerhaft im Büro integriert (kein NPC-Sprite mehr auf der Oberfläche)
  }

  updateOfficeBubble() {
    if (!this.officeBubble) return;
    const isMars = this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars';
    const shouldShow = !isMars && this.hasGeologistNotification();
    this.officeBubble.setVisible(shouldShow);
  }

  hasGeologistNotification() {
    if (!this.player) return false;
    const p = this.player;
    if (!p.seenGeologistQuests) {
      p.seenGeologistQuests = new Set();
    }

    const visibleQuests = GEOLOGIST_QUESTS
      .filter(q =>
        (q.minLevel || 1) <= (p.level || 1) &&
        Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore))
      )
      .map(q => resolveGeologistQuest(q, p, false));

    if (visibleQuests.length === 0) return false;

    // 1. Gibt es einen neuen Auftrag, der im Büro noch nicht angesehen wurde?
    const hasUnseen = visibleQuests.some(q => !p.seenGeologistQuests.has(q.id));
    if (hasUnseen) return true;

    // 2. Kann ein Auftrag aktuell abgegeben werden (Erze im Frachtraum oder Depot vorhanden)?
    const cargoCounts = countCargoItems(p.cargo);
    const depotOres = this.depot?.ores || {};

    const canFulfill = visibleQuests.some(q => {
      return Object.entries(q.reqs).every(([ore, needed]) => {
        const total = (cargoCounts[ore] || 0) + (depotOres[ore] || 0);
        return total >= needed;
      });
    });

    return canFulfill;
  }

  initSmokeParticles() {
    // Rauch aus Schornsteinen der Fabrik
    const factoryB = this.buildings.find(b => b.id === 'factory');
    const refX = (factoryB ? factoryB.gx : 26) * TILE_SIZE;
    const refY = -70;

    this.factorySmokeEmitter = this.scene.add.particles(refX - 22, refY, 'particle_smoke', {
      speedY: { min: -18, max: -36 },
      speedX: { min: 3, max: 10 },
      scale: { start: 0.5, end: 1.4 },
      alpha: { start: 0.45, end: 0 },
      lifespan: 1400,
      frequency: 240
    }).setDepth(3);
  }

  initEvents() {

    // Defensive Bereinigung, falls initEvents auf derselben Instanz erneut läuft.
    this._removeModalListeners();
    if (this._visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._visibilityHandler);
      this._visibilityHandler = null;
    }

    if (this.modalEl) {
      const modalEl = this.modalEl;
      const addModalListener = (type: string, handler: EventListener) => {
        modalEl.addEventListener(type, handler);
        this._modalListeners.push({ target: modalEl, type, handler });
      };
      // Verhindert das Durchklicken auf Canvas und Objekte hinter dem Modal
      let backdropPointerDownOnSelf = false;
      addModalListener('pointerdown', (e) => {
        backdropPointerDownOnSelf = (e.target === modalEl);
        e.stopPropagation();
      });
      const blockEvents = ['pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend'];
      blockEvents.forEach((evt) => {
        addModalListener(evt, (e) => {
          e.stopPropagation();
        });
      });

      addModalListener('click', (e) => {
        if (e.target === modalEl && backdropPointerDownOnSelf) {
          closeActiveModal(this.scene);
        }
        backdropPointerDownOnSelf = false;
        e.stopPropagation();
      });
    }

    // Wenn der Spieler zwischen Tabs/Apps wechselt: Sofort Gerätezeit verrechnen
    this._visibilityHandler = () => {
      if (!document.hidden) {
        if (this.refinery) {
          const finishedCount = this.processRefinery(Date.now());
          if (finishedCount > 0) {
            this.scene.events.emit('notify', `🔥 Raffinerie: ${finishedCount} Barren während deiner Abwesenheit veredelt!`);
            if (this.isRefineryModalOpen) {
              this.renderRefineryModalBody();
            }
          }
        }
        const researchFinished = this.processResearch(Date.now());
        if (researchFinished > 0) {
          this.refreshActiveModalOnEvent('research');
        }
      }
    };
    document.addEventListener('visibilitychange', this._visibilityHandler);

    this.scene.events.on('level_up', () => {
      this.updateBuildingVisuals();
    });
    this.scene.events.on('player_updated', () => {
      this.updateBuildingVisuals();
    });
  }

  update(delta: number) {
    const dt = delta / 1000;
    // updateWorldLabels() läuft bereits einmalig im Phaser postupdate nach der Kamera-Nachführung

    // Steinforscher Sprechblase über dem Büro aktualisieren
    this.updateOfficeBubble();

    // Kaufbare Gebäude Ticks (Drohnen-Flotte & Geothermie-Kraftwerk)
    this.purchasableBuildings.forEach((pb) => {
      if (!pb.isBuilt) {
        if (pb.id === 'drone_hangar' && this.droneUnits?.length) {
          this.clearDroneVisuals();
        }
        return;
      }

      // 1. Drohnen-Hangar: Individuelle 1-3 Drohnen mit Live-Flug, Ziel-Erz & Auto-Transfer
      if (pb.id === 'drone_hangar') {
        this.updateDroneFleet(pb, dt);
      }

      // 2. Geothermie-Kraftwerk: Strom-Fokus (Fabrik / Drohnen / Netz) + Dampf-Animation
      if (pb.id === 'powerplant') {
        const curTier = Math.max(1, Math.min(3, pb.tier || 1));
        const tierData = PURCHASABLE_BUILDING_TIERS.powerplant[curTier - 1];
        const baseIncome = tierData?.cashPerTick || 90;
        const mode = pb.powerMode || 'grid';
        const income = mode === 'grid' ? baseIncome : Math.round(baseIncome * 0.5);

        pb.timer = (pb.timer || 0) + dt;
        if (pb.timer >= 8) {
          pb.timer = 0;
          this.player.cash += income;
          if (this.player.stats) {
            this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + income;
          }
          pb.accumulatedCash = (pb.accumulatedCash || 0) + income;
          this.scene?.events?.emit('player_updated');
          this.refreshActiveModalOnEvent('cash');
        }
        const isModalOpen = typeof document !== 'undefined' && document.body.classList.contains('modal-open');
        if (!isModalOpen && (this.player?.gy ?? 0) <= 6) {
          this.updatePowerPlantVisuals(pb, dt);
        }
      }
    });

    // 3. Raffinerie: Zeitgesteuerte Veredelung anhand der echten Geräte-Uhrzeit (Erde)
    const finishedCount = this.processRefinery(Date.now());
    if (finishedCount > 0) {
      this.refreshActiveModalOnEvent('refinery');
    }

    // 3b. Mars-Fabrik: Zeitgesteuerte Veredelung & Synthese (Mars)
    const marsFinished = this.processMarsFactory(Date.now());
    if (marsFinished > 0) {
      this.refreshActiveModalOnEvent('mars_factory');
    }

    // 3c. Tech-Labor: Zeitgesteuerte Forschung (E-Mail von Dr. E. H. Moment bei Abschluss)
    const researchFinished = this.processResearch(Date.now());
    if (researchFinished > 0) {
      this.refreshActiveModalOnEvent('research');
    }

    // 3d. Mars-Biodome: alle 10s im Hintergrund ticken (Substrat-Feuchtigkeit & Warnung)
    const nowBio = Date.now();
    if (nowBio - (this._lastBiodomeTickMs || 0) >= 10000) {
      this._lastBiodomeTickMs = nowBio;
      if (this.hasMarsBiodomeUnlocked()) {
        this.tickMarsBiodome?.(nowBio);
      }
    }

    // 4. Unterirdische Basislager & Stationen (Förderschächte & Geothermie-Zapfsäulen)
    this.updateSubsurfaceStations(delta);

    // 6. Aktive Fabrik-Schornstein-Signale & Labor-Statuslicht (nur sichtbar an der Oberfläche)
    this.updateSurfaceActivityVisuals(dt);
  }

  private _factorySmokeParticles: Array<{ gfx: any; vx: number; vy: number; life: number; maxLife: number }> = [];
  private _factorySmokeTimer = 0;
  private _labStatusLamp: any = null;
  private _labStatusHalo: any = null;
  private _labLampPulse = 0;

  updateSurfaceActivityVisuals(dt: number) {
    const isEarth = (this.currentPlanet !== 'mars' && this.scene?.currentPlanet !== 'mars');
    const isModalOpen = typeof document !== 'undefined' && document.body.classList.contains('modal-open');
    const nearSurface = (this.player?.gy ?? 0) <= 6;

    if (!isEarth || !nearSurface || isModalOpen || !this.scene?.add) {
      if (this._factorySmokeParticles.length) {
        this._factorySmokeParticles.forEach(p => { try { p.gfx?.destroy(); } catch (_) {} });
        this._factorySmokeParticles = [];
      }
      if (!isEarth || !nearSurface) {
        try { this._labStatusLamp?.setVisible(false); } catch (_) {}
        try { this._labStatusHalo?.setVisible(false); } catch (_) {}
      }
      return;
    }

    // A) Fabrik-Schornstein: Rauch & leichte Glut nur wenn Hochofen/Fertigung aktiv läuft
    const factoryActive = (this.refinery?.queue?.length || 0) > 0;
    const factoryBuilding = this.buildings?.find(b => b.id === 'factory');
    if (factoryActive && factoryBuilding) {
      this._factorySmokeTimer += dt;
      if (this._factorySmokeTimer >= 0.65 && this._factorySmokeParticles.length < 6) {
        this._factorySmokeTimer = 0;
        const baseX = (factoryBuilding.gx ?? 10) * TILE_SIZE + 22 + (Math.random() - 0.5) * 6;
        const baseY = -(factoryBuilding.currentHeight || factoryBuilding.height || 72) - 2;
        const isEmber = Math.random() < 0.28;
        const tint = isEmber ? 0xfb923c : 0x64748b;
        const radius = isEmber ? 1.8 : (2.6 + Math.random() * 1.8);
        const gfx = this.scene.add.circle(baseX, baseY, radius, tint, isEmber ? 0.78 : 0.36).setDepth(13);
        this._factorySmokeParticles.push({
          gfx,
          vx: 5 + Math.random() * 6,
          vy: -(16 + Math.random() * 10),
          life: 0,
          maxLife: isEmber ? 0.9 : (1.7 + Math.random() * 0.6)
        });
      }
    }

    for (let i = this._factorySmokeParticles.length - 1; i >= 0; i--) {
      const sp = this._factorySmokeParticles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        try { sp.gfx?.destroy(); } catch (_) {}
        this._factorySmokeParticles.splice(i, 1);
        continue;
      }
      const k = sp.life / sp.maxLife;
      sp.gfx.x += sp.vx * dt;
      sp.gfx.y += sp.vy * dt;
      sp.gfx.setScale(1 + k * 1.7);
      sp.gfx.setAlpha(Math.max(0, 0.42 * (1 - k)));
    }

    // B) Labor-Statuslicht: gut sichtbares pulsierendes blaues Dach-Leuchtfeuer bei laufender Forschung,
    //    stetiges grünes Leuchten sobald ein Bericht von Dr. E. H. Moment im Postfach liegt
    const labBuilding = this.buildings?.find(b => b.id === 'lab');
    const isResearching = (this.player?.activeResearchJobs?.length || 0) > 0;
    const hasFinishedMail = (this.player?.researchMails?.length || 0) > 0;

    if (labBuilding && (isResearching || hasFinishedMail)) {
      const lampX = (labBuilding.sprite ? labBuilding.sprite.x : (labBuilding.gx ?? -9) * TILE_SIZE);
      const lampY = -(labBuilding.currentHeight || labBuilding.height || 72) + 8;
      if (!this._labStatusHalo) {
        this._labStatusHalo = this.scene.add.circle(lampX, lampY, 11, 0x38bdf8, 0.25).setDepth(15);
      } else {
        this._labStatusHalo.setPosition(lampX, lampY);
      }
      if (!this._labStatusLamp) {
        this._labStatusLamp = this.scene.add.circle(lampX, lampY, 4.5, 0x38bdf8, 0.95).setDepth(16);
      } else {
        this._labStatusLamp.setPosition(lampX, lampY);
      }
      this._labStatusHalo.setVisible(true);
      this._labStatusLamp.setVisible(true);
      if (isResearching) {
        this._labLampPulse += dt * 4.2;
        const wave = 0.5 + 0.5 * Math.sin(this._labLampPulse);
        this._labStatusHalo.setFillStyle(0x38bdf8, 0.14 + 0.26 * wave);
        this._labStatusHalo.setScale(0.85 + 0.35 * wave);
        this._labStatusLamp.setFillStyle(0x7dd3fc, 0.55 + 0.45 * wave);
      } else {
        this._labStatusHalo.setFillStyle(0x10b981, 0.28);
        this._labStatusHalo.setScale(1.0);
        this._labStatusLamp.setFillStyle(0x34d399, 0.95);
      }
    } else {
      if (this._labStatusLamp) this._labStatusLamp.setVisible(false);
      if (this._labStatusHalo) this._labStatusHalo.setVisible(false);
    }
  }

  initSurfaceVisualUpgrades() {
    this.surfaceVisuals = {
      lanterns: []
    };

    // Neon-Laternen entlang des Werksgeländes (ohne Bodenkreis)
    const lanternGXs = [-13, -6, 0, 6, 12, 17, 24, 31, 39];
    lanternGXs.forEach(lgx => {
      const lx = lgx * TILE_SIZE;
      const lantern = this.scene.add.image(lx, 0, 'surface_lantern')
        .setOrigin(0.5, 1.0)
        .setDepth(4.4)
        .setVisible(false);

      this.surfaceVisuals?.lanterns.push(lantern);
    });

    this.updateSurfaceVisuals();
    this.updateBuildingVisuals();
  }

  updateSurfaceVisuals() {
    if (!this.surfaceVisuals) return;
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const hTier = this.hangarTier || 1;
    const builtPurchasedCount = (this.purchasableBuildings || []).filter(b => b.isBuilt).length;

    // Auf dem Mars KEINE Straßenlaternen! Nur auf der Erde bei Ausbau anzeigen:
    const showLanterns = !isMars && (hTier >= 4 || builtPurchasedCount >= 2);
    this.surfaceVisuals.lanterns.forEach(lantern => {
      lantern.setVisible(showLanterns);
    });
  }

  updateBuildingVisuals() {
    if (!this.buildings) return;

    const hTier = this.hangarTier || 1;
    const dTier = this.depot?.tier || 1;
    const fTier = Math.max(this.refinery?.machineTier || 1, this.refinery?.furnaceTier || 1);
    const totalFactorySlots = Math.max(1, Math.min(3, Number(this.refinery?.smeltSlots) || 1)) +
      Math.max(1, Math.min(3, Number(this.refinery?.craftSlots) || 1));
    // Jeder zusätzliche Produktions-Slot schaltet eine eigene Architektur-Stufe frei (2..6 Slots -> Stufen 1,2,3,5,6)
    const slotVisualTier = totalFactorySlots <= 2 ? 1 : totalFactorySlots === 3 ? 2 : totalFactorySlots === 4 ? 3 : totalFactorySlots === 5 ? 5 : 6;
    const effectiveFactoryTier = Math.max(Math.min(4, fTier), slotVisualTier);

    this.buildings.forEach((b) => {
      let key = b.spriteKey;
      let height = b.height || 70;

      if (b.id === 'dock') {
        if (hTier === 1) {
          key = 'building_dock_t1';
          height = 42;
        } else if (hTier <= 4) {
          key = 'building_dock_t2';
          height = 56;
        } else {
          key = 'building_dock';
          height = 72;
        }
      } else if (b.id === 'depot') {
        if (dTier === 1) {
          key = 'building_depot_t1';
          height = 40;
        } else if (dTier <= 3) {
          key = 'building_depot_t2';
          height = 54;
        } else if (dTier <= 5) {
          key = 'building_depot_t3';
          height = 62;
        } else {
          key = 'building_depot';
          height = 70;
        }
      } else if (b.id === 'factory') {
        if (effectiveFactoryTier === 1) {
          key = 'building_factory_t1';
          height = 42;
        } else if (effectiveFactoryTier === 2) {
          key = 'building_factory_t2';
          height = 56;
        } else if (effectiveFactoryTier === 3) {
          key = 'building_factory_t3';
          height = 64;
        } else if (effectiveFactoryTier === 4) {
          key = 'building_factory';
          height = 72;
        } else if (effectiveFactoryTier === 5) {
          key = 'building_factory_t5';
          height = 76;
        } else {
          key = 'building_factory_t6';
          height = 80;
        }
      } else if (b.id === 'lab') {
        key = 'building_lab';
        height = 72;
      } else if (b.id === 'market') {
        // Nicht ausbaubar: von Anfang an wie ursprünglich
        key = 'building_market';
        height = 68;
      } else if (b.id === 'office') {
        // Nicht ausbaubar: von Anfang an wie ursprünglich
        key = 'building_office';
        height = 70;
      }

      if (b.sprite) {
        if (b.sprite.texture.key !== key) {
          b.sprite.setTexture(key);
        }
        if (b.id === 'factory') {
          b.sprite.setScale(1);
        }
        b.currentHeight = height;
        if (b.textLabel) {
          b.textLabel.setY(-height - 14);
        }
      }
    });

    // Fabrik-Rauch dynamisch an Schornstein der aktuellen Fabrik-Stufe anpassen
    if (this.factorySmokeEmitter) {
      const factoryB = this.buildings.find(b => b.id === 'factory');
      const refX = (factoryB ? factoryB.gx : 26) * TILE_SIZE;
      if (effectiveFactoryTier === 1) {
        this.factorySmokeEmitter.setPosition(refX + 13, -39);
      } else if (effectiveFactoryTier === 2) {
        this.factorySmokeEmitter.setPosition(refX + 19, -54);
      } else if (effectiveFactoryTier === 3) {
        this.factorySmokeEmitter.setPosition(refX - 23, -64);
      } else if (effectiveFactoryTier === 4) {
        this.factorySmokeEmitter.setPosition(refX - 22, -70);
      } else if (effectiveFactoryTier === 5) {
        this.factorySmokeEmitter.setPosition(refX + 49, -73);
      } else {
        this.factorySmokeEmitter.setPosition(refX + 56, -77);
      }
    }
  }

  showFloatingText(worldX: number, worldY: number, message: string, color = '#FA9549') {
    if (!this.worldLabelsContainer || !this.worldLabelsContainer.parentNode) {
      this.initWorldLabelsLayer();
    }
    const el = document.createElement('div');
    el.className = 'floating-world-text';
    el.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      font-weight: 800;
      color: ${color};
      text-shadow: 0 1px 3px rgba(0,0,0,0.9), 0 0 6px rgba(0,0,0,0.8);
      pointer-events: none;
      white-space: nowrap;
      user-select: none;
      transform: translate3d(-9999px, -9999px, 0) translate(-50%, -50%);
      transition: opacity 1.4s ease-out;
    `;
    el.textContent = message;
    if (this.worldLabelsContainer) {
      this.worldLabelsContainer.appendChild(el);
    }

    let startY = worldY;
    let curY = worldY;
    const startTime = performance.now();
    const duration = 1400;

    const anim = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      curY = startY - progress * 36;
      if (progress >= 0.5) {
        el.style.opacity = (1 - (progress - 0.5) / 0.5).toFixed(2);
      }
      const c = this.scene?.cameras?.main;
      if (c && c.worldView) {
        const sx = (worldX - c.worldView.x) * c.zoom;
        const sy = (curY - c.worldView.y) * c.zoom;
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
      }
      if (progress < 1) {
        requestAnimationFrame(anim);
      } else {
        el.remove();
      }
    };
    requestAnimationFrame(anim);
  }

  resetToDefault() {
    this.hangarTier = 1;
    this.updateHangarBuildingLabel?.();

    if (this.depot) {
      this.depot.tier = 1;
      this.depot.capacity = 10;
      this.depot.ores = {};
      this.depot.products = {};
      this.depot.currentTab = 'ores';
    }

    if (this.refinery) {
      this.refinery.fuelCoal = 0;
      this.refinery.furnaceTier = 1;
      this.refinery.machineTier = 1;
      this.refinery.smeltSlots = 1;
      this.refinery.craftSlots = 1;
      this.refinery.queue = [];
      this.refinery.finished = [];
      this.refinery.activeProcesses = [];
      this.refinery.completedItems = [];
      this.refinery.batchCompletedMs = 0;
      this.refinery.lastTimestamp = Date.now();
    }

    if (this.marsFactory) {
      this.marsFactory.fuelCoal = 0;
      this.marsFactory.machineTier = 1;
      this.marsFactory.smeltSlots = 1;
      this.marsFactory.craftSlots = 1;
      this.marsFactory.queue = [];
      this.marsFactory.finished = [];
      this.marsFactory.output = {};
      this.marsFactory.batchCompletedMs = 0;
      this.marsFactory.lastTimestamp = Date.now();
    }
    this.marsHangarTier = 1;
    this.marsDepotBuilt = false;
    this.marsDepotTier = 1;
    this.marsDepotProducts = {};
    this.earthDepotOres = {};
    this.marsDepotOres = {};
    this.earthDepotWaterSamples = 0;
    this.marsDepotWaterSamples = 0;

    if (this.purchasableBuildings) {
      this.purchasableBuildings.forEach(pb => {
        pb.isBuilt = false;
        pb.tier = 1;
        pb.storedOres = [];
        pb.accumulatedCash = 0;
        if (pb.id === 'drone_hangar') {
          pb.targetOre = 'auto';
          pb.disabledOres = [];
          pb.autoTransfer = false;
          pb.coalTarget = 'depot';
          pb.droneConfigs = undefined;
        }
        if (pb.id === 'powerplant') {
          pb.powerMode = 'grid';
        }
        if (pb.sprite) {
          pb.sprite.setTexture('building_plot');
          pb.sprite.setAlpha(0.85);
        }
      });
      this.updatePurchasableBuildingLabels();
    }
    this.clearDroneVisuals?.();

    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        if (st.sprite) st.sprite.destroy();
        if (st.textLabel) st.textLabel.destroy();
      });
    }
    this.subsurfaceStations = [];

    this.updateBuildingVisuals?.();
    this.updateSurfaceVisuals?.();
  }

  openModal(title: string, contentHtml: string, maxWidth = 760) {
    try {
      soundFx.stopAllLoops?.();
    } catch (_) { }
    if (this.scene) {
      this.scene.isPaused = true;
    }
    if (!this.modalEl || !this.modalEl.parentNode) {
      this.modalEl = document.getElementById('building-modal');
      this.modalTitleEl = document.getElementById('modal-title');
      this.modalBodyEl = document.getElementById('modal-body');
    }
    // Falls das Modal aus irgendeinem Grund im DOM fehlt, stellen wir es sofort wieder her!
    if (!this.modalEl || !this.modalEl.parentNode) {
      let m = document.getElementById('building-modal');
      if (!m) {
        m = document.createElement('div');
        m.className = 'modal-backdrop';
        m.id = 'building-modal';
        m.style.display = 'none';
        m.innerHTML = `
          <div class="modal-window">
            <div class="modal-header">
              <div class="modal-title" id="modal-title">GEBÄUDE</div>
              <button class="modal-close" id="modal-close-btn" title="Schließen (ESC)">&times;</button>
            </div>
            <div class="modal-content" id="modal-body"></div>
            <div id="modal-floating-actions" class="modal-floating-actions" style="display: none;"></div>
          </div>
        `;
        document.body.appendChild(m);
        const closeBtn = document.getElementById('modal-close-btn');
        if (closeBtn) closeBtn.onclick = () => this.closeModal();
      }
      this.modalEl = m;
      this.modalTitleEl = document.getElementById('modal-title');
      this.modalBodyEl = document.getElementById('modal-body');
    }
    if (!this.modalEl || !this.modalTitleEl || !this.modalBodyEl) return;
    this.clearFloatingAction();
    const detectBaseBuildingId = (titleHtml: string) => {
      const t = String(titleHtml || '').toUpperCase();
      const isMarsPlanet = this.currentPlanet === 'mars';
      if (t.includes('EXO-HANGAR')) return 'mars_hangar';
      if (t.includes('MARS-FABRIK') || t.includes('VERARBEITUNGSWERK')) return 'mars_factory';
      if (t.includes('MARS-DEPOT')) return 'mars_depot';
      if (t.includes('ARES-LABOR') || t.includes('ARES-FORSCHUNGSLABOR')) return 'mars_lab';
      if (t.includes('ARES-HQ')) return 'mars_hq';
      if (t.includes('BIODOME')) return 'mars_biodome';
      if (t.includes('MARS-BÖRSE') || t.includes('MARS-MARKT')) return 'mars_market';
      if (t.includes('WELTRAUMHAFEN')) return 'spaceport';
      if (t.includes('RAKETEN-STARTBASIS')) return 'rocket_base';
      if (t.includes('DROHNEN')) return 'drone_hangar';
      if (t.includes('KRAFTWERK')) return 'powerplant';
      if (t.includes('GEOLOG') || t.includes('STEINFO') || t.includes('BÜRO') || t.includes('KOLONIE')) return 'office';
      if (t.includes('FABRIK') || t.includes('RAFFINERIE') || t.includes('HOCHOFEN')) return isMarsPlanet ? 'mars_factory' : 'refinery';
      if (t.includes('DEPOT') || t.includes('LAGER')) return isMarsPlanet ? 'mars_depot' : 'depot';
      if (t.includes('LABOR')) return isMarsPlanet ? 'mars_lab' : 'lab';
      if (t.includes('MARKT') || t.includes('BÖRSE')) return isMarsPlanet ? 'mars_market' : 'market';
      if (t.includes('HANGAR')) return isMarsPlanet ? 'mars_hangar' : 'hangar';
      return null;
    };
    const activeBaseId = detectBaseBuildingId(title);
    const wasOpen = this.modalEl.style.display !== 'none' && this.modalEl.style.display !== '';
    const prevBuildingId = this.activeBuildingModalId;
    this.activeBuildingModalId = activeBaseId;
    const baseTerminalBarHtml = activeBaseId ? renderBaseTerminalBar(this, activeBaseId) : '';

    const MODAL_THEMES: Record<string, string> = {
      hangar: 'hangar',
      mars_hangar: 'hangar',
      depot: 'depot',
      mars_depot: 'depot',
      refinery: 'factory',
      mars_factory: 'mars-factory',
      lab: 'lab',
      mars_lab: 'lab',
      market: 'market',
      mars_market: 'market',
      powerplant: 'power',
      drone_hangar: 'drones',
      office: 'office',
      mars_hq: 'office',
      mars_biodome: 'biodome',
      rocket_base: 'space',
      spaceport: 'space'
    };
    const themeKey = activeBaseId ? MODAL_THEMES[activeBaseId] : null;
    const modalWindowEl = this.modalEl.querySelector<HTMLElement>('.modal-window');
    if (themeKey) {
      document.body.setAttribute('data-modal-theme', themeKey);
      modalWindowEl?.setAttribute('data-modal-theme', themeKey);
    } else {
      document.body.removeAttribute('data-modal-theme');
      modalWindowEl?.removeAttribute('data-modal-theme');
    }

    const preserveScroll = wasOpen && prevBuildingId === activeBaseId;
    const prevBodyScroll = preserveScroll ? (this.modalBodyEl.scrollTop || 0) : 0;
    const prevShellScroll = preserveScroll ? (this.modalBodyEl.querySelector?.<HTMLElement>('.menu-shell-main')?.scrollTop || 0) : 0;
    const prevSideScroll = preserveScroll ? (this.modalBodyEl.querySelector?.<HTMLElement>('.modal-side-main')?.scrollTop || 0) : 0;
    const prevPanelScroll = preserveScroll ? (this.modalBodyEl.querySelector?.<HTMLElement>('.register-tab-panel')?.scrollTop || 0) : 0;

    this.modalTitleEl.innerHTML = title;
    this.modalBodyEl.innerHTML = activeBaseId
      ? wrapWithSideRail(baseTerminalBarHtml, contentHtml)
      : `
        <div style="display: flex; flex-direction: column; max-width: ${maxWidth}px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
          ${contentHtml}
        </div>
      `;
    this.modalBodyEl.querySelectorAll<HTMLElement>('[data-comp-info]').forEach(el => {
      el.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = el.getAttribute('data-comp-info');
        if (key && this.scene) {
          showGoodsInfoModal(key, this.scene);
        }
      };
    });
    if (activeBaseId) {
      bindBaseTerminalBar(this.modalBodyEl, this);
    }
    document.body.classList.add('modal-open');
    this.modalEl.style.display = 'flex';
    if (preserveScroll) {
      this.modalBodyEl.scrollTop = prevBodyScroll;
      const shellEl = this.modalBodyEl.querySelector?.<HTMLElement>('.menu-shell-main');
      if (shellEl) shellEl.scrollTop = prevShellScroll;
      const sideEl = this.modalBodyEl.querySelector?.<HTMLElement>('.modal-side-main');
      if (sideEl) sideEl.scrollTop = prevSideScroll;
      const panelEl = this.modalBodyEl.querySelector?.<HTMLElement>('.register-tab-panel');
      if (panelEl) panelEl.scrollTop = prevPanelScroll;
    } else {
      this.modalBodyEl.scrollTop = 0;
      this.modalBodyEl.querySelectorAll<HTMLElement>('.menu-shell-main, .modal-side-main, .register-tab-panel').forEach(el => {
        el.scrollTop = 0;
      });
    }
    if (!this._isLiveModalRefresh && !wasOpen) {
      (window as any)._lastModalOpenTime = Date.now();
      this.modalEl.classList.add('modal-just-opened');
      clearTimeout(this._modalCooldownTimer);
      this._modalCooldownTimer = setTimeout(() => {
        this.modalEl?.classList.remove('modal-just-opened');
      }, 250);
    }
    refreshIcons(this.modalEl);
    if (this.scene && this.scene.hud) {
      this.scene.hud.update();
    }
  }

  /**
   * Prüft laufende Tech-Labor-Forschungsaufträge gegen die echte Uhrzeit.
   * Abgeschlossene Forschungen werden freigeschaltet und lösen eine E-Mail
   * von Dr. E. H. Moment (Entwicklungsabteilung) im Postfach aus.
   */
  processResearch(now: number = Date.now()): number {
    const p = this.player;
    if (!p || !Array.isArray(p.activeResearchJobs) || p.activeResearchJobs.length === 0) {
      return 0;
    }

    const remaining: typeof p.activeResearchJobs = [];
    const completed: typeof p.activeResearchJobs = [];

    for (const job of p.activeResearchJobs) {
      if (now >= job.endsAt) {
        completed.push(job);
      } else {
        remaining.push(job);
      }
    }

    if (completed.length === 0) return 0;

    p.activeResearchJobs = remaining;
    if (!Array.isArray(p.researchMails)) p.researchMails = [];
    if (!p.mailReceivedAt || typeof p.mailReceivedAt !== 'object') p.mailReceivedAt = {};

    completed.forEach((job: any, idx: number) => {
      switch (job.trackId) {
        case 'tank': p.researchedTankTier = Math.max(p.researchedTankTier || 1, job.targetTier); break;
        case 'hull': p.researchedHullTier = Math.max(p.researchedHullTier || 1, job.targetTier); break;
        case 'drill': p.researchedDrillTier = Math.max(p.researchedDrillTier || 1, job.targetTier); break;
        case 'engine': p.researchedEngineTier = Math.max(p.researchedEngineTier || 1, job.targetTier); break;
        case 'cargo': p.researchedCargoTier = Math.max(p.researchedCargoTier || 1, job.targetTier); break;
        case 'sensor': p.researchedSensorTier = Math.max(p.researchedSensorTier || 1, job.targetTier); break;
        case 'tnt': p.researchedTnt = Math.max(p.researchedTnt || 0, job.targetTier); break;
        case 'emergency_gear': p.researchedEmergency = Math.max(p.researchedEmergency || 0, job.targetTier); break;
        case 'repeater': p.researchedRepeater = Math.max(p.researchedRepeater || 1, job.targetTier); break;
        case 'station_tube': p.researchedStationTube = Math.max(p.researchedStationTube || 0, job.targetTier); break;
        case 'station_fuel': p.researchedStationFuel = Math.max(p.researchedStationFuel || 0, job.targetTier); break;
        case 'mars_vacuumThermo':
          p.marsResearch = p.marsResearch || { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
          p.marsResearch.vacuumThermo = Math.max(p.marsResearch.vacuumThermo || 0, job.targetTier);
          break;
        case 'mars_seismicSonar':
          p.marsResearch = p.marsResearch || { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
          p.marsResearch.seismicSonar = Math.max(p.marsResearch.seismicSonar || 0, job.targetTier);
          break;
        case 'mars_cryoThermal':
          p.marsResearch = p.marsResearch || { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
          p.marsResearch.cryoThermal = Math.max(p.marsResearch.cryoThermal || 0, job.targetTier);
          break;
        case 'mars_shuttleCargo':
          p.marsResearch = p.marsResearch || { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
          p.marsResearch.shuttleCargo = Math.max(p.marsResearch.shuttleCargo || 0, job.targetTier);
          p.upgradeCargo?.(p.cargoTier || 1);
          break;
        default: break;
      }

      const mailId = `res_${job.trackId}_t${job.targetTier}_${now + idx}`;
      p.researchMails.unshift({
        id: mailId,
        trackId: job.trackId,
        targetTier: job.targetTier,
        tierName: job.tierName,
        stat: job.stat,
        depotTab: job.depotTab,
        scrollTargetId: job.scrollTargetId,
        completedAt: now + idx,
        planet: job.planet || 'earth'
      });
      p.mailReceivedAt[`res:${mailId}`] = now + idx;

      const researchOnline = this.getVeinLinkSignal ? this.getVeinLinkSignal().connected !== false : true;
      if (researchOnline) {
        this.scene?.events?.emit(
          'notify',
          `🔬 Forschung fertig: ${job.tierName}! E-Mail von Dr. E. H. Moment im Postfach.`
        );
      }
    });

    if (p.researchMails.length > 30) {
      p.researchMails.length = 30;
    }

    this.updateBuildingVisuals?.();
    const researchOnline = this.getVeinLinkSignal ? this.getVeinLinkSignal().connected !== false : true;
    if (researchOnline) {
      soundFx.playUpgrade?.();
    }
    this.scene?.events?.emit('player_upgraded');
    this.scene?.hud?.update?.();
    return completed.length;
  }

  /**
   * Aktualisiert das aktuell geöffnete Gebäude-Modal live bei Hintergrund-Events
   * (Börsen-Boom, Kraftwerk-Ertrag, Drohnen-Lieferung, Fabrik-Abschluss),
   * ohne Scroll-Position oder aktive Texteingaben zu verlieren.
   */
  refreshActiveModalOnEvent(reason: 'boom' | 'cash' | 'drone' | 'refinery' | 'mars_factory' | 'research'): void {
    this.scene?.events?.emit('base_ui_state_changed', { reason });
    this.scene?.hud?.update?.();

    const modalId = this.activeBuildingModalId;
    if (!modalId || !this.modalEl || this.modalEl.style.display === 'none') return;

    // Laufende Eingaben (z. B. Manifest-Zahlenfelder) niemals unterbrechen
    if (typeof document !== 'undefined') {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        this.modalEl.contains(activeEl) &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')
      ) {
        return;
      }
    }

    const affectedByReason: Record<'boom' | 'cash' | 'drone' | 'refinery' | 'mars_factory' | 'research', readonly string[]> = {
      boom: ['market', 'depot', 'mars_market'],
      cash: ['powerplant', 'hangar', 'lab', 'depot', 'market', 'drone_hangar', 'mars_hangar', 'mars_lab', 'mars_depot', 'mars_market', 'rocket_base', 'spaceport'],
      drone: ['drone_hangar', 'depot', 'market', 'refinery'],
      refinery: ['refinery', 'depot', 'market', 'hangar', 'lab', 'drone_hangar', 'powerplant'],
      mars_factory: ['mars_factory', 'mars_depot', 'mars_market', 'mars_hangar', 'mars_lab'],
      research: ['lab', 'depot', 'hangar', 'mars_lab', 'mars_hangar']
    };
    if (!affectedByReason[reason].includes(modalId)) return;

    if (modalId === 'refinery' && this.isRefineryModalOpen) {
      this.renderRefineryModalBody?.();
      return;
    }
    if (modalId === 'mars_factory' && this.isMarsFactoryModalOpen) {
      this.renderMarsFactoryModalBody?.();
      return;
    }

    const getScrollHost = (): HTMLElement | null =>
      (this.modalBodyEl?.querySelector?.('.menu-shell-main') as HTMLElement | null) || this.modalBodyEl;
    const prevScrollTop = getScrollHost()?.scrollTop ?? 0;

    this._isLiveModalRefresh = true;
    try {
      const findUnbuilt = (id: string) => {
        const pb = this.purchasableBuildings?.find(b => b.id === id);
        return pb && !pb.isBuilt ? pb : null;
      };
      switch (modalId) {
        case 'market': this.openMarketModal?.(); break;
        case 'depot': this.openDepotModal?.(); break;
        case 'hangar': this.openHangarModal?.(); break;
        case 'lab': this.openLabModal?.(); break;
        case 'drone_hangar': {
          const unbuilt = findUnbuilt('drone_hangar');
          if (unbuilt) this.openBuildModal?.(unbuilt);
          else this.openDroneModal?.();
          break;
        }
        case 'powerplant': {
          const unbuilt = findUnbuilt('powerplant');
          if (unbuilt) this.openBuildModal?.(unbuilt);
          else this.openPowerplantModal?.();
          break;
        }
        case 'mars_market': this.openMarsMarketModal?.(); break;
        case 'mars_depot': this.openMarsDepotModal?.(); break;
        case 'mars_hangar': this.openMarsHangarModal?.(); break;
        case 'mars_lab': this.openMarsLabModal?.(); break;
        case 'rocket_base': {
          const unbuilt = findUnbuilt('rocket_base');
          if (unbuilt) this.openBuildModal?.(unbuilt);
          else this.openRocketBaseModal?.();
          break;
        }
        case 'spaceport': this.openSpaceportModal?.(); break;
        default: break;
      }
    } finally {
      this._isLiveModalRefresh = false;
    }

    const nextScrollHost = getScrollHost();
    if (nextScrollHost) {
      nextScrollHost.scrollTop = prevScrollTop;
    }
  }

  setFloatingAction(html: string, onAttach?: (container: HTMLElement) => void) {
    const container = document.getElementById('modal-floating-actions');
    if (!container) return;
    if (!html) {
      container.innerHTML = '';
      container.style.display = 'none';
      return;
    }
    container.innerHTML = html;
    container.style.display = 'flex';
    refreshIcons(container);
    if (onAttach) onAttach(container);
  }

  clearFloatingAction() {
    const container = document.getElementById('modal-floating-actions');
    if (container) {
      container.innerHTML = '';
      container.style.display = 'none';
    }
  }

  closeModal() {
    this.activeBuildingModalId = null;
    document.body?.removeAttribute?.('data-modal-theme');
    this.modalEl?.querySelector?.<HTMLElement>('.modal-window')?.removeAttribute?.('data-modal-theme');
    if ((this as any)._labTimerInterval) {
      clearInterval((this as any)._labTimerInterval);
      (this as any)._labTimerInterval = null;
    }
    this.clearFloatingAction();
    closeActiveModal(this.scene);
  }

  private _removeModalListeners() {
    if (!Array.isArray(this._modalListeners)) {
      this._modalListeners = [];
      return;
    }
    for (const rec of this._modalListeners) {
      try {
        rec.target.removeEventListener(rec.type, rec.handler);
      } catch (_) {}
    }
    this._modalListeners = [];
  }

  destroy() {
    this._removeModalListeners();
    if (this._visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._visibilityHandler);
    }
    this._visibilityHandler = null;
    if (this._postUpdateHandler && typeof this.scene?.events?.off === 'function') {
      this.scene.events.off('postupdate', this._postUpdateHandler);
    }
    this._postUpdateHandler = null;
    if (this._modalCooldownTimer) {
      clearTimeout(this._modalCooldownTimer);
      this._modalCooldownTimer = undefined;
    }
    if (this.refineryUiInterval) {
      clearInterval(this.refineryUiInterval);
      this.refineryUiInterval = null;
    }
    if (this.marsFactoryUiInterval) {
      clearInterval(this.marsFactoryUiInterval);
      this.marsFactoryUiInterval = null;
    }
  }

  // =========================================================
  // 1. ERZ-BÖRSE (EINHEITLICHES INVENTAR OHNE STANDORT-TRENNUNG)
  // =========================================================
  getDepotForPlanet(planet: 'earth' | 'mars' = this.currentPlanet === 'mars' ? 'mars' : 'earth') {
    if (planet !== 'mars') return this.depot;
    if (!this.marsDepotProducts) this.marsDepotProducts = {};
    return {
      ores: this.marsDepotOres,
      products: this.marsDepotProducts,
      waterSamples: this.marsDepotWaterSamples || 0,
      tier: this.marsDepotTier || 1,
      capacity: this.getDepotCapacity('mars'),
      isMars: true
    };
  }

  getActiveDepot() {
    return this.getDepotForPlanet();
  }

  getDepotTotalCount(planet?: 'earth' | 'mars') {
    return computeDepotTotalCount(this.getDepotForPlanet(planet));
  }

  /** Explizite, planetengebundene Depotmethoden für Raffinerie/Drohnen/Offline-Logik. */
  getDepotTotalCountFor(planet: 'earth' | 'mars') {
    return this.getDepotTotalCount(planet);
  }

  getDepotTotalValue(planet?: 'earth' | 'mars') {
    return computeDepotTotalValue(this.getDepotForPlanet(planet));
  }

  getPneumaticCapacityBonus(planet: 'earth' | 'mars' = this.currentPlanet === 'mars' ? 'mars' : 'earth'): number {
    const stationCount = (this.subsurfaceStations || []).filter(
      s => (s.type === 'pneumatic' || s.type === 'tube')
        && s.isBuilt !== false
        && (s.planet === 'mars' ? 'mars' : 'earth') === planet
    ).length;
    return getTubeStationCapacityBonus(stationCount);
  }

  getDepotCapacity(planet?: 'earth' | 'mars') {
    const target: 'earth' | 'mars' = planet ?? (this.currentPlanet === 'mars' ? 'mars' : 'earth');
    if (target === 'mars') {
      return computeDepotCapacity({
        isMars: true,
        marsTier: this.marsDepotTier,
        marsCapacityBonus: this.getPneumaticCapacityBonus('mars')
      });
    }
    const tier = Math.max(1, Math.min(DEPOT_TIERS.length, this.depot?.tier || 1));
    const tierInfo = DEPOT_TIERS.find(t => t.tier === tier) || DEPOT_TIERS[0];
    const baseCap = tierInfo.capacity || this.depot?.capacity || 10;
    return computeDepotCapacity({
      isMars: false,
      earthTier: tier,
      earthCapacity: baseCap + this.getPneumaticCapacityBonus('earth')
    });
  }

  getDepotCapacityFor(planet: 'earth' | 'mars') {
    return this.getDepotCapacity(planet);
  }

  getDepotSaveData() {
    const tier = Math.max(1, Math.min(DEPOT_TIERS.length, this.depot?.tier || 1));
    const tierInfo = DEPOT_TIERS.find(t => t.tier === tier) || DEPOT_TIERS[0];
    return {
      ores: { ...(this.depot?.ores || {}) },
      products: { ...(this.depot?.products || {}) },
      capacity: tierInfo.capacity,
      tier
    };
  }

  loadDepotSaveData(data: any) {
    if (!data) return;
    if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1, currentTab: 'ores' };
    this.depot.ores = { ...(data.ores || {}) };
    this.depot.products = { ...(data.products || {}) };
    this.depot.tier = Math.max(1, Math.min(DEPOT_TIERS.length, Number(data.tier) || 1));

    const tierInfo = DEPOT_TIERS.find(t => t.tier === this.depot.tier) || DEPOT_TIERS[0];
    this.depot.capacity = tierInfo.capacity;
    this.depot.currentTab = 'storage';
  }

  getAvailableCompCount(compKey: string) {
    return computeAvailableComponentCount(this.player, this.depot, compKey);
  }

  consumeComponent(compKey: string, count: number) {
    consumeComponentAcrossInventories(this.player, this.depot, compKey, count);
  }

  setRocketBaseEmpty(isEmpty: boolean) {
    const pb = this.purchasableBuildings?.find(b => b.id === 'rocket_base');
    if (!pb) return;
    pb.isRocketEmpty = isEmpty;
    pb.spriteKey = isEmpty ? 'building_rocket_base_empty' : 'building_rocket_base';
    if (pb.sprite && pb.isBuilt) {
      pb.sprite.setTexture(pb.spriteKey);
    }
  }

  setSpaceportEmpty(isEmpty: boolean) {
    const sp = this.marsBuildings?.find(b => b.id === 'spaceport');
    if (!sp) return;
    sp.isRocketEmpty = isEmpty;
    sp.spriteKey = isEmpty ? 'building_spaceport_empty' : 'building_spaceport';
    if (sp.sprite) {
      sp.sprite.setTexture(sp.spriteKey);
    }
  }

  initMarsBuildings() {
    if (this.marsBuildings && this.marsBuildings.length > 0) return;

    const isMarsRocketDocked = (this.currentPlanet === 'mars' && !this.scene?.isCutsceneActive);
    const spaceportSpriteKey = isMarsRocketDocked ? 'building_spaceport' : 'building_spaceport_empty';

    this.marsBuildings = [
      {
        id: 'mars_depot',
        title: 'MARS-DEPOT',
        label: this.marsDepotBuilt ? 'MARS-DEPOT' : 'BAUPLATZ: MARS-DEPOT',
        spriteKey: this.marsDepotBuilt ? 'building_mars_depot' : 'building_plot_mars',
        gx: 4,
        height: 75,
        action: () => this.openMarsDepotModal()
      },
      {
        id: 'mars_factory',
        title: 'MARS-FABRIK',
        label: this.marsFactoryBuilt ? 'VERARBEITUNGSWERK' : 'BAUPLATZ: VERARBEITUNGSWERK',
        spriteKey: this.marsFactoryBuilt ? 'building_mars_factory' : 'building_plot_mars',
        gx: 10,
        height: 75,
        action: () => this.openMarsFactoryModal()
      },
      {
        id: 'spaceport',
        title: 'WELTRAUMHAFEN',
        label: 'WELTRAUMHAFEN',
        spriteKey: spaceportSpriteKey,
        gx: -4,
        height: 224,
        action: () => this.openSpaceportModal()
      },
      {
        id: 'mars_hq',
        title: 'ARES-HQ',
        label: 'ARES-HQ',
        spriteKey: 'building_mars_hq',
        gx: 36,
        height: 82,
        action: () => this.openMarsHqModal()
      },
      {
        id: 'mars_hangar',
        title: 'EXO-HANGAR',
        label: 'EXO-HANGAR',
        spriteKey: 'building_mars_hangar',
        gx: 25,
        height: 75,
        action: () => this.openMarsHangarModal()
      },
      {
        id: 'mars_lab',
        title: 'MARS-LABOR',
        label: this.marsLabBuilt ? 'MARS-LABOR' : 'BAUPLATZ: MARS-LABOR',
        spriteKey: this.marsLabBuilt ? 'building_mars_lab' : 'building_plot_mars',
        gx: 31,
        height: 75,
        action: () => this.openMarsLabModal()
      }
    ];

    this.marsBuildings.forEach(b => {
      const px = b.gx * TILE_SIZE;
      const py = 0;

      const sprite = this.scene.add.image(px, py, b.spriteKey)
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setInteractive({ useHandCursor: true });

      const onTrigger = (pointer?: Phaser.Input.Pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target as HTMLElement | null;
          if (target && canvas && target !== canvas) return;
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        b.action();
      };

      const text = this.createWorldLabel(px, -b.height - 14, b.label, '#ffffff', () => onTrigger());
      sprite.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
        onTrigger(pointer);
      });

      b.sprite = sprite;
      b.textLabel = text;
    });

    if (!this.marsBiodomeSprite && this.scene?.textures?.exists?.('building_mars_biodome')) {
      const bioPx = 43.5 * TILE_SIZE;
      const bioSprite = this.scene.add.image(bioPx, 0, 'building_mars_biodome')
        .setDepth(4)
        .setOrigin(0.5, 1.0)
        .setVisible(false);
      this.marsBiodomeSprite = bioSprite;
      const onBioTrigger = (pointer?: Phaser.Input.Pointer) => {
        if (this.scene?.inStartScreen) return;
        if (this.modalEl && this.modalEl.style.display !== 'none' && this.modalEl.style.display !== '') return;
        if (pointer && pointer.event) {
          const target = pointer.event.target as HTMLElement | null;
          const canvas = this.scene.game?.canvas;
          if (target && canvas && target !== canvas) return;
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        this.openMarsBiodomeModal?.();
      };
      bioSprite.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
        onBioTrigger(pointer);
      });
      this.marsBiodomeLabel = this.createWorldLabel(bioPx, -98, 'BIODOME', '#ffffff', () => onBioTrigger());
      if (this.marsBiodomeLabel && typeof this.marsBiodomeLabel.setVisible === 'function') {
        this.marsBiodomeLabel.setVisible(false);
      }
    }

    // Mars-Schachteingang (gx: 19..20, x=640) mit Expeditions-Fahne & Label markieren
    if (!this.marsMineFlag && this.scene?.textures?.exists?.('building_mars_mine_flag')) {
      const marsEntranceX = 20 * TILE_SIZE;
      this.marsMineFlag = this.scene.add.image(marsEntranceX, 0, 'building_mars_mine_flag')
        .setDepth(11)
        .setOrigin(0.5, 1.0)
        .setVisible(false);
      this.marsMineEntranceText = this.createWorldLabel(marsEntranceX, -82, 'SCHACHTEINGANG', '#ffffff');
      if (this.marsMineEntranceText && typeof this.marsMineEntranceText.setVisible === 'function') {
        this.marsMineEntranceText.setVisible(false);
      }
    }
    this.updateMarsColonyVisuals();
  }

  hasMarsBiodomeUnlocked(): boolean {
    return !!this.marsBiodomeBuilt;
  }

  updateMarsColonyVisuals() {
    const isMars = this.currentPlanet === 'mars';

    // Schrittweise Mars-Besiedlung: Nur bereits gebaute Gebäude + der jeweils nächste Bauplatz sind sichtbar!
    if (this.marsBuildings) {
      this.marsBuildings.forEach(b => {
        let visible = isMars;
        if (isMars) {
          if (b.id === 'mars_depot') {
            b.spriteKey = this.marsDepotBuilt ? 'building_mars_depot' : 'building_plot_mars';
            b.label = this.marsDepotBuilt ? 'MARS-DEPOT' : 'BAUPLATZ: MARS-DEPOT';
            visible = true; // Schritt 1: Bauplatz sofort sichtbar
          } else if (b.id === 'mars_factory') {
            b.spriteKey = this.marsFactoryBuilt ? 'building_mars_factory' : 'building_plot_mars';
            b.label = this.marsFactoryBuilt ? 'VERARBEITUNGSWERK' : 'BAUPLATZ: VERARBEITUNGSWERK';
            visible = this.marsFactoryBuilt || this.marsDepotBuilt; // Schritt 2: nach Mars-Depot
          } else if (b.id === 'mars_lab') {
            b.spriteKey = this.marsLabBuilt ? 'building_mars_lab' : 'building_plot_mars';
            b.label = this.marsLabBuilt ? 'MARS-LABOR' : 'BAUPLATZ: MARS-LABOR';
            visible = this.marsLabBuilt || this.marsFactoryBuilt; // Schritt 3: nach Verarbeitungswerk
          }
          if (b.sprite && b.sprite.texture?.key !== b.spriteKey && this.scene?.textures?.exists?.(b.spriteKey)) {
            b.sprite.setTexture(b.spriteKey);
          }
          if (b.textLabel && typeof b.textLabel.setText === 'function') {
            b.textLabel.setText(b.label);
          }
        }
        if (b.sprite) {
          b.sprite.setVisible(visible);
          if (visible) b.sprite.setInteractive({ useHandCursor: true });
          else b.sprite.disableInteractive?.();
        }
        if (b.textLabel && typeof b.textLabel.setVisible === 'function') {
          b.textLabel.setVisible(visible);
        }
      });
    }

    // Schritt 4: Biodome-Bauplatz erscheint nach Mars-Labor; fertiges Biodome zeigt live Wachstum/Trockenheit
    const bioVisible = isMars && (this.marsBiodomeBuilt || this.marsLabBuilt);
    if (this.marsBiodomeSprite) {
      let bioKey = 'building_plot_mars';
      if (this.marsBiodomeBuilt) {
        const mb = this.marsBiodome;
        const hasCultures = Array.isArray(mb?.cultures) && mb.cultures.length > 0;
        const mPct = Math.round(Math.max(0, Math.min(100, mb?.moisture ?? 60)));
        if (mb?.witheredNotice || (hasCultures && mPct <= 20) || mPct <= 0) {
          bioKey = 'building_mars_biodome_dry';
        } else if (hasCultures) {
          bioKey = 'building_mars_biodome_active';
        } else {
          bioKey = 'building_mars_biodome';
        }
      }
      if (this.marsBiodomeSprite.texture?.key !== bioKey && this.scene?.textures?.exists?.(bioKey)) {
        this.marsBiodomeSprite.setTexture(bioKey);
      }
      this.marsBiodomeSprite.setVisible(bioVisible);
      if (bioVisible) {
        this.marsBiodomeSprite.setInteractive({ useHandCursor: true });
      } else {
        this.marsBiodomeSprite.disableInteractive?.();
      }
    }
    if (this.marsBiodomeLabel && typeof this.marsBiodomeLabel.setVisible === 'function') {
      this.marsBiodomeLabel.setVisible(bioVisible);
      if (bioVisible) {
        if (!this.marsBiodomeBuilt) {
          this.marsBiodomeLabel.setText?.('BAUPLATZ: BIODOME');
          if (this.marsBiodomeLabel.el) this.marsBiodomeLabel.el.style.color = '#ffffff';
        } else if (this.marsBiodome) {
          const hasCultures = Array.isArray(this.marsBiodome.cultures) && this.marsBiodome.cultures.length > 0;
          const mPct = Math.round(Math.max(0, Math.min(100, this.marsBiodome.moisture || 0)));
          let labelText = 'BIODOME';
          let labelColor = '#ffffff';
          if (this.marsBiodome.witheredNotice) {
            labelText = 'BIODOME · VERDORRT';
            labelColor = '#f87171';
          } else if (hasCultures && mPct <= 20) {
            labelText = `BIODOME · ${mPct}%`;
            labelColor = '#fbbf24';
          }
          this.marsBiodomeLabel.setText?.(labelText);
          if (this.marsBiodomeLabel.el) {
            this.marsBiodomeLabel.el.style.color = labelColor;
          }
        }
      }
    }

    if (this.marsMineFlag) {
      this.marsMineFlag.setVisible(isMars);
    }
    if (this.marsMineEntranceText && typeof this.marsMineEntranceText.setVisible === 'function') {
      this.marsMineEntranceText.setVisible(isMars);
    }

    // Weiße Druckröhren-Verbindungstunnel wachsen nur zwischen bereits gebauten Mars-Gebäuden
    if (!this.marsConnectorGfx && this.scene?.add?.graphics) {
      this.marsConnectorGfx = this.scene.add.graphics().setDepth(3);
    }
    if (this.marsConnectorGfx) {
      this.marsConnectorGfx.clear();
      this.marsConnectorGfx.setVisible(isMars);
      if (isMars) {
        const drawTube = (x1: number, x2: number, y = -20, h = 14) => {
          const left = Math.min(x1, x2);
          const w = Math.abs(x2 - x1);
          if (w < 4) return;
          this.marsConnectorGfx!.fillStyle(0x334155, 1);
          for (let sx = left + 18; sx < left + w - 12; sx += 44) {
            this.marsConnectorGfx!.fillRect(sx - 2, y + h, 4, Math.abs(y + h));
          }
          this.marsConnectorGfx!.fillStyle(0x475569, 1);
          this.marsConnectorGfx!.fillRect(left, y - 1, w, h + 2);
          this.marsConnectorGfx!.fillStyle(0xe2d9c8, 1);
          this.marsConnectorGfx!.fillRect(left, y, w, h);
          this.marsConnectorGfx!.fillStyle(0xf8f4ec, 0.85);
          this.marsConnectorGfx!.fillRect(left, y + 1, w, 3);
          this.marsConnectorGfx!.fillStyle(0x94a3b8, 0.75);
          this.marsConnectorGfx!.fillRect(left, y + h - 3, w, 3);
          for (let rx = left + 22; rx < left + w - 10; rx += 26) {
            this.marsConnectorGfx!.fillStyle(0x475569, 1);
            this.marsConnectorGfx!.fillRect(rx, y - 1, 2.5, h + 2);
            this.marsConnectorGfx!.fillStyle(0x38bdf8, 0.65);
            this.marsConnectorGfx!.fillRect(rx - 10, y + 5, 5, 3);
          }
        };
        if (this.marsDepotBuilt && this.marsFactoryBuilt) {
          drawTube(4 * TILE_SIZE + 30, 10 * TILE_SIZE - 30);
        }
        if (this.marsLabBuilt) {
          drawTube(25 * TILE_SIZE + 34, 31 * TILE_SIZE - 34);
          drawTube(31 * TILE_SIZE + 34, 36 * TILE_SIZE - 36);
        }
        if (this.marsBiodomeBuilt) {
          drawTube(36 * TILE_SIZE + 36, 43.5 * TILE_SIZE - 96);
        }
      }
    }
  }

  setPlanet(planet: 'earth' | 'mars') {
    this.currentPlanet = planet;
    this.player?.syncGadgetsForPlanet?.(planet);
    const isMars = (planet === 'mars');

    if (isMars) {
      this.initMarsBuildings();
    }

    if (this.missionSystem?.getAvailableCandidates) {
      const activePool = new Set(this.missionSystem.getMissionPool().map((mission: any) => mission.id));
      this.missionSystem.availableMissions = (this.missionSystem.availableMissions || []).filter((mission: any) => activePool.has(mission.id));
      this.missionSystem.ensureAvailableMissions(3);
    }

    // Basen-Status aktualisieren:
    // Wenn Cutscene aktiv ist (Rakete im Flug): BEVOR sie landet, muss die Zielbasis leer sein!
    // Wenn nicht im Flug (gelandet/Normalzustand):
    // - Mars: Rakete steht am Weltraumhafen, Erd-Startbasis ist leer
    // - Erde: Rakete steht an der Startbasis, Mars-Weltraumhafen ist leer
    if (this.scene?.isCutsceneActive) {
      this.setRocketBaseEmpty(true);
      this.setSpaceportEmpty(true);
    } else {
      if (isMars) {
        this.setRocketBaseEmpty(true);
        this.setSpaceportEmpty(false);
      } else {
        this.setRocketBaseEmpty(false);
        this.setSpaceportEmpty(true);
      }
    }

    // Erde-Gebäude ein-/ausblenden & Interaktivität steuern
    this.buildings.forEach(b => {
      if (b.sprite) {
        b.sprite.setVisible(!isMars);
        if (isMars) {
          b.sprite.disableInteractive();
        } else {
          b.sprite.setInteractive({ useHandCursor: true });
        }
      }
      if (b.textLabel && typeof b.textLabel.setVisible === 'function') b.textLabel.setVisible(!isMars);
    });

    // Kaufbare Gebäude Erde ein-/ausblenden & Interaktivität steuern
    this.purchasableBuildings.forEach(pb => {
      if (pb.sprite) {
        pb.sprite.setVisible(!isMars);
        if (isMars) {
          pb.sprite.disableInteractive();
        } else {
          pb.sprite.setInteractive({ useHandCursor: true });
        }
      }
      if (pb.textLabel && typeof pb.textLabel.setVisible === 'function') pb.textLabel.setVisible(!isMars);
    });

    if (this.officeBubble) {
      this.officeBubble.setVisible(!isMars && this.hasGeologistNotification());
      if (isMars) {
        this.officeBubble.disableInteractive?.();
      } else if (this.hasGeologistNotification()) {
        this.officeBubble.setInteractive?.({ useHandCursor: true });
      }
    }

    // Mars-Gebäude ein-/ausblenden & Interaktivität steuern
    if (this.marsBuildings) {
      this.marsBuildings.forEach(b => {
        if (b.sprite) {
          b.sprite.setVisible(isMars);
          if (isMars) {
            b.sprite.setInteractive({ useHandCursor: true });
          } else {
            b.sprite.disableInteractive();
          }
        }
        if (b.textLabel && typeof b.textLabel.setVisible === 'function') b.textLabel.setVisible(isMars);
      });
    }

    if (this.earthMineEntrance) this.earthMineEntrance.setVisible(!isMars);
    if (this.earthVeinLinkBeacon) this.earthVeinLinkBeacon.setVisible(!isMars);
    if (this.earthMineEntranceText && typeof this.earthMineEntranceText.setVisible === 'function') {
      this.earthMineEntranceText.setVisible(!isMars);
    }
    if (this.factorySmokeEmitter) {
      this.factorySmokeEmitter.setVisible?.(!isMars);
      if (isMars) {
        this.factorySmokeEmitter.stop?.();
        this.factorySmokeEmitter.killAll?.();
      } else {
        this.factorySmokeEmitter.start?.();
      }
    }

    // Untertage-Stationen planetenspezifisch ein-/ausblenden
    this.updateMarsColonyVisuals();
    const activePlanet: 'earth' | 'mars' = isMars ? 'mars' : 'earth';
    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        const visible = (st.planet === 'mars' ? 'mars' : 'earth') === activePlanet;
        if (st.sprite) {
          st.sprite.setVisible(visible);
          if (visible) {
            st.sprite.setInteractive({ useHandCursor: true });
          } else {
            st.sprite.disableInteractive?.();
          }
        }
        if (st.textLabel && typeof st.textLabel.setVisible === 'function') {
          st.textLabel.setVisible(visible);
        }
      });
    }

    // Straßenlaternen auf dem Mars sofort komplett ausblenden
    this.updateSurfaceVisuals();
  }

  getMarsSaveData() {
    const now = Date.now();
    this.processMarsFactory(now);
    this.tickMarsBiodome?.(now);
    return {
      marsDepotBuilt: !!this.marsDepotBuilt,
      marsDepotTier: this.marsDepotTier || 1,
      marsFactoryBuilt: !!this.marsFactoryBuilt,
      marsLabBuilt: !!this.marsLabBuilt,
      marsBiodomeBuilt: !!this.marsBiodomeBuilt,
      earthDepotOres: this.earthDepotOres || {},
      marsDepotOres: this.marsDepotOres || {},
      marsDepotProducts: this.marsDepotProducts || {},
      earthDepotWaterSamples: this.earthDepotWaterSamples || 0,
      marsDepotWaterSamples: this.marsDepotWaterSamples || 0,
      marsHangarTier: this.marsHangarTier || 1,
      marsBiodome: this.marsBiodome ? {
        waterFed: this.marsBiodome.waterFed || 0,
        grantCash: Math.floor(this.marsBiodome.grantCash || 0),
        lastGrantTick: this.marsBiodome.lastGrantTick || Date.now(),
        moisture: Math.max(0, Math.min(100, Number(this.marsBiodome.moisture) || 0)),
        cultures: Array.isArray(this.marsBiodome.cultures) ? [...this.marsBiodome.cultures] : [],
        harvestCash: Math.floor(this.marsBiodome.harvestCash || 0),
        harvestXp: Math.floor(this.marsBiodome.harvestXp || 0),
        witheredNotice: !!this.marsBiodome.witheredNotice
      } : undefined,
      marsFactory: {
        queue: (this.marsFactory?.queue || []).map(item => ({
          id: item.id,
          type: item.type,
          productId: item.productId || item.productKey,
          productKey: item.productKey,
          name: item.name,
          durationMs: item.durationMs,
          remainingMs: item.remainingMs
        })),
        finished: this.marsFactory?.finished || [],
        output: this.marsFactory?.output || {},
        fuelCoal: this.marsFactory?.fuelCoal || 0,
        machineTier: this.marsFactory?.machineTier || 1,
        smeltSlots: this.marsFactory?.smeltSlots || 1,
        craftSlots: this.marsFactory?.craftSlots || 1,
        lastTimestamp: this.marsFactory?.lastTimestamp || Date.now()
      }
    };
  }

  loadMarsSaveData(data: any) {
    if (!data) return;
    this.marsDepotBuilt = !!data.marsDepotBuilt;
    this.marsDepotTier = data.marsDepotTier || 1;
    // Rückwärtskompatible Migration für bestehende Mars-Spielstände ohne explizite Bau-Flags
    const hasLegacyMarsProgress = Boolean(
      data.marsDepotBuilt ||
      (data.marsFactory?.machineTier || 1) > 1 ||
      (data.marsFactory?.queue?.length || 0) > 0
    );
    this.marsFactoryBuilt = data.marsFactoryBuilt !== undefined ? !!data.marsFactoryBuilt : hasLegacyMarsProgress;
    this.marsLabBuilt = data.marsLabBuilt !== undefined ? !!data.marsLabBuilt : hasLegacyMarsProgress;
    this.marsBiodomeBuilt = data.marsBiodomeBuilt !== undefined
      ? !!data.marsBiodomeBuilt
      : Boolean((data.marsBiodome?.cultures?.length || 0) > 0 || (data.marsBiodome?.waterFed || 0) > 0);
    this.earthDepotOres = data.earthDepotOres || {};
    this.marsDepotOres = data.marsDepotOres || {};
    this.marsDepotProducts = data.marsDepotProducts || {};
    this.earthDepotWaterSamples = data.earthDepotWaterSamples || 0;
    this.marsDepotWaterSamples = data.marsDepotWaterSamples || 0;
    this.marsHangarTier = Math.max(1, Math.min(3, Number(data.marsHangarTier) || 1));
    if (data.marsBiodome && typeof data.marsBiodome === 'object') {
      const mb = data.marsBiodome;
      const validCultures = new Set(['algae', 'basalt_hydro', 'bio_pack']);
      this.marsBiodome = {
        waterFed: Math.max(0, Math.floor(Number(mb.waterFed) || 0)),
        grantCash: Math.max(0, Math.floor(Number(mb.grantCash) || 0)),
        lastGrantTick: typeof mb.lastGrantTick === 'number' && Number.isFinite(mb.lastGrantTick) ? mb.lastGrantTick : Date.now(),
        moisture: typeof mb.moisture === 'number' && Number.isFinite(mb.moisture) ? Math.max(0, Math.min(100, mb.moisture)) : 60,
        cultures: Array.isArray(mb.cultures) ? mb.cultures.filter((id: any) => validCultures.has(String(id))) : [],
        harvestCash: Math.max(0, Math.floor(Number(mb.harvestCash) || 0)),
        harvestXp: Math.max(0, Math.floor(Number(mb.harvestXp) || 0)),
        witheredNotice: !!mb.witheredNotice
      };
    } else {
      this.marsBiodome = { waterFed: 0, grantCash: 0, lastGrantTick: Date.now(), moisture: 60, cultures: [], harvestCash: 0, harvestXp: 0, witheredNotice: false };
    }
    if (data.marsFactory) {
      this.marsFactory = {
        queue: (data.marsFactory.queue || []).map((item: any) => {
          const type = item.type === 'synthesize' ? 'synthesize' : 'refine';
          const savedProductId = item.productId || item.recipeId;
          let productId = savedProductId;
          if (!productId && type === 'synthesize') productId = Object.keys(MARS_FACTORY_PRODUCTS).find(id => MARS_FACTORY_PRODUCTS[id].compKey === item.productKey);
          if (!productId) productId = item.productKey;
          return {
            id: item.id || `mf_${Math.random().toString(36).slice(2, 9)}`,
            type,
            productId,
            productKey: type === 'refine' ? productId : (MARS_FACTORY_PRODUCTS[productId]?.compKey || item.productKey),
            name: MARS_REFINED_ORES[productId]?.name || MARS_FACTORY_PRODUCTS[productId]?.name || item.name,
            durationMs: item.durationMs || 10000,
            remainingMs: item.remainingMs !== undefined ? item.remainingMs : (item.durationMs || 10000)
          };
        }).filter((item: any) => item.type === 'refine' ? !!MARS_REFINED_ORES[item.productId] : !!MARS_FACTORY_PRODUCTS[item.productId]),
        finished: data.marsFactory.finished || [],
        output: data.marsFactory.output || {},
        fuelCoal: Number(data.marsFactory.fuelCoal) || 0,
        machineTier: Math.max(1, Math.min(5, Number(data.marsFactory.machineTier) || 1)),
        smeltSlots: Math.max(1, Math.min(3, Number(data.marsFactory.smeltSlots) || 1)),
        craftSlots: Math.max(1, Math.min(3, Number(data.marsFactory.craftSlots) || 1)),
        lastTimestamp: data.marsFactory.lastTimestamp || Date.now()
      };
      const offlineFinished = this.processMarsFactory(Date.now());
      if (offlineFinished > 0) {
        this.scene.events.emit('notify', `🪐 Mars-Fabrik: ${offlineFinished} Aufträge während deiner Abwesenheit fertiggestellt!`);
      }
    }
  }

}


// Ausgelagerte Modal- & Subsystem-Module sauber an BaseSystem anbinden
applyMarketModalMixin(BaseSystem);
applyDepotModalMixin(BaseSystem);
applyLabAndBuildModalMixin(BaseSystem);
applyDronePowerModalMixin(BaseSystem);
applyMarsModalsMixin(BaseSystem);
applyRefineryModalMixin(BaseSystem);
applyHangarModalMixin(BaseSystem);
applySubsurfaceStationMixin(BaseSystem);
