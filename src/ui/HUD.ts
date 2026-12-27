import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { MissionsProgressModal } from './MissionsProgressModal.js';
import { DrillerMenuModal } from './DrillerMenuModal.js';
import { MinerBookModal } from './MinerBookModal.js';
import { TabletAppsModal } from './TabletAppsModal.js';
import { notifyModalClosed } from '../core/BaseSystem.js';
import { toastManager, inferToastType, type ToastType } from './ToastManager.js';
import { MapModal } from './MapModal.js';
import { PauseMenuModal } from './PauseMenuModal.js';
import { OfflineReportModal, launchConfetti, type OfflineShiftReport } from './OfflineReportModal.js';
import { applySavedHudLayout } from './HudLayoutEditor.js';
import { getDynamiteTierCounts } from '../config/buildingsConfig.js';
import { escapeHtml, toSafeNumber } from '../utils/escape.js';

export { launchConfetti, type OfflineShiftReport };

type PauseButtonEl = HTMLElement & {
  _veinPauseHandler?: (e: Event) => void;
  _lastPauseTrigger?: number;
};

export interface NavigationWaypoint {
  gx: number;
  gy: number;
  name?: string;
  [key: string]: any;
}

const NOTIFY_WARNING_PATTERN = /(nicht genug|nicht genügend|nicht möglich|nicht vorhanden|nicht gesetzt|kein |keine |bereits|voll|gesperrt|abgelehnt|fehlgeschlagen|fehler|ungültig|beschädigt|scheitert|fehlt|benötigt|zuerst|erst ab|außerhalb|kann nicht|darf nicht)/i;
const NOTIFY_SUCCESS_PATTERN = /(erfolgreich|gespeichert|geladen|kopiert|freigeschaltet|gekauft|erworben|aktiviert|erhalten|gutgeschrieben|abgeschlossen|erfüllt|montiert|verkauft|gestartet|gebaut|errichtet|entfernt|eingelagert|eingefüllt|geliefert|übergeben|willkommen)/i;

type DomListenerRecord = { target: EventTarget; type: string; handler: EventListener; options?: AddEventListenerOptions | boolean };
type DomPropertyBinding = { el: any; prop: string; handler: any };

function safeStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch (_) {}
}

/**
 * Leitet aus einer reinen `notify`-Textmeldung einen passenden Toast-Typ ab.
 * Basis ist die zentrale ToastManager-Heuristik, ergänzt um typische Spielmeldungen.
 */
export function inferNotifyToastType(message: string): ToastType {
  const base = inferToastType(message);
  if (base !== 'info') return base;
  if (NOTIFY_WARNING_PATTERN.test(message)) return 'warning';
  if (NOTIFY_SUCCESS_PATTERN.test(message)) return 'success';
  return 'info';
}

/** Tastatur-Aktivierung für role="button"-Elemente (Enter/Space). */
export function isActivationKey(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Spacebar';
}

export class HUD {
  scene: any;
  player: any;
  missionSystem: any;
  missionsModal: MissionsProgressModal;
  drillerModal: any;
  minerBookModal: MinerBookModal;
  tabletAppsModal: any;
  mapModal: any;
  pauseMenuModal: PauseMenuModal;
  offlineReportModal: OfflineReportModal;
  activeWaypoint: NavigationWaypoint | null;

  fuelText: HTMLElement | null = null;
  fuelNum: HTMLElement | null = null;
  fuelMax: HTMLElement | null = null;
  fuelBar: HTMLElement | null = null;
  fuelReserveBar: HTMLElement | null = null;
  fuelReturnTrack: HTMLElement | null = null;
  fuelBarContainer: HTMLElement | null = null;
  hullText: HTMLElement | null = null;
  hullNum: HTMLElement | null = null;
  hullMax: HTMLElement | null = null;
  hullIcon: HTMLElement | null = null;
  hullBar: HTMLElement | null = null;
  hullBarContainer: HTMLElement | null = null;
  hullCluster: HTMLElement | null = null;
  cargoText: HTMLElement | null = null;
  cargoNum: HTMLElement | null = null;
  cargoMax: HTMLElement | null = null;
  cargoBar: HTMLElement | null = null;
  depotText: HTMLElement | null = null;
  depotNum: HTMLElement | null = null;
  depotMax: HTMLElement | null = null;
  depotBar: HTMLElement | null = null;
  depotCluster: HTMLElement | null = null;
  baseStatusWidget: HTMLElement | null = null;
  optDepotText: HTMLElement | null = null;
  optDepotBar: HTMLElement | null = null;
  optFactoryText: HTMLElement | null = null;
  optFactoryBar: HTMLElement | null = null;
  _lastOptDepotStr?: string;
  _lastOptDepotBarW?: string;
  _lastOptFactoryStr?: string;
  _lastOptFactoryBarW?: string;
  coordX: HTMLElement | null = null;
  coordY: HTMLElement | null = null;
  cashText: HTMLElement | null = null;
  depthText: HTMLElement | null = null;
  depthVal: HTMLElement | null = null;
  recallBtn: HTMLElement | null = null;
  pauseBtn: PauseButtonEl | null = null;
  cardGauges: HTMLElement | null = null;
  srStatus: HTMLElement | null = null;
  rankName: HTMLElement | null = null;
  levelRight: HTMLElement | null = null;
  returnWarn: HTMLElement | null = null;
  rescueFab: HTMLElement | null = null;
  mailIndicatorBtn: HTMLElement | null = null;
  mailIndicatorBadge: HTMLElement | null = null;
  marsColonyBtn: HTMLElement | null = null;
  marsColonyBadge: HTMLElement | null = null;

  actionFabContainer: HTMLElement | null = null;
  btnActionMain: HTMLElement | null = null;
  btnSeismicPing: HTMLElement | null = null;
  seismicCooldownFill: HTMLElement | null = null;
  btnActionPneumatic: HTMLElement | null = null;
  btnActionGeothermal: HTMLElement | null = null;
  btnActionRepeater: HTMLElement | null = null;
  labelActionPneumatic: HTMLElement | null = null;
  labelActionGeothermal: HTMLElement | null = null;
  badgeActionPneumatic: HTMLElement | null = null;
  badgeActionGeothermal: HTMLElement | null = null;
  badgeActionRepeater: HTMLElement | null = null;
  hudSignalMeter: HTMLElement | null = null;
  btnDynamite: HTMLElement | null = null;
  btnFuel: HTMLElement | null = null;
  btnRepair: HTMLElement | null = null;
  countDynamite: HTMLElement | null = null;
  countFuel: HTMLElement | null = null;
  countRepair: HTMLElement | null = null;
  btnActionDetonate: HTMLElement | null = null;
  badgeActionDetonate: HTMLElement | null = null;

  rowActionGeothermal: HTMLElement | null = null;
  rowActionPneumatic: HTMLElement | null = null;
  rowActionRepeater: HTMLElement | null = null;
  rowActionDynamite: HTMLElement | null = null;
  rowRepeaterLabel: HTMLElement | null = null;
  hullIconPath: SVGElement | null = null;

  warnedPointOfNoReturn: boolean;
  warnedLowFuelOnEntry: boolean;
  _suppressInitialFuelWarn: boolean;

  missionTrackerEl: HTMLElement | null = null;
  missionTitle: HTMLElement | null = null;
  missionTarget: HTMLElement | null = null;
  missionReward: HTMLElement | null = null;
  missionStatus: HTMLElement | null = null;

  minimapContainer: HTMLElement | null = null;
  minimapCanvas: HTMLCanvasElement | null = null;
  minimapCtx: CanvasRenderingContext2D | null = null;
  isMinimapEnabled: boolean;
  minimapZoomLevel: number;
  minimapPosition: string;

  navArrowBadge: HTMLElement | null = null;
  navArrowIcon: HTMLElement | null = null;
  navText: HTMLElement | null = null;
  navCancelBtn: HTMLElement | null = null;

  _lastMinimapDraw?: number;
  _lastMinimapKey?: string;
  _lastCash?: number;
  _lastLevel?: number;
  _lastCargoStr?: string;
  _lastCargoBarW?: string;
  _lastReserveWidth?: string;
  _lastUsableWidth?: string;
  _lastReturnTrackWidth?: string;
  _lastFuel?: number;
  _lastFuelTitleFuel?: number;
  _lastFuelTitleReturn?: number;
  _lastCountDyn?: number;
  _lastCountFuel?: number;
  _lastCountRepair?: number;
  _lastSeismicCooling?: boolean;
  _lastSeismicFillPct?: number;
  _lastSeismicUfoMode?: boolean;
  _actionFabIntroShown?: boolean;
  _lastFuelWarning?: boolean;
  _lastHudSigKey?: string;
  _lastReturnWarn?: boolean;
  _lastHull?: number;
  _lastHullColor?: string;
  _lastHullBarW?: string;
  _lastHullTitleHp?: number;
  _lastHullTitleMax?: number;
  _lastHullWarning?: boolean;
  _lastDepotStr?: string;
  _lastDepotBarW?: string;
  _lastRelX?: number;
  _lastRelY?: number;
  _lastDepth?: number;
  _lastMailCheck?: number;
  _lastMailDisplay?: string;
  _lastMailBadgeText?: string;
  _lastMarsColonyDisplay?: string;
  _lastMarsColonyText?: string;
  _lastPneumaticLabel?: string;
  _lastPneumaticBadge?: string;
  _lastPneumaticBadgeDisplay?: string;
  _lastPneumaticEmpty?: boolean;
  _lastGeothermalLabel?: string;
  _lastGeothermalBadge?: string;
  _lastGeothermalBadgeDisplay?: string;
  _lastGeothermalEmpty?: boolean;
  _lastRowGeothermalDisplay?: string;
  _lastRowPneumaticDisplay?: string;
  _lastRowRepeaterDisplay?: string;
  _lastRowRepeaterOpacity?: string;
  _lastRowRepeaterLabel?: string;
  _lastRowDynamiteDisplay?: string;
  _lastBadgeRepeaterText?: string;
  _lastDetonateDisplay?: string;
  _lastDetonateBadgeText?: string;
  _lastRescueFabDisplay?: string;
  _lastReturnWarnTitle?: string;
  _lastNavArrowDisplay?: string;
  _lastNavArrowIconRot?: string;
  _lastNavText?: string;
  isPauseMenuOpen?: boolean;
  devModeUnlocked?: boolean;
  _cashAnimRaf?: number | null;
  _displayedCash?: number;
  _cashFlashTimer?: ReturnType<typeof setTimeout> | null;
  _layerBannerTimer?: ReturnType<typeof setTimeout> | null;
  _onWindowClick: ((e: MouseEvent) => void) | null = null;
  _onNotify?: ((message: string) => void) | null;
  _bodyClassObserver?: MutationObserver | null;
  _domListeners: DomListenerRecord[] = [];
  _domPropertyBindings: DomPropertyBinding[] = [];
  _pauseHandler: ((e: Event) => void) | null = null;

  private _listen(target: EventTarget | null | undefined, type: string, handler: EventListener, options?: AddEventListenerOptions | boolean): void {
    if (!target || typeof (target as any).addEventListener !== 'function') return;
    target.addEventListener(type, handler, options);
    this._domListeners.push({ target, type, handler, options });
  }

  private _bindProp(el: any, prop: string, handler: any): void {
    if (!el) return;
    el[prop] = handler;
    this._domPropertyBindings.push({ el, prop, handler });
  }

