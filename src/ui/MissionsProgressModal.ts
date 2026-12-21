import { MISSION_POOL, MARS_MISSION_POOL } from '../core/MissionSystem.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { icon, refreshIcons, oreIcon } from './IconHelper.js';
import { showOnceFeatureHint } from './FeatureHints.js';
import { closeActiveModal, GEOLOGIST_QUESTS, resolveGeologistQuest, MARS_GEOLOGIST_QUESTS, COMPONENT_DATA } from '../core/BaseSystem.js';
import { countCargoItems } from '../utils/inventory.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard } from './MenuShell.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { LEVEL_BONUS_REWARDS } from '../core/Player.js';
import mailTexts from '../data/mailTexts.json';

const mailTextsData: any = mailTexts;

export interface InsurancePlan {
  id: string;
  layerId?: string;
  layerName: string;
  depthRange: string;
  maxDepth: number;
  price: number;
  color: string;
  desc: string;
}

export interface LotteryHistoryEntry {
  ticket: string;
  won: boolean;
  payout: number;
}

interface LotteryResultState {
  nums: string[];
  won: boolean;
  isJackpot: boolean;
  headline: string;
  detail: string;
}

interface UnifiedMailEntry {
  kind: 'mission' | 'geologist' | 'water_research' | 'fun';
  id: string;
  isReady: boolean;
  data: any;
  receivedAt?: number;
  isPinned?: boolean;
}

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

const LOTTERY_COOLDOWN_MS = 5 * 60 * 1000; // Neue Mitarbeiter-Lotterie alle 5 Minuten

