import { MISSION_POOL, MARS_MISSION_POOL } from '../core/MissionSystem.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon } from './IconHelper.js';
import { closeActiveModal, GEOLOGIST_QUESTS, MARS_GEOLOGIST_QUESTS, COMPONENT_DATA } from '../core/BaseSystem.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { LEVEL_BONUS_REWARDS } from '../core/Player.js';

export const INSURANCE_PLANS = [
  {
    id: 'humus',
    layerName: 'Humus',
    depthRange: '0 – 50 m',
    maxDepth: 50,
    price: 200,
    color: '#d97706',
    desc: 'Basis-Schutz für die oberste Schicht (0–50 m). Bergungsdrohnen schleppen dein Fahrzeug bei Treibstoffmangel sicher an die Oberfläche.'
  },
  {
    id: 'schist',
    layerName: 'Schiefer',
    depthRange: '0 – 180 m',
    maxDepth: 180,
    price: 650,
    color: '#64748b',
    desc: 'Erweiterte Bergung bis 180 m Tiefe. Deckt Humus und Schiefergestein zuverlässig ab.'
  },
  {
    id: 'granite',
    layerName: 'Granit',
    depthRange: '0 – 480 m',
    maxDepth: 480,
    price: 2200,
    color: '#FA9549',
    desc: 'Schwerer Drohnen-Schutz bis 480 m Tiefe für Expeditionen in zähen Tiefengranit.'
  },
  {
    id: 'obsidian',
    layerName: 'Obsidian',
    depthRange: '0 – 950 m',
    maxDepth: 950,
    price: 6500,
    color: '#a855f7',
    desc: 'Hitzebeständige Tiefen-Bergungsdrohnen für vulkanische Schichten bis 950 m.'
  },
  {
    id: 'core',
    layerName: 'Urgestein',
    depthRange: 'Alle Schichten (> 950 m)',
    maxDepth: 99999,
    price: 18000,
    color: '#ef4444',
    desc: 'Ultimative Subraum-Bergungsmatrix. Schützt dein Fahrzeug bis in tiefste Kernzonen.'
  }
];

export const MARS_INSURANCE_PLANS = [
  { id: 'mars_regolith', layerId: 'mars_regolith', layerName: 'Mars-Regolith', depthRange: '0 – 60 m', maxDepth: 60, price: 25000, color: '#d97706', desc: 'Basisschutz für die obere Mars-Basaltkruste bis 60 Meter.' },
  { id: 'mars_basalt', layerId: 'mars_basalt', layerName: 'Andesit-Schild', depthRange: '0 – 200 m', maxDepth: 200, price: 75000, color: '#64748b', desc: 'Ares-Bergungsdrohnen schützen bis 200 Meter in Basalt- und Andesitschichten.' },
  { id: 'mars_deep_crust', layerId: 'mars_deep_crust', layerName: 'Olivin-Mantel', depthRange: '0 – 550 m', maxDepth: 550, price: 220000, color: '#38bdf8', desc: 'Erweiterte Bergung bis 550 Meter für tiefe Mantel-Expeditionen.' },
  { id: 'mars_core', layerId: 'mars_core', layerName: 'Marskern', depthRange: 'Alle Schichten (900 m+)', maxDepth: 99999, price: 650000, color: '#ef4444', desc: 'Vollständige Ares-Bergungsmatrix bis in die tiefsten Karbonat- und Kernzonen.' }
];

/**
 * MissionsProgressModal.js
 * Zentrales Expeditions- & Auftragsmenü mit 5 Reitern:
 * 1. Aktiver Auftrag (Detailansicht, Fortschrittsbalken, Belohnung)
 * 2. Level & Ränge (XP-Balken, Freischaltungen, Perks)
 * 3. Auftrags-Pool (Alle Missionen auswählen & annehmen)
 * 4. Steinforscher (Erzproben für Spezial-Bauteile abgeben)
 * 5. Statistik über Gamefortschritt (Tiefe, geförderte Erze, Vermögen, Ausbauten)
 */

export class MissionsProgressModal {
  constructor(scene, player, missionSystem, baseSystem) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;
    this.baseSystem = baseSystem;

