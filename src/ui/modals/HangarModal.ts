import { soundFx } from "../../core/SoundEffects.js";
import { icon, COMPONENT_ICONS } from "../IconHelper.js";
import {
  TANK_TIERS,
  HULL_TIERS,
  ENGINE_TIERS,
  CARGO_TIERS,
  SENSOR_TIERS,
  VEHICLE_PAINTS
} from "../../core/Player.js";
import {
  DRILL_DPS,
  DRILL_DATA,
  HANGAR_TIERS,
  EXPEDITION_ITEMS,
  formatDynamiteStockSummary,
  getExpeditionItemPrice,
  getPlanetGadgetDisplayName,
  isExpeditionItemResearched,
  COMPONENT_DATA
} from "../../config/baseConfig.js";
import { XENO_LASER_TIERS } from "../../config/buildingsConfig.js";
import type { BuildingEntry } from "../../core/BaseSystem.js";
import { escapeHtml } from "../../utils/escape.js";

class _HangarModalMixin {
  declare scene: any;
  declare player: any;
  declare currentPlanet: 'earth' | 'mars';
  declare buildings: BuildingEntry[];
  declare purchasableBuildings: BuildingEntry[];
  declare hangarTier: number;
  declare marsHangarTier: number;
  declare activeDockTab?: string;
  declare modalBodyEl: HTMLElement | null;

  declare openModal: (title: string, contentHtml: string, maxWidth?: number) => void;
  declare setFloatingAction: (html: string, onAttach?: (container: HTMLElement) => void) => void;
  declare clearFloatingAction: () => void;
  declare updateBuildingVisuals: () => void;
  declare updateSurfaceVisuals: () => void;
  declare getAvailableCompCount: (compKey: string) => number;
  declare consumeComponent: (compKey: string, count: number) => void;
  declare buyGadget: (key: string, price: number) => boolean;

