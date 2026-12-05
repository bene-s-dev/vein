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

class _DepotModalMixin {
  openDepotModal(tab = null) {
    this.isDepotModalOpen = true;
    if (this.scene) {
      this.scene.isPaused = true;
    }
    if (!this.depot) {
      this.depot = { ores: {}, products: {}, capacity: 10, tier: 1 };
    }
    if (tab && ['storage', 'upgrades', 'shop'].includes(tab)) {
      this.depot.currentTab = tab;
    }
    this.renderDepotModal();
  }

  renderDepotModal() {
    if (!this.modalEl || !this.modalTitleEl || !this.modalBodyEl) return;

    this.modalTitleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; color: #FA9549;">
        ${icon('warehouse', '', 18)}
        <span>DEPOT</span>
      </div>
    `;

    const totalStored = this.getDepotTotalCount();
    const capacity = this.getDepotCapacity();
    const occPct = Math.min(100, Math.round((totalStored / capacity) * 100));
    const isFull = totalStored >= capacity;
    const totalVal = this.getDepotTotalValue();
    const freeDepot = Math.max(0, capacity - totalStored);

    // Erzzählung im Laderaum des Bohrers
    const cargoOreCounts = {};
    let playerCargoBarCount = 0;
    (this.player.cargo || []).forEach(item => {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        playerCargoBarCount++;
      } else {
        cargoOreCounts[item] = (cargoOreCounts[item] || 0) + 1;
      }
    });
    const playerCargoOreLength = Object.values(cargoOreCounts).reduce((s, v) => s + v, 0);

    const playerProducts = this.player.factoryProducts || {};
    const totalPlayerProdCount = Object.values(playerProducts).reduce((s, v) => s + v, 0) + playerCargoBarCount;
    const totalPlayerItems = playerCargoOreLength + totalPlayerProdCount;

    const currentTier = this.depot.tier || 1;
    const nextTierData = DEPOT_TIERS.find(t => t.tier === currentTier + 1);

    let canAffordDepotComp = true;
    if (nextTierData && nextTierData.costComp) {
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        if ((this.player.components[compKey] || 0) < need) canAffordDepotComp = false;
      }
    }
    const canAffordDepot = nextTierData && (this.player.cash >= nextTierData.costCash) && canAffordDepotComp;

    const totalStoredOresCount = Object.values(this.depot.ores || {}).reduce((s, v) => s + v, 0);
    const totalStoredGoodsCount = Object.values(this.depot.products || {}).reduce((s, v) => s + v, 0);

    // 2. OBERES INVENTAR: ERZE & MINERALIEN

    // 3. OBERES INVENTAR: ERZE & MINERALIEN
    let oresItemsHtml = '';
    let filledOresCount = 0;

    const oreKeys = Object.keys(ORE_DATA).filter(k => {
      const inDepot = this.depot.ores?.[k] || 0;
      const inCargo = cargoOreCounts[k] || 0;
      return inDepot > 0 || inCargo > 0;
    });

    oreKeys.forEach(key => {
      filledOresCount++;
      const depotCount = this.depot.ores?.[key] || 0;
      const inCargo = cargoOreCounts[key] || 0;
      const data = ORE_DATA[key] || { name: key };
      const canDeposit = inCargo > 0 && freeDepot > 0;

      oresItemsHtml += `
        <div class="depot-ore-card" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          cursor: pointer;
          user-select: none;
          -webkit-tap-highlight-color: transparent;
          outline: none;
        " title="${data.name}: ${depotCount}x im Depot${inCargo > 0 ? ` · ${inCargo}x im Bohrer` : ''} (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #FA9549;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          ${inCargo > 0 ? `
            <span style="
              position: absolute;
              top: 5px;
              left: 5px;
              background: rgba(16, 185, 129, 0.25);
              border: 1px solid rgba(16, 185, 129, 0.5);
              color: #34d399;
              font-size: 9px;
              font-weight: 800;
              padding: 1px 4px;
              border-radius: 99px;
              line-height: 1.2;
              box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
            ">+${inCargo}</span>
          ` : ''}

          <!-- Stein Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${oreIcon(key, 28)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${data.name}</span>
        </div>
      `;
    });

    // Leerer Zustand für Erze
    if (filledOresCount === 0) {
      oresItemsHtml = `
        <div style="grid-column: 1 / -1; padding: 20px 12px; text-align: center; color: #64748b; font-size: 11.5px; background: rgba(5, 8, 15, 0.4); border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 10px;">
          Keine Erze im Depot gelagert
        </div>
      `;
    }

    // 4. UNTERES INVENTAR: WAREN & BAUTEILE
    let goodsItemsHtml = '';
    let filledGoodsCount = 0;

