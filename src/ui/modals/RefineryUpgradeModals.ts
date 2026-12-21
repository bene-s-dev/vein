/**
 * RefineryUpgradeModals.ts
 * Ausgelagerte Ausbau-Dialoge & Upgrade-Logik für Hochofen und Industrie-Fertigung.
 */

import { soundFx } from '../../core/SoundEffects.js';
import { icon, refreshIcons, itemDisplayIcon } from '../IconHelper.js';
import {
  REFINERY_FURNACE_TIERS,
  REFINERY_MACHINE_TIERS,
  FACTORY_PRODUCTS,
  getFactorySpeedMultiplier
} from '../../config/baseConfig.js';
import { formatEuro } from '../../utils/formatters.js';

export interface RefineryQueueItem {
  isProduct?: boolean;
  durationMs: number;
  remainingMs: number;
}

export interface RefineryUpgradeHost {
  refinery: {
    furnaceTier?: number;
    machineTier?: number;
    queue?: RefineryQueueItem[];
  };
  player: { cash: number };
  scene: {
    events: { emit: (event: string, payload?: unknown) => void };
    hud?: { update: () => void };
  };
  updateBuildingVisuals: () => void;
  renderRefineryModalBody: () => void;
}

interface UpgradeDialogConfig {
  ariaLabel: string;
  iconName: string;
  title: string;
  subtitle: string;
  statTitle: string;
  statSub: string;
  oldStat: string;
  newStat: string;
  costCash: number;
  missingCash: number;
  canAfford: boolean;
  noteHtml?: string;
  extraSectionHtml?: string;
  onConfirm: () => void;
}

