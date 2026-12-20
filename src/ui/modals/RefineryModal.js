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
  MARS_GEOLOGIST_QUESTS, MARS_DEPOT_TIERS, REFINERY_FURNACE_TIERS, REFINERY_MACHINE_TIERS, REFINERY_SLOT_UPGRADES,
  FACTORY_PRODUCTS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS,
  getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS
} from "../../config/baseConfig.js";

class _RefineryModalMixin {
  sanitizeRefineryQueue() {
    if (!this.refinery?.queue || this.refinery.queue.length === 0) return;
    const fTier = this.refinery.furnaceTier || 1;
    const mTier = this.refinery.machineTier || 1;
    this.refinery.queue.forEach(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, mTier)
        : getRefinerySmeltDurationMs(item.ore, fTier);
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
      furnaceTier: typeof this.refinery.furnaceTier === 'number' ? this.refinery.furnaceTier : 1,
      machineTier: typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1,
      smeltSlots: Math.max(1, Math.min(3, Number(this.refinery.smeltSlots) || 1)),
      craftSlots: Math.max(1, Math.min(3, Number(this.refinery.craftSlots) || 1))
    };
  }

  loadRefinerySaveData(savedData) {
    if (!savedData) return;
    this.refinery.fuelCoal = typeof savedData.fuelCoal === 'number' ? savedData.fuelCoal : 0;
    this.refinery.machineTier = typeof savedData.machineTier === 'number' ? savedData.machineTier : 1;
    // Migration bestehender Spielstände: bisher geteiltes machineTier als furnaceTier übernehmen
    this.refinery.furnaceTier = typeof savedData.furnaceTier === 'number'
      ? savedData.furnaceTier
      : this.refinery.machineTier;
    this.refinery.smeltSlots = Math.max(1, Math.min(3, Number(savedData.smeltSlots) || 1));
    this.refinery.craftSlots = Math.max(1, Math.min(3, Number(savedData.craftSlots) || 1));
    this.refinery.queue = (savedData.queue || []).map(item => {
      const properDuration = (item.isProduct && item.productId)
        ? getFactoryProductDurationMs(item.productId, this.refinery.machineTier)
        : getRefinerySmeltDurationMs(item.ore, this.refinery.furnaceTier);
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
    this._burnerVisualPressure = null;
    this._burnerVisualBar = null;
    this._burnerSparksState = null;
    this._lastManometerDeg = null;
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

  openFurnaceUpgradeModal() {
    if (typeof document === 'undefined') return;
    const currentTier = typeof this.refinery.furnaceTier === 'number' ? this.refinery.furnaceTier : 1;
    const currentTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier) || REFINERY_FURNACE_TIERS[0];
    const nextTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier + 1) || null;
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Hochofen hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    const existing = document.getElementById('vein-machine-upgrade-modal');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const canAfford = this.player.cash >= nextTierData.costCash;
    const missingCash = Math.max(0, nextTierData.costCash - this.player.cash);
    const curSpeedLabel = currentTierData.speedBonus > 0 ? `+${currentTierData.speedBonus}%` : 'Standard';

    const overlay = document.createElement('div');
    overlay.id = 'vein-machine-upgrade-modal';
    overlay.className = 'refinery-upg-overlay';
    overlay.innerHTML = `
      <div class="refinery-upg-dialog" role="dialog" aria-modal="true" aria-label="Hochofen-Ausbau">
        <div class="refinery-upg-head">
          <div class="refinery-upg-title-wrap">
            <span class="refinery-upg-icon">${icon('flame', '', 17)}</span>
            <div>
              <h3 class="refinery-upg-title">Hochofen · Stufe ${nextTierData.tier}</h3>
              <div class="refinery-upg-sub">${nextTierData.name}</div>
            </div>
          </div>
          <button type="button" id="btn-upg-close-x" class="refinery-upg-close" aria-label="Schließen">${icon('x', '', 15)}</button>
        </div>

        <div class="refinery-upg-stat-box">
          <div class="refinery-upg-stat-left">
            <span class="refinery-upg-stat-icon">${icon('clock', '', 15)}</span>
            <div>
              <div class="refinery-upg-stat-title">Schmelztempo</div>
              <div class="refinery-upg-stat-sub">Gilt für alle Erze im Hochofen</div>
            </div>
          </div>
          <div class="refinery-upg-stat-val">
            <span class="is-old">${curSpeedLabel}</span>
            <span class="is-arrow">→</span>
            <span class="is-new">+${nextTierData.speedBonus}%</span>
          </div>
        </div>

        <div class="refinery-upg-cost-row">
          <span class="refinery-upg-cost-label">Ausbaukosten</span>
          <span class="refinery-upg-cost-val ${canAfford ? '' : 'is-missing'}">
            €${nextTierData.costCash.toLocaleString('de-DE')}
            ${!canAfford ? `<span class="refinery-upg-missing">(fehlen €${missingCash.toLocaleString('de-DE')})</span>` : ''}
          </span>
        </div>

        <div class="refinery-upg-actions">
          <button type="button" id="btn-upg-cancel" class="btn-3d-secondary" style="flex: 1; height: 36px;">Abbrechen</button>
          <button type="button" id="btn-upg-confirm" class="btn-buy" style="flex: 1.3; height: 36px;" ${canAfford ? '' : 'disabled'}>
            ${icon('chevrons-up', '', 14)}
            <span>Ausbauen</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    refreshIcons(overlay);

    const closeModal = () => {
      document.removeEventListener('keydown', onKeyDown);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        soundFx.playClick();
        closeModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        soundFx.playClick();
        closeModal();
      }
    });

    const btnCloseX = overlay.querySelector('#btn-upg-close-x');
    if (btnCloseX) btnCloseX.onclick = () => { soundFx.playClick(); closeModal(); };
    const btnCancel = overlay.querySelector('#btn-upg-cancel');
    if (btnCancel) btnCancel.onclick = () => { soundFx.playClick(); closeModal(); };
    const btnConfirm = overlay.querySelector('#btn-upg-confirm');
    if (btnConfirm) {
      btnConfirm.onclick = () => {
        closeModal();
        this.upgradeRefineryFurnace();
      };
    }
  }

  upgradeRefineryFurnace() {
    const currentTier = this.refinery.furnaceTier || 1;
    const nextTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Hochofen hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextTierData.costCash;
    const oldMult = getFactorySpeedMultiplier(currentTier);
    this.refinery.furnaceTier = currentTier + 1;
    const newMult = getFactorySpeedMultiplier(this.refinery.furnaceTier);
    const speedRatio = newMult / oldMult;

    // Nur laufende Schmelz-Aufträge proportional verkürzen
    if (this.refinery.queue && this.refinery.queue.length > 0) {
      this.refinery.queue.forEach(item => {
        if (!item.isProduct) {
          item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
          item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
        }
      });
    }

    this.updateBuildingVisuals();
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🔥 Hochofen auf Stufe ${this.refinery.furnaceTier} aufgerüstet (${nextTierData.name})! Schmelzzeit um ${nextTierData.speedBonus}% verkürzt.`);
  }

  openMachineUpgradeModal(requestedTier = null) {
    if (typeof document === 'undefined') return;
    const currentTier = typeof this.refinery.machineTier === 'number' ? this.refinery.machineTier : 1;
    const currentTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier) || REFINERY_MACHINE_TIERS[0];
    const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Industrie-Maschine hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    const existing = document.getElementById('vein-machine-upgrade-modal');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const canAfford = this.player.cash >= nextTierData.costCash;
    const missingCash = Math.max(0, nextTierData.costCash - this.player.cash);
    const unlockedProducts = Object.entries(FACTORY_PRODUCTS).filter(([, prod]) => (prod.minTier || 1) === nextTierData.tier);
    const curSpeedLabel = currentTierData.speedBonus > 0 ? `+${currentTierData.speedBonus}%` : 'Standard';
    const showStepHint = requestedTier && requestedTier > nextTierData.tier;

    const unlockedHtml = unlockedProducts.length > 0
      ? `
        <div class="refinery-upg-section">
          <div class="refinery-upg-label">Schaltet auf Stufe ${nextTierData.tier} frei</div>
          <div class="refinery-upg-recipes">
            ${unlockedProducts.map(([prodId, prod]) => `
              <span class="refinery-upg-recipe-chip">
                ${itemDisplayIcon(prodId, 16)}
                <span>${prod.name}</span>
              </span>
            `).join('')}
          </div>
        </div>
      `
      : '';

    const overlay = document.createElement('div');
    overlay.id = 'vein-machine-upgrade-modal';
    overlay.className = 'refinery-upg-overlay';
    overlay.innerHTML = `
      <div class="refinery-upg-dialog" role="dialog" aria-modal="true" aria-label="Maschinen-Ausbau">
        <div class="refinery-upg-head">
          <div class="refinery-upg-title-wrap">
            <span class="refinery-upg-icon">${icon('cog', '', 17)}</span>
            <div>
              <h3 class="refinery-upg-title">Fertigung · Stufe ${nextTierData.tier}</h3>
              <div class="refinery-upg-sub">${nextTierData.name}</div>
            </div>
          </div>
          <button type="button" id="btn-upg-close-x" class="refinery-upg-close" aria-label="Schließen">${icon('x', '', 15)}</button>
        </div>

        ${showStepHint ? `
          <div class="refinery-upg-note">
            Für Stufe ${requestedTier}-Rezepte zuerst Stufe ${nextTierData.tier} ausbauen (aktuell: Stufe ${currentTier}).
          </div>
        ` : ''}

        <div class="refinery-upg-stat-box">
          <div class="refinery-upg-stat-left">
            <span class="refinery-upg-stat-icon">${icon('clock', '', 15)}</span>
            <div>
              <div class="refinery-upg-stat-title">Fertigungstempo</div>
              <div class="refinery-upg-stat-sub">Gilt für Handelsgüter &amp; Bauteile</div>
            </div>
          </div>
          <div class="refinery-upg-stat-val">
            <span class="is-old">${curSpeedLabel}</span>
            <span class="is-arrow">→</span>
            <span class="is-new">+${nextTierData.speedBonus}%</span>
          </div>
        </div>

        ${unlockedHtml}

        <div class="refinery-upg-cost-row">
          <span class="refinery-upg-cost-label">Ausbaukosten</span>
          <span class="refinery-upg-cost-val ${canAfford ? '' : 'is-missing'}">
            €${nextTierData.costCash.toLocaleString('de-DE')}
            ${!canAfford ? `<span class="refinery-upg-missing">(fehlen €${missingCash.toLocaleString('de-DE')})</span>` : ''}
          </span>
        </div>

        <div class="refinery-upg-actions">
          <button type="button" id="btn-upg-cancel" class="btn-3d-secondary" style="flex: 1; height: 36px;">Abbrechen</button>
          <button type="button" id="btn-upg-confirm" class="btn-buy" style="flex: 1.3; height: 36px;" ${canAfford ? '' : 'disabled'}>
            ${icon('chevrons-up', '', 14)}
            <span>Ausbauen</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    refreshIcons(overlay);

    const closeModal = () => {
      document.removeEventListener('keydown', onKeyDown);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        soundFx.playClick();
        closeModal();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        soundFx.playClick();
        closeModal();
      }
    });

    const btnCloseX = overlay.querySelector('#btn-upg-close-x');
    if (btnCloseX) btnCloseX.onclick = () => { soundFx.playClick(); closeModal(); };

    const btnCancel = overlay.querySelector('#btn-upg-cancel');
    if (btnCancel) btnCancel.onclick = () => { soundFx.playClick(); closeModal(); };

    const btnConfirm = overlay.querySelector('#btn-upg-confirm');
    if (btnConfirm) {
      btnConfirm.onclick = () => {
        closeModal();
        this.upgradeRefineryMachine();
      };
    }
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

    // Nur laufende Fertigungs-Aufträge proportional verkürzen
    if (this.refinery.queue && this.refinery.queue.length > 0) {
      this.refinery.queue.forEach(item => {
        if (item.isProduct) {
          item.durationMs = Math.max(500, Math.round(item.durationMs * speedRatio));
          item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
        }
      });
    }

    this.updateBuildingVisuals();
    soundFx.playPurchase();
    this.renderRefineryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `⚙️ Fertigung auf Stufe ${this.refinery.machineTier} aufgerüstet (${nextTierData.name})! Fertigungszeit um ${nextTierData.speedBonus}% verkürzt.`);
  }

  renderRefineryModalBody() {
    const container = document.getElementById('refinery-modal-container');
    if (!container) return;

    // Vorhandenes Live-Feuer-Canvas vor dem Re-Render sichern, damit es nicht neu startet/flackert
    const prevFireCanvas = container.querySelector('#skf-fire-canvas');
    const prevManometerDeg = typeof this._lastManometerDeg === 'number' ? this._lastManometerDeg : null;

    const queue = this.refinery.queue;
    const finished = this.refinery.finished;
    const cargo = this.player.cargo || [];

    const cargoCounts = {};
    cargo.forEach(ore => {
      cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
    });

    const availableCoal = (cargoCounts['coal'] || 0) + (this.depot?.ores?.['coal'] || 0);
    const loadedCoal = typeof this.refinery.fuelCoal === 'number' ? this.refinery.fuelCoal : 0;
    const furnaceTier = typeof this.refinery.furnaceTier === 'number' ? this.refinery.furnaceTier : 1;
    const furnaceTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === furnaceTier) || REFINERY_FURNACE_TIERS[0];
    const nextFurnaceTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === furnaceTier + 1) || null;
    const canAffordFurnaceUpgrade = nextFurnaceTierData ? (this.player.cash >= nextFurnaceTierData.costCash) : false;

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
    const isBurnerActive = loadedCoal > 0 || isRunningAny;
    if (!this.activeRefineryMenuTab) this.activeRefineryMenuTab = 'smelt';
    const activeMenuTab = this.activeRefineryMenuTab;

    // Gemeinsamer Brennkammer-Zustand (burnerState): steuert Manometer, Bullauge, Rohre & Sperren synchron
    // Solange ein Auftrag noch aktiv brennt (auch mit 0 Reserve-Kohle), läuft die Brennkammer unter Last weiter
    const burnerPressureBar = !isBurnerActive
      ? 0.0
      : Math.min(9.8, Number((1.4 + Math.min(5.0, loadedCoal * 0.28) + (isSmelting ? 1.9 : 0) + (isCrafting ? 1.3 : 0)).toFixed(1)));
    const pressureFrac = !isBurnerActive ? 0 : Math.min(1, Math.max(0.14, burnerPressureBar / 9.2));
    // Oberer Flammen-Saum im Schauglas (y = 68 Boden -> y = 12 oben) für den Funken-Ursprung
    const fireTop = Math.round(64 - (0.34 + pressureFrac * 0.46) * 48);
    const manometerDeg = Math.round(-118 + (burnerPressureBar / 10) * 236);
    const fuelSegCount = loadedCoal === 0 ? 0 : Math.min(6, Math.max(1, Math.ceil(loadedCoal / 3)));
    const flameStateClass = !isBurnerActive ? 'is-empty' : (isRunningAny ? 'is-roaring' : 'is-pilot');
    const burnerLedClass = !isBurnerActive ? 'is-red is-blink' : (isRunningAny ? 'is-amber' : 'is-green');
    const burnerStatusText = !isBurnerActive ? 'AUS' : (isRunningAny ? 'LAST' : 'GLUT');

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
    // OBERER TEIL (SKEUOMORPH, EINHEITLICHE INDUSTRIE-SCHALTTAFEL):
    // REIHE 1 = HOCHOFEN (1-3 KAMMERN + LEERE BAUPLÄTZE)
    // =====================================================================
    const furnaceRowHtml = `
      <div class="skf-faceplate ${isSmelting ? 'is-running' : ''}">
        <span class="skf-rivet tl" aria-hidden="true"></span>
        <span class="skf-rivet tr" aria-hidden="true"></span>
        <span class="skf-rivet bl" aria-hidden="true"></span>
        <span class="skf-rivet br" aria-hidden="true"></span>

        <div class="skf-panel-head">
          <div class="skf-head-left">
            <span class="skf-title-icon ${isSmelting ? 'is-fire-active' : ''}">${icon('flame', '', 13)}</span>
            <span class="skf-plaque-title">Hochofen</span>
            <span class="skf-badge-plaque">LVL ${furnaceTier}</span>
            <span class="skf-pilot-lamp ${isSmelting ? 'is-on' : ''}" title="${isSmelting ? 'Hochofen aktiv' : 'Hochofen im Leerlauf'}" aria-hidden="true"></span>
            ${furnaceTierData.speedBonus > 0 ? `<span class="skf-badge-plaque skf-speed-badge" title="Schmelztempo im Hochofen">${icon('clock', '', 10)} +${furnaceTierData.speedBonus}%</span>` : ''}
            ${nextFurnaceTierData ? `
              <button type="button" id="btn-upgrade-furnace" class="skf-btn ${canAffordFurnaceUpgrade ? 'is-primary' : ''} skf-head-btn" title="Ausbau-Details zu Hochofen Stufe ${nextFurnaceTierData.tier} anzeigen">
                ${icon('chevrons-up', '', 11)} Lvl ${nextFurnaceTierData.tier}
              </button>
            ` : `
              <span class="skf-badge-plaque">MAX LVL</span>
            `}
          </div>
          <div class="skf-head-right">
            <div class="skf-readout-pill skf-thermo-unit ${furnaceTempClass}" title="Ofentemperatur: ${furnaceTempC}°C">
              <div class="skf-thermo-tube">
                <div class="skf-thermo-fill" style="width: ${furnaceTempPct}%;"></div>
              </div>
              <span class="skf-readout-val">${furnaceTempC}°C</span>
            </div>
            <span class="skf-readout-pill ${hasSmeltFuel ? '' : 'is-warn'}" title="Brennstoffverbrauch: 1x Kohle pro Barren">
              ${itemDisplayIcon('coal', 12)} 1× Kohle
            </span>
          </div>
        </div>

        <!-- Immer 3 Plätze (je 1/3): freigeschaltete Kammern + leere Bauplätze -->
        <div class="skf-chambers-grid">
          ${Array.from({ length: 3 }).map((_, idx) => {
            if (idx < smeltSlots) {
              const active = smeltQueue[idx] || null;
              const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
              return `
                <div class="skf-chamber ${active ? 'active is-furnace-active' : ''}">
                  <span class="skf-slot-tag">H-0${idx + 1}</span>
                  <span id="smelt-timer-${idx}" class="skf-nixie-timer">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                  <div id="smelt-ring-${idx}" class="skf-crucible-ring" style="--pct: ${pct}%;">
                    <div class="skf-crucible-core">
                      ${active ? itemDisplayIcon('bar_' + active.ore, 20) : `<span class="skf-chamber-idle-icon ${hasSmeltFuel ? '' : 'is-warn'}">${icon('flame', '', 15)}</span>`}
                    </div>
                  </div>
                  <span class="skf-slot-label">
                    ${active ? active.name : (hasSmeltFuel ? 'Bereit' : 'Keine Kohle')}
                  </span>
                </div>
              `;
            }

            if (idx === smeltSlots && nextSmeltSlot) {
              return `
                <div class="skf-build-pad is-next">
                  <span class="skf-pad-hole tl" aria-hidden="true"></span>
                  <span class="skf-pad-hole tr" aria-hidden="true"></span>
                  <span class="skf-pad-hole bl" aria-hidden="true"></span>
                  <span class="skf-pad-hole br" aria-hidden="true"></span>
                  <span class="skf-slot-tag">H-0${idx + 1}</span>
                  <span class="skf-pad-caption">Bauplatz</span>
                  <button type="button" id="btn-buy-smelt-slot" class="skf-btn skf-pad-btn" ${canAffordSmeltSlot ? '' : 'disabled'} title="${nextSmeltSlot.desc}">
                    <span class="skf-btn-label">${icon('plus', '', 11)} Bauen</span>
                    <span class="skf-btn-price">€${nextSmeltSlot.cost.toLocaleString('de-DE')}</span>
                  </button>
                </div>
              `;
            }

            return `
              <div class="skf-build-pad is-empty" aria-label="Leerer Bauplatz H-0${idx + 1}">
                <span class="skf-pad-hole tl" aria-hidden="true"></span>
                <span class="skf-pad-hole tr" aria-hidden="true"></span>
                <span class="skf-pad-hole bl" aria-hidden="true"></span>
                <span class="skf-pad-hole br" aria-hidden="true"></span>
                <span class="skf-slot-tag">H-0${idx + 1}</span>
                <span class="skf-pad-cross" aria-hidden="true"></span>
                <span class="skf-pad-caption">Bauplatz</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // =====================================================================
    // OBERER TEIL (SKEUOMORPH, EINHEITLICHE INDUSTRIE-SCHALTTAFEL):
    // REIHE 2 = FERTIGUNGSMASCHINE (1-3 KAMMERN + LEERE BAUPLÄTZE)
    // =====================================================================
    const machineRowHtml = `
      <div class="skf-faceplate ${isCrafting ? 'is-running' : ''}">
        <span class="skf-rivet tl" aria-hidden="true"></span>
        <span class="skf-rivet tr" aria-hidden="true"></span>
        <span class="skf-rivet bl" aria-hidden="true"></span>
        <span class="skf-rivet br" aria-hidden="true"></span>

        <div class="skf-panel-head">
          <div class="skf-head-left">
            <span class="skf-title-icon ${isCrafting ? 'is-gear-active' : ''}">${icon('cog', isCrafting ? 'skf-spin-gear' : '', 13)}</span>
            <span class="skf-plaque-title">Fertigung</span>
            <span class="skf-badge-plaque">LVL ${currentTier}</span>
            <span class="skf-pilot-lamp ${isCrafting ? 'is-on' : ''}" title="${isCrafting ? 'Fertigung aktiv' : 'Fertigung im Leerlauf'}" aria-hidden="true"></span>
            ${currentTierData.speedBonus > 0 ? `<span class="skf-badge-plaque skf-speed-badge" title="Fertigungstempo">${icon('clock', '', 10)} +${currentTierData.speedBonus}%</span>` : ''}
            ${nextTierData ? `
              <button type="button" id="btn-upgrade-machine" class="skf-btn ${canAffordUpgrade ? 'is-primary' : ''} skf-head-btn" title="Ausbau-Details zu Stufe ${nextTierData.tier} anzeigen">
                ${icon('chevrons-up', '', 11)} Lvl ${nextTierData.tier}
              </button>
            ` : `
              <span class="skf-badge-plaque">MAX LVL</span>
            `}
          </div>
          <div class="skf-head-right">
            <div class="skf-readout-pill" title="Aktive & wartende Fertigungsaufträge: ${craftQueue.length}">
              <span class="skf-readout-caption">STK</span>
              <span class="skf-readout-val">${craftDigitTens}${craftDigitOnes}</span>
            </div>
            <span class="skf-readout-pill ${hasCraftFuel ? '' : 'is-warn'}" title="Brennstoffverbrauch für Handelsgüter: 2x Kohle (Bauteile: 0x Kohle)">
              ${itemDisplayIcon('coal', 12)} 2× Kohle
            </span>
          </div>
        </div>

        <!-- Immer 3 Plätze (je 1/3): freigeschaltete Kammern + leere Bauplätze -->
        <div class="skf-chambers-grid">
          ${Array.from({ length: 3 }).map((_, idx) => {
            if (idx < craftSlots) {
              const active = craftQueue[idx] || null;
              const pct = active ? Math.min(100, Math.max(0, Math.round(((active.durationMs - active.remainingMs) / active.durationMs) * 100))) : 0;
              return `
                <div class="skf-chamber ${active ? 'active' : ''}">
                  ${active ? `<span class="skf-chamber-gear" aria-hidden="true">${icon('cog', 'skf-spin-gear', 13)}</span>` : ''}
                  <span class="skf-slot-tag">F-0${idx + 1}</span>
                  <span id="craft-timer-${idx}" class="skf-nixie-timer">${active ? this.formatRefineryClock(active.remainingMs) : '--:--'}</span>
                  <div id="craft-ring-${idx}" class="skf-crucible-ring" style="--pct: ${pct}%;">
                    <div class="skf-crucible-core">
                      ${active ? itemDisplayIcon(active.productId, 20) : `<span class="skf-chamber-idle-icon ${hasCraftFuel ? '' : 'is-warn'}">${icon('cog', '', 15)}</span>`}
                    </div>
                  </div>
                  <span class="skf-slot-label">
                    ${active ? active.name : (hasCraftFuel ? 'Bereit' : 'Kohle < 2')}
                  </span>
                </div>
              `;
            }

            if (idx === craftSlots && nextCraftSlot) {
              return `
                <div class="skf-build-pad is-next">
                  <span class="skf-pad-hole tl" aria-hidden="true"></span>
                  <span class="skf-pad-hole tr" aria-hidden="true"></span>
                  <span class="skf-pad-hole bl" aria-hidden="true"></span>
                  <span class="skf-pad-hole br" aria-hidden="true"></span>
                  <span class="skf-slot-tag">F-0${idx + 1}</span>
                  <span class="skf-pad-caption">Bauplatz</span>
                  <button type="button" id="btn-buy-craft-slot" class="skf-btn skf-pad-btn" ${canAffordCraftSlot ? '' : 'disabled'} title="${nextCraftSlot.desc}">
                    <span class="skf-btn-label">${icon('plus', '', 11)} Bauen</span>
                    <span class="skf-btn-price">€${nextCraftSlot.cost.toLocaleString('de-DE')}</span>
                  </button>
                </div>
              `;
            }

            return `
              <div class="skf-build-pad is-empty" aria-label="Leerer Bauplatz F-0${idx + 1}">
                <span class="skf-pad-hole tl" aria-hidden="true"></span>
                <span class="skf-pad-hole tr" aria-hidden="true"></span>
                <span class="skf-pad-hole bl" aria-hidden="true"></span>
                <span class="skf-pad-hole br" aria-hidden="true"></span>
                <span class="skf-slot-tag">F-0${idx + 1}</span>
                <span class="skf-pad-cross" aria-hidden="true"></span>
                <span class="skf-pad-caption">Bauplatz</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    // =====================================================================
    // UNTERER TEIL (GETRENNT, FLACHES VEIN-UI MIT 2 TABS — NICHT SKEUOMORPH)
    // =====================================================================
    const totalCargoOres = cargo.length;
    const totalDepotOres = Object.values(this.depot?.ores || {}).reduce((s, v) => s + v, 0);
    const totalAvailableOres = totalCargoOres + totalDepotOres;
    const canSmeltAny = loadedCoal > 0 && totalAvailableOres > 0;

    const visibleFactoryProducts = Object.entries(FACTORY_PRODUCTS).filter(([, prod]) => {
      return Object.keys(prod.recipe).every(matKey => {
        const rawKey = matKey.startsWith('bar_') ? matKey.replace('bar_', '') : matKey;
        return this.player.isOreDiscovered(rawKey);
      });
    });

    const craftableCount = visibleFactoryProducts.filter(([, prod]) => {
      if ((prod.minTier || 1) > currentTier) return false;
      const prodFuel = prod.fuelCoal ?? 2;
      if (loadedCoal < prodFuel) return false;
      return Object.entries(prod.recipe).every(([matKey, need]) => this.getAvailableMaterialCount(matKey) >= need);
    }).length;

    const oreMenuSectionHtml = `
      <div class="refinery-flat-body">
        <div class="refinery-menu-head">
          <span class="refinery-sub-label">Roherze aus Frachtraum &amp; Depot (${totalAvailableOres}×)</span>
          <span class="refinery-fuel-hint ${hasSmeltFuel ? '' : 'is-warn'}">
            ${hasSmeltFuel
              ? `${itemDisplayIcon('coal', 12)} 1× Kohle pro Barren`
              : `${icon('alert-triangle', '', 12)} Brennkammer leer — oben Kohle nachlegen`}
          </span>
        </div>

        ${this.renderRefineryQueueAccordion('smelt', smeltQueue, smeltSlots, totalSmeltMs)}

        ${totalAvailableOres === 0 ? `
          <div class="refinery-empty-state">
            Keine Roherze im Frachtraum oder Depot vorhanden.
          </div>
        ` : (() => {
          const allOreKeys = Object.keys(ORE_DATA).filter(k => this.player.isOreDiscovered(k) && ((cargoCounts[k] || 0) > 0 || (this.depot?.ores?.[k] || 0) > 0));
          const tilesHtml = allOreKeys.map(oreKey => {
            const oreName = ORE_DATA[oreKey]?.name || oreKey;
            const effectiveDurMs = getRefinerySmeltDurationMs(oreKey, furnaceTier);
            const effectiveDurSec = (effectiveDurMs / 1000) < 10 && (effectiveDurMs % 1000 !== 0)
              ? (effectiveDurMs / 1000).toFixed(1)
              : Math.round(effectiveDurMs / 1000);
            const totalThisOre = (cargoCounts[oreKey] || 0) + (this.depot?.ores?.[oreKey] || 0);
            const canSmeltThis = loadedCoal >= 1 && totalThisOre > 0;

            return `
              <div class="smelt-ore-tile ${canSmeltThis ? '' : 'is-locked'}">
                <span class="smelt-ore-qty">${totalThisOre}×</span>
                <span class="smelt-ore-dur">${effectiveDurSec}s</span>
                <div class="smelt-ore-icons">
                  ${itemDisplayIcon(oreKey, 20)}
                  <span class="smelt-ore-arrow">›</span>
                  ${itemDisplayIcon('bar_' + oreKey, 18)}
                </div>
                <span class="slot-item-label">${oreName}</span>
                <div class="smelt-ore-actions">
                  <button type="button" class="btn-deposit-one" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>+1</button>
                  <button type="button" class="btn-deposit-all-type" data-ore="${oreKey}" ${canSmeltThis ? '' : 'disabled'}>Alle</button>
                </div>
              </div>
            `;
          }).join('');

          return `
            <button type="button" id="btn-deposit-all-ores" class="refinery-smelt-all-btn ${canSmeltAny ? '' : 'is-locked'}" ${canSmeltAny ? '' : 'disabled'}>
              ${canSmeltAny
                ? `${icon('flame', '', 13)}<span>Alle Erze einschmelzen (${Math.min(totalAvailableOres, loadedCoal)} / ${totalAvailableOres})</span>`
                : `${icon('lock', '', 13)}<span>Brennkammer leer — oben Kohle nachlegen</span>`}
            </button>
            <div class="smelt-ore-grid">
              ${tilesHtml}
            </div>
          `;
        })()}
      </div>
    `;

    const craftMenuSectionHtml = `
      <div class="refinery-flat-body">
        <div class="refinery-menu-head">
          <span class="refinery-sub-label">Handelsgüter &amp; Bauteile (${visibleFactoryProducts.length} Rezepte)</span>
          <span class="refinery-fuel-hint ${hasCraftFuel ? '' : 'is-warn'}">
            ${hasCraftFuel
              ? `${itemDisplayIcon('coal', 12)} 2× Kohle (Bauteile: 0×)`
              : `${icon('alert-triangle', '', 12)} Handelsgüter benötigen 2× Kohle`}
          </span>
        </div>

        ${this.renderRefineryQueueAccordion('craft', craftQueue, craftSlots, totalCraftMs)}

        ${visibleFactoryProducts.length === 0 ? `
          <div class="refinery-empty-state">
            Noch keine Fertigungs-Rezepte verfügbar. Entdecke neue Erzadern im Schacht und schmelze Barren im Hochofen!
          </div>
        ` : `
          <div class="refinery-recipe-list">
            ${visibleFactoryProducts.map(([prodId, prod]) => {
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
                return `<span class="refinery-ing-chip ${isMet ? 'is-met' : 'is-missing'}">${itemDisplayIcon(matKey, 12)} ${need}× ${ingName} <span class="refinery-ing-ratio">(${have}/${need})</span></span>`;
              }).join('');

              const canCraft = !isTierLocked && hasFuelForProd && hasAllMaterials;
              const effectiveProdMs = getFactoryProductDurationMs(prodId, currentTier);
              const effectiveProdSec = (effectiveProdMs / 1000) < 10 && (effectiveProdMs % 1000 !== 0)
                ? (effectiveProdMs / 1000).toFixed(1)
                : Math.round(effectiveProdMs / 1000);

              const fuelBadge = prodFuel > 0
                ? `<span class="refinery-meta-chip ${hasFuelForProd ? '' : 'is-warn'}">${itemDisplayIcon('coal', 11)} ${prodFuel}× Kohle</span>`
                : `<span class="refinery-meta-chip is-free">Ohne Kohle</span>`;

              const disabledTitle = !hasFuelForProd
                ? `Brennkammer benötigt ${prodFuel}× Kohle (oben einfüllen)`
                : (!hasAllMaterials ? 'Materialien (Barren/Erze) fehlen noch' : 'Produkt herstellen');

              const craftBtnLabel = !hasFuelForProd
                ? `${icon('lock', '', 12)} Kohle fehlt`
                : `${icon('hammer', '', 12)} Herstellen`;

              return `
                <div class="refinery-recipe-card ${isTierLocked ? 'is-tier-locked' : (canCraft ? 'is-ready' : '')}">
                  <div class="refinery-recipe-top">
                    <div class="refinery-recipe-info">
                      <span class="refinery-recipe-icon">${itemDisplayIcon(prodId, 18)}</span>
                      <div class="refinery-recipe-text">
                        <strong class="refinery-recipe-name">${prod.name}</strong>
                        <div class="refinery-recipe-meta">
                          <span class="refinery-meta-chip">${icon('clock', '', 10)} ${effectiveProdSec}s</span>
                          ${fuelBadge}
                        </div>
                      </div>
                    </div>
                    <div class="refinery-recipe-action">
                      ${isTierLocked ? `
                        <button type="button" class="btn-open-machine-upgrade refinery-craft-btn is-tier-lock" data-req-tier="${prod.minTier}" title="Ausbau-Details für Stufe ${prod.minTier} anzeigen">
                          ${icon('lock', '', 11)} Stufe ${prod.minTier}
                        </button>
                      ` : `
                        <button type="button" class="btn-craft-product refinery-craft-btn ${canCraft ? 'is-go' : (!hasFuelForProd ? 'is-fuel-lock' : 'is-disabled')}" data-prod="${prodId}" ${canCraft ? '' : 'disabled'} title="${disabledTitle}">
                          ${craftBtnLabel}
                        </button>
                      `}
                    </div>
                  </div>
                  <div class="refinery-recipe-ingredients">
                    ${ingBadges}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    // =====================================================================
    // GESAMT-LAYOUT: OBERER SKEUOMORPHER MASCHINENBLOCK + UNTERES FLACHES MENÜ
    // =====================================================================
    let html = `
      <div class="refinery-layout">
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

        <!-- OBERER TEIL (SKEUOMORPH, EINHEITLICH): BRENNKAMMER LINKS + 2 MASCHINEN-REIHEN RECHTS -->
        <div class="skf-deck">
          <aside class="skf-burner-dock ${flameStateClass}" aria-label="Brennkammer">
            <span class="skf-rivet tl" aria-hidden="true"></span>
            <span class="skf-rivet tr" aria-hidden="true"></span>
            <span class="skf-rivet bl" aria-hidden="true"></span>
            <span class="skf-rivet br" aria-hidden="true"></span>

            <!-- Druckrohre zu beiden Maschinen-Reihen (Hochofen oben, Fertigung unten) -->
            <div class="skf-pipe-bridge is-top ${(hasSmeltFuel || isSmelting) ? 'is-pressurized' : 'is-empty'}" aria-hidden="true">
              <span class="skf-pipe-flange"></span>
              <span class="skf-pipe-tube"></span>
              <span class="skf-pipe-flange"></span>
            </div>
            <div class="skf-pipe-bridge is-bottom ${(hasCraftFuel || isCrafting) ? 'is-pressurized' : 'is-empty'}" aria-hidden="true">
              <span class="skf-pipe-flange"></span>
              <span class="skf-pipe-tube"></span>
              <span class="skf-pipe-flange"></span>
            </div>

            <div class="skf-dock-header">
              <div class="skf-head-left">
                <span class="skf-title-icon ${isRunningAny ? 'is-fire-active' : ''}">${icon('gauge', '', 13)}</span>
                <span class="skf-plaque-title">Brennkammer</span>
              </div>
              <span class="skf-pilot-lamp ${!isBurnerActive ? 'is-warn' : (isRunningAny ? 'is-on' : '')}" title="${burnerStatusText}" aria-hidden="true"></span>
            </div>

            <!-- Verschraubtes Schauglas-Fenster (Echtzeit-Feuer-Canvas + SVG-Glas/Funken) & Analog-Manometer -->
            <div class="skf-instruments-pair">
              <div class="skf-porthole-svg-wrap" title="Brennkammer-Schauglas (${burnerPressureBar.toFixed(1)} bar)">
                <div class="skf-porthole-stage">
                  <canvas id="skf-fire-canvas" width="44" height="44" aria-hidden="true"></canvas>
                  <svg viewBox="0 0 80 80" width="66" height="66" aria-hidden="true">
                    <defs>
                      <clipPath id="skf-glass-clip">
                        <circle cx="40" cy="40" r="28"/>
                      </clipPath>
                      <linearGradient id="skf-bezel-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stop-color="#4A5362"/>
                        <stop offset="50%" stop-color="#282E38"/>
                        <stop offset="100%" stop-color="#14181F"/>
                      </linearGradient>
                      <radialGradient id="skf-glass-vignette" cx="50%" cy="50%" r="52%">
                        <stop offset="56%" stop-color="#000000" stop-opacity="0"/>
                        <stop offset="100%" stop-color="#05070A" stop-opacity="0.64"/>
                      </radialGradient>
                    </defs>

                    <!-- Verschraubter Stahl-Flansch (hohl, damit das Feuer-Canvas hinter der Scheibe sichtbar ist) -->
                    <circle cx="40" cy="40" r="34.25" fill="none" stroke="url(#skf-bezel-grad)" stroke-width="7.5"/>
                    <circle cx="40" cy="40" r="38" fill="none" stroke="#0B0E13" stroke-width="2"/>
                    <circle cx="40" cy="40" r="29.35" fill="none" stroke="#0A0C10" stroke-width="2.9"/>
                    <circle cx="40" cy="40" r="30.5" fill="none" stroke="#181D25" stroke-width="1.3"/>
                    <!-- 4 Rahmen-Bolzen -->
                    <circle cx="40" cy="6" r="2.2" fill="#6F7A8C" stroke="#0C0F14" stroke-width="0.9"/>
                    <circle cx="40" cy="74" r="2.2" fill="#6F7A8C" stroke="#0C0F14" stroke-width="0.9"/>
                    <circle cx="6" cy="40" r="2.2" fill="#6F7A8C" stroke="#0C0F14" stroke-width="0.9"/>
                    <circle cx="74" cy="40" r="2.2" fill="#6F7A8C" stroke="#0C0F14" stroke-width="0.9"/>

                    <!-- Fenster-Innenraum (geclippt auf die Glasscheibe) -->
                    <g clip-path="url(#skf-glass-clip)">
                      <!-- Echte, schnelle, zackige Glutfunken mit Schweif (JS-Partikel-Layer) -->
                      <g id="skf-sparks-layer" data-pressure="${pressureFrac.toFixed(3)}" data-bar="${burnerPressureBar.toFixed(1)}" data-fire-top="${Math.max(22, Math.min(50, fireTop))}" style="mix-blend-mode: screen;"></g>

                      <!-- Tiefe Glas-Vignette -->
                      <circle cx="40" cy="40" r="28" fill="url(#skf-glass-vignette)"/>

                      <!-- Diagonale Glas-Spiegelung (Fenster-Glaseffekt) -->
                      <polygon points="10,28 31,10 42,10 10,41" fill="#E6F0FF" opacity="0.22"/>
                      <polygon points="10,46 47,10 52,10 10,51" fill="#E6F0FF" opacity="0.13"/>
                    </g>

                    <!-- Innerer Glas-Fassungsring -->
                    <circle cx="40" cy="40" r="28" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
                  </svg>
                </div>
              </div>

              <div class="skf-manometer" title="Kesseldruck: ${burnerPressureBar.toFixed(1)} bar">
                <svg viewBox="0 0 80 80" width="54" height="54" aria-hidden="true">
                  <circle cx="40" cy="40" r="37" fill="#181C22" stroke="#464E5C" stroke-width="3.2"/>
                  <circle cx="40" cy="40" r="32" fill="#0B0D11" stroke="#262C36" stroke-width="1.4"/>
                  <path d="M 16 54 A 28 28 0 1 1 64 54" fill="none" stroke="#303744" stroke-width="3.5" stroke-linecap="round"/>
                  <path d="M 55 17 A 28 28 0 0 1 64 54" fill="none" stroke="#DC2626" stroke-width="3.5" stroke-linecap="round" opacity="0.75"/>
                  <g stroke="#94A3B8" stroke-width="1.2" opacity="0.75">
                    <line x1="40" y1="11" x2="40" y2="16"/>
                    <line x1="16" y1="26" x2="20" y2="29"/>
                    <line x1="64" y1="26" x2="60" y2="29"/>
                    <line x1="12" y1="44" x2="17" y2="44"/>
                    <line x1="68" y1="44" x2="63" y2="44"/>
                  </g>
                  <text x="40" y="62" text-anchor="middle" fill="#8B94A3" font-size="8.5" font-family="monospace" font-weight="700">BAR</text>
                  <g class="skf-gauge-needle" style="transform: rotate(${prevManometerDeg !== null ? prevManometerDeg : manometerDeg}deg);">
                    <polygon points="40,14 42.3,43 37.7,43" fill="#FA9549"/>
                  </g>
                  <circle cx="40" cy="40" r="4.5" fill="#464E5C" stroke="#111419" stroke-width="1.2"/>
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

            <!-- Kohle-Einschub -->
            <div class="skf-dock-actions ${availableCoal > 1 ? '' : 'is-single'}">
              <button type="button" id="btn-add-fuel-coal" class="skf-btn skf-dock-btn" ${availableCoal > 0 ? '' : 'disabled'} title="1x Kohle in die Brennkammer legen (${availableCoal}x verfügbar)">
                +1 Kohle
              </button>
              ${availableCoal > 1 ? `
                <button type="button" id="btn-add-fuel-all" class="skf-btn is-primary skf-dock-btn" title="Alle Kohle (${availableCoal}x) einfüllen">
                  Alle (${availableCoal})
                </button>
              ` : ''}
            </div>

            <!-- Synchronisierte Versorgung beider Maschinen -->
            <div class="skf-feed-lines">
              <div class="skf-feed-row">
                <span>Hochofen</span>
                <span class="skf-feed-req ${hasSmeltFuel ? 'is-ok' : (isSmelting ? 'is-ok' : 'is-low')}">${hasSmeltFuel ? 'OK' : (isSmelting ? 'REST' : 'LEER')}</span>
              </div>
              <div class="skf-feed-row">
                <span>Fertigung</span>
                <span class="skf-feed-req ${hasCraftFuel ? 'is-ok' : (isCrafting ? 'is-ok' : 'is-low')}">${hasCraftFuel ? 'OK' : (isCrafting ? 'REST' : '< 2×')}</span>
              </div>
            </div>
          </aside>

          <!-- RECHTS: ZWEI MASCHINEN-REIHEN ÜBEREINANDER (KEINE TABS) -->
          <div class="skf-machines-stack">
            ${furnaceRowHtml}
            ${machineRowHtml}
          </div>
        </div>

        <!-- UNTERER TEIL (NATIVES VEIN-REGISTER-MENÜ, NICHT SKEUOMORPH): ERZE | FERTIGUNG -->
        <div class="register-tab-container refinery-register-wrap">
          <div class="register-tab-bar" role="tablist">
            <button type="button" role="tab" aria-selected="${activeMenuTab === 'smelt'}" class="register-tab refinery-flat-tab ${activeMenuTab === 'smelt' ? 'active' : ''}" data-menu-tab="smelt">
              ${icon('flame', '', 14)}
              <span>Roherze einschmelzen</span>
              ${totalAvailableOres > 0 ? `<span class="tab-badge">${totalAvailableOres}×</span>` : ''}
            </button>
            <button type="button" role="tab" aria-selected="${activeMenuTab === 'craft'}" class="register-tab refinery-flat-tab ${activeMenuTab === 'craft' ? 'active' : ''}" data-menu-tab="craft">
              ${icon('cog', '', 14)}
              <span>Industrie-Fertigung</span>
              ${craftableCount > 0 ? `<span class="tab-badge">${craftableCount} bereit</span>` : `<span class="tab-badge">${visibleFactoryProducts.length}</span>`}
            </button>
          </div>

          <div class="register-tab-panel refinery-register-panel">
            ${activeMenuTab === 'craft' ? craftMenuSectionHtml : oreMenuSectionHtml}
          </div>
        </div>
      </div>
    `;

    container.innerHTML = html;

    // Bestehendes Feuer-Canvas nahtlos wiedereinhängen (0-Frame-Übergang ohne Schwarz-Blitz)
    const nextFireCanvas = container.querySelector('#skf-fire-canvas');
    if (prevFireCanvas && nextFireCanvas) {
      nextFireCanvas.replaceWith(prevFireCanvas);
    }

    // Manometer-Zeiger mit Overshoot sanft von altem auf neuen Winkel drehen
    const needleEl = container.querySelector('.skf-gauge-needle');
    if (needleEl && prevManometerDeg !== null && prevManometerDeg !== manometerDeg) {
      needleEl.getBoundingClientRect();
      needleEl.style.transform = `rotate(${manometerDeg}deg)`;
    }
    this._lastManometerDeg = manometerDeg;

    refreshIcons(container);
    this.startBurnerSparksLoop(container, !prevFireCanvas);

    // Event Listener
    container.querySelectorAll('.refinery-flat-tab').forEach(btn => {
      btn.onclick = () => {
        const nextTab = btn.getAttribute('data-menu-tab');
        if (nextTab && nextTab !== this.activeRefineryMenuTab) {
          this.activeRefineryMenuTab = nextTab;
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

    const btnUpgradeFurnace = container.querySelector('#btn-upgrade-furnace');
    if (btnUpgradeFurnace) {
      btnUpgradeFurnace.onclick = () => {
        soundFx.playClick();
        this.openFurnaceUpgradeModal();
      };
    }

    const btnUpgradeMachine = container.querySelector('#btn-upgrade-machine');
    if (btnUpgradeMachine) {
      btnUpgradeMachine.onclick = () => {
        soundFx.playClick();
        this.openMachineUpgradeModal();
      };
    }

    container.querySelectorAll('.btn-open-machine-upgrade').forEach(btn => {
      btn.onclick = () => {
        const reqTier = Number(btn.getAttribute('data-req-tier')) || null;
        soundFx.playClick();
        this.openMachineUpgradeModal(reqTier);
      };
    });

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

  startBurnerSparksLoop(container, drawImmediate = false) {
    if (this._burnerSparksRaf) {
      cancelAnimationFrame(this._burnerSparksRaf);
      this._burnerSparksRaf = null;
    }
    const layer = container?.querySelector?.('#skf-sparks-layer');
    const fireCanvas = container?.querySelector?.('#skf-fire-canvas');
    if (!layer && !fireCanvas) return;

    const targetPressure = layer ? Math.max(0, Math.min(1, parseFloat(layer.getAttribute('data-pressure')) || 0)) : 0;
    const targetBar = layer ? Math.max(0, parseFloat(layer.getAttribute('data-bar')) || 0) : 0;

    if (typeof this._burnerVisualPressure !== 'number') {
      this._burnerVisualPressure = targetPressure;
      this._burnerVisualBar = targetBar;
    }

    if (targetPressure <= 0.005 && this._burnerVisualPressure <= 0.005) {
      this._burnerVisualPressure = 0;
      this._burnerVisualBar = 0;
      this._burnerSparksState = [];
      if (fireCanvas) {
        const ctx = fireCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#070709';
          ctx.fillRect(0, 0, fireCanvas.width, fireCanvas.height);
        }
      }
      return;
    }

    // Einmalig vorberechnete 64x64 Noise-Tabelle & Blackbody-Feuer-Farbrampe (0 Allocations pro Frame)
    if (!this._burnerFireNoise) {
      const grid = new Float32Array(64 * 64);
      let seed = 0x5f3759df;
      for (let i = 0; i < grid.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        grid[i] = seed / 4294967296;
      }
      this._burnerFireNoise = grid;
    }
    if (!this._burnerFireLUT) {
      const stops = [
        [0.00, 7, 7, 9],
        [0.12, 26, 6, 5],
        [0.25, 128, 20, 8],
        [0.44, 218, 56, 10],
        [0.64, 250, 120, 20],
        [0.82, 253, 210, 48],
        [1.00, 255, 251, 232]
      ];
      const lut = new Uint8Array(256 * 3);
      for (let i = 0; i < 256; i++) {
        const t = i / 255;
        let s0 = stops[0];
        let s1 = stops[stops.length - 1];
        for (let k = 0; k < stops.length - 1; k++) {
          if (t >= stops[k][0] && t <= stops[k + 1][0]) {
            s0 = stops[k];
            s1 = stops[k + 1];
            break;
          }
        }
        const f = s1[0] > s0[0] ? (t - s0[0]) / (s1[0] - s0[0]) : 0;
        lut[i * 3] = Math.round(s0[1] + (s1[1] - s0[1]) * f);
        lut[i * 3 + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * f);
        lut[i * 3 + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * f);
      }
      this._burnerFireLUT = lut;
    }

    const noiseGrid = this._burnerFireNoise;
    const fireLUT = this._burnerFireLUT;
    const sampleNoise = (u, v) => {
      const fu = Math.floor(u);
      const fv = Math.floor(v);
      const x0 = fu & 63;
      const y0 = fv & 63;
      const x1 = (x0 + 1) & 63;
      const y1 = (y0 + 1) & 63;
      let tx = u - fu;
      let ty = v - fv;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const r0 = y0 << 6;
      const r1 = y1 << 6;
      const a = noiseGrid[r0 + x0];
      const b = noiseGrid[r0 + x1];
      const c = noiseGrid[r1 + x0];
      const d = noiseGrid[r1 + x1];
      return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
    };

    const fireCtx = fireCanvas ? fireCanvas.getContext('2d', { alpha: false }) : null;
    const fw = fireCanvas ? fireCanvas.width : 0;
    const fh = fireCanvas ? fireCanvas.height : 0;
    const fireImg = fireCtx ? fireCtx.createImageData(fw, fh) : null;
    const fireData = fireImg ? fireImg.data : null;
    if (fireData) {
      for (let i = 3; i < fireData.length; i += 4) fireData[i] = 255;
    }

    const svgNs = 'http://www.w3.org/2000/svg';
    const maxPool = 30;
    const getFireTop = (visP) => {
      const ignite = Math.min(1, visP / 0.14);
      const fhFrac = ignite * (0.36 + visP * 0.46);
      return Math.max(20, Math.min(54, 64 - fhFrac * 48));
    };

    const resetParticle = (p, initial = false) => {
      const visP = Math.max(0, this._burnerVisualPressure || 0);
      const visBar = Math.max(0, this._burnerVisualBar || 0);
      const currentFireTop = getFireTop(visP);
      p.wait = initial
        ? Math.random() * 0.65
        : (0.04 + Math.random() * Math.max(0.12, 0.55 - visP * 0.32));
      p.age = 0;
      p.maxLife = p.isBg
        ? (0.34 + Math.random() * 0.42)
        : (0.28 + Math.random() * 0.44);
      p.x = 12 + Math.random() * 56;
      // Direkt am oberen Glut-Saum / knapp über dem Feuer spawnen, damit sie in den dunklen Raum darüber schießen
      p.y = currentFireTop + 2 - Math.random() * 7;
      const spread = p.isBg ? 0.72 : 1.0;
      p.vx = (Math.random() - 0.5) * (54 + visBar * 7) * spread;
      p.vy = -(34 + Math.random() * (42 + visBar * 6)) * (p.isBg ? 0.8 : 1.0);
      p.size = p.isBg
        ? (0.35 + Math.random() * 0.25)
        : (0.48 + Math.random() * 0.32);
      if (p.el) p.el.setAttribute('opacity', '0');
    };

    const applySparkDom = (p) => {
      if (!p.el) return;
      if (p.wait > 0 || p.age <= 0 || p.age >= p.maxLife) {
        p.el.setAttribute('opacity', '0');
        return;
      }
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const maxLen = p.isBg ? 1.5 : 2.3;
      const trailLen = Math.min(maxLen, Math.max(0.7, speed * 0.018));
      const tx = p.x - (p.vx / speed) * trailLen;
      const ty = p.y - (p.vy / speed) * trailLen;

      const t = p.age / p.maxLife;
      const baseAlpha = t < 0.1 ? (t / 0.1) : (t > 0.86 ? Math.max(0, (1 - t) / 0.14) * 0.25 : Math.pow(1 - t, 1.5));
      const finalAlpha = baseAlpha * (p.isBg ? 0.55 : 0.94);
      const strokeColor = t < 0.14 ? '#ffb84d' : t < 0.52 ? '#ff7a18' : t < 0.8 ? '#ea4c0e' : '#9e1b0a';
      const strokeW = Math.max(0.3, (1 - t * 0.6) * p.size);

      p.el.setAttribute('x1', p.x.toFixed(1));
      p.el.setAttribute('y1', p.y.toFixed(1));
      p.el.setAttribute('x2', tx.toFixed(1));
      p.el.setAttribute('y2', ty.toFixed(1));
      p.el.setAttribute('stroke-width', strokeW.toFixed(2));
      p.el.setAttribute('stroke', strokeColor);
      p.el.setAttribute('opacity', finalAlpha.toFixed(2));
    };

    // Bestehende Funken-Positionen über Re-Renders hinweg nahtlos weiterführen
    let particles = Array.isArray(this._burnerSparksState) && this._burnerSparksState.length === maxPool
      ? this._burnerSparksState
      : null;

    if (layer) {
      if (!particles) {
        particles = [];
        for (let i = 0; i < maxPool; i++) {
          const isBg = i < Math.floor(maxPool * 0.4);
          const el = document.createElementNS(svgNs, 'line');
          el.setAttribute('stroke-linecap', 'round');
          el.setAttribute('opacity', '0');
          layer.appendChild(el);
          const p = { el, isBg, wait: 0, age: 0, maxLife: 0.45, x: 40, y: 42, vx: 0, vy: -45, size: 0.6 };
          resetParticle(p, true);
          particles.push(p);
        }
        this._burnerSparksState = particles;
      } else {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const el = document.createElementNS(svgNs, 'line');
          el.setAttribute('stroke-linecap', 'round');
          layer.appendChild(el);
          p.el = el;
          applySparkDom(p);
        }
      }
    } else {
      particles = [];
    }

    if (typeof this._burnerFireTime !== 'number') this._burnerFireTime = Math.random() * 50;
    if (typeof this._burnerGust !== 'number') this._burnerGust = 0;
    if (typeof this._burnerGustTarget !== 'number') this._burnerGustTarget = 0;
    if (typeof this._burnerNextGustIn !== 'number') this._burnerNextGustIn = 0.1;

    let lastTs = performance.now();
    const halfW = fw * 0.5;
    const halfH = fh * 0.5;
    const radSq = (halfW + 1.5) * (halfW + 1.5);

    const drawFireFrame = (visP, fireT, gust) => {
      if (!fireCtx || !fireImg || !fireData) return;
      if (visP <= 0.005) {
        fireCtx.fillStyle = '#070709';
        fireCtx.fillRect(0, 0, fw, fh);
        return;
      }

      const ignite = Math.min(1, visP / 0.14);
      const flameHeight = Math.max(0.06, ignite * (0.36 + visP * 0.46));
      const heatBoost = ignite * (0.78 + visP * 0.28);
      const scrollSpeed = 2.9 + visP * 2.5;
      const baseFloorMult = ignite * (0.48 + visP * 0.22);

      const scrollY = fireT * scrollSpeed;
      const flicker = 0.94 + sampleNoise(fireT * 8.5, 2.7) * 0.16;
      const windLean = gust * 0.09;

      for (let py = 0; py < fh; py++) {
        const dy = py - halfH;
        const dy2 = dy * dy;
        const ny = (fh - 1 - py) / (fh - 1); // 0 unten -> 1 oben
        const baseHeat = (1.06 - ny / flameHeight) * heatBoost;
        const baseFloor = Math.max(0, 1 - ny * 4.4) * baseFloorMult;
        const rowOff = py * fw;

        for (let px = 0; px < fw; px++) {
          const dx = px - halfW;
          const idx = (rowOff + px) << 2;
          if (dx * dx + dy2 > radSq) {
            fireData[idx] = 7;
            fireData[idx + 1] = 7;
            fireData[idx + 2] = 9;
            continue;
          }

          const nx = px / (fw - 1);
          const warpX = (sampleNoise(nx * 3.1 + 1.4, ny * 2.0 - scrollY * 0.85) - 0.5) * (0.14 + ny * 0.26);
          const warpY = (sampleNoise(nx * 5.2 + 7.1, ny * 2.8 - scrollY * 1.15) - 0.5) * 0.16;
          const wx = nx + warpX - windLean * ny;
          const wy = ny + warpY;

          const n1 = sampleNoise(wx * 4.8, wy * 1.85 - scrollY * 0.95);
          const n2 = sampleNoise(wx * 9.6 + 3.7, wy * 3.9 - scrollY * 1.65);
          const n3 = sampleNoise(wx * 17.5 - 2.3, wy * 7.6 - scrollY * 2.35);
          const turb = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;

          let temp = baseHeat + (turb - 0.45) * (0.78 + ny * 0.62) * flicker;
          if (temp < baseFloor) temp = baseFloor;

          const lutIdx = (temp <= 0 ? 0 : temp >= 1 ? 255 : (temp * 255) | 0) * 3;
          fireData[idx] = fireLUT[lutIdx];
          fireData[idx + 1] = fireLUT[lutIdx + 1];
          fireData[idx + 2] = fireLUT[lutIdx + 2];
        }
      }
      fireCtx.putImageData(fireImg, 0, 0);
    };

    if (drawImmediate) {
      drawFireFrame(this._burnerVisualPressure, this._burnerFireTime, this._burnerGust);
    }

    const tick = (now) => {
      if (!this.isRefineryModalOpen || (layer && !layer.isConnected) || (fireCanvas && !fireCanvas.isConnected)) {
        this._burnerSparksRaf = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      this._burnerFireTime += dt;

      // Sanfter Übergang von altem zu neuem Kesseldruck (Flamme wächst/schrumpft fließend statt neu zu laden)
      const ease = 1 - Math.exp(-dt * 4.2);
      const pDiff = targetPressure - this._burnerVisualPressure;
      if (Math.abs(pDiff) < 0.002) {
        this._burnerVisualPressure = targetPressure;
      } else {
        this._burnerVisualPressure += pDiff * ease;
      }
      const bDiff = targetBar - this._burnerVisualBar;
      if (Math.abs(bDiff) < 0.02) {
        this._burnerVisualBar = targetBar;
      } else {
        this._burnerVisualBar += bDiff * ease;
      }

      const visP = this._burnerVisualPressure;
      const visBar = this._burnerVisualBar;

      // Zackige Zugluft-Böen (normiert in -1..1) – treibt Feuerzungen und Funken gemeinsam
      this._burnerNextGustIn -= dt;
      if (this._burnerNextGustIn <= 0) {
        this._burnerGustTarget = (Math.random() - 0.5) * 2.0;
        this._burnerNextGustIn = 0.1 + Math.random() * 0.28;
      }
      this._burnerGust += (this._burnerGustTarget - this._burnerGust) * Math.min(1, dt * 10);
      const gust = this._burnerGust;

      // 1) Echtes, aufwärts züngelndes Ofenfeuer im Schauglas-Canvas
      drawFireFrame(visP, this._burnerFireTime, gust);

      const vxDamp = Math.pow(0.28, dt);
      const vyDamp = Math.pow(0.78, dt);
      const activeLimit = visP <= 0.05 ? 0 : Math.min(maxPool, Math.round(14 + visP * 16));
      let anySparkAlive = false;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const allowed = i < activeLimit;
        if (p.wait > 0) {
          if (!allowed) continue;
          p.wait -= dt;
          continue;
        }
        p.age += dt;
        if (p.age >= p.maxLife || p.y < 8 || p.x < 6 || p.x > 74) {
          if (allowed) {
            resetParticle(p, false);
          } else {
            p.wait = 0.25;
            p.age = 0;
            if (p.el) p.el.setAttribute('opacity', '0');
          }
          continue;
        }

        anySparkAlive = true;
        // Böe + individueller Zufalls-Kick + gemäßigter Auftrieb (dt-normiert für 60/120 Hz)
        const kickScale = p.isBg ? 0.65 : 1.0;
        p.vx = (p.vx + gust * dt * 115 * kickScale + (Math.random() - 0.5) * 340 * dt * kickScale) * vxDamp;
        p.vy = (p.vy - (68 + visBar * 7) * dt * (p.isBg ? 0.8 : 1.0)) * vyDamp;

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        applySparkDom(p);
      }

      if (targetPressure <= 0.005 && visP <= 0.005 && !anySparkAlive) {
        this._burnerSparksRaf = null;
        return;
      }

      this._burnerSparksRaf = requestAnimationFrame(tick);
    };

    this._burnerSparksRaf = requestAnimationFrame(tick);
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
      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.furnaceTier || 1);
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

      const durationMs = getRefinerySmeltDurationMs(oreKey, this.refinery?.furnaceTier || 1);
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
