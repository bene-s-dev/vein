import { soundFx } from '../core/SoundEffects.js';
import { haptics } from '../core/Haptics.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { MissionsProgressModal } from './MissionsProgressModal.js';
import { DrillerMenuModal } from './DrillerMenuModal.js';
import { MinerBookModal } from './MinerBookModal.js';
import { TabletAppsModal } from './TabletAppsModal.js';
import { icon, refreshIcons, oreIcon } from './IconHelper.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { notifyModalClosed, closeActiveModal } from '../core/BaseSystem.js';
import { toastManager, type ToastType } from './ToastManager.js';
import { showSpecialTileInfoModal } from './OreInfoModal.js';
import { MapModal } from './MapModal.js';
import { showInGameConfirm } from './MenuShell.js';

declare const __APP_VERSION__: string | undefined;

type ConfettiCanvas = HTMLCanvasElement & { _animId?: number | null };
type PauseButtonEl = HTMLElement & {
  _veinPauseHandler?: (e: Event) => void;
  _lastPauseTrigger?: number;
};

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRotation: number;
  opacity: number;
  gravity: number;
}

export interface NavigationWaypoint {
  gx: number;
  gy: number;
  name?: string;
  [key: string]: any;
}

export interface OfflineShiftReport {
  offlineSec?: number;
  earthFinished?: number;
  marsFinished?: number;
  ppCash?: number;
  droneOresAdded?: number;
}

const oreDataMap = ORE_DATA as Record<string, any>;

const ORE_DESCRIPTIONS: Record<string, string> = {
  coal: 'Fossiler Kohlenstoff aus den oberen Schichten. Solide Einnahmequelle für den Einstieg und wichtiger Brennstoff für den Schmelzofen in der Fabrik.',
  copper: 'Weiches, rötliches Leitmetall. Leicht abzubauen und ideal für die ersten Basis-Upgrades.',
  iron: 'Essentielles Baumetall aus der Schieferschicht. Hohe Festigkeit und unverzichtbar für Werkstatt-Umbauten.',
  tin: 'Silbrig glänzendes Metall. Zusammen mit Kupfer und Eisen der Grundstein der Industrieproduktion.',
  silver: 'Edles Glanzmetall mit exzellenter Leitfähigkeit. Tief im dichten Granitgestein verborgen.',
  gold: 'Schweres, hochkarätiges Edelmetall. Äußerst wertvoll an der Börse und für Präzisionselektronik.',
  emerald: 'Leuchtend grüner Beryllkristall. Entsteht unter gewaltigem Druck in der Obsidian-Zone.',
  sapphire: 'Tiefblauer Korund-Kristall mit enormer Härte. Sehr begehrt bei Forschern und Sammlern.',
  ruby: 'Feuerroter Chrom-Kristall mit starker Lichtbrechung. Erzielt Spitzenpreise auf dem Markt.',
  diamond: 'Härtester natürlicher Kohlenstoffkristall. Widersteht selbst gewaltigsten Gebirgsdrücken.',
  titanium: 'Ultraleichtes und extrem zähes Raumfahrt-Metall für schwerste Tiefenbohrungen.',
  platinum: 'Sehr dichtes, korrosionsbeständiges Edelmetall mit unvergleichlich hohem Marktwert.',
  uranium: 'Schweres radioaktives Isotop mit energetischem Glimmen. Treibt künftige Fusions-Generatoren an.',
  obsidian_gem: 'Vulkanisches Glas mit kosmischem Kern. Bildet sich erst nahe dem geschmolzenen Planetenkern.',
  dark_matter: 'Rätselhafte Energiepartikel aus den tiefsten Schichten der Erde. Höchster Marktwert im gesamten Minensektor.'
};

