import { ORE_COLORS, ORE_FILL_COLORS } from '../ui/IconHelper.js';

/**
 * AssetLoader.js
 * Clean Material Design Ästhetik:
 * Moderne, aufgeräumte Farbpaletten, matte Oberflächen, reduzierte Akzente
 * und klare Formen (weder grelles Neon noch grobes Retro).
 */

export class AssetLoader {
  static generateTextures(scene) {
    const TILE_SIZE = 32;

    const createTexture = (key, width, height, drawFn) => {
      if (scene.textures.exists(key)) {
        scene.textures.remove(key);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      drawFn(ctx, width, height);
      scene.textures.addCanvas(key, canvas);
    };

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

    // 1A-1b. Methan-Gastasche (32x32) - Schiefergestein mit gelbgrünen Druckspalten
    createTexture('tile_gas', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#242b29';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#1b2220';
      ctx.fillRect(2, 3, 12, 10);
      ctx.fillRect(18, 17, 11, 11);
      // Gelbgrüne Gas-Spalten & Blasen
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(6, 13, 20, 4);
      ctx.fillRect(13, 6, 4, 18);
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(8, 14, 16, 2);
      ctx.fillRect(14, 8, 2, 14);
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(14, 14, 3, 2);
      ctx.fillRect(21, 9, 2, 2);
      ctx.fillRect(8, 22, 2, 2);
      // Kanten-Schattierung
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 30, 32, 2);
      ctx.fillRect(30, 0, 2, 32);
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

    // 1A-3. Verlassene Expeditions-Kapsel / Schatz-Wrack (32x32)
    createTexture('tile_cache', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Gesteinsrand
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, 32, 32);

      // Titan-Panzerkiste
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, 4, 26, 24);

      // Goldener/Gelber Behälter-Kern
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(6, 7, 20, 18);

      // Warnstreifen (Hazard Stripes)
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(7, 7); ctx.lineTo(12, 7); ctx.lineTo(7, 12); ctx.fill();
      ctx.moveTo(14, 7); ctx.lineTo(19, 7); ctx.lineTo(7, 19); ctx.lineTo(7, 14); ctx.fill();
      ctx.moveTo(21, 7); ctx.lineTo(26, 7); ctx.lineTo(7, 25); ctx.lineTo(7, 21); ctx.fill();
      ctx.moveTo(26, 12); ctx.lineTo(26, 17); ctx.lineTo(14, 25); ctx.lineTo(9, 25); ctx.fill();

      // Zentrales Schloss / Datenmodul (Cyan leuchtend)
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(13, 13, 6, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(15, 15, 2, 2);

      // Rahmen-Kontur
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(3.5, 4.5, 25, 23);
    });

