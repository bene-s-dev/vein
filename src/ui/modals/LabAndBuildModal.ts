import { TANK_TIERS, HULL_TIERS, ENGINE_TIERS, CARGO_TIERS, SENSOR_TIERS } from "../../config/vehicleTiers.js";
import { soundFx } from "../../core/SoundEffects.js";
import { icon, COMPONENT_ICONS } from "../IconHelper.js";
import { DRILL_DATA, REPEATER_TIERS, COMPONENT_DATA } from "../../config/baseConfig.js";
import type { ActiveResearchJob } from "../../core/Player.js";

const VEHICLE_RESEARCH_SECONDS: Record<number, number> = {
  2: 120,   // 2 min
  3: 240,   // 4 min
  4: 480,   // 8 min
  5: 900,   // 15 min
  6: 1500,  // 25 min
  7: 2400,  // 40 min
  8: 3600,  // 1h
  9: 5400,  // 1h 30m
  10: 7200, // 2h
  11: 1800, // Mars T11: 30 min
  12: 2700, // Mars T12: 45 min
  13: 3600, // Mars T13: 1h
  14: 5400, // Mars T14: 1h 30m
  15: 7200  // Mars T15: 2h
};

const INFRA_RESEARCH_SECONDS: Record<number, number> = {
  1: 120,   // 2 min
  2: 480,   // 8 min
  3: 1200,  // 20 min
  4: 2700,  // 45 min
  5: 5400   // 1h 30m
};

const MARS_TECH_RESEARCH_SECONDS: Record<number, number> = {
  1: 1200,  // 20 min
  2: 2700,  // 45 min
  3: 5400   // 1h 30m
};

export function getResearchDurationSec(trackId: string, targetTier: number): number {
  if (trackId.startsWith('mars_')) {
    return MARS_TECH_RESEARCH_SECONDS[targetTier] ?? Math.min(5400, Math.max(1200, targetTier * 1800));
  }
  const isVehicle = ['tank', 'hull', 'drill', 'engine', 'cargo', 'sensor'].includes(trackId);
  if (isVehicle) {
    return VEHICLE_RESEARCH_SECONDS[targetTier] ?? Math.min(7200, Math.max(120, (targetTier - 1) * 800));
  }
  return INFRA_RESEARCH_SECONDS[targetTier] ?? Math.min(5400, Math.max(120, targetTier * 1080));
}

export function getResearchDepotTarget(trackId: string): { depotTab: 'upgrades' | 'shop'; scrollTargetId: string } {
  switch (trackId) {
    case 'tank':
    case 'hull':
    case 'drill':
    case 'engine':
    case 'cargo':
    case 'sensor':
      return { depotTab: 'upgrades', scrollTargetId: `depot-card-${trackId}` };
    case 'station_tube':
      return { depotTab: 'shop', scrollTargetId: 'depot-card-station_tube' };
    case 'station_fuel':
      return { depotTab: 'shop', scrollTargetId: 'depot-card-station_fuel' };
    case 'tnt':
      return { depotTab: 'shop', scrollTargetId: 'depot-item-dynamite' };
    case 'emergency_gear':
      return { depotTab: 'shop', scrollTargetId: 'depot-item-fuel_canister' };
    case 'repeater':
      return { depotTab: 'shop', scrollTargetId: 'depot-item-vein_repeater' };
    default:
      return { depotTab: 'upgrades', scrollTargetId: `depot-card-${trackId}` };
  }
}

