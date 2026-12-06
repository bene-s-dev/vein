import Phaser from "phaser";
import { TILE_SIZE, ORE_DATA, TILE_TYPES } from "../../core/GridSystem.js";
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS, VEHICLE_PAINTS } from "../../config/vehicleTiers.js";
import { soundFx } from "../../core/SoundEffects.js";
import { haptics } from "../../core/Haptics.js";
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

class _MarketModalMixin {
  openMarketModal(initialTab = null) {
    if (initialTab && ['ores', 'products'].includes(initialTab)) {
      this.activeMarketTab = initialTab;
    }
    if (!this.activeMarketTab) {
      this.activeMarketTab = 'ores';
    }

    const cargo = this.player.cargo || [];
    const depotOres = this.depot?.ores || {};

    // Summe aller Erze (Fracht + Depot) ermitteln
    const combinedCounts = {};
    cargo.forEach((ore) => {
      combinedCounts[ore] = (combinedCounts[ore] || 0) + 1;
    });
    for (const [ore, count] of Object.entries(depotOres)) {
      if (count > 0) {
        combinedCounts[ore] = (combinedCounts[ore] || 0) + count;
      }
    }

    let totalOreValue = 0;
    let totalOreCount = 0;
    for (const [ore, count] of Object.entries(combinedCounts)) {
      if (count > 0 && ORE_DATA[ore]) {
        const mult = this.player.getOreSellMultiplier ? this.player.getOreSellMultiplier(ore) : 1.0;
        totalOreValue += Math.round(ORE_DATA[ore].value * mult) * count;
        totalOreCount += count;
      }
    }

    let boomBannerHtml = '';
    if (this.activeBoom && ORE_DATA[this.activeBoom.oreKey]) {
      const boomOre = ORE_DATA[this.activeBoom.oreKey];
      const secLeft = Math.max(0, Math.ceil(this.activeBoom.remainingMs / 1000));
      boomBannerHtml = `
        <div style="background: linear-gradient(90deg, rgba(234, 88, 12, 0.28), rgba(245, 158, 11, 0.28)); border: 1.5px solid #f97316; border-radius: 12px; padding: 12px 16px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between; box-shadow: 0 0 20px rgba(249, 115, 22, 0.25);">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span style="font-size: 24px;">🔥</span>
            <div>
              <div style="font-size: 13px; font-weight: 800; color: #fbbf24; text-transform: uppercase; letter-spacing: 0.5px;">Börsen-Boom Aktiv (200% Kurs)!</div>
              <div style="font-size: 12px; color: #f8fafc;">Industrie kauft <strong>${boomOre.name}</strong> zum doppelten Marktpreis!</div>
            </div>
          </div>
          <div style="background: rgba(0,0,0,0.4); padding: 4px 10px; border-radius: 8px; font-weight: 800; font-size: 13px; color: #fdba74;">${secLeft}s</div>
        </div>
      `;
    }

    const isEarth = (this.currentPlanet !== 'mars');
    const hasFlownToMars = Boolean(this.player.hasFlownToMars);
    const waterSamples = this.player.waterSamples || 0;

    let marsResearchCardHtml = '';
    if (isEarth) {
      if (hasFlownToMars || waterSamples > 0) {
        const sampleVal = 85000;
        const initialSubtotal = (waterSamples > 0 ? waterSamples : 0) * sampleVal;
        marsResearchCardHtml = `
          <div style="background: linear-gradient(135deg, rgba(6, 182, 212, 0.14), rgba(15, 23, 42, 0.85)); border: 1.5px solid rgba(6, 182, 212, 0.45); border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; box-shadow: 0 4px 18px rgba(6, 182, 212, 0.15);">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; border-bottom: 1px solid rgba(6, 182, 212, 0.2); padding-bottom: 6px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; background: rgba(6, 182, 212, 0.2); border-radius: 6px; color: #38bdf8;">
                  ${icon('flask-conical', '', 15)}
                </span>
                <div>
                  <span style="font-size: 12.5px; font-weight: 800; color: #38bdf8; text-transform: uppercase; letter-spacing: 0.5px;">Exobiologie-Forschung</span>
                  <span style="font-size: 11px; color: #94a3b8; margin-left: 6px;">· Akademie für Kosmische Geologie</span>
                </div>
              </div>
              <span style="background: rgba(6, 182, 212, 0.18); border: 1px solid #06b6d4; color: #22d3ee; font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 5px;">
                UR-WASSER · €${sampleVal.toLocaleString()}/STK
              </span>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; width: 210px; min-width: 210px; flex-shrink: 0;">
                  ${icon('droplets', '', 16)} Extraterrestrische Wasserprobe
                </span>
                <span style="background: rgba(6, 182, 212, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #38bdf8; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${waterSamples}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${sampleVal.toLocaleString()}/Stk)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong id="subtotal-water-samples" style="color: #22d3ee; font-size: 13.5px; font-weight: 800;">€${initialSubtotal.toLocaleString()}</strong>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.35); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700; margin-right: 2px;">Menge:</span>
                
                <button class="btn-water-qty-step btn-3d-secondary" data-step="-1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">-</button>
                
                <input type="number" id="qty-input-water" data-unit-val="${sampleVal}" data-max="${waterSamples}" min="${waterSamples > 0 ? 1 : 0}" max="${waterSamples}" value="${waterSamples}" style="
                  width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box;
                  background: #090d16; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
                  color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px;
                  display: inline-flex; align-items: center; justify-content: center;
                  outline: none; line-height: 30px;
                ">
                
                <button class="btn-water-qty-step btn-3d-secondary" data-step="1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">+</button>
                
                <button class="btn-water-qty-quick btn-3d-secondary" data-set="1" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                " ${waterSamples > 0 ? '' : 'disabled'}>1x</button>
                <button class="btn-water-qty-quick btn-action" data-set="${waterSamples}" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                " ${waterSamples > 0 ? '' : 'disabled'}>Alle (${waterSamples})</button>
              </div>

              <button id="btn-sell-water-samples" class="btn-buy" style="
                width: 175px; min-width: 175px; flex-shrink: 0;
                height: 32px; padding: 0 8px; box-sizing: border-box;
                font-size: 11.5px; font-weight: 800; white-space: nowrap;
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
                background: linear-gradient(135deg, #0284c7, #0891b2);
                border: 1px solid #38bdf8;
              " ${waterSamples > 0 ? '' : 'disabled'}>
                ${icon('flask-conical', '', 14)}
                <span id="btn-sell-water-text">An Forschung verkaufen</span>
              </button>
            </div>
          </div>
        `;
      } else {
        marsResearchCardHtml = '';
      }
    }

    let oreListHtml = '';
    if (totalOreCount === 0) {
      oreListHtml = `${boomBannerHtml}${marsResearchCardHtml}<p style="color: #94a3b8; font-style: italic; margin: 18px 0; text-align: center;">Keine Erze im Frachtraum oder Depot vorhanden. Baue Erze im Schacht ab!</p>`;
    } else {
      oreListHtml = `${boomBannerHtml}${marsResearchCardHtml}<div style="display: flex; flex-direction: column; gap: 10px; margin: 12px 0;">`;
      for (const [ore, count] of Object.entries(combinedCounts)) {
        if (count <= 0) continue;
        const data = ORE_DATA[ore];
        if (!data) continue;
        const mult = this.player.getOreSellMultiplier ? this.player.getOreSellMultiplier(ore) : 1.0;
        const val = Math.round((data.value || 0) * mult);
        const isBoom = this.activeBoom && this.activeBoom.oreKey === ore;
        const boomBadge = isBoom ? `<span style="background: #ea580c; color: #fff; font-size: 10px; font-weight: 800; padding: 2px 6px; border-radius: 4px; margin-left: 6px;">2X BOOM</span>` : '';
        oreListHtml += `
          <div class="market-ore-card" data-ore="${ore}" style="background: #121417; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); padding: 10px 14px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; width: 140px; min-width: 140px; flex-shrink: 0;">${oreIcon(ore, 16)} ${data.name}</span>
                <span style="background: rgba(250, 149, 73, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #FA9549; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${count}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${val}/Stk)</span>
                ${boomBadge}
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong class="ore-subtotal" id="subtotal-${ore}" style="color: #fbbf24; font-size: 13.5px; font-weight: 800;">€${(val * count).toLocaleString()}</strong>
              </div>
            </div>

            <!-- Freie Mengenwahl: Einheitliche Höhe 32px, zentriertes Plus/Minus, 3D Look -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700; margin-right: 2px;">Menge:</span>
                
                <button class="btn-qty-step btn-3d-secondary" data-ore="${ore}" data-step="-1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">-</button>
                
                <input type="number" class="input-ore-qty" id="qty-input-${ore}" data-ore="${ore}" data-unit-val="${val}" data-max="${count}" min="1" max="${count}" value="${count}" style="
                  width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box;
                  background: #121417; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
                  color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px;
                  display: inline-flex; align-items: center; justify-content: center;
                  outline: none; line-height: 30px;
                ">
                
                <button class="btn-qty-step btn-3d-secondary" data-ore="${ore}" data-step="1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">+</button>
                
                <button class="btn-qty-quick btn-3d-secondary" data-ore="${ore}" data-set="1" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">1x</button>
                <button class="btn-qty-quick btn-action" data-ore="${ore}" data-set="${count}" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">Alle (${count})</button>
              </div>

              <button class="btn-sell-custom btn-buy" data-ore="${ore}" style="
                width: 105px; min-width: 105px; flex-shrink: 0;
                height: 32px; padding: 0 8px; box-sizing: border-box;
                font-size: 11.5px; font-weight: 800; white-space: nowrap;
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
              ">
                ${icon('coins', '', 14)}
                <span id="btn-sell-text-${ore}">Verkaufen</span>
              </button>
            </div>
          </div>
        `;
      }
      oreListHtml += '</div>';
    }

    // Fabrik-Produkte & Barren (aus Bohrer-Inventar und Depot-Lager summiert)
    const fp = this.player.factoryProducts || {};
    const dp = this.depot?.products || {};
    const allProductKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(fp),
      ...Object.keys(dp)
    ])).filter(k => ((fp[k] || 0) + (dp[k] || 0)) > 0);

    const hasAnyFp = allProductKeys.length > 0;
    let totalFpValue = 0;
    let totalFpCount = 0;

    let fpListHtml = '';
    if (!hasAnyFp) {
      fpListHtml = '<p style="color: #64748b; font-style: italic; margin: 18px 0; text-align: center; font-size: 12px;">Keine Fabrik-Waren oder Barren auf Lager. Fertige Erzeugnisse in der FABRIK, um hier Spitzenpreise zu erzielen!</p>';
    } else {
      fpListHtml = '<div style="display: flex; flex-direction: column; gap: 10px; margin: 12px 0;">';
      for (const prodId of allProductKeys) {
        const pCount = fp[prodId] || 0;
        const dCount = dp[prodId] || 0;
        const count = pCount + dCount;
        if (count <= 0) continue;

        totalFpCount += count;
        const isBar = prodId.startsWith('bar_');
        let prodName = '';
        let val = 0;
        let iconHtml = '';

        if (isBar) {
          const rawKey = prodId.replace('bar_', '');
          prodName = getRefinedOreName(rawKey);
          val = getRefinedOreNetValue(rawKey);
          iconHtml = itemDisplayIcon(prodId, 16);
        } else if (FACTORY_PRODUCTS[prodId]) {
          prodName = FACTORY_PRODUCTS[prodId].name;
          val = FACTORY_PRODUCTS[prodId].value;
          iconHtml = itemDisplayIcon(prodId, 16);
        } else {
          prodName = prodId;
          val = 0;
          iconHtml = itemDisplayIcon(prodId, 16);
        }

        const subtotal = count * val;
        totalFpValue += subtotal;

        fpListHtml += `
          <div class="market-fp-card" data-prod="${prodId}" style="background: #121417; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); padding: 10px 14px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: rgba(250, 149, 73,0.15); border-radius: 6px; color: #FA9549; flex-shrink: 0;">
                  ${iconHtml}
                </span>
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; width: 140px; min-width: 140px; flex-shrink: 0;">${prodName}</span>
                <span style="background: rgba(16, 185, 129, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #10b981; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${count}x</span>
                <span style="font-size: 11px; color: #94a3b8; width: 75px; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${val}/Stk)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong class="fp-subtotal" id="subtotal-fp-${prodId}" style="color: #fbbf24; font-size: 13.5px; font-weight: 800;">€${subtotal.toLocaleString()}</strong>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700;">Menge:</span>
                <button class="btn-fp-qty-step btn-3d-secondary" data-prod="${prodId}" data-step="-1" style="width: 32px; height: 32px; padding: 0; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 800; border-radius: 8px;">-</button>
                <input type="number" class="input-fp-qty" id="qty-input-fp-${prodId}" data-prod="${prodId}" data-unit-val="${val}" data-max="${count}" min="1" max="${count}" value="${count}" style="width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box; background: #121417; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px; color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px; outline: none;">
                <button class="btn-fp-qty-step btn-3d-secondary" data-prod="${prodId}" data-step="1" style="width: 32px; height: 32px; padding: 0; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 800; border-radius: 8px;">+</button>
                <button class="btn-fp-qty-quick btn-3d-secondary" data-prod="${prodId}" data-set="1" style="height: 32px; padding: 0 10px; font-size: 11.5px; font-weight: 700; border-radius: 8px;">1x</button>
                <button class="btn-fp-qty-quick btn-action" data-prod="${prodId}" data-set="${count}" style="height: 32px; padding: 0 10px; font-size: 11.5px; font-weight: 700; border-radius: 8px;">Alle (${count})</button>
              </div>
              <button class="btn-sell-fp-custom btn-buy" data-prod="${prodId}" style="width: 105px; min-width: 105px; flex-shrink: 0; height: 32px; padding: 0 8px; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap;">
                ${icon('coins', '', 14)}
                <span id="btn-sell-fp-text-${prodId}">Verkaufen</span>
              </button>
            </div>
          </div>
        `;
      }
      fpListHtml += '</div>';
    }

    const marketTabs = [
      { id: 'ores', label: 'Erze', icon: 'gem', count: totalOreCount, val: totalOreValue },
      { id: 'products', label: 'Waren', icon: 'factory', count: totalFpCount, val: totalFpValue }
    ];

    // Wenn kein expliziter Tab angefordert wurde und 0 Erze aber Waren vorhanden sind, direkt auf „Waren“ springen!
    if (!initialTab && totalOreCount === 0 && totalFpCount > 0) {
      this.activeMarketTab = 'products';
    }

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${marketTabs.map(t => {
      const isActive = this.activeMarketTab === t.id;
      return `
            <button type="button" class="register-tab market-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              <span class="tab-badge">${t.count}x · €${t.val.toLocaleString()}</span>
            </button>
          `;
    }).join('')}
      </div>
    `;

    let activeTabContentHtml = '';
    if (this.activeMarketTab === 'ores') {
      activeTabContentHtml = `
        <div class="register-tab-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px;">
            <strong style="color: #FA9549; font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('gem', '', 15)} ERZE (${totalOreCount} Erze verfügbar)
            </strong>
            <strong style="color: #fbbf24; font-size: 14px; font-weight: 800;">Gesamtwert: €${totalOreValue.toLocaleString()}</strong>
          </div>
          ${oreListHtml}
        </div>
      `;
    } else {
      activeTabContentHtml = `
        <div class="register-tab-panel">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="color: #FA9549; font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
              ${icon('factory', '', 15)} WAREN (${totalFpCount} Waren verfügbar)
            </strong>
            <span style="color: #fbbf24; font-size: 14px; font-weight: 800;">Warenwert: €${totalFpValue.toLocaleString()}</span>
          </div>
          ${fpListHtml}
        </div>
      `;
    }

    const content = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding-bottom: 54px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        ${activeTabContentHtml}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('coins', '', 18)}
        <span>ERZBÖRSE</span>
      </div>
    `, content);

    // Floating Action Button je nach aktivem Register-Tab
    if (this.activeMarketTab === 'ores') {
      this.setFloatingAction(`
        <button id="btn-market-sell-ores-flyover" class="btn-buy btn-flyover" style="gap: 6px;" ${totalOreCount > 0 ? '' : 'disabled'}>
          ${icon('coins', '', 14)}
          <span>Alle Erze verkaufen (${totalOreCount}${totalOreCount > 0 ? ` · €${totalOreValue.toLocaleString()}` : ''})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-market-sell-ores-flyover');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            const res = this.sellAllMarketOres();
            if (res.totalEarned > 0) {
              soundFx.playCashCascade(res.totalCount);
              haptics.vibrate(res.totalCount >= 5 ? [10, 18, 10, 18, 22] : [10, 20, 14]);
              this.scene?.hud?.update?.(true);
              this.openMarketModal('ores');
              this.scene.events.emit('notify', `${res.totalCount} Erze vollständig verkauft für +€${res.totalEarned.toLocaleString('de-DE')}!`);
            }
          };
        }
      });
    } else {
      this.setFloatingAction(`
        <button id="btn-market-sell-fp-flyover" class="btn-buy btn-flyover" style="gap: 6px;" ${totalFpCount > 0 ? '' : 'disabled'}>
          ${icon('coins', '', 14)}
          <span>Alle Erzeugnisse verkaufen (${totalFpCount}${totalFpCount > 0 ? ` · €${totalFpValue.toLocaleString()}` : ''})</span>
        </button>
      `, (container) => {
        const btn = container.querySelector('#btn-market-sell-fp-flyover');
        if (btn) {
          btn.onclick = (e) => {
            e.stopPropagation();
            const res = this.sellAllMarketProducts();
            if (res.totalEarned > 0) {
              soundFx.playCashCascade(res.totalCount);
              haptics.vibrate(res.totalCount >= 5 ? [10, 18, 10, 18, 22] : [10, 20, 14]);
              this.scene?.hud?.update?.(true);
              this.openMarketModal('products');
              this.scene.events.emit('notify', `${res.totalCount} Fabrikerzeugnisse vollständig verkauft für +€${res.totalEarned.toLocaleString('de-DE')}!`);
            }
          };
        }
      });
    }

    // Register-Tab Umschaltung
    (this.modalBodyEl || document).querySelectorAll('.market-tab-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tab = btn.getAttribute('data-tab');
        if (tab) {
          soundFx.playClick?.();
          this.openMarketModal(tab);
        }
      };
    });

    // Mengen-Aktualisierungshelfer (Erze)
    const updateOreQty = (ore, newQty) => {
      const input = document.getElementById(`qty-input-${ore}`);
      const subtotalEl = document.getElementById(`subtotal-${ore}`);
      const btnSellText = document.getElementById(`btn-sell-text-${ore}`);
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 1;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 0;
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
      if (btnSellText) btnSellText.innerText = 'Verkaufen';
    };

    // Stepper Plus/Minus
    document.querySelectorAll('.btn-qty-step').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById(`qty-input-${ore}`);
        if (!input) return;
        const cur = parseInt(input.value, 10) || 1;
        updateOreQty(ore, cur + step);
      };
    });

    // Quick Buttons (1x, Alle)
    document.querySelectorAll('.btn-qty-quick').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 1;
        updateOreQty(ore, setVal);
      };
    });

    // Direkte Tastatureingabe im Number-Input
    document.querySelectorAll('.input-ore-qty').forEach((input) => {
      input.oninput = () => {
        const ore = input.getAttribute('data-ore');
        updateOreQty(ore, input.value);
      };
    });

    // Individueller Verkauf mit gewählter Stückzahl (aus Fracht und Depot)
    document.querySelectorAll('.btn-sell-custom').forEach((btn) => {
      btn.onclick = () => {
        const ore = btn.getAttribute('data-ore');
        const input = document.getElementById(`qty-input-${ore}`);
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarketOreFromPlayerOrDepot(ore, qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          this.scene.events.emit('notify', `${qty}x ${ORE_DATA[ore]?.name || ore} verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    });


    // Fabrik-Produkte Mengenhelfer
    const updateFpQty = (prodId, newQty) => {
      const input = document.getElementById(`qty-input-fp-${prodId}`);
      const subtotalEl = document.getElementById(`subtotal-fp-${prodId}`);
      const btnSellText = document.getElementById(`btn-sell-fp-text-${prodId}`);
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 1;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 0;
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
      if (btnSellText) btnSellText.innerText = 'Verkaufen';
    };

    // Fabrik Stepper
    document.querySelectorAll('.btn-fp-qty-step').forEach(btn => {
      btn.onclick = () => {
        const prod = btn.getAttribute('data-prod');
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById(`qty-input-fp-${prod}`);
        if (!input) return;
        const cur = parseInt(input.value, 10) || 1;
        updateFpQty(prod, cur + step);
      };
    });

    // Fabrik Quick Buttons
    document.querySelectorAll('.btn-fp-qty-quick').forEach(btn => {
      btn.onclick = () => {
        const prod = btn.getAttribute('data-prod');
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 1;
        updateFpQty(prod, setVal);
      };
    });

    document.querySelectorAll('.input-fp-qty').forEach(input => {
      input.oninput = () => {
        const prod = input.getAttribute('data-prod');
        updateFpQty(prod, input.value);
      };
    });

    // Einzelverkauf Fabrik-Produkt / Barren (aus Inventar & Depot)
    document.querySelectorAll('.btn-sell-fp-custom').forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-prod');
        const input = document.getElementById(`qty-input-fp-${prodId}`);
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          const displayName = prodId.startsWith('bar_')
            ? getRefinedOreName(prodId.replace('bar_', ''))
            : (FACTORY_PRODUCTS[prodId]?.name || prodId);
          this.scene.events.emit('notify', `${qty}x ${displayName} verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    });

    // Wasserproben Mengen-Helfer
    const updateWaterQty = (newQty) => {
      const input = document.getElementById('qty-input-water');
      const subtotalEl = document.getElementById('subtotal-water-samples');
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max'), 10) || 0;
      const val = parseInt(input.getAttribute('data-unit-val'), 10) || 25000;
      if (max <= 0) {
        input.value = 0;
        subtotalEl.innerText = '€0';
        return;
      }
      const clamped = Math.max(1, Math.min(max, parseInt(newQty, 10) || 1));
      input.value = clamped;
      subtotalEl.innerText = `€${(clamped * val).toLocaleString()}`;
    };

    document.querySelectorAll('.btn-water-qty-step').forEach(btn => {
      btn.onclick = () => {
        const step = parseInt(btn.getAttribute('data-step'), 10) || 0;
        const input = document.getElementById('qty-input-water');
        if (!input) return;
        const cur = parseInt(input.value, 10) || 0;
        updateWaterQty(cur + step);
      };
    });

    document.querySelectorAll('.btn-water-qty-quick').forEach(btn => {
      btn.onclick = () => {
        const setVal = parseInt(btn.getAttribute('data-set'), 10) || 0;
        updateWaterQty(setVal);
      };
    });

    const waterInput = document.getElementById('qty-input-water');
    if (waterInput) {
      waterInput.oninput = () => {
        updateWaterQty(waterInput.value);
      };
    }

    const btnSellWater = document.getElementById('btn-sell-water-samples');
    if (btnSellWater) {
      btnSellWater.onclick = () => {
        const input = document.getElementById('qty-input-water');
        const qty = input ? parseInt(input.value, 10) || 1 : 1;
        const earned = this.sellMarsWaterSamples(qty);
        if (earned > 0) {
          soundFx.playPurchase();
          this.openMarketModal(this.activeMarketTab);
          this.scene.events.emit('notify', `🔬 ${qty}x Extraterrestrische Wasserprobe an die Forschung verkauft für +€${earned.toLocaleString()}!`);
        }
      };
    }

  }

  sellMarsWaterSamples(count = 1) {
    const available = this.player?.waterSamples || 0;
    const toSell = Math.max(0, Math.min(available, count));
    if (toSell <= 0) return 0;

    const unitPrice = 25000;
    const totalEarned = toSell * unitPrice;

    this.player.waterSamples = (this.player.waterSamples || 0) - toSell;
    this.player.cash = (this.player.cash || 0) + totalEarned;
    this.player.stats = this.player.stats || {};
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + totalEarned;
    this.player.stats.waterSamplesSold = (this.player.stats.waterSamplesSold || 0) + toSell;

    if (this.scene.hud) this.scene.hud.update();
    return totalEarned;
  }

  sellMarketOreFromPlayerOrDepot(oreKey, count = 1) {
    if (!this.player.cargo) this.player.cargo = [];
    if (!this.depot) this.depot = {};
    if (!this.depot.ores) this.depot.ores = {};

    const inCargo = this.player.cargo.filter(k => k === oreKey).length;
    const inDepot = this.depot.ores[oreKey] || 0;
    const totalAvail = inCargo + inDepot;
    const toSell = Math.max(0, Math.min(totalAvail, count));
    if (toSell <= 0) return 0;

    let remainingToSell = toSell;

    // 1. Erst aus Frachtraum verkaufen
    while (remainingToSell > 0) {
      const idx = this.player.cargo.indexOf(oreKey);
      if (idx !== -1) {
        this.player.cargo.splice(idx, 1);
        remainingToSell--;
      } else {
        break;
      }
    }

    // 2. Rest aus Depot verkaufen
    if (remainingToSell > 0 && this.depot.ores[oreKey] > 0) {
      const fromDepot = Math.min(remainingToSell, this.depot.ores[oreKey]);
      this.depot.ores[oreKey] -= fromDepot;
      remainingToSell -= fromDepot;
    }

    const val = ORE_DATA[oreKey]?.value || 0;
    const earned = Math.round(toSell * val);
    this.player.cash += earned;
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + earned;
    if (this.scene.hud) this.scene.hud.update();
    return earned;
  }

  sellAllMarketOres() {
    let totalEarned = 0;
    let totalCount = 0;

    // Aus Frachtraum
    const cargo = this.player.cargo || [];
    for (const ore of cargo) {
      if (ORE_DATA[ore]) {
        totalEarned += ORE_DATA[ore].value;
        totalCount++;
      }
    }
    this.player.cargo = [];

    // Aus Depot
    if (this.depot?.ores) {
      for (const [ore, count] of Object.entries(this.depot.ores)) {
        if (count > 0 && ORE_DATA[ore]) {
          totalEarned += ORE_DATA[ore].value * count;
          totalCount += count;
        }
      }
      this.depot.ores = {};
    }

    if (totalEarned > 0) {
      this.player.cash += totalEarned;
      this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + totalEarned;
      if (this.scene.hud) this.scene.hud.update();
    }
    return { totalEarned, totalCount };
  }

  sellAllMarketProducts() {
    let totalFpEarned = 0;
    let totalFpCount = 0;
    const allKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(this.player.factoryProducts || {}),
      ...Object.keys(this.depot?.products || {})
    ]));
    for (const prodId of allKeys) {
      const avail = (this.player.factoryProducts?.[prodId] || 0) + (this.depot?.products?.[prodId] || 0);
      if (avail > 0) {
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, avail);
        if (earned > 0) {
          totalFpCount += avail;
          totalFpEarned += earned;
        }
      }
    }
    return {
      totalEarned: totalFpEarned,
      totalCount: totalFpCount
    };
  }

  sellAllMarketItems() {
    const oresRes = this.sellAllMarketOres();
    let totalFpEarned = 0;
    let totalFpCount = 0;
    const allKeys = Array.from(new Set([
      ...Object.keys(FACTORY_PRODUCTS),
      ...Object.keys(this.player.factoryProducts || {}),
      ...Object.keys(this.depot?.products || {})
    ]));
    for (const prodId of allKeys) {
      const avail = (this.player.factoryProducts?.[prodId] || 0) + (this.depot?.products?.[prodId] || 0);
      if (avail > 0) {
        const earned = this.sellMarketProductFromPlayerOrDepot(prodId, avail);
        if (earned > 0) {
          totalFpCount += avail;
          totalFpEarned += earned;
        }
      }
    }
    return {
      totalEarned: (oresRes?.totalEarned || 0) + totalFpEarned,
      totalCount: (oresRes?.totalCount || 0) + totalFpCount
    };
  }

  sellMarketProductFromPlayerOrDepot(prodId, count = 1) {
    if (!this.player.factoryProducts) this.player.factoryProducts = {};
    if (!this.depot) this.depot = {};
    if (!this.depot.products) this.depot.products = {};

    const inPlayer = this.player.factoryProducts[prodId] || 0;
    const inDepot = this.depot.products[prodId] || 0;
    const totalAvail = inPlayer + inDepot;
    const toSell = Math.max(0, Math.min(totalAvail, count));
    if (toSell <= 0) return 0;

    const fromPlayer = Math.min(inPlayer, toSell);
    const fromDepot = toSell - fromPlayer;

    if (fromPlayer > 0) {
      this.player.factoryProducts[prodId] = inPlayer - fromPlayer;
    }
    if (fromDepot > 0) {
      this.depot.products[prodId] = inDepot - fromDepot;
    }

    let val = 0;
    if (FACTORY_PRODUCTS[prodId]) {
      val = FACTORY_PRODUCTS[prodId].value;
    } else if (prodId.startsWith('bar_')) {
      const rawKey = prodId.replace('bar_', '');
      val = getRefinedOreNetValue(rawKey);
    } else {
      val = ORE_DATA[prodId]?.value || 0;
    }

    const earned = Math.round(toSell * val);
    this.player.cash += earned;
    this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + earned;
    if (this.scene.hud) this.scene.hud.update();
    return earned;
  }

  // =========================================================
  // 1B. ROHSTOFF- & WAREN-DEPOT (ZWISCHENLAGER AN DER OBERFLÄCHE)
  // =========================================================
}

export function applyMarketModalMixin(BaseSystemClass) {
  const descs = Object.getOwnPropertyDescriptors(_MarketModalMixin.prototype);
  delete descs.constructor;
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