    // 1A-4. Dynamit (32x32)
    createTexture('item_dynamite', 32, 32, (ctx) => {
      // Rote Dynamitstangen
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(8, 8, 16, 18);
      // Haltebänder & Warnstreifen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(7, 12, 18, 3);
      ctx.fillRect(7, 20, 18, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(9, 13, 14, 1);
      ctx.fillRect(9, 21, 14, 1);
      // Zündschnur
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(16, 8);
      ctx.quadraticCurveTo(18, 3, 23, 4);
      ctx.stroke();
      // Funke
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(23, 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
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
      const drawRhombus = (cx, cy, rx, ry) => {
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
      const drawStar = (cx, cy, r) => {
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
      const drawIsoCube = (ox, oy, w, h) => {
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

    const drawCrawlerChassis = (ctx, facing = 'right', trackFrame = 0) => {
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

      // B) 5 solide Stahllaufrollen im Inneren der Kette (statisch)
      const roadWheelsX = [11.5, 17.75, 24, 30.25, 36.5];
      roadWheelsX.forEach(wx => {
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

        // Achsnabe / Chrom-Zentralbolzen
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(wx, wheelCenterY, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(wx) - 0.5, 26, 1, 1);
      });

      // C) Vollständig umlaufendes Kettenband (gleichmäßig schlank 1.5px)
      const trackMidR = 3.6;

      // 1. Dunkler Kettenkörper
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, trackMidR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + trackMidR);
      ctx.arc(leftCenterX, wheelCenterY, trackMidR, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - trackMidR);
      ctx.closePath();
      ctx.stroke();

      // 2. Gehärteter Kettengliederstahl (feiner 0.9px Kern)
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(rightCenterX, wheelCenterY, trackMidR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.lineTo(leftCenterX, wheelCenterY + trackMidR);
      ctx.arc(leftCenterX, wheelCenterY, trackMidR, Math.PI * 0.5, Math.PI * 1.5);
      ctx.lineTo(rightCenterX, wheelCenterY - trackMidR);
      ctx.closePath();
      ctx.stroke();

      // D) Boden-Stege (bewegt sich wenn trackFrame sich ändert)
      ctx.fillStyle = '#475569';
      const dirMult = facing === 'left' ? -1 : 1;
      const stepOffset = ((trackFrame % 4) * 0.75 * dirMult + 3) % 3;
      for (let tx = 11 + stepOffset; tx <= 37; tx += 3) {
        ctx.fillRect(tx, 30.2, 1.8, 0.8);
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

      ctx.fillStyle = '#d97706'; // Karosserie-Hauptton
      drawBeveledBody(0);
      ctx.fill();

      ctx.fillStyle = '#f59e0b'; // Helle Frontpanzerung
      drawBeveledBody(0.8);
      ctx.fill();

      // Horizontale Dachkante
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(13, 7, 22, 1.0);

      // Unterer Karosserie-Schatten
      ctx.fillStyle = '#92400e';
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
        ctx.fillStyle = '#78350f';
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
    const TIER_DRILL_CONFIGS = {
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

    // A) BOHRER NACH RECHTS
    const drawPlayerRight = (ctx, drillF = 0, tier = 1, trackF = 0) => {
      drawCrawlerChassis(ctx, 'right', trackF);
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
      const cfg = TIER_DRILL_CONFIGS[tier] || TIER_DRILL_CONFIGS[2];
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
    const drawPlayerLeft = (ctx, drillF = 0, tier = 1, trackF = 0) => {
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
      const cfg = TIER_DRILL_CONFIGS[tier] || TIER_DRILL_CONFIGS[2];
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
    const drawPlayerDown = (ctx, drillF = 0, tier = 1, facing = 'right', trackF = 0) => {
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
      const cfg = TIER_DRILL_CONFIGS[tier] || TIER_DRILL_CONFIGS[2];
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
    const drawPlayerUp = (ctx, drillF = 0, tier = 1, facing = 'right', trackF = 0) => {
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
      const cfg = TIER_DRILL_CONFIGS[tier] || TIER_DRILL_CONFIGS[2];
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
    const drawRescueVehicle = (ctx, facing = 'left', trackFrame = 0) => {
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

    // Leere Dummy-Textur für Rückwärtskompatibilität
    createTexture('drill_rotary_cutter', 1, 1, () => {});

    // =======================================================
    // 5. GEBÄUDE (HOCHDETAILLIERTE ARCHITEKTUR AUF LABOR-NIVEAU)
    // =======================================================

    // A) HANGAR & TANK-WERKSTATT (112x72) - Schwerer Industrie-Hangar & High-Tech Servicebucht
    createTexture('building_dock', 112, 72, (ctx) => {
      // 1. Fundament & Beton-Vorfeld mit Fugen und Kanten
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 68, 112, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 64, 108, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 63, 108, 1.5);
      // Beton-Dehnungsfugen & Schmutzspuren
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(24, 64, 1, 5);
      ctx.fillRect(56, 64, 1, 5);
      ctx.fillRect(88, 64, 1, 5);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(44, 65, 24, 2); // Reifen-/Ölspuren am Hallentor

      // 2. Industrie-Stahlhalle & Trapezblech-Fassade
      ctx.fillStyle = '#0f172a'; // Hallen-Außenkontur
      ctx.fillRect(6, 12, 100, 52);
      ctx.fillStyle = '#1e293b'; // Stahlblech-Hauptton
      ctx.fillRect(7, 13, 98, 50);

      // Vertikale Trapezblech-Sicken / Rillen
      for (let x = 8; x < 104; x += 3) {
        ctx.fillStyle = '#172033';
        ctx.fillRect(x, 14, 1, 49);
        ctx.fillStyle = '#293548';
        ctx.fillRect(x + 1, 14, 1, 49);
      }

      // Eckpfeiler aus Doppel-T-Trägern mit Nieten
      const pillars = [6, 102];
      pillars.forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 12, 4, 52);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 12, 2, 52);
        // Nieten
        ctx.fillStyle = '#94a3b8';
        for (let py = 15; py < 62; py += 8) {
          ctx.fillRect(px + 1.5, py, 1, 1);
        }
      });

      // 3. Dachkonstruktion & Attika mit Blitzleuchte und Klimagerät
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 8, 104, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(5, 9, 102, 3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5, 8, 102, 1);

      // Dach-Klimagerät / Belüftung (Links)
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 2, 18, 7);
      ctx.fillStyle = '#475569';
      ctx.fillRect(17, 3, 16, 5);
      ctx.fillStyle = '#0f172a'; // Lüftungsgitter
      for (let lx = 19; lx < 31; lx += 2) {
        ctx.fillRect(lx, 4, 1, 3);
      }

      // Gelbe Sicherheits-Rundumleuchte (Dachmitte)
      ctx.fillStyle = '#475569';
      ctx.fillRect(78, 5, 4, 4);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(78.5, 3, 3, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(79.5, 3.5, 1, 1);

      // Schwerer Dachkranausleger (Rechts)
      ctx.fillStyle = '#334155';
      ctx.fillRect(48, 0, 16, 8);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(40, 1, 32, 3); // Gelber I-Träger
      ctx.fillStyle = '#d97706';
      ctx.fillRect(40, 3, 32, 1);
      // Laufkatze & Hubseil mit Haken
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(53, 3, 6, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(55.5, 7, 1, 4); // Stahlseil
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(54.5, 11, 3, 2.5); // Kranhaken

      // 4. Werkstatt-Bucht & Schwerlast-Hebebühne (Zentrum)
      // Dunkler Halleninnenraum mit Tiefenwirkung
      ctx.fillStyle = '#090d16';
      ctx.fillRect(28, 22, 56, 42);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(30, 24, 52, 40);

      // Deckenbeleuchtung (Neon-Lichtstreifen in der Werkstattdecke)
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(36, 24, 40, 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.fillRect(32, 26, 48, 12); // Lichtkegel

      // Hydraulische Scherenhebebühne
      ctx.fillStyle = '#78350f';
      ctx.fillRect(34, 56, 44, 2); // Scherenstreben im Schatten
      // Scheren-X-Gelenke
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(38, 62); ctx.lineTo(48, 56);
      ctx.moveTo(48, 62); ctx.lineTo(38, 56);
      ctx.moveTo(64, 62); ctx.lineTo(74, 56);
      ctx.moveTo(74, 62); ctx.lineTo(64, 56);
      ctx.stroke();

      // Hydraulik-Zylinder (Glänzendes Chrom)
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(54, 57, 4, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(53, 61, 6, 2);

      // Gelbe Riffelblech-Trägerplattform
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(33, 54, 46, 3.5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(33, 54, 46, 1);
      ctx.fillStyle = '#b45309';
      for (let rx = 35; rx < 78; rx += 4) {
        ctx.fillRect(rx, 55, 2, 1);
      }

      // 5. Tanksäule mit Display, Schlauch & Tankgalgen (Links: x=9..27)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(10, 30, 16, 34);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11, 31, 14, 32);
      // Edelstahl-Frontblende
      ctx.fillStyle = '#334155';
      ctx.fillRect(12, 33, 12, 15);
      // Digitales Flow-Meter & Preis-Display
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(13, 35, 10, 6);
      ctx.fillStyle = '#10b981'; // Grüne LED Ziffern
      ctx.fillRect(14, 36, 8, 2);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(15, 39, 6, 1);

      // Not-Aus-Schalter (Rot)
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(15, 45, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Pumpensockel & Zapfhahn-Aufnahme
      ctx.fillStyle = '#475569';
      ctx.fillRect(12, 50, 12, 13);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(13, 52, 4, 8);

      // Flexibler Kerosinschlauch (Neongrün ummantelt)
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(21, 52);
      ctx.bezierCurveTo(26, 54, 23, 62, 27, 63);
      ctx.stroke();
      // Zapfpistole aus Messing/Chrom
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(26, 61, 3, 2);

      // 6. Diagnose-Computer, Werkzeugwand & Monitor (Rechts: x=85..103)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(85, 30, 18, 34);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(86, 31, 16, 32);

      // Telemetrie-Monitor (High-Tech Cyan)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(88, 33, 12, 9);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(89, 34, 10, 7);
      // Oszilloskop-Kurve / Diagnosegitter
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(90, 36, 8, 1);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(92, 35, 2, 3);

      // Roter Werkzeug-Rollwagen (4 Schubladen mit Chromgriffen)
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(88, 44, 12, 17);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(89, 45, 10, 15);
      for (let dy = 47; dy < 59; dy += 3) {
        ctx.fillStyle = '#7f1d1d';
        ctx.fillRect(90, dy, 8, 1);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(92, dy - 0.5, 4, 0.8); // Griff
      }

      // Feuerlöscher an der Wand
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(85.5, 48, 2, 7);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(85, 47, 3, 1.5);

      // 7. Gelb-Schwarze Sicherheits-Warnschraffur am Hallentor-Sturz
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(28, 19, 56, 4);
      for (let x = 29; x < 83; x += 6) {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(x, 23);
        ctx.lineTo(x + 3, 19);
        ctx.lineTo(x + 5, 19);
        ctx.lineTo(x + 2, 23);
        ctx.closePath();
        ctx.fill();
      }
    });

    // A1) STARTER-HANGAR TIER 1 (64x42) - Kompakte High-End Service- & Montagebucht
    createTexture('building_dock_t1', 64, 42, (ctx) => {
      // 1. Fundament & Betonboden mit Kanten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 39, 64, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 37, 60, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 36, 60, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
      ctx.fillRect(22, 37, 20, 2);

      // 2. Industrie-Stahlhalle & Trapezblech-Fassade
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 9, 56, 28);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 10, 54, 26);

      // Vertikale Profilsicken
      for (let x = 6; x < 58; x += 3) {
        ctx.fillStyle = '#172033';
        ctx.fillRect(x, 10, 1, 26);
        ctx.fillStyle = '#293548';
        ctx.fillRect(x + 1, 10, 1, 26);
      }

      // Eckpfeiler mit Nieten
      [4, 56].forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 9, 4, 28);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 9, 2, 28);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px + 1.5, 13, 1, 1);
        ctx.fillRect(px + 1.5, 22, 1, 1);
        ctx.fillRect(px + 1.5, 31, 1, 1);
      });

      // Dachrahmen & Attika
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(3, 7, 58, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 7, 56, 2);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(4, 6.5, 56, 1);

      // Dach-Lüftungseinheit links oben
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 3, 10, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(11, 4, 8, 3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(13, 4.5, 1, 2);
      ctx.fillRect(16, 4.5, 1, 2);

      // 3. Halleninnenraum mit Beleuchtung
      ctx.fillStyle = '#090d16';
      ctx.fillRect(18, 14, 28, 23);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(19, 15, 26, 21);

      // Decken-Lichtstreifen & Kegel
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(22, 15, 20, 1.5);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fillRect(20, 16.5, 24, 8);

      // Mini-Hebebühne mit Scherenstreben
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(24, 35); ctx.lineTo(30, 30);
      ctx.moveTo(30, 35); ctx.lineTo(24, 30);
      ctx.moveTo(34, 35); ctx.lineTo(40, 30);
      ctx.moveTo(40, 35); ctx.lineTo(34, 30);
      ctx.stroke();
      // Hebebühnen-Plattform
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(22, 29, 20, 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(22, 29, 20, 0.8);

      // Gelb-schwarze Warnschraffur über dem Tor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 12, 28, 2.5);
      for (let x = 19; x < 45; x += 4) {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(x, 14.5);
        ctx.lineTo(x + 2, 12);
        ctx.lineTo(x + 3.5, 12);
        ctx.lineTo(x + 1.5, 14.5);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Kompakte Tanksäule links (x=6..16)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(6, 20, 10, 17);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(7, 21, 8, 15);
      ctx.fillStyle = '#334155';
      ctx.fillRect(8, 22, 6, 6);
      // LED-Display
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8.5, 23, 5, 3);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(9, 24, 4, 1);
      // Tankschlauch & Stütze
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(13, 29);
      ctx.bezierCurveTo(16, 30, 15, 34, 18, 35);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(17, 34, 2, 1.5);

      // 5. High-Tech Diagnosemonitor & Werkzeugschrank rechts (x=48..56)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(48, 20, 9, 17);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(49, 21, 7, 15);
      // Cyan-Screen
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(50, 22, 5, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(51, 23, 3, 1);
      // Roter Werkzeugkasten
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(50, 28, 5, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(51, 30, 3, 0.6);
      ctx.fillRect(51, 32, 3, 0.6);
      ctx.fillRect(51, 34, 3, 0.6);
    });

    // A2) INTERMEDIATE-HANGAR TIER 2-3 (88x56) - Solide Metallbau-Werkstatthalle
    createTexture('building_dock_t2', 88, 56, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 51, 84, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 49, 80, 3);

      // Fassade aus dunkelgrauem Trapezblech
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 12, 72, 38);
      for (let x = 10; x < 78; x += 4) {
        ctx.fillStyle = '#111827';
        ctx.fillRect(x, 13, 1.5, 36);
        ctx.fillStyle = '#334155';
        ctx.fillRect(x + 1.5, 13, 1.5, 36);
      }

      // Dachrahmen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 9, 76, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 8, 76, 1.5);

      // Sektionaltor mit Gelb/Schwarz-Streifen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(20, 18, 36, 32);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(20, 18, 36, 3);
      ctx.fillStyle = '#0f172a';
      for (let sx = 20; sx < 56; sx += 6) {
        ctx.fillRect(sx, 18, 3, 3);
      }
      ctx.fillStyle = '#334155';
      for (let ry = 23; ry < 48; ry += 5) {
        ctx.fillRect(22, ry, 32, 1);
      }

      // Zapfsäule & Tankstand links (x=10..22, y=28..50)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(10, 28, 12, 22);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(11, 29, 10, 20);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(13, 32, 6, 4);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(14, 33, 4, 2);

      // Schwenkbarer Reparaturarm-Sockel rechts auf dem Dach (x=72, y=6)
      ctx.fillStyle = '#334155';
      ctx.fillRect(68, 5, 8, 4);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(70, 2, 4, 4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(71, 0, 2, 3);

      // Lüfterkasten auf dem Dach (Mitte-Links)
      ctx.fillStyle = '#475569';
      ctx.fillRect(34, 4, 12, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(36, 5, 8, 3);
    });

    // B) ERZ-BÖRSE & ROHSTOFF-LAGERHALLE (100x68) - Schweres Logistik- & Güterdepot
    createTexture('building_market', 100, 68, (ctx) => {
      // 1. Schweres Beton-Laderampen-Fundament mit Dehnungsfugen & Anfahrschutz
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 64, 100, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 60, 96, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 59, 96, 2);
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 58, 96, 1.5);

      // Beton-Fugen & Gummipuffer an der Laderampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(20, 60, 1, 5);
      ctx.fillRect(50, 60, 1, 5);
      ctx.fillRect(80, 60, 1, 5);
      // Gummipuffer links & rechts am Tor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 56, 4, 5);
      ctx.fillRect(78, 56, 4, 5);

      // 2. Lagerhallen-Korpus aus robustem Industrie-Trapezblech
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 10, 88, 50);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(7, 11, 86, 48);

      // Vertikale Trapezblech-Sicken / Profilrillen
      for (let x = 8; x < 92; x += 3.5) {
        ctx.fillStyle = '#151f2e';
        ctx.fillRect(x, 12, 1, 46);
        ctx.fillStyle = '#2d3b4e';
        ctx.fillRect(x + 1, 12, 1, 46);
      }

      // Stahlbau-Eckstützen (I-Träger) mit Nieten
      const warehousePillars = [6, 90];
      warehousePillars.forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 10, 4, 50);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 10, 2, 50);
        ctx.fillStyle = '#94a3b8';
        for (let py = 14; py < 58; py += 7) {
          ctx.fillRect(px + 1.5, py, 1, 1);
        }
      });

      // 3. Auskragendes Vordach mit Entwässerungsrinne & Dachlüftern
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 7, 92, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(5, 8, 90, 2);
      ctx.fillStyle = '#475569';
      ctx.fillRect(5, 7, 90, 1);

      // 2 rotierende Industrie-Dachlüfter / Turbinenhauben
      const ventsX = [22, 74];
      ventsX.forEach(vx => {
        ctx.fillStyle = '#475569';
        ctx.fillRect(vx, 2, 6, 6);
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(vx + 3, 2, 4, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(vx + 1, 4, 4, 1.5);
      });

      // Kranbahnträger-Überstand (I-Träger Mitte Dach)
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(45, 3, 10, 3);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(45, 5, 10, 1);

      // 4. Großes offenes Laderampen-Rolltor (Zentrum: x=22..78, y=18..60)
      // Tiefschwarzer Hallen-Innenraum mit Tiefenwirkung
      ctx.fillStyle = '#070a11';
      ctx.fillRect(22, 18, 56, 42);
      ctx.fillStyle = '#0d131f';
      ctx.fillRect(24, 20, 52, 40);

      // Schwerlast-Hochregale im Hallen-Hintergrund
      ctx.fillStyle = '#1e293b';
      // Vertikale Regalpfosten
      ctx.fillRect(27, 24, 2, 34);
      ctx.fillRect(48, 24, 2, 34);
      ctx.fillRect(71, 24, 2, 34);
      // Horizontale Regalböden (Orange Industrie-Träger)
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(27, 33, 46, 2);
      ctx.fillRect(27, 44, 46, 2);

      // Gelagerte Güter im Regal:
      // Ebene 1: Fässer / Industriebehälter
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(31, 27, 5, 6);
      ctx.fillRect(37, 27, 5, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(32, 28, 3, 1);
      // Ebene 2: Frachtkisten & Kerosinfässer
      ctx.fillStyle = '#78350f';
      ctx.fillRect(52, 27, 8, 6);
      ctx.fillRect(31, 38, 7, 6);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(40, 38, 6, 6);

      // Aufgerolltes Industrie-Sektionaltor oben (Lamellenpanzer)
      ctx.fillStyle = '#334155';
      ctx.fillRect(23, 18, 54, 7);
      ctx.fillStyle = '#475569';
      for (let ly = 19; ly < 25; ly += 2) {
        ctx.fillRect(23, ly, 54, 1);
      }
      // Kettenzug-Getriebe links am Tor
      ctx.fillStyle = '#64748b';
      ctx.fillRect(23, 23, 2.5, 6);

      // Gelb-schwarze Warnmarkierung am Torsturz & Torpfosten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(21, 16, 58, 3);
      for (let x = 22; x < 78; x += 6) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x, 19);
        ctx.lineTo(x + 3, 16);
        ctx.lineTo(x + 5, 16);
        ctx.lineTo(x + 2, 19);
        ctx.closePath();
        ctx.fill();
      }

      // Hallen-Lichtkegel über dem Ladebereich
      ctx.fillStyle = 'rgba(254, 240, 138, 0.12)';
      ctx.beginPath();
      ctx.moveTo(50, 19);
      ctx.lineTo(24, 60);
      ctx.lineTo(76, 60);
      ctx.closePath();
      ctx.fill();

      // 5. Paletten, Erzkisten & Mineralien auf der Laderampe
      // A) Linke Palette: Massives Rohgold & Erzbrocken
      ctx.fillStyle = '#52280d'; // Holzpalette
      ctx.fillRect(8, 54, 16, 4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(8, 55, 16, 1.5);
      // Schwere Holzkiste mit Stahlbandagen
      ctx.fillStyle = '#92400e';
      ctx.fillRect(9, 40, 14, 14);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1;
      ctx.strokeRect(9, 40, 14, 14);
      // Goldbarren & funkelndes Erz
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(11, 41, 10, 5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(12, 42, 5, 2.5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(13, 42.5, 3, 1);

      // B) Rechte Palette: Titanbehälter mit Diamanten & Smaragden
      ctx.fillStyle = '#52280d';
      ctx.fillRect(76, 54, 16, 4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(76, 55, 16, 1.5);
      // Container
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(77, 40, 14, 14);
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1;
      ctx.strokeRect(77, 40, 14, 14);
      // Diamant- & Kristallspitzen
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(79, 41, 10, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(80, 42, 8, 4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(82, 43, 4, 2);

      // C) Handhubwagen (Pallet Jack) in Sicherheitsgelb in der Tormitte
      // Lenkdeichsel & Griff
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(49, 46, 1.5, 9);
      ctx.fillRect(47, 45, 5, 1.5); // T-Griff
      // Hydraulik-Pumpenkörper
      ctx.fillStyle = '#d97706';
      ctx.fillRect(48, 53, 3.5, 4);
      // Gelbe Hubgabeln (unter Palette)
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(51, 55, 12, 2.5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(51, 55, 12, 1);
      // Lenkrollen unten
      ctx.fillStyle = '#090d16';
      ctx.fillRect(48, 57, 3, 2);
      ctx.fillRect(61, 57, 2, 2);

      // Gestapelte Erzsäcke auf der Hubwagengabel
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(57, 52, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(56, 50, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // B1) STARTER-ERZBÖRSE / RAFFINERIE TIER 1 (56x40) - Rustikaler Schmelzofen & Schürfer-Stand
    createTexture('building_market_t1', 56, 40, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 36, 52, 4);

      // Gemauerter Schmelzofen rechts
      ctx.fillStyle = '#475569';
      ctx.fillRect(34, 14, 18, 23);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(35, 15, 16, 21);
      // Schornstein
      ctx.fillStyle = '#334155';
      ctx.fillRect(40, 4, 6, 10);
      ctx.fillStyle = '#475569';
      ctx.fillRect(39, 3, 8, 2);

      // Glühender Ofenschlund
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(38, 23, 10, 11);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(39, 25, 8, 8);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(41, 27, 4, 4);

      // Verkaufsstand links mit Holztheke & Sonnensegel
      ctx.fillStyle = '#78350f';
      ctx.fillRect(6, 22, 24, 15);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(5, 21, 26, 2.5);

      // Gestreiftes Stoffdach (Rot-Weiß)
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = (i % 2 === 0) ? '#dc2626' : '#f8fafc';
        ctx.fillRect(4 + i * 4.5, 11, 4.5, 4);
      }
      ctx.fillStyle = '#78350f';
      ctx.fillRect(5, 15, 2, 7);

      // Waage & Preistafel
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(10, 18, 5, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(18, 14, 8, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(19, 16, 6, 2);
    });

    // B2-MID) INTERMEDIATE-ERZBÖRSE TIER 2 (78x54) - Massives Handels- & Schmelzhaus
    createTexture('building_market_t2', 78, 54, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 49, 74, 5);

      // Ziegelstein-Korpus
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(6, 14, 66, 36);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(8, 15, 62, 34);

      // Kupferschornstein
      ctx.fillStyle = '#b45309';
      ctx.fillRect(52, 6, 8, 12);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(50, 4, 12, 3);

      // Verglastes Schmelzfeuer
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(48, 24, 16, 16);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(50, 26, 12, 12);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(53, 29, 6, 6);

      // Börsen-Schalterfenster links
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(14, 20, 26, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, 22, 22, 14);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(18, 37, 18, 3);
    });

    // B2) ROHSTOFF- & WAREN-DEPOT (92x70) - Hochregallager & Schwergut-Containerterminal
    createTexture('building_depot', 92, 70, (ctx) => {
      // 1. Schweres Beton-Fundament mit Laderampe & Dehnungsfugen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 65, 92, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 61, 88, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 60, 88, 1.5);

      // Anfahrschutz-Puffer an der Rampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(10, 61, 3, 5);
      ctx.fillRect(44, 61, 3, 5);
      ctx.fillRect(80, 61, 3, 5);

      // 2. Lager-Hauptgebäude (Stahlkonstruktion)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 12, 84, 49);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 13, 82, 47);

      // Vertikale Profilrippen auf der Fassade
      for (let x = 6; x < 86; x += 3.5) {
        ctx.fillStyle = '#162032';
        ctx.fillRect(x, 14, 1, 45);
        ctx.fillStyle = '#26354a';
        ctx.fillRect(x + 1, 14, 1, 45);
      }

      // Stahlbau-Eckpfeiler
      const cornerPillars = [4, 84];
      cornerPillars.forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 12, 4, 49);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 12, 2, 49);
      });

      // 3. Fracht-Sektionaltor links (x=10..46, y=26..61)
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(10, 26, 36, 35);
      // Innenbeleuchtung / Regale im Hintergrund
      ctx.fillStyle = '#111827';
      ctx.fillRect(11, 27, 34, 33);
      // Glimmende Innenlampe
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.beginPath();
      ctx.moveTo(28, 27);
      ctx.lineTo(12, 60);
      ctx.lineTo(44, 60);
      ctx.closePath();
      ctx.fill();

      // Palette mit Kisten im Torbereich
      ctx.fillStyle = '#78350f';
      ctx.fillRect(14, 56, 12, 3);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(15, 48, 10, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, 49, 8, 2);

      // Zweite Kiste (Erz-Behälter)
      ctx.fillStyle = '#92400e';
      ctx.fillRect(28, 51, 12, 8);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(29, 52, 10, 2);

      // Aufgerolltes Rolltor oben mit Lamellen
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 26, 36, 6);
      ctx.fillStyle = '#475569';
      for (let ly = 27; ly < 32; ly += 1.5) {
        ctx.fillRect(10, ly, 36, 0.8);
      }

      // Gelb-schwarze Warnstreifen über dem Tor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(9, 23, 38, 3);
      for (let wx = 10; wx < 46; wx += 5) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(wx, 26);
        ctx.lineTo(wx + 2.5, 23);
        ctx.lineTo(wx + 4.5, 23);
        ctx.lineTo(wx + 2, 26);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Rechts: Gestapelte Schwerlast-Seefracht-Container (x=50..82)
      // Unterer Container (Blau / Cyan für Mineralien)
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(50, 41, 32, 19);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(51, 42, 30, 17);
      for (let cx = 53; cx < 80; cx += 3) {
        ctx.fillStyle = '#075985';
        ctx.fillRect(cx, 43, 1, 15);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + 1, 43, 0.8, 15);
      }
      // Eckbeschläge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(50, 41, 3, 3);
      ctx.fillRect(79, 41, 3, 3);
      ctx.fillRect(50, 57, 3, 3);
      ctx.fillRect(79, 57, 3, 3);

      // Oberer Container (Orange / Bernstein für Legierungen)
      ctx.fillStyle = '#b45309';
      ctx.fillRect(52, 21, 30, 19);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(53, 22, 28, 17);
      for (let cx = 55; cx < 80; cx += 3) {
        ctx.fillStyle = '#92400e';
        ctx.fillRect(cx, 23, 1, 15);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(cx + 1, 23, 0.8, 15);
      }
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(52, 21, 3, 3);
      ctx.fillRect(79, 21, 3, 3);
      ctx.fillRect(52, 37, 3, 3);
      ctx.fillRect(79, 37, 3, 3);

      // 5. Dachkonstruktion mit Deckenkran-Laufkatze & Entlüftung
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 9, 88, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, 10, 86, 2);

      // Dach-Kranbahn (Gelber I-Träger mit Seilzug)
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(20, 5, 30, 4);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(20, 8, 30, 1);
      // Laufkatze mit Lastseil & Magnetkralle
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(32, 3, 7, 5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(35, 8, 1, 6);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(33, 14, 5, 3);

      // Funk- & Logistik-Antenne links auf dem Dach
      ctx.fillStyle = '#475569';
      ctx.fillRect(7, 2, 2, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(6, 1, 4, 1.5);
      // Rote Status-Blinkleuchte
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(7.5, 0, 1, 1);

      // 6. Signalleiste & Container-Kennung über dem Tor
      ctx.fillStyle = '#090d16';
      ctx.fillRect(12, 14, 32, 7);
      ctx.fillStyle = '#0284c7';
      ctx.strokeRect(12, 14, 32, 7);
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(14, 16, 28, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, 17, 6, 1);
      ctx.fillRect(24, 17, 6, 1);
      ctx.fillRect(32, 17, 8, 1);
    });

    // B2-T1) STARTER-DEPOT TIER 1 (56x40) - Kompaktes High-End Logistik-Terminal
    createTexture('building_depot_t1', 56, 40, (ctx) => {
      // 1. Beton-Fundament mit Laderampe & Dehnungsfuge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 37, 56, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 35, 52, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 34, 52, 1);
      // Anfahrschutz-Puffer
      ctx.fillStyle = '#090d16';
      ctx.fillRect(6, 35, 2, 3);
      ctx.fillRect(26, 35, 2, 3);
      ctx.fillRect(48, 35, 2, 3);

      // 2. Lagerhallen-Hauptkörper (Stahlkonstruktion)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 8, 48, 27);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 9, 46, 25);

      // Vertikale Profilrippen
      for (let x = 6; x < 50; x += 3) {
        ctx.fillStyle = '#162032';
        ctx.fillRect(x, 10, 1, 24);
        ctx.fillStyle = '#26354a';
        ctx.fillRect(x + 1, 10, 1, 24);
      }

      // Stahlbau-Eckpfeiler
      [4, 48].forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 8, 4, 27);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 8, 2, 27);
      });

      // Dachabschluss & Attika
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 6, 52, 3);
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, 7, 50, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(3, 6, 50, 0.8);

      // Funk-/Logistikantenne auf dem Dach
      ctx.fillStyle = '#475569';
      ctx.fillRect(8, 1, 1.5, 5);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(7.5, 0, 2.5, 1);

      // 3. Sektional-Rolltor links (offen mit Innenraumbeleuchtung & Palette)
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(8, 15, 22, 20);
      ctx.fillStyle = '#111827';
      ctx.fillRect(9, 16, 20, 19);
      // Glimmender Lichtkegel
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.beginPath();
      ctx.moveTo(19, 16);
      ctx.lineTo(9, 35);
      ctx.lineTo(29, 35);
      ctx.closePath();
      ctx.fill();

      // Palette & Erzbox im Tor
      ctx.fillStyle = '#78350f';
      ctx.fillRect(11, 32, 8, 2);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(12, 27, 6, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(13, 28, 4, 1);

      // Warnstreifen über dem Tor
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 13, 22, 2);
      for (let wx = 8; wx < 30; wx += 4) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(wx, 15);
        ctx.lineTo(wx + 1.5, 13);
        ctx.lineTo(wx + 2.5, 13);
        ctx.lineTo(wx + 1, 15);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Kompakter Frachtcontainer rechts (x=33..50, y=17..35)
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(33, 17, 17, 18);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(34, 18, 15, 16);
      for (let cx = 35; cx < 48; cx += 2.5) {
        ctx.fillStyle = '#075985';
        ctx.fillRect(cx, 19, 0.8, 14);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cx + 0.8, 19, 0.6, 14);
      }
      // Eckbeschläge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(33, 17, 2, 2);
      ctx.fillRect(48, 17, 2, 2);
      ctx.fillRect(33, 33, 2, 2);
      ctx.fillRect(48, 33, 2, 2);

      // Signalleiste über dem Tor
      ctx.fillStyle = '#090d16';
      ctx.fillRect(10, 9, 18, 3.5);
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(11, 10, 16, 1.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(12, 10.5, 4, 0.6);
      ctx.fillRect(18, 10.5, 4, 0.6);
    });

    // B2-T2) INTERMEDIATE-DEPOT TIER 2-3 (74x54) - Solide Lagerhalle mit Laderampe
    createTexture('building_depot_t2', 74, 54, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 49, 70, 5);

      // Mauerwerk & Stahlblech
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 14, 62, 36);
      ctx.fillStyle = '#475569';
      ctx.fillRect(8, 15, 58, 34);

      // Rolltor Mitte
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(18, 22, 26, 28);
      ctx.fillStyle = '#64748b';
      for (let y = 24; y < 48; y += 4) {
        ctx.fillRect(20, y, 22, 1.5);
      }

      // Laderampe & Kisten rechts
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(48, 36, 18, 14);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(50, 26, 12, 10);

      // Dach mit Oberlicht
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 10, 66, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(24, 7, 16, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(26, 8, 12, 1.5);
    });

    // B2-T3) ADVANCED-DEPOT TIER 4-5 (84x62) - Modernes Logistikterminal mit Kranbahn & Hochregalen
    createTexture('building_depot_t3', 84, 62, (ctx) => {
      // 1. Beton-Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 58, 84, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 54, 80, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 53, 80, 1.5);

      // Puffer an der Rampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(8, 54, 3, 5);
      ctx.fillRect(38, 54, 3, 5);
      ctx.fillRect(72, 54, 3, 5);

      // 2. Haupthalle
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 14, 76, 40);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 15, 74, 38);

