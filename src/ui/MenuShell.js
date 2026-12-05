import { icon, drillerVehicleIcon } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';

/**
 * MenuShell.js
 * Einheitliche 2-Säulen-Architektur mit linker vertikaler Seitenleiste (optimal für Mobile-Landscape & Desktop):
 * - Säule 1: Tablet (Fahrzeug · Postfach [inkl. Geologen-Mails] · Logbuch)
 * - Säule 2: Basis-Terminal (nur an der Oberfläche: Hangar · Fabrik · Depot · Labor · Markt)
 */

export function isPlayerOnSurface(scene) {
  const gy = scene?.player?.gy;
  return typeof gy !== 'number' || gy <= 0;
}

export function wrapWithSideRail(railHtml, contentHtml, extraMainClass = '') {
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

export function renderTabletSignalBars(bars = 4) {
  const colorCls = bars >= 3 ? 'active-good' : (bars === 2 ? 'active-warn' : 'active-crit');
  return `
    <span style="display:inline-flex;align-items:flex-end;gap:1.5px;height:11px;">
      ${[1, 2, 3, 4].map(n => `<span class="sig-bar b${n} ${n <= bars ? colorCls : ''}" style="height:${n * 2.5 + 1}px;"></span>`).join('')}
    </span>
  `;
}

export function wrapTabletShell(scene, railHtml, contentHtml, extraMainClass = '') {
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
          <div class="vein-tablet-status-right" title="${sig.connected ? `VEIN-Link: ${sig.bars}/4 Balken (${sig.sourceLabel})` : 'Kein VEIN-Link Empfang – Repeater im Schacht montieren'}">
            <span class="vein-tablet-signal-inline" style="color:${carrierColor};">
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

export function renderBaseTerminalBar(baseSystem, activeId) {
  if (!baseSystem || !isPlayerOnSurface(baseSystem.scene)) return '';
  const isMars = baseSystem.currentPlanet === 'mars';

  const items = isMars ? [
    { id: 'mars_hangar', label: 'Hangar', icon: 'wrench' },
    { id: 'mars_factory', label: 'Fabrik', icon: 'factory' },
    { id: 'mars_depot', label: 'Depot', icon: 'warehouse' },
    { id: 'mars_lab', label: 'Labor', icon: 'microscope' },
    { id: 'mars_market', label: 'Markt', icon: 'coins' }
  ] : [
    { id: 'hangar', label: 'Hangar', icon: 'wrench' },
    { id: 'refinery', label: 'Fabrik', icon: 'factory' },
    { id: 'depot', label: 'Depot', icon: 'warehouse' },
    { id: 'lab', label: 'Labor', icon: 'microscope' },
    { id: 'market', label: 'Markt', icon: 'coins' }
  ];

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

export function bindBaseTerminalBar(container, baseSystem) {
  if (!container || !baseSystem) return;
  container.querySelectorAll('.base-terminal-tab').forEach(btn => {
    btn.onclick = () => {
      const id = btn.getAttribute('data-base-building');
      if (!id || btn.classList.contains('active')) return;
      soundFx.playClick();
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

      const actions = {
        hangar: () => baseSystem.openHangarModal(),
        refinery: () => baseSystem.openRefineryModal(),
        depot: () => baseSystem.openDepotModal(),
        lab: () => baseSystem.openLabModal(),
        market: () => baseSystem.openMarketModal(),
        mars_hangar: () => baseSystem.openMarsHangarModal(),
        mars_factory: () => baseSystem.openMarsFactoryModal(),
        mars_depot: () => baseSystem.openMarsDepotModal(),
        mars_lab: () => baseSystem.openMarsLabModal(),
        mars_market: () => baseSystem.openMarsMarketModal()
      };
      actions[id]?.();
    };
  });
}

export function renderPdaBar(scene, activeTab) {
  const isMars = (scene?.currentPlanet || scene?.baseSystem?.currentPlanet) === 'mars';
  const readyMissions = (scene?.missionSystem?.availableMissions || []).filter(m => m.isCompleted).length;
  const inboxBadge = readyMissions > 0 ? `<span class="pda-badge">${readyMissions}</span>` : '';

  // 6 flache Haupt-Apps im Tablet (Fahrzeug · Navi · Postfach · Fabrik · Logbuch · SOS)
  const tabs = [
    { id: 'driller', label: isMars ? 'Rover' : 'Fahrzeug', customIcon: drillerVehicleIcon(18, '', isMars) },
    { id: 'map', label: 'Navi', icon: 'navigation' },
    { id: 'inbox', label: 'Postfach', icon: 'mail', badge: inboxBadge },
    { id: 'factory', label: 'Fabrik', icon: 'factory' },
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
          ${t.customIcon || icon(t.icon, '', 16)}
          <span>${t.label}</span>
          ${t.badge || ''}
        </button>
      `).join('')}
    </nav>
  `;
}

export function bindPdaBar(container, scene) {
  if (!container || !scene) return;
  container.querySelectorAll('.pda-nav-tab').forEach(btn => {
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
        hud.drillerModal?.open('cargo');
      } else if (tab === 'map') {
        hud.mapModal?.open();
      } else if (tab === 'inbox') {
        hud.missionsModal?.open('missions', 'pda');
      } else if (tab === 'factory') {
        hud.tabletAppsModal?.open('factory');
      } else if (tab === 'book') {
        hud.minerBookModal?.open('ores');
      } else if (tab === 'sos') {
        hud.tabletAppsModal?.open('sos');
      }
    };
  });
}
