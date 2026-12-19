import Phaser from "phaser";
import { TILE_SIZE, ORE_DATA, TILE_TYPES } from "../../core/GridSystem.js";
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS, VEHICLE_PAINTS } from "../../config/vehicleTiers.js";
import { soundFx } from "../../core/SoundEffects.js";
import { icon, refreshIcons, COMPONENT_ICONS, oreIcon, ORE_COLORS, REFINED_ORE_DATA, getRefinedOreName, refinedItemIcon, itemDisplayIcon, drillerVehicleIcon } from "../IconHelper.js";
import { showOreInfoModal } from "../OreInfoModal.js";
import { INSURANCE_PLANS } from "../MissionsProgressModal.js";
import { renderBaseTerminalBar, bindBaseTerminalBar, wrapWithSideRail, showInGameConfirm } from "../MenuShell.js";
import {
  REFINERY_DURATIONS_SEC, getFactorySpeedMultiplier, getRefinerySmeltDurationMs, getFactoryProductDurationMs,
  REFINED_ORE_VALUES, getRefinedOreNetValue, DRILL_TIERS, DRILL_DPS, DRILL_DATA,
  DEPOT_TIERS, HANGAR_TIERS, PURCHASABLE_BUILDING_TIERS, REPEATER_TIERS, getRepeaterRange,
  EXPEDITION_ITEMS, getExpeditionItemPrice, isExpeditionItemResearched, getStationMaxDepth,
  getAvailableStationCount, getUsableStationKey, COMPONENT_DATA, GEOLOGIST_QUESTS,
  MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES,
  FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS,
  getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS
} from "../../config/baseConfig.js";

