import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { MissionsProgressModal } from './MissionsProgressModal.js';
import { DrillerMenuModal } from './DrillerMenuModal.js';
import { MinerBookModal } from './MinerBookModal.js';
import { TabletAppsModal } from './TabletAppsModal.js';
import { notifyModalClosed } from '../core/BaseSystem.js';
import { toastManager, type ToastType } from './ToastManager.js';
import { MapModal } from './MapModal.js';
import { PauseMenuModal } from './PauseMenuModal.js';
import { OfflineReportModal, launchConfetti, type OfflineShiftReport } from './OfflineReportModal.js';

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

  fuelText: HTMLElement | null;
  fuelNum: HTMLElement | null;
  fuelMax: HTMLElement | null;
  fuelBar: HTMLElement | null;
  fuelReserveBar: HTMLElement | null;
  fuelReturnTrack: HTMLElement | null;
  fuelBarContainer: HTMLElement | null;
  hullText: HTMLElement | null;
  hullNum: HTMLElement | null;
  hullMax: HTMLElement | null;
  hullIcon: HTMLElement | null;
  hullBar: HTMLElement | null;
  hullBarContainer: HTMLElement | null;
  hullCluster: HTMLElement | null;
  cargoText: HTMLElement | null;
  cargoNum: HTMLElement | null;
  cargoMax: HTMLElement | null;
  cargoBar: HTMLElement | null;
  depotText: HTMLElement | null;
  depotNum: HTMLElement | null;
  depotMax: HTMLElement | null;
  depotBar: HTMLElement | null;
  depotCluster: HTMLElement | null;
  coordX: HTMLElement | null;
  coordY: HTMLElement | null;
  cashText: HTMLElement | null;
  depthText: HTMLElement | null;
  depthVal: HTMLElement | null;
  recallBtn: HTMLElement | null;
  pauseBtn: PauseButtonEl | null;
  cardGauges: HTMLElement | null;
  rankName: HTMLElement | null;
  levelRight: HTMLElement | null;
  returnWarn: HTMLElement | null;
  rescueFab: HTMLElement | null;
  mailIndicatorBtn: HTMLElement | null;
  mailIndicatorBadge: HTMLElement | null;

  actionFabContainer: HTMLElement | null;
  btnActionMain: HTMLElement | null;
  btnSeismicPing: HTMLElement | null;
  seismicCooldownFill: HTMLElement | null;
  btnActionPneumatic: HTMLElement | null;
  btnActionGeothermal: HTMLElement | null;
  btnActionRepeater: HTMLElement | null;
  labelActionPneumatic: HTMLElement | null;
  labelActionGeothermal: HTMLElement | null;
  badgeActionPneumatic: HTMLElement | null;
  badgeActionGeothermal: HTMLElement | null;
  badgeActionRepeater: HTMLElement | null;
  hudSignalMeter: HTMLElement | null;
  btnDynamite: HTMLElement | null;
  btnFuel: HTMLElement | null;
  btnRepair: HTMLElement | null;
  countDynamite: HTMLElement | null;
  countFuel: HTMLElement | null;
  countRepair: HTMLElement | null;
  btnActionDetonate: HTMLElement | null;
  badgeActionDetonate: HTMLElement | null;

  warnedPointOfNoReturn: boolean;
  warnedLowFuelOnEntry: boolean;
  _suppressInitialFuelWarn: boolean;

  missionTrackerEl: HTMLElement | null;
  missionTitle: HTMLElement | null;
  missionTarget: HTMLElement | null;
  missionReward: HTMLElement | null;
  missionStatus: HTMLElement | null;

  minimapContainer: HTMLElement | null;
  minimapCanvas: HTMLCanvasElement | null;
  minimapCtx: CanvasRenderingContext2D | null = null;
  isMinimapEnabled: boolean;
  minimapZoomLevel: number;
  minimapPosition: string;

  navArrowBadge: HTMLElement | null;
  navArrowIcon: HTMLElement | null;
  navText: HTMLElement | null;
  navCancelBtn: HTMLElement | null;

  _lastMinimapDraw?: number;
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
  isPauseMenuOpen?: boolean;
  devModeUnlocked?: boolean;
  _cashAnimRaf?: number | null;
  _displayedCash?: number;
  _cashFlashTimer?: ReturnType<typeof setTimeout> | null;
  _layerBannerTimer?: ReturnType<typeof setTimeout> | null;
  _onWindowClick: ((e: MouseEvent) => void) | null = null;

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

    // DOM-Referenzen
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
    this.coordX = document.getElementById('hud-coord-x');
    this.coordY = document.getElementById('hud-coord-y');
    this.cashText = document.getElementById('hud-cash');
    this.depthText = document.getElementById('hud-depth');
    this.depthVal = document.getElementById('hud-depth-val');
    this.recallBtn = document.getElementById('btn-recall');
    this.pauseBtn = (document.getElementById('btn-pause') || document.getElementById('btn-settings')) as PauseButtonEl | null;
    this.cardGauges = document.getElementById('card-gauges');
    this.rankName = document.getElementById('hud-rank-name');
    this.levelRight = document.getElementById('hud-level-right');
    this.returnWarn = document.getElementById('hud-return-warn');
    this.rescueFab = document.getElementById('hud-rescue-fab');
    this.mailIndicatorBtn = document.getElementById('hud-mail-indicator');
    this.mailIndicatorBadge = document.getElementById('hud-mail-badge');
    if (this.mailIndicatorBtn) {
      this.mailIndicatorBtn.onclick = (e) => {
        e.stopPropagation();
        soundFx.playClick?.();
        const modal = this.missionsModal || this.scene?.missionsProgressModal || this.scene?.missionsModal;
        if (modal && modal.open) {
          modal.open('missions');
        }
      };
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
        if (this.scene.rescueModal) {
          this.scene.rescueModal.open();
        }
      };
      ['pointerdown', 'touchstart', 'click'].forEach(evt => {
        this.rescueFab?.addEventListener(evt, openRescue, { passive: false });
      });
    }

    // Action FAB & Speed Dial (Ausrüstung & Untertage-Stationen)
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

    // Gadget Buttons
    this.btnDynamite = document.getElementById('btn-gadget-dynamite');
    this.btnFuel = document.getElementById('btn-gadget-fuel');
    this.btnRepair = document.getElementById('btn-gadget-repair');
    this.countDynamite = document.getElementById('gadget-count-dynamite');
    this.countFuel = document.getElementById('gadget-count-fuel');
    this.countRepair = document.getElementById('gadget-count-repair');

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
      ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(evt => btn.addEventListener(evt, trigger, { passive: false }));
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
        this.btnSeismicPing?.addEventListener(evt, onPing, { passive: false });
      });
    }

    // Toggle Action FAB Speed Dial
    if (this.btnActionMain && this.actionFabContainer) {
      let lastToggle = 0;
      const toggleFab = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        const now = Date.now();
        if (now - lastToggle < 200) return;
        lastToggle = now;
        const willOpen = !this.actionFabContainer?.classList.contains('open');
        this.actionFabContainer?.classList.toggle('open');
        if (!willOpen) {
          notifyModalClosed();
        }
      };
      ['pointerdown', 'mousedown', 'touchstart', 'click'].forEach(evt => this.btnActionMain?.addEventListener(evt, toggleFab, { passive: false }));

      this._onWindowClick = (e: MouseEvent) => {
        if (this.actionFabContainer?.classList.contains('open')) {
          if (!this.actionFabContainer.contains(e.target as Node)) {
            this.actionFabContainer.classList.remove('open');
            notifyModalClosed();
          }
        }
      };
      window.addEventListener('click', this._onWindowClick);
    }

    // Action-Items binden
    bindActionBtn(this.btnDynamite, () => this.scene.useDynamite?.());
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
    if (rowDyn) bindActionBtn(rowDyn, () => this.scene.useDynamite?.());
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
    const rowRepeaterLabel = document.getElementById('row-action-repeater')?.querySelector('.fab-label');
    if (rowRepeaterLabel) bindActionBtn(rowRepeaterLabel, triggerRepeater);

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
        this.cardGauges?.addEventListener(evt, handleOpenDriller, { passive: false });
      });
    }

    // Event aus dem Spiel (z. B. Klick/Touch auf den Driller)
    this.scene.events.on('open_driller_menu', (tab?: string) => {
      const now = Date.now();
      if (now - lastDrillerModalOpen < 300) return;
      lastDrillerModalOpen = now;
      this.openDrillerModal(tab || 'cargo');
    });

    // Mission Tracker
    this.missionTrackerEl = document.getElementById('mission-tracker');
    this.missionTitle = document.getElementById('hud-mission-title');
    this.missionTarget = document.getElementById('hud-mission-target');
    this.missionReward = document.getElementById('hud-mission-reward');
    this.missionStatus = document.getElementById('hud-mission-status');

    if (this.missionTrackerEl) {
      this.missionTrackerEl.onclick = () => {
        if (!this.missionsModal.baseSystem && this.scene.baseSystem) {
          this.missionsModal.baseSystem = this.scene.baseSystem;
        }
        this.missionsModal.open('active');
      };
    }

    if (this.recallBtn) {
      this.recallBtn.onclick = () => {
        this.player.teleportToSurface();
      };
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
      ['pointerdown', 'click'].forEach((evt) => {
        this.pauseBtn?.addEventListener(evt, handlePause, { passive: false });
      });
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
    this.minimapContainer = document.getElementById('hud-minimap');
    this.minimapCanvas = document.getElementById('hud-minimap-canvas') as HTMLCanvasElement | null;
    if (this.minimapCanvas) {
      this.minimapCtx = this.minimapCanvas.getContext('2d');
    }

    // Gespeicherte Minimap-Einstellungen laden
    this.isMinimapEnabled = localStorage.getItem('vein_minimap_enabled') !== 'false';
    const savedZoom = Number(localStorage.getItem('vein_minimap_zoom')) || 1.0;
    const validZooms = [0.05, 0.1, 0.25, 0.5, 0.7, 1.0];
    this.minimapZoomLevel = validZooms.includes(savedZoom) ? savedZoom : 1.0;
    const savedPos = localStorage.getItem('vein_minimap_position') || 'top-left';
    const validPositions = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    this.minimapPosition = validPositions.includes(savedPos) ? savedPos : 'top-left';
    if (this.minimapContainer) {
      this.applyMinimapPosition();
      this.minimapContainer.style.display = this.isMinimapEnabled ? 'flex' : 'none';
      const openMap = (e: Event) => {
        if (e) {
          e.preventDefault();
          e.stopPropagation();
        }
        this.toggleMapModal();
      };
      this.minimapContainer.addEventListener('click', openMap);
    }

    // Schwebender Navigationspfeil unter der Tiefenanzeige
    this.navArrowBadge = document.getElementById('hud-nav-arrow-badge');
    this.navArrowIcon = document.getElementById('hud-nav-arrow-icon');
    this.navText = document.getElementById('hud-nav-text');
    this.navCancelBtn = document.getElementById('hud-nav-cancel-btn');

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
        this.navCancelBtn?.addEventListener(evt, cancelNav, { passive: false });
      });
    }

    if (this.navArrowBadge) {
      this.navArrowBadge.addEventListener('click', (e: MouseEvent) => {
        if (e.target && (e.target as Element).closest('#hud-nav-cancel-btn')) return;
        e.preventDefault();
        e.stopPropagation();
        this.toggleMapModal();
      });
    }
  }

  setMinimapEnabled(enabled: boolean): void {
    this.isMinimapEnabled = !!enabled;
    localStorage.setItem('vein_minimap_enabled', this.isMinimapEnabled ? 'true' : 'false');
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
    localStorage.setItem('vein_minimap_zoom', String(this.minimapZoomLevel));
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
    localStorage.setItem('vein_minimap_position', this.minimapPosition);
    this.applyMinimapPosition();
  }

  formatStatFraction(current: number | string, max: number | string): string {
    return `<span class="hud-num-val">${current}</span><span class="hud-stat-slash">/</span><span class="hud-num-val">${max}</span>`;
  }

  setNavigationWaypoint(wp: NavigationWaypoint | null): void {
    this.activeWaypoint = wp ? { ...wp } : null;
    if (this.mapModal) {
      this.mapModal.activeWaypoint = this.activeWaypoint;
    }
    this.updateNavigationArrow();
  }

  clearNavigationWaypoint() {
    this.activeWaypoint = null;
    if (this.mapModal) {
      this.mapModal.activeWaypoint = null;
    }
    if (this.navArrowBadge) {
      this.navArrowBadge.style.display = 'none';
    }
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
    if (now - (this._lastMinimapDraw || 0) < 40) return;
    this._lastMinimapDraw = now;

    try {

    const ctx = this.minimapCtx;
    const w = 136;
    const h = 84;
    const dpr = window.devicePixelRatio || 1;

    if (this.minimapCanvas.width !== Math.round(w * dpr) || this.minimapCanvas.height !== Math.round(h * dpr)) {
      this.minimapCanvas.width = Math.round(w * dpr);
      this.minimapCanvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Hintergrund
    ctx.fillStyle = '#121417';
    ctx.fillRect(0, 0, w, h);

    const pGx = this.player.gx || 20;
    const pGy = this.player.gy || 0;
    const zoomMult = this.minimapZoomLevel || 1.0;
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

    // Gegrabene Stollen & Schächte (mindestens 1.1px damit bei starkem Zoom Stollen klar sichtbar bleiben)
    const destroyedTiles = this.scene?.gridSystem?.destroyedTiles || new Set();
    ctx.fillStyle = '#22262C';
    const tileW = Math.max(1.1, scale);
    const tileH = Math.max(1.1, scale);
    for (const key of destroyedTiles) {
      const commaIdx = key.indexOf(',');
      if (commaIdx === -1) continue;
      const gx = Number(key.substring(0, commaIdx));
      const gy = Number(key.substring(commaIdx + 1));
      if (Math.abs(gx - pGx) > maxDistX || Math.abs(gy - pGy) > maxDistY) continue;
      const sx = panX + gx * scale;
      const sy = panY + gy * scale;
      ctx.fillRect(sx, sy, tileW, tileH);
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
    const stations: any[] = this.scene?.baseSystem?.subsurfaceStations || [];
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
      this.navArrowBadge.style.display = 'none';
      return;
    }

    if (document.body.classList.contains('modal-open') || document.body.classList.contains('discovery-modal-open')) {
      this.navArrowBadge.style.display = 'none';
      return;
    }

    this.navArrowBadge.style.display = 'inline-flex';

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
    this.navArrowIcon.style.transform = `rotate(${rot}deg)`;
    this.navText.textContent = `${distMeters}m`;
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

    // Treibstoff & dynamische Rückkehr-Schwelle
    const fuelPercent = Math.max(0, Math.min(100, (this.player.fuel / this.player.maxFuel) * 100));
    const returnPercent = this.player.getReturnFuelPercent ? this.player.getReturnFuelPercent() : 0;

    // Rückkehr-Schwelle inkl. Sicherheitspuffer zur rechtzeitigen Umkehr (nur wenn Rückweg erforderlich)
    const safetyBuffer = returnPercent > 0 ? 3.0 : 0; // 3% Sicherheitspuffer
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
      const returnCost = Math.round(this.player.getReturnFuelCost ? this.player.getReturnFuelCost() : 0);
      const target = this.player.getReturnFuelTarget ? this.player.getReturnFuelTarget() : null;
      const targetLabel = target && !target.isSurface
        ? `Tankanlage (${target.depth || Math.round(target.gy)}m)`
        : 'Basis/Hangar';
      if (this._lastFuelTitleFuel !== curFuel || this._lastFuelTitleReturn !== roundedReturn) {
        this._lastFuelTitleFuel = curFuel;
        this._lastFuelTitleReturn = roundedReturn;
        this.fuelBarContainer.title = roundedReturn > 0
          ? `Tank: ${curFuel}/${maxFuel}L (${fuelPct}%) | Notration für Rückweg zu ${targetLabel}: ${returnCost}L (${roundedReturn}%)`
          : `Tank: ${curFuel}/${maxFuel}L (${fuelPct}%)`;
      }
    }

    // Gadget-Zähler aktualisieren (gefundene Gadgets aus Sammelkisten bleiben immer erhalten)
    if (this.player.gadgets) {
      const dCount = this.player.gadgets.dynamite || 0;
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
    if (isBelowGround) {
      const depthMeters = Math.max(0, Math.floor(this.player.depthMeters || this.player.gy || 0));
      const bs = this.scene.baseSystem;
      let tubeCount = 0;
      let fuelCount = 0;
      let nearby = null;

      if (bs) {
        nearby = bs.getNearbyStation(this.player.gx, this.player.gy, 2.5);
        tubeCount = bs.getAvailableStationCount ? bs.getAvailableStationCount(this.player, 'tube', depthMeters) : 0;
        fuelCount = bs.getAvailableStationCount ? bs.getAvailableStationCount(this.player, 'fuel', depthMeters) : 0;

        // 1. Erzförderung / Rohrpost
        if (this.labelActionPneumatic) {
          if (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) {
            const rawOresCount = (this.player.cargo || []).filter((item: any) => !String(item).startsWith('bar_')).length;
            if (rawOresCount > 0) {
              this.labelActionPneumatic.textContent = 'Erze absaugen';
              if (this.badgeActionPneumatic) {
                this.badgeActionPneumatic.textContent = String(rawOresCount);
                this.badgeActionPneumatic.style.display = 'flex';
              }
            } else {
              this.labelActionPneumatic.textContent = 'Rohrpost bereit';
              if (this.badgeActionPneumatic) {
                this.badgeActionPneumatic.textContent = '0';
                this.badgeActionPneumatic.style.display = 'flex';
              }
            }
          } else {
            this.labelActionPneumatic.textContent = 'Erzförderung';
            if (this.badgeActionPneumatic) {
              this.badgeActionPneumatic.textContent = String(tubeCount);
              this.badgeActionPneumatic.style.display = 'flex';
            }
          }
          if (this.btnActionPneumatic) {
            const isUsable = (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) || tubeCount > 0;
            this.btnActionPneumatic.classList.toggle('empty', !isUsable);
          }
        }

        // 2. Tankanlage (Untertage-Tankanlage mit mechanischem Tankarm)
        if (this.labelActionGeothermal) {
          if (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) {
            const pct = Math.round((this.player.fuel / this.player.maxFuel) * 100);
            this.labelActionGeothermal.textContent = `Tankanlage (${pct}%)`;
            if (this.badgeActionGeothermal) {
              this.badgeActionGeothermal.textContent = pct + '%';
              this.badgeActionGeothermal.style.display = 'flex';
            }
          } else {
            this.labelActionGeothermal.textContent = 'Tankanlage';
            if (this.badgeActionGeothermal) {
              this.badgeActionGeothermal.textContent = String(fuelCount);
              this.badgeActionGeothermal.style.display = 'flex';
            }
          }
          if (this.btnActionGeothermal) {
            const isUsable = (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) || fuelCount > 0;
            this.btnActionGeothermal.classList.toggle('empty', !isUsable);
          }
        }
      }

      const isGeothermalUsable = Boolean(
        (nearby && (nearby.type === 'fuel' || nearby.type === 'geothermal')) || fuelCount > 0
      );
      const isPneumaticUsable = Boolean(
        (nearby && (nearby.type === 'pneumatic' || nearby.type === 'tube')) || tubeCount > 0
      );
      const dCount = (this.player.gadgets && this.player.gadgets.dynamite) || 0;
      const repCount = (this.player.gadgets && this.player.gadgets.vein_repeater) || 0;
      const placedTntCount = (this.scene.placedTnt || []).length;

      // Nur tatsächlich verfügbare Speed-Dial Zeilen anzeigen (keine Spoiler / keine leeren Buttons!)
      const rowGeothermal = document.getElementById('row-action-geothermal');
      if (rowGeothermal) {
        rowGeothermal.style.display = isGeothermalUsable ? 'flex' : 'none';
      }
      const rowPneumatic = document.getElementById('row-action-pneumatic');
      if (rowPneumatic) {
        rowPneumatic.style.display = isPneumaticUsable ? 'flex' : 'none';
      }
      const rowRepeater = document.getElementById('row-action-repeater');
      if (rowRepeater) {
        rowRepeater.style.display = repCount > 0 ? 'flex' : 'none';
        const sig = this.scene?.baseSystem?.getVeinLinkSignal?.();
        const canPlaceRep = !sig || sig.connected;
        const isMarsLink = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
        rowRepeater.style.opacity = canPlaceRep ? '1' : '0.45';
        const lbl = rowRepeater.querySelector('.fab-label');
        if (lbl) lbl.textContent = canPlaceRep ? (isMarsLink ? 'ARES-Link Repeater' : 'VEIN-Link Repeater') : 'Repeater (kein Empfang)';
      }
      if (this.badgeActionRepeater) {
        this.badgeActionRepeater.textContent = String(repCount);
      }
      const rowDynamite = document.getElementById('row-action-dynamite');
      if (rowDynamite) {
        rowDynamite.style.display = dCount > 0 ? 'flex' : 'none';
      }

      // 3. Detonator-Aktionsbutton (erscheint sobald 1+ TNT im Schacht scharf liegt)
      if (this.btnActionDetonate) {
        if (placedTntCount > 0 && isBelowGround) {
          this.btnActionDetonate.style.display = 'inline-flex';
          if (this.badgeActionDetonate) this.badgeActionDetonate.textContent = String(placedTntCount);
        } else {
          this.btnActionDetonate.style.display = 'none';
        }
      }

      // Unter Tage ist die Aktionsleiste unten rechts immer sichtbar (für den Seismik-Puls);
      // der Werkzeug-Button erscheint, sobald mindestens eine Ausrüstungs-Aktion verfügbar ist.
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

      // Seismik-Puls Ladebalken im Button aktualisieren (0% -> 100% über 20s)
      if (this.btnSeismicPing) {
        const totalMs = 20000;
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
        let alreadySeen = false;
        try {
          alreadySeen = localStorage.getItem('vein_seen_action_fab_intro') === 'true';
        } catch (_) {}
        if (alreadySeen) {
          this._actionFabIntroShown = true;
        } else if (
          !document.body.classList.contains('modal-open') &&
          !document.body.classList.contains('discovery-modal-open') &&
          !document.body.classList.contains('tutorial-open')
        ) {
          this._actionFabIntroShown = true;
          try {
            localStorage.setItem('vein_seen_action_fab_intro', 'true');
          } catch (_) {}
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
      if (this.btnActionDetonate) this.btnActionDetonate.style.display = 'none';
    }

    // Rückkehr-Status (Kritisch: aktueller Tank erreicht die Rückkehr-Schwelle inkl. Puffer - außerhalb von Tankstellen)
    const isMarsHud = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    const isAtHangar = isAtSurface && (isMarsHud ? (this.player.gx >= 23 && this.player.gx <= 27) : (this.player.gx >= 13 && this.player.gx <= 17));
    const nearbyStation = (!isAtSurface && this.scene?.baseSystem?.getNearbyStation) ? this.scene.baseSystem.getNearbyStation(this.player.gx, this.player.gy, 2.5) : null;
    const isAtUndergroundFuel = nearbyStation && (nearbyStation.type === 'fuel' || nearbyStation.type === 'geothermal') && (nearbyStation.isBuilt !== false);
    const isAtRefuelStation = isAtHangar || isAtUndergroundFuel;
    const isReturnCritical = !isAtRefuelStation && returnPercent > 2 && fuelPercent <= effectiveReturnThreshold;

    // Tankwarnung: NUR wenn der Tank tatsächlich niedrig ist (<= 15%), NICHT bei Rückkehrschwelle!
    const isFuelLow = fuelPercent <= 15;
    if (this._lastFuelWarning !== isFuelLow) {
      this._lastFuelWarning = isFuelLow;
      if (isFuelLow) this.cardGauges?.classList.add('fuel-warning');
      else this.cardGauges?.classList.remove('fuel-warning');
    }

    // Live VEIN-Link Signal-Anzeige im HUD (unter Tage sichtbar)
    if (this.hudSignalMeter && this.scene?.baseSystem?.getVeinLinkSignal) {
      if (isBelowGround) {
        const sig = this.scene.baseSystem.getVeinLinkSignal();
        const sigKey = `${sig.bars}|${sig.sourceLabel}`;
        if (this.hudSignalMeter.style.display !== 'inline-flex') {
          this.hudSignalMeter.style.display = 'inline-flex';
        }
        if (this._lastHudSigKey !== sigKey) {
          this._lastHudSigKey = sigKey;
          this.hudSignalMeter.classList.toggle('offline', !sig.connected);
          const colorCls = sig.bars >= 3 ? 'active-good' : (sig.bars === 2 ? 'active-warn' : 'active-crit');
          this.hudSignalMeter.querySelectorAll('.sig-bar').forEach((barEl, idx) => {
            barEl.classList.remove('active-good', 'active-warn', 'active-crit');
            if (idx < sig.bars) barEl.classList.add(colorCls);
          });
          const linkBrand = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars' ? 'ARES-Link' : 'VEIN-Link';
          this.hudSignalMeter.title = sig.connected
            ? `${linkBrand}: ${sig.bars}/4 Balken (${sig.sourceLabel} · ${sig.minDist} m)`
            : `${linkBrand} OFFLINE (${sig.minDist} m) – ${linkBrand} Repeater im Schacht montieren!`;
        }
      } else if (this.hudSignalMeter.style.display !== 'none') {
        this.hudSignalMeter.style.display = 'none';
      }
    }

    // Adaptive Rückkehr-Warnung (oben rechts, pulsierender roter Button/Badge)
    if (this.returnWarn) {
      if (this._lastReturnWarn !== isReturnCritical) {
        this._lastReturnWarn = isReturnCritical;
        this.returnWarn.style.display = isReturnCritical ? 'inline-flex' : 'none';
      }
      if (isReturnCritical) {
        const target = this.player.getReturnFuelTarget ? this.player.getReturnFuelTarget() : null;
        const isMarsReturn = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
        const targetLabel = target && !target.isSurface ? `Tankanlage (${target.depth || Math.round(target.gy)}m)` : (isMarsReturn ? 'Exo-Hangar' : 'Basis/Hangar');
        this.returnWarn.title = `Notration erreicht! Reicht nur noch bis zum ${targetLabel}.`;
      }
    }

    // Notfall-Rettung Button (bei leerem Tank oder 0 HP Rumpf unter Tage sowie bei Game Over)
    if (this.rescueFab) {
      const isFuelEmpty = (this.player.fuel <= 0.05);
      const isHullBroken = (this.player.hull <= 0);
      const isActivelyRefueling = this.player.fuelArmState && this.player.fuelArmState.isDockedOnVehicle;
      const showRescueFab = ((isFuelEmpty || isHullBroken) && !isActivelyRefueling && !isAtSurface) || !!this.player.isGameOver;
      this.rescueFab.style.display = showRescueFab ? 'inline-flex' : 'none';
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
        const path = document.getElementById('hud-hull-icon-path');
        if (path) path.setAttribute('fill', hullColor);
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

    // Depot (Lagerbestand / Maximale Kapazität)
    const baseSystem = this.scene?.baseSystem;
    const depotCount = baseSystem?.getDepotTotalCount ? baseSystem.getDepotTotalCount() : 0;
    const depotCap = baseSystem?.getDepotCapacity ? baseSystem.getDepotCapacity() : (baseSystem?.depot?.capacity || 10);
    const depotStr = this.formatStatFraction(depotCount, depotCap);
    if (this._lastDepotStr !== depotStr) {
      this._lastDepotStr = depotStr;
      if (this.depotText) {
        this.depotText.innerHTML = depotStr;
        this.depotText.style.color = (depotCount >= depotCap && depotCap > 0) ? '#f87171' : '#ffffff';
      }
    }
    if (this.depotBar) {
      const depotPct = depotCap > 0 ? Math.max(0, Math.min(100, (depotCount / depotCap) * 100)) : 0;
      const dwStr = `${depotPct.toFixed(1)}%`;
      if (this._lastDepotBarW !== dwStr) {
        this._lastDepotBarW = dwStr;
        this.depotBar.style.width = dwStr;
        this.depotBar.style.background = depotPct >= 100 ? '#ef4444' : (depotPct >= 85 ? '#f59e0b' : 'var(--color-xp)');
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
  }

  updateMailIndicator() {
    if (!this.mailIndicatorBtn || !this.mailIndicatorBadge) return;
    if (this.scene?.inStartScreen) {
      this.mailIndicatorBtn.style.display = 'none';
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
      this.mailIndicatorBtn.style.display = 'inline-flex';
      this.mailIndicatorBadge.textContent = unread > 99 ? '99+' : String(unread);
    } else {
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
    if (this._cashAnimRaf) {
      cancelAnimationFrame(this._cashAnimRaf);
      this._cashAnimRaf = null;
    }
    if (instant || typeof this._displayedCash !== 'number') {
      this._displayedCash = target;
      this.cashText.textContent = `€${target.toLocaleString('de-DE')}`;
      return;
    }
    const startVal = this._displayedCash;
    const diff = target - startVal;
    if (diff === 0) {
      this.cashText.textContent = `€${target.toLocaleString('de-DE')}`;
      return;
    }

    // Kurzes farbliches Aufleuchten bei Einnahme/Ausgabe
    const flashColor = diff > 0 ? '#4ADE80' : '#FCA5A5';
    this.cashText.style.transition = 'color 0.25s ease';
    this.cashText.style.color = flashColor;
    if (this._cashFlashTimer) clearTimeout(this._cashFlashTimer);
    this._cashFlashTimer = setTimeout(() => {
      if (this.cashText) this.cashText.style.color = '';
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
        this.cashText.textContent = `€${cur.toLocaleString('de-DE')}`;
      }
      if (t < 1) {
        this._cashAnimRaf = requestAnimationFrame(step);
      } else {
        this._displayedCash = target;
        if (this.cashText) this.cashText.textContent = `€${target.toLocaleString('de-DE')}`;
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

  openSaveCodeModal(mode = 'import', presetCode = ''): void {
    this.pauseMenuModal.openSaveCodeModal(mode, presetCode);
  }

  destroy(): void {
    if (typeof window !== 'undefined' && this._onWindowClick) {
      window.removeEventListener('click', this._onWindowClick);
      this._onWindowClick = null;
    }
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