      // Vertikale Profilrippen
      for (let x = 6; x < 78; x += 3.5) {
        ctx.fillStyle = '#162032';
        ctx.fillRect(x, 16, 1, 36);
        ctx.fillStyle = '#26354a';
        ctx.fillRect(x + 1, 16, 1, 36);
      }

      // Eckpfeiler
      [4, 76].forEach(px => {
        ctx.fillStyle = '#334155';
        ctx.fillRect(px, 14, 4, 40);
        ctx.fillStyle = '#475569';
        ctx.fillRect(px + 1, 14, 2, 40);
      });

      // 3. Dach mit Kran-Ausleger oben
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 10, 80, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 9, 80, 1.5);

      // Kranbahn & Katze oben
      ctx.fillStyle = '#eab308';
      ctx.fillRect(18, 5, 48, 3);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(18, 8, 48, 1);
      // Laufkatze & Haken
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(36, 4, 8, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(39, 9, 2, 4);

      // 4. Fracht-Rolltor links (offen mit Lagergut)
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(8, 24, 32, 30);
      ctx.fillStyle = '#111827';
      ctx.fillRect(9, 25, 30, 28);
      // Glimmende Innenbeleuchtung
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.moveTo(24, 25);
      ctx.lineTo(9, 53);
      ctx.lineTo(39, 53);
      ctx.closePath();
      ctx.fill();

      // Regalkisten innen
      ctx.fillStyle = '#b45309';
      ctx.fillRect(12, 43, 8, 9);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(13, 44, 6, 7);
      ctx.fillStyle = '#475569';
      ctx.fillRect(22, 45, 7, 7);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(23, 46, 5, 5);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(14, 36, 6, 6);

      // 5. Rechtes Sektionaltor mit Warnstreifen (geschlossen)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(44, 24, 28, 30);
      ctx.fillStyle = '#334155';
      for (let y = 26; y < 52; y += 4) {
        ctx.fillRect(46, y, 24, 2);
      }
      // Status-LEDs
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(46, 22, 2, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(50, 22, 2, 2);

      // Fracht-Kennzeichnung
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(46, 16, 24, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(48, 17.5, 20, 1);
    });

    // C) FABRIK & WERKSTOFF-PRODUKTION (104x72) - Authentisches Schmelzwerk mit Abstichrinne & Gießerei
    createTexture('building_factory', 104, 72, (ctx) => {
      // 1. Schwerlast-Fundament & Riffelblech-Boden
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 68, 104, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 63, 100, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 62, 100, 1.5);

      // Verankerungsflansche mit Bolzen
      for (let ax = 6; ax < 98; ax += 16) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ax, 63, 4, 5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax + 1, 64, 2, 2);
      }

      // 2. Industrie-Halle aus anthrazitfarbenem Stahl & Klinkermauerwerk
      ctx.fillStyle = '#111827';
      ctx.fillRect(5, 16, 94, 47);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(6, 17, 92, 45);

      // Sägezahndach / Sheddach-Aufbauten oben mit Oberlichtern
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(26, 17);
      ctx.lineTo(38, 8);
      ctx.lineTo(38, 17);
      ctx.lineTo(50, 8);
      ctx.lineTo(50, 17);
      ctx.lineTo(62, 8);
      ctx.lineTo(62, 17);
      ctx.closePath();
      ctx.fill();

      // Oberlicht-Verglasung (angewinkeltes blaues Industrieglas)
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(28, 16);
      ctx.lineTo(37, 9.5);
      ctx.lineTo(37, 16);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(40, 16);
      ctx.lineTo(49, 9.5);
      ctx.lineTo(49, 16);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(52, 16);
      ctx.lineTo(61, 9.5);
      ctx.lineTo(61, 16);
      ctx.closePath();
      ctx.fill();

      // Vertikale Doppel-T-Träger (Stahlstützen)
      for (let cx = 8; cx < 96; cx += 14) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx, 17, 3, 45);
        ctx.fillStyle = '#374151';
        ctx.fillRect(cx + 0.8, 17, 1.4, 45);
      }

      // 3. Doppel-Schornsteine mit Schornsteinkronen & Wartungsleiter
      const chimneys = [12, 78];
      chimneys.forEach(cx => {
        // Schornsteinsäule
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx, 0, 14, 20);
        ctx.fillStyle = '#334155';
        ctx.fillRect(cx + 1, 0, 12, 20);

        // Flugsicherungs-Warnstreifen (Orange-Weiß-Orange)
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(cx - 1, 0, 16, 3);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cx - 1, 3, 16, 2.5);
        ctx.fillStyle = '#ea580c';
        ctx.fillRect(cx - 1, 5.5, 16, 2.5);

        // Verstärkungsbänder
        ctx.fillStyle = '#475569';
        ctx.fillRect(cx, 11, 14, 1.5);
        ctx.fillRect(cx, 16, 14, 1.5);

        // Wartungsleiter mit Schutzkorb
        ctx.fillStyle = '#64748b';
        ctx.fillRect(cx + 12, 1, 1, 19);
        for (let ly = 3; ly < 19; ly += 3) {
          ctx.fillRect(cx + 10, ly, 3, 0.8);
        }

        // Mündungsöffnung & dezente Hitzeschlieren
        ctx.fillStyle = '#090d16';
        ctx.fillRect(cx + 1.5, 0, 11, 1.5);
      });

      // 4. Industrielle Sprossenfenster im Obergeschoss (Büro / Leitstand)
      const upperWindows = [24, 66];
      upperWindows.forEach(wx => {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx - 1, 21, 14, 12);
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(wx, 22, 12, 10);
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(wx, 23, 12, 8);

        // Terminal-Beleuchtung im Leitstand
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(wx + 2, 25, 4, 3);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(wx + 7, 26, 3, 2);

        // Gittersprossen
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx + 5.5, 22, 1, 10);
        ctx.fillRect(wx, 26.5, 12, 1);
      });

      // 5. ZENTRALER SCHMELZOFEN (AUTHENTISCHER LICHTBOGENOFER MIT ABSTICH & GUSSKAMMER)
      // Massives, abgerundetes Ofengehäuse aus schwerem Gussstahl (x=36..68, y=26..62)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(36, 26, 32, 36);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(37, 27, 30, 34);
      ctx.fillStyle = '#334155';
      ctx.fillRect(38, 28, 28, 32);

      // Niethorizontale & Hitzeschild-Segmente
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(36, 36, 32, 2);
      ctx.fillRect(36, 48, 32, 2);
      for (let nx = 38; nx < 68; nx += 5) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(nx, 29, 1.2, 1.2);
        ctx.fillRect(nx, 39, 1.2, 1.2);
        ctx.fillRect(nx, 51, 1.2, 1.2);
      }

      // Hydraulischer Ofendeckel mit Elektroden-Säulen oben (Graphitelektroden)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(44, 21, 4, 6);
      ctx.fillRect(56, 21, 4, 6);
      ctx.fillStyle = '#475569';
      ctx.fillRect(45, 22, 2, 5);
      ctx.fillRect(57, 22, 2, 5);
      // Stromzuführungsschienen aus Kupfer
      ctx.fillStyle = '#b45309';
      ctx.fillRect(42, 23, 20, 2);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(42, 23, 20, 1);

      // Zwei kreisrunde Schaugläser (Inspection Portholes) mit Hitzeglut
      const portholes = [43, 57];
      portholes.forEach(px => {
        // Stahl-Schauglasfassung mit Schraubkranz
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(px, 35, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(px, 35, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Glut im Ofeninneren (feiner Farbverlauf von Rot über Orange zu Weiß)
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.arc(px, 35, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(px, 35, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(px, 35, 0.9, 0, Math.PI * 2);
        ctx.fill();
      });

      // Abstich-Öffnung & Abstichrinne (Tapping Spout)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(48, 42, 8, 4);
      ctx.fillStyle = '#78350f'; // Feuerfeste Schamottauskleidung
      ctx.fillRect(49, 43, 6, 2.5);

      // Gezielt fließender, schmaler Schmelzstrahl (kein diffuser Fleck!)
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(51, 44, 2.5, 9);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(51.5, 44.5, 1.5, 8.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(52, 45, 0.8, 6);

      // Auffangpfanne / Gießform-Kokille unter dem Strahl (x=46..58, y=53..61)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(46, 53, 12, 7);
      ctx.fillStyle = '#1e2430';
      ctx.fillRect(47, 54, 10, 5.5);

      // Flüssiges Metall in der Gießform mit Glühkruste
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(48, 55, 8, 3.5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(49, 55.5, 6, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(50.5, 56, 3, 1);

      // 6. Automatisiertes Kettenförderband nach rechts mit abkühlenden Barren
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(58, 57, 24, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(58, 57.5, 24, 4);
      // Förderrollen
      for (let rx = 60; rx < 82; rx += 4) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(rx, 58, 2, 3);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(rx, 58, 2, 1);
      }

      // Gegossene Barren auf dem Förderband:
      // 1. Barren (glüht noch rot-orange ab)
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(62, 55, 6, 3);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(63, 55.5, 4, 1.5);

      // 2. Barren (abgekühlt: Fertiger Gold-/Bronze-Barren)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(72, 55, 6, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(72.5, 55, 5, 1.2);

      // 7. Schmiede- & Hydraulikhammer links vom Ofen (x=16..30, y=36..62)
      // Führungsständer
      ctx.fillStyle = '#090d16';
      ctx.fillRect(18, 36, 12, 26);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(19, 37, 10, 24);
      // Hydraulikzylinder
      ctx.fillStyle = '#475569';
      ctx.fillRect(22, 32, 4, 8);
      ctx.fillStyle = '#cbd5e1'; // Chrom-Stange
      ctx.fillRect(23, 40, 2, 6);
      // Schlagbär / Schmiedestempel
      ctx.fillStyle = '#64748b';
      ctx.fillRect(20, 46, 8, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(20, 49, 8, 1);
      // Ambossblock
      ctx.fillStyle = '#334155';
      ctx.fillRect(18, 54, 12, 8);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(19, 54, 10, 2);

      // 8. Industriepalette mit gestapelten Barren rechts (x=84..98, y=56..62)
      // Holzpalette
      ctx.fillStyle = '#78350f';
      ctx.fillRect(84, 60, 14, 2);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(86, 61, 2, 1);
      ctx.fillRect(90, 61, 2, 1);
      ctx.fillRect(94, 61, 2, 1);

      // Gestapelte fertige Titan- & Stahlbarren
      ctx.fillStyle = '#475569';
      ctx.fillRect(85, 57, 5, 3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(85, 57, 5, 1);
      ctx.fillStyle = '#334155';
      ctx.fillRect(91, 57, 5, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(91, 57, 5, 1);
      // Zweite Lage
      ctx.fillStyle = '#64748b';
      ctx.fillRect(88, 54, 5, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(88, 54, 5, 1);

      // 9. Hochdruck-Dampf- & Gasleitungen mit Manometern und Handrädern
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 20, 92, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 20, 92, 1);

      // Gelbe Erdgas-/Brennstoffleitung
      ctx.fillStyle = '#d97706';
      ctx.fillRect(6, 23.5, 92, 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(6, 23.5, 92, 0.8);

      // Messing-Manometer mit rotem Zeiger
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(32, 22, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(32, 22, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626'; // Zeiger
      ctx.fillRect(32, 20.5, 1, 2.5);

      // Rotes Industrie-Ventilhandrad
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(74, 22, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.arc(74, 22, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });
    // Kompatibilitäts-Alias
    createTexture('building_refinery', 104, 72, (ctx) => {
      const src = scene.textures.get('building_factory').getSourceImage();
      if (src) ctx.drawImage(src, 0, 0);
    });

    // C1) STARTER-FABRIK TIER 1 (58x42) - Kompaktes High-End Schmelzwerk
    createTexture('building_factory_t1', 58, 42, (ctx) => {
      // 1. Schwerlast-Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 39, 58, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 36, 54, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 35, 54, 1);

      // Verankerungsflansche
      for (let ax = 5; ax < 55; ax += 12) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ax, 37, 2.5, 3);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax + 0.5, 37.5, 1.5, 1);
      }

      // 2. Industriehalle aus anthrazitfarbenem Stahl
      ctx.fillStyle = '#111827';
      ctx.fillRect(4, 9, 50, 27);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(5, 10, 48, 25);

      // Sheddach-Aufbauten oben mit blauem Industrieglas
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(18, 10);
      ctx.lineTo(26, 5);
      ctx.lineTo(26, 10);
      ctx.lineTo(34, 5);
      ctx.lineTo(34, 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(20, 9.5);
      ctx.lineTo(25, 6);
      ctx.lineTo(25, 9.5);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(28, 9.5);
      ctx.lineTo(33, 6);
      ctx.lineTo(33, 9.5);
      ctx.closePath();
      ctx.fill();

      // Vertikale Doppel-T-Träger (Stahlstützen)
      for (let cx = 6; cx < 52; cx += 11) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx, 10, 2, 25);
        ctx.fillStyle = '#374151';
        ctx.fillRect(cx + 0.5, 10, 1, 25);
      }

      // 3. Kompakter Industrie-Schornstein rechts (x=42..51) mit Flugsicherungs-Warnstreifen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(43, 0, 8, 11);
      ctx.fillStyle = '#334155';
      ctx.fillRect(44, 0, 7, 11);
      // Warnstreifen
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(42, 0, 10, 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(42, 2, 10, 1.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(42, 3.5, 10, 1.5);
      // Mündungsöffnung
      ctx.fillStyle = '#090d16';
      ctx.fillRect(43.5, 0, 7, 1);

      // 4. Zentraler Schmelzofen mit Graphit-Elektroden & Hitzeschild
      ctx.fillStyle = '#090d16';
      ctx.fillRect(18, 15, 20, 21);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(19, 16, 18, 19);
      ctx.fillStyle = '#334155';
      ctx.fillRect(20, 17, 16, 17);

      // Graphitelektroden & Kupfer-Stromschienen oben
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(22, 12, 3, 4);
      ctx.fillRect(31, 12, 3, 4);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(21, 13, 14, 1.5);

      // Rundes Schauglas mit Glut-Stufen
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(28, 22, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(28, 22, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(28, 22, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(28, 22, 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Abstich-Rinne & fließender Schmelzstrahl
      ctx.fillStyle = '#090d16';
      ctx.fillRect(25, 27, 6, 3);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(25.5, 27.5, 5, 2);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(27, 28, 2, 8);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(27.5, 28, 1, 8);

      // Tiegel / Auffangpfanne unten
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(24, 33, 8, 4);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(25, 33, 6, 1.5);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(26, 33, 4, 0.8);

      // 5. Büro-Leitstandfenster links oben (Cyan-Beleuchtung)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(7, 13, 8, 7);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(8, 14, 6, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(9, 15, 2, 2);
    });

    // C1-T2) INTERMEDIATE-FABRIK TIER 2 (78x56) - Ziegelwerkstatt mit Doppelofen & Abluftrohr
    createTexture('building_factory_t2', 78, 56, (ctx) => {
      // 1. Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 52, 78, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 48, 74, 5);

      // 2. Mauerwerk-Halle aus Klinkern
      ctx.fillStyle = '#451a03';
      ctx.fillRect(4, 16, 70, 33);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(5, 17, 68, 31);

      // Ziegelstein-Textur
      for (let y = 18; y < 47; y += 4) {
        ctx.fillStyle = '#291104';
        ctx.fillRect(5, y, 68, 1);
      }

      // Dachstuhl (Satteldach mit Schiefer)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 12, 74, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, 11, 72, 2);

      // Haupt-Schornstein rechts
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(54, 2, 10, 15);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(53, 1, 12, 2.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(54, 7, 10, 1.5);
      ctx.fillRect(54, 12, 10, 1.5);

      // Sekundär-Abluftrohr links mit Winkel
      ctx.fillStyle = '#475569';
      ctx.fillRect(14, 8, 4, 12);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(13, 7, 6, 2);

      // Schmelzofen-Bogen Mitte mit Gluthitze
      ctx.fillStyle = '#111827';
      ctx.fillRect(24, 24, 24, 25);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(22, 22, 28, 3);

      // Glühender Ofeninnenraum
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(26, 30, 20, 18);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(28, 34, 16, 13);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(31, 38, 10, 8);

      // Werkbank & Amboss rechts
      ctx.fillStyle = '#334155';
      ctx.fillRect(52, 38, 14, 11);
      ctx.fillStyle = '#475569';
      ctx.fillRect(54, 32, 10, 6);
      ctx.fillRect(56, 28, 6, 4);

      // Barren-Stapel links
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(10, 42, 8, 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(11, 39, 6, 3);
    });

    // C1-T3) ADVANCED-FABRIK TIER 3 (92x64) - Industrie-Gießerei mit Sheddach & Hochkamin
    createTexture('building_factory_t3', 92, 64, (ctx) => {
      // 1. Schwerlast-Betonfundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 60, 92, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 55, 88, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 54, 88, 1.5);

      // 2. Industriehalle aus Profilstahl
      ctx.fillStyle = '#111827';
      ctx.fillRect(4, 16, 84, 39);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(5, 17, 82, 37);

      // Sheddach-Aufbauten oben mit Oberlichtern
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(32, 17);
      ctx.lineTo(44, 9);
      ctx.lineTo(44, 17);
      ctx.lineTo(56, 9);
      ctx.lineTo(56, 17);
      ctx.lineTo(68, 9);
      ctx.lineTo(68, 17);
      ctx.closePath();
      ctx.fill();

      // Oberlicht-Verglasung (blau)
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(34, 16);
      ctx.lineTo(43, 10.5);
      ctx.lineTo(43, 16);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(46, 16);
      ctx.lineTo(55, 10.5);
      ctx.lineTo(55, 16);
      ctx.closePath();
      ctx.fill();

      // Stahlträger
      for (let cx = 8; cx < 86; cx += 14) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx, 17, 3, 37);
        ctx.fillStyle = '#374151';
        ctx.fillRect(cx + 0.8, 17, 1.4, 37);
      }

      // Großer Industrie-Schornstein links
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(16, 0, 13, 20);
      ctx.fillStyle = '#334155';
      ctx.fillRect(17, 0, 11, 20);
      // Warnstreifen
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(15, 0, 15, 3);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(15, 3, 15, 2.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(15, 5.5, 15, 2.5);

      // Schmelztiegel-Halle (Mitte) mit flüssigem Metallfluss
      ctx.fillStyle = '#0b0f19';
      ctx.fillRect(28, 28, 30, 27);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(32, 38, 22, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(34, 42, 18, 11);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(37, 46, 12, 6);

      // Drucktank / Wärmetauscher rechts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(66, 26, 16, 28);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(67, 27, 14, 26);
      // Druckrohre
      ctx.fillStyle = '#64748b';
      ctx.fillRect(69, 32, 10, 2);
      ctx.fillRect(69, 42, 10, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(72, 36, 4, 4);
    });

    // C2) EXPEDITIONS- & AUFTRAGS-BÜRO (100x70) - 2-stöckige High-Tech Kommandozentrale
    createTexture('building_office', 100, 70, (ctx) => {
      // 1. Granit-Fundament & Eingangspodest mit Stufen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 66, 100, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 62, 96, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 61, 96, 1.5);

      // Eingangsstufen vor dem Portal (Mitte)
      ctx.fillStyle = '#475569';
      ctx.fillRect(40, 63, 20, 2);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(42, 61, 16, 2);

      // 2. Gebäude-Fassade (Anthrazit & Navy Architectural Cladding)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 12, 88, 50);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(7, 13, 86, 48);

      // Horizontale Fassaden-Fugen (Moderne Plattenoptik)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(7, 26, 86, 1);
      ctx.fillRect(7, 39, 86, 1.5); // Geschosstrennung OG / EG
      ctx.fillRect(7, 53, 86, 1);

      // Auskragendes weißes Dachgesims / Attika mit Beleuchtungskante
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 9, 92, 4);
      ctx.fillStyle = '#f8fafc'; // Helles Dachblech wie beim Labor
      ctx.fillRect(5, 9, 90, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, 11, 90, 1.5);
      // LED-Downlights unter dem Gesims
      for (let dx = 12; dx < 90; dx += 15) {
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(dx, 12.5, 3, 1);
      }

      // 3. OBERGESCHOSS: 5 High-Tech Büro- & Leitstandfenster (x=13, 29, 45, 61, 77)
      const upperWindowsX = [13, 29, 45, 61, 77];
      upperWindowsX.forEach((wx, idx) => {
        // Schwarzer Fensterrahmen & Sohlbank
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx - 1, 16, 12, 16);
        ctx.fillStyle = '#475569';
        ctx.fillRect(wx - 2, 31, 14, 1.5); // Sohlbank

        // Tiefblaues Isolierglas mit Innenraum-Beleuchtung
        ctx.fillStyle = '#0284c7';
        ctx.fillRect(wx, 17, 10, 14);
        ctx.fillStyle = '#0369a1';
        ctx.fillRect(wx, 18, 10, 12);

        // Innenleben: Leuchtende Terminal-Bildschirme im Leitstand
        if (idx === 1 || idx === 3) {
          ctx.fillStyle = '#38bdf8'; // Cyan Terminal
          ctx.fillRect(wx + 2, 24, 4, 3);
        } else if (idx === 2) {
          ctx.fillStyle = '#10b981'; // Grüner Radar-Screen
          ctx.fillRect(wx + 3, 24, 4, 3);
        } else {
          ctx.fillStyle = '#fbbf24'; // Warmes Licht
          ctx.fillRect(wx + 1, 23, 3, 3);
        }

        // Fenstersprosse (Mullion) & Reflexion
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx + 4.5, 17, 1, 14);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(wx + 1, 18, 3, 4); // Glasglanz
      });

      // Geschoss-Zwischenband (Akzentstreifen)
      ctx.fillStyle = '#334155';
      ctx.fillRect(7, 37, 86, 3);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(7, 39, 86, 1);

      // 4. ERDGESCHOSS: Flankierende Büros & zentraler Glaseingang
      // Linke Fenstergruppe (x=13, 27)
      const lowerWindowsLeft = [13, 27];
      lowerWindowsLeft.forEach(wx => {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx - 1, 42, 11, 16);
        ctx.fillStyle = '#475569';
        ctx.fillRect(wx - 2, 57, 13, 1.5);

        ctx.fillStyle = '#0369a1';
        ctx.fillRect(wx, 43, 9, 14);
        // Horizontale Jalousie-Lamellen
        ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
        for (let jy = 45; jy < 56; jy += 2.5) {
          ctx.fillRect(wx, jy, 9, 0.8);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(wx + 1, 44, 2, 4);
      });

      // Rechte Fenstergruppe (x=63, 77)
      const lowerWindowsRight = [63, 77];
      lowerWindowsRight.forEach(wx => {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(wx - 1, 42, 11, 16);
        ctx.fillStyle = '#475569';
        ctx.fillRect(wx - 2, 57, 13, 1.5);

        ctx.fillStyle = '#0369a1';
        ctx.fillRect(wx, 43, 9, 14);
        // Jalousie
        ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
        for (let jy = 45; jy < 56; jy += 2.5) {
          ctx.fillRect(wx, jy, 9, 0.8);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(wx + 1, 44, 2, 4);
      });

      // Haupteingang / Repräsentatives Glasportal (Mitte x=42..58, y=41..62)
      // Freitragendes Glas-/Stahl-Vordach mit Zugstangen
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(41, 37); ctx.lineTo(40, 41);
      ctx.moveTo(59, 37); ctx.lineTo(60, 41);
      ctx.stroke();

      ctx.fillStyle = '#0284c7';
      ctx.fillRect(39, 41, 22, 2.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(40, 41, 20, 1);

      // Türportal & Rahmen
      ctx.fillStyle = '#090d16';
      ctx.fillRect(43, 43.5, 14, 18.5);
      // Doppel-Glastür
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(44, 44.5, 12, 17.5);
      // Einladendes helles Foyer-Licht
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fillRect(45, 45.5, 10, 15.5);
      // Vertikaler Türspalt & Edelstahl-Stoßgriffe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(49.5, 43.5, 1, 18.5);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(48.5, 51, 1, 5); // Griff links
      ctx.fillRect(50.5, 51, 1, 5); // Griff rechts

      // 5. Moderne Formhecken vor dem Gebäude (Architektonische Begrünung)
      // Links
      ctx.fillStyle = '#15803d';
      ctx.fillRect(8, 59, 12, 3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(9, 58, 10, 1.5);
      // Rechts
      ctx.fillStyle = '#15803d';
      ctx.fillRect(80, 59, 12, 3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(81, 58, 10, 1.5);

      // 6. Dach-Telekommunikationsmast & Satellitenschüssel
      // Funkmast mit Warn-Blinkleuchte
      ctx.fillStyle = '#475569';
      ctx.fillRect(22, 1, 3, 9);
      ctx.fillRect(19, 4, 9, 1.5);
      ctx.fillRect(20.5, 0, 6, 1);
      // Rote Flugsicherheitsleuchte
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(22.5, -1, 2, 2);

      // Satellitenantenne (Rechts)
      ctx.fillStyle = '#64748b';
      ctx.fillRect(76, 3, 3, 7);
      ctx.beginPath();
      ctx.arc(77.5, 4, 6, Math.PI * 0.7, Math.PI * 1.8);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(74, 2, 2, 2);
    });

    // C2-T1) STARTER-BÜRO TIER 1 (52x40) - Bauleitungs-Container
    createTexture('building_office_t1', 52, 40, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 36, 48, 4);

      // Container-Stahlwände (Marineblau)
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(4, 12, 44, 25);
      ctx.fillStyle = '#1d4ed8';
      for (let x = 6; x < 46; x += 4) {
        ctx.fillRect(x, 13, 2, 23);
      }

      // Flachdach mit Kante
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 9, 48, 3.5);

      // Bürofenster mit warmem Licht
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 17, 14, 10);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(9, 18, 12, 8);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(9, 21, 12, 1);
      ctx.fillRect(9, 24, 12, 1);

      // Stahltür rechts mit Trittstufe
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(28, 16, 12, 20);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(36, 25, 2, 2);
      ctx.fillStyle = '#475569';
      ctx.fillRect(26, 36, 16, 2);

      // Eingangsblende mit dezentem Leuchtstreifen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10, 12, 12, 3.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(11, 13, 10, 1.2);
    });

    // D) MODERNES WEISSES LABOR (108x72) - Exaktes Design nach dem Foto (Modernist White Lab / MVZ Clotten)
    createTexture('building_lab', 108, 72, (ctx) => {
      // 1. Asphalt & Bürgersteig-Kante
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 69, 108, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(2, 68, 104, 1.5);

      // 2. Strahlend weißer Baukörper mit asymmetrischem, modernem Pultdach (steigt nach rechts an!)
      ctx.fillStyle = '#f8fafc'; // Haupt-Weiß der Fassade
      ctx.beginPath();
      ctx.moveTo(6, 68);
      ctx.lineTo(6, 16);
      ctx.lineTo(102, 4);  // Dachkante steigt steil nach rechts an wie im Foto
      ctx.lineTo(102, 68);
      ctx.closePath();
      ctx.fill();

      // Feine Fassaden-Schattierung & Kontur
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Obere Dachabdeckung / Attika-Abschlussblech
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(5, 15.5);
      ctx.lineTo(103, 3.5);
      ctx.stroke();

      // 3. OBERGESCHOSS 3 (Attikageschoss direkt unter der schrägen Dachkante)
      // Dunkles Fensterband rechts (von x=42 bis x=98, y=8 bis y=16)
      ctx.fillStyle = '#0f172a'; // Fensterrahmen
      ctx.fillRect(42, 8, 56, 8.5);
      ctx.fillStyle = '#1e293b'; // Glasfläche
      ctx.fillRect(43, 9, 54, 6.5);
      // Vertikale Pfostenteilung
      ctx.fillStyle = '#0f172a';
      for (let mx = 47; mx < 97; mx += 5) {
        ctx.fillRect(mx, 8, 1, 8.5);
      }
      // Helle Himmel-Reflexion im Glas
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(44, 10, 52, 1);

      // 4. OBERGESCHOSS 2 (Mitte oben)
      // Links: Offene eingeschnittene Loggia / Terrasse (Ausschnitt im Baukörper wie im Foto!)
      ctx.fillStyle = '#cbd5e1'; // Tiefer Schatten der Decke
      ctx.fillRect(10, 19, 32, 9);
      ctx.fillStyle = '#94a3b8'; // Rückwand der Loggia
      ctx.fillRect(12, 20, 28, 7.5);
      ctx.fillStyle = '#334155'; // Schiebetüren hinten
      ctx.fillRect(16, 21, 20, 6.5);
      ctx.fillStyle = '#e2e8f0'; // Brüstungskante
      ctx.fillRect(10, 27, 32, 1.5);

      // Rechts: Fensterband im 2. OG (x=44 bis 66, y=20 bis 27)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(44, 20, 24, 7.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(45, 21, 22, 5.5);
      for (let mx = 49; mx < 68; mx += 5) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(mx, 20, 1, 7.5);
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(46, 22, 20, 1);

      // 5. OBERGESCHOSS 1 (Durchgehendes langes horizontales Fensterband über fast die ganze Breite)
      // Von x=10 bis x=88, y=32 bis 40
      ctx.fillStyle = '#0f172a'; // Rahmen
      ctx.fillRect(10, 31.5, 78, 9);
      ctx.fillStyle = '#1e293b'; // Glas
      ctx.fillRect(11, 32.5, 76, 7);
      // Gleichmäßige Fenster-Pfosten wie im Foto
      ctx.fillStyle = '#0f172a';
      for (let mx = 15; mx < 88; mx += 5) {
        ctx.fillRect(Math.round(mx), 31.5, 1, 9);
      }
      // Durchgehende Glas-Reflexion
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(12, 33.5, 74, 1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.fillRect(12, 35.5, 74, 0.7);

      // Weißes Trennband zwischen 1. OG und EG
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(8, 40.5, 92, 4);

      // 6. ERDGESCHOSS
      // Links: Vollflächig verglaste Lobby & Automatiktüren (x=10 bis 54, y=45 bis 68)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 44.5, 46, 23.5);
      // Kühles modernes Labor-Licht von innen
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.fillRect(12, 46.5, 42, 20.5);

      // Vertikale Glaspfosten
      ctx.fillStyle = '#334155';
      for (let mx = 17; mx < 54; mx += 7) {
        ctx.fillRect(mx, 44.5, 1, 23.5);
      }

      // Automatische Schiebetür in der Mitte
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(29, 47, 14, 21);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(31, 49, 10, 17);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(35.5, 47, 1.5, 21); // Mittiger Türspalt

      // Horizontales weißes Vordach über dem Eingang (Auskragung wie im Foto)
      ctx.fillStyle = '#94a3b8'; // Schatten unter Vordach
      ctx.fillRect(8, 45.5, 50, 1.5);
      ctx.fillStyle = '#ffffff'; // Vordach-Oberseite
      ctx.fillRect(8, 43.5, 50, 2.5);

      // Rechts: Große weiße Wandfläche mit rotem Logo und Schriftzug "LABOR"
      // Rotes Firmen-Logo (C-förmiger roter Kreis wie im Foto)
      ctx.fillStyle = '#dc2626'; // Karminrot
      ctx.beginPath();
      ctx.arc(63, 53, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc'; // Innen weiß ausgestanzt
      ctx.beginPath();
      ctx.arc(63, 53, 2.4, 0, Math.PI * 2);
      ctx.fill();
      // Roter Mittelpunkt
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(63, 52, 2, 2);

      // 7. BEGRÜNUNG VOR DEM GEBÄUDE (aus dem Foto: Grüne Hecke & Bäumchen)
      // Formhecke rechts vor der weißen Wand
      ctx.fillStyle = '#15803d';
      ctx.fillRect(58, 64, 44, 4);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(59, 63, 42, 2);
      ctx.fillStyle = '#16a34a';
      for (let bx = 60; bx < 100; bx += 3) {
        ctx.fillRect(bx, 62, 2, 2);
      }

      // Gestützter Baum links vor dem Eingang (mit 2 Pfählen wie im Foto)
      ctx.fillStyle = '#78350f';
      ctx.fillRect(15, 52, 1, 16);
      ctx.fillRect(19, 52, 1, 16);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(14, 59, 7, 1); // Querverstrebung
      ctx.fillStyle = '#15803d'; // Laubkrone
      ctx.beginPath();
      ctx.arc(17, 48, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(16, 47, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // =======================================================
    // 5b. STEINSAMMLER NPC (GEOLOGE AUF DER ERDOBERFLÄCHE: 16x22 REALISTISCHER MASSSTAB)
    // =======================================================
    createTexture('npc_geologist', 16, 22, (ctx) => {
      // 1. Robuste Stiefel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 18, 3, 4);
      ctx.fillRect(9, 18, 3, 4);

      // 2. Beine & Geologen-Hose
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 13, 3, 5);
      ctx.fillRect(9, 13, 3, 5);

      // 3. Körper & Geologen-Schutzanzug (Teal mit gelbem Sicherheitsgurt)
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(3, 7, 10, 6);
      ctx.fillStyle = '#14b8a6';
      ctx.fillRect(4, 8, 8, 5);
      ctx.fillStyle = '#fbbf24'; // Warnstreifen / Gürtel
      ctx.fillRect(3, 11, 10, 2);

      // 4. Rucksack mit Mineralproben (links)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(1, 7, 2, 7);
      ctx.fillStyle = '#10b981'; // Smaragd-Probe
      ctx.fillRect(1, 5, 2, 2);

      // 5. Arm & Geologen-Hammer (rechts)
      ctx.fillStyle = '#0d9488';
      ctx.fillRect(13, 8, 2, 5);
      ctx.fillStyle = '#64748b'; // Hammer-Stiel
      ctx.fillRect(14, 12, 1, 5);
      ctx.fillStyle = '#94a3b8'; // Hammerkopf
      ctx.fillRect(13, 16, 3, 2);

      // 6. Kopf & Schutzhelm mit Visier (passend zum Crawler-Cockpit)
      ctx.fillStyle = '#fed7aa'; // Gesicht
      ctx.fillRect(5, 3, 6, 4);
      ctx.fillStyle = '#0284c7'; // Visier
      ctx.fillRect(7, 4, 4, 2);

      // Bergbau-Schutzhelm
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(4, 1, 8, 3);
      ctx.fillRect(3, 3, 10, 1);

      // Kopflampe / Stirnleuchte
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(6, 0, 3, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(7, 1, 1, 1);
    });

    // =======================================================
    // 5c. KAUFBARE GEBÄUDE & EXPANSIONEN
    // =======================================================

    // 1. Freier Bauplatz (Markierte Baustelle) - 76x44
    createTexture('building_plot', 76, 44, (ctx) => {
      // Beton-Fundamentgrube mit Randschalung
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 24, 72, 20);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 25, 68, 17);
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 22, 64, 4);

      // Bewehrungsstahl-Gitter (Rebar-Mesh) im Fundament
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      for (let x = 10; x < 68; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, 26); ctx.lineTo(x, 40);
        ctx.stroke();
      }
      for (let y = 28; y < 40; y += 4) {
        ctx.beginPath();
        ctx.moveTo(8, y); ctx.lineTo(68, y);
        ctx.stroke();
      }

      // Schwarz-Gelbe Gefahren-Absperrung (Hazard-Streifen)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 21, 64, 3);
      for (let x = 7; x < 68; x += 8) {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x, 21, 4, 3);
      }

      // Baustellen-Pylonen mit Reflektorstreifen
      const cones = [5, 67];
      cones.forEach(cx => {
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.moveTo(cx + 2, 9);
        ctx.lineTo(cx + 5, 22);
        ctx.lineTo(cx - 1, 22);
        ctx.closePath();
        ctx.fill();
        // Weißer Reflektorring
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx, 15, 4, 2.5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx - 2, 22, 8, 2); // Fuß
      });

      // Digitaler Laser-Vermessungs-Teleskopstab (Links)
      ctx.fillStyle = '#64748b';
      ctx.fillRect(16, 8, 1.5, 14);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(14.5, 6, 4.5, 4);
      // Grüner Vermessungs-Laserstrahl
      ctx.fillStyle = '#10b981';
      ctx.fillRect(17, 7.5, 48, 1);

      // Holographisches Bauschild mit Bauplan-Grid
      ctx.fillStyle = 'rgba(14, 165, 233, 0.15)';
      ctx.fillRect(24, 2, 30, 18);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(24, 2, 30, 18);
      // Bauplan-Gitterlinien
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.moveTo(24, 8); ctx.lineTo(54, 8);
      ctx.moveTo(24, 14); ctx.lineTo(54, 14);
      ctx.moveTo(34, 2); ctx.lineTo(34, 20);
      ctx.moveTo(44, 2); ctx.lineTo(44, 20);
      ctx.stroke();
    });



    // 3. Geothermie-Kraftwerk & Energie-Reaktor (gx: 47) - 96x76
    createTexture('building_powerplant', 96, 76, (ctx) => {
      // 1. Massiver Panzerbeton-Sockel
      ctx.fillStyle = '#090d16';
      ctx.fillRect(2, 54, 92, 22);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 52, 88, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 44, 84, 9);
      // Kühlmittel-Ablassventile
      for (let x = 10; x < 86; x += 15) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, 47, 4, 4);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x + 1.5, 48.5, 1, 1);
      }

      // 2. Reaktor-Sicherheitskuppel (Mitte: x=24..72, y=14..44)
      ctx.fillStyle = '#1e2430';
      ctx.beginPath();
      ctx.arc(48, 44, 26, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Strahlungsschild-Segmente
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(48, 44, 22, Math.PI, 0);
      ctx.fill();

      // Pulsierender Fusions- / Geothermie-Plasmakern (Smaragdgrün & Mint)
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.arc(48, 44, 18, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(48, 44, 13, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(48, 44, 8, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(45, 36, 6, 5); // Weiß-grünes Kernlicht

      // Magnetische Einschlussspulen über der Kuppel
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(48, 44, 24, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // 3. Flankierende Kühltürme & Dampf-Vents (Links & Rechts)
      const towers = [6, 72];
      towers.forEach(tx => {
        ctx.fillStyle = '#151c28';
        ctx.fillRect(tx, 18, 18, 28);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(tx + 1, 19, 16, 26);
        // Kühllamellen
        ctx.fillStyle = '#0f172a';
        for (let ly = 22; ly < 42; ly += 4) {
          ctx.fillRect(tx + 3, ly, 12, 2);
        }
        // Kondensatkrone
        ctx.fillStyle = '#334155';
        ctx.fillRect(tx - 1, 15, 20, 4);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(tx + 1, 17, 16, 1.5);
      });

      // 4. Hochspannungs-Transformatoren & Isolatoren auf dem Dach
      ctx.fillStyle = '#475569';
      ctx.fillRect(44, 6, 8, 9);
      // Keramik-Isolatoren (Rippen)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(45, 2, 6, 2);
      ctx.fillRect(45, 4, 6, 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(47, 0, 2, 2);
    });

    // 4. Automatisierter Drohnen-Hangar (gx: -3) - 84x70
    createTexture('building_drone_hangar', 84, 70, (ctx) => {
      // 1. Schweres Stahlbeton-Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 48, 80, 22);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 46, 76, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 38, 72, 9);

      // 2. Unterirdischer Hangar & Panzertor-Dach
      ctx.fillStyle = '#090d16';
      ctx.fillRect(14, 18, 56, 28);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(16, 20, 52, 24);

      // Gepanzerte Schiebetore links & rechts
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 20, 10, 24);
      ctx.fillRect(58, 20, 10, 24);
      // Nieten auf Toren
      ctx.fillStyle = '#64748b';
      for (let y = 24; y < 42; y += 5) {
        ctx.fillRect(20, y, 2, 2);
        ctx.fillRect(62, y, 2, 2);
      }

      // 3. Landeplattform mit Beleuchtung & Markierung [ H ]
      ctx.fillStyle = '#111827';
      ctx.fillRect(26, 22, 32, 20);
      ctx.fillStyle = '#f59e0b'; // Gelbes Landekreuz / H
      ctx.fillRect(38, 26, 3, 12);
      ctx.fillRect(45, 26, 3, 12);
      ctx.fillRect(38, 30, 10, 3);

      // Gelandete Mini-Aufklärungsdrohne (High-Tech Hexacopter)
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(40, 27, 6, 5); // Rumpf
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(42, 28, 2, 2); // Sensorlinse
      // Rotor-Ausleger
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(36, 25, 4, 1);
      ctx.fillRect(46, 25, 4, 1);
      ctx.fillRect(36, 33, 4, 1);
      ctx.fillRect(46, 33, 4, 1);

      // Grüne & blaue Anflug-LEDs
      ctx.fillStyle = '#10b981';
      ctx.fillRect(27, 23, 2, 2);
      ctx.fillRect(57, 23, 2, 2);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(27, 39, 2, 2);
      ctx.fillRect(57, 39, 2, 2);

      // 4. Telemetrie-Radarschüssel & Richtfunk
      ctx.fillStyle = '#475569';
      ctx.fillRect(66, 4, 3, 14);
      ctx.beginPath();
      ctx.arc(67.5, 6, 7, Math.PI * 0.7, Math.PI * 1.8);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(64, 4, 2, 2);
    });

    // G) SCHACHTEINGANG & STOLLEN-ÜBERDACHUNG (92x66) - Schweres Bergbau-Fördergerüst + kompakter VEIN-Link Sendemast
    createTexture('building_mine_entrance', 92, 66, (ctx) => {
      ctx.save();
      ctx.translate(8, 14);
      // 1. Massives Beton-Fundament mit Ankerplatten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 48, 14, 4);
      ctx.fillRect(62, 48, 14, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(1, 45, 12, 4);
      ctx.fillRect(63, 45, 12, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 43, 10, 2);
      ctx.fillRect(64, 43, 10, 2);

      // Ankerbolzen
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(4, 44, 2, 2);
      ctx.fillRect(8, 44, 2, 2);
      ctx.fillRect(66, 44, 2, 2);
      ctx.fillRect(70, 44, 2, 2);

      // 2. Stahlfachwerk-Pfeiler links & rechts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 12, 7, 32);
      ctx.fillRect(65, 12, 7, 32);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(5, 13, 5, 30);
      ctx.fillRect(66, 13, 5, 30);

      // Knotenbleche & Schrägverstrebungen
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 32); ctx.lineTo(24, 12);
      ctx.moveTo(66, 32); ctx.lineTo(52, 12);
      ctx.stroke();

      // Nietenreihen an den Pfeilern
      ctx.fillStyle = '#64748b';
      for (let y = 16; y < 42; y += 6) {
        ctx.fillRect(7, y, 1.5, 1.5);
        ctx.fillRect(68, y, 1.5, 1.5);
      }

      // Not-Aus-Schaltkasten am linken Pfeiler
      ctx.fillStyle = '#eab308'; // Gelber Schaltkasten
      ctx.fillRect(1, 26, 3.5, 6);
      ctx.fillStyle = '#ef4444'; // Roter Pilzkopf-Taster
      ctx.fillRect(1.5, 27.5, 2.5, 2.5);

      // 3. Haupt-Querträger mit scharfer Schwarz-Gelber Warnschraffur
      ctx.fillStyle = '#090d16';
      ctx.fillRect(2, 10, 72, 7);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(3, 11, 70, 5);

      for (let x = 4; x < 72; x += 7) {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(x, 16);
        ctx.lineTo(x + 3.5, 11);
        ctx.lineTo(x + 6, 11);
        ctx.lineTo(x + 2.5, 16);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Industrielles Satteldach / Wellblech-Haube
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.lineTo(38, 1);
      ctx.lineTo(76, 11);
      ctx.lineTo(74, 13);
      ctx.lineTo(38, 4);
      ctx.lineTo(2, 13);
      ctx.closePath();
      ctx.fill();

      // Zinkblech-Dachfläche mit Falzen
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(2, 11);
      ctx.lineTo(38, 2.5);
      ctx.lineTo(74, 11);
      ctx.lineTo(73, 12);
      ctx.lineTo(38, 3.5);
      ctx.lineTo(3, 12);
      ctx.closePath();
      ctx.fill();

      // Firstblech & Dachrinne
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(36, 0.5, 4, 2.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(2, 11, 72, 1);

      // 5. Seilscheibe (Förderrad) im Dachfirst
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(38, 11, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(37.5, 10.5, 1, 1); // Achsbolzen

      // Förderseil in den Schacht
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(37.5, 16, 1, 36);

      // 6. Explosionsgeschützte Industrie-Grubenleuchte
      ctx.fillStyle = '#334155';
      ctx.fillRect(35, 17, 6, 3); // Fassung mit Schutzkorb
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(36, 20, 4, 3); // Birne
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(37, 21, 2, 2); // Glühwendel

      // 7. Kompakter VEIN-Link Sendemast / Empfänger direkt am rechten Pfeiler des Fördergerüsts
      // Kleine Stahl-Halterungen am rechten Pfeiler (x=72)
      ctx.fillStyle = '#475569';
      ctx.fillRect(72, 16, 4, 2);
      ctx.fillRect(72, 34, 4, 2);

      // Schlanker Funkmast (ragt nur dezent über das Dach hinaus)
      ctx.fillStyle = '#64748b';
      ctx.fillRect(75, -10, 2, 54);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(75.5, -10, 0.8, 54);

      // Kompakte VEIN-Link Sende-/Empfangsbox am Pfeiler
      ctx.fillStyle = '#1e242c';
      ctx.fillRect(72, 20, 9, 12);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.strokeRect(72.5, 20.5, 8, 11);
      // Orange VEIN-Markierung & Status-LEDs
      ctx.fillStyle = '#FA9549';
      ctx.fillRect(73, 21.5, 7, 1.5);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(74, 25, 2, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(77, 25, 2, 2);

      // Zwei dezente Dipol-Querstäbe + kleine Richtfunk-Schüssel oben am Mast
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(72, -6, 8, 1.2);
      ctx.fillRect(73, -2, 6, 1.2);
      // Kleine Richtfunk-Kapsel
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(79, 4, 3, -Math.PI * 0.65, Math.PI * 0.65);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(76, 3.5, 2.5, 1);

      // Grüne VEIN-Link Status-LED an der Mastspitze
      ctx.fillStyle = '#10b981';
      ctx.fillRect(74.5, -12, 3, 2.5);
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(75.5, -11.5, 1, 1);

      ctx.restore();
    });

    // D1) STARTER-LABOR TIER 1 (54x40) - Kompaktes Modernes Weißes Labor
    createTexture('building_lab_t1', 54, 40, (ctx) => {
      // 1. Asphalt & Sockelkante
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 38, 54, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(1, 37.5, 52, 1);

      // 2. Strahlend weißer Baukörper mit asymmetrischem modernem Pultdach (steigt nach rechts an)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(3, 37);
      ctx.lineTo(3, 10);
      ctx.lineTo(51, 3);
      ctx.lineTo(51, 37);
      ctx.closePath();
      ctx.fill();

      // Feine Kontur
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Attika-Abschlussblech oben
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(2.5, 9.5);
      ctx.lineTo(51.5, 2.5);
      ctx.stroke();

      // 3. OBERGESCHOSS: Dunkles horizontales Fensterband mit Pfosten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 7, 30, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(19, 8, 28, 4.5);
      // Pfosten
      ctx.fillStyle = '#0f172a';
      for (let mx = 22; mx < 46; mx += 4) {
        ctx.fillRect(mx, 7, 1, 6);
      }
      // Helle Glasreflexion
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(20, 9, 26, 0.8);

      // 4. MITTLERES FENSTERBAND (OG 1)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(5, 17, 44, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(6, 18, 42, 4.5);
      // Fensterpfosten
      ctx.fillStyle = '#0f172a';
      for (let mx = 9; mx < 46; mx += 4) {
        ctx.fillRect(mx, 17, 1, 6);
      }
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(7, 19, 40, 0.8);

      // Weißes Trennband
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(4, 23, 46, 2.5);

      // 5. ERDGESCHOSS: Verglaste Labor-Lobby links & Eingang
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(5, 25.5, 26, 12);
      // Labor-Innenlicht
      ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.fillRect(6, 26.5, 24, 10.5);
      // Glaspfosten
      ctx.fillStyle = '#334155';
      ctx.fillRect(12, 25.5, 1, 12);
      ctx.fillRect(19, 25.5, 1, 12);
      // Schiebetür
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(14, 27, 8, 10.5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(15, 28, 6, 8.5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(17.5, 27, 1, 10.5);

      // Horizontales Vordach über dem Eingang
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(4, 26, 28, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(4, 25, 28, 1.5);

      // 6. Rotes Labor-Logo auf der rechten weißen Wand
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(38, 29, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(38, 29, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(38, 28.5, 1.5, 1.5);

      // 7. Formhecke & Bäumchen davor
      ctx.fillStyle = '#15803d';
      ctx.fillRect(34, 35, 17, 2.5);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(35, 34.5, 15, 1.2);

      // Bäumchen links
      ctx.fillStyle = '#78350f';
      ctx.fillRect(8, 30, 1, 8);
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.arc(8.5, 29, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // D2) INTERMEDIATE-LABOR TIER 2-3 (80x56) - Solide Forschungsstation
    createTexture('building_lab_t2', 80, 56, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 50, 76, 5);

      // High-Tech Fassade (Weiß/Grau/Cyan)
      ctx.fillStyle = '#334155';
      ctx.fillRect(6, 12, 68, 39);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(8, 13, 64, 37);

      // Doppelfenster mit Analyse-Konsolen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(14, 18, 24, 16);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(16, 20, 20, 12);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(18, 22, 16, 2);

      // Schleusentür mit Bullauge
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(44, 18, 18, 32);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(49, 24, 8, 8);

      // Satellitenschüssel auf dem Dach
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(62, 7, 7, Math.PI * 0.8, Math.PI * 1.8);
      ctx.stroke();
      ctx.fillRect(60, 8, 4, 4);
    });

    // H) SPRECHBLASE FÜR STEINEFORSCHER (18x14)
    createTexture('speech_bubble', 18, 14, (ctx) => {
      // Äußerer Kontur-Rand (Dunkelblau/Grau)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(0, 0, 18, 11, 3);
      ctx.fill();
      
      // Kleiner Zeiger nach unten zum Forscher
      ctx.beginPath();
      ctx.moveTo(6, 11);
      ctx.lineTo(9, 14);
      ctx.lineTo(12, 11);
      ctx.fill();

      // Weicher, heller Karten-Hintergrund
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(1, 1, 16, 9, 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(7, 10);
      ctx.lineTo(9, 13);
      ctx.lineTo(11, 10);
      ctx.fill();

      // Drei prägnante Punkte (...) in Cyan/Blau
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(4, 5, 2, 2);
      ctx.fillRect(8, 5, 2, 2);
      ctx.fillRect(12, 5, 2, 2);
    });

    // =======================================================
    // 6. PARTIKEL (DEZENT & UNGÜLTIG)
    // =======================================================
    createTexture('particle_rock', 5, 5, (ctx) => {
      ctx.fillStyle = '#78716c';
      ctx.fillRect(0, 0, 5, 5);
      ctx.fillStyle = '#57534e';
      ctx.fillRect(1, 1, 3, 3);
    });
    createTexture('particle_dust_grey', 4, 4, (ctx) => {
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(1, 0, 2, 4);
      ctx.fillRect(0, 1, 4, 2);
      ctx.fillStyle = '#78716c';
      ctx.fillRect(1, 1, 2, 2);
    });
    createTexture('particle_dust_brown', 4, 4, (ctx) => {
      ctx.fillStyle = '#92400e';
      ctx.fillRect(1, 0, 2, 4);
      ctx.fillRect(0, 1, 4, 2);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(1, 1, 2, 2);
    });
    createTexture('particle_dust_dark', 3, 3, (ctx) => {
      ctx.fillStyle = '#44403c';
      ctx.fillRect(0, 0, 3, 3);
    });
    createTexture('particle_spark', 3, 3, (ctx) => {
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(0, 0, 3, 3);
    });
    createTexture('particle_thrust', 6, 6, (ctx) => {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, 6, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(1, 1, 4, 4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(2, 2, 2, 2);
    });
    createTexture('particle_smoke', 8, 8, (ctx) => {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.beginPath();
      ctx.arc(4, 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // =======================================================
    // 9. UNTERTAGE-INFRASTRUKTUR & BASISLAGER
    // =======================================================

    // Pneumatische Förderstation / Rohrpost (36x48)
    createTexture('station_pneumatic_tube', 36, 48, (ctx) => {
      // 1. Stabile Wandverankerung / Stahlplatte in den Felsen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 4, 36, 42);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 6, 32, 38);
      // Felsanker-Bolzen
      ctx.fillStyle = '#64748b';
      ctx.fillRect(3, 8, 2, 2);
      ctx.fillRect(31, 8, 2, 2);
      ctx.fillRect(3, 40, 2, 2);
      ctx.fillRect(31, 40, 2, 2);

      // 2. Vakuum-Transportrohr (vertikal nach oben)
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(10, 0, 16, 26);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(12, 0, 12, 26);
      // Glanzkante Glaszylinder
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(13, 0, 3, 26);
      // Saug-Strömungspfeile nach oben
      ctx.fillStyle = '#10b981';
      ctx.fillRect(17, 4, 2, 4);
      ctx.fillRect(16, 3, 4, 2);
      ctx.fillRect(17, 13, 2, 4);
      ctx.fillRect(16, 12, 4, 2);

      // 3. Rohrschellen & Druckluftventile
      ctx.fillStyle = '#090d16';
      ctx.fillRect(8, 7, 20, 3);
      ctx.fillRect(8, 20, 20, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(9, 8, 18, 1.5);
      ctx.fillRect(9, 21, 18, 1.5);

      // 4. Trichtereinlauf / Lade-Schleuse unten
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(6, 26);
      ctx.lineTo(30, 26);
      ctx.lineTo(26, 42);
      ctx.lineTo(10, 42);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(8, 28);
      ctx.lineTo(28, 28);
      ctx.lineTo(24, 40);
      ctx.lineTo(12, 40);
      ctx.closePath();
      ctx.fill();

      // Grüne Status-Leuchte "BEREIT"
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(18, 34, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a7f3d0';
      ctx.beginPath();
      ctx.arc(17, 33, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Geothermie-Zapfsäule / Basislager-Energieterminal (36x48)
    createTexture('station_geothermal', 36, 48, (ctx) => {
      // 1. Felsbefestigung & Wärmeisolierte Rückwand
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 6, 32, 40);
      ctx.fillStyle = '#292524'; // Vulkan-Graphit
      ctx.fillRect(4, 8, 28, 36);

      // 2. Kupferne Geothermie-Dampfrohre
      ctx.fillStyle = '#b45309';
      ctx.fillRect(5, 0, 5, 46);
      ctx.fillRect(26, 0, 5, 46);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(6, 0, 3, 46);
      ctx.fillRect(27, 0, 3, 46);

      // 3. Glühender Magma-Energie-Konverter im Zentrum
      ctx.fillStyle = '#090d16';
      ctx.fillRect(11, 12, 14, 20);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(12, 13, 12, 18);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(13, 15, 10, 14);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(15, 17, 6, 10);

      // 4. Zapf-Arm & Ladekabel mit Magnethalter
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(18, 32);
      ctx.quadraticCurveTo(24, 42, 18, 44);
      ctx.stroke();

      // Cyan-farbene Ladekupplung
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(15, 42, 6, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, 43, 4, 3);

      // Batterie-Blitzsymbol oben
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(17, 3, 2, 5);
      ctx.fillRect(16, 5, 4, 2);
    });

    // Untertage-Tankanlage / Treibstoff-Terminal (36x48)
    createTexture('station_fuel', 36, 48, (ctx) => {
      // 1. Schwerer Panzerstahl-Körper & Sockel
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 6, 32, 40);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 8, 28, 36);

      // 2. Vertikale Kerosin-Drucktanks links & rechts
      ctx.fillStyle = '#b45309';
      ctx.fillRect(5, 4, 5, 40);
      ctx.fillRect(26, 4, 5, 40);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(6, 4, 3, 40);
      ctx.fillRect(27, 4, 3, 40);

      // 3. Digital-Anzeige & Messinstrumente im Zentrum
      ctx.fillStyle = '#020617';
      ctx.fillRect(11, 12, 14, 18);
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(12, 13, 12, 8);
      // Digitaler Füllbalken
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(13, 15, 10, 4);

      // Status-LEDs
      ctx.fillStyle = '#10b981';
      ctx.fillRect(13, 24, 3, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(17, 24, 3, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(21, 24, 3, 3);

      // 4. Robuster Schwenkarm-Sockel & Zapfschlauch
      ctx.fillStyle = '#334155';
      ctx.fillRect(14, 32, 8, 8);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(18, 34);
      ctx.quadraticCurveTo(24, 42, 18, 44);
      ctx.stroke();

      // Zapfpistolen-Kupplung (Goldgelb / Orange)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(15, 42, 6, 5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(16, 43, 4, 3);

      // Zapfsäulen-Symbol / Kanister oben
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(16, 1, 4, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(17, 3, 2, 2);
    });

    // =======================================================
    // 10. OPTISCHE OBERFLÄCHEN-AUSBAUSTUFEN (KRAN, STRASSE, LATERNE)
    // =======================================================

    // Straße wurde auf Spielerwunsch komplett entfernt.
    createTexture('surface_road_paved', 1, 1, () => {});

    // Schwerlast-Hafen/Schacht-Kran im Hintergrund (64x80)
    createTexture('surface_crane', 64, 80, (ctx) => {
      // Stahlgitter-Turm in Caterpillar-Gelb
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2.5;

      // Vertikale Stützen
      ctx.strokeRect(16, 20, 32, 58);
      // Diagonale Streben
      ctx.beginPath();
      ctx.moveTo(16, 20); ctx.lineTo(48, 45);
      ctx.moveTo(48, 20); ctx.lineTo(16, 45);
      ctx.moveTo(16, 45); ctx.lineTo(48, 70);
      ctx.moveTo(48, 45); ctx.lineTo(16, 70);
      ctx.stroke();

      // Ausleger oben (horizontal)
      ctx.fillStyle = '#eab308';
      ctx.fillRect(0, 14, 64, 7);
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(0, 19, 64, 2);

      // Gegengewicht links
      ctx.fillStyle = '#475569';
      ctx.fillRect(2, 8, 12, 12);

      // Seilzug & Haken rechts
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(48, 21, 1, 24);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(46, 45, 5, 4);

      // Rotes Hindernisfeuer / Warnblinker ganz oben
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(32, 10, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Industrie-Straßenlaterne mit warmem LED-Licht (16x48)
    createTexture('surface_lantern', 16, 48, (ctx) => {
      // Mast
      ctx.fillStyle = '#334155';
      ctx.fillRect(7, 6, 2, 40);
      ctx.fillStyle = '#475569';
      ctx.fillRect(5, 44, 6, 4); // Fuß

      // Lampenkopf gebogen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 4, 8, 3);
      // Warmweißes LED-Leuchtfeld
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(3, 7, 6, 2);
    });

    // 1. headlight_beam: Nahtlose Textur ab x=0 (wenn BEIDE Scheinwerfer an sind: absolut KEINE Lücke in der Mitte!)
    // 2. headlight_beam_single: Echter Lichtkegel für Einzelscheinwerfer (startet schmal an der Lampe und weitet sich nach vorne auf)
    const buildBeamTexture = (texKey, isSingle = false) => {
      createTexture(texKey, 520, 320, (ctx, width, height) => {
        const imgData = ctx.createImageData(width, height);
        const data = imgData.data;
        const cy = height / 2; // 160
        const MAX_THROW = 480;

        for (let y = 0; y < height; y++) {
          const dy = y - cy;
          const absDy = Math.abs(dy);

          for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            const prog = Math.min(1.0, x / MAX_THROW);

            // Ausgewogener Mittelweg für Einzelscheinwerfer:
            // Weder zu steil/blockig (48px) noch zu spitz/nadelartig (6px), sondern harmonische 18px (36px Gesamthöhe am Fahrzeug)
            // Für beide an (isSingle = false): 28px für lückenlose Mittenabdeckung.
            const startHalfH = isSingle ? 18 : 28;
            const spreadRate = isSingle ? 0.24 : 0.22;
            const baseH = startHalfH + x * spreadRate;
            const cap = Math.pow(Math.cos(Math.max(0, (prog - 0.7) / 0.3) * Math.PI * 0.5), 0.35);
            const halfH = Math.min(115, baseH * cap);

            if (absDy < halfH && halfH > 0) {
              const normY = absDy / halfH;

              // Zweistufiges Vertikal-Profil: Intensiver Spot-Kern im Zentrum + weicher Lichtkegel-Halo
              const coreY = Math.pow(Math.cos(normY * Math.PI * 0.5), 2.8);
              const haloY = Math.pow(Math.cos(normY * Math.PI * 0.5), 1.15);
              const fadeY = 0.5 * coreY + 0.5 * haloY;

              // Weite Reichweite nach vorne mit stufenlosem Auslauf
              const fadeForward = Math.pow(Math.cos(prog * Math.PI * 0.5), 1.4);

              // Bei Einzelscheinwerfer: Sanfter Übergang (10px) am Fahrzeug
              // Bei beiden an: Kein Start-Fade, damit in der Mitte absolut KEINE Lücke entsteht!
              let fadeStart = 1.0;
              if (isSingle) {
                const startProg = Math.min(1.0, x / 10);
                fadeStart = Math.sin(startProg * Math.PI * 0.5);
              }

              // Volumetrische Licht-Intensität: Transparenter, atmosphärischer Lichtkegel im Raum
              // (keine dicke gelbe Milchschicht, die Steine verdeckt!)
              const intensity = 0.36 * fadeForward * fadeY * fadeStart;

              if (intensity > 0.001) {
                // Kristallklarer, warmer Xenon-/LED-Lichtschein (kein stumpfes Schmutz-Gelb!)
                // Intensiver Kern ist reines, brillantes Licht (255, 255, 255), Ränder haben feinen Champagner-Ton
                data[idx] = 255;
                data[idx + 1] = Math.round(248 + 7 * intensity);
                data[idx + 2] = Math.round(226 + 29 * intensity);
                data[idx + 3] = Math.round(intensity * 255);
                continue;
              }
            }
            data[idx + 3] = 0;
          }
        }

        ctx.putImageData(imgData, 0, 0);
      });
    };

    buildBeamTexture('headlight_beam', false);        // Nahtlos für beide an (keine Lücke in der Mitte)
    buildBeamTexture('headlight_beam_single', true);   // Echter Lichtkegel für Einzelscheinwerfer (schmal am Fahrzeug)
    buildBeamTexture('headlight_beam_soft', true);     // Weicher Lichtkegel

    // 4. worklight_dome: Perfekt runde Glocke um das Fahrzeug (360-Grad Arbeitsbeleuchtung)
    createTexture('worklight_dome', 480, 480, (ctx, width, height) => {
      const imgData = ctx.createImageData(width, height);
      const data = imgData.data;
      const cx = width / 2;
      const cy = height / 2;
      const R = 220;

      for (let y = 0; y < height; y++) {
        const dy = y - cy;
        for (let x = 0; x < width; x++) {
          const dx = x - cx;
          const dist = Math.hypot(dx, dy);
          if (dist < R) {
            const idx = (y * width + x) * 4;
            const norm = dist / R;
            // Glockenkurve mit intensivem Kern und weichem Auslauf
            const bell = Math.pow(Math.cos(norm * Math.PI * 0.5), 1.25);
            const core = Math.pow(Math.cos(norm * Math.PI * 0.5), 2.8);
            const profile = 0.65 * bell + 0.35 * core;
            const intensity = 0.28 * profile;

            data[idx] = 255;
            data[idx + 1] = Math.round(248 + 7 * profile);
            data[idx + 2] = Math.round(226 + 29 * profile);
            data[idx + 3] = Math.round(intensity * 255);
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
    });

    // =======================================================
    // 5. MARS-WELT: LEICHTGEWICHTIGE PROZEDURALE TEXTUREN
    //    (~22 kompakte Texturen statt 2.982 Atlas-/Rover-Frames)
    // =======================================================
    const drawMarsTile = (key, base, dark, light, accent = null) => {
      createTexture(key, TILE_SIZE, TILE_SIZE, (ctx) => {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 32, 32);
        ctx.fillStyle = dark;
        ctx.fillRect(3, 5, 8, 4);
        ctx.fillRect(19, 13, 9, 4);
        ctx.fillRect(7, 23, 10, 4);
        ctx.fillStyle = light;
        ctx.fillRect(14, 3, 6, 3);
        ctx.fillRect(4, 15, 7, 3);
        ctx.fillRect(21, 25, 6, 3);
        if (accent) {
          ctx.fillStyle = accent;
          ctx.fillRect(0, 0, 32, 4);
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.strokeRect(0.5, 0.5, 31, 31);
      });
    };

    drawMarsTile('tile_mars_surface', '#8c3b24', '#6b2816', '#b35334', '#d97757');
    drawMarsTile('tile_mars_basalt', '#473633', '#302220', '#5e4945');
    drawMarsTile('tile_mars_andesit', '#4b4d56', '#33353d', '#646773');
    drawMarsTile('tile_mars_olivin', '#334538', '#223026', '#4a6350');
    drawMarsTile('tile_mars_sediment', '#523b26', '#382717', '#6e5034');
    drawMarsTile('tile_shaft_mars', '#241816', '#1a100e', '#33221f');

    createTexture('tile_mars_water_sample', TILE_SIZE, TILE_SIZE, (ctx) => {
      ctx.fillStyle = '#3d2c28';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#0891b2';
      ctx.beginPath();
      ctx.arc(16, 16, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(15, 14, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(12, 10, 3, 3);
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(2, 2, 28, 28);
    });

    const drawMarsOre = (key, main, highlight, dark) => {
      createTexture(key, TILE_SIZE, TILE_SIZE, (ctx) => {
        const spots = [[8, 9, 6], [20, 11, 5], [14, 21, 7], [23, 22, 4]];
        spots.forEach(([x, y, r]) => {
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.arc(x + 1, y + 1, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = main;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = highlight;
          ctx.fillRect(x - 2, y - 2, 2, 2);
        });
      });
    };

    drawMarsOre('ore_basalt', '#64748b', '#94a3b8', '#334155');
    drawMarsOre('ore_andesit', '#94a3b8', '#e2e8f0', '#475569');
    drawMarsOre('ore_olivin', '#84cc16', '#bef264', '#4d7c0f');
    drawMarsOre('ore_karbonat', '#f59e0b', '#fde68a', '#b45309');
    drawMarsOre('ore_supernova', '#c084fc', '#f5d0fe', '#7e22ce');

    // H) RAKETEN-STARTBASIS (160x224) - Orbitaler Starttisch, Gittermast-Startturm & Ariane 5 Schwerlastrakete
    createTexture('building_rocket_base', 160, 224, (ctx) => {
      // 1. Schweres Stahlbeton-Fundament mit Flammengraben & Ankerbolzen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 214, 144, 10);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(12, 206, 136, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 202, 128, 4);

      // Flammengraben-Ablenker unter der Startrampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(72, 208, 68, 16);

      // Gelbe Warnmarkierungen am Fundamentrand
      for (let x = 18; x < 142; x += 12) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, 203, 6, 3);
      }

      // 2. Orbitaler Gittermast-Startturm (links, x=16..54, y=16..202)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(20, 20, 6, 182); // Vertikale Hauptstütze links
      ctx.fillRect(48, 20, 6, 182); // Vertikale Hauptstütze rechts

      // Horizontale Trägeretagen
      ctx.fillStyle = '#1e293b';
      for (let y = 26; y < 202; y += 18) {
        ctx.fillRect(20, y, 34, 4);
      }

      // Diagonale X-Fachwerkstreben
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let y = 26; y < 190; y += 18) {
        ctx.moveTo(26, y); ctx.lineTo(48, y + 18);
        ctx.moveTo(48, y); ctx.lineTo(26, y + 18);
      }
      ctx.stroke();

      // Roter Turm-Dachkran (Kran an der Spitze)
      ctx.fillStyle = '#dc2626'; // Markantes Rot
      ctx.fillRect(16, 12, 42, 8);
      ctx.fillRect(32, 4, 10, 8);
      ctx.fillRect(48, 8, 46, 5); // Kranausleger in Richtung Rakete
      // Rotes Blinklicht an der Kranspitze
      ctx.fillStyle = '#f87171';
      ctx.fillRect(36, 1, 3, 3);

      // Quick-Disconnect Schwenkarme (greifen vom Turm zur Ariane-5)
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 56, 39, 6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(89, 53, 5, 12); // Oberstufen-Greifkopf am Rumpf

      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 104, 39, 6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(89, 101, 5, 12); // Hauptstufen-Betankungskopf

      // 3. Starttisch (Mount Table / Stützpfeiler für Rakete & Booster)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(72, 196, 12, 12);
      ctx.fillRect(128, 196, 12, 12);
      ctx.fillStyle = '#334155';
      ctx.fillRect(68, 194, 76, 5);

      // 4. DIE ARIANE 5 SCHWERLASTRAKETE (Zentralkern EPC + 2 Feststoff-Booster EAP, Mitte x=106)
      // a) Zentrale kryogene Hauptstufe (EPC, x=93..119, y=22..196)
      // Nutzlastverkleidung / Ogive-Fairing (y=22..56)
      ctx.fillStyle = '#f8fafc'; // Strahlend weiß
      ctx.beginPath();
      ctx.moveTo(106, 22);
      ctx.bezierCurveTo(116, 28, 119, 42, 119, 56);
      ctx.lineTo(93, 56);
      ctx.bezierCurveTo(93, 42, 96, 28, 106, 22);
      ctx.closePath();
      ctx.fill();

      // Schattierung links auf der Fairing
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(106, 22);
      ctx.bezierCurveTo(99, 28, 93, 42, 93, 56);
      ctx.lineTo(97, 56);
      ctx.bezierCurveTo(97, 42, 101, 28, 106, 22);
      ctx.closePath();
      ctx.fill();

      // Glanzkante rechts (folgt exakt der geschwungenen Fairing-Kurve ohne Überstand)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(106, 22);
      ctx.bezierCurveTo(114, 28, 118, 42, 118, 56);
      ctx.lineTo(116, 56);
      ctx.bezierCurveTo(116, 42, 112, 29, 106, 22);
      ctx.closePath();
      ctx.fill();

      // James Webb / Arianespace Logoband & Insignien auf der Fairing
      ctx.fillStyle = '#eab308'; // Goldene James-Webb-Wabe (JWST)
      ctx.fillRect(104, 32, 4, 4);
      ctx.fillStyle = '#0284c7'; // Blauer Arianespace-Schriftzug
      ctx.fillRect(98, 44, 16, 3);
      ctx.fillStyle = '#1e293b'; // ESA-Emblem
      ctx.fillRect(103, 50, 6, 2.5);

      // Oberstufe & Interstage (ESC-A, y=56..74)
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(93, 56, 26, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(93, 56, 4, 18); // Schattierung links
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(116, 56, 2, 18); // Glanzkante rechts
      ctx.fillStyle = '#64748b';
      ctx.fillRect(93, 73, 26, 1.5); // Stufentrennring

      // Kryogener Hauptstufentank (EPC, y=74..186)
      const epcGrad = ctx.createLinearGradient(93, 0, 119, 0);
      epcGrad.addColorStop(0, '#94a3b8');
      epcGrad.addColorStop(0.2, '#f8fafc');
      epcGrad.addColorStop(0.7, '#e2e8f0');
      epcGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = epcGrad;
      ctx.fillRect(93, 74, 26, 112);

      // Vertikale Treibstoff- & Kabelkanäle (Raceways)
      ctx.fillStyle = '#475569';
      ctx.fillRect(98, 74, 1.5, 112);
      ctx.fillRect(113, 74, 1.5, 112);

      // Horizontale Tanksegment-Schweißnähte
      ctx.fillStyle = 'rgba(71, 85, 105, 0.4)';
      ctx.fillRect(93, 106, 26, 1.5);
      ctx.fillRect(93, 138, 26, 1.5);
      ctx.fillRect(93, 168, 26, 1.5);

      // Schriftzug-Akzent auf dem Hauptstufentank
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(104, 116, 4, 22);

      // Vulcain 2 Haupttriebwerksdüse (y=186..196)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(99, 186); ctx.lineTo(113, 186);
      ctx.lineTo(116, 196); ctx.lineTo(96, 196);
      ctx.closePath();
      ctx.fill();
      // Glühender Düsenaustritt
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(98, 194, 16, 2);

      // b) Linker Feststoff-Booster (EAP, x=76..90, y=58..196)
      // Nach innen geneigte konische Boosterspitze (y=58..74)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(90, 58); ctx.lineTo(90, 74); ctx.lineTo(76, 74);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(90, 58); ctx.lineTo(90, 74); ctx.lineTo(82, 74);
      ctx.closePath();
      ctx.fill();

      // Booster-Körper (y=74..186)
      const bGradL = ctx.createLinearGradient(76, 0, 90, 0);
      bGradL.addColorStop(0, '#94a3b8');
      bGradL.addColorStop(0.3, '#f8fafc');
      bGradL.addColorStop(0.8, '#e2e8f0');
      bGradL.addColorStop(1, '#64748b');
      ctx.fillStyle = bGradL;
      ctx.fillRect(76, 74, 14, 112);

      // Europäische Flaggenleiste & ESA-Logo auf dem linken Booster
      ctx.fillStyle = '#dc2626'; ctx.fillRect(79, 82, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(79, 85, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(79, 88, 8, 2.5);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(79, 96, 8, 6); // ESA Logo
      ctx.fillStyle = '#0f172a'; ctx.fillRect(79, 140, 8, 3); // CNES Logo

      // Booster-Schubdüse & Heckschürze (y=186..196)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(77, 186); ctx.lineTo(89, 186);
      ctx.lineTo(91, 196); ctx.lineTo(75, 196);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(76, 194, 14, 2);

      // c) Rechter Feststoff-Booster (EAP, x=122..136, y=58..196)
      // Nach innen geneigte konische Boosterspitze (y=58..74)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(122, 58); ctx.lineTo(136, 74); ctx.lineTo(122, 74);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(122, 58); ctx.lineTo(128, 74); ctx.lineTo(122, 74);
      ctx.closePath();
      ctx.fill();

      // Booster-Körper (y=74..186)
      const bGradR = ctx.createLinearGradient(122, 0, 136, 0);
      bGradR.addColorStop(0, '#94a3b8');
      bGradR.addColorStop(0.3, '#f8fafc');
      bGradR.addColorStop(0.8, '#e2e8f0');
      bGradR.addColorStop(1, '#64748b');
      ctx.fillStyle = bGradR;
      ctx.fillRect(122, 74, 14, 112);

      // Europäische Flaggenleiste & ESA-Logo auf dem rechten Booster
      ctx.fillStyle = '#dc2626'; ctx.fillRect(125, 82, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(125, 85, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(125, 88, 8, 2.5);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(125, 96, 8, 6); // ESA Logo
      ctx.fillStyle = '#0f172a'; ctx.fillRect(125, 140, 8, 3);

      // Booster-Schubdüse & Heckschürze (y=186..196)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(123, 186); ctx.lineTo(135, 186);
      ctx.lineTo(137, 196); ctx.lineTo(121, 196);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(122, 194, 14, 2);

      // Stütz- und Trennbeschläge zwischen Kern und Boostern
      ctx.fillStyle = '#475569';
      ctx.fillRect(89, 74, 5, 4);
      ctx.fillRect(118, 74, 5, 4);
      ctx.fillRect(89, 178, 5, 4);
      ctx.fillRect(118, 178, 5, 4);

      // Entlüftungswolke am Wasserstoff-Tank (Cryo-Venting)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(91, 102, 4, 0, Math.PI * 2);
      ctx.arc(88, 99, 3, 0, Math.PI * 2);
      ctx.fill();
    });

    // H2) RAKETEN-STARTBASIS LEER (160x224) - Starttisch ohne Rakete nach dem Start / vor der Landung
    createTexture('building_rocket_base_empty', 160, 224, (ctx) => {
      // 1. Schweres Stahlbeton-Fundament mit Flammengraben & Ankerbolzen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 214, 144, 10);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(12, 206, 136, 8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 202, 128, 4);

      // Flammengraben-Ablenker unter der Startrampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(72, 208, 68, 16);

      // Gelbe Warnmarkierungen am Fundamentrand
      for (let x = 18; x < 142; x += 12) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, 203, 6, 3);
      }

      // 2. Orbitaler Gittermast-Startturm (links, x=16..54, y=16..202)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(20, 20, 6, 182); // Vertikale Hauptstütze links
      ctx.fillRect(48, 20, 6, 182); // Vertikale Hauptstütze rechts

      // Horizontale Trägeretagen
      ctx.fillStyle = '#1e293b';
      for (let y = 26; y < 202; y += 18) {
        ctx.fillRect(20, y, 34, 4);
      }

      // Diagonale X-Fachwerkstreben
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let y = 26; y < 190; y += 18) {
        ctx.moveTo(26, y); ctx.lineTo(48, y + 18);
        ctx.moveTo(48, y); ctx.lineTo(26, y + 18);
      }
      ctx.stroke();

      // Roter Turm-Dachkran
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(16, 12, 42, 8);
      ctx.fillRect(32, 4, 10, 8);
      ctx.fillRect(48, 8, 46, 5);
      // Rotes Blinklicht an der Kranspitze
      ctx.fillStyle = '#f87171';
      ctx.fillRect(36, 1, 3, 3);

      // Quick-Disconnect Schwenkarme (eingeschwenkt/geparkt am Turm nach Raketenstart)
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 56, 16, 6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(66, 53, 5, 12);

      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 104, 16, 6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(66, 101, 5, 12);

      // 3. Starttisch (Mount Table / Stützpfeiler für Rakete - leer mit Halteklammern)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(72, 196, 12, 12);
      ctx.fillRect(128, 196, 12, 12);
      ctx.fillStyle = '#334155';
      ctx.fillRect(68, 194, 76, 5);

      // Geöffnete Halteklammern (Hold-down clamps) auf dem Starttisch
      ctx.fillStyle = '#475569';
      ctx.fillRect(78, 190, 8, 6);
      ctx.fillRect(126, 190, 8, 6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(76, 186, 5, 4);
      ctx.fillRect(131, 186, 5, 4);

      // Gelbe Sicherheits-Positionsmarkierung auf dem leeren Starttisch
      for (let x = 70; x < 140; x += 10) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, 195, 5, 3);
      }
    });

    // I) MARS-WELTRAUMHAFEN (160x224) - Modulare Raumstation-Landeplattform mit Kontroll-Cupola & Ariane-5
    createTexture('building_spaceport', 160, 224, (ctx) => {
      // 1. Schräge Titan-Stützen / Stelzen-Fundament in den Marsboden
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      for (let sx = 14; sx <= 146; sx += 18) {
        ctx.moveTo(sx, 208); ctx.lineTo(sx - 4, 224);
        ctx.moveTo(sx, 208); ctx.lineTo(sx + 4, 224);
      }
      ctx.stroke();

      // 2. Erhöhte weiße Composite-Plattform
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 204, 140, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 198, 140, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(12, 196, 136, 3);

      // Grüne & blaue LED-Anflugbefeuerung an den Plattformkanten
      ctx.fillStyle = '#10b981';
      ctx.fillRect(12, 195, 4, 4);
      ctx.fillRect(144, 195, 4, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(58, 196, 3, 3);
      ctx.fillRect(106, 196, 3, 3);

      // 3. Modulare Flugkontroll-Cupola links (x=14..58, y=134..198) - Weiße Raumstations-Kapsel
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(36, 150, 22, Math.PI, 0);
      ctx.rect(14, 150, 44, 48);
      ctx.fill();

      ctx.fillStyle = '#f8fafc'; // Lichtkante weiß
      ctx.beginPath();
      ctx.arc(36, 150, 19, Math.PI, 0);
      ctx.rect(17, 150, 38, 46);
      ctx.fill();

      // Panorama-Visor Fensterband (getöntes Cyan-Glas)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 142, 36, 18);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(20, 144, 32, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(22, 146, 28, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 146, 8, 3); // Lichtreflex

      // Stencil-Beschriftung auf dem Modul
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('ARES-T1', 20, 182);

      // Druckfeste Verbindungsschleuse (Airlock-Rohr)
      ctx.fillStyle = '#334155';
      ctx.fillRect(58, 176, 12, 22);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(60, 172, 8, 26);

      // Dach-Kommunikationsmast mit rotierender Satellitenschüssel
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(36, 134); ctx.lineTo(36, 100);
      ctx.stroke();
      // Schüssel
      ctx.beginPath();
      ctx.arc(36, 100, 10, Math.PI * 0.75, Math.PI * 1.75);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Blinkendes Beacon-Licht
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(34, 94, 4, 4);

      // 4. Landepad-Markierung [ H ] mit Orientierungskreisen (Mitte x=106, y=198)
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(106, 198, 28, Math.PI, 0);
      ctx.stroke();

      // 5. GELANDETE ARIANE 5 SCHWERLASTRAKETE (Zentralkern EPC + 2 Feststoff-Booster EAP, Mitte x=106)
      // a) Zentrale kryogene Hauptstufe (EPC, x=93..119, y=24..198)
      // Nutzlastverkleidung / Ogive-Fairing (y=24..58)
      ctx.fillStyle = '#f8fafc'; // Strahlend weiß
      ctx.beginPath();
      ctx.moveTo(106, 24);
      ctx.bezierCurveTo(116, 30, 119, 44, 119, 58);
      ctx.lineTo(93, 58);
      ctx.bezierCurveTo(93, 44, 96, 30, 106, 24);
      ctx.closePath();
      ctx.fill();

      // James Webb / Arianespace Logoband & Insignien auf der Fairing
      ctx.fillStyle = '#eab308'; // Goldene JWST-Wabe
      ctx.fillRect(104, 34, 4, 4);
      ctx.fillStyle = '#0284c7'; // Arianespace blau
      ctx.fillRect(98, 46, 16, 3);

      // Oberstufe & Interstage (ESC-A, y=58..76)
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(93, 58, 26, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(93, 58, 4, 18); // Schattierung links
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(116, 58, 2, 18); // Glanzkante rechts
      ctx.fillStyle = '#64748b';
      ctx.fillRect(93, 75, 26, 1.5);

      // Kryogener Hauptstufentank (EPC, y=76..188)
      const epcGrad = ctx.createLinearGradient(93, 0, 119, 0);
      epcGrad.addColorStop(0, '#94a3b8');
      epcGrad.addColorStop(0.2, '#f8fafc');
      epcGrad.addColorStop(0.7, '#e2e8f0');
      epcGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = epcGrad;
      ctx.fillRect(93, 76, 26, 112);

      ctx.fillStyle = '#475569';
      ctx.fillRect(98, 76, 1.5, 112);
      ctx.fillRect(113, 76, 1.5, 112);

      // Horizontale Tanknähte
      ctx.fillStyle = 'rgba(71, 85, 105, 0.4)';
      ctx.fillRect(93, 108, 26, 1.5);
      ctx.fillRect(93, 140, 26, 1.5);
      ctx.fillRect(93, 170, 26, 1.5);

      // Vulcain 2 Haupttriebwerksdüse (y=188..198)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(99, 188); ctx.lineTo(113, 188);
      ctx.lineTo(116, 198); ctx.lineTo(96, 198);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(98, 196, 16, 2);

      // b) Linker Feststoff-Booster (EAP, x=76..90, y=60..198)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(90, 60); ctx.lineTo(90, 76); ctx.lineTo(76, 76);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(90, 60); ctx.lineTo(90, 76); ctx.lineTo(82, 76);
      ctx.closePath();
      ctx.fill();

      const bGradL = ctx.createLinearGradient(76, 0, 90, 0);
      bGradL.addColorStop(0, '#94a3b8');
      bGradL.addColorStop(0.3, '#f8fafc');
      bGradL.addColorStop(0.8, '#e2e8f0');
      bGradL.addColorStop(1, '#64748b');
      ctx.fillStyle = bGradL;
      ctx.fillRect(76, 76, 14, 112);

      // Flaggenleiste & ESA-Logo links
      ctx.fillStyle = '#dc2626'; ctx.fillRect(79, 84, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(79, 87, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(79, 90, 8, 2.5);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(79, 98, 8, 6);

      // Linke Boosterdüse
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(77, 188); ctx.lineTo(89, 188);
      ctx.lineTo(91, 198); ctx.lineTo(75, 198);
      ctx.closePath();
      ctx.fill();

      // c) Rechter Feststoff-Booster (EAP, x=122..136, y=60..198)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(122, 60); ctx.lineTo(136, 76); ctx.lineTo(122, 76);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(122, 60); ctx.lineTo(128, 76); ctx.lineTo(122, 76);
      ctx.closePath();
      ctx.fill();

      const bGradR = ctx.createLinearGradient(122, 0, 136, 0);
      bGradR.addColorStop(0, '#94a3b8');
      bGradR.addColorStop(0.3, '#f8fafc');
      bGradR.addColorStop(0.8, '#e2e8f0');
      bGradR.addColorStop(1, '#64748b');
      ctx.fillStyle = bGradR;
      ctx.fillRect(122, 76, 14, 112);

      // Flaggenleiste & ESA-Logo rechts
      ctx.fillStyle = '#dc2626'; ctx.fillRect(125, 84, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(125, 87, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(125, 90, 8, 2.5);
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(125, 98, 8, 6);

      // Rechte Boosterdüse
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(123, 188); ctx.lineTo(135, 188);
      ctx.lineTo(137, 198); ctx.lineTo(121, 198);
      ctx.closePath();
      ctx.fill();

      // Lande- und Verankerungsklammern auf der Plattform
      ctx.fillStyle = '#334155';
      ctx.fillRect(72, 194, 8, 5);
      ctx.fillRect(132, 194, 8, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(80, 190, 4, 4);
      ctx.fillRect(128, 190, 4, 4);
    });

    // I2) MARS-WELTRAUMHAFEN LEER (160x224) - Modulare Raumstation ohne Schiff vor Landung / nach Start
    createTexture('building_spaceport_empty', 160, 224, (ctx) => {
      // 1. Schräge Titan-Stützen / Stelzen-Fundament
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      for (let sx = 14; sx <= 146; sx += 18) {
        ctx.moveTo(sx, 208); ctx.lineTo(sx - 4, 224);
        ctx.moveTo(sx, 208); ctx.lineTo(sx + 4, 224);
      }
      ctx.stroke();

      // 2. Erhöhte weiße Composite-Plattform
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(10, 204, 140, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 198, 140, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(12, 196, 136, 3);

      // Grüne & blaue LED-Anflugbefeuerung
      ctx.fillStyle = '#10b981';
      ctx.fillRect(12, 195, 4, 4);
      ctx.fillRect(144, 195, 4, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(58, 196, 3, 3);
      ctx.fillRect(106, 196, 3, 3);

      // 3. Modulare Flugkontroll-Cupola links (x=14..58, y=134..198)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(36, 150, 22, Math.PI, 0);
      ctx.rect(14, 150, 44, 48);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(36, 150, 19, Math.PI, 0);
      ctx.rect(17, 150, 38, 46);
      ctx.fill();

      // Panorama-Visor Fensterband
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 142, 36, 18);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(20, 144, 32, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(22, 146, 28, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(26, 146, 8, 3);

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText('ARES-T1', 20, 182);

      // Druckfeste Verbindungsschleuse
      ctx.fillStyle = '#334155';
      ctx.fillRect(58, 176, 12, 22);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(60, 172, 8, 26);

      // Dach-Kommunikationsmast
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(36, 134); ctx.lineTo(36, 100);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(36, 100, 10, Math.PI * 0.75, Math.PI * 1.75);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(34, 94, 4, 4);

      // 4. Frei sichtbares Landepad mit doppelten Leitkreisen & Landekreuz [ H ] (Mitte x=106, y=198)
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(106, 198, 30, Math.PI, 0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(106, 198, 18, Math.PI, 0);
      ctx.stroke();

      // Landemarkierung [ H ]
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(96, 195, 5, 5);
      ctx.fillRect(111, 195, 5, 5);
      ctx.fillRect(96, 197, 20, 2);
    });

    // J) ARES-HQ (100x82) - Weiße Mars-Kommandozentrale mit Druckkuppel und Probenlabor
    createTexture('building_mars_hq', 100, 82, (ctx) => {
      // Fundament und Stützen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 76, 100, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, 72, 94, 5);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 14; x <= 86; x += 12) {
        ctx.moveTo(x, 65); ctx.lineTo(x - 2, 74);
        ctx.moveTo(x, 65); ctx.lineTo(x + 2, 74);
      }
      ctx.stroke();

      // Weiße Hauptfassade wie die übrigen Marsgebäude
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(8, 27, 84, 45);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(10, 25, 80, 43);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 25, 80, 4);

      // Kommandofenster
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(16, 35, 68, 25);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(18, 37, 64, 21);
      for (const x of [22, 43, 64]) {
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(x, 42, 14, 10);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(x + 4, 45, 6, 2);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(x + 11, 39, 2, 2);
      }

      // Weiße Druckkuppel mit dunklem Innenring
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(50, 25, 18, Math.PI, 0);
      ctx.lineTo(68, 38);
      ctx.lineTo(32, 38);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(50, 25, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Eingang und Beschriftung
      ctx.fillStyle = '#334155';
      ctx.fillRect(42, 62, 16, 10);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(45, 65, 10, 5);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 5px sans-serif';
      ctx.fillText('ARES HQ', 37, 33);

      // Kommunikationsantenne
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(86, 12); ctx.lineTo(86, 36);
      ctx.moveTo(81, 19); ctx.lineTo(91, 19);
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(84, 7, 4, 4);
    });

    // K) MARS-DEPOT (100x75) - Geodätische Druckkuppel, weißes Habitat-Modul & Solarfeld
    createTexture('building_mars_depot', 100, 75, (ctx) => {
      // 1. Schräge Titan-Fundamentstützen in den Marsboden
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 12; x <= 88; x += 12) {
        ctx.moveTo(x, 66); ctx.lineTo(x - 2, 74);
        ctx.moveTo(x, 66); ctx.lineTo(x + 2, 74);
      }
      ctx.stroke();

      // Trägerplattform
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 64, 84, 4);

      // 2. Horizontales zylindrisches Habitat-Modul links (x=8..36, y=40..66) - wie "R-01" / Modul 3
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(14, 53, 11, Math.PI * 0.5, Math.PI * 1.5);
      ctx.rect(14, 42, 20, 22);
      ctx.fill();

      ctx.fillStyle = '#f8fafc'; // Glanzkante
      ctx.beginPath();
      ctx.arc(14, 53, 9, Math.PI * 0.5, Math.PI * 1.5);
      ctx.rect(14, 44, 18, 18);
      ctx.fill();

      // Runde Druckschleuse am Modulende
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(14, 53, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8'; // Sichtfenster / Status
      ctx.beginPath();
      ctx.arc(14, 53, 3, 0, Math.PI * 2);
      ctx.fill();

      // Modul-Kennzeichnung
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 5.5px sans-serif';
      ctx.fillText('M-01', 20, 50);
      ctx.font = '4.5px sans-serif';
      ctx.fillText('DEPOT', 19, 57);

      // Verbindungskorridor (Airlock-Tunnel) zwischen Kapsel und Kuppel
      ctx.fillStyle = '#334155';
      ctx.fillRect(32, 48, 8, 14);
      ctx.fillStyle = '#cbd5e1';
      for (let rx = 33; rx <= 39; rx += 2.5) {
        ctx.fillRect(rx, 47, 1.5, 16); // Balg-Falten des Tunnels
      }

      // 3. DIE GROSSE WEISSE GEODÄTISCHE KUPPEL (Mitte, x=38..78, y=20..66)
      const cx = 58;
      const cy = 64;
      const r = 24;

      // Kuppel-Körper (dunkel getönte, solar-reflektierende Dreiecks-Facetten)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.fill();

      // Reflektierende Innenfacetten mit Kupfer/Bronze/Cyan-Schimmer
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5, Math.PI, 0);
      ctx.fill();

      // Geodätische Facetten & Strebennetz (Weißes Titan-Fachwerk wie im Referenzbild)
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.8;

      // Hauptstreben
      ctx.beginPath();
      // Apex nach unten
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx - 14, cy - 13);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + 14, cy - 13);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy - 14);

      // Horizontale Ebenen
      ctx.moveTo(cx - 20, cy - 13); ctx.lineTo(cx + 20, cy - 13);
      ctx.moveTo(cx - 24, cy); ctx.lineTo(cx + 24, cy);

      // Diagonale Dreiecke
      ctx.moveTo(cx - 14, cy - 13); ctx.lineTo(cx - 24, cy);
      ctx.moveTo(cx - 14, cy - 13); ctx.lineTo(cx - 8, cy);
      ctx.moveTo(cx + 14, cy - 13); ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx + 14, cy - 13); ctx.lineTo(cx + 24, cy);

      ctx.moveTo(cx - 8, cy); ctx.lineTo(cx, cy - 14);
      ctx.moveTo(cx + 8, cy); ctx.lineTo(cx, cy - 14);
      ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy);

      // Kuppel-Außenbogen
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.stroke();

      // Apex-Knotenpunkt & Antenne auf der Kuppel
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 2.5, cy - r - 2, 5, 3);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r - 2); ctx.lineTo(cx, cy - r - 10);
      ctx.stroke();
      ctx.fillStyle = '#10b981'; // Grünes Telemetrie-Licht
      ctx.fillRect(cx - 1, cy - r - 12, 2, 2);

      // 4. Photovoltaik-Solarfeld auf dem Marsboden rechts (x=76..96, y=56..72) - wie im Referenzbild!
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(76, 58, 20, 12);
      // Solarmodule (Photovoltaik-Blau)
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(77, 59, 8, 4.5);
      ctx.fillRect(87, 59, 8, 4.5);
      ctx.fillRect(77, 64.5, 8, 4.5);
      ctx.fillRect(87, 64.5, 8, 4.5);
      // Silberne Busbars / Leiterbahnen
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(81, 59, 0.8, 10);
      ctx.fillRect(91, 59, 0.8, 10);
    });

    // K) MARS-HANGAR (105x75) - Modulares Raumstation-Hangar-Labor (wie "3 VEHICLE HANGAR" im Referenzbild)
    createTexture('building_mars_hangar', 105, 75, (ctx) => {
      // 1. Schräge Titan-Stützen / Stelzen-Fundament
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 12; x <= 92; x += 14) {
        ctx.moveTo(x, 68); ctx.lineTo(x - 3, 75);
        ctx.moveTo(x, 68); ctx.lineTo(x + 3, 75);
      }
      ctx.stroke();

      // Bodenplatte
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 66, 88, 4);

      // 2. Weißes Hauptmodul mit abgerundeten Ecken (x=10..94, y=24..68)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(16, 24); ctx.lineTo(88, 24);
      ctx.arcTo(94, 24, 94, 30, 6);
      ctx.lineTo(94, 66);
      ctx.lineTo(10, 66);
      ctx.lineTo(10, 30);
      ctx.arcTo(10, 24, 16, 24, 6);
      ctx.fill();

      // Glänzende weiße Frontplatte
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(16, 26); ctx.lineTo(88, 26);
      ctx.arcTo(92, 26, 92, 32, 5);
      ctx.lineTo(92, 64);
      ctx.lineTo(12, 64);
      ctx.lineTo(12, 32);
      ctx.arcTo(12, 26, 16, 26, 5);
      ctx.fill();

      // 3. Stencil-Beschriftung links: "03 VEHICLE HANGAR" (exakt wie im Referenzbild!)
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 13px sans-serif';
      ctx.fillText('3', 17, 44);
      ctx.font = 'bold 4.5px sans-serif';
      ctx.fillText('VEHICLE', 15, 50);
      ctx.fillText('HANGAR', 15, 55);

      // Kleines Beobachtungsfenster links
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(15, 58, 14, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, 59, 12, 2);

      // 4. Großes Druckfestes Fahrzeug-Einfahrtstor (Mitte-Rechts, x=36..86, y=32..66)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(36, 32, 50, 34);

      // Gelb-schwarze Sicherheits-Warnschraffur über dem Tor
      for (let wx = 36; wx < 86; wx += 6) {
        ctx.fillStyle = ((wx / 6) % 2 === 0) ? '#f59e0b' : '#0f172a';
        ctx.fillRect(wx, 32, 6, 3.5);
      }

      // Tor-Segmente / Druckschotten
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(38, 36, 46, 14);
      ctx.fillRect(38, 51, 46, 14);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(38, 36, 46, 29);

      // Leuchtende Cyan-Energiefeld-Dichtung / Statusbalken
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(40, 49.5, 42, 1.8);
      ctx.fillStyle = '#10b981'; // Grünes Bereit-Licht
      ctx.fillRect(40, 37, 3, 3);
      ctx.fillRect(79, 37, 3, 3);

      // 5. Dach-Ausrüstung: Satellitenschüssel, Radiator-Finnen & Antennenmast
      // Satellitenschüssel links
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(30, 24); ctx.lineTo(30, 15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(30, 13, 6, Math.PI * 0.8, Math.PI * 1.8);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Wärmetauscher / Radiator-Paneele in der Mitte
      ctx.fillStyle = '#334155';
      ctx.fillRect(46, 16, 26, 8);
      ctx.fillStyle = '#64748b';
      for (let fx = 48; fx < 70; fx += 4) {
        ctx.fillRect(fx, 14, 2, 10);
      }

      // Langer Kommunikationsmast rechts mit rotem Flugsicherungs-Beacon
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(84, 24); ctx.lineTo(84, 6);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(83, 4, 2.5, 2.5);

      // Verbindungsstutzen rechts zu weiteren Stationsmodulen
      ctx.fillStyle = '#334155';
      ctx.fillRect(94, 46, 6, 14);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(96, 44, 3, 18);
    });

    // K-FABRIK) MARS-FABRIK (105x75) - Industrielles Veredelungs- & Synthesewerk
    createTexture('building_mars_factory', 105, 75, (ctx) => {
      // 1. Schräge Titan-Fundamentstützen
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 14; x <= 92; x += 13) {
        ctx.moveTo(x, 68); ctx.lineTo(x - 2.5, 75);
        ctx.moveTo(x, 68); ctx.lineTo(x + 2.5, 75);
      }
      ctx.stroke();

      // Basis-Trägerplattform
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 66, 89, 4);

      // 2. Industrieller Synthese-Baukörper (Schwerer weißer Habitat-Rumpf)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(14, 28); ctx.lineTo(91, 28);
      ctx.arcTo(97, 28, 97, 34, 6);
      ctx.lineTo(97, 66);
      ctx.lineTo(8, 66);
      ctx.lineTo(8, 34);
      ctx.arcTo(8, 28, 14, 28, 6);
      ctx.fill();

      // Glanzfläche
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(10, 30, 85, 34);

      // Stencil-Beschriftung links: "02 FABRIK / SYNTHESIS"
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 13px sans-serif';
      ctx.fillText('2', 14, 46);
      ctx.font = 'bold 4.5px sans-serif';
      ctx.fillText('MARS', 12, 52);
      ctx.fillText('FABRIK', 12, 57);

      // 3. Laser-Schmelzkammer / Reaktorschacht (Mitte-Rechts, x=34..70, y=36..64)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(34, 35, 38, 29);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(34, 35, 38, 29);

      // Schmelzofen-Glühen (Bernstein / Magma-Orange)
      ctx.fillStyle = '#f97316';
      ctx.fillRect(38, 40, 30, 18);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(41, 43, 24, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(47, 47, 12, 4);

      // Hitzeschutz-Rippen rechts (x=76..92, y=36..64)
      ctx.fillStyle = '#334155';
      ctx.fillRect(76, 36, 17, 27);
      ctx.fillStyle = '#d97706';
      for (let y = 38; y <= 60; y += 4.5) {
        ctx.fillRect(78, y, 13, 2.5);
      }

      // 4. Dach-Industrieausrüstung: Plasma-Filtertürme & Kaminrohre
      ctx.fillStyle = '#475569';
      ctx.fillRect(26, 12, 7, 16);
      ctx.fillRect(48, 16, 8, 12);
      ctx.fillRect(66, 10, 6, 18);

      // Hitzekappen
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(24, 10, 11, 3);
      ctx.fillRect(46, 14, 12, 3);
      ctx.fillRect(64, 8, 10, 3);

      // Filter-Glimmen
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(27, 11, 5, 2);
      ctx.fillRect(67, 9, 4, 2);

      // Statusleuchte
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(18, 32, 4, 2.5);
    });

    // K-LABOR) ARES-FORSCHUNGSLABOR (100x75) - Biosphären- & Exobiologie-Forschungskuppel
    createTexture('building_mars_lab', 100, 75, (ctx) => {
      // 1. Schräge Titan-Stützen
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 12; x <= 88; x += 13) {
        ctx.moveTo(x, 68); ctx.lineTo(x - 2, 75);
        ctx.moveTo(x, 68); ctx.lineTo(x + 2, 75);
      }
      ctx.stroke();

      // Basisplattform
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 66, 84, 4);

      // 2. Modulares Labor links (x=8..42, y=34..66)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(14, 34); ctx.lineTo(42, 34);
      ctx.lineTo(42, 66); ctx.lineTo(8, 66); ctx.lineTo(8, 40);
      ctx.arcTo(8, 34, 14, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(10, 36, 30, 28);

      // Stencil "04 ARES / LAB"
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 12px sans-serif';
      ctx.fillText('4', 14, 48);
      ctx.font = 'bold 4.5px sans-serif';
      ctx.fillText('ARES', 13, 54);
      ctx.fillText('LABOR', 13, 59);

      // Digitaler Scanner-Sensor links
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(25, 42, 14, 16);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(27, 45, 10, 10);
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(29, 47, 6, 2);

      // 3. Große Biosphären-Glaskuppel rechts (cx=68, cy=66, r=26)
      const cx = 68;
      const cy = 66;
      const r = 26;

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.fill();

      // Exobiologie-Glimmen (Grün/Cyan-Kristallisationskammer)
      ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 2, Math.PI, 0);
      ctx.fill();

      // Geodätische Titan-Wabenstreben
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx - 15, cy - 14);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + 15, cy - 14);
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy - 15);
      ctx.moveTo(cx - 22, cy - 14); ctx.lineTo(cx + 22, cy - 14);
      ctx.moveTo(cx - 15, cy - 14); ctx.lineTo(cx - 26, cy);
      ctx.moveTo(cx + 15, cy - 14); ctx.lineTo(cx + 26, cy);
      ctx.moveTo(cx - 15, cy - 14); ctx.lineTo(cx, cy);
      ctx.moveTo(cx + 15, cy - 14); ctx.lineTo(cx, cy);
      ctx.stroke();

      // 4. Parabol-Uplink-Antenne auf dem Labordach
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(22, 34); ctx.lineTo(22, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(22, 16, 7, Math.PI * 0.7, Math.PI * 1.8);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Telemetrie-Pulslicht
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(21, 8, 2.5, 2.5);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(cx - 1, cy - r - 3, 2.5, 2.5);
    });

    // K2) MARS-BAUPLATZ (80x36) - Holografische Vermessungsbojen & Titan-Bodenanker
    createTexture('building_plot_mars', 80, 36, (ctx) => {
      // 4 Titan-Bodenankerplatten auf dem Marsboden
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 28, 14, 5);
      ctx.fillRect(60, 28, 14, 5);
      ctx.fillRect(24, 30, 12, 4);
      ctx.fillRect(44, 30, 12, 4);

      // 2 Holografische Vermessungs-Pylonen mit Laser-Markern
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11, 14, 4, 15);
      ctx.fillRect(65, 14, 4, 15);

      // Cyan Laser-Projektionsspitzen
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(11, 12, 4, 3);
      ctx.fillRect(65, 12, 4, 3);

      // Holografische Laser-Projektionslinie zwischen den Pylonen
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(15, 13); ctx.lineTo(65, 13);
      ctx.stroke();
      ctx.setLineDash([]);

      // Stencil-Text
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 5px sans-serif';
      ctx.fillText('SITE SURVEY // RESERVED', 12, 25);
    });

    // L) CUTSCENE ASSETS: DETAILLIERTE MULTISTAGE-RAKETE (40x84), ERDE & MARS
    // L) CUTSCENE ASSET: ARIANE 5 SCHWERLASTRAKETE (64x192) - Zentralkern EPC & 2 Feststoff-Booster EAP
    createTexture('cutscene_rocket', 64, 192, (ctx) => {
      // 1. ZENTRALE HAUPTSTUFE (EPC, x=19..45, y=4..184, Mitte x=32)
      // a) Nutzlastverkleidung / Ogive-Fairing (y=4..44)
      ctx.fillStyle = '#f8fafc'; // Strahlend weiß
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.bezierCurveTo(42, 10, 45, 26, 45, 44);
      ctx.lineTo(19, 44);
      ctx.bezierCurveTo(19, 26, 22, 10, 32, 4);
      ctx.closePath();
      ctx.fill();

      // Schattierung links auf der Fairing
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.bezierCurveTo(25, 10, 19, 26, 19, 44);
      ctx.lineTo(23, 44);
      ctx.bezierCurveTo(23, 26, 27, 10, 32, 4);
      ctx.closePath();
      ctx.fill();

      // Glanzkante rechts (folgt exakt der geschwungenen Fairing-Kurve ohne Überstand)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 4);
      ctx.bezierCurveTo(40, 10, 44, 26, 44, 44);
      ctx.lineTo(42, 44);
      ctx.bezierCurveTo(42, 26, 38, 11, 32, 4);
      ctx.closePath();
      ctx.fill();

      // Nutzlast-Insignien auf der Fairing
      ctx.fillStyle = '#eab308'; // Goldene James-Webb-Wabe (JWST)
      ctx.fillRect(30, 16, 4, 4);
      ctx.fillStyle = '#0284c7'; // Blauer Arianespace-Schriftzug
      ctx.fillRect(24, 28, 16, 3);
      ctx.fillStyle = '#1e293b'; // ESA-Emblem
      ctx.fillRect(29, 36, 6, 2.5);

      // b) Oberstufe & Interstage (ESC-A, y=44..62)
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(19, 44, 26, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(19, 44, 4, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(42, 44, 2, 18);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(19, 61, 26, 1.5); // Stufentrennring

      // c) Kryogener Hauptstufentank (EPC, y=62..174)
      const epcGrad = ctx.createLinearGradient(19, 0, 45, 0);
      epcGrad.addColorStop(0, '#94a3b8');
      epcGrad.addColorStop(0.2, '#f8fafc');
      epcGrad.addColorStop(0.7, '#e2e8f0');
      epcGrad.addColorStop(1, '#64748b');
      ctx.fillStyle = epcGrad;
      ctx.fillRect(19, 62, 26, 112);

      // Vertikaler Treibstoff- & Kabelkanal (Raceway)
      ctx.fillStyle = '#475569';
      ctx.fillRect(24, 62, 1.5, 112);
      ctx.fillRect(39, 62, 1.5, 112);

      // Horizontale Tanksegment-Schweißnähte
      ctx.fillStyle = 'rgba(71, 85, 105, 0.4)';
      ctx.fillRect(19, 94, 26, 1.5);
      ctx.fillRect(19, 126, 26, 1.5);
      ctx.fillRect(19, 156, 26, 1.5);

      // Schriftzug-Akzent auf dem Hauptstufentank
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(30, 102, 4, 22);

      // d) Vulcain 2 Haupttriebwerksdüse (y=174..184)
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(25, 174); ctx.lineTo(39, 174);
      ctx.lineTo(42, 184); ctx.lineTo(22, 184);
      ctx.closePath();
      ctx.fill();
      // Glühender Düsenaustritt
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(23, 182, 18, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(27, 182, 10, 2);

      // 2. LINKER FESTSTOFF-BOOSTER (EAP, x=5..19, y=46..184, Mitte x=12)
      // a) Nach innen geneigte konische Boosterspitze (y=46..62)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(19, 46);
      ctx.lineTo(19, 62);
      ctx.lineTo(5, 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(19, 46); ctx.lineTo(19, 62); ctx.lineTo(11, 62);
      ctx.closePath();
      ctx.fill();

      // b) Booster-Rumpf (y=62..174)
      const bGradL = ctx.createLinearGradient(5, 0, 19, 0);
      bGradL.addColorStop(0, '#94a3b8');
      bGradL.addColorStop(0.3, '#f8fafc');
      bGradL.addColorStop(0.8, '#e2e8f0');
      bGradL.addColorStop(1, '#64748b');
      ctx.fillStyle = bGradL;
      ctx.fillRect(5, 62, 14, 112);

      // Europäische Flaggenleiste auf dem Booster
      ctx.fillStyle = '#dc2626'; ctx.fillRect(8, 70, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(8, 73, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(8, 76, 8, 2.5);

      // ESA-Logo
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(8, 84, 8, 6);

      // CNES-Logo
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 128, 8, 3);

      // c) Booster-Schubdüse & Heckschürze (y=174..184)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(6, 174); ctx.lineTo(18, 174);
      ctx.lineTo(20, 184); ctx.lineTo(4, 184);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(5, 182, 14, 2);

      // 3. RECHTER FESTSTOFF-BOOSTER (EAP, x=45..59, y=46..184, Mitte x=52)
      // a) Nach innen geneigte konische Boosterspitze (y=46..62)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(45, 46);
      ctx.lineTo(59, 62);
      ctx.lineTo(45, 62);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(45, 46); ctx.lineTo(51, 62); ctx.lineTo(45, 62);
      ctx.closePath();
      ctx.fill();

      // b) Booster-Rumpf (y=62..174)
      const bGradR = ctx.createLinearGradient(45, 0, 59, 0);
      bGradR.addColorStop(0, '#64748b');
      bGradR.addColorStop(0.3, '#f8fafc');
      bGradR.addColorStop(0.8, '#e2e8f0');
      bGradR.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bGradR;
      ctx.fillRect(45, 62, 14, 112);

      // Europäische Flaggenleiste auf dem Booster
      ctx.fillStyle = '#dc2626'; ctx.fillRect(48, 70, 8, 2.5);
      ctx.fillStyle = '#2563eb'; ctx.fillRect(48, 73, 8, 2.5);
      ctx.fillStyle = '#eab308'; ctx.fillRect(48, 76, 8, 2.5);

      // ESA-Logo
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(48, 84, 8, 6);

      // CNES-Logo
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(48, 128, 8, 3);

      // c) Booster-Schubdüse & Heckschürze (y=174..184)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(46, 174); ctx.lineTo(58, 174);
      ctx.lineTo(60, 184); ctx.lineTo(44, 184);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(45, 182, 14, 2);

      // 4. VERBINDUNGS- & TRENNBESCHLÄGE ZWISCHEN BOOSTERN & KERN
      ctx.fillStyle = '#334155';
      ctx.fillRect(15, 62, 5, 4);
      ctx.fillRect(44, 62, 5, 4);
      ctx.fillRect(15, 166, 5, 4);
      ctx.fillRect(44, 166, 5, 4);
    });
  }
}
