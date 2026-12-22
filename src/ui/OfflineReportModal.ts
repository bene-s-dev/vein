import { soundFx } from '../core/SoundEffects.js';
import { ORE_DATA } from '../core/GridSystem.js';
import { notifyModalClosed } from '../core/BaseSystem.js';
import { icon, refreshIcons, oreIcon } from './IconHelper.js';
import { toastManager } from './ToastManager.js';
import { escapeHtml, toSafeNumber } from '../utils/escape.js';

type ConfettiCanvas = HTMLCanvasElement & { _animId?: number | null };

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

export interface OfflineShiftReport {
  offlineSec?: number;
  earthFinished?: number;
  marsFinished?: number;
  ppCash?: number;
  droneOresAdded?: number;
}

export interface OfflineReportItem {
  id: 'ppCash' | 'earthFinished' | 'marsFinished' | 'droneOresAdded';
  iconName: string;
  label: string;
  valueText: string;
  valueColor: string;
}

export interface OfflineReportSummary {
  durationLabel: string;
  items: OfflineReportItem[];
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

/**
 * Formatiert eine Offline-Abwesenheitsdauer in Sekunden in eine kompakte deutsche Anzeige.
 */
export function formatOfflineDuration(offlineSec: number): string {
  const safeSec = Number.isFinite(offlineSec) && offlineSec > 0 ? offlineSec : 0;
  const minsTotal = Math.floor(safeSec / 60);
  const hours = Math.floor(minsTotal / 60);
  const mins = minsTotal % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours} Std. ${mins} Min.` : `${hours} Std.`;
  }
  return `${Math.max(1, minsTotal)} Min.`;
}

/**
 * Erstellt die strukturierten Ergebniszeilen für den Offline-Schichtbericht.
 */
export function buildOfflineReportItems(report: OfflineShiftReport | null): OfflineReportItem[] {
  if (!report) return [];
  const maxCount = Number.MAX_SAFE_INTEGER;
  const earthFinished = toSafeNumber(report.earthFinished, 0, 0, maxCount);
  const marsFinished = toSafeNumber(report.marsFinished, 0, 0, maxCount);
  const ppCash = toSafeNumber(report.ppCash, 0, 0, maxCount);
  const droneOresAdded = toSafeNumber(report.droneOresAdded, 0, 0, maxCount);
  const items: OfflineReportItem[] = [];

  if (ppCash > 0) {
    items.push({
      id: 'ppCash',
      iconName: 'zap',
      label: 'Kraftwerk-Einnahmen',
      valueText: `+€${ppCash.toLocaleString('de-DE')}`,
      valueColor: '#4ADE80'
    });
  }
  if (earthFinished > 0) {
    items.push({
      id: 'earthFinished',
      iconName: 'factory',
      label: 'Fabrik-Aufträge fertig',
      valueText: `${earthFinished}× abholbereit`,
      valueColor: '#FA9549'
    });
  }
  if (marsFinished > 0) {
    items.push({
      id: 'marsFinished',
      iconName: 'orbit',
      label: 'Mars-Industrie fertig',
      valueText: `${marsFinished}× abholbereit`,
      valueColor: '#F87171'
    });
  }
  if (droneOresAdded > 0) {
    items.push({
      id: 'droneOresAdded',
      iconName: 'bot',
      label: 'Drohnen-Erzlieferung',
      valueText: `+${droneOresAdded} Erze im Depot`,
      valueColor: '#38BDF8'
    });
  }

  return items;
}

/**
 * Erstellt die komplette Zusammenfassung eines Offline-Schichtberichts oder `null`, falls es nichts zu berichten gibt.
 */
export function buildOfflineReportSummary(report: OfflineShiftReport | null): OfflineReportSummary | null {
  if (!report) return null;
  const items = buildOfflineReportItems(report);
  if (items.length === 0) return null;
  return {
    durationLabel: formatOfflineDuration(toSafeNumber(report.offlineSec, 0, 0, Number.MAX_SAFE_INTEGER)),
    items
  };
}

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
    '#f97316', '#fb923c', '#ea580c',
    '#FA9549', '#0ea5e9', '#60a5fa',
    '#92400e', '#b45309', '#78350f', '#854d0e'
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

export class OfflineReportModal {
  scene: any;
  _layerBannerTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(scene: any) {
    this.scene = scene;
  }

  /**
   * Kompaktes „Willkommen zurück“-Schichtbericht-Banner nach >= 60s Abwesenheit.
   */
  showOfflineShiftReport(report: OfflineShiftReport | null): void {
    const summary = buildOfflineReportSummary(report);
    if (!summary || typeof document === 'undefined') return;

    const existing = document.getElementById('vein-offline-shift-report');
    if (existing) existing.remove();

    const rowsHtml = summary.items.map(item => `
      <div class="vein-stat-row">
        <span class="vein-stat-label">${icon(item.iconName, '', 13)} ${escapeHtml(item.label)}</span>
        <strong class="vein-stat-value" style="color:${item.valueColor};">${escapeHtml(item.valueText)}</strong>
      </div>
    `).join('');

    const banner = document.createElement('div');
    banner.id = 'vein-offline-shift-report';
    banner.className = 'vein-offline-banner';
    banner.innerHTML = `
      <div class="vein-offline-banner-head">
        <div style="display:flex; align-items:center; gap:7px;">
          <span style="color:#FA9549; display:inline-flex;">${icon('clipboard-check', '', 16)}</span>
          <div>
            <div style="font-size:11px; font-weight:800; letter-spacing:0.8px; color:#FA9549; text-transform:uppercase;">Willkommen zurück</div>
            <div style="font-size:10.5px; color:#94A3B8;">Schichtbericht · Abwesenheit: ${escapeHtml(summary.durationLabel)}</div>
          </div>
        </div>
        <button id="btn-close-offline-report" style="height:26px; padding:0 10px; border-radius:4px; border:1px solid rgba(250,149,73,0.45); background:rgba(250,149,73,0.16); color:#FDE68A; font-size:10.5px; font-weight:800; letter-spacing:0.4px; cursor:pointer;">OK</button>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        ${rowsHtml}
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
    el.className = 'vein-layer-banner';
    el.innerHTML = `
      <div style="width: 110px; height: 1px; background: linear-gradient(90deg, transparent, rgba(250, 149, 73, 0.85), transparent);"></div>
      <div style="font-family: var(--font-display); font-size: 16px; font-weight: 700; letter-spacing: 0.24em; padding-left: 0.24em; color: #F8FAFC; text-transform: uppercase; text-shadow: 0 2px 10px rgba(0,0,0,0.95); white-space: nowrap;">${escapeHtml(title)}</div>
      ${subtitle ? `<div style="font-family: var(--font-mono); font-size: 9.5px; font-weight: 600; letter-spacing: 0.16em; color: #FA9549; text-transform: uppercase; white-space: nowrap;">${escapeHtml(subtitle)}</div>` : ''}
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
   * Entdeckungs-Popup bei erstmaligem Fund einer neuen Erzsorte (inkl. Konfetti).
   */
  showDiscoveryModal(oreType: string): void {
    const data = oreDataMap[oreType];
    if (!data) return;

    const modalEl = document.getElementById('building-modal');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!modalEl || !titleEl || !bodyEl) return;

    soundFx.playPurchase();
    soundFx.stopAllLoops?.();
    this.scene?.inputHandler?.resetInputState?.();
    try {
      launchConfetti();
    } catch (_e) {}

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
            <div style="width: 54px; height: 54px; border-radius: 8px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(251, 191, 36, 0.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${oreIcon(oreType, 36)}
            </div>
            <div style="display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <h2 style="margin: 0; font-size: 18px; font-weight: 800; color: #f8fafc; letter-spacing: 0.4px;">
                  ${escapeHtml(data.name).toUpperCase()}
                </h2>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: #fbbf24; background: rgba(251, 191, 36, 0.12); padding: 2px 8px; border-radius: 9999px;">
                  ${icon('sparkles', '', 12)}
                  <span>NEUE ENTDECKUNG</span>
                </span>
              </div>
              <div class="vein-btn-row" style="gap: 6px;">
                <span class="vein-discovery-badge" style="background: rgba(251, 191, 36, 0.12); border-color: rgba(251, 191, 36, 0.25); color: #fbbf24; font-weight: 800;">
                  Wert: €${toSafeNumber(data.value, 0, 0, Number.MAX_SAFE_INTEGER).toLocaleString('de-DE')}
                </span>
                <span class="vein-discovery-badge" style="background: rgba(250, 149, 73, 0.12); border-color: rgba(250, 149, 73, 0.25); color: #FA9549;">
                  ab ${toSafeNumber(data.minDepth, 0, 0, Number.MAX_SAFE_INTEGER)}m
                </span>
                <span class="vein-discovery-badge" style="background: rgba(148, 163, 184, 0.12); border-color: rgba(148, 163, 184, 0.25); color: #cbd5e1;">
                  Härte ${data.hardness}x
                </span>
              </div>
            </div>
          </div>

          <p style="margin: 0; font-size: 12px; line-height: 1.45; color: #cbd5e1;">
            ${escapeHtml(desc)}
          </p>

          <div class="vein-btn-row vein-btn-row--end">
            <button id="btn-discovery-ok" class="btn-buy" style="height: 36px; padding: 0 22px; font-size: 12.5px; font-weight: 800; border-radius: 6px;">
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
        this.scene?.inputHandler?.resetInputState?.();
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

  /**
   * Einmaliger Hinweis-Dialog beim ersten Freischalten des Untertage-Ausrüstungs-Buttons.
   */
  showActionFabIntroPopup({ hasDynamite = false, hasRepeater = false, hasFuelStation = false, hasTubeStation = false } = {}): void {
    if (typeof document === 'undefined') return;
    if (document.getElementById('action-fab-intro-modal')) return;

    soundFx.stopAllLoops?.();
    if (this.scene) this.scene.isPaused = true;
    document.body.classList.add('discovery-modal-open');

    const unlockedList: string[] = [];
    if (hasRepeater) unlockedList.push('VEIN-Link Repeater');
    if (hasDynamite) unlockedList.push('Dynamit');
    if (hasFuelStation) unlockedList.push('Untertage-Tankanlage');
    if (hasTubeStation) unlockedList.push('Erzförderung');
    void unlockedList;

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
}
