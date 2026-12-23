import { icon, refreshIcons } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { closeActiveModal } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard } from './MenuShell.js';
import { MINE_ENTRANCE_GX_START, MINE_ENTRANCE_GX_END } from '../core/GridSystem.js';

export interface MapPOI {
  gx: number;
  gy: number;
  name: string;
  type: string;
}

export type MapMode = 'select' | 'pan';

export function clampMapZoom(z: number): number {
  return Math.max(0.25, Math.min(3.5, z));
}

export function calculatePoiDistanceMeters(fromGx: number, fromGy: number, toGx: number, toGy: number): number {
  const distBlocks = Math.round(Math.hypot(toGx - fromGx, toGy - fromGy));
  return Math.round(distBlocks * 1.5);
}

/**
 * MapModal.ts
 * Interaktive Vollbild-Minenkarte mit Zoom, Pan, POIs und Navigationsfunktion.
 */
export class MapModal {
  scene: any;
  player: any;
  baseSystem: any;
  hud: any;

  isOpen: boolean;
  zoom: number;
  panX: number;
  panY: number;
  isDragging: boolean;
  hasDragged: boolean;
  dragStartX: number;
  dragStartY: number;
  mouseDownScreenX: number;
  mouseDownScreenY: number;
  touchStartX: number;
  touchStartY: number;
  activeMode: MapMode;
  hoverGx: number | null;
  hoverGy: number | null;

  activeWaypoint: MapPOI | null;
  selectedPOI: MapPOI | null;

  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  animId: number | null;
  modalEl: HTMLElement | null = null;
  settingsOpen: boolean = false;
  _onWindowResize: (() => void) | null = null;
  _onWindowMouseMove: ((e: MouseEvent) => void) | null = null;
  _onWindowMouseUp: ((e: MouseEvent) => void) | null = null;

  constructor(scene: any, player: any, baseSystem: any, hud: any) {
    this.scene = scene;
    this.player = player;
    this.baseSystem = baseSystem;
    this.hud = hud;

    this.isOpen = false;
    this.zoom = 1.0;
    this.panX = 0;
    this.panY = 0;
    this.isDragging = false;
    this.hasDragged = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.mouseDownScreenX = 0;
    this.mouseDownScreenY = 0;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.activeMode = 'select'; // 'select' (Ziel wählen) | 'pan' (Verschieben)
    this.hoverGx = null;
    this.hoverGy = null;

    // Aktives Navigationsziel (Waypoint)
    this.activeWaypoint = null; // { gx, gy, name, type }
    this.selectedPOI = null;

    this.canvas = null;
    this.ctx = null;
    this.animId = null;

    this.initDOM();
    this.initGlobalEvents();
  }

  initDOM(): void {
    if (typeof document === 'undefined') return;
    let modalEl = document.getElementById('map-modal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'map-modal';
      modalEl.className = 'map-modal-container';
      modalEl.style.display = 'none';
      const container = document.getElementById('game-container') || document.body;
      container.appendChild(modalEl);
    }
    this.modalEl = modalEl;
  }

  initGlobalEvents(): void {
    if (typeof window === 'undefined') return;
    this._onWindowResize = () => {
      if (this.isOpen) this.resizeCanvas();
    };
    this._onWindowMouseMove = (e: MouseEvent) => {
      if (!this.isOpen) return;
      this.onGlobalMouseMove(e);
    };
    this._onWindowMouseUp = (e: MouseEvent) => {
      if (!this.isOpen) return;
      this.onGlobalMouseUp(e);
    };

    window.addEventListener('resize', this._onWindowResize);
    window.addEventListener('mousemove', this._onWindowMouseMove);
    window.addEventListener('mouseup', this._onWindowMouseUp);
  }

