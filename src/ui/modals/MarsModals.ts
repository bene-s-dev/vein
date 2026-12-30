import { ORE_DATA } from "../../core/GridSystem.js";
import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS } from "../../config/vehicleTiers.js";
import { soundFx } from "../../core/SoundEffects.js";
import { icon, refreshIcons, oreIcon, getRefinedOreName, itemDisplayIcon, COMPONENT_ICONS } from "../IconHelper.js";
import { escapeHtml } from "../../utils/escape.js";
import { showMarsVictoryCertificate } from "../VictoryCertificateModal.js";
import { getResearchDurationSec, formatResearchDuration } from "./LabAndBuildModal.js";
import { startEuvLaserRenderer, stopEuvLaserRenderer } from "./EuvLaserRenderer.js";
import type { ActiveResearchJob } from "../../core/Player.js";
import {
  DRILL_TIERS,
  MARS_DEPOT_TIERS, MARS_FACTORY_SLOT_UPGRADES,
  FACTORY_PRODUCTS, COMPONENT_DATA,
  MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS, MARS_FACTORY_MACHINE_TIERS,
  getMarsFactorySpeedMultiplier, MARS_BLUEPRINT_RESEARCH_COSTS
} from "../../config/baseConfig.js";
import { XENO_LASER_TIERS } from "../../config/buildingsConfig.js";

