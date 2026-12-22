import { ORE_DATA } from "../../core/GridSystem.js";
import { soundFx } from "../../core/SoundEffects.js";
import { icon, COMPONENT_ICONS, oreIcon } from "../IconHelper.js";
import { showOnceFeatureHint, renderHelpToggleButton, renderHelpDrawer, attachHelpToggles } from "../FeatureHints.js";
import {
  PURCHASABLE_BUILDING_TIERS,
  COMPONENT_DATA,
  DRONE_ORE_WEIGHTS,
  pickWeightedDroneOre,
  getDroneCycleSec,
  getPowerPlantDroneSpeedMult
} from "../../config/baseConfig.js";
import { escapeHtml } from "../../utils/escape.js";

export { DRONE_ORE_WEIGHTS, pickWeightedDroneOre };

/** Wertfaktor eines Erzes für die Drohnen-Flugdauer (Basiswert €120, Fallback 1). */
export function getDroneOreValueFactor(oreKey: string | null | undefined): number {
  if (!oreKey) return 1;
  const value = (ORE_DATA as Record<string, any>)[oreKey]?.value;
  if (value === null || value === undefined) return 1;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return 1;
  return numeric / 120;
}

/** Flugdauer einer Drohne für das tatsächlich geförderte Erz (inkl. Kraftwerk-Boost). */
export function getDroneDeliveryCycleSec(
  baseIntervalSec: number,
  oreKey: string | null | undefined,
  speedMult = 1
): number {
  const value = oreKey ? Number((ORE_DATA as Record<string, any>)[oreKey]?.value) || 0 : 0;
  return getDroneCycleSec(baseIntervalSec, value, speedMult);
}

interface DroneUnit {
  idx: number;
  timer: number;
  duration: number;
  phase: 'launching' | 'mining' | 'returning';
  progress?: number;
  carryingOre: string;
  sprite: any;
  cargoDot: any;
}

interface SteamParticle {
  gfx: any;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface PurchasableBuilding {
  id: string;
  title: string;
  label?: string;
  isBuilt: boolean;
  tier?: number;
  gx?: number;
  height?: number;
  powerMode?: string;
  targetOre?: string;
  autoTransfer?: boolean;
  coalTarget?: string;
  storedOres?: string[];
  accumulatedCash?: number;
  _steamTimer?: number;
  textLabel?: { setText: (t: string) => void };
}

class _DronePowerModalMixin {
  declare scene: any;
  declare player: any;
  declare depot: any;
  declare refinery: any;
  declare currentPlanet: string;
  declare purchasableBuildings: PurchasableBuilding[];
  declare droneUnits: DroneUnit[];
  declare _steamParticles: SteamParticle[];
  declare getDepotTotalCount: () => number;
  declare getDepotCapacity: () => number;
  declare getDepotTotalCountFor?: (planet: 'earth' | 'mars') => number;
  declare getDepotCapacityFor?: (planet: 'earth' | 'mars') => number;
  declare getAvailableCompCount: (key: string) => number;

  /** Erd-Depot ist das Ziel der Drohnen – nie das aktive (Mars-)Depot befragen. */
  getEarthDepotTotalCount(): number {
    if (typeof this.getDepotTotalCountFor === 'function') return this.getDepotTotalCountFor('earth');
    return typeof this.getDepotTotalCount === 'function' ? this.getDepotTotalCount() : 0;
  }

  getEarthDepotCapacity(): number {
    if (typeof this.getDepotCapacityFor === 'function') return this.getDepotCapacityFor('earth');
    return typeof this.getDepotCapacity === 'function' ? this.getDepotCapacity() : 0;
  }
  declare consumeComponent: (key: string, count: number) => void;
  declare openModal: (title: string, content: string, maxWidth?: number) => void;

  getPowerPlantBuilding(): PurchasableBuilding | null {
    return (this.purchasableBuildings || []).find(b => b.id === 'powerplant') || null;
  }

  getDroneHangarBuilding() {
    return (this.purchasableBuildings || []).find(b => b.id === 'drone_hangar') || null;
  }

  getPowerPlantMode() {
    const pp = this.getPowerPlantBuilding();
    if (!pp || !pp.isBuilt) return 'grid';
    return pp.powerMode || 'grid';
  }

  getPowerPlantFactorySpeedMult() {
    const pp = this.getPowerPlantBuilding();
    if (!pp || !pp.isBuilt || (pp.powerMode || 'grid') !== 'factory') return 1.0;
    const t = Math.max(1, Math.min(3, pp.tier || 1));
    return t === 1 ? 1.25 : (t === 2 ? 1.45 : 1.70);
  }

  getPowerPlantDroneSpeedMult() {
    const pp = this.getPowerPlantBuilding();
    if (!pp || !pp.isBuilt) return 1.0;
    return getPowerPlantDroneSpeedMult(pp.powerMode || 'grid', pp.tier);
  }

