/**
 * BaseSystem.js
 * Verwaltet die Oberflächen-Gebäude (Hangar, Erzbörse, Raffinerie, Tech-Labor),
 * den Steinsammler-NPC (Auftraggeber für Upgrade-Bauteile),
 * kaufbare Neubauten (Drohnen-Hangar, Quanten-Teleporter, Geothermie-Kraftwerk)
 * und das erweiterte Tech-Upgrade-System.
 */

import Phaser from 'phaser';
import { TILE_SIZE, ORE_DATA } from './GridSystem.js';
import { soundFx } from './SoundEffects.js';
import { icon, refreshIcons, COMPONENT_ICONS, oreIcon, ORE_COLORS, REFINED_ORE_DATA, getRefinedOreName, refinedItemIcon, itemDisplayIcon, drillerVehicleIcon } from '../ui/IconHelper.js';
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS, VEHICLE_PAINTS } from './Player.js';
import { showOreInfoModal, showGoodsInfoModal } from '../ui/OreInfoModal.js';
import { renderBaseTerminalBar, bindBaseTerminalBar, wrapWithSideRail } from '../ui/MenuShell.js';

// Dauer für das Einschmelzen einzelner Erze in Sekunden
// Ohne Maschinen-Upgrade dauert die Basis-Verarbeitung ca. 10 Sekunden; tiefere Steine brauchen deutlich länger.
import { notifyModalClosed, closeActiveModal, isModalActive } from "../ui/ModalManager.js";
export { notifyModalClosed, closeActiveModal, isModalActive };
import { REFINERY_DURATIONS_SEC, getFactorySpeedMultiplier, getRefinerySmeltDurationMs, getFactoryProductDurationMs, REFINED_ORE_VALUES, getRefinedOreNetValue, DRILL_TIERS, DRILL_DPS, DRILL_DATA, DEPOT_TIERS, HANGAR_TIERS, PURCHASABLE_BUILDING_TIERS, REPEATER_TIERS, getRepeaterRange, EXPEDITION_ITEMS, getExpeditionItemPrice, isExpeditionItemResearched, getStationMaxDepth, getAvailableStationCount, getUsableStationKey, COMPONENT_DATA, GEOLOGIST_QUESTS, MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES, FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS, getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS } from "../config/baseConfig.js";
export { REFINERY_DURATIONS_SEC, getFactorySpeedMultiplier, getRefinerySmeltDurationMs, getFactoryProductDurationMs, REFINED_ORE_VALUES, getRefinedOreNetValue, DRILL_TIERS, DRILL_DPS, DRILL_DATA, DEPOT_TIERS, HANGAR_TIERS, PURCHASABLE_BUILDING_TIERS, REPEATER_TIERS, getRepeaterRange, EXPEDITION_ITEMS, getExpeditionItemPrice, isExpeditionItemResearched, getStationMaxDepth, getAvailableStationCount, getUsableStationKey, COMPONENT_DATA, GEOLOGIST_QUESTS, MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES, FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS, getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS };

import { applyMarketModalMixin } from "../ui/modals/MarketModal.js";
import { applyDepotModalMixin } from "../ui/modals/DepotModal.js";
import { applyLabAndBuildModalMixin } from "../ui/modals/LabAndBuildModal.js";
import { applyDronePowerModalMixin } from "../ui/modals/DronePowerModal.js";
import { applyMarsModalsMixin } from "../ui/modals/MarsModals.js";
import { applyRefineryModalMixin } from "../ui/modals/RefineryModal.js";

export class BaseSystem {
  constructor(scene, player, missionSystem) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;

    // Börsen-Boom Event System
    this.activeBoom = null;
    this.boomTimer = 0;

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
    this.marsBuildings = [];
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
    this.marsFactoryUiInterval = null;

    this.modalEl = document.getElementById('building-modal');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalBodyEl = document.getElementById('modal-body');