  renderHangarInsuranceStrip(isMars = false) {
    const p = this.player || {};
    const planetKey = isMars ? 'mars' : 'earth';
    const activeIns = p.activeInsurance && (p.activeInsurance.planet || 'earth') === planetKey ? p.activeInsurance : null;
    const freeFirst = !activeIns && !p.firstRescueUsed;
    const statusColor = activeIns ? '#10b981' : (freeFirst ? '#fbbf24' : '#f87171');
    const statusText = activeIns
      ? `Aktiv: ${escapeHtml(activeIns.layerName)} (bis ${activeIns.maxDepth >= 99999 ? 'Kern' : escapeHtml(activeIns.maxDepth) + ' m'})`
      : (freeFirst ? '1x Kostenlose Erstbergung verfügbar' : 'Kein Bergungsschutz aktiv');

    return `
      <div style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        background: #14171B;
        border: 1px solid ${statusColor};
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

  loadHangarSaveData(data: any) {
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
        onMount: (nextTier: any) => {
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
        onMount: (nextTier: any) => {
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
        onMount: (nextTier: any) => {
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
        onMount: (nextTier: any) => {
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
        onMount: (nextTier: any) => {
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
        onMount: (nextTier: any) => {
          if (this.player.upgradeSensor) {
            this.player.upgradeSensor(nextTier.tier);
          } else {
            this.player.sensorTier = nextTier.tier;
          }
        }
      }
    ];
  }

  renderVehicleSwitchCard() {
    const p = this.player;
    if (!p || !p.alienDrillerUnlocked) return '';
    const isXeno = !!p.alienDrillerActive;
    const callsign = typeof p.getVehicleName === 'function' ? p.getVehicleName() : 'VEIN-01';
    const curLaserTier = Math.max(1, Math.min(3, Number(p.xenoLaserTier) || 1));
    const curLaserMeta = XENO_LASER_TIERS[curLaserTier - 1] || XENO_LASER_TIERS[0];
    const nextMountMeta = curLaserTier < 3 ? XENO_LASER_TIERS[curLaserTier] : null;

    let upgradeRowHtml = '';
    if (nextMountMeta) {
      const haveWater = (p.waterSamples || 0) + ((this as any).marsDepotWaterSamples || 0) + ((this as any).earthDepotWaterSamples || 0);
      const hasCash = p.cash >= nextMountMeta.mountCostCash;
      const compsOk = nextMountMeta.mountComps.every(c => this.getAvailableCompCount(c.key) >= c.count);
      const waterOk = haveWater >= nextMountMeta.mountWater;
      const canMount = hasCash && compsOk && waterOk;
      const compBadges = nextMountMeta.mountComps.map(c => {
        const have = this.getAvailableCompCount(c.key);
        return `<span class="vein-req-inline${have >= c.count ? '' : ' is-missing'}" data-comp-info="${c.key}" title="Tippen für Herkunft &amp; Rezept">${c.count}× ${c.name} (${have}/${c.count})</span>`;
      }).join('');
      const waterBadge = nextMountMeta.mountWater > 0
        ? `<span class="vein-req-inline${waterOk ? '' : ' is-missing'}" data-comp-info="tile_mars_water_sample" title="Tippen für Herkunft &amp; Details">${icon('droplet', '', 12)} ${nextMountMeta.mountWater}× UR-Wasserprobe (${haveWater}/${nextMountMeta.mountWater})</span>`
        : '';
      upgradeRowHtml = `
        <div class="cat-action-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(15,23,42,0.72);border-radius:6px;padding:8px 10px;margin-top:8px;">
          <div style="display:flex;flex-direction:column;gap:4px;flex:1 1 220px;min-width:0;">
            <div style="font-size:11.5px;font-weight:800;color:#f8fafc;">Ausbau: ${nextMountMeta.name} <span class="vein-upgrade-stat" style="margin-left:4px;">${curLaserMeta.rows} → ${nextMountMeta.rows} Reihen</span></div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              <span class="vein-cost-inline${hasCash ? '' : ' is-insufficient'}">${icon('coins', '', 12)} €${nextMountMeta.mountCostCash.toLocaleString('de-DE')}</span>
              ${compBadges}
              ${waterBadge}
            </div>
          </div>
          <button type="button" id="btn-mount-xeno-laser-tier" class="btn-buy" ${canMount ? '' : 'disabled'} style="height:34px;padding:0 14px;font-size:11px;font-weight:800;border-radius:6px;display:inline-flex;align-items:center;gap:6px;">
            ${icon('wrench', '', 13)} Auf ${nextMountMeta.rows} Reihen ausbauen
          </button>
        </div>
      `;
    } else {
      upgradeRowHtml = `
        <div style="margin-top:8px;padding:6px 10px;border-radius:6px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.3);font-size:11px;color:#34d399;font-weight:700;">
          MAX AUSBAU: 7-Reihen-Hyperfräse Omega montiert
        </div>
      `;
    }

    return `
      <div class="tech-category-card" style="border-color: rgba(16, 185, 129, 0.45); background: linear-gradient(155deg, rgba(6, 78, 59, 0.2), rgba(18, 20, 23, 0.92));">
        <div class="cat-header-row">
          <div class="cat-title-wrap" style="color: #34d399;">
            ${icon('sparkles', '', 16)}
            <span>FAHRZEUG-WECHSEL &amp; XENO-AUSBAU</span>
          </div>
          <div class="cat-status-pill" style="color: ${isXeno ? '#34d399' : '#e2e8f0'};">
            Aktiv: <strong>${isXeno ? `XENO-FRÄSE (${curLaserMeta.rows} Reihen)` : escapeHtml(callsign)}</strong>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin-top: 8px;">
          <button type="button" class="btn-switch-vehicle" data-vehicle="standard" style="text-align: left; padding: 10px 12px; border-radius: 6px; cursor: pointer; background: ${!isXeno ? 'rgba(250, 149, 73, 0.14)' : 'rgba(15, 23, 42, 0.65)'}; border: 1px solid ${!isXeno ? 'rgba(250, 149, 73, 0.6)' : 'rgba(148, 163, 184, 0.2)'}; color: #f8fafc;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
              <strong style="font-size:12px;">${escapeHtml(callsign)} (Standard)</strong>
              <span style="font-size:10px;font-weight:800;color:${!isXeno ? '#FA9549' : '#64748b'};">${!isXeno ? 'AKTIV' : 'WÄHLEN'}</span>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;">Klassisches Ketten-Bohrfahrzeug mit allen montierten Modulen &amp; Lackierungen.</div>
          </button>
          <button type="button" class="btn-switch-vehicle" data-vehicle="xeno" style="text-align: left; padding: 10px 12px; border-radius: 6px; cursor: pointer; background: ${isXeno ? 'rgba(16, 185, 129, 0.16)' : 'rgba(15, 23, 42, 0.65)'}; border: 1px solid ${isXeno ? 'rgba(16, 185, 129, 0.65)' : 'rgba(148, 163, 184, 0.2)'}; color: #f8fafc;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
              <strong style="font-size:12px;color:#34d399;">Fortschrittliche Xeno-Fräse</strong>
              <span style="font-size:10px;font-weight:800;color:${isXeno ? '#34d399' : '#64748b'};">${isXeno ? 'AKTIV' : 'WÄHLEN'}</span>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;">${curLaserMeta.rows}-Reihen-Schneidlaser · Singularitätskanone (200 Blöcke) · +500 Fracht · +5.000 L/HP · Hazard-immun.</div>
          </button>
        </div>
        ${upgradeRowHtml}
      </div>
    `;
  }

  bindVehicleSwitchHandlers(container: HTMLElement | null, onReopen?: () => void) {
    if (!container || !this.player?.alienDrillerUnlocked) return;
    container.querySelectorAll<HTMLElement>('.btn-switch-vehicle').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const mode = btn.getAttribute('data-vehicle');
        const wantXeno = mode === 'xeno';
        if (!!this.player.alienDrillerActive === wantXeno) return;
        this.player.setAlienDrillerActive?.(wantXeno);
        soundFx.playClick?.();
        this.scene?.hud?.showToast(
          wantXeno
            ? '🛸 Fortschrittliche Xeno-Fräse aus dem Hangar gerollt!'
            : '🚜 Standard-Bohrfahrzeug wieder im Einsatz.',
          'info'
        );
        this.scene?.events?.emit('player_updated');
        if (typeof onReopen === 'function') onReopen();
      };
    });

    const mountBtn = container.querySelector<HTMLElement>('#btn-mount-xeno-laser-tier');
    if (mountBtn) {
      mountBtn.onclick = (e) => {
        e.stopPropagation();
        const p = this.player;
        const curTier = Math.max(1, Math.min(3, Number(p.xenoLaserTier) || 1));
        const nextMeta = curTier < 3 ? XENO_LASER_TIERS[curTier] : null;
        if (!nextMeta) return;
        const haveWater = (p.waterSamples || 0) + ((this as any).marsDepotWaterSamples || 0) + ((this as any).earthDepotWaterSamples || 0);
        if (p.cash < nextMeta.mountCostCash || haveWater < nextMeta.mountWater) return;
        if (!nextMeta.mountComps.every(c => this.getAvailableCompCount(c.key) >= c.count)) return;

        p.cash -= nextMeta.mountCostCash;
        for (const c of nextMeta.mountComps) {
          this.consumeComponent(c.key, c.count);
        }
        let remW = nextMeta.mountWater;
        if (remW > 0 && (p.waterSamples || 0) > 0) {
          const take = Math.min(remW, p.waterSamples);
          p.waterSamples -= take;
          remW -= take;
        }
        if (remW > 0 && ((this as any).marsDepotWaterSamples || 0) > 0) {
          const take = Math.min(remW, (this as any).marsDepotWaterSamples);
          (this as any).marsDepotWaterSamples -= take;
          remW -= take;
        }
        if (remW > 0 && ((this as any).earthDepotWaterSamples || 0) > 0) {
          const take = Math.min(remW, (this as any).earthDepotWaterSamples);
          (this as any).earthDepotWaterSamples -= take;
        }
        p.xenoLaserTier = nextMeta.tier;
        soundFx.playUpgrade?.();
        this.scene?.hud?.showToast(
          `🛸 XENO-FRÄSE auf ${nextMeta.rows}-Reihen-Laserarray (${nextMeta.name}) ausgebaut!`,
          'success'
        );
        this.scene?.events?.emit('player_updated');
        if (typeof onReopen === 'function') onReopen();
      };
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
          <div class="cat-title-wrap">${icon('sliders-horizontal', '', 15)} Lackierung · ${escapeHtml(this.player?.getVehicleName ? this.player.getVehicleName() : 'VEIN-01')}</div>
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
                ${owned ? '' : `<span style="font-family: var(--font-mono); font-size: 10px; color: ${canAfford ? '#fbbf24' : '#f87171'};">€${pt.cost.toLocaleString('de-DE')}</span>`}
              </button>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  bindVehiclePaintHandlers(container: HTMLElement | null, onReopen?: () => void) {
    if (!container) return;
    container.querySelectorAll<HTMLElement>('.btn-hangar-paint').forEach(btn => {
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

    const getRequiredComps = (tierData: any): any[] => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData: any) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every((mc: any) => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const getMountCompBadge = (tierData: any) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return '<span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Keine Teile nötig</span>';
      return compsNeeded.map((mc: any) => {
        const have = this.getAvailableCompCount(mc.key);
        const isMet = have >= mc.count;
        const iconName = COMPONENT_ICONS[mc.key] || 'box';
        const srcHint = !isMet && mc.source ? ` · → ${mc.source === 'Geologe' ? 'Postfach' : mc.source}` : '';
        return `<span class="vein-req-inline ${isMet ? 'is-met' : 'is-missing'}" data-comp-info="${mc.key}" title="Tippen für Herkunft &amp; Rezept" style="height: auto;">${icon(iconName, '', 11)} ${mc.count}× ${mc.name} <span style="font-size: 10px; opacity: 0.9;">(${have}/${mc.count}${srcHint})</span></span>`;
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
      if (!hasNext || !nextData) {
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
            <div style="display: flex; align-items: center; gap: 10px; flex-shrink: 0; margin-left: auto;">
              <span class="vein-upgrade-stat">
                ${icon('arrow-up', '', 13)} ${nextData.stat}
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
            <div style="display: flex; align-items: center; gap: 10px; flex-shrink: 0; margin-left: auto;">
              <span class="vein-upgrade-stat">
                ${icon('arrow-up', '', 13)} ${nextData.stat}
              </span>
              <div style="width: 118px; min-width: 118px; flex-shrink: 0;">
                ${mountBtnHtml}
              </div>
            </div>
          </div>
        `;
      }