  /** Cached alle HUD-DOM-Referenzen (einmalig im Konstruktor und bei DOM-Neuaufbau). */
  private bindDomRefs(): void {
    this.fuelText = document.getElementById('hud-fuel-text');
    this.fuelNum = document.getElementById('hud-fuel-num');
    this.fuelMax = document.getElementById('hud-fuel-max');
    this.fuelBar = document.getElementById('hud-fuel-bar');
    this.fuelReserveBar = document.getElementById('hud-fuel-reserve-bar');
    this.fuelReturnTrack = document.getElementById('hud-fuel-return-track');
    this.fuelBarContainer = document.getElementById('hud-fuel-bar-container');
    this.hullText = document.getElementById('hud-hull-text');
    this.hullNum = document.getElementById('hud-hull-num');
    this.hullMax = document.getElementById('hud-hull-max');
    this.hullIcon = document.getElementById('hud-hull-icon');
    this.hullBar = document.getElementById('hud-hull-bar');
    this.hullBarContainer = document.getElementById('hud-hull-bar-container');
    this.hullCluster = document.getElementById('hud-hull-cluster');
    this.cargoText = document.getElementById('hud-cargo-text');
    this.cargoNum = document.getElementById('hud-cargo-num');
    this.cargoMax = document.getElementById('hud-cargo-max');
    this.cargoBar = document.getElementById('hud-cargo-bar');
    this.depotText = null;
    this.depotNum = null;
    this.depotMax = null;
    this.depotBar = null;
    this.depotCluster = null;
    this.baseStatusWidget = document.getElementById('hud-base-status');
    this.optDepotText = document.getElementById('hud-opt-depot-text');
    this.optDepotBar = document.getElementById('hud-opt-depot-bar');
    this.optFactoryText = document.getElementById('hud-opt-factory-text');
    this.optFactoryBar = document.getElementById('hud-opt-factory-bar');
    this.coordX = document.getElementById('hud-coord-x');
    this.coordY = document.getElementById('hud-coord-y');
    this.cashText = document.getElementById('hud-cash');
    this.depthText = document.getElementById('hud-depth');
    this.depthVal = document.getElementById('hud-depth-val');
    this.recallBtn = document.getElementById('btn-recall');
    this.pauseBtn = (document.getElementById('btn-pause') || document.getElementById('btn-settings')) as PauseButtonEl | null;
    this.cardGauges = document.getElementById('card-gauges');
    this.srStatus = document.getElementById('hud-sr-status');
    this.rankName = document.getElementById('hud-rank-name');
    this.levelRight = document.getElementById('hud-level-right');
    this.returnWarn = document.getElementById('hud-return-warn');
    this.rescueFab = document.getElementById('hud-rescue-fab');
    this.mailIndicatorBtn = document.getElementById('hud-mail-indicator');
    this.mailIndicatorBadge = document.getElementById('hud-mail-badge');
    this.marsColonyBtn = document.getElementById('hud-mars-colony-btn');
    this.marsColonyBadge = document.getElementById('hud-mars-colony-badge');

    this.actionFabContainer = document.getElementById('hud-action-fab');
    this.btnActionMain = document.getElementById('btn-action-main');
    this.btnSeismicPing = document.getElementById('btn-seismic-ping');
    this.seismicCooldownFill = document.getElementById('seismic-cooldown-fill');
    this.btnActionPneumatic = document.getElementById('btn-action-pneumatic');
    this.btnActionGeothermal = document.getElementById('btn-action-geothermal');
    this.btnActionRepeater = document.getElementById('btn-action-repeater');
    this.labelActionPneumatic = document.getElementById('label-action-pneumatic');
    this.labelActionGeothermal = document.getElementById('label-action-geothermal');
    this.badgeActionPneumatic = document.getElementById('badge-action-pneumatic');
    this.badgeActionGeothermal = document.getElementById('badge-action-geothermal');
    this.badgeActionRepeater = document.getElementById('badge-action-repeater');
    this.hudSignalMeter = document.getElementById('hud-signal-meter');

    // Häufig aktualisierte Speed-Dial-Zeilen einmalig cachen (keine getElementById/querySelector pro Frame)
    this.rowActionGeothermal = document.getElementById('row-action-geothermal');
    this.rowActionPneumatic = document.getElementById('row-action-pneumatic');
    this.rowActionRepeater = document.getElementById('row-action-repeater');
    this.rowActionDynamite = document.getElementById('row-action-dynamite');
    this.rowRepeaterLabel = ((this.rowActionRepeater as HTMLElement | null)?.querySelector?.('.fab-label') as HTMLElement | null) || null;
    this.hullIconPath = document.getElementById('hud-hull-icon-path') as SVGElement | null;

    this.btnDynamite = document.getElementById('btn-gadget-dynamite');

    // Gespeichertes individuelles HUD-Layout anwenden & bei Resize neu ausrichten
    applySavedHudLayout();
    if (typeof window !== 'undefined') {
      this._listen(window, 'resize', () => applySavedHudLayout());
    }
    this.btnFuel = document.getElementById('btn-gadget-fuel');
    this.btnRepair = document.getElementById('btn-gadget-repair');
    this.countDynamite = document.getElementById('gadget-count-dynamite');
    this.countFuel = document.getElementById('gadget-count-fuel');
    this.countRepair = document.getElementById('gadget-count-repair');

    this.btnActionDetonate = document.getElementById('btn-action-detonate');
    this.badgeActionDetonate = document.getElementById('badge-action-detonate');

    this.missionTrackerEl = document.getElementById('mission-tracker');
    this.missionTitle = document.getElementById('hud-mission-title');
    this.missionTarget = document.getElementById('hud-mission-target');
    this.missionReward = document.getElementById('hud-mission-reward');
    this.missionStatus = document.getElementById('hud-mission-status');

    this.minimapContainer = document.getElementById('hud-minimap');
    this.minimapCanvas = document.getElementById('hud-minimap-canvas') as HTMLCanvasElement | null;

    this.navArrowBadge = document.getElementById('hud-nav-arrow-badge');
    this.navArrowIcon = document.getElementById('hud-nav-arrow-icon');
    this.navText = document.getElementById('hud-nav-text');
    this.navCancelBtn = document.getElementById('hud-nav-cancel-btn');
  }

  /** Setzt alle Dirty-Checks zurück, damit der nächste update() alle Werte neu schreibt. */
  private resetDirtyState(): void {
    this._lastMinimapDraw = undefined;
    this._lastMinimapKey = undefined;
    this._lastCash = undefined;
    this._lastLevel = undefined;
    this._lastCargoStr = undefined;
    this._lastCargoBarW = undefined;
    this._lastReserveWidth = undefined;
    this._lastUsableWidth = undefined;
    this._lastReturnTrackWidth = undefined;
    this._lastFuel = undefined;
    this._lastFuelTitleFuel = undefined;
    this._lastFuelTitleReturn = undefined;
    this._lastCountDyn = undefined;
    this._lastCountFuel = undefined;
    this._lastCountRepair = undefined;
    this._lastSeismicCooling = undefined;
    this._lastSeismicFillPct = undefined;
    this._lastFuelWarning = undefined;
    this._lastHudSigKey = undefined;
    this._lastReturnWarn = undefined;
    this._lastHull = undefined;
    this._lastHullColor = undefined;
    this._lastHullBarW = undefined;
    this._lastHullTitleHp = undefined;
    this._lastHullTitleMax = undefined;
    this._lastHullWarning = undefined;
    this._lastDepotStr = undefined;
    this._lastDepotBarW = undefined;
    this._lastOptFactoryStr = undefined;
    this._lastOptFactoryBarW = undefined;
    this._lastRelX = undefined;
    this._lastRelY = undefined;
    this._lastDepth = undefined;
    this._lastMailCheck = undefined;
    this._lastMailDisplay = undefined;
    this._lastMailBadgeText = undefined;
    this._lastMarsColonyDisplay = undefined;
    this._lastMarsColonyText = undefined;
    this._lastPneumaticLabel = undefined;
    this._lastPneumaticBadge = undefined;
    this._lastPneumaticBadgeDisplay = undefined;
    this._lastPneumaticEmpty = undefined;
    this._lastGeothermalLabel = undefined;
    this._lastGeothermalBadge = undefined;
    this._lastGeothermalBadgeDisplay = undefined;
    this._lastGeothermalEmpty = undefined;
    this._lastRowGeothermalDisplay = undefined;
    this._lastRowPneumaticDisplay = undefined;
    this._lastRowRepeaterDisplay = undefined;
    this._lastRowRepeaterOpacity = undefined;
    this._lastRowRepeaterLabel = undefined;
    this._lastRowDynamiteDisplay = undefined;
    this._lastBadgeRepeaterText = undefined;
    this._lastDetonateDisplay = undefined;
    this._lastDetonateBadgeText = undefined;
    this._lastRescueFabDisplay = undefined;
    this._lastReturnWarnTitle = undefined;
    this._lastNavArrowDisplay = undefined;
    this._lastNavArrowIconRot = undefined;
    this._lastNavText = undefined;
  }

  /** Prüft, ob gecachte DOM-Referenzen durch einen DOM-Neuaufbau abgehängt wurden. */
  private hasDetachedDomRefs(): boolean {
    const probes = [
      this.cashText, this.fuelNum, this.fuelText, this.fuelBar,
      this.hullNum, this.hullText, this.hullBar, this.cargoText,
      this.cargoBar, this.coordX, this.depthVal, this.depthText,
      this.cardGauges, this.hudSignalMeter, this.missionTrackerEl,
      this.minimapContainer, this.navArrowBadge, this.rowActionRepeater,
      this.rescueFab
    ];
    return probes.some(el => !!el && (el as any).isConnected === false);
  }

  /** Lädt alle DOM-Referenzen neu und verwirft Dirty-Caches (z. B. nach DOM-Neuaufbau). */
  refreshDomRefs(): void {
    this.bindDomRefs();
    this.minimapCtx = (this.minimapCanvas as any)?.getContext?.('2d') ?? null;
    this.resetDirtyState();
    if (this.minimapContainer) {
      this.applyMinimapPosition();
      this.minimapContainer.style.display = this.isMinimapEnabled ? 'flex' : 'none';
    }
  }

  constructor(scene: any, player: any, missionSystem: any) {
    this.scene = scene;
    this.player = player;
    this.missionSystem = missionSystem;

    // Expeditions- & Fortschritts-Modal
    this.missionsModal = new MissionsProgressModal(scene, player, missionSystem, scene.baseSystem);

    // Driller-Cockpit & Fracht-Modal
    this.drillerModal = new DrillerMenuModal(scene, player, scene.baseSystem);

    // Bergmann-Buch (Schacht-Logbuch & Kompendium)
    this.minerBookModal = new MinerBookModal(scene, player);
    this.tabletAppsModal = new TabletAppsModal(scene, player, scene.baseSystem);

    // Minen-Karte & Navigation Modal
    this.mapModal = new MapModal(scene, player, scene.baseSystem, this);
    this.pauseMenuModal = new PauseMenuModal(this);
    this.offlineReportModal = new OfflineReportModal(scene);
    this.activeWaypoint = null;

    // DOM-Referenzen einmalig cachen (bei DOM-Neuaufbau über refreshDomRefs() aktualisierbar)
    this.bindDomRefs();

    if (this.mailIndicatorBtn) {
      this._bindProp(this.mailIndicatorBtn, 'onclick', (e: MouseEvent) => {
        e.stopPropagation();
        this.mailIndicatorBtn?.blur?.();
        soundFx.playClick?.();
        const modal = this.missionsModal || this.scene?.missionsProgressModal || this.scene?.missionsModal;
        if (modal && modal.open) {
          modal.open('missions');
        }
      });
    }
    if (this.marsColonyBtn) {
      this._bindProp(this.marsColonyBtn, 'onclick', (e: MouseEvent) => {
        e.stopPropagation();
        this.marsColonyBtn?.blur?.();
        if (document.body.classList.contains('hud-layout-editing') || this.scene?.inStartScreen) return;
        soundFx.playClick?.();
        this.scene?.baseSystem?.openMarsColonyModal?.();
      });
    }
    const levelTrigger = document.getElementById('hud-level-trigger');
    if (levelTrigger) {
      this._bindProp(levelTrigger, 'onclick', (e: MouseEvent) => {
        e.stopPropagation();
        if (document.body.classList.contains('hud-layout-editing') || this.scene?.inStartScreen) return;
        soundFx.playClick?.();
        const modal = this.missionsModal || this.scene?.missionsProgressModal || this.scene?.missionsModal;
        if (modal && modal.open) {
          modal.open('levels');
        }
      });
    }
    if (this.rescueFab) {
      let lastRescueTrigger = 0;
      const openRescue = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const now = Date.now();
        if (now - lastRescueTrigger < 300) return;
        lastRescueTrigger = now;
        const sig = this.scene?.baseSystem?.getVeinLinkSignal?.();
        if (sig && sig.connected === false && this.tabletAppsModal?.open) {
          this.tabletAppsModal.open('sos');
          return;
        }
        if (this.scene.rescueModal) {
          this.scene.rescueModal.open();
        }
      };
      ['pointerdown', 'touchstart', 'click'].forEach(evt => {
        this._listen(this.rescueFab, evt, openRescue as EventListener, { passive: false });
      });
    }

