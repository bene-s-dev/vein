import Phaser from "phaser";
import { TILE_SIZE, ORE_DATA, TILE_TYPES } from "../../core/GridSystem.js";
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS, VEHICLE_PAINTS } from "../../config/vehicleTiers.js";
import { soundFx } from "../../core/SoundEffects.js";
import { icon, refreshIcons, COMPONENT_ICONS, oreIcon, ORE_COLORS, REFINED_ORE_DATA, getRefinedOreName, refinedItemIcon, itemDisplayIcon, drillerVehicleIcon } from "../IconHelper.js";
import { showOreInfoModal } from "../OreInfoModal.js";
import { showMarsVictoryCertificate } from "../VictoryCertificateModal.js";
import { INSURANCE_PLANS } from "../MissionsProgressModal.js";
import { renderBaseTerminalBar, bindBaseTerminalBar, wrapWithSideRail, showInGameConfirm } from "../MenuShell.js";
import { countCargoItems } from "../../utils/inventory.js";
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

interface MarsFactoryJob {
  id: string;
  type: 'refine' | 'synthesize';
  productId?: string;
  productKey: string;
  name: string;
  durationMs: number;
  remainingMs: number;
}

class _MarsModalsMixin {
  declare scene: any;
  declare player: any;
  declare depot: any;
  declare currentPlanet: string;
  declare modalBodyEl: HTMLElement | null;
  declare earthDepotOres: Record<string, number>;
  declare marsDepotOres: Record<string, number>;
  declare marsDepotProducts: Record<string, number>;
  declare earthDepotWaterSamples: number;
  declare marsDepotWaterSamples: number;
  declare marsDepotBuilt: boolean;
  declare marsDepotTier: number;
  declare marsHangarTier: number;
  declare marsBuildings: any[];
  declare marsFactory: any;
  declare isMarsFactoryModalOpen: boolean;
  declare marsFactoryUiInterval: ReturnType<typeof setInterval> | null;
  declare activeMarsDepotTab: string;
  declare activeMarsMarketTab: string;
  declare activeMarsFactoryTab: string;
  declare activeMarsLabTab: string;
  declare activeMarsHangarTab: string;
  declare openModal: (title: string, content: string, maxWidth?: number) => void;
  declare closeModal: () => void;
  declare getDepotCapacity: () => number;
  declare getDepotTotalCount: () => number;
  declare getAvailableCompCount: (key: string) => number;
  declare consumeComponent: (key: string, count: number) => void;
  declare buyGadget: (key: string, price: number) => boolean;
  declare formatRefineryClock: (ms: number) => string;
  declare renderVehiclePaintCard: () => string;
  declare renderDrillerUpgradeCards: (context: string) => string;
  declare bindDrillerMountHandlers: (context: string, onRefresh: () => void) => void;
  declare bindVehiclePaintHandlers: (container: HTMLElement | null, onRefresh: () => void) => void;

