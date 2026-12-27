import type Phaser from "phaser";
import type { AssetLoaderHost, CreateTextureFn, DrillerPaintPalette } from "./AssetLoader.js";

type FacingDirection = 'left' | 'right';

interface DrillChiselConfig {
  type: 'chisel';
  name: string;
}

interface DrillConeConfig {
  type: 'cone';
  name: string;
  bodyColor: string;
  highlightColor: string;
  fluteColor: string;
  spiralColor: string;
  edgeColor?: string;
  tipColor: string;
  coneLength: number;
  coneHalfH: number;
  numFlutes?: number;
  isDiamond?: boolean;
  isPlasma?: boolean;
  isLaser?: boolean;
  isAntimatter?: boolean;
  isSingularity?: boolean;
  isTachyon?: boolean;
}

type DrillTierConfig = DrillChiselConfig | DrillConeConfig;

export function registerDrillerTextures(
  createTexture: CreateTextureFn,
  _TILE_SIZE: number,
  AssetLoader: AssetLoaderHost,
  _scene?: Phaser.Scene
): void {
    // =======================================================
    // 4. BOHRFAHRZEUG (HORIZONTAL AUF DEM BODEN FAHRENDE KETTEN MIT SCHWENKBAREM BOHRARM)
    // =======================================================
    // Das Kettenfahrwerk liegt HORIZONTAL auf dem Boden (y=22..31) mit 5 rollenden Laufrollen.
    // Die Panzerkabine sitzt auf dem Fahrwerk. Der Bohrkopf schwenkt physikalisch logisch:
    // - RECHTS: Schwenkarm fährt horizontal nach rechts aus (x=36..48, y=15.5), Ketten fahren am Boden.
    // - LINKS: Schwenkarm fährt horizontal nach links aus (x=12..0, y=15.5), Ketten fahren am Boden.
    // - UNTEN: Bohrkopf senkt sich mittig ab, Spitze schließt exakt bündig bei y=31 ab (kein Schweben!).
    // - OBEN: Bohrkopf richtet sich nach oben auf, bohrt in die Decke bei y=0.
    // Einheitliche Canvas-Größe: 48x32 Pixel.

    const drawCrawlerChassis = (
      ctx: CanvasRenderingContext2D,
      facing: FacingDirection = 'right',
      trackFrame: number = 0,
      paintPalette: DrillerPaintPalette | null = null
    ): void => {
      // 1. HORIZONTALES KETTENFAHRWERK (x=6.5..41.5, y=20.5..31 - solide, wuchtige Proportionen)
      const leftCenterX = 11.5;
      const rightCenterX = 36.5;
      const wheelCenterY = 26.5;

      // A) Dunkles Kettenbett / Fahrwerkskasten hinter den Rollen
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, 3.1, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + 3.1);
      ctx.arc(leftCenterX, wheelCenterY, 3.1, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - 3.1);
      ctx.closePath();
      ctx.fill();

      // B) 5 solide Stahllaufrollen im Inneren der Kette (feine, fließende Drehbewegung)
      const dirMult = facing === 'left' ? -1 : 1;
      const wheelAngle = ((trackFrame % 4) * (Math.PI / 4)) * dirMult;
      const roadWheelsX = [11.5, 17.75, 24, 30.25, 36.5];
      roadWheelsX.forEach((wx, idx) => {
        // Äußerer Stahlfelgenring
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 2.9, 0, Math.PI * 2);
        ctx.fill();

        // Radscheibe
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 1.9, 0, Math.PI * 2);
        ctx.fill();

        // Dezente rotierende Speichen-Markierung
        const a = wheelAngle + (idx % 2) * (Math.PI / 4);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.52)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(wx - Math.cos(a) * 1.45, wheelCenterY - Math.sin(a) * 1.45);
        ctx.lineTo(wx + Math.cos(a) * 1.45, wheelCenterY + Math.sin(a) * 1.45);
        ctx.stroke();

        // Achsnabe / Chrom-Zentralbolzen
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 0.85, 0, Math.PI * 2);
        ctx.fill();
      });

      // C) Vollständig umlaufendes Kettenband mit klar sichtbaren, laufenden Kettengliedern
      const trackMidR = 3.6;

      // 1. Dunkler Kettenkörper
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, trackMidR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + trackMidR);
      ctx.arc(leftCenterX, wheelCenterY, trackMidR, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - trackMidR);
      ctx.closePath();
      ctx.stroke();

      // 2. Gehärteter Kettengliederstahl (fein & bündig entlang der kompletten Umlaufbahn)
      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.0;
      ctx.setLineDash([1.6, 1.4]);
      // Offset wandert im Uhrzeigersinn bei Rechtsfahrt, gegen den Uhrzeigersinn bei Linksfahrt (0.75px/Frame)
      ctx.lineDashOffset = -((trackFrame % 4) * 0.75) * dirMult;
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, trackMidR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + trackMidR);
      ctx.arc(leftCenterX, wheelCenterY, trackMidR, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - trackMidR);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();

      // D) Feine, bündige Profil-Kerben am unteren & oberen Kettenlauf (kein klobiger Überstand)
      const bottomOffset = (((-(trackFrame % 4) * 0.75 * dirMult) % 3) + 3) % 3;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      for (let tx = 10.5 + bottomOffset; tx <= 37; tx += 3) {
        ctx.fillRect(tx, 29.85, 1.1, 0.7);
      }
      const topOffset = ((((trackFrame % 4) * 0.75 * dirMult) % 3) + 3) % 3;
      for (let tx = 10.5 + topOffset; tx <= 37; tx += 3) {
        ctx.fillRect(tx, 22.45, 1.1, 0.6);
      }

      // E) Gepanzerte Kettenschürze / Kotflügel (schließt exakt bündig mit der Kette ab, kein Überstand oben!)
      const trackOuterLeft = leftCenterX - trackMidR - 0.75; // 7.15
      const trackOuterRight = rightCenterX + trackMidR + 0.75; // 40.85
      const fenderWidth = trackOuterRight - trackOuterLeft; // 33.7

      ctx.fillStyle = '#1e2430';
      ctx.fillRect(trackOuterLeft, 20.5, fenderWidth, 2.0);
      ctx.fillStyle = '#475569';
            // 2. GEPANZERTE INDUSTRIE-KAROSSERIE (OBEN AN BEIDEN KANTEN LEICHT ABGESCHRÄGT, y=7..20.5)
      const drawBeveledBody = (inset = 0) => {
        ctx.beginPath();
        ctx.moveTo(10 + inset, 20.5);
        ctx.lineTo(10 + inset, 9.5 + inset * 0.5);
        ctx.lineTo(12.5 + inset * 0.5, 7 + inset);
        ctx.lineTo(35.5 - inset * 0.5, 7 + inset);
        ctx.lineTo(38 - inset, 9.5 + inset * 0.5);
        ctx.lineTo(38 - inset, 20.5);
        ctx.closePath();
      };

      ctx.fillStyle = paintPalette ? paintPalette.main : '#d97706'; // Karosserie-Hauptton
      drawBeveledBody(0);
      ctx.fill();

      ctx.fillStyle = paintPalette ? paintPalette.front : '#f59e0b'; // Helle Frontpanzerung
      drawBeveledBody(0.8);
      ctx.fill();

      // Horizontale Dachkante
      ctx.fillStyle = paintPalette ? paintPalette.light : '#fbbf24';
      ctx.fillRect(13, 7, 22, 1.0);

      // Unterer Karosserie-Schatten
      ctx.fillStyle = paintPalette ? paintPalette.dark : '#92400e';
      ctx.fillRect(10, 18.5, 28, 2.0);

      // 3. EINZELNES COCKPIT-FRONTFENSTER (NUR AUF EINER SEITE - IMMER IN FAHRTRICHTUNG!)
      if (facing === 'left') {
        // --- FAHRTRICHTUNG LINKS ---
        // A) Frontfenster vorn links (schließt exakt bündig an der Außenkante x=10 ab, ohne gelbe Pixel!)
        ctx.fillStyle = '#0f172a'; // Rahmen
        ctx.beginPath();
        ctx.moveTo(10.0, 15.2);
        ctx.lineTo(10.0, 9.5);
        ctx.lineTo(12.5, 7.5);
        ctx.lineTo(24.5, 7.5);
        ctx.lineTo(24.5, 15.2);
        ctx.closePath();
        ctx.fill();

        // Getöntes Panzerglas
        ctx.fillStyle = '#0369a1';
        ctx.beginPath();
        ctx.moveTo(10.8, 14.5);
        ctx.lineTo(10.8, 10.0);
        ctx.lineTo(12.8, 8.3);
        ctx.lineTo(23.7, 8.3);
        ctx.lineTo(23.7, 14.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(11.2, 14.0);
        ctx.lineTo(11.2, 10.3);
        ctx.lineTo(13.0, 8.8);
        ctx.lineTo(23.2, 8.8);
        ctx.lineTo(23.2, 14.0);
        ctx.closePath();
        ctx.fill();

        // Bordinstrumente & Lichtreflexion vorn-links
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(15.5, 11.5, 3.5, 2.0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(11.8, 10.2, 2.2, 1.2);
        ctx.fillRect(14.5, 9.0, 2.0, 0.8);

        // B) Heckbereich / Motorraum hinten rechts (x = 24.5..38)
        ctx.fillStyle = '#78350f';
        ctx.fillRect(24.5, 7.5, 0.8, 11.0); // Trennfuge zur Kabine

        // Kühlergitter / Motorschlitze
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(26.5, 9.0, 9.5, 5.5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(27.0, 9.5, 8.5, 4.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(27.5, 10.5, 7.5, 0.7);
        ctx.fillRect(27.5, 12.0, 7.5, 0.7);
        ctx.fillRect(27.5, 13.0, 7.5, 0.7);

        // Nieten am Heck
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(36.5, 17, 1, 1);
        ctx.fillRect(26.0, 17, 1, 1);

        // Rotes Heck-Positionslicht rechts
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(35.5, 15.0, 2.5, 2.5);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(35.8, 15.5, 1.8, 1.5);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(36.0, 15.7, 0.8, 0.8);

        // Xenon-Frontscheinwerfer vorn links
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(11.0, 15.0, 3.5, 2.5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(11.5, 15.5, 2.5, 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12.0, 16.0, 1.0, 0.8);
      } else {
        // --- FAHRTRICHTUNG RECHTS (Standard) ---
        // A) Frontfenster vorn rechts (schließt exakt an der Außenkante x=38 ab, ohne gelbe Pixel!)
        ctx.fillStyle = '#0f172a'; // Rahmen
        ctx.beginPath();
        ctx.moveTo(23.5, 15.2);
        ctx.lineTo(23.5, 7.5);
        ctx.lineTo(35.5, 7.5);
        ctx.lineTo(38.0, 9.5);
        ctx.lineTo(38.0, 15.2);
        ctx.closePath();
        ctx.fill();

        // Getöntes Panzerglas rechts
        ctx.fillStyle = '#0369a1';
        ctx.beginPath();
        ctx.moveTo(24.3, 14.5);
        ctx.lineTo(24.3, 8.3);
        ctx.lineTo(35.2, 8.3);
        ctx.lineTo(37.2, 10.0);
        ctx.lineTo(37.2, 14.5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(24.8, 14.0);
        ctx.lineTo(24.8, 8.8);
        ctx.lineTo(35.0, 8.8);
        ctx.lineTo(36.8, 10.3);
        ctx.lineTo(36.8, 14.0);
        ctx.closePath();
        ctx.fill();

        // Bordinstrumente & Lichtreflexion vorn-rechts
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(29.0, 11.5, 3.5, 2.0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(34.0, 10.2, 2.2, 1.2);
        ctx.fillRect(31.5, 9.0, 2.0, 0.8);

        // B) Heckbereich / Motorraum hinten links (x = 10..23.5)
        ctx.fillStyle = paintPalette ? paintPalette.seam : '#78350f';
        ctx.fillRect(23.5, 7.5, 0.8, 11.0); // Trennfuge zur Kabine

        // Kühlergitter / Motorschlitze
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(12.0, 9.0, 9.5, 5.5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(12.5, 9.5, 8.5, 4.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(13.0, 10.5, 7.5, 0.7);
        ctx.fillRect(13.0, 12.0, 7.5, 0.7);
        ctx.fillRect(13.0, 13.0, 7.5, 0.7);

        // Nieten am Heck
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(11.5, 17, 1, 1);
        ctx.fillRect(22.0, 17, 1, 1);

        // Rotes Heck-Positionslicht links
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(10.0, 15.0, 2.5, 2.5);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(10.2, 15.5, 1.8, 1.5);
        ctx.fillStyle = '#f87171';
        ctx.fillRect(10.5, 15.7, 0.8, 0.8);

        // Xenon-Frontscheinwerfer vorn rechts
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(33.5, 15.0, 3.5, 2.5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(34.0, 15.5, 2.5, 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(34.5, 16.0, 1.0, 0.8);
      }

      // 4. Stoßstange mit Industrie-Warnstreifen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(11, 18.5, 26, 2.5);
      for (let hx = 12; hx < 36; hx += 3.5) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(hx, 18.5, 1.8, 2.5);
      }

      // 5. Zentraler Industrie-Drehkranz für den Bohrausleger
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(24, 15.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(24, 15.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(23, 14.5, 2, 2);
    };

    // =======================================================
    // BOHRKOPF-STUFEN VISUALISIERUNG (10 TIERS MIT EIGENER FARBE, FORM & GRÖSSE)
    // Tier 1: Reiner Meißel vorne
    // Tier 2..10: Wachsende Bohrkegel, Spezialwerkstoffe, Diamanten, Plasma, Laser etc.
    // =======================================================
    const TIER_DRILL_CONFIGS: Record<number, DrillTierConfig> = {
      1: {
        type: 'chisel',
        name: 'Stahl-Meißel'
      },
      2: {
        type: 'cone',
        name: 'Wolframkarbid-Spitze',
        bodyColor: '#334155',
        highlightColor: '#64748b',
        fluteColor: '#0f172a',
        spiralColor: '#f59e0b',
        edgeColor: '#fbbf24',
        tipColor: '#f59e0b',
        coneLength: 9.5,
        coneHalfH: 4.2,
        numFlutes: 2
      },
      3: {
        type: 'cone',
        name: 'Gehärteter Meißel Mk.III',
        bodyColor: '#78350f',
        highlightColor: '#b45309',
        fluteColor: '#451a03',
        spiralColor: '#fde68a',
        edgeColor: '#f59e0b',
        tipColor: '#fef08a',
        coneLength: 10.5,
        coneHalfH: 4.8,
        numFlutes: 3
      },
      4: {
        type: 'cone',
        name: 'Titan-Diamant-Kopf Mk.IV',
        bodyColor: '#0369a1',
        highlightColor: '#38bdf8',
        fluteColor: '#0c4a6e',
        spiralColor: '#e0f2fe',
        edgeColor: '#7dd3fc',
        tipColor: '#ffffff',
        coneLength: 11.5,
        coneHalfH: 5.2,
        numFlutes: 3,
        isDiamond: true
      },
      5: {
        type: 'cone',
        name: 'Hochdruck-Fräse Mk.V',
        bodyColor: '#b45309',
        highlightColor: '#f59e0b',
        fluteColor: '#1e293b',
        spiralColor: '#fef08a',
        edgeColor: '#fbbf24',
        tipColor: '#ffffff',
        coneLength: 11.5,
        coneHalfH: 5.6,
        numFlutes: 4
      },
      6: {
        type: 'cone',
        name: 'Plasma-Schneidbrenner Mk.VI',
        bodyColor: '#9a3412',
        highlightColor: '#ea580c',
        fluteColor: '#7c2d12',
        spiralColor: '#fde047',
        edgeColor: '#f97316',
        tipColor: '#fef08a',
        coneLength: 11.5,
        coneHalfH: 5.2,
        numFlutes: 3,
        isPlasma: true
      },
      7: {
        type: 'cone',
        name: 'Laser-Kavitationsmeißel Mk.VII',
        bodyColor: '#881337',
        highlightColor: '#e11d48',
        fluteColor: '#4c0519',
        spiralColor: '#fecdd3',
        edgeColor: '#fb7185',
        tipColor: '#ffffff',
        coneLength: 11.5,
        coneHalfH: 5.0,
        numFlutes: 2,
        isLaser: true
      },
      8: {
        type: 'cone',
        name: 'Antimaterie-Bohrer Mk.VIII',
        bodyColor: '#4c1d95',
        highlightColor: '#7c3aed',
        fluteColor: '#2e1065',
        spiralColor: '#e9d5ff',
        edgeColor: '#a855f7',
        tipColor: '#ffffff',
        coneLength: 11.8,
        coneHalfH: 5.6,
        numFlutes: 3,
        isAntimatter: true
      },
      9: {
        type: 'cone',
        name: 'Singularitäts-Fräse Mk.IX',
        bodyColor: '#090d16',
        highlightColor: '#0891b2',
        fluteColor: '#020617',
        spiralColor: '#67e8f9',
        edgeColor: '#22d3ee',
        tipColor: '#cffafe',
        coneLength: 12.0,
        coneHalfH: 5.8,
        numFlutes: 3,
        isSingularity: true
      },
      10: {
        type: 'cone',
        name: 'Tachyonen-Disruptor X',
        bodyColor: '#064e3b',
        highlightColor: '#059669',
        fluteColor: '#022c22',
        spiralColor: '#a7f3d0',
        edgeColor: '#34d399',
        tipColor: '#fde047',
        coneLength: 12.0,
        coneHalfH: 6.0,
        numFlutes: 4,
        isTachyon: true
      }
    };

    const getConeConfig = (tier: number): DrillConeConfig => {
      const cfg = TIER_DRILL_CONFIGS[tier];
      return cfg && cfg.type === 'cone' ? cfg : (TIER_DRILL_CONFIGS[2] as DrillConeConfig);
    };

    // A) BOHRER NACH RECHTS
    const drawPlayerRight = (
      ctx: CanvasRenderingContext2D,
      drillF: number = 0,
      tier: number = 1,
      trackF: number = 0,
      paintPalette: DrillerPaintPalette | null = null
    ): void => {
      drawCrawlerChassis(ctx, 'right', trackF, paintPalette);
      const f = drillF;

      // Auslegerarm von Drehachse nach rechts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(25, 12.5, 11, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(26, 13.5, 9, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(27, 14.5, 7, 1.5);

      if (tier === 1) {
        // TIER 1: Reiner Meißel vorne
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(35, 12, 2.5, 7);
        ctx.fillStyle = '#475569';
        ctx.fillRect(35.5, 13, 1.5, 5);

        const hammer = f > 0 ? (f % 2 === 0 ? 1.5 : -0.5) : 0;
        const chiselTipX = 44 + hammer;

        // Schlanker Meißel-Schaft
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(37, 13.8);
        ctx.lineTo(chiselTipX - 1.5, 14.5);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.lineTo(chiselTipX - 1.5, 16.5);
        ctx.lineTo(37, 17.2);
        ctx.closePath();
        ctx.fill();

        // Obere Glanzfase
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(37, 13.8);
        ctx.lineTo(chiselTipX - 1.5, 14.5);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.lineTo(37, 15.5);
        ctx.closePath();
        ctx.fill();

        // Schliffkante
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(chiselTipX - 2.5, 14.6);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.stroke();

        // Meißelspitze
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(chiselTipX - 1.5, 14.9);
        ctx.lineTo(chiselTipX + 0.8, 15.5);
        ctx.lineTo(chiselTipX - 1.5, 16.1);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // TIERS 2-10: Rotierender Bohrkegel
      const cfg = getConeConfig(tier);
      const halfH = cfg.coneHalfH;
      const coneTipX = Math.min(48, 37 + cfg.coneLength);

      // Flansch / Manschette vor dem Bohrkegel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(35, 15.5 - halfH - 0.5, 2.5, halfH * 2 + 1);
      ctx.fillStyle = cfg.highlightColor;
      ctx.fillRect(35.5, 15.5 - halfH + 0.5, 1.5, halfH * 2 - 1);

      // Bohrkegel
      ctx.fillStyle = cfg.bodyColor;
      ctx.beginPath();
      ctx.moveTo(37, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(37, 15.5 + halfH);
      ctx.closePath();
      ctx.fill();

      // Oberer Glanzkegel
      ctx.fillStyle = cfg.highlightColor;
      ctx.beginPath();
      ctx.moveTo(37, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(37, 15.5);
      ctx.closePath();
      ctx.fill();

      // Schneidkante
      ctx.strokeStyle = cfg.edgeColor || '#f8fafc';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(37, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.stroke();

      // Spiral-Wendeln
      const numFlutes = cfg.numFlutes || 3;
      const len = coneTipX - 37;
      for (let i = 0; i < numFlutes; i++) {
        const u = ((f / 6) + i / numFlutes) % 1.0;
        const x = 37 + u * (len - 2);
        const fluteH = halfH * (1 - (x - 37) / len);
        const curvePhase = Math.sin((u * Math.PI * 2) + Math.PI / 4);

        ctx.strokeStyle = cfg.fluteColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x - 1.2, 15.5 - fluteH);
        ctx.quadraticCurveTo(x + curvePhase * 1.5, 15.5, x + 1.2, 15.5 + fluteH);
        ctx.stroke();

        ctx.strokeStyle = cfg.spiralColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x - 0.4, 15.5 - fluteH);
        ctx.quadraticCurveTo(x + curvePhase * 1.5 + 0.8, 15.5, x + 2.0, 15.5 + fluteH);
        ctx.stroke();
      }

      // Spezialeffekt: Diamant-Facetten
      if (cfg.isDiamond) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.moveTo(41, 14);
        ctx.lineTo(43, 15.5);
        ctx.lineTo(41, 17);
        ctx.lineTo(39, 15.5);
        ctx.closePath();
        ctx.fill();
      }

      // Spezialeffekt: Laser-Spitze
      if (cfg.isLaser) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(coneTipX - 2, 15.5);
        ctx.lineTo(48, 15.5);
        ctx.stroke();
      }

      // Spezialeffekt: Tachyon-Doppelzinken
      if (cfg.isTachyon) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(coneTipX - 3, 14);
        ctx.lineTo(48, 13.5);
        ctx.moveTo(coneTipX - 3, 17);
        ctx.lineTo(48, 17.5);
        ctx.stroke();
      }

      // Meißelspitze mit Vibration
      const tipAngle = (f / 6) * Math.PI * 2;
      const tipOffset = Math.sin(tipAngle) * 1.5;
      ctx.fillStyle = cfg.tipColor;
      ctx.beginPath();
      ctx.moveTo(coneTipX - 2, 15.5 - tipOffset);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(coneTipX - 2, 15.5 + tipOffset);
      ctx.closePath();
      ctx.fill();
    };

    // B) BOHRER NACH LINKS
    const drawPlayerLeft = (
      ctx: CanvasRenderingContext2D,
      drillF: number = 0,
      tier: number = 1,
      trackF: number = 0
    ): void => {
      drawCrawlerChassis(ctx, 'left', trackF);
      const f = drillF;

      // Auslegerarm von Drehachse nach links
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(12, 12.5, 11, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(13, 13.5, 9, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(14, 14.5, 7, 1.5);

      if (tier === 1) {
        // TIER 1: Reiner Meißel nach links
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(10.5, 12, 2.5, 7);
        ctx.fillStyle = '#475569';
        ctx.fillRect(11, 13, 1.5, 5);

        const hammer = f > 0 ? (f % 2 === 0 ? 1.5 : -0.5) : 0;
        const chiselTipX = 4 - hammer;

        // Schlanker Meißel-Schaft
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(11, 13.8);
        ctx.lineTo(chiselTipX + 1.5, 14.5);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.lineTo(chiselTipX + 1.5, 16.5);
        ctx.lineTo(11, 17.2);
        ctx.closePath();
        ctx.fill();

        // Obere Glanzfase
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(11, 13.8);
        ctx.lineTo(chiselTipX + 1.5, 14.5);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.lineTo(11, 15.5);
        ctx.closePath();
        ctx.fill();

        // Schliffkante
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(chiselTipX + 2.5, 14.6);
        ctx.lineTo(chiselTipX, 15.5);
        ctx.stroke();

        // Meißelspitze
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(chiselTipX + 1.5, 14.9);
        ctx.lineTo(chiselTipX - 0.8, 15.5);
        ctx.lineTo(chiselTipX + 1.5, 16.1);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // TIERS 2-10: Rotierender Bohrkegel nach links
      const cfg = getConeConfig(tier);
      const halfH = cfg.coneHalfH;
      const coneTipX = Math.max(0, 11 - cfg.coneLength);

      // Flansch / Manschette vor dem Bohrkegel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10.5, 15.5 - halfH - 0.5, 2.5, halfH * 2 + 1);
      ctx.fillStyle = cfg.highlightColor;
      ctx.fillRect(11, 15.5 - halfH + 0.5, 1.5, halfH * 2 - 1);

      // Bohrkegel nach links
      ctx.fillStyle = cfg.bodyColor;
      ctx.beginPath();
      ctx.moveTo(11, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(11, 15.5 + halfH);
      ctx.closePath();
      ctx.fill();

      // Oberer Glanzkegel
      ctx.fillStyle = cfg.highlightColor;
      ctx.beginPath();
      ctx.moveTo(11, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(11, 15.5);
      ctx.closePath();
      ctx.fill();

      // Schneidkante
      ctx.strokeStyle = cfg.edgeColor || '#f8fafc';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(11, 15.5 - halfH);
      ctx.lineTo(coneTipX, 15.5);
      ctx.stroke();

      // Spiral-Wendeln nach links
      const numFlutes = cfg.numFlutes || 3;
      const len = 11 - coneTipX;
      for (let i = 0; i < numFlutes; i++) {
        const u = ((f / 6) + i / numFlutes) % 1.0;
        const x = 11 - u * (len - 2);
        const fluteH = halfH * (1 - (11 - x) / len);
        const curvePhase = Math.sin((u * Math.PI * 2) + Math.PI / 4);

        ctx.strokeStyle = cfg.fluteColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + 1.2, 15.5 - fluteH);
        ctx.quadraticCurveTo(x - curvePhase * 1.5, 15.5, x - 1.2, 15.5 + fluteH);
        ctx.stroke();

        ctx.strokeStyle = cfg.spiralColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x + 0.4, 15.5 - fluteH);
        ctx.quadraticCurveTo(x - curvePhase * 1.5 - 0.8, 15.5, x - 2.0, 15.5 + fluteH);
        ctx.stroke();
      }

      // Spezialeffekt: Diamant-Facetten
      if (cfg.isDiamond) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.beginPath();
        ctx.moveTo(7, 14);
        ctx.lineTo(5, 15.5);
        ctx.lineTo(7, 17);
        ctx.lineTo(9, 15.5);
        ctx.closePath();
        ctx.fill();
      }

      // Spezialeffekt: Laser-Spitze
      if (cfg.isLaser) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(coneTipX + 2, 15.5);
        ctx.lineTo(0, 15.5);
        ctx.stroke();
      }

      // Spezialeffekt: Tachyon-Doppelzinken
      if (cfg.isTachyon) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(coneTipX + 3, 14);
        ctx.lineTo(0, 13.5);
        ctx.moveTo(coneTipX + 3, 17);
        ctx.lineTo(0, 17.5);
        ctx.stroke();
      }

      // Meißelspitze mit Vibration
      const tipAngle = (f / 6) * Math.PI * 2;
      const tipOffset = Math.sin(tipAngle) * 1.5;
      ctx.fillStyle = cfg.tipColor;
      ctx.beginPath();
      ctx.moveTo(coneTipX + 2, 15.5 - tipOffset);
      ctx.lineTo(coneTipX, 15.5);
      ctx.lineTo(coneTipX + 2, 15.5 + tipOffset);
      ctx.closePath();
      ctx.fill();
    };

    // C) BOHRER NACH UNTEN
    const drawPlayerDown = (
      ctx: CanvasRenderingContext2D,
      drillF: number = 0,
      tier: number = 1,
      facing: FacingDirection = 'right',
      trackF: number = 0
    ): void => {
      drawCrawlerChassis(ctx, facing, trackF);
      const f = drillF;

      // Vertikaler Führungssockel & Hydraulikzylinder
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(19, 18, 10, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(20, 19, 8, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(21, 20.5, 6, 1.5);

      if (tier === 1) {
        // TIER 1: Reiner Meißel nach unten
        const hammer = f > 0 ? (f % 2 === 0 ? 1.5 : -0.5) : 0;
        const chiselTipY = 28 + hammer;

        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(22.5, 22);
        ctx.lineTo(23.5, chiselTipY - 1.5);
        ctx.lineTo(24, chiselTipY);
        ctx.lineTo(24.5, chiselTipY - 1.5);
        ctx.lineTo(25.5, 22);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(22.5, 22);
        ctx.lineTo(23.5, chiselTipY - 1.5);
        ctx.lineTo(24, chiselTipY);
        ctx.lineTo(24, 22);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(23.5, chiselTipY - 2.0);
        ctx.lineTo(24, chiselTipY);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(23.5, chiselTipY - 1.2);
        ctx.lineTo(24, chiselTipY + 0.8);
        ctx.lineTo(24.5, chiselTipY - 1.2);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // TIERS 2-10: Rotierender Bohrkegel nach unten
      const cfg = getConeConfig(tier);
      const halfW = cfg.coneHalfH;
      const coneTipY = Math.min(31, 22 + Math.round(cfg.coneLength * 0.78));

      ctx.fillStyle = cfg.bodyColor;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 22);
      ctx.lineTo(24 + halfW, 22);
      ctx.lineTo(24, coneTipY);
      ctx.closePath();
      ctx.fill();

      // Linke Glanzhälfte
      ctx.fillStyle = cfg.highlightColor;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 22);
      ctx.lineTo(24, 22);
      ctx.lineTo(24, coneTipY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = cfg.edgeColor || '#f8fafc';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 22);
      ctx.lineTo(24, coneTipY);
      ctx.stroke();

      // Spiral-Wendeln nach unten
      const numFlutes = cfg.numFlutes || 3;
      const len = coneTipY - 22;
      for (let i = 0; i < numFlutes; i++) {
        const u = ((f / 6) + i / numFlutes) % 1.0;
        const y = 22 + u * (len - 2);
        const fluteW = halfW * (1 - (y - 22) / len);
        const curvePhase = Math.sin((u * Math.PI * 2) + Math.PI / 4);

        ctx.strokeStyle = cfg.fluteColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(24 - fluteW, y - 1.0);
        ctx.quadraticCurveTo(24, y + curvePhase * 1.5, 24 + fluteW, y + 1.0);
        ctx.stroke();

        ctx.strokeStyle = cfg.spiralColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(24 - fluteW, y - 0.3);
        ctx.quadraticCurveTo(24, y + curvePhase * 1.5 + 0.8, 24 + fluteW, y + 1.6);
        ctx.stroke();
      }

      // Meißelspitze unten
      const tipAngle = (f / 6) * Math.PI * 2;
      const tipOffset = Math.sin(tipAngle) * 1.5;
      ctx.fillStyle = cfg.tipColor;
      ctx.beginPath();
      ctx.moveTo(24 - tipOffset, coneTipY - 1.5);
      ctx.lineTo(24, coneTipY);
      ctx.lineTo(24 + tipOffset, coneTipY - 1.5);
      ctx.closePath();
      ctx.fill();
    };

    // D) BOHRER NACH OBEN
    const drawPlayerUp = (
      ctx: CanvasRenderingContext2D,
      drillF: number = 0,
      tier: number = 1,
      facing: FacingDirection = 'right',
      trackF: number = 0
    ): void => {
      drawCrawlerChassis(ctx, facing, trackF);
      const f = drillF;

      // Dach-Führungssockel & Hubzylinder
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(19, 7, 10, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(20, 6.5, 8, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(21, 6, 6, 1);

      if (tier === 1) {
        // TIER 1: Reiner Meißel nach oben
        const hammer = f > 0 ? (f % 2 === 0 ? 1.5 : -0.5) : 0;
        const chiselTipY = 3 - hammer;

        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.moveTo(22.5, 7);
        ctx.lineTo(23.5, chiselTipY + 1.5);
        ctx.lineTo(24, chiselTipY);
        ctx.lineTo(24.5, chiselTipY + 1.5);
        ctx.lineTo(25.5, 7);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(22.5, 7);
        ctx.lineTo(23.5, chiselTipY + 1.5);
        ctx.lineTo(24, chiselTipY);
        ctx.lineTo(24, 7);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(23.5, chiselTipY + 2.0);
        ctx.lineTo(24, chiselTipY);
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(23.5, chiselTipY + 1.2);
        ctx.lineTo(24, chiselTipY - 0.8);
        ctx.lineTo(24.5, chiselTipY + 1.2);
        ctx.closePath();
        ctx.fill();
        return;
      }

      // TIERS 2-10: Rotierender Bohrkegel nach oben
      const cfg = getConeConfig(tier);
      const halfW = cfg.coneHalfH;
      const coneTipY = Math.max(0, 8 - Math.round(cfg.coneLength * 0.70));

      ctx.fillStyle = cfg.bodyColor;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 8);
      ctx.lineTo(24 + halfW, 8);
      ctx.lineTo(24, coneTipY);
      ctx.closePath();
      ctx.fill();

      // Linke Glanzhälfte
      ctx.fillStyle = cfg.highlightColor;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 8);
      ctx.lineTo(24, 8);
      ctx.lineTo(24, coneTipY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = cfg.edgeColor || '#f8fafc';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(24 - halfW, 8);
      ctx.lineTo(24, coneTipY);
      ctx.stroke();

      // Spiral-Wendeln nach oben
      const numFlutes = cfg.numFlutes || 3;
      const len = 8 - coneTipY;
      for (let i = 0; i < numFlutes; i++) {
        const u = ((f / 6) + i / numFlutes) % 1.0;
        const y = 8 - u * (len - 2);
        const fluteW = halfW * (1 - (8 - y) / len);
        const curvePhase = Math.sin((u * Math.PI * 2) + Math.PI / 4);

        ctx.strokeStyle = cfg.fluteColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(24 - fluteW, y + 1.0);
        ctx.quadraticCurveTo(24, y - curvePhase * 1.5, 24 + fluteW, y - 1.0);
        ctx.stroke();

        ctx.strokeStyle = cfg.spiralColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(24 - fluteW, y + 0.3);
        ctx.quadraticCurveTo(24, y - curvePhase * 1.5 - 0.8, 24 + fluteW, y - 1.6);
        ctx.stroke();
      }

      // Meißelspitze oben
      const tipAngle = (f / 6) * Math.PI * 2;
      const tipOffset = Math.sin(tipAngle) * 1.5;
      ctx.fillStyle = cfg.tipColor;
      ctx.beginPath();
      ctx.moveTo(24 - tipOffset, coneTipY + 1.5);
      ctx.lineTo(24, coneTipY);
      ctx.lineTo(24 + tipOffset, coneTipY + 1.5);
      ctx.closePath();
      ctx.fill();
    };

    // HD-Vorschau-Renderer für Systemdiagnose registrieren
    AssetLoader._drawPlayerRightHD = drawPlayerRight;

    // Texturen für alle 10 Bohrkopf-Stufen in allen Richtungen generieren
    for (let t = 1; t <= 10; t++) {
      createTexture(`player_drill_t${t}_right`, 48, 32, (ctx) => drawPlayerRight(ctx, 0, t));
      createTexture(`player_drill_t${t}_left`, 48, 32, (ctx) => drawPlayerLeft(ctx, 0, t));
      createTexture(`player_drill_t${t}_down`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'right'));
      createTexture(`player_drill_t${t}_up`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'right'));

      createTexture(`player_drill_t${t}_down_right`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'right'));
      createTexture(`player_drill_t${t}_down_left`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'left'));
      createTexture(`player_drill_t${t}_up_right`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'right'));
      createTexture(`player_drill_t${t}_up_left`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'left'));

      for (let f = 0; f < 6; f++) {
        // Bohrkopf dreht sich (f: 0..5), Kette bleibt stehen (trackF: 0)
        createTexture(`player_drill_t${t}_right_${f}`, 48, 32, (ctx) => drawPlayerRight(ctx, f, t, 0));
        createTexture(`player_drill_t${t}_left_${f}`, 48, 32, (ctx) => drawPlayerLeft(ctx, f, t, 0));
        createTexture(`player_drill_t${t}_down_${f}`, 48, 32, (ctx) => drawPlayerDown(ctx, f, t, 'right', 0));
        createTexture(`player_drill_t${t}_up_${f}`, 48, 32, (ctx) => drawPlayerUp(ctx, f, t, 'right', 0));

        createTexture(`player_drill_t${t}_down_right_${f}`, 48, 32, (ctx) => drawPlayerDown(ctx, f, t, 'right', 0));
        createTexture(`player_drill_t${t}_down_left_${f}`, 48, 32, (ctx) => drawPlayerDown(ctx, f, t, 'left', 0));
        createTexture(`player_drill_t${t}_up_right_${f}`, 48, 32, (ctx) => drawPlayerUp(ctx, f, t, 'right', 0));
        createTexture(`player_drill_t${t}_up_left_${f}`, 48, 32, (ctx) => drawPlayerUp(ctx, f, t, 'left', 0));
      }

      // 4 Ketten-Fahrt-Texturen: Kette läuft (track: 0..3), Bohrkopf steht still (drillF: 0)
      for (let tr = 0; tr < 4; tr++) {
        createTexture(`player_drill_t${t}_right_track_${tr}`, 48, 32, (ctx) => drawPlayerRight(ctx, 0, t, tr));
        createTexture(`player_drill_t${t}_left_track_${tr}`, 48, 32, (ctx) => drawPlayerLeft(ctx, 0, t, tr));
        createTexture(`player_drill_t${t}_down_track_${tr}`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'right', tr));
        createTexture(`player_drill_t${t}_up_track_${tr}`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'right', tr));

        createTexture(`player_drill_t${t}_down_right_track_${tr}`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'right', tr));
        createTexture(`player_drill_t${t}_down_left_track_${tr}`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, t, 'left', tr));
        createTexture(`player_drill_t${t}_up_right_track_${tr}`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'right', tr));
        createTexture(`player_drill_t${t}_up_left_track_${tr}`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, t, 'left', tr));
      }
    }

    // Abwärtskompatible Standard-Texturen (Tier 1 als Basis)
    createTexture('player_drill_right', 48, 32, (ctx) => drawPlayerRight(ctx, 0, 1, 0));
    createTexture('player_drill_left', 48, 32, (ctx) => drawPlayerLeft(ctx, 0, 1, 0));
    createTexture('player_drill_down', 48, 32, (ctx) => drawPlayerDown(ctx, 0, 1, 'right', 0));
    createTexture('player_drill_up', 48, 32, (ctx) => drawPlayerUp(ctx, 0, 1, 'right', 0));
    createTexture('player_drill_down_right', 48, 32, (ctx) => drawPlayerDown(ctx, 0, 1, 'right', 0));
    createTexture('player_drill_down_left', 48, 32, (ctx) => drawPlayerDown(ctx, 0, 1, 'left', 0));
    createTexture('player_drill_up_right', 48, 32, (ctx) => drawPlayerUp(ctx, 0, 1, 'right', 0));
    createTexture('player_drill_up_left', 48, 32, (ctx) => drawPlayerUp(ctx, 0, 1, 'left', 0));

    for (let f = 0; f < 6; f++) {
      createTexture(`player_drill_right_${f}`, 48, 32, (ctx) => drawPlayerRight(ctx, f, 1, 0));
      createTexture(`player_drill_left_${f}`, 48, 32, (ctx) => drawPlayerLeft(ctx, f, 1, 0));
      createTexture(`player_drill_down_${f}`, 48, 32, (ctx) => drawPlayerDown(ctx, f, 1, 'right', 0));
      createTexture(`player_drill_up_${f}`, 48, 32, (ctx) => drawPlayerUp(ctx, f, 1, 'right', 0));
    }

    for (let tr = 0; tr < 4; tr++) {
      createTexture(`player_drill_right_track_${tr}`, 48, 32, (ctx) => drawPlayerRight(ctx, 0, 1, tr));
      createTexture(`player_drill_left_track_${tr}`, 48, 32, (ctx) => drawPlayerLeft(ctx, 0, 1, tr));
      createTexture(`player_drill_down_track_${tr}`, 48, 32, (ctx) => drawPlayerDown(ctx, 0, 1, 'right', tr));
      createTexture(`player_drill_up_track_${tr}`, 48, 32, (ctx) => drawPlayerUp(ctx, 0, 1, 'right', tr));
    }

    // ── NOTFALL-RETTUNGSFAHRZEUG (Rot lackierter Crawler ohne Bohrkopf mit Rettungsausrüstung & Blaulicht) ──
    const drawRescueVehicle = (
      ctx: CanvasRenderingContext2D,
      facing: FacingDirection = 'left',
      trackFrame: number = 0
    ): void => {
      // 1. KETTENFAHRWERK
      const leftCenterX = 11.5;
      const rightCenterX = 36.5;
      const wheelCenterY = 26.5;

      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, 3.1, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + 3.1);
      ctx.arc(leftCenterX, wheelCenterY, 3.1, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - 3.1);
      ctx.closePath();
      ctx.fill();

      [11.5, 17.75, 24, 30.25, 36.5].forEach(wx => {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      const trackMidR = 3.6;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, trackMidR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + trackMidR);
      ctx.arc(leftCenterX, wheelCenterY, trackMidR, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - trackMidR);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#475569';
      const dirMult = facing === 'left' ? -1 : 1;
      const stepOffset = ((trackFrame % 4) * 0.75 * dirMult + 3) % 3;
      for (let tx = 11 + stepOffset; tx <= 37; tx += 3) {
        ctx.fillRect(tx, 30.2, 1.8, 0.8);
      }

      // Kettenschürze
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(7.15, 20.5, 33.7, 2.0);

      // 2. ROTE NOTFALL-KAROSSERIE (y=7..20.5)
      const drawBeveledBody = (inset = 0) => {
        ctx.beginPath();
        ctx.moveTo(10 + inset, 20.5);
        ctx.lineTo(10 + inset, 9.5 + inset * 0.5);
        ctx.lineTo(12.5 + inset * 0.5, 7 + inset);
        ctx.lineTo(35.5 - inset * 0.5, 7 + inset);
        ctx.lineTo(38 - inset, 9.5 + inset * 0.5);
        ctx.lineTo(38 - inset, 20.5);
        ctx.closePath();
      };

      ctx.fillStyle = '#b91c1c'; // Sattes Rot
      drawBeveledBody(0);
      ctx.fill();

      ctx.fillStyle = '#ef4444'; // Helles Notfallrot
      drawBeveledBody(0.8);
      ctx.fill();

      // Horizontale Reflexkante Weiß
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(13, 14, 22, 1.2);

      // 3. COCKPIT-VERGLASUNG
      if (facing === 'left') {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(10.0, 15.2); ctx.lineTo(10.0, 9.5); ctx.lineTo(12.5, 7.5); ctx.lineTo(24.5, 7.5); ctx.lineTo(24.5, 15.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(11.0, 14.2); ctx.lineTo(11.0, 10.0); ctx.lineTo(13.0, 8.5); ctx.lineTo(23.5, 8.5); ctx.lineTo(23.5, 14.2);
        ctx.closePath();
        ctx.fill();

        // Weißes Notfallkreuz auf der Seite
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(29, 9, 7, 7);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(31.5, 9.5, 2, 6);
        ctx.fillRect(29.5, 11.5, 6, 2);

        // Frontscheinwerfer
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(11.0, 15.5, 2.5, 1.5);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(23.5, 15.2); ctx.lineTo(23.5, 7.5); ctx.lineTo(35.5, 7.5); ctx.lineTo(38.0, 9.5); ctx.lineTo(38.0, 15.2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(24.5, 14.2); ctx.lineTo(24.5, 8.5); ctx.lineTo(35.0, 8.5); ctx.lineTo(37.0, 10.0); ctx.lineTo(37.0, 14.2);
        ctx.closePath();
        ctx.fill();

        // Weißes Notfallkreuz auf der Seite
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12, 9, 7, 7);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(14.5, 9.5, 2, 6);
        ctx.fillRect(12.5, 11.5, 6, 2);

        // Frontscheinwerfer
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(34.5, 15.5, 2.5, 1.5);
      }

      // 4. DACH-BLAULICHT & BERGUNGS-SEILWINDE
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(21, 5, 6, 2.5);
      // Blaulicht Sockel & Glashaube
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(22, 3.5, 4, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(23, 4, 2, 1);

      // Schlepphaken / Seilwinde vorn/hinten
      ctx.fillStyle = '#475569';
      ctx.fillRect(facing === 'left' ? 7.5 : 38, 17, 3, 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(facing === 'left' ? 6.5 : 40, 16.5, 2, 3);
    };

    createTexture('rescue_crawler_left', 48, 32, (ctx) => drawRescueVehicle(ctx, 'left', 0));
    createTexture('rescue_crawler_right', 48, 32, (ctx) => drawRescueVehicle(ctx, 'right', 0));
    for (let tr = 0; tr < 4; tr++) {
      createTexture(`rescue_crawler_left_track_${tr}`, 48, 32, (ctx) => drawRescueVehicle(ctx, 'left', tr));
      createTexture(`rescue_crawler_right_track_${tr}`, 48, 32, (ctx) => drawRescueVehicle(ctx, 'right', tr));
    }

    // ---------------------------------------------------------
    // MARS-BERGUNGSROBOTER (Autonomer ARES-Rettungsbot, 48x32)
    // ---------------------------------------------------------
    const drawMarsRescueBot = (ctx: CanvasRenderingContext2D, facing: 'left' | 'right', trackPhase: number): void => {
      const isLeft = facing === 'left';

      // 1. Kompakte Doppel-Kettenpods (dunkles Titan + animierte Profilstollen)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(9, 22, 30, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 23, 28, 6);
      // 3 gedämpfte Titan-Laufrollen
      ctx.fillStyle = '#64748b';
      [14, 24, 34].forEach(wx => {
        ctx.beginPath();
        ctx.arc(wx, 26, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(wx - 0.8, 25.2, 1.6, 1.6);
        ctx.fillStyle = '#64748b';
      });
      // Animierte Kettenstollen
      ctx.fillStyle = '#94a3b8';
      for (let x = 10 + (trackPhase % 4); x < 38; x += 4) {
        ctx.fillRect(x, 22, 1.5, 1.5);
        ctx.fillRect(x, 28.5, 1.5, 1.5);
      }

      // 2. Schwebetriebwerk-Düsen zwischen Chassis und Ketten
      ctx.fillStyle = '#475569';
      ctx.fillRect(14, 20, 5, 2.5);
      ctx.fillRect(29, 20, 5, 2.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(15, 21.5, 3, 1);
      ctx.fillRect(30, 21.5, 3, 1);

      // 3. Flacher, keramik-weißer & Raumfahrt-Alu Roboter-Torso (ohne klobigen Dach-Aufbau)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10, 10, 28, 11);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(11, 11, 26, 9);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(12, 11, 24, 3);

      // High-Vis ARES-Rettungsorange Streifen auf der Flanke
      ctx.fillStyle = '#f97316';
      ctx.fillRect(11, 16, 26, 3);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(13, 16, 20, 1);

      // 4. Integriertes optisches Cyan-Scanner-Visier direkt in der Front
      const visorX = isLeft ? 11 : 29;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(visorX, 11.5, 8, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(visorX + 1, 12.3, 6, 2.4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(isLeft ? visorX + 1.5 : visorX + 4, 12.6, 2, 1.3);

      // 5. Schlanke Telemetrie-Antenne hinten & flache orange LED direkt auf dem Deck
      const antX = isLeft ? 34 : 13;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(antX, 5, 1.5, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(antX - 0.5, 4, 2.5, 1.6);

      ctx.fillStyle = '#f97316';
      ctx.fillRect(22.5, 9, 3, 1.5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(23.2, 9.2, 1.5, 1);

      // 6. Robotischer Greif- & Abschlepparm vorn
      const clawBaseX = isLeft ? 6 : 38;
      ctx.fillStyle = '#475569';
      ctx.fillRect(clawBaseX, 14, 4, 2.5);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(isLeft ? 4.5 : 41.5, 13, 2, 4.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(isLeft ? 4 : 42.5, 14.5, 1.5, 1.5);
    };

    createTexture('mars_rescue_bot_left', 48, 32, (ctx) => drawMarsRescueBot(ctx, 'left', 0));
    createTexture('mars_rescue_bot_right', 48, 32, (ctx) => drawMarsRescueBot(ctx, 'right', 0));
    for (let tr = 0; tr < 4; tr++) {
      createTexture(`mars_rescue_bot_left_track_${tr}`, 48, 32, (ctx) => drawMarsRescueBot(ctx, 'left', tr));
      createTexture(`mars_rescue_bot_right_track_${tr}`, 48, 32, (ctx) => drawMarsRescueBot(ctx, 'right', tr));
    }

    // ---------------------------------------------------------
    // FORTSCHRITTLICHE XENO-FRÄSE (Modernes Stealth-Sci-Fi-Schiff, 60x40)
    // ---------------------------------------------------------
    const drawXenoDriller = (ctx: CanvasRenderingContext2D, dir: 'left' | 'right' | 'down' | 'up'): void => {
      const isLeft = dir === 'left';
      const isRight = dir === 'right';
      const isDown = dir === 'down';
      const isUp = dir === 'up';

      // 1. Moderner, flacher Stealth-Unterrumpf mit versenkten Antigrav-Schlitzen (kein Retro-Teller)
      ctx.fillStyle = '#070a12';
      ctx.beginPath();
      ctx.moveTo(10, 23);
      ctx.lineTo(18, 29.5);
      ctx.lineTo(42, 29.5);
      ctx.lineTo(50, 23);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#141a26';
      ctx.beginPath();
      ctx.moveTo(12, 23);
      ctx.lineTo(19, 28.2);
      ctx.lineTo(41, 28.2);
      ctx.lineTo(48, 23);
      ctx.closePath();
      ctx.fill();

      // Versenkte Gravitations-Kühlschlitze + feiner roter Energiekern
      ctx.fillStyle = '#090d16';
      ctx.fillRect(20, 26, 20, 2);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(22, 26.5, 16, 1.2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(26, 26.5, 8, 1.1);
      ctx.fillStyle = '#fecaca';
      ctx.fillRect(28.5, 26.6, 3, 0.9);

      // 2. Kantiger Stealth-Hauptkörper (Facettierte Karbon-/Titan-Panzerung, Keilprofil)
      // Äußere dunkle Kontur
      ctx.fillStyle = '#070a12';
      ctx.beginPath();
      ctx.moveTo(3, 21.5);
      ctx.lineTo(11, 13.5);
      ctx.lineTo(22, 10.5);
      ctx.lineTo(38, 10.5);
      ctx.lineTo(49, 13.5);
      ctx.lineTo(57, 21.5);
      ctx.lineTo(51, 25);
      ctx.lineTo(9, 25);
      ctx.closePath();
      ctx.fill();

      // Basis-Panzerung (Mattschwarz-Anthrazit -> kühles Raumfahrt-Titan)
      const hullGrad = ctx.createLinearGradient(0, 11, 0, 25);
      hullGrad.addColorStop(0, '#64748b');
      hullGrad.addColorStop(0.26, '#334155');
      hullGrad.addColorStop(0.62, '#1e293b');
      hullGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.moveTo(5, 21.2);
      ctx.lineTo(12, 14.3);
      ctx.lineTo(22.5, 11.5);
      ctx.lineTo(37.5, 11.5);
      ctx.lineTo(48, 14.3);
      ctx.lineTo(55, 21.2);
      ctx.lineTo(50, 23.8);
      ctx.lineTo(10, 23.8);
      ctx.closePath();
      ctx.fill();

      // Scharfe obere Stealth-Lichtkante (Titan-Highlight)
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(12.5, 14.4);
      ctx.lineTo(22.5, 11.6);
      ctx.lineTo(37.5, 11.6);
      ctx.lineTo(47.5, 14.4);
      ctx.lineTo(45.5, 15.6);
      ctx.lineTo(37, 13.1);
      ctx.lineTo(23, 13.1);
      ctx.lineTo(14.5, 15.6);
      ctx.closePath();
      ctx.fill();

      // Facetten-Flügelkanten links & rechts (dunkle Carbon-Panzerplatten)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(5.5, 21);
      ctx.lineTo(14, 15.8);
      ctx.lineTo(18, 22.8);
      ctx.lineTo(10, 23.4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(54.5, 21);
      ctx.lineTo(46, 15.8);
      ctx.lineTo(42, 22.8);
      ctx.lineTo(50, 23.4);
      ctx.closePath();
      ctx.fill();

      // Präzise geometrische Panzerfugen
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(14, 15.8); ctx.lineTo(18.5, 23.4);
      ctx.moveTo(46, 15.8); ctx.lineTo(41.5, 23.4);
      ctx.moveTo(22.5, 11.8); ctx.lineTo(20.5, 23.5);
      ctx.moveTo(37.5, 11.8); ctx.lineTo(39.5, 23.5);
      ctx.stroke();

      // 3. Flaches, bündig eingelassenes Stealth-Cockpit-Visier — nur nach links/rechts ausgerichtet
      const visorOffsetX = isRight ? 8 : (isLeft ? -8 : 0);
      const vx1 = 19 + visorOffsetX;
      const vx2 = 23.5 + visorOffsetX;
      const vx3 = 36.5 + visorOffsetX;
      const vx4 = 41 + visorOffsetX;
      const vyTop = 13.2;
      const vyMid = 16.8;
      const vyBot = 18.2;

      ctx.fillStyle = '#050811';
      ctx.beginPath();
      ctx.moveTo(vx1, vyMid);
      ctx.lineTo(vx2, vyTop);
      ctx.lineTo(vx3, vyTop);
      ctx.lineTo(vx4, vyMid);
      ctx.lineTo(vx4 - 3, vyBot);
      ctx.lineTo(vx1 + 3, vyBot);
      ctx.closePath();
      ctx.fill();

      const visorGrad = ctx.createLinearGradient(vx1 + 1, vyTop, vx4 - 1, vyBot);
      visorGrad.addColorStop(0, isLeft ? '#38bdf8' : '#0c4a6e');
      visorGrad.addColorStop(0.45, '#0284c7');
      visorGrad.addColorStop(0.75, isRight ? '#38bdf8' : '#0ea5e9');
      visorGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = visorGrad;
      ctx.beginPath();
      ctx.moveTo(vx1 + 1.5, vyMid - 0.2);
      ctx.lineTo(vx2 + 0.7, vyTop + 0.7);
      ctx.lineTo(vx3 - 0.7, vyTop + 0.7);
      ctx.lineTo(vx4 - 1.5, vyMid - 0.2);
      ctx.lineTo(vx4 - 3.8, vyBot - 0.8);
      ctx.lineTo(vx1 + 3.8, vyBot - 0.8);
      ctx.closePath();
      ctx.fill();

      // Scharfer, moderner Visier-Glanzstrich (vorne betont) & dunkle Mittelstrebe
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.fillRect(isLeft ? (vx2 + 1) : (vx3 - 7.5), vyTop + 1.1, 6.5, 1.1);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(29.4 + visorOffsetX, vyTop + 0.4, 1.2, 4.2);

      // 4. Durchgehender roter Laser-Energieschlitz in der Front-/Flankenlinie
      ctx.fillStyle = '#070a12';
      ctx.fillRect(8, 19.6, 44, 2.4);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(9.5, 20.2, 41, 1.3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(14, 20.2, 32, 1.2);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(25, 20.3, 10, 1);

      // Richtungsbetonte aktive Laser-Optik (leuchtet jeweils auf der aktiven Schneidseite heller)
      if (isLeft) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(4, 19.8, 4.5, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(4.5, 20.3, 2, 1);
      } else if (isRight) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(51.5, 19.8, 4.5, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(53.5, 20.3, 2, 1);
      } else if (isDown) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(24, 27.2, 12, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(27.5, 27.6, 5, 1);
      } else if (isUp) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(25, 10.2, 10, 1.8);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(28, 10.6, 4, 1);
      }

      // 5. Schlanke Carbon-Stabilizer-Finnen außen an den Flügelspitzen
      ctx.fillStyle = '#475569';
      ctx.fillRect(3.5, 20, 3, 2.2);
      ctx.fillRect(53.5, 20, 3, 2.2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4, 20, 2, 0.8);
      ctx.fillRect(54, 20, 2, 0.8);
    };

    createTexture('xeno_driller_left', 60, 40, (ctx) => drawXenoDriller(ctx, 'left'));
    createTexture('xeno_driller_right', 60, 40, (ctx) => drawXenoDriller(ctx, 'right'));
    createTexture('xeno_driller_down', 60, 40, (ctx) => drawXenoDriller(ctx, 'down'));
    createTexture('xeno_driller_up', 60, 40, (ctx) => drawXenoDriller(ctx, 'up'));

    // Leere Dummy-Textur für Rückwärtskompatibilität
    createTexture('drill_rotary_cutter', 1, 1, () => {});

}