/** Exo-Hangar-Stufen auf dem Mars (skaliert für Mars-Tanks bis 10.000 L & Hüllen bis 15.000 HP). */
export const MARS_HANGAR_TIERS = [
  { tier: 1, name: 'Exo-Servicebasis I', fuelSpeed: 300, repairSpeed: 450, cost: 0 },
  { tier: 2, name: 'Druckluft-Servicebasis II', fuelSpeed: 900, repairSpeed: 1400, cost: 180000 },
  { tier: 3, name: 'Ares-Quantenwerkstatt III', fuelSpeed: 2800, repairSpeed: 4200, cost: 650000 }
];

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
  declare marsFactoryBuilt?: boolean;
  declare marsLabBuilt?: boolean;
  declare marsBiodomeBuilt?: boolean;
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
  declare renderVehicleSwitchCard?: () => string;
  declare renderDrillerUpgradeCards: (context: string) => string;
  declare bindDrillerMountHandlers: (context: string, onRefresh: () => void) => void;
  declare bindVehiclePaintHandlers: (container: HTMLElement | null, onRefresh: () => void) => void;
  declare bindVehicleSwitchHandlers?: (container: HTMLElement | null, onRefresh: () => void) => void;

  /** Maximale Zahl an Frachtplätzen, die das Schiff im Manifest aufnehmen kann (ohne belegte Gadget-Plätze). */
  getManifestCargoCapacity(): number {
    const p: any = this.player || {};
    const maxCargo = Math.max(0, Number(p.maxCargo) || 12);
    // Wasserproben werden im Manifest selbst als Frachtplätze mitgezählt, daher hier nur Gadgets abziehen.
    const gadgetSlots = (Number(p.gadgets?.fuel_canister) || 0) + (Number(p.gadgets?.repair_kit) || 0);
    return Math.max(0, maxCargo - gadgetSlots);
  }

  /** Ordnet einen Frachtschlüssel dem Produkt- oder Erz-Depotbucket zu. */
  isTransitProductKey(key: string): boolean {
    if (typeof key !== 'string' || key.length === 0) return false;
    const hasOwn = (obj: Record<string, any>, k: string): boolean => Object.prototype.hasOwnProperty.call(obj, k);
    if (hasOwn(MARS_REFINED_ORES as Record<string, any>, key)
      || hasOwn(MARS_FACTORY_PRODUCTS as Record<string, any>, key)
      || hasOwn(FACTORY_PRODUCTS as Record<string, any>, key)
      || hasOwn(COMPONENT_DATA as Record<string, any>, key)) {
      return true;
    }
    if (key.startsWith('bar_')) {
      const rawKey = key.slice(4);
      return hasOwn(ORE_DATA as Record<string, any>, rawKey);
    }
    return false;
  }

  getAvailableTransitOres(isEarthDeparture: boolean): Record<string, number> {
    if (isEarthDeparture) {
      if (!this.depot) this.depot = { ores: {}, products: {} };
      if (!this.depot.ores) this.depot.ores = {};
      if (!this.depot.products) this.depot.products = {};
      if (this.earthDepotOres && Object.keys(this.earthDepotOres).length > 0) {
        for (const [key, count] of Object.entries(this.earthDepotOres)) {
          if (count > 0) {
            this.depot.ores[key] = (this.depot.ores[key] || 0) + count;
          }
        }
        this.earthDepotOres = {};
      }
    }
    const counts: Record<string, number> = {};
    for (const item of (this.player.cargo || [])) {
      if (typeof item === 'string') {
        counts[item] = (counts[item] || 0) + 1;
      }
    }
    const depotOres: Record<string, number> = isEarthDeparture ? (this.depot?.ores || {}) : (this.marsDepotOres || {});
    const depotProducts: Record<string, number> = isEarthDeparture ? (this.depot?.products || {}) : (this.marsDepotProducts || {});
    for (const map of [depotOres, depotProducts]) {
      for (const [key, count] of Object.entries(map)) {
        const safeCount = Number(count) || 0;
        if (safeCount > 0) {
          counts[key] = (counts[key] || 0) + safeCount;
        }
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
    if (typeof key !== 'string' || key.length === 0) return null;
    const oreDataMap = ORE_DATA as Record<string, any>;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const marsFactoryMap = MARS_FACTORY_PRODUCTS as Record<string, any>;
    const hasOwn = (obj: Record<string, any>, k: string): boolean => Object.prototype.hasOwnProperty.call(obj, k);
    if (key === 'tile_mars_water_sample') {
      return {
        name: 'Extraterrestrische Wasserprobe',
        iconHtml: `<i data-lucide="droplets" class="lucide-icon" style="width: 16px; height: 16px; color: #06b6d4;"></i>`,
        badge: 'UR-WASSER',
        badgeColor: '#06b6d4',
        desc: '€85.000 + €900/Min Kolonie-Förderung'
      };
    }
    if (hasOwn(oreDataMap, key) && oreDataMap[key]) {
      const data = oreDataMap[key];
      return {
        name: typeof data.name === 'string' ? data.name : 'Erz',
        iconHtml: oreIcon(key, 16),
        badge: data.isMars ? 'MARS-ERZ' : 'ERD-ERZ',
        badgeColor: data.isMars ? '#f87171' : '#38bdf8',
        desc: `Wert: €${Number(data.value) || 0}`
      };
    }
    if (key.startsWith('bar_')) {
      const marsRefined = hasOwn(marsRefinedMap, key) ? marsRefinedMap[key] : null;
      if (marsRefined && typeof marsRefined.name === 'string') {
        return {
          name: marsRefined.name,
          iconHtml: itemDisplayIcon(key, 16),
          badge: 'BARREN',
          badgeColor: '#fbbf24',
          desc: 'Mars-Veredelungs-Produkt'
        };
      }
      const rawKey = key.slice(4);
      if (hasOwn(oreDataMap, rawKey) && oreDataMap[rawKey]) {
        return {
          name: getRefinedOreName(key),
          iconHtml: itemDisplayIcon(key, 16),
          badge: 'BARREN',
          badgeColor: '#fbbf24',
          desc: 'Schmelzofen-Produkt'
        };
      }
      return null;
    }
    const marsProduct = hasOwn(marsFactoryMap, key) ? marsFactoryMap[key] : null;
    if (marsProduct && typeof marsProduct.name === 'string') {
      return {
        name: marsProduct.name,
        iconHtml: itemDisplayIcon(key, 16),
        badge: 'GUT',
        badgeColor: '#94a3b8',
        desc: ''
      };
    }
    const factoryProductsMap = FACTORY_PRODUCTS as Record<string, any>;
    const earthProduct = hasOwn(factoryProductsMap, key) ? factoryProductsMap[key] : null;
    if (earthProduct && typeof earthProduct.name === 'string') {
      return {
        name: earthProduct.name,
        iconHtml: itemDisplayIcon(key, 16),
        badge: 'WARE',
        badgeColor: '#a78bfa',
        desc: `Wert: €${Number(earthProduct.value) || 0}`
      };
    }
    const compMap = COMPONENT_DATA as Record<string, any>;
    const comp = hasOwn(compMap, key) ? compMap[key] : null;
    if (comp && typeof comp.name === 'string') {
      return {
        name: comp.name,
        iconHtml: itemDisplayIcon(key, 16),
        badge: 'BAUTEIL',
        badgeColor: '#c084fc',
        desc: ''
      };
    }
    // Unbekannte Schlüssel aus importierten Spielständen dürfen nie als HTML/Attribute gerendert werden.
    return null;
  }

  renderRocketManifestSection(isEarthDeparture: boolean): string {
    const oreDataMap = ORE_DATA as Record<string, any>;
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const cargoCapacity = this.getManifestCargoCapacity();
    const isMarsRelevantKey = (k: string): boolean => {
      if (k === 'tile_mars_water_sample') return true;
      if (oreDataMap[k]?.isMars) return true;
      if (Object.prototype.hasOwnProperty.call(MARS_REFINED_ORES, k)) return true;
      if (Object.prototype.hasOwnProperty.call(MARS_FACTORY_PRODUCTS, k)) return true;
      return false;
    };
    // Nur Schlüssel rendern, die zu einem bekannten statischen Katalogeintrag aufgelöst werden.
    // Bei Abflug von der Erde zum Mars nur Mars-relevante Fracht anbieten (Erd-Erze sind auf dem Mars totes Gewicht).
    const keys = Object.keys(available).filter(k => {
      if (this.getTransitManifestItemInfo(k) === null) return false;
      if (isEarthDeparture && !isMarsRelevantKey(k)) return false;
      return true;
    }).sort((a, b) => {
      if (a === 'tile_mars_water_sample') return -1;
      if (b === 'tile_mars_water_sample') return 1;
      const vA = oreDataMap[a]?.value || 0;
      const vB = oreDataMap[b]?.value || 0;
      return vB - vA;
    });

    const totalAvailable = keys.reduce((s, k) => s + (available[k] || 0), 0);

    // Beim Rückflug Mars -> Erde werden UR-Wasserproben sinnvoll vorausgewählt (bis zur freien Kapazität),
    // damit sie nicht versehentlich auf dem Mars liegen bleiben.
    let initialSelectedTotal = 0;
    const initialSelection: Record<string, number> = {};
    if (!isEarthDeparture && keys.includes('tile_mars_water_sample') && cargoCapacity > 0) {
      const preselectWater = Math.min(available['tile_mars_water_sample'] || 0, cargoCapacity);
      initialSelection['tile_mars_water_sample'] = preselectWater;
      initialSelectedTotal = preselectWater;
    }

    let itemsContent = '';
    if (keys.length === 0) {
      itemsContent = `
        <div style="background: rgba(15, 23, 42, 0.45); border: 1px dashed rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 16px; text-align: center; color: #94a3b8; font-size: 12px; line-height: 1.5;">
          ${icon('package', '', 15)} ${isEarthDeparture ? 'Spezialteile &amp; Ausrüstung reisen automatisch mit.' : 'Keine Mars-Erze oder Proben vorhanden.'}<br>
          <span style="color: #64748b; font-size: 11px;">${isEarthDeparture ? 'Dein Frachtraum startet leer für Mars-Funde.' : 'Der Frachtraum startet leer.'}</span>
        </div>
      `;
    } else {
      itemsContent = keys.map(k => {
        const total = available[k];
        const itemMax = Math.min(total, cargoCapacity);
        const initialVal = initialSelection[k] || 0;
        const info = this.getTransitManifestItemInfo(k);
        if (!info) return '';
        const safeKey = escapeHtml(k);
        const safeName = escapeHtml(info.name);
        const safeBadge = escapeHtml(info.badge);
        const safeDesc = escapeHtml(info.desc);
        return `
          <div class="manifest-row" data-key="${safeKey}" style="display: flex; align-items: center; justify-content: space-between; gap: 8px; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 7px 10px; transition: border-color 0.15s ease;">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; justify-content: center; width: 26px; height: 26px; background: rgba(255, 255, 255, 0.05); border-radius: 6px; flex-shrink: 0;">
                ${info.iconHtml}
              </div>
              <div style="min-width: 0;">
                <div style="font-size: 12px; font-weight: 700; color: #f8fafc; display: flex; align-items: center; gap: 5px;">
                  <span style="white-space: normal; line-height: 1.25;">${safeName}</span>
                  <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: ${info.badgeColor}20; color: ${info.badgeColor}; border: 1px solid ${info.badgeColor}40;">${safeBadge}</span>
                </div>
                <div style="font-size: 10px; color: #94a3b8; font-family: monospace;">
                  Verfügbar: <strong style="color: #cbd5e1;">${total}</strong> Stk. ${safeDesc ? `<span style="color: #64748b;">(${safeDesc})</span>` : ''}
                </div>
              </div>
            </div>

            <!-- Stepper & Quick-Buttons -->
            <div style="display: flex; align-items: center; gap: 3px; flex-shrink: 0;">
              <button type="button" class="btn-manifest-zero" data-key="${safeKey}" style="background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); color: #94a3b8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">0</button>
              <button type="button" class="btn-manifest-minus" data-key="${safeKey}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">-</button>
              <input type="number" class="manifest-input" data-key="${safeKey}" data-available="${total}" data-max="${itemMax}" min="0" max="${itemMax}" value="${initialVal}" style="width: 46px; height: 25px; text-align: center; background: #0b1120; border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 5px; color: #38bdf8; font-family: monospace; font-size: 12px; font-weight: 800; padding: 0; box-sizing: border-box;" />
              <button type="button" class="btn-manifest-plus" data-key="${safeKey}" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1; border-radius: 5px; font-size: 13px; font-weight: 700; width: 25px; height: 25px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;">+</button>
              <button type="button" class="btn-manifest-max" data-key="${safeKey}" style="background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8; border-radius: 5px; font-size: 10px; font-weight: 700; padding: 3px 6px; cursor: pointer;">Max</button>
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
            Im Frachtraum: <strong id="manifest-sum-selected" style="color: #38bdf8; font-size: 12px; font-family: monospace;">${initialSelectedTotal}</strong> / ${cargoCapacity} Stk.
          </span>
          <span style="color: #94a3b8;">
            Im Depot (${planetTitle}): <strong id="manifest-sum-depot" style="color: #4ade80; font-size: 12px; font-family: monospace;">${Math.max(0, totalAvailable - initialSelectedTotal)}</strong> Stk.
          </span>
        </div>
        ` : ''}
      </div>
    `;
  }

  setupRocketManifestListeners(_isEarthDeparture: boolean) {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.manifest-input'));
    const sumSelectedEl = document.getElementById('manifest-sum-selected');
    const sumDepotEl = document.getElementById('manifest-sum-depot');
    const capacity = this.getManifestCargoCapacity();

    const getAvailable = (inp: HTMLInputElement): number => {
      const raw = inp.dataset.available !== undefined ? inp.dataset.available : inp.dataset.max;
      return Math.max(0, parseInt(raw || '0', 10) || 0);
    };
    const getVal = (inp: HTMLInputElement): number => {
      const raw = parseInt(inp.value || '0', 10);
      if (isNaN(raw) || raw < 0) return 0;
      return Math.min(raw, getAvailable(inp));
    };
    const setVal = (inp: HTMLInputElement, val: number): void => {
      const clamped = Math.max(0, Math.min(getAvailable(inp), Math.floor(Number(val) || 0)));
      inp.value = String(clamped);
    };
    const sumOthers = (skip: HTMLInputElement): number => inputs.reduce((sum, inp) => sum + (inp === skip ? 0 : getVal(inp)), 0);
    const maxFor = (inp: HTMLInputElement): number => Math.min(getAvailable(inp), Math.max(0, capacity - sumOthers(inp)));

    const updateTotals = () => {
      let selected = 0;
      let totalAll = 0;
      let remaining = capacity;
      inputs.forEach(inp => {
        const avail = getAvailable(inp);
        totalAll += avail;
        let val = getVal(inp);
        if (val > remaining) val = remaining;
        if (val < 0) val = 0;
        inp.value = String(val);
        selected += val;
        remaining -= val;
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
          setVal(inp, getVal(inp) - 1);
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-plus').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          setVal(inp, Math.min(getVal(inp) + 1, maxFor(inp)));
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-zero').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          setVal(inp, 0);
          updateTotals();
        }
      };
    });

    document.querySelectorAll<HTMLElement>('.btn-manifest-max').forEach(btn => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        const inp = document.querySelector<HTMLInputElement>(`.manifest-input[data-key="${k}"]`);
        if (inp) {
          setVal(inp, maxFor(inp));
          updateTotals();
        }
      };
    });

    const btnAll = document.getElementById('btn-manifest-select-all');
    if (btnAll) {
      btnAll.onclick = () => {
        let remaining = capacity;
        inputs.forEach(inp => {
          const take = Math.min(getAvailable(inp), remaining);
          setVal(inp, take);
          remaining -= take;
        });
        updateTotals();
      };
    }

    const btnNone = document.getElementById('btn-manifest-select-none');
    if (btnNone) {
      btnNone.onclick = () => {
        inputs.forEach(inp => setVal(inp, 0));
        updateTotals();
      };
    }

    updateTotals();
  }

  applyRocketManifestSelection(isEarthDeparture: boolean) {
    const available = this.getAvailableTransitOres(isEarthDeparture);
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('.manifest-input'));
    const selectedCounts: Record<string, number> = {};
    const cargoCapacity = this.getManifestCargoCapacity();
    let remainingCapacity = cargoCapacity;

    inputs.forEach(inp => {
      const k = inp.dataset?.key;
      if (!k) return;
      if (!Object.prototype.hasOwnProperty.call(available, k)) return;
      const totalAvailable = Math.max(0, available[k] || 0);
      const alreadySelected = selectedCounts[k] || 0;
      const maxForKey = Math.max(0, Math.min(totalAvailable - alreadySelected, remainingCapacity));
      let val = parseInt(inp.value || '0', 10);
      if (!Number.isFinite(val) || val < 0) val = 0;
      val = Math.min(val, maxForKey);
      if (val > 0) {
        selectedCounts[k] = alreadySelected + val;
        remainingCapacity -= val;
      }
    });

    const cargoCounts: Record<string, number> = {};
    for (const item of (this.player.cargo || [])) {
      if (typeof item === 'string') cargoCounts[item] = (cargoCounts[item] || 0) + 1;
    }
    const sourceOres: Record<string, number> = isEarthDeparture ? (this.depot?.ores || {}) : (this.marsDepotOres || {});
    const sourceProducts: Record<string, number> = isEarthDeparture ? (this.depot?.products || {}) : (this.marsDepotProducts || {});

    const newCargo: string[] = [];
    const remainingOres: Record<string, number> = {};
    const remainingProducts: Record<string, number> = {};

    for (const [k, rawTotal] of Object.entries(available)) {
      const total = Math.max(0, Number(rawTotal) || 0);
      if (k === 'tile_mars_water_sample') {
        const chosenSamples = Math.max(0, Math.min(total, selectedCounts[k] || 0));
        this.player.waterSamples = chosenSamples;
        const leftSamples = Math.max(0, total - chosenSamples);
        if (isEarthDeparture) {
          this.earthDepotWaterSamples = leftSamples;
        } else {
          this.marsDepotWaterSamples = leftSamples;
        }
        continue;
      }

      const chosen = Math.max(0, Math.min(total, selectedCounts[k] || 0));
      for (let i = 0; i < chosen; i++) {
        newCargo.push(k);
      }

      const fromCargo = Math.max(0, cargoCounts[k] || 0);
      const srcOre = Math.max(0, Number(sourceOres[k]) || 0);
      const srcProduct = Math.max(0, Number(sourceProducts[k]) || 0);
      const isProduct = this.isTransitProductKey(k);

      // Auswahl wird zuerst aus vorhandener Fracht gedeckt; darüber hinaus aus dem passenden Depotbucket.
      let needFromDepot = Math.max(0, chosen - fromCargo);
      let oreLeft = srcOre;
      let productLeft = srcProduct;
      if (needFromDepot > 0) {
        const primaryIsProduct = isProduct;
        const takePrimaryProduct = primaryIsProduct ? Math.min(needFromDepot, productLeft) : 0;
        productLeft -= takePrimaryProduct;
        needFromDepot -= takePrimaryProduct;
        const takePrimaryOre = primaryIsProduct ? 0 : Math.min(needFromDepot, oreLeft);
        oreLeft -= takePrimaryOre;
        needFromDepot -= takePrimaryOre;

        const takeProduct = Math.min(needFromDepot, productLeft);
        productLeft -= takeProduct;
        needFromDepot -= takeProduct;
        const takeOre = Math.min(needFromDepot, oreLeft);
        oreLeft -= takeOre;
        needFromDepot -= takeOre;
      }

      // Nicht ausgewählte Fracht wandert zurück in den Bucket passend zum Itemtyp.
      const unselectedCargo = Math.max(0, fromCargo - Math.min(chosen, fromCargo));
      if (unselectedCargo > 0) {
        if (isProduct) productLeft += unselectedCargo;
        else oreLeft += unselectedCargo;
      }

      if (oreLeft > 0) remainingOres[k] = oreLeft;
      if (productLeft > 0) remainingProducts[k] = productLeft;
    }

    this.player.cargo = newCargo;
    if (isEarthDeparture) {
      if (!this.depot) this.depot = { ores: {}, products: {} };
      this.depot.ores = remainingOres;
      this.depot.products = remainingProducts;
      this.earthDepotOres = {};
    } else {
      this.marsDepotOres = remainingOres;
      this.marsDepotProducts = remainingProducts;
    }
  }

  // =========================================================
  // RAKETEN-STARTBASIS & PLANETEN-TRANSIT
  // =========================================================
  openRocketBaseModal() {
    const rocketPb = (this as any).purchasableBuildings?.find((b: any) => b.id === 'rocket_base');
    if (rocketPb && !rocketPb.isBuilt) {
      (this as any).openBuildModal?.(rocketPb);
      return;
    }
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
        const pbCheck = (this as any).purchasableBuildings?.find((b: any) => b.id === 'rocket_base');
        if (pbCheck && !pbCheck.isBuilt) {
          this.scene?.events?.emit('notify', 'Die Raketen-Startbasis muss zuerst errichtet werden!');
          (this as any).openBuildModal?.(pbCheck);
          return;
        }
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
        if (this.player.freeCargoSlots < count || (this.marsDepotWaterSamples || 0) < count) return;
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
    const factoryMax = this.marsFactoryBuilt !== false && (this.marsFactory?.machineTier || 1) >= MARS_FACTORY_MACHINE_TIERS.length;
    const labBuilt = this.marsLabBuilt !== false;
    const biodomeBuilt = !!this.marsBiodomeBuilt;
    if (hangarMax && depotMax && factoryMax && labBuilt && biodomeBuilt) {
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

  renderMarsBuildPlotModal(opts: {
    title: string;
    iconName: string;
    heading: string;
    stepLabel: string;
    desc: string;
    costCash: number;
    costComps: Array<{ key: string; count: number }>;
    costWater?: number;
    btnId: string;
    btnLabel: string;
    onBuilt: () => void;
  }) {
    const p = this.player;
    const cashOk = (p?.cash || 0) >= opts.costCash;
    const waterAvail = (p?.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
    const waterNeeded = opts.costWater || 0;
    const waterOk = waterAvail >= waterNeeded;

    const compChecks = opts.costComps.map(req => {
      const have = this.getAvailableCompCount(req.key);
      const info = (COMPONENT_DATA as Record<string, any>)[req.key] || { name: req.key };
      const iconName = (COMPONENT_ICONS as Record<string, string>)[req.key] || 'box';
      return { ...req, have, ok: have >= req.count, name: info.name || req.key, iconName };
    });
    const compsOk = compChecks.every(c => c.ok);
    const canBuild = cashOk && compsOk && waterOk;

    const reqBadgesHtml = [
      ...compChecks.map(c => `
        <span class="vein-req-inline${c.ok ? '' : ' is-missing'}" data-comp-info="${c.key}" title="Tippen für Herkunft &amp; Rezept">
          ${icon(c.iconName, '', 12)} ${c.count}× ${c.name} (${c.have}/${c.count})
        </span>
      `),
      ...(waterNeeded > 0 ? [`
        <span class="vein-req-inline${waterOk ? '' : ' is-missing'}" data-comp-info="tile_mars_water_sample" title="Tippen für Herkunft &amp; Details">
          ${icon('droplet', '', 12)} ${waterNeeded}× UR-Wasserprobe (${waterAvail}/${waterNeeded})
        </span>
      `] : [])
    ].join('');

    const content = `
      <div style="display:flex;flex-direction:column;gap:14px;max-width:760px;margin:0 auto;width:100%;box-sizing:border-box;padding:0 4px 50px 4px;">
        <div class="tech-category-card">
          <div class="cat-header-row" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
            <div class="cat-title-wrap" style="display:flex;align-items:center;gap:8px;font-weight:700;">
              ${icon(opts.iconName, '', 16)}
              <span>${opts.heading}</span>
            </div>
            <div class="cat-status-pill">${opts.stepLabel}</div>
          </div>
          <p style="font-size:12px;color:#cbd5e1;margin:0 0 10px 0;line-height:1.45;">${opts.desc}</p>
          <div style="font-size:10.5px;color:#94a3b8;margin-bottom:8px;">
            Benötigte Erd-Bauteile reisen automatisch im Spezialteile-Inventar mit (tippe auf ein Teil für das Rezept):
          </div>
          <div class="cat-action-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:6px;background:rgba(18,20,23,0.6);flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:1 1 260px;">
              <span class="vein-cost-inline${cashOk ? '' : ' is-insufficient'}">
                ${icon('coins', '', 13)} €${opts.costCash.toLocaleString('de-DE')}
              </span>
              ${reqBadgesHtml}
            </div>
            <div style="flex-shrink:0;margin-left:auto;">
              <button id="${opts.btnId}" class="btn-buy" ${canBuild ? '' : 'disabled'} style="height:34px;padding:0 16px;font-size:11.5px;font-weight:800;border-radius:6px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('wrench', '', 13)} <span>${opts.btnLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.openModal(
      `<div style="display:flex;align-items:center;gap:8px">${icon(opts.iconName, '', 18)}<span>${opts.title}</span></div>`,
      content,
      760
    );

    document.getElementById(opts.btnId)?.addEventListener('click', () => {
      if ((this.player?.cash || 0) < opts.costCash) return;
      for (const req of opts.costComps) {
        if (this.getAvailableCompCount(req.key) < req.count) return;
      }
      if (waterNeeded > 0 && ((this.player?.waterSamples || 0) + (this.marsDepotWaterSamples || 0)) < waterNeeded) return;

      this.player.cash -= opts.costCash;
      for (const req of opts.costComps) this.consumeComponent(req.key, req.count);
      if (waterNeeded > 0) {
        let rem = waterNeeded;
        if ((this.player.waterSamples || 0) > 0) {
          const take = Math.min(rem, this.player.waterSamples);
          this.player.waterSamples -= take;
          rem -= take;
        }
        if (rem > 0 && (this.marsDepotWaterSamples || 0) > 0) {
          this.marsDepotWaterSamples = Math.max(0, this.marsDepotWaterSamples - rem);
        }
      }
      soundFx.playUpgrade();
      opts.onBuilt();
      (this as any).updateMarsColonyVisuals?.();
      this.scene?.hud?.update?.(true);
    });
  }

  openMarsDepotModal() {
    if (!this.marsDepotBuilt) {
      this.renderMarsBuildPlotModal({
        title: 'BAUPLATZ: MARS-DEPOT',
        iconName: 'warehouse',
        heading: 'Mars-Druckdepot',
        stepLabel: 'Kolonie-Schritt 1/4',
        desc: 'Hermetisches Großlager (Startkapazität 250) für Mars-Erze, Waren und Mars-Ausrüstung (ARES-Link, Mars-TNT, Stationen). Schaltet danach den Bauplatz für das Verarbeitungswerk frei.',
        costCash: 180000,
        costComps: [
          { key: 'iron_tube', count: 3 },
          { key: 'titan_bolt', count: 2 }
        ],
        btnId: 'btn-build-mars-depot',
        btnLabel: 'Mars-Depot errichten',
        onBuilt: () => {
          this.marsDepotBuilt = true;
          this.openMarsDepotModal();
        }
      });
      return;
    }

    this.activeMarsDepotTab = ['storage', 'upgrade', 'shop'].includes(this.activeMarsDepotTab || '')
      ? this.activeMarsDepotTab
      : 'storage';
    const tab = this.activeMarsDepotTab;
    const count = this.getDepotTotalCount();
    const capacity = this.getDepotCapacity();
    const tabs = [
      { id: 'storage', label: 'Lager', icon: 'package', badge: `${count}/${capacity}` },
      { id: 'upgrade', label: 'Ausbau', icon: 'wrench', badge: null },
      { id: 'shop', label: 'Ausrüstung', icon: 'backpack', badge: null }
    ];
    const nav = `<div class="register-tab-bar">${tabs.map(t => `<button class="register-tab mars-depot-tab ${tab === t.id ? 'active' : ''}" data-tab="${t.id}">${icon(t.icon, '', 14)}<span>${t.label}</span>${t.badge ? `<span class="tab-badge">${t.badge}</span>` : ''}</button>`).join('')}</div>`;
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
      const cargoArr = (this.player.cargo || []) as string[];
      const oreItems = oreDefs
        .map(item => ({ ...item, count: this.marsDepotOres[item.key] || 0, cargo: cargoArr.filter(k => k === item.key).length }))
        .filter(item => item.count > 0 || item.cargo > 0);
      const goodsItems = [
        ...productDefs.map(item => ({
          key: item.id,
          name: item.name,
          value: item.value || 0,
          iconName: item.iconName || 'box',
          count: this.marsDepotProducts[item.id] || 0,
          cargo: cargoArr.filter(k => k === item.id).length
        })),
        {
          key: 'tile_mars_water_sample',
          name: 'UR-Wasserprobe',
          value: 60000,
          iconName: 'droplets',
          count: this.marsDepotWaterSamples || 0,
          cargo: this.player.waterSamples || 0
        }
      ].filter(item => item.count > 0 || item.cargo > 0);

      const renderMarsDepotTile = (item: { key: string; name: string; value: number; count: number; cargo: number; iconName?: string }, accent: string) => {
        const iconHtml = item.key === 'tile_mars_water_sample'
          ? `<span style="color:#38bdf8;">${icon('droplets', '', 24)}</span>`
          : itemDisplayIcon(item.key, 26);
        return `
          <div class="depot-ore-card" data-key="${escapeHtml(item.key)}" data-comp-info="${escapeHtml(item.key)}" style="position:relative;background:#121417;border:1px solid ${item.count > 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.07)'};box-shadow:0 4px 10px rgba(0,0,0,0.45),inset 0 1px 0 rgba(255,255,255,0.06);border-radius:10px;padding:8px 6px 7px 6px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:5px;min-height:112px;box-sizing:border-box;cursor:pointer;" title="${escapeHtml(item.name)} · Wert €${item.value.toLocaleString('de-DE')}${item.key === 'tile_mars_water_sample' ? ' (Erde: €85.000)' : ''} – Tippen für Details">
            <span style="position:absolute;top:5px;right:7px;color:${accent};font-family:var(--font-mono);font-size:11px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;">${item.count}x</span>
            ${item.cargo > 0 ? `<span style="position:absolute;top:5px;left:6px;color:#38bdf8;font-family:var(--font-mono);font-size:9.5px;font-weight:800;background:rgba(56,189,248,0.14);border:1px solid rgba(56,189,248,0.3);padding:1px 4px;border-radius:3px;line-height:1.1;" title="Im Frachtraum">+${item.cargo}</span>` : ''}
            <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;margin-top:8px;">${iconHtml}</div>
            <span class="depot-card-name" style="font-size:10px;font-weight:700;color:#f8fafc;text-align:center;line-height:1.15;max-width:100%;word-break:break-word;">${escapeHtml(item.name)}</span>
            <div style="display:flex;gap:4px;width:100%;margin-top:2px;">
              <button class="btn-buy btn-sm mars-depot-move" data-key="${escapeHtml(item.key)}" data-dir="deposit" ${item.cargo < 1 || count >= capacity ? 'disabled' : ''} style="flex:1;height:22px;padding:0;font-size:10px;font-weight:800;" title="1× einlagern">+1</button>
              <button class="btn-buy btn-sm mars-depot-move" data-key="${escapeHtml(item.key)}" data-dir="withdraw" ${item.count < 1 || this.player.isCargoFull ? 'disabled' : ''} style="flex:1;height:22px;padding:0;font-size:10px;font-weight:800;" title="1× mitnehmen">−1</button>
            </div>
          </div>`;
      };

      const hasCargoToDeposit = oreItems.some(r => r.cargo > 0) || goodsItems.some(r => r.cargo > 0);
      const occPct = capacity > 0 ? Math.min(100, Math.round((count / capacity) * 100)) : 0;
      const isFull = count >= capacity;
      const barColor = isFull ? '#ef4444' : (occPct > 80 ? '#f59e0b' : '#FA9549');
      const curTierNum = this.marsDepotTier || 1;

      const statusBarHtml = `
        <div style="background:#121417;border:1px solid ${isFull ? 'rgba(239,68,68,0.35)' : 'rgba(255,255,255,0.12)'};box-shadow:0 4px 12px rgba(0,0,0,0.35),inset 0 1px 0 rgba(255,255,255,0.06);border-radius:10px;padding:10px 14px;display:flex;flex-direction:column;gap:7px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;font-weight:800;color:#f8fafc;display:inline-flex;align-items:center;gap:6px;">${icon('warehouse', '', 14)} Mars-Depot-Kapazität</span>
              <span style="font-size:10px;font-weight:800;color:${barColor};background:${isFull ? 'rgba(239,68,68,0.15)' : 'rgba(250,149,73,0.15)'};padding:1px 6px;border-radius:4px;">Stufe ${curTierNum}/${MARS_DEPOT_TIERS.length}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:12px;font-weight:800;color:${barColor};font-family:var(--font-mono);">${count} / ${capacity} (${occPct}%)</span>
              <button id="btn-mars-deposit-all" class="btn-buy btn-sm" ${hasCargoToDeposit && !isFull ? '' : 'disabled'} style="height:26px;padding:0 10px;font-size:10.5px;font-weight:800;display:inline-flex;align-items:center;gap:4px;">${icon('arrow-down-to-line', '', 12)} Alles einlagern</button>
            </div>
          </div>
          <div style="height:6px;background:rgba(15,23,42,0.85);border-radius:4px;overflow:hidden;"><div style="height:100%;width:${occPct}%;background:${barColor};transition:width 0.2s;"></div></div>
        </div>`;

      const oresGridHtml = oreItems.length > 0
        ? oreItems.map(item => renderMarsDepotTile(item, '#FA9549')).join('')
        : `<div style="grid-column:1/-1;padding:16px 12px;text-align:center;color:#64748b;font-size:11.5px;background:rgba(5,8,15,0.4);border:1px dashed rgba(255,255,255,0.08);border-radius:10px;">Keine Mars-Roherze im Depot oder Frachtraum</div>`;

      const goodsGridHtml = goodsItems.length > 0
        ? goodsItems.map(item => renderMarsDepotTile(item, '#a78bfa')).join('')
        : `<div style="grid-column:1/-1;padding:16px 12px;text-align:center;color:#64748b;font-size:11.5px;background:rgba(5,8,15,0.4);border:1px dashed rgba(255,255,255,0.08);border-radius:10px;">Keine verarbeiteten Produkte oder UR-Wasserproben gelagert</div>`;

      const compEntries = Object.entries((this.player.components || {}) as Record<string, number>).filter(([, qty]) => Number(qty) > 0);
      const compGridHtml = compEntries.length > 0
        ? compEntries.map(([ck, qty]) => {
            const compInfo = (COMPONENT_DATA as Record<string, any>)[ck] || { name: ck, icon: 'box', color: '#c084fc' };
            return `
              <div class="depot-goods-card" data-type="component" data-key="${escapeHtml(ck)}" data-comp-info="${escapeHtml(ck)}" style="position:relative;background:#121417;border:1px solid rgba(167,139,250,0.24);box-shadow:0 4px 10px rgba(0,0,0,0.45),inset 0 1px 0 rgba(255,255,255,0.08);border-radius:10px;padding:8px 5px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:90px;box-sizing:border-box;cursor:pointer;" title="${escapeHtml(compInfo.name)}: ${qty}x (belegt keinen Lagerplatz – Tippen für Details)">
                <span style="position:absolute;top:6px;right:7px;color:#a78bfa;font-family:var(--font-mono);font-size:11px;font-weight:800;line-height:1;">${qty}x</span>
                <div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;color:${compInfo.color || '#c084fc'};">${icon(compInfo.icon || 'cpu', '', 22)}</div>
                <span class="depot-card-name" style="font-size:10px;font-weight:700;color:#f8fafc;text-align:center;line-height:1.15;word-break:break-word;">${escapeHtml(compInfo.name)}</span>
              </div>`;
          }).join('')
        : `<div style="grid-column:1/-1;padding:14px 12px;text-align:center;color:#64748b;font-size:11.5px;background:rgba(5,8,15,0.4);border:1px dashed rgba(167,139,250,0.16);border-radius:10px;">Noch keine Spezialteile vorhanden</div>`;

      body = `
        <div style="display:flex;flex-direction:column;gap:14px;">
          ${statusBarHtml}
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:800;color:#94a3b8;text-transform:uppercase;letter-spacing:0.6px;display:inline-flex;align-items:center;gap:5px;">${icon('pickaxe', '', 13)} Mars-Roherze</span>
              <span style="font-size:10.5px;color:#64748b;">+1 einlagern · −1 mitnehmen</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;">${oresGridHtml}</div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:800;color:#a78bfa;text-transform:uppercase;letter-spacing:0.6px;display:inline-flex;align-items:center;gap:5px;">${icon('package', '', 13)} Verarbeitete Produkte &amp; Proben</span>
              <span style="font-size:10.5px;color:#64748b;">inkl. UR-Wasserproben</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;">${goodsGridHtml}</div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:11px;font-weight:800;color:#c084fc;text-transform:uppercase;letter-spacing:0.6px;display:inline-flex;align-items:center;gap:5px;">${icon('cpu', '', 13)} Spezialteile &amp; Bauteile</span>
              <span style="font-size:10.5px;color:#64748b;">Belegen keinen Lagerplatz</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:8px;">${compGridHtml}</div>
          </div>
        </div>`;
    } else if (tab === 'upgrade') {
      const current = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1)) || MARS_DEPOT_TIERS[0];
      const next = MARS_DEPOT_TIERS.find(t => t.tier === (this.marsDepotTier || 1) + 1);
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('warehouse', '', 16)} ${current.label}</div><div class="cat-status-pill">Stufe ${current.tier}/${MARS_DEPOT_TIERS.length}</div></div><div class="segmented-progress-bar">${MARS_DEPOT_TIERS.map(t => `<div class="seg-step ${t.tier <= current.tier ? 'completed' : 'active'}">Stufe ${t.tier}</div>`).join('')}</div>${next ? `<div class="cat-action-row"><div class="cat-next-desc"><strong>${next.label}</strong><span>Kapazität ${current.capacity} → ${next.capacity} · €${next.costCash.toLocaleString('de-DE')}</span></div><button class="btn-buy" id="btn-upgrade-mars-depot" ${this.player.cash < next.costCash || Object.entries(next.costComp || {}).some(([key, count]) => this.getAvailableCompCount(key) < count) ? 'disabled' : ''}>Ausbauen</button></div>` : '<div style="color:#34d399;font-weight:800">Maximale Depotstufe erreicht</div>'}</div>`;
    } else {
      body = typeof (this as any).renderHangarGearTabHtml === 'function'
        ? (this as any).renderHangarGearTabHtml()
        : '';
    }

    this.openModal(
      `<div style="display:flex;align-items:center;gap:8px">${icon('warehouse', '', 18)}<span>MARS-DEPOT</span></div>`,
      `<div class="register-tab-container" style="display:flex;flex-direction:column;max-width:760px;margin:0 auto;width:100%;box-sizing:border-box;padding:0 4px 50px 4px;gap:0 !important;row-gap:0 !important;">${nav}<div class="register-tab-panel" style="display:flex;flex-direction:column;gap:14px;">${body}</div></div>`
    );
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-depot-tab').forEach(btn => btn.onclick = () => { this.activeMarsDepotTab = btn.dataset.tab || 'storage'; this.openMarsDepotModal(); });
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-depot-move').forEach(btn => btn.onclick = (e: MouseEvent) => { e.stopPropagation(); if (btn.dataset.key && btn.dataset.dir) this.moveMarsDepotItem(btn.dataset.key, btn.dataset.dir, 1); });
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
      }
      this.openMarsDepotModal();
    });
    document.getElementById('btn-upgrade-mars-depot')?.addEventListener('click', () => this.upgradeMarsDepot());
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-buy-gadget, .mars-buy-gadget').forEach(btn => btn.onclick = () => { if (btn.dataset.gadget && this.buyGadget(btn.dataset.gadget, Number(btn.dataset.price))) this.openMarsDepotModal(); });
  }

  migrateLegacyMarsRefinedOutputs() {
    if (!this.marsDepotProducts) this.marsDepotProducts = {};
    const refinedKeys = Object.keys(MARS_REFINED_ORES);
    if (this.marsFactory?.output) {
      for (const key of refinedKeys) {
        const qty = this.marsFactory.output[key] || 0;
        if (qty > 0) {
          this.marsDepotProducts[key] = (this.marsDepotProducts[key] || 0) + qty;
          delete this.marsFactory.output[key];
        }
      }
    }
    if (this.player?.factoryProducts) {
      for (const key of refinedKeys) {
        const qty = this.player.factoryProducts[key] || 0;
        if (qty > 0) {
          this.marsDepotProducts[key] = (this.marsDepotProducts[key] || 0) + qty;
          delete this.player.factoryProducts[key];
        }
      }
    }
  }

  openMarsMarketModal(tab: string | null = null) {
    this.migrateLegacyMarsRefinedOutputs();
    if (tab && ['ores', 'goods', 'products'].includes(tab)) {
      this.activeMarsMarketTab = tab === 'products' ? 'goods' : tab;
    }
    this.activeMarsMarketTab = this.activeMarsMarketTab || 'ores';
    const activeTab = this.activeMarsMarketTab;

    type MarsMarketItem = { key: string; name: string; value: number; isProduct?: boolean; isWater?: boolean };
    const oreDefs: MarsMarketItem[] = [
      { key: 'basalt', name: ORE_DATA.basalt?.name || 'Basalt', value: ORE_DATA.basalt?.value || 850 },
      { key: 'andesit', name: ORE_DATA.andesit?.name || 'Andesit', value: ORE_DATA.andesit?.value || 1400 },
      { key: 'olivin', name: ORE_DATA.olivin?.name || 'Olivin', value: ORE_DATA.olivin?.value || 2400 },
      { key: 'karbonat', name: ORE_DATA.karbonat?.name || 'Karbonat', value: ORE_DATA.karbonat?.value || 4200 },
      { key: 'ares_core', name: ORE_DATA.ares_core?.name || 'Ares-Kernkristall', value: ORE_DATA.ares_core?.value || 9500 }
    ];
    const productDefs: MarsMarketItem[] = [
      ...(Object.values(MARS_REFINED_ORES) as any[]).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true })),
      ...(Object.values(MARS_FACTORY_PRODUCTS) as any[]).map(item => ({ key: item.id, name: item.name, value: item.value || 0, isProduct: true }))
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

    const sellItems = (item: MarsMarketItem, qty: number): { sold: number; revenue: number } => {
      const { cargo, depot } = getCounts(item);
      let toSell = Math.min(qty, cargo + depot);
      if (toSell <= 0) return { sold: 0, revenue: 0 };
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
          this.player.cargoCount = this.player.cargo.length;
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
      return { sold, revenue };
    };

    const oreRows = oreDefs.map(item => ({ ...item, ...getCounts(item) })).filter(r => r.total > 0);
    const goodsRows = productDefs.map(item => ({ ...item, ...getCounts(item) })).filter(r => r.total > 0);

    const totalOreCount = oreRows.reduce((s, r) => s + r.total, 0);
    const totalOreValue = oreRows.reduce((s, r) => s + r.total * r.value, 0);
    const totalGoodsCount = goodsRows.reduce((s, r) => s + r.total, 0);
    const totalGoodsValue = goodsRows.reduce((s, r) => s + r.total * r.value, 0);

    const renderItemCards = (rows: Array<MarsMarketItem & { cargo: number; depot: number; total: number }>, emptyMsg: string) => {
      if (rows.length === 0) {
        return `<p style="color: #94a3b8; font-style: italic; margin: 18px 0; text-align: center;">${emptyMsg}</p>`;
      }
      return `<div style="display: flex; flex-direction: column; gap: 10px; margin: 12px 0;">` + rows.map(r => {
        const itemIconHtml = r.isWater
          ? icon('droplet', '', 16)
          : (r.isProduct ? itemDisplayIcon(r.key, 16) : oreIcon(r.key, 16));
        return `
          <div class="market-ore-card" data-key="${r.key}" style="background: #121417; border: 1px solid rgba(255, 255, 255, 0.1); box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35); padding: 10px 14px; border-radius: 10px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="font-weight: 700; color: #f8fafc; font-size: 13.5px; display: inline-flex; align-items: center; gap: 6px; min-width: 140px; flex-shrink: 0;">${itemIconHtml} ${r.name}</span>
                <span style="background: rgba(16, 185, 129, 0.15); padding: 2px 8px; border-radius: 6px; font-size: 11px; color: #10b981; font-weight: 700; width: 44px; min-width: 44px; text-align: center; justify-content: center; display: inline-flex; flex-shrink: 0;">${r.total}x</span>
                <span style="font-size: 11px; color: #94a3b8; min-width: 75px; font-variant-numeric: tabular-nums; flex-shrink: 0;">(€${r.value.toLocaleString('de-DE')}/Stk)</span>
              </div>
              <div style="display: flex; align-items: center; gap: 4px;">
                <strong class="ore-subtotal" id="mars-subtotal-${r.key}" style="color: #fbbf24; font-size: 13.5px; font-weight: 800;">€${(r.value * r.total).toLocaleString('de-DE')}</strong>
              </div>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; background: rgba(0,0,0,0.3); padding: 8px 12px; border-radius: 10px; flex-wrap: nowrap;">
              <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                <span style="font-size: 11.5px; color: #94a3b8; font-weight: 700; margin-right: 2px;">Menge:</span>

                <button class="btn-mars-qty-step btn-3d-secondary" data-key="${r.key}" data-step="-1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">-</button>

                <input type="number" class="input-mars-qty" id="mars-qty-input-${r.key}" data-key="${r.key}" data-unit-val="${r.value}" data-max="${r.total}" min="1" max="${r.total}" value="${r.total}" style="
                  width: 50px; height: 32px; padding: 0 4px; box-sizing: border-box;
                  background: #121417; border: 1px solid rgba(255,255,255,0.1); border-radius: 8px;
                  color: #f8fafc; text-align: center; font-weight: 800; font-size: 13px;
                  display: inline-flex; align-items: center; justify-content: center;
                  outline: none; line-height: 30px;
                ">

                <button class="btn-mars-qty-step btn-3d-secondary" data-key="${r.key}" data-step="1" style="
                  width: 32px; height: 32px; padding: 0; box-sizing: border-box;
                  display: inline-flex; align-items: center; justify-content: center;
                  font-size: 17px; font-weight: 800; border-radius: 8px; line-height: 1;
                ">+</button>

                <button class="btn-mars-qty-quick btn-3d-secondary" data-key="${r.key}" data-set="1" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">1x</button>
                <button class="btn-mars-qty-quick btn-action" data-key="${r.key}" data-set="${r.total}" style="
                  height: 32px; padding: 0 10px; box-sizing: border-box;
                  font-size: 11.5px; font-weight: 700; border-radius: 8px;
                  display: inline-flex; align-items: center; justify-content: center; line-height: 1;
                ">Alle (${r.total})</button>
              </div>

              <button class="btn-mars-sell-custom btn-buy" data-key="${r.key}" style="
                width: 105px; min-width: 105px; flex-shrink: 0;
                height: 32px; padding: 0 8px; box-sizing: border-box;
                font-size: 11.5px; font-weight: 800; white-space: nowrap;
                display: inline-flex; align-items: center; justify-content: center; gap: 5px;
              ">
                ${icon('coins', '', 14)}
                <span id="mars-btn-sell-text-${r.key}">Verkaufen</span>
              </button>
            </div>
          </div>
        `;
      }).join('') + '</div>';
    };

    const marketTabs = [
      { id: 'ores', label: 'Erze', icon: 'gem', count: totalOreCount, val: totalOreValue },
      { id: 'goods', label: 'Waren', icon: 'factory', count: totalGoodsCount, val: totalGoodsValue }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${marketTabs.map(t => `
          <button type="button" class="register-tab mars-market-tab ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">
            ${icon(t.icon, '', 14)}
            <span>${t.label}</span>
            <span class="tab-badge">${t.count}x · €${t.val.toLocaleString('de-DE')}</span>
          </button>
        `).join('')}
      </div>
    `;

    const activeTabContentHtml = activeTab === 'ores' ? `
      <div class="register-tab-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px;">
          <strong style="color: var(--modal-accent, #10B981); font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('gem', '', 15)} ERZE (${totalOreCount} Erze verfügbar)
          </strong>
          <strong style="color: #fbbf24; font-size: 14px; font-weight: 800;">Gesamtwert: €${totalOreValue.toLocaleString('de-DE')}</strong>
        </div>
        ${renderItemCards(oreRows, 'Keine Mars-Erze im Frachtraum oder Mars-Depot vorhanden. Baue Erze im Schacht ab!')}
      </div>
    ` : `
      <div class="register-tab-panel">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong style="color: var(--modal-accent, #10B981); font-size: 13px; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('factory', '', 15)} WAREN (${totalGoodsCount} Waren verfügbar)
          </strong>
          <span style="color: #fbbf24; font-size: 14px; font-weight: 800;">Warenwert: €${totalGoodsValue.toLocaleString('de-DE')}</span>
        </div>
        ${renderItemCards(goodsRows, 'Keine Mars-Waren oder Proben auf Lager. Verarbeite Erze im Verarbeitungswerk!')}
      </div>
    `;

    const content = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding-bottom: 54px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        ${activeTabContentHtml}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('coins', '', 18)}
        <span>MARS-BÖRSE</span>
      </div>
    `, content);

    const list = activeTab === 'ores' ? oreDefs : productDefs;
    const activeCount = activeTab === 'ores' ? totalOreCount : totalGoodsCount;
    const activeValue = activeTab === 'ores' ? totalOreValue : totalGoodsValue;

    const triggerSellAll = () => {
      let sum = 0;
      let count = 0;
      list.forEach(item => {
        const res = sellItems(item, 999999);
        sum += res.revenue;
        count += res.sold;
      });
      if (sum > 0) {
        if (typeof soundFx.playCashCascade === 'function') soundFx.playCashCascade(count);
        else soundFx.playPurchase();
        this.scene.hud?.update?.(true);
        this.openMarsMarketModal(activeTab);
      }
    };

    // Floating Action Button exakt wie auf der Erde
    if (typeof (this as any).setFloatingAction === 'function') {
      (this as any).setFloatingAction(`
        <button id="btn-mars-sell-all" class="btn-buy btn-flyover" style="gap: 6px;" ${activeCount > 0 ? '' : 'disabled'}>
          ${icon('coins', '', 14)}
          <span>Alle ${activeTab === 'ores' ? 'Erze' : 'Erzeugnisse'} verkaufen (${activeCount}${activeCount > 0 ? ` · €${activeValue.toLocaleString('de-DE')}` : ''})</span>
        </button>
      `, (container: HTMLElement) => {
        const btn = container.querySelector<HTMLElement>('#btn-mars-sell-all');
        if (btn) {
          btn.onclick = (e: MouseEvent) => {
            e.stopPropagation();
            triggerSellAll();
          };
        }
      });
    } else {
      document.getElementById('btn-mars-sell-all')?.addEventListener('click', triggerSellAll);
    }

    const host = this.modalBodyEl || (typeof document !== 'undefined' ? document : null);
    host?.querySelectorAll?.<HTMLElement>('.mars-market-tab')?.forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        soundFx.playClick?.();
        this.openMarsMarketModal(btn.dataset.tab || null);
      };
    });

    const updateQty = (key: string, newQty: string | number) => {
      const input = document.getElementById(`mars-qty-input-${key}`) as HTMLInputElement | null;
      const subtotalEl = document.getElementById(`mars-subtotal-${key}`);
      if (!input || !subtotalEl) return;
      const max = parseInt(input.getAttribute('data-max') || '1', 10) || 1;
      const val = parseInt(input.getAttribute('data-unit-val') || '0', 10) || 0;
      const clamped = Math.max(1, Math.min(max, parseInt(String(newQty), 10) || 1));
      input.value = String(clamped);
      subtotalEl.innerText = `€${(clamped * val).toLocaleString('de-DE')}`;
    };

    host?.querySelectorAll?.<HTMLElement>('.btn-mars-qty-step')?.forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-key');
        const step = parseInt(btn.getAttribute('data-step') || '0', 10);
        if (!key) return;
        const input = document.getElementById(`mars-qty-input-${key}`) as HTMLInputElement | null;
        if (!input) return;
        updateQty(key, (parseInt(input.value, 10) || 1) + step);
      };
    });

    host?.querySelectorAll?.<HTMLElement>('.btn-mars-qty-quick')?.forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-key');
        const target = btn.getAttribute('data-set');
        if (key && target) updateQty(key, target);
      };
    });

    host?.querySelectorAll?.<HTMLInputElement>('.input-mars-qty')?.forEach(input => {
      input.oninput = () => {
        const key = input.getAttribute('data-key');
        if (key) updateQty(key, input.value);
      };
    });

    host?.querySelectorAll?.<HTMLElement>('.btn-mars-sell-custom')?.forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = btn.getAttribute('data-key');
        const item = list.find(i => i.key === key);
        if (!item || !key) return;
        const input = document.getElementById(`mars-qty-input-${key}`) as HTMLInputElement | null;
        const qty = Math.max(1, parseInt(input?.value || '1', 10) || 1);
        const res = sellItems(item, qty);
        if (res.revenue > 0) {
          if (typeof soundFx.playCashCascade === 'function') soundFx.playCashCascade(res.sold);
          else soundFx.playPurchase();
          this.scene.hud?.update?.(true);
          this.openMarsMarketModal(activeTab);
        }
      };
    });
  }

  // =========================================================
  // MARS-VEREDELUNGSWERK: 1. ERZ-VEREDELUNG & 2. BAUTEIL-SYNTHESE
  // =========================================================
  openMarsFactoryModal() {
    if (this.marsFactoryBuilt === false) {
      this.renderMarsBuildPlotModal({
        title: 'BAUPLATZ: VERARBEITUNGSWERK',
        iconName: 'factory',
        heading: 'Fusions-Verarbeitungswerk',
        stepLabel: 'Kolonie-Schritt 2/4',
        desc: 'Autarke Mars-Verarbeitungsanlage für Basalt, Andesit, Olivin, Karbonat und Mars-Bauteile. Schaltet danach den Bauplatz für das Mars-Labor frei.',
        costCash: 380000,
        costComps: [
          { key: 'titan_bolt', count: 3 },
          { key: 'plasma_regulator', count: 2 },
          { key: 'quantum_core', count: 1 }
        ],
        btnId: 'btn-build-mars-factory',
        btnLabel: 'Verarbeitungswerk bauen',
        onBuilt: () => {
          this.marsFactoryBuilt = true;
          this.openMarsFactoryModal();
        }
      });
      return;
    }
    this.isMarsFactoryModalOpen = true;
    this.activeMarsFactoryTab = this.activeMarsFactoryTab || 'refine';
    this.processMarsFactory(Date.now());

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('cpu', '', 18)}
        <span>MARS-FABRIK: LASER-VERARBEITUNG &amp; FUSION</span>
      </div>
    `, `<div id="mars-factory-modal-container"></div>`, 760);

    this.renderMarsFactoryModalBody();

    if (this.marsFactoryUiInterval) clearInterval(this.marsFactoryUiInterval);
    this.marsFactoryUiInterval = setInterval(() => {
      if (!this.isMarsFactoryModalOpen) {
        if (this.marsFactoryUiInterval) clearInterval(this.marsFactoryUiInterval);
        this.marsFactoryUiInterval = null;
        stopEuvLaserRenderer(this as any);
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

  getAvailableMarsMaterial(key: string): number {
    const inCargo = ((this.player.cargo || []) as string[]).filter(item => item === key).length;
    if ((MARS_REFINED_ORES as Record<string, any>)[key]) {
      return inCargo + (this.marsDepotProducts?.[key] || 0) + (this.marsFactory?.output?.[key] || 0) + (this.player.factoryProducts?.[key] || 0);
    }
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
      if (this.marsDepotProducts?.[key]) {
        const depotTake = Math.min(needed, this.marsDepotProducts[key]);
        this.marsDepotProducts[key] -= depotTake;
        needed -= depotTake;
      }
      if (needed > 0 && this.marsFactory?.output?.[key]) {
        const outputTake = Math.min(needed, this.marsFactory.output[key]);
        this.marsFactory.output[key] -= outputTake;
        needed -= outputTake;
      }
      if (needed > 0 && this.player.factoryProducts?.[key]) {
        const playerTake = Math.min(needed, this.player.factoryProducts[key]);
        this.player.factoryProducts[key] -= playerTake;
      }
    }
  }

  buyMarsFactorySlot(line: string) {
    const isSmelt = line === 'smelt';
    const key = isSmelt ? 'smeltSlots' : 'craftSlots';
    const current = Math.max(1, Math.min(3, Number(this.marsFactory[key]) || 1));
    const next = MARS_FACTORY_SLOT_UPGRADES[isSmelt ? 'smelt' : 'craft'].find(item => item.slot === current + 1);
    if (!next) return;
    const cashCost = next.costCash ?? next.cost;
    if (this.player.cash < cashCost) return;
    for (const [compKey, compCount] of Object.entries(next.costComp || {})) {
      if (this.getAvailableCompCount(compKey) < compCount) return;
    }
    this.player.cash -= cashCost;
    for (const [compKey, compCount] of Object.entries(next.costComp || {})) {
      this.consumeComponent(compKey, compCount);
    }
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
        const ring = document.getElementById(`mars-${line}-ring-${i}`);
        if (!job) {
          if (timer) timer.textContent = '--:--';
          if (ring) ring.style.setProperty('--pct', '0%');
          continue;
        }
        const pct = Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100)));
        if (timer) timer.textContent = this.formatRefineryClock(job.remainingMs);
        if (ring) ring.style.setProperty('--pct', `${pct}%`);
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
          this.marsFactory.batchCompletedMs = (this.marsFactory.batchCompletedMs || 0) + Math.max(0, Number(completed.durationMs) || 0);
          if (type === 'refine') {
            if (!this.marsDepotProducts) this.marsDepotProducts = {};
            this.marsDepotProducts[completed.productKey] = (this.marsDepotProducts[completed.productKey] || 0) + 1;
          } else if (completed.productKey === 'xeno_driller') {
            this.player.alienDrillerUnlocked = true;
            this.player.setAlienDrillerActive?.(true);
            soundFx.playPurchase();
            this.scene?.hud?.showToast?.(
              '🛸 FORTSCHRITTLICHE XENO-FRÄSE FERTIGGESTELLT & AKTIVIERT! Fahrzeugwechsel ab sofort jederzeit im Hangar (Erde & Mars).',
              'success'
            );
            this.scene?.events?.emit?.('player_updated');
          } else {
            if (!this.player.components) this.player.components = {};
            this.player.components[completed.productKey] = (this.player.components[completed.productKey] || 0) + 1;
          }
          if (completed.productKey !== 'xeno_driller') {
            this.player.discoverProduct?.(completed.productKey);
            this.scene?.events?.emit?.(type === 'refine' ? 'item_refined' : 'item_crafted', completed.productKey);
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
    if (this.marsFactory.queue.length === 0) {
      this.marsFactory.batchCompletedMs = 0;
    }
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

  renderMarsFactoryLine(type: 'refine' | 'synthesize', catalog: Record<string, any>, isRefine: boolean) {
    const slots = Math.max(1, Math.min(3, this.marsFactory[isRefine ? 'smeltSlots' : 'craftSlots'] || 1));
    const queue = (this.marsFactory.queue as MarsFactoryJob[]).filter(job => job.type === type);
    const slotKey = isRefine ? 'smelt' : 'craft';
    const nextSlot = MARS_FACTORY_SLOT_UPGRADES[slotKey].find(item => item.slot === slots + 1);
    const nextSlotCash = nextSlot ? (nextSlot.costCash ?? nextSlot.cost) : 0;
    const nextSlotCompEntries = nextSlot ? Object.entries(nextSlot.costComp || {}) : [];
    const canAffordNextSlot = !!nextSlot && this.player.cash >= nextSlotCash && nextSlotCompEntries.every(([compKey, compCount]) => this.getAvailableCompCount(compKey) >= compCount);
    const nextSlotCompText = nextSlotCompEntries.map(([compKey, compCount]) => {
      const compName = (MARS_FACTORY_PRODUCTS as Record<string, any>)[compKey]?.name || compKey;
      return `${compCount}× ${compName}`;
    }).join(', ');
    const prefix = isRefine ? 'smelt' : 'craft';
    const tagPrefix = isRefine ? 'L' : 'S';
    const lineTitle = isRefine ? 'Laser-Verarbeitung' : 'Synthese';
    const lineIcon = isRefine ? 'sparkles' : 'cpu';
    const active = queue.length > 0;
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const countDigits = String(Math.min(99, queue.length)).padStart(2, '0');

    const baysHtml = Array.from({ length: 3 }, (_, index) => {
      if (index < slots) {
        const job = queue[index];
        const pct = job ? Math.min(100, Math.max(0, Math.round(((job.durationMs - job.remainingMs) / job.durationMs) * 100))) : 0;
        const jobCatalogEntry = job ? (catalog[job.productId || ''] || catalog[job.productKey || '']) : null;
        const jobDisplayName = job?.productKey === 'xeno_driller'
          ? 'Xeno-Fräse'
          : (jobCatalogEntry && typeof jobCatalogEntry.name === 'string'
            ? jobCatalogEntry.name
            : (isRefine ? 'Verarbeitung' : 'Synthese'));
        return `
          <div class="skf-chamber is-mars ${job ? (isRefine ? 'active is-laser-active' : 'active is-synth-active') : ''}">
            ${job && !isRefine ? `<span class="skf-chamber-gear is-mars" aria-hidden="true">${icon('cog', 'skf-spin-gear', 12)}</span>` : ''}
            <span class="skf-slot-tag">${tagPrefix}-0${index + 1}</span>
            <span id="mars-${prefix}-timer-${index}" class="skf-nixie-timer is-mars">${job ? this.formatRefineryClock(job.remainingMs) : '--:--'}</span>
            <div id="mars-${prefix}-ring-${index}" class="skf-crucible-ring is-mars ${isRefine ? 'is-laser' : 'is-synth'}" style="--pct: ${pct}%;">
              <div class="skf-crucible-core is-mars">
                ${job ? itemDisplayIcon(jobCatalogEntry ? job.productKey : '', 19) : `<span class="skf-chamber-idle-icon is-mars">${icon(lineIcon, '', 14)}</span>`}
              </div>
            </div>
            <span class="skf-slot-label">${job ? escapeHtml(jobDisplayName) : 'Bereit'}</span>
          </div>`;
      }

      if (index === slots && nextSlot) {
        const slotTitle = `${nextSlot.desc}${nextSlotCompText ? ` (Benötigt: ${nextSlotCompText})` : ''}`;
        return `
          <div class="skf-build-pad is-next is-mars">
            <span class="skf-pad-hole tl" aria-hidden="true"></span>
            <span class="skf-pad-hole tr" aria-hidden="true"></span>
            <span class="skf-pad-hole bl" aria-hidden="true"></span>
            <span class="skf-pad-hole br" aria-hidden="true"></span>
            <span class="skf-slot-tag">${tagPrefix}-0${index + 1}</span>
            <span class="skf-pad-caption">Bauplatz</span>
            <button type="button" class="skf-btn skf-pad-btn is-mars mars-buy-slot" data-line="${slotKey}" ${canAffordNextSlot ? '' : 'disabled'} title="${escapeHtml(slotTitle)}">
              <span class="skf-btn-label">${icon('plus', '', 11)} Bauen</span>
              <span class="skf-btn-price">€${nextSlotCash.toLocaleString('de-DE')}${nextSlotCompText ? ' +' : ''}</span>
            </button>
          </div>`;
      }

      return `
        <div class="skf-build-pad is-empty is-mars" aria-label="Leerer Bauplatz ${tagPrefix}-0${index + 1}">
          <span class="skf-pad-hole tl" aria-hidden="true"></span>
          <span class="skf-pad-hole tr" aria-hidden="true"></span>
          <span class="skf-pad-hole bl" aria-hidden="true"></span>
          <span class="skf-pad-hole br" aria-hidden="true"></span>
          <span class="skf-slot-tag">${tagPrefix}-0${index + 1}</span>
          <span class="skf-pad-cross" aria-hidden="true"></span>
          <span class="skf-pad-caption">Bauplatz</span>
        </div>`;
    }).join('');

    return `
      <div class="skf-faceplate is-mars ${active ? (isRefine ? 'is-running is-laser-running' : 'is-running is-synth-running') : ''}">
        <span class="skf-rivet tl" aria-hidden="true"></span>
        <span class="skf-rivet tr" aria-hidden="true"></span>
        <span class="skf-rivet bl" aria-hidden="true"></span>
        <span class="skf-rivet br" aria-hidden="true"></span>

        <div class="skf-panel-head">
          <div class="skf-head-left">
            <span class="skf-title-icon is-mars ${active ? (isRefine ? 'is-laser-active' : 'is-synth-active') : ''}">${icon(lineIcon, !isRefine && active ? 'skf-spin-gear' : '', 13)}</span>
            <span class="skf-plaque-title">${lineTitle}</span>
            <span class="skf-badge-plaque is-mars">LVL ${tier}</span>
            <span class="skf-pilot-lamp is-mars ${active ? 'is-on' : ''}" title="${active ? 'Anlage aktiv' : 'Anlage im Leerlauf'}" aria-hidden="true"></span>
            ${tierData.speedBonus > 0 ? `<span class="skf-badge-plaque skf-speed-badge is-mars" title="Verarbeitungstempo">${icon('clock', '', 10)} -${tierData.speedBonus}%</span>` : ''}
          </div>
          <div class="skf-head-right">
            <div class="skf-readout-pill is-mars" title="Aktive &amp; wartende Aufträge: ${queue.length}">
              <span class="skf-readout-caption">STK</span>
              <span class="skf-readout-val">${countDigits}</span>
            </div>
          </div>
        </div>

        <div class="skf-chambers-grid">${baysHtml}</div>
      </div>`;
  }

  renderMarsFactoryRecipes(type: 'refine' | 'synthesize', catalog: Record<string, any>, isRefine: boolean) {
    const oreDataMap = ORE_DATA as Record<string, any>;
    const marsRefinedMap = MARS_REFINED_ORES as Record<string, any>;
    const accent = isRefine ? '168, 85, 247' : '56, 189, 248';
    const lineIcon = isRefine ? 'sparkles' : 'cpu';
    const slots = Math.max(1, Math.min(3, this.marsFactory[isRefine ? 'smeltSlots' : 'craftSlots'] || 1));
    const queue = (this.marsFactory.queue as MarsFactoryJob[]).filter(job => job.type === type);
    const remainingQueue = Math.max(0, queue.length - slots);
    const totalMs = queue.reduce((sum, job, index) => sum + (index < slots ? job.remainingMs : job.durationMs), 0);

    const queueNotice = remainingQueue > 0
      ? `<div style="font-size:10.5px;color:#94a3b8;background:rgba(15,23,42,.6);border:1px dashed rgba(148,163,184,.22);border-radius:6px;padding:6px 10px;display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;"><span style="display:inline-flex;align-items:center;gap:5px;">${icon('list-ordered', '', 12)} +${remainingQueue} weitere in Warteschlange</span><span style="font-family:var(--font-mono);font-size:10px;color:#38bdf8;">Restzeit: ${this.formatRefineryClock(totalMs)}</span></div>`
      : '';

    let totalRefineCraftable = 0;
    const recipeRows = Object.values(catalog).map(item => {
      const entries = Object.entries(item.recipe as Record<string, number>);
      let maxCraftable = Infinity;
      const ingredientBadges = entries.map(([key, count]) => {
        const have = this.getAvailableMarsMaterial(key);
        maxCraftable = Math.min(maxCraftable, Math.floor(have / Math.max(1, count)));
        const name = isRefine ? (oreDataMap[key]?.name || key) : (marsRefinedMap[key]?.name || key);
        const met = have >= count;
        return `<span data-comp-info="${escapeHtml(key)}" title="Tippen für Herkunft &amp; Rezept" style="background:${met ? 'rgba(192,132,252,.12)' : 'rgba(239,68,68,.12)'};border:1px solid ${met ? 'rgba(192,132,252,.35)' : 'rgba(239,68,68,.35)'};color:${met ? '#c084fc' : '#f87171'};font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:4px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${count}x ${escapeHtml(name)} <span style="font-size:9.5px;opacity:.85;">(${have}/${count})</span></span>`;
      }).join('');
      if (!Number.isFinite(maxCraftable) || maxCraftable < 0) maxCraftable = 0;
      if (isRefine) totalRefineCraftable += maxCraftable;
      const enough = maxCraftable >= 1;
      const dur = ((item.durationSec || (isRefine ? 10 : 14)) * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier || 1)).toFixed(1);
      return `
        <div class="skf-euv-recipe-row" style="opacity:${enough ? '1' : '.86'};">
          <div style="display:flex;align-items:center;gap:9px;min-width:170px;flex:1 1 170px;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;background:rgba(${accent},.14);border:1px solid rgba(${accent},.32);border-radius:6px;flex-shrink:0;color:${isRefine ? '#c084fc' : '#38bdf8'};">${icon(item.iconName || lineIcon, '', 16)}</span>
            <div style="min-width:0;">
              <strong style="color:#f8fafc;font-size:12.5px;line-height:1.2;display:block;">${escapeHtml(item.name)}</strong>
              <span style="font-family:var(--font-mono);font-size:9.5px;color:#94a3b8;display:inline-flex;align-items:center;gap:3px;">${icon('clock', '', 9)} ${dur}s</span>
            </div>
          </div>
          <div style="flex:1 1 150px;min-width:0;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">${ingredientBadges}</div>
          <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;margin-left:auto;">
            <button type="button" class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${escapeHtml(item.id)}" data-count="1" ${enough ? '' : 'disabled'} style="height:30px;padding:0 10px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:4px;">+1</button>
            <button type="button" class="btn-buy btn-sm mars-enqueue" data-type="${type}" data-key="${escapeHtml(item.id)}" data-count="${Math.max(1, maxCraftable)}" ${enough ? '' : 'disabled'} style="height:30px;padding:0 10px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:4px;">Alle${maxCraftable > 0 ? ` (${maxCraftable})` : ''}</button>
          </div>
        </div>`;
    }).join('');

    const refineAllBtnHtml = isRefine ? `
      <button type="button" id="btn-mars-refine-all" class="refinery-smelt-all-btn ${totalRefineCraftable > 0 ? '' : 'is-locked'}" ${totalRefineCraftable > 0 ? '' : 'disabled'} style="margin-bottom:8px;">
        ${totalRefineCraftable > 0
          ? `${icon('sparkles', '', 13)}<span>Alle Mars-Erze verarbeiten (${totalRefineCraftable})</span>`
          : `${icon('sparkles', '', 13)}<span>Keine Mars-Erze zur Verarbeitung verfügbar</span>`}
      </button>
    ` : '';

    let xenoSynthRowHtml = '';
    if (!isRefine && this.player?.alienBlueprintResearched && !this.player?.alienDrillerUnlocked) {
      const p = this.player;
      const xenoInQueue = queue.some(j => j.productKey === 'xeno_driller');
      const xenoBuildCash = 2500000;
      const xenoBuildQCoreNeed = 3;
      const xenoBuildPlasmaNeed = 3;
      const xenoBuildMarsCoreNeed = 2;
      const xenoBuildWaterNeed = 3;
      const haveQCore = this.getAvailableCompCount('quantum_core');
      const havePlasma = this.getAvailableCompCount('plasma_regulator');
      const haveMarsCore = this.getAvailableCompCount('mars_plasma_core');
      const haveWater = (p?.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
      const canCraftXeno = !xenoInQueue
        && (p?.cash || 0) >= xenoBuildCash
        && haveQCore >= xenoBuildQCoreNeed
        && havePlasma >= xenoBuildPlasmaNeed
        && haveMarsCore >= xenoBuildMarsCoreNeed
        && haveWater >= xenoBuildWaterNeed;
      const xenoDur = (30 * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier || 1)).toFixed(1);
      const mkBadge = (label: string, met: boolean, compInfo: string) =>
        `<span data-comp-info="${compInfo}" title="Tippen für Herkunft &amp; Rezept" style="background:${met ? 'rgba(192,132,252,.12)' : 'rgba(239,68,68,.12)'};border:1px solid ${met ? 'rgba(192,132,252,.35)' : 'rgba(239,68,68,.35)'};color:${met ? '#c084fc' : '#f87171'};font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:4px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${label}</span>`;
      const cashMet = (p?.cash || 0) >= xenoBuildCash;
      const cashBadge = `<span style="background:${cashMet ? 'rgba(251,191,36,.12)' : 'rgba(239,68,68,.12)'};border:1px solid ${cashMet ? 'rgba(251,191,36,.35)' : 'rgba(239,68,68,.35)'};color:${cashMet ? '#fbbf24' : '#f87171'};font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:4px;display:inline-flex;align-items:center;gap:4px;white-space:nowrap;">${icon('coins', '', 11)} €${xenoBuildCash.toLocaleString('de-DE')}</span>`;
      xenoSynthRowHtml = `
        <div class="skf-euv-recipe-row" style="border-color: rgba(16, 185, 129, 0.45); background: rgba(6, 78, 59, 0.16); opacity:${canCraftXeno || xenoInQueue ? '1' : '.88'};">
          <div style="display:flex;align-items:center;gap:9px;min-width:170px;flex:1 1 170px;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;background:rgba(16,185,129,.18);border:1px solid rgba(16,185,129,.42);border-radius:6px;flex-shrink:0;color:#34d399;">${icon('sparkles', '', 16)}</span>
            <div style="min-width:0;">
              <strong style="color:#34d399;font-size:12.5px;line-height:1.2;display:block;">Fortschrittliche Xeno-Fräse</strong>
              <span style="font-family:var(--font-mono);font-size:9.5px;color:#94a3b8;display:inline-flex;align-items:center;gap:3px;">${icon('clock', '', 9)} ${xenoDur}s · 3-Reihen-Laser</span>
            </div>
          </div>
          <div style="flex:1 1 180px;min-width:0;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
            ${cashBadge}
            ${mkBadge(`${xenoBuildQCoreNeed}x Quanten-Kern <span style="font-size:9.5px;opacity:.85;">(${haveQCore}/${xenoBuildQCoreNeed})</span>`, haveQCore >= xenoBuildQCoreNeed, 'quantum_core')}
            ${mkBadge(`${xenoBuildPlasmaNeed}x Plasma-Injektor <span style="font-size:9.5px;opacity:.85;">(${havePlasma}/${xenoBuildPlasmaNeed})</span>`, havePlasma >= xenoBuildPlasmaNeed, 'plasma_regulator')}
            ${mkBadge(`${xenoBuildMarsCoreNeed}x Ares-Singularitätskern <span style="font-size:9.5px;opacity:.85;">(${haveMarsCore}/${xenoBuildMarsCoreNeed})</span>`, haveMarsCore >= xenoBuildMarsCoreNeed, 'mars_plasma_core')}
            ${mkBadge(`${xenoBuildWaterNeed}x UR-Wasserprobe <span style="font-size:9.5px;opacity:.85;">(${haveWater}/${xenoBuildWaterNeed})</span>`, haveWater >= xenoBuildWaterNeed, 'tile_mars_water_sample')}
          </div>
          <div style="width:116px;min-width:116px;flex-shrink:0;display:flex;justify-content:flex-end;margin-left:auto;">
            <button id="btn-build-xeno-factory" class="btn-buy btn-sm" ${canCraftXeno ? '' : 'disabled'} style="width:100%;height:30px;padding:0 8px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:5px;">${icon('cpu', '', 12)} ${xenoInQueue ? 'In Arbeit…' : 'Synthese'}</button>
          </div>
        </div>`;
    }

    return `${queueNotice}${refineAllBtnHtml}<div style="display:flex;flex-direction:column;gap:6px;">${xenoSynthRowHtml}${recipeRows}</div>`;
  }

  renderMarsFactoryModalBody() {
    const container = document.getElementById('mars-factory-modal-container');
    if (!container) return;
    const prevCanvas = container.querySelector<HTMLCanvasElement>('#mars-euv-canvas');
    const tier = this.marsFactory.machineTier || 1;
    const tierData = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier) || MARS_FACTORY_MACHINE_TIERS[0];
    const nextTier = MARS_FACTORY_MACHINE_TIERS.find(item => item.tier === tier + 1);
    const outputUnits = Object.values((this.marsFactory.output || {}) as Record<string, number>).reduce((sum, count) => sum + count, 0);
    const activeTotal = (this.marsFactory.queue || []).length;
    const activeTab = this.activeMarsFactoryTab === 'synthesize' ? 'synthesize' : 'refine';

    const refineReadyCount = Object.values(MARS_REFINED_ORES).filter((item: any) =>
      Object.entries(item.recipe as Record<string, number>).every(([k, c]) => this.getAvailableMarsMaterial(k) >= c)
    ).length;
    const synthReadyCount = Object.values(MARS_FACTORY_PRODUCTS).filter((item: any) =>
      Object.entries(item.recipe as Record<string, number>).every(([k, c]) => this.getAvailableMarsMaterial(k) >= c)
    ).length;

    const canAffordNextTier = !!nextTier && this.player.cash >= nextTier.costCash;

    const fusionDockHtml = `
      <div class="skf-burner-dock is-mars ${activeTotal > 0 ? 'is-running' : ''}">
        <span class="skf-rivet tl" aria-hidden="true"></span>
        <span class="skf-rivet tr" aria-hidden="true"></span>
        <span class="skf-rivet bl" aria-hidden="true"></span>
        <span class="skf-rivet br" aria-hidden="true"></span>

        <div class="skf-pipe-bridge is-top is-mars ${activeTotal > 0 ? 'is-pressurized' : ''}" aria-hidden="true">
          <span class="skf-cable-socket left"></span>
          <span class="skf-cable-bundle">
            <span class="skf-cable-wire is-red"></span>
            <span class="skf-cable-wire is-yellow"></span>
            <span class="skf-cable-wire is-blue"></span>
          </span>
          <span class="skf-cable-socket right"></span>
        </div>
        <div class="skf-pipe-bridge is-bottom is-mars ${activeTotal > 0 ? 'is-pressurized' : ''}" aria-hidden="true">
          <span class="skf-cable-socket left"></span>
          <span class="skf-cable-bundle">
            <span class="skf-cable-wire is-red"></span>
            <span class="skf-cable-wire is-yellow"></span>
            <span class="skf-cable-wire is-blue"></span>
          </span>
          <span class="skf-cable-socket right"></span>
        </div>

        <div class="skf-dock-header">
          <span class="skf-plaque-title">${icon('zap', '', 13)} Fusionsreaktor</span>
          <span class="skf-dock-status is-fusion">
            <span class="skf-led is-green ${activeTotal > 0 ? 'is-blink' : ''}"></span>
            AUTARK
          </span>
        </div>

        <div class="skf-euv-viewport">
          <span class="skf-win-bolt tl" aria-hidden="true"></span>
          <span class="skf-win-bolt tr" aria-hidden="true"></span>
          <span class="skf-win-bolt bl" aria-hidden="true"></span>
          <span class="skf-win-bolt br" aria-hidden="true"></span>
          <div class="skf-euv-glass-pane">
            <canvas id="mars-euv-canvas" width="220" height="106"></canvas>
            <div class="skf-euv-glass-glare" aria-hidden="true"></div>
          </div>
        </div>

        <div class="skf-euv-telemetry">
          <div class="skf-euv-metric">
            <div class="skf-euv-metric-k">Energie</div>
            <div class="skf-euv-metric-v" style="color:#34d399;">100%</div>
          </div>
          <div class="skf-euv-metric">
            <div class="skf-euv-metric-k">Vakuum</div>
            <div class="skf-euv-metric-v">10⁻⁸ bar</div>
          </div>
          <div class="skf-euv-metric">
            <div class="skf-euv-metric-k">Anlage</div>
            <div class="skf-euv-metric-v" style="color:${activeTotal > 0 ? '#c084fc' : '#38bdf8'};">Lvl ${tier}/5</div>
          </div>
        </div>

        <div class="skf-mars-upgrade-plate">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;font-family:var(--font-mono);">
            <span style="color:#94a3b8;font-weight:700;text-transform:uppercase;">Stufe ${tier}</span>
            <span style="color:#34d399;font-weight:800;">-${tierData.speedBonus}% Zeit</span>
          </div>
          ${nextTier
            ? `<button type="button" id="btn-upgrade-mars-machine" class="skf-btn ${canAffordNextTier ? 'is-mars-primary' : ''} skf-dock-btn" ${canAffordNextTier ? '' : 'disabled'} title="${escapeHtml(nextTier.desc)}">${icon('chevrons-up', '', 12)} Ausbau Lvl ${nextTier.tier} · €${nextTier.costCash.toLocaleString('de-DE')}</button>`
            : `<div class="skf-badge-plaque is-ok" style="text-align:center;padding:5px 8px;">MAX AUSBAU (-${tierData.speedBonus}%)</div>`
          }
        </div>
      </div>
    `;

    const p = this.player;
    const xenoResearched = !!p?.alienBlueprintResearched;
    const xenoBuilt = !!p?.alienDrillerUnlocked;
    const xenoInQueue = ((this.marsFactory.queue || []) as MarsFactoryJob[]).some(j => j.productKey === 'xeno_driller');
    const xenoBuildCash = 2500000;
    const xenoBuildQCoreNeed = 3;
    const xenoBuildPlasmaNeed = 3;
    const xenoBuildMarsCoreNeed = 2;
    const xenoBuildWaterNeed = 3;
    const haveQCore = this.getAvailableCompCount('quantum_core');
    const havePlasma = this.getAvailableCompCount('plasma_regulator');
    const haveMarsCore = this.getAvailableCompCount('mars_plasma_core');
    const haveWater = (p?.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
    const canBuildXenoFactory = xenoResearched && !xenoBuilt && !xenoInQueue
      && (p?.cash || 0) >= xenoBuildCash
      && haveQCore >= xenoBuildQCoreNeed
      && havePlasma >= xenoBuildPlasmaNeed
      && haveMarsCore >= xenoBuildMarsCoreNeed
      && haveWater >= xenoBuildWaterNeed;
    const synthReadyWithXeno = synthReadyCount + (canBuildXenoFactory ? 1 : 0);

    container.innerHTML = `<div class="skf-euv-shell">
      ${outputUnits > 0 ? `<div class="skf-output-chute"><div class="skf-output-head"><span class="skf-output-title">${icon('check-circle', '', 14)} Verarbeitete Lagerware (${outputUnits})</span><button class="skf-btn is-mars-primary skf-head-btn" id="btn-collect-mars-output">${icon('warehouse', '', 12)} Ins Mars-Depot</button></div></div>` : ''}

      <!-- OBERER TEIL (SKEUOMORPH WIE AUF DER ERDE, MODERNES TITAN-DESIGN OHNE BRENNKAMMER) -->
      <div class="skf-deck is-mars">
        ${fusionDockHtml}
        <div class="skf-machines-stack">
          ${this.renderMarsFactoryLine('refine', MARS_REFINED_ORES, true)}
          ${this.renderMarsFactoryLine('synthesize', MARS_FACTORY_PRODUCTS, false)}
        </div>
      </div>

      <!-- UNTERER TEIL (NATIVES VEIN-REGISTER-MENÜ WIE AUF DER ERDE): ROHERZE VERARBEITEN | BAUTEIL-SYNTHESE -->
      <div class="register-tab-container refinery-register-wrap">
        <div class="register-tab-bar" role="tablist">
          <button type="button" role="tab" aria-selected="${activeTab === 'refine'}" class="register-tab mars-factory-tab ${activeTab === 'refine' ? 'active' : ''}" data-mars-tab="refine">
            ${icon('sparkles', '', 14)}
            <span>Roherze verarbeiten</span>
            ${refineReadyCount > 0 ? `<span class="tab-badge">${refineReadyCount} bereit</span>` : `<span class="tab-badge">${Object.keys(MARS_REFINED_ORES).length}</span>`}
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'synthesize'}" class="register-tab mars-factory-tab ${activeTab === 'synthesize' ? 'active' : ''}" data-mars-tab="synthesize">
            ${icon('cpu', '', 14)}
            <span>Bauteil-Synthese</span>
            ${synthReadyWithXeno > 0 ? `<span class="tab-badge">${synthReadyWithXeno} bereit</span>` : `<span class="tab-badge">${Object.keys(MARS_FACTORY_PRODUCTS).length + (xenoResearched && !xenoBuilt ? 1 : 0)}</span>`}
          </button>
        </div>
        <div class="register-tab-panel refinery-register-panel">
          ${activeTab === 'synthesize'
            ? this.renderMarsFactoryRecipes('synthesize', MARS_FACTORY_PRODUCTS, false)
            : this.renderMarsFactoryRecipes('refine', MARS_REFINED_ORES, true)}
        </div>
      </div>
    </div>`;

    const nextCanvas = container.querySelector<HTMLCanvasElement>('#mars-euv-canvas');
    if (prevCanvas && nextCanvas) {
      nextCanvas.replaceWith(prevCanvas);
    }
    refreshIcons(container);
    const activeCanvas = container.querySelector<HTMLCanvasElement>('#mars-euv-canvas');
    if (!prevCanvas) {
      startEuvLaserRenderer(this as any, activeCanvas);
    }

    container.querySelectorAll<HTMLElement>('.mars-factory-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.marsTab;
        if (nextTab && nextTab !== this.activeMarsFactoryTab) {
          this.activeMarsFactoryTab = nextTab;
          soundFx.playClick();
          this.renderMarsFactoryModalBody();
        }
      });
    });
    container.querySelector('#btn-build-xeno-factory')?.addEventListener('click', () => {
      if (!p?.alienBlueprintResearched || p.alienDrillerUnlocked) return;
      if (((this.marsFactory.queue || []) as MarsFactoryJob[]).some(j => j.productKey === 'xeno_driller')) return;
      if (p.cash < xenoBuildCash) return;
      if (this.getAvailableCompCount('quantum_core') < xenoBuildQCoreNeed) return;
      if (this.getAvailableCompCount('plasma_regulator') < xenoBuildPlasmaNeed) return;
      if (this.getAvailableCompCount('mars_plasma_core') < xenoBuildMarsCoreNeed) return;
      const curWater = (p.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
      if (curWater < xenoBuildWaterNeed) return;

      p.cash -= xenoBuildCash;
      this.consumeComponent('quantum_core', xenoBuildQCoreNeed);
      this.consumeComponent('plasma_regulator', xenoBuildPlasmaNeed);
      this.consumeComponent('mars_plasma_core', xenoBuildMarsCoreNeed);
      let remW = xenoBuildWaterNeed;
      if ((p.waterSamples || 0) > 0) {
        const take = Math.min(remW, p.waterSamples);
        p.waterSamples -= take;
        remW -= take;
      }
      if (remW > 0 && (this.marsDepotWaterSamples || 0) > 0) {
        const take = Math.min(remW, this.marsDepotWaterSamples);
        this.marsDepotWaterSamples -= take;
      }
      const durationMs = Math.max(1000, Math.round(30 * getMarsFactorySpeedMultiplier(this.marsFactory.machineTier || 1) * 1000));
      if (!Array.isArray(this.marsFactory.queue)) this.marsFactory.queue = [];
      if (this.marsFactory.queue.length === 0) this.marsFactory.batchCompletedMs = 0;
      this.marsFactory.queue.push({
        id: `mf_xeno_${Date.now()}`,
        type: 'synthesize',
        productId: 'xeno_driller',
        productKey: 'xeno_driller',
        name: 'Fortschrittliche Xeno-Fräse',
        durationMs,
        remainingMs: durationMs
      });
      soundFx.playSmelt();
      this.scene.events.emit('player_updated');
      this.renderMarsFactoryModalBody();
    });
    container.querySelector('#btn-upgrade-mars-machine')?.addEventListener('click', () => this.upgradeMarsFactoryMachine());
    container.querySelector('#btn-collect-mars-output')?.addEventListener('click', () => {
      if (!this.marsDepotProducts) this.marsDepotProducts = {};
      for (const [key, count] of Object.entries((this.marsFactory.output || {}) as Record<string, number>)) {
        if (count > 0) this.marsDepotProducts[key] = (this.marsDepotProducts[key] || 0) + count;
      }
      this.marsFactory.output = {};
      this.renderMarsFactoryModalBody();
    });
    container.querySelector('#btn-mars-refine-all')?.addEventListener('click', () => {
      let queuedAny = false;
      for (const item of Object.values(MARS_REFINED_ORES) as any[]) {
        let maxCount = Infinity;
        for (const [k, req] of Object.entries(item.recipe as Record<string, number>)) {
          maxCount = Math.min(maxCount, Math.floor(this.getAvailableMarsMaterial(k) / Math.max(1, req)));
        }
        if (Number.isFinite(maxCount) && maxCount > 0) {
          this.enqueueMarsFactoryJob(item, 'refine', maxCount);
          queuedAny = true;
        }
      }
      if (queuedAny) this.renderMarsFactoryModalBody();
    });
    container.querySelectorAll<HTMLElement>('.mars-buy-slot').forEach(button => button.addEventListener('click', () => { if (button.dataset.line) this.buyMarsFactorySlot(button.dataset.line); }));
    container.querySelectorAll<HTMLElement>('.mars-enqueue').forEach(button => button.addEventListener('click', () => {
      const type = button.dataset.type as 'refine' | 'synthesize' | undefined;
      const key = button.dataset.key;
      const count = Math.max(1, Number(button.dataset.count) || 1);
      if (!type || !key) return;
      const item = type === 'refine' ? (MARS_REFINED_ORES as Record<string, any>)[key] : (MARS_FACTORY_PRODUCTS as Record<string, any>)[key];
      if (item) this.enqueueMarsFactoryJob(item, type, count);
    }));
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

  // =========================================================
  // ARES-FORSCHUNGSLABOR: 1. EXO-BAUPLÄNE (GELD) & 2. ASTROPHYSIK
  // =========================================================
  getMarsBlueprintTracks() {
    const p = this.player;
    return [
      { id: 'drill', title: 'BOHRKOPF', iconName: 'crosshair', resKey: 'researchedDrillTier', curTier: p.drillTier || 1, tiers: DRILL_TIERS },
      { id: 'engine', title: 'FAHRWERK', iconName: 'zap', resKey: 'researchedEngineTier', curTier: p.engineTier || 1, tiers: ENGINE_TIERS },
      { id: 'tank', title: 'TREIBSTOFF-TANK', iconName: 'fuel', resKey: 'researchedTankTier', curTier: p.tankTier || 1, tiers: TANK_TIERS },
      { id: 'hull', title: 'PANZERUNG', iconName: 'shield', resKey: 'researchedHullTier', curTier: p.hullTier || 1, tiers: HULL_TIERS },
      { id: 'cargo', title: 'FRACHTRAUM', iconName: 'package', resKey: 'researchedCargoTier', curTier: p.cargoTier || 1, tiers: CARGO_TIERS },
      { id: 'sensor', title: 'SENSOR-ARRAY', iconName: 'radar', resKey: 'researchedSensorTier', curTier: p.sensorTier || 1, tiers: SENSOR_TIERS }
    ];
  }

  getMarsBlueprintResearchState(trackId: string) {
    const p = this.player || {};
    const track = this.getMarsBlueprintTracks().find(t => t.id === trackId);
    if (!track) return null;

    const rawRes = Number(p[track.resKey]);
    const installed = Math.max(1, Math.floor(Number(track.curTier) || 1));
    const curRes = Math.max(1, Math.min(15, Math.floor(Number.isFinite(rawRes) && rawRes > 0 ? rawRes : installed)));
    const earthGateMet = curRes >= 10;
    const isMax = curRes >= 15;
    const nextTierNum = isMax ? 15 : curRes + 1;
    const nextData = !isMax ? (track.tiers[nextTierNum - 1] || null) : null;
    const requiredLevel = Math.max(1, Number(nextData?.level) || 1);
    const playerLevel = Math.max(1, Number(p.level) || 1);
    const levelMet = playerLevel >= requiredLevel;
    const rawCost = (MARS_BLUEPRINT_RESEARCH_COSTS as Record<number, number>)[nextTierNum];
    const cost = typeof rawCost === 'number' ? rawCost : null;
    const cash = Number(p.cash) || 0;
    const canAffordCash = cost !== null && cash >= cost;
    const canResearch = earthGateMet && !isMax && !!nextData && cost !== null && levelMet && canAffordCash;

    return {
      track,
      curRes,
      earthGateMet,
      isMax,
      nextTierNum,
      nextData,
      requiredLevel,
      playerLevel,
      levelMet,
      cost,
      cash,
      canAffordCash,
      canResearch
    };
  }

  researchMarsBlueprint(trackId: string, targetTier: number, opts?: { timed?: boolean }) {
    const state = this.getMarsBlueprintResearchState(trackId);
    if (!state) return { ok: false, reason: 'unknown_track' as const };
    if (!state.earthGateMet) return { ok: false, reason: 'earth_prereq' as const, state };
    if (state.isMax) return { ok: false, reason: 'max' as const, state };
    if (targetTier !== state.nextTierNum) return { ok: false, reason: 'tier_sequence' as const, state };
    if (!state.levelMet) return { ok: false, reason: 'level' as const, state };
    if (state.cost === null || (Number(this.player.cash) || 0) < state.cost) {
      return { ok: false, reason: 'cash' as const, state };
    }
    if (!Array.isArray(this.player.activeResearchJobs)) this.player.activeResearchJobs = [];
    if (this.player.activeResearchJobs.some((j: ActiveResearchJob) => j.trackId === trackId)) {
      return { ok: false, reason: 'in_progress' as const, state };
    }
    if (opts?.timed && this.player.activeResearchJobs.some((j: ActiveResearchJob) => j.planet === 'mars')) {
      return { ok: false, reason: 'lab_busy' as const, state };
    }

    const cost = state.cost;
    this.player.cash -= cost;
    if (opts?.timed) {
      const durationSec = getResearchDurationSec(trackId, state.nextTierNum);
      const startedAt = Date.now();
      const endsAt = startedAt + durationSec * 1000;
      this.player.activeResearchJobs.push({
        trackId,
        targetTier: state.nextTierNum,
        tierName: state.nextData?.name || `Stufe ${state.nextTierNum}`,
        stat: state.nextData?.stat || `Stufe ${state.nextTierNum}`,
        startedAt,
        endsAt,
        depotTab: 'upgrades',
        scrollTargetId: `mars-card-${trackId}`,
        planet: 'mars'
      });
      return {
        ok: true,
        timed: true,
        durationSec,
        researchedTier: state.nextTierNum,
        tierData: state.nextData,
        cost,
        state: this.getMarsBlueprintResearchState(trackId)
      };
    }

    this.player[state.track.resKey] = state.nextTierNum;
    return {
      ok: true,
      timed: false,
      researchedTier: state.nextTierNum,
      tierData: state.nextData,
      cost,
      state: this.getMarsBlueprintResearchState(trackId)
    };
  }

  openMarsLabModal() {
    if (this.marsLabBuilt === false) {
      this.renderMarsBuildPlotModal({
        title: 'BAUPLATZ: MARS-LABOR',
        iconName: 'microscope',
        heading: 'Mars-Forschungslabor',
        stepLabel: 'Kolonie-Schritt 3/4',
        desc: 'Erforscht Fahrzeugmodule der Stufen 11–15 sowie Mars-Systeme (Treibstoff-Effizienz, EM-Störschutz-Radar, Kälteschutz & Frachtraum). Schaltet danach den Bauplatz für das Biodome frei.',
        costCash: 650000,
        costComps: [
          { key: 'crystal_lens', count: 3 },
          { key: 'quantum_core', count: 2 },
          { key: 'quantum_processor', count: 1 }
        ],
        btnId: 'btn-build-mars-lab',
        btnLabel: 'Mars-Labor errichten',
        onBuilt: () => {
          this.marsLabBuilt = true;
          this.openMarsLabModal();
        }
      });
      return;
    }
    const p = this.player;
    this.activeMarsLabTab = this.activeMarsLabTab || 'blueprints';

    if (!p.marsResearch) {
      p.marsResearch = { vacuumThermo: 0, seismicSonar: 0, cryoThermal: 0, shuttleCargo: 0 };
    }
    if (!Array.isArray(p.activeResearchJobs)) p.activeResearchJobs = [];
    (this as any).processResearch?.(Date.now());
    if ((this as any)._labTimerInterval) {
      clearInterval((this as any)._labTimerInterval);
      (this as any)._labTimerInterval = null;
    }
    const nowTs = Date.now();
    const activeJobs: ActiveResearchJob[] = p.activeResearchJobs;
    const hasActiveMarsResearch = activeJobs.some((j: ActiveResearchJob) => j.planet === 'mars');

    const tabNavHtml = `
      <div class="register-tab-bar">
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'blueprints' ? 'active' : ''}" data-tab="blueprints">
          ${icon('wrench', '', 14)} <span>Mars-Fahrzeugmodule</span>
        </button>
        <button class="register-tab btn-mars-lab-tab ${this.activeMarsLabTab === 'tech' ? 'active' : ''}" data-tab="tech">
          ${icon('atom', '', 14)} <span>Mars-Systeme</span>
        </button>
      </div>
    `;

    const marsTechTracks = [
      {
        id: 'vacuumThermo',
        title: 'TREIBSTOFF-EFFIZIENZ',
        iconName: 'flame',
        curTier: p.marsResearch.vacuumThermo || 0,
        maxTier: 3,
        tiers: [
          { name: 'Mars-Triebwerkskühlung', stat: '-15% Treibstoffverbrauch', cost: 280000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
          { name: 'Niederdruck-Einspritzung', stat: '-30% Treibstoffverbrauch', cost: 850000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
          { name: 'Vakuum-Sparmodus', stat: '-45% Treibstoffverbrauch', cost: 2100000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
        ]
      },
      {
        id: 'seismicSonar',
        title: 'MARS-RADAR & SONAR',
        iconName: 'radio',
        curTier: p.marsResearch.seismicSonar || 0,
        maxTier: 3,
        tiers: [
          { name: 'Basalt-Tiefenscanner', stat: '+1,0 Kacheln Radar', cost: 320000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
          { name: 'EM-Störschutz-Radar', stat: '+2,0 Kacheln & EM-Schutz', cost: 950000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
          { name: 'Marskern-Scanner', stat: '+3,0 Kacheln Radar', cost: 2300000, comp: { key: 'mars_olivin_lens', name: 'Laser-Fokusoptik', count: 2 } }
        ]
      },
      {
        id: 'cryoThermal',
        title: 'KÄLTE- & RUMPFSCHUTZ',
        iconName: 'shield',
        curTier: p.marsResearch.cryoThermal || 0,
        maxTier: 3,
        tiers: [
          { name: 'Basalt-Stoßdämpfer', stat: '-20% Rumpfschaden', cost: 300000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
          { name: 'Permafrost-Heizmantel', stat: '-40% Schaden & Kälteschutz', cost: 900000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
          { name: 'Mars-Vollpanzerung', stat: '-60% Rumpfschaden', cost: 2200000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
        ]
      },
      {
        id: 'shuttleCargo',
        title: 'FRACHTRAUM-AUSBAU',
        iconName: 'package',
        curTier: p.marsResearch.shuttleCargo || 0,
        maxTier: 3,
        tiers: [
          { name: 'Mars-Frachtmodul I', stat: '+10% Laderaum', cost: 350000, comp: { key: 'mars_basalt_fiber', name: 'Basaltfaser-Gewebe', count: 2 } },
          { name: 'Mars-Frachtmodul II', stat: '+20% Laderaum', cost: 1100000, comp: { key: 'mars_andesit_plate', name: 'Silikat-Keramik', count: 2 } },
          { name: 'Mars-Frachtmodul III', stat: '+35% Laderaum', cost: 2800000, comp: { key: 'mars_carbon_core', name: 'Synthetische Fusionszelle', count: 2 } }
        ]
      }
    ];

    const renderActiveResearchRow = (trackKey: string, activeJob: ActiveResearchJob) => {
      const totalMs = Math.max(1000, activeJob.endsAt - activeJob.startedAt);
      const remMs = Math.max(0, activeJob.endsAt - nowTs);
      const pct = Math.min(100, Math.max(0, Math.round(((totalMs - remMs) / totalMs) * 100)));
      return `
        <div class="cat-action-row lab-researching-row" data-research-track="${trackKey}" data-started-at="${activeJob.startedAt}" data-ends-at="${activeJob.endsAt}" style="margin-top: 6px; display: flex; flex-direction: column; background: rgba(14, 165, 233, 0.1); border: 1px solid rgba(56, 189, 248, 0.35); padding: 8px 12px; border-radius: 6px; gap: 6px; box-sizing: border-box;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
              <span style="color: #38BDF8; display: inline-flex;">${icon('cpu', '', 14)}</span>
              <strong style="color: #f8fafc; font-size: 12.5px;">${activeJob.tierName}</strong>
              <span class="vein-upgrade-stat">${icon('arrow-up', '', 12)} ${activeJob.stat}</span>
            </div>
            <span class="ind-mono lab-research-countdown" style="font-size: 11.5px; font-weight: 800; color: #38BDF8; white-space: nowrap; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('clock', '', 12)} <span class="lab-research-time">Noch ${formatResearchDuration(remMs / 1000)}</span>
            </span>
          </div>
          <div style="height: 5px; background: rgba(15, 23, 42, 0.8); border-radius: 3px; overflow: hidden;">
            <div class="lab-research-bar-fill" style="height: 100%; width: ${pct}%; background: linear-gradient(90deg, #0284C7, #38BDF8); transition: width 0.25s linear;"></div>
          </div>
          <div style="font-size: 10.5px; color: #94a3b8;">
            Dr. E. H. Moment (Entwicklungsabteilung) sendet dir nach Abschluss eine E-Mail ins Postfach.
          </div>
        </div>
      `;
    };

    const renderMaxRow = () => `
      <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
        <div style="flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <strong style="color: #10b981; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;">${icon('award', '', 14)} Vollständig erforscht</strong>
        </div>
        <div style="width: 118px; min-width: 118px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
          <span style="font-size: 11px; color: #10b981; font-weight: 800; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); height: 32px; padding: 0 10px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">MAX</span>
        </div>
      </div>
    `;

    let cardsHtml = '<div class="tech-lab-categories" style="display: flex; flex-direction: column; gap: 14px;">';

    if (this.activeMarsLabTab === 'blueprints') {
      // TAB 1: MARS-FAHRZEUGMODULE (STUFEN 11–15, IDENTISCHES LAYOUT WIE ERDE-LABOR)
      const tracks = this.getMarsBlueprintTracks();

      tracks.forEach((track) => {
        const bpState = this.getMarsBlueprintResearchState(track.id)!;
        const {
          curRes, isMax, nextTierNum, nextData, cost, canAffordCash,
          canResearch, earthGateMet, levelMet, requiredLevel
        } = bpState;
        const activeJob = activeJobs.find(j => j.trackId === track.id) || null;
        const durSec = getResearchDurationSec(track.id, nextTierNum);
        const currentTierObj = track.tiers?.[Math.max(0, curRes - 1)];
        const currentStat = currentTierObj?.stat || `Stufe ${curRes}`;

        let segmentsHtml = '<div class="segmented-progress-bar">';
        for (let s = 11; s <= 15; s++) {
          if (s <= curRes) {
            segmentsHtml += `
              <div class="seg-step completed${s === curRes ? ' current' : ''}">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else if (s === nextTierNum && earthGateMet) {
            segmentsHtml += `
              <div class="seg-step active${activeJob ? ' researching' : ''}">
                <span>${activeJob ? 'Läuft …' : `<span class="step-label">Stufe </span>${s}`}</span>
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

        let actionHtml = '';
        if (activeJob) {
          actionHtml = renderActiveResearchRow(track.id, activeJob);
        } else if (isMax) {
          actionHtml = renderMaxRow();
        } else if (!earthGateMet) {
          actionHtml = `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(239, 68, 68, 0.08); border: 1px solid rgba(239, 68, 68, 0.25); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box;">
              <span style="font-size: 11.5px; color: #fca5a5; display: inline-flex; align-items: center; gap: 6px;">
                ${icon('lock', '', 13)} Erd-Labor erforderlich: Zuerst Stufe 10 auf der Erde erforschen (aktuell ${curRes}/10).
              </span>
            </div>
          `;
        } else {
          const canBuy = canResearch && !hasActiveMarsResearch;
          const levelBadge = !levelMet ? `
            <span class="vein-req-inline is-missing">
              ${icon('lock', '', 11)} Level ${requiredLevel} erforderlich
            </span>
          ` : '';
          const durationBadge = `
            <span class="vein-req-inline" style="color: #38BDF8; border-color: rgba(56, 189, 248, 0.28); background: rgba(56, 189, 248, 0.08);" title="Forschungsdauer">
              ${icon('clock', '', 11)} ${formatResearchDuration(durSec)}
            </span>
          `;
          const costBadge = `
            <span class="vein-cost-inline${canAffordCash ? '' : ' is-insufficient'}">
              ${icon('coins', '', 13)} €${(cost ?? 0).toLocaleString('de-DE')}
            </span>
          `;
          const btnLabel = hasActiveMarsResearch
            ? 'Labor belegt'
            : (!levelMet ? `LEVEL ${requiredLevel} NÖTIG` : 'Erforschen');

          actionHtml = `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
              <div style="display: flex; align-items: center; gap: 10px; flex: 1 1 260px; min-width: 0; flex-wrap: wrap;">
                <strong style="color: #f8fafc; font-size: 12.5px; white-space: normal; line-height: 1.25; flex: 1 1 160px; min-width: 0;">${nextData?.name ?? `Stufe ${nextTierNum}`}</strong>
                ${nextData?.stat ? `<span class="vein-upgrade-stat">${icon('arrow-up', '', 13)} ${nextData.stat}</span>` : ''}
                ${durationBadge}
                ${levelBadge}
              </div>
              <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
                <div style="flex-shrink: 0; white-space: nowrap;">
                  ${costBadge}
                </div>
                <div style="width: 118px; min-width: 118px; flex-shrink: 0;">
                  <button class="btn-buy btn-research-blueprint" data-track="${track.id}" data-tier="${nextTierNum}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 800; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;">
                    ${icon(hasActiveMarsResearch ? 'clock' : 'cpu', '', 12)}
                    <span>${btnLabel}</span>
                  </button>
                </div>
              </div>
            </div>
          `;
        }

        cardsHtml += `
          <div class="tech-category-card" id="cat-mars-bp-${track.id}">
            <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700;">
                ${icon(track.iconName, '', 16)}
                <span>${track.title}</span>
              </div>
              <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 8px;">
                <span>Erforscht: Stufe ${curRes}/15 • <strong style="color: ${curRes >= 11 ? '#10b981' : '#94a3b8'};">${currentStat}</strong></span>
              </div>
            </div>

            ${segmentsHtml}
            ${actionHtml}
          </div>
        `;
      });
    } else {
      // TAB 2: MARS-SYSTEME — ganz oben das geheime Alien-Forschungsprojekt (1. Plan finden -> 2. Labor erforschen -> 3. Fabrik bauen -> 4. Hangar wechseln)
      const hasBp = !!p.alienBlueprintFound;
      const isResearched = !!(p.alienBlueprintResearched || p.alienDrillerUnlocked);
      const isBuilt = !!p.alienDrillerUnlocked;
      const xenoResearchCash = 1500000;
      const xenoResearchCompKey = 'quantum_core';
      const xenoResearchCompNeed = 2;
      const xenoResearchWaterNeed = 2;
      const haveComp = this.getAvailableCompCount(xenoResearchCompKey);
      const haveWater = (p.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
      const canResearchXeno = hasBp && !isResearched && p.cash >= xenoResearchCash && haveComp >= xenoResearchCompNeed && haveWater >= xenoResearchWaterNeed;

      if (!hasBp && !isResearched && !isBuilt) {
        // Vor dem Fund des Bauplans komplett geheim halten (kein Hinweis im Labor)
      } else if (!isResearched && !isBuilt) {
        cardsHtml += `
          <div class="tech-category-card" style="border-color: rgba(16, 185, 129, 0.48); background: linear-gradient(155deg, rgba(6, 78, 59, 0.24), rgba(18, 20, 23, 0.92));">
            <div class="cat-header-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div class="cat-title-wrap" style="display:flex;align-items:center;gap:8px;font-weight:800;color:#34d399;">
                ${icon('sparkles', '', 16)}
                <span>UNBEKANNTER ALIEN-BAUPLAN</span>
              </div>
              <span class="cat-status-pill" style="font-size:10.5px;color:#fbbf24;">VERSCHLÜSSELT</span>
            </div>
            <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin:4px 0 8px 0;">
              Die geborgenen Schaltpläne bestehen aus fremdartigen Symbolen und Quanten-Matrizen. Eine aufwändige Entschlüsselung im Labor ist nötig, um herauszufinden, welche Technologie dahintersteckt.
            </div>
            <div class="cat-action-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(18,20,23,0.65);border-radius:6px;padding:8px 10px;">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                <span class="vein-cost-inline${p.cash >= xenoResearchCash ? '' : ' is-insufficient'}">${icon('coins', '', 12)} €${xenoResearchCash.toLocaleString('de-DE')}</span>
                <span class="vein-req-inline${haveComp >= xenoResearchCompNeed ? '' : ' is-missing'}" data-comp-info="${xenoResearchCompKey}" title="Tippen für Herkunft &amp; Rezept">${xenoResearchCompNeed}× Quanten-Kern (${haveComp}/${xenoResearchCompNeed})</span>
                <span class="vein-req-inline${haveWater >= xenoResearchWaterNeed ? '' : ' is-missing'}" data-comp-info="tile_mars_water_sample" title="Tippen für Herkunft &amp; Details">${icon('droplet', '', 12)} ${xenoResearchWaterNeed}× UR-Wasserprobe (${haveWater}/${xenoResearchWaterNeed})</span>
              </div>
              <button id="btn-research-xeno-blueprint" class="btn-buy" ${canResearchXeno ? '' : 'disabled'} style="height:34px;padding:0 16px;font-size:11.5px;font-weight:800;border-radius:6px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('sparkles', '', 13)} Bauplan erforschen
              </button>
            </div>
          </div>
        `;
      } else if (!isBuilt) {
        cardsHtml += `
          <div class="tech-category-card" style="border-color: rgba(16, 185, 129, 0.5); background: linear-gradient(155deg, rgba(6, 78, 59, 0.22), rgba(18, 20, 23, 0.92));">
            <div class="cat-header-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div class="cat-title-wrap" style="display:flex;align-items:center;gap:8px;font-weight:800;color:#34d399;">
                ${icon('sparkles', '', 16)}
                <span>FORTSCHRITTLICHE XENO-FRÄSE</span>
              </div>
              <span class="cat-status-pill" style="font-size:10.5px;color:#34d399;">ERFORSCHT · IN FABRIK BAUBAR</span>
            </div>
            <div style="font-size:11.5px;color:#cbd5e1;line-height:1.45;margin:4px 0 8px 0;">
              <strong>Fortschrittliche Alien-Bergbau-Laserfräse</strong> — 40 % Quantenphysik, 60 % schamlose Übertreibung. Lasert <strong>3 Kacheln gleichzeitig</strong> und ignoriert Steinschlag, Gas &amp; Magma. Die Endmontage erfolgt in der <strong>Mars-Fabrik</strong>.
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
              <span class="vein-upgrade-stat">3-Fach-Schneidlaser</span>
              <span class="vein-upgrade-stat">2,5× Bohrkraft</span>
              <span class="vein-upgrade-stat">+500 Fracht</span>
              <span class="vein-upgrade-stat">+5.000 L Tank</span>
              <span class="vein-upgrade-stat">+5.000 HP Hülle</span>
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button id="btn-goto-mars-factory-xeno" class="btn-buy" style="height:34px;padding:0 16px;font-size:11.5px;font-weight:800;border-radius:6px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('cpu', '', 13)} Zur Mars-Fabrik
              </button>
            </div>
          </div>
        `;
      } else {
        const curLaserTier = Math.max(1, Math.min(3, Number(p.xenoLaserTier) || 1));
        const curLaserMeta = XENO_LASER_TIERS[curLaserTier - 1] || XENO_LASER_TIERS[0];
        const laserSegsHtml = XENO_LASER_TIERS.map((lt) => {
          const cls = lt.tier <= curLaserTier ? 'completed' : (lt.tier === curLaserTier + 1 ? 'next' : 'locked');
          return `<div class="seg-step ${cls}"><span>${lt.rows} Reihen</span></div>`;
        }).join('');

        cardsHtml += `
          <div class="tech-category-card" style="border-color: rgba(16, 185, 129, 0.45); background: linear-gradient(155deg, rgba(6, 78, 59, 0.2), rgba(18, 20, 23, 0.92));">
            <div class="cat-header-row" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div class="cat-title-wrap" style="display:flex;align-items:center;gap:8px;font-weight:800;color:#34d399;">
                ${icon('sparkles', '', 16)}
                <span>FORTSCHRITTLICHE XENO-FRÄSE</span>
              </div>
              <span class="cat-status-pill" style="font-size:10.5px;color:#34d399;">MONTIERT: ${curLaserMeta.rows} REIHEN</span>
            </div>
            <div class="segmented-progress-bar" style="margin-top:6px;">${laserSegsHtml}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px;">
              <span style="font-size:11.5px;color:#cbd5e1;">Vollständig erforscht &amp; gebaut. Ausbau (5 / 7 Reihen) und Fahrzeugwechsel direkt im Hangar.</span>
              <button id="btn-goto-mars-hangar-xeno" class="btn-buy" style="height:32px;padding:0 14px;font-size:11px;font-weight:800;border-radius:6px;display:inline-flex;align-items:center;gap:6px;">
                ${icon('wrench', '', 13)} Zum Exo-Hangar
              </button>
            </div>
          </div>
        `;
      }

      marsTechTracks.forEach((track) => {
        const isMax = track.curTier >= track.maxTier;
        const nextTier = !isMax ? track.tiers[track.curTier] : null;
        const curTierData = track.curTier > 0 ? track.tiers[track.curTier - 1] : null;
        const jobKey = `mars_${track.id}`;
        const activeJob = activeJobs.find(j => j.trackId === jobKey) || null;
        const durSec = getResearchDurationSec(jobKey, track.curTier + 1);

        let segmentsHtml = '<div class="segmented-progress-bar">';
        for (let s = 1; s <= track.maxTier; s++) {
          if (s <= track.curTier) {
            segmentsHtml += `
              <div class="seg-step completed${s === track.curTier ? ' current' : ''}">
                <span><span class="step-label">Stufe </span>${s}</span>
              </div>
            `;
          } else if (s === track.curTier + 1) {
            segmentsHtml += `
              <div class="seg-step active${activeJob ? ' researching' : ''}">
                <span>${activeJob ? 'Läuft …' : `<span class="step-label">Stufe </span>${s}`}</span>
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

        let actionHtml = '';
        if (activeJob) {
          actionHtml = renderActiveResearchRow(jobKey, activeJob);
        } else if (nextTier) {
          const canAffordCash = p.cash >= nextTier.cost;
          const haveComp = (p.components && p.components[nextTier.comp.key]) || 0;
          const canAffordComp = haveComp >= nextTier.comp.count;
          const canBuy = !hasActiveMarsResearch && canAffordCash && canAffordComp;
          const compIconName = (COMPONENT_ICONS as Record<string, string>)[nextTier.comp.key] || 'box';

          const compBadge = `
            <span class="vein-req-inline${canAffordComp ? '' : ' is-missing'}" data-comp-info="${nextTier.comp.key}" title="Tippen für Herkunft &amp; Rezept">
              ${icon(compIconName, '', 12)} ${nextTier.comp.count}× ${nextTier.comp.name} (${haveComp}/${nextTier.comp.count})
            </span>
          `;
          const durationBadge = `
            <span class="vein-req-inline" style="color: #38BDF8; border-color: rgba(56, 189, 248, 0.28); background: rgba(56, 189, 248, 0.08);" title="Forschungsdauer">
              ${icon('clock', '', 11)} ${formatResearchDuration(durSec)}
            </span>
          `;
          const costBadge = `
            <span class="vein-cost-inline${canAffordCash ? '' : ' is-insufficient'}">
              ${icon('coins', '', 13)} €${nextTier.cost.toLocaleString('de-DE')}
            </span>
          `;

          actionHtml = `
            <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
              <div style="display: flex; align-items: center; gap: 10px; flex: 1 1 260px; min-width: 0; flex-wrap: wrap;">
                <strong style="color: #f8fafc; font-size: 12.5px; white-space: normal; line-height: 1.25; flex: 1 1 160px; min-width: 0;">${nextTier.name}</strong>
                <span class="vein-upgrade-stat">
                  ${icon('arrow-up', '', 13)} ${nextTier.stat}
                </span>
                ${durationBadge}
                ${compBadge}
              </div>
              <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
                <div style="flex-shrink: 0; white-space: nowrap;">
                  ${costBadge}
                </div>
                <div style="width: 118px; min-width: 118px; flex-shrink: 0;">
                  <button class="btn-buy btn-research-tech" data-track="${track.id}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 800; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;">
                    ${icon(hasActiveMarsResearch ? 'clock' : 'cpu', '', 12)}
                    <span>${hasActiveMarsResearch ? 'Labor belegt' : 'Erforschen'}</span>
                  </button>
                </div>
              </div>
            </div>
          `;
        } else {
          actionHtml = renderMaxRow();
        }

        cardsHtml += `
          <div class="tech-category-card" id="cat-mars-tech-${track.id}">
            <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700;">
                ${icon(track.iconName, '', 16)}
                <span>${track.title}</span>
              </div>
              <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 8px;">
                <span>Erforscht: Stufe ${track.curTier}/${track.maxTier} • <strong style="color: ${track.curTier > 0 ? '#10b981' : '#94a3b8'};">${curTierData ? curTierData.stat : 'Nicht erforscht'}</strong></span>
              </div>
            </div>

            ${segmentsHtml}
            ${actionHtml}
          </div>
        `;
      });
    }

    cardsHtml += '</div>';

    const content = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 50px 4px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        <div class="register-tab-panel">
          ${cardsHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('microscope', '', 18)}
        <span>MARS-LABOR</span>
      </div>
    `, content);

    // Tab Wechsel Handler
    const labTabs = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-mars-lab-tab') || [];
    labTabs.forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        this.activeMarsLabTab = btn.getAttribute('data-tab') || 'blueprints';
        this.openMarsLabModal();
      };
    });

    // Bauplan-Forschung Handler (zeitgesteuert, E-Mail von Dr. E. H. Moment bei Abschluss)
    const bpBtns = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-research-blueprint') || [];
    bpBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        if (!trackId) return;
        const targetTier = parseInt(btn.getAttribute('data-tier') || '0', 10);
        const result = this.researchMarsBlueprint(trackId, targetTier, { timed: true });
        if (!result.ok) return;

        soundFx.playPurchase();
        this.scene.events.emit('player_updated');
        this.openMarsLabModal();
      };
    });

    // Mars-Systeme Forschung Handler (zeitgesteuert)
    const techBtns = this.modalBodyEl?.querySelectorAll<HTMLElement>('.btn-research-tech') || [];
    techBtns.forEach(btn => {
      btn.onclick = () => {
        const trackId = btn.getAttribute('data-track');
        const track = marsTechTracks.find(t => t.id === trackId);
        if (!track || !trackId) return;
        const jobKey = `mars_${trackId}`;
        if (!Array.isArray(p.activeResearchJobs)) p.activeResearchJobs = [];
        if (p.activeResearchJobs.some((j: ActiveResearchJob) => j.planet === 'mars')) return;

        const curTier = p.marsResearch[trackId] || 0;
        const nextTier = track.tiers[curTier];
        if (!nextTier || p.cash < nextTier.cost) return;

        const compCount = (p.components && p.components[nextTier.comp.key]) || 0;
        if (compCount < nextTier.comp.count) return;

        p.cash -= nextTier.cost;
        p.components[nextTier.comp.key] -= nextTier.comp.count;

        const targetTier = curTier + 1;
        const durationSec = getResearchDurationSec(jobKey, targetTier);
        const startedAt = Date.now();
        const endsAt = startedAt + durationSec * 1000;

        p.activeResearchJobs.push({
          trackId: jobKey,
          targetTier,
          tierName: `${nextTier.name} (Stufe ${targetTier})`,
          stat: nextTier.stat,
          startedAt,
          endsAt,
          depotTab: 'upgrades',
          scrollTargetId: `mars-tech-${trackId}`,
          planet: 'mars'
        });

        soundFx.playPurchase();
        this.scene.events.emit('player_updated');
        this.openMarsLabModal();
      };
    });

    const researchXenoBtn = this.modalBodyEl?.querySelector?.<HTMLElement>('#btn-research-xeno-blueprint')
      || (typeof document !== 'undefined' ? document.getElementById('btn-research-xeno-blueprint') : null);
    if (researchXenoBtn) {
      researchXenoBtn.onclick = () => {
        const cashCost = 1500000;
        const compKey = 'quantum_core';
        const compNeed = 2;
        const waterNeed = 2;
        const haveWater = (p.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
        if (!p.alienBlueprintFound || p.alienBlueprintResearched || p.alienDrillerUnlocked) return;
        if (p.cash < cashCost || this.getAvailableCompCount(compKey) < compNeed || haveWater < waterNeed) return;
        p.cash -= cashCost;
        this.consumeComponent(compKey, compNeed);
        let remW = waterNeed;
        if ((p.waterSamples || 0) > 0) {
          const take = Math.min(remW, p.waterSamples);
          p.waterSamples -= take;
          remW -= take;
        }
        if (remW > 0 && (this.marsDepotWaterSamples || 0) > 0) {
          const take = Math.min(remW, this.marsDepotWaterSamples);
          this.marsDepotWaterSamples -= take;
        }
        p.alienBlueprintResearched = true;
        soundFx.playPurchase();
        this.scene.hud?.showToast(
          '🔬 ALIEN-BAUPLAN ENTSCHLÜSSELT! Fortschrittliche Xeno-Fräse — jetzt in der Mars-Fabrik baubar!',
          'success'
        );
        this.scene.events.emit('player_updated');
        this.openMarsLabModal();
      };
    }

    const gotoFactoryBtn = this.modalBodyEl?.querySelector?.<HTMLElement>('#btn-goto-mars-factory-xeno')
      || (typeof document !== 'undefined' ? document.getElementById('btn-goto-mars-factory-xeno') : null);
    if (gotoFactoryBtn) {
      gotoFactoryBtn.onclick = () => {
        soundFx.playClick?.();
        this.activeMarsFactoryTab = 'synthesize';
        this.openMarsFactoryModal();
      };
    }

    const researchLaserBtn = this.modalBodyEl?.querySelector?.<HTMLElement>('#btn-research-xeno-laser-tier')
      || (typeof document !== 'undefined' ? document.getElementById('btn-research-xeno-laser-tier') : null);
    if (researchLaserBtn) {
      researchLaserBtn.onclick = () => {
        if (!p.alienDrillerUnlocked) return;
        const resTier = Math.max(1, Math.min(3, Number(p.researchedXenoLaserTier) || 1));
        const nextMeta = resTier < 3 ? XENO_LASER_TIERS[resTier] : null;
        if (!nextMeta) return;
        const haveWaterNow = (p.waterSamples || 0) + (this.marsDepotWaterSamples || 0);
        if (p.cash < nextMeta.researchCostCash) return;
        if (haveWaterNow < nextMeta.researchWater) return;
        if (!nextMeta.researchComps.every(c => this.getAvailableCompCount(c.key) >= c.count)) return;

        p.cash -= nextMeta.researchCostCash;
        for (const c of nextMeta.researchComps) {
          this.consumeComponent(c.key, c.count);
        }
        let remW = nextMeta.researchWater;
        if (remW > 0 && (p.waterSamples || 0) > 0) {
          const take = Math.min(remW, p.waterSamples);
          p.waterSamples -= take;
          remW -= take;
        }
        if (remW > 0 && (this.marsDepotWaterSamples || 0) > 0) {
          const take = Math.min(remW, this.marsDepotWaterSamples);
          this.marsDepotWaterSamples -= take;
        }
        p.researchedXenoLaserTier = nextMeta.tier;
        soundFx.playPurchase();
        this.scene.hud?.showToast(
          `🔬 ${nextMeta.name} (${nextMeta.rows} Reihen) erforscht! Jetzt im Hangar montierbar.`,
          'success'
        );
        this.scene.events.emit('player_updated');
        this.openMarsLabModal();
      };
    }

    const gotoHangarBtn = this.modalBodyEl?.querySelector?.<HTMLElement>('#btn-goto-mars-hangar-xeno')
      || (typeof document !== 'undefined' ? document.getElementById('btn-goto-mars-hangar-xeno') : null);
    if (gotoHangarBtn) {
      gotoHangarBtn.onclick = () => {
        soundFx.playClick?.();
        this.openMarsHangarModal('workshop');
      };
    }

    // Live-Countdown-Updater solange im Mars-Labor eine Forschung läuft
    if (Array.isArray(p.activeResearchJobs) && p.activeResearchJobs.some((j: ActiveResearchJob) => j.planet === 'mars') && typeof setInterval !== 'undefined') {
      (this as any)._labTimerInterval = setInterval(() => {
        if (!(this as any).modalEl || (this as any).modalEl.style.display === 'none' || !this.modalBodyEl) {
          if ((this as any)._labTimerInterval) {
            clearInterval((this as any)._labTimerInterval);
            (this as any)._labTimerInterval = null;
          }
          return;
        }
        const now = Date.now();
        const finished = (this as any).processResearch?.(now) || 0;
        if (finished > 0) {
          (this as any).refreshActiveModalOnEvent?.('research');
          return;
        }
        const rows = this.modalBodyEl.querySelectorAll<HTMLElement>('.lab-researching-row');
        if (rows.length === 0) return;
        rows.forEach((row) => {
          const startedAt = Number(row.getAttribute('data-started-at') || 0);
          const endsAt = Number(row.getAttribute('data-ends-at') || 0);
          const totalMs = Math.max(1000, endsAt - startedAt);
          const remMs = Math.max(0, endsAt - now);
          const pct = Math.min(100, Math.max(0, Math.round(((totalMs - remMs) / totalMs) * 100)));
          const timeEl = row.querySelector<HTMLElement>('.lab-research-time');
          if (timeEl) {
            timeEl.textContent = `Noch ${formatResearchDuration(remMs / 1000)}`;
          }
          const barEl = row.querySelector<HTMLElement>('.lab-research-bar-fill');
          if (barEl) {
            barEl.style.width = `${pct}%`;
          }
        });
      }, 250);
    }
  }

  // =========================================================
  // EXO-HANGAR: GEMEINSAME WERKSTATT- UND AUSRÜSTUNGSFUNKTION
  // =========================================================
  openMarsHangarModal(tab: string | null = null) {
    if (tab === 'gear') {
      this.activeMarsDepotTab = 'shop';
      this.openMarsDepotModal();
      return;
    }
    if (tab && ['workshop', 'insurance'].includes(tab)) this.activeMarsHangarTab = tab;
    if (!this.activeMarsHangarTab || !['workshop', 'insurance'].includes(this.activeMarsHangarTab)) {
      this.activeMarsHangarTab = 'workshop';
    }
    const active = this.activeMarsHangarTab;
    const tiers = MARS_HANGAR_TIERS;
    const current = tiers.find(t => t.tier === (this.marsHangarTier || 1)) || tiers[0];
    const next = tiers.find(t => t.tier === (this.marsHangarTier || 1) + 1);
    const nav = `<div class="register-tab-bar"><button class="register-tab mars-hangar-tab ${active === 'workshop' ? 'active' : ''}" data-tab="workshop">${icon('wrench', '', 14)}<span>Werkstatt</span></button><button class="register-tab mars-hangar-tab ${active === 'insurance' ? 'active' : ''}" data-tab="insurance">${icon('shield-check', '', 14)}<span>Versicherung</span></button></div>`;
    let body = '';
    if (active === 'workshop') {
      const canUpgrade = !!next && this.player.cash >= next.cost;
      const certBtnHtml = this.player?.marsVictoryAwarded
        ? `<button type="button" class="btn-buy" id="btn-show-mars-cert" style="height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; background: linear-gradient(180deg, #D97706, #92400E); color: #FFFBEB;">${icon('award', '', 13)} Ehrenurkunde ansehen</button>`
        : '';
      body = `<div class="tech-category-card"><div class="cat-header-row"><div class="cat-title-wrap">${icon('wrench', '', 16)}<span>EXO-HANGAR</span></div><div class="cat-status-pill">Stufe ${current.tier}/${tiers.length} · <strong style="color:#34d399;">${current.fuelSpeed} L/s · ${current.repairSpeed} HP/s</strong></div></div><div class="segmented-progress-bar">${tiers.map(t => `<div class="seg-step ${t.tier < current.tier ? 'completed' : (t.tier === current.tier ? 'active' : (t.tier === current.tier + 1 ? 'next' : 'locked'))}">Stufe ${t.tier}</div>`).join('')}</div><div class="cat-action-row"><div class="cat-next-desc"><strong>${current.name}</strong><span>${next ? `Nächste Stufe: ${next.name} (${next.fuelSpeed} L/s · ${next.repairSpeed} HP/s)` : 'Maximale Werkstattstufe erreicht'}</span></div>${next ? `<button class="btn-buy" id="btn-upgrade-mars-hangar" ${canUpgrade ? '' : 'disabled'}>Stufe ${next.tier} · €${next.cost.toLocaleString('de-DE')}</button>` : certBtnHtml}</div></div>${this.renderVehicleSwitchCard?.() || ''}${this.renderVehiclePaintCard()}${this.renderDrillerUpgradeCards('mars-hangar')}`;
    } else {
      body = this.scene?.hud?.missionsModal?.renderInsuranceTab?.() || '';
    }
    this.openModal(
      `<div style="display:flex;align-items:center;gap:8px">${icon('wrench', '', 18)}<span>EXO-HANGAR</span></div>`,
      `<div class="register-tab-container" style="display:flex;flex-direction:column;max-width:760px;margin:0 auto;width:100%;box-sizing:border-box;padding:0 4px 50px 4px;gap:0 !important;row-gap:0 !important;">${nav}<div class="register-tab-panel" style="display:flex;flex-direction:column;gap:14px;">${body}</div></div>`
    );
    if (active === 'insurance') {
      this.scene?.hud?.missionsModal?.attachInsuranceListeners?.(this.modalBodyEl, () => this.openMarsHangarModal('insurance'));
    }
    this.modalBodyEl?.querySelectorAll<HTMLElement>('.mars-hangar-tab').forEach(btn => btn.onclick = () => this.openMarsHangarModal(btn.dataset.tab || null));
    this.bindDrillerMountHandlers('mars-hangar', () => this.openMarsHangarModal('workshop'));
    this.bindVehicleSwitchHandlers?.(this.modalBodyEl, () => this.openMarsHangarModal('workshop'));
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openMarsHangarModal('workshop'));
    document.getElementById('btn-upgrade-mars-hangar')?.addEventListener('click', () => { if (!next || this.player.cash < next.cost) return; this.player.cash -= next.cost; this.marsHangarTier = next.tier; soundFx.playUpgrade(); this.openMarsHangarModal('workshop'); this.checkMarsVictoryCertificate(); });
    document.getElementById('btn-show-mars-cert')?.addEventListener('click', () => { soundFx.playClick(); showMarsVictoryCertificate(this.scene); });
  }

  // =========================================================
  // MARS-GEBÄUDE INITIALISIEREN & PLANETEN-WECHSEL
  // =========================================================
}

export function applyMarsModalsMixin(BaseSystemClass: { prototype: any }) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_MarsModalsMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