  getAvailableTransitOres(isEarthDeparture: boolean): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const item of (this.player.cargo || [])) {
      if (typeof item === 'string') {
        counts[item] = (counts[item] || 0) + 1;
      }
    }
    const depot = isEarthDeparture ? (this.earthDepotOres || {}) : (this.marsDepotOres || {});
    for (const [key, count] of Object.entries(depot)) {
      if (count > 0) {
        counts[key] = (counts[key] || 0) + count;
      }
    }
    const currentSamples = this.player.waterSamples || 0;
    const depotSamples = isEarthDeparture ? (this.earthDepotWaterSamples || 0) : (this.marsDepotWaterSamples || 0);
    const totalSamples = currentSamples + depotSamples;
    if (totalSamples > 0) {
      counts['tile_mars_water_sample'] = totalSamples;
    }
    return counts;
  }

  getTransitManifestItemInfo(key: string) {
    const oreDataMap = ORE_DATA as Record<string, any>;
    if (key === 'tile_mars_water_sample') {
      return {
        name: 'Extraterrestrische Wasserprobe',
        iconHtml: `<i data-lucide="droplets" class="lucide-icon" style="width: 16px; height: 16px; color: #06b6d4;"></i>`,
        badge: 'UR-WASSER',
        badgeColor: '#06b6d4',
        desc: '€85.000 (Forscher-Mail Erde)'
      };
    }
    if (oreDataMap[key]) {
      const data = oreDataMap[key];
      return {
        name: data.name || key,
        iconHtml: oreIcon(key, 16),
        badge: data.isMars ? 'MARS-ERZ' : 'ERD-ERZ',
        badgeColor: data.isMars ? '#f87171' : '#38bdf8',
        desc: `Wert: €${data.value}`
      };
    }
    if (key.startsWith('bar_')) {
      const refinedName = getRefinedOreName(key);
      return {
        name: refinedName,
        iconHtml: itemDisplayIcon(key, 16),
        badge: 'BARREN',
        badgeColor: '#fbbf24',
        desc: 'Schmelzofen-Produkt'
      };
    }
    return {
      name: key,
      iconHtml: itemDisplayIcon(key, 16),
      badge: 'GUT',
      badgeColor: '#94a3b8',
      desc: ''
    };
  }

  renderRocketManifestSection(isEarthDeparture: boolean): string {
    const oreDataMap = ORE_DATA as Record<string, any>;
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const keys = Object.keys(available).sort((a, b) => {
      if (a === 'tile_mars_water_sample') return -1;
      if (b === 'tile_mars_water_sample') return 1;
      const vA = oreDataMap[a]?.value || 0;
      const vB = oreDataMap[b]?.value || 0;
      return vB - vA;
    });

    const totalAvailable = Object.values(available).reduce((s, v) => s + v, 0);

    let itemsContent = '';
    if (keys.length === 0) {
      itemsContent = `
        <div style="background: rgba(15, 23, 42, 0.45); border: 1px dashed rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 16px; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
          ${icon('package', '', 15)} Keine Gesteine oder Erze auf diesem Planeten vorhanden.<br>
          <span style="color: #64748b; font-size: 11px;">Der Frachtraum startet leer ("nix dabei").</span>
        </div>
      `;
    } else {
      itemsContent = keys.map(k => {
        const total = available[k];
        const info = this.getTransitManifestItemInfo(k);
        return `
          <div class="manifest-row" data-key="${k}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 7px 10px; transition: border-color 0.15s ease;">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: rgba(255, 255, 255, 0.05); border-radius: 6px; flex-shrink: 0;">
                ${info.iconHtml}
              </div>
              <div style="min-width: 0;">
                <div style="font-size: 12px; font-weight: 700; color: #f8fafc; display: flex; align-items: center; gap: 5px;">
                  <span style="white-space: normal; line-height: 1.25;">${info.name}</span>
                  <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: ${info.badgeColor}20; color: ${info.badgeColor}; border: 1px solid ${info.badgeColor}40;">${info.badge}</span>
                </div>
                <div style="font-size: 10px; color: #94a3b8; font-family: monospace;">
                  Verfügbar: <strong style="color: #cbd5e1;">${total}</strong> Stk. ${info.desc ? `<span style="color: #64748b;">(${info.desc})</span>` : ''}
                </div>
              </div>
            </div>

            <!-- Stepper & Quick-Buttons: Standard ist 0! -->
            <div style="display: flex; align-items: center; gap: 3px; flex-shrink: 0;">
              <button type="button" class="btn-manifest-zero" data-key="${k}" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: #94a3b8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">0</button>
              <button type="button" class="btn-manifest-minus" data-key="${k}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">-</button>
              <input type="number" class="manifest-input" data-key="${k}" data-max="${total}" min="0" max="${total}" value="0" style="width: 46px; height: 25px; text-align: center; background: #0b1120; border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 5px; color: #38bdf8; font-family: monospace; font-size: 12px; font-weight: 800; padding: 0; box-sizing: border-box;" />
              <button type="button" class="btn-manifest-plus" data-key="${k}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">+</button>
              <button type="button" class="btn-manifest-max" data-key="${k}" style="background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">Max</button>
            </div>
          </div>
        `;
      }).join('');
    }

    const planetTitle = isEarthDeparture ? 'Erde' : 'Mars';
    const planetTarget = isEarthDeparture ? 'Mars' : 'Erde';

    return `
      <!-- Gesteins- & Nutzlast-Manifest -->
      <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 10px; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div>
            <div style="font-size: 12px; font-weight: 800; color: #f8fafc; display: flex; align-items: center; gap: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
              ${icon('package', '', 14)} Frachtraum-Mitnahme
            </div>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">
              Wähle Erze für den Flug zum ${planetTarget}. Rest bleibt im Depot (${planetTitle}).
            </div>
          </div>
          ${keys.length > 0 ? `
          <div style="display: flex; align-items: center; gap: 6px;">
            <button type="button" id="btn-manifest-select-all" style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.4); color: #34d399; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
              ${icon('check', '', 11)} Alle wählen
            </button>
            <button type="button" id="btn-manifest-select-none" style="background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.3); color: #cbd5e1; font-size: 10px; font-weight: 700; padding: 3px 8px; border-radius: 5px; cursor: pointer; display: flex; align-items: center; gap: 4px;">
              ${icon('x', '', 11)} 0
            </button>
          </div>
          ` : `
          <span style="font-size: 10.5px; color: #64748b; font-family: monospace;">Depot leer</span>
          `}
        </div>

        <!-- Scrollbare Liste -->
        <div style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto; padding-right: 4px;">
          ${itemsContent}
        </div>

        ${keys.length > 0 ? `
        <!-- Manifest Zusammenfassung -->
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; padding: 7px 10px; background: rgba(11, 17, 32, 0.65); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 6px;">
          <span style="color: #94a3b8;">
            Im Frachtraum: <strong id="manifest-sum-selected" style="color: #38bdf8; font-size: 12px; font-family: monospace;">0</strong> Stk.
          </span>
          <span style="color: #94a3b8;">
            Im Depot (${planetTitle}): <strong id="manifest-sum-depot" style="color: #4ade80; font-size: 12px; font-family: monospace;">${totalAvailable}</strong> Stk.
          </span>
        </div>
        ` : ''}
      </div>
    `;
  }

  setupRocketManifestListeners(isEarthDeparture: boolean) {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.manifest-input'));
    const sumSelectedEl = document.getElementById('manifest-sum-selected');
    const sumDepotEl = document.getElementById('manifest-sum-depot');

    const updateTotals = () => {
      let selected = 0;
      let totalAll = 0;
      inputs.forEach(inp => {
        const max = parseInt(inp.dataset.max || '0', 10);
        let val = parseInt(inp.value || '0', 10);
        if (isNaN(val) || val < 0) val = 0;
        if (val > max) val = max;
        inp.value = String(val);
        selected += val;
        totalAll += max;
      });
      if (sumSelectedEl) sumSelectedEl.textContent = String(selected);
      if (sumDepotEl) sumDepotEl.textContent = String(Math.max(0, totalAll - selected));
    };

    inputs.forEach(inp => {
      inp.addEventListener('input', updateTotals);
      inp.addEventListener('change', updateTotals);
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-minus').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          const cur = parseInt(inp.value || '0', 10);
          inp.value = String(Math.max(0, cur - 1));
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-plus').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          const cur = parseInt(inp.value || '0', 10);
          const max = parseInt(inp.dataset.max || '0', 10);
          inp.value = String(Math.min(max, cur + 1));
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-zero').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          inp.value = '0';
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-max').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          inp.value = inp.dataset.max || '0';
          updateTotals();
        }
      };
    });

    const btnAll = document.getElementById('btn-manifest-select-all');
    if (btnAll) {
      btnAll.onclick = () => {
        inputs.forEach(inp => {
          inp.value = inp.dataset.max || '0';
        });
        updateTotals();
      };
    }

    const btnNone = document.getElementById('btn-manifest-select-none');
    if (btnNone) {
      btnNone.onclick = () => {
        inputs.forEach(inp => {
          inp.value = '0';
        });
        updateTotals();
      };
    }

    updateTotals();
  }

  applyRocketManifestSelection(isEarthDeparture: boolean) {
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.manifest-input'));
    const selectedCounts: Record<string, number> = {};

    inputs.forEach(inp => {
      const k = inp.dataset.key;
      if (!k) return;
      const max = parseInt(inp.dataset.max || '0', 10);
      let val = parseInt(inp.value || '0', 10);
      if (isNaN(val) || val < 0) val = 0;
      if (val > max) val = max;
      if (val > 0) {
        selectedCounts[k] = val;
      }
    });

    const newCargo: string[] = [];
    const remainingDepot: Record<string, number> = {};

    for (const [k, total] of Object.entries(available)) {
      if (k === 'tile_mars_water_sample') {
        const chosenSamples = selectedCounts[k] || 0;
        this.player.waterSamples = chosenSamples;
        const leftSamples = total - chosenSamples;
        if (isEarthDeparture) {
          this.earthDepotWaterSamples = leftSamples;
        } else {
          this.marsDepotWaterSamples = leftSamples;
        }
        continue;
      }

      const chosen = selectedCounts[k] || 0;
      for (let i = 0; i < chosen; i++) {
        newCargo.push(k);
      }
      const leftover = total - chosen;
      if (leftover > 0) {
        remainingDepot[k] = leftover;
      }
    }

    this.player.cargo = newCargo;
    if (isEarthDeparture) {
      this.earthDepotOres = remainingDepot;
    } else {
      this.marsDepotOres = remainingDepot;
    }
  }

  // =========================================================
  // RAKETEN-STARTBASIS & PLANETEN-TRANSIT
  // =========================================================
  openRocketBaseModal() {
    const p = this.player;
    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box; text-align: left;">
        <!-- Status-Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 10px;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
            <span style="font-size: 13px; font-weight: 700; color: #f8fafc;">Ariane 5 startklar</span>
          </div>
          <span style="font-size: 11px; color: #38bdf8; font-weight: 700; font-family: monospace;">Ziel: Mars</span>
        </div>

        <!-- Interaktives Nutzlast- & Gesteins-Manifest -->
        ${this.renderRocketManifestSection(true)}

        <!-- Start-Button -->
        <button id="btn-launch-to-mars" class="btn-buy btn-lg" style="width: 100%; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border: 1px solid #38bdf8; font-size: 14px; padding: 13px 18px; font-weight: 800; letter-spacing: 0.8px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 18px rgba(2, 132, 199, 0.4); cursor: pointer;">
          ${icon('rocket', '', 18)}
          <span>ZUM MARS STARTEN</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('rocket', '', 18)}
        <span>RAKETEN-STARTBASIS</span>
      </div>
    `, content, 520);

    this.setupRocketManifestListeners(true);
    refreshIcons();

    const btnLaunch = document.getElementById('btn-launch-to-mars');
    if (btnLaunch) {
      btnLaunch.onclick = () => {
        this.applyRocketManifestSelection(true);
        this.closeModal();
        if (this.scene && this.scene.startInterplanetaryFlight) {
          this.scene.startInterplanetaryFlight('mars');
        }
      };
    }
  }

  // =========================================================
  // MARS-WELTRAUMHAFEN (TRANSIT ZURÜCK ZUR ERDE)
  // =========================================================
  openSpaceportModal() {
    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px; width: 100%; box-sizing: border-box; text-align: left;">
        <!-- Status-Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(248, 113, 113, 0.2); border-radius: 10px;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: #10b981; box-shadow: 0 0 8px #10b981; display: inline-block;"></span>
            <span style="font-size: 13px; font-weight: 700; color: #f8fafc;">Raumfähre startklar</span>
          </div>
          <span style="font-size: 11px; color: #60a5fa; font-weight: 700; font-family: monospace;">Ziel: Erde</span>
        </div>

        <!-- Interaktives Nutzlast- & Gesteins-Manifest -->
        ${this.renderRocketManifestSection(false)}

        <!-- Rückflug-Button -->
        <button id="btn-return-to-earth" class="btn-buy btn-lg" style="width: 100%; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); border: 1px solid #38bdf8; font-size: 14px; padding: 13px 18px; font-weight: 800; letter-spacing: 0.8px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 18px rgba(2, 132, 199, 0.4); cursor: pointer;">
          ${icon('globe', '', 18)}
          <span>ZUR HEIMATBASIS ERDE FLIEGEN</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('globe', '', 18)}
        <span>MARS-WELTRAUMHAFEN</span>
      </div>
    `, content, 520);

    this.setupRocketManifestListeners(false);
    refreshIcons();

    const btnReturn = document.getElementById('btn-return-to-earth');
    if (btnReturn) {
      btnReturn.onclick = () => {
        this.applyRocketManifestSelection(false);
        this.closeModal();
        if (this.scene && this.scene.startInterplanetaryFlight) {
          this.scene.startInterplanetaryFlight('earth');
        }
      };
    }
  }

  getMarsDepotItemCount(key: string): number {
    if (key === 'tile_mars_water_sample') return this.marsDepotWaterSamples || 0;
    return (this.marsDepotOres?.[key] || 0) + (this.marsDepotProducts?.[key] || 0);
  }

  moveMarsDepotItem(key: string, direction: string, count = 1) {
    if (!this.marsDepotBuilt) return;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const marsFactoryMap = MARS_FACTORY_PRODUCTS as Record<string, any>;
    if (key === 'tile_mars_water_sample') {
      if (direction === 'deposit') {
        if ((this.player.waterSamples || 0) < count) return;
        this.player.waterSamples -= count;
        this.marsDepotWaterSamples += count;
      } else {
        if (this.player.cargoCount + count > this.player.maxCargo || (this.marsDepotWaterSamples || 0) < count) return;
        this.marsDepotWaterSamples -= count;
        this.marsDepotWaterSamples = Math.max(0, this.marsDepotWaterSamples);
        this.player.waterSamples += count;
      }
      this.openMarsDepotModal();
      return;
    }

    if (direction === 'deposit') {
      const available = ((this.player.cargo || []) as string[]).filter(item => item === key).length;
      const accepted = Math.min(count, available, Math.max(0, this.getDepotCapacity() - this.getDepotTotalCount()));
      if (accepted <= 0) return;
      let remaining = accepted;
      this.player.cargo = (this.player.cargo as string[]).filter(item => {
        if (item === key && remaining > 0) { remaining--; return false; }
        return true;
      });
      if (marsRefinedMap[key] || marsFactoryMap[key]) this.marsDepotProducts[key] = (this.marsDepotProducts[key] || 0) + accepted;
      else this.marsDepotOres[key] = (this.marsDepotOres[key] || 0) + accepted;
    } else {
      const available = this.getMarsDepotItemCount(key);
      const accepted = Math.min(count, available, this.player.freeCargoSlots);
      if (accepted <= 0) return;
      if (marsRefinedMap[key] || marsFactoryMap[key]) this.marsDepotProducts[key] -= accepted;
      else this.marsDepotOres[key] = (this.marsDepotOres[key] || 0) - accepted;
      for (let i = 0; i < accepted; i++) this.player.cargo.push(key);
    }
    if (this.scene.hud) this.scene.hud.update();
    this.openMarsDepotModal();
  }

  checkMarsVictoryCertificate() {
    if (!this.player || this.player.marsVictoryAwarded) return;
    const hangarMax = (this.marsHangarTier || 1) >= 3;
    const depotMax = !!this.marsDepotBuilt && (this.marsDepotTier || 1) >= MARS_DEPOT_TIERS.length;
    const factoryMax = (this.marsFactory?.machineTier || 1) >= MARS_FACTORY_MACHINE_TIERS.length;
    if (hangarMax && depotMax && factoryMax) {
      this.player.marsVictoryAwarded = true;
      this.scene?.autoSaveNow?.();
      this.scene?.events?.emit('notify', 'MARS-VOLLAUSBAU ERREICHT! Der Vorstand überreicht Ihre Ehrenurkunde.');
      setTimeout(() => showMarsVictoryCertificate(this.scene), 350);
    }
  }

  upgradeMarsDepot() {
    const current = this.marsDepotTier || 1;
    const next = MARS_DEPOT_TIERS.find(t => t.tier === current + 1);
    if (!next || this.player.cash < next.costCash) return;
    for (const [key, count] of Object.entries(next.costComp || {})) {
      if (this.getAvailableCompCount(key) < count) return;
    }
    this.player.cash -= next.costCash;
    for (const [key, count] of Object.entries(next.costComp || {})) this.consumeComponent(key, count);
    this.marsDepotTier = next.tier;
    soundFx.playUpgrade();
    this.openMarsDepotModal();
    this.checkMarsVictoryCertificate();
  }

  openMarsDepotModal() {
    if (!this.marsDepotBuilt) {
      const cost = 250000;
      const canBuild = this.player.cash >= cost;
      this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('warehouse', '', 18)}<span>BAUVORHABEN: MARS-DEPOT</span></div>`, `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('warehouse', '', 16)} Hermes-Druckdepot</div><div class="cat-status-pill">€${cost.toLocaleString('de-DE')}</div></div><p style="font-size:12px;color:#94a3b8;margin:0">Hermetisches Großlager (Startkapazität 250), Kapazitätsausbau und Rohstoffhandel auf dem Mars.</p><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8">Bereit: ${canBuild ? 'Finanzierung möglich' : 'Geld fehlt'}</span><button id="btn-build-mars-depot" class="btn-buy" ${canBuild ? '' : 'disabled'}>${icon('wrench', '', 13)} Depot errichten</button></div></div>`);
      document.getElementById('btn-build-mars-depot')?.addEventListener('click', () => {
        if (this.player.cash < cost) return;
        this.player.cash -= cost;
        this.marsDepotBuilt = true;
        const building = this.marsBuildings.find(b => b.id === 'mars_depot');
        if (building) {
          building.spriteKey = 'building_mars_depot';
          building.sprite?.setTexture('building_mars_depot');
          building.textLabel?.setText('MARS-DEPOT');
        }
        soundFx.playPurchase();
        this.openMarsDepotModal();
      });
      return;
    }

    this.activeMarsDepotTab = this.activeMarsDepotTab === 'upgrade' ? 'upgrade' : 'storage';
    const tab = this.activeMarsDepotTab;
    const count = this.getDepotTotalCount();
    const capacity = this.getDepotCapacity();
    const tabs = [
      { id: 'storage', label: 'Lager', icon: 'package' },
      { id: 'upgrade', label: 'Ausbau', icon: 'wrench' }
    ];
    const nav = `<div class="register-tab-bar">${tabs.map(t => `<button class="register-tab mars-depot-tab ${tab === t.id ? 'active' : ''}" data-tab="${t.id}">${icon(t.icon, '', 14)} ${t.label}</button>`).join('')}</div>`;
    let body = '';

    if (tab === 'storage') {
      const oreDefs = [
        { key: 'basalt', name: 'Basalt', value: ORE_DATA.basalt.value },
        { key: 'andesit', name: 'Andesit', value: ORE_DATA.andesit.value },
        { key: 'olivin', name: 'Olivin', value: ORE_DATA.olivin.value },
        { key: 'karbonat', name: 'Karbonat', value: ORE_DATA.karbonat.value },
        { key: 'ares_core', name: 'Ares-Kernkristall', value: ORE_DATA.ares_core.value }
      ];
      const productDefs: any[] = [...Object.values(MARS_REFINED_ORES), ...Object.values(MARS_FACTORY_PRODUCTS)];
      const rows = [
        ...oreDefs.map(item => ({ ...item, count: this.marsDepotOres[item.key] || 0, cargo: ((this.player.cargo || []) as string[]).filter(key => key === item.key).length })),
        ...productDefs.map(item => ({ key: item.id, name: item.name, value: item.value || 0, count: this.marsDepotProducts[item.id] || 0, cargo: ((this.player.cargo || []) as string[]).filter(key => key === item.id).length })),
        { key: 'tile_mars_water_sample', name: 'UR-Wasserprobe (Erde: €85.000)', value: 60000, count: this.marsDepotWaterSamples || 0, cargo: this.player.waterSamples || 0 }
      ].filter(item => item.count > 0 || item.cargo > 0 || item.key === 'tile_mars_water_sample');
      const rowHtml = rows.map(item => `<div class="depot-ore-card" data-key="${item.key}" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(15,23,42,.65);border:1px solid rgba(255,255,255,.08);border-radius:9px"><div style="flex:1;min-width:0"><strong style="font-size:12.5px;color:#f8fafc">${item.name}</strong><div style="font-size:10.5px;color:#94a3b8">Depot ${item.count} · Fracht ${item.cargo} · Wert €${item.value.toLocaleString('de-DE')}</div></div><button class="btn-buy btn-sm mars-depot-move" data-key="${item.key}" data-dir="deposit" ${item.cargo < 1 || count >= capacity ? 'disabled' : ''}>+1</button><button class="btn-buy btn-sm mars-depot-move" data-key="${item.key}" data-dir="withdraw" ${item.count < 1 || this.player.isCargoFull ? 'disabled' : ''}>−1</button></div>`).join('');
      const hasCargoToDeposit = rows.some(r => r.cargo > 0);
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('boxes', '', 16)} Mars-Lager</div><div style="display:inline-flex;align-items:center;gap:8px;"><div class="cat-status-pill"><strong>${count}/${capacity}</strong></div><button id="btn-mars-deposit-all" class="btn-buy btn-sm" ${hasCargoToDeposit && count < capacity ? '' : 'disabled'}>${icon('arrow-down-to-line', '', 12)} Alles einlagern</button></div></div><div class="segmented-progress-bar"><div class="seg-step active" style="width:${Math.min(100, capacity ? count / capacity * 100 : 0)}%">${count}/${capacity}</div></div></div><div class="mars-menu-grid">${rowHtml || '<div style="color:#94a3b8;text-align:center;padding:18px">Keine Lagerware vorhanden.</div>'}</div>`;
    } else if (tab === 'upgrade') {
      const current = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1)) || MARS_DEPOT_TIERS[0];
      const next = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1) + 1);
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('warehouse', '', 16)} ${current.label}</div><div class="cat-status-pill">Stufe ${current.tier}/${MARS_DEPOT_TIERS.length}</div></div><div class="segmented-progress-bar">${MARS_DEPOT_TIERS.map(t => `<div class="seg-step ${t.tier <= current.tier ? 'completed' : 'active'}">Stufe ${t.tier}</div>`).join('')}</div>${next ? `<div class="cat-action-row"><div class="cat-next-desc"><strong>${next.label}</strong><span>Kapazität ${current.capacity} → ${next.capacity} · €${next.costCash.toLocaleString('de-DE')}</span></div><button class="btn-buy" id="btn-upgrade-mars-depot" ${this.player.cash < next.costCash || Object.entries(next.costComp || {}).some(([key, count]) => this.getAvailableCompCount(key) < count) ? 'disabled' : ''}>Ausbauen</button></div>` : '<div style="color:#34d399;font-weight:800">Maximale Depotstufe erreicht</div>'}</div>`;
    } else {
      const items = EXPEDITION_ITEMS.map(item => ({ ...item, researched: isExpeditionItemResearched(this.player, item), count: this.player.gadgets?.[item.key] || 0 }));
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('backpack', '', 16)} Ares-Ausrüstung</div><div class="cat-status-pill">TNT · Notfall · Stationen</div></div></div>${items.map(item => `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon(item.icon || 'package', '', 15)} ${this.currentPlanet === 'mars' ? (item.key.startsWith('tube') ? 'Mars-Fördermodul' : item.key.startsWith('fuel') ? 'Mars-Tankmodul' : item.key === 'dynamite' ? 'Ares-TNT' : item.name) : item.name}</div><div class="cat-status-pill">Vorrat ${item.count}</div></div><div style="font-size:10.5px;color:#94a3b8">${item.desc}</div><div class="cat-action-row"><span style="font-size:10.5px;color:${item.researched ? '#34d399' : '#f87171'}">${item.researched ? 'Forschung abgeschlossen' : 'Zuerst im Labor erforschen'}</span><button class="btn-buy btn-sm mars-buy-gadget" data-gadget="${item.key}" data-price="${item.price}" ${item.researched && this.player.cash >= item.price ? '' : 'disabled'}>+ Kaufen · €${item.price.toLocaleString('de-DE')}</button></div></div>`).join('')}`;
    }

    this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('warehouse', '', 18)}<span>MARS-DEPOT</span></div>`, `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${body}</div></div>`, 760);
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-depot-tab').forEach(btn => btn.onclick = () => { this.activeMarsDepotTab = btn.dataset.tab || 'storage'; this.openMarsDepotModal(); });
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-depot-move').forEach(btn => btn.onclick = () => { if (btn.dataset.key && btn.dataset.dir) this.moveMarsDepotItem(btn.dataset.key, btn.dataset.dir, 1); });
    document.getElementById('btn-mars-deposit-all')?.addEventListener('click', () => {
      const oreKeys = ['basalt', 'andesit', 'olivin', 'karbonat', 'ares_core'];
      const prodKeys = [...Object.keys(MARS_REFINED_ORES), ...Object.keys(MARS_FACTORY_PRODUCTS)];
      let moved = 0;
      const free = () => Math.max(0, this.getDepotCapacity() - this.getDepotTotalCount());
      if ((this.player.waterSamples || 0) > 0 && free() > 0) {
        const take = Math.min(this.player.waterSamples, free());
        this.player.waterSamples -= take;
        this.marsDepotWaterSamples = (this.marsDepotWaterSamples || 0) + take;
        moved += take;
      }
      const remainingCargo: string[] = [];
      ((this.player.cargo || []) as string[]).forEach(k => {
        if ((oreKeys.includes(k) || prodKeys.includes(k)) && free() > 0) {
          if (prodKeys.includes(k)) this.marsDepotProducts[k] = (this.marsDepotProducts[k] || 0) + 1;
          else this.marsDepotOres[k] = (this.marsDepotOres[k] || 0) + 1;
          moved++;
        } else {
          remainingCargo.push(k);
        }
      });
      this.player.cargo = remainingCargo;
      if (moved > 0) {
        soundFx.playPurchase();
        this.scene.hud?.update?.();
        this.scene.events?.emit('notify', `${moved}× Mars-Fracht ins Mars-Depot eingelagert!`);
      }
      this.openMarsDepotModal();
    });
    document.getElementById('btn-upgrade-mars-depot')?.addEventListener('click', () => this.upgradeMarsDepot());
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-buy-gadget').forEach(btn => btn.onclick = () => { if (btn.dataset.gadget && this.buyGadget(btn.dataset.gadget, Number(btn.dataset.price))) this.openMarsDepotModal(); });
  }

  openMarsMarketModal(tab: string | null = null) {
    if (tab && ['ores', 'goods'].includes(tab)) this.activeMarsMarketTab = tab;
    this.activeMarsMarketTab = this.activeMarsMarketTab || 'ores';
    const activeTab = this.activeMarsMarketTab;

    type MarsMarketItem = { key: string; name: string; value: number; isProduct?: boolean; isWater?: boolean };
    const oreDefs: MarsMarketItem[] = [
      { key: 'basalt', name: 'Basalt', value: ORE_DATA.basalt?.value || 850 },
      { key: 'andesit', name: 'Andesit', value: ORE_DATA.andesit?.value || 1400 },
      { key: 'olivin', name: 'Olivin', value: ORE_DATA.olivin?.value || 2400 },
      { key: 'karbonat', name: 'Karbonat', value: ORE_DATA.karbonat?.value || 4200 },
      { key: 'ares_core', name: 'Ares-Kernkristall', value: ORE_DATA.ares_core?.value || 9500 }
    ];
    const productDefs: MarsMarketItem[] = [
      ...(Object.values(MARS_REFINED_ORES) as any[]).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true })),
      ...(Object.values(MARS_FACTORY_PRODUCTS) as any[]).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true })),
      { key: 'tile_mars_water_sample', name: 'UR-Wasserprobe (Erde: €85.000)', value: 60000, isWater: true }
    ];

    const getCounts = (item: MarsMarketItem) => {
      if (item.isWater) {
        const cargo = this.player.waterSamples || 0;
        const depot = this.marsDepotWaterSamples || 0;
        return { cargo, depot, total: cargo + depot };
      }
      const cargo = ((this.player.cargo || []) as string[]).filter(k => k === item.key).length;
      const depot = item.isProduct ? (this.marsDepotProducts[item.key] || 0) : (this.marsDepotOres[item.key] || 0);
      return { cargo, depot, total: cargo + depot };
    };

    const sellItems = (item: MarsMarketItem, qty: number): number => {
      const { cargo, depot } = getCounts(item);
      let toSell = Math.min(qty, cargo + depot);
      if (toSell <= 0) return 0;
      const sold = toSell;
      if (item.isWater) {
        const fromCargo = Math.min(toSell, cargo);
        this.player.waterSamples = Math.max(0, (this.player.waterSamples || 0) - fromCargo);
        toSell -= fromCargo;
        if (toSell > 0) this.marsDepotWaterSamples = Math.max(0, (this.marsDepotWaterSamples || 0) - toSell);
      } else {
        const fromCargo = Math.min(toSell, cargo);
        if (fromCargo > 0) {
          let rem = fromCargo;
          this.player.cargo = ((this.player.cargo || []) as string[]).filter(k => {
            if (k === item.key && rem > 0) { rem--; return false; }
            return true;
          });
        }
        toSell -= fromCargo;
        if (toSell > 0) {
          if (item.isProduct) this.marsDepotProducts[item.key] = Math.max(0, (this.marsDepotProducts[item.key] || 0) - toSell);
          else this.marsDepotOres[item.key] = Math.max(0, (this.marsDepotOres[item.key] || 0) - toSell);
        }
      }
      const revenue = sold * item.value;
      this.player.cash += revenue;
      this.player.stats.totalCashEarned = (this.player.stats.totalCashEarned || 0) + revenue;
      return revenue;
    };

    const list = activeTab === 'ores' ? oreDefs : productDefs;
    const rows = list.map(item => ({ ...item, ...getCounts(item) })).filter(r => r.total > 0);
    const totalValue = rows.reduce((sum, r) => sum + r.total * r.value, 0);

    const oreTotalCount = oreDefs.reduce((s, i) => s + getCounts(i).total, 0);
    const goodsTotalCount = productDefs.reduce((s, i) => s + getCounts(i).total, 0);

    const nav = `
      <div class="register-tab-bar">
        <button class="register-tab mars-market-tab ${activeTab === 'ores' ? 'active' : ''}" data-tab="ores">
          ${icon('gem', '', 14)} Erze ${oreTotalCount > 0 ? `<span class="tab-badge">${oreTotalCount}</span>` : ''}
        </button>
        <button class="register-tab mars-market-tab ${activeTab === 'goods' ? 'active' : ''}" data-tab="goods">
          ${icon('package', '', 14)} Waren ${goodsTotalCount > 0 ? `<span class="tab-badge">${goodsTotalCount}</span>` : ''}
        </button>
      </div>
    `;

    const summaryCard = `
      <div class="tech-category-card">
        <div class="cat-header-row">
          <div class="cat-title-wrap">${icon('coins', '', 16)} ${activeTab === 'ores' ? 'Mars-Erzbörse' : 'Ares-Warenhandel'}</div>
          <div style="display:inline-flex;align-items:center;gap:8px;">
            <span class="cat-status-pill">Wert €${totalValue.toLocaleString('de-DE')}</span>
            <button id="btn-mars-sell-all" class="btn-buy btn-sm" ${totalValue > 0 ? '' : 'disabled'}>
              ${icon('coins', '', 12)} Alles verkaufen
            </button>
          </div>
        </div>
      </div>
    `;

    const rowsHtml = rows.length > 0
      ? rows.map(r => `
        <div class="depot-ore-card" style="display:flex;align-items:center;gap:10px;padding:10px 12px;background:rgba(15,23,42,.65);border:1px solid rgba(255,255,255,.08);border-radius:9px;">
          <div style="flex:1;min-width:0;">
            <strong style="font-size:12.5px;color:#f8fafc;">${r.name}</strong>
            <div style="font-size:10.5px;color:#94a3b8;">Fracht ${r.cargo} · Depot ${r.depot} · Stückpreis €${r.value.toLocaleString('de-DE')}</div>
          </div>
          <button class="btn-buy btn-sm mars-market-sell-one" data-key="${r.key}">1× (€${r.value.toLocaleString('de-DE')})</button>
          <button class="btn-buy btn-sm mars-market-sell-all-item" data-key="${r.key}" style="background:#10B981;">Alle (${r.total}×)</button>
        </div>
      `).join('')
      : `<div style="color:#94a3b8;text-align:center;padding:24px 12px;font-size:12px;">Keine ${activeTab === 'ores' ? 'Mars-Erze' : 'Mars-Waren oder Proben'} im Laderaum oder Mars-Depot vorhanden.</div>`;

    this.openModal(
      `<div style="display:flex;align-items:center;gap:8px">${icon('coins', '', 18)}<span>MARS-BÖRSE</span></div>`,
      `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${summaryCard}<div class="mars-menu-grid">${rowsHtml}</div></div></div>`,
      760
    );

    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-market-tab').forEach(btn => {
      btn.onclick = () => this.openMarsMarketModal(btn.dataset.tab || null);
    });
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-market-sell-one').forEach(btn => {
      btn.onclick = () => {
        const item = list.find(i => i.key === btn.dataset.key);
        if (!item) return;
        const rev = sellItems(item, 1);
        if (rev > 0) {
          soundFx.playPurchase();
          this.scene.hud?.update?.();
          this.scene.events?.emit('notify', `Verkauft: 1× ${item.name} (+€${rev.toLocaleString('de-DE')})`);
          this.openMarsMarketModal(activeTab);
        }
      };
    });
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-market-sell-all-item').forEach(btn => {
      btn.onclick = () => {
        const item = list.find(i => i.key === btn.dataset.key);
        if (!item) return;
        const rev = sellItems(item, 999999);
        if (rev > 0) {
          soundFx.playPurchase();
          this.scene.hud?.update?.();
          this.scene.events?.emit('notify', `Verkauft: alle ${item.name} (+€${rev.toLocaleString('de-DE')})`);
          this.openMarsMarketModal(activeTab);
        }
      };
    });
    document.getElementById('btn-mars-sell-all')?.addEventListener('click', () => {
      let sum = 0;
      list.forEach(item => { sum += sellItems(item, 999999); });
      if (sum > 0) {
        soundFx.playPurchase();
        this.scene.hud?.update?.();
        this.scene.events?.emit('notify', `Alles verkauft! +€${sum.toLocaleString('de-DE')}`);
        this.openMarsMarketModal(activeTab);
      }
    });
  }

  // Veraltete einfache Marsdepot-Ansicht bleibt als Migrationsreferenz erhalten.
  openMarsDepotLegacyModal() {
    const p = this.player;

    if (!this.marsDepotBuilt) {
      // Bauvorhaben Mars-Depot
      const buildCost = 25000;
      const canAfford = p.cash >= buildCost;

      const content = `
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <p style="font-size: 13px; color: #cbd5e1; line-height: 1.5; margin: 0;">
            Errichte ein hermetisches Rohstoff-Depot auf dem Mars, um geförderte kosmische Erze direkt an die Handelsföderation zu verkaufen oder für Alien-Upgrades einzulagern.
          </p>
          <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 6px;">
            <strong style="color: #f8fafc; font-size: 12px; text-transform: uppercase;">Baukosten:</strong>
            <div style="font-size: 13px; display: flex; align-items: center; gap: 6px;">
              <span style="color: #94a3b8;">Finanzierung:</span>
              <strong style="color: ${canAfford ? '#fbbf24' : '#f87171'};">€${buildCost.toLocaleString('de-DE')}</strong>
            </div>
          </div>
          <button id="btn-build-mars-depot" class="btn-buy btn-lg" ${canAfford ? '' : 'disabled'} style="width: 100%;">
            ${icon('wrench', '', 14)}
            <span>${canAfford ? 'MARS-DEPOT JETZT ERRICHTEN' : 'RESSOURCEN FEHLEN (€25.000)'}</span>
          </button>
        </div>
      `;

      this.openModal(`
        <div style="display: flex; align-items: center; gap: 8px;">
          ${icon('warehouse', '', 18)}
          <span>BAUVORHABEN: MARS-DEPOT</span>
        </div>
      `, content);

      const btnBuild = document.getElementById('btn-build-mars-depot');
      if (btnBuild) {
        btnBuild.onclick = () => {
          if (p.cash < buildCost) return;
          p.cash -= buildCost;
          this.marsDepotBuilt = true;

          const depotPb = (this.marsBuildings || []).find(b => b.id === 'mars_depot');
          if (depotPb) {
            if (depotPb.sprite) depotPb.sprite.setTexture('building_mars_depot');
            if (depotPb.textLabel) depotPb.textLabel.setText('MARS-DEPOT').setColor('#ffffff');
          }

          soundFx.playPurchase();
          this.closeModal();
          this.scene.events.emit('notify', '🏭 Mars-Depot erfolgreich errichtet! Mars-Erze können nun gehandelt werden.');
        };
      }
      return;
    }

    // Mars-Depot ist gebaut: Erze anzeigen & verkaufen
    const MARS_ORES_LIST = [
      { key: 'basalt', name: 'Basalt', val: 480, color: '#64748b' },
      { key: 'andesit', name: 'Andesit', val: 1200, color: '#94a3b8' },
      { key: 'olivin', name: 'Olivin', val: 3600, color: '#84cc16' },
      { key: 'karbonat', name: 'Karbonat', val: 9800, color: '#f59e0b' }
    ];

    let totalOresCount = 0;
    let totalSaleValue = 0;

    const oreRowsHtml = MARS_ORES_LIST.map(ore => {
      // Zähle auch eventuelle Alt-Keys für Abwärtskompatibilität
      const count = Array.isArray(p.cargo) ? (p.cargo as string[]).filter(item => {
        if (item === ore.key) return true;
        if (ore.key === 'basalt' && item === 'komet') return true;
        if (ore.key === 'andesit' && item === 'nebula') return true;
        if (ore.key === 'olivin' && item === 'pulsar') return true;
        if (ore.key === 'karbonat' && ['supernova', 'quasar', 'kosmos', 'antimaterie'].includes(item)) return true;
        return false;
      }).length : 0;
      const val = count * ore.val;
      totalOresCount += count;
      totalSaleValue += val;

      return `
        <div class="mars-menu-card depot-ore-card" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 14px;">
          <div class="cat-title-wrap">
            <div style="width: 10px; height: 10px; border-radius: 50%; background: ${ore.color}; box-shadow: 0 0 6px ${ore.color};"></div>
            <span>${ore.name}</span>
            <span style="color: #94a3b8; font-size: 11px; font-weight: 500;">(€${ore.val.toLocaleString('de-DE')}/Stk)</span>
          </div>
          <div class="cat-action-row" style="margin: 0; padding: 0; justify-content: flex-end;">
            <span style="font-weight: 800; color: ${count > 0 ? '#38bdf8' : '#64748b'};">${count}x</span>
            <span style="color: #fbbf24; font-weight: 800; min-width: 70px; text-align: right;">€${val.toLocaleString('de-DE')}</span>
          </div>
        </div>
      `;
    }).join('');

    const content = `
      <div class="mars-earth-menu">
        <div class="register-tab-container" style="display: flex; flex-direction: column;">
          <div class="register-tab-bar">
            <button class="register-tab active">${icon('package', '', 14)} Lager</button>
            <button class="register-tab">${icon('coins', '', 14)} Rohstoffhandel</button>
          </div>
          <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
            <div class="tech-category-card">
              <div class="cat-header-row">
                <div class="cat-title-wrap">${icon('boxes', '', 16)} Mars-Rohstofflager</div>
                <div class="cat-status-pill"><strong>${totalOresCount}</strong> Einheiten</div>
              </div>
              <div class="segmented-progress-bar">
                <div class="seg-step completed" style="flex: ${Math.max(1, totalOresCount)};">Frachtraum / Depot</div>
                <div class="seg-step ${totalOresCount > 0 ? 'active' : 'locked'}" style="flex: 1;">Warenwert €${totalSaleValue.toLocaleString('de-DE')}</div>
              </div>
              <div class="cat-action-row">
                <div class="cat-next-desc">
                  <strong style="color: #f8fafc;">Kosmische Rohstoffe</strong>
                  <span style="color: #94a3b8; font-size: 11px;">Lagerbestand und Handelswert werden gemeinsam angezeigt.</span>
                </div>
              </div>
            </div>

            <div class="mars-menu-grid">
              ${oreRowsHtml}
            </div>

            <div class="cat-action-row">
              <div class="cat-next-desc">
                <strong style="color: #f8fafc;">Gesamter Handelswert</strong>
                <span style="color: #fbbf24; font-size: 12px; font-weight: 800;">€${totalSaleValue.toLocaleString('de-DE')}</span>
              </div>
              <button id="btn-sell-all-mars-ores" class="btn-buy" ${totalOresCount > 0 ? '' : 'disabled'}>
                ${icon('coins', '', 14)}
                <span>${totalOresCount > 0 ? 'Alle Mars-Erze verkaufen' : 'Keine Mars-Erze vorhanden'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('warehouse', '', 18)}
        <span>MARS-DEPOT (ROHSTOFFHANDEL)</span>
      </div>
    `, content);

    const btnSell = document.getElementById('btn-sell-all-mars-ores');
    if (btnSell) {
      btnSell.onclick = () => {
        if (totalOresCount <= 0) return;
        p.cash += totalSaleValue;
        const marsOreKeys = new Set(['basalt', 'andesit', 'olivin', 'karbonat', 'komet', 'nebula', 'pulsar', 'supernova', 'quasar', 'kosmos', 'antimaterie']);
        if (Array.isArray(p.cargo)) {
          p.cargo = (p.cargo as string[]).filter(item => !marsOreKeys.has(item));
        }
        (soundFx as any).playSell ? (soundFx as any).playSell() : soundFx.playPurchase();
        this.scene.events.emit('notify', `💰 ${totalOresCount} Mars-Mineralien für €${totalSaleValue.toLocaleString('de-DE')} verkauft!`);
        this.openMarsDepotModal();
      };
    }
  }

  // =========================================================
  // MARS-VEREDELUNGSWERK: 1. ERZ-VEREDELUNG & 2. BAUTEIL-SYNTHESE
  // =========================================================
  openMarsFactoryModal() {
    this.isMarsFactoryModalOpen = true;
    this.activeMarsFactoryTab = this.activeMarsFactoryTab || 'refine';
    this.processMarsFactory(Date.now());

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('factory', '', 18)}
        <span>MARS-FABRIK: VEREDELUNGSWERK</span>
      </div>
    `, `<div id="mars-factory-modal-container"></div>`, 680);

    this.renderMarsFactoryModalBody();

    if (this.marsFactoryUiInterval) clearInterval(this.marsFactoryUiInterval);
    this.marsFactoryUiInterval = setInterval(() => {
      if (!this.isMarsFactoryModalOpen) {
        if (this.marsFactoryUiInterval) clearInterval(this.marsFactoryUiInterval);
        this.marsFactoryUiInterval = null;
        return;
      }
      const finishedCount = this.processMarsFactory(Date.now());
      if (finishedCount > 0) {
        this.renderMarsFactoryModalBody();
      } else {
        this.updateMarsFactoryLiveTimers();
      }
    }, 150);
  }

  getAvailableMarsFactoryFuel(): number {
    return ((this.player.cargo || []) as string[]).filter(item => item === 'coal').length + (this.depot?.ores?.coal || 0) + (this.earthDepotOres?.coal || 0);
  }

  addMarsFactoryFuel(amount = 1) {
    const available = this.getAvailableMarsFactoryFuel();
    const toAdd = Math.min(amount, available);
    if (toAdd <= 0) return;
    let needed = toAdd;
    if (Array.isArray(this.player.cargo)) {
      const nextCargo: string[] = [];
      for (const item of this.player.cargo) {
        if (item === 'coal' && needed > 0) needed--;
        else nextCargo.push(item);
      }
      this.player.cargo = nextCargo;
    }
    if (needed > 0 && this.depot?.ores?.coal) {
      const taken = Math.min(needed, this.depot.ores.coal);
      this.depot.ores.coal -= taken;
      needed -= taken;
    }
    if (needed > 0 && this.earthDepotOres?.coal) {
      this.earthDepotOres.coal -= needed;
    }
    this.marsFactory.fuelCoal += toAdd;
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
  }

  getAvailableMarsMaterial(key: string): number {
    if ((MARS_REFINED_ORES as Record<string, any>)[key]) return (this.player.factoryProducts?.[key] || 0) + (this.marsFactory.output?.[key] || 0);
    const inCargo = ((this.player.cargo || []) as string[]).filter(item => item === key).length;
    return inCargo + (this.marsDepotOres?.[key] || 0);
  }

  consumeMarsMaterial(key: string, count: number) {
    let needed = count;
    if (Array.isArray(this.player.cargo)) {
      const nextCargo: string[] = [];
      for (const item of this.player.cargo) {
        if (item === key && needed > 0) needed--;
        else nextCargo.push(item);
      }
      this.player.cargo = nextCargo;
    }
    if (needed > 0 && this.marsDepotOres?.[key]) {
      const taken = Math.min(needed, this.marsDepotOres[key]);
      this.marsDepotOres[key] -= taken;
      needed -= taken;
    }
    if (needed > 0 && (MARS_REFINED_ORES as Record<string, any>)[key]) {
      if (!this.marsFactory.output) this.marsFactory.output = {};
      const taken = Math.min(needed, this.marsFactory.output[key] || 0);
      this.marsFactory.output[key] -= taken;
      needed -= taken;
      const playerTake = Math.min(needed, this.player.factoryProducts?.[key] || 0);
      if (this.player.factoryProducts) this.player.factoryProducts[key] -= playerTake;
    }
  }

  buyMarsFactorySlot(line: string) {
    const isSmelt = line === 'smelt';
    const key = isSmelt ? 'smeltSlots' : 'craftSlots';
    const current = Math.max(1, Math.min(3, Number(this.marsFactory[key]) || 1));
    const next = REFINERY_SLOT_UPGRADES[isSmelt ? 'smelt' : 'craft'].find(item => item.slot === current + 1);
    if (!next || this.player.cash < next.cost) return;
    this.player.cash -= next.cost;
    this.marsFactory[key] = current + 1;
    soundFx.playPurchase();
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
  }

  updateMarsFactoryLiveTimers() {
    const queues: Record<string, MarsFactoryJob[]> = {
      smelt: ((this.marsFactory.queue || []) as MarsFactoryJob[]).filter(j => j.type === 'refine'),
      craft: ((this.marsFactory.queue || []) as MarsFactoryJob[]).filter(j => j.type === 'synthesize')
    };
    for (const [line, queue] of Object.entries(queues)) {
      for (let i = 0; i < 3; i++) {
        const job = queue[i];
        const timer = document.getElementById(`mars-${line}-timer-${i}`);
        const fill = document.getElementById(`mars-${line}-progress-fill-${i}`);
        if (!job) {
          if (timer) timer.textContent = '--:--';
          if (fill) fill.style.width = '0%';
          continue;
        }
        const pct = Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100)));
        if (timer) timer.textContent = this.formatRefineryClock(job.remainingMs);
        if (fill) fill.style.width = `${pct}%`;
      }
    }
  }

  processMarsFactory(now = Date.now()) {
    if (!this.marsFactory) {
      this.marsFactory = { queue: [], finished: [], output: {}, fuelCoal: 0, machineTier: 1, smeltSlots: 1, craftSlots: 1, lastTimestamp: now };
      return 0;
    }
    const elapsedMs = Math.max(0, now - (this.marsFactory.lastTimestamp || now));
    this.marsFactory.lastTimestamp = now;
    if (elapsedMs <= 0 || !this.marsFactory.queue?.length) return 0;

    let finishedCount = 0;
    const processLine = (type: 'refine' | 'synthesize', maxSlots: number) => {
      const line: MarsFactoryJob[] = (this.marsFactory.queue as MarsFactoryJob[]).filter(item => item.type === type);
      let remaining = elapsedMs;
      while (remaining > 0 && line.length > 0) {
        const activeCount = Math.min(maxSlots, line.length);
        const nextFinish = Math.min(...line.slice(0, activeCount).map(item => item.remainingMs));
        const step = Math.min(remaining, Math.max(1, nextFinish));
        line.slice(0, activeCount).forEach(item => { item.remainingMs -= step; });
        remaining -= step;
        for (let i = activeCount - 1; i >= 0; i--) {
          if (line[i].remainingMs > 0) continue;
          const completed = line.splice(i, 1)[0];
          if (type === 'refine') {
            this.marsFactory.output[completed.productKey] = (this.marsFactory.output[completed.productKey] || 0) + 1;
          } else {
            if (!this.player.components) this.player.components = {};
            this.player.components[completed.productKey] = (this.player.components[completed.productKey] || 0) + 1;
          }
          this.player.discoverProduct?.(completed.productKey);
          if (finishedCount < 3) {
            this.scene.events.emit('notify', type === 'refine' ? `1x ${completed.name} erfolgreich veredelt!` : `1x ${completed.name} erfolgreich montiert!`);
          }
          finishedCount++;
        }
      }
      this.marsFactory.queue = (this.marsFactory.queue as MarsFactoryJob[]).filter(item => item.type !== type).concat(line);
    };
    processLine('refine', Math.max(1, Math.min(3, this.marsFactory.smeltSlots || 1)));
    processLine('synthesize', Math.max(1, Math.min(3, this.marsFactory.craftSlots || 1)));
    return finishedCount;
  }

  enqueueMarsFactoryJob(item: any, type: 'refine' | 'synthesize', count = 1) {
    const isRefine = type === 'refine';
    for (const [key, required] of Object.entries(item.recipe as Record<string, number>)) {
      if (this.getAvailableMarsMaterial(key) < required * count) return;
    }
    for (const [key, required] of Object.entries(item.recipe as Record<string, number>)) {
      this.consumeMarsMaterial(key, required * count);
    }
    const durationMs = Math.max(300, Math.round((item.durationSec || (isRefine ? 10 : 14)) * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier) * 1000));
    for (let i = 0; i < count; i++) {
      this.marsFactory.queue.push({
        id: `mf_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 8)}`,
        type,
        productId: item.id,
        productKey: isRefine ? item.id : item.compKey,
        name: item.name,
        durationMs,
        remainingMs: durationMs
      });
    }
    soundFx.playSmelt();
    this.renderMarsFactoryModalBody();
  }

  renderMarsFactoryLineLegacy(type: 'refine' | 'synthesize', catalog: Record<string, any>, lineKey: string, title: string, iconName: string) {
    const isRefine = type === 'refine';
    const oreDataMap = ORE_DATA as Record<string, any>;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const slotKey = isRefine ? 'smeltSlots' : 'craftSlots';
    const slots = Math.max(1, Math.min(3, Number(this.marsFactory[slotKey]) || 1));
    const queue = (this.marsFactory.queue as MarsFactoryJob[]).filter(job => job.type === type);
    const nextSlot = REFINERY_SLOT_UPGRADES[isRefine ? 'smelt' : 'craft'].find(item => item.slot === slots + 1);
    const totalMs = queue.reduce((sum, job, index) => sum + (index < slots ? job.remainingMs : job.durationMs), 0);
    const slotsHtml = Array.from({ length: slots }, (_, index) => {
      const job = queue[index];
      const pct = job ? Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100))) : 0;
      return `<div class="mars-factory-slot" style="border-color: ${job ? 'rgba(249,115,22,.4)' : 'rgba(255,255,255,.08)'}">
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:11px;"><span style="color:#94a3b8;">${title}-Slot ${index + 1}</span><strong id="mars-${lineKey}-timer-${index}" style="font-family:monospace;color:${job ? '#fbbf24' : '#64748b'};">${job ? this.formatRefineryClock(job.remainingMs) : '--:--'}</strong></div>
        <div style="font-size:11px;color:${job ? '#f8fafc' : '#64748b'};min-height:18px;white-space:normal;line-height:1.25;">${job ? itemDisplayIcon(job.productKey, 13) + ' ' + job.name : 'Bereit'}</div>
        <div style="height:5px;background:#090d16;border-radius:3px;overflow:hidden;"><div id="mars-${lineKey}-progress-fill-${index}" style="height:100%;width:${pct}%;background:linear-gradient(90deg,#ea580c,#f59e0b,#fde047);"></div></div>
      </div>`;
    }).join('');

    const rows = Object.values(catalog).map(item => {
      const requirements = Object.entries(item.recipe as Record<string, number>).map(([key, count]) => {
        const available = this.getAvailableMarsMaterial(key);
        const name = isRefine ? (oreDataMap[key]?.name || key) : (marsRefinedMap[key]?.name || key);
        return `<span class="cat-status-pill" style="color:${available >= count ? '#34d399' : '#f87171'};">${count}x ${name} (${available}/${count})</span>`;
      }).join('');
      const canCraft = this.marsFactory.fuelCoal >= (isRefine ? 1 : 2) && Object.entries(item.recipe as Record<string, number>).every(([key, count]) => this.getAvailableMarsMaterial(key) >= count);
      return `<div class="tech-category-card" style="gap:6px;">
        <div class="cat-header-row"><div class="cat-title-wrap">${icon(item.iconName || iconName, '', 16)} ${item.name}</div><div class="cat-status-pill"><strong>${item.durationSec}s</strong> Basiszeit</div></div>
        <div style="font-size:10.5px;color:#94a3b8;">${item.desc}</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">${requirements}</div>
        <div class="cat-action-row"><span style="color:#94a3b8;font-size:10.5px;">Energie: ${isRefine ? 1 : 2}x Kohle</span><button class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${item.id}" ${canCraft ? '' : 'disabled'}>${icon(isRefine ? 'flame' : 'hammer', '', 12)} 1x ${isRefine ? 'veredeln' : 'herstellen'}</button></div>
      </div>`;
    }).join('');

    return `<section class="tech-category-card" style="gap:10px;">
      <div class="cat-header-row"><div class="cat-title-wrap">${icon(iconName, '', 16)} ${title}</div><span class="cat-status-pill"><strong>${slots}/3</strong> Slots aktiv</span></div>
      <div class="cat-action-row"><span style="font-size:10.5px;color:#94a3b8;">${queue.length > slots ? `+${queue.length - slots} in Warteschlange` : 'Warteschlange leer'}</span>${nextSlot ? `<button class="btn-buy btn-sm mars-buy-slot" data-line="${isRefine ? 'smelt' : 'craft'}" ${this.player.cash >= nextSlot.cost ? '' : 'disabled'}>+ Slot ${nextSlot.slot} · €${nextSlot.cost.toLocaleString('de-DE')}</button>` : '<span style="color:#34d399;font-size:10.5px;font-weight:800;">Maximale Slotzahl</span>'}</div>
      <div style="display:grid;grid-template-columns:repeat(${slots},1fr);gap:8px;">${slotsHtml}</div>
      ${queue.length > slots ? `<div style="font-size:10.5px;color:#94a3b8;">Gesamtzeit: ${this.formatRefineryClock(totalMs)}</div>` : ''}
      <div class="mars-menu-grid">${rows}</div>
    </section>`;
  }

  renderMarsFactoryModalBodyLegacy() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTier = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier + 1);
    const availableFuel = this.getAvailableMarsFactoryFuel();
    const outputUnits = Object.values((this.marsFactory.output || {}) as Record<string, number>).reduce((sum, count) => sum + count, 0);

    container.innerHTML = `<div class="mars-earth-menu register-tab-container" style="display:flex;flex-direction:column;">
      <div class="register-tab-bar"><button class="register-tab active">${icon('factory', '', 14)} Produktion</button></div>
      <div class="register-tab-panel" style="display:flex;flex-direction:column;gap:12px;">
        <div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('flame', '', 16)} Maschinenstatus</div><div class="cat-status-pill"><strong>Lvl ${tier}</strong></div></div><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8;">${tierData.name} · ${tierData.speedBonus}% Zeitersparnis</span>${nextTier ? `<button class="btn-buy btn-sm" id="btn-upgrade-mars-machine" ${this.player.cash >= nextTier.costCash ? '' : 'disabled'}>Upgrade Lvl ${nextTier.tier} · €${nextTier.costCash.toLocaleString('de-DE')}</button>` : '<span style="color:#34d399;font-weight:800;">Maximum erreicht</span>'}</div></div>
        <div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('fuel', '', 16)} Brennkammer</div><div class="cat-status-pill"><strong>${this.marsFactory.fuelCoal}x</strong> Kohle geladen</div></div><div class="cat-action-row"><span style="font-size:10.5px;color:#94a3b8;">Veredelung benötigt 1x · Synthese benötigt 2x Kohle pro Auftrag</span><div style="display:flex;gap:6px;"><button class="btn-buy btn-sm" id="btn-add-mars-fuel" ${availableFuel ? '' : 'disabled'}>+1 Kohle</button><button class="btn-buy btn-sm" id="btn-add-mars-fuel-all" ${availableFuel ? '' : 'disabled'}>Alle (${availableFuel})</button></div></div></div>
        ${outputUnits > 0 ? `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('boxes', '', 16)} Veredelte Lagerware</div><div class="cat-status-pill"><strong>${outputUnits}x</strong> bereit</div></div><div class="cat-action-row"><span style="font-size:11px;color:#94a3b8;">Barren werden im Mars-Fabriklager gesammelt.</span><button class="btn-buy btn-sm" id="btn-collect-mars-output">${icon('package-check', '', 12)} Ins Fahrzeug übernehmen</button></div></div>` : ''}
        ${this.renderMarsFactoryLine('refine', MARS_REFINED_ORES, true)}
        ${this.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, false)}
      </div>
    </div>`;
    refreshIcons(container);

    container.querySelector('#btn-upgrade-mars-machine')?.addEventListener('click', () => this.upgradeMarsFactoryMachine());
    container.querySelector('#btn-add-mars-fuel')?.addEventListener('click', () => this.addMarsFactoryFuel(1));
    container.querySelector('#btn-add-mars-fuel-all')?.addEventListener('click', () => this.addMarsFactoryFuel(9999));
    container.querySelector('#btn-collect-mars-output')?.addEventListener('click', () => {
      if (!this.player.factoryProducts) this.player.factoryProducts = {};
      for (const [key, count] of Object.entries((this.marsFactory.output || {}) as Record<string, number>)) this.player.factoryProducts[key] = (this.player.factoryProducts[key] || 0) + count;
      this.marsFactory.output = {};
      this.renderMarsFactoryModalBody();
    });
    container.querySelectorAll<HTMLElement>('.mars-buy-slot').forEach(button => button.addEventListener('click', () => { if (button.dataset.line) this.buyMarsFactorySlot(button.dataset.line); }));
    container.querySelectorAll<HTMLElement>('.mars-enqueue').forEach(button => button.addEventListener('click', () => {
      const type = button.dataset.type as 'refine' | 'synthesize' | undefined;
      const key = button.dataset.key;
      if (!type || !key) return;
      const item = type === 'refine' ? (MARS_REFINED_ORES as Record<string, any>)[key] : (MARS_FACTORY_PRODUCTS as Record<string, any>)[key];
      if (item) this.enqueueMarsFactoryJob(item, type, 1);
    }));
  }

  renderMarsFactoryLine(type: 'refine' | 'synthesize', catalog: Record<string, any>, isRefine: boolean) {
    const oreDataMap = ORE_DATA as Record<string, any>;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const slots = Math.max(1, Math.min(3, this.marsFactory[isRefine ? 'smeltSlots' : 'craftSlots'] || 1));
    const queue = (this.marsFactory.queue as MarsFactoryJob[]).filter(job => job.type === type);
    const slotKey = isRefine ? 'smelt' : 'craft';
    const nextSlot = REFINERY_SLOT_UPGRADES[slotKey].find(item => item.slot === slots + 1);
    const prefix = isRefine ? 'smelt' : 'craft';
    const accent = isRefine ? '249, 115, 22' : '56, 189, 248';
    const lineTitle = isRefine ? 'Schmelzofen' : 'Industriemaschine';
    const lineIcon = isRefine ? 'flame' : 'anvil';
    const fuelCost = isRefine ? 1 : 2;
    const active = queue.length > 0;
    const remainingQueue = Math.max(0, queue.length - slots);
    const totalMs = queue.reduce((sum, job, index) => sum + (index < slots ? job.remainingMs : job.durationMs), 0);

    const slotsHtml = Array.from({ length: slots }, (_, index) => {
      const job = queue[index];
      const pct = job ? Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100))) : 0;
      return `
        <div style="background: rgba(0,0,0,0.3); border: 1px solid ${job ? `rgba(${accent}, 0.35)` : 'rgba(255,255,255,0.06)'}; border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;">
            <span style="font-weight:700;color:#94a3b8;font-size:10.5px;">${isRefine ? 'Ofen' : 'Fertigungs'}-Slot ${index + 1}</span>
            <span id="mars-${prefix}-timer-${index}" style="font-family:monospace;font-size:11.5px;font-weight:800;color:${job ? (isRefine ? '#fbbf24' : '#38bdf8') : '#64748b'};font-variant-numeric:tabular-nums;">${job ? this.formatRefineryClock(job.remainingMs) : '--:--'}</span>
          </div>
          <div style="min-height:18px;display:flex;align-items:center;font-size:11.5px;white-space:normal;line-height:1.25;">
            ${job ? `<span style="color:${isRefine ? '#fbbf24' : '#38bdf8'};font-weight:700;">${itemDisplayIcon(job.productKey, 13)} ${job.name}</span>` : `<span style="color:#64748b;font-size:11px;display:inline-flex;align-items:center;gap:4px;"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:#34d399;"></span>Bereit für ${isRefine ? 'Erz' : 'Fertigung'}</span>`}
          </div>
          <div style="height:5px;background:#090d16;border:1px solid rgba(255,255,255,0.08);border-radius:3px;overflow:hidden;"><div id="mars-${prefix}-progress-fill-${index}" style="width:${pct}%;height:100%;background:${isRefine ? 'linear-gradient(90deg,#ea580c,#f59e0b,#fde047)' : 'linear-gradient(90deg,#0284c7,#38bdf8,#bae6fd)'};"></div></div>
        </div>`;
    }).join('');

    const recipeRows = Object.values(catalog).map(item => {
      const ingredientBadges = Object.entries(item.recipe as Record<string, number>).map(([key, count]) => {
        const have = this.getAvailableMarsMaterial(key);
        const name = isRefine ? (oreDataMap[key]?.name || key) : (marsRefinedMap[key]?.name || key);
        const met = have >= count;
        return `<span style="background:${met ? 'rgba(16,185,129,.12)' : 'rgba(239,68,68,.12)'};border:1px solid ${met ? 'rgba(16,185,129,.35)' : 'rgba(239,68,68,.35)'};color:${met ? '#34d399' : '#f87171'};font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${count}x ${name} <span style="font-size:9.5px;opacity:.85;">(${have}/${count})</span></span>`;
      }).join('');
      const enough = Object.entries(item.recipe as Record<string, number>).every(([key, count]) => this.getAvailableMarsMaterial(key) >= count);
      const enabled = enough;
      const dur = ((item.durationSec || (isRefine ? 10 : 14)) * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier || 1)).toFixed(1);
      return `
        <div style="background:rgba(0,0,0,.3);border:1px solid ${enabled ? 'rgba(255,255,255,.08)' : 'rgba(245,158,11,.2)'};border-radius:8px;padding:10px 14px;display:flex;align-items:center;gap:12px;box-sizing:border-box;opacity:${enabled ? '1' : '.88'};">
          <div style="display:flex;align-items:center;gap:10px;width:225px;min-width:225px;flex-shrink:0;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;background:rgba(${accent},.12);border:1px solid rgba(${accent},.25);border-radius:8px;flex-shrink:0;color:${isRefine ? '#f97316' : '#38bdf8'};">${icon(item.iconName || lineIcon, '', 18)}</span>
            <strong style="color:#f8fafc;font-size:13px;white-space:normal;line-height:1.25;">${item.name}</strong>
          </div>
          <div style="flex-shrink:0;"><span style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);padding:2px 7px;border-radius:6px;font-size:10.5px;color:#94a3b8;font-weight:600;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${icon('clock', '', 10)} ${dur}s</span></div>
          <div style="flex:1;min-width:0;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">${ingredientBadges}</div>
          <div style="width:120px;min-width:120px;flex-shrink:0;display:flex;justify-content:flex-end;">
            <button class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${item.id}" ${enabled ? '' : 'disabled'} style="width:100%;height:32px;padding:0 8px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;">${icon(isRefine ? 'flame' : 'hammer', '', 13)} ${isRefine ? 'Veredeln' : 'Herstellen'}</button>
          </div>
        </div>`;
    }).join('');

    return `
      <div style="background:rgba(15,23,42,.75);border:1px solid ${active ? `rgba(${accent},.4)` : 'rgba(255,255,255,.08)'};border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="color:#f8fafc;font-size:12.5px;letter-spacing:.5px;text-transform:uppercase;display:inline-flex;align-items:center;gap:6px;">${icon(lineIcon, active ? (isRefine ? 'flame-anim' : 'craft-icon-active') : '', 14)} ${lineTitle}</strong>
            <span style="font-size:10px;color:${isRefine ? '#f97316' : '#38bdf8'};font-weight:700;background:rgba(${accent},.15);padding:1px 5px;border-radius:4px;">${slots}/3 Slots aktiv</span>
            ${nextSlot ? `<button class="btn-buy btn-sm mars-buy-slot" data-line="${slotKey}" ${this.player.cash >= nextSlot.cost ? '' : 'disabled'} style="height:24px;font-size:10.5px;font-weight:700;padding:0 8px;gap:4px;border-radius:5px;">${icon('plus-circle', '', 11)} + Slot ${nextSlot.slot} &bull; €${nextSlot.cost.toLocaleString('de-DE')}</button>` : '<span style="font-size:10px;font-weight:700;color:#34d399;background:rgba(16,185,129,.12);padding:2px 6px;border-radius:4px;">Max Slots (3/3)</span>'}
          </div>
          <span style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);color:#34d399;padding:2px 7px;border-radius:2px;font-size:11px;font-weight:800;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${icon('zap', '', 12)} Ares-Reaktor</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(${slots},1fr);gap:8px;">${slotsHtml}</div>
        ${remainingQueue > 0 ? `<div style="font-size:10.5px;color:#94a3b8;background:rgba(0,0,0,.25);border:1px dashed rgba(255,255,255,.1);border-radius:6px;padding:4px 8px;display:flex;align-items:center;justify-content:space-between;"><span style="display:inline-flex;align-items:center;gap:4px;">${icon('list-ordered', '', 12)} +${remainingQueue} weitere Aufträge in Warteschlange (rücken sofort nach)</span><span style="font-family:monospace;font-size:10px;color:#64748b;">Gesamtzeit: ${this.formatRefineryClock(totalMs)}</span></div>` : ''}
        <div style="display:flex;flex-direction:column;gap:8px;">${recipeRows}</div>
      </div>`;
  }

  renderMarsFactoryModalBody() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTier = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier + 1);
    const availableFuel = this.getAvailableMarsFactoryFuel();
    const outputUnits = Object.values((this.marsFactory.output || {}) as Record<string, number>).reduce((sum, count) => sum + count, 0);
    const loadedFuel = this.marsFactory.fuelCoal || 0;

    container.innerHTML = `<div style="display:flex;flex-direction:column;gap:10px;">
      <div style="background:rgba(18,20,23,.75);border:1px solid rgba(255,255,255,.08);border-radius:2px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:8px;"><span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;background:rgba(250,149,73,.12);border:1px solid rgba(250,149,73,.3);border-radius:2px;color:#FA9549;flex-shrink:0;">${icon('zap', '', 15)}</span><strong style="color:#f8fafc;font-size:12px;letter-spacing:.5px;text-transform:uppercase;">Ares-Fusionsreaktor</strong></div>
        <span style="background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.35);color:#34d399;font-size:11px;font-weight:700;padding:3px 8px;border-radius:2px;display:inline-flex;align-items:center;gap:4px;">${icon('zap', '', 12)} <span>Autarke Energieversorgung aktiv</span></span>
      </div>
      ${outputUnits > 0 ? `<div style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.45);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;"><div style="display:flex;justify-content:space-between;align-items:center;"><strong style="color:#34d399;font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">${icon('check-circle', '', 14)} Veredelte Lagerware (${outputUnits})</strong><button class="btn-buy" id="btn-collect-mars-output" style="height:34px;font-size:11.5px;font-weight:700;padding:0 14px;display:inline-flex;align-items:center;gap:6px;">${icon('warehouse', '', 14)}<span>Waren ins Fahrzeug übernehmen</span></button></div></div>` : ''}
      ${this.renderMarsFactoryLine('refine', MARS_REFINED_ORES, true)}
      <div style="background:rgba(15,23,42,.75);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong style="color:#f8fafc;font-size:12.5px;letter-spacing:.5px;text-transform:uppercase;display:inline-flex;align-items:center;gap:6px;">${icon('anvil', 'craft-icon-active', 14)} Industriemaschine</strong>
            <span style="font-size:10px;color:#38bdf8;font-weight:700;background:rgba(56,189,248,.15);padding:1px 5px;border-radius:4px;">Lvl ${tier}</span>
            <span style="font-size:10px;color:#34d399;font-weight:700;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.3);padding:1px 6px;border-radius:4px;display:inline-flex;align-items:center;gap:3px;">${icon('zap', '', 10)} -${tierData.speedBonus}% Zeit</span>
            ${nextTier ? `<button id="btn-upgrade-mars-machine" class="btn-buy" ${this.player.cash >= nextTier.costCash ? '' : 'disabled'} style="height:24px;font-size:10.5px;font-weight:700;padding:0 8px;gap:4px;border-radius:5px;" title="${nextTier.desc}">${icon('chevrons-up', '', 11)} Upgrade Lvl ${nextTier.tier} (-${nextTier.speedBonus}%) &bull; €${nextTier.costCash.toLocaleString('de-DE')}</button>` : '<span style="font-size:10px;font-weight:700;color:#34d399;background:rgba(16,185,129,.12);padding:2px 6px;border-radius:4px;">Max Lvl (-${tierData.speedBonus}%)</span>'}
          </div>
        </div>
      </div>
      ${this.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, false)}
    </div>`;
    refreshIcons(container);
    container.querySelector('#btn-upgrade-mars-machine')?.addEventListener('click', () => this.upgradeMarsFactoryMachine());
    container.querySelector('#btn-add-mars-fuel')?.addEventListener('click', () => this.addMarsFactoryFuel(1));
    container.querySelector('#btn-add-mars-fuel-all')?.addEventListener('click', () => this.addMarsFactoryFuel(9999));
    container.querySelector('#btn-collect-mars-output')?.addEventListener('click', () => { if (!this.player.factoryProducts) this.player.factoryProducts = {}; for (const [key, count] of Object.entries((this.marsFactory.output || {}) as Record<string, number>)) this.player.factoryProducts[key] = (this.player.factoryProducts[key] || 0) + count; this.marsFactory.output = {}; this.renderMarsFactoryModalBody(); });
    container.querySelectorAll<HTMLElement>('.mars-buy-slot').forEach(button => button.addEventListener('click', () => { if (button.dataset.line) this.buyMarsFactorySlot(button.dataset.line); }));
    container.querySelectorAll<HTMLElement>('.mars-enqueue').forEach(button => button.addEventListener('click', () => { const type = button.dataset.type as 'refine' | 'synthesize' | undefined; const key = button.dataset.key; if (!type || !key) return; const item = type === 'refine' ? (MARS_REFINED_ORES as Record<string, any>)[key] : (MARS_FACTORY_PRODUCTS as Record<string, any>)[key]; if (item) this.enqueueMarsFactoryJob(item, type, 1); }));
  }

  upgradeMarsFactoryMachine() {
    const currentTier = this.marsFactory?.machineTier || 1;
    const nextTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier + 1);
    if (!nextTierData) {
      this.scene.events.emit('notify', 'Mars-Fabrik hat bereits die maximale Ausbaustufe erreicht!');
      return;
    }

    if (this.player.cash < nextTierData.costCash) {
      this.scene.events.emit('notify', `Nicht genug Geld! Benötigt: €${nextTierData.costCash.toLocaleString('de-DE')}`);
      return;
    }

    this.player.cash -= nextTierData.costCash;
    const oldMult = getMarsFactorySpeedMultiplier(currentTier);
    if (!this.marsFactory) this.marsFactory = { queue: [], finished: [], output: {}, fuelCoal: 0, machineTier: 1, smeltSlots: 1, craftSlots: 1, lastTimestamp: Date.now() };
    this.marsFactory.machineTier = currentTier + 1;
    const newMult = getMarsFactorySpeedMultiplier(this.marsFactory.machineTier);
    const speedRatio = newMult / oldMult;

    // Laufende Mars-Warteschlange sofort proportional verkürzen
    if (this.marsFactory.queue && this.marsFactory.queue.length > 0) {
      (this.marsFactory.queue as MarsFactoryJob[]).forEach(item => {
        item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      });
    }

    soundFx.playPurchase();
    this.renderMarsFactoryModalBody();
    if (this.scene.hud) this.scene.hud.update();
    this.scene.events.emit('notify', `⚙️ Mars-Fabrik auf Stufe ${this.marsFactory.machineTier} aufgerüstet (${nextTierData.name})! Herstellungszeit um ${nextTierData.speedBonus}% verkürzt.`);
    this.checkMarsVictoryCertificate();
  }

  renderMarsFactoryLegacyModalBody() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;

    const p = this.player;
    this.activeMarsFactoryTab = this.activeMarsFactoryTab || 'refine';

    // 1. Frachtraum-Erze zählen
    const cargoCounts = countCargoItems(p.cargo);

    // 2. Mars-Depot Erze
    const oreDataMap = ORE_DATA as Record<string, any>;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const marsFactoryMap = MARS_FACTORY_PRODUCTS as Record<string, any>;
    const depotCounts = this.marsDepotOres || {};
    const getAvailableOre = (key: string) => (cargoCounts[key] || 0) + (depotCounts[key] || 0);

    const consumeOre = (oreKey: string, count: number) => {
      let needed = count;
      if (Array.isArray(p.cargo)) {
        const nextCargo: string[] = [];
        for (const item of p.cargo) {
          if (item === oreKey && needed > 0) {
            needed--;
          } else {
            nextCargo.push(item);
          }
        }
        p.cargo = nextCargo;
      }
      if (needed > 0 && this.marsDepotOres && this.marsDepotOres[oreKey]) {
        const take = Math.min(needed, this.marsDepotOres[oreKey]);
        this.marsDepotOres[oreKey] -= take;
        needed -= take;
      }
    };

    const getAvailableBar = (barKey: string) => (p.factoryProducts && p.factoryProducts[barKey]) || 0;

    const consumeBar = (barKey: string, count: number) => {
      if (!p.factoryProducts) p.factoryProducts = {};
      p.factoryProducts[barKey] = Math.max(0, (p.factoryProducts[barKey] || 0) - count);
    };

    const getAvailableComp = (compKey: string) => (p.components && p.components[compKey]) || 0;

    // Maschinen-Ausbaustufe & Multiplikator
    const currentTier = typeof this.marsFactory?.machineTier === 'number' ? this.marsFactory.machineTier : 1;
    const currentTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTierData = MARS_FACTORY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
    const canAffordUpgrade = nextTierData ? (this.player.cash >= nextTierData.costCash) : false;
    const mult = getMarsFactorySpeedMultiplier(currentTier);

    const machineHeaderHtml = `
      <div style="background: rgba(15, 23, 42, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 8px 12px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <strong style="color: #f8fafc; font-size: 12px; letter-spacing: 0.5px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('flame', '', 14)} ${currentTierData.name}
          </strong>
          <span style="font-size: 10px; color: #ef4444; font-weight: 700; background: rgba(239, 68, 68, 0.15); padding: 1px 6px; border-radius: 4px;">Lvl ${currentTier}</span>
          ${currentTierData.speedBonus > 0 ? `
            <span style="font-size: 10px; color: #34d399; font-weight: 700; background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); padding: 1px 6px; border-radius: 4px; display: inline-flex; align-items: center; gap: 3px;">
              ${icon('zap', '', 10)} -${currentTierData.speedBonus}% Zeit
            </span>
          ` : ''}
        </div>
        ${nextTierData ? `
          <button id="btn-upgrade-mars-machine" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="height: 26px; font-size: 10.5px; font-weight: 700; padding: 0 10px; gap: 4px; border-radius: 5px;" title="${nextTierData.desc}">
            ${icon('chevrons-up', '', 11)} Upgrade Lvl ${nextTierData.tier} (-${nextTierData.speedBonus}%) &bull; €${nextTierData.costCash.toLocaleString('de-DE')}
          </button>
        ` : `
          <span style="font-size: 10px; font-weight: 700; color: #34d399; background: rgba(16, 185, 129, 0.12); padding: 2px 6px; border-radius: 4px;">Max Lvl (-${currentTierData.speedBonus}%)</span>
        `}
      </div>
    `;

    // Tab Navigation
    const tabNavHtml = `
      <div class="register-tab-bar">
        <button class="register-tab btn-mars-fac-tab ${this.activeMarsFactoryTab === 'refine' ? 'active' : ''}" data-tab="refine">
          ${icon('flame', '', 14)} <span>Erz-Veredelung</span>
        </button>
        <button class="register-tab btn-mars-fac-tab ${this.activeMarsFactoryTab === 'synthesize' ? 'active' : ''}" data-tab="synthesize">
          ${icon('anvil', '', 14)} <span>Bauteil-Synthese</span>
        </button>
      </div>
    `;

    let bodyHtml = '';

    if (this.activeMarsFactoryTab === 'refine') {
      // TAB 1: ERZ-VEREDELUNG
      const refineQueue = ((this.marsFactory?.queue || []) as MarsFactoryJob[]).filter(j => j.type === 'refine');
      const activeJob = refineQueue[0];
      const queuedCount = Math.max(0, refineQueue.length - 1);

      let activeBannerHtml = '';
      if (activeJob) {
        const pct = Math.min(100, Math.max(0, Math.round(((activeJob.durationMs - activeJob.remainingMs) / activeJob.durationMs) * 100)));
        const clock = this.formatRefineryClock(activeJob.remainingMs);
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(239, 68, 68, 0.45); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(239, 68, 68, 0.4); display: flex; align-items: center; justify-content: center; color: #ef4444;">
                  ${icon('flame', '', 16)}
                </div>
                <div>
                  <div style="font-size: 10.5px; font-weight: 800; color: #fca5a5; letter-spacing: 0.5px; text-transform: uppercase;">Lichtbogenofen in Betrieb:</div>
                  <strong style="font-size: 13px; color: #ffffff;">${activeJob.name}</strong>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${queuedCount > 0 ? `<span style="font-size: 10.5px; font-weight: 700; color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 7px; border-radius: 10px;">+${queuedCount} in Warteschlange</span>` : ''}
                <span id="mars-refine-timer-text" style="font-family: monospace; font-size: 13px; font-weight: 800; color: #fca5a5;">${clock}</span>
              </div>
            </div>
            <div style="width: 100%; height: 8px; background: rgba(0,0,0,0.4); border-radius: 4px; overflow: hidden; border: 1px solid rgba(255,255,255,0.06);">
              <div id="mars-refine-progress-fill" style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #ef4444, #f97316); border-radius: 4px; transition: width 0.15s ease-out;"></div>
            </div>
          </div>
        `;
      } else {
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.5); border: 1px dashed rgba(239, 68, 68, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 8px; color: #94a3b8; font-size: 12px;">
              ${icon('flame', '', 15)}
              <span>Lichtbogenofen betriebsbereit – Wähle ein Mars-Erz zum Veredeln</span>
            </div>
            <span style="font-family: monospace; font-size: 11px; color: #64748b; background: rgba(255,255,255,0.05); padding: 2px 8px; border-radius: 6px;">Bereit</span>
          </div>
        `;
      }

      const rawStrip = `
        <div style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(248, 113, 113, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="font-size: 11px; font-weight: 800; color: #f87171; letter-spacing: 0.5px; text-transform: uppercase;">
            Rohmineralien (Fracht + Depot):
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px; font-size: 11.5px; font-family: monospace;">
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Basalt:</strong> ${getAvailableOre('basalt')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Andesit:</strong> ${getAvailableOre('andesit')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Olivin:</strong> ${getAvailableOre('olivin')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Karbonat:</strong> ${getAvailableOre('karbonat')}</span>
          </div>
        </div>
      `;

      const refinedCards = Object.values(MARS_REFINED_ORES).map(item => {
        const owned = getAvailableBar(item.id);
        let canCraft1 = true;
        let maxCraft = 9999;

        const reqHtml = Object.entries(item.recipe as Record<string, number>).map(([oreKey, count]) => {
          const avail = getAvailableOre(oreKey);
          if (avail < count) canCraft1 = false;
          maxCraft = Math.min(maxCraft, Math.floor(avail / count));
          const oreName = oreDataMap[oreKey]?.name || oreKey;
          const ok = avail >= count;
          return `
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${count}x ${oreName} (${avail}/${count})
            </span>
          `;
        }).join('');

        const craftMaxAmount = Math.min(maxCraft, 10);
        const durSec = ((item.durationSec || 10.0) * mult).toFixed(1);

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); display: flex; align-items: center; justify-content: center; color: #ef4444;">
                    ${icon(item.iconName || 'box', '', 16)}
                  </div>
                  <div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <strong style="color: #f8fafc; font-size: 13px;">${item.name}</strong>
                      <span style="font-size: 10px; color: #94a3b8; background: rgba(0,0,0,0.3); padding: 1px 5px; border-radius: 4px;">⏱ ${durSec}s${currentTierData.speedBonus > 0 ? ` <span style="color: #34d399;">(-${currentTierData.speedBonus}%)</span>` : ''}</span>
                    </div>
                    <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3; margin-top: 2px;">${item.desc}</div>
                  </div>
                </div>
                <div style="font-size: 11px; font-weight: 700; color: #38bdf8; background: rgba(56, 189, 248, 0.12); padding: 2px 8px; border-radius: 12px; border: 1px solid rgba(56, 189, 248, 0.25); white-space: nowrap;">
                  Im Lager: ${owned}x
                </div>
              </div>

              <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px;">
                ${reqHtml}
              </div>
            </div>

            <div style="display: flex; gap: 6px; margin-top: 4px;">
              <button class="btn-buy btn-sm btn-refine-mars-1" data-key="${item.id}" ${canCraft1 ? '' : 'disabled'} style="flex: 1; height: 32px; font-size: 11px; font-weight: 800;">
                ${icon('flame', '', 12)}
                <span>1x Veredeln (${durSec}s)</span>
              </button>
              ${maxCraft > 1 ? `
                <button class="btn-buy btn-sm btn-refine-mars-max" data-key="${item.id}" data-max="${craftMaxAmount}" style="height: 32px; font-size: 11px; font-weight: 800; padding: 0 10px; background: rgba(51, 65, 85, 0.8);">
                  <span>+${craftMaxAmount}x</span>
                </button>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div style="background: rgba(185, 28, 28, 0.18); border: 1px solid rgba(239, 68, 68, 0.3); border-radius: 10px; padding: 12px;">
            <div style="font-size: 13px; font-weight: 700; color: #fca5a5; margin-bottom: 2px;">
              SCHRITT 1: ROHSTOFF-RAFFINATION (ERZE → BARREN)
            </div>
            <p style="font-size: 11.5px; color: #e2e8f0; line-height: 1.4; margin: 0;">
              Schmelze geförderte Mars-Rohmineralien im Hochleistungs-Lichtbogenofen zu reinen Barren und Substraten. Diese werden in <strong>Schritt 2 (Bauteil-Synthese)</strong> für Hangar-Montageteile benötigt.
            </p>
          </div>

          ${activeBannerHtml}
          ${rawStrip}

          <div class="mars-menu-grid">
            ${refinedCards}
          </div>
        </div>
      `;
    } else {
      // TAB 2: BAUTEIL-SYNTHESE
      const synthQueue = ((this.marsFactory?.queue || []) as MarsFactoryJob[]).filter(j => j.type === 'synthesize');
      const activeJob = synthQueue[0];
      const queuedCount = Math.max(0, synthQueue.length - 1);

      let activeBannerHtml = '';
      if (activeJob) {
        const pct = Math.min(100, Math.max(0, Math.round(((activeJob.durationMs - activeJob.remainingMs) / activeJob.durationMs) * 100)));
        const clock = this.formatRefineryClock(activeJob.remainingMs);
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(56, 189, 248, 0.45); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(56, 189, 248, 0.4); display: flex; align-items: center; justify-content: center; color: #38bdf8;">
                  ${icon('zap', '', 16)}
                </div>
                <div>
                  <div style="font-size: 10.5px; font-weight: 800; color: #7dd3fc; letter-spacing: 0.5px; text-transform: uppercase;">Synthesizer in Betrieb:</div>
                  <strong style="font-size: 13px; color: #ffffff;">${activeJob.name}</strong>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 8px;">
                ${queuedCount > 0 ? `<span style="font-size: 10.5px; font-weight: 700; color: #f59e0b; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.3); padding: 2px 7px; border-radius: 10px;">+${queuedCount} in Warteschlange</span>` : ''}
                <span id="mars-synth-timer-text" style="font-family: monospace; font-size: 13px; font-weight: 800; color: #7dd3fc;">${clock}</span>
              </div>
            </div>
            <div style="width: 100%; height: 8px; background: rgba(0,0,0,0.4); border-radius: 4px; overflow: hidden; border: 1px solid rgba(255,255,255,0.06);">
              <div id="mars-synth-progress-fill" style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #38bdf8, #818cf8); border-radius: 4px; transition: width 0.15s ease-out;"></div>
            </div>
          </div>
        `;
      } else {
        activeBannerHtml = `
          <div style="background: rgba(15, 23, 42, 0.5); border: 1px dashed rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 8px; color: #94a3b8; font-size: 12px;">
              ${icon('layers', '', 15)}
              <span>Synthesizer betriebsbereit – Wähle ein Bauteil zur Fertigung</span>
            </div>
            <span style="font-family: monospace; font-size: 11px; color: #64748b; background: rgba(255,255,255,0.05); padding: 2px 8px; border-radius: 6px;">Bereit</span>
          </div>
        `;
      }

      const barStrip = `
        <div style="background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 10px; padding: 10px 14px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;">
          <div style="font-size: 11px; font-weight: 800; color: #38bdf8; letter-spacing: 0.5px; text-transform: uppercase;">
            Veredelte Barren & Substrate (Lager):
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px; font-size: 11.5px; font-family: monospace;">
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Basalt:</strong> ${getAvailableBar('bar_mars_basalt')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Andesit:</strong> ${getAvailableBar('bar_mars_andesit')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Olivin:</strong> ${getAvailableBar('bar_mars_olivin')}</span>
            <span style="color: #cbd5e1;"><strong style="color: #e2e8f0;">Karbonat:</strong> ${getAvailableBar('bar_mars_karbonat')}</span>
          </div>
        </div>
      `;

      const compCards = Object.values(MARS_FACTORY_PRODUCTS).map(prod => {
        const owned = getAvailableComp(prod.compKey);
        let canCraft1 = true;

        const reqHtml = Object.entries(prod.recipe as Record<string, number>).map(([barKey, count]) => {
          const avail = getAvailableBar(barKey);
          if (avail < count) canCraft1 = false;
          const barName = marsRefinedMap[barKey]?.name || barKey;
          const ok = avail >= count;
          return `
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${count}x ${barName} (${avail}/${count})
            </span>
          `;
        }).join('');

        const durSec = ((prod.durationSec || 14.0) * mult).toFixed(1);

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 28px; height: 28px; border-radius: 6px; background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.3); display: flex; align-items: center; justify-content: center; color: #38bdf8;">
                    ${icon(prod.iconName || 'layers', '', 16)}
                  </div>
                  <div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <strong style="color: #f8fafc; font-size: 13px;">${prod.name}</strong>
                      <span style="font-size: 10px; color: #94a3b8; background: rgba(0,0,0,0.3); padding: 1px 5px; border-radius: 4px;">⏱ ${durSec}s${currentTierData.speedBonus > 0 ? ` <span style="color: #34d399;">(-${currentTierData.speedBonus}%)</span>` : ''}</span>
                    </div>
                    <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3; margin-top: 2px;">${prod.desc}</div>
                  </div>
                </div>
                <div style="font-size: 11px; font-weight: 700; color: #a855f7; background: rgba(168, 85, 247, 0.12); padding: 2px 8px; border-radius: 12px; border: 1px solid rgba(168, 85, 247, 0.25); white-space: nowrap;">
                  Im Besitz: ${owned}x
                </div>
              </div>

              <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 6px;">
                ${reqHtml}
              </div>
            </div>

            <div style="display: flex; gap: 6px; margin-top: 4px;">
              <button class="btn-buy btn-sm btn-craft-mars" data-key="${prod.id}" ${canCraft1 ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800;">
                ${icon('zap', '', 12)}
                <span>1x Synthetisieren (${durSec}s)</span>
              </button>
            </div>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div style="background: rgba(14, 165, 233, 0.18); border: 1px solid rgba(56, 189, 248, 0.3); border-radius: 10px; padding: 12px;">
            <div style="font-size: 13px; font-weight: 700; color: #7dd3fc; margin-bottom: 2px;">
              SCHRITT 2: BAUTEIL-SYNTHESE (BARREN → MONTAGETEILE)
            </div>
            <p style="font-size: 11.5px; color: #e2e8f0; line-height: 1.4; margin: 0;">
              Kombiniere veredelte Barren zu hochentwickelten Baugruppen. Diese Komponenten werden im <strong>Exo-Hangar</strong> zur Montage der Stufen 11–15 benötigt, sobald der Bauplan im <strong>Ares-Labor</strong> erforscht ist.
            </p>
          </div>

          ${activeBannerHtml}
          ${barStrip}

          <div class="mars-menu-grid">
            ${compCards}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        ${machineHeaderHtml}
        ${tabNavHtml}
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          ${bodyHtml}
        </div>
      </div>
    `;

    // Maschinen Upgrade Handler Mars
    const btnUpgradeMars = container.querySelector<HTMLElement>('#btn-upgrade-mars-machine');
    if (btnUpgradeMars) {
      btnUpgradeMars.onclick = () => {
        this.upgradeMarsFactoryMachine();
      };
    }

    // Tab Wechsel Handler
    const tabButtons = container.querySelectorAll<HTMLElement>('.btn-mars-fac-tab');
    tabButtons.forEach(btn => {
      btn.onclick = () => {
        this.activeMarsFactoryTab = btn.getAttribute('data-tab') || 'refine';
        this.renderMarsFactoryModalBody();
      };
    });

    // Veredeln 1x Handler
    const refine1Btns = container.querySelectorAll<HTMLElement>('.btn-refine-mars-1');
    refine1Btns.forEach(btn => {
      btn.onclick = () => {
        const itemKey = btn.getAttribute('data-key');
        const item = itemKey ? marsRefinedMap[itemKey] : null;
        if (!item) return;

        for (const [oreKey, reqCount] of Object.entries(item.recipe as Record<string, number>)) {
          if (getAvailableOre(oreKey) < reqCount) return;
        }

        for (const [oreKey, reqCount] of Object.entries(item.recipe as Record<string, number>)) {
          consumeOre(oreKey, reqCount);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((item.durationSec || 10.0) * curMult * 1000));
        this.marsFactory.queue.push({
          id: `mf_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          type: 'refine',
          productKey: item.id,
          name: item.name,
          durationMs: durMs,
          remainingMs: durMs
        });

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ 1x ${item.name} in Auftrag gegeben (${(durMs / 1000).toFixed(1)}s)!`);
        this.renderMarsFactoryModalBody();
      };
    });

    // Veredeln Max Handler
    const refineMaxBtns = container.querySelectorAll<HTMLElement>('.btn-refine-mars-max');
    refineMaxBtns.forEach(btn => {
      btn.onclick = () => {
        const itemKey = btn.getAttribute('data-key');
        const count = parseInt(btn.getAttribute('data-max') || '1', 10) || 1;
        const item = itemKey ? marsRefinedMap[itemKey] : null;
        if (!item || count <= 0) return;

        for (const [oreKey, reqCount] of Object.entries(item.recipe as Record<string, number>)) {
          if (getAvailableOre(oreKey) < reqCount * count) return;
        }

        for (const [oreKey, reqCount] of Object.entries(item.recipe as Record<string, number>)) {
          consumeOre(oreKey, reqCount * count);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((item.durationSec || 10.0) * curMult * 1000));
        for (let i = 0; i < count; i++) {
          this.marsFactory.queue.push({
            id: `mf_${Date.now()}_${i}_${Math.random().toString(36).substr(2, 6)}`,
            type: 'refine',
            productKey: item.id,
            name: item.name,
            durationMs: durMs,
            remainingMs: durMs
          });
        }

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ ${count}x ${item.name} in Warteschlange eingereiht!`);
        this.renderMarsFactoryModalBody();
      };
    });

    // Synthetisieren Handler
    const craftBtns = container.querySelectorAll<HTMLElement>('.btn-craft-mars');
    craftBtns.forEach(btn => {
      btn.onclick = () => {
        const prodId = btn.getAttribute('data-key');
        const prod = prodId ? marsFactoryMap[prodId] : null;
        if (!prod) return;

        for (const [barKey, reqCount] of Object.entries(prod.recipe as Record<string, number>)) {
          if (getAvailableBar(barKey) < reqCount) return;
        }

        for (const [barKey, reqCount] of Object.entries(prod.recipe as Record<string, number>)) {
          consumeBar(barKey, reqCount);
        }

        const curMult = getMarsFactorySpeedMultiplier(this.marsFactory?.machineTier || 1);
        const durMs = Math.max(300, Math.round((prod.durationSec || 14.0) * curMult * 1000));
        this.marsFactory.queue.push({
          id: `mf_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          type: 'synthesize',
          productKey: prod.compKey,
          name: prod.name,
          durationMs: durMs,
          remainingMs: durMs
        });

        soundFx.playSmelt();
        this.scene.events.emit('notify', `⏳ 1x ${prod.name} in Montage (${(durMs / 1000).toFixed(1)}s)!`);
        this.renderMarsFactoryModalBody();
      };
    });
  }

  // =========================================================
  // ARES-FORSCHUNGSLABOR: 1. EXO-BAUPLÄNE (GELD) & 2. ASTROPHYSIK
  // =========================================================
  openMarsLabModal() {
    const p = this.player;
    this.activeMarsLabTab = this.activeMarsLabTab || 'blueprints';

    if (!p.marsResearch) {
      p.marsResearch = { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
    }

    const tabNavHtml = `
      <div class="register-tab-bar">
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'blueprints' ? 'active' : ''}" data-tab="blueprints">
          ${icon('cpu', '', 14)} <span>Exo-Baupläne</span>
        </button>
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'tech' ? 'active' : ''}" data-tab="tech">
          ${icon('atom', '', 14)} <span>Astrophysik & Tech-Module</span>
        </button>
      </div>
    `;

    let bodyHtml = '';

    if (this.activeMarsLabTab === 'blueprints') {
      // TAB 1: EXO-BAUPLÄNE (MIT GELD ERFORSCHEN)
      const tracks = [
        { id: 'drill', title: 'BOHRKOPF', iconName: 'crosshair', resKey: 'researchedDrillTier', curTier: p.drillTier || 1, tiers: DRILL_TIERS },
        { id: 'engine', title: 'FAHRWERK', iconName: 'zap', resKey: 'researchedEngineTier', curTier: p.engineTier || 1, tiers: ENGINE_TIERS },
        { id: 'tank', title: 'TREIBSTOFF-TANK', iconName: 'fuel', resKey: 'researchedTankTier', curTier: p.tankTier || 1, tiers: TANK_TIERS },
        { id: 'hull', title: 'PANZERUNG', iconName: 'shield', resKey: 'researchedHullTier', curTier: p.hullTier || 1, tiers: HULL_TIERS },
        { id: 'cargo', title: 'FRACHTRAUM', iconName: 'package', resKey: 'researchedCargoTier', curTier: p.cargoTier || 1, tiers: CARGO_TIERS },
        { id: 'sensor', title: 'SENSOR-ARRAY', iconName: 'radar', resKey: 'researchedSensorTier', curTier: p.sensorTier || 1, tiers: SENSOR_TIERS }
      ];

      const cardsHtml = tracks.map(track => {
        const curRes = Math.max(10, p[track.resKey] || track.curTier || 10);
        const isMax = curRes >= 15;
        const nextTierNum = curRes + 1;
        const nextData = track.tiers[nextTierNum - 1];
        const cost = (MARS_BLUEPRINT_RESEARCH_COSTS as Record<number, number>)[nextTierNum] || 500000;
        const canAffordCash = p.cash >= cost;

        // Segmente für Stufen 11-15
        let segmentsHtml = '<div style="display: flex; gap: 4px; margin: 6px 0;">';
        for (let s = 11; s <= 15; s++) {
          const isDone = curRes >= s;
          const isCurrent = curRes === s;
          segmentsHtml += `
            <div style="flex: 1; height: 16px; border-radius: 4px; font-size: 10px; font-weight: 800; display: flex; align-items: center; justify-content: center; background: ${isDone ? 'rgba(16, 185, 129, 0.25)' : (s === nextTierNum ? 'rgba(168, 85, 247, 0.25)' : 'rgba(15, 23, 42, 0.6)')}; border: 1px solid ${isDone ? '#10b981' : (s === nextTierNum ? '#a855f7' : 'rgba(255,255,255,0.1)')}; color: ${isDone ? '#34d399' : (s === nextTierNum ? '#c084fc' : '#64748b')};">
              T${s}
            </div>
          `;
        }
        segmentsHtml += '</div>';

        return `
          <div class="tech-category-card" style="gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 26px; height: 26px; border-radius: 6px; background: rgba(168, 85, 247, 0.15); border: 1px solid rgba(168, 85, 247, 0.3); display: flex; align-items: center; justify-content: center; color: #c084fc;">
                    ${icon(track.iconName, '', 15)}
                  </div>
                  <strong style="color: #f8fafc; font-size: 13px;">${track.title}</strong>
                </div>
                <span style="font-size: 11px; font-weight: 700; color: #c084fc; background: rgba(168, 85, 247, 0.12); padding: 2px 7px; border-radius: 10px;">
                  Bauplan: Stufe ${curRes}/15
                </span>
              </div>

              ${segmentsHtml}

              <div style="font-size: 11px; color: #cbd5e1; margin-top: 2px;">
                Montiert am Fahrzeug: <strong style="color: #38bdf8;">Stufe ${track.curTier}</strong>
              </div>

              ${isMax ? `
                <div style="font-size: 11.5px; font-weight: 700; color: #10b981; padding: 8px 0; display: flex; align-items: center; gap: 6px;">
                  ${icon('award', '', 15)} ✨ OMEGA-BAUPLAN VOLLSTÄNDIG ERFORSCHT
                </div>
              ` : `
                <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 3px;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTER BAUPLAN: <strong style="color: #c084fc;">${nextData.name}</strong> (${nextData.stat || ''})</div>
                  <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextData.desc}</div>
                  <div style="margin-top: 4px; display: flex; align-items: center; gap: 6px;">
                    <span style="color: ${canAffordCash ? '#fbbf24' : '#f87171'}; font-size: 11.5px; font-weight: 800;">
                      Forschungskosten: €${cost.toLocaleString('de-DE')}
                    </span>
                  </div>
                </div>
              `}
            </div>

            ${!isMax ? `
              <button class="btn-buy btn-sm btn-research-blueprint" data-track="${track.id}" data-tier="${nextTierNum}" ${canAffordCash ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800; margin-top: 4px; background: linear-gradient(135deg, #7c3aed, #6d28d9); border-color: #8b5cf6;">
                ${icon('cpu', '', 12)}
                <span>${canAffordCash ? `🔬 STUFE ${nextTierNum} BAUPLAN ERFORSCHEN` : `GELD FEHLT (€${cost.toLocaleString('de-DE')})`}</span>
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('cpu', '', 16)} Exo-Bauplan-Forschung</div>
              <div class="cat-status-pill"><strong>Stufen 11–15</strong></div>
            </div>
          </div>

          <div class="mars-menu-grid mars-blueprint-list">
            ${cardsHtml}
          </div>
        </div>
      `;
    } else {
      // TAB 2: ASTROPHYSIK & TECH-MODULE
      const researchTracks = [
        {
          id: 'vacuumThermo',
          title: 'VAKUUM-THERMODYNAMIK',
          iconName: 'flame',
          curTier: p.marsResearch.vacuumThermo || 0,
          maxTier: 3,
          tiers: [
            { name: 'Subatomare Wärmeregulierung', stat: '-15% Treibstoffverbrauch', desc: 'Optimiert Verbrennung und Plasmafluss im Mars-Vakuum.', cost: 280000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Kryo-Plasma-Isolation', stat: '-30% Treibstoffverbrauch', desc: 'Verhindert Wärmeverluste der Triebwerke im Marsklima.', cost: 850000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Zero-Kelvin-Entropiefeld', stat: '-45% Treibstoffverbrauch', desc: 'Nahezu verlustfreie thermodynamische Energiewandlung.', cost: 2100000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
          ],
          apply: (t: number) => { p.marsResearch.vacuumThermo = t; }
        },
        {
          id: 'seismicSonar',
          title: 'SEISMISCHER MARS-SONAR',
          iconName: 'radar',
          curTier: p.marsResearch.seismicSonar || 0,
          maxTier: 3,
          tiers: [
            { name: 'Niederfrequenz-Krustenscanner', stat: '+1.0 Kacheln Reichweite', desc: 'Dringt durch dichte Mars-Basalt-Schichten.', cost: 320000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Resonanz-Adern-Detektor', stat: '+2.0 Kacheln Reichweite', desc: 'Erfasst verborgene Olivin- und Karbonat-Taschen frühzeitig.', cost: 950000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Subterrane Neutrino-Tomographie', stat: '+3.0 Kacheln Reichweite', desc: 'Röntgt das gesamte Umfeld bis tief in den Mars-Kern.', cost: 2300000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
          ],
          apply: (t: number) => { p.marsResearch.seismicSonar = t; }
        },
        {
          id: 'cryoThermal',
          title: 'KRYO-THERMAL-SCHUTZ',
          iconName: 'shield',
          curTier: p.marsResearch.cryoThermal || 0,
          maxTier: 3,
          tiers: [
            { name: 'Schlagdämpfende Basalt-Puffer', stat: '-20% Rumpfschaden', desc: 'Verringert Kollisions- und Fallschäden auf Mars.', cost: 300000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Silikat-Thermoschock-Schild', stat: '-40% Rumpfschaden', desc: 'Absorbiert Erschütterungen im Tiefengestein.', cost: 900000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Quanten-Strukturfeld', stat: '-60% Rumpfschaden', desc: 'Schützt den Rumpf selbst vor extremsten Einstürzen.', cost: 2200000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
          ],
          apply: (t: number) => { p.marsResearch.cryoThermal = t; }
        },
        {
          id: 'shuttleCargo',
          title: 'SUBATOMARE FRACHTKOMPRESSION',
          iconName: 'package',
          curTier: p.marsResearch.shuttleCargo || 0,
          maxTier: 3,
          tiers: [
            { name: 'Molekular-Kompression Alpha', stat: '+10% Max-Laderaum', desc: 'Erweitert den Fahrzeug-Frachtraum dauerhaft um 10%.', cost: 350000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
            { name: 'Molekular-Kompression Beta', stat: '+20% Max-Laderaum', desc: 'Kompaktlagerung (+20%) für große Bergbau-Expeditionen.', cost: 1100000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
            { name: 'Subraum-Faltkammer', stat: '+35% Max-Laderaum', desc: 'Faltet den Laderaum in höhere Dimensionen (+35%).', cost: 2800000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
          ],
          apply: (t: number) => {
            p.marsResearch.shuttleCargo = t;
            p.upgradeCargo(p.cargoTier || 1);
          }
        }
      ];

      const cardsHtml = researchTracks.map(track => {
        const isMax = track.curTier >= track.maxTier;
        const nextTier = track.tiers[track.curTier];
        const curTierData = track.curTier > 0 ? track.tiers[track.curTier - 1] : null;

        let canAffordCash = false;
        let canAffordComp = false;
        let compHtml = '';

        if (nextTier) {
          canAffordCash = p.cash >= nextTier.cost;
          const compCount = (p.components && p.components[nextTier.comp.key]) || 0;
          canAffordComp = compCount >= nextTier.comp.count;
          compHtml = `
            <span style="color: ${canAffordComp ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${canAffordComp ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${nextTier.comp.count}x ${nextTier.comp.name} (${compCount}/${nextTier.comp.count})
            </span>
          `;
        }

        const canBuy = nextTier && canAffordCash && canAffordComp;

        return `
          <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <div style="display: flex; align-items: center; gap: 7px;">
                  <div style="width: 26px; height: 26px; border-radius: 6px; background: rgba(96, 165, 250, 0.15); border: 1px solid rgba(96, 165, 250, 0.3); display: flex; align-items: center; justify-content: center; color: #60a5fa;">
                    ${icon(track.iconName, '', 15)}
                  </div>
                  <strong style="color: #f8fafc; font-size: 13px;">${track.title}</strong>
                </div>
                <span style="font-size: 11.5px; font-weight: 700; color: #60a5fa; background: rgba(96,165,250,0.12); padding: 2px 7px; border-radius: 10px;">
                  Stufe ${track.curTier}/${track.maxTier}
                </span>
              </div>

              <div style="font-size: 11.5px; color: #cbd5e1; margin-top: 4px;">
                Aktuell: <strong style="color: ${track.curTier > 0 ? '#10b981' : '#94a3b8'};">${curTierData ? curTierData.stat : 'Kein Effekt'}</strong>
              </div>

              ${isMax ? `
                <div style="font-size: 12px; font-weight: 700; color: #10b981; padding: 10px 0; display: flex; align-items: center; gap: 6px;">
                  ${icon('award', '', 16)} VOLLSTÄNDIG ERFORSCHT
                </div>
              ` : `
                <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 4px;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTE FORSCHUNG: <strong style="color: #93c5fd;">${nextTier.name}</strong> (${nextTier.stat})</div>
                  <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextTier.desc}</div>
                  <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 4px;">
                    <span style="color: ${canAffordCash ? '#fbbf24' : '#f87171'}; font-size: 11px; font-weight: 700;">
                      €${nextTier.cost.toLocaleString('de-DE')}
                    </span>
                    ${compHtml}
                  </div>
                </div>
              `}
            </div>

            ${!isMax ? `
              <button class="btn-buy btn-sm btn-research-tech" data-track="${track.id}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11px; font-weight: 800; margin-top: 4px;">
                ${icon('atom', '', 12)}
                <span>${canBuy ? `STUFE ${track.curTier + 1} ERFORSCHEN` : 'RESSOURCEN FEHLEN'}</span>
              </button>
            ` : ''}
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('atom', '', 16)} Astrophysikalische Technologien</div>
              <div class="cat-status-pill">Mars-Spezialforschung</div>
            </div>
          </div>

          <div class="mars-menu-grid">
            ${cardsHtml}
          </div>
        </div>
      `;
    }

    const content = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        ${tabNavHtml}
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          ${bodyHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('microscope', '', 18)}
        <span>ARES-FORSCHUNGSLABOR</span>
      </div>
    `, content, 680);

    // Tab Wechsel Handler
    const labTabs = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-mars-lab-tab') || [];
    labTabs.forEach(btn => {
      btn.onclick = () => {
        this.activeMarsLabTab = btn.getAttribute('data-tab') || 'blueprints';
        this.openMarsLabModal();
      };
    });

    // Bauplan-Forschung Handler (mit Geld)
    const bpBtns = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-research-blueprint') || [];
    bpBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        const targetTier = parseInt(btn.getAttribute('data-tier') || '0', 10);
        const cost = (MARS_BLUEPRINT_RESEARCH_COSTS as Record<number, number>)[targetTier] || 500000;
        if (p.cash < cost) return;

        const tracks = [
          { id: 'drill', resKey: 'researchedDrillTier', tiers: DRILL_TIERS },
          { id: 'engine', resKey: 'researchedEngineTier', tiers: ENGINE_TIERS },
          { id: 'tank', resKey: 'researchedTankTier', tiers: TANK_TIERS },
          { id: 'hull', resKey: 'researchedHullTier', tiers: HULL_TIERS },
          { id: 'cargo', resKey: 'researchedCargoTier', tiers: CARGO_TIERS },
          { id: 'sensor', resKey: 'researchedSensorTier', tiers: SENSOR_TIERS }
        ];
        const track = tracks.find(t => t.id === trackId);
        if (!track) return;

        p.cash -= cost;
        p[track.resKey] = targetTier;

        const tierData = track.tiers[targetTier - 1];
        const tierName = tierData ? tierData.name : `Stufe ${targetTier}`;

        soundFx.playPurchase();
        this.scene.events.emit('notify', `🔬 Bauplan für ${tierName} erforscht! Kann jetzt im Exo-Hangar montiert werden.`);
        this.openMarsLabModal();
      };
    });

    // Tech-Module Forschung Handler
    const techBtns = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-research-tech') || [];
    techBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        const tracks = [
          {
            id: 'vacuumThermo',
            title: 'Vakuum-Thermodynamik',
            tiers: [
              { cost: 280000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 850000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2100000, comp: { key: 'mars_olivin_lens', count: 2 } }
            ],
            apply: (t: number) => { p.marsResearch.vacuumThermo = t; }
          },
          {
            id: 'seismicSonar',
            title: 'Seismischer Mars-Sonar',
            tiers: [
              { cost: 320000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 950000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2300000, comp: { key: 'mars_olivin_lens', count: 2 } }
            ],
            apply: (t: number) => { p.marsResearch.seismicSonar = t; }
          },
          {
            id: 'cryoThermal',
            title: 'Kryo-Thermal-Schutz',
            tiers: [
              { cost: 300000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 900000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2200000, comp: { key: 'mars_carbon_core', count: 2 } }
            ],
            apply: (t: number) => { p.marsResearch.cryoThermal = t; }
          },
          {
            id: 'shuttleCargo',
            title: 'Subatomare Frachtkompression',
            tiers: [
              { cost: 350000, comp: { key: 'mars_basalt_fiber', count: 2 } },
              { cost: 1100000, comp: { key: 'mars_andesit_plate', count: 2 } },
              { cost: 2800000, comp: { key: 'mars_carbon_core', count: 2 } }
            ],
            apply: (t: number) => {
              p.marsResearch.shuttleCargo = t;
              p.upgradeCargo(p.cargoTier || 1);
            }
          }
        ];
        const track = tracks.find(t => t.id === trackId);
        if (!track || !trackId) return;
        const curTier = p.marsResearch[trackId] || 0;
        const nextTier = track.tiers[curTier];
        if (!nextTier || p.cash < nextTier.cost) return;

        const compCount = (p.components && p.components[nextTier.comp.key]) || 0;
        if (compCount < nextTier.comp.count) return;

        p.cash -= nextTier.cost;
        p.components[nextTier.comp.key] -= nextTier.comp.count;
        track.apply(curTier + 1);

        soundFx.playPurchase();
        this.scene.events.emit('notify', `🔬 ${track.title} Stufe ${curTier + 1} erfolgreich erforscht!`);
        this.openMarsLabModal();
      };
    });
  }

  // =========================================================
  // EXO-HANGAR: GEMEINSAME WERKSTATT- UND AUSRÜSTUNGSFUNKTION
  // =========================================================
  openMarsHangarModal(tab: string | null = null) {
    if (tab && ['workshop', 'gear', 'insurance'].includes(tab)) this.activeMarsHangarTab = tab;
    this.activeMarsHangarTab = this.activeMarsHangarTab || 'workshop';
    const active = this.activeMarsHangarTab;
    const tiers = [
      { tier: 1, name: 'Exo-Servicebasis I', fuelSpeed: 6, repairSpeed: 12, cost: 0 },
      { tier: 2, name: 'Druckluft-Servicebasis II', fuelSpeed: 14, repairSpeed: 28, cost: 18000 },
      { tier: 3, name: 'Ares-Quantenwerkstatt III', fuelSpeed: 28, repairSpeed: 56, cost: 75000 }
    ];
    const current = tiers.find(t => t.tier === (this.marsHangarTier || 1)) || tiers[0];
    const next = tiers.find(t => t.tier === (this.marsHangarTier || 1) + 1);
    const nav = `<div class="register-tab-bar"><button class="register-tab mars-hangar-tab ${active === 'workshop' ? 'active' : ''}" data-tab="workshop">${icon('wrench', '', 14)} Werkstatt</button><button class="register-tab mars-hangar-tab ${active === 'gear' ? 'active' : ''}" data-tab="gear">${icon('backpack', '', 14)} Ausrüstung</button><button class="register-tab mars-hangar-tab ${active === 'insurance' ? 'active' : ''}" data-tab="insurance">${icon('shield-check', '', 14)} Versicherung</button></div>`;
    let body = '';
    if (active === 'workshop') {
      const canUpgrade = !!next && this.player.cash >= next.cost;
      const certBtnHtml = this.player?.marsVictoryAwarded
        ? `<button type="button" class="btn-buy" id="btn-show-mars-cert" style="height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; background: linear-gradient(180deg, #D97706, #92400E); color: #FFFBEB;">${icon('award', '', 13)} Ehrenurkunde ansehen</button>`
        : '';
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('wrench', '', 16)} Exo-Hangar</div><div class="cat-status-pill">Stufe ${current.tier}/3</div></div><div class="segmented-progress-bar">${tiers.map(t => `<div class="seg-step ${t.tier <= current.tier ? 'completed' : 'active'}">Stufe ${t.tier}</div>`).join('')}</div><div class="cat-action-row"><div class="cat-next-desc"><strong>Tank ${current.fuelSpeed} L/s · Reparatur ${current.repairSpeed} HP/s</strong><span>${next ? `Nächste Stufe: ${next.name}` : 'Maximale Werkstattstufe erreicht'}</span></div>${next ? `<button class="btn-buy" id="btn-upgrade-mars-hangar" ${canUpgrade ? '' : 'disabled'}>Stufe ${next.tier} · €${next.cost.toLocaleString('de-DE')}</button>` : certBtnHtml}</div></div>${this.renderVehiclePaintCard()}${this.renderDrillerUpgradeCards('mars-hangar')}`;
    } else if (active === 'insurance') {
      body = this.scene?.hud?.missionsModal?.renderInsuranceTab?.() || '';
    } else {
      const items = EXPEDITION_ITEMS.map(item => ({ item, researched: isExpeditionItemResearched(this.player, item), count: this.player.gadgets?.[item.key] || 0 }));
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('backpack', '', 16)} Ares-Ausrüstung</div><div class="cat-status-pill">TNT · Notfall · Stationen</div></div></div>${items.map(({ item, researched, count }) => { const marsName = item.key.startsWith('tube') ? `Mars-Fördermodul ${item.badge}` : item.key.startsWith('fuel') ? `Mars-Tankmodul ${item.badge}` : item.key === 'vein_repeater' ? 'ARES-Link Repeater' : item.key === 'dynamite' ? 'Ares-TNT-Sprengsatz' : item.key === 'fuel_canister' ? 'Mars-Notfalltreibstoff' : 'Mars-Hüllenreparatur'; const needsCargo = (item.key === 'fuel_canister' || item.key === 'repair_kit'); const cargoBlocked = needsCargo && this.player.isCargoFull; const itemPrice = getExpeditionItemPrice(this.player, item); return `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon(item.icon || 'package', '', 15)} ${marsName}</div><div class="cat-status-pill">Vorrat ${count}</div></div><div style="font-size:10.5px;color:#94a3b8">${item.desc}${needsCargo ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}</div><div class="cat-action-row"><span style="font-size:10.5px;color:${researched ? '#34d399' : '#f87171'}">${researched ? 'Erforscht' : 'Zuerst im Labor erforschen'}</span><button class="btn-buy btn-sm mars-hangar-buy" data-gadget="${item.key}" data-price="${itemPrice}" ${researched && this.player.cash >= itemPrice && !cargoBlocked ? '' : 'disabled'}>${cargoBlocked ? 'Inventar voll' : `+ Kaufen · €${itemPrice.toLocaleString('de-DE')}`}</button></div></div>`; }).join('')}`;
    }
    this.openModal(`<div style="display:flex;align-items:center;gap:8px">${icon('wrench', '', 18)}<span>EXO-HANGAR</span></div>`, `<div class="register-tab-container" style="display:flex;flex-direction:column">${nav}<div class="register-tab-panel">${body}</div></div>`, 760);
    if (active === 'insurance') {
      this.scene?.hud?.missionsModal?.attachInsuranceListeners?.(this.modalBodyEl, () => this.openMarsHangarModal('insurance'));
    }
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-hangar-tab').forEach(btn => btn.onclick = () => this.openMarsHangarModal(btn.dataset.tab || null));
    this.bindDrillerMountHandlers('mars-hangar', () => this.openMarsHangarModal('workshop'));
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openMarsHangarModal('workshop'));
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-hangar-buy').forEach(btn => btn.onclick = () => { if (btn.dataset.gadget && this.buyGadget(btn.dataset.gadget, Number(btn.dataset.price))) this.openMarsHangarModal('gear'); });
    document.getElementById('btn-upgrade-mars-hangar')?.addEventListener('click', () => { if (!next || this.player.cash < next.cost) return; this.player.cash -= next.cost; this.marsHangarTier = next.tier; soundFx.playUpgrade(); this.openMarsHangarModal('workshop'); this.checkMarsVictoryCertificate(); });
    document.getElementById('btn-show-mars-cert')?.addEventListener('click', () => { soundFx.playClick(); showMarsVictoryCertificate(this.scene); });
  }

  openMarsHangarLegacyModal() {
    const p = this.player;

    const categories = [
      {
        id: 'drill',
        title: 'BOHRKOPF',
        iconName: 'crosshair',
        curTier: p.drillTier || 1,
        resKey: 'researchedDrillTier',
        tiers: DRILL_TIERS,
        upgradeFn: (t: number) => p.upgradeDrill(t)
      },
      {
        id: 'engine',
        title: 'FAHRWERK',
        iconName: 'zap',
        curTier: p.engineTier || 1,
        resKey: 'researchedEngineTier',
        tiers: ENGINE_TIERS,
        upgradeFn: (t: number) => {
          p.engineTier = t;
          const data = ENGINE_TIERS[t - 1];
          if (data) {
            p.moveDuration = data.moveDuration;
            p.flightSpeed = data.flightSpeed;
          }
        }
      },
      {
        id: 'tank',
        title: 'TREIBSTOFF-TANK',
        iconName: 'fuel',
        curTier: p.tankTier || 1,
        resKey: 'researchedTankTier',
        tiers: TANK_TIERS,
        upgradeFn: (t: number) => {
          p.tankTier = t;
          const data = TANK_TIERS[t - 1];
          if (data) p.maxFuel = data.maxFuel;
        }
      },
      {
        id: 'hull',
        title: 'PANZERUNG',
        iconName: 'shield',
        curTier: p.hullTier || 1,
        resKey: 'researchedHullTier',
        tiers: HULL_TIERS,
        upgradeFn: (t: number) => {
          p.hullTier = t;
          const data = HULL_TIERS[t - 1];
          if (data) {
            p.maxHull = data.maxHull;
            p.hull = Math.min(p.hull, p.maxHull);
          }
        }
      },
      {
        id: 'cargo',
        title: 'FRACHTRAUM',
        iconName: 'package',
        curTier: p.cargoTier || 1,
        resKey: 'researchedCargoTier',
        tiers: CARGO_TIERS,
        upgradeFn: (t: number) => p.upgradeCargo(t)
      },
      {
        id: 'sensor',
        title: 'SENSOR-ARRAY',
        iconName: 'radar',
        curTier: p.sensorTier || 1,
        resKey: 'researchedSensorTier',
        tiers: SENSOR_TIERS,
        upgradeFn: (t: number) => {
          p.sensorTier = t;
          const data = SENSOR_TIERS[t - 1];
          if (data) p.sensorRadius = data.radius;
        }
      }
    ];

    const cardsHtml = categories.map(cat => {
      const curData = cat.tiers[cat.curTier - 1] || cat.tiers[0];
      const isEarthCapped = cat.curTier < 10;
      const nextTierNum = cat.curTier + 1;
      const nextData = cat.tiers[nextTierNum - 1];
      const isMax = cat.curTier >= 15 || !nextData;

      // 1. Bauplan-Prüfung (im Ares-Labor erforscht?)
      const resTier = Math.max(10, p[cat.resKey] || cat.curTier || 10);
      const isResearched = resTier >= nextTierNum;

      // 2. Gecraftete Bauteile Prüfung
      const reqCompsHtml: string[] = [];
      let canAffordComps = true;
      if (nextData && nextData.mountComps) {
        nextData.mountComps.forEach((rc: any) => {
          const compCount = (p.components && p.components[rc.key]) || 0;
          const ok = compCount >= rc.count;
          if (!ok) canAffordComps = false;
          reqCompsHtml.push(`
            <span style="color: ${ok ? '#4ade80' : '#f87171'}; font-size: 11px; background: rgba(0,0,0,0.35); padding: 3px 7px; border-radius: 5px; border: 1px solid ${ok ? 'rgba(74,222,128,0.2)' : 'rgba(248,113,113,0.2)'};">
              ${rc.count}x ${rc.name} (${compCount}/${rc.count})
            </span>
          `);
        });
      }

      // 3. Montagegebühr (Geld)
      const mountFee = nextData ? Math.round(nextData.cost * 0.2) : 0;
      const canAffordCash = p.cash >= mountFee;

      const canBuy = !isEarthCapped && !isMax && isResearched && canAffordComps && canAffordCash;

      return `
        <div style="background: rgba(30, 41, 59, 0.65); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px;">
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 6px;">
                ${icon(cat.iconName, '', 16)}
                <strong style="color: #f8fafc; font-size: 13px;">${cat.title}</strong>
              </div>
              <span style="font-size: 12px; font-weight: 700; color: #a855f7;">Stufe ${cat.curTier}</span>
            </div>

            <div style="font-size: 11.5px; color: #cbd5e1; margin-top: 4px;">
              Aktuell montiert: <strong style="color: #f8fafc;">${curData.name}</strong> (${curData.stat || ''})
            </div>

            ${isEarthCapped ? `
              <div style="background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 6px; padding: 8px; margin-top: 6px;">
                <div style="font-size: 11px; font-weight: 700; color: #fbbf24;">⚠️ ERD-STUFE 10 ERFORDERLICH</div>
                <div style="font-size: 10.5px; color: #cbd5e1; line-height: 1.3; margin-top: 2px;">
                  Rüste zuerst auf der Erde alle 10 Stufen auf, um das Chassis für kosmische Exo-Tiers freizuschalten.
                </div>
              </div>
            ` : isMax ? `
              <div style="font-size: 12px; font-weight: 700; color: #10b981; padding: 8px 0; display: flex; align-items: center; gap: 6px;">
                ${icon('award', '', 16)} ✨ OMEGA-MAXIMUM ERREICHT (TITAN)
              </div>
            ` : `
              <div style="background: rgba(15, 23, 42, 0.6); border-radius: 6px; padding: 8px; margin-top: 6px; display: flex; flex-direction: column; gap: 4px;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <div style="font-size: 11px; color: #94a3b8;">NÄCHSTE EXO-STUFE: <strong style="color: #c084fc;">${nextData.name}</strong></div>
                  <span style="font-size: 11px; font-weight: 700; color: #38bdf8;">${nextData.stat || ''}</span>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; line-height: 1.3;">${nextData.desc}</div>

                ${!isResearched ? `
                  <div style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 6px; margin-top: 4px; display: flex; align-items: center; gap: 6px;">
                    ${icon('lock', '', 12)}
                    <span>BAUPLAN FEHLT: Zuerst im Ares-Labor erforschen!</span>
                  </div>
                ` : `
                  <div style="background: rgba(16, 185, 129, 0.15); border: 1px solid rgba(16, 185, 129, 0.3); color: #34d399; font-size: 10.5px; font-weight: 700; padding: 3px 6px; border-radius: 5px; margin-top: 2px; display: flex; align-items: center; gap: 4px;">
                    ${icon('check', '', 12)}
                    <span>Bauplan erforscht (Ares-Labor)</span>
                  </div>
                `}

                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 4px;">Benötigte Komponenten & Montagegebühr:</div>
                <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                  ${reqCompsHtml.join('')}
                  <span class="vein-cost-inline${canAffordCash ? '' : ' is-insufficient'}" style="font-size: 11px;">
                    Montage: €${mountFee.toLocaleString('de-DE')}
                  </span>
                </div>
              </div>
            `}
          </div>

          ${(!isEarthCapped && !isMax) ? `
            ${!isResearched ? `
              <button class="btn-buy btn-sm" disabled style="width: 100%; margin-top: 4px; height: 32px; font-size: 11px; font-weight: 800; background: rgba(30, 41, 59, 0.5); border-color: rgba(239, 68, 68, 0.3); color: #f87171;">
                ${icon('lock', '', 12)}
                <span>BAUPLAN IM ARES-LABOR ERFORSCHEN</span>
              </button>
            ` : `
              <button class="btn-buy btn-sm btn-upgrade-alien" data-cat="${cat.id}" data-tier="${nextTierNum}" data-fee="${mountFee}" ${canBuy ? '' : 'disabled'} style="width: 100%; margin-top: 4px; height: 32px; font-size: 11px; font-weight: 800; background: ${canBuy ? 'linear-gradient(135deg, #9333ea, #7c3aed)' : ''}; border-color: ${canBuy ? '#a855f7' : ''};">
                ${icon('wrench', '', 12)}
                <span>${canBuy ? `EXO-UPGRADE MONTIEREN (STUFE ${nextTierNum})` : 'RESSOURCEN FEHLEN'}</span>
              </button>
            `}
          ` : ''}
        </div>
      `;
    }).join('');

    const content = `
      <div class="mars-earth-menu register-tab-container" style="display: flex; flex-direction: column;">
        <div class="register-tab-bar">
          <button class="register-tab active">${icon('wrench', '', 14)} Exo-Werkstatt</button>
        </div>
        <div class="register-tab-panel" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="tech-category-card">
            <div class="cat-header-row">
              <div class="cat-title-wrap">${icon('cpu', '', 16)} Exo-Hangar</div>
              <div class="cat-status-pill"><strong>Stufen 11–15</strong></div>
            </div>
            <div class="cat-action-row">
              <div class="cat-next-desc">
                <strong style="color: #f8fafc;">Alientechnologie montieren</strong>
                <span style="color: #94a3b8; font-size: 11px;">Erforschte Baupläne und High-Tech-Bauteile werden wie im Erde-Hangar angezeigt.</span>
              </div>
            </div>
          </div>
          <div class="mars-menu-grid">
            ${cardsHtml}
          </div>
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('cpu', '', 18)}
        <span>EXO-HANGAR (MARS-WERKSTATT)</span>
      </div>
    `, content, 680);

    const buyButtons = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-upgrade-alien') || [];
    buyButtons.forEach(btn => {
      btn.onclick = () => {
        const catId = btn.getAttribute('data-cat');
        const targetTier = parseInt(btn.getAttribute('data-tier') || '0', 10);
        const mountFee = parseInt(btn.getAttribute('data-fee') || '0', 10) || 0;
        const cat = categories.find(c => c.id === catId);
        if (!cat) return;

        const nextData = cat.tiers[targetTier - 1];
        if (!nextData) return;

        // 1. Bauplan-Check
        const resTier = Math.max(10, p[cat.resKey] || cat.curTier || 10);
        if (resTier < targetTier) {
          this.scene.events.emit('notify', `🔬 Bauplan für Stufe ${targetTier} muss zuerst im Ares-Labor erforscht werden!`);
          soundFx.playError?.();
          return;
        }

        // 2. Geld-Check
        if (p.cash < mountFee) {
          this.scene.events.emit('notify', `Nicht genug Credits für die Montagegebühr (€${mountFee.toLocaleString('de-DE')})!`);
          soundFx.playError?.();
          return;
        }

        // 3. Komponenten-Check
        if (nextData.mountComps) {
          for (const rc of nextData.mountComps) {
            const compCount = (p.components && p.components[rc.key]) || 0;
            if (compCount < rc.count) {
              this.scene.events.emit('notify', `Fehlende Komponenten: ${rc.count}x ${rc.name}!`);
              soundFx.playError?.();
              return;
            }
          }
        }

        // Komponenten abziehen
        if (nextData.mountComps) {
          for (const rc of nextData.mountComps) {
            if (p.components && p.components[rc.key]) {
              p.components[rc.key] -= rc.count;
            }
          }
        }

        // Montagegebühr abziehen
        p.cash -= mountFee;

        // Upgrade anwenden
        cat.upgradeFn(targetTier);

        soundFx.playUpgrade();
        this.scene.events.emit('notify', `⚡ ${cat.title}: ${nextData.name} montiert! Auf Mars & Erde aktiv.`);
        this.openMarsHangarModal();
      };
    });
  }

  // =========================================================
  // MARS-GEBÄUDE INITIALISIEREN & PLANETEN-WECHSEL
  // =========================================================
}

export function applyMarsModalsMixin(BaseSystemClass: { prototype: any }) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_MarsModalsMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
