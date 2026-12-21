import { soundFx } from '../core/SoundEffects.js';
import { icon, refreshIcons } from './IconHelper.js';

/**
 * VictoryCertificateModal.ts
 * Humorvolle VEIN-Ehrenurkunde vom Konzernvorstand mit handgezeichneten SVG-Unterschriften,
 * verliehen nach vollständigem Ausbau der Mars-Kolonie (Sektor Ares).
 */
export function showMarsVictoryCertificate(scene: any): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('vein-victory-certificate-modal');
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const p = scene?.player;
  const esc = (s: unknown): string => String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const playerName = esc(p?.name || localStorage.getItem('vein_player_name') || 'Schichtleiter');
  const callsign = esc(p?.getVehicleName ? p.getVehicleName() : (p?.customization?.callsign || 'VEIN-01'));
  const maxDepth = Math.max(0, Math.round(p?.highestDepthReached || 0)).toLocaleString('de-DE');
  const dateStr = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

  soundFx.playUpgrade?.();

  const overlay = document.createElement('div');
  overlay.id = 'vein-victory-certificate-modal';
  overlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'background: rgba(6, 8, 12, 0.92)',
    'backdrop-filter: blur(8px)',
    '-webkit-backdrop-filter: blur(8px)',
    'z-index: 26000',
    'display: flex',
    'justify-content: center',
    'align-items: center',
    'padding: 12px',
    'box-sizing: border-box',
    'pointer-events: auto'
  ].join('; ');

  overlay.innerHTML = `
    <div style="
      position: relative;
      width: 100%;
      max-width: 740px;
      max-height: calc(100vh - 20px);
      overflow-y: auto;
      background: radial-gradient(circle at 50% 25%, #FFFBF0 0%, #F7EDD4 62%, #EAD9B2 100%);
      color: #1E1B18;
      border: 4px solid #92400E;
      outline: 2px solid #D97706;
      outline-offset: -10px;
      border-radius: 4px;
      padding: 22px 28px 18px 28px;
      box-sizing: border-box;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.85), inset 0 0 40px rgba(146, 64, 14, 0.16);
      font-family: Georgia, 'Times New Roman', serif;
    ">
      <!-- Schließen-Button oben rechts -->
      <button type="button" id="btn-close-cert-x" style="
        position: absolute; top: 12px; right: 12px;
        width: 28px; height: 28px; border-radius: 4px;
        background: rgba(146, 64, 14, 0.12); border: 1px solid rgba(146, 64, 14, 0.35);
        color: #78350F; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
      ">${icon('x', '', 15)}</button>

      <!-- Konzern-Kopfzeile -->
      <div style="text-align: center; border-bottom: 1.5px solid rgba(146, 64, 14, 0.35); padding-bottom: 10px; margin-bottom: 12px;">
        <div style="font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 800; letter-spacing: 0.24em; color: #92400E; text-transform: uppercase;">
          VEIN DEEP MINING CORP. · HAUPTQUARTIER ERDE (KLIMATISIERT, 22 °C)
        </div>
        <h2 style="margin: 4px 0 2px 0; font-size: 24px; font-weight: 900; letter-spacing: 0.08em; color: #451A03; text-transform: uppercase;">
          EHRENURKUNDE
        </h2>
        <div style="font-size: 12px; font-style: italic; color: #78350F;">
          Verliehen für außerordentliche, nahezu freiwillige Aufopferung bei der vollständigen Erschließung von Sektor Ares (Mars)
        </div>
      </div>

      <!-- Haupttext -->
      <div style="text-align: center; padding: 4px 10px;">
        <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.16em; color: #78350F; font-family: 'JetBrains Mono', monospace;">
          Hiermit wird feierlich bescheinigt, dass
        </div>
        <div style="font-size: 26px; font-weight: 900; color: #1C1917; margin: 6px 0 4px 0; letter-spacing: 0.03em;">
          ${playerName}
        </div>
        <div style="font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #92400E; font-weight: 700; margin-bottom: 10px;">
          PILOT VON „${callsign}“ · TIEFENREKORD: ${maxDepth} m · STATUS: VOLLAUSBAU MARS
        </div>
        <p style="margin: 0 auto; max-width: 580px; font-size: 13px; line-height: 1.55; color: #292524;">
          sämtliche Anlagen der Mars-Kolonie (<strong>Exo-Hangar</strong>, <strong>Mars-Depot</strong> &amp; <strong>Mars-Fabrik</strong>)
          auf die höchste technische Ausbaustufe gebracht und den Konzern-Aktienkurs dadurch um beeindruckende
          <strong>+14,8 %</strong> gesteigert hat. Der Vorstand hat heute Abend in Ihrem Namen mit gekühltem Mineralwasser angestoßen.
        </p>

        <div style="
          margin: 12px auto 0 auto;
          max-width: 560px;
          background: rgba(146, 64, 14, 0.07);
          border: 1px dashed rgba(146, 64, 14, 0.35);
          border-radius: 3px;
          padding: 6px 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 9.5px;
          line-height: 1.4;
          color: #78350F;
        ">
          <strong>Kleingedrucktes (§ 42 Abs. 7):</strong> Diese Urkunde ersetzt ausdrücklich keine Gehaltserhöhung,
          berechtigt jedoch zu einem kostenlosen warmen Händedruck sowie einer Portion Currywurst nach Rückkehr zur Erde (solange Vorrat reicht).
        </div>
      </div>

      <!-- Unterschriften-Zeile + Goldenes Konzern-Siegel -->
      <div style="
        display: grid;
        grid-template-columns: 1fr auto 1fr 1fr;
        align-items: end;
        gap: 12px;
        margin-top: 16px;
        padding-top: 10px;
        border-top: 1px solid rgba(146, 64, 14, 0.25);
      ">
        <!-- Unterschrift 1: B. Ergbau -->
        <div style="text-align: center;">
          <svg viewBox="0 0 140 36" style="width: 120px; height: 32px; display: block; margin: 0 auto;">
            <path d="M10 26 C18 6, 30 6, 26 20 C24 28, 38 10, 48 18 C56 24, 62 12, 74 19 C84 25, 96 14, 114 20 C122 22, 128 16, 134 14" fill="none" stroke="#1E3A8A" stroke-width="2.1" stroke-linecap="round"/>
            <path d="M18 30 Q68 25 124 29" fill="none" stroke="#1E3A8A" stroke-width="1.1" stroke-opacity="0.65" stroke-linecap="round"/>
          </svg>
          <div style="border-top: 1px solid #78350F; padding-top: 3px; font-size: 11px; font-weight: 800; color: #1C1917;">B. Ergbau</div>
          <div style="font-size: 9px; color: #78350F; font-family: 'JetBrains Mono', monospace;">Vorstandsvorsitzender</div>
        </div>

        <!-- Goldenes Prägesiegel -->
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center;">
          <div style="
            width: 68px; height: 68px; border-radius: 50%;
            background: radial-gradient(circle at 35% 30%, #FEF08A 0%, #D97706 58%, #92400E 100%);
            border: 2.5px double #78350F;
            box-shadow: 0 4px 12px rgba(146, 64, 14, 0.45), inset 0 0 8px rgba(255, 255, 255, 0.4);
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            color: #451A03; font-family: 'JetBrains Mono', monospace; text-align: center;
            transform: rotate(-8deg);
          ">
            <span style="font-size: 7px; font-weight: 900; letter-spacing: 0.08em;">VEIN-CORP</span>
            <span style="font-size: 10px; font-weight: 900; line-height: 1.1;">GEPRÜFT</span>
            <span style="font-size: 6.5px; font-weight: 800;">${dateStr}</span>
          </div>
        </div>

        <!-- Unterschrift 2: S. Tollenbau -->
        <div style="text-align: center;">
          <svg viewBox="0 0 140 36" style="width: 120px; height: 32px; display: block; margin: 0 auto;">
            <path d="M12 22 C22 8, 28 30, 42 16 C52 6, 58 26, 70 18 C82 10, 92 28, 108 15 C116 9, 124 22, 132 18" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round"/>
          </svg>
          <div style="border-top: 1px solid #78350F; padding-top: 3px; font-size: 11px; font-weight: 800; color: #1C1917;">S. Tollenbau</div>
          <div style="font-size: 9px; color: #78350F; font-family: 'JetBrains Mono', monospace;">Dir. Tiefergraben</div>
        </div>

        <!-- Unterschrift 3: Prof. Dr. A. Tomkern -->
        <div style="text-align: center;">
          <svg viewBox="0 0 140 36" style="width: 120px; height: 32px; display: block; margin: 0 auto;">
            <path d="M14 26 L26 8 L34 26 M18 20 L31 20 M42 18 C52 10, 56 28, 68 18 C78 10, 88 26, 100 16 C108 10, 118 24, 130 12" fill="none" stroke="#7C2D12" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <div style="border-top: 1px solid #78350F; padding-top: 3px; font-size: 11px; font-weight: 800; color: #1C1917;">Prof. Dr. A. Tomkern</div>
          <div style="font-size: 9px; color: #78350F; font-family: 'JetBrains Mono', monospace;">Astrogeologie (Marsstaub)</div>
        </div>
      </div>

      <!-- Footer Button -->
      <div style="display: flex; justify-content: center; margin-top: 14px;">
        <button type="button" id="btn-close-cert-ok" style="
          height: 36px; padding: 0 24px;
          background: linear-gradient(180deg, #B45309 0%, #78350F 100%);
          border: 1px solid #451A03;
          border-radius: 4px;
          color: #FFFBEB;
          font-family: 'JetBrains Mono', monospace;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          cursor: pointer;
          box-shadow: 0 3px 10px rgba(69, 26, 3, 0.35);
        ">STOLZ ENTGEGENNEHMEN &amp; WEITERSPIELEN</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  refreshIcons(overlay);

  const closeCert = (): void => {
    document.removeEventListener('keydown', onEsc, true);
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  };
  const onEsc = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeCert();
    }
  };
  document.addEventListener('keydown', onEsc, true);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeCert();
  });
  overlay.querySelector('#btn-close-cert-x')?.addEventListener('click', () => {
    soundFx.playClick?.();
    closeCert();
  });
  overlay.querySelector('#btn-close-cert-ok')?.addEventListener('click', () => {
    soundFx.playClick?.();
    closeCert();
  });
}
