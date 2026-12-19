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

    soundFx.playClick();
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

    const hasSmeltFuel = loadedCoal >= 1;
    const hasCraftFuel = loadedCoal >= 2;
    if (!this.activeRefineryTab) this.activeRefineryTab = 'smelt';
    const activeTab = this.activeRefineryTab;

    const smeltDisplayHtml = `
      <div class="plc-display-header">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="plc-led ${isSmelting ? 'is-amber' : (hasSmeltFuel ? 'is-green' : 'is-red')}"></span>
          <span class="ind-section-title" style="color: #F8FAFC;">
            ${icon('flame', isSmelting ? 'flame-anim' : '', 14)} Hochofen
          </span>
          ${nextSmeltSlot ? `
            <button id="btn-buy-smelt-slot" class="btn-action refinery-header-btn" ${canAffordSmeltSlot ? '' : 'disabled'} title="${nextSmeltSlot.desc}">
              ${icon('plus-circle', '', 11)} + Kammer ${nextSmeltSlot.slot} &bull; €${nextSmeltSlot.cost.toLocaleString('de-DE')}
            </button>
          ` : `
            <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: #10B981; border: 1px solid rgba(16, 185, 129, 0.35); padding: 2px 6px; border-radius: 2px;">MAX 3/3</span>
          `}
        </div>
        <span class="ind-mono" style="background: #12151B; border: 1px solid ${hasSmeltFuel ? 'rgba(255, 255, 255, 0.14)' : 'rgba(239, 68, 68, 0.5)'}; color: ${hasSmeltFuel ? '#E5E7EB' : '#EF4444'}; padding: 2px 8px; border-radius: 2px; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;" title="Brennstoffverbrauch: 1x Kohle pro Barren">
          ${itemDisplayIcon('coal', 12)} 1× Kohle / Barren
        </span>
      </div>

      <!-- 3 Brennkammer-Anzeigen im Display -->
      <div class="furnace-chambers-grid">
        ${Array.from({ length: 3 }).map((_, idx) => {
          const isUnlocked = idx < smeltSlots;
          const active = isUnlocked ? smeltQueue[idx] : null;
          const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
          if (!isUnlocked) {
            return `
              <div class="furnace-chamber locked">
                <span class="slot-index-tag">K-0${idx + 1}</span>
                <div class="slot-radial-ring" style="--pct: 0%;">
                  <div class="slot-radial-inner" style="color: #555C68;">
                    ${icon('lock', '', 14)}
                  </div>
                </div>
                <span class="slot-item-label" style="color: #6B7280; font-size: 10.5px;">Gesperrt</span>
              </div>
            `;
          }
          return `
            <div class="furnace-chamber ${active ? 'active' : ''}">
              <span class="slot-index-tag">K-0${idx + 1}</span>
              <span id="smelt-timer-${idx}" class="slot-timer-tag">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
              <div id="smelt-ring-${idx}" class="slot-radial-ring" style="--pct: ${pct}%;">
                <div class="slot-radial-inner">
                  ${active ? itemDisplayIcon('bar_' + active.ore, 20) : `<span style="color: ${hasSmeltFuel ? '#8E95A0' : '#EF4444'}; opacity: 0.65;">${icon('flame', '', 16)}</span>`}
                </div>
              </div>
              <span class="slot-item-label" style="font-size: 10.5px; color: ${active ? '#F3F4F6' : 'var(--text-muted)'};">
                ${active ? active.name : (hasSmeltFuel ? 'Bereit' : 'Keine Kohle')}
              </span>
            </div>
          `;
        }).join('')}
      </div>

      ${this.renderRefineryQueueAccordion('smelt', smeltQueue, smeltSlots, totalSmeltMs)}

      <!-- Roherz-Bedienfelder -->
      ${(() => {
        const totalCargoOres = cargo.length;
        const totalDepotOres = Object.values(this.depot?.ores || {}).reduce((s, v) => s + v, 0);
        const totalAvailableOres = totalCargoOres + totalDepotOres;

        if (totalAvailableOres === 0) {
          return `
            <div style="color: var(--text-muted); font-size: 11.5px; text-align: center; padding: 14px 0; border: 1px dashed rgba(255,255,255,0.1); border-radius: 4px; background: rgba(0,0,0,0.22);">
              Keine Roherze im Frachtraum oder Depot vorhanden.
            </div>
          `;
        }

        const canSmeltAny = loadedCoal > 0 && totalAvailableOres > 0;
        let oresHtml = `
          <button id="btn-deposit-all-ores" class="btn-buy" ${canSmeltAny ? '' : 'disabled'} style="width: 100%; height: 34px; border-radius: 4px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 2px 0 #090B0E;">
            ${icon('flame', '', 13)}
            <span>Alle Erze schmelzen (${Math.min(totalAvailableOres, loadedCoal)} / ${totalAvailableOres})</span>
          </button>
          <div class="smelt-ore-grid">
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
            <div class="smelt-ore-tile" style="border-radius: 4px; background: linear-gradient(180deg, #171B22 0%, #111419 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.06);">
              <span class="smelt-ore-qty">${totalThisOre}x</span>
              <span class="smelt-ore-dur">${effectiveDurSec}s</span>
              <div style="margin-top: 14px; display: flex; align-items: center; gap: 5px;">
                ${itemDisplayIcon(oreKey, 20)}
                <span style="color: var(--color-primary); font-size: 10px; font-weight: 700;">›</span>
                ${itemDisplayIcon('bar_' + oreKey, 18)}
              </div>
              <span class="slot-item-label">${oreName}</span>
              <div class="smelt-ore-actions">
                <button class="btn-deposit-one btn-3d-secondary" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>+1</button>
                <button class="btn-deposit-all-type btn-action" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>Alle</button>
              </div>
            </div>
          `;
        }
        oresHtml += `</div>`;
        return oresHtml;
      })()}
    `;

    const craftDisplayHtml = `
      <div class="plc-display-header">
        <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
          <span class="plc-led ${isCrafting ? 'is-amber' : (hasCraftFuel ? 'is-green' : 'is-red')}"></span>
          <span class="ind-section-title" style="color: #F8FAFC;">
            ${icon('anvil', isCrafting ? 'craft-icon-active' : '', 14)} Industriemaschine
          </span>
          <span class="ind-mono" style="font-size: 10.5px; color: var(--color-primary); font-weight: 700; background: var(--color-primary-dim); border: 1px solid rgba(250, 149, 73, 0.35); padding: 2px 7px; border-radius: 2px;">LVL ${currentTier}</span>
          ${currentTierData.speedBonus > 0 ? `
            <span class="ind-mono" style="font-size: 10px; color: #10B981; font-weight: 700; border: 1px solid rgba(16, 185, 129, 0.35); padding: 2px 6px; border-radius: 2px;">-${currentTierData.speedBonus}% ZEIT</span>
          ` : ''}
          ${nextTierData ? `
            <button id="btn-upgrade-machine" class="btn-buy refinery-header-btn" ${canAffordUpgrade ? '' : 'disabled'} title="Schnellere Herstellungszeit & tiefere Rezepte: ${nextTierData.desc}">
              ${icon('chevrons-up', '', 11)} Lvl ${nextTierData.tier} &bull; €${nextTierData.costCash.toLocaleString('de-DE')}
            </button>
          ` : ''}
          ${nextCraftSlot ? `
            <button id="btn-buy-craft-slot" class="btn-action refinery-header-btn" ${canAffordCraftSlot ? '' : 'disabled'} title="${nextCraftSlot.desc}">
              ${icon('plus-circle', '', 11)} + Slot ${nextCraftSlot.slot} &bull; €${nextCraftSlot.cost.toLocaleString('de-DE')}
            </button>
          ` : `
            <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: #10B981; border: 1px solid rgba(16, 185, 129, 0.35); padding: 2px 6px; border-radius: 2px;">MAX 3/3</span>
          `}
        </div>
        <span class="ind-mono" style="background: #12151B; border: 1px solid ${hasCraftFuel ? 'rgba(255, 255, 255, 0.14)' : 'rgba(239, 68, 68, 0.5)'}; color: ${hasCraftFuel ? '#E5E7EB' : '#EF4444'}; padding: 2px 8px; border-radius: 2px; font-size: 10px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;" title="Brennstoffverbrauch für Handelsgüter: 2x Kohle (Bauteile: 0x Kohle)">
          ${itemDisplayIcon('coal', 12)} 2× Kohle / Stück
        </span>
      </div>

      <!-- 3 Fertigungs-Slot-Anzeigen im Display -->
      <div class="factory-slots-grid">
        ${Array.from({ length: 3 }).map((_, idx) => {
          const isUnlocked = idx < craftSlots;
          const active = isUnlocked ? craftQueue[idx] : null;
          const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
          if (!isUnlocked) {
            return `
              <div class="factory-slot-tile locked">
                <span class="slot-index-tag">M-0${idx + 1}</span>
                <div class="slot-radial-ring" style="--pct: 0%;">
                  <div class="slot-radial-inner" style="color: #555C68;">
                    ${icon('lock', '', 16)}
                  </div>
                </div>
                <span class="slot-item-label" style="color: #555C68;">Gesperrt</span>
              </div>
            `;
          }
          return `
            <div class="factory-slot-tile ${active ? 'active' : ''}">
              <span class="slot-index-tag">M-0${idx + 1}</span>
              <span id="craft-timer-${idx}" class="slot-timer-tag">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
              <div id="craft-ring-${idx}" class="slot-radial-ring" style="--pct: ${pct}%;">
                <div class="slot-radial-inner">
                  ${active ? itemDisplayIcon(active.productId, 22) : `<span style="color: #8E95A0; opacity: 0.6;">${icon('anvil', '', 18)}</span>`}
                </div>
              </div>
              <span class="slot-item-label" style="color: ${active ? '#F3F4F6' : 'var(--text-muted)'};">
                ${active ? active.name : 'Standby'}
              </span>
            </div>
          `;
        }).join('')}
      </div>

      ${this.renderRefineryQueueAccordion('craft', craftQueue, craftSlots, totalCraftMs)}

      <!-- Produkt-Rezept-Module -->
      <div style="display: flex; flex-direction: column; gap: 8px;">
        ${(() => {
          const visibleFactoryProducts = Object.entries(FACTORY_PRODUCTS).filter(([, prod]) => {
            return Object.keys(prod.recipe).every(matKey => {
              const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
              return this.player.isOreDiscovered(rawKey);
            });
          });

          if (visibleFactoryProducts.length === 0) {
            return `
              <div style="text-align: center; padding: 16px; color: #94a3b8; font-size: 11.5px; background: rgba(0,0,0,0.25); border: 1px dashed rgba(255,255,255,0.1); border-radius: 4px;">
                Noch keine Industrie-Rezepte verfügbar. Entdecke neue Erzadern im Schacht und schmelze Barren im Hochofen!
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
              return `<span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 3px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${itemDisplayIcon(matKey, 12)} ${need}× ${ingName} <span style="font-size: 9.5px; opacity: 0.85; font-variant-numeric: tabular-nums;">(${have}/${need})</span></span>`;
            }).join('');

            const canCraft = !isTierLocked && hasFuelForProd && hasAllMaterials;
            const effectiveProdMs = getFactoryProductDurationMs(prodId, currentTier);
            const effectiveProdSec = (effectiveProdMs / 1000) < 10 && (effectiveProdMs % 1000 !== 0)
              ? (effectiveProdMs / 1000).toFixed(1)
              : Math.round(effectiveProdMs / 1000);

            const fuelPill = prodFuel > 0
              ? `<span style="background: ${hasFuelForProd ? 'rgba(255,255,255,0.06)' : 'rgba(239, 68, 68, 0.14)'}; border: 1px solid ${hasFuelForProd ? 'rgba(255,255,255,0.12)' : 'rgba(239, 68, 68, 0.4)'}; color: ${hasFuelForProd ? '#cbd5e1' : '#f87171'}; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 3px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;">${itemDisplayIcon('coal', 11)} ${prodFuel}× Kohle</span>`
              : `<span style="background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.3); color: #34d399; font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 3px; white-space: nowrap;">Ohne Kohle</span>`;

            const disabledTitle = !hasFuelForProd
              ? `Feuerraum benötigt ${prodFuel}× Kohle (oben einfüllen)`
              : (!hasAllMaterials ? 'Materialien (Barren/Erze) fehlen noch' : 'Produkt herstellen');

            prodsHtml += `
              <div style="background: linear-gradient(180deg, #161A21 0%, #101318 100%); border: 1px solid ${isTierLocked ? 'rgba(245, 158, 11, 0.25)' : (canCraft ? 'rgba(250, 149, 73, 0.35)' : 'rgba(255,255,255,0.08)')}; border-radius: 4px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); opacity: ${isTierLocked ? '0.78' : '1'};">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                  <div style="display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1;">
                    <span style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; background: #0B0E13; border: 1px solid rgba(250, 149, 73, 0.3); border-radius: 4px; flex-shrink: 0; color: #FA9549; box-shadow: inset 0 2px 5px rgba(0,0,0,0.8);">
                      ${itemDisplayIcon(prodId, 18)}
                    </span>
                    <div style="display: flex; flex-direction: column; gap: 3px; min-width: 0;">
                      <strong style="color: #f8fafc; font-size: 13px; line-height: 1.2;">${prod.name}</strong>
                      <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                        <span style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); padding: 1px 6px; border-radius: 3px; font-size: 10px; color: #94a3b8; font-weight: 600; display: inline-flex; align-items: center; gap: 3px; font-variant-numeric: tabular-nums;">
                          ${icon('clock', '', 10)} ${effectiveProdSec}s
                        </span>
                        ${fuelPill}
                      </div>
                    </div>
                  </div>
                  <div style="flex-shrink: 0;">
                    ${isTierLocked ? `
                      <span class="refinery-craft-lock" style="color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.4);">
                        ${icon('lock', '', 11)} Stufe ${prod.minTier}
                      </span>
                    ` : `
                      <button type="button" class="btn-craft-product btn-buy refinery-craft-btn" data-prod="${prodId}" ${canCraft ? '' : 'disabled'} title="${disabledTitle}">
                        ${icon('hammer', '', 13)} Herstellen
                      </button>
                    `}
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.05);">
                  ${ingBadges}
                </div>
              </div>
            `;
          }
          return prodsHtml;
        })()}
      </div>
    `;

    const isRunningAny = isSmelting || isCrafting;
    const fuelLedCount = Math.min(5, Math.ceil(loadedCoal / 3));
    const statusLedClass = loadedCoal === 0 ? 'is-red' : (isRunningAny ? 'is-amber' : 'is-green');
    const statusLabel = loadedCoal === 0 ? 'BRENNSTOFF LEER' : (isRunningAny ? 'PRODUKTION AKTIV' : 'SYSTEM BEREIT');

    let html = `
      <div class="plc-console">
        <span class="plc-screw tl" aria-hidden="true"></span>
        <span class="plc-screw tr" aria-hidden="true"></span>
        <span class="plc-screw bl" aria-hidden="true"></span>
        <span class="plc-screw br" aria-hidden="true"></span>

        <!-- TYPENSCHILD / STATUSLEISTE DES LEITSTANDS -->
        <div class="plc-nameplate">
          <span class="plc-brand-badge">
            <span class="furnace-vents" aria-hidden="true"><span></span><span></span><span></span></span>
            <span>Fabrik-Leitstand · MK-${currentTier}</span>
          </span>
          <span class="ind-mono" style="display: inline-flex; align-items: center; gap: 6px; font-size: 9.5px; font-weight: 800; letter-spacing: 0.08em; color: ${loadedCoal === 0 ? '#FCA5A5' : (isRunningAny ? '#FDBA74' : '#6EE7B7')};">
            <span class="plc-led ${statusLedClass}"></span>
            <span>${statusLabel}</span>
          </span>
        </div>

        <!-- OBERE HARDWARE-BEDIENLEISTE: GERÄTE-WAHLSCHALTER & BRENNSTOFF-KESSEL -->
        <div class="plc-control-bar">
          <!-- Links: Taktile Maschinen-Wahlschalter -->
          <div class="plc-bezel-module">
            <div class="plc-module-caption">
              <span>Anlagen-Wahlschalter</span>
              <span>${activeTab === 'craft' ? 'CH-02' : 'CH-01'}</span>
            </div>
            <div class="plc-switch-grid">
              <button type="button" class="plc-machine-switch refinery-tab-btn ${activeTab === 'smelt' ? 'active' : ''}" data-refinery-tab="smelt">
                <span class="plc-led ${isSmelting ? 'is-amber' : (activeTab === 'smelt' ? 'is-green' : '')}"></span>
                ${icon('flame', '', 13)}
                <span>Hochofen</span>
                ${smeltQueue.length > 0 ? `<span class="plc-switch-count">${smeltQueue.length}</span>` : ''}
              </button>
              <button type="button" class="plc-machine-switch refinery-tab-btn ${activeTab === 'craft' ? 'active' : ''}" data-refinery-tab="craft">
                <span class="plc-led ${isCrafting ? 'is-amber' : (activeTab === 'craft' ? 'is-green' : '')}"></span>
                ${icon('anvil', '', 13)}
                <span>Maschine</span>
                ${craftQueue.length > 0 ? `<span class="plc-switch-count">${craftQueue.length}</span>` : ''}
              </button>
            </div>
          </div>

          <!-- Rechts: Integrierte Kohle-Feuerraum-Steuerung -->
          <div class="plc-bezel-module ${loadedCoal > 0 ? 'has-fuel' : ''}">
            <div class="plc-module-caption">
              <span>Feuerraum-Kessel</span>
              <span>Vorrat: ${availableCoal}×</span>
            </div>
            <div class="plc-fuel-row">
              <div class="plc-fuel-readout">
                <div class="plc-fuel-hearth">
                  ${itemDisplayIcon('coal', 16)}
                </div>
                <div style="display: flex; flex-direction: column; min-width: 0; flex: 1;">
                  <span class="ind-mono" style="font-size: 12px; font-weight: 800; color: ${loadedCoal > 0 ? '#FA9549' : '#EF4444'}; line-height: 1.1; white-space: nowrap;">
                    ${loadedCoal}× Kohle
                  </span>
                  <div class="plc-fuel-segments" aria-hidden="true">
                    ${Array.from({ length: 5 }).map((_, i) => `<span class="plc-fuel-seg ${loadedCoal === 0 ? (i === 0 ? 'warn' : '') : (i < fuelLedCount ? 'lit' : '')}"></span>`).join('')}
                  </div>
                </div>
              </div>
              <div class="refinery-firebox-actions ${availableCoal > 1 ? '' : 'is-single'}">
                <button id="btn-add-fuel-coal" class="btn-3d-secondary" ${availableCoal > 0 ? '' : 'disabled'} title="1x Kohle in den Feuerraum laden (${availableCoal}x verfügbar)">
                  +1
                </button>
                ${availableCoal > 1 ? `
                  <button id="btn-add-fuel-all" class="btn-buy" title="Alle Kohle (${availableCoal}x) einfüllen">
                    Alle
                  </button>
                ` : ''}
              </div>
            </div>
          </div>
        </div>

        <!-- AUSGABE-SCHACHT (FALLS FERTIGE WAREN VORHANDEN) -->
        ${finished.length > 0 ? (() => {
          const grouped = {};
          finished.forEach(item => {
            const itemKey = item.isProduct ? item.productId : ('bar_' + item.ore);
            if (!grouped[item.name]) grouped[item.name] = { count: 0, value: 0, itemKey };
            grouped[item.name].count++;
            grouped[item.name].value += item.value;
          });

          const finishedBadges = Object.entries(grouped).map(([name, data]) => `
              <span class="ind-mono" style="background: #0D1210; border: 1px solid rgba(16, 185, 129, 0.45); padding: 4px 9px; border-radius: 3px; font-size: 11px; color: #A7F3D0; font-weight: 700; display: inline-flex; align-items: center; gap: 6px;">
                ${itemDisplayIcon(data.itemKey, 13)}
                <span>${data.count}x ${name}</span>
              </span>
            `).join('');

          return `
              <div class="plc-output-tray">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <span class="ind-section-title" style="color: #10B981;">
                    <span class="plc-led is-green"></span>
                    Ausgabe-Schacht (${finished.length})
                  </span>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                  ${finishedBadges}
                </div>
                <button id="btn-transfer-to-storage" class="btn-3d-success" style="height: 34px; width: 100%; border-radius: 4px;">
                  ${icon('warehouse', '', 14)}
                  <span>Waren ins Depot einlagern</span>
                </button>
              </div>
            `;
        })() : ''}

        <!-- EINGELASSENES MASCHINEN-DISPLAY -->
        <div class="plc-display-frame">
          ${activeTab === 'craft' ? craftDisplayHtml : smeltDisplayHtml}
        </div>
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
          soundFx.playClick();
          this.renderRefineryModalBody();
        }
      };
    });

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
      this.scene.events.emit('notify', `⚠️ Brennkammer benötigt ${fuelNeeded}x Kohle! Bitte erst oben in die Brennkammer einfüllen.`);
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
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst oben rechts Kohle mit dem Button einfüllen.');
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
      this.scene.events.emit('notify', '⚠️ Brennkammer ist leer! Bitte erst oben rechts Kohle mit dem Button einfüllen.');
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