      sectionsHtml += `
        <div class="tech-category-card" id="${prefix}-card-${track.id}" style="margin-bottom: 8px;">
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

  bindDrillerMountHandlers(prefix = 'dock', onMountedCallback: (() => void) | null = null) {
    const tracks = this.getDrillerUpgradeTracks();

    const getRequiredComps = (tierData: any): any[] => {
      if (!tierData) return [];
      if (Array.isArray(tierData.mountComps)) return tierData.mountComps;
      if (tierData.mountComp) return [tierData.mountComp];
      return [];
    };

    const checkMountComp = (tierData: any) => {
      const compsNeeded = getRequiredComps(tierData);
      if (compsNeeded.length === 0) return true;
      return compsNeeded.every((mc: any) => this.getAvailableCompCount(mc.key) >= mc.count);
    };

    const consumeMountComp = (tierData: any) => {
      const compsNeeded = getRequiredComps(tierData);
      compsNeeded.forEach((mc: any) => {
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

  /** Gemeinsamer Ausrüstungs-Tab für Erde-Hangar & Mars-Exo-Hangar. */
  renderHangarGearTabHtml(): string {
    const isMars = (this.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const currentGadgets = this.player.gadgets || { dynamite: 0, fuel_canister: 0, repair_kit: 0 };
    const tubeItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'tube');
    const fuelItems = EXPEDITION_ITEMS.filter(i => i.stationType === 'fuel');
    const gadgetItems = EXPEDITION_ITEMS.filter(i => i.category === 'gadget');

    const stationTracks = [
      {
        id: 'station_tube',
        title: isMars ? 'MARS-ERZFÖRDERMODULE' : 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
        iconName: 'conveyor-belt',
        items: tubeItems,
        resTier: this.player.researchedStationTube || 0
      },
      {
        id: 'station_fuel',
        title: isMars ? 'MARS-TANKMODULE' : 'UNTERTAGE-TANKANLAGEN',
        iconName: 'fuel',
        items: fuelItems,
        resTier: this.player.researchedStationFuel || 0
      }
    ];

    const stationDepthLabels: Record<number, string> = {
      1: 'bis 180 m',
      2: 'bis 950 m',
      3: 'Alle Schichten'
    };

    const tracksHtml = stationTracks.map(track => {
      const totalTiers = 3;
      const curResTier = Math.max(0, Math.min(totalTiers, track.resTier || 0));
      const depthBadge = curResTier > 0 ? (stationDepthLabels[curResTier] || 'Alle Schichten') : 'Nicht erforscht';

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

      const itemsRowsHtml = track.items.map((item) => {
        const displayTier = Math.max(1, curResTier);
        const isRes = curResTier >= 1;
        const count = currentGadgets[item.key] || 0;
        const itemPrice = getExpeditionItemPrice(this.player, item, isMars);
        const canAfford = this.player.cash >= itemPrice;
        const displayName = getPlanetGadgetDisplayName(item.key, item.name, isMars);

        return `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(0, 0, 0, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 44px;">
            <div style="display: flex; align-items: center; gap: 8px; flex: 1 1 220px; min-width: 0; flex-wrap: wrap;">
              <span style="font-size: 10.5px; font-weight: 800; color: #FA9549; background: rgba(250, 149, 73, 0.14); border: 1px solid rgba(250, 149, 73, 0.28); padding: 2px 7px; border-radius: 3px; white-space: nowrap; flex-shrink: 0;">Stufe ${displayTier}</span>
              <strong style="color: #f8fafc; font-size: 12.5px; line-height: 1.25;">${displayName}</strong>
              <span style="background: rgba(250, 149, 73, 0.12); border: 1px solid rgba(250, 149, 73, 0.3); color: #FA9549; font-weight: 700; font-size: 10.5px; padding: 2px 8px; border-radius: 3px; white-space: nowrap; flex-shrink: 0; font-variant-numeric: tabular-nums; display: inline-flex; align-items: center;">
                ${isRes ? depthBadge : item.badge}
              </span>
            </div>
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto;">
              ${isRes ? `
                <span style="font-size: 11px; color: #FA9549; font-family: var(--font-mono); font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums;">Vorrat: ${count}</span>
                <button class="btn-buy-gadget btn-buy" data-gadget="${item.key}" data-price="${itemPrice}" style="min-width: 124px; height: 30px; padding: 0 10px; font-size: 11px; font-weight: 800; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; box-sizing: border-box;" ${canAfford ? '' : 'disabled'}>
                  + Kaufen (€${itemPrice.toLocaleString('de-DE')})
                </button>
              ` : `
                <span style="color: #f87171; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.32); height: 30px; padding: 0 10px; border-radius: 3px; white-space: nowrap; box-sizing: border-box;">
                  ${icon('lock', '', 12)}
                  <span>Im Labor erforschen</span>
                </span>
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
              Stufe ${curResTier}/${totalTiers} • <strong style="color: ${curResTier > 0 ? '#10b981' : '#94a3b8'};">${depthBadge}</strong>
            </div>
          </div>

          ${segmentsHtml}
          <div style="display: flex; flex-direction: column; gap: 4px; margin-top: 6px;">
            ${itemsRowsHtml}
          </div>
        </div>
      `;
    }).join('');

