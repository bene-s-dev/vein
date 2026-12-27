import { icon, refreshIcons, drillerVehicleIcon } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { TABLET_THEMES } from '../config/vehicleTiers.js';

/**
 * MenuShell.ts
 * Einheitliche 2-Säulen-Architektur mit linker vertikaler Seitenleiste (optimal für Mobile-Landscape & Desktop):
 * - Säule 1: Tablet (Fahrzeug · Postfach [inkl. Geologen-Mails] · Logbuch)
 * - Säule 2: Basis-Terminal (nur an der Oberfläche: Hangar · Fabrik · Depot · Labor · Markt)
 */

declare global {
  interface Window {
    _lastModalOpenTime?: number;
    _modalGhostGuardTimer?: ReturnType<typeof setTimeout>;
  }
}

export interface MenuSceneLike {
  currentPlanet?: string;
  surfaceTheme?: string;
  player?: {
    gy?: number;
    y?: number;
    sprite?: { y?: number };
    getDepth?: () => number;
    customization?: { tabletTheme?: string };
    applyCustomization?: () => void;
  };
  baseSystem?: BaseTerminalSystemLike;
  missionSystem?: { availableMissions?: Array<{ isCompleted?: boolean }> };
  hud?: {
    mapModal?: { isOpen?: boolean; stopLoop?: () => void; open?: () => void };
    tabletAppsModal?: { _clearOverclockSequence?: () => void; open?: (tab: string) => void };
    drillerModal?: { open?: (tab: string) => void };
    missionsModal?: { open?: (tab: string, source?: string) => void };
    minerBookModal?: { open?: (tab: string) => void };
  };
  events?: { emit: (name: string, payload?: unknown) => void };
}

export interface BaseTerminalSystemLike {
  scene?: MenuSceneLike;
  currentPlanet?: string;
  activeBuildingModalId?: string | null;
  isRefineryModalOpen?: boolean;
  isDepotModalOpen?: boolean;
  isMarsFactoryModalOpen?: boolean;
  refineryUiInterval?: ReturnType<typeof setInterval> | null;
  marsFactoryUiInterval?: ReturnType<typeof setInterval> | null;
  getVeinLinkSignal?: () => { bars: number; connected: boolean; minDist: number; sourceLabel: string; statusText: string };
  getDroneHangarBuilding?: () => { isBuilt?: boolean } | null;
  getPowerPlantBuilding?: () => { isBuilt?: boolean } | null;
  openHangarModal: () => void;
  openRefineryModal: () => void;
  openDepotModal: () => void;
  openLabModal: () => void;
  openMarketModal: () => void;
  openDroneModal: () => void;
  openPowerplantModal: () => void;
  openMarsHangarModal: () => void;
  openMarsFactoryModal: () => void;
  openMarsDepotModal: () => void;
  openMarsLabModal: () => void;
  openMarsMarketModal: () => void;
  openMarsBiodomeModal?: () => void;
  hasMarsBiodomeUnlocked?: () => boolean;
  marsDepotBuilt?: boolean;
  marsFactoryBuilt?: boolean;
  marsLabBuilt?: boolean;
  marsBiodomeBuilt?: boolean;
}

export interface ConfirmDialogOptions {
  title?: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  iconName?: string;
}

export function isPlayerOnSurface(scene?: MenuSceneLike | null): boolean {
  const gy = scene?.player?.gy;
  return typeof gy !== 'number' || gy <= 0;
}

export function wrapWithSideRail(railHtml: string, contentHtml: string, extraMainClass = ''): string {
  if (!railHtml) {
    return `
      <div style="display: flex; flex-direction: column; max-width: 760px; margin: 0 auto; width: 100%; box-sizing: border-box; padding: 0 4px 36px 4px;">
        ${contentHtml}
      </div>
    `;
  }
  return `
    <div class="menu-shell-layout">
      ${railHtml}
      <div class="menu-shell-main ${extraMainClass}">
        ${contentHtml}
      </div>
    </div>
  `;
}

export function renderTabletSignalBars(bars = 4): string {
  const colorCls = bars >= 3 ? 'active-good' : (bars === 2 ? 'active-warn' : 'active-crit');
  return `
    <span style="display:inline-flex;align-items:flex-end;gap:1.5px;height:11px;">
      ${[1, 2, 3, 4].map(n => `<span class="sig-bar b${n} ${n <= bars ? colorCls : ''}" style="height:${n * 2.5 + 1}px;"></span>`).join('')}
    </span>
  `;
}

