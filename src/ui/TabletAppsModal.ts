import { icon, refreshIcons, oreIcon, itemDisplayIcon, getRefinedOreName } from './IconHelper.js';
import { showOnceFeatureHint, renderHelpToggleButton, renderHelpDrawer, attachHelpToggles } from './FeatureHints.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { soundFx } from '../core/SoundEffects.js';
import { closeActiveModal, FACTORY_PRODUCTS, PURCHASABLE_BUILDING_TIERS, MARS_REFINED_ORES, MARS_FACTORY_PRODUCTS } from '../core/BaseSystem.js';
import { renderPdaBar, bindPdaBar, wrapTabletShell, armModalGhostClickGuard } from './MenuShell.js';
import { escapeHtml, toSafeInt } from '../utils/escape.js';
import { canTriggerEmergencySos, createGridTileLookup, type SosCheckResult } from '../core/TrappedCheck.js';

const SOS_BLOCKED_HINT = 'SOS nur bei leerem Tank, zerstörter Hülle oder wenn du eingeschlossen bist.';

export type TabletAppType = 'factory' | 'sos' | 'drones';

/**
 * TabletAppsModal.ts
 * Zusatz-Apps im skeuomorphen VEIN-Tablet:
 * 1. "factory" (Fabrik-Fernstatus): Live-Überwachung von Hochofen, Warteschlange, Kohle & fertigen Waren (erfordert VEIN-Link Empfang).
 * 2. "sos" (Grubenwehr-Notruf): Direkter Notruf aus dem Schacht inkl. satirischer "Funkchip-Übertaktung" bei 0 Balken Empfang.
 */
export class TabletAppsModal {
  scene: any;
  player: any;
  baseSystem: any;
  activeApp: TabletAppType;
  _overclockTimers: ReturnType<typeof setTimeout>[];
  _overclockRaf: number | null;

  constructor(scene: any, player: any, baseSystem: any) {
    this.scene = scene;
    this.player = player;
    this.baseSystem = baseSystem;
    this.activeApp = 'factory'; // 'factory' | 'sos' | 'drones'
    this._overclockTimers = [];
    this._overclockRaf = null;
  }

  _clearOverclockSequence(): void {
    if (this._overclockTimers?.length) {
      this._overclockTimers.forEach(t => clearTimeout(t));
      this._overclockTimers = [];
    }
    if (this._overclockRaf) {
      cancelAnimationFrame(this._overclockRaf);
      this._overclockRaf = null;
    }
    soundFx.stopOverclockCharge?.();
  }

  open(app: string = 'factory'): void {
    this.activeApp = (app === 'sos' || app === 'drones') ? app : 'factory';
    this._clearOverclockSequence();
    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    this.render();
  }

  close(): void {
    this._clearOverclockSequence();
    closeActiveModal(this.scene);
  }