  destroy(): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.stopLoop();
    }
    if (typeof window !== 'undefined') {
      if (this._onWindowResize) {
        window.removeEventListener('resize', this._onWindowResize);
        this._onWindowResize = null;
      }
      if (this._onWindowMouseMove) {
        window.removeEventListener('mousemove', this._onWindowMouseMove);
        this._onWindowMouseMove = null;
      }
      if (this._onWindowMouseUp) {
        window.removeEventListener('mouseup', this._onWindowMouseUp);
        this._onWindowMouseUp = null;
      }
    }
  }

  open(): void {
    this.stopLoop();
    this.isOpen = true;
    this.isDragging = false;
    this.hasDragged = false;
    this.activeMode = 'select'; // Immer standardmäßig im Ziel-Wählen-Modus!
    this.hoverGx = null;
    this.hoverGy = null;
    soundFx.playClick?.();

    if (this.scene) {
      this.scene.isPaused = true;
    }
    document.body.classList.add('modal-open');
    document.body.classList.remove('map-modal-open');
    if (this.hud) {
      this.hud.update(true);
    }

    this.render();
    const sig = this.baseSystem?.getVeinLinkSignal
      ? this.baseSystem.getVeinLinkSignal()
      : { connected: true };
    if (sig.connected !== false) {
      this.centerOnPlayer();
      this.startLoop();
    }
  }

  stopLoop(): void {
    this.isOpen = false;
    this.isDragging = false;
    this.hasDragged = false;
    if (this.animId) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (this.modalEl) {
      this.modalEl.style.display = 'none';
    }
    document.body.classList.remove('map-modal-open');
  }

  close(): void {
    if (!this.isOpen) return;
    this.stopLoop();
    closeActiveModal(this.scene);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  render(): void {
    const buildingModalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!buildingModalEl || !titleEl || !bodyEl) return;

    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; color: #FA9549;">
        ${icon('navigation', '', 18)}
        <span>MINEN-NAVI</span>
      </div>
    `;

    const sig = this.baseSystem?.getVeinLinkSignal
      ? this.baseSystem.getVeinLinkSignal()
      : { connected: true, bars: 4, minDist: 0, range: 65 };
    if (sig.connected === false) {
      const offlineHtml = `
        <div class="vein-tablet-offline-box">
          <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 42px; height: 42px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
            ${icon('wifi-off', '', 21)}
          </div>
          <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">KEIN EMPFANG</div>
          <div style="font-size: 11.5px; color: #94A3B8; text-align: center; max-width: 300px; line-height: 1.45;">
            Minen-Navi &amp; Mini-Map benötigen Funkverbindung.<br/>
            Abstand: <strong style="color: #F87171;">${sig.minDist ?? 0} m</strong> / max. ${sig.range || 65} m · Repeater im Schacht platzieren.
          </div>
        </div>
      `;
      bodyEl.innerHTML = wrapTabletShell(
        this.scene,
        renderPdaBar(this.scene, 'map'),
        offlineHtml,
        'tablet-map-main'
      );
      armModalGhostClickGuard(buildingModalEl);
      buildingModalEl.style.display = 'flex';
      bindPdaBar(bodyEl, this.scene);
      refreshIcons(buildingModalEl);
      this.canvas = null;
      this.ctx = null;
      return;
    }

    const minimapOn = this.hud ? this.hud.isMinimapEnabled : (localStorage.getItem('vein_minimap_enabled') !== 'false');
    const curZoom = this.hud ? (this.hud.minimapZoomLevel || 1.0) : (Number(localStorage.getItem('vein_minimap_zoom')) || 1.0);
    const curPos = this.hud ? (this.hud.minimapPosition || 'top-left') : (localStorage.getItem('vein_minimap_position') || 'top-left');
    const showSettings = !!this.settingsOpen;

    const mapInnerHtml = `
      <div class="tablet-map-root">
        <!-- Interaktive Kartenfläche nutzt die volle Höhe & Breite des Tablet-Displays -->
        <div class="map-canvas-wrapper mode-select" id="map-canvas-wrapper" style="position: relative; width: 100%; border-radius: 4px; overflow: hidden; border: 1px solid #2A2F37; background: #0B111C;">
          <canvas id="map-viewport-canvas" style="width: 100%; height: 100%; display: block;"></canvas>

          <!-- Schwebende Navi-Steuerung oben rechts direkt auf der Karte -->
          <div style="position: absolute; top: 8px; right: 8px; z-index: 12; display: inline-flex; align-items: center; gap: 4px;">
            <button type="button" id="map-btn-settings" class="btn-3d-secondary" style="height: 26px; padding: 0 8px; font-size: 10.5px; display: inline-flex; align-items: center; gap: 4px; background: ${showSettings ? 'rgba(250, 149, 73, 0.22)' : 'rgba(18, 20, 23, 0.85)'}; border-color: ${showSettings ? '#FA9549' : ''}; color: ${showSettings ? '#FA9549' : ''};" title="Minimap-Einstellungen">
              ${icon('settings-2', '', 12)} <span>Minimap</span>
            </button>
            <button type="button" id="map-btn-center" class="btn-3d-secondary" style="height: 26px; padding: 0 9px; font-size: 10.5px; display: inline-flex; align-items: center; gap: 4px; background: rgba(18, 20, 23, 0.85);">
              ${icon('crosshair', '', 12)} <span>Zentrieren</span>
            </button>
            <button type="button" id="map-btn-zoom-out" class="btn-3d-secondary" style="width: 26px; height: 26px; padding: 0; font-size: 13px; font-weight: 800; background: rgba(18, 20, 23, 0.85);">−</button>
            <button type="button" id="map-btn-zoom-in" class="btn-3d-secondary" style="width: 26px; height: 26px; padding: 0; font-size: 13px; font-weight: 800; background: rgba(18, 20, 23, 0.85);">+</button>
          </div>

          ${showSettings ? `
            <!-- Aufklappbare Minimap-Einstellungen direkt in der Navi-App -->
            <div id="map-settings-popover" style="position: absolute; top: 40px; right: 8px; z-index: 15; width: 255px; background: rgba(18, 20, 23, 0.96); border: 1px solid #3A414C; border-top: 2px solid #FA9549; border-radius: 2px; padding: 10px 12px; box-shadow: 0 12px 30px rgba(0,0,0,0.75); display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <span style="font-size: 11px; font-weight: 700; color: #F8FAFC;">Cockpit-Minimap</span>
                <button type="button" id="map-toggle-minimap" style="width: 40px; height: 22px; border: none; border-radius: 11px; cursor: pointer; background: ${minimapOn ? '#10B981' : '#2A2F37'}; position: relative; transition: background 0.2s ease;">
                  <span style="position: absolute; top: 2px; left: ${minimapOn ? '20px' : '2px'}; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: left 0.2s ease; display: block;"></span>
                </button>
              </div>
              ${minimapOn ? `
                <div style="display: flex; flex-direction: column; gap: 4px;">
                  <span style="font-size: 10px; font-weight: 700; color: #94A3B8; text-transform: uppercase;">Zoom</span>
                  <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;">
                    ${[
                      { z: 1.0, label: '25m' },
                      { z: 0.25, label: '100m' },
                      { z: 0.1, label: '250m' },
                      { z: 0.05, label: '500m' }
                    ].map(o => `
                      <button type="button" class="navi-minimap-zoom-btn" data-zoom="${o.z}" style="padding: 4px 2px; font-size: 10px; font-weight: 800; border-radius: 1px; border: 1px solid ${curZoom === o.z ? '#FA9549' : 'rgba(255,255,255,0.1)'}; background: ${curZoom === o.z ? 'rgba(250,149,73,0.2)' : '#121417'}; color: ${curZoom === o.z ? '#FA9549' : '#94A3B8'}; cursor: pointer;">${o.label}</button>
                    `).join('')}
                  </div>
                </div>
                <div style="display: flex; flex-direction: column; gap: 4px;">
                  <span style="font-size: 10px; font-weight: 700; color: #94A3B8; text-transform: uppercase;">Position</span>
                  <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px;">
                    ${[
                      { id: 'top-left', label: 'Oben Links' },
                      { id: 'top-right', label: 'Oben Rechts' },
                      { id: 'bottom-left', label: 'Unten Links' },
                      { id: 'bottom-right', label: 'Unten Rechts' }
                    ].map(p => `
                      <button type="button" class="navi-minimap-pos-btn" data-pos="${p.id}" style="padding: 4px 6px; font-size: 10px; font-weight: 800; border-radius: 1px; border: 1px solid ${curPos === p.id ? '#FA9549' : 'rgba(255,255,255,0.1)'}; background: ${curPos === p.id ? 'rgba(250,149,73,0.2)' : '#121417'}; color: ${curPos === p.id ? '#FA9549' : '#94A3B8'}; cursor: pointer;">${p.label}</button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <!-- Floating Navigation Actions -->
          <div class="map-floating-actions" id="map-floating-actions" style="bottom: 10px;">
            ${this.getFloatingActionsHtml()}
          </div>
        </div>
      </div>
    `;

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      renderPdaBar(this.scene, 'map'),
      mapInnerHtml,
      'tablet-map-main'
    );

    armModalGhostClickGuard(buildingModalEl);
    buildingModalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(buildingModalEl);

    this.canvas = document.getElementById('map-viewport-canvas') as HTMLCanvasElement | null;
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCanvas();
      requestAnimationFrame(() => {
        if (!this.isOpen) return;
        this.resizeCanvas();
        this.centerOnPlayer();
      });
    }

    document.getElementById('map-btn-settings')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playClick?.();
      this.settingsOpen = !this.settingsOpen;
      this.render();
    });
    document.getElementById('map-toggle-minimap')?.addEventListener('click', (e) => {
      e.stopPropagation();
      soundFx.playClick?.();
      const nextState = !minimapOn;
      if (this.hud) this.hud.setMinimapEnabled(nextState);
      else localStorage.setItem('vein_minimap_enabled', nextState ? 'true' : 'false');
      this.render();
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('.navi-minimap-zoom-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        soundFx.playClick?.();
        const z = Number(btn.getAttribute('data-zoom')) || 1.0;
        if (this.hud) this.hud.setMinimapZoom(z);
        else localStorage.setItem('vein_minimap_zoom', String(z));
        this.render();
      };
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('.navi-minimap-pos-btn').forEach(btn => {
      btn.onclick = (e: MouseEvent) => {
        e.stopPropagation();
        soundFx.playClick?.();
        const pos = btn.getAttribute('data-pos') || 'top-left';
        if (this.hud?.setMinimapPosition) this.hud.setMinimapPosition(pos);
        else localStorage.setItem('vein_minimap_position', pos);
        this.render();
      };
    });
    document.getElementById('map-btn-center')?.addEventListener('click', () => {
      soundFx.playClick?.();
      this.centerOnPlayer();
    });
    document.getElementById('map-btn-zoom-in')?.addEventListener('click', () => {
      soundFx.playClick?.();
      if (this.canvas) this.zoomAt(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2, 1.25);
    });
    document.getElementById('map-btn-zoom-out')?.addEventListener('click', () => {
      soundFx.playClick?.();
      if (this.canvas) this.zoomAt(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2, 0.8);
    });

    this.bindEvents();
  }

  getFloatingActionsHtml(): string {
    let html = '';
    if (this.activeWaypoint) {
      html += `
        <button id="map-btn-clear-waypoint" class="btn-flyover btn-flyover-danger" title="Aktive Navigation beenden">
          ${icon('x', '', 15)} Ziel löschen
        </button>
      `;
    }
    if (this.selectedPOI && this.selectedPOI.type !== 'player') {
      const p = this.player;
      const curGx = Math.round(p?.gx || 20);
      const curGy = Math.round(p?.gy || 0);
      const distMeters = calculatePoiDistanceMeters(curGx, curGy, this.selectedPOI.gx, this.selectedPOI.gy);

      html += `
        <button id="map-btn-set-nav" class="btn-flyover btn-flyover-primary" title="Als Navigationsziel setzen">
          ${icon('navigation', '', 15)} Ziel setzen (${distMeters}m)
        </button>
      `;
    }
    return html;
  }

  updateFloatingActions(): void {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('map-floating-actions');
    if (el) {
      el.innerHTML = this.getFloatingActionsHtml();
      refreshIcons(el);
      this.bindFloatingActions();
    }
  }

  bindFloatingActions(): void {
    const setNavBtn = document.getElementById('map-btn-set-nav');
    if (setNavBtn) {
      setNavBtn.onclick = (e) => {
        e.stopPropagation();
        soundFx.playClick?.();
        if (this.selectedPOI) {
          this.setWaypoint(this.selectedPOI);
          this.close();
        }
      };
    }

    const clearNavBtn = document.getElementById('map-btn-clear-waypoint');
    if (clearNavBtn) {
      clearNavBtn.onclick = (e) => {
        e.stopPropagation();
        this.clearWaypoint();
      };
    }
  }

  bindEvents(): void {
    // Schließen
    const closeBtn = document.getElementById('map-modal-close-btn');
    if (closeBtn) closeBtn.onclick = () => this.close();

    // Zoom Controls
    const btnIn = document.getElementById('map-btn-zoom-in');
    const btnOut = document.getElementById('map-btn-zoom-out');
    const btnRecenter = document.getElementById('map-btn-recenter');

    if (btnIn) btnIn.onclick = () => { this.setZoom(this.zoom * 1.25); };
    if (btnOut) btnOut.onclick = () => { this.setZoom(this.zoom / 1.25); };
    if (btnRecenter) btnRecenter.onclick = () => { this.centerOnPlayer(); };

    // POI Chips
    const chipPlayer = document.getElementById('chip-jump-player');
    const chipEntrance = document.getElementById('chip-jump-entrance');
    const chipFuel = document.getElementById('chip-jump-fuel');
    const chipSurface = document.getElementById('chip-jump-surface');

    if (chipPlayer) {
      chipPlayer.onclick = () => {
        this.selectPOI({ gx: Math.round(this.player.gx), gy: Math.round(this.player.gy), name: 'Bohrfahrzeug', type: 'player' });
        this.centerOn(this.player.gx, this.player.gy);
      };
    }
    if (chipEntrance) {
      chipEntrance.onclick = () => {
        this.selectPOI({ gx: 20, gy: 0, name: 'Schachteinstieg (0/0)', type: 'entrance' });
        this.centerOn(20, 0);
      };
    }
    if (chipFuel) {
      chipFuel.onclick = () => {
        const stations: any[] = (this.baseSystem?.subsurfaceStations || []).filter((s: any) => s.type === 'fuel' || s.type === 'geothermal');
        if (stations.length > 0) {
          let nearest = stations[0];
          let minDist = 99999;
          stations.forEach((s: any) => {
            const d = Math.hypot(s.gx - this.player.gx, s.gy - this.player.gy);
            if (d < minDist) { minDist = d; nearest = s; }
          });
          this.selectPOI({ gx: nearest.gx, gy: nearest.gy, name: nearest.name || 'Tankanlage', type: 'fuel' });
          this.centerOn(nearest.gx, nearest.gy);
        } else {
          this.selectPOI({ gx: 20, gy: 0, name: 'Keine Untertage-Tankanlage gebaut', type: 'info' });
        }
      };
    }
    if (chipSurface) {
      chipSurface.onclick = () => {
        const isMars = (this.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
        const gx = isMars ? 25 : 15;
        const name = isMars ? 'Exo-Hangar & Ares-Basis' : 'Basis & Hangar';
        this.selectPOI({ gx, gy: -1, name, type: 'surface' });
        this.centerOn(gx, -1);
      };
    }
    const chipPneumatic = document.getElementById('chip-jump-pneumatic');
    if (chipPneumatic) {
      chipPneumatic.onclick = () => {
        const stations: any[] = (this.baseSystem?.subsurfaceStations || []).filter((s: any) => s.type === 'pneumatic');
        if (stations.length > 0) {
          let nearest = stations[0];
          let minDist = 99999;
          stations.forEach((s: any) => {
            const d = Math.hypot(s.gx - this.player.gx, s.gy - this.player.gy);
            if (d < minDist) { minDist = d; nearest = s; }
          });
          this.selectPOI({ gx: nearest.gx, gy: nearest.gy, name: nearest.name || 'Erzförderung', type: 'pneumatic' });
          this.centerOn(nearest.gx, nearest.gy);
        }
      };
    }

    // Floating Nav-Buttons
    this.bindFloatingActions();

    // Modus Umschalter
    const modeSelectBtn = document.getElementById('map-mode-select');
    const modePanBtn = document.getElementById('map-mode-pan');
    if (modeSelectBtn) modeSelectBtn.onclick = () => this.setMode('select');
    if (modePanBtn) modePanBtn.onclick = () => this.setMode('pan');

    // Canvas Mouse & Touch Dragging & Click Selection
    const wrapper = document.getElementById('map-canvas-wrapper');
    if (!wrapper || !this.canvas) return;

    this.canvas.onmousedown = (e) => {
      if (e.button !== 0) return;
      this.isDragging = true;
      this.hasDragged = false;
      this.mouseDownScreenX = e.clientX;
      this.mouseDownScreenY = e.clientY;
      this.dragStartX = e.clientX - this.panX;
      this.dragStartY = e.clientY - this.panY;
      if (wrapper) wrapper.classList.add('dragging');
    };

    // Zoom per Mausrad
    this.canvas.onwheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      this.zoomAt(mouseX, mouseY, factor);
    };

    // Touch Support
    let touchStartDist = 0;
    this.canvas.ontouchstart = (e) => {
      if (e.touches.length === 1) {
        this.isDragging = true;
        this.hasDragged = false;
        this.touchStartX = e.touches[0].clientX;
        this.touchStartY = e.touches[0].clientY;
        this.dragStartX = e.touches[0].clientX - this.panX;
        this.dragStartY = e.touches[0].clientY - this.panY;
      } else if (e.touches.length === 2) {
        this.isDragging = false;
        touchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    };

    this.canvas.ontouchmove = (e) => {
      e.preventDefault();
      if (e.touches.length === 1 && this.isDragging) {
        const dist = Math.hypot(e.touches[0].clientX - this.touchStartX, e.touches[0].clientY - this.touchStartY);
        if (dist > 7) {
          this.hasDragged = true;
          this.panX = e.touches[0].clientX - this.dragStartX;
          this.panY = e.touches[0].clientY - this.dragStartY;
        }
      } else if (e.touches.length === 2 && touchStartDist > 0) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const factor = dist / touchStartDist;
        touchStartDist = dist;
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        this.zoomAt(midX, midY, Math.max(0.9, Math.min(1.1, factor)));
      }
    };

    this.canvas.ontouchend = (e) => {
      if (e.touches.length === 0) {
        const wasDragging = this.isDragging;
        const hadDragged = this.hasDragged;
        this.isDragging = false;
        this.hasDragged = false;
        if (wasDragging && !hadDragged && e.changedTouches.length === 1) {
          this.handleCanvasClick(e.changedTouches[0]);
        }
      }
    };
  }

  setMode(mode: MapMode): void {
    this.activeMode = mode;
    soundFx.playClick?.();
    const wrapper = document.getElementById('map-canvas-wrapper');
    if (wrapper) {
      wrapper.classList.toggle('mode-select', mode === 'select');
      wrapper.classList.toggle('mode-pan', mode === 'pan');
    }
    const modeSelectBtn = document.getElementById('map-mode-select');
    const modePanBtn = document.getElementById('map-mode-pan');
    if (modeSelectBtn) modeSelectBtn.classList.toggle('active', mode === 'select');
    if (modePanBtn) modePanBtn.classList.toggle('active', mode === 'pan');
  }

  onGlobalMouseMove(e: MouseEvent): void {
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const worldPixelSize = 12 * this.zoom;
        this.hoverGx = Math.round((mouseX - this.panX) / worldPixelSize);
        this.hoverGy = Math.round((mouseY - this.panY) / worldPixelSize);
      } else {
        this.hoverGx = null;
        this.hoverGy = null;
      }
    }

    if (!this.isDragging) return;

    const dist = Math.hypot(e.clientX - this.mouseDownScreenX, e.clientY - this.mouseDownScreenY);
    if (dist > 7) {
      this.hasDragged = true;
      this.panX = e.clientX - this.dragStartX;
      this.panY = e.clientY - this.dragStartY;
    }
  }

  onGlobalMouseUp(e: MouseEvent): void {
    const wrapper = document.getElementById('map-canvas-wrapper');
    if (wrapper) wrapper.classList.remove('dragging');

    const wasDragging = this.isDragging;
    const hadDragged = this.hasDragged;
    this.isDragging = false;
    this.hasDragged = false;

    if (wasDragging && !hadDragged) {
      if (this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
          this.handleCanvasClick(e);
        }
      }
    }
  }

  resizeCanvas(): void {
    const wrapper = document.getElementById('map-canvas-wrapper');
    if (!wrapper || !this.canvas) return;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;
    if (w > 0 && h > 0) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
  }

  setZoom(z: number): void {
    this.zoom = clampMapZoom(z);
    if (typeof document !== 'undefined') {
      const zoomText = document.getElementById('map-zoom-level');
      if (zoomText) zoomText.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  zoomAt(screenX: number, screenY: number, factor: number): void {
    const oldZoom = this.zoom;
    const newZoom = clampMapZoom(oldZoom * factor);
    if (oldZoom === newZoom) return;

    this.panX = screenX - (screenX - this.panX) * (newZoom / oldZoom);
    this.panY = screenY - (screenY - this.panY) * (newZoom / oldZoom);
    this.zoom = newZoom;

    if (typeof document !== 'undefined') {
      const zoomText = document.getElementById('map-zoom-level');
      if (zoomText) zoomText.textContent = `${Math.round(this.zoom * 100)}%`;
    }
  }

  centerOn(gx: number, gy: number): void {
    if (!this.canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    const worldPixelSize = 12 * this.zoom;

    this.panX = w / 2 - gx * worldPixelSize;
    this.panY = h / 2 - gy * worldPixelSize;
  }

  centerOnPlayer(): void {
    const gx = this.player ? this.player.gx : 20;
    const gy = this.player ? this.player.gy : 0;
    this.centerOn(gx, gy);
  }

  selectPOI(poi: MapPOI): void {
    this.selectedPOI = poi;
    soundFx.playClick?.();
    this.updateFloatingActions();
  }

  setWaypoint(poi: MapPOI): void {
    this.activeWaypoint = { ...poi };
    (soundFx as any).play?.('ka-ching');
    if (this.hud) {
      this.hud.setNavigationWaypoint(this.activeWaypoint);
    }
    this.updateFloatingActions();
  }

  clearWaypoint(): void {
    this.activeWaypoint = null;
    this.selectedPOI = null;
    soundFx.playClick?.();
    if (this.hud) {
      this.hud.clearNavigationWaypoint();
    }
    this.updateFloatingActions();
  }

  handleCanvasClick(e: { clientX: number; clientY: number }): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const worldPixelSize = 12 * this.zoom;
    const clickedGx = Math.round((clickX - this.panX) / worldPixelSize);
    const clickedGy = Math.round((clickY - this.panY) / worldPixelSize);

    // 1. Prüfen, ob eine Untertage-Station geklickt wurde
    const stations = this.baseSystem?.subsurfaceStations || [];
    for (const st of stations) {
      if (Math.hypot(st.gx - clickedGx, st.gy - clickedGy) <= 1.8) {
        this.selectPOI({ gx: st.gx, gy: st.gy, name: st.name || (st.type === 'fuel' ? 'Tankanlage' : 'Erzförderung'), type: st.type });
        return;
      }
    }

    // 2. Prüfen, ob Schachteinstieg geklickt wurde
    if (Math.hypot(20 - clickedGx, 0 - clickedGy) <= 2.0) {
      this.selectPOI({ gx: 20, gy: 0, name: 'Schachteinstieg (0/0)', type: 'entrance' });
      return;
    }

    // 3. Prüfen, ob Bohrer geklickt wurde
    const pGx = Math.round(this.player.gx);
    const pGy = Math.round(this.player.gy);
    if (Math.hypot(pGx - clickedGx, pGy - clickedGy) <= 1.8) {
      this.selectPOI({ gx: pGx, gy: pGy, name: 'Bohrfahrzeug (Hier)', type: 'player' });
      return;
    }

    // 4. Freier Wegpunkt auf geklickte Kachel
    const relX = clickedGx - 20;
    const relY = clickedGy === 0 ? 0 : -clickedGy;
    this.selectPOI({
      gx: clickedGx,
      gy: clickedGy,
      name: `Wegpunkt (${relX} / ${relY})`,
      type: 'custom'
    });
  }

  startLoop(): void {
    let lastDraw = 0;
    const loop = (now: number) => {
      if (!this.isOpen) return;
      if (now - lastDraw >= 50) {
        lastDraw = now;
        this.draw();
      }
      this.animId = requestAnimationFrame(loop);
    };
    this.animId = requestAnimationFrame(loop);
  }

  draw(): void {
    if (!this.canvas || !this.ctx) return;
    const ctx = this.ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isMars = (this.baseSystem?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    // Dunkler Sci-Fi / Radar-Hintergrund
    ctx.fillStyle = isMars ? '#180c0c' : '#060a12';
    ctx.fillRect(0, 0, w, h);

    const worldPixelSize = 12 * this.zoom;
    const gs = this.scene?.gridSystem;
    const destroyedTiles = gs?.destroyedTiles;

    // Sichtbarer Bereich in Gitter-Koordinaten berechnen
    const minGx = Math.floor(-this.panX / worldPixelSize) - 2;
    const maxGx = Math.ceil((w - this.panX) / worldPixelSize) + 2;
    const minGy = Math.floor(-this.panY / worldPixelSize) - 2;
    const maxGy = Math.ceil((h - this.panY) / worldPixelSize) + 2;

    // 1. Tiefen- und Gitterlinien im Hintergrund
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    for (let gy = Math.max(0, Math.floor(minGy / 10) * 10); gy <= maxGy; gy += 10) {
      const sy = this.panY + gy * worldPixelSize;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();

      // Tiefenbeschriftung links
      ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.font = '9px monospace';
      ctx.fillText(`${Math.round(gy)}m`, 10, sy - 3);
    }

    // 2. Erdoberfläche & Himmel (gy < 0)
    const surfaceScreenY = this.panY + 0 * worldPixelSize;
    if (surfaceScreenY > 0) {
      ctx.fillStyle = isMars ? '#3b1712' : '#0a192f';
      ctx.fillRect(0, 0, w, surfaceScreenY);

      ctx.strokeStyle = isMars ? '#fb923c' : '#22c55e';
      ctx.lineWidth = Math.max(1.5, 2 * this.zoom);
      ctx.beginPath();
      ctx.moveTo(0, surfaceScreenY);
      ctx.lineTo(w, surfaceScreenY);
      ctx.stroke();
    }

    // 3. Gegrabene Schächte und Tunnel zeichnen (ohne Array-Allokation pro Kachel)
    ctx.fillStyle = '#1e293b';
    if (destroyedTiles) {
      for (const key of destroyedTiles) {
        const commaIdx = key.indexOf(',');
        if (commaIdx === -1) continue;
        const gx = Number(key.substring(0, commaIdx));
        const gy = Number(key.substring(commaIdx + 1));
        if (gx < minGx || gx > maxGx || gy < minGy || gy > maxGy) continue;

        const sx = this.panX + gx * worldPixelSize;
        const sy = this.panY + gy * worldPixelSize;
        ctx.fillRect(sx, sy, worldPixelSize + 0.5, worldPixelSize + 0.5);
      }
    }

    // Fester Schachteinstieg (gx: 19..20, gy: 0)
    ctx.fillStyle = '#334155';
    for (let egx = MINE_ENTRANCE_GX_START; egx <= MINE_ENTRANCE_GX_END; egx++) {
      const sx = this.panX + egx * worldPixelSize;
      const sy = this.panY + 0 * worldPixelSize;
      ctx.fillRect(sx, sy, worldPixelSize + 0.5, worldPixelSize + 0.5);
    }

    // 4. Untertage-Stationen (Tankanlagen, Erzförderung & VEIN-Link Repeater)
    const stations: any[] = this.baseSystem?.subsurfaceStations || [];
    stations.forEach((st: any) => {
      const sx = this.panX + st.gx * worldPixelSize;
      const sy = this.panY + st.gy * worldPixelSize;
      const cx = sx + worldPixelSize / 2;
      const cy = sy + worldPixelSize / 2;

      const isRepeater = st.type === 'repeater';
      const isFuel = st.type === 'fuel' || st.type === 'geothermal';
      const color = isRepeater ? '#22d3ee' : (isFuel ? '#f59e0b' : '#38bdf8');
      const linkLabel = isMars ? 'ARES-Link' : 'VEIN-Link';
      const label = isRepeater ? linkLabel : (isFuel ? 'Tankanlage' : 'Erzförderung');

      // Funk-Reichweitenkreis (dynamisch nach Repeater-Stufe) für VEIN-Link Repeater zeichnen
      if (isRepeater) {
        const repRange = this.baseSystem?.getRepeaterRange ? this.baseSystem.getRepeaterRange() : 65;
        const rangePx = repRange * worldPixelSize;
        if (cx + rangePx >= 0 && cx - rangePx <= w && cy + rangePx >= 0 && cy - rangePx <= h) {
          ctx.save();
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
          ctx.fillStyle = 'rgba(34, 211, 238, 0.04)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(cx, cy, rangePx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, 7 * this.zoom), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3, 4 * this.zoom), 0, Math.PI * 2);
      ctx.fill();

      if (this.zoom >= 0.65) {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, sy - 6);
      }
    });

    // 6. Ausgewählter POI (Highlight Marker, nur für Ziele/Stationen, nicht für das Bohrfahrzeug selbst)
    if (this.selectedPOI && this.selectedPOI.type !== 'player') {
      const sx = this.panX + this.selectedPOI.gx * worldPixelSize + worldPixelSize / 2;
      const sy = this.panY + this.selectedPOI.gy * worldPixelSize + worldPixelSize / 2;

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(10, 14 * this.zoom), 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    }

    // 6b. Fadenkreuz-Vorschau im Ziel-Wahl-Modus
    if (this.activeMode === 'select' && !this.isDragging && this.hoverGx !== null && this.hoverGy !== null) {
      const hx = this.panX + this.hoverGx * worldPixelSize;
      const hy = this.panY + this.hoverGy * worldPixelSize;
      if (hx > -50 && hx < w + 50 && hy > -50 && hy < h + 50) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hx + 0.5, hy + 0.5, worldPixelSize - 1, worldPixelSize - 1);

        const cLen = Math.max(3, Math.min(6, worldPixelSize * 0.3));
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(hx, hy, cLen, 1.5);
        ctx.fillRect(hx, hy, 1.5, cLen);
        ctx.fillRect(hx + worldPixelSize - cLen, hy, cLen, 1.5);
        ctx.fillRect(hx + worldPixelSize - 1.5, hy, 1.5, cLen);
        ctx.fillRect(hx, hy + worldPixelSize - 1.5, cLen, 1.5);
        ctx.fillRect(hx, hy + worldPixelSize - cLen, 1.5, cLen);
        ctx.fillRect(hx + worldPixelSize - cLen, hy + worldPixelSize - 1.5, cLen, 1.5);
        ctx.fillRect(hx + worldPixelSize - 1.5, hy + worldPixelSize - cLen, 1.5, cLen);
      }
    }

    // 7. Aktiver Wegpunkt (Holografischer Ziel-Pin)
    if (this.activeWaypoint) {
      const sx = this.panX + this.activeWaypoint.gx * worldPixelSize + worldPixelSize / 2;
      const sy = this.panY + this.activeWaypoint.gy * worldPixelSize + worldPixelSize / 2;

      const time = Date.now() / 300;
      const pulse = 10 + Math.sin(time) * 3;

      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, pulse * this.zoom, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(sx - 8, sy); ctx.lineTo(sx + 8, sy);
      ctx.moveTo(sx, sy - 8); ctx.lineTo(sx, sy + 8);
      ctx.stroke();

      ctx.font = 'bold 11px sans-serif';
      ctx.fillStyle = '#10b981';
      ctx.textAlign = 'center';
      ctx.fillText(`ZIEL: ${this.activeWaypoint.name}`, sx, sy - 14 * this.zoom);

      if (this.player) {
        const px = this.panX + this.player.gx * worldPixelSize + worldPixelSize / 2;
        const py = this.panY + this.player.gy * worldPixelSize + worldPixelSize / 2;

        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 8. Bohrfahrzeug (Aktuelle Spieler-Position in Bohrer-Gelb, ohne pulsierenden Kreis)
    if (this.player) {
      const px = this.panX + this.player.gx * worldPixelSize + worldPixelSize / 2;
      const py = this.panY + this.player.gy * worldPixelSize + worldPixelSize / 2;

      // Reiner gelber Punkt passend zur Bohrerfarbe
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3.5, 4.5 * this.zoom), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'center';
      ctx.fillText('DU', px, py + 13 * this.zoom);
    }

    // 9. Legende unten rechts direkt auf Canvas zeichnen (ohne Kasten)
    this.drawLegend(ctx, w, h);

    ctx.restore();
  }

  drawLegend(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number): void {
    const isMars = (this.scene?.currentPlanet || this.baseSystem?.currentPlanet) === 'mars';
    const items = [
      { color: '#fbbf24', label: isMars ? 'Rover (DU)' : 'Fahrzeug (DU)' },
      { color: '#10b981', label: 'Schachteinstieg' },
      { color: '#f59e0b', label: 'Tankanlage (Untertage)' },
      { color: '#38bdf8', label: 'Erzförderung (Untertage)' },
      { color: '#22d3ee', label: isMars ? 'ARES-Link Repeater' : 'VEIN-Link Repeater' }
    ];

    ctx.save();
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'right';
    const lineH = 14;
    const rightX = canvasW - 12;
    const startY = canvasH - 10 - (items.length - 1) * lineH;

    items.forEach((item, idx) => {
      const y = startY + idx * lineH;
      const textW = ctx.measureText(item.label).width;

      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(rightX - textW - 8, y - 3, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
      ctx.fillText(item.label, rightX, y);
    });
    ctx.restore();
  }
}