export function getGeothermalTemperature(scene?: MenuSceneLike | null): { tempC: number; color: string } {
  const p = scene?.player;
  const bs = scene?.baseSystem;
  const isMars = (scene?.currentPlanet || bs?.currentPlanet) === 'mars';
  const isNight = scene?.surfaceTheme === 'night';
  const rawY = typeof p?.sprite?.y === 'number' ? p.sprite.y : (typeof p?.y === 'number' ? p.y : (p?.gy || 0) * 32);
  const depth = Math.max(0, rawY / 32);

  let tempC: number;
  if (isMars) {
    const base = isNight ? -88 : -63;
    tempC = base + depth * 0.34 + Math.pow(depth, 1.28) * 0.04;
    tempC = Math.min(980, Math.round(tempC));
  } else {
    const base = isNight ? 9 : 16;
    tempC = base + depth * 0.28 + Math.pow(depth, 1.32) * 0.045;
    tempC = Math.min(1280, Math.round(tempC));
  }

  let color = '#cbd5e1';
  if (tempC < 0) color = '#38bdf8';
  else if (tempC >= 220) color = '#f87171';
  else if (tempC >= 45) color = '#fbbf24';

  return { tempC, color };
}

export function wrapTabletShell(
  scene: MenuSceneLike | null | undefined,
  railHtml: string,
  contentHtml: string,
  extraMainClass = ''
): string {
  const p = scene?.player;
  const bs = scene?.baseSystem;
  const isMars = (scene?.currentPlanet || bs?.currentPlanet) === 'mars';
  const sig = bs?.getVeinLinkSignal
    ? bs.getVeinLinkSignal()
    : { bars: 4, connected: true, minDist: 0, sourceLabel: 'VEIN-BASIS', statusText: 'STARK' };

  const depth = p?.getDepth ? p.getDepth() : Math.max(0, Math.floor(p?.gy || 0));
  const locationLabel = depth > 0 ? `${depth} m` : (isMars ? 'Ares-Basis' : 'Oberfläche');
  const carrierLabel = sig.connected ? (isMars ? 'ARES-LINK' : 'VEIN-LINK') : 'Kein Netz';
  const carrierColor = sig.connected ? '#E2E8F0' : '#F87171';
  const { tempC, color: tempColor } = getGeothermalTemperature(scene);

  const curTheme = p?.customization?.tabletTheme || 'orange';
  const themeDotsHtml = TABLET_THEMES.map(th => {
    const active = (curTheme === th.id) || (th.id === 'orange' && !TABLET_THEMES.some(x => x.id === curTheme));
    return `<button type="button" class="vein-tablet-theme-dot" data-tablet-theme="${th.id}" title="${th.name}" style="width:20px;height:20px;min-width:20px;min-height:20px;border-radius:50%;padding:0;margin:0;background:${th.hex};border:2px solid ${active ? '#ffffff' : 'rgba(255,255,255,0.25)'};box-shadow:${active ? `0 0 8px ${th.hex}` : 'none'};cursor:pointer;flex-shrink:0;"></button>`;
  }).join('');

  return `
    <div class="vein-tablet-bezel">
      <div class="vein-tablet-screen">
        <div class="vein-tablet-statusbar">
          <div class="vein-tablet-status-left">
            <span class="vein-tablet-clock" style="display:inline-flex;align-items:center;gap:4px;">
              ${icon('map-pin', '', 11)}
              <span>${locationLabel}</span>
            </span>
          </div>
          <div class="vein-tablet-status-right" style="position:relative;display:inline-flex;align-items:center;gap:10px;">
            <button type="button" class="vein-tablet-theme-toggle" title="Tablet-Farbe anpassen" style="background:transparent;border:none;padding:2px 4px;margin:0;color:#64748b;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;border-radius:4px;">
              ${icon('palette', '', 12)}
            </button>
            <div class="vein-tablet-theme-popover" style="display:none;position:absolute;top:calc(100% + 6px);right:0;z-index:60;background:#12161D;border:1px solid rgba(255,255,255,0.14);border-radius:9px;padding:7px 10px;box-shadow:0 10px 26px rgba(0,0,0,0.75);align-items:center;gap:8px;white-space:nowrap;">
              <span style="font-size:10px;font-weight:700;color:#94a3b8;letter-spacing:0.04em;">Akzent</span>
              <span style="display:inline-flex;align-items:center;gap:6px;">${themeDotsHtml}</span>
            </div>
            <span style="display:inline-flex;align-items:center;gap:3px;font-family:var(--font-mono);font-size:10.5px;font-weight:700;color:${tempColor};font-variant-numeric:tabular-nums;" title="Umgebungstemperatur (geothermisch)">
              ${icon('thermometer', '', 11)}
              <span>${tempC}°C</span>
            </span>
            <span class="vein-tablet-signal-inline" style="color:${carrierColor};" title="${sig.connected ? `VEIN-Link: ${sig.bars}/4 Balken (${sig.sourceLabel})` : 'Kein VEIN-Link Empfang – Repeater im Schacht montieren'}">
              ${renderTabletSignalBars(sig.bars)}
              <span>${carrierLabel}</span>
            </span>
          </div>
        </div>
        <div class="vein-tablet-body">
          ${wrapWithSideRail(railHtml, contentHtml, extraMainClass)}
        </div>
        <div class="vein-tablet-home-bar" aria-hidden="true"><span></span></div>
      </div>
    </div>
  `;
}

