import { MISSION_POOL, MARS_MISSION_POOL } from '../core/MissionSystem.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon } from './IconHelper.js';
import { closeActiveModal, GEOLOGIST_QUESTS, MARS_GEOLOGIST_QUESTS, COMPONENT_DATA } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell } from './MenuShell.js';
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

    this.currentTab = 'missions'; // 'missions' (VEIN-Mail inkl. Geologe) | 'insurance'
    this.mailFolder = 'inbox'; // 'inbox' | 'archive'
  }

  open(initialTab = 'missions', context = 'auto') {
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    if (!this.baseSystem && this.scene && this.scene.baseSystem) {
      this.baseSystem = this.scene.baseSystem;
    }
    this._preferGeologistMail = (initialTab === 'geologist');
    if (initialTab === 'active' || initialTab === 'pool' || initialTab === 'levels' || initialTab === 'stats' || initialTab === 'dossier' || initialTab === 'geologist') {
      initialTab = 'missions';
    }
    this.currentTab = initialTab; // 'missions' (VEIN-Mail inkl. Geologe) | 'insurance'
    this.openContext = context; // 'base' | 'pda' | 'auto'
    this.render();
  }

  close() {
    closeActiveModal(this.scene);
  }

  renderCompactProfileStrip(isMars) {
    const p = this.player || {};
    const stats = p.stats || {};
    const level = p.level || 1;
    const xp = p.xp || 0;
    const nextXp = p.getNextLevelXp ? p.getNextLevelXp() : (level * 100);
    const xpPct = nextXp > 0 ? Math.max(0, Math.min(100, Math.round((xp / nextXp) * 100))) : 100;
    const maxDepth = Math.max(stats.maxDepth || 0, Math.max(0, Math.floor(p.gridY || 0)));
    const totalOres = Object.values(stats.totalOresMined || {}).reduce((s, n) => s + (n || 0), 0);
    const totalEarned = Math.max(stats.totalCashEarned || 0, p.cash || 0);
    const completedMissions = this.missionSystem?.completedMissionIds?.size || 0;

    return `
      <div style="
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px 14px;
        background: #14171B;
        border: 1px solid #2A2F37;
        border-radius: 2px;
        padding: 7px 10px;
        margin-bottom: 10px;
      ">
        <div style="display: flex; align-items: center; gap: 8px; min-width: 150px;">
          <span style="
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.06em;
            color: #121417;
            background: #FA9549;
            padding: 2px 6px;
            border-radius: 2px;
            font-family: 'JetBrains Mono', monospace;
          ">LVL ${level}</span>
          <div style="display: flex; flex-direction: column; gap: 3px; min-width: 92px;">
            <div style="display: flex; justify-content: space-between; font-size: 9.5px; color: #94a3b8; font-family: 'JetBrains Mono', monospace;">
              <span>XP</span>
              <span style="color: #E2E8F0; font-weight: 700;">${xp}/${nextXp}</span>
            </div>
            <div style="height: 4px; background: #0B0D10; border-radius: 1px; overflow: hidden;">
              <div style="width: ${xpPct}%; height: 100%; background: #FA9549;"></div>
            </div>
          </div>
        </div>
        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 12px; font-size: 10.5px; font-family: 'JetBrains Mono', monospace;">
          <span style="color: #94a3b8; display: inline-flex; align-items: center; gap: 4px;">
            ${icon('arrow-down', '', 11)} Max. <strong style="color: #FA9549;">${maxDepth} m</strong>
          </span>
          <span style="color: #94a3b8; display: inline-flex; align-items: center; gap: 4px;">
            ${icon('clipboard-check', '', 11)} <strong style="color: #38bdf8;">${completedMissions}</strong> Aufträge
          </span>
        </div>
      </div>
    `;
  }

  render() {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const titleIcon = this.currentTab === 'insurance' ? 'shield-check' : 'mail';
    const titleText = this.currentTab === 'insurance'
      ? 'BERGUNGSVERSICHERUNG'
      : (isMars ? 'ARES-POSTFACH' : 'VEIN-POSTFACH');

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon(titleIcon, '', 18)}
        <span>${titleText}</span>
      </div>
    `;

    // Geologen-Anfragen im Postfach als gesehen markieren
    const p = this.player;
    if (!p.seenGeologistQuests) p.seenGeologistQuests = new Set();
    const visibleGeologistQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).filter(q => {
      if (!isMars) return Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
      return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
    });
    if (this.currentTab === 'missions') {
      visibleGeologistQuests.forEach(q => p.seenGeologistQuests.add(q.id));
      if (this.baseSystem?.updateOfficeBubble) {
        this.baseSystem.updateOfficeBubble();
      }
    }

    // Flacher Content ohne doppelte Tab-Leiste
    let contentHtml = '';
    if (this.currentTab === 'insurance') {
      const atSurface = (this.player?.gy ?? 0) <= 0;
      const backBtnHtml = atSurface ? `
        <div style="display: flex; justify-content: flex-end; margin-bottom: 8px;">
          <button id="btn-insurance-back-hangar" class="btn-3d-secondary" style="padding: 5px 10px; font-size: 11px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('wrench', '', 12)} <span>Zurück zum ${isMars ? 'Exo-Hangar' : 'Hangar'}</span>
          </button>
        </div>
      ` : '';
      contentHtml = `${backBtnHtml}${this.renderInsuranceTab()}`;
    } else {
      contentHtml = this.renderMissionsTab();
    }

    const sideRailHtml = renderPdaBar(this.scene, 'inbox');

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      sideRailHtml,
      `<div id="modal-tab-content">${contentHtml}</div>`
    );

    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    const backHangarBtn = bodyEl.querySelector('#btn-insurance-back-hangar');
    if (backHangarBtn) {
      backHangarBtn.onclick = () => {
        if (isMars) {
          this.baseSystem?.openMarsHangarModal?.();
        } else {
          this.baseSystem?.openHangarModal?.();
        }
      };
    }

    this.attachTabListeners(bodyEl);
  }

  // =========================================================================
  // TAB 1: VEIN-MAIL POSTFACH (KONZERN-DEPESCHEN & AUFTRÄGE)
  // =========================================================================
  getCorporateMailMeta(m, isMars) {
    const hash = Array.from(String(m.id || '')).reduce((s, c) => s + c.charCodeAt(0), 0);
    const psLines = isMars ? [
      'P.S.: Die Rückreise-Kaution wird erst nach Erfüllung Ihrer Quartalsziele freigegeben.',
      'P.S.: Bitte melden Sie seltsame Geräusche im Marsboden ausschließlich schriftlich (Formular 44-B).',
      'P.S.: Der Vorstand grüßt aus dem klimatisierten Erd-Büro und drückt Ihnen die Daumen!'
    ] : [
      'P.S.: Überstunden werden selbstverständlich in unbezahltem Konzern-Stolz vergütet.',
      'P.S.: Die Personalabteilung erinnert daran, dass Kaffeepausen untertage als Arbeitszeitbetrug gelten.',
      'P.S.: Bei Fahrzeugverlust greift unser äußerst kulanter Haftungsausschluss (§12 Abs. 4).',
      'P.S.: Die Aktionäre freuen sich schon riesig auf Ihre Förderquote!'
    ];
    if (m.type === 'REACH_DEPTH') {
      return {
        sender: isMars ? 'Ares-Expansionsvorstand' : 'VEIN-Konzernleitung',
        dept: isMars ? 'Sektor Ares · Tiefen-Expansion' : 'Abt. Strategisches Tiefergraben',
        greeting: `Sehr geehrte(r) Mitarbeiter(in) ${this.player?.name || 'Schichtleiter'},`,
        ps: psLines[hash % psLines.length]
      };
    }
    return {
      sender: isMars ? 'Dr. K. Vance · Ares-Logistik' : 'H. Kröger · VEIN-Beschaffung',
      dept: isMars ? 'Mars-Rohstoffquote' : 'Abt. Quoten & Ressourcenoptimierung',
      greeting: `Hallo ${this.player?.name || 'Bergbau-Kraft'},`,
      ps: psLines[hash % psLines.length]
    };
  }

  renderMissionsTab() {
    const bs = this.baseSystem || this.scene?.baseSystem;
    const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: true, bars: 4, minDist: 0, range: 65 };
    const isMarsPlanet = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
    const linkName = isMarsPlanet ? 'ARES-Link' : 'VEIN-Link';
    if (!sig.connected) {
      const depth = this.player?.getDepth ? this.player.getDepth() : Math.max(0, Math.floor(this.player?.gy || 0));
      const repStock = this.player?.gadgets?.vein_repeater || 0;
      return `
        <div class="vein-tablet-offline-box">
          <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
            ${icon('wifi-off', '', 22)}
          </div>
          <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">
            KEIN ${linkName.toUpperCase()} EMPFANG (OFFLINE)
          </div>
          <p style="margin: 0; max-width: 420px; font-size: 12px; line-height: 1.5; color: #CBD5E1;">
            Aktuelle Tiefe: <strong style="color: #F8FAFC;">${depth} m</strong> (Abstand zum letzten Funkknoten: <strong style="color: #F87171;">${sig.minDist} m</strong>, max. ${sig.range || 65} m).<br>
            Baue einen <strong>${linkName} Repeater</strong> in den Schacht, um dein Tablet wieder mit der Basis zu verbinden.
          </p>
          <div class="ind-mono" style="font-size: 11px; color: ${repStock > 0 ? '#34D399' : '#94A3B8'}; background: rgba(15, 23, 42, 0.7); border: 1px solid rgba(255,255,255,0.08); padding: 6px 12px; border-radius: 2px;">
            ${repStock > 0
              ? `Vorrat: ${repStock}× ${linkName} Repeater bereit – im Schacht über den orangenen Aktions-Button montieren!`
              : 'Kein Repeater im Vorrat – an der Oberfläche im Hangar (Reiter „Ausrüstung“) für €220 kaufen.'}
          </div>
        </div>
      `;
    }

    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available = this.missionSystem.availableMissions || [];
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    if (!this.readMailIds) this.readMailIds = new Set();

    // Geologen-Probenanfragen direkt als Mails im VEIN-Mail Posteingang einbinden
    const p = this.player;
    const cargoCounts = {};
    (p.cargo || []).forEach(ore => { cargoCounts[ore] = (cargoCounts[ore] || 0) + 1; });
    const depotOres = isMars
      ? ((this.baseSystem?.marsDepotOres) || (this.scene?.baseSystem?.marsDepotOres) || {})
      : ((this.baseSystem?.depot?.ores) || (this.scene?.baseSystem?.depot?.ores) || {});
    const sampleKey = 'tile_mars_water_sample';
    const getSampleTotal = () => (p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0);

    const visibleGeoQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).filter(q => {
      if (isMars) {
        return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
      }
      return (q.minLevel || 1) <= (p.level || 1) && Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
    });

    const unifiedMails = [
      ...available.map(m => ({ kind: 'mission', id: m.id, isReady: !!m.isCompleted, data: m })),
      ...visibleGeoQuests.map(q => {
        const isReady = Object.entries(q.reqs).every(([ore, needed]) => {
          if (ore === sampleKey) return getSampleTotal() >= needed;
          return ((cargoCounts[ore] || 0) + (depotOres[ore] || 0)) >= needed;
        });
        return { kind: 'geologist', id: `geo:${q.id}`, isReady, data: q };
      })
    ];

    const archivedMails = Array.isArray(p.archivedMails) ? p.archivedMails : [];
    const folderToggleHtml = `
      <div style="display: flex; gap: 4px; padding: 2px 2px 6px 2px; border-bottom: 1px solid rgba(255,255,255,0.06);">
        <button type="button" class="btn-mail-folder" data-folder="inbox" style="
          flex: 1; height: 24px; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;
          border-radius: 2px; cursor: pointer; font-family: 'JetBrains Mono', monospace;
          background: ${this.mailFolder !== 'archive' ? 'rgba(250, 149, 73, 0.18)' : '#14171B'};
          border: 1px solid ${this.mailFolder !== 'archive' ? '#FA9549' : '#2A2F37'};
          color: ${this.mailFolder !== 'archive' ? '#FA9549' : '#94A3B8'};
        ">Eingang (${unifiedMails.length})</button>
        <button type="button" class="btn-mail-folder" data-folder="archive" style="
          flex: 1; height: 24px; font-size: 10px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase;
          border-radius: 2px; cursor: pointer; font-family: 'JetBrains Mono', monospace;
          background: ${this.mailFolder === 'archive' ? 'rgba(16, 185, 129, 0.16)' : '#14171B'};
          border: 1px solid ${this.mailFolder === 'archive' ? '#10B981' : '#2A2F37'};
          color: ${this.mailFolder === 'archive' ? '#34D399' : '#94A3B8'};
        ">Archiv (${archivedMails.length})</button>
      </div>
    `;

    // ARCHIV-ANSICHT (alle erledigten Aufträge & Geologen-Mails zum Nachlesen)
    if (this.mailFolder === 'archive') {
      if (archivedMails.length === 0) {
        return `
          <div class="vein-mail-layout">
            <div class="vein-mail-inbox">
              ${folderToggleHtml}
              <div style="padding: 18px 10px; text-align: center; color: #64748b; font-size: 11px;">Noch keine erledigten Mails im Archiv.</div>
            </div>
            <div class="vein-mail-reader" style="justify-content: center; align-items: center; text-align: center; color: #94a3b8; font-size: 12px;">
              ${icon('archive', '', 24)}
              <div style="margin-top: 6px;">Erledigte Aufträge und versendete Geologen-Proben werden automatisch hier abgelegt.</div>
            </div>
          </div>
        `;
      }

      const selArch = archivedMails.find(a => a.id === this.selectedArchiveId) || archivedMails[0];
      this.selectedArchiveId = selArch.id;

      const archRowsHtml = archivedMails.map(a => {
        const isSel = a.id === selArch.id;
        return `
          <button type="button" class="vein-mail-row ${isSel ? 'selected' : ''} completed" data-archive-id="${a.id}">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #9CA3AF; text-transform: uppercase; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${a.sender}</span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #10B981; flex-shrink: 0;">✓ ERLEDIGT</span>
            </div>
            <div style="font-size: 12px; font-weight: 700; color: #F3F4F6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${a.title}</div>
            <div class="ind-mono" style="font-size: 10px; color: #94A3B8;">
              €${(a.rewardCash || 0).toLocaleString('de-DE')} · ${a.rewardXp || 0} XP${a.rewardCompName ? ` · ${a.rewardCompName}` : ''}
            </div>
          </button>
        `;
      }).join('');

      return `
        <div class="vein-mail-layout">
          <div class="vein-mail-inbox">
            ${folderToggleHtml}
            ${archRowsHtml}
          </div>
          <div class="vein-mail-reader">
            <div>
              <div class="vein-mail-meta">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
                  <div>
                    <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">${selArch.sender}</strong> ${selArch.dept ? `<span style="opacity: 0.7;">(${selArch.dept})</span>` : ''}</div>
                    <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">${selArch.title}</h3>
                  </div>
                  <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: rgba(16, 185, 129, 0.18); color: #10B981; border: 1px solid rgba(16, 185, 129, 0.4); white-space: nowrap;">
                    ARCHIVIERT
                  </span>
                </div>
                <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
                  <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); color: #FBBF24; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                    ${icon('coins', '', 11)} €${(selArch.rewardCash || 0).toLocaleString('de-DE')}
                  </span>
                  <span class="ind-mono" style="background: rgba(168, 85, 247, 0.14); color: #C084FC; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                    ${icon('award', '', 11)} ${selArch.rewardXp || 0} XP
                  </span>
                  ${selArch.rewardCompName ? `
                    <span class="ind-mono" style="background: rgba(192, 132, 252, 0.16); color: #C084FC; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                      ${icon('cpu', '', 11)} +1× ${selArch.rewardCompName}
                    </span>
                  ` : ''}
                </div>
              </div>
              <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
                <p style="margin: 0;">${selArch.desc || ''}</p>
                ${selArch.ps ? `<div class="vein-mail-ps">${selArch.ps}</div>` : ''}
              </div>
            </div>
            <div style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 11px; color: #10B981; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('check-circle', '', 13)} <span>Auftrag erfolgreich abgeschlossen &amp; quittiert.</span>
            </div>
          </div>
        </div>
      `;
    }

    if (unifiedMails.length === 0) {
      return `
        <div class="vein-mail-layout">
          <div class="vein-mail-inbox">${folderToggleHtml}</div>
          <div class="vein-mail-reader" style="text-align: center; justify-content: center; align-items: center; color: #94a3b8; font-size: 12.5px;">
            ${icon('mail-check', '', 28)}
            <div style="font-weight: 700; color: #f8fafc; font-size: 14px; margin: 8px 0 4px 0;">Posteingang leer – alles abgearbeitet!</div>
            <p style="margin: 0; color: #cbd5e1; font-size: 12px;">Grabe tiefer oder steige im Level auf, um neue Aufträge und Geologen-Anfragen zu erhalten.</p>
          </div>
        </div>
      `;
    }

    let selectedMail = null;
    if (this._preferGeologistMail) {
      this._preferGeologistMail = false;
      selectedMail = unifiedMails.find(x => x.kind === 'geologist' && x.isReady) || unifiedMails.find(x => x.kind === 'geologist');
    }
    if (!selectedMail) {
      selectedMail = unifiedMails.find(x => x.id === this.selectedMailId) || unifiedMails.find(x => x.isReady) || unifiedMails[0];
    }
    this.selectedMailId = selectedMail.id;
    this.readMailIds.add(selectedMail.id);

    const inboxRowsHtml = unifiedMails.map(entry => {
      const isSel = entry.id === selectedMail.id;
      const isUnread = !this.readMailIds.has(entry.id);
      if (entry.kind === 'geologist') {
        const q = entry.data;
        const sender = isMars ? 'Dr. A. Solis · Ares-Geologie' : 'Dr. E. Steinmann · Geologie';
        return `
          <button type="button" class="vein-mail-row ${isSel ? 'selected' : ''} ${entry.isReady ? 'completed' : ''}" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: ${entry.isReady ? '#10B981' : '#C084FC'}; text-transform: uppercase; letter-spacing: 0.04em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${isUnread ? '<span style="color: #C084FC; margin-right: 4px;">●</span>' : ''}${sender}
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: ${entry.isReady ? '#10B981' : '#C084FC'}; flex-shrink: 0;">
                ${entry.isReady ? '✓ BEREIT' : 'PROBEN'}
              </span>
            </div>
            <div style="font-size: 12px; font-weight: 700; color: #F3F4F6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${q.title}
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #C084FC;">
              +1× ${q.rewardComp?.name || 'Bauteil'} · €${(q.rewardCash || 0).toLocaleString('de-DE')}
            </div>
          </button>
        `;
      }

      const m = entry.data;
      const isDone = !!m.isCompleted;
      const meta = this.getCorporateMailMeta(m, isMars);
      const maxProg = m.targetCount || m.targetDepth || 1;
      const curProg = Math.min(maxProg, m.progress || 0);
      const pct = Math.min(100, Math.round((curProg / maxProg) * 100));

      return `
        <button type="button" class="vein-mail-row ${isSel ? 'selected' : ''} ${isDone ? 'completed' : ''}" data-mail-id="${entry.id}">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%;">
            <span style="font-size: 10px; font-weight: 700; color: ${isDone ? '#10B981' : '#9CA3AF'}; text-transform: uppercase; letter-spacing: 0.04em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              ${isUnread ? '<span style="color: #FA9549; margin-right: 4px;">●</span>' : ''}${meta.sender}
            </span>
            <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: ${isDone ? '#10B981' : 'var(--color-primary)'}; flex-shrink: 0;">
              ${isDone ? '✓ BEREIT' : `${pct}%`}
            </span>
          </div>
          <div style="font-size: 12px; font-weight: 700; color: #F3F4F6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${m.title}
          </div>
          <div class="ind-mono" style="font-size: 10px; color: #FBBF24;">
            €${m.rewardCash.toLocaleString('de-DE')} · ${m.rewardXp} XP
          </div>
        </button>
      `;
    }).join('');

    let readerHtml = '';
    if (selectedMail.kind === 'geologist') {
      const q = selectedMail.data;
      const sender = isMars ? 'Dr. A. Solis · Ares-Geologie' : 'Dr. E. Steinmann · Geologie-Institut';
      const dept = isMars ? 'Abt. Astrogeologie & Marsproben' : 'Abt. Mineralogie & Spezial-Bauteile';
      const reqChipsHtml = Object.entries(q.reqs).map(([ore, needed]) => {
        const have = ore === sampleKey ? getSampleTotal() : ((cargoCounts[ore] || 0) + (depotOres[ore] || 0));
        const ok = have >= needed;
        const label = ore === sampleKey ? 'Wasserprobe' : (ORE_DATA[ore]?.name || ore);
        return `
          <span class="ind-mono" style="
            background: ${ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.12)'};
            border: 1px solid ${ok ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)'};
            color: ${ok ? '#34D399' : '#F87171'};
            font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 2px;
            display: inline-flex; align-items: center; gap: 5px;
          ">
            ${ore === sampleKey ? icon('droplets', '', 12) : oreIcon(ore, 13)}
            <span>${label}</span>
            <strong>${Math.min(have, needed)}/${needed}</strong>
          </span>
        `;
      }).join('');

      readerHtml = `
        <div>
          <div class="vein-mail-meta">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
              <div>
                <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">${sender}</strong> <span style="opacity: 0.7;">(${dept})</span></div>
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">${q.title}</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: ${selectedMail.isReady ? 'rgba(16, 185, 129, 0.18)' : 'rgba(192, 132, 252, 0.15)'}; color: ${selectedMail.isReady ? '#10B981' : '#C084FC'}; border: 1px solid ${selectedMail.isReady ? 'rgba(16, 185, 129, 0.4)' : 'rgba(192, 132, 252, 0.35)'}; white-space: nowrap;">
                ${selectedMail.isReady ? 'BEREIT' : 'PROBENANFRAGE'}
              </span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              <span class="ind-mono" style="background: rgba(192, 132, 252, 0.16); color: #C084FC; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('cpu', '', 11)} +1× ${q.rewardComp?.name || 'Bauteil'}
              </span>
              <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); color: #FBBF24; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('coins', '', 11)} €${(q.rewardCash || 0).toLocaleString('de-DE')}
              </span>
              <span class="ind-mono" style="background: rgba(56, 189, 248, 0.14); color: #38BDF8; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('award', '', 11)} ${q.rewardXp || 0} XP
              </span>
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${p?.name || 'Schichtleiter'},</div>
            <p style="margin: 0;">${q.desc || 'Ich benötige frische Gesteinsproben aus deinen Bohrungen. Sende sie mir über den Button unten zu – im Gegenzug liefere ich dir ein seltenes Upgrade-Bauteil!'}</p>
            <div class="vein-mail-ps">P.S.: Bitte gut verpacken – die letzte Erzprobe hat meinen Kittel ruiniert.</div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
          <div>
            <div style="font-size: 10.5px; font-weight: 700; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px;">Benötigte Proben</div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px;">${reqChipsHtml}</div>
          </div>
          <div style="display: flex; justify-content: flex-end; align-items: center;">
            <button class="btn-claim-geologist-modal ${selectedMail.isReady ? 'btn-3d-success' : 'btn-3d-secondary'}" data-qid="${q.id}" style="height: 32px; padding: 0 16px; font-size: 11.5px;" ${selectedMail.isReady ? '' : 'disabled'}>
              ${icon('send', '', 13)}
              <span>${selectedMail.isReady ? 'Proben absenden & Bauteil erhalten' : 'Noch nicht genügend Proben'}</span>
            </button>
          </div>
        </div>
      `;
    } else {
      const selected = selectedMail.data;
      const selMeta = this.getCorporateMailMeta(selected, isMars);
      const isDone = !!selected.isCompleted;
      const maxProg = selected.targetCount || selected.targetDepth || 1;
      const curProg = Math.min(maxProg, selected.progress || 0);
      const pct = Math.min(100, Math.round((curProg / maxProg) * 100));
      const canReroll = this.missionSystem.canRerollMission ? this.missionSystem.canRerollMission(selected) : !selected.isRerolled;

      readerHtml = `
        <div>
          <div class="vein-mail-meta">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
              <div>
                <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">${selMeta.sender}</strong> <span style="opacity: 0.7;">(${selMeta.dept})</span></div>
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">${selected.title}</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: ${isDone ? 'rgba(16, 185, 129, 0.18)' : 'rgba(250, 149, 73, 0.15)'}; color: ${isDone ? '#10B981' : '#FA9549'}; border: 1px solid ${isDone ? 'rgba(16, 185, 129, 0.4)' : 'rgba(250, 149, 73, 0.35)'}; white-space: nowrap;">
                ${isDone ? 'ERFÜLLT' : 'OFFEN'}
              </span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); color: #FBBF24; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('coins', '', 11)} €${selected.rewardCash.toLocaleString('de-DE')}
              </span>
              <span class="ind-mono" style="background: rgba(168, 85, 247, 0.14); color: #C084FC; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('award', '', 11)} ${selected.rewardXp} XP
              </span>
              ${selected.rewardComp ? `
                <span class="ind-mono" style="background: rgba(250, 149, 73, 0.14); color: #FA9549; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                  ${icon('package', '', 11)} +${selected.rewardComp.count || 1}× ${selected.rewardComp.name}
                </span>
              ` : ''}
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">${selMeta.greeting}</div>
            <p style="margin: 0;">${selected.desc}</p>
            <div class="vein-mail-ps">${selMeta.ps}</div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
          <div>
            <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; margin-bottom: 5px;">
              <span style="color: #CBD5E1; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('target', '', 12)}
                ${selected.type === 'COLLECT_ORE' ? `Gefördert: <strong style="color: #FFFFFF;">${curProg}/${maxProg}</strong> ${oreIcon(selected.targetOre, 13)} ${ORE_DATA[selected.targetOre]?.name || 'Erz'}` : `Ziel-Tiefe: <strong style="color: #FFFFFF;">${curProg}/${maxProg} m</strong>`}
              </span>
              <span class="ind-mono" style="color: ${isDone ? '#10B981' : '#FA9549'}; font-weight: 800;">${pct}%</span>
            </div>
            <div style="width: 100%; height: 6px; background: #0B0D10; border-radius: 1px; overflow: hidden;">
              <div style="width: ${pct}%; height: 100%; background: ${isDone ? '#10B981' : '#FA9549'}; transition: width 0.25s ease;"></div>
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            ${isDone ? '<span></span>' : (canReroll ? `
              <button class="btn-reroll-single-mission btn-3d-secondary" data-mid="${selected.id}" style="height: 30px; font-size: 11px; padding: 0 11px;">
                ${icon('refresh-cw', '', 12)} Ablehnen &amp; neu anfordern (1×)
              </button>
            ` : `
              <span style="font-size: 10.5px; color: #6B7280;">Bereits einmal ersetzt</span>
            `)}

            ${isDone ? `
              <button class="btn-claim-mission btn-3d-success" data-mid="${selected.id}" style="height: 32px; padding: 0 16px; font-size: 11.5px;">
                ${icon('check-circle', '', 14)}
                <span>Prämie quittieren</span>
              </button>
            ` : `
              <span class="ind-mono" style="font-size: 10.5px; color: #9CA3AF;">In Bearbeitung …</span>
            `}
          </div>
        </div>
      `;
    }

    return `
      <div class="vein-mail-layout">
        <!-- Linke Spalte: Posteingang / Archiv -->
        <div class="vein-mail-inbox">
          ${folderToggleHtml}
          ${inboxRowsHtml}
        </div>

        <!-- Rechte Spalte: Nachrichten-Ansicht -->
        <div class="vein-mail-reader">
          ${readerHtml}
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
    const vehicleName = (p.getVehicleName ? p.getVehicleName() : (p.customization?.callsign || 'VEIN-01')).replace(/</g, '&lt;');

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
                ${active ? `Aktiver Schutz für ${vehicleName}: ${active.layerName}` : (isFirstFree ? `1x Kostenlose Erstbergung für ${vehicleName}` : `Kein Bergungsschutz für ${vehicleName}!`)}
              </div>
              <div style="font-size: 11.5px; color: #94a3b8; line-height: 1.4;">
                ${active 
                  ? `<strong>${vehicleName}</strong> ist bis <strong>${active.maxDepth} m</strong> Tiefe gegen Treibstoffmangel versichert. (Wird bei Rettung eingelöst)` 
                  : (isFirstFree 
                    ? `Die erste Bergung von <strong>${vehicleName}</strong> ist kostenlos. Danach ist eine Versicherung optional – ohne Police fällt im Notfall eine Bergungsgebühr an und die aktuelle Fracht geht verloren.` 
                    : `Achtung: Eine unversicherte Notbergung von <strong>${vehicleName}</strong> kostet die gesamte <strong style="color: #f87171;">aktuelle Fracht + hohe Bergungsgebühr</strong>!`)}
              </div>
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0;">
            <div style="font-size: 10.5px; color: #64748b; font-weight: 700; text-transform: uppercase;">Guthaben</div>
            <div style="font-size: 15px; font-weight: 800; color: #34d399;">€${p.cash.toLocaleString('de-DE')}</div>
          </div>
        </div>

        <!-- Übersicht der bisher entdeckten Gesteinsschicht-Versicherungen -->
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${insurancePlans.filter((plan, idx) => {
            if (idx === 0 || active?.layerId === plan.id) return true;
            const prevPlan = insurancePlans[idx - 1];
            const highestDepth = Math.max(p.highestDepthReached || 0, p.stats?.maxDepth || 0, Math.floor(p.gy || 0));
            return highestDepth >= Math.floor((prevPlan?.maxDepth || 0) * 0.75);
          }).map(plan => {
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
                    <button class="btn-action" disabled style="opacity: 0.7; cursor: default; width: 170px; height: 36px; box-sizing: border-box; padding: 0 10px; font-size: 11px; font-weight: 700; border-radius: 1px; background: rgba(16, 185, 129, 0.15); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;">
                      Bereits aktiv
                    </button>
                  ` : isCoveredByHigher ? `
                    <button class="btn-action" disabled style="opacity: 0.55; cursor: default; width: 170px; height: 36px; box-sizing: border-box; padding: 0 10px; font-size: 11px; font-weight: 700; border-radius: 1px; background: rgba(26, 29, 33, 0.5); color: #94a3b8; border: 1px solid rgba(255, 255, 255, 0.08); display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;">
                      Höher gedeckt
                    </button>
                  ` : `
                    <button class="btn-buy-insurance btn-3d" data-plan-id="${plan.id}" ${!canAfford ? 'disabled' : ''} style="
                      width: 170px;
                      height: 36px;
                      box-sizing: border-box;
                      padding: 0 10px;
                      font-size: 11px;
                      font-weight: 800;
                      border-radius: 1px;
                      border: none;
                      display: inline-flex;
                      align-items: center;
                      justify-content: center;
                      white-space: nowrap;
                      background: ${canAfford ? '#10B981' : 'rgba(51, 65, 85, 0.6)'};
                      color: ${canAfford ? '#ffffff' : '#64748b'};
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
    // Ordner-Wechsel (Eingang / Archiv)
    bodyEl.querySelectorAll('.btn-mail-folder').forEach(btn => {
      btn.onclick = () => {
        const folder = btn.getAttribute('data-folder');
        if (!folder || folder === this.mailFolder) return;
        soundFx.playClick?.();
        this.mailFolder = folder;
        this.render();
      };
    });

    // Archiv-Mail auswählen
    bodyEl.querySelectorAll('.vein-mail-row[data-archive-id]').forEach(row => {
      row.onclick = () => {
        const aid = row.getAttribute('data-archive-id');
        if (aid && aid !== this.selectedArchiveId) {
          soundFx.playClick?.();
          this.selectedArchiveId = aid;
          this.render();
        }
      };
    });

    // Belohnung für einzelnen Auftrag einfordern -> ins Mail-Archiv verschieben
    const claimBtns = bodyEl.querySelectorAll('.btn-claim-mission');
    claimBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const missionObj = (this.missionSystem?.availableMissions || []).find(m => m.id === mid);
        if (missionObj) {
          const meta = this.getCorporateMailMeta(missionObj, isMars);
          if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
          this.player.archivedMails.unshift({
            id: `arch_m_${missionObj.id}_${Date.now()}`,
            kind: 'mission',
            sender: meta.sender,
            dept: meta.dept,
            title: missionObj.title,
            desc: missionObj.desc,
            ps: meta.ps,
            rewardCash: missionObj.rewardCash || 0,
            rewardXp: missionObj.rewardXp || 0,
            rewardCompName: missionObj.rewardComp?.name || null
          });
          if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;
        }
        this.missionSystem.claimReward(mid);
        this.render();
      };
    });

    // VEIN-Mail Posteingang Auswahl
    bodyEl.querySelectorAll('.vein-mail-row[data-mail-id]').forEach(row => {
      row.onclick = () => {
        const mailId = row.getAttribute('data-mail-id');
        if (mailId && mailId !== this.selectedMailId) {
          this.selectedMailId = mailId;
          soundFx.playClick();
          this.render();
        }
      };
    });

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

        // Geologen-Mail ebenfalls ins Archiv verschieben
        if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
        this.player.archivedMails.unshift({
          id: `arch_g_${q.id}_${Date.now()}`,
          kind: 'geologist',
          sender: isMars ? 'Dr. A. Solis · Ares-Geologie' : 'Dr. E. Steinmann · Geologie-Institut',
          dept: isMars ? 'Abt. Astrogeologie & Marsproben' : 'Abt. Mineralogie & Spezial-Bauteile',
          title: q.title,
          desc: q.desc || 'Gesteinsproben erfolgreich übermittelt und analysiert.',
          ps: 'P.S.: Vielen Dank für die schnelle Lieferung!',
          rewardCash: q.rewardCash || 0,
          rewardXp: q.rewardXp || 0,
          rewardCompName: q.rewardComp?.name || null
        });
        if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;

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

    // Versicherung kaufen
    this.attachInsuranceListeners(bodyEl, () => this.render());
  }

  attachInsuranceListeners(container, onPurchased) {
    if (!container) return;
    const buyInsuranceBtns = container.querySelectorAll('.btn-buy-insurance');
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
        if (this.scene && this.scene.hud) this.scene.hud.update();
        if (typeof onPurchased === 'function') onPurchased();
      };
    });
  }
}