    this.currentTab = 'missions'; // 'missions' | 'levels' | 'geologist' | 'insurance' | 'stats'
  }

  open(initialTab = 'missions') {
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    if (!this.baseSystem && this.scene && this.scene.baseSystem) {
      this.baseSystem = this.scene.baseSystem;
    }
    if (initialTab === 'active' || initialTab === 'pool') {
      initialTab = 'missions';
    }
    this.currentTab = initialTab;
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

    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon(isMars ? 'command' : 'laptop-minimal', '', 18)}
        <span>${isMars ? 'ARES-HQ' : 'BÜRO'}</span>
      </div>
    `;

    // Steinforscher Quests Status prüfen
    const p = this.player;
    if (!p.seenGeologistQuests) p.seenGeologistQuests = new Set();
    const cargoCounts = {};
    p.cargo?.forEach(ore => {
      cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
    });
    const depotOres = isMars
      ? ((this.baseSystem?.marsDepotOres) || (this.scene?.baseSystem?.marsDepotOres) || {})
      : ((this.baseSystem?.depot?.ores) || (this.scene?.baseSystem?.depot?.ores) || {});
    const sampleKey = 'tile_mars_water_sample';
    const getSampleTotal = () => (p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0);
    const visibleGeologistQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).filter(q => {
      if (!isMars) return Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
      return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
    });
    const readyGeologistCount = visibleGeologistQuests.filter(q => {
      return Object.entries(q.reqs).every(([ore, needed]) => {
        if (ore === sampleKey) return getSampleTotal() >= needed;
        return ((cargoCounts[ore] || 0) + (depotOres[ore] || 0)) >= needed;
      });
    }).length;
    const unseenGeologistCount = visibleGeologistQuests.filter(q => !p.seenGeologistQuests?.has(q.id)).length;

    if (this.currentTab === 'geologist') {
      visibleGeologistQuests.forEach(q => p.seenGeologistQuests.add(q.id));
      if (this.baseSystem?.updateOfficeBubble) {
        this.baseSystem.updateOfficeBubble();
      }
    }

    const geologistBadge = readyGeologistCount > 0 
      ? `<span class="tab-badge" style="background: rgba(16, 185, 129, 0.25); color: #10b981;">${readyGeologistCount}</span>`
      : (unseenGeologistCount > 0 ? `<span class="tab-badge" style="background: rgba(250, 149, 73, 0.25); color: #FA9549;">${unseenGeologistCount}</span>` : '');

    const insurancePlanet = this.player.activeInsurance?.planet || 'earth';
    const insuranceBadge = (insurancePlanet === (this.baseSystem?.currentPlanet || 'earth') && this.player.activeInsurance)
      ? `<span class="tab-badge" style="background: rgba(16, 185, 129, 0.25); color: #10b981;">Aktiv</span>`
      : (!this.player.firstRescueUsed ? `<span class="tab-badge" style="background: rgba(245, 158, 11, 0.25); color: #fbbf24;">1x Frei</span>` : `<span class="tab-badge" style="background: rgba(239, 68, 68, 0.25); color: #f87171;">Keine</span>`);

    const readyMissionsCount = (this.missionSystem.availableMissions || []).filter(m => m.isCompleted).length;
    const missionBadge = readyMissionsCount > 0 
      ? `<span class="tab-badge" style="background: rgba(16, 185, 129, 0.25); color: #10b981;">${readyMissionsCount}</span>` 
      : '';

    // Tab Navigation Bar
    const tabs = [
      { id: 'missions', label: 'Aufträge', icon: 'clipboard-list', badgeHtml: missionBadge },
      { id: 'levels', label: 'Level', icon: 'award' },
      { id: 'geologist', label: isMars ? 'Marsproben' : 'Geologe', icon: isMars ? 'flask-conical' : 'microscope', badgeHtml: geologistBadge },
      { id: 'insurance', label: isMars ? 'Mars-Bergung' : 'Versicherung', icon: 'shield-check', badgeHtml: insuranceBadge },
      { id: 'stats', label: 'Statistik', icon: 'bar-chart-3' }
    ];

    const tabNavHtml = `
      <div class="register-tab-bar">
        ${tabs.map(t => {
          const isActive = this.currentTab === t.id;
          return `
            <button class="register-tab tab-btn ${isActive ? 'active' : ''}" data-tab="${t.id}">
              ${icon(t.icon, '', 14)}
              <span>${t.label}</span>
              ${t.badgeHtml || ''}
            </button>
          `;
        }).join('')}
      </div>
    `;

    // Content je nach Tab
    let contentHtml = '';
    if (this.currentTab === 'missions' || this.currentTab === 'active' || this.currentTab === 'pool') {
      contentHtml = this.renderMissionsTab();
    } else if (this.currentTab === 'levels') {
      contentHtml = this.renderLevelsTab();
    } else if (this.currentTab === 'geologist') {
      contentHtml = this.renderGeologistTab();
    } else if (this.currentTab === 'insurance') {
      contentHtml = this.renderInsuranceTab();
    } else if (this.currentTab === 'stats') {
      contentHtml = this.renderStatsTab();
    }

    bodyEl.innerHTML = `
      <div class="register-tab-container" style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px; gap: 0 !important; row-gap: 0 !important;">
        ${tabNavHtml}
        <div id="modal-tab-content" class="register-tab-panel">
          ${contentHtml}
        </div>
      </div>
    `;

    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    refreshIcons(modalEl);

    // Tab-Klick Listener
    const tabBtns = bodyEl.querySelectorAll('.tab-btn');
    tabBtns.forEach(b => {
      b.onclick = () => {
        this.currentTab = b.getAttribute('data-tab');
        this.render();
      };
    });

    this.attachTabListeners(bodyEl);
  }

  // =========================================================================
  // TAB 1: AUFTRÄGE (3 GLEICHZEITIG AKTIVE AUFTRÄGE)
  // =========================================================================
  renderMissionsTab() {
    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available = this.missionSystem.availableMissions || [];
    const completedCount = this.missionSystem.completedMissionIds ? this.missionSystem.completedMissionIds.size : (this.player.stats?.missionsCompleted || 0);

    const cardsHtml = available.length === 0 ? `
      <div style="text-align: center; padding: 28px 16px; color: #94a3b8; font-size: 12.5px; background: rgba(18, 20, 23,0.6); border-radius: 12px; border: 1.5px dashed rgba(250, 149, 73,0.25);">
        ${icon('check-circle', '', 28)}
        <div style="font-weight: 700; color: #f8fafc; font-size: 14px; margin: 8px 0 4px 0;">Alle aktuellen Aufträge erfüllt!</div>
        <p style="margin: 0; color: #cbd5e1; font-size: 12px;">Aktuell stehen keine weiteren Aufträge in dieser Schicht an. Dringe tiefer in den Schacht vor oder steige im Level auf, um neue Verträge freizuschalten.</p>
      </div>
    ` : available.map(m => {
      const isDone = !!m.isCompleted;
      const maxProg = m.targetCount || m.targetDepth || 1;
      const curProg = Math.min(maxProg, m.progress || 0);
      const pct = Math.min(100, Math.round((curProg / maxProg) * 100));

      return `
        <div style="
          background: rgba(18, 20, 23, 0.85);
          border: 1px solid ${isDone ? 'rgba(16, 185, 129, 0.35)' : 'rgba(255, 255, 255, 0.1)'};
          border-radius: 12px;
          padding: 14px 16px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
          transition: all 0.2s ease;
        ">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 8px;">
            <div>
              <span style="
                font-size: 10px;
                font-weight: 800;
                color: ${isDone ? '#10b981' : '#FA9549'};
                text-transform: uppercase;
                letter-spacing: 0.8px;
                background: ${isDone ? 'rgba(16, 185, 129, 0.15)' : 'rgba(250, 149, 73, 0.15)'};
                padding: 2px 8px;
                border-radius: 4px;
                display: inline-flex;
                align-items: center;
                gap: 5px;
              ">
                ${icon(isDone ? 'check-circle' : 'crosshair', '', 12)}
                ${isDone ? 'AUFTRAG ERFÜLLT' : 'IN ARBEIT'}
              </span>
              <h3 style="color: #f8fafc; font-size: 15px; font-weight: 700; margin: 6px 0 2px 0;">${m.title}</h3>
            </div>
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: flex-end;">
              <span style="background: rgba(251, 191, 36, 0.15); color: #fbbf24; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('coins', '', 12)} €${m.rewardCash.toLocaleString('de-DE')}
              </span>
              <span style="background: rgba(168, 85, 247, 0.15); color: #c084fc; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('award', '', 12)} ${m.rewardXp} XP
              </span>
              ${m.rewardComp ? `
                <span style="background: rgba(250, 149, 73, 0.15); color: #FA9549; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                  ${icon('package', '', 12)} +${m.rewardComp.count || 1}x ${m.rewardComp.name || 'Bauteil'}
                </span>
              ` : ''}
            </div>
          </div>

          <p style="font-size: 12px; line-height: 1.45; color: #cbd5e1; margin: 0 0 10px 0;">
            ${m.desc}
          </p>

          <!-- Fortschrittsbalken -->
          <div style="margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; margin-bottom: 5px;">
              <span style="color: #cbd5e1; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('target', '', 13)}
                ${m.type === 'COLLECT_ORE' ? `Gefördert: <strong style="color: #f8fafc; margin: 0 2px;">${curProg}/${maxProg}</strong> <span style="display: inline-flex; align-items: center; gap: 4px;">${oreIcon(m.targetOre, 13)} ${ORE_DATA[m.targetOre]?.name || 'Erzen'}</span>` : `Ziel-Tiefe: <strong style="color: #f8fafc; margin: 0 2px;">${curProg}/${maxProg}</strong> Meter`}
              </span>
              <span style="color: ${isDone ? '#10b981' : '#FA9549'}; font-weight: 800;">${pct}%</span>
            </div>
            <div style="width: 100%; height: 7px; background: rgba(18, 20, 23, 0.9); border-radius: 99px; overflow: hidden;">
              <div style="
                width: ${pct}%;
                height: 100%;
                background: ${isDone ? 'linear-gradient(90deg, #10b981, #34d399)' : 'linear-gradient(90deg, #2563eb, #FA9549)'};
                border-radius: 99px;
                transition: width 0.3s ease;
              "></div>
            </div>
          </div>

          <!-- Aktions-Buttons -->
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 6px; border-top: 1px solid rgba(255, 255, 255, 0.05);">
            ${isDone ? `<span></span>` : ((this.missionSystem.canRerollMission ? this.missionSystem.canRerollMission(m) : !m.isRerolled) ? `
              <button class="btn-reroll-single-mission btn-3d-secondary" data-mid="${m.id}" title="Einmalig gegen einen anderen erreichbaren Auftrag tauschen" style="height: 32px; box-sizing: border-box; font-size: 11px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border-radius: 7px;">
                ${icon('refresh-cw', '', 12)} Anderer Auftrag (1x)
              </button>
            ` : `
              <span style="font-size: 11px; color: #64748b; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 7px;">
                ${icon('check', '', 12)} Bereits ersetzt
              </span>
            `)}
            <div>
              ${isDone ? `
                <button class="btn-claim-mission btn-buy" data-mid="${m.id}" style="
                  height: 32px;
                  box-sizing: border-box;
                  padding: 0 16px;
                  font-size: 11.5px;
                  font-weight: 800;
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  gap: 6px;
                  border-radius: 7px;
                  background: #10B981;
                  border-color: #34d399;
                  border-bottom: 3px solid #047857;
                  color: #ffffff;
                ">
                  ${icon('check-circle', '', 14)}
                  <span>Belohnung abholen</span>
                </button>
              ` : `
                <span style="font-size: 11px; color: #94a3b8; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; padding: 0 4px;">
                  ${icon('clock', '', 12)}
                  <span>Aktiv im Schacht</span>
                </span>
              `}
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Falls weniger als 3 Aufträge verfügbar sind, dezente Platzhalter anzeigen
    let lockedSlotsHtml = '';
    if (available.length > 0 && available.length < 3) {
      const remainingSlots = 3 - available.length;
      lockedSlotsHtml = Array.from({ length: remainingSlots }).map((_, idx) => `
        <div style="
          background: rgba(18, 20, 23, 0.45);
          border: 1px dashed rgba(255, 255, 255, 0.12);
          border-radius: 12px;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          gap: 12px;
        ">
          <div style="
            width: 32px;
            height: 32px;
            border-radius: 8px;
            background: rgba(255, 255, 255, 0.04);
            display: flex;
            align-items: center;
            justify-content: center;
            color: #64748b;
            flex-shrink: 0;
          ">
            ${icon('lock', '', 16)}
          </div>
          <div>
            <div style="font-size: 12px; font-weight: 700; color: #cbd5e1;">Auftragsplatz ${available.length + idx + 1} gesperrt</div>
            <div style="font-size: 11px; color: #64748b;">Wird bei tieferem Schachtvortrieb oder Levelaufstieg freigeschaltet.</div>
          </div>
        </div>
      `).join('');
    }

    return `
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <!-- Header Info Bar -->
        <div style="
          background: rgba(18, 20, 23, 0.6);
          border: 1px solid rgba(250, 149, 73, 0.2);
          border-radius: 10px;
          padding: 10px 14px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        ">
          <div style="font-size: 12px; font-weight: 800; color: #FA9549; text-transform: uppercase; letter-spacing: 0.6px; display: flex; align-items: center; gap: 6px;">
            ${icon('clipboard-list', '', 14)} Auftragsbörse (${available.length}/3 aktiv · ${completedCount} abgeschlossen)
          </div>
          <span style="font-size: 11px; color: #94a3b8;">
            Schachttiefe: <strong style="color: #FA9549;">${this.player.depthMeters > 0 ? `-${this.player.depthMeters}` : '0'}m</strong> · Fracht: <strong style="color: #f8fafc;">${this.player.cargoCount}/${this.player.maxCargo}</strong>
          </span>
        </div>

        <!-- 3 Auftrags-Karten & begrenzte Slots -->
        <div style="display: flex; flex-direction: column; gap: 10px;">
          ${cardsHtml}
          ${lockedSlotsHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 2: LEVEL (NUR AKTUELLES & NÄCHSTES LEVEL)
  // =========================================================================
  renderLevelsTab() {
    const p = this.player;
    const curLevel = p.level || 1;
    const curXp = p.xp || 0;
    const neededXp = p.xpNeeded || 350;
    const pct = Math.min(100, Math.round((curXp / neededXp) * 100));

    const levelDetails = {
      1: {
        title: 'Novize',
        layer: 'Humus (0–50m)',
        desc: 'Einstieg in den Schacht-Bergbau.',
        perks: 'Zugang zu Basis-Upgrades und Erzbörse'
      },
      2: {
        title: 'Schürfer',
        layer: 'Schiefer (30–150m)',
        desc: 'Erste Festgesteins-Schichten.',
        perks: 'Freischaltung von Fabrik und Steinforscher'
      },
      3: {
        title: 'Tiefen-Geologe',
        layer: 'Granit (130–350m)',
        desc: 'Zähe Tiefengesteine und reiche Mineraladern.',
        perks: 'Bohrkopf Mk.III & Kompressions-Tank'
      },
      4: {
        title: 'Basalt-Pionier',
        layer: 'Basalt (300–600m)',
        desc: 'Vulkanisches Gestein unter hohem Gebirgsdruck.',
        perks: 'Schwere Verbundpanzerung & Booster'
      },
      5: {
        title: 'Kern-Ingenieur',
        layer: 'Obsidian (500–900m)',
        desc: 'Magmatische Hochdruck-Zone.',
        perks: 'Industrie-Werkstatt & Laser-Schub'
      },
      6: {
        title: 'Magma-Schürfer',
        layer: 'Magma (850–1.200m)',
        desc: 'Glutflüssiges Tiefengestein.',
        perks: 'Nanit-Matrix & Plasmareaktoren'
      },
      7: {
        title: 'Kavitations-Experte',
        layer: 'Kavitation (1.200–1.600m)',
        desc: 'Tiefe Hohlraum-Systeme & Geoden.',
        perks: 'Kraftfeld-Deflektoren & Subraum-Module'
      },
      8: {
        title: 'Urgestein-Meister',
        layer: 'Urgestein (1.600–2.000m)',
        desc: 'Extrem verdichtetes Tiefengestein.',
        perks: 'Singularitäts-Fräsen & Kompaktoren'
      },
      9: {
        title: 'Quanten-Architekt',
        layer: 'Erdkern (2.000–2.500m)',
        desc: 'Fluktuierende Gravitationsfelder.',
        perks: 'Chrono-Tachyonen & Adamantit-Hülle'
      },
      10: {
        title: 'Meister der Tiefe',
        layer: 'Planetenherz (2.500m+)',
        desc: 'Das Herz der Welt.',
        perks: 'Tachyonen-Disruptor & Quanten-Aura'
      },
      11: { title: 'Mars-Pionier', layer: 'Mars-Regolith', desc: 'Erste dauerhafte Expedition auf dem Roten Planeten.', perks: 'Ares-HQ, Mars-Depot & Basismissionen' },
      12: { title: 'Ares-Techniker', layer: 'Mars-Basalt', desc: 'Aufbau hermetischer Fabriken und Exo-Infrastruktur.', perks: 'Mars-Fabrik & Mars-Ausrüstung' },
      13: { title: 'Exo-Forschungsoffizier', layer: 'Mars-Vulkanfelder', desc: 'Erforschung der ersten kosmischen Baupläne.', perks: 'Ares-Labor & Stufe-11-Technologie' },
      14: { title: 'Kolonieingenieur', layer: 'Mars-Tiefenkruste', desc: 'Stabile Versorgung und Produktion in der Tiefe.', perks: 'Erweiterte Marsproduktion & Stufe 12' },
      15: { title: 'Mars-Kolonist', layer: 'Ares-Industrie', desc: 'Vollständige Übernahme der interplanetaren Kolonie.', perks: 'Stufe-13-Baupläne & Kolonie-Boni' },
      16: { title: 'Ares-Commander', layer: 'Tiefe Ares', desc: 'Führung über Hochleistungs-Expeditionen.', perks: 'Tiefe Marsaufträge & Stufe 14' },
      17: { title: 'Orbitaler Koordinator', layer: 'Mars-Industrie', desc: 'Abstimmung von Fabrik, Depot und Raketenflotten.', perks: 'Erweiterte Ares-Logistik' },
      18: { title: 'Singularitätsingenieur', layer: 'Ares-Kern', desc: 'Kontrolle über die tiefsten Energiezonen des Mars.', perks: 'Omega-Forschungsvorbereitung' },
      19: { title: 'Mars-Architekt', layer: 'Ares-Frontier', desc: 'Ausbau der Kolonie bis an die technische Grenze.', perks: 'Hochleistungs-Expeditionen' },
      20: { title: 'Ares-Übermensch', layer: 'Maximale Mars-Tiefe', desc: 'Vollständige Beherrschung des Roten Planeten.', perks: 'Omega-Ausrüstung & koloniale Meisterstufe' }
    };

    const cur = levelDetails[curLevel] || {
      title: p.rankTitle || `Level ${curLevel}`,
      layer: 'Schacht-Tiefe',
      desc: 'Aktuelle Expedition.',
      perks: 'Standard-Ausrüstung'
    };

    const nextLvl = curLevel + 1;
    const next = levelDetails[nextLvl];
    const nextBonus = LEVEL_BONUS_REWARDS[nextLvl];

    return `
      <div style="display: flex; flex-direction: column; gap: 12px; max-width: 620px; margin: 0 auto; width: 100%;">
        <!-- AKTUELLES LEVEL -->
        <div style="
          background: rgba(18, 20, 23, 0.85);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          padding: 14px 16px;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
        ">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="
                background: rgba(250, 149, 73, 0.15);
                color: #FA9549;
                font-size: 11px;
                font-weight: 800;
                padding: 2px 8px;
                border-radius: 5px;
                letter-spacing: 0.5px;
              ">
                LEVEL ${curLevel}
              </span>
              <strong style="color: #f8fafc; font-size: 15px;">${cur.title}</strong>
            </div>
            <span style="font-size: 10px; font-weight: 800; color: #10b981; background: rgba(16, 185, 129, 0.15); padding: 2px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('check', '', 11)} AKTUELL
            </span>
          </div>

          <div style="font-size: 11.5px; color: #cbd5e1; margin-bottom: 10px; line-height: 1.4;">
            ${cur.layer} · ${cur.desc}
          </div>

          <div style="font-size: 11px; color: #94a3b8; display: flex; align-items: center; gap: 5px; margin-bottom: 12px;">
            ${icon('sparkles', '', 12)} <span style="color: #cbd5e1;">Aktiv:</span> <strong style="color: #FA9549;">${cur.perks}</strong>
          </div>

          <!-- XP-Balken -->
          <div style="padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.06);">
            <div style="display: flex; justify-content: space-between; font-size: 11px; font-weight: 700; margin-bottom: 5px;">
              <span style="color: #94a3b8; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('award', '', 12)} Fortschritt zu Level ${nextLvl <= 20 ? nextLvl : 'Max'}
              </span>
              <span style="color: #FA9549; font-weight: 800;">${curXp.toLocaleString('de-DE')} / ${neededXp.toLocaleString('de-DE')} XP (${pct}%)</span>
            </div>
            <div style="width: 100%; height: 6px; background: rgba(18, 20, 23, 0.9); border-radius: 99px; overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; background: linear-gradient(90deg, #FA9549, #FA9549); border-radius: 99px; transition: width 0.3s ease;"></div>
            </div>
          </div>
        </div>

        <!-- NÄCHSTES LEVEL -->
        ${next ? `
          <div style="
            background: rgba(18, 20, 23, 0.6);
            border: 1px dashed rgba(255, 255, 255, 0.15);
            border-radius: 12px;
            padding: 14px 16px;
          ">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span style="
                  background: rgba(168, 85, 247, 0.15);
                  color: #c084fc;
                  font-size: 11px;
                  font-weight: 800;
                  padding: 2px 8px;
                  border-radius: 5px;
                  letter-spacing: 0.5px;
                ">
                  LEVEL ${nextLvl}
                </span>
                <strong style="color: #f8fafc; font-size: 15px;">${next.title}</strong>
              </div>
              <span style="font-size: 10px; font-weight: 800; color: #c084fc; background: rgba(168, 85, 247, 0.15); padding: 2px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('lock', '', 11)} NÄCHSTES LEVEL
              </span>
            </div>

            <div style="font-size: 11.5px; color: #cbd5e1; margin-bottom: 10px; line-height: 1.4;">
              ${next.layer} · ${next.desc}
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 11px;">
              <span style="color: #94a3b8; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('sparkles', '', 12)} Schaltet frei: <strong style="color: #e2e8f0; margin-left: 2px;">${next.perks}</strong>
              </span>
              ${nextBonus ? `
                <span style="color: #fbbf24; font-weight: 700; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.2); padding: 2px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
                  ${icon('coins', '', 11)} +€${nextBonus.toLocaleString('de-DE')} Bonus
                </span>
              ` : ''}
            </div>
          </div>
        ` : `
          <div style="text-align: center; padding: 16px; color: #10b981; font-weight: 700; font-size: 12px; background: rgba(16, 185, 129, 0.1); border-radius: 10px; border: 1px solid rgba(16, 185, 129, 0.25);">
            ${icon('award', '', 16)} Maximales Level erreicht! Du bist Meister der Tiefe.
          </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // TAB 3: STEINFORSCHER (GEOLOGE)
  // =========================================================================
  renderGeologistTab() {
    const p = this.player;
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const comps = p.components || {};

    // Bauteil-Inventar Header (Forscher-Bauteile)
    const activeCompKeys = [
      { key: 'microprocessor', name: 'Mikroprozessor', icon: 'cpu', color: '#60a5fa' },
      { key: 'capacitor', name: 'Druck-Kondensator', icon: 'battery-charging', color: '#fbbf24' },
      { key: 'spectrometer', name: 'Sensor-Spektrometer', icon: 'activity', color: '#c084fc' },
      { key: 'plasma_regulator', name: 'Plasma-Injektor', icon: 'flame', color: '#f87171' },
      { key: 'graviton_core', name: 'Gravitations-Modulator', icon: 'compass', color: '#FA9549' },
      { key: 'quantum_processor', name: 'Quanten-Prozessor', icon: 'atom', color: '#a78bfa' }
    ];

    const compInventoryHtml = `
      <div style="
        background: rgba(18, 20, 23, 0.85);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        padding: 10px 14px;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 8px;
        margin-bottom: 12px;
      ">
        ${activeCompKeys.map(c => `
          <div style="display: flex; align-items: center; gap: 6px; font-size: 11.5px; background: rgba(0,0,0,0.25); padding: 4px 8px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.04);">
            ${icon(c.icon, '', 13)}
            <span style="color: #cbd5e1; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${c.name}:</span>
            <strong style="color: ${c.color};">${comps[c.key] || 0}</strong>
          </div>
        `).join('')}
      </div>
    `;

    // Quests (abgestimmt auf 0-2000m Tiefe aus BaseSystem)
    const quests = isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS;

    const cargoCounts = {};
    (p.cargo || []).forEach(ore => {
      cargoCounts[ore] = (cargoCounts[ore] || 0) + 1;
    });
    const depotOres = isMars ? (this.baseSystem?.marsDepotOres || {}) : ((this.baseSystem?.depot?.ores) || {});
    const sampleKey = 'tile_mars_water_sample';
    const getSampleTotal = () => (p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0);

    const visibleQuests = quests.filter(q => isMars
      ? (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id)
      : (q.minLevel || 1) <= (p.level || 1) && Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore)));

    return `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <p style="font-size: 12px; color: #cbd5e1;">
          ${isMars ? 'Das Ares-HQ analysiert Marsproben und UR-Wasserproben. Liefere Mineralien und Proben aus Frachtraum oder Mars-Depot für Exo-Bauteile ein.' : 'Der Geologe analysiert Erzproben für geologische Studien. Gib gesuchte Erze ab (aus Frachtraum & Depot), um seltene High-Tech-Bauteile für deine Tech-Upgrades zu erhalten!'}
        </p>

        ${compInventoryHtml}

        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${visibleQuests.length === 0 ? `
            <div style="text-align: center; padding: 24px 16px; color: #94a3b8; font-size: 12px; background: rgba(18, 20, 23,0.5); border-radius: 10px; border: 1px dashed rgba(255,255,255,0.1);">
              <div style="font-weight: 700; color: #f8fafc; font-size: 13px; margin-bottom: 4px;">Keine Proben-Aufträge verfügbar</div>
              Erkunde tiefere Schichten und entdecke neue Erze, um Forschungsaufträge freizuschalten!
            </div>
          ` : visibleQuests.map(q => {
            let canFulfill = true;
            const reqBadges = Object.entries(q.reqs).map(([ore, needed]) => {
              const haveCargo = ore === sampleKey ? getSampleTotal() : cargoCounts[ore] || 0;
              const haveDepot = ore === sampleKey ? 0 : depotOres[ore] || 0;
              const totalHave = haveCargo + haveDepot;
              const oreName = ore === sampleKey ? 'UR-Wasserprobe' : (ORE_DATA[ore]?.name || ore);
              if (totalHave < needed) canFulfill = false;
              const isMet = totalHave >= needed;
              return `
                <span style="background: ${isMet ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)'}; border: 1px solid ${isMet ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}; color: ${isMet ? '#34d399' : '#f87171'}; font-weight: 700; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                  ${oreIcon(ore, 13)} ${oreName}: <strong>${totalHave}/${needed}</strong> ${isMet ? '✓' : ''}
                </span>
              `;
            }).join('');

            return `
              <div style="
                background: #1A1D21;
                border: 1px solid ${canFulfill ? 'rgba(16, 185, 129, 0.6)' : 'rgba(255,255,255,0.08)'};
                border-radius: 10px;
                padding: 12px 14px;
                display: flex;
                flex-direction: column;
                gap: 10px;
              ">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <strong style="color: #f8fafc; font-size: 13px; font-weight: 800;">${q.title}</strong>
                  <span style="font-size: 11px; color: #94a3b8; font-weight: 600;">${q.depthHint}</span>
                </div>

                <!-- 1. Du gibst ab (Gesteins- & Erzproben) -->
                <div style="background: rgba(18, 20, 23, 0.55); border: 1px solid rgba(255, 255, 255, 0.07); border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;">
                  <div style="display: flex; justify-content: space-between; align-items: center;">
                    <span style="font-size: 10.5px; font-weight: 800; color: #f87171; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
                      ${icon('arrow-up-right', '', 12)} Du gibst ab (Proben-Abgabe):
                    </span>
                    <span style="font-size: 10px; color: #94a3b8;">Lager & Fracht</span>
                  </div>
                  <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                    ${reqBadges}
                  </div>
                </div>

                <!-- 2. Du erhältst (Forschungsvergütung) -->
                <div style="background: rgba(16, 185, 129, 0.06); border: 1px solid rgba(16, 185, 129, 0.2); border-radius: 8px; padding: 8px 10px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <div style="display: flex; flex-direction: column; gap: 5px;">
                    <span style="font-size: 10.5px; font-weight: 800; color: #34d399; text-transform: uppercase; letter-spacing: 0.5px; display: inline-flex; align-items: center; gap: 5px;">
                      ${icon('gift', '', 12)} Du erhältst (Belohnung):
                    </span>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span style="background: rgba(192, 132, 252, 0.18); border: 1px solid rgba(192, 132, 252, 0.4); color: #c084fc; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                        ${icon(q.rewardComp.iconName, '', 12)} 1x ${q.rewardComp.name}
                      </span>
                      <span style="background: rgba(251, 191, 36, 0.18); border: 1px solid rgba(251, 191, 36, 0.4); color: #fbbf24; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">
                        ${icon('coins', '', 12)} +€${q.rewardCash.toLocaleString('de-DE')}
                      </span>
                      <span style="background: rgba(250, 149, 73, 0.18); border: 1px solid rgba(250, 149, 73, 0.4); color: #FA9549; font-weight: 800; font-size: 11.5px; padding: 3px 8px; border-radius: 6px;">
                        +${q.rewardXp} XP
                      </span>
                    </div>
                  </div>

                  <button class="btn-claim-geologist-modal btn-buy" data-qid="${q.id}" ${canFulfill ? '' : 'disabled'} style="height: 34px; box-sizing: border-box; padding: 0 16px; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
                    ${icon('check', '', 14)}
                    <span>Proben abgeben</span>
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 5: VERSICHERUNG (BERGUNGSSCHUTZ)
  // =========================================================================
  renderInsuranceTab() {
    const p = this.player;
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const insurancePlanet = p.activeInsurance?.planet || 'earth';
    const active = insurancePlanet === (isMars ? 'mars' : 'earth') ? p.activeInsurance : null;
    const isFirstFree = !p.firstRescueUsed;
    const insurancePlans = isMars ? MARS_INSURANCE_PLANS : INSURANCE_PLANS;

    return `
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <!-- Status-Banner -->
        <div style="
          background: rgba(18, 20, 23, 0.75);
          border: 1px solid ${active ? 'rgba(16, 185, 129, 0.35)' : (isFirstFree ? 'rgba(245, 158, 11, 0.35)' : 'rgba(239, 68, 68, 0.35)')};
          border-radius: 12px;
          padding: 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        ">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="
              width: 42px;
              height: 42px;
              border-radius: 10px;
              background: ${active ? 'rgba(16, 185, 129, 0.15)' : (isFirstFree ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)')};
              color: ${active ? '#34d399' : (isFirstFree ? '#fbbf24' : '#f87171')};
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 20px;
              flex-shrink: 0;
            ">
              ${icon(active ? 'shield-check' : (isFirstFree ? 'shield-alert' : 'shield-x'), '', 22)}
            </div>
            <div>
              <div style="font-size: 14px; font-weight: 800; color: #f8fafc;">
                ${active ? `Aktiver Schutz: ${active.layerName}` : (isFirstFree ? '1x Kostenlose Erstbergung verfügbar' : 'Kein Bergungsschutz aktiv!')}
              </div>
              <div style="font-size: 11.5px; color: #94a3b8; line-height: 1.4;">
                ${active 
                  ? `Dein Fahrzeug ist bis <strong>${active.maxDepth} m</strong> Tiefe gegen Treibstoffmangel versichert. (Wird bei Rettung eingelöst)` 
                  : (isFirstFree 
                    ? 'Deine allererste Rettung ist kostenlos. Für spätere Notfälle muss hier eine Versicherung gekauft werden.' 
                    : 'Achtung: Eine unversicherte Notbergung kostet die gesamte <strong style="color: #f87171;">aktuelle Fracht + hohe Bergungsgebühr</strong>!')}
              </div>
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0;">
            <div style="font-size: 10.5px; color: #64748b; font-weight: 700; text-transform: uppercase;">Guthaben</div>
            <div style="font-size: 15px; font-weight: 800; color: #34d399;">€${p.cash.toLocaleString('de-DE')}</div>
          </div>
        </div>

        <!-- Übersicht der Gesteinsschicht-Versicherungen -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${insurancePlans.map(plan => {
            const isCurrentlyActive = active?.layerId === plan.id;
            const isCoveredByHigher = active && active.maxDepth >= plan.maxDepth && !isCurrentlyActive;
            const canAfford = p.cash >= plan.price;

            let badgeHtml = '';
            if (isCurrentlyActive) {
              badgeHtml = `<span style="background: rgba(16, 185, 129, 0.2); color: #34d399; font-size: 10.5px; font-weight: 800; padding: 3px 8px; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px;">${icon('check', '', 12)} AKTIV</span>`;
            } else if (isCoveredByHigher) {
              badgeHtml = `<span style="background: rgba(250, 149, 73, 0.15); color: #FA9549; font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 6px;">ABGEDECKT</span>`;
            }

            return `
              <div style="
                background: rgba(18, 20, 23, 0.6);
                border: 1px solid ${isCurrentlyActive ? 'rgba(16, 185, 129, 0.4)' : 'rgba(255, 255, 255, 0.08)'};
                border-radius: 12px;
                padding: 12px 14px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
              ">
                <div style="display: flex; align-items: center; gap: 12px; flex: 1;">
                  <div style="
                    width: 10px;
                    height: 38px;
                    border-radius: 5px;
                    background: ${plan.color};
                    flex-shrink: 0;
                  "></div>
                  <div style="display: flex; flex-direction: column; gap: 2px;">
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <span style="font-size: 13.5px; font-weight: 800; color: #f8fafc;">${plan.layerName}</span>
                      <span style="font-size: 11px; color: ${plan.color}; font-weight: 700;">${plan.depthRange}</span>
                      ${badgeHtml}
                    </div>
                    <div style="font-size: 11px; color: #94a3b8; line-height: 1.35;">
                      ${plan.desc}
                    </div>
                  </div>
                </div>

                <div style="flex-shrink: 0; display: flex; align-items: center; gap: 8px;">
                  ${isCurrentlyActive ? `
                    <button class="btn-action" disabled style="opacity: 0.6; cursor: default; height: 36px; padding: 0 14px; font-size: 11.5px; font-weight: 700; border-radius: 8px; background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3);">
                      Bereits aktiv
                    </button>
                  ` : isCoveredByHigher ? `
                    <button class="btn-action" disabled style="opacity: 0.5; cursor: default; height: 36px; padding: 0 12px; font-size: 11px; font-weight: 700; border-radius: 8px; background: rgba(26, 29, 33, 0.5); color: #94a3b8; border: 1px solid rgba(255, 255, 255, 0.06);">
                      Höher gedeckt
                    </button>
                  ` : `
                    <button class="btn-buy-insurance btn-3d" data-plan-id="${plan.id}" ${!canAfford ? 'disabled' : ''} style="
                      height: 36px;
                      padding: 0 16px;
                      font-size: 11.5px;
                      font-weight: 800;
                      border-radius: 8px;
                      border: none;
                      background: ${canAfford ? '#10B981' : 'rgba(51, 65, 85, 0.6)'};
                      color: ${canAfford ? '#ffffff' : '#64748b'};
                      box-shadow: ${canAfford ? '0 2px 8px rgba(16, 185, 129, 0.3)' : 'none'};
                      cursor: ${canAfford ? 'pointer' : 'not-allowed'};
                    ">
                      Versichern (€${plan.price.toLocaleString('de-DE')})
                    </button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 6: STATISTIK ÜBER GAMEFORTSCHRITT
  // =========================================================================
  renderStatsTab() {
    const p = this.player;
    const stats = p.stats || {
      totalTilesMined: 0,
      totalOresMined: {},
      totalCashEarned: p.cash || 0,
      missionsCompleted: 0,
      researchCompleted: 0
    };

    // Zähle aktive planetenspezifische Basis-Infrastruktur
    const bs = this.baseSystem;
    const isMars = (bs?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const builtCount = isMars
      ? 6 + (bs?.marsDepotBuilt ? 1 : 0)
      : 7 + (bs?.purchasableBuildings || []).filter(b => b.isBuilt).length;
    const totalBuildings = isMars ? 7 : 9;

    // Maximale Tiefe (stets sauberer positiver Meterwert)
    const maxDepth = Math.max(0, Math.round(p.highestDepthReached || p.depthMeters || 0));

    // Tatsächlich unter Tage abgebaute Kacheln ermitteln (ohne Oberflächenkacheln gy <= 0)
    let actualDestroyed = 0;
    if (this.scene?.gridSystem?.destroyedTiles) {
      this.scene.gridSystem.destroyedTiles.forEach(key => {
        const parts = key.split(',');
        const gy = parseInt(parts[1], 10);
        if (gy > 0) actualDestroyed++;
      });
    }

    // Niemals Schachttiefe hineinrechnen! Wenn stats.totalTilesMined durch alten Tiefen-Bug
    // fälschlicherweise auf 500 aufgebläht war, mit den tatsächlich zerstörten Untertage-Kacheln synchronisieren:
    let tilesMined = actualDestroyed;
    if (actualDestroyed === 0 && (!this.scene?.gridSystem?.destroyedTiles || this.scene.gridSystem.destroyedTiles.size === 0)) {
      tilesMined = stats.totalTilesMined || 0;
    }
    stats.totalTilesMined = tilesMined;

    const totalOresCount = Object.values(stats.totalOresMined || {}).reduce((sum, n) => sum + (n || 0), 0);
    const totalEarned = Math.max(stats.totalCashEarned || 0, p.cash || 0);

    return `
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <!-- Haupt-Kennzahlen Grid (6 Kacheln) -->
        <div style="
          display: grid;
          grid-template-columns: repeat(2, 1fr);
          gap: 8px;
        ">
          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('arrow-down', '', 12)} Maximale Schachttiefe
            </span>
            <strong style="color: #FA9549; font-size: 18px; font-weight: 800; display: block; margin-top: 2px; font-variant-numeric: tabular-nums;">
              ${maxDepth} m
            </strong>
          </div>

          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('pickaxe', '', 12)} Kacheln abgebaut
            </span>
            <strong style="color: #f8fafc; font-size: 18px; font-weight: 800; display: block; margin-top: 2px;">
              ${tilesMined.toLocaleString('de-DE')}
            </strong>
          </div>

          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('coins', '', 12)} Aktuelles Guthaben
            </span>
            <strong style="color: #fbbf24; font-size: 18px; font-weight: 800; display: block; margin-top: 2px;">
              €${(p.cash || 0).toLocaleString('de-DE')}
            </strong>
          </div>

          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('trending-up', '', 12)} Gesamteinnahmen
            </span>
            <strong style="color: #34d399; font-size: 18px; font-weight: 800; display: block; margin-top: 2px;">
              €${totalEarned.toLocaleString('de-DE')}
            </strong>
          </div>

          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('building', '', 12)} ${isMars ? 'Ares-Basis' : 'Basis-Infrastruktur'}
            </span>
            <strong style="color: #10b981; font-size: 18px; font-weight: 800; display: block; margin-top: 2px;">
              ${builtCount} / ${totalBuildings} Gebäude
            </strong>
          </div>

          <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 10px 12px;">
            <span style="font-size: 11px; color: #cbd5e1; font-weight: 700; display: flex; align-items: center; gap: 4px;">
              ${icon('clipboard-check', '', 12)} Auftrags-Erfolge
            </span>
            <strong style="color: #60a5fa; font-size: 18px; font-weight: 800; display: block; margin-top: 2px;">
              ${(stats.missionsCompleted || 0) + (stats.researchCompleted || 0)} erledigt
            </strong>
          </div>
        </div>

        <!-- Fahrzeug-Spezifikationen & Tech-Stufen -->
        <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 14px 16px;">
          <div style="font-size: 12px; font-weight: 800; color: #FA9549; margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
            ${icon('wrench', '', 13)} Installierte Tech-Komponenten & Missionen
          </div>
          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 24px; font-size: 11.5px;">
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Treibstoff-Tank:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">Stufe ${p.tankTier || 1} (${p.maxFuel}L)</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Bohrkopf:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">Stufe ${p.drillTier || 1} (${p.drillPower} DPS)</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Frachtraum:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">Stufe ${p.cargoTier || 1} (${p.maxCargo} Erze)</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Rumpfpanzerung:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">Stufe ${p.hullTier || 1} (${p.maxHull} HP)</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Sensor-Radar:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">Stufe ${p.sensorTier || 1} (${p.sensorRadius} Kacheln)</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Bergbau-Aufträge:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">${stats.missionsCompleted || 0} erfüllt</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Geologie-Forschung:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">${stats.researchCompleted || 0} Proben eingereicht</strong>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 3px 0;">
              <span style="color: #94a3b8; font-weight: 600;">Bodenschätze gesamt:</span>
              <strong style="color: #f8fafc; font-weight: 800; text-align: right;">${totalOresCount} gefördert</strong>
            </div>
          </div>
        </div>

        <!-- Geförderte Erze Statistik (nur bisher entdeckte Steine) -->
        <div style="background: rgba(26, 29, 33, 0.75); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 10px; padding: 12px;">
          <div style="font-size: 12px; font-weight: 800; color: #fbbf24; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
            ${icon('gem', '', 13)} Geförderte Bodenschätze (${totalOresCount} insgesamt)
          </div>
          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; font-size: 11px;">
            ${Object.entries(ORE_DATA).filter(([key]) => p.isOreDiscovered(key)).map(([key, data]) => {
              const count = (stats.totalOresMined && stats.totalOresMined[key]) || 0;
              return `
                <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.06); padding: 4px 6px; border-radius: 6px;">
                  <span style="color: #cbd5e1; font-weight: 600; display: inline-flex; align-items: center; gap: 4px;">${oreIcon(key, 12)} ${data.name}:</span>
                  <strong style="color: ${count > 0 ? '#FA9549' : '#94a3b8'}; font-weight: 800;">${count}</strong>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  attachTabListeners(bodyEl) {
    // Belohnung für einzelnen Auftrag einfordern (Tab 1)
    const claimBtns = bodyEl.querySelectorAll('.btn-claim-mission');
    claimBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        this.missionSystem.claimReward(mid);
        this.render();
      };
    });

    // Einzelnen Auftrag neu auswürfeln / tauschen (Tab 1)
    const rerollBtns = bodyEl.querySelectorAll('.btn-reroll-single-mission');
    rerollBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        this.missionSystem.rerollMission(mid);
        this.render();
      };
    });

    // Fallbacks für alte Buttons
    const btnClaim = bodyEl.querySelector('#btn-claim-in-modal');
    if (btnClaim) {
      btnClaim.onclick = () => {
        soundFx.playClick();
        this.missionSystem.claimReward();
        this.render();
      };
    }

    const btnReroll = bodyEl.querySelector('#btn-reroll-mission');
    if (btnReroll) {
      btnReroll.onclick = () => {
        soundFx.playClick();
        this.missionSystem.assignNewMission();
        this.render();
      };
    }

    // Auftrag aus Pool annehmen (Fallback)
    const selectBtns = bodyEl.querySelectorAll('.btn-select-mission');
    selectBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const targetMission = (isMars ? MARS_MISSION_POOL : MISSION_POOL).find(m => m.id === mid);
        if (targetMission) {
          this.missionSystem.setActiveMission(targetMission);
          soundFx.playPurchase();
          this.scene.events.emit('notify', `Neuer Auftrag aktiviert: ${targetMission.title}`);
          this.currentTab = 'missions';
          this.render();
        }
      };
    });

    // Steinforscher Erz-Abgabe (Tab 3)
    const claimGeologistBtns = bodyEl.querySelectorAll('.btn-claim-geologist-modal');
    claimGeologistBtns.forEach(btn => {
      btn.onclick = () => {
        const p = this.player;
        const qid = btn.getAttribute('data-qid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const q = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).find(item => item.id === qid);
        if (!q) return;

        // Sicherheitsnetz: Belohnung nur gutschreiben, wenn die Proben auch wirklich
        // aus Frachtraum/Depot/Probenlager abgedeckt werden konnten.
        const depotOres = isMars ? (this.baseSystem?.marsDepotOres || {}) : ((this.baseSystem?.depot?.ores) || {});
        const cargoCounts = {};
        (p.cargo || []).forEach(ore => { cargoCounts[ore] = (cargoCounts[ore] || 0) + 1; });
        const allCovered = Object.entries(q.reqs).every(([ore, needed]) => {
          if (ore === 'tile_mars_water_sample') {
            return ((p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0)) >= needed;
          }
          return ((cargoCounts[ore] || 0) + (depotOres[ore] || 0)) >= needed;
        });
        if (!allCovered) {
          this.scene.events.emit('notify', 'Nicht genügend Proben für diesen Auftrag vorhanden.');
          soundFx.playError?.();
          this.render();
          return;
        }

        for (const [ore, needed] of Object.entries(q.reqs)) {
          if (ore === 'tile_mars_water_sample') {
            let remaining = needed;
            const vehicleSamples = p.waterSamples || 0;
            const fromVehicle = Math.min(vehicleSamples, remaining);
            p.waterSamples = vehicleSamples - fromVehicle;
            remaining -= fromVehicle;
            if (remaining > 0) this.baseSystem.marsDepotWaterSamples = Math.max(0, (this.baseSystem.marsDepotWaterSamples || 0) - remaining);
            continue;
          }
          let consumed = 0;
          if (p.consumeOre) consumed = p.consumeOre(ore, needed);
          const fromDepot = needed - consumed;
          if (fromDepot > 0 && depotOres[ore]) depotOres[ore] = Math.max(0, depotOres[ore] - fromDepot);
        }

        // Belohnung
        this.player.addComponent(q.rewardComp.key, 1);
        this.player.cash += q.rewardCash;
        this.player.addXp(q.rewardXp);
        this.player.stats.researchCompleted = (this.player.stats.researchCompleted || 0) + 1;
        if (isMars) {
          if (!this.player.completedMarsGeologistQuestIds) this.player.completedMarsGeologistQuestIds = new Set();
          this.player.completedMarsGeologistQuestIds.add(q.id);
        }
        soundFx.playPurchase();

        this.render();
        if (this.baseSystem?.updateOfficeBubble) this.baseSystem.updateOfficeBubble();
        if (this.scene && this.scene.hud) this.scene.hud.update();
        this.scene.events.emit('notify', `Auftrag erfüllt: +1 ${q.rewardComp.name}, +€${q.rewardCash}, +${q.rewardXp} XP erhalten!`);
      };
    });

    // Versicherung kaufen (Tab 5)
    const buyInsuranceBtns = bodyEl.querySelectorAll('.btn-buy-insurance');
    buyInsuranceBtns.forEach(btn => {
      btn.onclick = () => {
        const planId = btn.getAttribute('data-plan-id');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const plan = (isMars ? MARS_INSURANCE_PLANS : INSURANCE_PLANS).find(p => p.id === planId);
        if (!plan) return;

        if (this.player.cash < plan.price) {
          soundFx.playError?.();
          this.scene.events.emit('notify', 'Nicht genug Bargeld für diese Versicherung!');
          return;
        }

        this.player.cash -= plan.price;
        this.player.activeInsurance = {
          layerId: plan.id,
          layerName: plan.layerName,
          maxDepth: plan.maxDepth,
          price: plan.price,
          planet: isMars ? 'mars' : 'earth'
        };

        soundFx.playPurchase?.();
        this.scene.events.emit('notify', `Bergungs-Versicherung für ${plan.layerName} aktiviert!`);
        SaveSystem.save(this.scene);
        this.render();
        if (this.scene && this.scene.hud) this.scene.hud.update();
      };
    });
  }
}
