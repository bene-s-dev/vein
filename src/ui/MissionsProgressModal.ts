import { MISSION_POOL, MARS_MISSION_POOL } from '../core/MissionSystem.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons, oreIcon, itemDisplayIcon } from './IconHelper.js';
import { showOnceFeatureHint } from './FeatureHints.js';
import { closeActiveModal, GEOLOGIST_QUESTS, resolveGeologistQuest, MARS_GEOLOGIST_QUESTS } from '../core/BaseSystem.js';
import { countCargoItems } from '../utils/inventory.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard, renderTabletOfflineBox } from './MenuShell.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { LEVEL_BONUS_REWARDS } from '../core/Player.js';
import mailTexts from '../data/mailTexts.json';
import { escapeHtml } from '../utils/escape.js';

const mailTextsData: any = mailTexts;

export interface InsurancePlan {
  id: string;
  layerId?: string;
  layerName: string;
  depthRange: string;
  maxDepth: number;
  price: number;
  deductible: number;
  color: string;
  desc: string;
}

interface UnifiedMailEntry {
  kind: 'mission' | 'geologist' | 'water_research' | 'alien_signal' | 'fun' | 'research';
  id: string;
  isReady: boolean;
  data: any;
  receivedAt?: number;
  isPinned?: boolean;
}

const DR_MOMENT_PS_LINES = [
  'P.S.: Mit dem richtigen Drehmoment löst sich jedes Problem – oder zumindest jede Schraube.',
  'P.S.: Die Prototypen haben den Belastungstest bestanden. Unsere Labor-Kaffeemaschine leider nicht.',
  'P.S.: Bitte im Depot sorgfältig einbauen – die Toleranzen liegen im Hundertstelmillimeter-Bereich.',
  'P.S.: Falls es beim ersten Start kurz brummt: Das ist pure Ingenieurskunst, kein Defekt.',
  'P.S.: Die Prüfstands-Messwerte sahen so gut aus, dass wir zweimal nachgemessen haben.'
];

const oreDataMap = ORE_DATA as Record<string, any>;

const EARTH_FUN_MAIL_TRIGGERS = [
  { id: 'fun_earth_canteen', minDepth: 20, minLevel: 1 },
  { id: 'fun_earth_it_tablet', minDepth: 75, minLevel: 1 },
  { id: 'fun_earth_gas_safety', minDepth: 135, minLevel: 2 },
  { id: 'fun_earth_expenses', minDepth: 240, minLevel: 3 },
  { id: 'fun_earth_employee_month', minDepth: 420, minLevel: 5 },
  { id: 'fun_earth_wrench', minDepth: 650, minLevel: 6 },
  { id: 'fun_earth_legal', minDepth: 950, minLevel: 8 },
  { id: 'fun_earth_mars_promo', minDepth: 0, minLevel: 10 }
];

const MARS_FUN_MAIL_TRIGGERS = [
  { id: 'fun_mars_welcome', minDepth: 0, minLevel: 10 },
  { id: 'fun_mars_food', minDepth: 30, minLevel: 10 },
  { id: 'fun_mars_lag', minDepth: 100, minLevel: 10 },
  { id: 'fun_mars_aliens', minDepth: 220, minLevel: 11 },
  { id: 'fun_mars_router', minDepth: 400, minLevel: 12 },
  { id: 'fun_mars_board', minDepth: 700, minLevel: 13 }
];

export const INSURANCE_PLANS: InsurancePlan[] = [
  {
    id: 'humus',
    layerName: 'Humus',
    depthRange: '0 – 50 m',
    maxDepth: 50,
    price: 1800,
    deductible: 350,
    color: '#d97706',
    desc: 'Dauerhafter Kasko-Schutz (0–50 m). Rettet 100 % Fracht; pro Einsatz fällt nur €350 Selbstbeteiligung an.'
  },
  {
    id: 'schist',
    layerName: 'Schiefer',
    depthRange: '0 – 180 m',
    maxDepth: 180,
    price: 8500,
    deductible: 1600,
    color: '#64748b',
    desc: 'Dauerhafter Schutz bis 180 m Tiefe. Rettet 100 % Fracht; pro Einsatz €1.600 Selbstbeteiligung.'
  },
  {
    id: 'granite',
    layerName: 'Granit',
    depthRange: '0 – 480 m',
    maxDepth: 480,
    price: 28000,
    deductible: 5500,
    color: '#FA9549',
    desc: 'Dauerhafter Tiefen-Schutz bis 480 m. Rettet 100 % Fracht; pro Einsatz €5.500 Selbstbeteiligung.'
  },
  {
    id: 'obsidian',
    layerName: 'Obsidian',
    depthRange: '0 – 950 m',
    maxDepth: 950,
    price: 85000,
    deductible: 16000,
    color: '#a855f7',
    desc: 'Dauerhafter Vulkan-Schutz bis 950 m. Rettet 100 % Fracht; pro Einsatz €16.000 Selbstbeteiligung.'
  },
  {
    id: 'core',
    layerName: 'Urgestein',
    depthRange: 'Alle Schichten (> 950 m)',
    maxDepth: 99999,
    price: 240000,
    deductible: 45000,
    color: '#ef4444',
    desc: 'Dauerhafte Vollkasko-Matrix bis in den Kern. Rettet 100 % Fracht; pro Einsatz €45.000 Selbstbeteiligung.'
  }
];