    // Barren im Depot
    const refinedBarKeys = Object.entries(REFINED_ORE_DATA).map(([_, r]) => r.key).filter(k => {
      return (this.depot.products?.[k] || 0) > 0;
    });

    refinedBarKeys.forEach(key => {
      filledGoodsCount++;
      const depotCount = this.depot.products?.[key] || 0;
      const name = getRefinedOreName(key.replace('bar_', ''));

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="product" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: default;
        " title="${name}: ${depotCount}x im Depot">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #d97706;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${itemDisplayIcon(key, 26)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${name}</span>
        </div>
      `;
    });

    // Fabrikprodukte im Depot
    const factoryKeys = Object.keys(FACTORY_PRODUCTS).filter(k => {
      return (this.depot.products?.[k] || 0) > 0;
    });

    factoryKeys.forEach(key => {
      filledGoodsCount++;
      const depotCount = this.depot.products?.[key] || 0;
      const name = FACTORY_PRODUCTS[key]?.name || key;

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="product" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: pointer;
          touch-action: manipulation;
          transition: transform 0.1s, border-color 0.15s;
        " title="${name}: ${depotCount}x im Depot (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #7c3aed;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${depotCount}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${itemDisplayIcon(key, 26)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${name}</span>
        </div>
      `;
    });

    // Bauteile im Depot
    const compKeys = Object.keys(COMPONENT_DATA).filter(k => {
      return (this.player.components?.[k] || 0) > 0;
    });

    compKeys.forEach(key => {
      filledGoodsCount++;
      const count = this.player.components?.[key] || 0;
      const compInfo = COMPONENT_DATA[key] || { name: key, icon: 'box', color: '#c084fc' };

      goodsItemsHtml += `
        <div class="depot-goods-card" data-type="component" data-key="${key}" style="
          position: relative;
          background: #121417;
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 5px 8px 5px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          min-height: 90px;
          box-sizing: border-box;
          user-select: none;
          cursor: pointer;
          touch-action: manipulation;
          transition: transform 0.1s, border-color 0.15s;
        " title="${compInfo.name}: ${count}x vorhanden (Klicken für Details)">
          <!-- Anzahl Badge -->
          <span style="
            position: absolute;
            top: 5px;
            right: 5px;
            background: #7c3aed;
            color: #ffffff;
            font-size: 10px;
            font-weight: 800;
            padding: 1px 5px;
            border-radius: 99px;
            line-height: 1.2;
            box-shadow: 0 2px 5px rgba(0, 0, 0, 0.5);
          ">${count}x</span>

          <!-- Icon -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; color: ${compInfo.color || '#c084fc'};">
            ${icon(compInfo.icon, '', 24)}
          </div>

          <!-- Name -->
          <span class="depot-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            line-height: 1.15;
            margin-top: 6px;
            max-width: 100%;
            white-space: normal;
            overflow: visible;
            text-overflow: clip;
            word-break: break-word;
            hyphens: auto;
          ">${compInfo.name}</span>
        </div>
      `;
    });

    // Leerer Zustand für Waren
    if (filledGoodsCount === 0) {
      goodsItemsHtml = `
        <div style="grid-column: 1 / -1; padding: 20px 12px; text-align: center; color: #64748b; font-size: 11.5px; background: rgba(5, 8, 15, 0.4); border: 1px dashed rgba(255, 255, 255, 0.08); border-radius: 10px;">
          Keine Barren oder Waren im Depot gelagert
        </div>
      `;
    }

    const barColor = isFull ? '#ef4444' : (occPct > 80 ? '#f59e0b' : '#FA9549');
    const storageStatusBarHtml = `
      <div style="
        background: #121417;
        border: 1px solid ${isFull ? 'rgba(239, 68, 68, 0.35)' : 'rgba(255, 255, 255, 0.12)'};
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        border-radius: 10px;
        padding: 10px 14px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        box-sizing: border-box;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: #f8fafc; letter-spacing: 0.3px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('warehouse', '', 14)} Depot-Kapazität
            </span>
            <span style="font-size: 10px; font-weight: 800; color: ${barColor}; background: ${isFull ? 'rgba(239, 68, 68, 0.15)' : 'rgba(250, 149, 73, 0.15)'}; padding: 1px 6px; border-radius: 4px;">
              Stufe ${currentTier}/10
            </span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 12px; font-weight: 800; color: ${barColor};">
              ${totalStored} / ${capacity} Plätze (${occPct}%)
            </span>
            ${isFull ? `
              <span style="background: rgba(239, 68, 68, 0.2); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.4); font-size: 9.5px; font-weight: 800; padding: 1px 6px; border-radius: 4px;">
                DEPOT VOLL
              </span>
            ` : `
              <span style="background: rgba(16, 185, 129, 0.15); color: #10b981; font-size: 9.5px; font-weight: 700; padding: 1px 6px; border-radius: 4px;">
                ${freeDepot} frei
              </span>
            `}
          </div>
        </div>

        <!-- Progress bar -->
        <div style="width: 100%; height: 6px; background: rgba(255, 255, 255, 0.08); border-radius: 99px; overflow: hidden; position: relative;">
          <div style="height: 100%; width: ${occPct}%; background: ${barColor}; border-radius: 99px; transition: width 0.3s ease;"></div>
        </div>

        <!-- Breakdown -->
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #94a3b8; flex-wrap: wrap; gap: 4px;">
          <span>${totalStoredOresCount} Erze · ${totalStoredGoodsCount} Barren & Waren</span>
          <span>Gesamtwert: <strong style="color: #fbbf24;">€${totalVal.toLocaleString()}</strong></span>
        </div>
      </div>
    `;

