import { icon, refreshIcons } from './IconHelper.js';
import { soundFx } from '../core/SoundEffects.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { GEOLOGICAL_LAYERS, MARS_GEOLOGICAL_LAYERS } from './MinerBookModal.js';
import { escapeHtml, toSafeInt, toSafeNumber } from '../utils/escape.js';

export interface RescueGeologicalLayer {
  name: string;
  minDepth: number;
  [key: string]: any;
}

export function calculateUninsuredRescueFee(_cash: number, depth: number, isMars = false): number {
  const safeDepth = toSafeInt(depth, 0, 0, Number.MAX_SAFE_INTEGER);
  return isMars ? Math.max(15000, safeDepth * 150) : Math.max(250, safeDepth * 30);
}

export function calculateInsuranceDeductible(ins: any): number {
  if (!ins) return 0;
  if (typeof ins.deductible === 'number' && Number.isFinite(ins.deductible) && ins.deductible >= 0) {
    return Math.round(ins.deductible);
  }
  const price = toSafeNumber(ins.price, 750, 0, 1e9);
  return Math.max(150, Math.round(price * 0.2));
}

export class EmergencyRescueModal {
  scene: any;
  player: any;
  isOpen: boolean;
  modalEl: HTMLElement | null = null;

  constructor(scene: any, player: any) {
    this.scene = scene;
    this.player = player;
    this.isOpen = false;
    this.createDom();
  }

  createDom(): void {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('emergency-rescue-modal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'emergency-rescue-modal';
      el.className = 'emergency-rescue-backdrop';
      el.style.cssText = `
        display: none;
        position: fixed;
        inset: 0;
        z-index: 12000;
        background: rgba(4, 7, 15, 0.85);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        align-items: center;
        justify-content: center;
        padding: 12px;
        box-sizing: border-box;
      `;
      document.body.appendChild(el);
    }
    this.modalEl = el;
  }

  getCurrentLayer(depthMeters: number): RescueGeologicalLayer {
    const isMars = (this.player.scene?.currentPlanet === 'mars' || this.scene?.currentPlanet === 'mars');
    const layers = (isMars ? MARS_GEOLOGICAL_LAYERS : GEOLOGICAL_LAYERS) as RescueGeologicalLayer[];
    let matched = layers[0];
    for (const layer of layers) {
      if (depthMeters >= layer.minDepth) {
        matched = layer;
      }
    }
    return matched;
  }

  checkInsuranceValid(depthMeters: number): boolean {
    if (!this.player.activeInsurance) return false;
    const currentPlanet = this.player.scene?.currentPlanet || this.scene?.currentPlanet || 'earth';
    const insurancePlanet = this.player.activeInsurance.planet || 'earth';
    if (insurancePlanet !== currentPlanet) return false;
    return depthMeters <= (this.player.activeInsurance.maxDepth || 50);
  }

  open(): void {
    if (this.isOpen && this.modalEl && this.modalEl.style.display === 'flex') return;
    this.isOpen = true;
    document.body.classList.add('modal-open');
    if (this.modalEl) {
      this.modalEl.style.display = 'flex';
    }
    this.render();
  }

  close(): void {
    this.isOpen = false;
    if (this.modalEl) {
      this.modalEl.style.display = 'none';
    }
    document.body.classList.remove('modal-open');
  }