  render(): void {
    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    const isSos = this.activeApp === 'sos';
    const isDrones = this.activeApp === 'drones';
    showOnceFeatureHint('vein_link', this.scene);
    titleEl.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; color: ${isSos ? '#EF4444' : 'var(--color-primary)'};">
        ${icon(isSos ? 'siren' : (isDrones ? 'bot' : 'factory'), '', 18)}
        <span>${isSos ? 'GRUBENWEHR-NOTRUF (SOS)' : (isDrones ? 'DROHNEN-ÜBERWACHUNG' : 'FABRIK-FERNSTATUS')}</span>
        ${renderHelpToggleButton('help-vein-link')}
      </div>
    `;

    const contentHtml = renderHelpDrawer('help-vein-link', [
      '<strong>VEIN-Link Funknetz:</strong> Fernzugriff auf Drohnen &amp; Fabrik funktioniert nur innerhalb der Funkreichweite.',
      '<strong>Repeater:</strong> Platziere VEIN-Link Repeater im Schacht, um das Mesh-Signal bis in große Tiefen zu verlängern.',
      '<strong>SOS-Notruf:</strong> Bei 0 L oder 0 HP kannst du hier die Grubenwehr rufen (1. Bergung kostenlos).'
    ]) + (isSos
      ? this.renderSosApp()
      : (isDrones ? this.renderDronesRemoteApp() : this.renderFactoryRemoteApp()));

    bodyEl.innerHTML = wrapTabletShell(
      this.scene,
      renderPdaBar(this.scene, this.activeApp),
      contentHtml
    );

    armModalGhostClickGuard(modalEl);
    document.body.classList.add('modal-open');
    modalEl.style.display = 'flex';
    bindPdaBar(bodyEl, this.scene);
    refreshIcons(modalEl);
    attachHelpToggles(modalEl);

    this.bindHandlers(bodyEl);
  }

  renderDronesRemoteApp(): string {
    const bs = this.baseSystem || this.scene?.baseSystem;
    const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: true, bars: 4, minDist: 0, range: 65 };
    const pb = bs?.getDroneHangarBuilding ? bs.getDroneHangarBuilding() : null;

    if (!pb || !pb.isBuilt) {
      return `
        <div class="vein-tablet-offline-box">
          <div style="font-size: 13px; font-weight: 700; color: #E2E8F0;">Drohnen-Hangar noch nicht errichtet</div>
          <div style="font-size: 11.5px; color: #94A3B8;">Baue den Drohnen-Hangar an der Oberfläche, um autonome Bergbau-Fahrzeuge zu überwachen.</div>
        </div>
      `;
    }

    if (!sig.connected) {
      return `
        <div class="vein-tablet-offline-box">
          <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
            ${icon('wifi-off', '', 20)}
          </div>
          <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">KEIN EMPFANG</div>
          <div style="font-size: 11.5px; color: #94A3B8;">
            Abstand: <strong style="color: #F87171;">${sig.minDist} m</strong> / max. ${sig.range || 65} m · Repeater im Schacht platzieren.
          </div>
        </div>
      `;
    }

    const curTier = Math.max(1, Math.min(3, pb.tier || 1));
    const curData = PURCHASABLE_BUILDING_TIERS.drone_hangar[curTier - 1];
    const selectableOres = bs.getSelectableDroneOres(pb);
    const selIdx = Math.max(0, Math.min(curTier - 1, bs.selectedDroneConfigIdx ?? 0));
    bs.selectedDroneConfigIdx = selIdx;
    const selCfg = bs.getDroneConfig ? bs.getDroneConfig(pb, selIdx) : {
      targetOre: pb.targetOre || 'auto',
      disabledOres: pb.disabledOres || [],
      autoTransfer: !!pb.autoTransfer,
      coalTarget: pb.coalTarget === 'factory' ? 'factory' : 'depot'
    };
    const activeOres: string[] = bs.getActiveDroneOres ? bs.getActiveDroneOres(pb, selIdx) : selectableOres;
    const allOresActive = activeOres.length >= selectableOres.length;
    const autoTransfer = !!selCfg.autoTransfer;
    const coalTarget = selCfg.coalTarget === 'factory' ? 'factory' : 'depot';
    const powerSpeedMult = bs.getPowerPlantDroneSpeedMult ? bs.getPowerPlantDroneSpeedMult() : 1;
    const effIntervalSec = (Math.max(4.5, (curData.intervalSec || 18) / powerSpeedMult)).toFixed(1);
    const ores = pb.storedOres || [];

    const fleet = bs.droneUnits && bs.droneUnits.length ? bs.droneUnits : Array.from({ length: curTier }, (_, idx) => ({
      idx, phase: 'mining', progress: 0.5, carryingOre: (bs.getActiveDroneOres ? bs.getActiveDroneOres(pb, idx)[0] : selectableOres[0]) || 'coal'
    }));

    const fleetHtml = fleet.map((u: any, idx: number) => {
      const pct = Math.round((u.progress || 0) * 100);
      const carryName = (ORE_DATA as Record<string, any>)[u.carryingOre]?.name;
      const statusText = u.phase === 'launching'
        ? 'Fährt zum Schacht'
        : u.phase === 'mining'
          ? 'Schürft unter Tage'
          : `Rückfahrt (${typeof carryName === 'string' ? carryName : 'Erz'})`;
      const safeStatusText = escapeHtml(statusText);
      const phaseColor = u.phase === 'returning' ? '#10B981' : (u.phase === 'mining' ? 'var(--color-primary)' : '#38BDF8');
      const dCfg = bs.getDroneConfig ? bs.getDroneConfig(pb, idx) : selCfg;
      const dOres: string[] = bs.getActiveDroneOres ? bs.getActiveDroneOres(pb, idx) : selectableOres;
      const dOreSummary = dOres.length >= selectableOres.length
        ? 'Alle Erze'
        : dOres.length === 1
          ? (typeof (ORE_DATA as Record<string, any>)[dOres[0]]?.name === 'string' ? (ORE_DATA as Record<string, any>)[dOres[0]].name : dOres[0])
          : `${dOres.length}/${selectableOres.length} Erze`;
      const dSummary = `${dOreSummary} · ${dCfg.autoTransfer ? 'Auto→Depot' : 'Silo'}${dCfg.coalTarget === 'factory' ? ' · Kohle→Ofen' : ''}`;
      const isSel = idx === selIdx;
      return `
        <button type="button" class="btn-tab-select-drone" data-drone-idx="${idx}" aria-pressed="${isSel ? 'true' : 'false'}" style="text-align: left; width: 100%; background: ${isSel ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.10)' : '#121417'}; border: 1px solid ${isSel ? 'var(--color-primary)' : 'rgba(255,255,255,0.08)'}; border-radius: 5px; padding: 7px 9px; display: flex; flex-direction: column; gap: 4px; cursor: pointer;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; width: 100%;">
            <span style="font-size: 11px; font-weight: 800; color: ${isSel ? '#FFFFFF' : '#E5E7EB'}; display: inline-flex; align-items: center; gap: 5px;">
              ${icon('bot', '', 13)} Drohne #${idx + 1}
            </span>
            <span style="font-size: 10px; font-weight: 700; color: ${phaseColor};">${safeStatusText}</span>
          </div>
          <div style="height: 4px; width: 100%; background: rgba(255,255,255,0.08); border-radius: 99px; overflow: hidden;">
            <div style="width: ${pct}%; height: 100%; background: ${phaseColor};"></div>
          </div>
          <div style="font-size: 9.5px; color: ${isSel ? '#FDBA74' : '#94A3B8'}; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%;">
            ${escapeHtml(dSummary)}
          </div>
        </button>
      `;
    }).join('');

    return `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span style="font-size: 11px; font-weight: 800; color: var(--color-primary);">FLOTTE: ${curTier} / 3 DROHNEN · BASIS ${effIntervalSec}s</span>
          <span style="font-size: 11px; color: #94A3B8; font-weight: 700;">Silo: <strong style="color: #F8FAFC;">${ores.length}/${curData.capacity}</strong></span>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(165px, 1fr)); gap: 6px;">
          ${fleetHtml}
        </div>