export function renderTabletOfflineBox(scene?: any): string {
  const bs = scene?.baseSystem;
  const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: false, minDist: 0, range: 65 };
  const isMars = (scene?.currentPlanet || bs?.currentPlanet) === 'mars';
  const buyLocation = isMars ? 'Mars-Hangar → Ausrüstung' : 'Depot → Ausrüstung';
  const repStock = scene?.player?.gadgets?.vein_repeater || 0;

  return `
    <div class="vein-tablet-offline-box">
      <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
        ${icon('wifi-off', '', 20)}
      </div>
      <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">
        KEIN EMPFANG
      </div>
      <div style="font-size: 11.5px; color: #94A3B8; line-height: 1.45; text-align: center;">
        ${sig.minDist ?? 0} m / ${sig.range || 65} m · Repeater im Schacht setzen.
      </div>
      <div class="ind-mono" style="font-size: 10.5px; color: ${repStock > 0 ? '#34D399' : '#CBD5E1'}; background: rgba(15, 23, 42, 0.65); border: 1px solid rgba(255,255,255,0.08); padding: 4px 10px; border-radius: 2px;">
        Repeater kaufen: ${buyLocation}${repStock > 0 ? ` · ${repStock}× bereit` : ''}
      </div>
    </div>
  `;
}