export function formatResearchDuration(totalSec: number): string {
  const sec = Math.max(0, Math.ceil(totalSec));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (m === 0 && s === 0) return `${h}h`;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface LabCompReq {
  key: string;
  name: string;
  count: number;
}

interface LabTierEntry {
  tier: number;
  name: string;
  stat: string;
  cost: number;
  level: number;
  comp?: LabCompReq | string | null;
  desc?: string;
}

interface LabTrack {
  id: string;
  title: string;
  iconName: string;
  currentTier: number;
  installedTier: number;
  maxTier: number;
  tiers: LabTierEntry[];
  apply: (tier: number) => void;
}

interface PurchasableBuildTarget {
  id?: string;
  title: string;
  label?: string;
  desc: string;
  levelReq?: number;
  costCash: number;
  costComp: Record<string, number>;
  isBuilt: boolean;
  tier: number;
  spriteKey: string;
  sprite: { setTexture: (key: string) => void };
  textLabel: { setText: (t: string) => void; setColor: (c: string) => void };
}

class _LabAndBuildModalMixin {
  declare scene: any;
  declare player: any;
  declare activeLabTab: string | null;
  declare modalEl: HTMLElement | null;
  declare modalBodyEl: HTMLElement | null;
  declare activeBuildingModalId?: string | null;
  declare _labTimerInterval?: ReturnType<typeof setInterval> | null;
  declare openModal: (title: string, content: string, maxWidth?: number) => void;
  declare closeModal: () => void;
  declare updateBuildingVisuals: () => void;
  declare processResearch: (now?: number) => number;
  declare refreshActiveModalOnEvent: (reason: 'boom' | 'cash' | 'drone' | 'refinery' | 'mars_factory' | 'research') => void;

  openGeologistModal() {
    if (this.scene?.hud?.missionsModal) {
      this.scene.hud.missionsModal.open('geologist');
    }
  }

  openMarsHqModal() {
    if (this.scene?.hud?.missionsModal) {
      this.scene.hud.missionsModal.open('missions', 'pda');
    }
  }

  getMarsColonyProgress() {
    const p = this.player;
    const bs = this as any;
    const hasWater = ((p?.waterSamples || 0) + (bs.marsDepotWaterSamples || 0) + (p?.stats?.waterSamplesFound || 0)) > 0;
    const reached500m = Math.max(p?.highestMarsDepthReached || 0, p?.gy || 0) >= 500 || !!p?.isOreDiscovered?.('olivin') || !!p?.isOreDiscovered?.('karbonat') || !!p?.isOreDiscovered?.('ares_core');
    const factoryUpgraded = (bs.marsFactory?.machineTier || 1) >= 2;
    const colonyAutark = (bs.marsHangarTier || 1) >= 3 && (bs.marsDepotTier || 1) >= 3;

    const chapters = [
      { id: 1, title: 'Druckdepot errichten', desc: 'Hermetisches Mars-Depot an der Oberfläche bauen.', done: !!bs.marsDepotBuilt, reward: 'Mars-Lager & Ausrüstung' },
      { id: 2, title: 'Erste UR-Wasserprobe bergen', desc: 'Aus Permafrost-Eistaschen oder Tiefen-Kapseln gewinnen.', done: hasWater, reward: 'Biodome-Kuppel an der Basis' },
      { id: 3, title: 'Vorstoß in den Olivin-Mantel (500 m)', desc: 'Tiefenzonen mit EM-Störfeldern durchdringen.', done: reached500m, reward: 'Tiefen-Erze & Olivin' },
      { id: 4, title: 'Verarbeitungswerk aufrüsten', desc: 'Fusions-Verarbeitungswerk auf mindestens Stufe 2 ausbauen.', done: factoryUpgraded, reward: 'Schnellere Synthese' },
      { id: 5, title: 'Autarke Mars-Kolonie', desc: 'Exo-Hangar (Stufe 3) & Mars-Depot (Stufe 3) voll ausbauen.', done: colonyAutark, reward: 'Kolonie-Status 100%' }
    ];
    const doneCount = chapters.filter(c => c.done).length;
    return { doneCount, totalCount: chapters.length, hasWater, chapters };
  }

  openMarsColonyModal() {
    const bs = this as any;
    const { doneCount, hasWater, chapters } = this.getMarsColonyProgress();
    bs.updateMarsColonyVisuals?.();

    const chaptersHtml = chapters.map(ch => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:8px;background:${ch.done ? 'rgba(16,185,129,0.10)' : 'rgba(15,23,42,0.65)'};border:1px solid ${ch.done ? 'rgba(16,185,129,0.38)' : 'rgba(255,255,255,0.08)'};">
        <div style="display:flex;align-items:center;gap:9px;min-width:0;">
          <span style="width:22px;height:22px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:11px;font-weight:800;flex-shrink:0;background:${ch.done ? '#10b981' : 'rgba(217,119,6,0.18)'};color:${ch.done ? '#062016' : '#fbbf24'};">${ch.done ? '✓' : ch.id}</span>
          <div style="min-width:0;">
            <strong style="font-size:12.5px;color:${ch.done ? '#34d399' : '#f8fafc'};display:block;">${ch.title}</strong>
            <span style="font-size:11px;color:#94a3b8;">${ch.desc}</span>
          </div>
        </div>
        <span style="font-size:10px;font-weight:700;padding:3px 7px;border-radius:4px;white-space:nowrap;flex-shrink:0;background:${ch.done ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.06)'};color:${ch.done ? '#34d399' : '#cbd5e1'};">${ch.done ? 'ERREICHT' : ch.reward}</span>
      </div>
    `).join('');

    const content = `
      <div style="display:flex;flex-direction:column;gap:12px;">
        <div class="tech-category-card">
          <div class="cat-header-row">
            <div class="cat-title-wrap">${icon('flag', '', 16)} Mars-Kolonie-Progression</div>
            <div class="cat-status-pill"><strong>${doneCount}/${chapters.length}</strong> Kapitel</div>
          </div>
          <div class="segmented-progress-bar">
            ${chapters.map(ch => `<div class="seg-step ${ch.done ? 'completed' : 'locked'}">Kap. ${ch.id}</div>`).join('')}
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;font-size:10.5px;font-family:var(--font-mono);">
            <span style="background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.28);color:#7dd3fc;padding:2px 8px;border-radius:4px;">0,38 g Schwerkraft (-30% Steigflug-Verbrauch)</span>
            <span style="background:rgba(168,85,247,0.12);border:1px solid rgba(168,85,247,0.28);color:#d8b4fe;padding:2px 8px;border-radius:4px;">Kryo-Permafrost &amp; EM-Störzonen</span>
            <span style="background:${hasWater ? 'rgba(16,185,129,0.14)' : 'rgba(148,163,184,0.1)'};border:1px solid ${hasWater ? 'rgba(16,185,129,0.35)' : 'rgba(148,163,184,0.2)'};color:${hasWater ? '#34d399' : '#94a3b8'};padding:2px 8px;border-radius:4px;">Biodome: ${hasWater ? 'AKTIV' : 'Gesperrt (Wasser nötig)'}</span>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:7px;">
          ${chaptersHtml}
        </div>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('flag', '', 18)}
        <span>MARS-KOLONIE</span>
      </div>
    `, content, 760);
  }

  // =========================================================
  // 3. TECH-LABOR (KOMPLEXES UPGRADE-SYSTEM OHNE FILTERLEISTE)
  // =========================================================
  openLabModal(tab: string | null = null) {
    const p = this.player;
    if (!Array.isArray(p.activeResearchJobs)) p.activeResearchJobs = [];
    this.processResearch?.(Date.now());
    if (this._labTimerInterval) {
      clearInterval(this._labTimerInterval);
      this._labTimerInterval = null;
    }
    if (tab && ['vehicle', 'infrastructure', 'infra'].includes(tab)) {
      this.activeLabTab = tab === 'infra' ? 'infrastructure' : tab;
    }
    if (!this.activeLabTab) this.activeLabTab = 'vehicle';
    const activeLabTab = this.activeLabTab;

    const labTabs = [
      { id: 'vehicle', label: 'Bohrfahrzeug-Module', icon: 'wrench' },
      { id: 'infrastructure', label: 'Infrastruktur', icon: 'package' }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${labTabs.map(t => {
      const isActive = activeLabTab === t.id;
      return `
            <button class="register-tab lab-tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
            </button>
          `;
    }).join('')}
      </div>
    `;

    const earthMax = 10;
    const vehicleTracks: LabTrack[] = [
      {
        id: 'tank',
        title: 'TREIBSTOFF-TANK',
        iconName: 'fuel',
        currentTier: Math.min(earthMax, p.researchedTankTier || p.tankTier || 1),
        installedTier: Math.min(earthMax, p.tankTier || 1),
        maxTier: earthMax,
        tiers: TANK_TIERS.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedTankTier = tier;
        }
      },
      {
        id: 'hull',
        title: 'PANZERUNG',
        iconName: 'shield-cog',
        currentTier: Math.min(earthMax, p.researchedHullTier || p.hullTier || 1),
        installedTier: Math.min(earthMax, p.hullTier || 1),
        maxTier: earthMax,
        tiers: HULL_TIERS.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedHullTier = tier;
        }
      },
      {
        id: 'drill',
        title: 'BOHRKOPF',
        iconName: 'pickaxe',
        currentTier: Math.min(earthMax, p.researchedDrillTier || p.drillTier || 1),
        installedTier: Math.min(earthMax, p.drillTier || 1),
        maxTier: earthMax,
        tiers: DRILL_DATA.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedDrillTier = tier;
        }
      },
      {
        id: 'engine',
        title: 'ANTRIEB',
        iconName: 'zap',
        currentTier: Math.min(earthMax, p.researchedEngineTier || p.engineTier || 1),
        installedTier: Math.min(earthMax, p.engineTier || 1),
        maxTier: earthMax,
        tiers: ENGINE_TIERS.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedEngineTier = tier;
        }
      },
      {
        id: 'cargo',
        title: 'FRACHTRAUM',
        iconName: 'container',
        currentTier: Math.min(earthMax, p.researchedCargoTier || p.cargoTier || 1),
        installedTier: Math.min(earthMax, p.cargoTier || 1),
        maxTier: earthMax,
        tiers: CARGO_TIERS.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedCargoTier = tier;
        }
      },
      {
        id: 'sensor',
        title: 'RADAR',
        iconName: 'radio',
        currentTier: Math.min(earthMax, p.researchedSensorTier || p.sensorTier || 1),
        installedTier: Math.min(earthMax, p.sensorTier || 1),
        maxTier: earthMax,
        tiers: SENSOR_TIERS.slice(0, earthMax),
        apply: (tier: number) => {
          p.researchedSensorTier = tier;
        }
      }
    ];

    const infraTracks: LabTrack[] = [
      {
        id: 'tnt',
        title: 'SPRENGTECHNIK',
        iconName: 'flame',
        currentTier: Math.min(5, p.researchedTnt || 0),
        installedTier: Math.min(5, p.researchedTnt || 0),
        maxTier: 5,
        tiers: [
          {
            tier: 1,
            name: 'Dynamit-Sprengsatz Stufe 1',
            stat: '3x3 Feld',
            cost: 2100,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Erforscht die kontrollierte Gesteinssprengung per Fernzünder. Schaltet Dynamit im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Verstärkte Ladung Stufe 2',
            stat: '5x5 Feld',
            cost: 5200,
            level: 2,
            comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
            desc: 'Kompaktierter Sprengstoff vergrößert den zentrierten Explosionsradius auf ein 5x5-Feld.'
          },
          {
            tier: 3,
            name: 'Hohlladungs-Sprengstoff Stufe 3',
            stat: '7x7 Feld',
            cost: 7500,
            level: 3,
            comp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
            desc: 'Gerichtete Detonationswellen sprengen gigantische 7x7-Kavernen in den Fels.'
          },
          {
            tier: 4,
            name: 'Seismische Megaladung Stufe 4',
            stat: '9x9 Feld',
            cost: 18000,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Maximale seismische Sprengkraft bis 9x9 Kacheln für massive Durchbrüche im tiefsten Gestein.'
          },
          {
            tier: 5,
            name: 'Thermo-Kavitationsladung Stufe 5',
            stat: '11x11 Feld',
            cost: 42000,
            level: 5,
            comp: { key: 'plasma_regulator', name: 'Plasma-Injektor', count: 1 },
            desc: 'Hochenergetische Implosions-Kavitation sprengt ein gewaltiges 11x11-Feld im Gestein frei.'
          }
        ],
        apply: (tier: number) => {
          p.researchedTnt = tier;
        }
      },
      {
        id: 'emergency_gear',
        title: 'NOTFALL-EXPEDITIONSAUSRÜSTUNG',
        iconName: 'package',
        currentTier: p.researchedEmergency || 0,
        installedTier: p.researchedEmergency || 0,
        maxTier: 1,
        tiers: [
          {
            tier: 1,
            name: 'Notfall-Expeditionsset',
            stat: '+20L / +40HP',
            cost: 1400,
            level: 1,
            comp: null,
            desc: 'Schaltet Notfall-Treibstoffkanister und Feld-Reparatur-Kits im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier: number) => {
          p.researchedEmergency = tier;
        }
      },
      {
        id: 'repeater',
        title: 'VEIN-LINK FUNK-REPEATER',
        iconName: 'router',
        currentTier: p.researchedRepeater || 1,
        installedTier: p.researchedRepeater || 1,
        maxTier: REPEATER_TIERS.length,
        tiers: REPEATER_TIERS,
        apply: (tier: number) => {
          p.researchedRepeater = tier;
        }
      },
      {
        id: 'station_tube',
        title: 'UNTERTAGE-ERZFÖRDERSCHÄCHTE',
        iconName: 'conveyor-belt',
        currentTier: p.researchedStationTube || 0,
        installedTier: p.researchedStationTube || 0,
        maxTier: 3,
        tiers: [
          {
            tier: 1,
            name: 'Förderschacht (Schicht 1 & 2)',
            stat: '0–180m',
            cost: 2200,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Schaltet pneumatische Förderschächte für Schicht 1 & 2 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Förderschacht (Schicht 3 & 4)',
            stat: '180–950m',
            cost: 5800,
            level: 2,
            comp: { key: 'bronze_gear', name: 'Bronze-Getriebe', count: 1 },
            desc: 'Schaltet druckfeste Förderschächte für Schicht 3 & 4 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 3,
            name: 'Förderschacht (Schicht 5)',
            stat: '>950m',
            cost: 15000,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Schaltet Tiefen-Förderschächte für Urgestein (>950m) im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier: number) => {
          p.researchedStationTube = tier;
        }
      },
      {
        id: 'station_fuel',
        title: 'UNTERTAGE-TANKANLAGEN',
        iconName: 'fuel',
        currentTier: p.researchedStationFuel || 0,
        installedTier: p.researchedStationFuel || 0,
        maxTier: 3,
        tiers: [
          {
            tier: 1,
            name: 'Tankanlage (Schicht 1 & 2)',
            stat: '0–180m',
            cost: 2600,
            level: 1,
            comp: { key: 'iron_tube', name: 'Stahl-Rohr', count: 1 },
            desc: 'Schaltet Untertage-Tankanlagen für Schicht 1 & 2 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 2,
            name: 'Tankanlage (Schicht 3 & 4)',
            stat: '180–950m',
            cost: 6800,
            level: 2,
            comp: { key: 'silver_coil', name: 'Silber-Spule', count: 1 },
            desc: 'Schaltet Hochdruck-Tankanlagen für Schicht 3 & 4 im Hangar (Ausrüstung) frei.'
          },
          {
            tier: 3,
            name: 'Tankanlage (Schicht 5)',
            stat: '>950m',
            cost: 18500,
            level: 4,
            comp: { key: 'crystal_lens', name: 'Kristall-Linse', count: 1 },
            desc: 'Schaltet thermo-resistente Tankanlagen für Urgestein (>950m) im Hangar (Ausrüstung) frei.'
          }
        ],
        apply: (tier: number) => {
          p.researchedStationFuel = tier;
        }
      }
    ];

    const tracks = activeLabTab === 'infrastructure' ? infraTracks : vehicleTracks;

    // Feste Kategorien mit Segmented Progress Bar
    const nowTs = Date.now();
    const activeJobs: ActiveResearchJob[] = Array.isArray(p.activeResearchJobs) ? p.activeResearchJobs : [];
    const hasActiveEarthResearch = activeJobs.some((j: ActiveResearchJob) => (j.planet || 'earth') === 'earth');
    let cardsHtml = '<div class="tech-lab-categories" style="display: flex; flex-direction: column; gap: 14px;">';

    tracks.forEach((track) => {
      const currentTierData = track.currentTier > 0 ? track.tiers[track.currentTier - 1] : { stat: 'Nicht erforscht' };
      const hasNext = track.currentTier < track.maxTier;
      const nextTier = hasNext ? track.tiers[track.currentTier] : null;
      const activeJob = activeJobs.find((j) => j.trackId === track.id) || null;

      // Segmented Progress Bar (saubere Blöcke ohne umbrechenden Text)
      let segmentsHtml = '<div class="segmented-progress-bar">';
      for (let s = 1; s <= track.maxTier; s++) {
        if (s <= track.currentTier) {
          segmentsHtml += `
            <div class="seg-step completed${s === track.currentTier ? ' current' : ''}">
              <span><span class="step-label">Stufe </span>${s}</span>
            </div>
          `;
        } else if (s === track.currentTier + 1) {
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

      // Nächste Stufe Details & Kauf-Button (oder laufender Forschungs-Timer)
      let actionHtml = '';
      if (activeJob) {
        const totalMs = Math.max(1000, activeJob.endsAt - activeJob.startedAt);
        const remMs = Math.max(0, activeJob.endsAt - nowTs);
        const pct = Math.min(100, Math.max(0, Math.round(((totalMs - remMs) / totalMs) * 100)));
        actionHtml = `
          <div class="cat-action-row lab-researching-row" data-research-track="${track.id}" data-started-at="${activeJob.startedAt}" data-ends-at="${activeJob.endsAt}" style="margin-top: 6px; display: flex; flex-direction: column; background: rgba(14, 165, 233, 0.1); border: 1px solid rgba(56, 189, 248, 0.35); padding: 8px 12px; border-radius: 6px; gap: 6px; box-sizing: border-box;">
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
      } else if (hasNext && nextTier) {
        const isLevelMet = p.level >= nextTier.level;
        const canAffordCash = p.cash >= nextTier.cost;
        const durationSec = getResearchDurationSec(track.id, track.currentTier + 1);

        const nextComp = (nextTier.comp && typeof nextTier.comp === 'object') ? nextTier.comp : null;
        let canAffordComp = true;
        if (nextComp) {
          const haveComp = p.components[nextComp.key] || 0;
          if (haveComp < nextComp.count) canAffordComp = false;
        }

        const canBuy = !hasActiveEarthResearch && isLevelMet && canAffordCash && canAffordComp;
        const compIconName = nextComp ? ((COMPONENT_ICONS as Record<string, string>)[nextComp.key] || 'box') : 'box';
        const haveComp = nextComp ? (p.components[nextComp.key] || 0) : 0;
        const compBadge = nextComp ? `
          <span class="vein-req-inline${haveComp >= nextComp.count ? '' : ' is-missing'}" data-comp-info="${nextComp.key}" title="Tippen für Herkunft &amp; Rezept">
            ${icon(compIconName, '', 12)} ${nextComp.count}× ${nextComp.name} (${haveComp}/${nextComp.count})
          </span>
        ` : '';

        const levelBadge = !isLevelMet ? `
          <span class="vein-req-inline is-missing">
            ${icon('lock', '', 11)} Lv. ${nextTier.level}
          </span>
        ` : '';

        const durationBadge = `
          <span class="vein-req-inline" style="color: #38BDF8; border-color: rgba(56, 189, 248, 0.28); background: rgba(56, 189, 248, 0.08);" title="Forschungsdauer">
            ${icon('clock', '', 11)} ${formatResearchDuration(durationSec)}
          </span>
        `;

        const costBadge = `
          <span class="vein-cost-inline${canAffordCash ? '' : ' is-insufficient'}">
            ${icon('coins', '', 13)} €${nextTier.cost.toLocaleString('de-DE')}
          </span>
        `;

        actionHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
            <!-- Linke Seite: Name, Upgrade-Wert, Dauer, Level und Komponenten (alles reine Infos, keine Buttons) -->
            <div style="display: flex; align-items: center; gap: 10px; flex: 1 1 260px; min-width: 0; flex-wrap: wrap;">
              <strong style="color: #f8fafc; font-size: 12.5px; white-space: normal; line-height: 1.25; flex: 1 1 160px; min-width: 0;">${nextTier.name}</strong>
              <span class="vein-upgrade-stat">
                ${icon('arrow-up', '', 13)} ${nextTier.stat}
              </span>
              ${durationBadge}
              ${levelBadge}
              ${compBadge}
            </div>

            <!-- Rechte Seite: Preis und Erforschen-Button -->
            <div style="display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-shrink: 0; margin-left: auto; flex-wrap: nowrap;">
              <div style="flex-shrink: 0; white-space: nowrap;">
                ${costBadge}
              </div>
              <div style="width: 118px; min-width: 118px; flex-shrink: 0;">
                <button class="btn-buy" id="btn-buy-track-${track.id}" ${canBuy ? '' : 'disabled'} style="width: 100%; height: 32px; padding: 0 10px; font-size: 11px; font-weight: 800; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; box-sizing: border-box;">
                  ${icon(hasActiveEarthResearch ? 'clock' : 'cpu', '', 12)}
                  <span>${hasActiveEarthResearch ? 'Labor belegt' : 'Erforschen'}</span>
                </button>
              </div>
            </div>
          </div>
        `;
      } else {
        actionHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
            <div style="flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <strong style="color: #10b981; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;">${icon('award', '', 14)} Vollständig erforscht</strong>
            </div>
            <div style="width: 118px; min-width: 118px; flex-shrink: 0; display: flex; align-items: center; justify-content: flex-end; margin-left: auto;">
              <span style="font-size: 11px; color: #10b981; font-weight: 800; background: rgba(16,185,129,0.15); border: 1px solid rgba(16,185,129,0.3); height: 32px; padding: 0 10px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; width: 100%; box-sizing: border-box; white-space: nowrap;">MAX</span>
            </div>
          </div>
        `;
      }

      cardsHtml += `
        <div class="tech-category-card" id="cat-block-${track.id}">
          <div class="cat-header-row" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div class="cat-title-wrap" style="display: flex; align-items: center; gap: 8px; font-weight: 700;">
              ${icon(track.iconName, '', 16)}
              <span>${track.title}</span>
            </div>
            <div class="cat-status-pill" style="font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 8px;">
              <span>Erforscht: Stufe ${track.currentTier}/${track.maxTier} • <strong style="color: ${track.currentTier > 0 ? '#10b981' : '#94a3b8'};">${currentTierData.stat}</strong></span>
            </div>
          </div>

          ${segmentsHtml}
          ${actionHtml}
        </div>
      `;
    });
    cardsHtml += '</div>';

    const fullContent = `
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
        <span>LABOR</span>
      </div>
    `, fullContent);

    // Tab-Buttons Event Listener
    const modalBody = this.modalBodyEl;
    if (modalBody) {
      modalBody.querySelectorAll<HTMLElement>('.lab-tab-btn').forEach(btn => {
        btn.onclick = (e: MouseEvent) => {
          e.stopPropagation();
          const tab = btn.getAttribute('data-tab');
          if (tab) {
            this.activeLabTab = tab;
            this.openLabModal();
          }
        };
      });
    }

    // Kauf-Buttons Event Listener (startet zeitgesteuerte Forschung)
    tracks.forEach((track) => {
      const btn = document.getElementById(`btn-buy-track-${track.id}`);
      if (btn) {
        const nextTier = track.tiers[track.currentTier];
        const nextComp = (nextTier?.comp && typeof nextTier.comp === 'object') ? nextTier.comp : null;
        btn.onclick = () => {
          if (!Array.isArray(p.activeResearchJobs)) p.activeResearchJobs = [];
          if (p.activeResearchJobs.some((j: ActiveResearchJob) => (j.planet || 'earth') === 'earth')) return;

          let hasComp = true;
          if (nextComp) {
            hasComp = (p.components[nextComp.key] || 0) >= nextComp.count;
          }

          if (p.cash >= nextTier.cost && p.level >= nextTier.level && hasComp) {
            p.cash -= nextTier.cost;
            if (nextComp) {
              p.components[nextComp.key] -= nextComp.count;
            }
            const targetTier = track.currentTier + 1;
            const durationSec = getResearchDurationSec(track.id, targetTier);
            const startedAt = Date.now();
            const endsAt = startedAt + durationSec * 1000;
            const target = getResearchDepotTarget(track.id);

            p.activeResearchJobs.push({
              trackId: track.id,
              targetTier,
              tierName: nextTier.name,
              stat: nextTier.stat,
              startedAt,
              endsAt,
              depotTab: target.depotTab,
              scrollTargetId: target.scrollTargetId,
              planet: 'earth'
            });

            soundFx.playPurchase();
            this.scene?.events?.emit('player_updated');
            this.openLabModal();

            this.scene?.events?.emit(
              'notify',
              `🔬 Forschung gestartet: ${nextTier.name} (${formatResearchDuration(durationSec)}) – Dr. E. H. Moment meldet sich per E-Mail!`
            );
          }
        };
      }
    });

    // Live-Countdown-Updater solange im Labor noch eine Forschung läuft
    if (Array.isArray(p.activeResearchJobs) && p.activeResearchJobs.length > 0 && typeof setInterval !== 'undefined') {
      this._labTimerInterval = setInterval(() => {
        if (!this.modalEl || this.modalEl.style.display === 'none' || !this.modalBodyEl) {
          if (this._labTimerInterval) {
            clearInterval(this._labTimerInterval);
            this._labTimerInterval = null;
          }
          return;
        }
        const now = Date.now();
        const finished = this.processResearch?.(now) || 0;
        if (finished > 0) {
          this.refreshActiveModalOnEvent?.('research');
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
  // 4. KAUFBARE NEUBAUTEN (BAUPLATZ-SYSTEM)
  // =========================================================
  openBuildModal(pb: PurchasableBuildTarget) {
    const p = this.player;
    if (pb.levelReq && (p.level || 1) < pb.levelReq) {
      this.scene.hud?.showToast(`🔒 SPERRGEBIET: Zutritt strengstens untersagt! Dieses Areal ist geheim und wird erst ab Fahrer-Level ${pb.levelReq} freigegeben.`, 'warning');
      soundFx.playError?.();
      return;
    }
    const canAffordCash = p.cash >= pb.costCash;

    let canAffordComp = true;
    const reqCompsHtml: string[] = [];
    for (const [key, count] of Object.entries(pb.costComp)) {
      const have = p.components[key] || 0;
      if (have < count) canAffordComp = false;
      const cName = (COMPONENT_DATA as Record<string, any>)[key]?.name || key;
      const compIcon = (COMPONENT_ICONS as Record<string, string>)[key] || 'box';
      const isMet = have >= count;
      reqCompsHtml.push(`
        <span data-comp-info="${key}" title="Tippen für Herkunft &amp; Rezept" style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
          ${icon(compIcon, '', 13)} ${cName}: <span style="font-variant-numeric: tabular-nums;">${have}/${count}</span>
        </span>
      `);
    }

    const canBuild = canAffordCash && canAffordComp;

    const content = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <p style="font-size: 13px; color: var(--text-muted); line-height: 1.5;">
          ${pb.desc}
        </p>

        <div style="background: rgba(18, 20, 23, 0.75); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px;">
          <strong style="color: #f8fafc; font-size: 12px; text-transform: uppercase;">Baukosten:</strong>
          <div style="font-size: 13px; display: flex; align-items: center; gap: 6px;">
            <span style="color: #94a3b8;">Finanzierung:</span>
            <strong style="color: ${canAffordCash ? '#fbbf24' : '#f87171'};">€${pb.costCash.toLocaleString('de-DE')}</strong>
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px;">
            <span style="color: #94a3b8; font-size: 12px;">Benötigte Bauteile:</span>
            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
              ${reqCompsHtml.join('')}
            </div>
          </div>
        </div>

        <button id="btn-construct-building" class="btn-buy btn-lg" ${canBuild ? '' : 'disabled'} style="width: 100%;">
          ${icon('wrench', '', 14)}
          <span>${canBuild ? `${pb.title} JETZT ERRICHTEN` : 'RESSOURCEN FEHLEN'}</span>
        </button>
      </div>
    `;

    this.openModal(`
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('wrench', '', 18)}
        <span>BAUVORHABEN: ${pb.title}</span>
      </div>
    `, content);

    const btnConstruct = document.getElementById('btn-construct-building');
    if (btnConstruct) {
      btnConstruct.onclick = () => {
        if (!canBuild) return;

        p.cash -= pb.costCash;
        for (const [key, count] of Object.entries(pb.costComp)) {
          p.components[key] -= count;
        }

        pb.isBuilt = true;
        pb.tier = 1;
        pb.sprite.setTexture(pb.spriteKey);
        pb.textLabel.setText(pb.label || pb.title);
        pb.textLabel.setColor('#ffffff');

        soundFx.playPurchase();
        this.closeModal();
        this.scene.events.emit('notify', `${pb.title} erfolgreich errichtet und in Betrieb genommen!`);
      };
    }
  }

  // =========================================================
  // DROHNEN-FLOTTE & KRAFTWERK-STROMNETZ (LIVE-LOGIK & OPTIK)
  // =========================================================

}

export function applyLabAndBuildModalMixin(BaseSystemClass: { prototype: any }) {
  const { constructor: _ctor, ...descs } = Object.getOwnPropertyDescriptors(_LabAndBuildModalMixin.prototype);
  Object.defineProperties(BaseSystemClass.prototype, descs);
}