  render(): void {
    if (!this.modalEl) return;
    const p = this.player;
    const currentY = p.sprite ? p.sprite.y : (p.gy * 32 + 16);
    const isAtSurface = p.gy < 0 || currentY <= -8;
    const depth = isAtSurface ? 0 : toSafeInt(p.depthMeters || p.gy, 0, 0, Number.MAX_SAFE_INTEGER);
    const layer = this.getCurrentLayer(depth);
    const isMarsRescue = (this.player.scene?.currentPlanet || this.scene?.currentPlanet) === 'mars';
    const isFirstRescue = !p.firstRescueUsed;
    const hasValidInsurance = this.checkInsuranceValid(depth) || isAtSurface;
    const canUseCanister = (p.gadgets?.fuel_canister || 0) > 0;
    const rescueName = isMarsRescue ? 'ARES-Bergungsroboter' : 'Grubenwehr';
    const rescueGenitive = isMarsRescue ? 'des ARES-Bergungsroboters' : 'der Grubenwehr';
    const vehicleName = escapeHtml(p.getVehicleName ? p.getVehicleName() : (p.customization?.callsign || 'VEIN-01'));
    const titleText = escapeHtml((Number(p.fuel) <= 0.05) ? 'Treibstoff leer' : `${rescueName}-Rettung`);
    const locText = escapeHtml(isAtSurface ? (isMarsRescue ? 'Ares-Oberfläche (Exo-Hangar)' : 'Erdoberfläche (Basis-Gelände)') : `${depth} m Tiefe (${layer.name})`);

    // ── FALL 1: ERSTE RETTUNG KOSTENLOS ──────────────────────────────────────
    if (isFirstRescue) {
      this.modalEl.innerHTML = `
        <div class="emergency-rescue-window" style="
          background: #1A1D21;
          border: 1px solid rgba(239, 68, 68, 0.35);
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.7);
          border-radius: 14px;
          max-width: 560px;
          width: 94%;
          padding: 14px 18px;
          box-sizing: border-box;
          color: #f8fafc;
          text-align: left;
        ">
          <!-- Kompakter Querformat-Header -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.25); color: #f87171; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;">
                ${icon('fuel', '', 19)}
              </div>
              <div style="min-width: 0;">
                <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #ffffff; line-height: 1.15;">
                  ${titleText}
                </h2>
                <div style="font-size: 11.5px; color: #94a3b8; margin-top: 2px;">
                  ${locText}
                </div>
              </div>
            </div>
            <div style="
              background: rgba(250, 149, 73, 0.1);
              border: 1px solid rgba(250, 149, 73, 0.28);
              color: #FA9549;
              font-size: 11px;
              font-weight: 700;
              padding: 4px 9px;
              border-radius: 6px;
              white-space: nowrap;
            ">
              Kostenlose Erstbergung
            </div>
          </div>

          <!-- Einsatzbefehl & Versicherungshinweis -->
          <div style="
            background: rgba(18, 20, 23, 0.75);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            padding: 9px 12px;
            margin-bottom: 12px;
            text-align: left;
            font-size: 11px;
            line-height: 1.4;
            color: #cbd5e1;
            display: flex;
            flex-direction: column;
            gap: 7px;
          ">
            <div style="display: flex; gap: 8px; align-items: flex-start;">
              <div style="color: #FA9549; flex-shrink: 0; margin-top: 1px;">
                ${icon('radio', '', 14)}
              </div>
              <div>
                <strong style="color: #f8fafc;">Einsatzbefehl ${rescueGenitive}:</strong>
                Bergungsfahrzeug rückt aus und schleppt <strong style="color: #f8fafc;">${vehicleName}</strong> direkt zum Hangar an die Oberfläche.
              </div>
            </div>

            <div style="
              background: rgba(245, 158, 11, 0.1);
              border: 1px solid rgba(245, 158, 11, 0.25);
              border-radius: 6px;
              padding: 6px 8px;
              font-size: 10.5px;
              color: #fde68a;
              display: flex;
              gap: 6px;
              align-items: flex-start;
            ">
              <span style="color: #fbbf24; flex-shrink: 0; margin-top: 1px;">${icon('shield-alert', '', 13)}</span>
              <span>
                <strong>Versicherung:</strong> Einmalige kostenlose Erstbergung. Für künftige Fahrten kannst du im Hangar eine Dauerpolice mit kleiner Selbstbeteiligung abschließen – ohne Police fallen im Notfall hohe Gebühren und Frachtverlust an.
              </span>
            </div>
          </div>

          <div style="display: flex; flex-wrap: nowrap; gap: 8px; align-items: stretch;">
            <button id="btn-rescue-free" class="btn-3d-danger" style="
              height: 38px;
              flex: 2 1 160px;
              font-size: 12.5px;
              font-weight: 800;
              justify-content: center;
              gap: 7px;
              border-radius: 9px;
              border: none;
              background: #EF4444;
              box-shadow: 0 4px 14px rgba(239, 68, 68, 0.35);
              cursor: pointer;
              white-space: nowrap;
            ">
              ${icon('truck', '', 15)}
              <span>Fahrzeug bergen</span>
            </button>

            ${canUseCanister ? `
              <button id="btn-rescue-use-fuel" class="btn-action" style="
                height: 38px;
                flex: 1.2 1 110px;
                font-size: 11.5px;
                font-weight: 700;
                justify-content: center;
                gap: 5px;
                border-radius: 9px;
                background: rgba(26, 29, 33, 0.7);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #FA9549;
                cursor: pointer;
                white-space: nowrap;
              ">
                ${icon('fuel', '', 14)}
                <span>Kanister (${p.gadgets.fuel_canister}x)</span>
              </button>
            ` : ''}

            ${p.fuel > 0.05 ? `
              <button id="btn-rescue-cancel" class="btn-action" style="
                height: 38px;
                flex: 0.9 1 84px;
                font-size: 11.5px;
                font-weight: 700;
                justify-content: center;
                border-radius: 9px;
                background: rgba(26, 29, 33, 0.55);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #94a3b8;
                cursor: pointer;
                white-space: nowrap;
              ">
                Abbrechen
              </button>
            ` : ''}
          </div>
        </div>
      `;

      refreshIcons(this.modalEl);

      const btnFree = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-free');
      if (btnFree) {
        btnFree.onclick = () => {
          soundFx.playPurchase();
          p.firstRescueUsed = true;
          p.freeRescues = 0;
          SaveSystem.save(this.scene);
          this.close();
          if (this.scene && this.scene.playRescueCutscene) {
            this.scene.playRescueCutscene('Bergung erfolgreich');
          } else {
            p.teleportToSurface('Bergung erfolgreich');
          }
        };
      }

      const btnCanister = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-use-fuel');
      if (btnCanister) {
        btnCanister.onclick = () => {
          if (p.useFuelCanister && p.useFuelCanister()) {
            this.close();
          }
        };
      }

      const btnCancel = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-cancel');
      if (btnCancel) {
        btnCancel.onclick = () => this.close();
      }
      return;
    }

    // ── FALL 2: VERSICHERUNG AKTIV ODER AN DER ERDOBERFLÄCHE ──────────────────
    if (hasValidInsurance) {
      const ins = p.activeInsurance;
      const isSurfaceOnly = isAtSurface && !ins;
      const deductible = isSurfaceOnly ? 0 : calculateInsuranceDeductible(ins);
      const badgeText = isSurfaceOnly ? 'Oberflächen-Bergung' : `Dauerpolice (${escapeHtml(ins ? ins.layerName : 'Basis')})`;
      const willGoNegative = deductible > 0 && ((p.cash || 0) - deductible) < 0;

      this.modalEl.innerHTML = `
        <div class="emergency-rescue-window" style="
          background: #1A1D21;
          border: 1px solid rgba(16, 185, 129, 0.35);
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.7);
          border-radius: 14px;
          max-width: 560px;
          width: 94%;
          padding: 14px 18px;
          box-sizing: border-box;
          color: #f8fafc;
          text-align: left;
        ">
          <!-- Kompakter Querformat-Header -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.25); color: #34d399; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;">
                ${icon('shield-check', '', 19)}
              </div>
              <div style="min-width: 0;">
                <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #ffffff; line-height: 1.15;">
                  ${titleText}
                </h2>
                <div style="font-size: 11.5px; color: #94a3b8; margin-top: 2px;">
                  ${locText}
                </div>
              </div>
            </div>
            <div style="
              background: rgba(16, 185, 129, 0.1);
              border: 1px solid rgba(16, 185, 129, 0.25);
              color: #34d399;
              font-size: 11px;
              font-weight: 700;
              padding: 4px 9px;
              border-radius: 6px;
              white-space: nowrap;
            ">
              ${badgeText}
            </div>
          </div>

          <!-- Einsatzbefehl -->
          <div style="
            background: rgba(18, 20, 23, 0.75);
            border: 1px solid rgba(255, 255, 255, 0.08);
            border-radius: 10px;
            padding: 9px 12px;
            margin-bottom: 12px;
            text-align: left;
            font-size: 11px;
            line-height: 1.4;
            color: #cbd5e1;
          ">
            <div style="display: flex; gap: 8px; align-items: flex-start;">
              <div style="color: #34d399; flex-shrink: 0; margin-top: 1px;">
                ${icon('radio', '', 14)}
              </div>
              <div>
                <strong style="color: #f8fafc;">Einsatzbefehl ${rescueGenitive}:</strong>
                Bergungsfahrzeug rückt aus und schleppt <strong style="color: #f8fafc;">${vehicleName}</strong> inkl. <strong style="color: #34d399;">100 % Fracht</strong> zum Hangar.
                ${deductible > 0 ? `<div style="margin-top: 4px; color: #cbd5e1;">• Selbstbeteiligung: <strong style="color: #fbbf24;">-€${deductible.toLocaleString('de-DE')}</strong>${willGoNegative ? ' <span style="color: #f87171;">(Konto geht ins Minus)</span>' : ''} · Police bleibt dauerhaft aktiv.</div>` : ''}
              </div>
            </div>
          </div>

          <div style="display: flex; flex-wrap: nowrap; gap: 8px; align-items: stretch;">
            <button id="btn-rescue-insured" class="btn-3d-success" style="
              height: 38px;
              flex: 2 1 160px;
              font-size: 12.5px;
              font-weight: 800;
              justify-content: center;
              gap: 7px;
              border-radius: 9px;
              border: none;
              background: #10B981;
              box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
              cursor: pointer;
              white-space: nowrap;
            ">
              ${icon('truck', '', 15)}
              <span>${deductible > 0 ? `Bergen (-€${deductible.toLocaleString('de-DE')} SB)` : 'Fahrzeug bergen'}</span>
            </button>

            ${canUseCanister ? `
              <button id="btn-rescue-use-fuel" class="btn-action" style="
                height: 38px;
                flex: 1.2 1 110px;
                font-size: 11.5px;
                font-weight: 700;
                justify-content: center;
                gap: 5px;
                border-radius: 9px;
                background: rgba(26, 29, 33, 0.7);
                border: 1px solid rgba(255, 255, 255, 0.12);
                color: #FA9549;
                cursor: pointer;
                white-space: nowrap;
              ">
                ${icon('fuel', '', 14)}
                <span>Kanister (${p.gadgets.fuel_canister}x)</span>
              </button>
            ` : ''}

            ${p.fuel > 0.05 ? `
              <button id="btn-rescue-cancel" class="btn-action" style="
                height: 38px;
                flex: 0.9 1 84px;
                font-size: 11.5px;
                font-weight: 700;
                justify-content: center;
                border-radius: 9px;
                background: rgba(26, 29, 33, 0.55);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #94a3b8;
                cursor: pointer;
                white-space: nowrap;
              ">
                Abbrechen
              </button>
            ` : ''}
          </div>
        </div>
      `;

      refreshIcons(this.modalEl);

      const btnInsured = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-insured');
      if (btnInsured) {
        btnInsured.onclick = () => {
          btnInsured.disabled = true;
          soundFx.playPurchase();
          // Dauerpolice bleibt aktiv – es wird nur die Selbstbeteiligung berechnet (darf ins Minus gehen)
          if (deductible > 0) {
            p.cash = (p.cash || 0) - deductible;
          }
          SaveSystem.save(this.scene);
          if (this.scene?.hud) this.scene.hud.update();
          this.close();
          const msg = deductible > 0
            ? `Versicherte Bergung (-€${deductible.toLocaleString('de-DE')} SB)`
            : 'Bergung erfolgreich';
          if (this.scene && this.scene.playRescueCutscene) {
            this.scene.playRescueCutscene(msg);
          } else {
            p.teleportToSurface(msg);
          }
        };
      }

      const btnCanister = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-use-fuel');
      if (btnCanister) {
        btnCanister.onclick = () => {
          if (p.useFuelCanister && p.useFuelCanister()) {
            this.close();
          }
        };
      }

      const btnCancel = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-cancel');
      if (btnCancel) {
        btnCancel.onclick = () => this.close();
      }
      return;
    }

    // ── FALL 3: KEINE VERSICHERUNG -> KOSTENPFLICHTIGE NOTBERGUNG ──────────────
    const rescueFee = calculateUninsuredRescueFee(p.cash || 0, depth, isMarsRescue);
    const lostCargoCount = Array.isArray(p.cargo) ? p.cargo.length : 0;
    soundFx.playError?.();

    this.modalEl.innerHTML = `
      <div class="emergency-rescue-window" style="
        background: #1A1D21;
        border: 1px solid rgba(239, 68, 68, 0.4);
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.7);
        border-radius: 14px;
        max-width: 560px;
        width: 94%;
        padding: 14px 18px;
        box-sizing: border-box;
        color: #f8fafc;
        text-align: left;
      ">
        <!-- Kompakter Querformat-Header -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
            <div style="width: 38px; height: 38px; border-radius: 10px; background: rgba(239, 68, 68, 0.12); border: 1px solid rgba(239, 68, 68, 0.25); color: #f87171; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;">
              ${icon('shield-alert', '', 19)}
            </div>
            <div style="min-width: 0;">
              <h2 style="margin: 0; font-size: 16px; font-weight: 800; color: #ef4444; line-height: 1.15;">
                Unversicherte Notbergung
              </h2>
              <div style="font-size: 11.5px; color: #94a3b8; margin-top: 2px;">
                ${depth} m Tiefe (${escapeHtml(layer.name)})
              </div>
            </div>
          </div>
          <div style="
            background: rgba(239, 68, 68, 0.12);
            border: 1px solid rgba(239, 68, 68, 0.3);
            color: #fca5a5;
            font-size: 11px;
            font-weight: 700;
            padding: 4px 9px;
            border-radius: 6px;
            white-space: nowrap;
          ">
            Kein Versicherungsschutz
          </div>
        </div>

        <div style="
          background: rgba(239, 68, 68, 0.08);
          border: 1px solid rgba(239, 68, 68, 0.25);
          border-radius: 10px;
          padding: 9px 12px;
          margin-bottom: 12px;
          text-align: left;
          font-size: 11.5px;
          line-height: 1.45;
          color: #cbd5e1;
          display: flex;
          flex-wrap: wrap;
          gap: 6px 18px;
        ">
          <div>• Bergungskosten: <strong style="color: #fbbf24;">-€${rescueFee.toLocaleString('de-DE')}</strong></div>
          <div>• Laderaum-Verlust: <strong style="color: #f87171;">${lostCargoCount} Erze</strong> beim Abschleppen</div>
        </div>

        <div style="display: flex; flex-wrap: nowrap; gap: 8px; align-items: stretch;">
          <button id="btn-check-db-rescue" class="btn-action" style="
            height: 38px;
            flex: 2 1 170px;
            font-size: 12px;
            font-weight: 800;
            justify-content: center;
            gap: 6px;
            border-radius: 9px;
            background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
            border: 1px solid rgba(248, 113, 113, 0.45);
            color: #ffffff;
            cursor: pointer;
            box-shadow: 0 4px 12px rgba(220, 38, 38, 0.35);
            white-space: nowrap;
          ">
            ${icon('truck', '', 15)}
            <span>Notbergung (-€${rescueFee.toLocaleString('de-DE')})</span>
          </button>

          ${canUseCanister ? `
            <button id="btn-rescue-use-fuel" class="btn-action" style="
              height: 38px;
              flex: 1.2 1 110px;
              font-size: 11.5px;
              font-weight: 700;
              justify-content: center;
              gap: 5px;
              border-radius: 9px;
              background: rgba(26, 29, 33, 0.7);
              border: 1px solid rgba(255, 255, 255, 0.12);
              color: #FA9549;
              cursor: pointer;
              white-space: nowrap;
            ">
              ${icon('fuel', '', 14)}
              <span>Kanister (${p.gadgets.fuel_canister}x)</span>
            </button>
          ` : ''}

          ${p.fuel > 0.05 ? `
            <button id="btn-rescue-cancel" class="btn-action" style="
              height: 38px;
              flex: 0.9 1 84px;
              font-size: 11.5px;
              font-weight: 700;
              justify-content: center;
              border-radius: 9px;
              background: rgba(26, 29, 33, 0.55);
              border: 1px solid rgba(255, 255, 255, 0.1);
              color: #94a3b8;
              cursor: pointer;
              white-space: nowrap;
            ">
              Abbrechen
            </button>
          ` : ''}
        </div>
      </div>
    `;

    refreshIcons(this.modalEl);

    const btnCheck = this.modalEl.querySelector<HTMLButtonElement>('#btn-check-db-rescue');
    if (btnCheck) {
      btnCheck.onclick = () => {
        btnCheck.disabled = true;
        p.cash = (p.cash || 0) - rescueFee;
        p.cargo = [];
        p.isGameOver = false;
        soundFx.playPurchase();
        SaveSystem.save(this.scene);
        if (this.scene?.hud) this.scene.hud.update();
        this.close();
        if (this.scene && this.scene.playRescueCutscene) {
          this.scene.playRescueCutscene(`Notbergung (-€${rescueFee.toLocaleString('de-DE')})`);
        } else {
          p.teleportToSurface(`Notbergung (-€${rescueFee.toLocaleString('de-DE')})`);
        }
      };
    }

    const btnCanister = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-use-fuel');
    if (btnCanister) {
      btnCanister.onclick = () => {
        if (p.useFuelCanister && p.useFuelCanister()) {
          this.close();
        }
      };
    }

    const btnCancel = this.modalEl.querySelector<HTMLButtonElement>('#btn-rescue-cancel');
    if (btnCancel) {
      btnCancel.onclick = () => this.close();
    }
  }
}