class _RefineryModalMixin {
  sanitizeRefineryQueue() {
    if (!this.refinery?.queue || this.refinery.queue.length === 0) return;
    const mTier = this.refinery.machineTier || 1;
    this.refinery.queue.forEach(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, mTier)
        : getRefinerySmeltDurationMs(item.ore, mTier);
      if (item.durationMs > properDuration) {
        const ratio = item.durationMs > 0 ? (item.remainingMs / item.durationMs) : 1;
        item.durationMs = properDuration;
        item.remainingMs = Math.max(100, Math.min(properDuration, Math.round(properDuration * ratio)));
      }
    });
  }

  processRefinery(now = Date.now()) {
    this.sanitizeRefineryQueue();
    const rawElapsed = Math.max(0, now - this.refinery.lastTimestamp);
    this.refinery.lastTimestamp = now;
    const elapsedMs = rawElapsed * this.getPowerPlantFactorySpeedMult();

    if (elapsedMs <= 0 || this.refinery.queue.length === 0) return 0;

    // Migration: Falls noch unverarbeitete fertige Waren aus vorigem Stand existieren, direkt ins Depot übertragen
    if (this.refinery.finished && this.refinery.finished.length > 0) {
      if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
      if (!this.depot.products) this.depot.products = {};
      this.refinery.finished.forEach(item => {
        const key = item.isProduct ? item.productId : ('bar_' + item.ore);
        if (key) this.depot.products[key] = (this.depot.products[key] || 0) + 1;
      });
      this.refinery.finished = [];
    }

    let finishedCount = 0;

    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));

    // Getrennte Queues für Schmelze und Industrie-Fertigung
    const smeltQueue = this.refinery.queue.filter(item => !item.isProduct);
    const craftQueue = this.refinery.queue.filter(item => item.isProduct);

    // 1. Schmelzofen-Linie: Bis zu smeltSlots Aufträge werden parallel verarbeitet
    let remSmeltTime = elapsedMs;
    while (remSmeltTime > 0 && smeltQueue.length > 0) {
      const activeCount = Math.min(smeltSlots, smeltQueue.length);
      let minActiveRemaining = Infinity;
      for (let i = 0; i < activeCount; i++) {
        if (smeltQueue[i].remainingMs < minActiveRemaining) {
          minActiveRemaining = smeltQueue[i].remainingMs;
        }
      }
      if (!isFinite(minActiveRemaining) || minActiveRemaining <= 0) minActiveRemaining = 1;

      const step = Math.min(remSmeltTime, minActiveRemaining);
      for (let i = 0; i < activeCount; i++) {
        smeltQueue[i].remainingMs -= step;
      }
      remSmeltTime -= step;

      // Fertiggestellte Barren sofort ins Depot übertragen
      for (let i = activeCount - 1; i >= 0; i--) {
        if (smeltQueue[i].remainingMs <= 0) {
          const completed = smeltQueue.splice(i, 1)[0];
          if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
          if (!this.depot.products) this.depot.products = {};
          const barKey = 'bar_' + completed.ore;
          this.depot.products[barKey] = (this.depot.products[barKey] || 0) + 1;
          if (this.player && this.player.discoverProduct) this.player.discoverProduct(barKey);
          finishedCount++;
        }
      }
    }

    // 2. Industriemaschine-Linie: Bis zu craftSlots Aufträge werden parallel gefertigt
    let remCraftTime = elapsedMs;
    while (remCraftTime > 0 && craftQueue.length > 0) {
      const activeCount = Math.min(craftSlots, craftQueue.length);
      let minActiveRemaining = Infinity;
      for (let i = 0; i < activeCount; i++) {
        if (craftQueue[i].remainingMs < minActiveRemaining) {
          minActiveRemaining = craftQueue[i].remainingMs;
        }
      }
      if (!isFinite(minActiveRemaining) || minActiveRemaining <= 0) minActiveRemaining = 1;

      const step = Math.min(remCraftTime, minActiveRemaining);
      for (let i = 0; i < activeCount; i++) {
        craftQueue[i].remainingMs -= step;
      }
      remCraftTime -= step;

      // Fertiggestellte Produkte direkt ins Depot oder player.components übertragen
      for (let i = activeCount - 1; i >= 0; i--) {
        if (craftQueue[i].remainingMs <= 0) {
          const completed = craftQueue.splice(i, 1)[0];
          if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
          if (!this.depot.products) this.depot.products = {};
          const prodId = completed.productId;
          const prodDef = FACTORY_PRODUCTS[prodId];
          if (prodDef && prodDef.isComponent && prodDef.compKey) {
            this.player.components[prodDef.compKey] = (this.player.components[prodDef.compKey] || 0) + 1;
          } else {
            this.depot.products[prodId] = (this.depot.products[prodId] || 0) + 1;
          }
          if (this.player && this.player.discoverProduct) this.player.discoverProduct(prodId);
          finishedCount++;
        }
      }
    }

    this.refinery.queue = [...smeltQueue, ...craftQueue];
    return finishedCount;
  }

  getRefinerySaveData() {
    this.processRefinery(Date.now());
    return {
      queue: this.refinery.queue.map(item => ({
        id: item.id,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore || null,
        name: item.name,
        durationMs: item.durationMs,
        remainingMs: item.remainingMs,
        value: item.value
      })),
      finished: this.refinery.finished.map(item => ({
        id: item.id,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore || null,
        name: item.name,
        value: item.value,
        finishedAt: item.finishedAt || Date.now()
      })),
      lastTimestamp: this.refinery.lastTimestamp,
      fuelCoal: typeof this.refinery.fuelCoal === 'number' ? this.refinery.fuelCoal : 0,
      machineTier: typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1,
      smeltSlots: Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1)),
      craftSlots: Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1))
    };
  }

  loadRefinerySaveData(savedData) {
    if (!savedData) return;
    this.refinery.fuelCoal = typeof savedData.fuelCoal === 'number' ? savedData.fuelCoal : 0;
    this.refinery.machineTier = typeof savedData.machineTier === 'number' ? savedData.machineTier : 1;
    this.refinery.smeltSlots = Math.max(1, Math.min(3, Number(savedData.smeltSlots) || 1));
    this.refinery.craftSlots = Math.max(1, Math.min(3, Number(savedData.craftSlots) || 1));
    this.refinery.queue = (savedData.queue || []).map(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, this.refinery.machineTier)
        : getRefinerySmeltDurationMs(item.ore, this.refinery.machineTier);
      const prevDur = item.durationMs || properDuration;
      const ratio = prevDur > 0 ? Math.min(1, Math.max(0, (item.remainingMs !== undefined ? item.remainingMs : prevDur) / prevDur)) : 1;
      const newRemaining = Math.max(100, Math.min(properDuration, Math.round(properDuration * ratio)));

      return {
        id: item.id || `q_${Math.random().toString(36).substr(2, 9)}`,
        isProduct: !!item.isProduct,
        productId: item.productId || null,
        ore: item.ore,
        name: item.name || (item.productId ? FACTORY_PRODUCTS[item.productId]?.name : ORE_DATA[item.ore]?.name) || 'Produkt',
        durationMs: properDuration,
        remainingMs: newRemaining,
        value: item.value || (item.isProduct && item.productId ? FACTORY_PRODUCTS[item.productId]?.value : getRefinedOreNetValue(item.ore))
      };
    });

    this.refinery.finished = (savedData.finished || []).map(item => ({
      id: item.id || `f_${Math.random().toString(36).substr(2, 9)}`,
      isProduct: !!item.isProduct,
      productId: item.productId || null,
      ore: item.ore,
      name: item.name || (item.productId ? FACTORY_PRODUCTS[item.productId]?.name : ORE_DATA[item.ore]?.name) || 'Produkt',
      value: item.value || (item.isProduct && item.productId ? FACTORY_PRODUCTS[item.productId]?.value : getRefinedOreNetValue(item.ore)),
      finishedAt: item.finishedAt || Date.now()
    }));

    this.refinery.lastTimestamp = savedData.lastTimestamp || Date.now();

    // Sofortige Verrechnung der Offline-Zeit anhand aktueller Geräte-Uhrzeit
    const offlineFinished = this.processRefinery(Date.now());
    if (offlineFinished > 0) {
      this.scene.events.emit('notify', `🏭 Fabrik: ${offlineFinished} Aufträge während deiner Abwesenheit fertiggestellt! (${this.refinery.finished.length} abholbereit)`);
    }
  }

  formatRefineryTime(ms) {
    if (ms <= 0) return '0s';
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    if (m > 0) {
      return `${m}m ${s < 10 ? '0' : ''}${s}s`;
    }
    return `${s}s`;
  }

  formatRefineryClock(ms) {
    if (ms <= 0) return '00:00';
    const totalSec = Math.ceil(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  openFactoryModal() {
    this.openRefineryModal();
  }

  openRefineryModal() {
    this.isRefineryModalOpen = true;
    this.processRefinery(Date.now());

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('factory', '', 18)}
        <span>FABRIK</span>
      </div>
    `, `<div id="refinery-modal-container"></div>`);

    this.renderRefineryModalBody();

    // Live-Update Timer für flüssige Fortschrittsbalken und Countdown
    if (this.refineryUiInterval) clearInterval(this.refineryUiInterval);
    this.refineryUiInterval = setInterval(() => {
      if (!this.isRefineryModalOpen) {
        clearInterval(this.refineryUiInterval);
        this.refineryUiInterval = null;
        return;
      }
      const finishedCount = this.processRefinery(Date.now());
      if (finishedCount > 0) {
        this.renderRefineryModalBody();
      } else {
        this.updateRefineryLiveTimers();
      }
    }, 200);
  }

  updateRefineryLiveTimers() {
    const queue = this.refinery.queue;
    const smeltQueue = queue.filter(item => !item.isProduct);
    const craftQueue = queue.filter(item => item.isProduct);
    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));

    for (let i = 0; i < smeltSlots; i++) {
      const active = smeltQueue[i];
      const timerEl = document.getElementById(`smelt-timer-${i}`);
      const ringEl = document.getElementById(`smelt-ring-${i}`);
      if (active) {
        const pct = Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100)));
        if (timerEl) timerEl.textContent = this.formatRefineryClock(active.remainingMs);
        if (ringEl) ringEl.style.setProperty('--pct', `${pct}%`);
      } else {
        if (timerEl) timerEl.textContent = '--:--';
        if (ringEl) ringEl.style.setProperty('--pct', '0%');
      }
    }

    for (let i = 0; i < craftSlots; i++) {
      const active = craftQueue[i];
      const timerEl = document.getElementById(`craft-timer-${i}`);
      const ringEl = document.getElementById(`craft-ring-${i}`);
      if (active) {
        const pct = Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100)));
        if (timerEl) timerEl.textContent = this.formatRefineryClock(active.remainingMs);
        if (ringEl) ringEl.style.setProperty('--pct', `${pct}%`);
      } else {
        if (timerEl) timerEl.textContent = '--:--';
        if (ringEl) ringEl.style.setProperty('--pct', '0%');
      }
    }
  }

  buyRefinerySlot(machineType) {
    const isSmelt = machineType === 'smelt';
    const slotKey = isSmelt ? 'smeltSlots' : 'craftSlots';
    const currentSlots = Math.max(1, Math.min(3, Number(this.refinery[slotKey]) || 1));
    const upgrades = REFINERY_SLOT_UPGRADES[machineType] || [];
    const nextSlotData = upgrades.find(u => u.slot === currentSlots + 1);

    if (!nextSlotData) {
      this.scene.events.emit('notify', 'Bereits alle zusätzlichen Produktions-Slots freigeschaltet (3/3)!');
      return;
    }

    if (this.player.cash < nextSlotData.cost) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextSlotData.cost.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextSlotData.cost;
    this.refinery[slotKey] = currentSlots + 1;

    this.updateBuildingVisuals();
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    const machineName = isSmelt ? 'Schmelzofen' : 'Industriemaschine';
    this.scene.events.emit('notify', `🏭 ${nextSlotData.name} erworben! ${machineName} besitzt nun ${this.refinery[slotKey]} simultane Produktions-Slots.`);
  }

  addFuelCoal(amount = 1) {
    const cargoCoal = this.player.cargo.filter(k => k === 'coal').length;
    const depotCoal = this.depot?.ores?.['coal'] || 0;
    const available = cargoCoal + depotCoal;

    if (available <= 0) {
      this.scene.events.emit('notify', 'Keine Kohle im Frachtraum oder Depot vorhanden!');
      return;
    }

    const toAdd = Math.min(amount, available);
    for (let i = 0; i < toAdd; i++) {
      this.consumeSingleOre('coal');
    }
    this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + toAdd;

    if (soundFx.playCoalFeed) soundFx.playCoalFeed();
    else soundFx.playClick();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🔥 ${toAdd}x Kohle in die Brennkammer eingefüllt (Aktuell: ${this.refinery.fuelCoal}x).`);
  }

  upgradeRefineryMachine() {
    const currentTier = this.refinery.machineTier || 1;
    const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Industrie-Maschine hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextTierData.costCash;
    const oldMult = getFactorySpeedMultiplier(currentTier);
    this.refinery.machineTier = currentTier + 1;
    const newMult = getFactorySpeedMultiplier(this.refinery.machineTier);
    const speedRatio = newMult / oldMult;

    // Laufende Warteschlange sofort proportional verkürzen
    if (this.refinery.queue && this.refinery.queue.length > 0) {
      this.refinery.queue.forEach(item => {
        item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      });
    }

    this.updateBuildingVisuals();
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `⚙️ Fabrik auf Stufe ${this.refinery.machineTier} aufgerüstet (${nextTierData.name})! Herstellungszeit um ${nextTierData.speedBonus}% verkürzt.`);
  }

  renderRefineryModalBody() {
    const container = document.getElementById('refinery-modal-container');
    if (!container) return;

    const queue = this.refinery.queue;
    const finished = this.refinery.finished;
    const cargo = this.player.cargo || [];

    const cargoCounts = {};
    cargo.forEach(ore => {
      cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
    });

    const availableCoal = (cargoCounts['coal'] || 0) + (this.depot?.ores?.['coal'] || 0);
    const loadedCoal = typeof this.refinery.fuelCoal === 'number' ? this.refinery.fuelCoal : 0;
    const currentTier = typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1;
    const currentTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier) || REFINERY_MACHINE_TIERS[0];
    const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
    const canAffordUpgrade = nextTierData ? (this.player.cash >= nextTierData.costCash) : false;

    const smeltSlots = Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1));
    const craftSlots = Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1));
    const nextSmeltSlot = REFINERY_SLOT_UPGRADES.smelt.find(u => u.slot === smeltSlots + 1) || null;
    const nextCraftSlot = REFINERY_SLOT_UPGRADES.craft.find(u => u.slot === craftSlots + 1) || null;
    const canAffordSmeltSlot = nextSmeltSlot ? (this.player.cash >= nextSmeltSlot.cost) : false;
    const canAffordCraftSlot = nextCraftSlot ? (this.player.cash >= nextCraftSlot.cost) : false;

    // Aufteilung in 2 getrennte Produktionslinien
    const smeltQueue = queue.filter(item => !item.isProduct);
    const craftQueue = queue.filter(item => item.isProduct);
    const finishedSmelt = finished.filter(item => !item.isProduct);
    const finishedCraft = finished.filter(item => item.isProduct);

    const totalSmeltMs = smeltQueue.reduce((sum, item, idx) => sum + (idx === 0 ? item.remainingMs : item.durationMs), 0);
    const totalCraftMs = craftQueue.reduce((sum, item, idx) => sum + (idx === 0 ? item.remainingMs : item.durationMs), 0);

    const isSmelting = smeltQueue.length > 0;
    const isCrafting = craftQueue.length > 0;
    const isRunningAny = isSmelting || isCrafting;

    const hasSmeltFuel = loadedCoal >= 1;
    const hasCraftFuel = loadedCoal >= 2;
    if (!this.activeRefineryTab) this.activeRefineryTab = 'smelt';
    const activeTab = this.activeRefineryTab;

    // Gemeinsamer Brennkammer-Zustand (burnerState): steuert Manometer, Bullauge, Rohre & Sperren synchron
    const burnerPressureBar = loadedCoal === 0
      ? 0.0
      : Math.min(9.8, Number((1.4 + Math.min(5.0, loadedCoal * 0.28) + (isSmelting ? 1.9 : 0) + (isCrafting ? 1.3 : 0)).toFixed(1)));
    const manometerDeg = Math.round(-118 + (burnerPressureBar / 10) * 236);
    const fuelSegCount = loadedCoal === 0 ? 0 : Math.min(6, Math.max(1, Math.ceil(loadedCoal / 3)));
    const flameStateClass = loadedCoal === 0 ? 'is-empty' : (isRunningAny ? 'is-roaring' : 'is-pilot');
    const burnerLedClass = loadedCoal === 0 ? 'is-red is-blink' : (isRunningAny ? 'is-amber' : 'is-green');
    const burnerStatusText = loadedCoal === 0 ? 'LEER' : (isRunningAny ? 'VOLLLAST' : 'GLUT');

    // Hochofen-Temperatur (Glaszylinder / Quecksilber-Pyrometer)
    const furnaceTempC = isSmelting
      ? Math.min(1560, 1340 + smeltQueue.length * 35)
      : (loadedCoal > 0 ? 640 : 120);
    const furnaceTempPct = Math.min(96, Math.max(10, Math.round((furnaceTempC / 1600) * 100)));
    const furnaceTempClass = isSmelting ? 'is-hot' : (loadedCoal > 0 ? 'is-warm' : 'is-cold');

    // Mechanisches Rollenzählwerk für die Fertigungsmaschine (2 Stellen)
    const craftCountClamped = Math.min(99, craftQueue.length);
    const craftDigitTens = Math.floor(craftCountClamped / 10);
    const craftDigitOnes = craftCountClamped % 10;

    // =====================================================================
    // TAB 1: HOCHOFEN (Gusseisen, Nieten, Hitze, vertikale Temperaturröhre)
    // =====================================================================
    const smeltDisplayHtml = `
      <div class="skf-faceplate is-furnace ${isSmelting ? 'is-active-heat' : ''}">
        <span class="skf-rivet tl" aria-hidden="true"></span>
        <span class="skf-rivet tr" aria-hidden="true"></span>
        <span class="skf-rivet bl" aria-hidden="true"></span>
        <span class="skf-rivet br" aria-hidden="true"></span>

        <div class="skf-panel-head">
          <div class="skf-head-left">
            <span class="skf-led ${isSmelting ? 'is-amber' : (hasSmeltFuel ? 'is-green' : 'is-red is-blink')}"></span>
            <span class="skf-plaque-title">
              ${icon('flame', isSmelting ? 'flame-anim' : '', 14)}
              <span>Hochofen</span>
            </span>
            ${nextSmeltSlot ? `
              <button id="btn-buy-smelt-slot" class="skf-mini-btn is-brass" ${canAffordSmeltSlot ? '' : 'disabled'} title="${nextSmeltSlot.desc}">
                ${icon('plus-circle', '', 11)} + Kammer ${nextSmeltSlot.slot} &bull; €${nextSmeltSlot.cost.toLocaleString('de-DE')}
              </button>
            ` : `
              <span class="skf-badge-plaque is-ok">MAX 3/3</span>
            `}
          </div>
          <div class="skf-head-right">
            <!-- Horizontales/Kompaktes Quecksilber-Pyrometer -->
            <div class="skf-thermo-unit ${furnaceTempClass}" title="Ofentemperatur: ${furnaceTempC}°C">
              <div class="skf-thermo-tube">
                <div class="skf-thermo-fill" style="width: ${furnaceTempPct}%;"></div>
                <span class="skf-thermo-ticks" aria-hidden="true"></span>
              </div>
              <span class="skf-nixie-readout">${furnaceTempC}°C</span>
            </div>
            <span class="skf-cost-plaque ${hasSmeltFuel ? '' : 'is-locked'}" title="Brennstoffverbrauch: 1x Kohle pro Barren">
              ${itemDisplayIcon('coal', 12)} 1× Kohle
            </span>
          </div>
        </div>

        <!-- 3 Schmelzkammern (Gusseisen-Tiegel) -->
        <div class="skf-chambers-grid">
          ${Array.from({ length: 3 }).map((_, idx) => {
            const isUnlocked = idx < smeltSlots;
            const active = isUnlocked ? smeltQueue[idx] : null;
            const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
            if (!isUnlocked) {
              return `
                <div class="skf-chamber is-furnace locked">
                  <span class="skf-slot-tag">K-0${idx + 1}</span>
                  <div class="skf-crucible-ring" style="--pct: 0%;">
                    <div class="skf-crucible-core" style="color: #6B7280;">
                      ${icon('lock', '', 14)}
                    </div>
                  </div>
                  <span class="skf-slot-label is-muted">Verriegelt</span>
                </div>
              `;
            }
            return `
              <div class="skf-chamber is-furnace ${active ? 'active' : (!hasSmeltFuel ? 'no-fuel' : '')}">
                <span class="skf-slot-tag">K-0${idx + 1}</span>
                <span id="smelt-timer-${idx}" class="skf-nixie-timer">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                <div id="smelt-ring-${idx}" class="skf-crucible-ring" style="--pct: ${pct}%;">
                  <div class="skf-crucible-core">
                    ${active ? itemDisplayIcon('bar_' + active.ore, 20) : `<span style="color: ${hasSmeltFuel ? '#A87858' : '#EF4444'}; opacity: 0.72;">${icon('flame', '', 16)}</span>`}
                  </div>
                </div>
                <span class="skf-slot-label">
                  ${active ? active.name : (hasSmeltFuel ? 'Bereit' : 'Keine Kohle')}
                </span>
              </div>
            `;
          }).join('')}
        </div>

        ${this.renderRefineryQueueAccordion('smelt', smeltQueue, smeltSlots, totalSmeltMs)}

        <!-- Roherz-Abstichhebel & Einschubfächer -->
        ${(() => {
          const totalCargoOres = cargo.length;
          const totalDepotOres = Object.values(this.depot?.ores || {}).reduce((s, v) => s + v, 0);
          const totalAvailableOres = totalCargoOres + totalDepotOres;

          if (totalAvailableOres === 0) {
            return `
              <div class="skf-empty-bay">
                Keine Roherze im Frachtraum oder Depot vorhanden.
              </div>
            `;
          }

          const canSmeltAny = loadedCoal > 0 && totalAvailableOres > 0;
          let oresHtml = `
            <button id="btn-deposit-all-ores" class="skf-master-lever ${canSmeltAny ? 'is-ready' : 'is-locked'}" ${canSmeltAny ? '' : 'disabled'}>
              <span class="skf-lever-grip" aria-hidden="true"><span></span><span></span><span></span></span>
              <span class="skf-lever-center">
                ${canSmeltAny
                  ? `${icon('flame', '', 14)}<span>Alle Erze einschmelzen (${Math.min(totalAvailableOres, loadedCoal)} / ${totalAvailableOres})</span>`
                  : `${icon('lock', '', 13)}<span>Verriegelt — Brennkammer leer (links Kohle nachlegen)</span>`}
              </span>
              <span class="skf-led ${canSmeltAny ? 'is-amber' : 'is-red is-blink'}"></span>
            </button>
            <div class="skf-ore-grid">
          `;

          const allOreKeys = Object.keys(ORE_DATA).filter(k => this.player.isOreDiscovered(k) && ((cargoCounts[k] || 0) > 0 || (this.depot?.ores?.[k] || 0) > 0));

          for (const oreKey of allOreKeys) {
            const oreName = ORE_DATA[oreKey]?.name || oreKey;
            const effectiveDurMs = getRefinerySmeltDurationMs(oreKey, currentTier);
            const effectiveDurSec = (effectiveDurMs / 1000) < 10 && (effectiveDurMs % 1000 !== 0)
              ? (effectiveDurMs / 1000).toFixed(1)
              : Math.round(effectiveDurMs / 1000);
            const inCargo = cargoCounts[oreKey] || 0;
            const inDepot = this.depot?.ores?.[oreKey] || 0;
            const totalThisOre = inCargo + inDepot;

            const hasFuel = loadedCoal >= 1;
            const canSmeltThis = hasFuel && totalThisOre > 0;

            oresHtml += `
              <div class="skf-ore-tray ${canSmeltThis ? '' : 'is-locked'}">
                <span class="skf-ore-qty">${totalThisOre}×</span>
                <span class="skf-ore-dur">${effectiveDurSec}s</span>
                <div class="skf-ore-icons">
                  ${itemDisplayIcon(oreKey, 20)}
                  <span class="skf-ore-arrow">›</span>
                  ${itemDisplayIcon('bar_' + oreKey, 18)}
                </div>
                <span class="skf-ore-name">${oreName}</span>
                <div class="skf-uniform-actions">
                  <button type="button" class="btn-deposit-one skf-key-btn is-steel" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>+1</button>
                  <button type="button" class="btn-deposit-all-type skf-key-btn is-amber" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>Alle</button>
                </div>
              </div>
            `;
          }
          oresHtml += `</div>`;
          return oresHtml;
        })()}
      </div>
    `;

    // =====================================================================
    // TAB 2: FERTIGUNGSMASCHINE (Gebürsteter Stahl, Warnstreifen, Zahnräder, Rollenzählwerk)
    // =====================================================================
    const craftDisplayHtml = `
      <div class="skf-faceplate is-machine ${isCrafting ? 'is-running' : ''}">
        <div class="skf-hazard-trim" aria-hidden="true"></div>
        <span class="skf-hex-bolt tl" aria-hidden="true"></span>
        <span class="skf-hex-bolt tr" aria-hidden="true"></span>
        <span class="skf-hex-bolt bl" aria-hidden="true"></span>
        <span class="skf-hex-bolt br" aria-hidden="true"></span>

        <div class="skf-panel-head">
          <div class="skf-head-left">
            <!-- Sichtfenster mit laufenden Zahnrädern -->
            <div class="skf-gear-window ${isCrafting ? 'is-spinning' : ''}" title="${isCrafting ? 'Getriebe läuft' : 'Getriebe im Leerlauf'}">
              <svg viewBox="0 0 44 26" width="38" height="22" aria-hidden="true">
                <g class="skf-gear-a" transform="translate(14, 13)">
                  <path d="M-2,-10 L2,-10 L2.7,-7.6 L4.9,-6.7 L7.1,-8.1 L9.3,-5.9 L7.9,-3.7 L8.8,-1.5 L11.2,-0.8 L11.2,2.2 L8.8,2.9 L7.9,5.1 L9.3,7.3 L7.1,9.5 L4.9,8.1 L2.7,9 L2,11.4 L-2,11.4 L-2.7,9 L-4.9,8.1 L-7.1,9.5 L-9.3,7.3 L-7.9,5.1 L-8.8,2.9 L-11.2,2.2 L-11.2,-0.8 L-8.8,-1.5 L-7.9,-3.7 L-9.3,-5.9 L-7.1,-8.1 L-4.9,-6.7 L-2.7,-7.6 Z" fill="#64748B" stroke="#0F172A" stroke-width="0.9"/>
                  <circle cx="0" cy="0.7" r="3.4" fill="#1E293B" stroke="#94A3B8" stroke-width="1"/>
                </g>
                <g class="skf-gear-b" transform="translate(31, 13)">
                  <path d="M-1.5,-7.5 L1.5,-7.5 L2.1,-5.5 L3.9,-4.7 L5.5,-5.8 L7.1,-4.2 L6,-2.5 L6.8,-0.8 L8.6,-0.2 L8.6,2.2 L6.8,2.8 L6,4.5 L7.1,6.2 L5.5,7.8 L3.9,6.7 L2.1,7.5 L1.5,9.5 L-1.5,9.5 L-2.1,7.5 L-3.9,6.7 L-5.5,7.8 L-7.1,6.2 L-6,4.5 L-6.8,2.8 L-8.6,2.2 L-8.6,-0.2 L-6.8,-0.8 L-6,-2.5 L-7.1,-4.2 L-5.5,-5.8 L-3.9,-4.7 L-2.1,-5.5 Z" fill="#CBD5E1" stroke="#0F172A" stroke-width="0.9"/>
                  <circle cx="0" cy="1" r="2.4" fill="#0F172A" stroke="#F59E0B" stroke-width="0.9"/>
                </g>
              </svg>
            </div>
            <span class="skf-plaque-title is-steel">
              <span>Fertigung</span>
            </span>
            <span class="skf-badge-plaque is-lvl">LVL ${currentTier}</span>
            ${currentTierData.speedBonus > 0 ? `<span class="skf-badge-plaque is-ok">-${currentTierData.speedBonus}%</span>` : ''}
            ${nextTierData ? `
              <button id="btn-upgrade-machine" class="skf-mini-btn is-amber" ${canAffordUpgrade ? '' : 'disabled'} title="Schnellere Herstellungszeit & tiefere Rezepte: ${nextTierData.desc}">
                ${icon('chevrons-up', '', 11)} Lvl ${nextTierData.tier} &bull; €${nextTierData.costCash.toLocaleString('de-DE')}
              </button>
            ` : ''}
            ${nextCraftSlot ? `
              <button id="btn-buy-craft-slot" class="skf-mini-btn is-steel" ${canAffordCraftSlot ? '' : 'disabled'} title="${nextCraftSlot.desc}">
                ${icon('plus-circle', '', 11)} + Slot ${nextCraftSlot.slot} &bull; €${nextCraftSlot.cost.toLocaleString('de-DE')}
              </button>
            ` : `
              <span class="skf-badge-plaque is-ok">MAX 3/3</span>
            `}
          </div>
          <div class="skf-head-right">
            <!-- Mechanisches Rollenzählwerk (Aufträge) -->
            <div class="skf-drum-counter" title="Aktive & wartende Fertigungsaufträge: ${craftQueue.length}">
              <span class="skf-drum-caption">STK</span>
              <span class="skf-drum-digit">${craftDigitTens}</span>
              <span class="skf-drum-digit">${craftDigitOnes}</span>
            </div>
            <span class="skf-cost-plaque ${hasCraftFuel ? '' : 'is-locked'}" title="Brennstoffverbrauch für Handelsgüter: 2x Kohle (Bauteile: 0x Kohle)">
              ${itemDisplayIcon('coal', 12)} 2× Kohle
            </span>
          </div>
        </div>

        <!-- 3 Fertigungs-Stationen (Stahl-Schächte) -->
        <div class="skf-chambers-grid">
          ${Array.from({ length: 3 }).map((_, idx) => {
            const isUnlocked = idx < craftSlots;
            const active = isUnlocked ? craftQueue[idx] : null;
            const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
            if (!isUnlocked) {
              return `
                <div class="skf-chamber is-machine locked">
                  <span class="skf-slot-tag">M-0${idx + 1}</span>
                  <div class="skf-crucible-ring is-steel" style="--pct: 0%;">
                    <div class="skf-crucible-core" style="color: #64748B;">
                      ${icon('lock', '', 14)}
                    </div>
                  </div>
                  <span class="skf-slot-label is-muted">Gesperrt</span>
                </div>
              `;
            }
            return `
              <div class="skf-chamber is-machine ${active ? 'active' : ''}">
                <span class="skf-slot-tag">M-0${idx + 1}</span>
                <span id="craft-timer-${idx}" class="skf-nixie-timer is-steel">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                <div id="craft-ring-${idx}" class="skf-crucible-ring is-steel" style="--pct: ${pct}%;">
                  <div class="skf-crucible-core">
                    ${active ? itemDisplayIcon(active.productId, 20) : `<span style="color: ${hasCraftFuel ? '#94A3B8' : '#EF4444'}; opacity: 0.7;">${icon('anvil', '', 16)}</span>`}
                  </div>
                </div>
                <span class="skf-slot-label">
                  ${active ? active.name : (hasCraftFuel ? 'Standby' : 'Kohle < 2')}
                </span>
              </div>
            `;
          }).join('')}
        </div>

        ${this.renderRefineryQueueAccordion('craft', craftQueue, craftSlots, totalCraftMs)}

        <!-- Rezept-Werkzeugschubladen -->
        <div class="skf-drawer-list">
          ${(() => {
            const visibleFactoryProducts = Object.entries(FACTORY_PRODUCTS).filter(([, prod]) => {
              return Object.keys(prod.recipe).every(matKey => {
                const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
                return this.player.isOreDiscovered(rawKey);
              });
            });

            if (visibleFactoryProducts.length === 0) {
              return `
                <div class="skf-empty-bay">
                  Noch keine Fertigungs-Rezepte verfügbar. Entdecke neue Erzadern im Schacht und schmelze Barren im Hochofen!
                </div>
              `;
            }

            let prodsHtml = '';
            for (const [prodId, prod] of visibleFactoryProducts) {
              const isTierLocked = (prod.minTier || 1) > currentTier;
              const prodFuel = prod.fuelCoal ?? 2;
              const hasFuelForProd = loadedCoal >= prodFuel;
              let hasAllMaterials = true;
              const ingBadges = Object.entries(prod.recipe).map(([matKey, need]) => {
                const have = this.getAvailableMaterialCount(matKey);
                if (have < need) hasAllMaterials = false;
                const isBar = matKey.startsWith('bar_');
                const rawKey = isBar ? matKey.replace('bar_', '') : matKey;
                const ingName = isBar ? getRefinedOreName(rawKey) : (ORE_DATA[rawKey]?.name || matKey);
                const isMet = have >= need;
                return `<span class="skf-ing-plaque ${isMet ? 'is-met' : 'is-missing'}">${itemDisplayIcon(matKey, 12)} ${need}× ${ingName} <span class="skf-ing-ratio">(${have}/${need})</span></span>`;
              }).join('');

              const canCraft = !isTierLocked && hasFuelForProd && hasAllMaterials;
              const effectiveProdMs = getFactoryProductDurationMs(prodId, currentTier);
              const effectiveProdSec = (effectiveProdMs / 1000) < 10 && (effectiveProdMs % 1000 !== 0)
                ? (effectiveProdMs / 1000).toFixed(1)
                : Math.round(effectiveProdMs / 1000);

              const fuelPill = prodFuel > 0
                ? `<span class="skf-meta-pill ${hasFuelForProd ? '' : 'is-warn'}">${itemDisplayIcon('coal', 11)} ${prodFuel}× Kohle</span>`
                : `<span class="skf-meta-pill is-free">Ohne Kohle</span>`;

              const disabledTitle = !hasFuelForProd
                ? `Brennkammer benötigt ${prodFuel}× Kohle (links einfüllen)`
                : (!hasAllMaterials ? 'Materialien (Barren/Erze) fehlen noch' : 'Produkt herstellen');

              const craftBtnLabel = !hasFuelForProd
                ? `${icon('lock', '', 12)} Kohle fehlt`
                : `${icon('hammer', '', 12)} Herstellen`;

              prodsHtml += `
                <div class="skf-recipe-drawer ${isTierLocked ? 'is-tier-locked' : (canCraft ? 'is-ready' : '')}">
                  <div class="skf-drawer-top">
                    <div class="skf-drawer-info">
                      <span class="skf-drawer-icon">${itemDisplayIcon(prodId, 18)}</span>
                      <div class="skf-drawer-text">
                        <strong class="skf-drawer-name">${prod.name}</strong>
                        <div class="skf-drawer-meta">
                          <span class="skf-meta-pill">${icon('clock', '', 10)} ${effectiveProdSec}s</span>
                          ${fuelPill}
                        </div>
                      </div>
                    </div>
                    <div class="skf-drawer-action">
                      ${isTierLocked ? `
                        <span class="skf-craft-btn is-tier-lock">
                          ${icon('lock', '', 11)} Stufe ${prod.minTier}
                        </span>
                      ` : `
                        <button type="button" class="btn-craft-product skf-craft-btn ${canCraft ? 'is-go' : (!hasFuelForProd ? 'is-fuel-lock' : 'is-disabled')}" data-prod="${prodId}" ${canCraft ? '' : 'disabled'} title="${disabledTitle}">
                          ${craftBtnLabel}
                        </button>
                      `}
                    </div>
                  </div>
                  <div class="skf-drawer-ingredients">
                    ${ingBadges}
                  </div>
                </div>
              `;
            }
            return prodsHtml;
          })()}
        </div>
      </div>
    `;

    // =====================================================================
    // GESAMT-KONSOLE: FESTES BRENNKAMMER-DOCK (LINKS) + PHYSISCHE REGISTER-TABS (RECHTS)
    // =====================================================================
    let html = `
      <div class="skf-deck">
        <!-- LINKS: FESTES BRENNKAMMER-DOCK (Immer sichtbar, Kupferrohre, Bullauge, Manometer) -->
        <aside class="skf-burner-dock ${flameStateClass}" aria-label="Brennkammer">
          <span class="skf-copper-bolt tl" aria-hidden="true"></span>
          <span class="skf-copper-bolt tr" aria-hidden="true"></span>
          <span class="skf-copper-bolt bl" aria-hidden="true"></span>
          <span class="skf-copper-bolt br" aria-hidden="true"></span>

          <!-- Kupfer-Druckrohre zur Maschinen-Sektion -->
          <div class="skf-pipe-bridge ${loadedCoal > 0 ? 'is-pressurized' : 'is-empty'}" aria-hidden="true">
            <span class="skf-pipe-flange"></span>
            <span class="skf-pipe-tube"></span>
            <span class="skf-pipe-flange"></span>
          </div>

          <div class="skf-dock-header">
            <span class="skf-dock-title">Brennkammer</span>
            <span class="skf-dock-status ${flameStateClass}">
              <span class="skf-led ${burnerLedClass}"></span>
              <span>${burnerStatusText}</span>
            </span>
          </div>

          <!-- Bullauge (Flamme hinter Gitter) & Analog-Manometer nebeneinander / kompakt -->
          <div class="skf-instruments-pair">
            <!-- Vergittertes Bullauge -->
            <button type="button" id="btn-porthole-stoke" class="skf-porthole ${flameStateClass}" ${availableCoal > 0 ? '' : 'disabled'} title="${availableCoal > 0 ? 'Bullauge — Tippen zum Nachlegen (+1 Kohle)' : 'Keine Kohle im Vorrat'}">
              <span class="skf-porthole-fire" aria-hidden="true">
                <span class="skf-flame-outer"></span>
                <span class="skf-flame-inner"></span>
              </span>
              <span class="skf-porthole-grate" aria-hidden="true"></span>
              <span class="skf-porthole-glass" aria-hidden="true"></span>
            </button>

            <!-- Rundes Analog-Manometer mit Overshoot-Zeiger -->
            <div class="skf-manometer" title="Kesseldruck: ${burnerPressureBar.toFixed(1)} bar">
              <svg viewBox="0 0 80 80" width="66" height="66" aria-hidden="true">
                <circle cx="40" cy="40" r="37" fill="#171412" stroke="#9A6438" stroke-width="3.5"/>
                <circle cx="40" cy="40" r="32" fill="#0B0D10" stroke="#3D2B1F" stroke-width="1.5"/>
                <!-- Skalenbögen -->
                <path d="M 16 54 A 28 28 0 1 1 64 54" fill="none" stroke="#334155" stroke-width="3.5" stroke-linecap="round"/>
                <path d="M 55 17 A 28 28 0 0 1 64 54" fill="none" stroke="#DC2626" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>
                <!-- Teilstriche -->
                <g stroke="#CBD5E1" stroke-width="1.3" opacity="0.75">
                  <line x1="40" y1="11" x2="40" y2="16"/>
                  <line x1="16" y1="26" x2="20" y2="29"/>
                  <line x1="64" y1="26" x2="60" y2="29"/>
                  <line x1="12" y1="44" x2="17" y2="44"/>
                  <line x1="68" y1="44" x2="63" y2="44"/>
                </g>
                <text x="40" y="62" text-anchor="middle" fill="#94A3B8" font-size="8.5" font-family="monospace" font-weight="700">BAR</text>
                <!-- Zeiger mit Overshoot -->
                <g class="skf-gauge-needle" style="transform: rotate(${manometerDeg}deg);">
                  <polygon points="40,14 42.3,43 37.7,43" fill="#FA9549"/>
                </g>
                <circle cx="40" cy="40" r="4.5" fill="#B47B48" stroke="#1E1510" stroke-width="1.2"/>
              </svg>
              <span class="skf-manometer-val">${burnerPressureBar.toFixed(1)} bar</span>
            </div>
          </div>

          <!-- Brennstoff-Anzeige (Metallplakette + Leuchtbalken) -->
          <div class="skf-fuel-plate ${loadedCoal === 0 ? 'is-empty' : ''}">
            <div class="skf-fuel-plate-top">
              <span class="skf-fuel-count">
                ${itemDisplayIcon('coal', 14)}
                <strong>${loadedCoal}×</strong>
              </span>
              <span class="skf-fuel-stock">Vorrat: ${availableCoal}×</span>
            </div>
            <div class="skf-fuel-bars" aria-hidden="true">
              ${Array.from({ length: 6 }).map((_, i) => `<span class="skf-fuel-seg ${loadedCoal === 0 ? (i === 0 ? 'is-warn' : '') : (i < fuelSegCount ? 'is-lit' : '')}"></span>`).join('')}
            </div>
          </div>

          <!-- Kohle-Einschubklappe (gleichmäßig große Knöpfe) -->
          <div class="skf-dock-actions ${availableCoal > 1 ? '' : 'is-single'}">
            <button type="button" id="btn-add-fuel-coal" class="skf-key-btn is-steel" ${availableCoal > 0 ? '' : 'disabled'} title="1x Kohle in die Brennkammer legen (${availableCoal}x verfügbar)">
              +1 Kohle
            </button>
            ${availableCoal > 1 ? `
              <button type="button" id="btn-add-fuel-all" class="skf-key-btn is-amber" title="Alle Kohle (${availableCoal}x) einfüllen">
                Alle (${availableCoal})
              </button>
            ` : ''}
          </div>

          <!-- Verteiler-Status (Synchronisierte Versorgung beider Maschinen) -->
          <div class="skf-feed-lines">
            <div class="skf-feed-row ${activeTab === 'smelt' ? 'is-focused' : ''}">
              <span class="skf-led ${hasSmeltFuel ? (isSmelting ? 'is-amber' : 'is-green') : 'is-red is-blink'}"></span>
              <span>Hochofen</span>
              <span class="skf-feed-req ${hasSmeltFuel ? 'is-ok' : 'is-low'}">${hasSmeltFuel ? 'OK' : 'LEER'}</span>
            </div>
            <div class="skf-feed-row ${activeTab === 'craft' ? 'is-focused' : ''}">
              <span class="skf-led ${hasCraftFuel ? (isCrafting ? 'is-amber' : 'is-green') : 'is-red is-blink'}"></span>
              <span>Fertigung</span>
              <span class="skf-feed-req ${hasCraftFuel ? 'is-ok' : 'is-low'}">${hasCraftFuel ? 'OK' : '< 2×'}</span>
            </div>
          </div>
        </aside>

        <!-- RECHTS: PHYSISCHE REGISTERKARTEN + AKTIVE MASCHINEN-FRONTPLATTE -->
        <section class="skf-machine-bay">
          <!-- Ausgabe-Schacht (nur falls fertige Waren liegen) -->
          ${finished.length > 0 ? (() => {
            const grouped = {};
            finished.forEach(item => {
              const itemKey = item.isProduct ? item.productId : ('bar_' + item.ore);
              if (!grouped[item.name]) grouped[item.name] = { count: 0, value: 0, itemKey };
              grouped[item.name].count++;
              grouped[item.name].value += item.value;
            });

            const finishedBadges = Object.entries(grouped).map(([name, data]) => `
                <span class="skf-output-chip">
                  ${itemDisplayIcon(data.itemKey, 13)}
                  <span>${data.count}× ${name}</span>
                </span>
              `).join('');

            return `
                <div class="skf-output-chute">
                  <div class="skf-output-head">
                    <span class="skf-output-title">
                      <span class="skf-led is-green"></span>
                      Ausgabe-Schacht (${finished.length})
                    </span>
                    <div class="skf-output-items">${finishedBadges}</div>
                  </div>
                  <button type="button" id="btn-transfer-to-storage" class="btn-3d-success skf-output-btn">
                    ${icon('warehouse', '', 14)}
                    <span>Waren ins Depot einlagern</span>
                  </button>
                </div>
              `;
          })() : ''}

          <!-- Physische Metall-Registerkarten (rasten bündig in die Frontplatte ein) -->
          <div class="skf-register-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${activeTab === 'smelt'}" class="skf-reg-tab is-furnace refinery-tab-btn ${activeTab === 'smelt' ? 'active' : ''}" data-refinery-tab="smelt">
              <span class="skf-tab-rivet" aria-hidden="true"></span>
              <span class="skf-led ${isSmelting ? 'is-amber' : (hasSmeltFuel ? 'is-green' : 'is-red is-blink')}"></span>
              ${icon('flame', '', 13)}
              <span>Hochofen</span>
              ${smeltQueue.length > 0 ? `<span class="skf-tab-count">${smeltQueue.length}</span>` : ''}
              <span class="skf-tab-rivet" aria-hidden="true"></span>
            </button>
            <button type="button" role="tab" aria-selected="${activeTab === 'craft'}" class="skf-reg-tab is-machine refinery-tab-btn ${activeTab === 'craft' ? 'active' : ''}" data-refinery-tab="craft">
              <span class="skf-tab-rivet" aria-hidden="true"></span>
              <span class="skf-led ${isCrafting ? 'is-amber' : (hasCraftFuel ? 'is-green' : 'is-red is-blink')}"></span>
              ${icon('anvil', '', 13)}
              <span>Fertigungsmaschine</span>
              ${craftQueue.length > 0 ? `<span class="skf-tab-count">${craftQueue.length}</span>` : ''}
              <span class="skf-tab-rivet" aria-hidden="true"></span>
            </button>
          </div>

          <!-- Aktive Maschinen-Frontplatte (Gusseisen ODER Gebürsteter Stahl) -->
          ${activeTab === 'craft' ? craftDisplayHtml : smeltDisplayHtml}
        </section>
      </div>
    `;

    container.innerHTML = html;
    refreshIcons(container);

    // Event Listener
    container.querySelectorAll('.refinery-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const nextTab = btn.getAttribute('data-refinery-tab');
        if (nextTab && nextTab !== this.activeRefineryTab) {
          this.activeRefineryTab = nextTab;
          if (soundFx.playMetalClack) soundFx.playMetalClack();
          else soundFx.playClick();
          this.renderRefineryModalBody();
        }
      };
    });

    const btnPortholeStoke = container.querySelector('#btn-porthole-stoke');
    if (btnPortholeStoke) {
      btnPortholeStoke.onclick = () => this.addFuelCoal(1);
    }

    const btnAddCoal = container.querySelector('#btn-add-fuel-coal');
    if (btnAddCoal) {
      btnAddCoal.onclick = () => this.addFuelCoal(1);
    }

    const btnAddCoalAll = container.querySelector('#btn-add-fuel-all');
    if (btnAddCoalAll) {
      btnAddCoalAll.onclick = () => this.addFuelCoal(9999);
    }

    const btnUpgradeMachine = container.querySelector('#btn-upgrade-machine');
    if (btnUpgradeMachine) {
      btnUpgradeMachine.onclick = () => this.upgradeRefineryMachine();
    }

    const btnBuySmeltSlot = container.querySelector('#btn-buy-smelt-slot');
    if (btnBuySmeltSlot) {
      btnBuySmeltSlot.onclick = () => this.buyRefinerySlot('smelt');
    }

    const btnBuyCraftSlot = container.querySelector('#btn-buy-craft-slot');
    if (btnBuyCraftSlot) {
      btnBuyCraftSlot.onclick = () => this.buyRefinerySlot('craft');
    }

    const btnTransfer = document.getElementById('btn-transfer-to-storage');
    if (btnTransfer) {
      btnTransfer.onclick = () => {
        this.transferFinishedToStorage();
      };
    }

    const btnCollect = document.getElementById('btn-collect-refined');
    if (btnCollect) {
      btnCollect.onclick = () => {
        this.collectRefinedIngots();
      };
    }

    const btnDepositAllOres = document.getElementById('btn-deposit-all-ores');
    if (btnDepositAllOres) {
      btnDepositAllOres.onclick = () => {
        this.depositAllOresToRefinery();
      };
    }

    container.querySelectorAll('.btn-craft-product').forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-prod');
        this.craftFactoryProduct(prodId);
      };
    });

    container.querySelectorAll('.btn-deposit-one').forEach(btn => {
      btn.onclick = () => {
        const oreKey = btn.getAttribute('data-ore');
        this.depositOreToRefinery(oreKey, 1);
      };
    });

    container.querySelectorAll('.btn-deposit-all-type').forEach(btn => {
      btn.onclick = () => {
        const oreKey = btn.getAttribute('data-ore');
        this.depositOreToRefinery(oreKey, 9999);
      };
    });

    container.querySelectorAll('.queue-accordion-toggle').forEach(btn => {
      btn.onclick = () => {
        const type = btn.getAttribute('data-queue-type');
        if (!this.refineryQueueExpanded) this.refineryQueueExpanded = { smelt: false, craft: false };
        this.refineryQueueExpanded[type] = !this.refineryQueueExpanded[type];
        soundFx.playClick();
        this.renderRefineryModalBody();
      };
    });

    container.querySelectorAll('.btn-queue-move').forEach(btn => {
      btn.onclick = () => {
        const type = btn.getAttribute('data-queue-type');
        const jobId = btn.getAttribute('data-job-id');
        const dir = Number(btn.getAttribute('data-dir')) || 0;
        this.moveRefineryQueueItem(type, jobId, dir);
      };
    });

    container.querySelectorAll('.btn-queue-cancel').forEach(btn => {
      btn.onclick = () => {
        const jobId = btn.getAttribute('data-job-id');
        this.cancelRefineryQueueItem(jobId);
      };
    });
  }

  renderRefineryQueueAccordion(type, typedQueue, activeSlots, totalMs) {
    const waiting = typedQueue.slice(activeSlots);
    if (waiting.length === 0) return '';
    if (!this.refineryQueueExpanded) this.refineryQueueExpanded = { smelt: false, craft: false };
    const isOpen = !!this.refineryQueueExpanded[type];

    const rowsHtml = isOpen ? `
      <div class="queue-accordion-list">
        ${waiting.map((job, idx) => {
          const iconKey = job.isProduct ? job.productId : ('bar_' + job.ore);
          const durSec = Math.round((job.durationMs || 0) / 1000);
          return `
            <div class="queue-item-row">
              <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                <span class="ind-mono" style="font-size: 10px; color: #6B7280; width: 20px; flex-shrink: 0;">#${idx + 1}</span>
                ${itemDisplayIcon(iconKey, 16)}
                <span style="font-size: 12px; font-weight: 600; color: #F3F4F6; white-space: normal; line-height: 1.25;">${job.name}</span>
                <span class="ind-mono" style="font-size: 10px; color: #8E95A0; flex-shrink: 0;">${durSec}s</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
                <button class="queue-ctrl-btn btn-queue-move" data-queue-type="${type}" data-job-id="${job.id}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="Nach oben verschieben">
                  ${icon('chevron-up', '', 13)}
                </button>
                <button class="queue-ctrl-btn btn-queue-move" data-queue-type="${type}" data-job-id="${job.id}" data-dir="1" ${idx === waiting.length - 1 ? 'disabled' : ''} title="Nach unten verschieben">
                  ${icon('chevron-down', '', 13)}
                </button>
                <button class="queue-ctrl-btn danger btn-queue-cancel" data-job-id="${job.id}" title="Auftrag abbrechen &amp; Material erstatten">
                  ${icon('x', '', 13)}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      <div class="queue-accordion">
        <button type="button" class="queue-accordion-toggle" data-queue-type="${type}">
          <span style="display: inline-flex; align-items: center; gap: 7px;">
            ${icon('list-ordered', '', 13)}
            <span class="queue-count-badge">+${waiting.length}</span>
            <span style="color: #CBD5E1; font-weight: 600;">in Warteschlange</span>
            <span style="display: inline-flex; color: #8E95A0;">${icon(isOpen ? 'chevron-up' : 'chevron-down', '', 14)}</span>
          </span>
          <span class="ind-mono" style="font-size: 12px; font-weight: 700; color: var(--color-primary);">
            ${this.formatRefineryClock(totalMs)}
          </span>
        </button>
        ${rowsHtml}
      </div>
    `;
  }

  moveRefineryQueueItem(type, jobId, delta) {
    if (!this.refinery?.queue || !delta) return;
    const isCraft = type === 'craft';
    const slots = Math.max(1, Math.min(3, Number(isCraft ? this.refinery.craftSlots : this.refinery.smeltSlots) || 1));

    // Indizes aller wartenden Jobs dieses Typs im Gesamt-Queue-Array ermitteln
    const matchingIndices = [];
    this.refinery.queue.forEach((item, i) => {
      if (Boolean(item.isProduct) === isCraft) matchingIndices.push(i);
    });
    const waitingIndices = matchingIndices.slice(slots);
    const pos = waitingIndices.findIndex(qIdx => this.refinery.queue[qIdx]?.id === jobId);
    const targetPos = pos + delta;
    if (pos < 0 || targetPos < 0 || targetPos >= waitingIndices.length) return;

    const a = waitingIndices[pos];
    const b = waitingIndices[targetPos];
    const tmp = this.refinery.queue[a];
    this.refinery.queue[a] = this.refinery.queue[b];
    this.refinery.queue[b] = tmp;

    soundFx.playClick();
    this.renderRefineryModalBody();
  }

  cancelRefineryQueueItem(jobId) {
    if (!this.refinery?.queue) return;
    const idx = this.refinery.queue.findIndex(item => item.id === jobId);
    if (idx < 0) return;

    const [removed] = this.refinery.queue.splice(idx, 1);
    if (!this.depot) this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    if (!this.depot.ores) this.depot.ores = {};
    if (!this.depot.products) this.depot.products = {};

    if (removed.isProduct) {
      const prod = FACTORY_PRODUCTS[removed.productId];
      if (prod) {
        const fuelRefund = prod.fuelCoal ?? 2;
        this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + fuelRefund;
        for (const [matKey, count] of Object.entries(prod.recipe || {})) {
          if (matKey.startsWith('bar_') || FACTORY_PRODUCTS[matKey]) {
            this.depot.products[matKey] = (this.depot.products[matKey] || 0) + count;
          } else {
            this.depot.ores[matKey] = (this.depot.ores[matKey] || 0) + count;
          }
        }
      }
    } else if (removed.ore) {
      this.refinery.fuelCoal = (this.refinery.fuelCoal || 0) + 1;
      if (!this.player.isCargoFull) {
        this.player.cargo.push(removed.ore);
      } else {
        this.depot.ores[removed.ore] = (this.depot.ores[removed.ore] || 0) + 1;
      }
    }

    soundFx.playClick();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `Auftrag "${removed.name}" aus Warteschlange entfernt (Material & Kohle erstattet).`);
  }

  getAvailableMaterialCount(matKey) {
    const inCargo = (this.player.cargo || []).filter(item => item === matKey).length;
    const inDepotProducts = this.depot?.products?.[matKey] || 0;
    const inPlayerProducts = this.player?.factoryProducts?.[matKey] || 0;
    const inDepotBars = this.depot?.bars?.[matKey] || 0;
    const inDepotOres = this.depot?.ores?.[matKey] || 0;
    return inCargo + inDepotProducts + inPlayerProducts + inDepotBars + inDepotOres;
  }

  consumeSingleMaterial(matKey) {
    // 1. Aus player.cargo
    const cargoIdx = this.player.cargo.indexOf(matKey);
    if (cargoIdx !== -1) {
      this.player.cargo.splice(cargoIdx, 1);
      return true;
    }
    // 2. Aus depot.products (Standard-Lagerort für Schmelzofen-Barren)
    if (this.depot?.products?.[matKey] > 0) {
      this.depot.products[matKey]--;
      return true;
    }
    // 3. Aus player.factoryProducts
    if (this.player.factoryProducts?.[matKey] > 0) {
      this.player.factoryProducts[matKey]--;
      return true;
    }
    // 4. Aus depot.bars (falls vorhanden)
    if (this.depot?.bars?.[matKey] > 0) {
      this.depot.bars[matKey]--;
      return true;
    }
    // 5. Aus depot.ores (Fallback)
    if (this.depot?.ores?.[matKey] > 0) {
      this.depot.ores[matKey]--;
      return true;
    }
    return false;
  }

  consumeSingleOre(oreKey) {
    return this.consumeSingleMaterial(oreKey);
  }

  craftFactoryProduct(productId) {
    const prod = FACTORY_PRODUCTS[productId];
    if (!prod) return;

    const currentTier = this.refinery.machineTier || 1;
    if (prod.minTier && prod.minTier > currentTier) {
      this.scene.events.emit('notify', `🔒 Industrie-Maschine Stufe ${prod.minTier} erforderlich! (Aktuell: Stufe ${currentTier})`);
      return;
    }

    const fuelNeeded = prod.fuelCoal ?? 2;
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel < fuelNeeded) {
      this.scene.events.emit('notify', `⚠️ Brennkammer benötigt ${fuelNeeded}x Kohle! Bitte erst links in der Brennkammer nachlegen.`);
      return;
    }

    for (const [matKey, needed] of Object.entries(prod.recipe)) {
      const have = this.getAvailableMaterialCount(matKey);
      if (have < needed) {
        const isBar = matKey.startsWith('bar_');
        const rawKey = isBar ? matKey.replace('bar_', '') : matKey;
        const matName = isBar ? getRefinedOreName(rawKey) : (ORE_DATA[rawKey]?.name || matKey);
        this.scene.events.emit('notify', `Nicht genug ${matName}! Erze müssen erst im Schmelzofen zu Barren verarbeitet werden.`);
        return;
      }
    }

    // 1. Rezept-Materialien verbrauchen
    for (const [matKey, needed] of Object.entries(prod.recipe)) {
      for (let i = 0; i < needed; i++) {
        this.consumeSingleMaterial(matKey);
      }
    }

    // 2. Brennkammer-Brennstoff verbrauchen
    this.refinery.fuelCoal = Math.max(0, (this.refinery.fuelCoal || 0) - fuelNeeded);

    const durationMs = getFactoryProductDurationMs(prod.id, this.refinery?.machineTier || 1);
    this.refinery.queue.push({
      id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
      isProduct: true,
      productId: prod.id,
      name: prod.name,
      durationMs,
      remainingMs: durationMs,
      value: prod.value
    });

    soundFx.playFurnace();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `Fertigung von "${prod.name}" gestartet!`);
  }

  transferFinishedToStorage() {
    if (!this.refinery.finished || this.refinery.finished.length === 0) return;
    if (!this.depot) {
      this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    }
    if (!this.depot.ores) this.depot.ores = {};
    if (!this.depot.products) this.depot.products = {};

    const depotCap = this.getDepotCapacity();
    let currentDepotCount = this.getDepotTotalCount();
    let freeCapacity = Math.max(0, depotCap - currentDepotCount);

    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${depotCap}/${depotCap})! Bitte Lagerkapazität im Depot ausbauen.`);
      return;
    }

    const remainingFinished = [];
    let transferredBars = 0;
    let transferredProducts = 0;

    for (const item of this.refinery.finished) {
      if (freeCapacity > 0) {
        if (item.isProduct && item.productId) {
          this.depot.products[item.productId] = (this.depot.products[item.productId] || 0) + 1;
          transferredProducts++;
          freeCapacity--;
        } else if (item.ore) {
          const barKey = 'bar_' + item.ore;
          this.depot.products[barKey] = (this.depot.products[barKey] || 0) + 1;
          transferredBars++;
          freeCapacity--;
        }
      } else {
        remainingFinished.push(item);
      }
    }

    this.refinery.finished = remainingFinished;
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();

    const totalTransferred = transferredBars + transferredProducts;
    if (totalTransferred > 0) {
      let msg = `📦 ${totalTransferred}x Waren direkt ins Depot eingelagert!`;
      if (remainingFinished.length > 0) {
        msg += ` (${remainingFinished.length}x verbleiben in der Fabrik - Depot voll)`;
      }
      this.scene.events.emit('notify', msg);
    }
  }

  depositOreToRefinery(oreKey, count = 1) {
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel <= 0) {
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst links Kohle nachlegen.');
      return;
    }

    const availableTarget = (this.player.cargo.filter(k => k === oreKey).length) + (this.depot?.ores?.[oreKey] || 0);
    const toSmelt = Math.min(count, availableTarget, loadedFuel);
    if (toSmelt <= 0) {
      this.scene.events.emit('notify', `Kein ${ORE_DATA[oreKey]?.name || oreKey} zum Einschmelzen vorhanden.`);
      return;
    }

    for (let i = 0; i < toSmelt; i++) {
      this.consumeSingleOre(oreKey);
      this.refinery.fuelCoal--;
      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.machineTier || 1);
      const netVal = getRefinedOreNetValue(oreKey);
      this.refinery.queue.push({
        id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        ore: oreKey,
        name: getRefinedOreName(oreKey),
        durationMs,
        remainingMs: durationMs,
        value: netVal
      });
    }

    soundFx.playFurnace();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    const oreDisplayName = oreKey === 'coal' ? 'Kohle-Brikett' : (ORE_DATA[oreKey]?.name || oreKey);
    this.scene.events.emit('notify', `${toSmelt}x ${oreDisplayName} im Ofen (${toSmelt}x Kohle aus Brennkammer verbraucht).`);
  }

  depositAllOresToRefinery() {
    const loadedFuel = this.refinery.fuelCoal || 0;
    if (loadedFuel <= 0) {
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst links Kohle nachlegen.');
      return;
    }

    // Liste aller Erze sammeln (Fracht + Depot)
    const cargoCopy = [...this.player.cargo];
    const depotOres = this.depot?.ores || {};
    const depotList = [];
    for (const [oreKey, count] of Object.entries(depotOres)) {
      for (let i = 0; i < count; i++) {
        depotList.push(oreKey);
      }
    }

    const allOres = [...cargoCopy, ...depotList];
    // Kohle zuletzt, damit wertvollere Erze Vorrang bei der Schmelze haben
    allOres.sort((a, b) => (a === 'coal' ? 1 : 0) - (b === 'coal' ? 1 : 0));

    let smelted = 0;
    for (const oreKey of allOres) {
      if ((this.refinery.fuelCoal || 0) <= 0) break;

      const consumed = this.consumeSingleOre(oreKey);
      if (!consumed) continue;

      this.refinery.fuelCoal--;

      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.machineTier || 1);
      const netVal = getRefinedOreNetValue(oreKey);
      this.refinery.queue.push({
        id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        ore: oreKey,
        name: getRefinedOreName(oreKey),
        durationMs,
        remainingMs: durationMs,
        value: netVal
      });
      smelted++;
    }

    if (smelted > 0) {
      soundFx.playFurnace();
      this.renderRefineryModalBody();
      if (this.scene.hud) this.scene.hud.update();
      this.scene.events.emit('notify', `${smelted} Erze in den Schmelzofen gegeben (${smelted}x Kohle aus Brennkammer verbraucht)!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze zum Einschmelzen vorhanden.');
    }
  }

  // Alias-Methoden für Abwärtskompatibilität
  depositAllCargoToRefinery() {
    this.depositAllOresToRefinery();
  }

  depositAllDepotToRefinery() {
    this.depositAllOresToRefinery();
  }

  collectRefinedIngots() {
    const totalGain = this.refinery.finished.reduce((sum, item) => sum + item.value, 0);
    const count = this.refinery.finished.length;
    if (count === 0) return;

    this.player.cash += totalGain;
    this.refinery.finished = [];
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🔥 ${count} Einheiten direkt verkauft für +€${totalGain}!`);
  }
}

export function applyRefineryModalMixin(BaseSystemClass) {
  const descs = Object.getOwnPropertyDescriptors(_RefineryModalMixin.prototype);
  delete descs.constructor;
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
