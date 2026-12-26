import type Phaser from "phaser";
import type { AssetLoaderHost, CreateTextureFn } from "./AssetLoader.js";
export function registerTileTextures(
  createTexture: CreateTextureFn,
  TILE_SIZE: number,
  _AssetLoader: AssetLoaderHost,
  _scene?: Phaser.Scene
): void {
    // =======================================================
    // 1. KACHELN - NATÜRLICHE, RUHIGE MATERIAL-SCHICHTEN
    // =======================================================

    // Surface Grass (32x32)
    createTexture('tile_surface', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Warme Erde
      ctx.fillStyle = '#5c3d28';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#4a2f1c';
      ctx.fillRect(4, 14, 6, 4);
      ctx.fillRect(18, 18, 8, 4);
      ctx.fillRect(9, 25, 6, 4);
      ctx.fillStyle = '#6e4b33';
      ctx.fillRect(12, 12, 4, 3);
      ctx.fillRect(22, 23, 5, 3);

      // Frisches, sattes Gras (Clean Flat Green)
      ctx.fillStyle = '#1e3a2f';
      ctx.fillRect(0, 5, 32, 2);
      ctx.fillStyle = '#2d6a4f';
      ctx.fillRect(0, 0, 32, 5);
      ctx.fillStyle = '#40916c';
      for (let x = 0; x < 32; x += 4) {
        ctx.fillRect(x, 0, 2, 3);
        ctx.fillRect(x + 1, 2, 2, 2);
      }
      // Subtile Bodenkante
      ctx.fillStyle = '#382213';
      ctx.fillRect(0, 31, 32, 1);
    });

    // Dirt (32x32)
    createTexture('tile_dirt', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#64422b';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#52341f';
      ctx.fillRect(3, 4, 8, 6);
      ctx.fillRect(16, 9, 9, 5);
      ctx.fillRect(6, 18, 8, 6);
      ctx.fillRect(20, 21, 7, 6);
      ctx.fillStyle = '#7a5237';
      ctx.fillRect(8, 6, 4, 3);
      ctx.fillRect(14, 20, 5, 3);
      ctx.fillRect(24, 12, 3, 3);
      // Weiche Kanten
      ctx.fillStyle = '#3f2615';
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(31, 0, 1, 32);
    });

    // Dirt für Erdblöcke mit Erz (einheitlicher Hintergrund ohne dunkle Flecken)
    createTexture('tile_dirt_ore', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#64422b';
      ctx.fillRect(0, 0, 32, 32);
      // Weiche Kanten
      ctx.fillStyle = '#3f2615';
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(31, 0, 1, 32);
    });

    // Stone (32x32)
    createTexture('tile_stone', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#475569'; // Clean Slate
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 4, 11, 8);
      ctx.fillRect(18, 12, 10, 10);
      ctx.fillRect(6, 20, 8, 8);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(2, 2, 6, 3);
      ctx.fillRect(16, 6, 8, 2);
      ctx.fillRect(4, 16, 4, 2);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(31, 0, 1, 32);
    });

    // Granite (32x32)
    createTexture('tile_granite', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#3b334a'; // Muted Slate-Purple
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#292235';
      ctx.fillRect(4, 6, 12, 10);
      ctx.fillRect(18, 16, 10, 11);
      ctx.fillStyle = '#524766';
      ctx.fillRect(2, 2, 8, 4);
      ctx.fillRect(16, 8, 12, 3);
      ctx.fillStyle = '#1c1626';
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(31, 0, 1, 32);
    });

    // Obsidian (32x32)
    createTexture('tile_obsidian', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#1e222d'; // Deep Basalt
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#12151c';
      ctx.fillRect(4, 4, 14, 12);
      ctx.fillRect(16, 16, 12, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 6, 3, 3);
      ctx.fillRect(22, 10, 4, 3);
      ctx.fillRect(12, 22, 5, 4);
      ctx.fillStyle = '#9333ea';
      ctx.fillRect(7, 7, 2, 2);
      ctx.fillRect(23, 11, 2, 2);
    });

    // Bedrock (32x32)
    createTexture('tile_bedrock', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 2, 28, 10);
      ctx.fillRect(2, 20, 28, 10);
      ctx.strokeStyle = '#475569';
      ctx.strokeRect(0.5, 0.5, 31, 31);
    });

    // 1A-1. Felsbrocken / Geröll (32x32) - Dichter massiver Fels, harmonisch ins Schacht-Erdreich eingebettet
    createTexture('tile_boulder', TILE_SIZE, TILE_SIZE, (ctx) => {
      // 1. Hintergrund-Matrix / Schachtsediment (Füllt die 32x32 Kachel vollständig, keine schwarzen Leerräume!)
      ctx.fillStyle = '#52341f'; // Warme Erdbasis analog tile_dirt
      ctx.fillRect(0, 0, 32, 32);

      // Weiche Erd- & Schachtränder
      ctx.fillStyle = '#3f2615';
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(31, 0, 1, 32);
      ctx.fillRect(0, 0, 4, 3);
      ctx.fillRect(28, 0, 4, 3);
      ctx.fillRect(0, 29, 4, 3);
      ctx.fillRect(28, 29, 4, 3);

      // Tiefere Bettung im Erdreich (Felsbett-Schattenfuge)
      ctx.fillStyle = '#26160d';
      ctx.fillRect(2, 3, 28, 26);
      ctx.fillRect(3, 2, 26, 28);

      // 2. Massiver Felskörper (Dichter Granit / Tiefenstein)
      ctx.fillStyle = '#475569';
      ctx.fillRect(3, 4, 26, 24);
      ctx.fillRect(4, 3, 24, 26);
      ctx.fillRect(5, 2, 22, 28);
      ctx.fillRect(2, 5, 28, 22);

      // Obere / linke Lichtfacette (Gesteins-Lichtkante)
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5, 4, 18, 10);
      ctx.fillRect(4, 6, 8, 12);
      ctx.fillRect(6, 3, 14, 3);

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(7, 4, 9, 3);
      ctx.fillRect(5, 7, 4, 5);

      // Untere / rechte Schattenfacette (Schwere & Masse)
      ctx.fillStyle = '#334155';
      ctx.fillRect(14, 14, 14, 13);
      ctx.fillRect(9, 20, 16, 7);
      ctx.fillRect(18, 8, 9, 8);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(16, 18, 11, 8);
      ctx.fillRect(21, 13, 6, 8);
      ctx.fillRect(8, 24, 15, 3);

      // Natürliche Gesteinsrisse & mineralische Bruchlinien
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(8, 9);
      ctx.lineTo(13, 13);
      ctx.lineTo(18, 11);
      ctx.lineTo(24, 15);
      ctx.moveTo(13, 13);
      ctx.lineTo(14, 21);
      ctx.lineTo(19, 23);
      ctx.moveTo(18, 11);
      ctx.lineTo(21, 7);
      ctx.stroke();

      // Feine Riss-Lichtkanten (Kristall-Reflexion)
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(9, 8);
      ctx.lineTo(13, 12);
      ctx.stroke();

      // Subtile Erd-Einlagerungen an den Kanten (Verbindung zum Schacht)
      ctx.fillStyle = '#5c3d28';
      ctx.fillRect(2, 11, 2, 6);
      ctx.fillRect(28, 14, 2, 5);
      ctx.fillRect(12, 27, 5, 2);
    });

    // 1A-1b. Methan-Gastasche (32x32) - Schiefergestein mit organischen Druckrissen & Gasporen
    createTexture('tile_gas', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkles, geschichtetes Schiefergestein als Basis
      ctx.fillStyle = '#252b2a';
      ctx.fillRect(0, 0, 32, 32);

      // Unregelmäßige Gesteinsschollen & Tiefenstruktur
      ctx.fillStyle = '#1c2221';
      ctx.fillRect(1, 2, 11, 9);
      ctx.fillRect(17, 4, 13, 8);
      ctx.fillRect(3, 18, 13, 11);
      ctx.fillRect(20, 21, 10, 9);

      ctx.fillStyle = '#2f3836';
      ctx.fillRect(2, 3, 7, 3);
      ctx.fillRect(19, 5, 8, 2);
      ctx.fillRect(5, 20, 6, 3);
      ctx.fillRect(22, 22, 6, 2);

      // Subtiler grünlicher Druck-Schimmer aus den Poren
      const haze = ctx.createRadialGradient(15, 16, 2, 15, 16, 13);
      haze.addColorStop(0, 'rgba(132, 204, 22, 0.28)');
      haze.addColorStop(0.6, 'rgba(77, 124, 15, 0.14)');
      haze.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, 32, 32);

      // Organische, gezackte Druckrisse (diagonal verzweigt, kein Kreuz)
      ctx.strokeStyle = '#111814';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(4, 9);
      ctx.lineTo(10, 12);
      ctx.lineTo(14, 17);
      ctx.lineTo(22, 15);
      ctx.lineTo(28, 20);
      ctx.moveTo(14, 17);
      ctx.lineTo(12, 25);
      ctx.moveTo(22, 15);
      ctx.lineTo(25, 9);
      ctx.stroke();

      // Austretendes Methan-Gas im Inneren der Spalten
      ctx.strokeStyle = '#65a30d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(5, 9.5);
      ctx.lineTo(10, 12);
      ctx.lineTo(14, 17);
      ctx.lineTo(22, 15);
      ctx.lineTo(27, 19.5);
      ctx.moveTo(14, 17);
      ctx.lineTo(12.5, 24);
      ctx.moveTo(22, 15);
      ctx.lineTo(24.5, 10);
      ctx.stroke();

      // Helle Druckkerne / eingeschlossene Gasblasen in Gesteinsporen
      const pockets = [
        { x: 10.5, y: 12, r: 2.3 },
        { x: 21.5, y: 15.2, r: 2.6 },
        { x: 14, y: 17.5, r: 1.9 },
        { x: 8, y: 23, r: 1.6 },
        { x: 24.5, y: 9.5, r: 1.4 }
      ];
      pockets.forEach(p => {
        ctx.fillStyle = '#84cc16';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9f99d';
        ctx.beginPath();
        ctx.arc(p.x - 0.4, p.y - 0.4, p.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      });

      // Feine Gesteins-Sprenkel & Kanten-Schattierung
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillRect(30, 0, 2, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(0, 0, 32, 1);
      ctx.fillRect(0, 0, 1, 32);
    });

    // 1A-2. Lava-Ader (32x32) - Glühende Magmaschicht
    createTexture('tile_lava', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkles Basalt-Bett
      ctx.fillStyle = '#180d09';
      ctx.fillRect(0, 0, 32, 32);

      // Glühendes Magma-Feld
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(2, 2, 28, 28);

      // Fließende orange Hitze-Ströme
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(10, 12, 7, 0, Math.PI * 2);
      ctx.arc(22, 18, 8, 0, Math.PI * 2);
      ctx.fill();

      // Weiß-Gelber glutheißer Kern
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(11, 12, 3.5, 0, Math.PI * 2);
      ctx.arc(22, 18, 4, 0, Math.PI * 2);
      ctx.fill();

      // Schwimmende Krusten-Schollen
      ctx.fillStyle = '#451a03';
      ctx.fillRect(4, 5, 6, 3);
      ctx.fillRect(18, 6, 7, 4);
      ctx.fillRect(12, 23, 8, 4);
    });

    // 1A-3. Versteinertes Ammonit-Fossil im Sedimentgestein (32x32)
    createTexture('tile_cache', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkles Sediment- / Kalkgestein als Matrix
      ctx.fillStyle = '#332e29';
      ctx.fillRect(0, 0, 32, 32);

      // Geschichtete Gesteinsstruktur
      ctx.fillStyle = '#292420';
      ctx.fillRect(1, 2, 14, 9);
      ctx.fillRect(18, 19, 12, 11);
      ctx.fillStyle = '#3f3831';
      ctx.fillRect(16, 2, 14, 7);
      ctx.fillRect(2, 22, 12, 8);

      // Vertiefter Abdruck / Schattenbett für das Fossil
      ctx.fillStyle = '#1b1714';
      ctx.beginPath();
      ctx.arc(16, 16, 11.2, 0, Math.PI * 2);
      ctx.fill();

      // Mineralisierte Ammonit-Spirale (äußere Schale in warmem Elfenbein / Sandgold)
      const cx = 16;
      const cy = 16;
      ctx.strokeStyle = '#d6c39c';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        const angle = t * Math.PI * 4.2 + 0.4;
        const r = 1.4 + t * 8.6;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Helles Highlight auf der Spiralkrone
      ctx.strokeStyle = '#f3e7cb';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = 6; i <= 42; i++) {
        const t = i / 44;
        const angle = t * Math.PI * 4.2 + 0.4;
        const r = 1.4 + t * 8.6;
        const px = cx + Math.cos(angle) * r - 0.5;
        const py = cy + Math.sin(angle) * r - 0.5;
        if (i === 6) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Charakteristische Kammer-Rippen entlang der äußeren Windung
      ctx.strokeStyle = '#78664d';
      ctx.lineWidth = 1;
      for (let i = 14; i <= 42; i += 4) {
        const t = i / 44;
        const angle = t * Math.PI * 4.2 + 0.4;
        const rIn = Math.max(2, 1.4 + t * 8.6 - 1.8);
        const rOut = 1.4 + t * 8.6 + 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * rIn, cy + Math.sin(angle) * rIn);
        ctx.lineTo(cx + Math.cos(angle) * rOut, cy + Math.sin(angle) * rOut);
        ctx.stroke();
      }

      // Dezente Kanten-Schattierung
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillRect(30, 0, 2, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, 0, 32, 1);
      ctx.fillRect(0, 0, 1, 32);
    });

    // 1A-3b. Trilobit-Fossil im Schiefergestein (ab 100 m Tiefe, 32x32)
    createTexture('tile_fossil_trilobite', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Schiefer als Matrix
      ctx.fillStyle = '#282d33';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#1f2429';
      ctx.fillRect(2, 2, 13, 10);
      ctx.fillRect(17, 19, 13, 10);
      ctx.fillStyle = '#333942';
      ctx.fillRect(18, 3, 11, 7);

      // Vertiefter Felsabdruck
      ctx.fillStyle = '#14181c';
      ctx.beginPath();
      ctx.ellipse(16, 16, 9.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Kopfschild (Cephalon)
      ctx.fillStyle = '#c8bda8';
      ctx.beginPath();
      ctx.arc(16, 11, 7, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ebe3d3';
      ctx.fillRect(13, 6.5, 6, 2.5);

      // Segmentierter Brustpanzer (Thorax, 5 Rippen)
      for (let i = 0; i < 5; i++) {
        const y = 12.2 + i * 2.4;
        const w = 13 - i * 1.1;
        ctx.fillStyle = i % 2 === 0 ? '#bfb39c' : '#d6ccb8';
        ctx.fillRect(16 - w / 2, y, w, 1.8);
        // Dreilappige Mittellinie
        ctx.fillStyle = '#ece5d6';
        ctx.fillRect(14, y, 4, 1.5);
      }

      // Schwanzschild (Pygidium)
      ctx.fillStyle = '#b4a790';
      ctx.beginPath();
      ctx.arc(16, 24, 3.6, 0, Math.PI, false);
      ctx.fill();

      // Feine Trennlinien der 3 Lappen
      ctx.strokeStyle = '#5c5346';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(13.5, 8); ctx.lineTo(13.8, 24);
      ctx.moveTo(18.5, 8); ctx.lineTo(18.2, 24);
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillRect(30, 0, 2, 32);
    });

    // 1A-3c. Urzeit-Bernstein im Tiefengestein (ab 320 m Tiefe, 32x32)
    createTexture('tile_fossil_amber', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Tiefes dunkles Gestein
      ctx.fillStyle = '#1f1d24';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#17151b';
      ctx.fillRect(2, 3, 12, 11);
      ctx.fillRect(19, 18, 11, 12);
      ctx.fillStyle = '#2b2833';
      ctx.fillRect(17, 2, 13, 8);

      // Warmer goldener Schimmer im Fels
      const glow = ctx.createRadialGradient(16, 16, 2, 16, 16, 13);
      glow.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 32, 32);

      // Organische Bernstein-Knolle
      const grad = ctx.createRadialGradient(13.5, 13, 1.5, 16, 16, 10);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.42, '#f59e0b');
      grad.addColorStop(0.85, '#b45309');
      grad.addColorStop(1, '#78350f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(16, 16.5, 8.8, 10.2, -0.25, 0, Math.PI * 2);
      ctx.fill();

      // Winziger dunkler Urzeit-Einschluss im Bernstein
      ctx.fillStyle = '#3b1806';
      ctx.beginPath();
      ctx.ellipse(16.5, 17, 2.4, 1.3, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(14.5, 16); ctx.lineTo(18.5, 18.2);
      ctx.moveTo(16, 15); ctx.lineTo(17, 19);
      ctx.stroke();

      // Glasiger Lichtreflex oben links
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(12.8, 12.2, 2.2, 1.2, -0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillRect(30, 0, 2, 32);
    });

    // 1A-4. Dynamit (32x32)
    createTexture('item_dynamite', 32, 32, (ctx) => {
      // Boden-Schatten
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(16, 28.5, 7.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3 gebündelte, zylindrisch schattierte Dynamitstangen (kompakt & detailliert)
      const sticks = [10, 14, 18];
      sticks.forEach((sx, idx) => {
        const sy = idx === 1 ? 11 : 12.5;
        const sh = idx === 1 ? 16 : 14.5;
        const grad = ctx.createLinearGradient(sx, sy, sx + 4, sy);
        grad.addColorStop(0, '#991b1b');
        grad.addColorStop(0.35, '#ef4444');
        grad.addColorStop(0.75, '#dc2626');
        grad.addColorStop(1, '#7f1d1d');
        ctx.fillStyle = grad;
        ctx.fillRect(sx, sy, 3.6, sh);
        // Obere Kappe
        ctx.fillStyle = '#fca5a5';
        ctx.fillRect(sx + 0.5, sy, 2.4, 1);
      });

      // Zwei dunkle Isolier-/Spannbänder mit dezentem Warnstreifen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(9.2, 16, 13.6, 2.4);
      ctx.fillRect(9.2, 22.5, 13.6, 2.4);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(10, 16.9, 12, 0.7);
      ctx.fillRect(10, 23.4, 12, 0.7);

      // Kompakter Fernzünder-Aufsatz oben mittig + kleine Antenne
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(13, 8.5, 6, 3.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(13.5, 9, 5, 1);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, 8.5);
      ctx.lineTo(19.5, 5);
      ctx.stroke();
    });

    // 1A-5. Notfall-Treibstoffkanister (32x32)
    createTexture('item_fuel_canister', 32, 32, (ctx) => {
      ctx.fillStyle = '#15803d'; // Militär-Grün / Notfall
      ctx.fillRect(7, 9, 18, 19);
      // Griff oben
      ctx.fillRect(10, 4, 12, 5);
      ctx.fillStyle = '#070a10';
      ctx.fillRect(13, 6, 6, 3);
      // Füllstand / Kreuz
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(14, 13, 4, 11);
      ctx.fillRect(10, 16, 12, 4);
    });

    // 1A-6. Reparatur-Kit (32x32)
    createTexture('item_repair_kit', 32, 32, (ctx) => {
      ctx.fillStyle = '#0284c7'; // Techniker-Blau
      ctx.fillRect(6, 8, 20, 18);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(11, 4, 10, 4);
      // Weißes Sanitäts-Kreuz
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 12, 4, 10);
      ctx.fillRect(11, 15, 10, 4);
    });

    // =======================================================
    // 1B. SCHACHT-HINTERGRUNDWÄNDE (AUSGEHÖHLTES GESTEIN MIT STRUKTUR)
    // =======================================================

    // Schacht-Hintergrund Erde (32x32)
    createTexture('tile_shaft_dirt', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkle Schacht-Basis
      ctx.fillStyle = '#1c130c';
      ctx.fillRect(0, 0, 32, 32);

      // Horizontale Sediment-Schichten
      ctx.fillStyle = '#140c06';
      ctx.fillRect(0, 7, 32, 4);
      ctx.fillRect(0, 19, 32, 5);

      ctx.fillStyle = '#261a11';
      ctx.fillRect(0, 12, 32, 3);
      ctx.fillRect(0, 26, 32, 4);

      // Meißelspuren & Abbaufacetten (Bohr- & Spitzhacken-Rillen)
      ctx.fillStyle = '#332317';
      ctx.fillRect(4, 3, 8, 3);
      ctx.fillRect(18, 5, 9, 2);
      ctx.fillRect(8, 15, 11, 3);
      ctx.fillRect(22, 21, 7, 3);
      ctx.fillRect(3, 27, 10, 2);

      ctx.fillStyle = '#0f0804';
      ctx.fillRect(4, 6, 8, 1);
      ctx.fillRect(18, 7, 9, 1);
      ctx.fillRect(8, 18, 11, 1);

      // Gesteinsgranulat & Kiesel im Hintergrund
      ctx.fillStyle = '#422e20';
      ctx.fillRect(14, 9, 2, 2);
      ctx.fillRect(27, 14, 2, 2);
      ctx.fillRect(6, 22, 2, 2);
      ctx.fillRect(19, 28, 2, 2);

      // Weiche Tiefen-Schattierung an den Rändern
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(0, 0, 2, 32);
      ctx.fillRect(30, 0, 2, 32);
    });

    // Schacht-Hintergrund Stein (32x32)
    createTexture('tile_shaft_stone', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Schiefer-Hohlraum
      ctx.fillStyle = '#151c27';
      ctx.fillRect(0, 0, 32, 32);

      // Schiefer-Bruchkanten
      ctx.fillStyle = '#0f141d';
      ctx.fillRect(0, 8, 32, 5);
      ctx.fillRect(0, 22, 32, 4);

      ctx.fillStyle = '#1f2a3a';
      ctx.fillRect(0, 14, 32, 4);
      ctx.fillRect(0, 28, 32, 3);

      // Gesteinsrisse & Abbaufacetten
      ctx.fillStyle = '#2b394e';
      ctx.fillRect(3, 3, 10, 3);
      ctx.fillRect(17, 4, 11, 2);
      ctx.fillRect(6, 17, 12, 3);
      ctx.fillRect(21, 23, 8, 3);

      ctx.fillStyle = '#090d13';
      ctx.fillRect(3, 6, 10, 1);
      ctx.fillRect(6, 20, 12, 1);

      // Mineral-Partikel
      ctx.fillStyle = '#3d4f6b';
      ctx.fillRect(15, 10, 2, 2);
      ctx.fillRect(28, 16, 2, 2);
      ctx.fillRect(4, 24, 2, 2);

      // Weicher Rand-Schatten
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(0, 0, 2, 32);
      ctx.fillRect(30, 0, 2, 32);
    });

    // Schacht-Hintergrund Granit (32x32)
    createTexture('tile_shaft_granite', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#171220';
      ctx.fillRect(0, 0, 32, 32);

      ctx.fillStyle = '#0f0c15';
      ctx.fillRect(0, 9, 32, 5);
      ctx.fillRect(0, 23, 32, 4);

      ctx.fillStyle = '#221b2f';
      ctx.fillRect(0, 15, 32, 4);

      ctx.fillStyle = '#2f2640';
      ctx.fillRect(4, 4, 10, 3);
      ctx.fillRect(18, 16, 9, 3);

      ctx.fillStyle = '#44375c';
      ctx.fillRect(12, 10, 2, 2);
      ctx.fillRect(26, 25, 2, 2);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, 2, 32);
      ctx.fillRect(30, 0, 2, 32);
    });

    // Schacht-Hintergrund Obsidian (32x32)
    createTexture('tile_shaft_obsidian', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#0d0f15';
      ctx.fillRect(0, 0, 32, 32);

      ctx.fillStyle = '#07080b';
      ctx.fillRect(0, 10, 32, 6);
      ctx.fillRect(0, 24, 32, 4);

      ctx.fillStyle = '#161924';
      ctx.fillRect(3, 4, 12, 3);
      ctx.fillRect(18, 17, 10, 3);

      ctx.fillStyle = '#3b0764';
      ctx.fillRect(14, 12, 2, 2);
      ctx.fillRect(25, 27, 2, 2);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, 2, 32);
      ctx.fillRect(30, 0, 2, 32);
    });

    // =======================================================
    // 2. INDIVIDUELLE ERZ-STRUKTUREN & MINERAL-FACETTEN
    // Jedes Erz besitzt eine radikal eigenständige Silhouette & Wuchsform:
    // Flöze, Dendriten-Adern, Knollen, Granulat, Nadeln, Säulen, Rauten,
    // Lamellen, 3D-Würfel, Igelsterne, Glasscherben und Singularitäten.
    // =======================================================

    // 1. KOHLE (Horizontale zerklüftete Sedimentflöze & Schiefer-Schichten)
    createTexture('ore_coal', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Tiefschwarze Flözschicht 1 (oben quer durch den Block)
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(1, 8);
      ctx.lineTo(9, 6);
      ctx.lineTo(18, 7);
      ctx.lineTo(25, 5);
      ctx.lineTo(31, 7);
      ctx.lineTo(31, 14);
      ctx.lineTo(24, 15);
      ctx.lineTo(17, 13);
      ctx.lineTo(8, 15);
      ctx.lineTo(1, 13);
      ctx.closePath();
      ctx.fill();

      // Tiefschwarze Flözschicht 2 (unten quer durch den Block)
      ctx.beginPath();
      ctx.moveTo(0, 19);
      ctx.lineTo(8, 18);
      ctx.lineTo(15, 20);
      ctx.lineTo(23, 18);
      ctx.lineTo(31, 20);
      ctx.lineTo(31, 26);
      ctx.lineTo(22, 27);
      ctx.lineTo(14, 25);
      ctx.lineTo(7, 27);
      ctx.lineTo(0, 25);
      ctx.closePath();
      ctx.fill();

      // Schieferungs-Spalten & Rillen (Dunkles Anthrazit)
      ctx.fillStyle = '#18181b';
      ctx.fillRect(2, 9, 27, 2);
      ctx.fillRect(1, 21, 29, 2);

      ctx.fillStyle = '#27272a';
      ctx.fillRect(3, 7, 12, 1);
      ctx.fillRect(17, 6, 11, 1);
      ctx.fillRect(4, 19, 15, 1);
      ctx.fillRect(20, 19, 9, 1);

      // Matte Bruchkanten-Reflexe
      ctx.fillStyle = '#52525b';
      ctx.globalAlpha = 0.55;
      ctx.fillRect(6, 8, 5, 1);
      ctx.fillRect(20, 7, 4, 1);
      ctx.fillRect(7, 20, 6, 1);
      ctx.globalAlpha = 1.0;
    });

    // 2. KUPFER (Verzweigte dendritische Erzadern / diagonale Wurzelverästelung)
    createTexture('ore_copper', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkles Rotbraun (Gesteinseinfassung der Ader)
      ctx.fillStyle = '#541c08';
      ctx.beginPath();
      ctx.moveTo(1, 6);
      ctx.lineTo(11, 11);
      ctx.lineTo(18, 18);
      ctx.lineTo(29, 23);
      ctx.lineTo(27, 28);
      ctx.lineTo(16, 23);
      ctx.lineTo(8, 15);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();

      // Verzweigter Nebenast nach rechts oben
      ctx.beginPath();
      ctx.moveTo(11, 11);
      ctx.lineTo(20, 7);
      ctx.lineTo(28, 4);
      ctx.lineTo(26, 8);
      ctx.lineTo(17, 13);
      ctx.closePath();
      ctx.fill();

      // Sattes Kupferorange (Fließader)
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(3, 8, 7, 3);
      ctx.fillRect(11, 12, 6, 4);
      ctx.fillRect(18, 18, 8, 3);
      ctx.fillRect(14, 8, 7, 3);
      ctx.fillRect(22, 5, 5, 2);

      // Glühende Kupfer-Glanzlichter
      ctx.fillStyle = '#fdba74';
      ctx.fillRect(4, 8, 4, 1);
      ctx.fillRect(12, 12, 4, 1);
      ctx.fillRect(20, 18, 4, 1);
      ctx.fillRect(15, 8, 4, 1);
    });

    // 3. EISEN (Wuchtige, schwere Knollen & gerundete polygonale Nuggets)
    createTexture('ore_iron', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Rostige Eisenstein-Kruste (dunkles Roteisen)
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(10, 11, 7.5, 0, Math.PI * 2);
      ctx.arc(22, 17, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Massive stahlgraue Nugget-Körper
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(9, 10, 5.5, 0, Math.PI * 2);
      ctx.arc(21, 16, 6.5, 0, Math.PI * 2);
      ctx.fill();

      // Stahl-Lichtfacetten
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(6, 7, 5, 3);
      ctx.fillRect(17, 13, 6, 3);

      // Heller metallischer Glanz
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.7;
      ctx.fillRect(7, 7, 2, 1);
      ctx.fillRect(18, 13, 3, 1);
      ctx.globalAlpha = 1.0;
    });

    // 4. ZINN (Feine Granulat-Körnung / gesprenkelte Kassiterit-Nester)
    createTexture('ore_tin', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Zwei getrennte Schwärme feiner Körnchen (keine Blöcke!)
      const dots = [
        { x: 4, y: 6 }, { x: 7, y: 4 }, { x: 11, y: 7 }, { x: 8, y: 9 },
        { x: 5, y: 12 }, { x: 10, y: 13 }, { x: 13, y: 10 }, { x: 14, y: 5 },
        { x: 18, y: 16 }, { x: 22, y: 13 }, { x: 26, y: 15 }, { x: 21, y: 19 },
        { x: 25, y: 22 }, { x: 17, y: 23 }, { x: 27, y: 19 }, { x: 20, y: 26 }
      ];

      // Dunkle Fassung jedes Korns
      ctx.fillStyle = '#334155';
      dots.forEach(d => ctx.fillRect(d.x - 1, d.y - 1, 4, 4));

      // Helles Zinn-Granulat
      ctx.fillStyle = '#cbd5e1';
      dots.forEach(d => ctx.fillRect(d.x, d.y, 2, 2));

      // Strahlende Zinn-Glimmerpunkte
      ctx.fillStyle = '#ffffff';
      dots.filter((_, idx) => idx % 2 === 0).forEach(d => ctx.fillRect(d.x, d.y, 1, 1));
    });

    // 5. SILBER (Filigrane, zackige Kristall-Nadeln & Lockensilber-Drähte)
    createTexture('ore_silver', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Schiefer-Hintergrund für spitze Nadeln
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(3, 22);
      ctx.lineTo(11, 7);
      ctx.lineTo(16, 13);
      ctx.lineTo(27, 4);
      ctx.lineTo(23, 13);
      ctx.lineTo(16, 17);
      ctx.lineTo(22, 27);
      ctx.lineTo(13, 22);
      ctx.closePath();
      ctx.fill();

      // Spitzige strahlende Silbernadeln
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      // Nadel 1 (steil nach oben links)
      ctx.moveTo(5, 20); ctx.lineTo(11, 8); ctx.lineTo(13, 14); ctx.closePath();
      // Nadel 2 (diagonal nach oben rechts)
      ctx.moveTo(13, 14); ctx.lineTo(26, 5); ctx.lineTo(21, 14); ctx.closePath();
      // Nadel 3 (nach unten rechts)
      ctx.moveTo(15, 17); ctx.lineTo(21, 26); ctx.lineTo(14, 21); ctx.closePath();
      ctx.fill();

      // Reines Silberweiß & Lichtspitzen
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 8, 2, 2);
      ctx.fillRect(25, 5, 2, 2);
      ctx.fillRect(20, 25, 2, 2);
      ctx.fillRect(14, 15, 2, 2);
    });

    // 6. GOLD (Glatte, weiche Tropfen-Nuggets mit üppigem Glanz)
    createTexture('ore_gold', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Goldocker-Kern
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(10, 11, 6.5, 0, Math.PI * 2);
      ctx.arc(21, 18, 7.5, 0, Math.PI * 2);
      ctx.arc(22, 8, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Sattes Goldgelb (organische Tropfen)
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(9, 10, 5, 0, Math.PI * 2);
      ctx.arc(20, 17, 6, 0, Math.PI * 2);
      ctx.arc(21, 7, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Warmer Goldglanz
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(7, 8, 4, 3);
      ctx.fillRect(17, 14, 5, 4);
      ctx.fillRect(20, 6, 2, 2);

      // Brillanter Glanzpunkt
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(8, 8, 2, 1);
      ctx.fillRect(18, 14, 2, 2);
    });

    // 7. SMARAGD (Aufrechte hexagonale Säulenprismen mit Dachhaube)
    createTexture('ore_emerald', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Smaragdrand
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(6, 4, 8, 18);
      ctx.fillRect(17, 8, 9, 19);

      // Leuchtender Prismenkörper
      ctx.fillStyle = '#10b981';
      ctx.fillRect(7, 6, 5, 15);
      ctx.fillRect(18, 10, 6, 16);

      // Angeschrägtes Säulendach (Hexagon-Abschluss)
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(6, 4); ctx.lineTo(10, 1); ctx.lineTo(14, 4); ctx.closePath();
      ctx.moveTo(17, 8); ctx.lineTo(21, 4); ctx.lineTo(26, 8); ctx.closePath();
      ctx.fill();

      // Kristall-Lichtkanten
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(7, 6, 1, 15);
      ctx.fillRect(18, 10, 1, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 2, 1, 1);
      ctx.fillRect(21, 5, 1, 1);
    });

    // 8. SAPHIR (Rhomboedrische Doppelspitzen & Diamantkanten)
    createTexture('ore_sapphire', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#1e3a8a';
      const drawRhombus = (cx: number, cy: number, rx: number, ry: number): void => {
        ctx.beginPath();
        ctx.moveTo(cx, cy - ry);
        ctx.lineTo(cx + rx, cy);
        ctx.lineTo(cx, cy + ry);
        ctx.lineTo(cx - rx, cy);
        ctx.closePath();
        ctx.fill();
      };
      drawRhombus(11, 12, 8, 10);
      drawRhombus(22, 18, 7, 9);

      // Strahlendes Königsblau
      ctx.fillStyle = '#2563eb';
      drawRhombus(11, 12, 6, 7);
      drawRhombus(22, 18, 5, 6);

      // Facetten-Kreuz & Lichtdreieck
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.moveTo(11, 5); ctx.lineTo(15, 12); ctx.lineTo(11, 12); ctx.closePath();
      ctx.moveTo(22, 12); ctx.lineTo(26, 18); ctx.lineTo(22, 18); ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(11, 7, 1, 2);
      ctx.fillRect(22, 14, 1, 2);
    });

    // 9. RUBIN (Tafelförmige scharfkantige Schildkristalle)
    createTexture('ore_ruby', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkelroter Umriss
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(5, 13); ctx.lineTo(15, 4); ctx.lineTo(21, 8); ctx.lineTo(14, 18); ctx.closePath();
      ctx.moveTo(12, 15); ctx.lineTo(24, 11); ctx.lineTo(28, 22); ctx.lineTo(17, 26); ctx.closePath();
      ctx.fill();

      // Blutrotes Zentrum
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(7, 13); ctx.lineTo(14, 6); ctx.lineTo(19, 9); ctx.lineTo(13, 16); ctx.closePath();
      ctx.moveTo(14, 16); ctx.lineTo(23, 13); ctx.lineTo(26, 21); ctx.lineTo(18, 24); ctx.closePath();
      ctx.fill();

      // Lichtkante & Glanz
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(8, 10, 4, 1);
      ctx.fillRect(16, 15, 5, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 6, 2, 1);
      ctx.fillRect(23, 13, 2, 1);
    });

    // 10. DIAMANT (8-zackige Kristallsterne & funkelnde Brillanten)
    createTexture('ore_diamond', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Tiefcyan Umriss
      ctx.fillStyle = '#0e7490';
      const drawStar = (cx: number, cy: number, r: number): void => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const angle = (i * Math.PI) / 4;
          const rad = (i % 2 === 0) ? r : r * 0.40;
          const px = cx + Math.cos(angle) * rad;
          const py = cy + Math.sin(angle) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawStar(11, 12, 9);
      drawStar(22, 19, 8);
      drawStar(23, 7, 5.5);

      // Brillantes Cyan
      ctx.fillStyle = '#06b6d4';
      drawStar(11, 12, 6.5);
      drawStar(22, 19, 5.5);
      drawStar(23, 7, 3.5);

      // Diamant-Reflexionen (Kristallweiß)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(10, 11, 2, 2);
      ctx.fillRect(21, 18, 2, 2);
      ctx.fillRect(22, 6, 2, 2);
    });

    // 11. TITAN (High-Tech Lamellenbänder / parallele Metallleisten)
    createTexture('ore_titanium', TILE_SIZE, TILE_SIZE, (ctx) => {
      // 3 parallele, geometrisch präzise Lamellen-Schienen mit 45°-Schrägen
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      // Leiste 1
      ctx.moveTo(3, 5); ctx.lineTo(26, 5); ctx.lineTo(29, 8); ctx.lineTo(26, 11); ctx.lineTo(3, 11); ctx.lineTo(0, 8); ctx.closePath();
      // Leiste 2
      ctx.moveTo(5, 13); ctx.lineTo(28, 13); ctx.lineTo(31, 16); ctx.lineTo(28, 19); ctx.lineTo(5, 19); ctx.lineTo(2, 16); ctx.closePath();
      // Leiste 3
      ctx.moveTo(2, 21); ctx.lineTo(25, 21); ctx.lineTo(28, 24); ctx.lineTo(25, 27); ctx.lineTo(2, 27); ctx.lineTo(-1, 24); ctx.closePath();
      ctx.fill();

      // Helles Stahl-Violett
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(5, 7, 19, 2);
      ctx.fillRect(7, 15, 19, 2);
      ctx.fillRect(4, 23, 19, 2);

      // Glänzende Lamellen-Kanten
      ctx.fillStyle = '#c7d2fe';
      ctx.fillRect(5, 6, 14, 1);
      ctx.fillRect(9, 14, 14, 1);
      ctx.fillRect(4, 22, 14, 1);
    });

    // 12. PLATIN (Isometrische 3D-Würfel & Barrenblöcke)
    createTexture('ore_platinum', TILE_SIZE, TILE_SIZE, (ctx) => {
      const drawIsoCube = (ox: number, oy: number, w: number, h: number): void => {
        // Seitenfläche rechts (dunkel)
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(ox + w, oy);
        ctx.lineTo(ox + w + 4, oy - 3);
        ctx.lineTo(ox + w + 4, oy + h - 3);
        ctx.lineTo(ox + w, oy + h);
        ctx.closePath();
        ctx.fill();

        // Deckfläche oben (strahlend)
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + 4, oy - 3);
        ctx.lineTo(ox + w + 4, oy - 3);
        ctx.lineTo(ox + w, oy);
        ctx.closePath();
        ctx.fill();

        // Vorderseite (Platin-Silber)
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ox, oy, w, h);

        // Diagonale Spiegellinie
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 2, oy + 2, w - 4, 1);
      };

      drawIsoCube(4, 8, 11, 9);
      drawIsoCube(15, 17, 12, 10);
    });

    // 13. URAN (Radiäres Nadelbündel / radioaktiver Igel-Stern)
    createTexture('ore_uranium', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Giftiges Dunkelgrün
      ctx.fillStyle = '#365314';
      ctx.beginPath();
      ctx.arc(12, 12, 8, 0, Math.PI * 2);
      ctx.arc(22, 20, 6, 0, Math.PI * 2);
      ctx.fill();

      // Nadelige Strahlen in 8 Richtungen
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(11, 2, 2, 20);
      ctx.fillRect(2, 11, 20, 2);
      ctx.fillRect(21, 13, 2, 14);
      ctx.fillRect(15, 19, 14, 2);

      // Diagonale Strahlenspitzen
      ctx.beginPath();
      ctx.moveTo(5, 5); ctx.lineTo(19, 19); ctx.lineTo(18, 20); ctx.lineTo(4, 6); ctx.closePath();
      ctx.moveTo(19, 5); ctx.lineTo(5, 19); ctx.lineTo(6, 20); ctx.lineTo(20, 6); ctx.closePath();
      ctx.fill();

      // Radioaktives Neongrün
      ctx.fillStyle = '#84cc16';
      ctx.fillRect(10, 10, 4, 4);
      ctx.fillRect(20, 18, 4, 4);

      // Giftgelber Isotopen-Kern
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(11, 11, 2, 2);
      ctx.fillRect(21, 19, 2, 2);
    });

    // 14. OBSIDIAN-EDELSTEIN (Rasiermesserscharfe Muschelbruch-Glassplitter)
    createTexture('ore_obsidian_gem', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkles Violett-Glas
      ctx.fillStyle = '#2e1065';
      ctx.beginPath();
      ctx.moveTo(4, 21); ctx.lineTo(13, 3); ctx.lineTo(19, 14); ctx.closePath();
      ctx.moveTo(13, 26); ctx.lineTo(22, 7); ctx.lineTo(28, 21); ctx.closePath();
      ctx.fill();

      // Scharfes Violett
      ctx.fillStyle = '#7e22ce';
      ctx.beginPath();
      ctx.moveTo(6, 20); ctx.lineTo(13, 6); ctx.lineTo(17, 14); ctx.closePath();
      ctx.moveTo(15, 24); ctx.lineTo(22, 10); ctx.lineTo(26, 20); ctx.closePath();
      ctx.fill();

      // Rasiermesserscharfe Lichtkanten
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(12, 6, 1, 5);
      ctx.fillRect(21, 10, 1, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(13, 5, 1, 1);
      ctx.fillRect(22, 9, 1, 1);
    });

    // 15. DUNKLE MATERIE (Kosmische Singularität & Void-Orb mit Akkretionsring)
    createTexture('ore_dark_matter', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Äußerer Gravitations-Akkretionsring (geneigte Ellipse)
      ctx.fillStyle = '#6b21a8';
      ctx.beginPath();
      ctx.ellipse(16, 16, 14, 5, -0.3, 0, Math.PI * 2);
      ctx.fill();

      // Hellere Ring-Vorderkante
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.ellipse(16, 17, 12, 3, -0.3, 0, Math.PI);
      ctx.fill();

      // Zentraler absoluter Void-Kern (Ereignishorizont)
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(16, 16, 7.5, 0, Math.PI * 2);
      ctx.fill();

      // Schwebende Quantenpartikel im Orbit
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(6, 10, 2, 2);
      ctx.fillRect(25, 20, 2, 2);
      ctx.fillRect(12, 4, 2, 2);
      ctx.fillRect(21, 26, 2, 2);

      // Blitzender Singularitäts-Kern
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(15, 15, 2, 2);
    });

    // =======================================================
    // 3. RISS-STUFEN (1 bis 4)
    // =======================================================
    for (let stage = 1; stage <= 4; stage++) {
      createTexture(`crack_${stage}`, TILE_SIZE, TILE_SIZE, (ctx) => {
        const drawPaths = () => {
          ctx.beginPath();
          ctx.moveTo(16, 16);
          ctx.lineTo(8, 6);
          ctx.lineTo(4, 12);
          if (stage >= 2) {
            ctx.moveTo(16, 16);
            ctx.lineTo(24, 8);
            ctx.lineTo(28, 16);
          }
          if (stage >= 3) {
            ctx.moveTo(16, 16);
            ctx.lineTo(12, 26);
            ctx.lineTo(6, 28);
            ctx.moveTo(16, 16);
            ctx.lineTo(22, 24);
          }
          if (stage >= 4) {
            ctx.moveTo(22, 24);
            ctx.lineTo(28, 28);
            ctx.moveTo(8, 6);
            ctx.lineTo(2, 2);
            ctx.moveTo(24, 8);
            ctx.lineTo(30, 2);
          }
          ctx.stroke();
        };

        // Reiner tiefer Risskern ohne weiße Ränder
        ctx.strokeStyle = '#05070d';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        drawPaths();
      });
    }

}