    // Raffinerie-Zustand (Berechnung über Geräte-Uhrzeit, auch offline)
    this.refinery = {
      queue: [], // [{ id, ore, name, durationMs, remainingMs, value }]
      finished: [], // [{ id, ore, name, value, finishedAt }]
      lastTimestamp: Date.now(),
      fuelCoal: 0,   // Manuell geladene Kohle in der Brennkammer
      machineTier: 1, // Ausbaustufe der Industrie-Maschine (1-5)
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
      this.scene.events.on('postupdate', () => this.updateWorldLabels());
    }
  }

  createWorldLabel(worldX, worldY, text, color = '#ffffff', onClick = null) {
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

    this.worldLabelsContainer.appendChild(el);

    const labelObj = {
      worldX,
      worldY,
      el,
      visible: true,
      setVisible: (val) => {
        labelObj.visible = !!val;
        if (!val) {
          el.style.display = 'none';
        }
        return labelObj;
      },
      setText: (newText) => {
        el.textContent = newText;
        return labelObj;
      },
      setColor: (newColor) => {
        el.style.color = newColor;
        return labelObj;
      },
      setY: (newY) => {
        labelObj.worldY = newY;
        return labelObj;
      },
      setX: (newX) => {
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

  updateWorldLabels() {
    if (!this.worldLabelsList || this.worldLabelsList.length === 0) return;
    const cam = this.scene?.cameras?.main;
    if (!cam || !cam.worldView) return;
    const wv = cam.worldView;
    const zoom = cam.zoom;
    const cw = cam.width;
    const ch = cam.height;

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
        lbl.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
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

      const onTrigger = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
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

      sprite.on('pointerup', (pointer) => {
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

        const onTriggerOfficeBubble = (pointer) => {
          if (isModalActive()) return;
          const canvas = this.scene.game?.canvas;
          if (pointer && pointer.event) {
            const target = pointer.event.target;
            if (target && canvas && target !== canvas) return;
            if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
              return;
            }
          }
          if (this.scene.hud && this.scene.hud.missionsModal) {
            this.scene.hud.missionsModal.open('geologist');
          }
        };

        this.officeBubble.on('pointerup', (pointer) => {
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

      const onTriggerPb = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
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

      sprite.on('pointerup', (pointer) => {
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

    const visibleQuests = GEOLOGIST_QUESTS.filter(q =>
      (q.minLevel || 1) <= (p.level || 1) &&
      Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore))
    );

    if (visibleQuests.length === 0) return false;

    // 1. Gibt es einen neuen Auftrag, der im Büro noch nicht angesehen wurde?
    const hasUnseen = visibleQuests.some(q => !p.seenGeologistQuests.has(q.id));
    if (hasUnseen) return true;

    // 2. Kann ein Auftrag aktuell abgegeben werden (Erze im Frachtraum oder Depot vorhanden)?
    const cargoCounts = {};
    if (Array.isArray(p.cargo)) {
      p.cargo.forEach(ore => {
        cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
      });
    }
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

    if (this.modalEl) {
      // Verhindert das Durchklicken auf Canvas und Objekte hinter dem Modal
      const blockEvents = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'touchstart', 'touchend'];
      blockEvents.forEach((evt) => {
        this.modalEl.addEventListener(evt, (e) => {
          e.stopPropagation();
        });
      });

      this.modalEl.addEventListener('click', (e) => {
        if (e.target === this.modalEl) {
          closeActiveModal(this.scene);
        }
        e.stopPropagation();
      });
    }

    // Wenn der Spieler zwischen Tabs/Apps wechselt: Sofort Gerätezeit verrechnen
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.refinery) {
        const finishedCount = this.processRefinery(Date.now());
        if (finishedCount > 0) {
          this.scene.events.emit('notify', `🔥 Raffinerie: ${finishedCount} Barren während deiner Abwesenheit veredelt!`);
          if (this.isRefineryModalOpen) {
            this.renderRefineryModalBody();
          }
        }
      }
    });

    this.scene.events.on('player_level_up', () => {
      this.updateBuildingVisuals();
    });
    this.scene.events.on('player_updated', () => {
      this.updateBuildingVisuals();
    });
  }

  update(delta) {
    const dt = delta / 1000;
    this.updateWorldLabels();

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
          pb.accumulatedCash = (pb.accumulatedCash || 0) + income;
        }
        this.updatePowerPlantVisuals(pb, dt);
      }
    });

    // 3. Raffinerie: Zeitgesteuerte Veredelung anhand der echten Geräte-Uhrzeit (Erde)
    const finishedCount = this.processRefinery(Date.now());
    if (finishedCount > 0) {
      if (this.isRefineryModalOpen) {
        this.renderRefineryModalBody();
      }
    }

    // 3b. Mars-Fabrik: Zeitgesteuerte Veredelung & Synthese (Mars)
    const marsFinished = this.processMarsFactory(Date.now());
    if (marsFinished > 0) {
      if (this.isMarsFactoryModalOpen) {
        this.renderMarsFactoryModalBody();
      }
    }

    // 4. Börsen-Boom Event Timer (alle 5 Minuten 180s Boom auf zufälliges Erz)
    if (!this.activeBoom) {
      this.boomTimer = (this.boomTimer || 0) + delta;
      if (this.boomTimer >= 300000) { // 5 Minuten
        this.boomTimer = 0;
        // Spoiler-Schutz: Nur Erze auswählen, die der Spieler bereits entdeckt hat
        let candidates = Object.keys(ORE_DATA).filter(oreKey => {
          return this.player?.isOreDiscovered ? this.player.isOreDiscovered(oreKey) : false;
        });
        if (candidates.length === 0) {
          candidates = ['coal'];
        }
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        this.activeBoom = {
          oreKey: picked,
          remainingMs: 180000 // 3 Minuten
        };
        soundFx.playPurchase();
        const oreName = ORE_DATA[picked]?.name || picked;
        this.scene.hud?.showToast(`📈 BÖRSEN-BOOM! Hohe Industrienachfrage nach ${oreName}: 2x Verkaufspreis an der Börse!`, 'success');
      }
    } else {
      this.activeBoom.remainingMs -= delta;
      if (this.activeBoom.remainingMs <= 0) {
        const endName = ORE_DATA[this.activeBoom.oreKey]?.name || this.activeBoom.oreKey;
        this.activeBoom = null;
        this.scene.hud?.showToast(`📉 Börsen-Boom für ${endName} ist beendet. Preise normalisieren sich.`, 'info');
      }
    }

    // 5. Unterirdische Basislager & Stationen (Förderschächte & Geothermie-Zapfsäulen)
    this.updateSubsurfaceStations(delta);
  }

  initSubsurfaceStations() {
    if (!this.subsurfaceStations) this.subsurfaceStations = [];
    this.subsurfaceStations.forEach(st => {
      if (st.isBuilt && !st.sprite) {
        this.spawnStationInWorld(st);
      }
    });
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

      this.surfaceVisuals.lanterns.push(lantern);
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
    const fTier = this.refinery?.machineTier || 1;
    const totalFactorySlots = Math.max(1, Math.min(3, Number(this.refinery?.smeltSlots) || 1)) +
      Math.max(1, Math.min(3, Number(this.refinery?.craftSlots) || 1));
    // Jeder zusätzliche Produktions-Slot schaltet eine eigene Architektur-Stufe frei (2..6 Slots -> Stufen 1,2,3,5,6)
    const slotVisualTier = totalFactorySlots <= 2 ? 1 : totalFactorySlots === 3 ? 2 : totalFactorySlots === 4 ? 3 : totalFactorySlots === 5 ? 5 : 6;
    const effectiveFactoryTier = Math.max(Math.min(4, fTier), slotVisualTier);
    const resTier = this.player?.researchedDrillTier || (this.player?.drillTier || 1);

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

  getPneumaticCost(depthMeters) {
    const d = Math.max(0, depthMeters || 0);
    if (d <= 180) return 350;
    if (d <= 950) return 1800;
    return 7500;
  }

  getGeothermalCost(depthMeters) {
    const d = Math.max(0, depthMeters || 0);
    if (d <= 180) return 500;
    if (d <= 950) return 2600;
    return 11000;
  }

  getAvailableStationCount(player, type, depthMeters) {
    return getAvailableStationCount(player || this.player, type, depthMeters);
  }

  getUsableStationKey(player, type, depthMeters) {
    return getUsableStationKey(player || this.player, type, depthMeters);
  }

  buyGadget(key, price) {
    if (!this.player) return false;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === key);
    if (itemData && !isExpeditionItemResearched(this.player, itemData)) {
      soundFx.playError();
      this.scene.events.emit('notify', `🔒 ${itemData.name} muss zuerst im LABOR erforscht werden!`);
      return false;
    }
    const needsCargoSpace = (key === 'fuel_canister' || key === 'repair_kit');
    if (needsCargoSpace && this.player.isCargoFull) {
      soundFx.playError();
      this.scene.events.emit('notify', 'Bohrer-Inventar voll! Treibstoffkanister & Reparatur-Sets brauchen je 1 Platz.');
      return false;
    }
    const effectivePrice = itemData ? getExpeditionItemPrice(this.player, itemData) : price;
    if (this.player.cash < effectivePrice) {
      soundFx.playError();
      this.scene.events.emit('notify', '⚠️ Nicht genug Geld!');
      return false;
    }
    this.player.cash -= effectivePrice;
    this.player.gadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    this.player.gadgets[key] = (this.player.gadgets[key] || 0) + 1;
    if (key === 'dynamite') {
      this.player.hasPurchasedDynamite = true;
    }
    soundFx.playPurchase();
    this.scene.events.emit('player_updated');
    if (this.scene.hud) this.scene.hud.update();
    const itemName = itemData ? itemData.name : key;
    this.scene.events.emit('notify', `Gekauft: 1x ${itemName} für €${effectivePrice.toLocaleString()}`);
    return true;
  }

  getNearbyStation(gx, gy, maxDist = 2.4) {
    if (!this.subsurfaceStations) return null;
    let closest = null;
    let minDist = maxDist;
    for (const st of this.subsurfaceStations) {
      const dist = Math.hypot(st.gx - gx, st.gy - gy);
      if (dist <= minDist) {
        minDist = dist;
        closest = st;
      }
    }
    return closest;
  }

  ensureRepeaterTexture() {
    if (!this.scene?.textures || this.scene.textures.exists('station_vein_repeater')) return;
    const canvasTex = this.scene.textures.createCanvas('station_vein_repeater', 32, 32);
    const ctx = canvasTex.context;
    ctx.clearRect(0, 0, 32, 32);

    // 1. Quadratische Wand-Montageplatte (unten rechts mit 4 Schrauben)
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(15, 22, 9, 7);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(16, 23, 7, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, 23, 1, 1);
    ctx.fillRect(22, 23, 1, 1);
    ctx.fillRect(16, 27, 1, 1);
    ctx.fillRect(22, 27, 1, 1);

    // 2. Verzinkter L-Haltearm (Rohrhalterung wie im Referenzfoto)
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(19.5, 25);
    ctx.lineTo(25, 19);
    ctx.lineTo(20.5, 10);
    ctx.stroke();

    // Metallischer Glanz auf dem Haltearm
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(19.5, 24.5);
    ctx.lineTo(24.5, 19);
    ctx.lineTo(20.5, 10.5);
    ctx.stroke();

    // Klemmschelle & Gewindebolzen hinter dem Panel
    ctx.fillStyle = '#475569';
    ctx.fillRect(17, 9, 6, 4);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(22, 9, 2, 1);
    ctx.fillRect(22, 12, 2, 1);

    // 3. Flaches weiß/hellgraues Richtfunk-Panel (leicht geneigt)
    ctx.save();
    ctx.translate(12, 12);
    ctx.rotate(-0.18);

    // Seitenkante / 3D-Tiefe des Panels (dunkelgrau)
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-5, -9, 12, 17);

    // Vorderseite des Radom-Gehäuses (hellgrau/weiß)
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-6, -9, 9, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-5, -8, 6, 14);

    // Feine Kanten-Schattierung & dezenter VEIN-Streifen + grüne Status-LED
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(3, -8, 3, 15);
    ctx.fillStyle = '#FA9549';
    ctx.fillRect(-5, 5, 7, 1.5);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(-4, -6, 2, 2);
    ctx.restore();

    // 4. Schwarzes Koaxialkabel vom Panel nach unten am Arm entlang
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(15, 19);
    ctx.quadraticCurveTo(18, 22, 23, 27);
    ctx.lineTo(25, 31);
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(13, 19.5);
    ctx.quadraticCurveTo(17, 23, 22, 28);
    ctx.lineTo(24, 31);
    ctx.stroke();

    canvasTex.refresh();
  }

  getRepeaterRange() {
    return getRepeaterRange(this.player);
  }

  /**
   * Berechnet die realistische VEIN-Link Funkverbindung zwischen Oberfläche, Repeater-Kette und Tablet.
   * Oberfläche: 65 m · Repeater: dynamisch nach Labor-Forschungsstufe (65 / 110 / 175 / 260 m).
   */
  getVeinLinkSignal() {
    const p = this.player;
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const baseLabel = isMars ? 'ARES-BASIS' : 'VEIN-BASIS';
    const surfaceRange = 65;
    const repeaterRange = this.getRepeaterRange();

    if (!p || (p.gy ?? 0) <= 0) {
      return { bars: 4, connected: true, minDist: 0, sourceLabel: baseLabel, statusText: 'STARK', range: repeaterRange };
    }

    const repeaters = (this.subsurfaceStations || []).filter(s => s.type === 'repeater' && s.isBuilt !== false);

    // Realistische Mesh-Ketten-Ausbreitung (BFS ab Oberfläche <= 65 m, zwischen Repeatern <= repeaterRange)
    const connectedSet = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const r of repeaters) {
        if (connectedSet.has(r.id)) continue;
        if ((r.gy || 0) <= surfaceRange) {
          connectedSet.add(r.id);
          changed = true;
          continue;
        }
        for (const other of repeaters) {
          if (!connectedSet.has(other.id)) continue;
          if (Math.hypot((r.gx || 0) - (other.gx || 0), (r.gy || 0) - (other.gy || 0)) <= repeaterRange) {
            connectedSet.add(r.id);
            changed = true;
            break;
          }
        }
      }
    }

    // Beste Signalqualität (kleinstes Distanz/Reichweite-Verhältnis) zu Oberfläche oder verbundenem Repeater
    let minDist = Math.max(0, p.gy || 0);
    let bestRatio = minDist / surfaceRange;
    let sourceLabel = baseLabel;
    let activeRange = surfaceRange;
    let idx = 0;
    for (const r of repeaters) {
      idx++;
      if (!connectedSet.has(r.id)) continue;
      const d = Math.hypot((p.gx || 0) - (r.gx || 0), (p.gy || 0) - (r.gy || 0));
      const ratio = d / repeaterRange;
      if (ratio < bestRatio) {
        bestRatio = ratio;
        minDist = d;
        sourceLabel = `REPEATER #${idx}`;
        activeRange = repeaterRange;
      }
    }

    let bars = 0;
    let statusText = 'KEIN EMPFANG';
    if (bestRatio <= 0.38) { bars = 4; statusText = 'STARK'; }
    else if (bestRatio <= 0.65) { bars = 3; statusText = 'GUT'; }
    else if (bestRatio <= 0.85) { bars = 2; statusText = 'SCHWACH'; }
    else if (bestRatio <= 1.0) { bars = 1; statusText = 'GRENZBEREICH'; }

    return {
      bars,
      connected: bars > 0,
      minDist: Math.round(minDist),
      sourceLabel: bars > 0 ? sourceLabel : 'OFFLINE',
      statusText,
      range: activeRange,
      repeaterRange,
      repeaterCount: repeaters.length,
      connectedRepeaterCount: connectedSet.size
    };
  }

  buildRepeaterAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', 'VEIN-Link Repeater können erst unter Tage (ab 5 m Tiefe) montiert werden.');
      soundFx.playError?.();
      return;
    }

    const have = this.player.gadgets?.vein_repeater || 0;
    if (have <= 0) {
      this.scene.events.emit('notify', 'Kein VEIN-Link Repeater im Vorrat! Im Hangar (Ausrüstung) kaufen.');
      soundFx.playError?.();
      return;
    }

    const currentSig = this.getVeinLinkSignal();
    if (!currentSig.connected) {
      this.scene.events.emit('notify', 'Kein Empfang! Repeater können nur dort montiert werden, wo noch Funksignal besteht.');
      soundFx.playError?.();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', 'Diese Position ist bereits belegt – wähle eine freie Schachtkachel.');
      soundFx.playError?.();
      return;
    }

    this.player.gadgets.vein_repeater = Math.max(0, have - 1);
    const newStation = {
      id: 'rep_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'repeater',
      name: 'VEIN-Link Repeater',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: 'vein_repeater',
      costCash: 220,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    soundFx.playUpgrade?.();

    const sig = this.getVeinLinkSignal();
    const repRange = this.getRepeaterRange();
    const linkName = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars') ? 'ARES-Link' : 'VEIN-Link';
    if (sig.connected) {
      this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, `${linkName} aktiv (+${repRange}m)!`, '#10b981');
      this.scene.events.emit('notify', `${linkName} Repeater bei ${depthMeters} m montiert – Funknetz verbunden (+${repRange} m Radius)!`);
    } else {
      this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, 'Kein Uplink!', '#ef4444');
      this.scene.events.emit('notify', `Repeater bei ${depthMeters} m montiert, aber außerhalb der Reichweite eines verbundenen Knotens!`);
    }
    this.scene.events.emit('player_updated');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  spawnStationInWorld(st) {
    let px = st.gx * TILE_SIZE + TILE_SIZE / 2;
    const py = st.gy * TILE_SIZE + TILE_SIZE / 2;

    const isTube = (st.type === 'pneumatic' || st.type === 'tube');
    const isRepeater = (st.type === 'repeater');
    // Falls am selben Feld mehrere Stationen stehen (z.B. aus Altspeicherstand), horizontal staffeln
    const overlapping = (this.subsurfaceStations || []).filter(s => Math.round(s.gx) === Math.round(st.gx) && Math.round(s.gy) === Math.round(st.gy));
    if (overlapping.length > 1) {
      const idx = overlapping.indexOf(st);
      if (idx === 0) px -= 10;
      else if (idx === 1) px += 10;
    }

    if (isRepeater) {
      this.ensureRepeaterTexture();
    }
    const spriteKey = isRepeater ? 'station_vein_repeater' : (isTube ? 'station_pneumatic_tube' : 'station_fuel');
    const sprite = this.scene.add.image(px, py, spriteKey)
      .setDepth(6)
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });

    const linkLabel = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars') ? 'ARES-Link' : 'VEIN-Link';
    const labelText = isRepeater ? linkLabel : (isTube ? 'Förder-Schacht' : 'Tankanlage');
    const textColor = isRepeater ? '#10b981' : (isTube ? '#FA9549' : '#fb923c');

    const onTrigger = (pointer) => {
      if (isModalActive()) return;
      const canvas = this.scene.game?.canvas;
      if (pointer && pointer.event) {
        const target = pointer.event.target;
        if (target && canvas && target !== canvas) {
          return;
        }
        if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
          return;
        }
      }
      this.handleStationInteraction(st);
    };

    const text = this.createWorldLabel(px, py - 26, labelText, textColor, () => onTrigger());
    sprite.on('pointerup', (pointer) => {
      if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
      onTrigger(pointer);
    });

    st.sprite = sprite;
    st.textLabel = text;
    return st;
  }

  buildPneumaticStationAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Förderstationen können nur unter Tage errichtet werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', '⚠️ Diese Position ist bereits durch eine Station belegt! Wähle eine freie Kachel.');
      soundFx.playError();
      return;
    }

    const nearby = this.getNearbyStation(this.player.gx, this.player.gy, 2.5);
    if (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) {
      this.openSubsurfaceStationModal(nearby);
      return;
    }

    const usableKey = this.getUsableStationKey(this.player, 'tube', depthMeters);
    if (!usableKey) {
      const anyTubes = (this.player.gadgets?.tube_s1 || 0) + (this.player.gadgets?.tube_s2 || 0) + (this.player.gadgets?.tube_s3 || 0);
      if (anyTubes > 0) {
        this.scene.events.emit('notify', `⚠️ Vorhandene Förderstation reicht nicht bis ${depthMeters}m! Passendes Modul im Depot kaufen.`);
      } else {
        this.scene.events.emit('notify', '⚠️ Keine passende Erzförderstation im Inventar! Im Depot kaufen.');
      }
      soundFx.playError();
      return;
    }

    // Item aus dem Inventar verbrauchen
    this.player.gadgets[usableKey] = Math.max(0, (this.player.gadgets[usableKey] || 0) - 1);

    const count = (this.subsurfaceStations || []).filter(s => s.type === 'pneumatic' || s.type === 'tube').length + 1;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 350;
    const newStation = {
      id: 'tube_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'pneumatic',
      name: 'Förder-Schacht',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);
    if (this.currentPlanet === 'mars') {
      this.marsDepotCapacityBonus = (this.marsDepotCapacityBonus || 0) + 20;
    } else {
      this.depot.capacity = (this.depot.capacity || 10) + 20;
    }

    soundFx.playUpgrade();
    this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, '🏗️ Förderstation zementiert!', '#FA9549');
    this.scene.events.emit('notify', '🏗️ Förderstation errichtet! (+20 Depot-Kapazität)');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  buildFuelStationAtPlayer() {
    if (!this.player) return;
    const depthMeters = Math.max(0, Math.floor(this.player.gy));
    if (depthMeters < 5) {
      this.scene.events.emit('notify', '⚠️ Tankanlagen können nur unter Tage gebaut werden!');
      soundFx.playError();
      return;
    }

    const targetGx = Math.round(this.player.gx);
    const targetGy = Math.round(this.player.gy);
    const exactOccupied = (this.subsurfaceStations || []).find(s => Math.round(s.gx) === targetGx && Math.round(s.gy) === targetGy);
    if (exactOccupied) {
      this.scene.events.emit('notify', '⚠️ Diese Position ist bereits durch eine Station belegt! Wähle eine freie Kachel.');
      soundFx.playError();
      return;
    }

    const nearby = this.getNearbyStation(this.player.gx, this.player.gy, 2.5);
    if (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) {
      this.openSubsurfaceStationModal(nearby);
      return;
    }

    const usableKey = this.getUsableStationKey(this.player, 'fuel', depthMeters);
    if (!usableKey) {
      const anyFuels = (this.player.gadgets?.fuel_s1 || 0) + (this.player.gadgets?.fuel_s2 || 0) + (this.player.gadgets?.fuel_s3 || 0);
      if (anyFuels > 0) {
        this.scene.events.emit('notify', `⚠️ Vorhandene Tankanlage reicht nicht bis ${depthMeters}m! Passendes Modul im Depot kaufen.`);
      } else {
        this.scene.events.emit('notify', '⚠️ Keine passende Tankanlage im Inventar! Im Depot kaufen.');
      }
      soundFx.playError();
      return;
    }

    // Item aus dem Inventar verbrauchen
    this.player.gadgets[usableKey] = Math.max(0, (this.player.gadgets[usableKey] || 0) - 1);

    const count = (this.subsurfaceStations || []).filter(s => s.type === 'fuel' || s.type === 'geothermal').length + 1;
    const itemData = EXPEDITION_ITEMS.find(i => i.key === usableKey);
    const cost = itemData ? itemData.price : 500;
    const newStation = {
      id: 'fuel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      type: 'fuel',
      name: 'Tankanlage',
      depth: depthMeters,
      gx: targetGx,
      gy: targetGy,
      usedItem: usableKey,
      costCash: cost,
      isBuilt: true
    };

    this.subsurfaceStations.push(newStation);
    this.spawnStationInWorld(newStation);

    soundFx.playUpgrade();
    this.showFloatingText(newStation.gx * TILE_SIZE + 16, newStation.gy * TILE_SIZE - 20, '⛽ Tankanlage einsatzbereit!', '#f59e0b');
    this.scene.events.emit('notify', '⛽ Tankanlage errichtet! Halte an der Station an oder nutze das Menü zum Auftanken.');
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
  }

  buildGeothermalStationAtPlayer() {
    return this.buildFuelStationAtPlayer();
  }

  depositOresAtStation(station) {
    const cargo = this.player.cargo || [];
    const ores = [];
    const kept = [];
    cargo.forEach(item => {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        kept.push(item);
      } else {
        ores.push(item);
      }
    });

    if (ores.length === 0) {
      this.scene.events.emit('notify', 'Laderaum enthält keine Roh-Erze zum Absaugen.');
      return;
    }

    const activeDepot = this.getActiveDepot();
    if (!activeDepot.ores) activeDepot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = Math.max(0, capacity - this.getDepotTotalCount());
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', '⚠️ Das aktive Depot ist voll! Baue die Lagerkapazität aus.');
      soundFx.playError();
      return;
    }
    const accepted = ores.slice(0, freeCapacity);
    accepted.forEach(ore => {
      activeDepot.ores[ore] = (activeDepot.ores[ore] || 0) + 1;
    });
    this.player.cargo = kept.concat(ores.slice(accepted.length));

    soundFx.playPneumaticDeposit();
    const stX = station?.sprite ? station.sprite.x : (this.player.gx * TILE_SIZE + 16);
    const stY = station?.sprite ? station.sprite.y : (this.player.gy * TILE_SIZE + 16);
    this.showFloatingText(stX, stY - 30, `▲ ${accepted.length}x Erze nach oben gesaugt!`, '#FA9549');
    this.scene.events.emit('notify', `${accepted.length}x Erze durch Förder-Schacht direkt ins ${this.currentPlanet === 'mars' ? 'Mars-Depot' : 'Depot'} befördert!`);
    if (this.scene.hud) this.scene.hud.update();
  }

  updateSubsurfaceStations(delta) {
    // Untertage-Betankung wird vollautomatisch in Player.js (checkDocking)
    // inklusive mechanischer Roboterarm-Animation, Schlauch-Physik & Audio gesteuert!
  }

  handleStationInteraction(targetStation) {
    if (!this.player) return;
    const playerGx = this.player.gx;
    const playerGy = this.player.gy;

    // 1. Unter Tage: Station prüfen
    if (playerGy > 0) {
      let station = targetStation || this.getNearbyStation(playerGx, playerGy, 2.5);
      if (station) {
        this.openSubsurfaceStationModal(station);
        return;
      }
      const fab = document.getElementById('hud-action-fab');
      if (fab) fab.classList.add('open');
      return;
    }

    // 2. Auf der Oberfläche: Nahegelegenes Gebäude (Mars oder Erde) ansteuern
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const activeBuildings = isMars ? (this.marsBuildings || []) : [...(this.buildings || []), ...(this.purchasableBuildings || [])];
    const nearbyBuilding = activeBuildings.find(b => Math.abs(b.gx - playerGx) <= 3.5);
    if (nearbyBuilding && typeof nearbyBuilding.action === 'function') {
      if (!nearbyBuilding.isBuilt && !isMars) {
        if (nearbyBuilding.levelReq && (this.player.level || 1) < nearbyBuilding.levelReq) {
          this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${nearbyBuilding.levelReq} freigegeben.`, 'warning');
          soundFx.playError?.();
          return;
        }
        this.openBuildModal(nearbyBuilding);
      } else {
        nearbyBuilding.action();
      }
      return;
    }

    const fab = document.getElementById('hud-action-fab');
    if (fab) fab.classList.add('open');
  }

  openSubsurfaceStationModal(station) {
    if (!station || !this.player) return;

    if (station.type === 'repeater') {
      const sig = this.getVeinLinkSignal();
      const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
      const repTitle = isMars ? 'ARES-Link Repeater' : 'VEIN-Link Repeater';
      const depth = station.depth || Math.round(station.gy || 0);
      const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
      const isNearby = dist <= 3.5;

      this.openModal(
        `<div style="display:flex;align-items:center;gap:8px;color:#22d3ee;">${icon('router', '', 18)}<span>${repTitle.toUpperCase()}</span></div>`,
        `
          <div style="background:#14171B;border:1px solid rgba(34,211,238,0.28);border-radius:10px;padding:14px 16px;display:flex;flex-direction:column;gap:12px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:10px;">
                <div style="width:38px;height:38px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  ${icon('router', '', 20)}
                </div>
                <div>
                  <div style="font-size:14px;font-weight:800;color:#f8fafc;">${repTitle}</div>
                  <div style="font-size:11.5px;color:#94a3b8;">Tiefe: ${depth} m · Radius: +${this.getRepeaterRange()} m</div>
                </div>
              </div>
              <span class="ind-mono" style="font-size:11px;font-weight:800;padding:4px 9px;border-radius:6px;background:${sig.connected ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.14)'};border:1px solid ${sig.connected ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'};color:${sig.connected ? '#34d399' : '#f87171'};">
                ${sig.connected ? `EMPFANG ${sig.bars}/4` : 'KEIN UPLINK'}
              </span>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:nowrap;">
              <button id="btn-repeater-pickup" class="btn-buy" style="flex:2;height:38px;font-size:12px;font-weight:800;justify-content:center;gap:6px;background:${isNearby ? '#FA9549' : '#2A2F37'};color:${isNearby ? '#0b0e12' : '#94a3b8'};" ${isNearby ? '' : 'disabled'}>
                ${icon('package', '', 15)}
                <span>${isNearby ? 'Abbauen & ins Fahrzeug-Inventar' : 'Näher heranfahren zum Abbauen'}</span>
              </button>
              <button id="btn-repeater-close" class="btn-action" style="flex:0.8;height:38px;font-size:12px;font-weight:700;justify-content:center;background:rgba(26,29,33,0.7);border:1px solid rgba(255,255,255,0.12);color:#cbd5e1;border-radius:8px;cursor:pointer;">
                Schließen
              </button>
            </div>
          </div>
        `,
        520
      );

      document.getElementById('btn-repeater-pickup')?.addEventListener('click', () => {
        if (!isNearby) return;
        this.pickupRepeaterStation(station);
      });
      document.getElementById('btn-repeater-close')?.addEventListener('click', () => {
        soundFx.playClick?.();
        this.closeModal();
      });
      return;
    }

    const isTube = (station.type === 'pneumatic' || station.type === 'tube');
    const isFuel = (station.type === 'fuel' || station.type === 'geothermal');

    // Partner-Station auf demselben oder direkt angrenzenden Feld suchen (z.B. wenn Tankstelle und Erzförderung überlagert sind)
    const partnerStation = (this.subsurfaceStations || []).find(s =>
      s.id !== station.id &&
      Math.hypot(s.gx - station.gx, s.gy - station.gy) <= 1.5 &&
      ((isTube && (s.type === 'fuel' || s.type === 'geothermal')) || (isFuel && (s.type === 'pneumatic' || s.type === 'tube')))
    );

    const tubeStation = isTube ? station : (partnerStation && (partnerStation.type === 'pneumatic' || partnerStation.type === 'tube') ? partnerStation : null);
    const fuelStation = isFuel ? station : (partnerStation && (partnerStation.type === 'fuel' || partnerStation.type === 'geothermal') ? partnerStation : null);
    const isCombined = !!(tubeStation && fuelStation);

    const titleIcon = isCombined ? icon('layers', '', 18) : (isTube ? icon('conveyor-belt', '', 18) : icon('fuel', '', 18));
    const titleColor = isCombined ? '#a855f7' : (isTube ? '#FA9549' : '#fb923c');
    const stationName = isCombined ? 'Versorgungs-Knotenpunkt' : (isTube ? 'Pneumatische Erzförderung' : 'Untertage-Tankanlage');

    const dist = Math.hypot(this.player.gx - station.gx, this.player.gy - station.gy);
    const isNearby = dist <= 3.5;

    // Fuel data
    const curFuel = Math.round(this.player.fuel);
    const maxFuel = Math.round(this.player.maxFuel);
    const fuelPct = Math.min(100, Math.round((curFuel / maxFuel) * 100));

    // Cargo data
    const cargo = this.player.cargo || [];
    const rawOres = cargo.filter(item => typeof item === 'string' && !item.startsWith('bar_'));
    const rawOreCount = rawOres.length;
    const maxCargo = this.player.maxCargo || 10;

    const renderFuelCard = (targetFuelSt) => {
      const isAlreadyFull = curFuel >= maxFuel;
      const fuelItem = EXPEDITION_ITEMS.find(i => i.key === targetFuelSt.usedItem);
      let fbFuelPrice = 500;
      if (targetFuelSt.depth > 950) fbFuelPrice = 11000;
      else if (targetFuelSt.depth > 180) fbFuelPrice = 2600;
      const fuelRefund = fuelItem ? fuelItem.price : (targetFuelSt.costCash || fbFuelPrice);

      return `
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(251, 146, 60, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11.5px; font-weight: 700; color: #fb923c; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('fuel', '', 14)} Treibstoff-Versorgung
            </span>
            <span style="font-size: 12.5px; font-weight: 800; color: #fb923c; font-variant-numeric: tabular-nums;">
              ${curFuel} / ${maxFuel} L (${fuelPct}%)
            </span>
          </div>
          <div style="width: 100%; height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div style="width: ${fuelPct}%; height: 100%; background: #fb923c; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          ${!isNearby ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 2px;">
              ${icon('alert-circle', '', 14)} Zu weit entfernt (${dist.toFixed(1)}m)
            </button>
          ` : isAlreadyFull ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 2px;">
              ${icon('check', '', 14)} Tank ist voll (100%)
            </button>
          ` : `
            <button id="btn-station-use-fuel" class="btn-buy" style="width: 100%; height: 36px; font-size: 12.5px; font-weight: 800; background: #FA9549; color: #ffffff; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(245, 158, 11, 0.35); cursor: pointer; margin-top: 2px;">
              ${icon('zap', '', 15)} Vollständig auftanken
            </button>
          `}
          <button id="btn-station-dismantle-fuel" class="btn-buy" style="width: 100%; height: 26px; font-size: 10.5px; font-weight: 700; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #fca5a5; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; margin-top: 2px;">
            ${icon('trash-2', '', 11)} Tankanlage abbauen (+${fuelRefund.toLocaleString('de-DE')} €)
          </button>
        </div>
      `;
    };

    const renderTubeCard = (targetTubeSt) => {
      const tubeItem = EXPEDITION_ITEMS.find(i => i.key === targetTubeSt.usedItem);
      let fbTubePrice = 350;
      if (targetTubeSt.depth > 950) fbTubePrice = 7500;
      else if (targetTubeSt.depth > 180) fbTubePrice = 1800;
      const tubeRefund = tubeItem ? tubeItem.price : (targetTubeSt.costCash || fbTubePrice);

      return `
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(250, 149, 73, 0.25); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11.5px; font-weight: 700; color: #FA9549; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 14)} Pneumatische Erzförderung
            </span>
            <span style="font-size: 12.5px; font-weight: 800; color: #FA9549; font-variant-numeric: tabular-nums;">
              ${rawOreCount} Roh-Erze (${cargo.length} / ${maxCargo})
            </span>
          </div>
          ${!isNearby ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('alert-circle', '', 14)} Zu weit entfernt (${dist.toFixed(1)}m)
            </button>
          ` : rawOreCount === 0 ? `
            <button class="btn-buy" disabled style="width: 100%; height: 36px; font-size: 12px; font-weight: 700; background: #2A2F37; color: #94a3b8; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('check', '', 14)} Laderaum enthält keine Erze
            </button>
          ` : `
            <button id="btn-station-use-tube" class="btn-buy" style="width: 100%; height: 36px; font-size: 12.5px; font-weight: 800; background: linear-gradient(135deg, #FA9549, #0369a1); color: #ffffff; border-radius: 8px; border: none; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-shadow: 0 2px 8px rgba(250, 149, 73, 0.35); cursor: pointer;">
              ${icon('upload-cloud', '', 15)} ${rawOreCount}x Erze nach oben befördern
            </button>
          `}
          <button id="btn-station-dismantle-tube" class="btn-buy" style="width: 100%; height: 26px; font-size: 10.5px; font-weight: 700; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.2); color: #fca5a5; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; margin-top: 2px;">
            ${icon('trash-2', '', 11)} Förderschacht abbauen (+${tubeRefund.toLocaleString('de-DE')} €)
          </button>
        </div>
      `;
    };

    let cardsHtml = '';
    if (isCombined) {
      cardsHtml = renderFuelCard(fuelStation) + renderTubeCard(tubeStation);
    } else if (isFuel) {
      cardsHtml = renderFuelCard(station);
    } else {
      cardsHtml = renderTubeCard(station);
    }

    const contentHtml = `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <!-- Status Bar -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 2px;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8;">
            Tiefe: <strong style="color: #f8fafc;">${Math.round(station.gy)}m</strong>
          </span>
          <span style="font-size: 11px; font-weight: 700; color: ${isNearby ? '#34d399' : '#f87171'}; display: inline-flex; align-items: center; gap: 4px;">
            ${isNearby ? '● In Reichweite' : `● Zu weit entfernt (${dist.toFixed(1)}m)`}
          </span>
        </div>

        <!-- Action Cards -->
        ${cardsHtml}
      </div>
    `;

    this.openModal(`
      <span style="color: ${titleColor}; display: inline-flex; align-items: center; gap: 8px; font-weight: 800; font-size: 15px;">
        ${titleIcon} ${stationName}
      </span>
    `, contentHtml, 420);

    // Event Listeners: Refuel
    const useFuelBtn = document.getElementById('btn-station-use-fuel');
    if (useFuelBtn) {
      useFuelBtn.onclick = () => {
        this.player.fuel = this.player.maxFuel;
        if (soundFx.playRefuel) soundFx.playRefuel();
        else soundFx.playUpgrade();
        const posX = this.player.gx * TILE_SIZE + 16;
        const posY = this.player.gy * TILE_SIZE + 16;
        this.showFloatingText(posX, posY - 20, '⛽ 100% Aufgetankt!', '#10b981');
        this.scene.events.emit('notify', '⛽ Bohrer an der Tankanlage vollständig aufgetankt!');
        if (this.scene.hud) this.scene.hud.update();
        this.openSubsurfaceStationModal(station);
      };
    }

    // Event Listeners: Ore tube
    const useTubeBtn = document.getElementById('btn-station-use-tube');
    if (useTubeBtn && tubeStation) {
      useTubeBtn.onclick = () => {
        this.depositOresAtStation(tubeStation);
        this.openSubsurfaceStationModal(station);
      };
    }

    // Dismantle Fuel Station
    const dismantleFuelBtn = document.getElementById('btn-station-dismantle-fuel');
    if (dismantleFuelBtn && fuelStation) {
      let isConfirming = false;
      const fuelItem = EXPEDITION_ITEMS.find(i => i.key === fuelStation.usedItem);
      let fbFuelPrice = 500;
      if (fuelStation.depth > 950) fbFuelPrice = 11000;
      else if (fuelStation.depth > 180) fbFuelPrice = 2600;
      const fuelRefund = fuelItem ? fuelItem.price : (fuelStation.costCash || fbFuelPrice);

      dismantleFuelBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleFuelBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleFuelBtn.style.borderColor = '#ef4444';
          dismantleFuelBtn.style.color = '#ffffff';
          dismantleFuelBtn.innerHTML = `⚠️ Wirklich für ${fuelRefund.toLocaleString('de-DE')} € abbauen? (Erneut tippen)`;
          refreshIcons(dismantleFuelBtn);
        } else {
          this.dismantleSubsurfaceStation(fuelStation, fuelRefund);
          if (tubeStation && tubeStation.id !== fuelStation.id) {
            this.openSubsurfaceStationModal(tubeStation);
          }
        }
      };
    }

    // Dismantle Tube Station
    const dismantleTubeBtn = document.getElementById('btn-station-dismantle-tube');
    if (dismantleTubeBtn && tubeStation) {
      let isConfirming = false;
      const tubeItem = EXPEDITION_ITEMS.find(i => i.key === tubeStation.usedItem);
      let fbTubePrice = 350;
      if (tubeStation.depth > 950) fbTubePrice = 7500;
      else if (tubeStation.depth > 180) fbTubePrice = 1800;
      const tubeRefund = tubeItem ? tubeItem.price : (tubeStation.costCash || fbTubePrice);

      dismantleTubeBtn.onclick = () => {
        if (!isConfirming) {
          isConfirming = true;
          dismantleTubeBtn.style.background = 'linear-gradient(135deg, #dc2626, #b91c1c)';
          dismantleTubeBtn.style.borderColor = '#ef4444';
          dismantleTubeBtn.style.color = '#ffffff';
          dismantleTubeBtn.innerHTML = `⚠️ Wirklich für ${tubeRefund.toLocaleString('de-DE')} € abbauen? (Erneut tippen)`;
          refreshIcons(dismantleTubeBtn);
        } else {
          this.dismantleSubsurfaceStation(tubeStation, tubeRefund);
          if (fuelStation && fuelStation.id !== tubeStation.id) {
            this.openSubsurfaceStationModal(fuelStation);
          }
        }
      };
    }
  }

  pickupRepeaterStation(station) {
    if (!station) return;
    if (station.sprite) {
      station.sprite.destroy();
      station.sprite = null;
    }
    if (station.textLabel && typeof station.textLabel.destroy === 'function') {
      station.textLabel.destroy();
      station.textLabel = null;
    }

    this.subsurfaceStations = (this.subsurfaceStations || []).filter(s => s !== station && s.id !== station.id);

    if (this.player) {
      this.player.gadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0, vein_repeater: 0 };
      this.player.gadgets.vein_repeater = (this.player.gadgets.vein_repeater || 0) + 1;
    }

    soundFx.playPurchase?.();
    const posX = station.gx * TILE_SIZE + 16;
    const posY = station.gy * TILE_SIZE + 16;
    this.showFloatingText(posX, posY - 20, '+1 Repeater eingepackt', '#22d3ee');
    this.scene.events.emit('notify', 'Repeater abgebaut und zurück ins Fahrzeug-Inventar gelegt.');
    this.scene.events.emit('player_updated');

    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();
    this.closeModal();
  }

  dismantleSubsurfaceStation(station, refundPrice) {
    if (!station) return;

    // 1. Sprite & World Label entfernen
    if (station.sprite) {
      station.sprite.destroy();
      station.sprite = null;
    }
    if (station.textLabel && typeof station.textLabel.destroy === 'function') {
      station.textLabel.destroy();
      station.textLabel = null;
    }

    // 2. Falls Förderschacht: Depot-Kapazität um 20 reduzieren
    const isTube = (station.type === 'pneumatic' || station.type === 'tube');
    if (isTube && this.depot) {
      this.depot.capacity = Math.max(10, (this.depot.capacity || 10) - 20);
    }

    // 3. Aus Liste subsurfaceStations entfernen
    this.subsurfaceStations = (this.subsurfaceStations || []).filter(s => s !== station && s.id !== station.id);

    // 4. Kaufpreis erstatten
    if (this.player) {
      this.player.cash = (this.player.cash || 0) + refundPrice;
    }

    // 5. Sound & Text
    soundFx.playUpgrade();
    const posX = station.gx * TILE_SIZE + 16;
    const posY = station.gy * TILE_SIZE + 16;
    this.showFloatingText(posX, posY - 20, `+${refundPrice.toLocaleString('de-DE')} € (Abgebaut)`, '#4ade80');
    this.scene.events.emit('notify', `🏗️ ${station.name || 'Station'} abgebaut und für ${refundPrice.toLocaleString('de-DE')} € verkauft.`);

    // 6. Visuals & HUD
    this.updateSurfaceVisuals();
    if (this.scene.hud) this.scene.hud.update();

    // 7. Modal schließen
    this.closeModal();
  }

  showFloatingText(worldX, worldY, message, color = '#FA9549') {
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

    const anim = (now) => {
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

  getSubsurfaceSaveData() {
    return (this.subsurfaceStations || []).map(st => ({
      id: st.id,
      type: st.type,
      name: st.name,
      depth: st.depth,
      isBuilt: !!st.isBuilt,
      gx: st.gx,
      gy: st.gy,
      costCash: st.costCash,
      usedItem: st.usedItem
    }));
  }

  loadSubsurfaceSaveData(data) {
    if (!Array.isArray(data)) return;
    if (this.subsurfaceStations) {
      this.subsurfaceStations.forEach(st => {
        if (st.sprite) st.sprite.destroy();
        if (st.textLabel) st.textLabel.destroy();
      });
    }
    this.subsurfaceStations = [];
    data.forEach(saved => {
      const isRepeater = saved.type === 'repeater'
        || saved.usedItem === 'vein_repeater'
        || (saved.id && String(saved.id).startsWith('rep_'));
      const isFuel = !isRepeater && (
        saved.type === 'fuel'
        || saved.type === 'geothermal'
        || (saved.id && (String(saved.id).startsWith('geo') || String(saved.id).startsWith('fuel')))
      );
      const resolvedType = isRepeater ? 'repeater' : (isFuel ? 'fuel' : 'pneumatic');
      const resolvedName = isRepeater ? 'VEIN-Link Repeater' : (isFuel ? 'Tankanlage' : 'Förder-Schacht');
      const st = {
        id: saved.id,
        type: resolvedType,
        name: saved.name || resolvedName,
        depth: saved.depth || saved.gy || 0,
        gx: saved.gx,
        gy: saved.gy,
        costCash: saved.costCash || (isRepeater ? 220 : (isFuel ? 500 : 350)),
        usedItem: isRepeater ? 'vein_repeater' : saved.usedItem,
        isBuilt: !!saved.isBuilt
      };
      this.subsurfaceStations.push(st);
      if (st.isBuilt) {
        this.spawnStationInWorld(st);
      }
    });
    this.updateSurfaceVisuals();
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
      this.refinery.machineTier = 1;
      this.refinery.smeltSlots = 1;
      this.refinery.craftSlots = 1;
      this.refinery.queue = [];
      this.refinery.finished = [];
      this.refinery.activeProcesses = [];
      this.refinery.completedItems = [];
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
      this.marsFactory.lastTimestamp = Date.now();
    }
    this.marsHangarTier = 1;
    this.marsDepotBuilt = false;
    this.marsDepotTier = 1;
    this.marsDepotProducts = {};
    this.marsDepotCapacityBonus = 0;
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
          pb.autoTransfer = false;
          pb.coalTarget = 'depot';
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

  openModal(title, contentHtml, maxWidth = 760) {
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
    const detectBaseBuildingId = (titleHtml) => {
      const t = String(titleHtml || '').toUpperCase();
      if (t.includes('EXO-HANGAR')) return 'mars_hangar';
      if (t.includes('MARS-FABRIK')) return 'mars_factory';
      if (t.includes('MARS-DEPOT')) return 'mars_depot';
      if (t.includes('ARES-LABOR')) return 'mars_lab';
      if (t.includes('MARS-BÖRSE') || t.includes('MARS-MARKT')) return 'mars_market';
      if (t.includes('WELTRAUMHAFEN')) return 'spaceport';
      if (t.includes('RAKETEN-STARTBASIS')) return 'rocket_base';
      if (t.includes('DROHNEN')) return 'drone_hangar';
      if (t.includes('KRAFTWERK')) return 'powerplant';
      if (t.includes('FABRIK') || t.includes('RAFFINERIE') || t.includes('HOCHOFEN')) return 'refinery';
      if (t.includes('DEPOT') || t.includes('LAGER')) return 'depot';
      if (t.includes('LABOR')) return 'lab';
      if (t.includes('MARKT') || t.includes('BÖRSE')) return 'market';
      if (t.includes('HANGAR')) return 'hangar';
      return null;
    };
    const activeBaseId = detectBaseBuildingId(title);
    const baseTerminalBarHtml = activeBaseId ? renderBaseTerminalBar(this, activeBaseId) : '';

    this.modalTitleEl.innerHTML = title;
    this.modalBodyEl.innerHTML = activeBaseId
      ? wrapWithSideRail(baseTerminalBarHtml, contentHtml)
      : `
        <div style="display: flex; flex-direction: column; max-width: ${maxWidth}px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
          ${contentHtml}
        </div>
      `;
    if (activeBaseId) {
      bindBaseTerminalBar(this.modalBodyEl, this);
    }
    document.body.classList.add('modal-open');
    this.modalEl.style.display = 'flex';
    window._lastModalOpenTime = Date.now();
    this.modalEl.classList.add('modal-just-opened');
    clearTimeout(this._modalCooldownTimer);
    this._modalCooldownTimer = setTimeout(() => {
      this.modalEl?.classList.remove('modal-just-opened');
    }, 250);
    refreshIcons(this.modalEl);
    if (this.scene && this.scene.hud) {
      this.scene.hud.update();
    }
  }

  setFloatingAction(html, onAttach) {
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
    this.clearFloatingAction();
    closeActiveModal(this.scene);
  }

  renderHangarInsuranceStrip(isMars = false) {
    const p = this.player || {};
    const planetKey = isMars ? 'mars' : 'earth';
    const activeIns = p.activeInsurance && (p.activeInsurance.planet || 'earth') === planetKey ? p.activeInsurance : null;
    const freeFirst = !activeIns && !p.firstRescueUsed;
    const statusColor = activeIns ? '#10b981' : (freeFirst ? '#fbbf24' : '#f87171');
    const statusText = activeIns
      ? `Aktiv: ${activeIns.layerName} (bis ${activeIns.maxDepth >= 99999 ? 'Kern' : activeIns.maxDepth + ' m'})`
      : (freeFirst ? '1x Kostenlose Erstbergung verfügbar' : 'Kein Bergungsschutz aktiv');

    return `
      <div style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        background: #14171B;
        border: 1px solid #2A2F37;
        border-left: 3px solid ${statusColor};
        border-radius: 2px;
        padding: 7px 10px;
        margin-bottom: 10px;
      ">
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
          <span style="color: ${statusColor}; display: inline-flex; flex-shrink: 0;">${icon('shield-check', '', 15)}</span>
          <div style="display: flex; flex-direction: column; gap: 1px; min-width: 0;">
            <span style="font-size: 10px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.06em;">Bergungsversicherung</span>
            <span style="font-size: 11.5px; font-weight: 700; color: ${statusColor};">${statusText}</span>
          </div>
        </div>
        <button id="btn-hangar-open-insurance" class="btn-3d-secondary" style="padding: 5px 10px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0;">
          ${icon('shield', '', 12)} <span>${activeIns ? 'Police ändern' : 'Versicherung'}</span>
        </button>
      </div>
    `;
  }

  // Alias für Hangar / Werkstatt
  openHangarModal() {
    this.openDockModal();
  }

  // =========================================================
  // 1. ERZ-BÖRSE (FREIE MENGENWAHL MIT STEPPER & DIREKT-EINGABE)
  // =========================================================
  // =========================================================
  // 1. ERZ-BÖRSE (EINHEITLICHES INVENTAR OHNE STANDORT-TRENNUNG)
  // =========================================================
  getActiveDepot() {
    if (this.currentPlanet !== 'mars') return this.depot;
    if (!this.marsDepotProducts) this.marsDepotProducts = {};
    return {
      ores: this.marsDepotOres,
      products: this.marsDepotProducts,
      waterSamples: this.marsDepotWaterSamples || 0,
      tier: this.marsDepotTier || 1,
      capacity: MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1))?.capacity || 20,
      isMars: true
    };
  }

  getDepotTotalCount() {
    const depot = this.getActiveDepot();
    let count = Object.values(depot?.ores || {}).reduce((sum, c) => sum + (c || 0), 0);
    count += Object.values(depot?.products || {}).reduce((sum, c) => sum + (c || 0), 0);
    return count + (depot?.waterSamples || 0);
  }

  getDepotTotalValue() {
    let val = 0;
    if (this.depot && this.depot.ores) {
      for (const [k, c] of Object.entries(this.depot.ores)) {
        if (c > 0 && ORE_DATA[k]) val += ORE_DATA[k].value * c;
      }
    }
    if (this.depot && this.depot.products) {
      for (const [k, c] of Object.entries(this.depot.products)) {
        if (c > 0) {
          if (FACTORY_PRODUCTS[k]) {
            val += FACTORY_PRODUCTS[k].value * c;
          } else if (k.startsWith('bar_')) {
            const rawKey = k.replace('bar_', '');
            val += getRefinedOreNetValue(rawKey) * c;
          }
        }
      }
    }
    return val;
  }

  getDepotCapacity() {
    if (this.currentPlanet === 'mars') {
      const tier = Math.max(1, Math.min(MARS_DEPOT_TIERS.length, this.marsDepotTier || 1));
      return (MARS_DEPOT_TIERS.find(t => t.tier === tier)?.capacity || MARS_DEPOT_TIERS[0].capacity) + (this.marsDepotCapacityBonus || 0);
    }
    const tier = Math.max(1, Math.min(DEPOT_TIERS.length, this.depot?.tier || 1));
    const tierInfo = DEPOT_TIERS.find(t => t.tier === tier) || DEPOT_TIERS[0];
    return Math.max(tierInfo.capacity, this.depot?.capacity || tierInfo.capacity);
  }

  getDepotSaveData() {
    return {
      ores: { ...(this.depot?.ores || {}) },
      products: { ...(this.depot?.products || {}) },
      capacity: this.getDepotCapacity(),
      tier: this.depot?.tier || 1
    };
  }

  loadDepotSaveData(data) {
    if (!data) return;
    if (!this.depot) this.depot = {};
    this.depot.ores = { ...(data.ores || {}) };
    this.depot.products = { ...(data.products || {}) };
    this.depot.tier = Math.max(1, Math.min(DEPOT_TIERS.length, Number(data.tier) || 1));

    const tierInfo = DEPOT_TIERS.find(t => t.tier === this.depot.tier) || DEPOT_TIERS[0];
    if (!data.capacity || (this.depot.tier === 1 && data.capacity === 150)) {
      this.depot.capacity = tierInfo.capacity;
    } else {
      this.depot.capacity = Math.max(tierInfo.capacity, Number(data.capacity) || tierInfo.capacity);
    }
    this.depot.currentTab = 'storage';
  }

  updateHangarBuildingLabel() {
    const dockBuilding = this.buildings?.find(b => b.id === 'dock');
    if (dockBuilding && dockBuilding.textLabel) {
      dockBuilding.textLabel.setText('HANGAR');
    }
  }

  getHangarSaveData() {
    return {
      tier: this.hangarTier || 1,
      marsTier: this.marsHangarTier || 1
    };
  }

  loadHangarSaveData(data) {
    if (!data) return;
    this.hangarTier = Math.max(1, Math.min(HANGAR_TIERS.length, Number(data.tier) || 1));
    this.marsHangarTier = Math.max(1, Math.min(3, Number(data.marsTier) || 1));
    this.updateHangarBuildingLabel();
    this.updateBuildingVisuals();
  }

  getDrillerUpgradeTracks() {
    const isMars = (this.currentPlanet === 'mars');
    const earthMax = 10;

    return [
      {
        id: 'tank',
        iconName: 'fuel',
        title: 'TREIBSTOFF-TANK',
        curTier: this.player.tankTier || 1,
        resTier: isMars ? (this.player.researchedTankTier || this.player.tankTier || 1) : Math.min(earthMax, this.player.researchedTankTier || this.player.tankTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? TANK_TIERS.length : earthMax,
        tiers: isMars ? TANK_TIERS : TANK_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeTank) {
            this.player.upgradeTank(nextTier.tier);
          } else {
            this.player.tankTier = nextTier.tier;
            this.player.maxFuel = nextTier.maxFuel;
          }
        }
      },
      {
        id: 'hull',
        iconName: 'shield-cog',
        title: 'PANZERUNG',
        curTier: this.player.hullTier || 1,
        resTier: isMars ? (this.player.researchedHullTier || this.player.hullTier || 1) : Math.min(earthMax, this.player.researchedHullTier || this.player.hullTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? HULL_TIERS.length : earthMax,
        tiers: isMars ? HULL_TIERS : HULL_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeHull) {
            this.player.upgradeHull(nextTier.tier);
          } else {
            this.player.hullTier = nextTier.tier;
            this.player.maxHull = nextTier.maxHull;
            this.player.hull = this.player.maxHull;
          }
        }
      },
      {
        id: 'drill',
        iconName: 'pickaxe',
        title: 'BOHRKOPF',
        curTier: this.player.drillTier || 1,
        resTier: isMars ? (this.player.researchedDrillTier || this.player.drillTier || 1) : Math.min(earthMax, this.player.researchedDrillTier || this.player.drillTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? DRILL_DATA.length : earthMax,
        tiers: isMars ? DRILL_DATA : DRILL_DATA.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player?.upgradeDrill) {
            this.player.upgradeDrill(nextTier.tier);
          } else {
            this.player.drillTier = nextTier.tier;
            this.player.drillPower = DRILL_DPS[nextTier.tier - 1];
          }
        }
      },
      {
        id: 'engine',
        iconName: 'zap',
        title: 'ANTRIEB',
        curTier: this.player.engineTier || 1,
        resTier: isMars ? (this.player.researchedEngineTier || this.player.engineTier || 1) : Math.min(earthMax, this.player.researchedEngineTier || this.player.engineTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? ENGINE_TIERS.length : earthMax,
        tiers: isMars ? ENGINE_TIERS : ENGINE_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeEngine) {
            this.player.upgradeEngine(nextTier.tier);
          } else {
            this.player.engineTier = nextTier.tier;
          }
        }
      },
      {
        id: 'cargo',
        iconName: 'container',
        title: 'FRACHTRAUM',
        curTier: this.player.cargoTier || 1,
        resTier: isMars ? (this.player.researchedCargoTier || this.player.cargoTier || 1) : Math.min(earthMax, this.player.researchedCargoTier || this.player.cargoTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? CARGO_TIERS.length : earthMax,
        tiers: isMars ? CARGO_TIERS : CARGO_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeCargo) {
            this.player.upgradeCargo(nextTier.tier);
          } else {
            this.player.cargoTier = nextTier.tier;
            this.player.maxCargo = nextTier.maxCargo;
          }
        }
      },
      {
        id: 'sensor',
        iconName: 'radio',
        title: 'RADAR',
        curTier: this.player.sensorTier || 1,
        resTier: isMars ? (this.player.researchedSensorTier || this.player.sensorTier || 1) : Math.min(earthMax, this.player.researchedSensorTier || this.player.sensorTier || 1),
        minTier: isMars ? 11 : 1,
        maxTier: isMars ? SENSOR_TIERS.length : earthMax,
        tiers: isMars ? SENSOR_TIERS : SENSOR_TIERS.slice(0, earthMax),
        onMount: (nextTier) => {
          if (this.player.upgradeSensor) {
            this.player.upgradeSensor(nextTier.tier);
          } else {
            this.player.sensorTier = nextTier.tier;
          }
        }
      }
    ];
  }

  getAvailableCompCount(compKey) {
    if (!compKey) return 0;
    const inComps = (this.player?.components && this.player.components[compKey]) || 0;
    const inCargo = Array.isArray(this.player?.cargo) ? this.player.cargo.filter(k => k === compKey).length : 0;
    const inDepot = (this.depot?.products && this.depot.products[compKey]) || 0;
    return inComps + inCargo + inDepot;
  }

  consumeComponent(compKey, count) {
    if (!compKey || count <= 0) return;
    let needed = count;
    // 1. Aus player.components entnehmen
    if (this.player?.components && this.player.components[compKey]) {
      const take = Math.min(needed, this.player.components[compKey]);
      this.player.components[compKey] -= take;
      needed -= take;
    }
    // 2. Aus depot.products entnehmen
    if (needed > 0 && this.depot?.products && this.depot.products[compKey]) {
      const take = Math.min(needed, this.depot.products[compKey]);
      this.depot.products[compKey] -= take;
      needed -= take;
    }
    // 3. Aus player.cargo entnehmen
    if (needed > 0 && Array.isArray(this.player?.cargo)) {
      const remainingCargo = [];
      for (const item of this.player.cargo) {
        if (item === compKey && needed > 0) {
          needed--;
        } else {
          remainingCargo.push(item);
        }
      }
      this.player.cargo = remainingCargo;
    }
  }

  renderVehiclePaintCard() {
    const cust = this.player?.customization || { paint: 'default', unlockedPaints: ['default'], paintPricingVersion: 1 };
    const unlockedPaints = Array.isArray(cust.unlockedPaints) ? cust.unlockedPaints : ['default'];
    const activePaint = VEHICLE_PAINTS.find(p => p.id === cust.paint) || VEHICLE_PAINTS[0];
    const cash = this.player?.cash || 0;
    return `
      <div class="tech-category-card">
        <div class="cat-header-row">
          <div class="cat-title-wrap">${icon('sliders-horizontal', '', 15)} Lackierung · ${(this.player?.getVehicleName ? this.player.getVehicleName() : 'VEIN-01').replace(/</g, '&lt;')}</div>
          <div class="cat-status-pill">${activePaint.name}</div>
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          ${VEHICLE_PAINTS.map(pt => {
      const owned = pt.cost === 0 || unlockedPaints.includes(pt.id);
      const active = activePaint.id === pt.id;
      const canAfford = owned || cash >= pt.cost;
      return `
              <button type="button" class="btn-hangar-paint" data-paint="${pt.id}" style="display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border-radius: 5px; border: 1px solid ${active ? 'var(--color-primary)' : (owned ? 'rgba(255,255,255,0.16)' : (canAfford ? 'rgba(250, 149, 73, 0.38)' : 'rgba(255,255,255,0.08)'))}; background: ${active ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${active ? '#ffffff' : (canAfford ? '#e2e8f0' : '#64748b')}; opacity: ${canAfford ? '1' : '0.65'}; font-size: 11px; font-weight: 700; cursor: pointer;">
                <span style="width: 10px; height: 10px; border-radius: 50%; background: ${pt.hex}; border: 1px solid rgba(0,0,0,0.45); display: inline-block; flex-shrink: 0;"></span>
                <span>${pt.name}</span>
                ${owned ? '' : `<span style="font-family: var(--font-mono); font-size: 10px; color: ${canAfford ? '#FA9549' : '#94a3b8'};">€${pt.cost.toLocaleString('de-DE')}</span>`}
              </button>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  bindVehiclePaintHandlers(container, onReopen) {
    if (!container) return;
    container.querySelectorAll('.btn-hangar-paint').forEach(btn => {
      btn.onclick = () => {
        const paint = VEHICLE_PAINTS.find(p => p.id === btn.dataset.paint);
        if (!paint || !this.player) return;
        this.player.customization = this.player.customization || { paint: 'default', unlockedPaints: ['default'], paintPricingVersion: 1 };
        if (!Array.isArray(this.player.customization.unlockedPaints)) {
          this.player.customization.unlockedPaints = ['default'];
        }
        this.player.customization.paintPricingVersion = 1;
        const owned = paint.cost === 0 || this.player.customization.unlockedPaints.includes(paint.id);
        if (!owned) {
          if ((this.player.cash || 0) < paint.cost) {
            soundFx.playError?.();
            this.scene?.hud?.showToast?.(`Nicht genug Guthaben für „${paint.name}“ (€${paint.cost.toLocaleString('de-DE')}).`, 'warning');
            return;
          }
          this.player.cash -= paint.cost;
          this.player.customization.unlockedPaints.push(paint.id);
          soundFx.playPurchase?.();
          this.scene?.hud?.showToast?.(`Lackierung „${paint.name}“ für €${paint.cost.toLocaleString('de-DE')} lackiert!`, 'success');
        } else {
          soundFx.playClick?.();
        }
        this.player.customization.paint = paint.id;
        this.player.applyCustomization?.();
        this.scene?.hud?.update?.();
        this.scene?.events?.emit('player_updated');

        const scrollTop = this.modalBodyEl ? this.modalBodyEl.scrollTop : 0;
        onReopen?.();
        if (this.modalBodyEl && scrollTop > 0) {
          this.modalBodyEl.scrollTop = scrollTop;
        }
      };
    });
  }

  renderDrillerUpgradeCards(prefix = 'dock') {
    const tracks = this.getDrillerUpgradeTracks();
    let sectionsHtml = '';

    const getRequiredComps = (tierData) => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every(mc => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const getMountCompBadge = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return '<span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Keine Teile nötig</span>';
      return compsNeeded.map(mc => {
        const have = this.getAvailableCompCount(mc.key);
        const isMet = have >= mc.count;
        const iconName = COMPONENT_ICONS[mc.key] || 'box';
        const srcHint = !isMet && mc.source ? ` · → ${mc.source === 'Geologe' ? 'Postfach' : mc.source}` : '';
        return `<span style="background: ${isMet ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)'}; border: 1px solid ${isMet ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 5px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; flex-shrink: 0;">${icon(iconName, '', 11)} ${mc.count}x ${mc.name} <span style="font-size: 9.5px; opacity: 0.9;">(${have}/${mc.count}${srcHint})</span></span>`;
      }).join(' ');
    };

    tracks.forEach((track) => {
      const curData = track.tiers[track.curTier - 1] || track.tiers[0];
      const hasNext = track.curTier < track.maxTier;
      const nextData = hasNext ? (track.tiers[track.curTier] || null) : null;
      const isResearched = hasNext && (track.resTier > track.curTier);
      const hasMountComp = isResearched && checkMountComp(nextData);
      const mountBtnId = `btn-mount-${track.id}-${prefix}`;

      // Segmented Progress Bar: Erde zeigt Stufe 1–10, Mars ausschließlich die fünf Exo-Stufen 11–15.
      const minTier = track.minTier || 1;
      let segmentsHtml = '<div class="segmented-progress-bar">';
      for (let s = minTier; s <= track.maxTier; s++) {
        if (s <= track.curTier) {
          segmentsHtml += `
            <div class="seg-step completed${s === track.curTier ? ' current' : ''}">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else if (s === track.curTier + 1) {
          segmentsHtml += `
            <div class="seg-step active">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else {
          segmentsHtml += `
            <div class="seg-step locked">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        }
      }
      segmentsHtml += '</div>';

      let actionRowHtml = '';
      if (!hasNext) {
        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
            <div style="flex: 1 1 200px; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <strong style="color: #10b981; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;">
                ${icon('award', '', 14)} ${this.currentPlanet === 'earth' ? 'Terrestrisches Maximum' : 'Vollständig montiert'}
              </strong>
              ${this.currentPlanet === 'earth' ? `<span style="font-size: 10.5px; color: #94a3b8;">&bull; Höhere Tiers erfordern Mars-Technologie</span>` : ''}
            </div>
            <div style="width: 118px; min-width: 118px; flex-shrink: 0; margin-left: auto;">
              <span style="font-size: 11px; color: #10b981; font-weight: 800; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); height: 32px; padding: 0 10px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">MAX</span>
            </div>
          </div>
        `;
      } else if (!isResearched) {
        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 10px 12px; border-radius: 6px; gap: 12px; box-sizing: border-box; flex-wrap: wrap; min-height: 52px;">
            <div style="display: flex; flex-direction: column; justify-content: center; gap: 5px; flex: 1 1 200px; min-width: 0;">
              <strong style="color: #f8fafc; font-size: 13px; white-space: normal; line-height: 1.25;">${nextData.name}</strong>
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: auto;">
              <span style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; height: 32px; padding: 0 10px; border-radius: 4px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; min-width: 82px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;">
                ${nextData.stat}
              </span>
              <div style="width: 170px; min-width: 170px; flex-shrink: 0;">
                <button id="${mountBtnId}" class="btn-buy" style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.32); color: #f87171; cursor: pointer; width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 700; border-radius: 4px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;" title="Muss zuerst im Tech-Labor erforscht werden">
                  ${icon('lock', '', 12)} Im Labor erforschen
                </button>
              </div>
            </div>
          </div>
        `;
      } else {
        const compBadge = getMountCompBadge(nextData);
        const mountBtnHtml = hasMountComp ? `
          <button id="${mountBtnId}" class="btn-buy" style="width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 800; border-radius: 4px; background: #10B981; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;">
            ${icon('wrench', '', 12)} Montieren
          </button>
        ` : `
          <button id="${mountBtnId}" class="btn-buy" style="width: 100%; height: 32px; padding: 0 8px; font-size: 11px; font-weight: 700; border-radius: 4px; background: rgba(239, 68, 68, 0.1); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.32); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;" title="Benötigt Bauteile aus der Fabrik oder vom Geologen">
            ${icon('wrench', '', 12)} Bauteil fehlt
          </button>
        `;

        actionRowHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 10px 12px; border-radius: 6px; gap: 12px; box-sizing: border-box; flex-wrap: wrap; min-height: 52px;">
            <div style="display: flex; flex-direction: column; justify-content: center; gap: 6px; flex: 1 1 200px; min-width: 0;">
              <strong style="color: #f8fafc; font-size: 13px; white-space: normal; line-height: 1.25;">${nextData.name}</strong>
              ${compBadge ? `<div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">${compBadge}</div>` : ''}
            </div>
            <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: auto;">
              <span style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; height: 32px; padding: 0 10px; border-radius: 4px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; min-width: 82px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;">
                ${nextData.stat}
              </span>
              <div style="width: 118px; min-width: 118px; flex-shrink: 0;">
                ${mountBtnHtml}
              </div>
            </div>
          </div>
        `;
      }

      sectionsHtml += `
        <div class="tech-category-card" style="margin-bottom: 8px;">
          <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #f8fafc;">
              ${icon(track.iconName, '', 16)}
              <span>${track.title}</span>
            </div>
            <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; background: rgba(255, 255, 255, 0.06); padding: 3px 8px; border-radius: 6px;">
              Stufe ${track.curTier}/${track.maxTier} • <strong style="color: #10b981;">${curData.stat}</strong>
            </div>
          </div>

          ${segmentsHtml}
          ${actionRowHtml}
        </div>
      `;
    });

    return sectionsHtml;
  }

  bindDrillerMountHandlers(prefix = 'dock', onMountedCallback = null) {
    const tracks = this.getDrillerUpgradeTracks();

    const getRequiredComps = (tierData) => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every(mc => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const consumeMountComp = (tierData) => {
      const compsNeeded = getRequiredComps(tierData);
      compsNeeded.forEach(mc => {
        this.consumeComponent(mc.key, mc.count);
      });
    };

    tracks.forEach((track) => {
      const hasNext = track.curTier < track.maxTier;
      if (!hasNext) return;
      const nextData = track.tiers[track.curTier] || null;
      const isResearched = hasNext && (track.resTier > track.curTier);
      const mountBtnId = `btn-mount-${track.id}-${prefix}`;

      const btn = document.getElementById(mountBtnId);
      if (btn) {
        btn.onclick = (e) => {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          if (!isResearched) {
            this.scene.events.emit('notify', `🔬 Dieser Bauplan muss zuerst im Tech-Labor erforscht werden!`);
            soundFx.playError?.();
            return;
          }
          if (!checkMountComp(nextData)) {
            const compsNeeded = getRequiredComps(nextData);
            const missing = compsNeeded
              .filter(mc => this.getAvailableCompCount(mc.key) < mc.count)
              .map(mc => `${mc.count}x ${mc.name}`)
              .join(', ');
            this.scene.events.emit('notify', `Fehlende Bauteile: ${missing}!`);
            soundFx.playError?.();
            return;
          }
          consumeMountComp(nextData);
          track.onMount(nextData);
          soundFx.playUpgrade();
          this.scene.events.emit('player_upgraded');
          this.scene.events.emit('notify', `⚡ ${nextData.name} montiert (${nextData.stat})!`);
          if (typeof onMountedCallback === 'function') {
            onMountedCallback();
          }
        };
      }
    });
  }

  setRocketBaseEmpty(isEmpty) {
    const pb = this.purchasableBuildings?.find(b => b.id === 'rocket_base');
    if (!pb) return;
    pb.isRocketEmpty = isEmpty;
    pb.spriteKey = isEmpty ? 'building_rocket_base_empty' : 'building_rocket_base';
    if (pb.sprite && pb.isBuilt) {
      pb.sprite.setTexture(pb.spriteKey);
    }
  }

  setSpaceportEmpty(isEmpty) {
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
        id: 'mars_market',
        title: 'MARS-BÖRSE',
        label: 'MARS-BÖRSE',
        spriteKey: 'building_market',
        gx: -2,
        height: 68,
        action: () => this.openMarsMarketModal()
      },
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
        label: 'VEREDELUNGSWERK',
        spriteKey: 'building_mars_factory',
        gx: 10,
        height: 75,
        action: () => this.openMarsFactoryModal()
      },
      {
        id: 'spaceport',
        title: 'WELTRAUMHAFEN',
        label: 'WELTRAUMHAFEN',
        spriteKey: spaceportSpriteKey,
        gx: 15,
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
        title: 'ARES-LABOR',
        label: 'ARES-LABOR',
        spriteKey: 'building_mars_lab',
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

      const onTrigger = (pointer) => {
        if (isModalActive()) return;
        const canvas = this.scene.game?.canvas;
        if (pointer && pointer.event) {
          const target = pointer.event.target;
          if (target && canvas && target !== canvas) return;
          if (target && target.closest && target.closest('#building-modal, .modal-backdrop, .modal-window, #ore-info-backdrop, #hud-overlay, #hud-action-fab, .hud-card, button, input, #toast-container')) {
            return;
          }
        }
        b.action();
      };

      const text = this.createWorldLabel(px, -b.height - 14, b.label, '#ffffff', () => onTrigger());
      sprite.on('pointerup', (pointer) => {
        if (pointer && pointer.getDistance && pointer.getDistance() > 28) return;
        onTrigger(pointer);
      });

      b.sprite = sprite;
      b.textLabel = text;
    });
  }

  setPlanet(planet) {
    this.currentPlanet = planet;
    const isMars = (planet === 'mars');

    if (isMars) {
      this.initMarsBuildings();
    }

    if (this.missionSystem?.getAvailableCandidates) {
      const activePool = new Set(this.missionSystem.getMissionPool().map(mission => mission.id));
      this.missionSystem.availableMissions = (this.missionSystem.availableMissions || []).filter(mission => activePool.has(mission.id));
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

    // Straßenlaternen auf dem Mars sofort komplett ausblenden
    this.updateSurfaceVisuals();
  }

  getMarsSaveData() {
    this.processMarsFactory(Date.now());
    return {
      marsDepotBuilt: !!this.marsDepotBuilt,
      marsDepotTier: this.marsDepotTier || 1,
      earthDepotOres: this.earthDepotOres || {},
      marsDepotOres: this.marsDepotOres || {},
      marsDepotProducts: this.marsDepotProducts || {},
      marsDepotCapacityBonus: this.marsDepotCapacityBonus || 0,
      earthDepotWaterSamples: this.earthDepotWaterSamples || 0,
      marsDepotWaterSamples: this.marsDepotWaterSamples || 0,
      marsHangarTier: this.marsHangarTier || 1,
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

  loadMarsSaveData(data) {
    if (!data) return;
    this.marsDepotBuilt = !!data.marsDepotBuilt;
    this.marsDepotTier = data.marsDepotTier || 1;
    this.earthDepotOres = data.earthDepotOres || {};
    this.marsDepotOres = data.marsDepotOres || {};
    this.marsDepotProducts = data.marsDepotProducts || {};
    this.marsDepotCapacityBonus = Number(data.marsDepotCapacityBonus) || 0;
    this.earthDepotWaterSamples = data.earthDepotWaterSamples || 0;
    this.marsDepotWaterSamples = data.marsDepotWaterSamples || 0;
    this.marsHangarTier = Math.max(1, Math.min(3, Number(data.marsHangarTier) || 1));
    if (data.marsFactory) {
      this.marsFactory = {
        queue: (data.marsFactory.queue || []).map(item => {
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
        }).filter(item => item.type === 'refine' ? !!MARS_REFINED_ORES[item.productId] : !!MARS_FACTORY_PRODUCTS[item.productId]),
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

  openDockModal(tab = null) {
    if (tab && ['workshop', 'gear', 'insurance'].includes(tab)) {
      this.activeDockTab = tab;
    }
    if (!this.activeDockTab) this.activeDockTab = 'workshop';
    const currentTab = this.activeDockTab;

    // ── Hangar-Infrastruktur (Betankungs- & Reparaturrate) ──
    const curHangarTier = Math.max(1, Math.min(HANGAR_TIERS.length, this.hangarTier || 1));
    const curHangarData = HANGAR_TIERS[curHangarTier - 1] || HANGAR_TIERS[0];
    const hasNextHangar = curHangarTier < HANGAR_TIERS.length;
    const nextHangarData = hasNextHangar ? HANGAR_TIERS[curHangarTier] : null;

    let canAffordHangar = false;
    let missingHangarReason = '';
    let compsBadgeHtml = '';

    if (hasNextHangar && nextHangarData) {
      const hasCash = this.player.cash >= nextHangarData.costCash;
      let hasComps = true;
      const missingComps = [];

      if (nextHangarData.costComps && nextHangarData.costComps.length > 0) {
        compsBadgeHtml = nextHangarData.costComps.map(mc => {
          const count = this.getAvailableCompCount(mc.key);
          const ok = count >= mc.count;
          if (!ok) {
            hasComps = false;
            missingComps.push(`${mc.count}x ${mc.name}`);
          }
          const cData = COMPONENT_DATA[mc.key];
          const iconStr = cData ? icon(cData.icon, '', 11) : '';
          return `
            <span style="background: rgba(16, 185, 129, 0.12); border: 1px solid ${ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${ok ? '#34d399' : '#f87171'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 6px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;">
              ${iconStr} ${mc.count}x ${mc.name} <span style="font-size: 9.5px; opacity: 0.85;">(${count}/${mc.count})</span>
            </span>
          `;
        }).join(' ');
      }

      canAffordHangar = hasCash && hasComps;
      if (!hasCash) missingHangarReason = `Fehlendes Bargeld (€${nextHangarData.costCash.toLocaleString('de-DE')})`;
      else if (!hasComps) missingHangarReason = `Fehlende Bauteile: ${missingComps.join(', ')}`;
    }

    const pp = this.purchasableBuildings?.find(b => b.id === 'powerplant');
    const hasPowerplant = !!(pp?.isBuilt);
    const ppTier = Math.max(1, Math.min(3, pp?.tier || 1));
    const fuelMult = hasPowerplant ? (ppTier === 3 ? 3.5 : (ppTier === 2 ? 2.5 : 2.0)) : 1;
    const repairMult = hasPowerplant ? (ppTier === 3 ? 3.0 : (ppTier === 2 ? 2.0 : 1.5)) : 1;
    const effFuelSpeed = Math.round(curHangarData.fuelSpeed * fuelMult);
    const effRepairSpeed = Math.round(curHangarData.repairSpeed * repairMult);

    // Register-Tabs: Werkstatt · Ausrüstung · Versicherung
    const dockTabs = [
      { id: 'workshop', label: 'Werkstatt', icon: 'wrench', badge: null },
      { id: 'gear', label: 'Ausrüstung', icon: 'backpack', badge: null },
      { id: 'insurance', label: 'Versicherung', icon: 'shield-check', badge: null }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${dockTabs.map(t => {
      const isActive = t.id === currentTab;
      return `
            <button class="register-tab dock-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              ${t.badge ? `<span class="tab-badge">${t.badge}</span>` : ''}
            </button>
          `;
    }).join('')}
      </div>
    `;

    let tabContentHtml = '';

    if (currentTab === 'workshop') {
      // 1. Kompakter Gebäude-Ausbau (Hangar) wie im Depot!
      let hangarUpgradeBtnHtml = '';
      if (hasNextHangar && nextHangarData) {
        hangarUpgradeBtnHtml = `
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
            <span style="background: rgba(251, 191, 36, 0.14); color: ${this.player.cash >= nextHangarData.costCash ? '#fbbf24' : '#ef4444'}; font-weight: 800; font-size: 11.5px; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0;">
              ${icon('coins', '', 12)} €${nextHangarData.costCash.toLocaleString('de-DE')}
            </span>
            ${compsBadgeHtml}
            <div style="width: 105px; min-width: 105px; flex-shrink: 0;">
              <button id="btn-upgrade-hangar-dock" class="btn-buy" style="width: 100%; height: 30px; padding: 0 6px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; ${canAffordHangar ? '' : 'opacity: 0.55; cursor: pointer;'}" title="${!canAffordHangar ? missingHangarReason : `Auf Stufe ${nextHangarData.tier} (${nextHangarData.name}) ausbauen`}">
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        hangarUpgradeBtnHtml = `
          <div style="width: 105px; min-width: 105px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
            <span style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">
              ${icon('award', '', 12)} MAX
            </span>
          </div>
        `;
      }

      const hangarSegmentsHtml = HANGAR_TIERS.map(t => {
        const cls = t.tier < curHangarTier ? 'completed' : (t.tier === curHangarTier ? 'active' : (t.tier === curHangarTier + 1 ? 'next' : 'locked'));
        return `<div class="seg-step ${cls}" title="Stufe ${t.tier}: ${t.fuelSpeed} L/s · ${t.repairSpeed} HP/s">${t.tier}</div>`;
      }).join('');

      const compactBuildingHtml = `
        <div class="tech-category-card">
          <div class="cat-header-row">
            <div class="cat-title-wrap">
              ${icon('wrench', '', 16)}
              <span>HANGAR</span>
            </div>
            <div class="cat-status-pill">Stufe ${curHangarTier}/${HANGAR_TIERS.length} · <strong style="color: #34d399;">${effFuelSpeed} L/s · ${effRepairSpeed} HP/s</strong></div>
          </div>
          <div class="segmented-progress-bar">
            ${hangarSegmentsHtml}
          </div>
          <div class="cat-action-row" style="padding: 10px 12px; gap: 10px;">
            ${nextHangarData ? `
              <div class="cat-next-desc" style="display: flex; flex-direction: row !important; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1 1 auto; min-width: 0;">
                <strong style="color: #F8FAFC; font-size: 13px; white-space: nowrap;">${nextHangarData.name}</strong>
                <span class="ind-mono" style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.35); color: #FA9549; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; white-space: nowrap;">${nextHangarData.fuelSpeed} L/s</span>
                <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); border: 1px solid ${this.player.cash >= nextHangarData.costCash ? 'rgba(251, 191, 36, 0.35)' : 'rgba(239, 68, 68, 0.4)'}; color: ${this.player.cash >= nextHangarData.costCash ? '#fbbf24' : '#f87171'}; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon('coins', '', 12)} €${nextHangarData.costCash.toLocaleString('de-DE')}</span>
                ${compsBadgeHtml}
              </div>
              <button id="btn-upgrade-hangar-dock" class="btn-buy" style="min-width: 116px; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; flex-shrink: 0; ${canAffordHangar ? '' : 'opacity: 0.55; cursor: pointer;'}" title="${!canAffordHangar ? missingHangarReason : `Auf Stufe ${nextHangarData.tier} (${nextHangarData.name}) ausbauen`}">
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            ` : `
              <div class="cat-next-desc" style="flex-direction: row !important;"><strong>Maximale Hangar-Stufe erreicht</strong></div>
              <span class="ind-mono" style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.35); padding: 4px 10px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px;">${icon('award', '', 12)} MAX</span>
            `}
          </div>
        </div>
      `;

      // 2. Bohrer-Upgrades (alle 6 Tracks)
      const drillerSectionsHtml = this.renderDrillerUpgradeCards('dock');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Gebäude-Ausbau (Kompakt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('building-2', '', 13)} Gebäude-Ausbau
            </span>
          </div>
          ${compactBuildingHtml}

          <!-- Lackierung -->
          ${this.renderVehiclePaintCard()}

          <!-- Bohrer-Upgrades -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('wrench', '', 13)} Bohrer-Upgrades
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Montiere erforschte Bauteile</span>
          </div>
          ${drillerSectionsHtml}
        </div>
      `;
    } else if (currentTab === 'gear') {
      // Ausrüstung / Shop Tab
      const currentGadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
      const tubeItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'tube');
      const fuelItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'fuel');
      const gadgetItems = EXPEDITION_ITEMS.filter(i => i.category === 'gadget');

      const stationTracks = [
        {
          id: 'station_tube',
          title: 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
          iconName: 'conveyor-belt',
          items: tubeItems,
          resTier: this.player.researchedStationTube || 0
        },
        {
          id: 'station_fuel',
          title: 'UNTERTAGE-TANKANLAGEN',
          iconName: 'fuel',
          items: fuelItems,
          resTier: this.player.researchedStationFuel || 0
        }
      ];

      const tracksHtml = stationTracks.map(track => {
        const totalTiers = track.items.length;
        const curResTier = Math.min(totalTiers, track.resTier);
        const curItem = curResTier > 0 ? track.items[curResTier - 1] : null;

        // Segmented Progress Bar (wie im Hangar)
        let segmentsHtml = '<div class="segmented-progress-bar">';
        for (let s = 1; s <= totalTiers; s++) {
          if (s <= curResTier) {
            segmentsHtml += `
              <div class="seg-step completed${s === curResTier ? ' current' : ''}">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else if (s === curResTier + 1) {
            segmentsHtml += `
              <div class="seg-step active">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else {
            segmentsHtml += `
              <div class="seg-step locked">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          }
        }
        segmentsHtml += '</div>';

        // Action-Reihe für die freigeschalteten Module (Vorrat & Kaufen)
        const unlockedItems = track.items.filter((_, idx) => (idx + 1) <= Math.max(1, curResTier));
        const itemsRowsHtml = unlockedItems.map((item, idx) => {
          const tierNum = idx + 1;
          const isRes = curResTier >= tierNum;
          const count = currentGadgets[item.key] || 0;
          const canAfford = this.player.cash >= item.price;

          return `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 7px 12px; border-radius: 8px; gap: 10px; box-sizing: border-box; flex-wrap: nowrap; min-height: 44px; overflow-x: auto; scrollbar-width: none;">
              <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0; flex-wrap: nowrap;">
                <span style="font-size: 11px; font-weight: 800; color: #FA9549; background: rgba(250, 149, 73,0.15); padding: 2px 6px; border-radius: 4px; white-space: nowrap;">Stufe ${tierNum}</span>
                <strong style="color: #f8fafc; font-size: 12.5px; white-space: nowrap; flex-shrink: 0; width: 195px; min-width: 195px;">${item.name}</strong>
                <span style="background: rgba(250, 149, 73, 0.15); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 6px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; width: 68px; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                  ${item.badge}
                </span>
                ${!isRes ? `
                  <span style="color: #ef4444; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.3); padding: 2px 6px; border-radius: 6px; white-space: nowrap; flex-shrink: 0;">
                    ${icon('lock', '', 12)} Im Labor erforschen
                  </span>
                ` : ''}
              </div>
              <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
                ${isRes ? `
                  <span style="font-size: 11px; background: rgba(250, 149, 73,0.15); color: #FA9549; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">Vorrat: ${count}</span>
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${item.price}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;" ${canAfford ? '' : 'disabled'}>
                      + Kaufen (€${item.price.toLocaleString()})
                    </button>
                  </div>
                ` : `
                  <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                    <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                      ${icon('lock', '', 12)}
                      <span>Labor</span>
                    </button>
                  </div>
                `}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="tech-category-card" style="margin-bottom: 8px;">
            <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 13px; color: #f8fafc;">
                ${icon(track.iconName, '', 16)}
                <span>${track.title}</span>
              </div>
              <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; background: rgba(255, 255, 255, 0.06); padding: 3px 8px; border-radius: 6px;">
                Stufe ${curResTier}/${totalTiers} • <strong style="color: ${curResTier > 0 ? '#10b981' : '#94a3b8'};">${curItem ? curItem.badge : 'Nicht erforscht'}</strong>
              </div>
            </div>

            ${segmentsHtml}
            <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 6px;">
              ${itemsRowsHtml}
            </div>
          </div>
        `;
      }).join('');

      // Verbrauchsgüter (Dynamit, Treibstoffkanister, Reparatur-Kit)
      const gadgetsCardsHtml = gadgetItems.map(g => {
        const count = currentGadgets[g.key] || 0;
        const gPrice = getExpeditionItemPrice(this.player, g);
        const needsCargoSpace = (g.key === 'fuel_canister' || g.key === 'repair_kit');
        const cargoBlocked = needsCargoSpace && this.player.isCargoFull;
        const canAfford = this.player.cash >= gPrice && !cargoBlocked;
        const isResearched = isExpeditionItemResearched(this.player, g);

        return `
          <div style="
            background: #121417;
            border: 1px solid ${isResearched ? 'rgba(255,255,255,0.12)' : 'rgba(239, 68, 68, 0.25)'};
            box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
            border-radius: 10px;
            padding: 9px 12px;
            padding: 12px 14px;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            min-height: 52px;
            gap: 14px;
            min-height: 62px;
            box-sizing: border-box;
            opacity: ${isResearched ? '1' : '0.85'};
            opacity: ${isResearched ? '1' : '0.88'};
          ">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto;">
              <div style="width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; flex-shrink: 0; color: #a855f7;">
            <div style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 auto;">
              <div style="width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; flex-shrink: 0; color: #a855f7;">
                ${icon(g.icon || 'package', '', 20)}
              </div>
              <div style="min-width: 0; flex: 1 1 auto;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span style="font-size: 12.5px; font-weight: 700; color: #f8fafc; white-space: normal; line-height: 1.25;">${g.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 5px; background: rgba(168,85,247,0.15); color: #a855f7; white-space: nowrap; flex-shrink: 0; text-align: center; display: inline-flex; align-items: center; justify-content: center;">${g.badge}</span>
                  ${!isResearched ? `<span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(239, 68, 68, 0.18); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3); white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">${icon('lock', '', 11)} Im Labor erforschen</span>` : ''}
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span style="font-size: 13px; font-weight: 700; color: #f8fafc; line-height: 1.25;">${g.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 4px; background: rgba(168,85,247,0.16); border: 1px solid rgba(168,85,247,0.28); color: #c084fc; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center;">${g.badge}</span>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.35; margin-top: 2px;">
                  ${g.desc}${needsCargoSpace ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                <div style="font-size: 11px; color: #94a3b8; line-height: 1.4; margin-top: 4px;">
                  ${g.desc}${(needsCargoSpace && !String(g.desc || '').includes('Inventar')) ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              ${isResearched ? `
                <span style="font-size: 11px; background: rgba(250, 149, 73,0.15); color: #FA9549; font-weight: 700; padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">Vorrat: ${count}</span>
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button class="btn-buy-gadget btn-buy" data-gadget="${g.key}" data-price="${gPrice}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;" ${canAfford ? '' : 'disabled'}>
                <span style="font-size: 11px; background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.25); color: #FA9549; font-weight: 700; height: 32px; padding: 0 10px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 78px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;">Vorrat: ${count}</span>
                <div style="width: 128px; min-width: 128px; flex-shrink: 0;">
                  <button class="btn-buy-gadget btn-buy" data-gadget="${g.key}" data-price="${gPrice}" style="width: 100%; height: 32px; padding: 0 8px; font-size: 11px; font-weight: 800; border-radius: 6px; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; box-sizing: border-box;" ${canAfford ? '' : 'disabled'}>
                    ${cargoBlocked ? 'Inventar voll' : `+ Kaufen (€${gPrice.toLocaleString('de-DE')})`}
                  </button>
                </div>
              ` : `
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button class="btn-buy" disabled style="width: 100%; height: 30px; padding: 0 6px; font-size: 10.5px; font-weight: 700; background: #22262C; border: 1px solid rgba(239, 68, 68, 0.3); color: #ef4444; display: inline-flex; align-items: center; justify-content: center; gap: 4px; opacity: 0.85; white-space: nowrap; box-sizing: border-box;">
                    ${icon('lock', '', 12)}
                    <span>Labor</span>
                <div style="width: 214px; min-width: 214px; flex-shrink: 0;">
                  <button class="btn-buy" disabled style="width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 700; border-radius: 6px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.32); color: #f87171; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; box-sizing: border-box;">
                    ${icon('lock', '', 13)}
                    <span>Im Labor erforschen</span>
                  </button>
                </div>
              `}
            </div>
          </div>
        `;
      }).join('');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Stationen als levelbare Strecken mit Segmented Progress Bar -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('radio-tower', '', 13)} Untertage-Stationen
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Stationen für Tiefenbohrungen</span>
          </div>
          ${tracksHtml}

          <!-- Verbrauchsgüter -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #a855f7; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 13)} Verbrauchsgüter & Notfall-Ausrüstung
            </span>
            <span style="font-size: 10.5px; color: #64748b;">Direkt im Cockpit einsetzbar</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            ${gadgetsCardsHtml}
          </div>
        </div>
      `;
    } else if (currentTab === 'insurance') {
      tabContentHtml = this.scene?.hud?.missionsModal?.renderInsuranceTab?.() || '';
    }

    const fullContent = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; width: 100%; box-sizing: border-box; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${tabContentHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('wrench', '', 18)}
        <span>HANGAR</span>
      </div>
    `, fullContent);

    if (currentTab === 'insurance') {
      this.scene?.hud?.missionsModal?.attachInsuranceListeners?.(this.modalBodyEl, () => this.openDockModal('insurance'));
    }

    const executeHangarUpgrade = () => {
      if (!canAffordHangar) {
        this.scene.events.emit('notify', missingHangarReason || 'Ausbau nicht möglich!');
        soundFx.playError();
        return;
      }
      this.player.cash -= nextHangarData.costCash;
      if (nextHangarData.costComps) {
        for (const c of nextHangarData.costComps) {
          this.consumeComponent(c.key, c.count);
        }
      }
      this.hangarTier = curHangarTier + 1;
      this.updateHangarBuildingLabel();
      this.updateBuildingVisuals();
      this.updateSurfaceVisuals();
      soundFx.playUpgrade();
      this.scene.events.emit('player_updated');
      this.scene.events.emit('notify', `⚡ Hangar auf Stufe ${this.hangarTier} ausgebaut! Tankrate: ${nextHangarData.fuelSpeed} L/s, Reparatur: ${nextHangarData.repairSpeed} HP/s`);
      this.openDockModal();
    };

    // Event-Handler für Hangar-Infrastruktur Ausbau
    const hangarUpgradeBtn = document.getElementById('btn-upgrade-hangar-dock');
    if (hangarUpgradeBtn) {
      hangarUpgradeBtn.onclick = (e) => {
        e.stopPropagation();
        executeHangarUpgrade();
      };
    }

    // Floating Action Button wie im Depot
    if (currentTab === 'workshop' && nextHangarData && canAffordHangar) {
      this.setFloatingAction(`
        <button id="btn-hangar-floating-upgrade" class="btn-buy btn-flyover" style="gap: 6px; background: linear-gradient(135deg, #FA9549, #0369a1);">
          ${icon('wrench', '', 14)}
          <span>Hangar ausbauen auf Stufe ${curHangarTier + 1}</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-hangar-floating-upgrade');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            executeHangarUpgrade();
          };
        }
      });
    } else {
      this.clearFloatingAction();
    }

    // Tab-Umschaltung
    const modalBody = this.modalBodyEl;
    if (modalBody) {
      modalBody.querySelectorAll('.dock-tab-btn').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const tab = btn.getAttribute('data-tab');
          if (tab) {
            this.activeDockTab = tab;
            this.openDockModal();
          }
        };
      });
    }

    // Event-Handler für alle Montage-Buttons registrieren
    this.bindDrillerMountHandlers('dock', () => this.openDockModal());
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openDockModal());

    // Gadget-Kauf Handler
    const modalEl = document.getElementById('building-modal');
    if (modalEl) {
      modalEl.querySelectorAll('.btn-buy-gadget').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-gadget');
          const price = parseInt(btn.getAttribute('data-price'), 10);
          if (this.buyGadget(key, price)) {
            this.openDockModal();
          }
        };
      });
    }
  }

  // =========================================================
  // 3. RAFFINERIE (ZEITGESTEUERT & OFFLINE ANHAND GERÄTE-UHRZEIT)
  // =========================================================

}


// Ausgelagerte Modal- & Subsystem-Module sauber an BaseSystem anbinden
applyMarketModalMixin(BaseSystem);
applyDepotModalMixin(BaseSystem);
applyLabAndBuildModalMixin(BaseSystem);
applyDronePowerModalMixin(BaseSystem);
applyMarsModalsMixin(BaseSystem);
applyRefineryModalMixin(BaseSystem);
