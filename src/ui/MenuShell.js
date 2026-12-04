import { icon } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';

/**
 * MenuShell.js
 * Einheitliche 3-Säulen-Architektur mit linker vertikaler Seitenleiste (optimal für Mobile-Landscape & Desktop):
 * - Säule 1: Bordcomputer / PDA (Fahrzeug · Postfach · Geologe · Logbuch)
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

export function renderBaseTerminalBar(baseSystem, activeId) {
  if (!baseSystem || !isPlayerOnSurface(baseSystem.scene)) return '';
  const isMars = baseSystem.currentPlanet === 'mars';

  const items = isMars ? [
    { id: 'mars_hangar', label: 'Hangar', icon: 'wrench' },
    { id: 'mars_factory', label: 'Fabrik', icon: 'factory' },
    { id: 'mars_depot', label: 'Depot', icon: 'warehouse' },
    { id: 'mars_lab', label: 'Labor', icon: 'microscope' }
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
        mars_lab: () => baseSystem.openMarsLabModal()
      };
      actions[id]?.();
    };
  });
}

export function renderPdaBar(scene, activeTab) {
  const isMars = (scene?.currentPlanet || scene?.baseSystem?.currentPlanet) === 'mars';
  const readyCount = (scene?.missionSystem?.availableMissions || []).filter(m => m.isCompleted).length;
  const inboxBadge = readyCount > 0 ? `<span class="pda-badge">${readyCount}</span>` : '';

  // 4 flache Hauptpunkte ohne Unter-Tab-Dschungel
  const tabs = [
    { id: 'driller', label: isMars ? 'Rover' : 'Fahrzeug', icon: 'cpu' },
    { id: 'inbox', label: 'Postfach', icon: 'mail', badge: inboxBadge },
    { id: 'geologist', label: isMars ? 'Proben' : 'Geologe', icon: isMars ? 'flask-conical' : 'microscope' },
    { id: 'book', label: 'Logbuch', icon: 'book-open' }
  ];

  return `
    <nav class="pda-nav-bar" role="tablist" aria-label="Bordcomputer">
      <span class="pda-nav-tag">PDA</span>
      ${tabs.map(t => `
        <button type="button" class="pda-nav-tab ${activeTab === t.id ? 'active' : ''}" data-pda-tab="${t.id}">
          ${icon(t.icon, '', 16)}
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

      if (tab === 'driller') {
        hud.drillerModal?.open('cargo');
      } else if (tab === 'inbox') {
        hud.missionsModal?.open('missions', 'pda');
      } else if (tab === 'geologist') {
        hud.missionsModal?.open('geologist', 'pda');
      } else if (tab === 'book') {
        hud.minerBookModal?.open('ores');
      }
    };
  });
}
