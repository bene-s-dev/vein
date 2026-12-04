import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon, itemDisplayIcon, getRefinedOreName, drillerVehicleIcon } from './IconHelper.js';
import { notifyModalClosed, closeActiveModal } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapWithSideRail } from './MenuShell.js';
import { showOreInfoModal } from './OreInfoModal.js';

/**
 * DrillerMenuModal.js
 * Minimalistisches Fahrzeugmenü "Bohrer".
 * Oben: Drei Balken mit Prozentanzeige für Tank, Hülle und Fracht.
 * Darunter: Grid-Style-Inventar mit Steinen und Anzahl.
 */
export class DrillerMenuModal {
  constructor(scene, player, baseSystem) {
    this.scene = scene;
    this.player = player;
    this.baseSystem = baseSystem;
  }

  open(_initialTab = 'cargo') {
    // Laufende Motorsounds beim Öffnen des Menüs stoppen
    soundFx.stopAllLoops?.();

    if (this.scene) {
      this.scene.isPaused = true;
    }

    this.render();
  }

  close() {
    closeActiveModal(this.scene);
  }

  render() {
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
    const cargoCount = cargo.length;
    const maxCargo = this.player.maxCargo || 10;
    const cargoPct = Math.max(0, Math.min(100, Math.round((cargoCount / maxCargo) * 100)));

    const baseSystem = this.baseSystem || this.scene?.baseSystem;
    const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
    const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
    const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, Math.round((depotCount / depotCap) * 100))) : 0;

    const statusBarsHtml = `
      <div style="
        display: grid;
        grid-template-columns: repeat(4, 1fr);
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
            <span id="driller-menu-cargo-num" style="font-size: 13px; font-weight: 800; color: ${cargoPct >= 100 ? '#ef4444' : '#FA9549'}; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${cargoCount}
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-cargo-fill" style="width: ${cargoPct}%; height: 100%; background: ${cargoPct >= 100 ? '#ef4444' : '#FA9549'}; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-cargo-text" style="font-size: 10px; color: #cbd5e1; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${cargoCount} / ${maxCargo}
          </div>
        </div>

        <!-- Depot -->
        <div id="driller-menu-card-depot" style="
          background: rgba(26, 29, 33, 0.75);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 5px;
          cursor: pointer;
          transition: border-color 0.15s ease, background 0.15s ease;
        " title="Depot-Lager (Klick zum Öffnen)">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 11px; font-weight: 700; color: #cbd5e1; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('boxes', '', 12)} Depot
            </span>
            <span id="driller-menu-depot-num" style="font-size: 13px; font-weight: 800; color: ${depotPct >= 100 ? '#ef4444' : '#a855f7'}; width: 44px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; display: inline-block;">
              ${depotCount}
            </span>
          </div>
          <div style="height: 6px; background: rgba(0, 0, 0, 0.5); border-radius: 99px; overflow: hidden;">
            <div id="driller-menu-depot-fill" style="width: ${depotPct}%; height: 100%; background: ${depotPct >= 100 ? '#ef4444' : '#a855f7'}; border-radius: 99px; transition: width 0.2s ease;"></div>
          </div>
          <div id="driller-menu-depot-text" style="font-size: 10px; color: #cbd5e1; text-align: right; font-variant-numeric: tabular-nums; font-weight: 600;">
            ${depotCount} / ${depotCap}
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
                <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: rgba(245, 158, 11, 0.2); color: #f59e0b;">+20L +25%</span>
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
                <span style="font-size: 9px; font-weight: 800; padding: 1px 4px; border-radius: 4px; background: rgba(16, 185, 129, 0.2); color: #10b981;">+30HP +35%</span>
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
    const intensity = Math.round((this.player.lightIntensity ?? 0.85) * 100);
    const lockOn = this.player.directionLockEnabled !== false;
    const drillOn = this.player.autoDrillEnabled !== false;
    const minimapOn = this.scene?.hud ? this.scene.hud.isMinimapEnabled : (localStorage.getItem('vein_minimap_enabled') !== 'false');
    const curZoom = this.scene?.hud ? (this.scene.hud.minimapZoomLevel || 1.0) : (Number(localStorage.getItem('vein_minimap_zoom')) || 1.0);
    const curPos = this.scene?.hud ? (this.scene.hud.minimapPosition || 'top-left') : (localStorage.getItem('vein_minimap_position') || 'top-left');

    const mkToggle = (id, label, sub, isOn, iconName) => `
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
            background:${isOn ? 'rgba(245,158,11,0.18)' : 'rgba(71,85,105,0.15)'};
            border-radius:7px;color:${isOn ? '#f59e0b' : '#64748b'};flex-shrink:0;">
            ${icon(iconName, '', 15)}
          </div>
          <div style="min-width:0;">
            <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">${label}</div>
            ${sub ? `<div style="font-size:9.5px;color:#94a3b8;margin-top:1px;white-space:nowrap;">${sub}</div>` : ''}
          </div>
        </div>
        <button id="${id}" style="
          width:44px;height:24px;border:none;border-radius:12px;cursor:pointer;flex-shrink:0;
          background:${isOn ? '#10B981' : '#2A2F37'};
          position:relative;transition:background 0.2s ease;">
          <span style="
            position:absolute;top:3px;left:${isOn ? '22px' : '3px'};
            width:18px;height:18px;border-radius:50%;background:#fff;
            transition:left 0.2s ease;display:block;"></span>
        </button>
      </div>`;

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
          ${icon('settings-2','',11)} Beleuchtung & Fahrerassistenz
        </div>

        <!-- Arbeitsbeleuchtung & Lichtstärke in einer gemeinsamen Card (ohne horizontale Trennlinie) -->
        <div style="
          background: rgba(18, 20, 23,0.7);
          border: 1px solid rgba(255,255,255,${workLightOn ? '0.14' : '0.06'});
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        ">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <div style="
                width:28px;height:28px;display:flex;align-items:center;justify-content:center;
                background:${workLightOn ? 'rgba(245,158,11,0.18)' : 'rgba(71,85,105,0.15)'};
                border-radius:7px;color:${workLightOn ? '#f59e0b' : '#64748b'};flex-shrink:0;">
                ${icon('lightbulb','',15)}
              </div>
              <div style="min-width:0;">
                <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">Arbeitsbeleuchtung</div>
              </div>
            </div>
            <button id="btn-work-light" style="
              width:44px;height:24px;border:none;border-radius:12px;cursor:pointer;flex-shrink:0;
              background:${workLightOn ? '#10B981' : '#2A2F37'};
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
            gap: 2px;
            padding-top: 2px;
            ${workLightOn ? '' : 'opacity: 0.38; pointer-events: none;'}
          ">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <span style="font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 0.3px;">Lichtstärke:</span>
              <span id="driller-intensity-val" style="font-size: 11px; font-weight: 800; color: #f59e0b; min-width: 32px; text-align: right;">${intensity}%</span>
            </div>
            <style>
              #driller-intensity-slider{
                -webkit-appearance:none;appearance:none;
                width:100%;height:16px;background:transparent;
                outline:none;cursor:pointer;display:block;
                padding:0;margin:1px 0;
              }
              #driller-intensity-slider::-webkit-slider-runnable-track{
                height:4px;border-radius:99px;
                background:linear-gradient(to right, #f59e0b calc(8px + (100% - 16px) * var(--p, 0.833)), rgba(255,255,255,0.13) calc(8px + (100% - 16px) * var(--p, 0.833)));
              }
              #driller-intensity-slider::-webkit-slider-thumb{
                -webkit-appearance:none;appearance:none;
                width:16px;height:16px;border-radius:50%;
                background:#f59e0b;border:2.5px solid #fff;
                box-shadow:0 0 8px rgba(245,158,11,0.6);
                margin-top:-6px;cursor:pointer;
              }
              #driller-intensity-slider::-moz-range-track{
                height:4px;border-radius:99px;
                background:rgba(255,255,255,0.13);
              }
              #driller-intensity-slider::-moz-range-progress{
                height:4px;border-radius:99px;background:#f59e0b;
              }
              #driller-intensity-slider::-moz-range-thumb{
                width:13px;height:13px;border-radius:50%;
                background:#f59e0b;border:2.5px solid #fff;
                box-shadow:0 0 8px rgba(245,158,11,0.6);cursor:pointer;
              }
            </style>
            <input id="driller-intensity-slider" type="range" min="10" max="100" value="${intensity}"
              style="--p:${Math.max(0, Math.min(1, (intensity - 10) / 90))};">
          </div>
        </div>

        <!-- Mienen-Navi mit Weitsicht-Zoomstufen (ohne horizontale Trennlinie) -->
        <div style="
          background: rgba(18, 20, 23,0.7);
          border: 1px solid rgba(255,255,255,${minimapOn ? '0.14' : '0.06'});
          border-radius: 10px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        ">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <div style="
                width:28px;height:28px;display:flex;align-items:center;justify-content:center;
                background:${minimapOn ? 'rgba(250, 149, 73,0.18)' : 'rgba(71,85,105,0.15)'};
                border-radius:7px;color:${minimapOn ? '#FA9549' : '#64748b'};flex-shrink:0;">
                ${icon('map', '', 15)}
              </div>
              <div style="min-width:0;">
                <div style="font-size:11px;font-weight:700;color:#f8fafc;white-space:nowrap;">Mienen-Navi</div>
                <div style="font-size:9.5px;color:#94a3b8;margin-top:1px;white-space:nowrap;">Zeigt Tunnel & Position im Cockpit</div>
              </div>
            </div>
            <button id="btn-toggle-minimap" style="
              width:44px;height:24px;border:none;border-radius:12px;cursor:pointer;flex-shrink:0;
              background:${minimapOn ? '#10B981' : '#2A2F37'};
              position:relative;transition:background 0.2s ease;">
              <span style="
                position:absolute;top:3px;left:${minimapOn ? '22px' : '3px'};
                width:18px;height:18px;border-radius:50%;background:#fff;
                transition:left 0.2s ease;display:block;"></span>
            </button>
          </div>

          ${minimapOn ? `
            <div style="
              display: flex;
              align-items: center;
              justify-content: space-between;
              padding-top: 2px;
              gap: 8px;
            ">
              <span style="font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 0.3px;">
                Zoom:
              </span>
              <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                <button class="driller-minimap-zoom-btn" data-zoom="1.0" style="
                  padding: 4px 8px; font-size: 10px; font-weight: 800; border-radius: 6px;
                  border: 1px solid ${curZoom === 1.0 ? '#FA9549' : 'rgba(255,255,255,0.1)'};
                  background: ${curZoom === 1.0 ? 'rgba(250, 149, 73,0.2)' : 'rgba(18, 20, 23,0.6)'};
                  color: ${curZoom === 1.0 ? '#FA9549' : '#94a3b8'}; cursor: pointer; transition: all 0.15s ease;">
                  Standard
                </button>
                <button class="driller-minimap-zoom-btn" data-zoom="0.25" style="
                  padding: 4px 8px; font-size: 10px; font-weight: 800; border-radius: 6px;
                  border: 1px solid ${curZoom === 0.25 ? '#FA9549' : 'rgba(255,255,255,0.1)'};
                  background: ${curZoom === 0.25 ? 'rgba(250, 149, 73,0.2)' : 'rgba(18, 20, 23,0.6)'};
                  color: ${curZoom === 0.25 ? '#FA9549' : '#94a3b8'}; cursor: pointer; transition: all 0.15s ease;">
                  100m
                </button>
                <button class="driller-minimap-zoom-btn" data-zoom="0.1" style="
                  padding: 4px 8px; font-size: 10px; font-weight: 800; border-radius: 6px;
                  border: 1px solid ${curZoom === 0.1 ? '#FA9549' : 'rgba(255,255,255,0.1)'};
                  background: ${curZoom === 0.1 ? 'rgba(250, 149, 73,0.2)' : 'rgba(18, 20, 23,0.6)'};
                  color: ${curZoom === 0.1 ? '#FA9549' : '#94a3b8'}; cursor: pointer; transition: all 0.15s ease;">
                  250m
                </button>
                <button class="driller-minimap-zoom-btn" data-zoom="0.05" style="
                  padding: 4px 8px; font-size: 10px; font-weight: 800; border-radius: 6px;
                  border: 1px solid ${curZoom === 0.05 ? '#FA9549' : 'rgba(255,255,255,0.1)'};
                  background: ${curZoom === 0.05 ? 'rgba(250, 149, 73,0.2)' : 'rgba(18, 20, 23,0.6)'};
                  color: ${curZoom === 0.05 ? '#FA9549' : '#94a3b8'}; cursor: pointer; transition: all 0.15s ease;">
                  500m
                </button>
              </div>
            </div>

            <div style="
              display: flex;
              align-items: center;
              justify-content: space-between;
              padding-top: 2px;
              gap: 8px;
            ">
              <span style="font-size: 10px; font-weight: 700; color: #94a3b8; letter-spacing: 0.3px;">
                Position:
              </span>
              <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                ${[
                  { id: 'top-left', label: 'Oben L' },
                  { id: 'top-right', label: 'Oben R' },
                  { id: 'bottom-left', label: 'Unten L' },
                  { id: 'bottom-right', label: 'Unten R' }
                ].map(p => `
                  <button class="driller-minimap-pos-btn" data-pos="${p.id}" style="
                    padding: 4px 8px; font-size: 10px; font-weight: 800; border-radius: 1px;
                    border: 1px solid ${curPos === p.id ? '#FA9549' : 'rgba(255,255,255,0.1)'};
                    background: ${curPos === p.id ? 'rgba(250, 149, 73,0.2)' : 'rgba(18, 20, 23,0.6)'};
                    color: ${curPos === p.id ? '#FA9549' : '#94a3b8'}; cursor: pointer; transition: all 0.15s ease;">
                    ${p.label}
                  </button>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        ${mkToggle('btn-dir-lock','Auto-Pilot','Richtung durch Halten fixieren', lockOn, 'lock')}
        ${mkToggle('btn-auto-drill','Auto-Vortrieb','Automatisch durch Gestein bohren', drillOn, 'drill')}
      </div>
    `;

    // 4. Darunter: Grid-Style-Inventar mit Steinen und Anzahl
    const oreCounts = {};
    cargo.forEach(oreKey => {
      oreCounts[oreKey] = (oreCounts[oreKey] || 0) + 1;
    });

    const oreKeys = Object.keys(oreCounts);

    // Freie Slots exakt basierend auf der verbleibenden Frachtraum-Kapazität
    const emptySlotsCount = Math.max(0, maxCargo - cargoCount);

    let gridItemsHtml = '';

    // Erze rendern
    oreKeys.forEach(key => {
      const count = oreCounts[key];
      const data = ORE_DATA[key] || { name: key, value: 0 };

      gridItemsHtml += `
        <div class="driller-ore-card" data-key="${key}" style="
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
        " title="${data.name} (Klicken für Erz-Details)">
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
          ">${count}x</span>

          <!-- Stein Icon: Lucide "stone" in individueller Erzfarbe -->
          <div style="display: flex; align-items: center; justify-content: center; width: 34px; height: 34px;">
            ${oreIcon(key, 28)}
          </div>

          <!-- Stein Name -->
          <span class="driller-card-name" style="
            font-size: 11px;
            font-weight: 700;
            color: #f8fafc;
            text-align: center;
            margin-top: 6px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 100%;
          ">${data.name}</span>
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

    bodyEl.innerHTML = wrapWithSideRail(
      renderPdaBar(this.scene, 'driller'),
      `
        <div style="display: flex; flex-direction: column; gap: 12px;">
          ${statusBarsHtml}
          ${emergencyActionsHtml}
          ${assistHtml}
          ${inventoryHtml}
        </div>
      `
    );

    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    // Arbeitsbeleuchtung
    const workBtn = bodyEl.querySelector('#btn-work-light');
    if (workBtn) {
      workBtn.onclick = (e) => {
        e.stopPropagation();
        const current = this.player.workLightEnabled !== undefined
          ? this.player.workLightEnabled
          : this.player.headlightsEnabled;
        this.player?.setWorkLight(!current);
        this.render();
      };
    }
    // Lichtstärke-Slider (Live-Update ohne re-render)
    const slider = bodyEl.querySelector('#driller-intensity-slider');
    const intensityVal = bodyEl.querySelector('#driller-intensity-val');
    if (slider) {
      slider.oninput = (e) => {
        const v = Number(e.target.value);
        const p = Math.max(0, Math.min(1, (v - 10) / 90));
        if (intensityVal) intensityVal.textContent = `${v}%`;
        slider.style.setProperty('--p', String(p));
        this.player?.setLightIntensity(v / 100);
      };
    }
    // Minimap Cockpit An / Aus
    const minimapBtn = bodyEl.querySelector('#btn-toggle-minimap');
    if (minimapBtn) {
      minimapBtn.onclick = (e) => {
        e.stopPropagation();
        const nextState = !minimapOn;
        if (this.scene?.hud) {
          this.scene.hud.setMinimapEnabled(nextState);
        } else {
          localStorage.setItem('vein_minimap_enabled', nextState ? 'true' : 'false');
        }
        this.render();
      };
    }

    // Minimap Weitsicht-Zoom
    bodyEl.querySelectorAll('.driller-minimap-zoom-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        soundFx.playClick?.();
        const z = Number(btn.getAttribute('data-zoom')) || 1.0;
        if (this.scene?.hud) {
          this.scene.hud.setMinimapZoom(z);
        } else {
          localStorage.setItem('vein_minimap_zoom', String(z));
        }
        this.render();
      };
    });

    // Minimap Bildschirm-Position
    bodyEl.querySelectorAll('.driller-minimap-pos-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        soundFx.playClick?.();
        const pos = btn.getAttribute('data-pos') || 'top-left';
        if (this.scene?.hud?.setMinimapPosition) {
          this.scene.hud.setMinimapPosition(pos);
        } else {
          localStorage.setItem('vein_minimap_position', pos);
        }
        this.render();
      };
    });
    // Einrasten
    const lockBtn = bodyEl.querySelector('#btn-dir-lock');
    if (lockBtn) {
      lockBtn.onclick = (e) => { e.stopPropagation(); this.player?.setDirectionLock(this.player.directionLockEnabled === false); this.render(); };
    }
    // Auto-Bohren
    const drillBtn = bodyEl.querySelector('#btn-auto-drill');
    if (drillBtn) {
      drillBtn.onclick = (e) => { e.stopPropagation(); this.player?.setAutoDrill(this.player.autoDrillEnabled === false); this.render(); };
    }

    // Klick auf Notfall-Ausrüstung im Driller-Menü
    const refuelBtn = bodyEl.querySelector('#btn-driller-refuel');
    if (refuelBtn) {
      refuelBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.player?.useFuelCanister()) {
          this.render();
        }
      };
    }

    const repairBtn = bodyEl.querySelector('#btn-driller-repair');
    if (repairBtn) {
      repairBtn.onclick = (e) => {
        e.stopPropagation();
        if (this.player?.useRepairKit()) {
          this.render();
        }
      };
    }

    // Klick auf Depot-Card öffnet das Depot-Lager
    const depotCard = bodyEl.querySelector('#driller-menu-card-depot');
    if (depotCard) {
      depotCard.onclick = (e) => {
        e.stopPropagation();
        const baseSystem = this.baseSystem || this.scene?.baseSystem;
        const isMars = (baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        if (isMars && baseSystem?.openMarsDepotModal) baseSystem.openMarsDepotModal();
        else if (baseSystem?.openDepotModal) baseSystem.openDepotModal();
      };
    }

    // Klick auf Erz-Karten im Bohrermenü öffnet das Info-Popup
    bodyEl.querySelectorAll('.driller-ore-card').forEach(card => {
      card.onclick = (e) => {
        e.stopPropagation();
        const key = card.getAttribute('data-key');
        if (key) {
          showOreInfoModal(key, this.scene);
        }
      };
    });
  }

  syncLiveStats() {
    if (!this.isOpen || !this.player) return;
    const fuel = Math.max(0, this.player.fuel || 0);
    const maxFuel = this.player.maxFuel || 60;
    const fuelPct = Math.max(0, Math.min(100, Math.round((fuel / maxFuel) * 100)));

    const fuelPctEl = document.getElementById('driller-menu-fuel-pct');
    if (fuelPctEl) fuelPctEl.textContent = `${fuelPct}%`;
    const fuelFillEl = document.getElementById('driller-menu-fuel-fill');
    if (fuelFillEl) fuelFillEl.style.width = `${fuelPct}%`;
    const fuelTxtEl = document.getElementById('driller-menu-fuel-text');
    if (fuelTxtEl) fuelTxtEl.textContent = `${Math.round(fuel)} / ${maxFuel} L`;

    const hull = Math.max(0, this.player.hull || 0);
    const maxHull = this.player.maxHull || 100;
    const hullPct = Math.max(0, Math.min(100, Math.round((hull / maxHull) * 100)));
    const hullColor = hullPct <= 25 ? '#ef4444' : hullPct <= 50 ? '#f59e0b' : '#10b981';

    const hullPctEl = document.getElementById('driller-menu-hull-pct');
    if (hullPctEl) {
      hullPctEl.textContent = `${hullPct}%`;
      hullPctEl.style.color = hullColor;
    }
    const hullFillEl = document.getElementById('driller-menu-hull-fill');
    if (hullFillEl) {
      hullFillEl.style.width = `${hullPct}%`;
      hullFillEl.style.background = hullColor;
    }
    const hullTxtEl = document.getElementById('driller-menu-hull-text');
    if (hullTxtEl) hullTxtEl.textContent = `${Math.round(hull)} / ${maxHull} HP`;

    // Fracht Live-Aktualisierung
    const cargo = this.player.cargo || [];
    const cargoCount = cargo.length;
    const maxCargo = this.player.maxCargo || 10;
    const cargoPct = Math.max(0, Math.min(100, Math.round((cargoCount / maxCargo) * 100)));

    const cargoNumEl = document.getElementById('driller-menu-cargo-num');
    if (cargoNumEl) {
      cargoNumEl.textContent = `${cargoCount}`;
      cargoNumEl.style.color = cargoPct >= 100 ? '#ef4444' : '#FA9549';
    }
    const cargoFillEl = document.getElementById('driller-menu-cargo-fill');
    if (cargoFillEl) {
      cargoFillEl.style.width = `${cargoPct}%`;
      cargoFillEl.style.background = cargoPct >= 100 ? '#ef4444' : '#FA9549';
    }
    const cargoTxtEl = document.getElementById('driller-menu-cargo-text');
    if (cargoTxtEl) cargoTxtEl.textContent = `${cargoCount} / ${maxCargo}`;

    // Depot Live-Aktualisierung
    const baseSystem = this.baseSystem || this.scene?.baseSystem;
    const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
    const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
    const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, Math.round((depotCount / depotCap) * 100))) : 0;

    const depotNumEl = document.getElementById('driller-menu-depot-num');
    if (depotNumEl) {
      depotNumEl.textContent = `${depotCount}`;
      depotNumEl.style.color = depotPct >= 100 ? '#ef4444' : '#a855f7';
    }
    const depotFillEl = document.getElementById('driller-menu-depot-fill');
    if (depotFillEl) {
      depotFillEl.style.width = `${depotPct}%`;
      depotFillEl.style.background = depotPct >= 100 ? '#ef4444' : '#a855f7';
    }
    const depotTxtEl = document.getElementById('driller-menu-depot-text');
    if (depotTxtEl) depotTxtEl.textContent = `${depotCount} / ${depotCap}`;
  }
}