export const MARS_INSURANCE_PLANS: InsurancePlan[] = [
  { id: 'mars_regolith', layerId: 'mars_regolith', layerName: 'Mars-Regolith', depthRange: '0 – 60 m', maxDepth: 60, price: 120000, deductible: 25000, color: '#d97706', desc: 'Dauerhafter Ares-Schutz bis 60 m. 100 % Fracht gerettet; €25.000 Selbstbeteiligung pro Einsatz.' },
  { id: 'mars_basalt', layerId: 'mars_basalt', layerName: 'Andesit-Schild', depthRange: '0 – 200 m', maxDepth: 200, price: 350000, deductible: 70000, color: '#64748b', desc: 'Dauerhafter Ares-Schutz bis 200 m. 100 % Fracht gerettet; €70.000 Selbstbeteiligung pro Einsatz.' },
  { id: 'mars_deep_crust', layerId: 'mars_deep_crust', layerName: 'Olivin-Mantel', depthRange: '0 – 550 m', maxDepth: 550, price: 900000, deductible: 180000, color: '#38bdf8', desc: 'Dauerhafter Ares-Schutz bis 550 m. 100 % Fracht gerettet; €180.000 Selbstbeteiligung pro Einsatz.' },
  { id: 'mars_core', layerId: 'mars_core', layerName: 'Marskern', depthRange: 'Alle Schichten (900 m+)', maxDepth: 99999, price: 2200000, deductible: 420000, color: '#ef4444', desc: 'Dauerhafte Ares-Vollkasko bis zum Kern. 100 % Fracht gerettet; €420.000 Selbstbeteiligung pro Einsatz.' }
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
  scene: any;
  player: any;
  missionSystem: any;
  baseSystem: any;
  currentTab: string;
  mailFolder: string;
  openContext?: string;
  _preferGeologistMail?: boolean;
  readMailIds: Set<string> = new Set();
  selectedMailId?: string;
  selectedArchiveId?: string;

  constructor(scene: any, player: any, missionSystem: any, baseSystem: any) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;
    this.baseSystem = baseSystem;

    this.currentTab = 'missions'; // 'missions' (VEIN-Mail inkl. Geologe) | 'insurance'
    this.mailFolder = 'inbox'; // 'inbox' | 'archive'
  }

  open(initialTab = 'missions', context = 'auto'): void {
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    if (!this.baseSystem && this.scene && this.scene.baseSystem) {
      this.baseSystem = this.scene.baseSystem;
    }
    this._preferGeologistMail = (initialTab === 'geologist');
    if (initialTab === 'active' || initialTab === 'pool' || initialTab === 'stats' || initialTab === 'dossier' || initialTab === 'geologist') {
      initialTab = 'missions';
    }
    this.currentTab = initialTab; // 'missions' (VEIN-Mail inkl. Geologe) | 'insurance' | 'levels'
    this.openContext = context; // 'base' | 'pda' | 'auto'
    document.body.removeAttribute('data-modal-theme');
    const modalWin = document.querySelector<HTMLElement>('#building-modal .modal-window');
    modalWin?.removeAttribute('data-modal-theme');
    this.render();
    const bodyEl = document.getElementById('modal-body');
    if (bodyEl) {
      bodyEl.scrollTop = 0;
      bodyEl.querySelectorAll<HTMLElement>('.modal-side-main, .register-tab-panel').forEach(el => {
        el.scrollTop = 0;
      });
    }
  }

  close() {
    closeActiveModal(this.scene);
  }

  renderCompactProfileStrip(_isMars: boolean): string {
    const p = this.player || {};
    const stats = p.stats || {};
    const level = p.level || 1;
    const xp = p.xp || 0;
    const nextXp = p.getNextLevelXp ? p.getNextLevelXp() : (level * 100);
    const xpPct = nextXp > 0 ? Math.max(0, Math.min(100, Math.round((xp / nextXp) * 100))) : 100;
    const maxDepth = Math.max(stats.maxDepth || 0, Math.max(0, Math.floor(p.gridY || 0)));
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
    const titleIcon = this.currentTab === 'insurance'
      ? 'shield-check'
      : (this.currentTab === 'levels' ? 'award' : 'mail');
    const titleText = this.currentTab === 'insurance'
      ? 'BERGUNGSVERSICHERUNG'
      : (this.currentTab === 'levels' ? 'FAHRER-LEVEL & XP' : (isMars ? 'ARES-POSTFACH' : 'VEIN-POSTFACH'));

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon(titleIcon, '', 18)}
        <span>${titleText}</span>
      </div>
    `;

    // Geologen-Anfragen im Postfach als gesehen markieren
    const p = this.player;
    if (!p.seenGeologistQuests) p.seenGeologistQuests = new Set();
    const visibleGeologistQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).filter((q: any) => {
      if (!isMars) return Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
      return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
    });
    if (this.currentTab === 'missions') {
      visibleGeologistQuests.forEach((q: any) => p.seenGeologistQuests.add(q.id));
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
    } else if (this.currentTab === 'levels') {
      contentHtml = this.renderLevelsTab();
    } else {
      contentHtml = this.renderMissionsTab();
    }

    const sideRailHtml = renderPdaBar(this.scene, this.currentTab === 'levels' ? '' : 'inbox');

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      sideRailHtml,
      `<div id="modal-tab-content">${contentHtml}</div>`
    );

    armModalGhostClickGuard(modalEl);
    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);

    const backHangarBtn = bodyEl.querySelector<HTMLElement>('#btn-insurance-back-hangar');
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
  getCorporateMailMeta(m: any, isMars: boolean) {
    const hash = Array.from(String(m.id || '')).reduce((s, c) => s + c.charCodeAt(0), 0);
    const planetDefs = isMars ? (mailTextsData?.defaults?.mars || {}) : (mailTextsData?.defaults?.earth || {});
    const psLines = Array.isArray(planetDefs.psLines) && planetDefs.psLines.length > 0
      ? planetDefs.psLines
      : (isMars ? [
          'P.S.: Die Rückreise-Kaution wird erst nach Erfüllung Ihrer Quartalsziele freigegeben.',
          'P.S.: Bitte melden Sie seltsame Geräusche im Marsboden ausschließlich schriftlich (Formular 44-B).',
          'P.S.: Der Vorstand grüßt aus dem klimatisierten Erd-Büro und drückt Ihnen die Daumen!'
        ] : [
          'P.S.: Überstunden werden selbstverständlich in unbezahltem Konzern-Stolz vergütet.',
          'P.S.: Die Personalabteilung erinnert daran, dass Kaffeepausen untertage als Arbeitszeitbetrug gelten.',
          'P.S.: Bei Fahrzeugverlust greift unser äußerst kulanter Haftungsausschluss (§12 Abs. 4).',
          'P.S.: Die Aktionäre freuen sich schon riesig auf Ihre Förderquote!'
        ]);
    const customMail = isMars ? mailTextsData?.marsMissions?.[m.id] : mailTextsData?.earthMissions?.[m.id];
    const depthPool = Array.isArray(planetDefs.depthSenders) && planetDefs.depthSenders.length > 0 ? planetDefs.depthSenders : null;
    const orePool = Array.isArray(planetDefs.oreSenders) && planetDefs.oreSenders.length > 0 ? planetDefs.oreSenders : null;
    if (m.type === 'REACH_DEPTH') {
      return {
        sender: customMail?.sender || (depthPool ? depthPool[hash % depthPool.length] : null) || planetDefs.depthSender || (isMars ? 'S. Tollenbau · Ares-Schachtbau' : 'S. Tollenbau · VEIN-Schachtbau'),
        dept: customMail?.dept || planetDefs.depthDept || (isMars ? 'Sektor Ares · Tiefen-Expansion' : 'Abt. Strategisches Tiefergraben'),
        greeting: `Sehr geehrte(r) Mitarbeiter(in) ${escapeHtml(this.player?.name || 'Schichtleiter')},`,
        ps: customMail?.ps || psLines[hash % psLines.length]
      };
    }
    if (m.type === 'REFINE_ORE' || m.type === 'CRAFT_COMPONENT') {
      return {
        sender: customMail?.sender || (isMars ? 'S. Tahl · Ares-Fertigung' : 'S. Tahl · VEIN-Werkstofftechnik'),
        dept: customMail?.dept || (isMars ? 'Mars-Veredelung & Synthese' : 'Abt. Veredelung & Fertigung'),
        greeting: `Hallo ${escapeHtml(this.player?.name || 'Schichtleiter')},`,
        ps: customMail?.ps || psLines[hash % psLines.length]
      };
    }
    return {
      sender: customMail?.sender || (orePool ? orePool[hash % orePool.length] : null) || planetDefs.oreSender || (isMars ? 'K. Alkstein · Ares-Logistik' : 'S. Pitzhacke · VEIN-Beschaffung'),
      dept: customMail?.dept || planetDefs.oreDept || (isMars ? 'Mars-Rohstoffquote' : 'Abt. Quoten & Ressourcenoptimierung'),
      greeting: `Hallo ${escapeHtml(this.player?.name || 'Bergbau-Kraft')},`,
      ps: customMail?.ps || psLines[hash % psLines.length]
    };
  }

  getGeologistMailText(q: any, isMars: boolean) {
    const ov = isMars ? mailTextsData?.marsGeologist?.[q.id] : mailTextsData?.earthGeologist?.[q.id];
    const planetDefs = isMars ? (mailTextsData?.defaults?.mars || {}) : (mailTextsData?.defaults?.earth || {});
    return {
      title: ov?.title || q.title,
      desc: ov?.desc || q.desc,
      sender: ov?.sender || planetDefs.geologistSender || (isMars ? 'Prof. Dr. A. Tomkern · Astrogeologie' : 'Prof. Dr. A. Tomkern · Forschung'),
      dept: ov?.dept || planetDefs.geologistDept || (isMars ? 'Abt. Astrogeologie & Marsproben' : 'Abt. Mineralogie & Spezial-Bauteile'),
      ps: ov?.ps || 'P.S.: Bitte gut verpacken – die letzte Erzprobe hat meinen Kittel ruiniert.'
    };
  }

  getVisibleFunMails(isMars: boolean) {
    const p = this.player;
    if (!p) return [];
    const dismissed = Array.isArray(p.dismissedFunMails) ? p.dismissedFunMails : [];
    const maxDepth = p.highestDepthReached || 0;
    const lv = p.level || 1;
    const triggers = isMars ? MARS_FUN_MAIL_TRIGGERS : EARTH_FUN_MAIL_TRIGGERS;
    const textMap = isMars ? (mailTextsData?.marsFunMails || {}) : (mailTextsData?.earthFunMails || {});
    return triggers
      .filter(tr => !dismissed.includes(tr.id) && maxDepth >= tr.minDepth && lv >= tr.minLevel)
      .map(tr => {
        const txt = textMap[tr.id] || {};
        return {
          id: tr.id,
          sender: txt.sender || (isMars ? 'ARES-Mitteilung' : 'VEIN-Mitteilung'),
          dept: txt.dept || 'Interne Rundmail',
          title: txt.title || 'Interne Mitteilung',
          desc: txt.desc || '',
          ps: txt.ps || ''
        };
      });
  }

  private syncReadMailSet(): Set<string> {
    if (!this.readMailIds) this.readMailIds = new Set();
    if (Array.isArray(this.player?.readMailIds)) {
      for (const id of this.player.readMailIds) {
        if (typeof id === 'string' && id) this.readMailIds.add(id);
      }
    }
    return this.readMailIds;
  }

  private markMailRead(id: string): void {
    const set = this.syncReadMailSet();
    const isNewRead = !set.has(id);
    set.add(id);
    if (this.player) {
      if (!Array.isArray(this.player.readMailIds)) {
        this.player.readMailIds = Array.from(set);
      } else if (!this.player.readMailIds.includes(id)) {
        this.player.readMailIds.push(id);
        if (this.player.readMailIds.length > 250) {
          this.player.readMailIds.splice(0, this.player.readMailIds.length - 250);
        }
      }
      if (isNewRead && this.scene) {
        SaveSystem.save(this.scene);
      }
    }
  }

  getUnreadMailCount() {
    if (!this.player || !this.missionSystem) return 0;
    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available: any[] = this.missionSystem.availableMissions || [];
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    this.syncReadMailSet();

    const p = this.player;
    const visibleGeoQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS)
      .filter((q: any) => {
        if (isMars) {
          return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
        }
        return (q.minLevel || 1) <= (p.level || 1) && Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
      })
      .map((q: any) => resolveGeologistQuest(q, p, isMars));

    const visibleFunMails = this.getVisibleFunMails(isMars);
    const visibleResearchMails = Array.isArray(p.researchMails)
      ? p.researchMails.filter((rm: any) => (rm.planet || 'earth') === (isMars ? 'mars' : 'earth'))
      : [];
    const bsRef = this.baseSystem || this.scene?.baseSystem;
    const earthWaterTotal = (p.waterSamples || 0) + (bsRef?.earthDepotWaterSamples || 0);
    const showWaterResearchMail = !isMars && (!!p.hasFlownToMars || earthWaterTotal > 0);
    const showAlienSignalMail = isMars && (
      !!p.alienBlueprintFound ||
      (bsRef?.marsLabBuilt !== false && (p.highestMarsDepthReached || 0) >= 350)
    );

    const ids: string[] = [
      ...available.map((m: any) => m.id),
      ...visibleGeoQuests.map((q: any) => `geo:${q.id}`),
      ...(showWaterResearchMail ? ['geo:water_samples'] : []),
      ...(showAlienSignalMail ? ['mars:alien_signal'] : []),
      ...visibleResearchMails.map((rm: any) => `res:${rm.id}`),
      ...visibleFunMails.map((fm: any) => `fun:${fm.id}`)
    ];
    if (!p.mailReceivedAt || typeof p.mailReceivedAt !== 'object') {
      p.mailReceivedAt = {};
    }
    const nowTs = Date.now();
    let unread = 0;
    ids.forEach((id, idx) => {
      if (!p.mailReceivedAt[id]) {
        p.mailReceivedAt[id] = nowTs + idx;
      }
      if (!this.readMailIds.has(id)) unread++;
    });
    return unread;
  }

  renderMissionsTab() {
    const bs = this.baseSystem || this.scene?.baseSystem;
    const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: true, bars: 4, minDist: 0, range: 65 };
    if (!sig.connected) {
      return renderTabletOfflineBox(this.scene);
    }

    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available: any[] = this.missionSystem.availableMissions || [];
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    this.syncReadMailSet();

    // Geologen-Probenanfragen direkt als Mails im VEIN-Mail Posteingang einbinden
    const p = this.player;
    const cargoCounts = countCargoItems(p.cargo);
    const depotOres: Record<string, number> = isMars
      ? ((this.baseSystem?.marsDepotOres) || (this.scene?.baseSystem?.marsDepotOres) || {})
      : ((this.baseSystem?.depot?.ores) || (this.scene?.baseSystem?.depot?.ores) || {});
    const sampleKey = 'tile_mars_water_sample';
    const getSampleTotal = () => (p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0);

    const visibleGeoQuests = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS)
      .filter((q: any) => {
        if (isMars) {
          return (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id);
        }
        return (q.minLevel || 1) <= (p.level || 1) && Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore));
      })
      .map((q: any) => resolveGeologistQuest(q, p, isMars));

    const visibleFunMails = this.getVisibleFunMails(isMars);
    const visibleResearchMails = Array.isArray(p.researchMails)
      ? p.researchMails.filter((rm: any) => (rm.planet || 'earth') === (isMars ? 'mars' : 'earth'))
      : [];
    const earthWaterTotal = (p.waterSamples || 0) + (bs?.earthDepotWaterSamples || 0);
    const showWaterResearchMail = !isMars && (!!p.hasFlownToMars || earthWaterTotal > 0);

    if (!p.mailReceivedAt || typeof p.mailReceivedAt !== 'object') {
      p.mailReceivedAt = {};
    }
    const nowMailTs = Date.now();
    const unifiedMails: UnifiedMailEntry[] = [
      ...visibleResearchMails.map((rm: any): UnifiedMailEntry => ({
        kind: 'research',
        id: `res:${rm.id}`,
        isReady: true,
        data: rm
      })),
      ...available.map((m: any): UnifiedMailEntry => ({ kind: 'mission', id: m.id, isReady: !!m.isCompleted, data: m })),
      ...visibleGeoQuests.map((q: any): UnifiedMailEntry => {
        const isReady = Object.entries(q.reqs as Record<string, number>).every(([ore, needed]) => {
          if (ore === sampleKey) return getSampleTotal() >= needed;
          return ((cargoCounts[ore] || 0) + (depotOres[ore] || 0)) >= needed;
        });
        return { kind: 'geologist', id: `geo:${q.id}`, isReady, data: q };
      }),
      ...(showWaterResearchMail ? [{
        kind: 'water_research' as const,
        id: 'geo:water_samples',
        isReady: earthWaterTotal > 0,
        data: { count: earthWaterTotal, unitPrice: 85000 }
      }] : []),
      ...(isMars && (!!p.alienBlueprintFound || ((this.baseSystem || this.scene?.baseSystem)?.marsLabBuilt !== false && (p.highestMarsDepthReached || 0) >= 350)) ? [{
        kind: 'alien_signal' as const,
        id: 'mars:alien_signal',
        isReady: !!p.alienBlueprintFound,
        data: { found: !!p.alienBlueprintFound, unlocked: !!p.alienDrillerUnlocked }
      }] : []),
      ...visibleFunMails.map((fm: any): UnifiedMailEntry => ({ kind: 'fun', id: `fun:${fm.id}`, isReady: false, data: fm }))
    ];
    // Eingangszeitstempel vergeben: Angepinnte Mail immer ganz oben, alle anderen streng nach Eingang (neueste zuerst)
    unifiedMails.forEach((entry, idx) => {
      if (!p.mailReceivedAt[entry.id]) {
        p.mailReceivedAt[entry.id] = nowMailTs + idx;
      }
      entry.receivedAt = p.mailReceivedAt[entry.id];
    });
    unifiedMails.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return (b.receivedAt || 0) - (a.receivedAt || 0);
    });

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

      const selArch = archivedMails.find((a: any) => a.id === this.selectedArchiveId) || archivedMails[0];
      this.selectedArchiveId = selArch.id;

      const archRowsHtml = archivedMails.map((a: any) => {
        const isSel = a.id === selArch.id;
        return `
          <button type="button" class="vein-mail-row ${isSel ? 'selected' : ''} completed" data-archive-id="${escapeHtml(a.id)}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #9CA3AF; text-transform: uppercase; white-space: normal; line-height: 1.25;">${escapeHtml(a.sender)}</span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #10B981; flex-shrink: 0;">✓ ERLEDIGT</span>
            </div>
            <div style="font-size: 12px; font-weight: 700; color: #F3F4F6; white-space: normal; line-height: 1.25;">${escapeHtml(a.title)}</div>
            <div class="ind-mono" style="font-size: 10px; color: #94A3B8;">
              ${a.kind === 'fun' || a.kind === 'research'
                ? escapeHtml(a.dept || (a.kind === 'research' ? 'Entwicklungsabteilung' : 'Rundmail'))
                : `€${(a.rewardCash || 0).toLocaleString('de-DE')} · ${a.rewardXp || 0} XP${a.rewardCompName ? ` · ${escapeHtml(a.rewardCompName)}` : ''}`}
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
                    <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">${escapeHtml(selArch.sender)}</strong> ${selArch.dept ? `<span style="opacity: 0.7;">(${escapeHtml(selArch.dept)})</span>` : ''}</div>
                    <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">${escapeHtml(selArch.title)}</h3>
                  </div>
                  <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: rgba(16, 185, 129, 0.18); color: #10B981; border: 1px solid rgba(16, 185, 129, 0.4); white-space: nowrap;">
                    ARCHIVIERT
                  </span>
                </div>
                ${selArch.kind === 'fun' ? '' : `
                  <div class="vein-row-wrap" style="margin-top: 6px;">
                    <span class="vein-pill vein-pill-cash">
                      ${icon('coins', '', 11)} €${(selArch.rewardCash || 0).toLocaleString('de-DE')}
                    </span>
                    <span class="vein-pill vein-pill-comp">
                      ${icon('award', '', 11)} ${selArch.rewardXp || 0} XP
                    </span>
                    ${selArch.rewardCompName ? `
                      <span class="vein-pill vein-pill-comp">
                        ${icon('cpu', '', 11)} +${selArch.rewardCompCount || 1}× ${escapeHtml(selArch.rewardCompName)}
                      </span>
                    ` : ''}
                  </div>
                `}
              </div>
              <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
                <p style="margin: 0;">${escapeHtml(selArch.desc || '')}</p>
                ${selArch.ps ? `<div class="vein-mail-ps">${escapeHtml(selArch.ps)}</div>` : ''}
              </div>
            </div>
            <div style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 11px; color: #10B981; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('check-circle', '', 13)} <span>${selArch.kind === 'fun' ? 'Rundmail gelesen &amp; archiviert.' : (selArch.kind === 'research' ? 'Forschungsfreigabe gelesen &amp; archiviert.' : 'Auftrag abgeschlossen &amp; Belohnung abgeholt.')}</span>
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
    this.markMailRead(selectedMail.id);

    const inboxRowsHtml = unifiedMails.map(entry => {
      const isSel = entry.id === selectedMail.id;
      const isUnread = !this.readMailIds.has(entry.id);
      if (entry.kind === 'research') {
        const rm = entry.data;
        return `
          <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''} completed" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #10B981; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
                ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#10B981;"></span>' : ''}Dr. E. H. Moment · Entwicklung
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #10B981; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}✓ FERTIG
              </span>
            </div>
            <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
              Bauplan fertig: ${escapeHtml(rm.tierName)}
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #38BDF8;">
              ${escapeHtml(rm.stat || `Stufe ${rm.targetTier}`)} · Bereit im Depot
            </div>
          </button>
        `;
      }

      if (entry.kind === 'fun') {
        const fm = entry.data;
        return `
          <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''}" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #38BDF8; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
                ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#38BDF8;"></span>' : ''}${fm.sender}
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #38BDF8; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}RUNDMAIL
              </span>
            </div>
            <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
              ${fm.title}
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #94A3B8;">
              ${fm.dept}
            </div>
          </button>
        `;
      }

      if (entry.kind === 'alien_signal') {
        const found = !!entry.data?.found;
        return `
          <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''} ${found ? 'completed' : ''}" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #34D399; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
                ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#34D399;"></span>' : ''}Dr. E. H. Moment · ARES-Sensorik
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: ${found ? '#10B981' : '#C084FC'}; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}${found ? '✓ UNTERSUCHT' : 'ANOMALIE'}
              </span>
            </div>
            <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
              Seltsames Signal in 680 m Tiefe (!)
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #34D399;">
              Koordinaten: -680 m · 45 Kacheln rechts vom Hauptschacht
            </div>
          </button>
        `;
      }

      if (entry.kind === 'water_research') {
        const wr = entry.data;
        return `
          <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''} ${entry.isReady ? 'completed' : ''}" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: ${entry.isReady ? '#10B981' : '#38BDF8'}; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
                ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#38BDF8;"></span>' : ''}Prof. Dr. A. Tomkern · Exobiologie
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: ${entry.isReady ? '#10B981' : '#38BDF8'}; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}${entry.isReady ? `✓ ${wr.count}× BEREIT` : 'FORSCHUNG'}
              </span>
            </div>
            <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
              Extraterrestrische Wasserproben (Mars)
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #38BDF8;">
              €${wr.unitPrice.toLocaleString('de-DE')} / Probe · Bestand: ${wr.count}×
            </div>
          </button>
        `;
      }

      if (entry.kind === 'geologist') {
        const q = entry.data;
        const gTxt = this.getGeologistMailText(q, isMars);
        const sender = gTxt.sender;
        return `
          <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''} ${entry.isReady ? 'completed' : ''}" data-mail-id="${entry.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: ${entry.isReady ? '#10B981' : '#C084FC'}; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
                ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#C084FC;"></span>' : ''}${sender}
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: ${entry.isReady ? '#10B981' : '#C084FC'}; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
                ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}${entry.isReady ? '✓ BEREIT' : 'PROBEN'}
              </span>
            </div>
            <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
              ${q.completionCount > 0 ? q.title : gTxt.title}
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #C084FC;">
              +${q.rewardCompCount || 1}× ${q.rewardComp?.name || 'Bauteil'} · €${(q.rewardCash || 0).toLocaleString('de-DE')}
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
        <button type="button" class="vein-mail-row ${isUnread ? 'unread' : 'read'} ${isSel ? 'selected' : ''} ${isDone ? 'completed' : ''}" data-mail-id="${entry.id}">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
            <span style="font-size: 10px; font-weight: 700; color: ${isDone ? '#10B981' : '#9CA3AF'}; text-transform: uppercase; letter-spacing: 0.04em; white-space: normal; line-height: 1.25;">
              ${isUnread ? '<span class="vein-mail-unread-dot" style="background:#FA9549;"></span>' : ''}${meta.sender}
            </span>
            <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: ${isDone ? '#10B981' : 'var(--color-primary)'}; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;">
              ${isUnread ? '<span class="vein-mail-new-badge">NEU</span>' : ''}${isDone ? '✓ BEREIT' : `${pct}%`}
            </span>
          </div>
          <div class="vein-mail-subject" style="font-size: 12px; white-space: normal; line-height: 1.25;">
            ${m.title}
          </div>
          <div class="ind-mono" style="font-size: 10px; color: #FBBF24;">
            €${m.rewardCash.toLocaleString('de-DE')} · ${m.rewardXp} XP
          </div>
        </button>
      `;
    }).join('');

    let readerHtml = '';
    if (selectedMail.kind === 'research') {
      const rm = selectedMail.data;
      const pName = escapeHtml(p.name || 'Schichtleiter');
      const isShop = rm.depotTab === 'shop';
      const isMarsMail = rm.planet === 'mars';
      const isMarsTech = String(rm.trackId || '').startsWith('mars_');
      const psIndex = Math.abs((rm.targetTier || 1) + String(rm.trackId || '').length) % DR_MOMENT_PS_LINES.length;
      const psLine = DR_MOMENT_PS_LINES[psIndex];
      const actionDesc = isMarsTech
        ? `Die Ares-Entwicklungsabteilung hat <strong>${escapeHtml(rm.tierName)}</strong> (${escapeHtml(rm.stat)}) erfolgreich abgeschlossen. Der Effekt ist ab sofort aktiv.`
        : isMarsMail
          ? `Unser Entwicklungs-Team hat den Exo-Bauplan für <strong>${escapeHtml(rm.tierName)}</strong> (${escapeHtml(rm.stat)}) vollständig ausgearbeitet. Das Modul liegt ab sofort im <strong>Exo-Hangar</strong> zur Montage bereit.`
          : isShop
            ? `Die Entwicklungsabteilung hat <strong>${escapeHtml(rm.tierName)}</strong> (${escapeHtml(rm.stat)}) erfolgreich getestet und für die Ausrüstungs-Ausgabe im <strong>Depot</strong> freigegeben.`
            : `Unser Entwicklungs-Team hat den Bauplan für <strong>${escapeHtml(rm.tierName)}</strong> (${escapeHtml(rm.stat)}) vollständig ausgearbeitet. Das Teil liegt ab sofort im <strong>Depot</strong> zur Montage an deinem Bohrer bereit.`;
      const ctaLabel = isMarsTech
        ? 'Im Ares-Labor ansehen'
        : isMarsMail
          ? 'Direkt in den Exo-Hangar'
          : (isShop ? 'Im Depot (Ausrüstung) ansehen' : 'Direkt ins Depot zum Bauteil');

      readerHtml = `
        <div>
          <div class="vein-mail-meta">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
              <div>
                <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">Dr. E. H. Moment · Entwicklungsabteilung</strong> <span style="opacity: 0.7;">(Abt. Forschung &amp; Entwicklung)</span></div>
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">Bauplan fertig: ${escapeHtml(rm.tierName)}</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: rgba(16, 185, 129, 0.18); color: #10B981; border: 1px solid rgba(16, 185, 129, 0.4); white-space: nowrap;">
                ERFORSCHT
              </span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              <span class="ind-mono" style="background: rgba(56, 189, 248, 0.16); color: #38BDF8; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('cpu', '', 11)} Stufe ${rm.targetTier}
              </span>
              ${rm.stat ? `
                <span class="ind-mono" style="background: rgba(16, 185, 129, 0.14); color: #34D399; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                  ${icon('arrow-up', '', 11)} ${escapeHtml(rm.stat)}
                </span>
              ` : ''}
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${pName},</div>
            <p style="margin: 0;">${actionDesc}</p>
            <div class="vein-mail-ps">${psLine}</div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
          <button type="button" class="btn-archive-research-mail btn-3d-secondary" data-research-id="${escapeHtml(rm.id)}" style="height: 32px; font-size: 11px; padding: 0 12px; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('archive', '', 13)}
            <span>Ins Archiv</span>
          </button>
          <button type="button" class="btn-open-research-depot btn-3d-success" data-research-id="${escapeHtml(rm.id)}" style="height: 34px; padding: 0 16px; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('warehouse', '', 14)}
            <span>${ctaLabel}</span>
          </button>
        </div>
      `;
    } else if (selectedMail.kind === 'fun') {
      const fm = selectedMail.data;
      const pName = escapeHtml(p.name || 'Fahrer_01');
      const vName = escapeHtml(p.getVehicleName ? p.getVehicleName() : 'VEIN-01');
      readerHtml = `
        <div class="vein-mail-reader">
          <div style="border-bottom: 1px solid #2A2F37; padding-bottom: 10px; display: flex; flex-direction: column; gap: 3px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-size: 11px; font-weight: 800; color: #38BDF8; text-transform: uppercase; letter-spacing: 0.05em;">
                ${fm.sender}
              </span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #38BDF8; background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.35); padding: 2px 7px; border-radius: 3px;">
                RUNDMAIL
              </span>
            </div>
            <div style="font-size: 15px; font-weight: 800; color: #F8FAFC; margin-top: 2px;">
              ${fm.title}
            </div>
            <div class="ind-mono" style="font-size: 10px; color: #64748B;">
              An: ${pName} (${vName}) · ${fm.dept}
            </div>
          </div>

          <div style="font-size: 12.5px; color: #CBD5E1; line-height: 1.55; display: flex; flex-direction: column; gap: 8px; padding: 6px 0;">
            <p style="margin: 0;">${fm.desc}</p>
            ${fm.ps ? `<div class="vein-mail-ps">${fm.ps}</div>` : ''}
          </div>

          <div style="margin-top: auto; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
            <button type="button" class="btn-archive-fun-mail btn-3d-secondary" data-fun-id="${fm.id}" style="width: 100%; height: 34px; font-size: 11.5px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
              ${icon('check', '', 14)}
              <span>Gelesen & ins Archiv verschieben</span>
            </button>
          </div>
        </div>
      `;
    } else if (selectedMail.kind === 'alien_signal') {
      const found = !!selectedMail.data?.found;
      const unlocked = !!selectedMail.data?.unlocked;
      readerHtml = `
        <div style="display: flex; flex-direction: column; flex: 1;">
          <div style="border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
              <div>
                <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">Dr. E. H. Moment · ARES-Tiefensensorik</strong> <span style="opacity: 0.7;">(Mars-Labor)</span></div>
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">Seltsames Signal in 680 m Tiefe (!)</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: ${found ? 'rgba(16, 185, 129, 0.18)' : 'rgba(168, 85, 247, 0.18)'}; color: ${found ? '#34D399' : '#C084FC'}; border: 1px solid ${found ? 'rgba(16, 185, 129, 0.4)' : 'rgba(168, 85, 247, 0.4)'}; white-space: nowrap;">
                ${unlocked ? 'ENTDECKT' : (found ? 'UNTERSUCHT' : 'ANOMALIE')}
              </span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              <span class="ind-mono" style="background: rgba(16, 185, 129, 0.16); color: #34D399; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('compass', '', 11)} Tiefe: -680 m · 45 Kacheln rechts vom Hauptschacht
              </span>
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.55; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${escapeHtml(p?.name || 'Schichtleiter')},</div>
            <p style="margin: 0 0 8px 0;">unsere Seismographen auf dem Mars empfangen seit heute früh ein rhythmisches, völlig absurdes Piepen aus <strong>680 m Tiefe, weit im Osten (45 Kacheln rechts vom Hauptschacht)</strong>. Erst dachten wir, jemand hätte wieder sein Funkgerät im Schacht verloren – aber die Frequenz ist definitiv nicht irdischen Ursprungs.</p>
            <p style="margin: 0;">Wir haben ehrlich gesagt keine Ahnung, was da unten vergraben liegt – die Wetten im Labor reichen von einem mysteriösen Fund bis zu einer galaktischen Kaffeemaschine. Schau dir die Stelle unbedingt mit dem Bohrer an und melde dich danach im <strong>Mars-Labor</strong>!</p>
            <div class="vein-mail-ps">P.S.: Was auch immer da unten liegt – bitte vorher NICHT mit dem Hammer draufklopfen. Ja, wir meinen dich.</div>
          </div>
        </div>
      `;
    } else if (selectedMail.kind === 'water_research') {
      const wr = selectedMail.data;
      const sampleCount = wr.count || 0;
      const unitPrice = wr.unitPrice || 85000;
      const totalValue = sampleCount * unitPrice;

      readerHtml = `
        <div>
          <div class="vein-mail-meta">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
              <div>
                <div style="font-size: 10.5px; color: #9CA3AF;">VON: <strong style="color: #F3F4F6;">Prof. Dr. A. Tomkern · Exobiologie</strong> <span style="opacity: 0.7;">(Akademie für Kosmische Geologie)</span></div>
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">Extraterrestrische Wasserproben (Mars)</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: ${sampleCount > 0 ? 'rgba(16, 185, 129, 0.18)' : 'rgba(56, 189, 248, 0.15)'}; color: ${sampleCount > 0 ? '#10B981' : '#38BDF8'}; border: 1px solid ${sampleCount > 0 ? 'rgba(16, 185, 129, 0.4)' : 'rgba(56, 189, 248, 0.35)'}; white-space: nowrap;">
                ${sampleCount > 0 ? 'BEREIT' : 'DAUERAUFTRAG'}
              </span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px;">
              <span class="ind-mono" style="background: rgba(6, 182, 212, 0.16); color: #22D3EE; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('droplets', '', 11)} Bestand: ${sampleCount}× Ur-Wasser
              </span>
              <span class="ind-mono" style="background: rgba(251, 191, 36, 0.14); color: #FBBF24; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 1px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('coins', '', 11)} €${unitPrice.toLocaleString('de-DE')} / Probe
              </span>
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${escapeHtml(p?.name || 'Schichtleiter')},</div>
            <p style="margin: 0;">die Akademie für Kosmische Geologie zahlt für jede kryogen versiegelte <strong>Extraterrestrische Wasserprobe</strong> aus den Mars-Schichten ein Forschungshonorar von <strong>€${unitPrice.toLocaleString('de-DE')}</strong>. Zusätzlich erhöht jede hier abgegebene Probe deine laufenden <strong>Kolonie-Fördergelder im Mars-Kolonie-Menü dauerhaft um +€900/Min</strong>. Sobald du Proben per Rakete zur Erde gebracht hast, kannst du sie mir hier direkt über den Rohrpost-Versand übergeben.</p>
            <div class="vein-mail-ps">P.S.: Bitte die Proben nicht im Labor-Kühlschrank neben dem Mineralwasser lagern. Wir hatten da letzte Woche eine unangenehme Verwechslung.</div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11px; color: #94A3B8;">
            <span>Verfügbare Wasserproben (Fahrzeug &amp; Depot):</span>
            <strong class="ind-mono" style="color: ${sampleCount > 0 ? '#22D3EE' : '#64748B'}; font-size: 12px;">${sampleCount}× (€${totalValue.toLocaleString('de-DE')})</strong>
          </div>
          <div style="display: grid; grid-template-columns: ${sampleCount > 1 ? '1fr 1fr' : '1fr'}; gap: 8px;">
            <button type="button" class="btn-send-water-research ${sampleCount > 0 ? 'btn-3d-secondary' : 'btn-3d-secondary'}" data-water-qty="1" style="height: 34px; width: 100%; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;" ${sampleCount > 0 ? '' : 'disabled'}>
              ${icon('send', '', 13)}
              <span>${sampleCount > 0 ? `1× absenden (+€${unitPrice.toLocaleString('de-DE')})` : 'Keine Wasserproben vorhanden'}</span>
            </button>
            ${sampleCount > 1 ? `
              <button type="button" class="btn-send-water-research btn-3d-success" data-water-qty="${sampleCount}" style="height: 34px; width: 100%; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
                ${icon('flask-conical', '', 13)}
                <span>Alle ${sampleCount}× absenden (+€${totalValue.toLocaleString('de-DE')})</span>
              </button>
            ` : ''}
          </div>
        </div>
      `;
    } else if (selectedMail.kind === 'geologist') {
      const q = selectedMail.data;
      const gTxt = this.getGeologistMailText(q, isMars);
      const sender = gTxt.sender;
      const dept = gTxt.dept;
      const reqChipsHtml = Object.entries(q.reqs as Record<string, number>).map(([ore, needed]) => {
        const have = ore === sampleKey ? getSampleTotal() : ((cargoCounts[ore] || 0) + (depotOres[ore] || 0));
        const ok = have >= needed;
        const label = ore === sampleKey ? 'Wasserprobe' : (oreDataMap[ore]?.name || ore);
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
                <h3 style="color: #FFFFFF; font-size: 15px; font-weight: 800; margin: 4px 0 0 0;">${q.completionCount > 0 ? q.title : gTxt.title}</h3>
              </div>
              <span class="ind-mono" style="font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 1px; background: ${selectedMail.isReady ? 'rgba(16, 185, 129, 0.18)' : 'rgba(192, 132, 252, 0.15)'}; color: ${selectedMail.isReady ? '#10B981' : '#C084FC'}; border: 1px solid ${selectedMail.isReady ? 'rgba(16, 185, 129, 0.4)' : 'rgba(192, 132, 252, 0.35)'}; white-space: nowrap;">
                ${selectedMail.isReady ? 'BEREIT' : 'PROBENANFRAGE'}
              </span>
            </div>
            <div class="vein-row-wrap" style="margin-top: 6px;">
              <span class="vein-pill vein-pill-comp">
                ${icon('cpu', '', 11)} +${q.rewardCompCount || 1}× ${q.rewardComp?.name || 'Bauteil'}
              </span>
              <span class="vein-pill vein-pill-cash">
                ${icon('coins', '', 11)} €${(q.rewardCash || 0).toLocaleString('de-DE')}
              </span>
              <span class="vein-pill vein-pill-xp">
                ${icon('award', '', 11)} ${q.rewardXp || 0} XP
              </span>
            </div>
          </div>

          <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${escapeHtml(p?.name || 'Schichtleiter')},</div>
            <p style="margin: 0;">${gTxt.desc || 'Ich benötige frische Gesteinsproben aus deinen Bohrungen. Sende sie mir über den Button unten zu – im Gegenzug liefere ich dir ein seltenes Upgrade-Bauteil!'}</p>
            <div class="vein-mail-ps">${gTxt.ps}</div>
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
                ${selected.type === 'COLLECT_ORE'
                  ? `Gefördert: <strong style="color: #FFFFFF;">${curProg}/${maxProg}</strong> ${oreIcon(selected.targetOre, 13)} ${oreDataMap[selected.targetOre]?.name || 'Erz'}`
                  : selected.type === 'REFINE_ORE'
                    ? `Veredelt: <strong style="color: #FFFFFF;">${curProg}/${maxProg}</strong> ${itemDisplayIcon(selected.targetItem || '', 13)} ${escapeHtml(this.missionSystem?.getMissionTargetLabel?.(selected) || 'Barren')}`
                    : selected.type === 'CRAFT_COMPONENT'
                      ? `Gefertigt: <strong style="color: #FFFFFF;">${curProg}/${maxProg}</strong> ${itemDisplayIcon(selected.targetItem || '', 13)} ${escapeHtml(this.missionSystem?.getMissionTargetLabel?.(selected) || 'Bauteil')}`
                      : `Ziel-Tiefe: <strong style="color: #FFFFFF;">${curProg}/${maxProg} m</strong>`}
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
                ${icon('refresh-cw', '', 12)} Anderen Auftrag erhalten
              </button>
            ` : `
              <span style="font-size: 10.5px; color: #6B7280;">Bereits einmal ersetzt</span>
            `)}

            ${isDone ? `
              <button class="btn-claim-mission btn-3d-success" data-mid="${selected.id}" style="height: 32px; padding: 0 16px; font-size: 11.5px;">
                ${icon('check-circle', '', 14)}
                <span>Belohnung abholen</span>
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

    const levelDetails: Record<number, { title: string; layer: string; desc: string; perks: string }> = {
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
    const nextBonus = (LEVEL_BONUS_REWARDS as Record<number, number>)[nextLvl];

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
    showOnceFeatureHint('geologist', this.scene);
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
            <span style="color: #cbd5e1; flex: 1; white-space: normal; line-height: 1.2;">${c.name}:</span>
            <strong style="color: ${c.color};">${comps[c.key] || 0}</strong>
          </div>
        `).join('')}
      </div>
    `;

    // Quests (abgestimmt auf 0-2000m Tiefe aus BaseSystem)
    const quests = isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS;

    const cargoCounts = countCargoItems(p.cargo);
    const depotOres: Record<string, number> = isMars ? (this.baseSystem?.marsDepotOres || {}) : ((this.baseSystem?.depot?.ores) || {});
    const sampleKey = 'tile_mars_water_sample';
    const getSampleTotal = () => (p.waterSamples || 0) + (this.baseSystem?.marsDepotWaterSamples || 0);

    const visibleQuests = quests
      .filter((q: any) => isMars
        ? (p.level || 1) >= (q.minLevel || 1) && !p.completedMarsGeologistQuestIds?.has(q.id)
        : (q.minLevel || 1) <= (p.level || 1) && Object.keys(q.reqs).every(ore => p.isOreDiscovered(ore)))
      .map((q: any) => resolveGeologistQuest(q, p, isMars));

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
          ` : visibleQuests.map((q: any) => {
            let canFulfill = true;
            const reqBadges = Object.entries(q.reqs as Record<string, number>).map(([ore, needed]) => {
              const haveCargo = ore === sampleKey ? getSampleTotal() : cargoCounts[ore] || 0;
              const haveDepot = ore === sampleKey ? 0 : depotOres[ore] || 0;
              const totalHave = haveCargo + haveDepot;
              const oreName = ore === sampleKey ? 'UR-Wasserprobe' : (oreDataMap[ore]?.name || ore);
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
                        ${icon(q.rewardComp.iconName, '', 12)} ${q.rewardCompCount || 1}x ${q.rewardComp.name}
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
    const vehicleName = escapeHtml(p.getVehicleName ? p.getVehicleName() : (p.customization?.callsign || 'VEIN-01'));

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
                ${active ? `Aktiver Schutz für ${vehicleName}: ${escapeHtml(active.layerName || active.name)}` : (isFirstFree ? `1x Kostenlose Erstbergung für ${vehicleName}` : `Kein Bergungsschutz für ${vehicleName}!`)}
              </div>
              <div style="font-size: 11.5px; color: #94a3b8; line-height: 1.4;">
                ${active 
                  ? `Dauerpolice für <strong>${vehicleName}</strong> bis <strong>${active.maxDepth >= 99999 ? 'Kern' : `${escapeHtml(active.maxDepth)} m`}</strong>: bleibt dauerhaft aktiv, rettet 100 % Fracht. Selbstbeteiligung pro Einsatz: <strong style="color: #fbbf24;">€${(active.deductible ?? Math.max(150, Math.round((active.price || 750) * 0.2))).toLocaleString('de-DE')}</strong>.` 
                  : (isFirstFree 
                    ? `Die erste Bergung von <strong>${vehicleName}</strong> ist kostenlos. Danach schützt dich eine Dauerpolice (mit kleiner Selbstbeteiligung) vor Frachtverlust &amp; hohen Bergungsgebühren.` 
                    : `Achtung: Eine unversicherte Notbergung von <strong>${vehicleName}</strong> kostet die gesamte <strong style="color: #f87171;">aktuelle Fracht + hohe Bergungsgebühr</strong> (Konto kann ins Minus rutschen)!`)}
              </div>
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0;">
            <div style="font-size: 10.5px; color: #64748b; font-weight: 700; text-transform: uppercase;">Guthaben</div>
            <div style="font-size: 15px; font-weight: 800; color: ${(p.cash || 0) < 0 ? '#f87171' : '#34d399'};">${(p.cash || 0) < 0 ? '-' : ''}€${Math.abs(Math.round(p.cash || 0)).toLocaleString('de-DE')}</div>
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
      : 7 + (bs?.purchasableBuildings || []).filter((b: any) => b.isBuilt).length;
    const totalBuildings = isMars ? 7 : 9;

    // Maximale Tiefe (stets sauberer positiver Meterwert)
    const maxDepth = Math.max(0, Math.round(p.highestDepthReached || p.depthMeters || 0));

    // Tatsächlich unter Tage abgebaute Kacheln ermitteln (ohne Oberflächenkacheln gy <= 0)
    let actualDestroyed = 0;
    if (this.scene?.gridSystem?.destroyedTiles) {
      this.scene.gridSystem.destroyedTiles.forEach((key: string) => {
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

    const totalOresCount = Object.values((stats.totalOresMined || {}) as Record<string, number>).reduce((sum, n) => sum + (n || 0), 0);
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
              ${(p.cash || 0) < 0 ? '-' : ''}€${Math.abs(Math.round(p.cash || 0)).toLocaleString('de-DE')}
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

  attachTabListeners(bodyEl: HTMLElement): void {
    // Ordner-Wechsel (Eingang / Archiv)
    bodyEl.querySelectorAll<HTMLElement>('.btn-mail-folder').forEach(btn => {
      btn.onclick = () => {
        const folder = btn.getAttribute('data-folder');
        if (!folder || folder === this.mailFolder) return;
        soundFx.playClick?.();
        this.mailFolder = folder;
        this.render();
      };
    });

    // Archiv-Mail auswählen
    bodyEl.querySelectorAll<HTMLElement>('.vein-mail-row[data-archive-id]').forEach(row => {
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
    const claimBtns = bodyEl.querySelectorAll<HTMLElement>('.btn-claim-mission');
    claimBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const missionObj = (this.missionSystem?.availableMissions || []).find((m: any) => m.id === mid);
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
    bodyEl.querySelectorAll<HTMLElement>('.vein-mail-row[data-mail-id]').forEach(row => {
      row.onclick = () => {
        const mailId = row.getAttribute('data-mail-id');
        if (mailId && mailId !== this.selectedMailId) {
          this.selectedMailId = mailId;
          soundFx.playClick();
          this.render();
        }
      };
    });

    const rerollBtns = bodyEl.querySelectorAll<HTMLElement>('.btn-reroll-single-mission');
    rerollBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        this.missionSystem.rerollMission(mid);
        this.render();
      };
    });

    // Forschungs-Mail von Dr. E. H. Moment: Direkt ins Depot zum Bauteil springen & archivieren
    const archiveResearchMail = (rid: string) => {
      if (!this.player || !Array.isArray(this.player.researchMails)) return null;
      const idx = this.player.researchMails.findIndex((m: any) => m.id === rid);
      if (idx === -1) return null;
      const [rm] = this.player.researchMails.splice(idx, 1);
      if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
      const psIndex = Math.abs((rm.targetTier || 1) + String(rm.trackId || '').length) % DR_MOMENT_PS_LINES.length;
      this.player.archivedMails.unshift({
        id: `arch_res_${rm.id}`,
        kind: 'research',
        sender: 'Dr. E. H. Moment · Entwicklungsabteilung',
        dept: 'Abt. Forschung & Entwicklung',
        title: `Bauplan fertig: ${rm.tierName}`,
        desc: `${rm.tierName} (${rm.stat}) wurde im Labor erforscht und im Depot freigeschaltet.`,
        ps: DR_MOMENT_PS_LINES[psIndex],
        rewardCash: 0,
        rewardXp: 0
      });
      if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;
      SaveSystem.save(this.scene);
      return rm;
    };

    bodyEl.querySelectorAll<HTMLElement>('.btn-open-research-depot').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const rid = btn.getAttribute('data-research-id');
        if (!rid) return;
        const rm = archiveResearchMail(rid);
        if (!rm) return;
        soundFx.playClick?.();
        const bs = this.baseSystem || this.scene?.baseSystem;
        this.close();
        if (rm.planet === 'mars') {
          if (String(rm.trackId || '').startsWith('mars_')) {
            if (bs) bs.activeMarsLabTab = 'tech';
            bs?.openMarsLabModal?.();
          } else {
            bs?.openMarsHangarModal?.('workshop');
          }
        } else if (rm.depotTab === 'shop') {
          bs?.openDepotModal?.('shop', rm.scrollTargetId || null);
        } else {
          bs?.openDockModal?.('workshop');
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-archive-research-mail').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const rid = btn.getAttribute('data-research-id');
        if (!rid) return;
        if (archiveResearchMail(rid)) {
          soundFx.playClick?.();
          this.render();
        }
      };
    });

    // Fun-Mail gelesen & archivieren
    bodyEl.querySelectorAll<HTMLElement>('.btn-archive-fun-mail').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        const fid = btn.getAttribute('data-fun-id');
        if (!fid || !this.player) return;
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const fm = this.getVisibleFunMails(isMars).find((x: any) => x.id === fid);
        if (!Array.isArray(this.player.dismissedFunMails)) this.player.dismissedFunMails = [];
        if (!this.player.dismissedFunMails.includes(fid)) this.player.dismissedFunMails.push(fid);
        if (fm) {
          if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
          this.player.archivedMails.unshift({
            id: `arch_fun_${fid}_${Date.now()}`,
            kind: 'fun',
            sender: fm.sender,
            dept: fm.dept,
            title: fm.title,
            desc: fm.desc,
            ps: fm.ps,
            rewardCash: 0,
            rewardXp: 0
          });
          if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;
        }
        soundFx.playClick?.();
        SaveSystem.save(this.scene);
        this.render();
      };
    });

    // Fallbacks für alte Buttons
    const btnClaim = bodyEl.querySelector<HTMLElement>('#btn-claim-in-modal');
    if (btnClaim) {
      btnClaim.onclick = () => {
        soundFx.playClick();
        this.missionSystem.claimReward();
        this.render();
      };
    }

    const btnReroll = bodyEl.querySelector<HTMLElement>('#btn-reroll-mission');
    if (btnReroll) {
      btnReroll.onclick = () => {
        soundFx.playClick();
        this.missionSystem.assignNewMission();
        this.render();
      };
    }

    // Auftrag aus Pool annehmen (Fallback)
    const selectBtns = bodyEl.querySelectorAll<HTMLElement>('.btn-select-mission');
    selectBtns.forEach(btn => {
      btn.onclick = () => {
        const mid = btn.getAttribute('data-mid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const targetMission = (isMars ? MARS_MISSION_POOL : MISSION_POOL).find((m: any) => m.id === mid);
        if (targetMission) {
          this.missionSystem.setActiveMission(targetMission);
          soundFx.playPurchase();
          this.scene.events.emit('notify', `Neuer Auftrag aktiviert: ${targetMission.title}`);
          this.currentTab = 'missions';
          this.render();
        }
      };
    });

    // Exobiologie-Forscher: Extraterrestrische Wasserproben per Mail übergeben
    bodyEl.querySelectorAll<HTMLElement>('.btn-send-water-research').forEach(btn => {
      btn.onclick = () => {
        const bs = this.baseSystem || this.scene?.baseSystem;
        if (!bs || typeof bs.sellMarsWaterSamples !== 'function') return;
        const qty = Math.max(1, parseInt(btn.getAttribute('data-water-qty') || '1', 10) || 1);
        const earned = bs.sellMarsWaterSamples(qty);
        if (earned > 0) {
          const deliveredCount = Math.max(1, Math.round(earned / 85000));
          if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
          this.player.archivedMails.unshift({
            id: `arch_water_${Date.now()}`,
            kind: 'geologist',
            sender: 'Prof. Dr. A. Tomkern · Exobiologie',
            dept: 'Akademie für Kosmische Geologie',
            title: `${deliveredCount}× Extraterrestrische Wasserprobe übergeben`,
            desc: `Vielen Dank für die ${deliveredCount}× kryogene Mars-Wasserprobe! Das Forschungshonorar über €${earned.toLocaleString('de-DE')} wurde direkt gutgeschrieben.`,
            ps: 'Die Akademie wertet die Isotopen-Signaturen bereits im Reinraum aus.',
            rewardCash: earned,
            rewardXp: 0,
            rewardCompName: null
          });
          if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;
          soundFx.playPurchase?.();
          SaveSystem.save(this.scene);
          this.scene.events.emit('notify', `🔬 ${deliveredCount}× Wasserprobe per Mail an den Forscher übergeben (+€${earned.toLocaleString('de-DE')})!`);
          this.render();
        }
      };
    });

    // Steinforscher Erz-Abgabe (Tab 3)
    const claimGeologistBtns = bodyEl.querySelectorAll<HTMLElement>('.btn-claim-geologist-modal');
    claimGeologistBtns.forEach(btn => {
      btn.onclick = () => {
        const p = this.player;
        const qid = btn.getAttribute('data-qid');
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const rawQ = (isMars ? MARS_GEOLOGIST_QUESTS : GEOLOGIST_QUESTS).find((item: any) => item.id === qid);
        if (!rawQ) return;
        const q = resolveGeologistQuest(rawQ, this.player, isMars);

        // Sicherheitsnetz: Belohnung nur gutschreiben, wenn die Proben auch wirklich
        // aus Frachtraum/Depot/Probenlager abgedeckt werden konnten.
        const depotOres: Record<string, number> = isMars ? (this.baseSystem?.marsDepotOres || {}) : ((this.baseSystem?.depot?.ores) || {});
        const cargoCounts = countCargoItems(p.cargo);
        const allCovered = Object.entries(q.reqs as Record<string, number>).every(([ore, needed]) => {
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

        for (const [ore, needed] of Object.entries(q.reqs as Record<string, number>)) {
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
        const geoMeta = this.getGeologistMailText(q, isMars);
        const compCount = q.rewardCompCount || 1;
        if (!Array.isArray(this.player.archivedMails)) this.player.archivedMails = [];
        this.player.archivedMails.unshift({
          id: `arch_g_${q.id}_${Date.now()}`,
          kind: 'geologist',
          sender: geoMeta.sender,
          dept: geoMeta.dept,
          title: q.completionCount > 0 ? q.title : geoMeta.title,
          desc: geoMeta.desc || 'Gesteinsproben erfolgreich übermittelt und analysiert.',
          ps: geoMeta.ps || 'P.S.: Vielen Dank für die schnelle Lieferung!',
          rewardCash: q.rewardCash || 0,
          rewardXp: q.rewardXp || 0,
          rewardCompName: q.rewardComp?.name || null,
          rewardCompCount: compCount
        });
        if (this.player.archivedMails.length > 40) this.player.archivedMails.length = 40;

        // Belohnung (ab 2. Abschluss auf der Erde: 2× Bauteil + nächste Forschungs-Variante)
        this.player.addComponent(q.rewardComp.key, compCount);
        this.player.cash += q.rewardCash;
        this.player.addXp(q.rewardXp);
        this.player.stats.researchCompleted = (this.player.stats.researchCompleted || 0) + 1;
        if (isMars) {
          if (!this.player.completedMarsGeologistQuestIds) this.player.completedMarsGeologistQuestIds = new Set();
          this.player.completedMarsGeologistQuestIds.add(q.id);
        } else {
          if (!this.player.geologistQuestCounts || typeof this.player.geologistQuestCounts !== 'object') {
            this.player.geologistQuestCounts = {};
          }
          this.player.geologistQuestCounts[q.id] = (this.player.geologistQuestCounts[q.id] || 0) + 1;
        }
        soundFx.playPurchase();

        this.render();
        if (this.baseSystem?.updateOfficeBubble) this.baseSystem.updateOfficeBubble();
        if (this.scene && this.scene.hud) this.scene.hud.update();
        this.scene.events.emit('notify', `Auftrag erfüllt: +${compCount}× ${q.rewardComp.name}, +€${q.rewardCash}, +${q.rewardXp} XP erhalten!`);
      };
    });

    // Versicherung kaufen
    this.attachInsuranceListeners(bodyEl, () => this.render());
  }

  attachInsuranceListeners(container: HTMLElement | null, onPurchased?: () => void): void {
    if (!container) return;
    const buyInsuranceBtns = container.querySelectorAll<HTMLElement>('.btn-buy-insurance');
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
          deductible: plan.deductible,
          planet: isMars ? 'mars' : 'earth'
        };

        soundFx.playPurchase?.();
        this.scene.events.emit('notify', `Dauer-Police für ${plan.layerName} aktiviert (Selbstbeteiligung €${plan.deductible.toLocaleString('de-DE')})!`);
        SaveSystem.save(this.scene);
        if (this.scene && this.scene.hud) this.scene.hud.update();
        if (typeof onPurchased === 'function') onPurchased();
      };
    });
  }
}
