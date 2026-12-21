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
  declare modalBodyEl: HTMLElement | null;
  declare openModal: (title: string, content: string, maxWidth?: number) => void;
  declare closeModal: () => void;
  declare updateBuildingVisuals: () => void;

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

  // =========================================================
  // 3. TECH-LABOR (KOMPLEXES UPGRADE-SYSTEM OHNE FILTERLEISTE)
  // =========================================================
  openLabModal(tab: string | null = null) {
    const p = this.player;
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
    let cardsHtml = '<div class="tech-lab-categories" style="display: flex; flex-direction: column; gap: 14px;">';

    tracks.forEach((track) => {
      const currentTierData = track.currentTier > 0 ? track.tiers[track.currentTier - 1] : { stat: 'Nicht erforscht' };
      const hasNext = track.currentTier < track.maxTier;
      const nextTier = hasNext ? track.tiers[track.currentTier] : null;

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

      // Nächste Stufe Details & Kauf-Button
      let actionHtml = '';
      if (hasNext && nextTier) {
        const isLevelMet = p.level >= nextTier.level;
        const canAffordCash = p.cash >= nextTier.cost;

        const nextComp = (nextTier.comp && typeof nextTier.comp === 'object') ? nextTier.comp : null;
        let canAffordComp = true;
        if (nextComp) {
          const haveComp = p.components[nextComp.key] || 0;
          if (haveComp < nextComp.count) canAffordComp = false;
        }

        const canBuy = isLevelMet && canAffordCash && canAffordComp;
        const compIconName = nextComp ? ((COMPONENT_ICONS as Record<string, string>)[nextComp.key] || 'box') : 'box';
        const haveComp = nextComp ? (p.components[nextComp.key] || 0) : 0;
        const compBadge = nextComp ? `
          <span class="vein-req-inline${haveComp >= nextComp.count ? '' : ' is-missing'}">
            ${icon(compIconName, '', 12)} ${nextComp.count}× ${nextComp.name} (${haveComp}/${nextComp.count})
          </span>
        ` : '';

        const levelBadge = !isLevelMet ? `
          <span class="vein-req-inline is-missing">
            ${icon('lock', '', 11)} Lv. ${nextTier.level}
          </span>
        ` : '';

        const costBadge = `
          <span class="vein-cost-inline${canAffordCash ? '' : ' is-insufficient'}">
            ${icon('coins', '', 13)} €${nextTier.cost.toLocaleString('de-DE')}
          </span>
        `;

        actionHtml = `
          <div class="cat-action-row" style="margin-top: 6px; display: flex; align-items: center; justify-content: space-between; background: rgba(18, 20, 23, 0.6); padding: 8px 12px; border-radius: 6px; gap: 10px; box-sizing: border-box; flex-wrap: wrap; min-height: 48px;">
            <!-- Linke Seite: Name, Upgrade-Wert, Level und Komponenten (alles reine Infos, keine Buttons) -->
            <div style="display: flex; align-items: center; gap: 10px; flex: 1 1 260px; min-width: 0; flex-wrap: wrap;">
              <strong style="color: #f8fafc; font-size: 12.5px; white-space: normal; line-height: 1.25; flex: 1 1 160px; min-width: 0;">${nextTier.name}</strong>
              <span class="vein-upgrade-stat">
                ${icon('arrow-up', '', 13)} ${nextTier.stat}
              </span>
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
                  ${icon('cpu', '', 12)}
                  <span>Erforschen</span>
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

    // Kauf-Buttons Event Listener
    tracks.forEach((track) => {
      const btn = document.getElementById(`btn-buy-track-${track.id}`);
      if (btn) {
        const nextTier = track.tiers[track.currentTier];
        const nextComp = (nextTier?.comp && typeof nextTier.comp === 'object') ? nextTier.comp : null;
        btn.onclick = () => {
          let hasComp = true;
          if (nextComp) {
            hasComp = (p.components[nextComp.key] || 0) >= nextComp.count;
          }

          if (p.cash >= nextTier.cost && p.level >= nextTier.level && hasComp) {
            p.cash -= nextTier.cost;
            if (nextComp) {
              p.components[nextComp.key] -= nextComp.count;
            }
            track.apply(track.currentTier + 1);
            this.updateBuildingVisuals();
            soundFx.playPurchase();
            this.openLabModal();

            let notifyMsg = `Bauplan für ${nextTier.name} erforscht! Im HANGAR montieren.`;
            if (track.id === 'tnt') notifyMsg = `Sprengtechnik (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'emergency_gear') notifyMsg = `Notfall-Versorgung (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'repeater') notifyMsg = `VEIN-Link Repeater (${nextTier.name}) erforscht! Funkradius jetzt ${nextTier.stat}.`;
            else if (track.id === 'station_tube') notifyMsg = `Förderschächte (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            else if (track.id === 'station_fuel') notifyMsg = `Tankanlagen (${nextTier.name}) erforscht! Jetzt im Hangar (Ausrüstung) erhältlich.`;
            this.scene.events.emit('notify', notifyMsg);
          }
        };
      }
    });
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
        <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-size: 11.5px; font-weight: 700; padding: 4px 9px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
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