export const INSURANCE_PLANS: InsurancePlan[] = [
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

export const MARS_INSURANCE_PLANS: InsurancePlan[] = [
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
  _lotteryHistory?: LotteryHistoryEntry[];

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

  renderCompactProfileStrip(isMars: boolean): string {
    const p = this.player || {};
    const stats = p.stats || {};
    const level = p.level || 1;
    const xp = p.xp || 0;
    const nextXp = p.getNextLevelXp ? p.getNextLevelXp() : (level * 100);
    const xpPct = nextXp > 0 ? Math.max(0, Math.min(100, Math.round((xp / nextXp) * 100))) : 100;
    const maxDepth = Math.max(stats.maxDepth || 0, Math.max(0, Math.floor(p.gridY || 0)));
    const totalOres = Object.values((stats.totalOresMined || {}) as Record<string, number>).reduce((s, n) => s + (n || 0), 0);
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
    } else {
      contentHtml = this.renderMissionsTab();
    }

    const sideRailHtml = renderPdaBar(this.scene, 'inbox');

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
        greeting: `Sehr geehrte(r) Mitarbeiter(in) ${this.player?.name || 'Schichtleiter'},`,
        ps: customMail?.ps || psLines[hash % psLines.length]
      };
    }
    return {
      sender: customMail?.sender || (orePool ? orePool[hash % orePool.length] : null) || planetDefs.oreSender || (isMars ? 'K. Alkstein · Ares-Logistik' : 'S. Pitzhacke · VEIN-Beschaffung'),
      dept: customMail?.dept || planetDefs.oreDept || (isMars ? 'Mars-Rohstoffquote' : 'Abt. Quoten & Ressourcenoptimierung'),
      greeting: `Hallo ${this.player?.name || 'Bergbau-Kraft'},`,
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

  getLotteryState(): { isActive: boolean; ticketsLeft?: number } {
    return { isActive: true };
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

  getUnreadMailCount() {
    if (!this.player || !this.missionSystem) return 0;
    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available: any[] = this.missionSystem.availableMissions || [];
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    if (!this.readMailIds) this.readMailIds = new Set();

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
    const bsRef = this.baseSystem || this.scene?.baseSystem;
    const earthWaterTotal = (p.waterSamples || 0) + (bsRef?.earthDepotWaterSamples || 0);
    const showWaterResearchMail = !isMars && (!!p.hasFlownToMars || earthWaterTotal > 0);

    const ids: string[] = [
      ...available.map((m: any) => m.id),
      ...visibleGeoQuests.map((q: any) => `geo:${q.id}`),
      ...(showWaterResearchMail ? ['geo:water_samples'] : []),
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
    const isMarsPlanet = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
    const linkName = isMarsPlanet ? 'ARES-Link' : 'VEIN-Link';
    if (!sig.connected) {
      const depth = this.player?.getDepth ? this.player.getDepth() : Math.max(0, Math.floor(this.player?.gy || 0));
      const repStock = this.player?.gadgets?.vein_repeater || 0;
      return `
        <div class="vein-tablet-offline-box">
          <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
            ${icon('wifi-off', '', 20)}
          </div>
          <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">
            KEIN EMPFANG
          </div>
          <div style="font-size: 11.5px; color: #94A3B8; line-height: 1.4;">
            Abstand: <strong style="color: #F87171;">${sig.minDist} m</strong> / max. ${sig.range || 65} m · Repeater im Schacht platzieren.
          </div>
          <div class="ind-mono" style="font-size: 10.5px; color: ${repStock > 0 ? '#34D399' : '#94A3B8'}; background: rgba(15, 23, 42, 0.65); border: 1px solid rgba(255,255,255,0.08); padding: 5px 10px; border-radius: 2px;">
            ${repStock > 0 ? `Vorrat: ${repStock}× Repeater bereit` : 'Kein Repeater im Vorrat (Depot → Ausrüstung)'}
          </div>
        </div>
      `;
    }

    if (this.missionSystem.ensureAvailableMissions) {
      this.missionSystem.ensureAvailableMissions(3);
    }
    const available: any[] = this.missionSystem.availableMissions || [];
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    if (!this.readMailIds) this.readMailIds = new Set();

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
    const earthWaterTotal = (p.waterSamples || 0) + (bs?.earthDepotWaterSamples || 0);
    const showWaterResearchMail = !isMars && (!!p.hasFlownToMars || earthWaterTotal > 0);

    if (!p.mailReceivedAt || typeof p.mailReceivedAt !== 'object') {
      p.mailReceivedAt = {};
    }
    const nowMailTs = Date.now();
    const unifiedMails: UnifiedMailEntry[] = [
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
          <button type="button" class="vein-mail-row ${isSel ? 'selected' : ''} completed" data-archive-id="${a.id}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; width: 100%;">
              <span style="font-size: 10px; font-weight: 700; color: #9CA3AF; text-transform: uppercase; white-space: normal; line-height: 1.25;">${a.sender}</span>
              <span class="ind-mono" style="font-size: 9.5px; font-weight: 800; color: #10B981; flex-shrink: 0;">✓ ERLEDIGT</span>
            </div>
            <div style="font-size: 12px; font-weight: 700; color: #F3F4F6; white-space: normal; line-height: 1.25;">${a.title}</div>
            <div class="ind-mono" style="font-size: 10px; color: #94A3B8;">
              ${a.kind === 'fun'
                ? (a.dept || 'Rundmail')
                : `€${(a.rewardCash || 0).toLocaleString('de-DE')} · ${a.rewardXp || 0} XP${a.rewardCompName ? ` · ${a.rewardCompName}` : ''}`}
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
                        ${icon('cpu', '', 11)} +${selArch.rewardCompCount || 1}× ${selArch.rewardCompName}
                      </span>
                    ` : ''}
                  </div>
                `}
              </div>
              <div style="margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: #E5E7EB;">
                <p style="margin: 0;">${selArch.desc || ''}</p>
                ${selArch.ps ? `<div class="vein-mail-ps">${selArch.ps}</div>` : ''}
              </div>
            </div>
            <div style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 11px; color: #10B981; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('check-circle', '', 13)} <span>${selArch.kind === 'fun' ? 'Rundmail gelesen &amp; archiviert.' : 'Auftrag erfolgreich abgeschlossen &amp; quittiert.'}</span>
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
    if (selectedMail.kind === 'fun') {
      const fm = selectedMail.data;
      const pName = String(p.name || 'Fahrer_01').replace(/</g, '&lt;');
      const vName = (p.getVehicleName ? p.getVehicleName() : 'VEIN-01').replace(/</g, '&lt;');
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
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${p?.name || 'Schichtleiter'},</div>
            <p style="margin: 0;">die Akademie für Kosmische Geologie zahlt für jede kryogen versiegelte <strong>Extraterrestrische Wasserprobe</strong> aus den Mars-Schichten ein Forschungshonorar von <strong>€${unitPrice.toLocaleString('de-DE')}</strong>. Sobald du Proben per Rakete zur Erde gebracht hast, kannst du sie mir hier direkt über den Rohrpost-Versand übergeben.</p>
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
            <div style="color: #9CA3AF; font-size: 11.5px; margin-bottom: 4px;">Hallo ${p?.name || 'Schichtleiter'},</div>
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
                ${selected.type === 'COLLECT_ORE' ? `Gefördert: <strong style="color: #FFFFFF;">${curProg}/${maxProg}</strong> ${oreIcon(selected.targetOre, 13)} ${oreDataMap[selected.targetOre]?.name || 'Erz'}` : `Ziel-Tiefe: <strong style="color: #FFFFFF;">${curProg}/${maxProg} m</strong>`}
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

  openLotteryWebsiteModal() {
    if (typeof document === 'undefined' || !this.player) return;
    const existing = document.getElementById('vein-lottery-modal');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const p = this.player;
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const portalUrl = isMars ? 'https://lotto.ares-corp.int/ziehung' : 'https://lotto.vein-corp.int/ziehung';

    const lv = Math.max(1, p.level || 1);
    const scaleMult = lv >= 12 ? 10 : (lv >= 7 ? 4 : (lv >= 4 ? 2 : 1));
    const tickets = [
      { id: 'bronze', name: 'Schicht-Los', price: 100 * scaleMult, color: '#F59E0B', badge: 'BRONZE' },
      { id: 'silver', name: 'Stollen-Los', price: 500 * scaleMult, color: '#38BDF8', badge: 'SILBER' },
      { id: 'gold',   name: 'Tiefen-Jackpot', price: 2000 * scaleMult, color: '#FBBF24', badge: 'GOLD' }
    ];

    if (!this._lotteryHistory) this._lotteryHistory = [];
    let isDrawing = false;
    let drawTimer: ReturnType<typeof setInterval> | null = null;

    const overlay = document.createElement('div');
    overlay.id = 'vein-lottery-modal';
    overlay.style.cssText = [
      'position: fixed',
      'inset: 0',
      'background: rgba(6, 8, 12, 0.92)',
      'backdrop-filter: blur(8px)',
      '-webkit-backdrop-filter: blur(8px)',
      'z-index: 25500',
      'display: flex',
      'justify-content: center',
      'align-items: center',
      'padding: 10px',
      'box-sizing: border-box',
      'pointer-events: auto'
    ].join('; ');

    const renderWebsite = (resultState: LotteryResultState | null = null): void => {
      const cash = Math.floor(p.cash || 0);
      const lotSt = this.getLotteryState();
      const ticketsLeft = lotSt.ticketsLeft || 0;
      const num1 = resultState?.nums ? resultState.nums[0] : '--';
      const num2 = resultState?.nums ? resultState.nums[1] : '--';
      const num3 = resultState?.nums ? resultState.nums[2] : '--';
      const resColor = resultState?.isJackpot
        ? '#FBBF24'
        : resultState?.won
          ? '#10B981'
          : (resultState ? '#F87171' : '#94A3B8');

      const historyList = this._lotteryHistory || [];
      const historyHtml = historyList.length > 0
        ? historyList.slice(0, 3).map(h => `
            <span class="ind-mono" style="font-size: 10px; padding: 2px 7px; border-radius: 3px; background: ${h.won ? 'rgba(16, 185, 129, 0.14)' : 'rgba(255,255,255,0.05)'}; color: ${h.won ? '#34D399' : '#94A3B8'}; border: 1px solid ${h.won ? 'rgba(16, 185, 129, 0.3)' : 'rgba(255,255,255,0.08)'};">
              ${h.ticket}: ${h.won ? `+€${h.payout.toLocaleString('de-DE')}` : 'Niete'}
            </span>
          `).join('')
        : '<span style="font-size: 10px; color: #64748B;">Noch kein Los in dieser Schicht gezogen.</span>';

      overlay.innerHTML = `
        <div style="
          background: #10141B;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 8px;
          width: 100%;
          max-width: 680px;
          max-height: calc(100vh - 20px);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 26px 65px rgba(0, 0, 0, 0.85);
        ">
          <!-- Mini-Browser-Adressleiste (Intranet-Webseiten-Optik) -->
          <div style="display: flex; align-items: center; gap: 8px; padding: 7px 10px; background: #181D26; border-bottom: 1px solid rgba(255,255,255,0.09);">
            <div style="display: inline-flex; gap: 5px;">
              <span style="width: 9px; height: 9px; border-radius: 50%; background: #EF4444; display: inline-block;"></span>
              <span style="width: 9px; height: 9px; border-radius: 50%; background: #F59E0B; display: inline-block;"></span>
              <span style="width: 9px; height: 9px; border-radius: 50%; background: #10B981; display: inline-block;"></span>
            </div>
            <div style="flex: 1; min-width: 0; background: #0C0F14; border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; padding: 4px 9px; display: flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: 10.5px; color: #94A3B8; overflow: hidden;">
              <span style="color: #10B981; display: inline-flex; flex-shrink: 0;">${icon('lock', '', 11)}</span>
              <span style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${portalUrl}</span>
            </div>
            <button type="button" id="btn-close-lottery-web" style="background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); border-radius: 4px; color: #E2E8F0; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;">
              ${icon('x', '', 15)}
            </button>
          </div>

          <!-- Webseiten-Inhalt -->
          <div style="padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 11px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
              <div>
                <div style="font-family: var(--font-display); font-size: 16px; font-weight: 900; letter-spacing: 0.06em; color: #FBBF24; display: flex; align-items: center; gap: 7px;">
                  ${icon('ticket', '', 18)}
                  <span>${isMars ? 'ARES' : 'VEIN'} MITARBEITER-LOTTERIE</span>
                </div>
                <div style="font-size: 11px; color: #94A3B8;">Interne Mitarbeiter-Ziehung · Jederzeit spielbar</div>
              </div>
              <div style="background: #161C26; border: 1px solid rgba(251, 191, 36, 0.35); border-radius: 5px; padding: 5px 10px; text-align: right;">
                <div style="font-size: 9px; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em;">Dein Guthaben</div>
                <div class="ind-mono" style="font-size: 14px; font-weight: 900; color: #FBBF24;">€${cash.toLocaleString('de-DE')}</div>
              </div>
            </div>

            <!-- Skeuomorphe Lotto-Kugeln Styles -->
            <style>
              @keyframes lottoBallTumble {
                0%   { transform: translateY(0px) rotate(-10deg) scale(0.97); }
                25%  { transform: translateY(-5px) rotate(8deg) scale(1.03); }
                50%  { transform: translateY(1px) rotate(-6deg) scale(0.98); }
                75%  { transform: translateY(-4px) rotate(10deg) scale(1.02); }
                100% { transform: translateY(0px) rotate(-10deg) scale(0.97); }
              }
              @keyframes lottoBallLock {
                0%   { transform: scale(1.22) translateY(-6px); }
                55%  { transform: scale(0.93) translateY(2px); }
                100% { transform: scale(1) translateY(0); }
              }
              .lotto-tray {
                display: flex;
                align-items: center;
                gap: 12px;
                padding: 8px 14px 10px 14px;
                background: linear-gradient(180deg, #070A0F 0%, #111621 65%, #1A2230 100%);
                border-radius: 999px;
                border: 1px solid rgba(255, 255, 255, 0.12);
                box-shadow: inset 0 6px 14px rgba(0, 0, 0, 0.85), 0 2px 0 rgba(255, 255, 255, 0.06);
              }
              .lotto-ball-wrap {
                position: relative;
                width: 52px;
                height: 52px;
                display: inline-flex;
                align-items: center;
                justify-content: center;
              }
              .lotto-ball-shadow {
                position: absolute;
                bottom: -4px;
                left: 8px;
                right: 8px;
                height: 8px;
                border-radius: 50%;
                background: radial-gradient(ellipse at center, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0) 75%);
                pointer-events: none;
              }
              .lotto-ball {
                position: relative;
                width: 50px;
                height: 50px;
                border-radius: 50%;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                box-shadow:
                  inset -7px -10px 16px rgba(0, 0, 0, 0.55),
                  inset 5px 6px 10px rgba(255, 255, 255, 0.45),
                  0 5px 12px rgba(0, 0, 0, 0.65);
                overflow: hidden;
              }
              .lotto-ball::before {
                content: '';
                position: absolute;
                top: 4px;
                left: 8px;
                width: 20px;
                height: 11px;
                border-radius: 50%;
                background: radial-gradient(ellipse at center, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.05) 75%);
                transform: rotate(-22deg);
                pointer-events: none;
              }
              .lotto-ball::after {
                content: '';
                position: absolute;
                bottom: 3px;
                right: 7px;
                width: 14px;
                height: 6px;
                border-radius: 50%;
                background: rgba(255,255,255,0.18);
                transform: rotate(-18deg);
                pointer-events: none;
              }
              .lotto-ball-gold {
                background: radial-gradient(circle at 32% 28%, #FEF08A 0%, #F59E0B 48%, #92400E 100%);
              }
              .lotto-ball-red {
                background: radial-gradient(circle at 32% 28%, #FECACA 0%, #EF4444 48%, #7F1D1D 100%);
              }
              .lotto-ball-blue {
                background: radial-gradient(circle at 32% 28%, #BFDBFE 0%, #2563EB 48%, #1E3A8A 100%);
              }
              .lotto-ball-core {
                width: 28px;
                height: 28px;
                border-radius: 50%;
                background: radial-gradient(circle at 35% 30%, #FFFFFF 0%, #F1F5F9 65%, #CBD5E1 100%);
                box-shadow: inset 0 1px 2px rgba(255,255,255,0.9), 0 1px 3px rgba(0,0,0,0.45);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-family: var(--font-mono);
                font-size: 13.5px;
                font-weight: 900;
                color: #0F172A;
                letter-spacing: -0.03em;
                z-index: 1;
              }
              .lotto-ball.rolling {
                animation: lottoBallTumble 0.24s infinite ease-in-out;
              }
              .lotto-ball.locked {
                animation: lottoBallLock 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards;
              }
            </style>

            <!-- Ziehungs-Display (3 skeuomorphe Lotto-Kugeln + Ergebnis) -->
            <div style="background: linear-gradient(180deg, #151B26 0%, #0C1017 100%); border: 1px solid ${resultState ? resColor : 'rgba(255,255,255,0.12)'}; border-radius: 8px; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
              <div class="lotto-tray">
                <div class="lotto-ball-wrap">
                  <div class="lotto-ball-shadow"></div>
                  <div id="lotto-ball-1" class="lotto-ball lotto-ball-gold">
                    <span id="lotto-num-1" class="lotto-ball-core">${num1}</span>
                  </div>
                </div>
                <div class="lotto-ball-wrap">
                  <div class="lotto-ball-shadow"></div>
                  <div id="lotto-ball-2" class="lotto-ball lotto-ball-red">
                    <span id="lotto-num-2" class="lotto-ball-core">${num2}</span>
                  </div>
                </div>
                <div class="lotto-ball-wrap">
                  <div class="lotto-ball-shadow"></div>
                  <div id="lotto-ball-3" class="lotto-ball lotto-ball-blue">
                    <span id="lotto-num-3" class="lotto-ball-core">${num3}</span>
                  </div>
                </div>
              </div>
              <div style="flex: 1; min-width: 180px;">
                <div id="lotto-status-headline" style="font-size: 13.5px; font-weight: 800; color: ${resColor};">
                  ${resultState ? resultState.headline : 'Bereit für die Ziehung'}
                </div>
                <div id="lotto-status-detail" style="font-size: 11px; color: #CBD5E1; margin-top: 3px; line-height: 1.35;">
                  ${resultState ? resultState.detail : 'Wähle unten ein Los aus, um die Lotto-Kugeln zu starten.'}
                </div>
              </div>
            </div>

            <!-- 3 Los-Karten -->
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;">
              ${tickets.map(t => {
                const canAfford = cash >= t.price && !isDrawing;
                return `
                  <div style="background: #151A23; border: 1px solid rgba(255,255,255,0.1); border-top: 2px solid ${t.color}; border-radius: 6px; padding: 9px; display: flex; flex-direction: column; gap: 6px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <span class="ind-mono" style="font-size: 9px; font-weight: 800; color: ${t.color};">${t.badge}</span>
                      <span class="ind-mono" style="font-size: 10px; font-weight: 700; color: #34D399;">max. €${(t.price * 12).toLocaleString('de-DE')}</span>
                    </div>
                    <div style="font-size: 12.5px; font-weight: 800; color: #F8FAFC;">${t.name}</div>
                    <button type="button" class="btn-buy-lottery-ticket btn-buy" data-ticket-id="${t.id}" ${canAfford ? '' : 'disabled'} style="width: 100%; height: 32px; font-size: 11.5px; font-weight: 800; margin-top: auto;">
                      Los · €${t.price.toLocaleString('de-DE')}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>

            <!-- Letzte Ziehungen -->
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 8px;">
              <span style="font-size: 10px; font-weight: 700; color: #64748B; text-transform: uppercase;">Letzte Lose:</span>
              ${historyHtml}
            </div>
            <div style="font-size: 10px; color: #64748B; text-align: center;">
              Hinweis: Rein fiktive Spielwährung – kein Echtgeld, keine In-App-Käufe.
            </div>
          </div>
        </div>
      `;

      refreshIcons(overlay);

      overlay.querySelector('#btn-close-lottery-web')?.addEventListener('click', () => {
        soundFx.playClick?.();
        closeLottery();
      });

      overlay.querySelectorAll<HTMLButtonElement>('.btn-buy-lottery-ticket').forEach(btn => {
        btn.onclick = () => {
          if (isDrawing) return;
          const tId = btn.getAttribute('data-ticket-id');
          const ticket = tickets.find(x => x.id === tId);
          if (!ticket || (p.cash || 0) < ticket.price) {
            soundFx.playError?.();
            return;
          }

          isDrawing = true;
          p.cash -= ticket.price;
          soundFx.playClick?.();

          // Alle Los-Buttons während der Ziehung sperren
          overlay.querySelectorAll<HTMLButtonElement>('.btn-buy-lottery-ticket').forEach(b => { b.disabled = true; });

          const el1 = overlay.querySelector<HTMLElement>('#lotto-num-1');
          const el2 = overlay.querySelector<HTMLElement>('#lotto-num-2');
          const el3 = overlay.querySelector<HTMLElement>('#lotto-num-3');
          const ball1 = overlay.querySelector<HTMLElement>('#lotto-ball-1');
          const ball2 = overlay.querySelector<HTMLElement>('#lotto-ball-2');
          const ball3 = overlay.querySelector<HTMLElement>('#lotto-ball-3');
          const headEl = overlay.querySelector<HTMLElement>('#lotto-status-headline');
          const detEl = overlay.querySelector<HTMLElement>('#lotto-status-detail');

          [ball1, ball2, ball3].forEach(b => {
            if (!b) return;
            b.classList.remove('locked');
            b.classList.add('rolling');
          });
          if (headEl) { headEl.style.color = '#FBBF24'; headEl.textContent = 'Ziehung läuft...'; }
          if (detEl) { detEl.textContent = 'Die Trommel rotiert – Kugel 1 wird gleich ausgeworfen...'; }

          // Faires Zufalls-Ergebnis vorab bestimmen, aber spannend Kugel für Kugel auflösen
          const rand2 = () => String(Math.floor(1 + Math.random() * 49)).padStart(2, '0');
          const roll = Math.random();
          let mult = 0;
          let headline = 'Leider eine Niete!';
          let detail = 'Danke für deinen Beitrag zur Nachtschicht-Kaffeekasse.';
          let isJackpot = false;

          if (roll >= 0.99) {
            mult = 12;
            isJackpot = true;
            headline = 'JACKPOT!! 12× HAUPTGEWINN!';
            detail = 'Der Betriebsrat fällt vom Stuhl – sofortige Gutschrift!';
          } else if (roll >= 0.94) {
            mult = 6;
            headline = 'GROSSGEWINN! (6× Einsatz)';
            detail = 'Volltreffer in der Mitarbeiter-Ziehung!';
          } else if (roll >= 0.80) {
            mult = 3;
            headline = 'GEWONNEN! (3× Einsatz)';
            detail = 'Starker Bonus direkt auf dein Konto überwiesen.';
          } else if (roll >= 0.52) {
            mult = 1.5;
            headline = 'KLEINGEWINN! (1,5× Einsatz)';
            detail = 'Einsatz zurück plus kleiner Bonus!';
          }

          const finalNums = isJackpot ? ['77', '77', '77'] : [rand2(), rand2(), rand2()];
          let ticks = 0;
          // Sequenzielle Auflösung über ~3,8 Sekunden (50 Ticks à 75ms)
          drawTimer = setInterval(() => {
            ticks++;
            // Kugel 1 rollt bis Tick 16 (~1,2s)
            if (ticks < 16) {
              if (el1) el1.textContent = rand2();
            } else if (ticks === 16) {
              if (el1) el1.textContent = finalNums[0];
              if (ball1) { ball1.classList.remove('rolling'); ball1.classList.add('locked'); }
              soundFx.playClick?.();
              haptics.lottoLock();
              if (detEl) detEl.textContent = `Kugel 1: ${finalNums[0]} · Kugel 2 rollt...`;
            }

            // Kugel 2 rollt bis Tick 32 (~2,4s)
            if (ticks < 32) {
              if (el2) el2.textContent = rand2();
            } else if (ticks === 32) {
              if (el2) el2.textContent = finalNums[1];
              if (ball2) { ball2.classList.remove('rolling'); ball2.classList.add('locked'); }
              soundFx.playClick?.();
              haptics.lottoLock();
              if (detEl) detEl.textContent = `Kugel 1: ${finalNums[0]} · Kugel 2: ${finalNums[1]} · Spannung steigt...`;
            }

            // Kugel 3 rollt bis Tick 50 (~3,75s) und wird am Ende langsamer
            if (ticks < 50) {
              const slowPhase = ticks >= 40;
              if (!slowPhase || ticks % 2 === 0) {
                if (el3) el3.textContent = rand2();
              }
            } else {
              if (drawTimer) clearInterval(drawTimer);
              drawTimer = null;
              isDrawing = false;

              if (el3) el3.textContent = finalNums[2];
              if (ball3) { ball3.classList.remove('rolling'); ball3.classList.add('locked'); }

              const payout = Math.round(ticket.price * mult);
              const won = payout > 0;
              if (won) {
                p.cash += payout;
                if (p.stats) p.stats.totalCashEarned = (p.stats.totalCashEarned || 0) + payout;
                if (mult >= 6) soundFx.playUpgrade?.();
                else soundFx.playPurchase?.();
                haptics.levelUp();
                detail = `+€${payout.toLocaleString('de-DE')} gutgeschrieben! ${detail}`;
              } else {
                soundFx.playError?.();
                haptics.error();
              }

              if (!this._lotteryHistory) this._lotteryHistory = [];
              this._lotteryHistory.unshift({ ticket: ticket.name, won, payout });
              if (this._lotteryHistory.length > 6) this._lotteryHistory.length = 6;

              this.scene?.hud?.update?.(true);
              SaveSystem.save(this.scene);

              renderWebsite({ nums: finalNums, won, isJackpot, headline, detail });
            }
          }, 75);
        };
      });
    };

    const closeLottery = () => {
      if (drawTimer) clearInterval(drawTimer);
      drawTimer = null;
      document.removeEventListener('keydown', onEsc, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      this.render();
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playClick?.();
        closeLottery();
      }
    };
    document.addEventListener('keydown', onEsc, true);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && !isDrawing) {
        soundFx.playClick?.();
        closeLottery();
      }
    });

    document.body.appendChild(overlay);
    renderWebsite(null);
  }
}