        <div style="background: #14171B; border: 1px solid rgba(var(--color-primary-rgb, 250, 149, 73), 0.28); border-radius: 6px; padding: 9px 11px; display: flex; flex-direction: column; gap: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
            <span style="font-size: 10.5px; font-weight: 800; color: var(--color-primary); text-transform: uppercase;">Steuerung: Drohne #${selIdx + 1}</span>
            <span style="font-size: 10px; font-weight: 700; color: #cbd5e1;">${activeOres.length} / ${selectableOres.length} Erze</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 5px;">
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">
              <button type="button" class="btn-tab-drone-target" data-ore="auto" style="height: 25px; padding: 0 8px; border-radius: 4px; border: 1px solid ${allOresActive ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${allOresActive ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${allOresActive ? '#fff' : '#cbd5e1'}; font-size: 10.5px; font-weight: 700; cursor: pointer;">Alle</button>
              ${selectableOres.map((oreKey: string) => {
                const oreDef = (ORE_DATA as Record<string, any>)[oreKey];
                const oreName = oreDef && typeof oreDef.name === 'string' ? oreDef.name : 'Erz';
                const isSelected = activeOres.includes(oreKey);
                return `
                <button type="button" class="btn-tab-drone-ore-toggle" data-ore="${escapeHtml(oreKey)}" aria-pressed="${isSelected ? 'true' : 'false'}" style="height: 25px; padding: 0 7px; border-radius: 4px; border: 1px solid ${isSelected ? 'var(--color-primary)' : 'rgba(255,255,255,0.10)'}; background: ${isSelected ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#0f1114'}; color: ${isSelected ? '#fff' : '#64748b'}; opacity: ${isSelected ? '1' : '0.55'}; font-size: 10.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px; cursor: pointer; text-decoration: ${isSelected ? 'none' : 'line-through'};">
                  ${oreIcon(oreKey, 11)} <span>${escapeHtml(oreName)}</span>
                </button>
              `;
              }).join('')}
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; border-top: 1px solid rgba(255,255,255,0.06); padding-top: 7px;">
            <div style="display: flex; align-items: center; gap: 5px;">
              <span style="font-size: 10.5px; font-weight: 700; color: #CBD5E1;">Ablage:</span>
              <button type="button" class="btn-tab-drone-transfer" data-mode="silo" style="height: 24px; padding: 0 8px; border-radius: 4px; border: 1px solid ${!autoTransfer ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${!autoTransfer ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${!autoTransfer ? '#fff' : '#94a3b8'}; font-size: 10px; font-weight: 700; cursor: pointer;">Silo</button>
              <button type="button" class="btn-tab-drone-transfer" data-mode="depot" style="height: 24px; padding: 0 8px; border-radius: 4px; border: 1px solid ${autoTransfer ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${autoTransfer ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${autoTransfer ? '#fff' : '#94a3b8'}; font-size: 10px; font-weight: 700; cursor: pointer;">Auto → Depot</button>
            </div>
            <div style="display: flex; align-items: center; gap: 5px;">
              <span style="font-size: 10.5px; font-weight: 700; color: #CBD5E1; display: inline-flex; align-items: center; gap: 3px;">${oreIcon('coal', 11)} Kohle →</span>
              <button type="button" class="btn-tab-drone-coal" data-target="depot" style="height: 24px; padding: 0 8px; border-radius: 4px; border: 1px solid ${coalTarget === 'depot' ? 'var(--color-primary)' : 'rgba(255,255,255,0.12)'}; background: ${coalTarget === 'depot' ? 'rgba(var(--color-primary-rgb, 250, 149, 73), 0.18)' : '#121417'}; color: ${coalTarget === 'depot' ? '#fff' : '#94a3b8'}; font-size: 10px; font-weight: 700; cursor: pointer;">Depot</button>
              <button type="button" class="btn-tab-drone-coal" data-target="factory" style="height: 24px; padding: 0 8px; border-radius: 4px; border: 1px solid ${coalTarget === 'factory' ? '#10B981' : 'rgba(255,255,255,0.12)'}; background: ${coalTarget === 'factory' ? 'rgba(16, 185, 129, 0.18)' : '#121417'}; color: ${coalTarget === 'factory' ? '#fff' : '#94a3b8'}; font-size: 10px; font-weight: 700; cursor: pointer;">Fabrik-Ofen</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  renderFactoryRemoteApp(): string {
    const bs = this.baseSystem || this.scene?.baseSystem;
    const isMars = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
    const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: true, bars: 4, minDist: 0, range: 65 };

    if (!sig.connected) {
      return `
        <div class="vein-tablet-offline-box">
          <div style="color: #F87171; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: rgba(239, 68, 68, 0.14); border: 1px solid rgba(239, 68, 68, 0.4);">
            ${icon('wifi-off', '', 20)}
          </div>
          <div class="ind-mono" style="font-size: 13px; font-weight: 800; color: #F87171; letter-spacing: 0.08em;">
            KEIN EMPFANG
          </div>
          <div style="font-size: 11.5px; color: #94A3B8;">
            Abstand: <strong style="color: #F87171;">${sig.minDist} m</strong> / max. ${sig.range || 65} m · Repeater im Schacht platzieren.
          </div>
        </div>
      `;
    }