    const bindActionBtn = (btn: Element | null, action: () => void) => {
      if (!btn) return;
      let lastTrigger = 0;
      const trigger = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const now = Date.now();
        if (now - lastTrigger < 300) return;
        lastTrigger = now;
        action();
      };
      ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(evt => this._listen(btn, evt, trigger as EventListener, { passive: false }));
    };

    // Seismik-Puls 1-Tipp Button binden
    if (this.btnSeismicPing) {
      let lastPingClick = 0;
      const onPing = (e: Event) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const now = Date.now();
        if (now - lastPingClick < 220) return;
        lastPingClick = now;
        this.scene?.triggerSeismicPing?.();
      };
      ['pointerdown', 'touchstart', 'click'].forEach(evt => {
        this._listen(this.btnSeismicPing, evt, onPing as EventListener, { passive: false });
      });
    }

    // Toggle Action FAB Speed Dial
    if (this.btnActionMain && this.actionFabContainer) {
      let handledPointerDownAt = 0;
      const toggleFab = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const now = Date.now();
        if (e.type === 'pointerdown') {
          handledPointerDownAt = now;
        } else if (e.type === 'click') {
          // Nach einem pointerdown niemals durch den verzögerten click erneut umschalten
          // (auch bei langsamen Touch-Taps > 200ms). Tastatur-Enter/Space sendet nur click.
          if (now - handledPointerDownAt < 800) return;
        } else {
          // touchstart/mousedown nur blockieren, damit der Canvas keinen Joystick startet
          return;
        }
        const willOpen = !this.actionFabContainer?.classList.contains('open');
        this.actionFabContainer?.classList.toggle('open');
        if (!willOpen) {
          notifyModalClosed();
        }
      };
      ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(evt => this._listen(this.btnActionMain, evt, toggleFab as EventListener, { passive: false }));

      this._onWindowClick = (e: MouseEvent) => {
        if (this.actionFabContainer?.classList.contains('open')) {
          if (!this.actionFabContainer.contains(e.target as Node)) {
            this.actionFabContainer.classList.remove('open');
            notifyModalClosed();
          }
        }
      };
      if (typeof window !== 'undefined') {
        this._listen(window, 'click', this._onWindowClick as EventListener);
      }
    }

    // Action-Items binden
    const triggerDynamite = () => {
      if (this.scene.useDynamite?.() && this.actionFabContainer) {
        this.actionFabContainer.classList.remove('open');
      }
    };
    bindActionBtn(this.btnDynamite, triggerDynamite);
    bindActionBtn(this.btnFuel, () => this.player?.useFuelCanister());
    bindActionBtn(this.btnRepair, () => this.player?.useRepairKit());
    bindActionBtn(this.btnActionPneumatic, () => this.scene.baseSystem?.buildPneumaticStationAtPlayer?.());
    bindActionBtn(this.btnActionGeothermal, () => this.scene.baseSystem?.buildGeothermalStationAtPlayer?.());

    // Detonator-Aktionsbutton unten rechts (Fernzündung)
    this.btnActionDetonate = document.getElementById('btn-action-detonate');
    this.badgeActionDetonate = document.getElementById('badge-action-detonate');
    bindActionBtn(this.btnActionDetonate, () => this.scene.detonateAllTnt?.());

    // Klick auf Text-Labels löst ebenfalls aus
    const rowDyn = document.getElementById('row-action-dynamite')?.querySelector('.fab-label');
    if (rowDyn) bindActionBtn(rowDyn, triggerDynamite);
    const rowFuel = document.getElementById('row-action-fuel')?.querySelector('.fab-label');
    if (rowFuel) bindActionBtn(rowFuel, () => this.player?.useFuelCanister());
    const rowRep = document.getElementById('row-action-repair')?.querySelector('.fab-label');
    if (rowRep) bindActionBtn(rowRep, () => this.player?.useRepairKit());
    if (this.labelActionPneumatic) bindActionBtn(this.labelActionPneumatic, () => this.scene.baseSystem?.buildPneumaticStationAtPlayer?.());
    // VEIN-Link Funk-Repeater montieren (Button + Text-Label)
    const triggerRepeater = () => {
      if (this.scene?.baseSystem?.buildRepeaterAtPlayer) {
        this.scene.baseSystem.buildRepeaterAtPlayer();
        if (this.actionFabContainer) this.actionFabContainer.classList.remove('open');
      }
    };
    bindActionBtn(this.btnActionRepeater, triggerRepeater);
    if (this.rowRepeaterLabel) bindActionBtn(this.rowRepeaterLabel, triggerRepeater);

    if (this.labelActionGeothermal) bindActionBtn(this.labelActionGeothermal, () => this.scene.baseSystem?.buildGeothermalStationAtPlayer?.());

    // Toast- und Alarm-Tracking (Point of No Return & Abfahrt mit zu wenig Tank)
    // _suppressInitialFuelWarn unterdrückt die Warnung beim ersten Update nach dem Laden,
    // da der Spieler ggf. schon unter Tage geladen wird und die Warnung sonst sofort käme.
    this.warnedPointOfNoReturn = false;
    this.warnedLowFuelOnEntry = false;
    this._suppressInitialFuelWarn = true;

    // Oberes linkes Bohrer-Status-Widget (Tank, Hülle, Fracht) als ein einheitliches klick-/tippbares Element
    let lastDrillerModalOpen = 0;
    const handleOpenDriller = (e: Event) => {
      if (e) {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
      }
      const now = Date.now();
      if (now - lastDrillerModalOpen < 300) return;
      lastDrillerModalOpen = now;

      soundFx.playClick();
      this.openDrillerModal('cargo');
    };

    if (this.cardGauges) {
      this.cardGauges.style.cursor = 'pointer';
      ['pointerdown', 'touchstart', 'click'].forEach((evt) => {
        this._listen(this.cardGauges, evt, handleOpenDriller as EventListener, { passive: false });
      });
      const onCardKeyDown = (e: KeyboardEvent) => {
        if (!isActivationKey(e.key) || e.repeat) return;
        e.preventDefault();
        handleOpenDriller(e);
      };
      this._listen(this.cardGauges, 'keydown', onCardKeyDown as EventListener);
    }

    // Event aus dem Spiel (z. B. Klick/Touch auf den Driller)
    this.scene.events.on('open_driller_menu', (tab?: string) => {
      const now = Date.now();
      if (now - lastDrillerModalOpen < 300) return;
      lastDrillerModalOpen = now;
      this.openDrillerModal(tab || 'cargo');
    });

    // Einheitlicher notify-Bridge: alle events.emit('notify', text)-Meldungen als Toast anzeigen
    this._onNotify = (message: string) => {
      if (typeof message !== 'string') return;
      const text = message.trim();
      if (!text) return;
      this.showToast(text, inferNotifyToastType(text), 3500);
    };
    this.scene?.events?.on?.('notify', this._onNotify);

    // Mission Tracker
    if (this.missionTrackerEl) {
      this._bindProp(this.missionTrackerEl, 'onclick', () => {
        if (!this.missionsModal.baseSystem && this.scene.baseSystem) {
          this.missionsModal.baseSystem = this.scene.baseSystem;
        }
        this.missionsModal.open('active');
      });
    }

    if (this.recallBtn) {
      this._bindProp(this.recallBtn, 'onclick', () => {
        this.player.teleportToSurface();
      });
    }

    if (this.pauseBtn) {
      if (this.pauseBtn._veinPauseHandler) {
        const oldHandler = this.pauseBtn._veinPauseHandler;
        ['pointerdown', 'click'].forEach((evt) => {
          this.pauseBtn?.removeEventListener(evt, oldHandler);
        });
      }
      const handlePause = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const now = Date.now();
        if (now - (this.pauseBtn?._lastPauseTrigger || 0) < 250) return;
        if (this.pauseBtn) this.pauseBtn._lastPauseTrigger = now;
        this.togglePauseMenu();
      };
      this.pauseBtn._veinPauseHandler = handlePause;
      this._pauseHandler = handlePause;
      ['pointerdown', 'click'].forEach((evt) => {
        this._listen(this.pauseBtn, evt, handlePause as EventListener, { passive: false });
      });
      this.syncPauseButtonA11y();
      if (typeof MutationObserver !== 'undefined' && document.body) {
        this._bodyClassObserver = new MutationObserver(() => this.syncPauseButtonA11y());
        this._bodyClassObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }
    }

    this.scene.events.on('mission_updated', (info: any) => {
      this.updateMissionWidget(info);
    });

    this.scene.events.on('player_updated', () => {
      this.update(true);
    });

    // Neu entdeckte Steinsorte: Konfetti & Info-Popup anzeigen
    this.scene.events.on('ore_discovered', (oreType: string) => {
      this.showDiscoveryModal(oreType);
    });

    // Neu entdecktes Spezialfeld (Kapsel, Lava, Felsbrocken):
    // Entdeckungen werden im Bergmann-Buch ('Gesteine & Gefahren') erfasst – ohne Unterbrechung des Spielflusses
    this.scene.events.on('special_tile_discovered', (_tileType: string) => {
      // Keine Unterbrechung/kein Modal/kein Pause während des Bohrens
    });

    // Mini-Map Setup
    if (this.minimapCanvas) {
      this.minimapCtx = this.minimapCanvas.getContext('2d');
    }

    // Gespeicherte Minimap-Einstellungen laden
    this.isMinimapEnabled = safeStorageGet('vein_minimap_enabled') !== 'false';
    const savedZoom = Number(safeStorageGet('vein_minimap_zoom')) || 1.0;
    const validZooms = [0.05, 0.1, 0.25, 0.5, 0.7, 1.0];
    this.minimapZoomLevel = validZooms.includes(savedZoom) ? savedZoom : 1.0;
    const savedPos = safeStorageGet('vein_minimap_position') || 'top-left';
    const validPositions = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    this.minimapPosition = validPositions.includes(savedPos) ? savedPos : 'top-left';
    if (this.minimapContainer) {
      this.applyMinimapPosition();
      this.minimapContainer.style.display = this.isMinimapEnabled ? 'flex' : 'none';
      const openMap = (e: Event) => {
        if (e) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
        }
        this.toggleMapModal();
      };
      this._listen(this.minimapContainer, 'click', openMap as EventListener);
      const onMinimapKeyDown = (e: KeyboardEvent) => {
        if (!isActivationKey(e.key) || e.repeat) return;
        openMap(e);
      };
      this._listen(this.minimapContainer, 'keydown', onMinimapKeyDown as EventListener);
    }

    // Schwebender Navigationspfeil unter der Tiefenanzeige
    if (this.navCancelBtn) {
      const cancelNav = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        soundFx.playClick?.();
        this.clearNavigationWaypoint();
      };
      ['pointerdown', 'click'].forEach(evt => {
        this._listen(this.navCancelBtn, evt, cancelNav as EventListener, { passive: false });
      });
    }

    if (this.navArrowBadge) {
      this._listen(this.navArrowBadge, 'click', ((e: MouseEvent) => {
        if (e.target && (e.target as Element).closest('#hud-nav-cancel-btn')) return;
        e.preventDefault();
        e.stopPropagation();
        this.toggleMapModal();
      }) as EventListener);
      const onNavBadgeKeyDown = (e: KeyboardEvent) => {
        if (!isActivationKey(e.key) || e.repeat) return;
        if (e.target && (e.target as Element).closest('#hud-nav-cancel-btn')) return;
        e.preventDefault();
        e.stopPropagation();
        this.toggleMapModal();
      };
      this._listen(this.navArrowBadge, 'keydown', onNavBadgeKeyDown as EventListener);
    }
  }

  syncPauseButtonA11y(): void {
    if (!this.pauseBtn) return;
    const menuOpen = document.body?.classList?.contains('modal-open') || false;
    const label = menuOpen ? 'Menü schließen (ESC / P)' : 'Spielmenü öffnen (ESC / P)';
    if (this.pauseBtn.getAttribute('aria-label') !== label) {
      this.pauseBtn.setAttribute('aria-label', label);
      this.pauseBtn.title = label;
    }
    document.getElementById('icon-close-state')?.setAttribute('aria-hidden', 'true');
    document.getElementById('icon-pause-state')?.setAttribute('aria-hidden', 'true');
  }

  setMinimapEnabled(enabled: boolean): void {
    this.isMinimapEnabled = !!enabled;
    safeStorageSet('vein_minimap_enabled', this.isMinimapEnabled ? 'true' : 'false');
    if (this.minimapContainer) {
      this.minimapContainer.style.display = this.isMinimapEnabled ? 'flex' : 'none';
    }
    if (this.isMinimapEnabled) {
      this.updateMinimap();
    }
  }

  setMinimapZoom(zoom: number | string): void {
    const validZooms = [0.05, 0.1, 0.25, 0.5, 0.7, 1.0];
    const val = Number(zoom);
    this.minimapZoomLevel = validZooms.includes(val) ? val : 1.0;
    safeStorageSet('vein_minimap_zoom', String(this.minimapZoomLevel));
    this.updateMinimap();
  }

  applyMinimapPosition(): void {
    if (!this.minimapContainer) return;
    this.minimapContainer.classList.remove('pos-top-left', 'pos-top-right', 'pos-bottom-left', 'pos-bottom-right');
    this.minimapContainer.classList.add(`pos-${this.minimapPosition || 'top-left'}`);
  }

  setMinimapPosition(pos: string): void {
    const validPositions = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    this.minimapPosition = validPositions.includes(pos) ? pos : 'top-left';
    safeStorageSet('vein_minimap_position', this.minimapPosition);
    this.applyMinimapPosition();
  }

  formatStatFraction(current: number | string, max: number | string): string {
    // Aus Spielständen/Import stammende Werte können nicht-numerisch oder feindliche Strings sein: auf endliche Zahlen umwandeln.
    const safeCurrent = toSafeNumber(current, 0, 0, Number.MAX_SAFE_INTEGER);
    const safeMax = toSafeNumber(max, 0, 0, Number.MAX_SAFE_INTEGER);
    return `<span class="hud-num-val">${escapeHtml(safeCurrent)}</span><span class="hud-stat-slash">/</span><span class="hud-num-val">${escapeHtml(safeMax)}</span>`;
  }

  setNavigationWaypoint(wp: NavigationWaypoint | null): void {
    this.activeWaypoint = wp ? { ...wp } : null;
    if (this.mapModal) {
      this.mapModal.activeWaypoint = this.activeWaypoint;
    }
    this.updateNavigationArrow();
  }

  private _setNavArrowDisplay(display: string): void {
    if (!this.navArrowBadge) return;
    if (this._lastNavArrowDisplay === display) return;
    this.navArrowBadge.style.display = display;
    this._lastNavArrowDisplay = display;
  }

  clearNavigationWaypoint() {
    this.activeWaypoint = null;
    if (this.mapModal) {
      this.mapModal.activeWaypoint = null;
    }
    this._setNavArrowDisplay('none');
  }

  toggleMapModal() {
    if (!this.mapModal) return;
    if (this.scene && this.scene.baseSystem) {
      this.mapModal.baseSystem = this.scene.baseSystem;
    }
    if (this.scene && this.scene.player) {
      this.mapModal.player = this.scene.player;
    }
    this.mapModal.toggle();
  }

  updateMinimap() {
    if (!this.isMinimapEnabled) return;
    if (!this.minimapCanvas || !this.minimapCtx || !this.player) return;
    if (document.body.classList.contains('modal-open') || document.body.classList.contains('discovery-modal-open')) return;

    const now = Date.now();
    if (now - (this._lastMinimapDraw || 0) < 150) return;

    const pGx = Math.round(this.player.gx || 20);
    const pGy = Math.round(this.player.gy || 0);
    const destroyedTiles = this.scene?.gridSystem?.destroyedTiles;
    const destroyedCount = destroyedTiles ? destroyedTiles.size : 0;
    const stations: any[] = this.scene?.baseSystem?.subsurfaceStations || [];
    const wp = this.activeWaypoint;
    const zoomMult = this.minimapZoomLevel || 1.0;
    const planet = this.scene?.currentPlanet || 'earth';
    const sig = this.scene?.baseSystem?.getVeinLinkSignal
      ? this.scene.baseSystem.getVeinLinkSignal()
      : { connected: true, bars: 4, minDist: 0, range: 65 };
    const hasSignal = sig.connected !== false;
    const minimapKey = `${planet}|${hasSignal ? 1 : 0}|${pGx}|${pGy}|${destroyedCount}|${stations.length}|${wp ? `${wp.gx},${wp.gy}` : ''}|${zoomMult}`;
    if (minimapKey === this._lastMinimapKey) return;

    this._lastMinimapDraw = now;
    this._lastMinimapKey = minimapKey;

    try {

    const ctx = this.minimapCtx;
    const w = 136;
    const h = 84;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.minimapCanvas.width !== Math.round(w * dpr) || this.minimapCanvas.height !== Math.round(h * dpr)) {
      this.minimapCanvas.width = Math.round(w * dpr);
      this.minimapCanvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Ohne Funk-Empfang (VEIN-Link / ARES-Link): Mini-Map offline anzeigen
    if (!hasSignal) {
      ctx.fillStyle = '#0d1015';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
      for (let sy = 4; sy < h; sy += 6) {
        ctx.fillRect(0, sy, w, 1);
      }
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('KEIN EMPFANG', w / 2, h / 2 - 6);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 8.5px monospace';
      ctx.fillText('REPEATER NÖTIG', w / 2, h / 2 + 8);
      ctx.restore();
      return;
    }

    // Hintergrund
    ctx.fillStyle = '#121417';
    ctx.fillRect(0, 0, w, h);

    const scale = 3.5 * zoomMult;
    const cx = w / 2;
    const cy = h / 2;
    const panX = cx - pGx * scale;
    const panY = cy - pGy * scale;

    const maxDistX = Math.ceil(w / (2 * scale)) + 6;
    const maxDistY = Math.ceil(h / (2 * scale)) + 6;

    // Erdoberfläche & Himmel (gy < 0)
    const surfaceY = panY + 0 * scale;
    if (surfaceY > 0) {
      ctx.fillStyle = '#0a192f';
      ctx.fillRect(0, 0, w, surfaceY);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, surfaceY);
      ctx.lineTo(w, surfaceY);
      ctx.stroke();
    }

    // Gegrabene Stollen & Schächte: O(sichtbares Minimap-Fenster) statt O(gesamte Mine)
    ctx.fillStyle = '#22262C';
    const tileW = Math.max(1.1, scale);
    const tileH = Math.max(1.1, scale);
    if (destroyedTiles && destroyedTiles.size > 0) {
      const minGx = pGx - maxDistX;
      const maxGx = pGx + maxDistX;
      const minGy = Math.max(0, pGy - maxDistY);
      const maxGy = pGy + maxDistY;
      for (let gy = minGy; gy <= maxGy; gy++) {
        const sy = panY + gy * scale;
        for (let gx = minGx; gx <= maxGx; gx++) {
          if (!destroyedTiles.has(`${gx},${gy}`)) continue;
          ctx.fillRect(panX + gx * scale, sy, tileW, tileH);
        }
      }
    }

    // Fester Schachteinstieg (gx: 19..20, gy: 0)
    ctx.fillStyle = '#2A2F37';
    for (let egx = 19; egx <= 20; egx++) {
      if (Math.abs(egx - pGx) <= maxDistX && Math.abs(0 - pGy) <= maxDistY) {
        const sx = panX + egx * scale;
        const sy = panY + 0 * scale;
        ctx.fillRect(sx, sy, tileW, tileH);
      }
    }

    // Untertage-Stationen (Tankanlagen / Erzförderung / VEIN-Link Repeater)
    stations.forEach((st: any) => {
      const sx = panX + st.gx * scale;
      const sy = panY + st.gy * scale;
      if (sx >= -6 && sx <= w + 6 && sy >= -6 && sy <= h + 6) {
        ctx.fillStyle = st.type === 'repeater'
          ? '#22d3ee'
          : ((st.type === 'fuel' || st.type === 'geothermal') ? '#f59e0b' : '#38bdf8');
        ctx.beginPath();
        ctx.arc(sx + scale / 2, sy + scale / 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Schachteinstieg Markierung (20, 0)
    const entX = panX + 20 * scale;
    const entY = panY + 0 * scale;
    if (entX >= -6 && entX <= w + 6 && entY >= -6 && entY <= h + 6) {
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(entX + scale / 2, entY + scale / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Aktives Navigationsziel (als dezenter Punkt, OHNE Pfeile oder Rand-Indikatoren)
    if (this.activeWaypoint) {
      const wx = panX + this.activeWaypoint.gx * scale + scale / 2;
      const wy = panY + this.activeWaypoint.gy * scale + scale / 2;
      if (wx >= 4 && wx <= w - 4 && wy >= 4 && wy <= h - 4) {
        ctx.fillStyle = '#10b981';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(wx, wy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Bohrfahrzeug zentriert (reiner gelber Punkt passend zur Bohrerfarbe, OHNE Radar-Ping oder Wellen)
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.restore();
    } catch (e) {
      // Canvas-Fehler abfangen um Tab-Crashes zu verhindern
      console.warn('Minimap render error:', e);
    }
  }

  updateNavigationArrow() {
    if (!this.navArrowBadge || !this.navArrowIcon || !this.navText) return;

    if (!this.activeWaypoint || !this.player) {
      this._setNavArrowDisplay('none');
      return;
    }

    if (document.body.classList.contains('modal-open') || document.body.classList.contains('discovery-modal-open')) {
      this._setNavArrowDisplay('none');
      return;
    }

    const sig = this.scene?.baseSystem?.getVeinLinkSignal
      ? this.scene.baseSystem.getVeinLinkSignal()
      : { connected: true };
    if (sig.connected === false) {
      this._setNavArrowDisplay('none');
      return;
    }

    this._setNavArrowDisplay('inline-flex');

    const pX = this.player.sprite ? this.player.sprite.x : (this.player.gx * 32 + 16);
    const pY = this.player.sprite ? this.player.sprite.y : (this.player.gy * 32 + 16);
    const tX = this.activeWaypoint.gx * 32 + 16;
    const tY = this.activeWaypoint.gy * 32 + 16;

    const dx = tX - pX;
    const dy = tY - pY;
    const distBlocksExact = Math.hypot(dx, dy) / 32;
    const distBlocks = Math.round(distBlocksExact);
    const distMeters = Math.round(distBlocks * 1.5);

    // Ziel automatisch erreichen & Navigation beenden, sobald <= 3 Blöcke entfernt
    if (distBlocksExact <= 3) {
      const targetName = this.activeWaypoint?.name;
      this.clearNavigationWaypoint();
      soundFx.playPurchase?.();
      haptics.tap();
      this.showToast(targetName ? `Ziel erreicht: ${targetName}` : 'Ziel erreicht', 'success');
      return;
    }

    const angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
    const rot = angleDeg + 90;
    const rotStr = `rotate(${rot}deg)`;
    if (this._lastNavArrowIconRot !== rotStr) {
      this._lastNavArrowIconRot = rotStr;
      this.navArrowIcon.style.transform = rotStr;
    }
    const navTextStr = `${distMeters}m`;
    if (this._lastNavText !== navTextStr) {
      this._lastNavText = navTextStr;
      this.navText.textContent = navTextStr;
    }
  }

  openDrillerModal(tab = 'cargo') {
    soundFx.stopAllLoops?.();
    if (this.scene && this.scene.baseSystem) {
      this.drillerModal.baseSystem = this.scene.baseSystem;
    }
    if (this.scene && this.scene.player) {
      this.drillerModal.player = this.scene.player;
    }
    this.drillerModal.open(tab);
  }

  showToast(message: string, type: ToastType = 'info', duration = 3500): void {
    toastManager.showToast(message, type, duration);
  }

  showDiscoveryModal(oreType: string): void {
    this.offlineReportModal.showDiscoveryModal(oreType);
  }

  updateMissionWidget(info: any): void {
    if (!info) {
      if (this.missionTitle) this.missionTitle.innerText = 'Kein aktiver Auftrag';
      if (this.missionTarget) this.missionTarget.innerText = 'Erkunde tiefere Schichten';
      if (this.missionReward) this.missionReward.innerText = '';
      if (this.missionStatus) {
        this.missionStatus.innerText = 'Pausiert';
        this.missionStatus.style.color = '#94a3b8';
      }
      return;
    }
    if (this.missionTitle) this.missionTitle.innerText = info.title;
    if (this.missionTarget) this.missionTarget.innerText = info.targetText;
    if (this.missionReward) this.missionReward.innerText = `+€${info.rewardCash}`;
    if (this.missionStatus) {
      if (info.isCompleted) {
        this.missionStatus.innerText = 'Bereit zur Abgabe!';
        this.missionStatus.style.color = '#10b981';
      } else {
        this.missionStatus.innerText = 'In Arbeit';
        this.missionStatus.style.color = '#FA9549';
      }
    }
  }

  update(_force: boolean | number = false): void {
    // Nach DOM-Neuaufbau hängende Caches erkennen bzw. explizites Force-Update neu rendern.
    if (this.hasDetachedDomRefs()) {
      this.refreshDomRefs();
    } else if (_force) {
      this.resetDirtyState();
    }
    // 1. Statische HUD-Werte (Geld, Fracht, Level) IMMER sofort aktualisieren – auch wenn ein Menü geöffnet oder das Spiel pausiert ist!
    if (this.player) {
      if (this._lastCash !== this.player.cash) {
        const instant = (this._lastCash === undefined || !!this.scene?.isRestoringState);
        this._lastCash = this.player.cash;
        this.animateCashTo(this.player.cash, instant);
      }

      const lvl = this.player.level || 1;
      if (this._lastLevel !== lvl) {
        this._lastLevel = lvl;
        if (this.rankName) this.rankName.textContent = String(lvl);
        if (this.levelRight) this.levelRight.textContent = String(lvl);
      }

      const cargoCount = this.player.cargoCount || (this.player.cargo ? this.player.cargo.length : 0);
      const maxCargo = this.player.maxCargo || 12;

      const cargoStr = this.formatStatFraction(cargoCount, maxCargo);
      if (this._lastCargoStr !== cargoStr) {
        this._lastCargoStr = cargoStr;
        if (this.cargoText) this.cargoText.innerHTML = cargoStr;
      }
      if (this.cargoBar) {
        const cargoPct = maxCargo > 0 ? Math.max(0, Math.min(100, (cargoCount / maxCargo) * 100)) : 0;
        const cwStr = `${cargoPct.toFixed(1)}%`;
        if (this._lastCargoBarW !== cwStr) {
          this._lastCargoBarW = cwStr;
          this.cargoBar.style.width = cwStr;
          this.cargoBar.style.background = cargoPct >= 100 ? '#ef4444' : 'var(--color-cargo)';
        }
      }
    }

    if (this.scene && this.scene.inStartScreen) return;

    // Position & Tiefenstatus
    const currentY = this.player.sprite ? this.player.sprite.y : (this.player.gy * 32 + 16);
    const isAtSurface = this.player.gy < 0 || currentY <= -8;
    const isBelowGround = !isAtSurface && (this.player.gy >= 0 || currentY >= 8);

    // Treibstoff & dynamische Rückkehr-Schwelle (nur 1× pro Frame berechnen statt 2×)
    const maxFuelSafe = Math.max(1, this.player.maxFuel || 60);
    const fuelPercent = Math.max(0, Math.min(100, (this.player.fuel / maxFuelSafe) * 100));
    let returnCostRaw = 0;
    let returnPercent = 0;
    if (typeof this.player.getReturnFuelCost === 'function') {
      returnCostRaw = this.player.getReturnFuelCost();
      returnPercent = Math.min(100, Math.max(0, (returnCostRaw / maxFuelSafe) * 100));
    } else if (typeof this.player.getReturnFuelPercent === 'function') {
      returnPercent = this.player.getReturnFuelPercent();
      returnCostRaw = (returnPercent / 100) * maxFuelSafe;
    }

    // Rückkehr-Schwelle inkl. genau einem 5%-Sicherheitspuffer (ohne Doppel-Pufferung im Pathfinder)
    const safetyBuffer = returnPercent > 0 ? 5.0 : 0;
    const effectiveReturnThreshold = returnPercent > 0 ? Math.min(100, Math.max(0, returnPercent + safetyBuffer)) : 0;

    const reserveWidth = Math.min(fuelPercent, effectiveReturnThreshold);
    const usableWidth = effectiveReturnThreshold > 0 ? Math.max(0, fuelPercent - effectiveReturnThreshold) : fuelPercent;

    if (this.fuelReserveBar) {
      const rwStr = `${reserveWidth.toFixed(1)}%`;
      if (this._lastReserveWidth !== rwStr) {
        this._lastReserveWidth = rwStr;
        this.fuelReserveBar.style.width = rwStr;
      }
    }

    if (this.fuelBar) {
      const uwStr = `${usableWidth.toFixed(1)}%`;
      if (this._lastUsableWidth !== uwStr) {
        this._lastUsableWidth = uwStr;
        this.fuelBar.style.width = uwStr;
      }
    }

    if (this.fuelReturnTrack) {
      const rtStr = `${effectiveReturnThreshold.toFixed(1)}%`;
      if (this._lastReturnTrackWidth !== rtStr) {
        this._lastReturnTrackWidth = rtStr;
        this.fuelReturnTrack.style.width = rtStr;
      }
    }

    const roundedFuelPct = Math.round(fuelPercent);
    if (this.fuelNum) {
      if (this._lastFuel !== roundedFuelPct) {
        this.fuelNum.textContent = String(roundedFuelPct);
        this._lastFuel = roundedFuelPct;
      }
    } else if (this.fuelText) {
      if (this._lastFuel !== roundedFuelPct) {
        this.fuelText.textContent = `${roundedFuelPct}%`;
        this._lastFuel = roundedFuelPct;
      }
    }

    if (this.fuelBarContainer) {
      const curFuel = Math.round(this.player.fuel);
      const maxFuel = Math.round(this.player.maxFuel);
      const roundedReturn = Math.round(effectiveReturnThreshold);
      const fuelPct = Math.round(fuelPercent);
      if (this._lastFuelTitleFuel !== curFuel || this._lastFuelTitleReturn !== roundedReturn) {
        this._lastFuelTitleFuel = curFuel;
        this._lastFuelTitleReturn = roundedReturn;
        const returnCost = Math.round(returnCostRaw);
        const target = this.player.getReturnFuelTarget ? this.player.getReturnFuelTarget() : null;
        const targetLabel = target && !target.isSurface
          ? `Tankanlage (${target.depth || Math.round(target.gy)}m)`
          : 'Basis/Hangar';
        this.fuelBarContainer.title = roundedReturn > 0
          ? `Tank: ${curFuel}/${maxFuel}L (${fuelPct}%) | Notration für Rückweg zu ${targetLabel}: ${returnCost}L (${roundedReturn}%)`
          : `Tank: ${curFuel}/${maxFuel}L (${fuelPct}%)`;
      }
    }

    // Gadget-Zähler aktualisieren (gefundene Gadgets aus Sammelkisten bleiben immer erhalten)
    if (this.player.gadgets) {
      const tntCounts = getDynamiteTierCounts(this.player.gadgets, this.player.researchedTnt || 1);
      const dCount = tntCounts[1] + tntCounts[2] + tntCounts[3] + tntCounts[4] + tntCounts[5];
      const fCount = this.player.gadgets.fuel_canister || 0;
      const rCount = this.player.gadgets.repair_kit || 0;

      if (this.countDynamite && this._lastCountDyn !== dCount) {
        this.countDynamite.textContent = String(dCount);
        this._lastCountDyn = dCount;
        if (this.btnDynamite) this.btnDynamite.classList.toggle('empty', dCount <= 0);
      }
      if (this.countFuel && this._lastCountFuel !== fCount) {
        this.countFuel.textContent = String(fCount);
        this._lastCountFuel = fCount;
        if (this.btnFuel) this.btnFuel.classList.toggle('empty', fCount <= 0);
      }
      if (this.countRepair && this._lastCountRepair !== rCount) {
        this.countRepair.textContent = String(rCount);
        this._lastCountRepair = rCount;
        if (this.btnRepair) this.btnRepair.classList.toggle('empty', rCount <= 0);
      }
    }

    // Action Speed Dial & FAB: Generell NUR unter Tage anzeigen und NUR wenn Items/Aktionen vorhanden sind!
    let nearby: any = null;
    let hasNearbyLookup = false;
    let liveSignal: any = undefined;
    let hasLiveSignal = false;
    if (isBelowGround) {
      const depthMeters = Math.max(0, Math.floor(this.player.depthMeters || this.player.gy || 0));
      const bs = this.scene.baseSystem;
      let tubeCount = 0;
      let fuelCount = 0;

      if (bs) {
        nearby = bs.getNearbyStation(this.player.gx, this.player.gy, 2.5);
        hasNearbyLookup = true;
        tubeCount = bs.getAvailableStationCount ? bs.getAvailableStationCount(this.player, 'tube', depthMeters) : 0;
        fuelCount = bs.getAvailableStationCount ? bs.getAvailableStationCount(this.player, 'fuel', depthMeters) : 0;

        // 1. Erzförderung / Rohrpost
        if (this.labelActionPneumatic) {
          let pneuLabel = 'Erzförderung';
          let pneuBadge = String(tubeCount);
          if (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) {
            const rawOresCount = (this.player.cargo || []).filter((item: any) => !String(item).startsWith('bar_')).length;
            if (rawOresCount > 0) {
              pneuLabel = 'Erze absaugen';
              pneuBadge = String(rawOresCount);
            } else {
              pneuLabel = 'Rohrpost bereit';
              pneuBadge = '0';
            }
          }
          if (this._lastPneumaticLabel !== pneuLabel) {
            this.labelActionPneumatic.textContent = pneuLabel;
            this._lastPneumaticLabel = pneuLabel;
          }
          if (this.badgeActionPneumatic) {
            if (this._lastPneumaticBadge !== pneuBadge) {
              this.badgeActionPneumatic.textContent = pneuBadge;
              this._lastPneumaticBadge = pneuBadge;
            }
            if (this._lastPneumaticBadgeDisplay !== 'flex') {
              this.badgeActionPneumatic.style.display = 'flex';
              this._lastPneumaticBadgeDisplay = 'flex';
            }
          }
          if (this.btnActionPneumatic) {
            const isUsable = (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) || tubeCount > 0;
            if (this._lastPneumaticEmpty !== !isUsable) {
              this.btnActionPneumatic.classList.toggle('empty', !isUsable);
              this._lastPneumaticEmpty = !isUsable;
            }
          }
        }

        // 2. Tankanlage (Untertage-Tankanlage mit mechanischem Tankarm)
        if (this.labelActionGeothermal) {
          let geoLabel = 'Tankanlage';
          let geoBadge = String(fuelCount);
          if (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) {
            const pct = Math.round((this.player.fuel / this.player.maxFuel) * 100);
            geoLabel = `Tankanlage (${pct}%)`;
            geoBadge = pct + '%';
          }
          if (this._lastGeothermalLabel !== geoLabel) {
            this.labelActionGeothermal.textContent = geoLabel;
            this._lastGeothermalLabel = geoLabel;
          }
          if (this.badgeActionGeothermal) {
            if (this._lastGeothermalBadge !== geoBadge) {
              this.badgeActionGeothermal.textContent = geoBadge;
              this._lastGeothermalBadge = geoBadge;
            }
            if (this._lastGeothermalBadgeDisplay !== 'flex') {
              this.badgeActionGeothermal.style.display = 'flex';
              this._lastGeothermalBadgeDisplay = 'flex';
            }
          }
          if (this.btnActionGeothermal) {
            const isUsable = (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) || fuelCount > 0;
            if (this._lastGeothermalEmpty !== !isUsable) {
              this.btnActionGeothermal.classList.toggle('empty', !isUsable);
              this._lastGeothermalEmpty = !isUsable;
            }
          }
        }
      }

      const g = this.player.gadgets || {};
      const rawTubeCount = (g.tube_s1 || 0) + (g.tube_s2 || 0) + (g.tube_s3 || 0);
      const rawFuelCount = (g.fuel_s1 || 0) + (g.fuel_s2 || 0) + (g.fuel_s3 || 0);
      const isGeothermalUsable = Boolean(
        (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) || fuelCount > 0 || rawFuelCount > 0
      );
      const isPneumaticUsable = Boolean(
        (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) || tubeCount > 0 || rawTubeCount > 0
      );
      const tntCountsFab = getDynamiteTierCounts(g, this.player.researchedTnt || 1);
      const dCount = tntCountsFab[1] + tntCountsFab[2] + tntCountsFab[3] + tntCountsFab[4] + tntCountsFab[5];
      const repCount = g.vein_repeater || 0;
      const placedTntCount = (this.scene.placedTnt || []).length;

      // Nur tatsächlich verfügbare Speed-Dial Zeilen anzeigen (keine Spoiler / keine leeren Buttons!)
      if (this.rowActionGeothermal) {
        const display = isGeothermalUsable ? 'flex' : 'none';
        if (this._lastRowGeothermalDisplay !== display) {
          this.rowActionGeothermal.style.display = display;
          this._lastRowGeothermalDisplay = display;
        }
      }
      if (this.rowActionPneumatic) {
        const display = isPneumaticUsable ? 'flex' : 'none';
        if (this._lastRowPneumaticDisplay !== display) {
          this.rowActionPneumatic.style.display = display;
          this._lastRowPneumaticDisplay = display;
        }
      }
      if (this.rowActionRepeater) {
        const display = repCount > 0 ? 'flex' : 'none';
        if (this._lastRowRepeaterDisplay !== display) {
          this.rowActionRepeater.style.display = display;
          this._lastRowRepeaterDisplay = display;
        }
        const sig = this.scene?.baseSystem?.getVeinLinkSignal?.();
        liveSignal = sig;
        hasLiveSignal = true;
        const canPlaceRep = !sig || sig.connected;
        const isMarsLink = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
        const opacity = canPlaceRep ? '1' : '0.45';
        if (this._lastRowRepeaterOpacity !== opacity) {
          this.rowActionRepeater.style.opacity = opacity;
          this._lastRowRepeaterOpacity = opacity;
        }
        const lbl = this.rowRepeaterLabel;
        if (lbl) {
          const lblText = canPlaceRep ? (isMarsLink ? 'ARES-Link Repeater' : 'VEIN-Link Repeater') : 'Repeater (kein Empfang)';
          if (this._lastRowRepeaterLabel !== lblText) {
            lbl.textContent = lblText;
            this._lastRowRepeaterLabel = lblText;
          }
        }
      }
      if (this.badgeActionRepeater) {
        const badgeText = String(repCount);
        if (this._lastBadgeRepeaterText !== badgeText) {
          this.badgeActionRepeater.textContent = badgeText;
          this._lastBadgeRepeaterText = badgeText;
        }
      }
      if (this.rowActionDynamite) {
        const display = dCount > 0 ? 'flex' : 'none';
        if (this._lastRowDynamiteDisplay !== display) {
          this.rowActionDynamite.style.display = display;
          this._lastRowDynamiteDisplay = display;
        }
      }

      // 3. Detonator-Aktionsbutton (erscheint sobald 1+ TNT im Schacht scharf liegt)
      if (this.btnActionDetonate) {
        const display = (placedTntCount > 0 && isBelowGround) ? 'inline-flex' : 'none';
        if (this._lastDetonateDisplay !== display) {
          this.btnActionDetonate.style.display = display;
          this._lastDetonateDisplay = display;
        }
        if (display === 'inline-flex' && this.badgeActionDetonate) {
          const badgeText = String(placedTntCount);
          if (this._lastDetonateBadgeText !== badgeText) {
            this.badgeActionDetonate.textContent = badgeText;
            this._lastDetonateBadgeText = badgeText;
          }
        }
      }

      // Unter Tage ist die Aktionsleiste unten rechts immer sichtbar (für den Seismik-Puls);
      // der Werkzeug-Button erscheint immer, sobald eine platzierbare Ausrüstung vorhanden ist (unabhängig vom VEIN-Link-Empfang).
      const hasAnyFabAction = isGeothermalUsable || isPneumaticUsable || repCount > 0 || dCount > 0 || placedTntCount > 0;
      if (this.actionFabContainer && this.actionFabContainer.style.display !== 'flex') {
        this.actionFabContainer.style.display = 'flex';
      }
      if (this.btnActionMain) {
        const mainDisplay = hasAnyFabAction ? 'flex' : 'none';
        if (this.btnActionMain.style.display !== mainDisplay) {
          this.btnActionMain.style.display = mainDisplay;
          if (!hasAnyFabAction && this.actionFabContainer) {
            this.actionFabContainer.classList.remove('open');
          }
        }
      }

      // Seismik-Puls / Singularitätskanone (UFO) Button & Ladebalken aktualisieren
      if (this.btnSeismicPing) {
        const isUfoMode = !!this.player?.alienDrillerActive;
        if (this._lastSeismicUfoMode !== isUfoMode) {
          this._lastSeismicUfoMode = isUfoMode;
          this.btnSeismicPing.classList.toggle('is-singularity', isUfoMode);
          const iconSvg = document.getElementById('icon-seismic-ping');
          if (isUfoMode) {
            this.btnSeismicPing.setAttribute('aria-label', 'Singularitätskanone abfeuern');
            this.btnSeismicPing.title = 'Singularitätskanone (Q): Lädt eine Singularität auf und feuert 200 Blöcke weit in Laser-Breite';
            this.btnSeismicPing.style.borderColor = '';
            this.btnSeismicPing.style.boxShadow = '';
            this.btnSeismicPing.style.color = '';
            if (iconSvg) {
              // Montiertes Sci-Fi-Lasergeschütz (ohne Handgriff) in currentColor
              iconSvg.innerHTML = '<rect x="2.5" y="8" width="8.5" height="8" rx="1.6" fill="currentColor"></rect><rect x="11" y="9.8" width="6.2" height="4.4" rx="0.8" fill="currentColor"></rect><path d="M13.5 7.2v9.6M16.2 8.4v7.2M19 12h3.2M19.8 9.2l1.8-1M19.8 14.8l1.8 1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path>';
            }
          } else {
            this.btnSeismicPing.setAttribute('aria-label', 'Seismik-Puls auslösen');
            this.btnSeismicPing.title = 'Seismik-Puls (Q): Lässt Erze, Kapseln & Geoden +3 Kacheln weiter kurz aufblitzen';
            this.btnSeismicPing.style.borderColor = '';
            this.btnSeismicPing.style.boxShadow = '';
            this.btnSeismicPing.style.color = '';
            if (iconSvg) {
              iconSvg.innerHTML = '<circle cx="12" cy="12" r="2"></circle><path d="M16.24 7.76a6 6 0 0 1 0 8.49"></path><path d="M7.76 16.24a6 6 0 0 1 0-8.49"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path><path d="M4.93 19.07a10 10 0 0 1 0-14.14"></path>';
            }
          }
        }
        const totalMs = isUfoMode ? 12000 : 20000;
        const remMs = Math.max(0, (this.scene?._seismicCooldownUntil || 0) - Date.now());
        const isCooling = remMs > 0;
        const fillPct = isCooling ? Math.max(0, Math.min(100, Math.round(((totalMs - remMs) / totalMs) * 100))) : 0;
        if (this._lastSeismicCooling !== isCooling || this._lastSeismicFillPct !== fillPct) {
          this._lastSeismicCooling = isCooling;
          this._lastSeismicFillPct = fillPct;
          this.btnSeismicPing.classList.toggle('is-cooling', isCooling);
          if (this.seismicCooldownFill) {
            this.seismicCooldownFill.style.height = `${fillPct}%`;
          }
        }
      }

      // Bei der allerersten Verfügbarkeit des Aktions-Buttons ein einmaliges Erklär-Popup zeigen
      if (hasAnyFabAction && !this._actionFabIntroShown) {
        const alreadySeen = safeStorageGet('vein_seen_action_fab_intro') === 'true';
        if (alreadySeen) {
          this._actionFabIntroShown = true;
        } else if (
          !document.body.classList.contains('modal-open') &&
          !document.body.classList.contains('discovery-modal-open') &&
          !document.body.classList.contains('tutorial-open')
        ) {
          this._actionFabIntroShown = true;
          safeStorageSet('vein_seen_action_fab_intro', 'true');
          this.showActionFabIntroPopup({
            hasDynamite: dCount > 0,
            hasRepeater: repCount > 0,
            hasFuelStation: isGeothermalUsable,
            hasTubeStation: isPneumaticUsable
          });
        }
      }
    } else {
      // Nicht unter Tage -> FAB und Detonator ausblenden
      if (this.actionFabContainer && this.actionFabContainer.style.display !== 'none') {
        this.actionFabContainer.style.display = 'none';
        this.actionFabContainer.classList.remove('open');
      }
      if (this.btnActionDetonate && this._lastDetonateDisplay !== 'none') {
        this.btnActionDetonate.style.display = 'none';
        this._lastDetonateDisplay = 'none';
      }
    }

    // Rückkehr-Status (Kritisch: aktueller Tank erreicht die Rückkehr-Schwelle inkl. Puffer - außerhalb von Tankstellen)
    const isMarsHud = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    const isAtHangar = isAtSurface && (isMarsHud ? (this.player.gx >= 23 && this.player.gx <= 27) : (this.player.gx >= 13 && this.player.gx <= 17));
    const nearbyStation = (!isAtSurface && this.scene?.baseSystem?.getNearbyStation)
      ? (hasNearbyLookup ? nearby : this.scene.baseSystem.getNearbyStation(this.player.gx, this.player.gy, 2.5))
      : null;
    const isAtUndergroundFuel = nearbyStation && (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal') && (nearbyStation.isBuilt !== false);
    const isAtRefuelStation = isAtHangar || isAtUndergroundFuel;
    const isReturnCritical = !isAtRefuelStation && returnPercent > 2 && fuelPercent <= effectiveReturnThreshold;

    // Tankwarnung: NUR wenn der Tank tatsächlich niedrig ist (<= 15%), NICHT bei Rückkehrschwelle!
    const isFuelLow = fuelPercent <= 15;
    if (this._lastFuelWarning !== isFuelLow) {
      this._lastFuelWarning = isFuelLow;
      if (isFuelLow) {
        this.cardGauges?.classList.add('fuel-warning');
        if (this.srStatus) this.srStatus.textContent = `Tank niedrig (${Math.round(fuelPercent)}%).`;
      } else {
        this.cardGauges?.classList.remove('fuel-warning');
      }
    }

    // Live VEIN-Link Signal-Anzeige im HUD (unter Tage sichtbar)
    if (this.hudSignalMeter && this.scene?.baseSystem?.getVeinLinkSignal) {
      if (isBelowGround) {
        const sig = hasLiveSignal ? liveSignal : this.scene.baseSystem.getVeinLinkSignal();
        const linkBrand = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars' ? 'ARES-Link' : 'VEIN-Link';
        const sigKey = `${linkBrand}|${sig.connected ? 1 : 0}|${sig.bars}|${sig.sourceLabel}|${sig.minDist}`;
        if (this.hudSignalMeter.style.display !== 'inline-flex') {
          this.hudSignalMeter.style.display = 'inline-flex';
        }
        const prevConnected = (this as any)._lastVeinLinkConnected as boolean | undefined;
        if (prevConnected !== undefined && prevConnected !== !!sig.connected) {
          soundFx.playRadioSquawk?.(!!sig.connected);
          this._lastMailCheck = 0;
        }
        (this as any)._lastVeinLinkConnected = !!sig.connected;
        if (this._lastHudSigKey !== sigKey) {
          this._lastHudSigKey = sigKey;
          this.hudSignalMeter.classList.toggle('offline', !sig.connected);
          const colorCls = sig.bars >= 3 ? 'active-good' : (sig.bars === 2 ? 'active-warn' : 'active-crit');
          this.hudSignalMeter.querySelectorAll('.sig-bar').forEach((barEl, idx) => {
            barEl.classList.remove('active-good', 'active-warn', 'active-crit');
            if (idx < sig.bars) barEl.classList.add(colorCls);
          });
          this.hudSignalMeter.title = sig.connected
            ? `${linkBrand}: ${sig.bars}/4 Balken (${sig.sourceLabel} · ${sig.minDist} m)`
            : `${linkBrand} OFFLINE (${sig.minDist} m) – ${linkBrand} Repeater im Schacht montieren!`;
        }
      } else if (this.hudSignalMeter.style.display !== 'none') {
        this.hudSignalMeter.style.display = 'none';
        (this as any)._lastVeinLinkConnected = true;
      } else {
        (this as any)._lastVeinLinkConnected = true;
      }
    }

    // Adaptive Rückkehr-Warnung (oben rechts, pulsierender roter Button/Badge)
    if (this.returnWarn) {
      if (this._lastReturnWarn !== isReturnCritical) {
        this._lastReturnWarn = isReturnCritical;
        this.returnWarn.style.display = isReturnCritical ? 'inline-flex' : 'none';
        if (isReturnCritical && this.srStatus) {
          this.srStatus.textContent = 'Tankwarnung: Notration erreicht. Bitte umkehren.';
        }
      }
      if (isReturnCritical) {
        const target = this.player.getReturnFuelTarget ? this.player.getReturnFuelTarget() : null;
        const isMarsReturn = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
        const targetLabel = target && !target.isSurface ? `Tankanlage (${target.depth || Math.round(target.gy)}m)` : (isMarsReturn ? 'Exo-Hangar' : 'Basis/Hangar');
        const title = `Notration erreicht! Reicht nur noch bis zum ${targetLabel}.`;
        if (this._lastReturnWarnTitle !== title) {
          this._lastReturnWarnTitle = title;
          this.returnWarn.title = title;
        }
      }
    }

    // Notfall-Rettung läuft ausschließlich über die SOS-App im Tablet (inkl. Funkchip-Übertaktung)
    if (this.rescueFab && this._lastRescueFabDisplay !== 'none') {
      this.rescueFab.style.display = 'none';
      this._lastRescueFabDisplay = 'none';
    }

    // --- Warnung bei kritischem Rückweg unter Tage ---
    if (isAtSurface) {
      this.warnedLowFuelOnEntry = false;
      this.warnedPointOfNoReturn = false;
      this._suppressInitialFuelWarn = false;
    } else if (isBelowGround) {
      // Beim ersten Update nach Spielladen unter Tage: Nur die Einstiegswarnung
      // ("Tank fast leer") still als "gezeigt" markieren. Die Rückkehr-Warnung
      // ("Sofort umkehren") soll weiterhin normal ausgelöst werden.
      if (this._suppressInitialFuelWarn) {
        this._suppressInitialFuelWarn = false;
        this.warnedLowFuelOnEntry = true;
      }

      // Warnung beim Einfahren in den Schacht mit zu wenig Treibstoff (< 50%)
      if (!this.warnedLowFuelOnEntry) {
        this.warnedLowFuelOnEntry = true;
        if (fuelPercent < 50 && this.scene?.interactiveTutorial?.state !== 'active') {
          toastManager.show({
            id: 'tank-warning-entry',
            text: `Achtung: Tank fast leer (${Math.round(fuelPercent)}%)! Vor der Abfahrt auftanken.`,
            duration: 4500,
            sound: 'cockpit'
          });
        }
      }

      if (isReturnCritical && !this.warnedPointOfNoReturn) {
        this.warnedPointOfNoReturn = true;
        const target = this.player.getReturnFuelTarget ? this.player.getReturnFuelTarget() : null;
        const targetName = target && !target.isSurface ? `Tankanlage (${target.depth || Math.round(target.gy)}m)` : 'Basis';
        toastManager.show({
          id: 'tank-warning-return',
          text: `Tankwarnung: Sofort zur ${targetName} umkehren!`,
          duration: 5000,
          sound: 'cockpit'
        });
      } else if (fuelPercent > effectiveReturnThreshold + 5) {
        this.warnedPointOfNoReturn = false;
      }
    }

    // Karosserie / Rumpfintegrität (Reine Prozent-Anzeige)
    const hullPercent = Math.max(0, Math.min(100, (this.player.hull / this.player.maxHull) * 100));
    const roundedHullPct = Math.round(hullPercent);
    if (this.hullNum) {
      if (this._lastHull !== roundedHullPct) {
        this.hullNum.textContent = String(roundedHullPct);
        this._lastHull = roundedHullPct;
      }
    } else if (this.hullText) {
      if (this._lastHull !== roundedHullPct) {
        this.hullText.textContent = `${roundedHullPct}%`;
        this._lastHull = roundedHullPct;
      }
    }

    let hullColor = '#10b981';
    if (hullPercent <= 20) hullColor = '#ef4444';
    else if (hullPercent <= 45) hullColor = '#f59e0b';

    if (this._lastHullColor !== hullColor) {
      this._lastHullColor = hullColor;
      if (this.hullIcon) {
        this.hullIcon.style.color = hullColor;
        if (this.hullIconPath) this.hullIconPath.setAttribute('fill', hullColor);
      }
      if (this.hullBar) this.hullBar.style.background = hullColor;
      if (this.hullText) this.hullText.style.color = '';
    }

    if (this.hullBar) {
      const hwStr = `${hullPercent.toFixed(1)}%`;
      if (this._lastHullBarW !== hwStr) {
        this._lastHullBarW = hwStr;
        this.hullBar.style.width = hwStr;
      }
    }

    if (this.hullCluster) {
      const curHull = Math.round(this.player.hull);
      const maxHull = Math.round(this.player.maxHull);
      const roundedHullPct = Math.round(hullPercent);
      if (this._lastHullTitleHp !== curHull || this._lastHullTitleMax !== maxHull) {
        this._lastHullTitleHp = curHull;
        this._lastHullTitleMax = maxHull;
        this.hullCluster.title = `Driller-Status & Panzerung: ${curHull}/${maxHull} HP (${roundedHullPct}%) - Klick zum Öffnen`;
      }
    }

    const needsHullWarning = hullPercent <= 20;
    if (this._lastHullWarning !== needsHullWarning) {
      this._lastHullWarning = needsHullWarning;
      if (needsHullWarning) this.cardGauges?.classList.add('hull-warning');
      else this.cardGauges?.classList.remove('hull-warning');
    }

    // Fracht (Laderaum)
    const cargoCount = this.player.cargoCount || (this.player.cargo ? this.player.cargo.length : 0);
    const maxCargo = this.player.maxCargo || 12;
    const cargoStr = this.formatStatFraction(cargoCount, maxCargo);
    if (this._lastCargoStr !== cargoStr) {
      this._lastCargoStr = cargoStr;
      if (this.cargoText) this.cargoText.innerHTML = cargoStr;
    }

    // Depot & optionales Basis-Widget (Depot + Fabrik-Gesamtfortschritt)
    const baseSystem = this.scene?.baseSystem;
    const isBaseWidgetVisible = Boolean(
      this.baseStatusWidget && !this.baseStatusWidget.classList?.contains?.('hud-user-hidden')
    );
    if (this.depotText || this.depotBar || isBaseWidgetVisible) {
      const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
      const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
      const depotStr = this.formatStatFraction(depotCount, depotCap);
      const depotColor = (depotCount >= depotCap && depotCap > 0) ? '#f87171' : '#ffffff';
      if (this._lastDepotStr !== depotStr) {
        this._lastDepotStr = depotStr;
        if (this.depotText) {
          this.depotText.innerHTML = depotStr;
          this.depotText.style.color = depotColor;
        }
      }
      const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, (depotCount / depotCap) * 100)) : 0;
      const dwStr = `${depotPct.toFixed(1)}%`;
      const depotBg = depotPct >= 100 ? '#ef4444' : (depotPct >= 85 ? '#f59e0b' : 'var(--color-xp)');
      if (this._lastDepotBarW !== dwStr) {
        this._lastDepotBarW = dwStr;
        if (this.depotBar) {
          this.depotBar.style.width = dwStr;
          this.depotBar.style.background = depotBg;
        }
      }

      if (isBaseWidgetVisible) {
        const baseSig = isBelowGround && baseSystem?.getVeinLinkSignal
          ? (hasLiveSignal ? liveSignal : baseSystem.getVeinLinkSignal())
          : { connected: true };
        const baseOffline = isBelowGround && baseSig?.connected === false;
        const offlineWifiSvg = '<span style="display:inline-flex;align-items:center;justify-content:center;color:#ef4444;" title="Kein Empfang"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg></span>';

        const nextOptDepotStr = baseOffline ? '__OFFLINE__' : depotStr;
        if (this._lastOptDepotStr !== nextOptDepotStr) {
          this._lastOptDepotStr = nextOptDepotStr;
          if (this.optDepotText) {
            this.optDepotText.innerHTML = baseOffline ? offlineWifiSvg : depotStr;
            this.optDepotText.style.color = baseOffline ? '#ef4444' : depotColor;
          }
          if (this.baseStatusWidget) {
            this.baseStatusWidget.title = baseOffline
              ? 'Kein Empfang – Repeater im Schacht setzen'
              : 'Depot-Auslastung & Fabrik-Gesamtfortschritt';
          }
        }
        const nextOptDepotBarW = baseOffline ? '0%' : dwStr;
        if (this._lastOptDepotBarW !== nextOptDepotBarW) {
          this._lastOptDepotBarW = nextOptDepotBarW;
          if (this.optDepotBar) {
            this.optDepotBar.style.width = nextOptDepotBarW;
            this.optDepotBar.style.background = baseOffline ? '#ef4444' : depotBg;
          }
        }

        if (this.optFactoryText || this.optFactoryBar) {
          if (baseOffline) {
            if (this._lastOptFactoryStr !== '__OFFLINE__') {
              this._lastOptFactoryStr = '__OFFLINE__';
              if (this.optFactoryText) {
                this.optFactoryText.innerHTML = offlineWifiSvg;
                this.optFactoryText.style.color = '#ef4444';
              }
            }
            if (this._lastOptFactoryBarW !== '__OFFLINE__') {
              this._lastOptFactoryBarW = '__OFFLINE__';
              if (this.optFactoryBar) {
                this.optFactoryBar.style.width = '0%';
                this.optFactoryBar.style.background = '#ef4444';
              }
            }
          } else {
            const isMars = (this.scene?.currentPlanet || baseSystem?.currentPlanet) === 'mars';
            const fac = isMars ? baseSystem?.marsFactory : baseSystem?.refinery;
            const activeJobs: Array<{ durationMs?: number; remainingMs?: number }> =
              Array.isArray(fac?.queue) ? fac.queue : [];
            let activeDur = 0;
            let activeDone = 0;
            for (const j of activeJobs) {
              const dur = Math.max(0, Number(j?.durationMs) || 0);
              const rem = Math.max(0, Math.min(dur, Number(j?.remainingMs) || 0));
              activeDur += dur;
              activeDone += (dur - rem);
            }
            let facPct: number;
            if (activeJobs.length === 0) {
              facPct = 100;
            } else {
              const completedMs = Math.max(0, Number(fac?.batchCompletedMs) || 0);
              const totalMs = completedMs + activeDur;
              const doneMs = completedMs + activeDone;
              facPct = totalMs > 0
                ? Math.max(0, Math.min(100, Math.round((doneMs / totalMs) * 100)))
                : 100;
            }
            const facStr = `${facPct}%`;
            if (this._lastOptFactoryStr !== facStr) {
              this._lastOptFactoryStr = facStr;
              if (this.optFactoryText) {
                this.optFactoryText.textContent = facStr;
                this.optFactoryText.style.color = facPct >= 100 ? '#34d399' : '#f8fafc';
              }
            }
            const fwStr = `${facPct}%`;
            if (this._lastOptFactoryBarW !== fwStr) {
              this._lastOptFactoryBarW = fwStr;
              if (this.optFactoryBar) {
                this.optFactoryBar.style.width = fwStr;
                this.optFactoryBar.style.background = facPct >= 100 ? '#10b981' : '#FA9549';
              }
            }
          }
        }
      }
    }

    // Koordinaten relativ zum Ausstiegspunkt (0/0, 1 Block = Wert 1)
    if (this.coordX && this.coordY) {
      const curGx = Math.round(this.player.gx);
      const curGy = Math.round(this.player.gy);
      const relX = curGx - 20;
      const relY = curGy === 0 ? 0 : -curGy;

      if (this._lastRelX !== relX) {
        this._lastRelX = relX;
        this.coordX.textContent = String(relX);
      }
      if (this._lastRelY !== relY) {
        this._lastRelY = relY;
        this.coordY.textContent = String(relY);
      }
    }

    // Level (links & rechts, nur bei Änderung)
    const lvl = this.player.level || 1;
    if (this._lastLevel !== lvl) {
      this._lastLevel = lvl;
      if (this.rankName) this.rankName.textContent = String(lvl);
      if (this.levelRight) this.levelRight.textContent = String(lvl);
    }

    // Cash & Tiefe (textContent + Dirty-Check verhindert teure Browser-Reflows)
    if (this._lastCash !== this.player.cash) {
      const instant = (this._lastCash === undefined || !!this.scene?.isRestoringState);
      this._lastCash = this.player.cash;
      this.animateCashTo(this.player.cash, instant);
    }
    if (this._lastDepth !== this.player.depthMeters) {
      this._lastDepth = this.player.depthMeters;
      const dVal = this.player.depthMeters;
      const displayStr = dVal > 0 ? `-${dVal}` : '0';
      if (this.depthVal) {
        this.depthVal.textContent = displayStr;
      } else if (this.depthText) {
        this.depthText.textContent = `${displayStr} m`;
      }
    }

    if (this.drillerModal && this.drillerModal.isOpen && this.drillerModal.syncLiveStats) {
      this.drillerModal.syncLiveStats();
    }

    // Mini-Map & Navigationspfeil aktualisieren
    this.updateMinimap();
    this.updateNavigationArrow();
    this.updateMailIndicator();
    this.updateMarsColonyIndicator();
  }

  updateMarsColonyIndicator() {
    if (!this.marsColonyBtn) return;
    const isMars = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    if (!isMars || this.scene?.inStartScreen) {
      if (this._lastMarsColonyDisplay !== 'none') {
        this._lastMarsColonyDisplay = 'none';
        this.marsColonyBtn.style.display = 'none';
      }
      return;
    }
    if (this._lastMarsColonyDisplay !== 'inline-flex') {
      this._lastMarsColonyDisplay = 'inline-flex';
      this.marsColonyBtn.style.display = 'inline-flex';
    }
    if (this.marsColonyBadge && typeof this.scene?.baseSystem?.getMarsColonyProgress === 'function') {
      const prog = this.scene.baseSystem.getMarsColonyProgress();
      const text = `${prog.doneCount}/${prog.totalCount}`;
      if (this._lastMarsColonyText !== text) {
        this._lastMarsColonyText = text;
        this.marsColonyBadge.textContent = text;
      }
    }
  }

  updateMailIndicator() {
    if (!this.mailIndicatorBtn || !this.mailIndicatorBadge) return;
    if (this.scene?.inStartScreen) {
      if (this._lastMailDisplay !== 'none') {
        this._lastMailDisplay = 'none';
        this.mailIndicatorBtn.style.display = 'none';
      }
      return;
    }
    const sig = this.scene?.baseSystem?.getVeinLinkSignal
      ? this.scene.baseSystem.getVeinLinkSignal()
      : { connected: true };
    if (sig.connected === false) {
      if (this._lastMailDisplay !== 'none') {
        this._lastMailDisplay = 'none';
        this.mailIndicatorBtn.style.display = 'none';
      }
      return;
    }
    const now = Date.now();
    if (now - (this._lastMailCheck || 0) < 350) return;
    this._lastMailCheck = now;

    const modal = this.missionsModal || this.scene?.missionsProgressModal || this.scene?.missionsModal;
    const unread = modal && typeof modal.getUnreadMailCount === 'function'
      ? modal.getUnreadMailCount()
      : 0;

    if (unread > 0) {
      if (this._lastMailDisplay !== 'inline-flex') {
        this._lastMailDisplay = 'inline-flex';
        this.mailIndicatorBtn.style.display = 'inline-flex';
      }
      const badgeText = unread > 99 ? '99+' : String(unread);
      if (this._lastMailBadgeText !== badgeText) {
        this._lastMailBadgeText = badgeText;
        this.mailIndicatorBadge.textContent = badgeText;
      }
    } else if (this._lastMailDisplay !== 'none') {
      this._lastMailDisplay = 'none';
      this.mailIndicatorBtn.style.display = 'none';
    }
  }

  togglePauseMenu() {
    this.pauseMenuModal.togglePauseMenu();
  }

  closePauseMenu() {
    this.pauseMenuModal.closePauseMenu();
  }

  showActionFabIntroPopup(opts: { hasDynamite?: boolean; hasRepeater?: boolean; hasFuelStation?: boolean; hasTubeStation?: boolean } = {}) {
    this.offlineReportModal.showActionFabIntroPopup(opts);
  }

  openPauseMenu() {
    this.pauseMenuModal.openPauseMenu();
  }

  openSettingsView() {
    this.pauseMenuModal.openSettingsView();
  }

  openGuideView(activeTab = 'controls') {
    this.pauseMenuModal.openGuideView(activeTab);
  }

  openAboutView() {
    this.pauseMenuModal.openAboutView();
  }

  openSettingsModal() {
    this.pauseMenuModal.openPauseMenu();
  }

  /**
   * Flüssig hoch-/runterzählender Kontostand im HUD („Rolling Cash Counter“).
   */
  animateCashTo(targetCash: number, instant = false): void {
    if (!this.cashText) return;
    const target = Math.round(Number(targetCash) || 0);
    const fmtEuro = (v: number) => (v < 0 ? `-€${Math.abs(v).toLocaleString('de-DE')}` : `€${v.toLocaleString('de-DE')}`);
    const restColor = target < 0 ? '#f87171' : '';
    if (this._cashAnimRaf) {
      cancelAnimationFrame(this._cashAnimRaf);
      this._cashAnimRaf = null;
    }
    if (instant || typeof this._displayedCash !== 'number') {
      this._displayedCash = target;
      this.cashText.textContent = fmtEuro(target);
      this.cashText.style.color = restColor;
      return;
    }
    const startVal = this._displayedCash;
    const diff = target - startVal;
    if (diff === 0) {
      this.cashText.textContent = fmtEuro(target);
      this.cashText.style.color = restColor;
      return;
    }

    // Kurzes farbliches Aufleuchten bei Einnahme/Ausgabe (bei Schulden dauerhaft rot)
    const flashColor = diff > 0 ? '#4ADE80' : '#FCA5A5';
    this.cashText.style.transition = 'color 0.25s ease';
    this.cashText.style.color = flashColor;
    if (this._cashFlashTimer) clearTimeout(this._cashFlashTimer);
    this._cashFlashTimer = setTimeout(() => {
      if (this.cashText) this.cashText.style.color = restColor;
    }, 360);

    const startTime = performance.now();
    const duration = 340;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = Math.round(startVal + diff * eased);
      this._displayedCash = cur;
      if (this.cashText) {
        this.cashText.textContent = fmtEuro(cur);
      }
      if (t < 1) {
        this._cashAnimRaf = requestAnimationFrame(step);
      } else {
        this._displayedCash = target;
        if (this.cashText) {
          this.cashText.textContent = fmtEuro(target);
          this.cashText.style.color = restColor;
        }
        this._cashAnimRaf = null;
      }
    };
    this._cashAnimRaf = requestAnimationFrame(step);
  }

  showLayerBanner(title: string, subtitle = ''): void {
    this.offlineReportModal.showLayerBanner(title, subtitle);
  }

  showOfflineShiftReport(report: OfflineShiftReport | null): void {
    this.offlineReportModal.showOfflineShiftReport(report);
  }

  destroy(): void {
    if (this._onNotify) {
      this.scene?.events?.off?.('notify', this._onNotify);
      this._onNotify = null;
    }
    if (this._bodyClassObserver) {
      this._bodyClassObserver.disconnect();
      this._bodyClassObserver = null;
    }
    for (const rec of this._domListeners) {
      try {
        const capture = typeof rec.options === 'boolean' ? rec.options : !!rec.options?.capture;
        rec.target.removeEventListener(rec.type, rec.handler, capture);
      } catch (_) {}
    }
    this._domListeners = [];
    for (const { el, prop, handler } of this._domPropertyBindings) {
      try {
        if (el && el[prop] === handler) el[prop] = null;
      } catch (_) {}
    }
    this._domPropertyBindings = [];
    if (this.pauseBtn && this._pauseHandler && this.pauseBtn._veinPauseHandler === this._pauseHandler) {
      this.pauseBtn._veinPauseHandler = undefined;
    }
    this._pauseHandler = null;
    this._onWindowClick = null;
    if (this._cashAnimRaf != null) {
      cancelAnimationFrame(this._cashAnimRaf);
      this._cashAnimRaf = null;
    }
    if (this._cashFlashTimer != null) {
      clearTimeout(this._cashFlashTimer);
      this._cashFlashTimer = null;
    }
    if (this._layerBannerTimer != null) {
      clearTimeout(this._layerBannerTimer);
      this._layerBannerTimer = null;
    }
    this.mapModal?.destroy?.();
  }
}
