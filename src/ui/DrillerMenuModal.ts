import { ORE_DATA } from '../core/GridSystem.js';
import { LIGHT_STYLES, SENSOR_TIERS } from '../core/Player.js';
import { AssetLoader } from '../assets/AssetLoader.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon, drillerVehicleIcon } from './IconHelper.js';
import { closeActiveModal } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard } from './MenuShell.js';
import { showOreInfoModal } from './OreInfoModal.js';
import { escapeHtml, sanitizeCallsign } from '../utils/escape.js';

export function wrapDiagnosticNameLines(str: string, maxChars: number = 22): string[] {
  const s = String(str || '').trim();
  if (s.length <= maxChars) return [s];
  const mid = Math.floor(s.length / 2);
  let bestIdx = -1;
  let bestDist = Infinity;
  for (let i = 4; i < s.length - 3; i++) {
    if (s[i] === ' ' || s[i] === '-') {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }
  if (bestIdx === -1) return [s];
  if (s[bestIdx] === '-') {
    return [s.slice(0, bestIdx + 1), s.slice(bestIdx + 1).trim()];
  }
  return [s.slice(0, bestIdx).trim(), s.slice(bestIdx + 1).trim()];
}

/**
 * Löst bekannte Katalogeinträge aus ORE_DATA auf und escaped jeden Wert, der in HTML-Text
 * oder Attribute interpoliert wird. Frachtschlüssel können auch aus importierten Spielständen stammen.
 */
export interface DrillerCargoDisplay {
  hasCatalogEntry: boolean;
  displayName: string;
  safeKey: string;
  safeName: string;
}

export function resolveDrillerCargoDisplay(key: string): DrillerCargoDisplay {
  const oreDataMap = ORE_DATA as Record<string, any>;
  const catalogEntry = Object.prototype.hasOwnProperty.call(oreDataMap, key) ? oreDataMap[key] : null;
  const hasCatalogEntry = !!catalogEntry && typeof catalogEntry.name === 'string' && catalogEntry.name.length > 0;
  const displayName = hasCatalogEntry ? catalogEntry.name : String(key);
  return {
    hasCatalogEntry,
    displayName,
    safeKey: escapeHtml(key),
    safeName: escapeHtml(displayName)
  };
}

/**
 * DrillerMenuModal.ts
 * Minimalistisches Fahrzeugmenü "Bohrer".
 * Oben: Drei Balken mit Prozentanzeige für Tank, Hülle und Fracht.
 * Darunter: Grid-Style-Inventar mit Steinen und Anzahl.
 */
type LiveStatsEls = {
  fuelPct: HTMLElement | null;
  fuelFill: HTMLElement | null;
  fuelText: HTMLElement | null;
  hullPct: HTMLElement | null;
  hullFill: HTMLElement | null;
  hullText: HTMLElement | null;
  cargoNum: HTMLElement | null;
  cargoFill: HTMLElement | null;
  cargoText: HTMLElement | null;
  depotNum: HTMLElement | null;
  depotFill: HTMLElement | null;
  depotText: HTMLElement | null;
};

export class DrillerMenuModal {
  scene: any;
  player: any;
  baseSystem: any;
  isOpen?: boolean;
  private _liveStatsEls?: LiveStatsEls | null;
  private _liveStatsLast?: Record<string, string>;

  constructor(scene: any, player: any, baseSystem: any) {
    this.scene = scene;
    this.player = player;
    this.baseSystem = baseSystem;
  }

  private _resetLiveStatsCache(): void {
    this._liveStatsEls = null;
    this._liveStatsLast = {};
  }

  private _getLiveStatsEls(): LiveStatsEls {
    if (!this._liveStatsEls) {
      this._liveStatsEls = {
        fuelPct: document.getElementById('driller-menu-fuel-pct'),
        fuelFill: document.getElementById('driller-menu-fuel-fill'),
        fuelText: document.getElementById('driller-menu-fuel-text'),
        hullPct: document.getElementById('driller-menu-hull-pct'),
        hullFill: document.getElementById('driller-menu-hull-fill'),
        hullText: document.getElementById('driller-menu-hull-text'),
        cargoNum: document.getElementById('driller-menu-cargo-num'),
        cargoFill: document.getElementById('driller-menu-cargo-fill'),
        cargoText: document.getElementById('driller-menu-cargo-text'),
        depotNum: document.getElementById('driller-menu-depot-num'),
        depotFill: document.getElementById('driller-menu-depot-fill'),
        depotText: document.getElementById('driller-menu-depot-text')
      };
    }
    return this._liveStatsEls;
  }

  private _setLiveText(el: HTMLElement | null, key: string, value: string): void {
    if (!el) return;
    const last = (this._liveStatsLast ||= {});
    if (last[key] === value) return;
    last[key] = value;
    el.textContent = value;
  }

  private _setLiveStyle(el: HTMLElement | null, key: string, prop: 'width' | 'background' | 'color', value: string): void {
    if (!el) return;
    const last = (this._liveStatsLast ||= {});
    if (last[key] === value) return;
    last[key] = value;
    (el.style as any)[prop] = value;
  }

  open(_initialTab: string = 'cargo'): void {
    // Laufende Motorsounds beim Öffnen des Menüs stoppen
    soundFx.stopAllLoops?.();

    if (this.scene) {
      this.scene.isPaused = true;
    }

    document.body.removeAttribute('data-modal-theme');
    const modalWin = document.querySelector<HTMLElement>('#building-modal .modal-window');
    modalWin?.removeAttribute('data-modal-theme');
    this.render();
    const bodyEl = document.getElementById('modal-body');
    if (bodyEl) {
      bodyEl.scrollTop = 0;
      bodyEl.querySelectorAll<HTMLElement>('.modal-side-main, .register-tab-panel, .driller-scroll-area').forEach(el => {
        el.scrollTop = 0;
      });
    }
  }

  close(): void {
    closeActiveModal(this.scene);
  }

  render(): void {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    // Titel: "BOHRER" bzw. "MARS-ROVER" auf dem Mars mit passendem Fahrzeug-Icon
    const isMars = (this.scene?.currentPlanet === 'mars');
    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; color: #FA9549;">
        ${drillerVehicleIcon(26, '', isMars)}
        <span style="font-weight: 800; letter-spacing: 0.5px;">${isMars ? 'MARS-ROVER' : 'BOHRER'}</span>
      </div>
    `;

    // 1. Oben: Drei Balken und Prozentanzeige für Tank, Hülle und Fracht
    const fuel = Math.max(0, this.player.fuel || 0);
    const maxFuel = this.player.maxFuel || 60;
    const fuelPct = Math.max(0, Math.min(100, Math.round((fuel / maxFuel) * 100)));

    const hull = Math.max(0, this.player.hull || 0);
    const maxHull = this.player.maxHull || 100;
    const hullPct = Math.max(0, Math.min(100, Math.round((hull / maxHull) * 100)));

    const cargo = this.player.cargo || [];
    const cargoCount = this.player.cargoCount;
    const maxCargo = this.player.maxCargo || 10;
    const cargoPct = Math.max(0, Math.min(100, Math.round((cargoCount / maxCargo) * 100)));

    const baseSystem = this.baseSystem || this.scene?.baseSystem;
    const sigInfo = baseSystem?.getVeinLinkSignal ? baseSystem.getVeinLinkSignal() : { connected: true };
    const hasSignal = sigInfo?.connected !== false;
    const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
    const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
    const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, Math.round((depotCount / depotCap) * 100))) : 0;

    const statusBarsHtml = `
      <div style="
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
        gap: 8px;
        margin-bottom: 16px;
      ">
        <!-- Tank -->
        <div style="
          background: rgba(26, 29, 33, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
        ">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 700; color: #cbd5e1; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('fuel', '', 12)} Tank
            </span>
            <span id="driller-menu-fuel-pct" style="font-size: 13px; font-weight: 800; color: #f59e0b; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${fuelPct}%
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-fuel-fill" style="width: ${fuelPct}%; height: 100%; background: #f59e0b; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-fuel-text" style="font-size: 10px; color: #cbd5e1; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${Math.round(fuel)} / ${maxFuel} L
          </div>
        </div>

        <!-- Hülle -->
        <div style="
          background: rgba(26, 29, 33, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
        ">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 700; color: #cbd5e1; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('shield-cog', '', 12)} Hülle
            </span>
            <span id="driller-menu-hull-pct" style="font-size: 13px; font-weight: 800; color: ${hullPct <= 25 ? '#ef4444' : hullPct <= 50 ? '#f59e0b' : '#10b981'}; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${hullPct}%
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-hull-fill" style="width: ${hullPct}%; height: 100%; background: ${hullPct <= 25 ? '#ef4444' : hullPct <= 50 ? '#f59e0b' : '#10b981'}; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-hull-text" style="font-size: 10px; color: #cbd5e1; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${Math.round(hull)} / ${maxHull} HP
          </div>
        </div>

        <!-- Fracht -->
        <div style="
          background: rgba(26, 29, 33, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
        ">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 700; color: #cbd5e1; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('container', '', 12)} Fracht
            </span>
            <span id="driller-menu-cargo-num" style="font-size: 13px; font-weight: 800; color: ${cargoPct >= 100 ? '#ef4444' : '#ffffff'}; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${cargoCount}
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-cargo-fill" style="width: ${cargoPct}%; height: 100%; background: ${cargoPct >= 100 ? '#ef4444' : 'var(--color-cargo, #F8FAFC)'}; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-cargo-text" style="font-size: 10px; color: #cbd5e1; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${cargoCount} / ${maxCargo}
          </div>
        </div>

        <!-- Depot (bei fehlendem VEIN-LINK Netz: "Keine Verbindung") -->
        <div id="driller-menu-card-depot" data-has-signal="${hasSignal ? '1' : '0'}" style="
          background: rgba(26, 29, 33, ${hasSignal ? '0.75' : '0.45'});
          border: 1px solid ${hasSignal ? 'rgba(255, 255, 255, 0.12)' : 'rgba(239, 68, 68, 0.28)'};
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          cursor: default;
          opacity: ${hasSignal ? '1' : '0.72'};
          transition: border-color 0.15s ease, background 0.15s ease;
        " title="${hasSignal ? 'Aktueller Depot-Füllstand (nur Anzeige)' : 'Kein VEIN-LINK Funknetz – Depot nicht erreichbar'}">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 700; color: ${hasSignal ? '#cbd5e1' : '#94a3b8'}; display: inline-flex; align-items: center; gap: 4px;">
              ${icon(hasSignal ? 'boxes' : 'wifi-off', '', 12)} Depot
            </span>
            <span id="driller-menu-depot-num" style="font-size: ${hasSignal ? '13px' : '11px'}; font-weight: 800; color: ${hasSignal ? (depotPct >= 100 ? '#ef4444' : '#a855f7') : '#ef4444'}; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${hasSignal ? depotCount : '--'}
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-depot-fill" style="width: ${hasSignal ? depotPct : 0}%; height: 100%; background: ${depotPct >= 100 ? '#ef4444' : '#a855f7'}; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-depot-text" style="font-size: 10px; color: ${hasSignal ? '#cbd5e1' : '#f87171'}; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${hasSignal ? `${depotCount} / ${depotCap}` : 'Keine Verbindung'}
          </div>
        </div>
      </div>
    `;

    // 2. Ausrüstung & Notfall: Treibstoff und Reparatur
    const fuelCanisters = (this.player.gadgets && this.player.gadgets.fuel_canister) || 0;
    const repairKits = (this.player.gadgets && this.player.gadgets.repair_kit) || 0;
    const canRefuel = fuelCanisters > 0 && fuel < maxFuel;
    const canRepair = repairKits > 0 && hull < maxHull;

    const emergencyActionsHtml = `
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 2px;">
        <!-- Treibstoffkanister -->
        <div style="
          background: rgba(18, 20, 23, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        ">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <div style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; background: rgba(245, 158, 11, 0.15); border-radius: 8px; color: #f59e0b; flex-shrink: 0;">
              ${icon('fuel', '', 18)}
            </div>
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 5px;">
                <span style="font-size: 11.5px; font-weight: 700; color: #f8fafc; white-space: nowrap;">Treibstoff</span>
                <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: rgba(245, 158, 11, 0.2); color: #f59e0b;">+${Math.round(20 + maxFuel * 0.25)}L</span>
              </div>
              <div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">
                Vorrat: <strong style="color: ${fuelCanisters > 0 ? '#FA9549' : '#ef4444'};">${fuelCanisters}</strong>
              </div>
            </div>
          </div>
          <button id="btn-driller-refuel" class="btn-buy" style="
            height: 28px;
            padding: 0 10px;
            font-size: 10.5px;
            font-weight: 800;
            background: ${canRefuel ? '#FA9549' : '#2A2F37'};
            color: ${canRefuel ? '#ffffff' : '#94a3b8'};
            border: none;
            border-radius: 6px;
            white-space: nowrap;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            cursor: ${canRefuel ? 'pointer' : 'default'};
          " ${canRefuel ? '' : 'disabled'}>
            Tanken
          </button>
        </div>

        <!-- Reparatur-Kit -->
        <div style="
          background: rgba(18, 20, 23, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        ">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <div style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; background: rgba(16, 185, 129, 0.15); border-radius: 8px; color: #10b981; flex-shrink: 0;">
              ${icon('wrench', '', 18)}
            </div>
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 5px;">
                <span style="font-size: 11.5px; font-weight: 700; color: #f8fafc; white-space: nowrap;">Reparatur</span>
                <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: rgba(16, 185, 129, 0.2); color: #10b981;">+${Math.round(30 + maxHull * 0.35)}HP</span>
              </div>
              <div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">
                Vorrat: <strong style="color: ${repairKits > 0 ? '#FA9549' : '#ef4444'};">${repairKits}</strong>
              </div>
            </div>
          </div>
          <button id="btn-driller-repair" class="btn-buy" style="
            height: 28px;
            padding: 0 10px;
            font-size: 10.5px;
            font-weight: 800;
            background: ${canRepair ? '#10B981' : '#2A2F37'};
            color: ${canRepair ? '#ffffff' : '#94a3b8'};
            border: none;
            border-radius: 6px;
            white-space: nowrap;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            cursor: ${canRepair ? 'pointer' : 'default'};
          " ${canRepair ? '' : 'disabled'}>
            Reparieren
          </button>
        </div>
      </div>
    `;

    // 3. Fahrerassistenz & Beleuchtung
    const workLightOn = this.player.workLightEnabled !== undefined
      ? !!this.player.workLightEnabled
      : (!!this.player.frontLightEnabled || !!this.player.rearLightEnabled);
    const intensity = Math.max(10, Math.min(100, Math.round(((this.player.lightIntensity ?? 0.9) * 100) / 10) * 10));
    const lockOn = this.player.directionLockEnabled !== false;
    const drillOn = this.player.autoDrillEnabled !== false;

    const mkToggle = (id: string, label: string, sub: string, isOn: boolean, iconName: string): string => `
      <div style="
        background: rgba(18, 20, 23,0.7);
        border: 1px solid rgba(255,255,255,${isOn ? '0.14' : '0.06'});
        border-radius: 10px;
        padding: 8px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      ">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <div style="
            width:28px;height:28px;display:flex;align-items:center;justify-content:center;
            background:${isOn ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : 'rgba(71,85,105,0.15)'};
            border-radius:7px;color:${isOn ? 'var(--color-primary)' : '#64748b'};flex-shrink:0;">
            ${icon(iconName, '', 15)}
          </div>
          <div style="min-width:0;">
            <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">${label}</div>
            ${sub ? `<div style="font-size:9.5px;color:#94a3b8;margin-top:1px;white-space:nowrap;">${sub}</div>` : ''}
          </div>
        </div>
        <button id="${id}" style="
          width:44px;height:24px;border:none;border-radius:12px;cursor:pointer;flex-shrink:0;
          background:${isOn ? 'var(--color-primary)' : '#2A2F37'};
          position:relative;transition:background 0.2s ease;">
          <span style="
            position:absolute;top:3px;left:${isOn ? '22px' : '3px'};
            width:18px;height:18px;border-radius:50%;background:#fff;
            transition:left 0.2s ease;display:block;"></span>
        </button>
      </div>`;

    const cust = this.player.customization || { paint: 'default', unlockedPaints: ['default'], paintPricingVersion: 1, lightStyle: 'halogen', callsign: 'VEIN-01', tabletTheme: 'orange' };

    const assistHtml = `
      <div style="
        background: rgba(8,14,26,0.6);
        border: 1px solid rgba(255,255,255,0.07);
        border-radius: 12px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      ">
        <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.6px;display:flex;align-items:center;gap:5px;margin-bottom:2px;">
          ${icon('settings-2','',11)} Fahrzeug &amp; Assistenz
        </div>

        <!-- Fahrzeugname -->
        <div style="
          background: rgba(18, 20, 23,0.7);
          border: 1px solid rgba(255,255,255,0.1);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        ">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
            <div style="
              width:28px;height:28px;display:flex;align-items:center;justify-content:center;
              background:rgba(var(--color-primary-rgb, 250, 149, 73), 0.14);
              border-radius:7px;color:var(--color-primary);flex-shrink:0;">
              ${icon('tag','',15)}
            </div>
            <div style="min-width:0;">
              <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">Fahrzeugname</div>
              <div style="font-size:9.5px;color:#94a3b8;margin-top:1px;white-space:nowrap;">Rufzeichen im Funk &amp; HUD</div>
            </div>
          </div>
          <input id="input-driller-callsign" type="text" maxlength="16" value="${escapeHtml(cust.callsign || 'VEIN-01')}" style="width: 124px; height: 28px; background: #0B0E12; border: 1px solid rgba(255,255,255,0.16); border-radius: 6px; color: #f8fafc; font-family: var(--font-mono); font-size: 11px; font-weight: 800; padding: 0 9px; text-align: center; box-sizing: border-box; flex-shrink: 0;" />
        </div>

        <!-- Arbeitsbeleuchtung, Lichtstärke & Lichtfarbe -->
        <div style="
          background: rgba(18, 20, 23,0.7);
          border: 1px solid rgba(255,255,255,${workLightOn ? '0.14' : '0.06'});
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        ">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <div style="
                width:28px;height:28px;display:flex;align-items:center;justify-content:center;
                background:${workLightOn ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : 'rgba(71,85,105,0.15)'};
                border-radius:7px;color:${workLightOn ? 'var(--color-primary)' : '#64748b'};flex-shrink:0;">
                ${icon('lightbulb','',15)}
              </div>
              <div style="min-width:0;">
                <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">Arbeitsbeleuchtung</div>
                <div style="font-size:9.5px;color:#94a3b8;margin-top:1px;white-space:nowrap;">Scheinwerfer unter Tage</div>
              </div>
            </div>
            <button id="btn-work-light" style="
              width:44px;height:24px;border:none;border-radius:12px;cursor:pointer;flex-shrink:0;
              background:${workLightOn ? 'var(--color-primary)' : '#2A2F37'};
              position:relative;transition:background 0.2s ease;">
              <span style="
                position:absolute;top:3px;left:${workLightOn ? '22px' : '3px'};
                width:18px;height:18px;border-radius:50%;background:#fff;
                transition:left 0.2s ease;display:block;"></span>
            </button>
          </div>

          <div style="
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding-top: 8px;
            border-top: 1px solid rgba(255,255,255,0.06);
            ${workLightOn ? '' : 'opacity: 0.38; pointer-events: none;'}
          ">
            <style>
              #driller-intensity-slider{
                -webkit-appearance:none;appearance:none;
                width:140px;height:16px;background:transparent;
                outline:none;cursor:pointer;display:block;
                padding:0;margin:0;
              }
              #driller-intensity-slider::-webkit-slider-runnable-track{
                height:4px;border-radius:99px;
                background:linear-gradient(to right, var(--color-primary) calc(8px + (100% - 16px) * var(--p, 0.833)), rgba(255,255,255,0.13) calc(8px + (100% - 16px) * var(--p, 0.833)));
              }
              #driller-intensity-slider::-webkit-slider-thumb{
                -webkit-appearance:none;appearance:none;
                width:16px;height:16px;border-radius:50%;
                background:var(--color-primary);border:2.5px solid #fff;
                box-shadow:0 0 8px rgba(var(--color-primary-rgb, 250, 149, 73), 0.65);
                margin-top:-6px;cursor:pointer;
              }
              #driller-intensity-slider::-moz-range-track{
                height:4px;border-radius:99px;
                background:rgba(255,255,255,0.13);
              }
              #driller-intensity-slider::-moz-range-progress{
                height:4px;border-radius:99px;background:var(--color-primary);
              }
              #driller-intensity-slider::-moz-range-thumb{
                width:13px;height:13px;border-radius:50%;
                background:var(--color-primary);border:2.5px solid #fff;
                box-shadow:0 0 8px rgba(var(--color-primary-rgb, 250, 149, 73), 0.65);cursor:pointer;
              }
            </style>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span style="font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.2px;">Lichtstärke</span>
              <div style="display:inline-flex;align-items:center;gap:10px;">
                <input id="driller-intensity-slider" type="range" min="10" max="100" step="10" value="${intensity}"
                  style="--p:${Math.max(0, Math.min(1, (intensity - 10) / 90))};">
                <span id="driller-intensity-val" style="font-size: 11px; font-weight: 800; color: var(--color-primary); min-width: 34px; text-align: right; font-variant-numeric: tabular-nums;">${intensity}%</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
              <span style="font-size: 10.5px; font-weight: 700; color: #94a3b8; letter-spacing: 0.2px;">Lichtfarbe</span>
              <div style="display:inline-flex;gap:5px;">
                ${LIGHT_STYLES.map(ls => {
                  const curLight = this.player.customization?.lightStyle || 'halogen';
                  const active = (curLight === ls.id) || (ls.id === 'halogen' && !LIGHT_STYLES.some(x => x.id === curLight));
                  return `<button type="button" class="btn-cust-light" data-light="${ls.id}" style="height: 24px; padding: 0 10px; border-radius: 5px; border: 1px solid ${active ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${active ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${active ? '#ffffff' : '#94a3b8'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">${ls.name}</button>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>

        ${mkToggle('btn-dir-lock','Tempomat','Fahrtrichtung durch Halten einrasten', lockOn, 'lock')}
        ${mkToggle('btn-auto-drill','Dauerbohren','Beim Halten durchgehend weiterbohren', drillOn, 'drill')}
      </div>
    `;

    // 4. Darunter: Grid-Style-Inventar mit Steinen und Anzahl
    const oreCounts: Record<string, number> = {};
    cargo.forEach((oreKey: string) => {
      oreCounts[oreKey] = (oreCounts[oreKey] || 0) + 1;
    });

    const oreKeys = Object.keys(oreCounts);

    // Freie Slots exakt basierend auf der verbleibenden Frachtraum-Kapazität
    const emptySlotsCount = Math.max(0, maxCargo - cargoCount);

    let gridItemsHtml = '';

    // Gesamte Ausrüstung im Bohrer-Inventar (Notfall-Kits, Repeater, Dynamit & Untertage-Stationen)
    const g = this.player.gadgets || {};
    const repeaterCount = g.vein_repeater || 0;
    const dynamiteCount = g.dynamite || 0;
    const tubeStationCount = (g.tube_s1 || 0) + (g.tube_s2 || 0) + (g.tube_s3 || 0);
    const fuelStationCount = (g.fuel_s1 || 0) + (g.fuel_s2 || 0) + (g.fuel_s3 || 0);
    const cargoGadgetCards = [
      { key: 'fuel_canister', count: fuelCanisters, name: 'Treibstoff-Kanister', iconName: 'fuel', color: '#FA9549', border: 'rgba(250, 149, 73, 0.35)' },
      { key: 'repair_kit', count: repairKits, name: 'Reparatur-Set', iconName: 'wrench', color: '#10B981', border: 'rgba(16, 185, 129, 0.35)' },
      { key: 'vein_repeater', count: repeaterCount, name: isMars ? 'ARES-Link Repeater' : 'VEIN-Link Repeater', iconName: 'router', color: '#22D3EE', border: 'rgba(34, 211, 238, 0.35)' },
      { key: 'dynamite', count: dynamiteCount, name: 'Dynamit-Sprengsatz', iconName: 'bomb', color: '#EF4444', border: 'rgba(239, 68, 68, 0.35)' },
      { key: 'tube_station', count: tubeStationCount, name: 'Erzförderstation', iconName: 'conveyor-belt', color: '#38BDF8', border: 'rgba(56, 189, 248, 0.35)' },
      { key: 'fuel_station', count: fuelStationCount, name: 'Tankanlage', iconName: 'fuel', color: '#F59E0B', border: 'rgba(245, 158, 11, 0.35)' }
    ];
    cargoGadgetCards.forEach(item => {
      if (item.count <= 0) return;
      gridItemsHtml += `
        <div style="
          position: relative;
          background: rgba(18, 26, 42, 0.9);
          border: 1px solid ${item.border};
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
        " title="${item.name} (${item.count} Plätze im Inventar)">
          <span style="
            position: absolute;
            top: 6px;
            right: 7px;
            color: ${item.color};
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 800;
            line-height: 1;
            font-variant-numeric: tabular-nums;
          ">${item.count}x</span>
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; color: ${item.color};">
            ${icon(item.iconName, '', 24)}
          </div>
          <span class="driller-card-name" style="
            font-size: 10px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            margin-top: 4px;
            line-height: 1.15;
            white-space: normal;
            word-break: break-word;
            max-width: 100%;
          ">${item.name}</span>
        </div>
      `;
    });

    // Erze rendern (Frachtschlüssel können aus importierten Spielständen stammen; bekannte
    // Katalogeinträge auflösen und alles andere escapen, damit beliebige Schlüssel nie rohes HTML/Attribute werden).
    oreKeys.forEach(key => {
      const count = oreCounts[key];
      const { hasCatalogEntry, safeKey, safeName } = resolveDrillerCargoDisplay(key);
      const iconHtml = hasCatalogEntry ? oreIcon(key, 28) : icon('box', '', 28);

      gridItemsHtml += `
        <div class="driller-ore-card" data-key="${safeKey}" style="
          position: relative;
          background: rgba(18, 26, 42, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.08);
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
          transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
        " title="${safeName} (Klicken für Erz-Details)">
          <!-- Anzahl -->
          <span style="
            position: absolute;
            top: 6px;
            right: 7px;
            color: #FA9549;
            font-family: var(--font-mono);
            font-size: 11px;
            font-weight: 800;
            line-height: 1;
            font-variant-numeric: tabular-nums;
          ">${count}x</span>

          <!-- Stein Icon: Lucide "stone" in individueller Erzfarbe -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${iconHtml}
          </div>

          <!-- Stein Name -->
          <span class="driller-card-name" style="
            font-size: 10.5px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            margin-top: 4px;
            line-height: 1.15;
            white-space: normal;
            word-break: break-word;
            max-width: 100%;
          ">${safeName}</span>
        </div>
      `;
    });

    // Leere Slots für den echten Inventar-Grid-Look
    for (let i = 0; i < emptySlotsCount; i++) {
      gridItemsHtml += `
        <div style="
          background: rgba(255, 255, 255, 0.02);
          border-radius: 10px;
          min-height: 90px;
          box-sizing: border-box;
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <span style="color: rgba(255, 255, 255, 0.06); font-size: 14px; font-weight: 700;">•</span>
        </div>
      `;
    }

    const inventoryHtml = `
      <div style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span style="font-size: 11.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('stone', '', 12)} Inventar (${cargoCount}/${maxCargo})
          </span>
          ${cargoCount >= maxCargo ? `
            <span style="background: rgba(239, 68, 68, 0.2); color: #ef4444; font-size: 10px; font-weight: 800; padding: 1px 6px; border-radius: 4px;">
              VOLL
            </span>
          ` : ''}
        </div>

        <div style="
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
          gap: 8px;
        ">
          ${gridItemsHtml}
        </div>
      </div>
    `;

    const prevScrollEl = bodyEl.querySelector('.menu-shell-main');
    const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      renderPdaBar(this.scene, 'driller'),
      `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          ${statusBarsHtml}
          ${emergencyActionsHtml}
          ${assistHtml}
          ${inventoryHtml}

          <button type="button" id="btn-open-system-diagnostics" style="
            width: 100%;
            height: 38px;
            background: rgba(var(--color-primary-rgb, 250, 149, 73), 0.12);
            border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.45);
            border-radius: 8px;
            color: #F8FAFC;
            font-family: var(--font-display);
            font-size: 12px;
            font-weight: 800;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            cursor: pointer;
          ">
            ${icon('activity', '', 15)}
            <span>SYSTEMDIAGNOSE</span>
          </button>
        </div>
      `
    );
    this._resetLiveStatsCache();

    const newScrollEl = bodyEl.querySelector('.menu-shell-main');
    if (newScrollEl && prevScrollTop > 0) {
      newScrollEl.scrollTop = prevScrollTop;
    }

    armModalGhostClickGuard(modalEl);
    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    // Arbeitsbeleuchtung
    const workBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-work-light');
    if (workBtn) {
      workBtn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const current = this.player.workLightEnabled !== undefined
          ? this.player.workLightEnabled
          : this.player.headlightsEnabled;
        this.player?.setWorkLight(!current);
        this.render();
      };
    }
    // Lichtstärke-Slider (Live-Update ohne re-render)
    const slider = bodyEl.querySelector<HTMLInputElement>('#driller-intensity-slider');
    const intensityVal = bodyEl.querySelector<HTMLElement>('#driller-intensity-val');
    if (slider) {
      slider.oninput = (e: Event) => {
        const target = e.target as HTMLInputElement;
        const v = Math.max(10, Math.min(100, Math.round(Number(target.value) / 10) * 10));
        const p = Math.max(0, Math.min(1, (v - 10) / 90));
        if (intensityVal) intensityVal.textContent = `${v}%`;
        slider.style.setProperty('--p', String(p));
        this.player?.setLightIntensity(v / 100);
      };
    }
    // Einrasten
    const lockBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-dir-lock');
    if (lockBtn) {
      lockBtn.onclick = (e: MouseEvent) => { e.stopPropagation(); this.player?.setDirectionLock(this.player.directionLockEnabled === false); this.render(); };
    }
    // Auto-Bohren
    const drillBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-auto-drill');
    if (drillBtn) {
      drillBtn.onclick = (e: MouseEvent) => { e.stopPropagation(); this.player?.setAutoDrill(this.player.autoDrillEnabled === false); this.render(); };
    }

    // Personalisierung: Fahrzeugname, Arbeitslicht, Tablet-Farbe
    const callsignInput = bodyEl.querySelector<HTMLInputElement>('#input-driller-callsign');
    if (callsignInput) {
      callsignInput.onchange = () => {
        const val = sanitizeCallsign(callsignInput.value, 'VEIN-01');
        this.player.customization = this.player.customization || {};
        this.player.customization.callsign = val;
        callsignInput.value = val;
        this.scene?.events?.emit('player_updated');
      };
    }
    bodyEl.querySelectorAll<HTMLButtonElement>('.btn-cust-light').forEach(btn => {
      btn.onclick = () => {
        soundFx.playClick?.();
        this.player.customization = this.player.customization || {};
        this.player.customization.lightStyle = btn.dataset.light;
        this.player.applyCustomization?.();
        this.scene?.events?.emit('player_updated');
        this.render();
      };
    });

    // Klick auf Notfall-Ausrüstung im Driller-Menü
    const refuelBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-driller-refuel');
    if (refuelBtn) {
      refuelBtn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        if (this.player?.useFuelCanister()) {
          this.render();
        }
      };
    }

    const repairBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-driller-repair');
    if (repairBtn) {
      repairBtn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        if (this.player?.useRepairKit()) {
          this.render();
        }
      };
    }

    // Systemdiagnose (3D-Blueprint-Modal)
    const diagBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-open-system-diagnostics');
    if (diagBtn) {
      diagBtn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        soundFx.playClick?.();
        this.openDiagnosticsModal();
      };
    }

    // Klick auf Erz-Karten im Bohrermenü öffnet das Info-Popup
    bodyEl.querySelectorAll<HTMLElement>('.driller-ore-card').forEach(card => {
      card.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showOreInfoModal(key, this.scene);
        }
      };
    });
  }

  openDiagnosticsModal(): void {
    if (typeof document === 'undefined' || !this.player) return;
    const existing = document.getElementById('vein-diagnostics-modal');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const p = this.player;
    const isMars = (this.scene?.currentPlanet === 'mars');
    const paintId = p.customization?.paint || 'default';
    const bsDiag = this.baseSystem || this.scene?.baseSystem;
    const sigInfo = bsDiag?.getVeinLinkSignal ? bsDiag.getVeinLinkSignal() : { connected: true };
    const radioName = isMars ? 'ARES-LINK Funkmodul' : 'VEIN-LINK Funkmodul';
    const radioStat = sigInfo?.connected ? 'Fest verbaut · Aktiv' : 'Fest verbaut · Kein Netz';

    const drillData = p.getDrillData ? p.getDrillData() : { name: 'Standard-Bohrer' };
    const tankData = p.getTankData ? p.getTankData() : { name: 'Standard-Tank' };
    const hullData = p.getHullData ? p.getHullData() : { name: 'Leichtmetall' };
    const engineData = p.getEngineData ? p.getEngineData() : { name: 'Standard-Antrieb' };
    const cargoData = p.getCargoData ? p.getCargoData() : { name: 'Basis-Frachtraum' };
    const sensorTier = Math.max(1, Math.min(SENSOR_TIERS.length, p.sensorTier || 1));
    const sensorData = SENSOR_TIERS[sensorTier - 1] || SENSOR_TIERS[0];

    const effPct = Math.round(((p.fuelEfficiency || 1) - 1) * 100);
    const fuelVal = `${Math.round(p.fuel || 0)} / ${Math.round(p.maxFuel || 60)} L`;
    const hullVal = `${Math.round(p.hull || 0)} / ${Math.round(p.maxHull || 50)} HP`;
    const cargoVal = `${p.cargoCount} / ${p.maxCargo || 12} Slots`;
    const drillVal = `${Math.round(p.drillPower || 38)} DPS`;
    const sensorVal = `${(p.sensorRadius || 1.8).toFixed(1)} m Reichweite`;
    const flightMs = ((p.flightSpeed || 140) / 32).toFixed(1);
    const moveMs = ((p.moveSpeed || 139) / 32).toFixed(1);
    const engineVal = `Schub ${flightMs} · ${moveMs} m/s`;

    // Einheitliche taktische Akzentfarbe für alle Gunsmith-Badges (kein Regenbogen-Mix)
    const ACCENT = '#FA9549';
    const LINE_STROKE = 'rgba(203, 213, 225, 0.55)';

    const renderGunsmithNode = (x: number, y: number, glyphSvg: string, label: string, badgeTag: string, modName: string, statLine: string): string => {
      const tagW = badgeTag.length > 2 ? 24 : 18;
      const nameLines = wrapDiagnosticNameLines(modName, 22);
      const isTwoLine = nameLines.length > 1;
      const nameSvg = isTwoLine
        ? `<text x="47" y="19" fill="#F8FAFC" font-family="Inter, sans-serif" font-size="10.2" font-weight="800">${escapeHtml(nameLines[0])}</text>
           <text x="47" y="30.5" fill="#F8FAFC" font-family="Inter, sans-serif" font-size="10.2" font-weight="800">${escapeHtml(nameLines[1])}</text>`
        : `<text x="47" y="24" fill="#F8FAFC" font-family="Inter, sans-serif" font-size="11" font-weight="800">${escapeHtml(nameLines[0])}</text>`;
      return `
      <g transform="translate(${x}, ${y})">
        <!-- CoD-Style quadratischer Aufsatz-Badge -->
        <rect x="0" y="0" width="38" height="38" rx="2" fill="rgba(20, 24, 31, 0.88)" stroke="${ACCENT}" stroke-width="1.2" stroke-opacity="0.82"/>
        <rect x="1" y="1" width="36" height="36" rx="1.5" fill="${ACCENT}" fill-opacity="0.08"/>
        <!-- Kleiner Tier-/Standard-Tag oben links -->
        <rect x="-5" y="-5" width="${tagW}" height="12" rx="1.5" fill="${ACCENT}"/>
        <text x="${-5 + tagW / 2}" y="4" text-anchor="middle" fill="#0B0E12" font-family="JetBrains Mono, monospace" font-size="7.8" font-weight="900">${escapeHtml(badgeTag)}</text>
        <!-- Bauteil-Icon im Quadrat -->
        <g transform="translate(9, 9)" stroke="${ACCENT}" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
          ${glyphSvg}
        </g>
        <!-- Freischwebende Typografie rechts neben dem Badge (immer 100% ausgeschrieben) -->
        <text x="47" y="${isTwoLine ? '8' : '10'}" fill="${ACCENT}" font-family="JetBrains Mono, monospace" font-size="8.4" font-weight="800" letter-spacing="1.1">${escapeHtml(label)}</text>
        ${nameSvg}
        <text x="47" y="${isTwoLine ? '42.5' : '37'}" fill="#CBD5E1" font-family="JetBrains Mono, monospace" font-size="9.5" font-weight="700">${escapeHtml(statLine)}</text>
      </g>
    `;
    };

    const glyphs = {
      fuel: '<path d="M10 2.5C10 2.5 5 8.2 5 12a5 5 0 0 0 10 0c0-3.8-5-9.5-5-9.5z"/>',
      hull: '<path d="M10 2L3.5 5v5c0 4.2 2.8 7.5 6.5 8.5 3.7-1 6.5-4.3 6.5-8.5V5L10 2z"/>',
      cargo: '<rect x="3" y="5" width="14" height="11" rx="1.5"/><path d="M3 9h14M8 9v7"/>',
      sensor: '<circle cx="10" cy="10" r="2"/><path d="M6.2 6.2a5.5 5.5 0 0 0 0 7.6M13.8 6.2a5.5 5.5 0 0 1 0 7.6M3.5 3.5a9.2 9.2 0 0 0 0 13M16.5 3.5a9.2 9.2 0 0 1 0 13"/>',
      radio: '<path d="M10 17v-6"/><circle cx="10" cy="9" r="1.5"/><path d="M6.8 6.2a4.8 4.8 0 0 0 0 5.6M13.2 6.2a4.8 4.8 0 0 1 0 5.6M4.2 3.8a8.4 8.4 0 0 0 0 10.4M15.8 3.8a8.4 8.4 0 0 1 0 10.4"/>',
      drill: '<polygon points="3,5 17,10 3,15"/><line x1="7" y1="6.5" x2="7" y2="13.5"/><line x1="11" y1="8" x2="11" y2="12"/>',
      engine: '<rect x="2" y="7" width="16" height="7" rx="3.5"/><circle cx="6" cy="10.5" r="1.4"/><circle cx="10" cy="10.5" r="1.4"/><circle cx="14" cy="10.5" r="1.4"/>'
    };

    // Hochauflösende (12x Retina-Vektor) Version des echten Ingame-Bohrers (inkl. Bohrkopf-Tier & Lackierung, komplett unverpixelt)
    let spriteDataUrl = '';
    try {
      spriteDataUrl = AssetLoader.renderDrillerPreviewDataUrl(p.drillTier || 1, paintId, 12);
    } catch (_) {}
    if (!spriteDataUrl) {
      try {
        const rightBase = `player_drill_t${Math.max(1, Math.min(10, p.drillTier || 1))}_right`;
        const paintedKey = p.getPaintedTextureKey ? p.getPaintedTextureKey(rightBase) : rightBase;
        const srcImg = this.scene?.textures?.get(paintedKey)?.getSourceImage?.();
        if (srcImg && typeof srcImg.toDataURL === 'function') spriteDataUrl = srcImg.toDataURL();
      } catch (_) {}
    }

    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px; color: #FA9549;">
        ${icon('activity', '', 20)}
        <span style="font-weight: 800; letter-spacing: 0.5px;">SYSTEMDIAGNOSE</span>
      </div>
    `;

    const diagHtml = `
      <div style="position: relative; width: 100%; height: 100%; min-height: 290px; display: flex; flex-direction: column; justify-content: center; align-items: center; background: radial-gradient(circle at 50% 50%, #1a2433 0%, #0d1118 58%, #080a0f 100%); border-radius: 4px; overflow: hidden; user-select: none;">
        <!-- Zurück zum Bohrer-Menü -->
        <button type="button" id="btn-diag-back-driller" style="position: absolute; top: 8px; left: 8px; z-index: 5; background: rgba(18, 22, 29, 0.85); border: 1px solid rgba(255,255,255,0.16); border-radius: 4px; color: #E2E8F0; height: 28px; padding: 0 10px; font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; cursor: pointer;">
          ${icon('arrow-left', '', 13)}
          <span>BOHRER</span>
        </button>

        <svg viewBox="0 0 820 380" style="width: 100%; max-height: calc(100vh - 110px); display: block;">
          <defs>
            <pattern id="cadGridDiag" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(56, 189, 248, 0.055)" stroke-width="0.8"/>
            </pattern>
          </defs>
          <rect width="820" height="380" fill="url(#cadGridDiag)"/>

          <!-- Subtile Boden-Plattform unter den Ketten -->
          <ellipse cx="410" cy="266" rx="132" ry="18" fill="rgba(2, 6, 23, 0.68)" stroke="rgba(56, 189, 248, 0.24)" stroke-width="1" stroke-dasharray="5 4"/>

          <!-- Hochauflösender Ingame-Bohrer (12x Vektor-Canvas, glatt gerendert) -->
          ${spriteDataUrl ? `<image href="${spriteDataUrl}" x="290" y="110" width="240" height="160" preserveAspectRatio="xMidYMid meet" />` : ''}

          <!-- Feine einheitliche Gunsmith-Verbindungslinien exakt auf die Bauteile -->
          <!-- 1. Treibstofftank (hinteres Dach) -->
          <polyline points="236,52 302,52 364,146" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="364" cy="146" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 2. Sensor / Radar (mittleres Dach, gerade hoch) -->
          <line x1="394" y1="62" x2="394" y2="146" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="394" cy="146" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 3. VEIN-LINK Funkmodul (vorderes Dach / Antennen-Sektion) -->
          <polyline points="552,78 498,78 448,146" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="448" cy="146" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 4. Karosserie / Hülle (Seitenpanzerung) -->
          <polyline points="224,185 320,185 386,184" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="386" cy="184" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 5. Bohrkopf (Bohrspitze rechts) -->
          <polyline points="586,195 510,188" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="510" cy="188" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 6. Frachtraum (Heckbereich) -->
          <polyline points="256,317 308,317 352,196" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="352" cy="196" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 7. Antrieb & Ketten (Kettenfahrwerk) -->
          <polyline points="474,321 442,321 416,244" fill="none" stroke="${LINE_STROKE}" stroke-width="1.15"/>
          <circle cx="416" cy="244" r="3.4" fill="${ACCENT}" stroke="#080A0F" stroke-width="1.5"/>

          <!-- 7 einheitliche CoD-Gunsmith-Nodes (alle Begriffe voll ausgeschrieben) -->
          ${renderGunsmithNode(28, 36, glyphs.fuel, 'TREIBSTOFFTANK', `T${p.tankTier || 1}`, tankData.name, effPct > 0 ? `${fuelVal} · +${effPct}%` : fuelVal)}
          ${renderGunsmithNode(375, 18, glyphs.sensor, 'SENSOR / RADAR', `T${sensorTier}`, sensorData.name, sensorVal)}
          ${renderGunsmithNode(558, 58, glyphs.radio, 'FUNKMODUL', 'STD', radioName, radioStat)}
          ${renderGunsmithNode(18, 166, glyphs.hull, 'KAROSSERIE', `T${p.hullTier || 1}`, hullData.name, hullVal)}
          ${renderGunsmithNode(592, 176, glyphs.drill, 'BOHRKOPF', `T${p.drillTier || 1}`, drillData.name, drillVal)}
          ${renderGunsmithNode(46, 298, glyphs.cargo, 'FRACHTRAUM', `T${p.cargoTier || 1}`, cargoData.name, cargoVal)}
          ${renderGunsmithNode(480, 302, glyphs.engine, 'ANTRIEB', `T${p.engineTier || 1}`, engineData.name, engineVal)}
        </svg>
      </div>
    `;

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      renderPdaBar(this.scene, 'driller'),
      diagHtml
    );
    this._resetLiveStatsCache();

    armModalGhostClickGuard(modalEl);
    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    bodyEl.querySelector('#btn-diag-back-driller')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playClick?.();
      this.render();
    });
  }

  syncLiveStats(): void {
    if (!this.isOpen || !this.player) return;
    const els = this._getLiveStatsEls();
    const fuel = Math.max(0, this.player.fuel || 0);
    const maxFuel = this.player.maxFuel || 60;
    const fuelPct = Math.max(0, Math.min(100, Math.round((fuel / maxFuel) * 100)));

    this._setLiveText(els.fuelPct, 'fuelPct', `${fuelPct}%`);
    this._setLiveStyle(els.fuelFill, 'fuelFillWidth', 'width', `${fuelPct}%`);
    this._setLiveText(els.fuelText, 'fuelText', `${Math.round(fuel)} / ${maxFuel} L`);

    const hull = Math.max(0, this.player.hull || 0);
    const maxHull = this.player.maxHull || 100;
    const hullPct = Math.max(0, Math.min(100, Math.round((hull / maxHull) * 100)));
    const hullColor = hullPct <= 25 ? '#ef4444' : hullPct <= 50 ? '#f59e0b' : '#10b981';

    this._setLiveText(els.hullPct, 'hullPct', `${hullPct}%`);
    this._setLiveStyle(els.hullPct, 'hullPctColor', 'color', hullColor);
    this._setLiveStyle(els.hullFill, 'hullFillWidth', 'width', `${hullPct}%`);
    this._setLiveStyle(els.hullFill, 'hullFillColor', 'background', hullColor);
    this._setLiveText(els.hullText, 'hullText', `${Math.round(hull)} / ${maxHull} HP`);

    // Fracht Live-Aktualisierung
    const cargoCount = this.player.cargoCount;
    const maxCargo = this.player.maxCargo || 10;
    const cargoPct = Math.max(0, Math.min(100, Math.round((cargoCount / maxCargo) * 100)));
    const cargoFull = cargoPct >= 100;

    this._setLiveText(els.cargoNum, 'cargoNum', `${cargoCount}`);
    this._setLiveStyle(els.cargoNum, 'cargoNumColor', 'color', cargoFull ? '#ef4444' : '#ffffff');
    this._setLiveStyle(els.cargoFill, 'cargoFillWidth', 'width', `${cargoPct}%`);
    this._setLiveStyle(els.cargoFill, 'cargoFillColor', 'background', cargoFull ? '#ef4444' : 'var(--color-cargo, #F8FAFC)');
    this._setLiveText(els.cargoText, 'cargoText', `${cargoCount} / ${maxCargo}`);

    // Depot Live-Aktualisierung (nur bei aktivem VEIN-LINK Netz Werte zeigen)
    const baseSystem = this.baseSystem || this.scene?.baseSystem;
    const sig = baseSystem?.getVeinLinkSignal ? baseSystem.getVeinLinkSignal() : { connected: true };
    const hasSignal = sig?.connected !== false;
    const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
    const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
    const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, Math.round((depotCount / depotCap) * 100))) : 0;

    this._setLiveText(els.depotNum, 'depotNum', hasSignal ? `${depotCount}` : '--');
    this._setLiveStyle(els.depotNum, 'depotNumColor', 'color', hasSignal ? (depotPct >= 100 ? '#ef4444' : '#a855f7') : '#ef4444');
    this._setLiveStyle(els.depotFill, 'depotFillWidth', 'width', `${hasSignal ? depotPct : 0}%`);
    this._setLiveStyle(els.depotFill, 'depotFillColor', 'background', depotPct >= 100 ? '#ef4444' : '#a855f7');
    this._setLiveText(els.depotText, 'depotText', hasSignal ? `${depotCount} / ${depotCap}` : 'Keine Verbindung');
    this._setLiveStyle(els.depotText, 'depotTextColor', 'color', hasSignal ? '#cbd5e1' : '#f87171');
  }
}