    const oresSectionHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('stone', '', 12)} Erze (${totalStoredOresCount})
          </span>
        </div>

        <div style="
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
          gap: 8px;
        ">
          ${oresItemsHtml}
        </div>
      </div>
    `;

    const goodsSectionHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('layers', '', 12)} Waren (${totalStoredGoodsCount})
          </span>
        </div>

        <div style="
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
          gap: 8px;
        ">
          ${goodsItemsHtml}
        </div>
      </div>
    `;

    // --- TAB-SYSTEM: 1. LAGER | 2. AUSBAU | 3. SHOP ---
    if (!this.depot.currentTab || !['storage', 'upgrades', 'shop'].includes(this.depot.currentTab)) {
      this.depot.currentTab = 'storage';
    }
    const currentTab = this.depot.currentTab;

    const depotTabs = [
      { id: 'storage', label: 'Lager', icon: 'warehouse', badge: `${totalStored}/${capacity}` },
      { id: 'upgrades', label: 'Ausbau', icon: 'arrow-up-circle', badge: null },
      { id: 'shop', label: 'Ausrüstung', icon: 'backpack', badge: null }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${depotTabs.map(t => {
      const isActive = currentTab === t.id;
      return `
            <button class="register-tab depot-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              ${t.badge ? `<span class="tab-badge">${t.badge}</span>` : ''}
            </button>
          `;
    }).join('')}
      </div>
    `;

    let tabContentHtml = '';

    if (currentTab === 'storage') {
      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          ${storageStatusBarHtml}
          ${oresSectionHtml}
          ${goodsSectionHtml}
        </div>
      `;
    } else if (currentTab === 'upgrades') {
      // 1. Kompakter Gebäude-Ausbau (Depot)
      const curTierInfo = DEPOT_TIERS.find(t => t.tier === currentTier) || DEPOT_TIERS[0];
      let depotUpgradeBtnHtml = '';
      if (nextTierData) {
        const compBadgesHtml = nextTierData.costComp ? Object.entries(nextTierData.costComp).map(([compKey, need]) => {
          const have = this.player.components[compKey] || 0;
          const isMet = have >= need;
          const compIconName = COMPONENT_ICONS[compKey] || 'box';
          const cName = COMPONENT_DATA[compKey]?.name || compKey;
          return `
            <span style="background: rgba(192, 132, 252, 0.14); color: ${isMet ? '#c084fc' : '#ef4444'}; font-weight: 700; font-size: 10.5px; padding: 2px 6px; border-radius: 6px; display: inline-flex; align-items: center; gap: 3px; white-space: nowrap;">
              ${icon(compIconName, '', 11)} ${need}x ${cName} <span style="font-size: 9.5px; opacity: 0.85;">(${have}/${need})</span>
            </span>
          `;
        }).join('') : '';

        depotUpgradeBtnHtml = `
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
            <span style="background: rgba(251, 191, 36, 0.14); color: ${this.player.cash >= nextTierData.costCash ? '#fbbf24' : '#ef4444'}; font-weight: 800; font-size: 11.5px; padding: 2px 7px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; flex-shrink: 0;">
              ${icon('coins', '', 12)} €${nextTierData.costCash.toLocaleString()}
            </span>
            ${compBadgesHtml}
            <div style="width: 105px; min-width: 105px; flex-shrink: 0;">
              <button id="btn-depot-upgrade" class="btn-buy" style="width: 100%; height: 30px; padding: 0 6px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box;" ${canAffordDepot ? '' : 'disabled'}>
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        depotUpgradeBtnHtml = `
          <div style="width: 105px; min-width: 105px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
            <span style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">
              ${icon('award', '', 12)} MAX
            </span>
          </div>
        `;
      }

      const depotSegmentsHtml = DEPOT_TIERS.map(t => {
        const cls = t.tier < currentTier ? 'completed' : (t.tier === currentTier ? 'active' : (t.tier === currentTier + 1 ? 'next' : 'locked'));
        return `<div class="seg-step ${cls}" title="Stufe ${t.tier}: ${t.capacity} Plätze">${t.tier}</div>`;
      }).join('');

      const depotNextCompBadges = nextTierData?.costComp ? Object.entries(nextTierData.costComp).map(([compKey, need]) => {
        const have = this.player.components[compKey] || 0;
        const isMet = have >= need;
        const compIconName = COMPONENT_ICONS[compKey] || 'box';
        const cName = COMPONENT_DATA[compKey]?.name || compKey;
        return `<span class="ind-mono" style="background: rgba(192, 132, 252, 0.14); border: 1px solid ${isMet ? 'rgba(192, 132, 252, 0.4)' : 'rgba(239, 68, 68, 0.4)'}; color: ${isMet ? '#c084fc' : '#f87171'}; font-weight: 700; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon(compIconName, '', 11)} ${need}× ${cName} (${have}/${need})</span>`;
      }).join('') : '';

      const compactBuildingHtml = `
        <div class="tech-category-card">
          <div class="cat-header-row">
            <div class="cat-title-wrap">
              ${icon('warehouse', '', 16)}
              <span>DEPOT</span>
            </div>
            <div class="cat-status-pill">Stufe ${currentTier}/${DEPOT_TIERS.length} · <strong style="color: #34d399;">${capacity} Plätze</strong></div>
          </div>
          <div class="segmented-progress-bar">
            ${depotSegmentsHtml}
          </div>
          <div class="cat-action-row" style="padding: 10px 12px; gap: 10px;">
            ${nextTierData ? `
              <div class="cat-next-desc" style="display: flex; flex-direction: row !important; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1 1 auto; min-width: 0;">
                <strong style="color: #F8FAFC; font-size: 13px; white-space: nowrap;">${nextTierData.label || `Depot Stufe ${nextTierData.tier}`}</strong>
                <span class="ind-mono" style="background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.35); color: #FA9549; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; white-space: nowrap;">${nextTierData.capacity} Plätze</span>
                <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); border: 1px solid ${this.player.cash >= nextTierData.costCash ? 'rgba(251, 191, 36, 0.35)' : 'rgba(239, 68, 68, 0.4)'}; color: ${this.player.cash >= nextTierData.costCash ? '#fbbf24' : '#f87171'}; font-weight: 800; font-size: 11px; padding: 3px 8px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; white-space: nowrap;">${icon('coins', '', 12)} €${nextTierData.costCash.toLocaleString('de-DE')}</span>
                ${depotNextCompBadges}
              </div>
              <button id="btn-depot-upgrade" class="btn-buy" style="min-width: 116px; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; flex-shrink: 0;" ${canAffordDepot ? '' : 'disabled'}>
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            ` : `
              <div class="cat-next-desc" style="flex-direction: row !important;"><strong>Maximale Depot-Stufe erreicht</strong></div>
              <span class="ind-mono" style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.35); padding: 4px 10px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px;">${icon('award', '', 12)} MAX</span>
            `}
          </div>
        </div>
      `;

      // 2. Bohrer-Upgrades (alle 6 Tracks)
      const drillerSectionsHtml = this.renderDrillerUpgradeCards('depot');

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <!-- Gebäude-Ausbau (Kompakt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('building-2', '', 13)} Gebäude-Ausbau
            </span>
          </div>
          ${compactBuildingHtml}

          <!-- Bohrer-Ausbau (Werkstatt) -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; margin-bottom: -2px;">
            <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
              ${drillerVehicleIcon(16)} Bohrer-Upgrades
            </span>
            <span style="font-size: 10.5px; color: #94a3b8;">Montiere erforschte Bauteile</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${drillerSectionsHtml}
          </div>
        </div>
      `;
    } else if (currentTab === 'shop') {
      const currentGadgets = this.player.gadgets || {};
      const gadgetsItems = EXPEDITION_ITEMS.filter(i => i.category === 'gadget');
      const tubeItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'tube');
      const fuelItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'fuel');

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

      const renderShopGadget = (item) => {
        const count = currentGadgets[item.key] || 0;
        const itemPrice = getExpeditionItemPrice(this.player, item);
        const needsCargoSpace = (item.key === 'fuel_canister' || item.key === 'repair_kit');
        const cargoBlocked = needsCargoSpace && this.player.isCargoFull;
        const canAfford = this.player.cash >= itemPrice && !cargoBlocked;
        const isResearched = isExpeditionItemResearched(this.player, item);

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
              <div style="width: 36px; height: 36px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border-radius: 8px; border: 1px solid rgba(255,255,255,0.06); color: #FA9549;">
            <div style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 auto;">
              <div style="width: 38px; height: 38px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border-radius: 8px; border: 1px solid rgba(255,255,255,0.06); color: #FA9549;">
                ${icon(item.icon || 'package', '', 20)}
              </div>
              <div style="min-width: 0; flex: 1 1 auto;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span style="font-size: 12.5px; font-weight: 700; color: #f8fafc; white-space: normal; line-height: 1.25;">${item.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 5px; background: rgba(168,85,247,0.15); color: #a855f7; white-space: nowrap; flex-shrink: 0; text-align: center; display: inline-flex; align-items: center; justify-content: center;">${item.badge}</span>
                  ${!isResearched ? `<span style="font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 5px; background: rgba(239, 68, 68, 0.18); color: #ef4444; border: 1px solid rgba(239, 68, 68, 0.3); white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 3px;">${icon('lock', '', 11)} Im Labor erforschen</span>` : ''}
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span style="font-size: 13px; font-weight: 700; color: #f8fafc; line-height: 1.25;">${item.name}</span>
                  <span style="font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 4px; background: rgba(168,85,247,0.16); border: 1px solid rgba(168,85,247,0.28); color: #c084fc; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center;">${item.badge}</span>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.35; margin-top: 2px;">
                  ${item.desc}${needsCargoSpace ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                <div style="font-size: 11px; color: #94a3b8; line-height: 1.4; margin-top: 4px;">
                  ${item.desc}${(needsCargoSpace && !String(item.desc || '').includes('Inventar')) ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}
                </div>
              </div>
            </div>
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              ${isResearched ? `
                <span style="font-size: 11px; font-weight: 700; color: #FA9549; background: rgba(250, 149, 73,0.15); padding: 2px 7px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 68px; text-align: center; justify-content: center; display: inline-flex;">
                <span style="font-size: 11px; font-weight: 700; color: #FA9549; background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.25); height: 32px; padding: 0 10px; border-radius: 6px; white-space: nowrap; font-variant-numeric: tabular-nums; flex-shrink: 0; min-width: 78px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;">
                  Vorrat: ${count}
                </span>
                <div style="width: 115px; min-width: 115px; flex-shrink: 0;">
                  <button id="btn-buy-${item.key}" class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${itemPrice}" style="width: 100%; height: 30px; padding: 0 4px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'};" ${canAfford ? '' : 'disabled'}>
                <div style="width: 128px; min-width: 128px; flex-shrink: 0;">
                  <button id="btn-buy-${item.key}" class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${itemPrice}" style="width: 100%; height: 32px; padding: 0 8px; font-size: 11px; font-weight: 800; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; box-sizing: border-box; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'};" ${canAfford ? '' : 'disabled'}>
                    ${cargoBlocked ? 'Inventar voll' : `+ Kaufen (€${itemPrice.toLocaleString('de-DE')})`}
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
      };

      tabContentHtml = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('radio-tower', '', 12)} Untertage-Stationen
            </span>
            <div style="display: flex; flex-direction: column; gap: 8px;">
              ${tracksHtml}
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 8px;">
            <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('package', '', 12)} Verbrauchsgüter & Gadgets
            </span>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${gadgetsItems.map(renderShopGadget).join('')}
            </div>
          </div>
        </div>
      `;
    }

    // Zusammenbau des scrollbaren Modals mit linker Basis-Rail
    const depotBaseBarHtml = renderBaseTerminalBar(this, 'depot');
    this.modalBodyEl.innerHTML = wrapWithSideRail(
      depotBaseBarHtml,
      `
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${tabContentHtml}
        </div>
      `,
      'register-tab-container'
    );
    bindBaseTerminalBar(this.modalBodyEl, this);

    if (currentTab === 'storage') {
      this.setFloatingAction(`
        <button id="btn-depot-all-ores" class="btn-buy btn-flyover" style="gap: 6px;" ${playerCargoOreLength > 0 && freeDepot > 0 ? '' : 'disabled'}>
          ${icon('arrow-down-to-line', '', 14)}
          <span>Alle Erze einlagern (${playerCargoOreLength})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-depot-all-ores');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            this.depositAllOres();
          };
        }
      });
    } else if (currentTab === 'upgrades' && nextTierData && canAffordDepot) {
      this.setFloatingAction(`
        <button id="btn-depot-floating-upgrade" class="btn-buy btn-flyover" style="gap: 6px; background: #10B981;">
          ${icon('wrench', '', 14)}
          <span>Depot ausbauen auf Stufe ${nextTierData.tier}</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-depot-floating-upgrade');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            this.upgradeDepot();
          };
        }
      });
    } else {
      this.clearFloatingAction();
    }

    try {
      soundFx.stopAllLoops?.();
    } catch (_) { }
    document.body.classList.add('modal-open');
    this.modalEl.style.display = 'flex';
    refreshIcons(this.modalEl);

    // Event Listener anbinden
    this.attachDepotEventListeners();
  }

  attachDepotEventListeners() {
    const body = this.modalBodyEl;
    if (!body) return;

    // Tab-Umschaltung
    body.querySelectorAll('.depot-tab-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tab = btn.getAttribute('data-tab');
        if (tab) {
          this.depot.currentTab = tab;
          this.renderDepotModal();
        }
      };
    });

    // Bulk Aktionen: Nur Erze aus dem Bohrer einlagern
    const btnAllOres = document.getElementById('btn-depot-all-ores');
    if (btnAllOres) {
      btnAllOres.onclick = (e) => {
        e.stopPropagation();
        this.depositAllOres();
      };
    }

    // Klick auf Erz-Kachel öffnet das Info-Popup
    body.querySelectorAll('.depot-ore-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showOreInfoModal(key, this.scene);
        }
      };
    });

    // Klick auf Waren- & Bauteil-Kachel öffnet das neue Waren-Info-Popup
    body.querySelectorAll('.depot-goods-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showGoodsInfoModal(key, this.scene);
        }
      };
    });

    // Ausbau (in Tab 2 oder Floating)
    const btnUpgrade = body.querySelector('#btn-depot-upgrade');
    if (btnUpgrade) {
      btnUpgrade.onclick = (e) => {
        e.stopPropagation();
        this.upgradeDepot();
      };
    }
    const btnFloatingUpgrade = document.getElementById('btn-depot-floating-upgrade');
    if (btnFloatingUpgrade) {
      btnFloatingUpgrade.onclick = (e) => {
        e.stopPropagation();
        this.upgradeDepot();
      };
    }

    // Bohrer-Upgrades Montage-Handler im Depot registrieren
    this.bindDrillerMountHandlers('depot', () => this.renderDepotModal());

    // Expeditions-Ausrüstung & Untertage-Stationen kaufen
    body.querySelectorAll('.btn-buy-gadget').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-gadget');
        const price = parseInt(btn.getAttribute('data-price'), 10);
        if (this.buyGadget(key, price)) {
          this.renderDepotModal();
        }
      };
    });
  }

  depositOre(oreKey, count = 1) {
    if (!this.depot.ores) this.depot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let deposited = 0;
    for (let i = this.player.cargo.length - 1; i >= 0 && deposited < count && deposited < freeCapacity; i--) {
      if (this.player.cargo[i] === oreKey) {
        this.player.cargo.splice(i, 1);
        this.depot.ores[oreKey] = (this.depot.ores[oreKey] || 0) + 1;
        deposited++;
      }
    }

    if (deposited > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawOre(oreKey, count = 1) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist voll!');
      return;
    }

    let withdrawn = 0;
    while (withdrawn < count && !this.player.isCargoFull && this.depot.ores[oreKey] > 0) {
      this.depot.ores[oreKey]--;
      this.player.cargo.push(oreKey);
      withdrawn++;
    }

    if (withdrawn > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawFillOre(oreKey) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist bereits voll!');
      return;
    }

    let moved = 0;
    while (this.depot.ores[oreKey] > 0 && !this.player.isCargoFull) {
      this.depot.ores[oreKey]--;
      this.player.cargo.push(oreKey);
      moved++;
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `🚜 ${moved}x ${ORE_DATA[oreKey]?.name || oreKey} in den Laderaum geladen!`);
    }
  }

  fillCargoFromDepot() {
    if (!this.depot.ores) return;
    if (this.player.freeCargoSlots <= 0) {
      this.scene.events.emit('notify', '⚠️ Bohrer-Laderaum ist bereits voll!');
      return;
    }

    let moved = 0;
    for (const [oreKey, qty] of Object.entries(this.depot.ores)) {
      while (this.depot.ores[oreKey] > 0 && !this.player.isCargoFull) {
        this.depot.ores[oreKey]--;
        this.player.cargo.push(oreKey);
        moved++;
      }
      if (this.player.isCargoFull) break;
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `🚜 ${moved}x Erze aus dem Depot in den Laderaum geladen!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze im Depot vorhanden.');
    }
  }

  sellDepotOre(oreKey, count = 1) {
    if (!this.depot.ores || (this.depot.ores[oreKey] || 0) <= 0) return;
    const val = ORE_DATA[oreKey]?.value || 0;
    const available = this.depot.ores[oreKey];
    const toSell = Math.min(available, count);

    this.depot.ores[oreKey] -= toSell;
    const earned = val * toSell;
    this.player.cash += earned;

    soundFx.playPurchase();
    if (this.scene.hud) this.scene.hud.update();
    this.renderDepotModal();
    this.scene.events.emit('notify', `💰 ${toSell}x ${ORE_DATA[oreKey]?.name || oreKey} aus Depot verkauft für +€${earned}!`);
  }

  sellAllDepotOres() {
    if (!this.depot.ores) return;
    let totalEarned = 0;
    let totalCount = 0;

    for (const [oreKey, qty] of Object.entries(this.depot.ores)) {
      if (qty > 0) {
        const val = ORE_DATA[oreKey]?.value || 0;
        totalEarned += val * qty;
        totalCount += qty;
        this.depot.ores[oreKey] = 0;
      }
    }

    if (totalCount > 0) {
      this.player.cash += totalEarned;
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `💰 Alle ${totalCount} Depot-Erze verkauft für +€${totalEarned.toLocaleString()}!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze im Depot zum Verkaufen.');
    }
  }

  depositProduct(productKey, count = 1) {
    if (!this.depot.products) this.depot.products = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let moved = 0;
    // 1. Aus player.factoryProducts
    if (this.player.factoryProducts && (this.player.factoryProducts[productKey] || 0) > 0) {
      const available = this.player.factoryProducts[productKey];
      const toMove = Math.min(available, count, freeCapacity);
      this.player.factoryProducts[productKey] -= toMove;
      this.depot.products[productKey] = (this.depot.products[productKey] || 0) + toMove;
      moved += toMove;
    }

    // 2. Aus player.cargo (falls dort als bar_* gelagert)
    if (moved < count && moved < freeCapacity && this.player.cargo) {
      for (let i = this.player.cargo.length - 1; i >= 0 && moved < count && moved < freeCapacity; i--) {
        if (this.player.cargo[i] === productKey) {
          this.player.cargo.splice(i, 1);
          this.depot.products[productKey] = (this.depot.products[productKey] || 0) + 1;
          moved++;
        }
      }
    }

    if (moved > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawProduct(productKey, count = 1) {
    if (!this.depot.products || (this.depot.products[productKey] || 0) <= 0) return;
    if (!this.player.factoryProducts) this.player.factoryProducts = {};

    const available = this.depot.products[productKey] || 0;
    const toMove = Math.min(available, count);
    if (toMove > 0) {
      this.depot.products[productKey] -= toMove;
      this.player.factoryProducts[productKey] = (this.player.factoryProducts[productKey] || 0) + toMove;
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
    }
  }

  withdrawAllProducts() {
    if (!this.depot.products) return;
    if (!this.player.factoryProducts) this.player.factoryProducts = {};
    let count = 0;
    for (const [prodKey, qty] of Object.entries(this.depot.products)) {
      if (qty > 0) {
        this.player.factoryProducts[prodKey] = (this.player.factoryProducts[prodKey] || 0) + qty;
        count += qty;
        this.depot.products[prodKey] = 0;
      }
    }
    if (count > 0) {
      soundFx.playClick();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${count}x Waren ins persönliche Inventar übernommen!`);
    }
  }

  sellDepotProduct(productKey, count = 1) {
    if (!this.depot.products || (this.depot.products[productKey] || 0) <= 0) return;
    let val = FACTORY_PRODUCTS[productKey]?.value || 0;
    let name = FACTORY_PRODUCTS[productKey]?.name || productKey;
    if (productKey.startsWith('bar_')) {
      const rawKey = productKey.replace('bar_', '');
      val = getRefinedOreNetValue(rawKey);
      name = getRefinedOreName(rawKey);
    }
    const available = this.depot.products[productKey];
    const toSell = Math.min(available, count);

    this.depot.products[productKey] -= toSell;
    const earned = val * toSell;
    this.player.cash += earned;

    soundFx.playPurchase();
    if (this.scene.hud) this.scene.hud.update();
    this.renderDepotModal();
    this.scene.events.emit('notify', `💰 ${toSell}x ${name} verkauft für +€${earned.toLocaleString()}!`);
  }

  sellAllDepotProducts() {
    if (!this.depot.products) return;
    let totalEarned = 0;
    let totalCount = 0;

    for (const [prodKey, qty] of Object.entries(this.depot.products)) {
      if (qty > 0) {
        let val = FACTORY_PRODUCTS[prodKey]?.value || 0;
        if (prodKey.startsWith('bar_')) {
          const rawKey = prodKey.replace('bar_', '');
          val = getRefinedOreNetValue(rawKey);
        }
        totalEarned += val * qty;
        totalCount += qty;
        this.depot.products[prodKey] = 0;
      }
    }

    if (totalCount > 0) {
      this.player.cash += totalEarned;
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `💰 Alle ${totalCount} Depot-Waren verkauft für +€${totalEarned.toLocaleString()}!`);
    } else {
      this.scene.events.emit('notify', 'Keine Waren im Depot zum Verkaufen.');
    }
  }

  depositAllOres() {
    if (!this.depot.ores) this.depot.ores = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }
    if (!this.player.cargo || this.player.cargo.length === 0) {
      this.scene.events.emit('notify', 'Laderaum enthält keine Erze.');
      return;
    }

    let moved = 0;
    const remainingCargo = [];
    for (const item of this.player.cargo) {
      if (typeof item === 'string' && item.startsWith('bar_')) {
        remainingCargo.push(item);
        continue;
      }
      if (moved < freeCapacity) {
        this.depot.ores[item] = (this.depot.ores[item] || 0) + 1;
        moved++;
      } else {
        remainingCargo.push(item);
      }
    }
    this.player.cargo = remainingCargo;
    if (moved > 0) {
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${moved}x Erze ins Depot eingelagert!`);
    } else {
      this.scene.events.emit('notify', 'Keine Erze zum Einlagern vorhanden.');
    }
  }

  depositAllProducts() {
    if (!this.depot.products) this.depot.products = {};
    const capacity = this.getDepotCapacity();
    const freeCapacity = capacity - this.getDepotTotalCount();
    if (freeCapacity <= 0) {
      this.scene.events.emit('notify', `⚠️ Depot ist voll (${capacity}/${capacity})! Baue die Lagerkapazität aus.`);
      return;
    }

    let moved = 0;
    // 1. Aus player.factoryProducts
    for (const [key, qty] of Object.entries(this.player.factoryProducts || {})) {
      if (qty > 0 && moved < freeCapacity) {
        const canMove = Math.min(qty, freeCapacity - moved);
        this.player.factoryProducts[key] -= canMove;
        this.depot.products[key] = (this.depot.products[key] || 0) + canMove;
        moved += canMove;
      }
    }

    // 2. Aus player.cargo (falls dort noch Barren lagern)
    if (this.player.cargo && moved < freeCapacity) {
      for (let i = this.player.cargo.length - 1; i >= 0 && moved < freeCapacity; i--) {
        const item = this.player.cargo[i];
        if (typeof item === 'string' && item.startsWith('bar_')) {
          this.player.cargo.splice(i, 1);
          this.depot.products[item] = (this.depot.products[item] || 0) + 1;
          moved++;
        }
      }
    }

    if (moved > 0) {
      soundFx.playPurchase();
      if (this.scene.hud) this.scene.hud.update();
      this.renderDepotModal();
      this.scene.events.emit('notify', `📦 ${moved}x Fabrik-Erzeugnisse ins Depot eingelagert!`);
    } else {
      this.scene.events.emit('notify', 'Keine Fabrik-Erzeugnisse zum Einlagern vorhanden.');
    }
  }

  depositAll() {
    this.depositAllOres();
    this.depositAllProducts();
  }

  upgradeDepot() {
    const currentTier = this.depot.tier || 1;
    const nextTierData = DEPOT_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Depot hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash}`);
      return;
    }

    if (nextTierData.costComp) {
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        if ((this.player.components[compKey] || 0) < need) {
          this.scene.events.emit('notify', `Fehlendes Bauteil für Ausbau: ${need}x ${compKey}`);
          return;
        }
      }
      for (const [compKey, need] of Object.entries(nextTierData.costComp)) {
        this.player.components[compKey] -= need;
      }
    }

    this.player.cash -= nextTierData.costCash;
    this.depot.tier = nextTierData.tier;
    this.depot.capacity = nextTierData.capacity;

    this.updateBuildingVisuals();
    soundFx.playUpgrade();
    this.renderDepotModal();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `🎉 Depot ausgebaut auf Stufe ${this.depot.tier} (${this.depot.capacity} Plätze)!`);
  }

  // =========================================================
  // 2. STEINSAMMLER / STEINFORSCHER (IM BÜRO INTEGRIERT)
  // =========================================================
}

export function applyDepotModalMixin(BaseSystemClass) {
  const descs = Object.getOwnPropertyDescriptors(_DepotModalMixin.prototype);
  delete descs.constructor;
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