  ensureDroneTexture() {
    if (!this.scene?.textures || this.scene.textures.exists('surface_mining_drone')) return;
    const tex = this.scene.textures.createCanvas('surface_mining_drone', 24, 15);
    if (!tex) return;
    const ctx = tex.context;
    ctx.clearRect(0, 0, 24, 15);
    // 1. Mini-Kettenfahrwerk (unten)
    ctx.fillStyle = '#090d16';
    ctx.fillRect(2, 10, 18, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(3, 11, 16, 3);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(4, 12, 2, 1);
    ctx.fillRect(10, 12, 2, 1);
    ctx.fillRect(16, 12, 2, 1);
    // 2. Kompakte autonome Fahrzeug-Karosserie (Industrie-Orange/Gelb)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(3, 4, 15, 7);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(4, 5, 13, 5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(5, 5, 11, 3);
    // 3. Autonomer Sensor-Balken (Cyan-Visier vorn) + Dach-Antenne
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(12, 6, 4, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(13, 6, 2, 2);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(6, 1, 1, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(5.5, 0, 2, 1.5);
    // 4. Mini-Bohrspitze vorn rechts
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(18, 6);
    ctx.lineTo(23, 8);
    ctx.lineTo(18, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(20, 7.5, 2, 1);
    tex.refresh();
  }

  clearDroneVisuals() {
    if (this.droneUnits && this.droneUnits.length) {
      this.droneUnits.forEach(u => {
        try { u.sprite?.destroy(); } catch (_) { }
        try { u.cargoDot?.destroy(); } catch (_) { }
      });
    }
    this.droneUnits = [];
    if (this._steamParticles && this._steamParticles.length) {
      this._steamParticles.forEach(p => {
        try { p.gfx?.destroy(); } catch (_) { }
      });
    }
    this._steamParticles = [];
  }

  getSelectableDroneOres(pb: PurchasableBuilding | null | undefined): string[] {
    const curTier = Math.max(1, Math.min(3, pb?.tier || 1));
    const tierData = PURCHASABLE_BUILDING_TIERS.drone_hangar[curTier - 1];
    const allowed: string[] = tierData?.ores || ['coal', 'copper', 'iron', 'tin'];
    // Spoiler-Schutz: Nur Erze anbieten, die der Spieler wirklich schon entdeckt hat
    const discovered = allowed.filter(k => this.player?.isOreDiscovered ? this.player.isOreDiscovered(k) : (k === 'coal' || k === 'copper'));
    return discovered.length > 0 ? discovered : ['coal', 'copper'];
  }

  pickDroneOre(pb: PurchasableBuilding | null | undefined): string {
    const candidates = this.getSelectableDroneOres(pb);
    const target = pb?.targetOre || 'auto';
    if (target !== 'auto' && candidates.includes(target)) {
      return target;
    }
    return pickWeightedDroneOre(candidates);
  }

  deliverDroneOre(pb: PurchasableBuilding, oreKey: string, maxCapacity: number): 'factory' | 'depot' | 'silo' | 'full' {
    // 1. Kohle-Direktleitung in den Fabrik-Ofen (wenn gewählt)
    if (oreKey === 'coal' && pb.coalTarget === 'factory' && this.refinery) {
      const curFuel = this.refinery.fuelCoal || 0;
      if (curFuel < 999) {
        this.refinery.fuelCoal = curFuel + 1;
        return 'factory';
      }
    }
    // 2. Auto-Transfer ins Erd-Depot (wenn aktiviert und Platz vorhanden)
    if (pb.autoTransfer && this.depot) {
      if (this.getEarthDepotTotalCount() < this.getEarthDepotCapacity()) {
        if (!this.depot.ores) this.depot.ores = {};
        this.depot.ores[oreKey] = (this.depot.ores[oreKey] || 0) + 1;
        return 'depot';
      }
    }
    // 3. Fallback: Drohnen-Silo
    pb.storedOres = pb.storedOres || [];
    if (pb.storedOres.length < maxCapacity) {
      pb.storedOres.push(oreKey);
      return 'silo';
    }
    return 'full';
  }

  updateDroneFleet(pb: PurchasableBuilding, dt: number) {
    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const tierData = PURCHASABLE_BUILDING_TIERS.drone_hangar[curTier - 1];
    const droneCount = Math.max(1, Math.min(3, curTier));
    const baseInterval = tierData?.intervalSec || 18;
    const speedMult = this.getPowerPlantDroneSpeedMult();
    const maxCapacity = tierData?.capacity || 12;

    if (!this.droneUnits) this.droneUnits = [];

    // Drohnen-Einheiten an gekaufte Anzahl anpassen (1..3)
    while (this.droneUnits.length < droneCount) {
      const idx = this.droneUnits.length;
      const carryingOre = this.pickDroneOre(pb);
      const cycleSec = getDroneDeliveryCycleSec(baseInterval, carryingOre, speedMult);
      const stagger = (idx / droneCount) * cycleSec;
      this.droneUnits.push({
        idx,
        timer: stagger,
        duration: cycleSec,
        phase: 'launching',
        carryingOre,
        sprite: null,
        cargoDot: null
      });
    }
    while (this.droneUnits.length > droneCount) {
      const removed = this.droneUnits.pop();
      try { removed?.sprite?.destroy(); } catch (_) { }
      try { removed?.cargoDot?.destroy(); } catch (_) { }
    }

    const isEarth = (this.currentPlanet !== 'mars' && this.scene?.currentPlanet !== 'mars');
    if (isEarth) {
      this.ensureDroneTexture();
    }

    const hangarX = (pb.gx ?? -16) * 32;
    const groundY = -8; // Fährt bodennah als autonomes Kettenfahrzeug über die Basis
    const shaftX = 19.5 * 32; // Schacht-Eingang

    for (let i = 0; i < this.droneUnits.length; i++) {
      const u = this.droneUnits[i];
      const carriedOre = u.carryingOre || this.pickDroneOre(pb);
      const cycleSec = getDroneDeliveryCycleSec(baseInterval, carriedOre, speedMult);

      // Bei Geschwindigkeits-/Erzwechsel den Fortschritt anteilig übertragen,
      // damit ein längerer vorheriger Zyklus nicht mehrere Lieferungen auf einmal auslöst.
      if (u.duration > 0 && Math.abs(u.duration - cycleSec) > 1e-9) {
        u.timer = Math.min(cycleSec, (u.timer / u.duration) * cycleSec);
      }
      u.duration = cycleSec;
      u.timer += dt;

      if (u.timer >= cycleSec) {
        u.timer -= cycleSec;
        const oreToDeliver = carriedOre;
        this.deliverDroneOre(pb, oreToDeliver, maxCapacity);
        u.carryingOre = this.pickDroneOre(pb);
      }

      const p = Math.max(0, Math.min(1, u.timer / cycleSec));
      // Phasen: 0..0.30 Fahrt zum Schacht & Einfahrt, 0.30..0.70 Schürfen unter Tage, 0.70..1.0 Rückfahrt mit Erz
      if (p < 0.30) {
        u.phase = 'launching';
      } else if (p < 0.70) {
        u.phase = 'mining';
      } else {
        u.phase = 'returning';
      }
      u.progress = p;

      // Sichtbare Oberflächen-Animation auf der Erde (autonomes Mini-Kettenfahrzeug)
      if (isEarth && this.scene?.add) {
        if (!u.sprite && this.scene.textures?.exists('surface_mining_drone')) {
          u.sprite = this.scene.add.image(hangarX, groundY, 'surface_mining_drone').setDepth(14);
          u.cargoDot = this.scene.add.circle(hangarX, groundY - 6, 2.5, 0xFA9549, 1).setDepth(14);
        }
        if (u.sprite) {
          const laneOffset = (i - 1) * 5;
          const driveBounce = Math.abs(Math.sin(u.timer * 14 + i)) * 0.9;
          if (u.phase === 'launching') {
            const t = p / 0.30;
            if (t < 0.84) {
              const k = t / 0.84;
              const x = hangarX + (shaftX - hangarX) * k;
              u.sprite.setPosition(x, groundY - driveBounce).setAlpha(1).setVisible(true).setFlipX(false);
            } else {
              const k = (t - 0.84) / 0.16;
              const y = groundY + k * 34;
              u.sprite.setPosition(shaftX + laneOffset, y).setAlpha(Math.max(0, 1 - k)).setVisible(true).setFlipX(false);
            }
            if (u.cargoDot) u.cargoDot.setVisible(false);
          } else if (u.phase === 'mining') {
            u.sprite.setVisible(false);
            if (u.cargoDot) u.cargoDot.setVisible(false);
          } else {
            const t = (p - 0.70) / 0.30;
            const oreHex = (ORE_DATA as Record<string, any>)[u.carryingOre]?.color || '#FA9549';
            const oreColorNum = parseInt(String(oreHex).replace('#', ''), 16) || 0xFA9549;
            if (t < 0.16) {
              const k = t / 0.16;
              const y = groundY + (1 - k) * 34;
              u.sprite.setPosition(shaftX + laneOffset, y).setAlpha(k).setVisible(true).setFlipX(true);
              if (u.cargoDot) u.cargoDot.setPosition(u.sprite.x + 4, u.sprite.y - 5).setFillStyle(oreColorNum, k).setVisible(true);
            } else {
              const k = (t - 0.16) / 0.84;
              const x = shaftX + (hangarX - shaftX) * k;
              const y = groundY - driveBounce;
              u.sprite.setPosition(x, y).setAlpha(1).setVisible(true).setFlipX(true);
              if (u.cargoDot) u.cargoDot.setPosition(x + 4, y - 5).setFillStyle(oreColorNum, 1).setVisible(true);
            }
          }
        }
      } else if (u.sprite) {
        u.sprite.setVisible(false);
        if (u.cargoDot) u.cargoDot.setVisible(false);
      }
    }
  }

  updatePowerPlantVisuals(pb: PurchasableBuilding, dt: number) {
    const isEarth = (this.currentPlanet !== 'mars' && this.scene?.currentPlanet !== 'mars');
    if (!this._steamParticles) this._steamParticles = [];

    if (!isEarth || !this.scene?.add) {
      if (this._steamParticles.length) {
        this._steamParticles.forEach(p => { try { p.gfx?.destroy(); } catch (_) { } });
        this._steamParticles = [];
      }
      return;
    }

    pb._steamTimer = (pb._steamTimer || 0) + dt;
    if (pb._steamTimer >= 0.75 && this._steamParticles.length < 10) {
      pb._steamTimer = 0;
      const baseX = (pb.gx ?? 42) * 32 + (Math.random() - 0.5) * 14;
      const baseY = -(pb.height || 76) - 2;
      const mode = pb.powerMode || 'grid';
      const tint = mode === 'factory' ? 0xfdba74 : (mode === 'drones' ? 0x7dd3fc : 0xd1fae5);
      const gfx = this.scene.add.circle(baseX, baseY, 3 + Math.random() * 2.5, tint, 0.42).setDepth(13);
      this._steamParticles.push({
        gfx,
        vx: 6 + Math.random() * 7,
        vy: -(14 + Math.random() * 10),
        life: 0,
        maxLife: 1.9 + Math.random() * 0.7
      });
    }

    for (let i = this._steamParticles.length - 1; i >= 0; i--) {
      const sp = this._steamParticles[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        try { sp.gfx?.destroy(); } catch (_) { }
        this._steamParticles.splice(i, 1);
        continue;
      }
      const k = sp.life / sp.maxLife;
      sp.gfx.x += sp.vx * dt;
      sp.gfx.y += sp.vy * dt;
      sp.gfx.setScale(1 + k * 1.9);
      sp.gfx.setAlpha(Math.max(0, 0.42 * (1 - k)));
    }
  }

  // 4a. Drohnen-Hangar Modal (Flottensteuerung, Drohnen-Kauf 1->3, Ziel-Erz & Kohle-Auto-Transfer)
  openDroneModal() {
    const pb = this.purchasableBuildings.find(b => b.id === 'drone_hangar');
    if (!pb || !pb.isBuilt) return;
    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const tiers = PURCHASABLE_BUILDING_TIERS.drone_hangar;
    const curData = tiers[curTier - 1];
    const hasNext = curTier < 3;
    const nextData = hasNext ? tiers[curTier] : null;

    // storedOres können aus importierten Spielständen stammen; nur bekannte Katalogerze rendern.
    const rawStoredOres = Array.isArray(pb.storedOres) ? pb.storedOres : [];
    const ores = rawStoredOres.filter((o: any): o is string => typeof o === 'string' && Object.prototype.hasOwnProperty.call(ORE_DATA, o));
    const selectableOres = this.getSelectableDroneOres(pb);
    const activeTarget = (pb.targetOre && pb.targetOre !== 'auto' && selectableOres.includes(pb.targetOre)) ? pb.targetOre : 'auto';
    const autoTransfer = !!pb.autoTransfer;
    const coalTarget = pb.coalTarget === 'factory' ? 'factory' : 'depot';
    const powerSpeedMult = this.getPowerPlantDroneSpeedMult();
    const baseCycleSec = getDroneDeliveryCycleSec(curData.intervalSec || 18, null, powerSpeedMult);
    const targetedCycleSec = activeTarget !== 'auto'
      ? getDroneDeliveryCycleSec(curData.intervalSec || 18, activeTarget, powerSpeedMult)
      : null;
    const effIntervalSec = (targetedCycleSec ?? baseCycleSec).toFixed(1);
    const oreDataMap = ORE_DATA as Record<string, any>;
    const activeTargetName = activeTarget !== 'auto'
      ? (typeof oreDataMap[activeTarget]?.name === 'string' ? oreDataMap[activeTarget].name : 'Erz')
      : '';

    // Live-Flottenstatus (1-3 Drohnen)
    const fleet = this.droneUnits && this.droneUnits.length ? this.droneUnits : Array.from({ length: curTier }, (_, idx) => ({
      idx, phase: 'mining', progress: 0.45, carryingOre: selectableOres[0] || 'coal'
    }));

    const compDataMap = COMPONENT_DATA as Record<string, any>;
    const compIconsMap = COMPONENT_ICONS as Record<string, string>;

    const fleetHtml = fleet.map((u, idx) => {
      const pct = Math.round((u.progress || 0) * 100);
      const carryName = oreDataMap[u.carryingOre]?.name;
      const statusText = u.phase === 'launching'
        ? 'Anflug Schacht'
        : u.phase === 'mining'
          ? 'Schürft unter Tage'
          : `Rückflug (${typeof carryName === 'string' ? carryName : 'Erz'})`;
      const safeStatusText = escapeHtml(statusText);
      const phaseColor = u.phase === 'returning' ? '#10B981' : (u.phase === 'mining' ? 'var(--color-primary)' : '#38BDF8');
      return `
        <div style="background: #121417; border: 1px solid rgba(255,255,255,0.08); border-radius: 4px; padding: 7px 9px; display: flex; flex-direction: column; gap: 5px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
            <span style="font-size: 11px; font-weight: 800; color: #F3F4F6; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('bot', '', 13)} Drohne #${idx + 1}
            </span>
            <span style="font-size: 10px; font-weight: 700; color: ${phaseColor};">${safeStatusText}</span>
          </div>
          <div style="height: 4px; background: rgba(255,255,255,0.08); border-radius: 99px; overflow: hidden;">
            <div style="width: ${pct}%; height: 100%; background: ${phaseColor}; transition: width 0.25s linear;"></div>
          </div>
        </div>
      `;
    }).join('');

    // Kompakte Silo-Zusammenfassung (gruppiert nach Erz)
    const oreCounts: Record<string, number> = {};
    ores.forEach(o => { oreCounts[o] = (oreCounts[o] || 0) + 1; });
    const oreList = Object.keys(oreCounts).length > 0
      ? Object.entries(oreCounts).map(([o, cnt]) => { const oreName = typeof oreDataMap[o]?.name === 'string' ? oreDataMap[o].name : 'Erz'; return `<span style="background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.1); padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 5px;">${oreIcon(o, 13)} ${escapeHtml(oreName)} <span style="color: var(--color-primary);">${cnt}×</span></span>`; }).join('')
      : '<span style="color: #94a3b8; font-size: 11.5px; font-style: italic;">Silo leer – Drohnen liefern automatisch aus.</span>';

    // Weitere Drohne zukaufen (Drohne #2 / #3)
    let canAffordUpgrade = false;
    const upgradeCompsHtml: string[] = [];
    if (nextData) {
      const canAffordCash = this.player.cash >= nextData.costCash;
      let canAffordComps = true;
      for (const [key, count] of Object.entries(nextData.costComp)) {
        const have = this.getAvailableCompCount(key);
        if (have < count) canAffordComps = false;
        const cName = compDataMap[key]?.name || key;
        const compIcon = compIconsMap[key] || 'box';
        const isMet = have >= count;
        upgradeCompsHtml.push(`
          <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
            ${icon(compIcon, '', 11)} ${cName}: ${have}/${count}
          </span>
        `);
      }
      canAffordUpgrade = canAffordCash && canAffordComps;
    }

    showOnceFeatureHint('drone_hangar', this.scene);
    const content = `
      <div style="display: flex; flex-direction: column; gap: 11px;">
        <!-- Kopfzeile -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 11px; color: var(--color-primary); font-weight: 800; background: rgba(var(--color-primary-rgb, 250, 149, 73), 0.14); border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.35); padding: 2px 8px; border-radius: 4px;">
            Flotte: ${curTier} / 3 Drohnen
          </span>
          <div style="display: inline-flex; align-items: center; gap: 8px;">
            <span style="font-size: 11px; color: #94a3b8; font-weight: 600;">
              Zyklus: <strong style="color: #F3F4F6;">${effIntervalSec}s</strong>${activeTarget !== 'auto' ? ` <span style="color:#38BDF8;">(${escapeHtml(activeTargetName)}, wertabhängig)</span>` : ' <span style="color:#94a3b8;">(Basis, wertabhängig)</span>'}${powerSpeedMult > 1 ? ` <span style="color:#38BDF8;">(Kraftwerk-Boost)</span>` : ''} · Silo: ${ores.length}/${curData.capacity}
            </span>
            ${renderHelpToggleButton('help-drone-hangar')}
          </div>
        </div>
        ${renderHelpDrawer('help-drone-hangar', [
          '<strong>Autonome Förderung:</strong> Drohnen sammeln bereits entdeckte Erze automatisch – auch offline (50 % Effizienz, max. 300 Erz).',
          '<strong>Wertabhängige Flugdauer:</strong> Wertvollere Erze brauchen länger, liefern pro Sekunde aber denselben Erwartungswert. Sehr billige Erze (z. B. Kohle) liegen wegen der Mindestflugdauer von 4,5s leicht darunter. Ziel-Erz-Fokus ändert nur die Erzauswahl.',
          '<strong>Logistik:</strong> Wähle „Auto → Depot“, damit Erze direkt eingelagert werden, oder „Kohle → Fabrik-Ofen“.',
          '<strong>Flotte:</strong> Bis zu 3 Drohnen parallel beschleunigen die Förderung spürbar.'
        ])}

        <!-- Aktive Drohnen -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 6px;">
          ${fleetHtml}
        </div>

        <!-- Ziel-Erz & Logistik-Steuerung -->
        <div style="background: rgba(18, 20, 23, 0.78); border: 1px solid rgba(255,255,255,0.09); border-radius: 6px; padding: 10px 12px; display: flex; flex-direction: column; gap: 9px;">
          <div style="display: flex; flex-direction: column; gap: 5px;">
            <span style="font-size: 10.5px; font-weight: 800; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em;">Ziel-Erz (Fokus)</span>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">
              <button type="button" class="btn-drone-target" data-ore="auto" style="height: 26px; padding: 0 9px; border-radius: 4px; border: 1px solid ${activeTarget === 'auto' ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${activeTarget === 'auto' ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${activeTarget === 'auto' ? '#fff' : '#cbd5e1'}; font-size: 11px; font-weight: 700; cursor: pointer;">
                Alle (Mix)
              </button>
              ${selectableOres.map(oreKey => {
                const oreName = typeof oreDataMap[oreKey]?.name === 'string' ? oreDataMap[oreKey].name : 'Erz';
                return `
                <button type="button" class="btn-drone-target" data-ore="${escapeHtml(oreKey)}" style="height: 26px; padding: 0 8px; border-radius: 4px; border: 1px solid ${activeTarget === oreKey ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${activeTarget === oreKey ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${activeTarget === oreKey ? '#fff' : '#cbd5e1'}; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;">
                  ${oreIcon(oreKey, 12)} <span>${escapeHtml(oreName)}</span>
                </button>
              `;
              }).join('')}
            </div>
            ${activeTarget !== 'auto' && targetedCycleSec ? `
              <div style="font-size: 10.5px; color: #38BDF8; font-weight: 600;">
                Ziel-Fokus ${escapeHtml(activeTargetName)}: Drohnen liefern gezielt dieses Erz · Flugdauer ${targetedCycleSec.toFixed(1)}s (wertabhängig)
              </div>
            ` : `
              <div style="font-size: 10.5px; color: #94a3b8; font-weight: 600;">
                Alle Erze (Mix): gewichtete Auswahl · Flugdauer richtet sich nach dem Erzwert
              </div>
            `}
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 11px; font-weight: 700; color: #CBD5E1;">Erz-Ablage:</span>
              <button type="button" class="btn-drone-transfer" data-mode="silo" style="height: 25px; padding: 0 9px; border-radius: 4px; border: 1px solid ${!autoTransfer ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${!autoTransfer ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${!autoTransfer ? '#fff' : '#94a3b8'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">Silo</button>
              <button type="button" class="btn-drone-transfer" data-mode="depot" style="height: 25px; padding: 0 9px; border-radius: 4px; border: 1px solid ${autoTransfer ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${autoTransfer ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${autoTransfer ? '#fff' : '#94a3b8'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">Auto → Depot</button>
            </div>

            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 11px; font-weight: 700; color: #CBD5E1; display: inline-flex; align-items: center; gap: 4px;">${oreIcon('coal', 12)} Kohle →</span>
              <button type="button" class="btn-drone-coal" data-target="depot" style="height: 25px; padding: 0 9px; border-radius: 4px; border: 1px solid ${coalTarget === 'depot' ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${coalTarget === 'depot' ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${coalTarget === 'depot' ? '#fff' : '#94a3b8'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">Depot</button>
              <button type="button" class="btn-drone-coal" data-target="factory" style="height: 25px; padding: 0 9px; border-radius: 4px; border: 1px solid ${coalTarget === 'factory' ? '#10B981' : 'rgba(255,255,255,0.12)'}; background: ${coalTarget === 'factory' ? 'rgba(16, 185, 129, 0.18)' : '#121417'}; color: ${coalTarget === 'factory' ? '#fff' : '#94a3b8'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">Fabrik-Ofen</button>
            </div>
          </div>
        </div>

        <!-- Silo & Funde -->
        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 6px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="color: #f8fafc; font-size: 11.5px; text-transform: uppercase;">Drohnen-Silo</strong>
            <span style="font-size: 11px; font-weight: 700; color: ${ores.length >= curData.capacity ? '#ef4444' : 'var(--color-primary)'}; font-variant-numeric: tabular-nums;">
              ${ores.length} / ${curData.capacity} Erze
            </span>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 5px; min-height: 24px;">
            ${oreList}
          </div>
          <div style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; align-items: stretch;">
            <button id="btn-collect-drone-ores" class="btn-buy" ${ores.length === 0 ? 'disabled' : ''} style="width: 100%; height: 32px; min-height: 32px; padding: 0 12px; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box;">
              ${icon('container', '', 13)} <span>Ins Fahrzeug (${ores.length})</span>
            </button>
            <button id="btn-drone-to-depot" class="btn-3d-secondary" ${ores.length === 0 ? 'disabled' : ''} style="width: 100%; height: 32px; min-height: 32px; padding: 0 12px; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box;">
              ${icon('warehouse', '', 13)} <span>Ins Depot</span>
            </button>
          </div>
        </div>

        <!-- Weitere Drohne dazukaufen (bis zu 3) -->
        ${hasNext && nextData ? `
          <div style="background: rgba(18, 20, 23, 0.78); border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.28); border-radius: 6px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <strong style="color: var(--color-primary); font-size: 11.5px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('plus-circle', '', 13)} Drohne #${nextData.tier} dazukaufen (${nextData.name})
              </strong>
              <strong style="font-size: 12px; color: ${this.player.cash >= nextData.costCash ? '#fbbf24' : '#f87171'};">€${nextData.costCash.toLocaleString('de-DE')}</strong>
            </div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.35;">${nextData.desc}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">${upgradeCompsHtml.join('')}</div>
            <button id="btn-upgrade-drone-hangar" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('bot', '', 14)}
              <span>DROHNE #${nextData.tier} KAUFEN & STARTEN</span>
            </button>
          </div>
        ` : `
          <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 6px; padding: 8px 10px; text-align: center; font-size: 11.5px; color: #34d399; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
            ${icon('check-circle', '', 14)} Vollständige Flotte aktiv (3 / 3 Drohnen)
          </div>
        `}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('bot', '', 18)}
        <span>DROHNEN-HANGAR</span>
      </div>
    `, content);

    const modalBody = document.getElementById('modal-body');
    attachHelpToggles(modalBody);

    modalBody?.querySelectorAll<HTMLElement>('.btn-drone-target').forEach(btn => {
      btn.onclick = () => {
        pb.targetOre = btn.getAttribute('data-ore') || 'auto';
        soundFx.playClick();
        this.openDroneModal();
      };
    });

    modalBody?.querySelectorAll<HTMLElement>('.btn-drone-transfer').forEach(btn => {
      btn.onclick = () => {
        pb.autoTransfer = btn.getAttribute('data-mode') === 'depot';
        soundFx.playClick();
        this.openDroneModal();
      };
    });

    modalBody?.querySelectorAll<HTMLElement>('.btn-drone-coal').forEach(btn => {
      btn.onclick = () => {
        pb.coalTarget = btn.getAttribute('data-target') === 'factory' ? 'factory' : 'depot';
        soundFx.playClick();
        this.openDroneModal();
      };
    });

    const btnCollect = document.getElementById('btn-collect-drone-ores');
    if (btnCollect) {
      btnCollect.onclick = () => {
        let moved = 0;
        const stored = pb.storedOres || [];
        while (stored.length > 0 && !this.player.isCargoFull) {
          const ore = stored.shift();
          this.player.cargo.push(ore);
          moved++;
        }
        if (moved > 0) {
          soundFx.playPurchase();
          this.scene.events.emit('notify', `${moved} Erze aus dem Drohnen-Silo übernommen!`);
        } else {
          soundFx.playError();
          this.scene.events.emit('notify', 'Fahrzeug-Frachtraum ist voll!');
        }
        this.openDroneModal();
      };
    }

    const btnToDepot = document.getElementById('btn-drone-to-depot');
    if (btnToDepot) {
      btnToDepot.onclick = () => {
        let moved = 0;
        if (!this.depot.ores) this.depot.ores = {};
        const stored = pb.storedOres || [];
        while (stored.length > 0 && this.getEarthDepotTotalCount() < this.getEarthDepotCapacity()) {
          const ore = stored.shift()!;
          this.depot.ores[ore] = (this.depot.ores[ore] || 0) + 1;
          moved++;
        }
        if (moved > 0) {
          soundFx.playPurchase();
          this.scene.events.emit('notify', `${moved} Erze ins Depot übertragen!`);
        } else {
          soundFx.playError();
          this.scene.events.emit('notify', 'Depot ist voll!');
        }
        this.openDroneModal();
      };
    }

    const btnUpgrade = document.getElementById('btn-upgrade-drone-hangar');
    if (btnUpgrade) {
      btnUpgrade.onclick = () => this.upgradePurchasableBuilding('drone_hangar');
    }
  }

  // 4b. Geothermie-Kraftwerk Modal (Schlankes Schaltpult mit Fokus-Umschalter)
  openPowerplantModal() {
    const pb = this.purchasableBuildings.find(b => b.id === 'powerplant');
    if (!pb || !pb.isBuilt) return;
    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const tiers = PURCHASABLE_BUILDING_TIERS.powerplant;
    const curData = tiers[curTier - 1];
    const hasNext = curTier < 3;
    const nextData = hasNext ? tiers[curTier] : null;
    const totalAcc = pb.accumulatedCash || 0;
    const mode = pb.powerMode || 'grid';
    const curIncome = mode === 'grid' ? curData.cashPerTick : Math.round(curData.cashPerTick * 0.5);
    const factoryPct = curTier === 1 ? 20 : (curTier === 2 ? 31 : 41);
    const dronePct = curTier === 1 ? 25 : (curTier === 2 ? 40 : 60);

    // Upgrade-Bedingungen prüfen
    const compDataMap = COMPONENT_DATA as Record<string, any>;
    const compIconsMap = COMPONENT_ICONS as Record<string, string>;
    let canAffordUpgrade = false;
    const upgradeCompsHtml: string[] = [];
    if (nextData) {
      const canAffordCash = this.player.cash >= nextData.costCash;
      let canAffordComps = true;
      for (const [key, count] of Object.entries(nextData.costComp)) {
        const have = this.getAvailableCompCount(key);
        if (have < count) canAffordComps = false;
        const cName = compDataMap[key]?.name || key;
        const compIcon = compIconsMap[key] || 'box';
        const isMet = have >= count;
        upgradeCompsHtml.push(`
          <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
            ${icon(compIcon, '', 11)} ${cName}: ${have}/${count}
          </span>
        `);
      }
      canAffordUpgrade = canAffordCash && canAffordComps;
    }

    const modeCards = [
      { id: 'factory', label: 'Fabrik-Boost', icon: 'flame', sub: `-${factoryPct}% Schmelz- & Fertigungszeit`, color: '#FA9549' },
      { id: 'drones', label: 'Drohnen-Boost', icon: 'bot', sub: `+${dronePct}% Drohnen-Flugtempo`, color: '#38BDF8' },
      { id: 'grid', label: 'Netz-Verkauf', icon: 'coins', sub: `100% Stromertrag (+€${curData.cashPerTick}/8s)`, color: '#10B981' }
    ];

    showOnceFeatureHint('powerplant', this.scene);
    const content = `
      <div style="display: flex; flex-direction: column; gap: 11px;">
        <!-- Kopfzeile -->
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 11px; color: #f59e0b; font-weight: 800; background: rgba(245, 158, 11, 0.15); border: 1px solid rgba(245, 158, 11, 0.35); padding: 2px 8px; border-radius: 4px;">Stufe ${curTier}/3: ${curData.name}</span>
          <div style="display: inline-flex; align-items: center; gap: 8px;">
            <span style="font-size: 11.5px; color: #34d399; font-weight: 800;">+€${curIncome} / 8s · Gesamt: €${totalAcc.toLocaleString('de-DE')}</span>
            ${renderHelpToggleButton('help-powerplant')}
          </div>
        </div>
        ${renderHelpDrawer('help-powerplant', [
          '<strong>Energie-Fokus:</strong> Schalte jederzeit zwischen Netz-Verkauf (100 % €), Fabrik-Boost oder Drohnen-Boost um.',
          '<strong>Hangar-Bonus:</strong> Schnelleres Betanken und Reparieren im Hangar ist immer automatisch aktiv.',
          '<strong>Offline-Ertrag:</strong> Erzeugt auch während deiner Abwesenheit passives Einkommen (bis 3 Std.).'
        ])}

        <!-- Energie-Fokus Schaltpult -->
        <div style="background: rgba(18, 20, 23, 0.78); border: 1px solid rgba(255,255,255,0.09); border-radius: 6px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
          <span style="font-size: 10.5px; font-weight: 800; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em;">Energie-Fokus wählen</span>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;">
            ${modeCards.map(m => {
      const active = mode === m.id;
      return `
                <button type="button" class="btn-power-mode" data-mode="${m.id}" style="padding: 8px 7px; border-radius: 5px; border: 1px solid ${active ? m.color : 'rgba(255,255,255,0.1)'}; background: ${active ? 'rgba(255,255,255,0.08)' : '#121417'}; color: ${active ? '#fff' : '#94A3B8'}; cursor: pointer; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left;">
                  <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 800; color: ${active ? m.color : '#E2E8F0'};">${icon(m.icon, '', 13)} ${m.label}</span>
                  <span style="font-size: 10px; line-height: 1.3; color: ${active ? '#E2E8F0' : '#64748B'};">${m.sub}</span>
                </button>
              `;
    }).join('')}
          </div>
          <div style="background: rgba(var(--color-primary-rgb, 250, 149, 73), 0.1); border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.25); border-radius: 4px; padding: 6px 9px; font-size: 11px; color: var(--color-primary); display: flex; align-items: center; gap: 6px;">
            ${icon('zap', '', 13)}
            <span>Immer aktiv: <strong>${curData.fuelMult}×</strong> Tank- & <strong>${curData.repairMult}×</strong> Reparatur-Tempo im Hangar</span>
          </div>
        </div>

        <!-- Ausbau-Sektion -->
        ${hasNext && nextData ? `
          <div style="background: rgba(18, 20, 23, 0.78); border: 1px solid rgba(245, 158, 11, 0.25); border-radius: 6px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
              <strong style="color: #f59e0b; font-size: 11.5px; text-transform: uppercase; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('chevrons-up', '', 13)} Ausbau: Stufe ${nextData.tier} (${nextData.name})
              </strong>
              <strong style="font-size: 12px; color: ${this.player.cash >= nextData.costCash ? '#fbbf24' : '#f87171'};">€${nextData.costCash.toLocaleString('de-DE')}</strong>
            </div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.35;">${nextData.desc}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">${upgradeCompsHtml.join('')}</div>
            <button id="btn-upgrade-powerplant" class="btn-buy" ${canAffordUpgrade ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('arrow-up-circle', '', 14)}
              <span>KRAFTWERK AUF STUFE ${nextData.tier} AUSBAUEN</span>
            </button>
          </div>
        ` : `
          <div style="background: rgba(16, 185, 129, 0.08); border: 1px solid rgba(16, 185, 129, 0.25); border-radius: 6px; padding: 8px 10px; text-align: center; font-size: 11.5px; color: #34d399; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
            ${icon('check-circle', '', 14)} Maximale Ausbaustufe 3 aktiv (Quanten-Fusionskraftwerk)
          </div>
        `}
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('zap', '', 18)}
        <span>KRAFTWERK</span>
      </div>
    `, content);

    attachHelpToggles(document.getElementById('modal-body'));

    const modalBody = document.getElementById('modal-body');
    attachHelpToggles(modalBody);

    modalBody?.querySelectorAll<HTMLElement>('.btn-power-mode').forEach(btn => {
      btn.onclick = () => {
        pb.powerMode = btn.getAttribute('data-mode') || 'grid';
        soundFx.playClick();
        this.openPowerplantModal();
      };
    });

    const btnUpgrade = document.getElementById('btn-upgrade-powerplant');
    if (btnUpgrade) {
      btnUpgrade.onclick = () => this.upgradePurchasableBuilding('powerplant');
    }
  }