    const ref = isMars ? bs?.marsFactory : bs?.refinery;
    const queue = ref?.queue || [];
    const finishedCount = isMars
      ? ((ref?.finished?.length || 0) + (Object.values(ref?.output || {}) as number[]).reduce((s: number, n: number) => s + (n || 0), 0))
      : (ref?.finished?.length || 0);
    const fuelCoal = ref?.fuelCoal || 0;
    const atSurface = (this.player?.gy ?? 0) <= 0;

    const statusCardsHtml = `
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px;">
        <div style="background: #14171B; border: 1px solid #2A2F37; border-radius: 2px; padding: 10px 12px;">
          <div style="font-size: 10px; font-weight: 700; color: #94A3B8; text-transform: uppercase;">Aktive Aufträge</div>
          <div class="ind-mono" style="font-size: 18px; font-weight: 800; color: ${queue.length > 0 ? '#FA9549' : '#64748B'}; margin-top: 2px;">${queue.length}</div>
        </div>
        <div style="background: #14171B; border: 1px solid ${finishedCount > 0 ? 'rgba(16, 185, 129, 0.45)' : '#2A2F37'}; border-radius: 2px; padding: 10px 12px;">
          <div style="font-size: 10px; font-weight: 700; color: #94A3B8; text-transform: uppercase;">Abholbereit</div>
          <div class="ind-mono" style="font-size: 18px; font-weight: 800; color: ${finishedCount > 0 ? '#10B981' : '#64748B'}; margin-top: 2px;">${finishedCount}×</div>
        </div>
        <div style="background: #14171B; border: 1px solid ${!isMars && fuelCoal <= 0 ? 'rgba(239, 68, 68, 0.45)' : '#2A2F37'}; border-radius: 2px; padding: 10px 12px;">
          <div style="font-size: 10px; font-weight: 700; color: #94A3B8; text-transform: uppercase;">${isMars ? 'Energie' : 'Brennstoff'}</div>
          <div class="ind-mono" style="font-size: 15px; font-weight: 800; color: ${isMars ? '#38BDF8' : (fuelCoal > 0 ? '#FBBF24' : '#F87171')}; margin-top: 4px;">
            ${isMars ? 'FUSION 100%' : `${fuelCoal} Kohle`}
          </div>
        </div>
      </div>
    `;