export function launchConfetti(): void {
  let canvas = document.getElementById('confetti-canvas') as ConfettiCanvas | null;
  if (canvas) {
    if (canvas._animId) {
      cancelAnimationFrame(canvas._animId);
      canvas._animId = null;
    }
  } else {
    canvas = document.createElement('canvas') as ConfettiCanvas;
    canvas.id = 'confetti-canvas';
    document.body.appendChild(canvas);
  }
  const activeCanvas = canvas;
  activeCanvas.style.cssText = 'position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 20000;';

  activeCanvas.width = window.innerWidth;
  activeCanvas.height = window.innerHeight;
  const ctx = activeCanvas.getContext('2d');
  if (!ctx) return;

  // Spielfarben: Orange, Blau & Braun (in harmonischen, leuchtenden Schattierungen)
  const colors = [
    '#f97316', '#fb923c', '#ea580c', // Orange (Leuchtend, Amber, Rost-Orange)
    '#FA9549', '#0ea5e9', '#60a5fa', // Blau (Himmelblau, Cyan, Tiefseeblau)
    '#92400e', '#b45309', '#78350f', '#854d0e' // Braun (Satter Erdton, Bronze, Gesteinsbraun)
  ];
  const particles: ConfettiParticle[] = [];
  const numParticles = 90;

  for (let i = 0; i < numParticles; i++) {
    particles.push({
      x: activeCanvas.width / 2 + (Math.random() - 0.5) * (activeCanvas.width * 0.4),
      y: activeCanvas.height * 0.38 + (Math.random() - 0.5) * 80,
      vx: (Math.random() - 0.5) * 20,
      vy: -Math.random() * 15 - 6,
      size: Math.random() * 8 + 6,
      color: colors[Math.floor(Math.random() * colors.length)],
      rotation: Math.random() * 360,
      vRotation: (Math.random() - 0.5) * 14,
      opacity: 1,
      gravity: 0.35
    });
  }

  const startTime = Date.now();

  function render() {
    if (!ctx) return;
    ctx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
    const elapsed = Date.now() - startTime;

    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.98;
      p.rotation += p.vRotation;
      if (elapsed > 2000) {
        p.opacity = Math.max(0, 1 - (elapsed - 2000) / 1000);
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    });

    if (elapsed < 3200) {
      activeCanvas._animId = requestAnimationFrame(render);
    } else {
      ctx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
      activeCanvas._animId = null;
      if (activeCanvas && activeCanvas.parentNode) {
        activeCanvas.parentNode.removeChild(activeCanvas);
      }
    }
  }

  activeCanvas._animId = requestAnimationFrame(render);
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

      window.addEventListener('click', (e: MouseEvent) => {
        if (this.actionFabContainer?.classList.contains('open')) {
          if (!this.actionFabContainer.contains(e.target as Node)) {
            this.actionFabContainer.classList.remove('open');
            notifyModalClosed();
          }
        }
      });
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
    const data = oreDataMap[oreType];
    if (!data) return;

    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    soundFx.playPurchase();
    soundFx.stopAllLoops?.();
    try {
      launchConfetti();
    } catch (e) {}

    const wasAlreadyPaused = Boolean(this.scene?.isPaused);
    if (!wasAlreadyPaused && this.scene) {
      this.scene.isPaused = true;
    }

    try {
      const desc = ORE_DESCRIPTIONS[oreType] || 'Ein wertvolles Mineral aus den Tiefen des Schachts.';
      modalEl.classList.add('discovery-modal-active');
    document.body.classList.add('modal-open');
    document.body.classList.add('discovery-modal-open');

    titleEl.innerHTML = '';

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 11px; width: 100%; text-align: left;">
        <div style="display: flex; align-items: center; gap: 14px;">
          <div style="width: 54px; height: 54px; border-radius: 12px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(251, 191, 36, 0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
            ${oreIcon(oreType, 36)}
          </div>
          <div style="display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <h2 style="margin: 0; font-size: 18px; font-weight: 800; color: #f8fafc; letter-spacing: 0.4px;">
                ${data.name.toUpperCase()}
              </h2>
              <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: #fbbf24; background: rgba(251, 191, 36, 0.12); padding: 2px 8px; border-radius: 9999px;">
                ${icon('sparkles', '', 12)}
                <span>NEUE ENTDECKUNG</span>
              </span>
            </div>
            <div style="display: flex; gap: 6px; font-size: 11px; flex-wrap: wrap;">
              <span style="background: rgba(251, 191, 36, 0.12); border: 1px solid rgba(251, 191, 36, 0.25); color: #fbbf24; font-weight: 800; padding: 2px 8px; border-radius: 6px;">
                Wert: €${data.value}
              </span>
              <span style="background: rgba(250, 149, 73, 0.12); border: 1px solid rgba(250, 149, 73, 0.25); color: #FA9549; font-weight: 700; padding: 2px 8px; border-radius: 6px;">
                ab ${data.minDepth}m
              </span>
              <span style="background: rgba(148, 163, 184, 0.12); border: 1px solid rgba(148, 163, 184, 0.25); color: #cbd5e1; font-weight: 700; padding: 2px 8px; border-radius: 6px;">
                Härte ${data.hardness}x
              </span>
            </div>
          </div>
        </div>

        <p style="margin: 0; font-size: 12px; line-height: 1.45; color: #cbd5e1;">
          ${desc}
        </p>

        <div style="display: flex; justify-content: flex-end;">
          <button id="btn-discovery-ok" class="btn-buy" style="height: 36px; padding: 0 22px; font-size: 12.5px; font-weight: 800; border-radius: 9px;">
            Alles klar!
          </button>
        </div>
      </div>
    `;

    modalEl.style.display = 'flex';
    refreshIcons(modalEl);

    const btnOk = document.getElementById('btn-discovery-ok');
    let onKey: ((e: KeyboardEvent) => void) | null = null;
    const handleClose = (e?: Event) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (onKey) {
        window.removeEventListener('keydown', onKey);
        onKey = null;
      }
      modalEl.classList.remove('discovery-modal-active');
      document.body.classList.remove('discovery-modal-open');
      document.body.classList.remove('modal-open');
      modalEl.style.display = 'none';
      if (!wasAlreadyPaused && this.scene) {
        this.scene.isPaused = false;
      }
      notifyModalClosed();
    };

    if (btnOk) {
      btnOk.onclick = handleClose;
      btnOk.ontouchend = handleClose;
    }

    onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        handleClose(e);
      }
    };
    window.addEventListener('keydown', onKey);
  } catch (err) {
    console.error('Error in showDiscoveryModal:', err);
    if (!wasAlreadyPaused && this.scene) {
      this.scene.isPaused = false;
    }
    modalEl.style.display = 'none';
  }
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

  update(force: boolean | number = false): void {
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
      let hasPneumaticAction = false;
      let hasGeothermalAction = false;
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
              hasPneumaticAction = true;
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
            if (tubeCount > 0) hasPneumaticAction = true;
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
            if (this.player.fuel < this.player.maxFuel) {
              hasGeothermalAction = true;
            }
          } else {
            this.labelActionGeothermal.textContent = 'Tankanlage';
            if (this.badgeActionGeothermal) {
              this.badgeActionGeothermal.textContent = String(fuelCount);
              this.badgeActionGeothermal.style.display = 'flex';
            }
            if (fuelCount > 0) hasGeothermalAction = true;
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
    const modalEl = document.getElementById('building-modal');
    const isModalOpen = (modalEl && modalEl.style.display && modalEl.style.display !== 'none') ||
                        (this.mapModal && this.mapModal.isOpen) ||
                        document.body.classList.contains('modal-open');
    if (isModalOpen) {
      closeActiveModal(this.scene);
    } else {
      this.openPauseMenu();
    }
  }

  closePauseMenu() {
    closeActiveModal(this.scene);
  }

  showActionFabIntroPopup({ hasDynamite = false, hasRepeater = false, hasFuelStation = false, hasTubeStation = false } = {}) {
    if (typeof document === 'undefined') return;
    if (document.getElementById('action-fab-intro-modal')) return;

    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    document.body.classList.add('discovery-modal-open');

    const unlockedList = [];
    if (hasRepeater) unlockedList.push('VEIN-Link Repeater');
    if (hasDynamite) unlockedList.push('Dynamit');
    if (hasFuelStation) unlockedList.push('Untertage-Tankanlage');
    if (hasTubeStation) unlockedList.push('Erzförderung');
    const unlockedText = unlockedList.length > 0
      ? `Aktuell verfügbar: <strong>${unlockedList.join(' & ')}</strong>.`
      : '';

    const el = document.createElement('div');
    el.id = 'action-fab-intro-modal';
    el.className = 'tut-choice-backdrop';
    el.innerHTML = `
      <div class="tut-choice-card" role="dialog" aria-modal="true" style="max-width: 420px;">
        <div class="tut-choice-eyebrow">
          ${icon('wrench', '', 14)}
          <span>NEUES SCHNELLMENÜ</span>
        </div>
        <h2 class="tut-choice-title">Ausrüstungs-Button</h2>
        <p class="tut-choice-sub">
          Über den orangenen Werkzeug-Button unten rechts setzt du deine verfügbaren Untertage-Werkzeuge und Stationen direkt im Schacht ein.
        </p>
        <div class="tut-choice-actions" style="margin-top: 6px;">
          <button id="btn-action-fab-intro-ok" class="btn-buy" style="width: 100%; height: 38px; justify-content: center;">
            Verstanden
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(el);
    refreshIcons(el);

    const closePopup = () => {
      soundFx.playClick?.();
      if (el.parentNode) el.parentNode.removeChild(el);
      document.body.classList.remove('discovery-modal-open');
      if (this.scene && !document.body.classList.contains('modal-open') && !document.body.classList.contains('tutorial-open')) {
        this.scene.isPaused = false;
      }
    };

    el.querySelector('#btn-action-fab-intro-ok')?.addEventListener('click', closePopup);
  }

  openPauseMenu() {
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    this.isPauseMenuOpen = true;

    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('pause', '', 18)}
        <span>SPIELMENÜ</span>
      </div>
    `;

    const activeSlot = SaveSystem.getActiveSlotId ? SaveSystem.getActiveSlotId() : 1;
    const isMars = (this.scene?.currentPlanet || this.scene?.baseSystem?.currentPlanet) === 'mars';
    const hasMarsUnlocked = isMars || !!this.player?.hasFlownToMars;
    const sectorLabel = isMars ? 'MARS-SEKTOR' : (hasMarsUnlocked ? 'ERDE-BASIS' : 'BASIS');
    const curDepth = Math.max(0, Math.floor((this.player?.gy || 0) >= 0 ? (this.player.gy + 1) : 0));

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 10px; max-width: 420px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 4px 4px 28px 4px;">
        <!-- Dezente Status-Zeile -->
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; background: rgba(18, 20, 23, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 4px; font-family: var(--font-mono); font-size: 10px; color: #94A3B8; letter-spacing: 0.08em; text-transform: uppercase;">
          <span>${sectorLabel} · ${curDepth > 0 ? `-${curDepth}m` : 'OBERFLÄCHE'}</span>
          <span style="color: #FA9549; font-weight: 700;">SLOT ${activeSlot}</span>
        </div>

        <!-- Primäre Aktion: Weiterspielen -->
        <button id="btn-menu-resume" class="btn-buy" style="height: 44px; min-height: 44px; width: 100%; font-size: 13.5px; font-weight: 800; letter-spacing: 0.1em; display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
          ${icon('play', '', 16)}
          <span>WEITERSPIELEN</span>
        </button>

        <!-- Direkt-Schalter: Ton, Musik, Haptik (Branchenstandard, feste Größe ohne Sprung) -->
        <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;">
          <button id="btn-quick-sfx" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${soundFx.soundMuted ? 'opacity: 0.58; border-color: rgba(255,255,255,0.12);' : 'opacity: 1; border-color: rgba(250,149,73,0.55);'}">
            ${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 14)}
            <span>Ton: ${soundFx.soundMuted ? 'Aus' : 'An'}</span>
          </button>
          <button id="btn-quick-music" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${soundFx.musicMuted ? 'opacity: 0.58; border-color: rgba(255,255,255,0.12);' : 'opacity: 1; border-color: rgba(250,149,73,0.55);'}">
            ${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 14)}
            <span>Musik: ${soundFx.musicMuted ? 'Aus' : 'An'}</span>
          </button>
          <button id="btn-quick-haptics" class="btn-action" style="width: 100%; height: 36px; min-height: 36px; padding: 0 8px; font-size: 11px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 5px; ${haptics.isEnabled() ? 'opacity: 1; border-color: rgba(250,149,73,0.55);' : 'opacity: 0.58; border-color: rgba(255,255,255,0.12);'}">
            ${icon('smartphone', '', 14)}
            <span>Haptik: ${haptics.isEnabled() ? 'An' : 'Aus'}</span>
          </button>
        </div>

        <!-- Haupt-Einträge -->
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <button id="btn-menu-settings" class="btn-action" style="height: 48px; width: 100%; justify-content: flex-start; padding: 0 14px; gap: 12px; text-transform: none; letter-spacing: 0;">
            <span style="color: var(--color-primary); display: inline-flex;">${icon('settings', '', 17)}</span>
            <div style="display: flex; flex-direction: column; text-align: left; line-height: 1.2;">
              <span style="font-family: var(--font-display); font-size: 13.5px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700;">Einstellungen &amp; Spielstände</span>
              <span style="opacity: 0.72; font-family: var(--font-family); font-size: 10.5px; font-weight: 500;">Vollbild, Slots &amp; verschlüsselter Transfer</span>
            </div>
          </button>

          <button id="btn-menu-about" class="btn-action" style="height: 48px; width: 100%; justify-content: flex-start; padding: 0 14px; gap: 12px; text-transform: none; letter-spacing: 0;">
            <span style="color: var(--color-primary); display: inline-flex;">${icon('info', '', 17)}</span>
            <div style="display: flex; flex-direction: column; text-align: left; line-height: 1.2;">
              <span style="font-family: var(--font-display); font-size: 13.5px; letter-spacing: 0.08em; text-transform: uppercase; font-weight: 700;">Über &amp; Datenschutz</span>
              <span style="opacity: 0.72; font-family: var(--font-family); font-size: 10.5px; font-weight: 500;">Benevolent Games, Version &amp; Lizenzen</span>
            </div>
          </button>
        </div>

        <!-- Optisch abgesetzter Ausgang zur Startseite -->
        <div style="padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
          <button id="btn-menu-startscreen" class="btn-3d-secondary" style="height: 40px; min-height: 40px; width: 100%; font-size: 11.5px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;">
            ${icon('home', '', 15)}
            <span>Speichern &amp; Zur Startseite</span>
          </button>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    // Event-Listener
    const resumeBtn = document.getElementById('btn-menu-resume');
    if (resumeBtn) {
      resumeBtn.onclick = () => {
        soundFx.playClick?.();
        closeActiveModal(this.scene);
      };
    }

    const styleQuickToggle = (btn: HTMLElement, isOn: boolean) => {
      btn.style.opacity = isOn ? '1' : '0.58';
      btn.style.borderColor = isOn ? 'rgba(250,149,73,0.55)' : 'rgba(255,255,255,0.12)';
    };

    const qSfx = document.getElementById('btn-quick-sfx');
    if (qSfx) {
      qSfx.onclick = () => {
        soundFx.toggleSoundMute();
        qSfx.innerHTML = `${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 14)}<span>Ton: ${soundFx.soundMuted ? 'Aus' : 'An'}</span>`;
        styleQuickToggle(qSfx, !soundFx.soundMuted);
        refreshIcons(qSfx);
      };
    }

    const qMusic = document.getElementById('btn-quick-music');
    if (qMusic) {
      qMusic.onclick = () => {
        soundFx.toggleMusicMute();
        qMusic.innerHTML = `${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 14)}<span>Musik: ${soundFx.musicMuted ? 'Aus' : 'An'}</span>`;
        styleQuickToggle(qMusic, !soundFx.musicMuted);
        refreshIcons(qMusic);
      };
    }

    const qHaptics = document.getElementById('btn-quick-haptics');
    if (qHaptics) {
      qHaptics.onclick = () => {
        const on = haptics.toggle();
        qHaptics.innerHTML = `${icon('smartphone', '', 14)}<span>Haptik: ${on ? 'An' : 'Aus'}</span>`;
        styleQuickToggle(qHaptics, on);
        refreshIcons(qHaptics);
      };
    }

    const settingsBtn = document.getElementById('btn-menu-settings');
    if (settingsBtn) {
      settingsBtn.onclick = () => this.openSettingsView();
    }

    const bookBtn = document.getElementById('btn-menu-book') || document.getElementById('btn-menu-guide');
    if (bookBtn) {
      bookBtn.onclick = () => this.minerBookModal.open('ores');
    }

    const aboutBtn = document.getElementById('btn-menu-about');
    if (aboutBtn) {
      aboutBtn.onclick = () => this.openAboutView();
    }

    const startscreenBtn = document.getElementById('btn-menu-startscreen');
    if (startscreenBtn) {
      startscreenBtn.onclick = () => {
        soundFx.playClick();
        SaveSystem.save(this.scene);
        closeActiveModal(this.scene);
        this.scene.scene.start('MenuScene');
      };
    }

    modalEl.style.display = 'flex';
  }

  openSettingsView() {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('settings', '', 18)}
        <span>EINSTELLUNGEN</span>
      </div>
    `;

    const slots = SaveSystem.listSlots();

    const slotsHtml = slots.map(s => `
      <div style="background: #121417; border: 1px solid ${s.isCurrent ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; border-radius: 1px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
        <div style="display: flex; flex-direction: column; gap: 3px; min-width: 170px;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <strong style="font-family: var(--font-display); letter-spacing: 0.06em; text-transform: uppercase; color: #F3F4F6; font-size: 13px;">${s.label}</strong>
            ${s.isCurrent ? '<span style="background: var(--color-primary-dim); border: 1px solid rgba(250, 149, 73, 0.45); color: var(--color-primary); font-family: var(--font-mono); font-size: 9px; font-weight: 700; padding: 1px 6px; border-radius: 1px;">AKTIV</span>' : ''}
          </div>
          <div style="font-family: var(--font-mono); font-size: 10.5px; color: ${s.exists ? '#8E95A0' : '#555C68'}; font-variant-numeric: tabular-nums;">
            ${s.exists
              ? `LV.${s.level} · €${(s.cash ?? 0).toLocaleString()} · ${(s.highestDepth ?? 0) > 0 ? `-${s.highestDepth}` : '0'}m · <span style="color: #555C68;">${s.dateFormatted}</span>`
              : 'Freier Speicherplatz'
            }
          </div>
        </div>
        <div style="display: flex; gap: 6px; align-items: center;">
          ${s.exists ? `
            <button class="btn-slot-load btn-action" data-slot="${s.slotId}" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;" title="Spielstand laden">
              ${icon('play', '', 12)} Spiel laden
            </button>
            <button class="btn-slot-delete btn-3d-danger" data-slot="${s.slotId}" style="height: 30px; width: 30px; padding: 0; justify-content: center; display: inline-flex; align-items: center; border: none; border-radius: 6px;" title="Diesen Slot löschen">
              ${icon('trash-2', '', 12)}
            </button>
          ` : `
            <button class="btn-slot-start btn-buy" data-slot="${s.slotId}" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;" title="Neues Spiel in diesem Slot starten">
              ${icon('play', '', 12)} Neu starten
            </button>
          `}
        </div>
      </div>
    `).join('');

    const isDevUnlocked = !!(this.devModeUnlocked || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_dev_mode') === '1'));

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 12px; max-width: 580px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 8px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <!-- Audio (Soundeffekte & Musik getrennt) -->
        <div style="background: rgba(18, 20, 23, 0.65); border: 1px solid rgba(255,255,255,0.07); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.2);">
          <strong style="color: #94a3b8; font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('volume-2', '', 13)}
            AUDIO
          </strong>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px;">
            <!-- Soundeffekte -->
            <div style="background: rgba(11, 14, 18, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <div style="min-width: 0;">
                  <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Soundeffekte</strong>
                  <span id="val-sfx-vol" style="color: #94a3b8; font-size: 10.5px; font-family: var(--font-mono);">${soundFx.soundMuted ? 'Aus' : `${Math.round((soundFx.sfxVolume ?? 1) * 100)}%`}</span>
                </div>
                <button id="btn-toggle-sound" class="${soundFx.soundMuted ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 68px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 7px; flex-shrink: 0;">
                  ${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 13)}
                  <span>${soundFx.soundMuted ? 'Aus' : 'An'}</span>
                </button>
              </div>
              <input id="slider-sfx-vol" type="range" min="0" max="100" step="5" value="${soundFx.soundMuted ? 0 : Math.round((soundFx.sfxVolume ?? 1) * 100)}" style="width: 100%; accent-color: var(--color-primary, #FA9549); cursor: pointer;" />
            </div>

            <!-- Musik / Soundtrack -->
            <div style="background: rgba(11, 14, 18, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <div style="min-width: 0;">
                  <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Musik &amp; Ambiente</strong>
                  <span id="val-music-vol" style="color: #94a3b8; font-size: 10.5px; font-family: var(--font-mono);">${soundFx.musicMuted ? 'Aus' : `${Math.round((soundFx.musicVolume ?? 1) * 100)}%`}</span>
                </div>
                <button id="btn-toggle-music" class="${soundFx.musicMuted ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 68px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 7px; flex-shrink: 0;">
                  ${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 13)}
                  <span>${soundFx.musicMuted ? 'Aus' : 'An'}</span>
                </button>
              </div>
              <input id="slider-music-vol" type="range" min="0" max="100" step="5" value="${soundFx.musicMuted ? 0 : Math.round((soundFx.musicVolume ?? 1) * 100)}" style="width: 100%; accent-color: var(--color-primary, #FA9549); cursor: pointer;" />
            </div>
          </div>
        </div>

        <!-- Anzeige & Steuerung -->
        <div style="background: rgba(18, 20, 23, 0.65); border: 1px solid rgba(255,255,255,0.07); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.2);">
          <strong style="color: #94a3b8; font-size: 10.5px; letter-spacing: 0.08em; text-transform: uppercase; display: inline-flex; align-items: center; gap: 6px;">
            ${icon('sliders', '', 13)}
            ANZEIGE &amp; STEUERUNG
          </strong>
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 10px;">
            <!-- Haptik / Vibration -->
            <div style="background: rgba(11, 14, 18, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Haptik</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Vibration</span>
              </div>
              <button id="btn-toggle-haptics" class="${haptics.isEnabled() ? 'btn-action' : 'btn-3d-secondary'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 7px; flex-shrink: 0;">
                ${icon('smartphone', '', 13)}
                <span>${haptics.isEnabled() ? 'An' : 'Aus'}</span>
              </button>
            </div>

            <!-- Vollbild -->
            <div style="background: rgba(11, 14, 18, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Vollbild</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Ansicht</span>
              </div>
              <button id="btn-toggle-fullscreen" class="${document.fullscreenElement ? 'btn-3d-success' : 'btn-action'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 7px; flex-shrink: 0;">
                ${icon(document.fullscreenElement ? 'minimize' : 'maximize', '', 13)}
                <span>${document.fullscreenElement ? 'Aus' : 'An'}</span>
              </button>
            </div>

            <!-- Oberfläche / Tageszeit (Tag & Nacht) -->
            <div style="background: rgba(11, 14, 18, 0.72); border: 1px solid rgba(255,255,255,0.07); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
              <div style="min-width: 0;">
                <strong style="color: #f8fafc; font-size: 12.5px; display: block; white-space: nowrap;">Oberfläche</strong>
                <span style="color: #94a3b8; font-size: 10.5px; white-space: nowrap;">Tag / Nacht</span>
              </div>
              <button id="btn-toggle-time-of-day" class="${(this.scene?.surfaceTheme === 'night') ? 'btn-3d-secondary' : 'btn-action'}" style="height: 30px; min-width: 72px; padding: 0 10px; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 7px; flex-shrink: 0;" title="Zwischen Tag und Nacht umschalten">
                ${icon((this.scene?.surfaceTheme === 'night') ? 'moon' : 'sun', '', 13)}
                <span>${(this.scene?.surfaceTheme === 'night') ? 'Nacht' : 'Tag'}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- 1. Spiele -->
        <div style="background: rgba(18, 20, 23, 0.65); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 1px 4px rgba(0,0,0,0.2);">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
            <div>
              <strong style="color: #f8fafc; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px;">
                ${icon('database', '', 14)}
                SPIELE
              </strong>
            </div>
          </div>

          <!-- Slots Liste -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            ${slotsHtml}
          </div>

          <!-- Backup / Verschlüsselter Transfer (.vein Datei & Code) -->
          <div style="display: flex; flex-direction: column; gap: 6px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06);">
            <div style="font-size: 10px; color: #94a3b8; display: flex; align-items: center; gap: 5px;">
              ${icon('lock', '', 11)}
              <span>Verschlüsselter Transfer (.vein-Datei oder Code für Gerätewechsel)</span>
            </div>
            <input type="file" id="input-import-file" accept=".vein,.json,.txt" style="display: none;" />
            <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;">
              <button id="btn-export-json" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('download', '', 12)} .vein-Datei speichern
              </button>
              <button id="btn-import-json" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('upload', '', 12)} Datei laden (.vein)
              </button>
              <button id="btn-copy-save-code" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('copy', '', 12)} Code kopieren
              </button>
              <button id="btn-paste-save-code" class="btn-action" style="height: 30px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: none; border-radius: 6px;">
                ${icon('clipboard-paste', '', 12)} Code einfügen
              </button>
            </div>
          </div>
        </div>

        ${isDevUnlocked ? `
        <!-- 2. Entwicklermodus (Dev-Test-Presets) -->
        <div style="background: linear-gradient(135deg, rgba(245, 158, 11, 0.1), rgba(16, 185, 129, 0.08)); border: 1.5px solid rgba(245, 158, 11, 0.4); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; box-shadow: 0 0 16px rgba(245, 158, 11, 0.08);">
          <div>
            <strong style="color: #fbbf24; font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
              ${icon('wrench', '', 14)}
              Entwicklermodus · Test-Presets
            </strong>
            <span style="color: #cbd5e1; font-size: 11px; display: block; margin-top: 2px; line-height: 1.4;">
              Starte direkt in höheren Spielstufen mit fiktivem Spielfortschritt: <strong>abgebautes Schacht- & Stollennetz</strong>, passende Bohrer-Upgrades, Finanzen, Basis-Bauten & Erze!
            </span>
            <div style="margin-top: 8px; padding: 6px 9px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 6px; color: #fca5a5; font-size: 10.5px; font-weight: 700; line-height: 1.35; display: flex; align-items: center; gap: 6px;">
              ${icon('shield-alert', '', 14)}
              <span>Hinweis: Die Nutzung von Test-Presets oder Entwickler-Cheats schließt diesen Spielstand dauerhaft vom Online-Highscore aus.</span>
            </div>
          </div>

          <!-- Presets Grid -->
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <!-- Early-Game -->
            <div style="background: rgba(18, 20, 23, 0.8); border: 1px solid rgba(16, 185, 129, 0.3); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟢</span>
                  <strong style="color: #34d399; font-size: 12px;">Early-Game (85m Tiefe · Schiefer)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 4 · €1.000.000 · Wolfram-Bohrer (Tier 2) · 70L Tank · 85m Schacht mit Stollen
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="early" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Early laden
              </button>
            </div>

            <!-- Mid-Game -->
            <div style="background: rgba(18, 20, 23, 0.8); border: 1px solid rgba(245, 158, 11, 0.3); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟡</span>
                  <strong style="color: #fbbf24; font-size: 12px;">Mid-Game (360m Tiefe · Granit & Gold)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 8 · €1.000.000 · Laser-Fräse (Tier 5) · 235L Tank · Fabrik Stufe 3 · 360m Stollen
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="mid" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Mid laden
              </button>
            </div>

            <!-- Late-Game -->
            <div style="background: rgba(18, 20, 23, 0.8); border: 1px solid rgba(168, 85, 247, 0.3); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <span style="font-size: 14px;">🟣</span>
                  <strong style="color: #c084fc; font-size: 12px;">Late-Game (3.000m · Tiefenkern)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 15 · €1.000.000 · Quantenfräse (Tier 9) · 850L Tank · Alle Erze · Hauptschacht bis 3.000m
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="late" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Late laden
              </button>
            </div>

            <!-- Endgame / Alles freigeschaltet -->
            <div style="background: rgba(18, 20, 23, 0.85); border: 1px solid rgba(56, 189, 248, 0.45); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #38bdf8; font-size: 12px;">Endgame-Komplett (1.400m · Alle neuen Features)</strong>
                </div>
                <div style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;">
                  Level 16 · €2.500.000 · Tier 10 Max · 3 Drohnen (Kohle→Fabrik) · Kraftwerk Mk.III · Repeater Mk.IV · Mars bereit
                </div>
              </div>
              <button class="btn-dev-preset btn-buy" data-preset="endgame" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px; display: inline-flex; align-items: center; gap: 5px;">
                ${icon('zap', '', 12)} Endgame laden
              </button>
            </div>

            <!-- Schnell-Guthaben- & Entwickler-Cheats -->
            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 4px;">
              <button id="btn-dev-add-million" class="btn-buy" style="flex: 1; height: 34px; padding: 0 10px; font-size: 11px; font-weight: 700; background: linear-gradient(135deg, #10b981 0%, #059669 100%); border-color: #34d399; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                ${icon('coins', '', 13)} +€1.000.000 & Bauteile
              </button>
              <button id="btn-dev-unlock-all" class="btn-buy" style="flex: 1; height: 34px; padding: 0 10px; font-size: 11px; font-weight: 700; background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%); border-color: #a78bfa; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
                ${icon('sparkles', '', 13)} Alle Baupläne freischalten
              </button>
            </div>
          </div>
        </div>
        ` : ''}

        <!-- 3. Spielstand zurücksetzen -->
        <div style="background: rgba(18, 20, 23, 0.65); border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong style="color: #f8fafc; font-size: 12px; display: block;">Aktiven Spielstand zurücksetzen</strong>
              <span style="color: #94a3b8; font-size: 10.5px;">Löscht den aktuellen Speicherplatz vollständig</span>
            </div>
            <button id="btn-reset-save" class="btn-3d-danger" style="height: 30px; padding: 0 12px; font-size: 11px; border: none; border-radius: 6px;">
              ${icon('rotate-ccw', '', 12)} Zurücksetzen
            </button>
          </div>

          <!-- Sicherheitsabfrage mit Eingabe von "delete" -->
          <div id="box-delete-confirm" style="display: none; margin-top: 6px; background: rgba(239, 68, 68, 0.08); border-radius: 10px; padding: 12px; flex-direction: column; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 6px; color: #f87171; font-weight: 700; font-size: 12px;">
              ${icon('alert-triangle', '', 14)}
              <span>Sicherheitsabfrage: Spielstand löschen</span>
            </div>
            <div style="font-size: 11.5px; color: #cbd5e1; line-height: 1.4;">
              Der Fortschritt von <strong style="color: #ffffff;">Slot ${SaveSystem.getActiveSlotId()}</strong> geht verloren. Tippe zur Bestätigung <strong style="color: #ffffff; background: rgba(0, 0, 0, 0.5); padding: 2px 6px; border-radius: 4px; font-family: monospace;">delete</strong> ein:
            </div>
            <div style="display: flex; gap: 8px; align-items: center; margin-top: 4px;">
              <input type="text" id="input-confirm-delete" placeholder="delete" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" style="flex: 1; height: 34px; background: rgba(18, 20, 23, 0.9); border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 8px; color: #ffffff; padding: 0 10px; font-size: 13px; font-weight: 700; outline: none;" />
              <button id="btn-confirm-delete-action" class="btn-3d-danger" disabled style="height: 34px; padding: 0 14px; font-size: 12px; font-weight: 800; opacity: 0.35; cursor: not-allowed; white-space: nowrap; border: none; border-radius: 8px;">
                Löschen
              </button>
              <button id="btn-cancel-delete" class="btn-action" style="height: 34px; padding: 0 12px; font-size: 12px; white-space: nowrap; border: none; border-radius: 8px;">
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    const toggleSoundBtn = document.getElementById('btn-toggle-sound');
    const sliderSfx = document.getElementById('slider-sfx-vol') as HTMLInputElement | null;
    const valSfx = document.getElementById('val-sfx-vol');
    const syncSfxUi = () => {
      const pct = soundFx.soundMuted ? 0 : Math.round((soundFx.sfxVolume ?? 1) * 100);
      if (valSfx) valSfx.textContent = soundFx.soundMuted ? 'Aus' : `${pct}%`;
      if (sliderSfx) sliderSfx.value = String(pct);
      if (toggleSoundBtn) {
        toggleSoundBtn.innerHTML = `${icon(soundFx.soundMuted ? 'volume-x' : 'volume-2', '', 13)}<span>${soundFx.soundMuted ? 'Aus' : 'An'}</span>`;
        toggleSoundBtn.className = soundFx.soundMuted ? 'btn-3d-secondary' : 'btn-action';
        refreshIcons(toggleSoundBtn);
      }
    };
    if (toggleSoundBtn) {
      toggleSoundBtn.onclick = () => {
        if (soundFx.soundMuted && (soundFx.sfxVolume ?? 1) <= 0.01) soundFx.setSfxVolume(0.8);
        else soundFx.toggleSoundMute();
        syncSfxUi();
      };
    }
    if (sliderSfx) {
      sliderSfx.oninput = (e: Event) => {
        soundFx.setSfxVolume(Number((e.target as HTMLInputElement).value) / 100);
        syncSfxUi();
      };
    }

    const toggleMusicBtn = document.getElementById('btn-toggle-music');
    const sliderMusic = document.getElementById('slider-music-vol') as HTMLInputElement | null;
    const valMusic = document.getElementById('val-music-vol');
    const syncMusicUi = () => {
      const pct = soundFx.musicMuted ? 0 : Math.round((soundFx.musicVolume ?? 1) * 100);
      if (valMusic) valMusic.textContent = soundFx.musicMuted ? 'Aus' : `${pct}%`;
      if (sliderMusic) sliderMusic.value = String(pct);
      if (toggleMusicBtn) {
        toggleMusicBtn.innerHTML = `${icon(soundFx.musicMuted ? 'volume-x' : 'music', '', 13)}<span>${soundFx.musicMuted ? 'Aus' : 'An'}</span>`;
        toggleMusicBtn.className = soundFx.musicMuted ? 'btn-3d-secondary' : 'btn-action';
        refreshIcons(toggleMusicBtn);
      }
    };
    if (toggleMusicBtn) {
      toggleMusicBtn.onclick = () => {
        if (soundFx.musicMuted && (soundFx.musicVolume ?? 1) <= 0.01) soundFx.setMusicVolume(0.8);
        else soundFx.toggleMusicMute();
        syncMusicUi();
      };
    }
    if (sliderMusic) {
      sliderMusic.oninput = (e: Event) => {
        soundFx.setMusicVolume(Number((e.target as HTMLInputElement).value) / 100);
        syncMusicUi();
      };
    }

    const toggleHapticsBtn = document.getElementById('btn-toggle-haptics');
    if (toggleHapticsBtn) {
      toggleHapticsBtn.onclick = () => {
        const enabled = haptics.toggle();
        toggleHapticsBtn.innerHTML = `
          ${icon('smartphone', '', 13)}
          <span>${enabled ? 'An' : 'Aus'}</span>
        `;
        toggleHapticsBtn.className = enabled ? 'btn-action' : 'btn-3d-secondary';
        refreshIcons(toggleHapticsBtn);
      };
    }

    const toggleFullscreenBtn = document.getElementById('btn-toggle-fullscreen');
    if (toggleFullscreenBtn) {
      toggleFullscreenBtn.onclick = async () => {
        try {
          if (!document.fullscreenElement) {
            if (document.documentElement.requestFullscreen) {
              await document.documentElement.requestFullscreen();
            } else if ((document.documentElement as any).webkitRequestFullscreen) {
              await (document.documentElement as any).webkitRequestFullscreen();
            }
          } else {
            if (document.exitFullscreen) {
              await document.exitFullscreen();
            } else if ((document as any).webkitExitFullscreen) {
              await (document as any).webkitExitFullscreen();
            }
          }
        } catch (err) {
          console.warn('Fullscreen toggle failed:', err);
        }
        const isFs = !!document.fullscreenElement;
        toggleFullscreenBtn.innerHTML = `
          ${icon(isFs ? 'minimize' : 'maximize', '', 13)}
          <span>${isFs ? 'Beenden' : 'An'}</span>
        `;
        toggleFullscreenBtn.className = isFs ? 'btn-3d-success' : 'btn-action';
        refreshIcons(toggleFullscreenBtn);
      };
    }

    const toggleTimeBtn = document.getElementById('btn-toggle-time-of-day');
    if (toggleTimeBtn) {
      toggleTimeBtn.onclick = () => {
        try {
          soundFx.playClick();
        } catch (_) {}
        const sc = this.scene;
        if (sc && sc.toggleSurfaceTheme) {
          const nextTheme = sc.toggleSurfaceTheme();
          const isNightNow = nextTheme === 'night';
          toggleTimeBtn.innerHTML = `
            ${icon(isNightNow ? 'moon' : 'sun', '', 13)}
            <span>${isNightNow ? 'Nacht' : 'Tag'}</span>
          `;
          toggleTimeBtn.className = isNightNow ? 'btn-3d-secondary' : 'btn-action';
          refreshIcons(toggleTimeBtn);
        }
      };
    }

    // Slots Aktionen
    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-start').forEach(btn => {
      btn.onclick = async () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const ok = await showInGameConfirm({
          title: `Neues Spiel in Slot ${slotId}`,
          message: `Neues Spiel in Slot ${slotId} starten? Dein aktueller Spielfortschritt wird zuvor gesichert.`,
          confirmLabel: 'Starten',
          cancelLabel: 'Abbrechen',
          danger: false,
          iconName: 'play'
        });
        if (ok) {
          SaveSystem.save(this.scene);
          SaveSystem.setActiveSlotId(slotId);
          SaveSystem.resetToNewGame(this.scene);
          SaveSystem.save(this.scene);
          soundFx.playPurchase();
          closeActiveModal(this.scene);
          if (this.scene) {
            this.scene.isPaused = false;
            this.scene.events.emit('notify', `Neues Spiel in Slot ${slotId} gestartet!`);
          }
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-load').forEach(btn => {
      btn.onclick = () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const currentActive = SaveSystem.getActiveSlotId();
        if (slotId !== currentActive) {
          SaveSystem.save(this.scene);
        }
        if (SaveSystem.loadSlot(this.scene, slotId)) {
          soundFx.playPurchase();
          closeActiveModal(this.scene);
          if (this.scene) {
            this.scene.isPaused = false;
            this.scene.events.emit('notify', `Slot ${slotId} geladen!`);
          }
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-save').forEach(btn => {
      btn.onclick = () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        if (SaveSystem.saveToSlot(this.scene, slotId)) {
          SaveSystem.setActiveSlotId(slotId);
          soundFx.playClick();
          this.scene.events.emit('notify', `💾 Spielstand in Slot ${slotId} gesichert!`);
          this.openSettingsView();
        }
      };
    });

    bodyEl.querySelectorAll<HTMLElement>('.btn-slot-delete').forEach(btn => {
      btn.onclick = async () => {
        const slotId = parseInt(btn.getAttribute('data-slot') || '1', 10);
        const ok = await showInGameConfirm({
          title: `Slot ${slotId} leeren?`,
          message: `Möchtest du den Spielstand in Slot ${slotId} wirklich unwiderruflich löschen?`,
          confirmLabel: 'Löschen',
          cancelLabel: 'Abbrechen',
          danger: true,
          iconName: 'trash-2'
        });
        if (ok) {
          SaveSystem.deleteSlot(slotId);
          soundFx.playClick();
          this.scene.events.emit('notify', `Slot ${slotId} gelöscht!`);
          this.openSettingsView();
        }
      };
    });

    // Entwicklermodus Presets
    bodyEl.querySelectorAll<HTMLElement>('.btn-dev-preset').forEach(btn => {
      btn.onclick = async () => {
        const preset = btn.getAttribute('data-preset') || '';
        const ok = await showInGameConfirm({
          title: `Preset [${preset.toUpperCase()}] laden?`,
          message: `Dein aktueller Slot wird mit diesem Test-Spielfortschritt überschrieben.`,
          confirmLabel: 'Überschreiben',
          cancelLabel: 'Abbrechen',
          danger: true,
          iconName: 'alert-triangle'
        });
        if (ok) {
          SaveSystem.loadDevPreset(this.scene, preset);
          ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
          this.openSettingsView();
        }
      };
    });

    const addMillionBtn = document.getElementById('btn-dev-add-million');
    if (addMillionBtn) {
      addMillionBtn.onclick = () => {
        if (this.player) {
          this.player.isDevCheatSave = true;
          this.player.cash = (this.player.cash || 0) + 1000000;
          if (!this.player.components) this.player.components = {};
          const devComps = [
            'iron_tube', 'bronze_gear', 'microprocessor', 'capacitor',
            'silver_coil', 'crystal_lens', 'plasma_regulator', 'spectrometer',
            'titan_bolt', 'graviton_core', 'quantum_core', 'quantum_processor'
          ];
          devComps.forEach(key => {
            this.player.components[key] = (this.player.components[key] || 0) + 50;
          });
          soundFx.playPurchase();
          this.scene.events.emit('notify', '💰 +€1.000.000 & 50x alle Bauteile gutgeschrieben!');
          this.update(0);
          this.openSettingsView();
        }
      };
    }

    const unlockAllBtn = document.getElementById('btn-dev-unlock-all');
    if (unlockAllBtn) {
      unlockAllBtn.onclick = () => {
        if (this.player) {
          this.player.isDevCheatSave = true;
          this.player.researchedTankTier = 10;
          this.player.researchedHullTier = 10;
          this.player.researchedDrillTier = 10;
          this.player.researchedEngineTier = 10;
          this.player.researchedCargoTier = 10;
          this.player.researchedSensorTier = 10;
          this.player.researchedTnt = 3;
          this.player.researchedStationTube = 3;
          this.player.researchedStationFuel = 3;
          ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
          this.scene.events.emit('notify', '🔬 Alle Baupläne im Labor erforscht!');
          this.update(0);
          this.openSettingsView();
        }
      };
    }

    // Verschlüsselte .vein-Datei exportieren
    const exportBtn = document.getElementById('btn-export-json');
    if (exportBtn) {
      exportBtn.onclick = () => {
        const slotId = SaveSystem.getActiveSlotId();
        const encrypted = SaveSystem.exportSlotEncrypted(slotId, this.scene);
        if (!encrypted) {
          toastManager.show('Kein Spielstand im aktiven Slot vorhanden.');
          return;
        }
        const blob = new Blob([encrypted], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vein-save-slot${slotId}.vein`;
        a.click();
        URL.revokeObjectURL(url);
        soundFx.playClick();
        toastManager.show(`Verschlüsselte Datei vein-save-slot${slotId}.vein gespeichert!`);
      };
    }

    // Datei importieren (.vein verschlüsselt ODER Legacy .json)
    const importBtn = document.getElementById('btn-import-json');
    const importFileInput = document.getElementById('input-import-file') as HTMLInputElement | null;
    if (importBtn && importFileInput) {
      importBtn.onclick = () => {
        importFileInput.value = '';
        importFileInput.click();
      };

      importFileInput.onchange = (e: Event) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
          const content = evt.target?.result;
          if (content && typeof content === 'string') {
            const activeId = SaveSystem.getActiveSlotId();
            if (SaveSystem.importSlotJSON(this.scene, activeId, content)) {
              ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
              haptics.levelUp();
              toastManager.show(`Spielstand erfolgreich in Slot ${activeId} importiert!`);
              this.openSettingsModal();
            } else {
              soundFx.playError?.();
              haptics.error();
              toastManager.show('Fehler: Datei ist kein gültiger oder ein beschädigter VEIN-Spielstand.');
            }
          }
        };
        reader.readAsText(file);
      };
    }

    // 1-Klick Verschlüsselten Code kopieren
    const copyCodeBtn = document.getElementById('btn-copy-save-code');
    if (copyCodeBtn) {
      copyCodeBtn.onclick = async () => {
        const slotId = SaveSystem.getActiveSlotId();
        const encrypted = SaveSystem.exportSlotEncrypted(slotId, this.scene);
        if (!encrypted) {
          toastManager.show('Kein Spielstand im aktiven Slot vorhanden.');
          return;
        }
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(encrypted);
            soundFx.playPurchase?.();
            haptics.tap();
            toastManager.show('Verschlüsselter VEIN-Speichercode in die Zwischenablage kopiert!');
            return;
          }
        } catch (_) {}
        // Fallback-Modal, falls Zwischenablage blockiert ist
        this.openSaveCodeModal('export', encrypted);
      };
    }

    // Verschlüsselten Code einfügen & laden
    const pasteCodeBtn = document.getElementById('btn-paste-save-code');
    if (pasteCodeBtn) {
      pasteCodeBtn.onclick = () => {
        soundFx.playClick?.();
        this.openSaveCodeModal('import');
      };
    }

    // Spielstand zurücksetzen
    const resetSaveBtn = document.getElementById('btn-reset-save');
    const deleteBox = document.getElementById('box-delete-confirm');
    const deleteInput = document.getElementById('input-confirm-delete') as HTMLInputElement | null;
    const deleteConfirmBtn = document.getElementById('btn-confirm-delete-action') as HTMLButtonElement | null;
    const deleteCancelBtn = document.getElementById('btn-cancel-delete');

    if (resetSaveBtn && deleteBox) {
      resetSaveBtn.onclick = () => {
        deleteBox.style.display = 'flex';
        resetSaveBtn.style.display = 'none';
        if (deleteInput) {
          deleteInput.value = '';
          deleteInput.focus();
        }
      };
    }

    if (deleteCancelBtn && deleteBox && resetSaveBtn) {
      deleteCancelBtn.onclick = () => {
        deleteBox.style.display = 'none';
        resetSaveBtn.style.display = 'flex';
        if (deleteInput) deleteInput.value = '';
      };
    }

    if (deleteInput && deleteConfirmBtn) {
      const checkMatch = () => {
        const isMatch = deleteInput.value.trim().toLowerCase() === 'delete';
        deleteConfirmBtn.disabled = !isMatch;
        deleteConfirmBtn.style.opacity = isMatch ? '1' : '0.35';
        deleteConfirmBtn.style.cursor = isMatch ? 'pointer' : 'not-allowed';
        return isMatch;
      };

      ['keydown', 'keyup', 'keypress'].forEach((evt) => {
        deleteInput.addEventListener(evt, (e: Event) => {
          e.stopPropagation();
          if (evt === 'keydown' && (e as KeyboardEvent).key === 'Enter' && checkMatch()) {
            executeDelete();
          }
        });
      });

      deleteInput.addEventListener('input', checkMatch);

      const executeDelete = () => {
        if (checkMatch()) {
          deleteConfirmBtn.innerText = 'Wird gelöscht...';
          deleteConfirmBtn.disabled = true;
          SaveSystem.clear();
          window.location.reload();
        }
      };

      deleteConfirmBtn.onclick = executeDelete;
    }
  }

  openGuideView(activeTab = 'controls') {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('book-open', '', 18)}
        <span>ERKLÄRUNGEN & ANLEITUNG</span>
      </div>
    `;

    const tabs = [
      { id: 'controls', label: 'Steuerung', icon: 'gamepad-2' },
      { id: 'base', label: 'Gebäude', icon: 'building-2' },
      { id: 'refinery', label: 'Erze & Fabrik', icon: 'factory' },
      { id: 'tips', label: 'Profi-Tipps', icon: 'lightbulb' }
    ];

    const tabButtonsHtml = tabs.map(t => `
      <button class="register-tab guide-tab-btn ${activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">
        ${icon(t.icon, '', 13)}
        <span>${t.label}</span>
      </button>
    `).join('');

    let contentHtml = '';

    if (activeTab === 'controls') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 800; color: #FA9549; text-transform: uppercase;">Steuerung & Bedienung</div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px;">
              <span style="color: #cbd5e1;">Fahren & Bohren</span>
              <span style="color: #94a3b8;">Joystick berühren & ziehen</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px;">
              <span style="color: #cbd5e1;">Jetpack-Aufstieg</span>
              <span style="color: #94a3b8;">Joystick nach oben ziehen</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px;">
              <span style="color: #cbd5e1;">Tablet & Fahrzeug-Menü</span>
              <span style="color: #94a3b8;">Status-Anzeige oben links oder Menü-Button</span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px;">
              <span style="color: #cbd5e1;">Gebäude betreten</span>
              <span style="color: #94a3b8;">Vor das Gebäude fahren oder antippen</span>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'base') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('mail', '', 14)} Tablet-Postfach & Aufträge</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Hier landen alle Aufträge von Konzernleitung und Geologen. Bei bestehendem VEIN-Link Signal auch direkt unter Tage abrufbar.</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #fbbf24; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('coins', '', 14)} Erzbörse</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Verkaufe geförderte Rohstoffe und Fabrik-Erzeugnisse. Bietet freie Mengenauswahl und Sofort-Verkauf aller Erze.</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #34d399; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('wrench', '', 14)} Hangar (Werkstatt, Ausrüstung & Versicherung)</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Montage erforschter Module, Kauf von Ausrüstung (Repeater, Notfallsets, Stationen) sowie optionaler Bergungsschutz. Automatisches Auftanken und Reparieren an der Plattform.</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #fb923c; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('factory', '', 14)} Fabrik & Raffinerie</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Schmelze Roherze zu Barren oder kombiniere Erze zu Industrie-Bauteilen wie Stahl-Rohren, Bronze-Getrieben und Platinen.</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #c084fc; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('microscope', '', 14)} Labor</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Erforsche neue Fahrzeug-Module sowie Infrastruktur (Sprengtechnik, Notfallsets, Funk-Repeater und Untertage-Stationen).</div>
          </div>
        </div>
      `;
    } else if (activeTab === 'refinery') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549; margin-bottom: 3px;">Tiefenschichten & Mineralien</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.5;">
              • <strong>0–50 m (Humus):</strong> Kohle, Kupfer, Eisen<br>
              • <strong>50–180 m (Schiefer):</strong> Eisen, Zinn, Silber<br>
              • <strong>180–480 m (Granit):</strong> Silber, Gold, Smaragd<br>
              • <strong>480–950 m (Obsidian):</strong> Saphir, Rubin, Diamant<br>
              • <strong>>950 m (Urgestein):</strong> Titan, Platin, Uran, Dunkelmaterie
            </div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #fb923c; margin-bottom: 3px;">Fabrikstrecke (3 Stationen)</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">
              1. <strong>Zufuhr:</strong> Erze unten einwerfen oder Produkt-Herstellung anstoßen.<br>
              2. <strong>Hochofen:</strong> Schmilzt Ware vollautomatisch mit Timer und Ladebalken.<br>
              3. <strong>Ausgang:</strong> Fertige Barren abholen (für die Börse) oder direkt per Sofort-Verkauf zu Geld machen.
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'tips') {
      contentHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #10b981; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('fuel', '', 14)} Treibstoff & Betankung</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Fahren, Steigflug und insbesondere das Bohren durch Gestein verbrauchen Treibstoff. Parke an der Hangar-Plattform an der Oberfläche – das Tankkabel füllt deinen Tank kostenlos auf.</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #FA9549; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('wind', '', 14)} Steigflug & Schubdüsen</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Halte <strong>W</strong> oder <strong>↑</strong> gedrückt, um mit dem Triebwerk aufzusteigen. Der Aufstieg verbraucht Treibstoff – plane deine Rückkehr rechtzeitig!</div>
          </div>
          <div style="background: rgba(18, 20, 23, 0.65); border: none; border-radius: 10px; padding: 10px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.2);">
            <div style="font-size: 12px; font-weight: 700; color: #f87171; margin-bottom: 2px; display: flex; align-items: center; gap: 5px;">${icon('shield-alert', '', 14)} 3 Kostenlose Notfall-Rettungen</div>
            <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">Wenn dein Tank tief unten leer wird oder du festsitzt, öffne das Spielmenü und nutze die Notfall-Rettung. Die ersten 3 Rettungen sind gratis!</div>
          </div>
        </div>
      `;
    }

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 12px; max-width: 580px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 8px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <div class="register-tab-container" style="display: flex; flex-direction: column; width: 100%; gap: 0 !important; row-gap: 0 !important;">
          <div class="register-tab-bar" style="width: 100%;">
            ${tabButtonsHtml}
          </div>
          <div class="register-tab-panel">
            ${contentHtml}
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    bodyEl.querySelectorAll<HTMLElement>('.guide-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const tabId = btn.getAttribute('data-tab') || 'controls';
        this.openGuideView(tabId);
      };
    });
  }

  openAboutView() {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        ${icon('info', '', 18)}
        <span>ÜBER DAS SPIEL</span>
      </div>
    `;

    const isDevUnlocked = !!(this.devModeUnlocked || (typeof localStorage !== 'undefined' && localStorage.getItem('vein_dev_mode') === '1'));

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 12px; max-width: 540px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
        <button id="btn-back-to-menu" class="btn-action" style="height: 32px; padding: 0 14px; font-size: 11.5px; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; border: none; border-radius: 8px;">
          ${icon('arrow-left', '', 14)}
          <span>Zurück zum Spielmenü</span>
        </button>

        <!-- Spiel-Header / App-Info (Branchenstandard) -->
        <div style="background: rgba(18, 20, 23, 0.78); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px; padding: 18px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 6px;">
          <div style="width: 54px; height: 54px; border-radius: 12px; overflow: hidden; border: 1.5px solid rgba(250, 149, 73, 0.55); box-shadow: 0 4px 16px rgba(0,0,0,0.45);">
            <img src="/icon.png" alt="VEIN Icon" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
          </div>
          <div style="font-family: var(--font-display); font-size: 22px; font-weight: 800; letter-spacing: 0.16em; color: #f8fafc; text-transform: uppercase; line-height: 1.1;">
            VEIN
          </div>
          <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #94a3b8; text-transform: uppercase;">
            Benevolent Games
          </div>
          <div id="about-version-entry" style="margin-top: 2px; display: inline-block; padding: 3px 10px; background: rgba(250, 149, 73, 0.12); border: 1px solid rgba(250, 149, 73, 0.3); border-radius: 2px; font-family: var(--font-mono); font-size: 11px; font-weight: 700; color: #FA9549; cursor: pointer; user-select: none; transition: all 0.15s ease;" title="Tippe hier">
            Version ${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.4'}
          </div>
          <div id="about-dev-status" style="margin-top: 6px; font-size: 10.5px; color: #fbbf24; font-weight: 700; display: ${isDevUnlocked ? 'block' : 'none'};">
            Entwicklermodus aktiv · Hinweis: Nutzung schließt den Spielstand vom Online-Highscore aus.
          </div>
        </div>

        <!-- Rechtliches & Datenschutz -->
        <div style="background: rgba(18, 20, 23, 0.68); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 6px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; color: #f8fafc; font-family: var(--font-display); font-size: 12.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">
            ${icon('shield-check', '', 15)}
            <span>RECHTLICHES &amp; DATENSCHUTZ</span>
          </div>
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.07); border-radius: 4px; color: #e2e8f0; text-decoration: none; font-size: 12px; font-weight: 600;">
            <span>Datenschutzerklärung</span>
            <span style="color: #FA9549; display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700;">Öffnen ${icon('external-link', '', 13)}</span>
          </a>
        </div>

        <!-- Lizenzen & Open-Source-Rechtshinweise -->
        <div style="background: rgba(18, 20, 23, 0.65); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.2);">
          <div style="display: flex; align-items: center; gap: 8px; color: #f8fafc; font-size: 12.5px; font-weight: 700;">
            ${icon('file-text', '', 15)}
            <span>OPEN-SOURCE-LIZENZEN & RECHTSHINWEISE</span>
          </div>
          <div style="font-size: 11px; color: #94a3b8; line-height: 1.4;">
            Dieses Spiel verwendet quelloffene Komponenten gemäß den jeweiligen Lizenzbestimmungen:
          </div>

          <!-- Phaser Lizenz -->
          <div style="background: rgba(10, 15, 29, 0.8); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Phaser (v4.2.1)</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">MIT License</span>
            </div>
            <pre style="margin: 0; padding: 0; font-family: monospace; font-size: 9.5px; color: #94a3b8; white-space: pre-wrap; line-height: 1.4; max-height: 140px; overflow-y: auto; background: transparent; border: none;">The MIT License (MIT)

Copyright (c) 2026 Richard Davey, Phaser Studio Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.</pre>
          </div>

          <!-- Lucide Icons Lizenz -->
          <div style="background: rgba(10, 15, 29, 0.8); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Lucide Icons</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">ISC / MIT License</span>
            </div>
            <pre style="margin: 0; padding: 0; font-family: monospace; font-size: 9.5px; color: #94a3b8; white-space: pre-wrap; line-height: 1.4; max-height: 140px; overflow-y: auto; background: transparent; border: none;">ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.</pre>
          </div>

          <!-- Lokale Schriftarten (SIL OFL 1.1) -->
          <div style="background: rgba(10, 15, 29, 0.8); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.06); padding-bottom: 4px;">
              <strong style="color: #FA9549; font-size: 11.5px;">Rajdhani · Space Grotesk · JetBrains Mono</strong>
              <span style="color: #64748b; font-size: 10px; font-family: monospace;">SIL OFL 1.1</span>
            </div>
            <div style="font-size: 9.5px; color: #94a3b8; line-height: 1.4;">
              Lokal eingebundene Open-Source-Schriftarten unter der SIL Open Font License 1.1 (kein externer Font-Server-Abruf).
            </div>
          </div>

          <!-- Urheberrecht Benevolent Games -->
          <div style="padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.06); font-size: 10.5px; color: #64748b; text-align: center;">
            © 2026 Benevolent Games. Alle Rechte vorbehalten.
          </div>
        </div>
      </div>
    `;

    refreshIcons(modalEl);

    const backBtn = document.getElementById('btn-back-to-menu');
    if (backBtn) {
      backBtn.onclick = () => this.openPauseMenu();
    }

    // Geheimes 5-fach Tippen auf die Versionsanzeige
    const versionEl = document.getElementById('about-version-entry');
    const devStatusEl = document.getElementById('about-dev-status');
    if (versionEl) {
      let clickCount = 0;
      let clickTimer: ReturnType<typeof setTimeout> | null = null;

      versionEl.onclick = () => {
        clickCount++;
        if (clickTimer) clearTimeout(clickTimer);

        // Feedback-Animation
        versionEl.style.transform = 'scale(0.92)';
        setTimeout(() => {
          versionEl.style.transform = 'scale(1)';
        }, 100);

        if (clickCount >= 5) {
          clickCount = 0;
          const currentlyOn = !!(this.devModeUnlocked || localStorage.getItem('vein_dev_mode') === '1');
          const nextState = !currentlyOn;
          this.devModeUnlocked = nextState;
          try {
            if (nextState) localStorage.setItem('vein_dev_mode', '1');
            else localStorage.removeItem('vein_dev_mode');
          } catch (e) {
            console.warn(e);
          }
          if (devStatusEl) {
            devStatusEl.style.display = nextState ? 'block' : 'none';
          }
          if (nextState) {
            ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
            toastManager.show('Entwicklermodus freigeschaltet! Hinweis: Nutzung schließt den Spielstand vom Online-Highscore aus.');
          } else {
            soundFx.playClick?.();
            toastManager.show('Entwicklermodus ausgeblendet.');
          }
          return;
        }

        clickTimer = setTimeout(() => {
          clickCount = 0;
        }, 1500);
      };
    }
  }

  openSettingsModal() {
    this.openPauseMenu();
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

  /**
   * Minimalistisches, nicht-blockierendes Schicht-Banner beim Betreten einer neuen geologischen Zone.
   */
  showLayerBanner(title: string, subtitle = ''): void {
    if (typeof document === 'undefined' || !title) return;
    if (document.body.classList.contains('modal-open') || document.body.classList.contains('tutorial-open')) return;
    // Nicht über einen aktiven Toast oder Schichtbericht legen
    if (toastManager?.toasts?.size > 0 || document.getElementById('vein-offline-shift-report')) return;

    const existing = document.getElementById('vein-layer-banner');
    if (existing) existing.remove();
    if (this._layerBannerTimer) clearTimeout(this._layerBannerTimer);

    const el = document.createElement('div');
    el.id = 'vein-layer-banner';
    el.style.cssText = `
      position: fixed;
      top: max(62px, calc(env(safe-area-inset-top) + 52px));
      left: 50%;
      transform: translateX(-50%) translateY(-6px);
      z-index: 290;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 8px 22px;
      background: linear-gradient(90deg, transparent 0%, rgba(12, 15, 20, 0.84) 18%, rgba(12, 15, 20, 0.84) 82%, transparent 100%);
      opacity: 0;
      transition: opacity 0.35s ease, transform 0.35s ease;
      user-select: none;
    `;
    el.innerHTML = `
      <div style="width: 110px; height: 1px; background: linear-gradient(90deg, transparent, rgba(250, 149, 73, 0.85), transparent);"></div>
      <div style="font-family: var(--font-display); font-size: 16px; font-weight: 700; letter-spacing: 0.24em; padding-left: 0.24em; color: #F8FAFC; text-transform: uppercase; text-shadow: 0 2px 10px rgba(0,0,0,0.95); white-space: nowrap;">${title}</div>
      ${subtitle ? `<div style="font-family: var(--font-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.16em; color: #FA9549; text-transform: uppercase; white-space: nowrap;">${subtitle}</div>` : ''}
      <div style="width: 110px; height: 1px; background: linear-gradient(90deg, transparent, rgba(250, 149, 73, 0.55), transparent);"></div>
    `;

    document.body.appendChild(el);
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translateX(-50%) translateY(0)';
    });

    this._layerBannerTimer = setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(-50%) translateY(-4px)';
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 380);
    }, 2400);
  }

  /**
   * Kompaktes „Willkommen zurück“-Schichtbericht-Banner nach >= 60s Abwesenheit.
   */
  showOfflineShiftReport(report: OfflineShiftReport | null): void {
    if (!report) return;
    const { offlineSec = 0, earthFinished = 0, marsFinished = 0, ppCash = 0, droneOresAdded = 0 } = report;
    if ((earthFinished + marsFinished + ppCash + droneOresAdded) <= 0) return;

    const existing = document.getElementById('vein-offline-shift-report');
    if (existing) existing.remove();

    const minsTotal = Math.floor(offlineSec / 60);
    const hours = Math.floor(minsTotal / 60);
    const mins = minsTotal % 60;
    const timeLabel = hours > 0
      ? (mins > 0 ? `${hours} Std. ${mins} Min.` : `${hours} Std.`)
      : `${Math.max(1, minsTotal)} Min.`;

    const rows = [];
    if (ppCash > 0) {
      rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:12px;">
        <span style="color:#CBD5E1; display:inline-flex; align-items:center; gap:6px;">${icon('zap', '', 13)} Kraftwerk-Einnahmen</span>
        <strong style="color:#4ADE80; font-family:'JetBrains Mono', monospace;">+€${ppCash.toLocaleString('de-DE')}</strong>
      </div>`);
    }
    if (earthFinished > 0) {
      rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:12px;">
        <span style="color:#CBD5E1; display:inline-flex; align-items:center; gap:6px;">${icon('factory', '', 13)} Fabrik-Aufträge fertig</span>
        <strong style="color:#FA9549; font-family:'JetBrains Mono', monospace;">${earthFinished}× abholbereit</strong>
      </div>`);
    }
    if (marsFinished > 0) {
      rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:12px;">
        <span style="color:#CBD5E1; display:inline-flex; align-items:center; gap:6px;">${icon('orbit', '', 13)} Mars-Industrie fertig</span>
        <strong style="color:#F87171; font-family:'JetBrains Mono', monospace;">${marsFinished}× abholbereit</strong>
      </div>`);
    }
    if (droneOresAdded > 0) {
      rows.push(`<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:12px;">
        <span style="color:#CBD5E1; display:inline-flex; align-items:center; gap:6px;">${icon('bot', '', 13)} Drohnen-Erzlieferung</span>
        <strong style="color:#38BDF8; font-family:'JetBrains Mono', monospace;">+${droneOresAdded} Erze im Depot</strong>
      </div>`);
    }

    const banner = document.createElement('div');
    banner.id = 'vein-offline-shift-report';
    banner.style.cssText = `
      position: fixed;
      top: max(68px, calc(env(safe-area-inset-top) + 58px));
      left: 50%;
      transform: translateX(-50%);
      z-index: 9500;
      width: min(370px, calc(100vw - 24px));
      background: #14181F;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-top: 2px solid #FA9549;
      border-radius: 2px;
      box-shadow: 0 18px 42px rgba(0,0,0,0.72);
      padding: 12px 14px;
      color: #F8FAFC;
      font-family: var(--font-family);
    `;
    banner.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding-bottom:7px; border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="color:#FA9549; display:inline-flex;">${icon('clipboard-check', '', 16)}</span>
          <div>
            <div style="font-size:11px; font-weight:800; letter-spacing:0.8px; color:#FA9549; text-transform:uppercase;">Willkommen zurück</div>
            <div style="font-size:10.5px; color:#94A3B8;">Schichtbericht · Abwesenheit: ${timeLabel}</div>
          </div>
        </div>
        <button id="btn-close-offline-report" style="height:26px; padding:0 10px; border-radius:6px; border:1px solid rgba(250,149,73,0.45); background:rgba(250,149,73,0.16); color:#FDE68A; font-size:10.5px; font-weight:800; letter-spacing:0.4px; cursor:pointer;">OK</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${rows.join('')}
      </div>
    `;

    document.body.appendChild(banner);
    refreshIcons(banner);

    const dismiss = () => {
      if (banner.parentNode) banner.parentNode.removeChild(banner);
    };
    const okBtn = banner.querySelector<HTMLElement>('#btn-close-offline-report');
    if (okBtn) okBtn.onclick = dismiss;
    setTimeout(dismiss, 14000);
  }

  /**
   * Sauberes In-Game-Modal zum Einfügen (oder manuellen Kopieren) eines verschlüsselten VEIN1-Speichercodes.
   */
  openSaveCodeModal(mode = 'import', presetCode = ''): void {
    const existing = document.getElementById('vein-save-code-modal');
    if (existing) existing.remove();

    const isImport = mode === 'import';
    const overlay = document.createElement('div');
    overlay.id = 'vein-save-code-modal';
    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 10050;
      background: rgba(6, 9, 14, 0.82);
      backdrop-filter: blur(5px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    `;

    overlay.innerHTML = `
      <div style="width: min(440px, 100%); background: linear-gradient(160deg, #131822, #0b0e14); border: 1px solid rgba(250, 149, 73, 0.45); border-radius: 12px; padding: 16px; box-shadow: 0 22px 50px rgba(0,0,0,0.75); color: #F8FAFC; font-family: 'Inter', sans-serif; display: flex; flex-direction: column; gap: 10px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:7px;">
            <span style="color:#FA9549; display:inline-flex;">${icon(isImport ? 'clipboard-paste' : 'copy', '', 16)}</span>
            <strong style="font-size:13px; letter-spacing:0.4px; text-transform:uppercase;">${isImport ? 'VEIN-Speichercode einfügen' : 'VEIN-Speichercode kopieren'}</strong>
          </div>
          <button id="btn-close-save-code-modal" style="width:28px; height:28px; border-radius:6px; border:1px solid rgba(255,255,255,0.12); background:rgba(255,255,255,0.05); color:#CBD5E1; cursor:pointer; display:inline-flex; align-items:center; justify-content:center;">${icon('x', '', 14)}</button>
        </div>
        <div style="font-size:11.5px; color:#94A3B8; line-height:1.45;">
          ${isImport
            ? 'Füge hier deinen verschlüsselten <code style="color:#FDE68A;">VEIN1:...</code> Code ein, um deinen Spielstand direkt in den aktiven Slot zu laden.'
            : 'Markiere und kopiere diesen verschlüsselten Code, um deinen Spielstand auf ein anderes Gerät zu übertragen.'}
        </div>
        <textarea id="vein-save-code-textarea" rows="5" spellcheck="false" placeholder="VEIN1:..." style="width:100%; box-sizing:border-box; resize:vertical; background:#090C11; color:#E2E8F0; border:1px solid rgba(255,255,255,0.14); border-radius:8px; padding:10px; font-family:'JetBrains Mono', monospace; font-size:11px; line-height:1.4; outline:none;">${presetCode ? presetCode.replace(/</g, '&lt;') : ''}</textarea>
        <div id="vein-save-code-error" style="display:none; font-size:11px; color:#FCA5A5; background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.35); border-radius:6px; padding:6px 9px;"></div>
        <div style="display:flex; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
          ${isImport ? `
            <button id="btn-paste-from-clipboard" class="btn-3d-secondary" style="height:32px; padding:0 12px; font-size:11px; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:5px;">
              ${icon('clipboard', '', 12)} Zwischenablage
            </button>
            <button id="btn-confirm-save-code-import" class="btn-buy" style="height:32px; padding:0 14px; font-size:11.5px; font-weight:800; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:6px;">
              ${icon('check', '', 13)} Spielstand laden
            </button>
          ` : `
            <button id="btn-select-save-code" class="btn-buy" style="height:32px; padding:0 14px; font-size:11.5px; font-weight:800; border:none; border-radius:6px; display:inline-flex; align-items:center; gap:6px;">
              ${icon('copy', '', 13)} Alles markieren
            </button>
          `}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    refreshIcons(overlay);

    const textarea = overlay.querySelector<HTMLTextAreaElement>('#vein-save-code-textarea');
    const errEl = overlay.querySelector<HTMLElement>('#vein-save-code-error');
    const close = () => {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const closeBtn = overlay.querySelector<HTMLElement>('#btn-close-save-code-modal');
    if (closeBtn) closeBtn.onclick = close;
    overlay.addEventListener('click', (e: MouseEvent) => {
      if (e.target === overlay) close();
    });

    if (isImport) {
      if (textarea) textarea.focus();
      const clipBtn = overlay.querySelector<HTMLElement>('#btn-paste-from-clipboard');
      if (clipBtn) {
        clipBtn.onclick = async () => {
          try {
            if (navigator.clipboard && navigator.clipboard.readText) {
              const txt = await navigator.clipboard.readText();
              if (textarea) textarea.value = txt;
              if (errEl) errEl.style.display = 'none';
            }
          } catch (_) {
            if (errEl) {
              errEl.textContent = 'Zwischenablage-Zugriff blockiert – bitte manuell mit Strg+V / Einfügen einfügen.';
              errEl.style.display = 'block';
            }
          }
        };
      }
      const confirmBtn = overlay.querySelector<HTMLElement>('#btn-confirm-save-code-import');
      if (confirmBtn) {
        confirmBtn.onclick = () => {
          const raw = textarea ? textarea.value.trim() : '';
          try {
            SaveSystem.decodeSaveCode(raw); // Vorab prüfen für genaue Fehlermeldung
          } catch (decodeErr: any) {
            soundFx.playError?.();
            haptics.error();
            if (errEl) {
              errEl.textContent = decodeErr?.message || 'Ungültiger Speichercode.';
              errEl.style.display = 'block';
            }
            return;
          }
          const activeId = SaveSystem.getActiveSlotId();
          if (SaveSystem.importSlotJSON(this.scene, activeId, raw)) {
            ((soundFx as any).playLevelUp || soundFx.playPurchase)?.();
            haptics.levelUp();
            close();
            toastManager.show(`Spielstand erfolgreich in Slot ${activeId} geladen!`);
            this.openSettingsModal();
          } else {
            soundFx.playError?.();
            haptics.error();
            if (errEl) {
              errEl.textContent = 'Spielstand konnte nicht geladen werden.';
              errEl.style.display = 'block';
            }
          }
        };
      }
    } else {
      const selBtn = overlay.querySelector<HTMLElement>('#btn-select-save-code');
      if (selBtn && textarea) {
        selBtn.onclick = () => {
          textarea.focus();
          textarea.select();
          try { document.execCommand('copy'); } catch (_) {}
          toastManager.show('Code markiert!');
        };
      }
    }
  }
}