    const gadgetsCardsHtml = gadgetItems.map(g => {
      const count = currentGadgets[g.key] || 0;
      const gPrice = getExpeditionItemPrice(this.player, g, isMars);
      const needsCargoSpace = (g.key === 'fuel_canister' || g.key === 'repair_kit');
      const cargoBlocked = needsCargoSpace && this.player.isCargoFull;
      const canAfford = this.player.cash >= gPrice && !cargoBlocked;
      const isResearched = isExpeditionItemResearched(this.player, g);
      const tntTier = Math.max(1, Math.min(5, this.player.researchedTnt || 1));
      const dynSummary = g.key === 'dynamite' ? formatDynamiteStockSummary(currentGadgets, tntTier) : '';
      const itemTitle = getPlanetGadgetDisplayName(g.key, g.name, isMars, g.key === 'dynamite' ? tntTier : undefined);
      const descSuffix = g.key === 'dynamite' && dynSummary
        ? ` <span style="color:#c084fc;font-weight:700;">(${dynSummary})</span>`
        : '';

      return `
        <div style="
          background: #121417;
          border: 1px solid ${isResearched ? 'rgba(255,255,255,0.12)' : 'rgba(239, 68, 68, 0.25)'};
          box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
          border-radius: 10px;
          padding: 12px 14px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
          min-height: 62px;
          box-sizing: border-box;
          opacity: ${isResearched ? '1' : '0.88'};
        ">
          <div style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 240px;">
            <div style="width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; flex-shrink: 0; color: #a855f7;">
              ${icon(g.icon || 'package', '', 20)}
            </div>
            <div style="min-width: 0; flex: 1 1 auto;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 13px; font-weight: 700; color: #f8fafc; line-height: 1.25;">${itemTitle}</span>
                <span style="font-size: 9.5px; font-weight: 800; padding: 2px 8px; border-radius: 4px; background: rgba(168,85,247,0.16); border: 1px solid rgba(168,85,247,0.28); color: #c084fc; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center;">${g.badge}</span>
              </div>
              <div style="font-size: 11px; color: #94a3b8; line-height: 1.4; margin-top: 4px;">
                ${g.desc}${(needsCargoSpace && !String(g.desc || '').includes('Inventar')) ? ' <span style="color:#FA9549;font-weight:700;">(1 Platz im Inventar)</span>' : ''}${descSuffix}
              </div>
            </div>
          </div>
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
            ${isResearched ? `
              <span class="vein-req-inline is-muted">Vorrat: <strong style="color: #FA9549;">${count}</strong></span>
              <div style="width: 128px; min-width: 128px; flex-shrink: 0;">
                <button class="btn-buy-gadget btn-buy" data-gadget="${g.key}" data-price="${gPrice}" style="width: 100%; height: 32px; padding: 0 8px; font-size: 11px; font-weight: 800; border-radius: 6px; background: ${canAfford ? '#10B981' : '#2A2F37'}; color: ${canAfford ? '#ffffff' : '#94a3b8'}; display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; box-sizing: border-box;" ${canAfford ? '' : 'disabled'}>
                  ${cargoBlocked ? 'Inventar voll' : `+ Kaufen (€${gPrice.toLocaleString('de-DE')})`}
                </button>
              </div>
            ` : `
              <div style="min-width: 168px; flex-shrink: 0;">
                <button class="btn-buy" disabled style="width: 100%; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 700; border-radius: 6px; background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.32); color: #f87171; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; box-sizing: border-box;">
                  ${icon('lock', '', 13)}
                  <span>Im Labor erforschen</span>
                </button>
              </div>
            `}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: -2px;">
          <span style="font-size: 11px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('radio-tower', '', 13)} Untertage-Stationen
          </span>
          <span style="font-size: 10.5px; color: #64748b;">Stationen für Tiefenbohrungen</span>
        </div>
        ${tracksHtml}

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
  }

  openDockModal(tab: string | null = null) {
    if (tab === 'gear') {
      (this as any).openDepotModal?.('shop');
      return;
    }
    if (tab && ['workshop', 'insurance'].includes(tab)) {
      this.activeDockTab = tab;
    }
    if (!this.activeDockTab || !['workshop', 'insurance'].includes(this.activeDockTab)) {
      this.activeDockTab = 'workshop';
    }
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
      const missingComps: string[] = [];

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
            <span class="vein-req-inline ${ok ? 'is-met' : 'is-missing'}" data-comp-info="${mc.key}" title="Tippen für Herkunft &amp; Rezept">
              ${iconStr} ${mc.count}× ${mc.name} (${count}/${mc.count})
            </span>
          `;
        }).join(' ');
      }

      canAffordHangar = hasCash && hasComps;
      if (!hasCash) missingHangarReason = `Fehlendes Bargeld (€${nextHangarData.costCash.toLocaleString('de-DE')})`;
      else if (!hasComps) missingHangarReason = `Fehlende Bauteile: ${missingComps.join(', ')}`;
    }

    const effFuelSpeed = Math.round(curHangarData.fuelSpeed);
    const effRepairSpeed = Math.round(curHangarData.repairSpeed);

    // Register-Tabs: Werkstatt · Versicherung (Ausrüstung liegt exklusiv im Depot)
    const dockTabs = [
      { id: 'workshop', label: 'Werkstatt', icon: 'wrench', badge: null },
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
              <div class="cat-next-desc" style="display: flex; flex-direction: row !important; align-items: center; flex-wrap: wrap; gap: 8px; flex: 1 1 200px; min-width: 0;">
                <strong style="color: #F8FAFC; font-size: 13px; white-space: nowrap;">${nextHangarData.name}</strong>
                <span class="vein-upgrade-stat">${icon('arrow-up', '', 13)} ${nextHangarData.fuelSpeed} L/s</span>
                <span class="vein-cost-inline${this.player.cash >= nextHangarData.costCash ? '' : ' is-insufficient'}">${icon('coins', '', 12)} €${nextHangarData.costCash.toLocaleString('de-DE')}</span>
                ${compsBadgeHtml}
              </div>
              <button id="btn-upgrade-hangar-dock" class="btn-buy" style="min-width: 116px; height: 32px; padding: 0 12px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; flex-shrink: 0; margin-left: auto; ${canAffordHangar ? '' : 'opacity: 0.55; cursor: pointer;'}" title="${!canAffordHangar ? missingHangarReason : `Auf Stufe ${nextHangarData.tier} (${nextHangarData.name}) ausbauen`}">
                ${icon('wrench', '', 12)}
                <span>Ausbauen</span>
              </button>
            ` : `
              <div class="cat-next-desc" style="flex-direction: row !important; flex: 1 1 200px; min-width: 0;"><strong>Maximale Hangar-Stufe erreicht</strong></div>
              <span class="ind-mono" style="color: #10b981; font-weight: 800; font-size: 11px; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.35); padding: 4px 10px; border-radius: 2px; display: inline-flex; align-items: center; gap: 4px; margin-left: auto; flex-shrink: 0;">${icon('award', '', 12)} MAX</span>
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

          <!-- Fahrzeug-Wechsel (sobald Xeno-Fräse gebaut) -->
          ${this.renderVehicleSwitchCard()}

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
      tabContentHtml = this.renderHangarGearTabHtml();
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
      if (!canAffordHangar || !nextHangarData) {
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
        const btn = container.querySelector<HTMLElement>('#btn-hangar-floating-upgrade');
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
      modalBody.querySelectorAll<HTMLElement>('.dock-tab-btn').forEach(btn => {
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
    this.bindVehicleSwitchHandlers(this.modalBodyEl, () => this.openDockModal());
    this.bindVehiclePaintHandlers(this.modalBodyEl, () => this.openDockModal());

    // Gadget-Kauf Handler
    const modalEl = document.getElementById('building-modal');
    if (modalEl) {
      modalEl.querySelectorAll<HTMLElement>('.btn-buy-gadget').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const key = btn.getAttribute('data-gadget');
          const price = parseInt(btn.getAttribute('data-price') || '0', 10);
          if (key && this.buyGadget(key, price)) {
            this.openDockModal();
          }
        };
      });
    }
  }
}

export function applyHangarModalMixin(BaseSystemClass: any) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_HangarModalMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