function mountRefineryUpgradeDialog(cfg: UpgradeDialogConfig): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('vein-machine-upgrade-modal');
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const overlay = document.createElement('div');
  overlay.id = 'vein-machine-upgrade-modal';
  overlay.className = 'refinery-upg-overlay';
  overlay.innerHTML = `
    <div class="refinery-upg-dialog" role="dialog" aria-modal="true" aria-label="${cfg.ariaLabel}">
      <div class="refinery-upg-head">
        <div class="refinery-upg-title-wrap">
          <span class="refinery-upg-icon">${icon(cfg.iconName, '', 17)}</span>
          <div>
            <h3 class="refinery-upg-title">${cfg.title}</h3>
            <div class="refinery-upg-sub">${cfg.subtitle}</div>
          </div>
        </div>
        <button type="button" id="btn-upg-close-x" class="refinery-upg-close" aria-label="Schließen">${icon('x', '', 15)}</button>
      </div>

      ${cfg.noteHtml || ''}

      <div class="refinery-upg-stat-box">
        <div class="refinery-upg-stat-left">
          <span class="refinery-upg-stat-icon">${icon('clock', '', 15)}</span>
          <div>
            <div class="refinery-upg-stat-title">${cfg.statTitle}</div>
            <div class="refinery-upg-stat-sub">${cfg.statSub}</div>
          </div>
        </div>
        <div class="refinery-upg-stat-val">
          <span class="is-old">${cfg.oldStat}</span>
          <span class="is-arrow">→</span>
          <span class="is-new">${cfg.newStat}</span>
        </div>
      </div>

      ${cfg.extraSectionHtml || ''}

      <div class="refinery-upg-cost-row">
        <span class="refinery-upg-cost-label">Ausbaukosten</span>
        <span class="refinery-upg-cost-val ${cfg.canAfford ? '' : 'is-missing'}">
          ${formatEuro(cfg.costCash)}
          ${!cfg.canAfford ? `<span class="refinery-upg-missing">(fehlen ${formatEuro(cfg.missingCash)})</span>` : ''}
        </span>
      </div>

      <div class="refinery-upg-actions">
        <button type="button" id="btn-upg-cancel" class="btn-3d-secondary" style="flex: 1; height: 36px;">Abbrechen</button>
        <button type="button" id="btn-upg-confirm" class="btn-buy" style="flex: 1.3; height: 36px;" ${cfg.canAfford ? '' : 'disabled'}>
          ${icon('chevrons-up', '', 14)}
          <span>Ausbauen</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  refreshIcons(overlay);

  const closeModal = () => {
    document.removeEventListener('keydown', onKeyDown);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      soundFx.playClick();
      closeModal();
    }
  };
  document.addEventListener('keydown', onKeyDown);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      soundFx.playClick();
      closeModal();
    }
  });

  const btnCloseX = overlay.querySelector<HTMLButtonElement>('#btn-upg-close-x');
  if (btnCloseX) btnCloseX.onclick = () => { soundFx.playClick(); closeModal(); };
  const btnCancel = overlay.querySelector<HTMLButtonElement>('#btn-upg-cancel');
  if (btnCancel) btnCancel.onclick = () => { soundFx.playClick(); closeModal(); };
  const btnConfirm = overlay.querySelector<HTMLButtonElement>('#btn-upg-confirm');
  if (btnConfirm) {
    btnConfirm.onclick = () => {
      closeModal();
      cfg.onConfirm();
    };
  }
}

export function openFurnaceUpgradeDialog(host: RefineryUpgradeHost): void {
  const currentTier = typeof host.refinery.furnaceTier === 'number' ? host.refinery.furnaceTier : 1;
  const currentTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier) || REFINERY_FURNACE_TIERS[0];
  const nextTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier + 1) || null;
  if (!nextTierData) {
    host.scene.events.emit('notify', 'Hochofen hat bereits die maximale Ausbaustufe erreicht!');
    return;
  }

  const canAfford = host.player.cash >= nextTierData.costCash;
  const missingCash = Math.max(0, nextTierData.costCash - host.player.cash);
  const curSpeedLabel = currentTierData.speedBonus > 0 ? `+${currentTierData.speedBonus}%` : 'Standard';

  mountRefineryUpgradeDialog({
    ariaLabel: 'Hochofen-Ausbau',
    iconName: 'flame',
    title: `Hochofen · Stufe ${nextTierData.tier}`,
    subtitle: nextTierData.name,
    statTitle: 'Schmelztempo',
    statSub: 'Gilt für alle Erze im Hochofen',
    oldStat: curSpeedLabel,
    newStat: `+${nextTierData.speedBonus}%`,
    costCash: nextTierData.costCash,
    missingCash,
    canAfford,
    onConfirm: () => performFurnaceUpgrade(host)
  });
}

export function performFurnaceUpgrade(host: RefineryUpgradeHost): void {
  const currentTier = host.refinery.furnaceTier || 1;
  const nextTierData = REFINERY_FURNACE_TIERS.find(t => t.tier === currentTier + 1);
  if (!nextTierData) {
    host.scene.events.emit('notify', 'Hochofen hat bereits die maximale Ausbaustufe erreicht!');
    return;
  }
  if (host.player.cash < nextTierData.costCash) {
    host.scene.events.emit('notify', `Nicht genug Geld! Benötigt: ${formatEuro(nextTierData.costCash)}`);
    return;
  }

  host.player.cash -= nextTierData.costCash;
  const oldMult = getFactorySpeedMultiplier(currentTier);
  host.refinery.furnaceTier = currentTier + 1;
  const newMult = getFactorySpeedMultiplier(host.refinery.furnaceTier);
  const speedRatio = newMult / oldMult;

  if (host.refinery.queue && host.refinery.queue.length > 0) {
    host.refinery.queue.forEach(item => {
      if (!item.isProduct) {
        item.durationMs = Math.max(300, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      }
    });
  }

  host.updateBuildingVisuals();
  soundFx.playPurchase();
  host.renderRefineryModalBody();
  host.scene.hud?.update();
  host.scene.events.emit('notify', `🔥 Hochofen auf Stufe ${host.refinery.furnaceTier} aufgerüstet (${nextTierData.name})! Schmelzzeit um ${nextTierData.speedBonus}% verkürzt.`);
}

export function openMachineUpgradeDialog(host: RefineryUpgradeHost, requestedTier: number | null = null): void {
  const currentTier = typeof host.refinery.machineTier === 'number' ? host.refinery.machineTier : 1;
  const currentTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier) || REFINERY_MACHINE_TIERS[0];
  const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1) || null;
  if (!nextTierData) {
    host.scene.events.emit('notify', 'Industrie-Maschine hat bereits die maximale Ausbaustufe erreicht!');
    return;
  }

  const canAfford = host.player.cash >= nextTierData.costCash;
  const missingCash = Math.max(0, nextTierData.costCash - host.player.cash);
  const unlockedProducts = Object.entries(FACTORY_PRODUCTS).filter(([, prod]) => (prod.minTier || 1) === nextTierData.tier);
  const curSpeedLabel = currentTierData.speedBonus > 0 ? `+${currentTierData.speedBonus}%` : 'Standard';
  const showStepHint = requestedTier !== null && requestedTier > nextTierData.tier;

  const unlockedHtml = unlockedProducts.length > 0
    ? `
      <div class="refinery-upg-section">
        <div class="refinery-upg-label">Schaltet auf Stufe ${nextTierData.tier} frei</div>
        <div class="refinery-upg-recipes">
          ${unlockedProducts.map(([prodId, prod]) => `
            <span class="refinery-upg-recipe-chip">
              ${itemDisplayIcon(prodId, 16)}
              <span>${prod.name}</span>
            </span>
          `).join('')}
        </div>
      </div>
    `
    : '';

  mountRefineryUpgradeDialog({
    ariaLabel: 'Maschinen-Ausbau',
    iconName: 'cog',
    title: `Fertigung · Stufe ${nextTierData.tier}`,
    subtitle: nextTierData.name,
    statTitle: 'Fertigungstempo',
    statSub: 'Gilt für Handelsgüter &amp; Bauteile',
    oldStat: curSpeedLabel,
    newStat: `+${nextTierData.speedBonus}%`,
    costCash: nextTierData.costCash,
    missingCash,
    canAfford,
    noteHtml: showStepHint
      ? `<div class="refinery-upg-note">Für Stufe ${requestedTier}-Rezepte zuerst Stufe ${nextTierData.tier} ausbauen (aktuell: Stufe ${currentTier}).</div>`
      : '',
    extraSectionHtml: unlockedHtml,
    onConfirm: () => performMachineUpgrade(host)
  });
}

export function performMachineUpgrade(host: RefineryUpgradeHost): void {
  const currentTier = host.refinery.machineTier || 1;
  const nextTierData = REFINERY_MACHINE_TIERS.find(t => t.tier === currentTier + 1);
  if (!nextTierData) {
    host.scene.events.emit('notify', 'Industrie-Maschine hat bereits die maximale Ausbaustufe erreicht!');
    return;
  }
  if (host.player.cash < nextTierData.costCash) {
    host.scene.events.emit('notify', `Nicht genug Geld! Benötigt: ${formatEuro(nextTierData.costCash)}`);
    return;
  }

  host.player.cash -= nextTierData.costCash;
  const oldMult = getFactorySpeedMultiplier(currentTier);
  host.refinery.machineTier = currentTier + 1;
  const newMult = getFactorySpeedMultiplier(host.refinery.machineTier);
  const speedRatio = newMult / oldMult;

  if (host.refinery.queue && host.refinery.queue.length > 0) {
    host.refinery.queue.forEach(item => {
      if (item.isProduct) {
        item.durationMs = Math.max(500, Math.round(item.durationMs * speedRatio));
        item.remainingMs = Math.max(100, Math.round(item.remainingMs * speedRatio));
      }
    });
  }

  host.updateBuildingVisuals();
  soundFx.playPurchase();
  host.renderRefineryModalBody();
  host.scene.hud?.update();
  host.scene.events.emit('notify', `⚙️ Fertigung auf Stufe ${host.refinery.machineTier} aufgerüstet (${nextTierData.name})! Fertigungszeit um ${nextTierData.speedBonus}% verkürzt.`);
}