  upgradePurchasableBuilding(buildingId: string) {
    const pb = this.purchasableBuildings.find(b => b.id === buildingId);
    if (!pb || !pb.isBuilt) return;

    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    if (curTier >= 3) return;

    const tiers = (PURCHASABLE_BUILDING_TIERS as Record<string, any[]>)[buildingId];
    if (!tiers) return;
    const nextTierData = tiers[curTier];
    if (!nextTierData) return;

    if (this.player.cash < nextTierData.costCash) return;
    const costComp = nextTierData.costComp as Record<string, number>;
    for (const [key, count] of Object.entries(costComp)) {
      if (this.getAvailableCompCount(key) < count) return;
    }

    this.player.cash -= nextTierData.costCash;
    for (const [key, count] of Object.entries(costComp)) {
      this.consumeComponent(key, count);
    }

    pb.tier = curTier + 1;
    if (pb.textLabel) {
      pb.textLabel.setText(`${pb.label || pb.title} Lvl ${pb.tier}`);
    }

    soundFx.playPurchase();
    this.scene.events.emit('notify', `⚡ ${pb.title} auf Stufe ${pb.tier} (${nextTierData.name}) ausgebaut!`);

    if (buildingId === 'drone_hangar') {
      this.openDroneModal();
    } else if (buildingId === 'powerplant') {
      this.openPowerplantModal();
    }
  }

  // =========================================================
  // RAKETEN-STARTBASIS & PLANETEN-TRANSIT
  // =========================================================
}

export function applyDronePowerModalMixin(BaseSystemClass: { prototype: any }) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_DronePowerModalMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