    const queueRowsHtml = queue.length > 0
      ? queue.slice(0, 6).map((job: any, idx: number) => {
          const isProd = !!job.isProduct;
          const itemKey = isMars
            ? (typeof job.productKey === 'string' && job.productKey ? job.productKey : (typeof job.productId === 'string' ? job.productId : 'bar_iron'))
            : (isProd ? (typeof job.productId === 'string' ? job.productId : '') : `bar_${typeof job.ore === 'string' ? job.ore : ''}`);
          // Persistiertes job.name nie vertrauen; Namen aus statischen Katalogen auflösen und escapen.
          const marsProductId = typeof job.productId === 'string' ? job.productId : '';
          const marsCatalogName = (MARS_REFINED_ORES as Record<string, any>)[marsProductId]?.name
            || (MARS_FACTORY_PRODUCTS as Record<string, any>)[marsProductId]?.name;
          const earthProductName = isProd ? (FACTORY_PRODUCTS as Record<string, any>)[job.productId]?.name : null;
          const earthRawOre = typeof job.ore === 'string' && !isProd ? job.ore : '';
          const earthOreKnown = earthRawOre.length > 0 && Object.prototype.hasOwnProperty.call(ORE_DATA, earthRawOre);
          const name = isMars
            ? (typeof marsCatalogName === 'string' ? marsCatalogName : 'Mars-Veredelung')
            : (isProd
              ? (typeof earthProductName === 'string' ? earthProductName : 'Produkt')
              : (earthOreKnown ? getRefinedOreName(earthRawOre) : 'Barren'));
          const safeName = escapeHtml(name);
          const totalMs = Math.max(1000, job.durationMs || 10000);
          const remMs = Math.max(0, job.remainingMs ?? totalMs);
          const pct = Math.max(0, Math.min(100, Math.round(((totalMs - remMs) / totalMs) * 100)));
          const secLeft = Math.ceil(remMs / 1000);
          return `
            <div style="background: #14171B; border: 1px solid #2A2F37; border-radius: 2px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <span style="display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 700; color: #F8FAFC;">
                  ${itemDisplayIcon(itemKey, 16)}
                  <span>${safeName}</span>
                  ${idx === 0 ? '<span class="ind-mono" style="font-size: 9px; color: #FA9549; background: rgba(250,149,73,0.14); padding: 1px 5px; border-radius: 2px;">AKTIV</span>' : ''}
                </span>
                <span class="ind-mono" style="font-size: 11px; color: #CBD5E1;">${secLeft}s</span>
              </div>
              <div style="height: 4px; background: #0B0D10; border-radius: 1px; overflow: hidden;">
                <div style="width: ${pct}%; height: 100%; background: #FA9549;"></div>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div style="text-align: center; padding: 18px 12px; color: #94A3B8; font-size: 12px; background: #14171B; border: 1px dashed #2A2F37; border-radius: 2px;">
          ${finishedCount > 0
            ? `Alle Schmelzaufträge abgeschlossen! <strong>${finishedCount}× Waren</strong> liegen in der Fabrik zur Abholung bereit.`
            : 'Der Hochofen ist aktuell im Leerlauf. Lege an der Oberfläche neue Erze ein!'}
        </div>
      `;

    return `
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <span style="font-size: 11px; font-weight: 800; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em; display: inline-flex; align-items: center; gap: 5px;">
            ${icon('flame', '', 13)} ${isMars ? 'Mars-Fabrik Telemetrie' : 'Hochofen & Fabrik Telemetrie'}
          </span>
          <div style="display: inline-flex; gap: 6px;">
            <button type="button" id="btn-tablet-factory-refresh" class="btn-3d-secondary" style="height: 26px; padding: 0 9px; font-size: 10.5px; display: inline-flex; align-items: center; gap: 4px;">
              ${icon('refresh-cw', '', 11)} <span>Aktualisieren</span>
            </button>
            ${atSurface ? `
              <button type="button" id="btn-tablet-open-factory" class="btn-buy" style="height: 26px; padding: 0 10px; font-size: 10.5px; display: inline-flex; align-items: center; gap: 4px;">
                ${icon('factory', '', 11)} <span>Fabrik öffnen</span>
              </button>
            ` : ''}
          </div>
        </div>
        ${statusCardsHtml}
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${queueRowsHtml}
        </div>
      </div>
    `;
  }

  renderSosApp(): string {
    const p = this.player || {};
    const bs = this.baseSystem || this.scene?.baseSystem;
    const isMars = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
    const depth = toSafeInt(p.getDepth ? p.getDepth() : p.gy, 0, 0, Number.MAX_SAFE_INTEGER);
    const atSurface = (p.gy ?? 0) <= 0;
    const sig = bs?.getVeinLinkSignal ? bs.getVeinLinkSignal() : { connected: true, bars: 4, minDist: 0, range: 65 };

    const activeIns = p.activeInsurance && (p.activeInsurance.planet || 'earth') === (isMars ? 'mars' : 'earth')
      ? p.activeInsurance
      : null;
    const isCovered = activeIns && depth <= (activeIns.maxDepth || 0);
    const hasFreeFirst = !p.firstRescueUsed;

    const insColor = isCovered ? '#10B981' : (hasFreeFirst ? '#FBBF24' : '#F87171');
    const insLabel = isCovered
      ? `Versichert: ${escapeHtml(activeIns.layerName)} (bis ${activeIns.maxDepth >= 99999 ? 'Kern' : escapeHtml(activeIns.maxDepth) + ' m'})`
      : (hasFreeFirst
        ? '1× Kostenlose Erstbergung (Kulanz) verfügbar'
        : 'Kein aktiver Bergungsschutz für diese Tiefe!');

    if (atSurface) {
      return `
        <div style="background: #14171B; border: 1px solid #2A2F37; border-radius: 2px; padding: 22px 18px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px;">
          <div style="color: #10B981; width: 42px; height: 42px; border-radius: 50%; background: rgba(16,185,129,0.14); border: 1px solid rgba(16,185,129,0.35); display: flex; align-items: center; justify-content: center;">
            ${icon('shield-check', '', 22)}
          </div>
          <div style="font-size: 14px; font-weight: 800; color: #F8FAFC;">Du bist sicher an der Oberfläche</div>
          <p style="margin: 0; font-size: 12px; color: #94A3B8; max-width: 380px;">
            Die Grubenwehr kann nur aus dem Schacht heraus angefordert werden. Aktueller Schutz: <strong style="color: ${insColor};">${insLabel}</strong>.
          </p>
        </div>
      `;
    }

    const sosCheck = this._evaluateSosAllowance();
    const sosAllowed = sosCheck.allowed;
    const disabledAttr = sosAllowed ? '' : 'disabled aria-disabled="true"';
    const disabledStyle = sosAllowed ? '' : ' opacity: 0.45; cursor: not-allowed; filter: grayscale(0.4);';
    const blockedHintHtml = sosAllowed
      ? ''
      : `<div id="sos-blocked-hint" style="font-size: 11.5px; color: #FBBF24; background: rgba(251, 191, 36, 0.1); border: 1px solid rgba(251, 191, 36, 0.35); border-radius: 2px; padding: 7px 10px; max-width: 440px; line-height: 1.4;">${SOS_BLOCKED_HINT}</div>`;

    return `
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <!-- Standort & Versicherung -->
        <div style="background: #14171B; border: 1px solid ${insColor}; border-radius: 2px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div>
            <div style="font-size: 10px; font-weight: 800; color: #94A3B8; text-transform: uppercase; letter-spacing: 0.06em;">Grubenwehr-Notruf · ${escapeHtml(this.player?.getVehicleName ? this.player.getVehicleName() : 'VEIN-01')} · Tiefe ${depth} m</div>
            <div style="font-size: 12px; font-weight: 700; color: ${insColor}; margin-top: 2px;">${insLabel}</div>
          </div>
          <span class="ind-mono" style="font-size: 11px; font-weight: 800; color: ${sig.connected ? '#34D399' : '#F87171'};">
            ${sig.connected ? `EMPFANG ${sig.bars}/4` : 'KEIN EMPFANG (0/4)'}
          </span>
        </div>

        ${sig.connected ? `
          <div style="background: #14171B; border: 1px solid rgba(239, 68, 68, 0.35); border-radius: 2px; padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 10px; text-align: center;">
            <div style="font-size: 12.5px; color: #E2E8F0; max-width: 440px; line-height: 1.5;">
              Verfahren oder Tank wird knapp? Fordere die <strong>Grubenwehr</strong> direkt über dein Tablet an – dein Fahrzeug wird an die Oberfläche geschleppt.
            </div>
            ${blockedHintHtml}
            <button type="button" id="btn-tablet-sos-call" class="btn-buy" ${disabledAttr} style="background: #DC2626; border-color: #EF4444; height: 38px; padding: 0 22px; font-size: 12px; font-weight: 800; display: inline-flex; align-items: center; gap: 8px;${disabledStyle}">
              ${icon('siren', '', 16)}
              <span>GRUBENWEHR ANFORDERN (SOS)</span>
            </button>
          </div>
        ` : `
          <div id="sos-overclock-panel" style="background: linear-gradient(155deg, rgba(127, 29, 29, 0.22), #14171B); border: 1px dashed rgba(239, 68, 68, 0.5); border-radius: 2px; padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center;">
            <div style="color: #F87171; display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;">
              ${icon('zap', '', 14)}
              <span>KEIN EMPFANG · NOTFALL-ÜBERTAKTUNG</span>
            </div>
            <div id="sos-overclock-log" style="font-size: 12px; color: #CBD5E1; max-width: 380px; line-height: 1.45;">
              Kein Netz in ${depth} m Tiefe. Funkchip für ein SOS-Signal kurzzeitig übertakten.
            </div>
            ${blockedHintHtml}
            <button type="button" id="btn-tablet-sos-overclock" class="btn-buy" ${disabledAttr} style="background: #DC2626; border-color: #F87171; height: 38px; padding: 0 20px; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center; gap: 7px;${disabledStyle}">
              ${icon('zap', '', 15)}
              <span>FUNKCHIP ÜBERTAKTEN &amp; SOS SENDEN</span>
            </button>
          </div>
        `}
      </div>
    `;
  }

  _evaluateSosAllowance(): SosCheckResult {
    const p = this.player || {};
    const gridSystem = p.gridSystem || this.scene?.gridSystem;
    const startX = Number.isFinite(p.gx) ? Math.floor(p.gx) : 0;
    const startY = Number.isFinite(p.gy) ? Math.floor(p.gy) : 0;
    const fuel = Number.isFinite(p.fuel) ? p.fuel : 0;
    const hull = Number.isFinite(p.hull) ? p.hull : 0;
    const drillTier = Number.isFinite(p.drillTier) ? p.drillTier : 1;

    return canTriggerEmergencySos({
      fuel,
      hull,
      startX,
      startY,
      drillTier,
      surfaceRow: 0,
      getTile: createGridTileLookup(gridSystem)
    });
  }

  bindHandlers(bodyEl: HTMLElement): void {
    bodyEl.querySelector('#btn-tablet-factory-refresh')?.addEventListener('click', () => {
      soundFx.playClick?.();
      this.render();
    });

    bodyEl.querySelector('#btn-tablet-open-factory')?.addEventListener('click', () => {
      soundFx.playClick?.();
      const bs = this.baseSystem || this.scene?.baseSystem;
      const isMars = (this.scene?.currentPlanet || bs?.currentPlanet) === 'mars';
      if (isMars) bs?.openMarsFactoryModal?.();
      else bs?.openRefineryModal?.();
    });

    bodyEl.querySelector('#btn-tablet-sos-call')?.addEventListener('click', () => {
      if (!this._evaluateSosAllowance().allowed) return;
      soundFx.playClick?.();
      this.close();
      this.scene?.rescueModal?.open?.();
    });

    const ocBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-tablet-sos-overclock');
    if (ocBtn) {
      ocBtn.onclick = () => {
        if (!this._evaluateSosAllowance().allowed) return;
        this._clearOverclockSequence();
        soundFx.startOverclockCharge?.(7.4);

        const panel = bodyEl.querySelector<HTMLElement>('#sos-overclock-panel');
        if (!panel) return;
        panel.style.padding = '12px 14px';

        const mkSegs = (id: string): string => `<div id="${id}" class="sos-oc-led-strip">${Array.from({ length: 12 }, () => '<span class="sos-oc-led-seg"></span>').join('')}</div>`;

        panel.innerHTML = `
          <div class="sos-oc-stage">
            <div id="sos-oc-caption" class="sos-oc-caption">Garantie erloschen — Funkchip wird übertaktet …</div>

            <div class="sos-oc-board">
              <!-- Links: Aufgeräumtes PCB + 20 Metall-Pins + Lichtbögen + VEIN-RF Chip -->
              <div id="sos-oc-chip-wrap" class="sos-oc-chip-wrap overdrive">
                <svg class="sos-oc-pcb-svg" viewBox="0 0 142 142" fill="none" aria-hidden="true">
                  <g stroke="#1D5C4F" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.65">
                    <path d="M44 26 L44 10 L18 10"/><path d="M71 26 L71 6"/><path d="M98 26 L98 10 L124 10"/>
                    <path d="M44 116 L44 132 L18 132"/><path d="M71 116 L71 136"/><path d="M98 116 L98 132 L124 132"/>
                    <path d="M26 44 L10 44 L10 22"/><path d="M26 71 L6 71"/><path d="M26 98 L10 98 L10 120"/>
                    <path d="M116 44 L132 44 L132 22"/><path d="M116 71 L136 71"/><path d="M116 98 L132 98 L132 120"/>
                  </g>
                  <g fill="#0A1412" stroke="#D4AF37" stroke-width="1.1" opacity="0.85">
                    <circle cx="18" cy="10" r="2"/><circle cx="124" cy="10" r="2"/>
                    <circle cx="18" cy="132" r="2"/><circle cx="124" cy="132" r="2"/>
                  </g>
                </svg>

                <svg class="sos-oc-pins-svg" viewBox="0 0 112 112" fill="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="pinMetalV" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stop-color="#475569"/><stop offset="45%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#64748B"/>
                    </linearGradient>
                    <linearGradient id="pinMetalH" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stop-color="#475569"/><stop offset="45%" stop-color="#F8FAFC"/><stop offset="100%" stop-color="#64748B"/>
                    </linearGradient>
                  </defs>
                  <g fill="url(#pinMetalV)">
                    <rect x="27" y="4" width="3.6" height="14" rx="0.8"/><rect x="40" y="4" width="3.6" height="14" rx="0.8"/><rect x="54.2" y="4" width="3.6" height="14" rx="0.8"/><rect x="68.4" y="4" width="3.6" height="14" rx="0.8"/><rect x="81.4" y="4" width="3.6" height="14" rx="0.8"/>
                    <rect x="27" y="94" width="3.6" height="14" rx="0.8"/><rect x="40" y="94" width="3.6" height="14" rx="0.8"/><rect x="54.2" y="94" width="3.6" height="14" rx="0.8"/><rect x="68.4" y="94" width="3.6" height="14" rx="0.8"/><rect x="81.4" y="94" width="3.6" height="14" rx="0.8"/>
                  </g>
                  <g fill="url(#pinMetalH)">
                    <rect x="4" y="27" width="14" height="3.6" rx="0.8"/><rect x="4" y="40" width="14" height="3.6" rx="0.8"/><rect x="4" y="54.2" width="14" height="3.6" rx="0.8"/><rect x="4" y="68.4" width="14" height="3.6" rx="0.8"/><rect x="4" y="81.4" width="14" height="3.6" rx="0.8"/>
                    <rect x="94" y="27" width="14" height="3.6" rx="0.8"/><rect x="94" y="40" width="14" height="3.6" rx="0.8"/><rect x="94" y="54.2" width="14" height="3.6" rx="0.8"/><rect x="94" y="68.4" width="14" height="3.6" rx="0.8"/><rect x="94" y="81.4" width="14" height="3.6" rx="0.8"/>
                  </g>
                  <path class="sos-oc-arc a1" d="M29 10 L34 6 L36 12 L41 8" stroke-width="1.4" stroke-linecap="round"/>
                  <path class="sos-oc-arc a2" d="M100 42 L105 47 L99 51 L104 56" stroke-width="1.4" stroke-linecap="round"/>
                  <path class="sos-oc-arc a3" d="M10 69 L6 74 L12 77 L8 83" stroke-width="1.4" stroke-linecap="round"/>
                </svg>

                <div class="sos-oc-chip">
                  <span class="sos-oc-pin1" aria-hidden="true"></span>
                  <div id="sos-oc-pct" class="sos-oc-chip-core">100%</div>
                  <div class="sos-oc-chip-sub">VEIN-RF</div>
                </div>
              </div>

              <!-- Rechts: Klare, ruhige LED-Instrumente -->
              <div class="sos-oc-instruments" style="padding: 12px 12px; gap: 12px;">
                <div class="sos-oc-gauge-row">
                  <div class="sos-oc-gauge-head">
                    <span>SENDELEISTUNG</span>
                    <strong id="sos-oc-pwr">100 %</strong>
                  </div>
                  ${mkSegs('sos-oc-led-pwr')}
                </div>

                <div class="sos-oc-gauge-row">
                  <div class="sos-oc-gauge-head">
                    <span>TEMPERATUR</span>
                    <strong id="sos-oc-temp">38 °C</strong>
                  </div>
                  ${mkSegs('sos-oc-led-temp')}
                </div>
              </div>
            </div>
          </div>
        `;

        const captionEl = panel.querySelector<HTMLElement>('#sos-oc-caption');
        const chipWrap = panel.querySelector<HTMLElement>('#sos-oc-chip-wrap');
        const pctEl = panel.querySelector<HTMLElement>('#sos-oc-pct');
        const pwrEl = panel.querySelector<HTMLElement>('#sos-oc-pwr');
        const tempEl = panel.querySelector<HTMLElement>('#sos-oc-temp');
        const pwrSegs = Array.from(panel.querySelectorAll<HTMLElement>('#sos-oc-led-pwr .sos-oc-led-seg'));
        const tempSegs = Array.from(panel.querySelectorAll<HTMLElement>('#sos-oc-led-temp .sos-oc-led-seg'));

        let phase = 'overdrive';

        const setCaption = (text: string, color: string): void => {
          if (!captionEl) return;
          captionEl.classList.add('fade-swap');
          const tSwap = setTimeout(() => {
            if (!captionEl) return;
            captionEl.textContent = text;
            captionEl.style.color = color;
            captionEl.classList.remove('fade-swap');
          }, 170);
          this._overclockTimers.push(tSwap);
        };

        const updateLedStrip = (segs: HTMLElement[], litCount: number, mode: string): void => {
          for (let i = 0; i < segs.length; i++) {
            const el = segs[i];
            if (i >= litCount) el.className = 'sos-oc-led-seg';
            else if (mode === 'locked') el.className = 'sos-oc-led-seg on-gold';
            else if (i >= 9) el.className = 'sos-oc-led-seg on-red';
            else if (i >= 6) el.className = 'sos-oc-led-seg on-amber';
            else el.className = 'sos-oc-led-seg on-cyan';
          }
        };

        const steps = [
          { at: 2400, text: 'Cockpit-Kaffeemaschine & Radio abgeschaltet für Maximalstrom …', color: '#FBBF24' },
          { at: 5000, text: 'Antenne glüht — Notsignal brennt durch massives Gestein!', color: '#FF4D6D', hot: true },
          { at: 7500, text: 'Verbindung steht — Grubenwehr alarmiert!', color: '#FBBF24', locked: true }
        ];

        steps.forEach(step => {
          const tid = setTimeout(() => {
            setCaption(step.text, step.color);
            if (step.hot && chipWrap) {
              phase = 'hot';
              chipWrap.classList.remove('overdrive');
              chipWrap.classList.add('hot');
            }
            if (step.locked && chipWrap) {
              phase = 'locked';
              soundFx.stopOverclockCharge?.();
              chipWrap.classList.remove('hot', 'overdrive');
              chipWrap.classList.add('locked');
              updateLedStrip(pwrSegs, 12, 'locked');
              updateLedStrip(tempSegs, 12, 'locked');
              soundFx.playUpgrade?.();
            }
          }, step.at);
          this._overclockTimers.push(tid);
        });

        const rampStart = performance.now();
        const rampDuration = 7350;
        let lastPwrLit = -1;
        let lastTempLit = -1;
        const tick = (now: number): void => {
          const t = Math.min(1, (now - rampStart) / rampDuration);
          const eased = 1 - Math.pow(1 - t, 2.2);
          const pct = Math.round(100 + eased * 380);
          const temp = Math.round(38 + eased * 176);

          if (pctEl) pctEl.textContent = `${pct}%`;
          if (pwrEl) pwrEl.textContent = `${pct} %`;
          if (tempEl) {
            tempEl.textContent = `${temp} °C`;
            tempEl.style.color = temp > 150 ? '#FF4D6D' : (temp > 95 ? '#FBBF24' : '#67E8F9');
          }

          const pwrLit = Math.max(2, Math.min(12, Math.round(2 + eased * 10)));
          const tempLit = Math.max(1, Math.min(12, Math.round(1 + eased * 11)));
          if (phase !== 'locked') {
            if (pwrLit !== lastPwrLit) { lastPwrLit = pwrLit; updateLedStrip(pwrSegs, pwrLit, phase); }
            if (tempLit !== lastTempLit) { lastTempLit = tempLit; updateLedStrip(tempSegs, tempLit, phase); }
          }

          if (t < 1 && phase !== 'locked') {
            this._overclockRaf = requestAnimationFrame(tick);
          } else {
            this._overclockRaf = null;
          }
        };
        this._overclockRaf = requestAnimationFrame(tick);

        const doneTid = setTimeout(() => {
          this._clearOverclockSequence();
          this.scene?.hud?.showToast?.('Funkchip auf 480 % übertaktet – Notsignal hat die Oberfläche erreicht!', 'warning');
          this.close();
          this.scene?.rescueModal?.open?.();
        }, 9100);
        this._overclockTimers.push(doneTid);
      };
    }

    // Drohnen-Überwachung Remote-Buttons
    const bs = this.baseSystem || this.scene?.baseSystem;
    const dronePb = bs?.getDroneHangarBuilding ? bs.getDroneHangarBuilding() : null;
    if (dronePb) {
      const curTier = Math.max(1, Math.min(3, dronePb.tier || 1));
      const selIdx = Math.max(0, Math.min(curTier - 1, bs.selectedDroneConfigIdx ?? 0));
      bodyEl.querySelectorAll<HTMLButtonElement>('.btn-tab-select-drone').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.getAttribute('data-drone-idx'));
          if (Number.isInteger(idx) && idx >= 0 && idx < curTier) {
            bs.selectedDroneConfigIdx = idx;
            soundFx.playClick();
            this.render();
          }
        };
      });
      bodyEl.querySelectorAll<HTMLButtonElement>('.btn-tab-drone-target').forEach(btn => {
        btn.onclick = () => {
          bs.setDroneAllOres?.(dronePb, selIdx);
          soundFx.playClick();
          this.render();
        };
      });
      bodyEl.querySelectorAll<HTMLButtonElement>('.btn-tab-drone-ore-toggle').forEach(btn => {
        btn.onclick = () => {
          const oreKey = btn.getAttribute('data-ore');
          if (oreKey && bs.toggleDroneOre?.(dronePb, oreKey, selIdx)) {
            soundFx.playClick();
            this.render();
          }
        };
      });
      bodyEl.querySelectorAll<HTMLButtonElement>('.btn-tab-drone-transfer').forEach(btn => {
        btn.onclick = () => {
          bs.setDroneAutoTransfer?.(dronePb, btn.getAttribute('data-mode') === 'depot', selIdx);
          soundFx.playClick();
          this.render();
        };
      });
      bodyEl.querySelectorAll<HTMLButtonElement>('.btn-tab-drone-coal').forEach(btn => {
        btn.onclick = () => {
          bs.setDroneCoalTarget?.(dronePb, btn.getAttribute('data-target') === 'factory' ? 'factory' : 'depot', selIdx);
          soundFx.playClick();
          this.render();
        };
      });
    }
  }
}