export function renderBaseTerminalBar(baseSystem: BaseTerminalSystemLike | null | undefined, activeId: string): string {
  if (!baseSystem || !isPlayerOnSurface(baseSystem.scene)) return '';
  const isMars = baseSystem.currentPlanet === 'mars';

  const items = isMars ? [
    { id: 'mars_hangar', label: 'Hangar', icon: 'wrench' },
    ...(baseSystem.marsFactoryBuilt !== false ? [{ id: 'mars_factory', label: 'Fabrik', icon: 'factory' }] : []),
    ...(baseSystem.marsDepotBuilt !== false ? [{ id: 'mars_depot', label: 'Depot', icon: 'warehouse' }] : []),
    ...(baseSystem.marsLabBuilt !== false ? [{ id: 'mars_lab', label: 'Labor', icon: 'microscope' }] : []),
    { id: 'mars_market', label: 'Markt', icon: 'coins' }
  ] : [
    { id: 'hangar', label: 'Hangar', icon: 'wrench' },
    { id: 'refinery', label: 'Fabrik', icon: 'factory' },
    { id: 'depot', label: 'Depot', icon: 'warehouse' },
    { id: 'lab', label: 'Labor', icon: 'microscope' },
    { id: 'market', label: 'Markt', icon: 'coins' }
  ];

  if (!isMars) {
    const droneBuilt = baseSystem.getDroneHangarBuilding?.()?.isBuilt;
    const powerBuilt = baseSystem.getPowerPlantBuilding?.()?.isBuilt;
    if (droneBuilt) items.push({ id: 'drone_hangar', label: 'Drohnen', icon: 'bot' });
    if (powerBuilt) items.push({ id: 'powerplant', label: 'Kraftwerk', icon: 'zap' });
  } else if (baseSystem.hasMarsBiodomeUnlocked?.()) {
    items.push({ id: 'mars_biodome', label: 'Biodome', icon: 'sprout' });
  }

  if (!items.some(i => i.id === activeId)) return '';

  return `
    <nav class="base-terminal-bar" role="tablist" aria-label="Basis-Terminal">
      <span class="base-terminal-tag">${isMars ? 'ARES' : 'BASIS'}</span>
      ${items.map(item => `
        <button type="button" class="base-terminal-tab ${activeId === item.id ? 'active' : ''}" data-base-building="${item.id}">
          ${icon(item.icon, '', 16)}
          <span>${item.label}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

export function bindBaseTerminalBar(container: ParentNode | null | undefined, baseSystem: BaseTerminalSystemLike | null | undefined): void {
  if (!container || !baseSystem) return;
  container.querySelectorAll<HTMLButtonElement>('.base-terminal-tab').forEach(btn => {
    btn.onclick = (e) => {
      e?.stopPropagation?.();
      const id = btn.getAttribute('data-base-building');
      if (!id || btn.classList.contains('active')) return;
      soundFx.playClick();
      baseSystem.activeBuildingModalId = null;
      baseSystem.isRefineryModalOpen = false;
      baseSystem.isDepotModalOpen = false;
      baseSystem.isMarsFactoryModalOpen = false;
      if (baseSystem.refineryUiInterval) {
        clearInterval(baseSystem.refineryUiInterval);
        baseSystem.refineryUiInterval = null;
      }
      if (baseSystem.marsFactoryUiInterval) {
        clearInterval(baseSystem.marsFactoryUiInterval);
        baseSystem.marsFactoryUiInterval = null;
      }

      const actions: Record<string, () => void> = {
        hangar: () => baseSystem.openHangarModal(),
        refinery: () => baseSystem.openRefineryModal(),
        depot: () => baseSystem.openDepotModal(),
        lab: () => baseSystem.openLabModal(),
        market: () => baseSystem.openMarketModal(),
        drone_hangar: () => baseSystem.openDroneModal(),
        powerplant: () => baseSystem.openPowerplantModal(),
        mars_hangar: () => baseSystem.openMarsHangarModal(),
        mars_factory: () => baseSystem.openMarsFactoryModal(),
        mars_depot: () => baseSystem.openMarsDepotModal(),
        mars_lab: () => baseSystem.openMarsLabModal(),
        mars_market: () => baseSystem.openMarsMarketModal(),
        mars_biodome: () => baseSystem.openMarsBiodomeModal?.()
      };
      try {
        actions[id]?.();
      } catch (err) {
        console.error('[BaseTerminalBar] Fehler beim Öffnen von', id, err);
      }
    };
  });
}

export function renderPdaBar(scene: MenuSceneLike | null | undefined, activeTab: string): string {
  const isMars = (scene?.currentPlanet || scene?.baseSystem?.currentPlanet) === 'mars';
  const sigConnected = scene?.baseSystem?.getVeinLinkSignal
    ? scene.baseSystem.getVeinLinkSignal().connected !== false
    : true;
  const readyMissions = sigConnected
    ? (scene?.missionSystem?.availableMissions || []).filter(m => m.isCompleted).length
    : 0;
  const inboxBadge = readyMissions > 0 ? `<span class="pda-badge">${readyMissions}</span>` : '';

  const droneBuilt = !isMars && !!scene?.baseSystem?.getDroneHangarBuilding?.()?.isBuilt;
  const tabs: Array<{ id: string; label: string; icon?: string; customIcon?: string; badge?: string }> = [
    { id: 'driller', label: isMars ? 'Rover' : 'Fahrzeug', customIcon: drillerVehicleIcon(18, '', isMars) },
    { id: 'map', label: 'Navi', icon: 'navigation' },
    { id: 'inbox', label: 'Postfach', icon: 'mail', badge: inboxBadge },
    { id: 'factory', label: 'Fabrik', icon: 'factory' },
    ...(droneBuilt ? [{ id: 'drones', label: 'Drohnen', icon: 'bot' }] : []),
    { id: 'book', label: 'Logbuch', icon: 'book-open' },
    { id: 'sos', label: 'SOS', icon: 'siren' }
  ];

  return `
    <nav class="pda-nav-bar" role="tablist" aria-label="Tablet">
      <span class="pda-nav-tag" style="display:inline-flex;align-items:center;justify-content:center;gap:4px;">
        ${icon('tablet', '', 12)}
        <span>TABLET</span>
      </span>
      ${tabs.map(t => `
        <button type="button" class="pda-nav-tab ${activeTab === t.id ? 'active' : ''}" data-pda-tab="${t.id}">
          ${t.customIcon || icon(t.icon || '', '', 16)}
          <span>${t.label}</span>
          ${t.badge || ''}
        </button>
      `).join('')}
    </nav>
  `;
}

export function armModalGhostClickGuard(modalEl: HTMLElement | null | undefined, durationMs = 280): void {
  if (!modalEl || typeof document === 'undefined' || typeof window === 'undefined') return;
  const wasOpen = modalEl.style.display === 'flex' && document.body.classList.contains('modal-open');
  if (wasOpen) return;
  window._lastModalOpenTime = Date.now();
  modalEl.classList.add('modal-just-opened');
  if (window._modalGhostGuardTimer) clearTimeout(window._modalGhostGuardTimer);
  window._modalGhostGuardTimer = setTimeout(() => {
    modalEl.classList.remove('modal-just-opened');
  }, durationMs);
}

export function showInGameConfirm({
  title = 'Bestätigung',
  message = '',
  confirmLabel = 'Bestätigen',
  cancelLabel = 'Abbrechen',
  danger = false,
  iconName = 'alert-triangle'
}: ConfirmDialogOptions = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(false);
      return;
    }

    const existing = document.getElementById('vein-confirm-modal');
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }

    const accent = danger ? '#ef4444' : 'var(--color-primary)';
    const safeTitle = String(title).replace(/</g, '&lt;');
    const safeMsg = String(message).replace(/</g, '&lt;').replace(/\n/g, '<br>');

    const overlay = document.createElement('div');
    overlay.id = 'vein-confirm-modal';
    overlay.style.cssText = [
      'position: fixed',
      'inset: 0',
      'background: rgba(14, 16, 19, 0.88)',
      'backdrop-filter: blur(8px)',
      '-webkit-backdrop-filter: blur(8px)',
      'z-index: 25000',
      'display: flex',
      'justify-content: center',
      'align-items: center',
      'padding: 14px',
      'box-sizing: border-box',
      'pointer-events: auto'
    ].join('; ');

    overlay.innerHTML = `
      <div class="start-modal-dialog" role="dialog" aria-modal="true" aria-labelledby="vein-confirm-title" style="
        background: #1A1D21;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-top: 2px solid ${accent};
        clip-path: var(--chamfer-md);
        border-radius: 0;
        padding: 18px 20px;
        width: 100%;
        max-width: 390px;
        display: flex;
        flex-direction: column;
        gap: 14px;
        box-shadow: 0 22px 50px rgba(0, 0, 0, 0.7);
        pointer-events: auto;
      ">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255, 255, 255, 0.08); padding-bottom: 8px; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <span style="color: ${accent}; display: inline-flex; flex-shrink: 0;">${icon(iconName, '', 17)}</span>
            <h3 id="vein-confirm-title" style="margin: 0; font-family: var(--font-display); font-size: 15px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #F3F4F6;">${safeTitle}</h3>
          </div>
          <button type="button" id="btn-vein-confirm-close" aria-label="Schließen" style="background: transparent; border: none; color: #8E95A0; cursor: pointer; padding: 4px; display: inline-flex; align-items: center; justify-content: center;">
            ${icon('x', '', 17)}
          </button>
        </div>

        <div style="color: #CBD5E1; font-size: 13px; line-height: 1.5; font-family: var(--font-ui);">
          ${safeMsg}
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 8px; margin-top: 2px;">
          <button type="button" id="btn-vein-confirm-cancel" class="btn-3d-secondary" style="height: 34px; padding: 0 14px; font-size: 12px; font-weight: 700; cursor: pointer;">
            ${cancelLabel}
          </button>
          <button type="button" id="btn-vein-confirm-ok" class="${danger ? 'btn-3d-danger' : 'btn-buy'}" style="height: 34px; padding: 0 16px; font-size: 12px; font-weight: 800; cursor: pointer;">
            ${confirmLabel}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    refreshIcons(overlay);

    const cancelBtn = overlay.querySelector<HTMLButtonElement>('#btn-vein-confirm-cancel');
    const confirmBtn = overlay.querySelector<HTMLButtonElement>('#btn-vein-confirm-ok');
    const closeBtn = overlay.querySelector<HTMLButtonElement>('#btn-vein-confirm-close');
    const previousFocus = typeof document.activeElement !== 'undefined'
      ? (document.activeElement as HTMLElement | null)
      : null;

    const focusElement = (el: HTMLElement | null | undefined) => {
      if (!el || typeof el.focus !== 'function') return;
      try {
        el.focus({ preventScroll: true });
      } catch (_) {
        try { el.focus(); } catch (_) {}
      }
    };

    // Sichere Standardaktion fokussieren: Enter auf "Abbrechen" darf niemals bestätigen.
    focusElement(cancelBtn);

    let settled = false;
    const finish = (result: boolean) => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeyDown, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (previousFocus && previousFocus !== document.body) {
        focusElement(previousFocus);
      }
      resolve(result);
    };

    const getFocusable = (): HTMLElement[] => {
      const nodes = overlay.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      return Array.prototype.slice.call(nodes) as HTMLElement[];
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.playClick?.();
        finish(false);
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusable();
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const active = document.activeElement as HTMLElement | null;
        const idx = active ? focusables.indexOf(active) : -1;
        if (idx === -1) {
          e.preventDefault();
          focusElement(focusables[0]);
          return;
        }
        if (e.shiftKey) {
          if (idx === 0) {
            e.preventDefault();
            focusElement(focusables[focusables.length - 1]);
          }
        } else if (idx === focusables.length - 1) {
          e.preventDefault();
          focusElement(focusables[0]);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        soundFx.playClick?.();
        finish(false);
      }
    });
    closeBtn?.addEventListener('click', () => {
      soundFx.playClick?.();
      finish(false);
    });
    cancelBtn?.addEventListener('click', () => {
      soundFx.playClick?.();
      finish(false);
    });
    confirmBtn?.addEventListener('click', () => {
      soundFx.playClick?.();
      finish(true);
    });
  });
}

export function bindPdaBar(container: ParentNode | null | undefined, scene: MenuSceneLike | null | undefined): void {
  if (!container || !scene) return;

  const themeToggle = container.querySelector<HTMLButtonElement>('.vein-tablet-theme-toggle');
  const themePopover = container.querySelector<HTMLElement>('.vein-tablet-theme-popover');
  if (themeToggle && themePopover) {
    themeToggle.onclick = (e) => {
      e.stopPropagation();
      const open = themePopover.style.display === 'inline-flex';
      themePopover.style.display = open ? 'none' : 'inline-flex';
    };
    const screenEl = container.querySelector<HTMLElement>('.vein-tablet-screen');
    if (screenEl) {
      screenEl.addEventListener('click', (e) => {
        const target = e.target as Node | null;
        if (target && !themePopover.contains(target) && !themeToggle.contains(target)) {
          themePopover.style.display = 'none';
        }
      });
    }
  }
  container.querySelectorAll<HTMLButtonElement>('.vein-tablet-theme-dot').forEach(dot => {
    dot.onclick = (e) => {
      e.stopPropagation();
      const themeId = dot.getAttribute('data-tablet-theme');
      const p = scene.player;
      if (!themeId || !p) return;
      p.customization = p.customization || {};
      p.customization.tabletTheme = themeId;
      p.applyCustomization?.();
      container.querySelectorAll<HTMLButtonElement>('.vein-tablet-theme-dot').forEach(el => {
        const id = el.getAttribute('data-tablet-theme');
        const th = TABLET_THEMES.find(t => t.id === id);
        const active = id === themeId;
        el.style.border = `2px solid ${active ? '#ffffff' : 'rgba(255,255,255,0.25)'}`;
        el.style.boxShadow = active && th ? `0 0 8px ${th.hex}` : 'none';
      });
      if (themePopover) themePopover.style.display = 'none';
      scene.events?.emit('player_updated');
    };
  });

  container.querySelectorAll<HTMLButtonElement>('.pda-nav-tab').forEach(btn => {
    btn.onclick = () => {
      const tab = btn.getAttribute('data-pda-tab');
      if (!tab || btn.classList.contains('active')) return;
      soundFx.playClick();
      const hud = scene.hud;
      if (!hud) return;

      if (hud.mapModal?.isOpen) {
        hud.mapModal.stopLoop?.();
      }
      hud.tabletAppsModal?._clearOverclockSequence?.();
      if (tab === 'driller') {
        hud.drillerModal?.open?.('cargo');
      } else if (tab === 'map') {
        hud.mapModal?.open?.();
      } else if (tab === 'inbox') {
        hud.missionsModal?.open?.('missions', 'pda');
      } else if (tab === 'factory') {
        hud.tabletAppsModal?.open?.('factory');
      } else if (tab === 'drones') {
        hud.tabletAppsModal?.open?.('drones');
      } else if (tab === 'book') {
        hud.minerBookModal?.open?.('ores');
      } else if (tab === 'sos') {
        hud.tabletAppsModal?.open?.('sos');
      }
    };
  });
}
