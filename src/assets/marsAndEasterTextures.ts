import type Phaser from "phaser";
import type { AssetLoaderHost, CreateTextureFn } from "./AssetLoader.js";

export function registerMarsAndEasterTextures(
  createTexture: CreateTextureFn,
  TILE_SIZE: number,
  _AssetLoader: AssetLoaderHost,
  _scene?: Phaser.Scene
): void {
    // =======================================================
    // 5. MARS-WELT: LEICHTGEWICHTIGE PROZEDURALE TEXTUREN
    //    (~22 kompakte Texturen statt 2.982 Atlas-/Rover-Frames)
    // =======================================================
    const drawMarsTile = (
      key: string,
      base: string,
      dark: string,
      light: string,
      accent: string | null = null
    ): void => {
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
      // Natürlicher Marsgestein-Hintergrund (wie Nachbar-Tiles, ohne Rahmen)
      ctx.fillStyle = '#473633';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#302220';
      ctx.fillRect(3, 5, 8, 5);
      ctx.fillRect(19, 13, 9, 5);
      ctx.fillRect(7, 23, 9, 5);
      ctx.fillStyle = '#5e4945';
      ctx.fillRect(15, 4, 6, 3);
      ctx.fillRect(4, 16, 6, 3);

      // Feine, verzweigte Eis- & Wasseradern im Gestein
      const drawVeins = (color: string, width: number) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        // Hauptader diagonal durch den Fels
        ctx.moveTo(4, 26);
        ctx.lineTo(10, 20);
        ctx.lineTo(15, 16);
        ctx.lineTo(22, 11);
        ctx.lineTo(28, 6);
        // Nebenast oben links
        ctx.moveTo(15, 16);
        ctx.lineTo(11, 10);
        ctx.lineTo(7, 5);
        // Nebenast rechts unten
        ctx.moveTo(15, 16);
        ctx.lineTo(21, 20);
        ctx.lineTo(26, 25);
        // Feiner Seitenriss links
        ctx.moveTo(10, 20);
        ctx.lineTo(5, 18);
        ctx.stroke();
      };

      // Sanfter Tiefen-Glanz, dann klare Wasseradern, dann helle Glitzer-Kerne
      drawVeins('rgba(8, 145, 178, 0.45)', 3.2);
      drawVeins('#22d3ee', 1.4);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(14, 15, 2, 2);
      ctx.fillRect(21, 10, 1.5, 1.5);
      ctx.fillRect(10, 19, 1.5, 1.5);
      ctx.fillRect(21, 19, 1.5, 1.5);

      // Nur der normale dezente Block-Trennstrich wie bei allen anderen Steinen
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 31, 31);
    });

    // ALIEN-BAUPLAN-MONOLITH (32x32) - Geheime Xeno-Technologie tief im Mars
    createTexture('tile_mars_alien_blueprint', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Mars-Basalt-Hintergrund
      ctx.fillStyle = '#33242a';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#24181e';
      ctx.fillRect(2, 4, 8, 6);
      ctx.fillRect(21, 22, 9, 6);

      // Leuchtende Xeno-Energieaura hinter dem Monolithen
      ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.beginPath();
      ctx.arc(16, 16, 13, 0, Math.PI * 2);
      ctx.fill();

      // Obsidian-Monolith / Alien-Datenplatte (sechseckig)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(16, 3);
      ctx.lineTo(26, 9);
      ctx.lineTo(26, 23);
      ctx.lineTo(16, 29);
      ctx.lineTo(6, 23);
      ctx.lineTo(6, 9);
      ctx.closePath();
      ctx.fill();

      // Leuchtende smaragdgrüne & violette Alien-Schaltkreise
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(16, 7); ctx.lineTo(16, 25);
      ctx.moveTo(10, 12); ctx.lineTo(22, 20);
      ctx.moveTo(22, 12); ctx.lineTo(10, 20);
      ctx.stroke();

      // Zentrales Alien-Holokern-Auge
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(16, 16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(15, 15, 2, 2);

      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 31, 31);
    });

    // VERSCHÜTTETE MARS-SONDE / DATENKERN (32x32)
    createTexture('tile_mars_probe', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Natürlicher Marsgestein-Hintergrund
      ctx.fillStyle = '#473633';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#302220';
      ctx.fillRect(3, 5, 8, 5);
      ctx.fillRect(20, 21, 9, 5);
      ctx.fillStyle = '#5e4945';
      ctx.fillRect(16, 4, 7, 3);

      // Verschütteter blauer Solarflügel schräg links unten
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(4, 21); ctx.lineTo(13, 15); ctx.lineTo(16, 20); ctx.lineTo(7, 26); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(7, 19, 6, 1.5);
      ctx.fillRect(9, 21.5, 5, 1.2);

      // Gold-Folien-Sondenkörper (MLI-Thermalfolie) in der Mitte
      ctx.fillStyle = '#92400e';
      ctx.fillRect(11, 10, 12, 11);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(12, 11, 10, 9);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(13, 12, 5, 3);
      ctx.fillRect(18, 16, 3, 2);

      // Kleine Parabol-Antenne & Daten-LED oben rechts
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(21, 11); ctx.lineTo(25, 6);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(24, 5, 3, 2.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(25, 5.5, 1, 1);

      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 31, 31);
    });

    // ALIEN-BAUPLAN-MONOLITH (32x32) - Geheime Xeno-Technologie tief im Mars
    createTexture('tile_mars_alien_blueprint', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkler Mars-Basalt-Hintergrund
      ctx.fillStyle = '#33242a';
      ctx.fillRect(0, 0, 32, 32);
      ctx.fillStyle = '#24181e';
      ctx.fillRect(2, 4, 8, 6);
      ctx.fillRect(21, 22, 9, 6);

      // Leuchtende Xeno-Energieaura hinter dem Monolithen
      ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
      ctx.beginPath();
      ctx.arc(16, 16, 13, 0, Math.PI * 2);
      ctx.fill();

      // Obsidian-Monolith / Alien-Datenplatte (sechseckig)
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(16, 3);
      ctx.lineTo(26, 9);
      ctx.lineTo(26, 23);
      ctx.lineTo(16, 29);
      ctx.lineTo(6, 23);
      ctx.lineTo(6, 9);
      ctx.closePath();
      ctx.fill();

      // Leuchtende smaragdgrüne & violette Alien-Schaltkreise
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(16, 7); ctx.lineTo(16, 25);
      ctx.moveTo(10, 12); ctx.lineTo(22, 20);
      ctx.moveTo(22, 12); ctx.lineTo(10, 20);
      ctx.stroke();

      // Zentrales Alien-Holokern-Auge
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(16, 16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(15, 15, 2, 2);

      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, 31, 31);
    });

    // 1. BASALT (Kantige, gestufte Vulkan-Basaltsäulen)
    createTexture('ore_basalt', TILE_SIZE, TILE_SIZE, (ctx) => {
      const drawColumn = (x: number, y: number, w: number, h: number): void => {
        // Dunkler Schatten-Sockel
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + 2, w, h);
        // Hauptkörper (Basaltgrau)
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 1, y + 3, w - 2, h - 2);
        // Linke Lichtflanke
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 1, y + 3, Math.max(2, Math.floor((w - 2) / 2)), h - 3);
        // Abgeschrägte Deckfläche (Hexagon-Kappe)
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(x, y + 3);
        ctx.lineTo(x + Math.floor(w / 2), y);
        ctx.lineTo(x + w, y + 3);
        ctx.lineTo(x + w - 1, y + 5);
        ctx.lineTo(x + 1, y + 5);
        ctx.closePath();
        ctx.fill();
        // Kantenreflex
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 2, y + 2, Math.max(2, w - 5), 1);
      };

      drawColumn(3, 10, 8, 17);
      drawColumn(12, 4, 9, 23);
      drawColumn(22, 12, 7, 15);
    });

    // 2. ANDESIT (Diagonale, scharfkantige Gesteinsplatten mit hellen Feldspat-Einsprenglingen)
    createTexture('ore_andesit', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkle Fassung der geschichteten Platten
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(2, 16); ctx.lineTo(17, 3); ctx.lineTo(24, 7); ctx.lineTo(9, 20); ctx.closePath();
      ctx.moveTo(8, 25); ctx.lineTo(23, 11); ctx.lineTo(30, 16); ctx.lineTo(15, 29); ctx.closePath();
      ctx.fill();

      // Helle Andesit-Plattenkörper
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(4, 15); ctx.lineTo(17, 5); ctx.lineTo(22, 8); ctx.lineTo(9, 18); ctx.closePath();
      ctx.moveTo(10, 24); ctx.lineTo(23, 13); ctx.lineTo(28, 16); ctx.lineTo(15, 27); ctx.closePath();
      ctx.fill();

      // Scharfe obere Bruchkanten
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, 8, 6, 2);
      ctx.fillRect(16, 17, 6, 2);

      // Charakteristische helle Feldspat-Einsprenglinge
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(7, 14, 2, 2);
      ctx.fillRect(16, 6, 2, 2);
      ctx.fillRect(13, 22, 2, 2);
      ctx.fillRect(23, 14, 2, 2);
    });

    // 3. OLIVIN (Cluster aus kleinen, facettierten Peridot-Rautenkristallen)
    createTexture('ore_olivin', TILE_SIZE, TILE_SIZE, (ctx) => {
      const drawCrystal = (cx: number, cy: number, rx: number, ry: number): void => {
        // Dunkelgrüne Fassung
        ctx.fillStyle = '#365314';
        ctx.beginPath();
        ctx.moveTo(cx, cy - ry - 1);
        ctx.lineTo(cx + rx + 1, cy);
        ctx.lineTo(cx, cy + ry + 1);
        ctx.lineTo(cx - rx - 1, cy);
        ctx.closePath();
        ctx.fill();

        // Sattes Olivgrün
        ctx.fillStyle = '#84cc16';
        ctx.beginPath();
        ctx.moveTo(cx, cy - ry);
        ctx.lineTo(cx + rx, cy);
        ctx.lineTo(cx, cy + ry);
        ctx.lineTo(cx - rx, cy);
        ctx.closePath();
        ctx.fill();

        // Obere helle Facette
        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.moveTo(cx, cy - ry);
        ctx.lineTo(cx + Math.max(1, rx - 1), cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - Math.max(1, rx - 1), cy);
        ctx.closePath();
        ctx.fill();

        // Glanzpunkt
        ctx.fillStyle = '#ecfccb';
        ctx.fillRect(cx - 1, cy - Math.max(1, Math.floor(ry / 2)), 2, 1);
      };

      drawCrystal(9, 10, 5, 6);
      drawCrystal(21, 9, 4, 5);
      drawCrystal(15, 19, 6, 7);
      drawCrystal(25, 22, 4, 4);
      drawCrystal(6, 22, 3, 4);
    });

    // 4. KARBONAT (Geschwungene, geschichtete Bernstein-/Travertin-Bänder)
    createTexture('ore_karbonat', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkle ockerbraune Bänderfassung
      ctx.strokeStyle = '#78350f';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(3, 11);
      ctx.quadraticCurveTo(13, 5, 21, 12);
      ctx.quadraticCurveTo(26, 15, 29, 10);
      ctx.moveTo(3, 23);
      ctx.quadraticCurveTo(11, 17, 19, 24);
      ctx.quadraticCurveTo(25, 28, 29, 22);
      ctx.stroke();

      // Warmes Karbonat-Goldorange
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      // Helle Kalkspat-Ader in der Bandmitte
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Feine Kristall-Glitzerpunkte auf den Wellenkämmen
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(10, 7, 2, 2);
      ctx.fillRect(22, 11, 2, 1);
      ctx.fillRect(9, 19, 2, 2);
      ctx.fillRect(22, 24, 2, 1);
    });

    // 5. ARES-KERNKRISTALL (Strahlende, mehrzackige Violett-Kristalldruse)
    createTexture('ore_supernova', TILE_SIZE, TILE_SIZE, (ctx) => {
      // Dunkelvioletter Kristall-Umriss (Hauptspitze + 2 flankierende Spitzen)
      ctx.fillStyle = '#3b0764';
      ctx.beginPath();
      // Hauptkristall in der Mitte
      ctx.moveTo(16, 2); ctx.lineTo(22, 14); ctx.lineTo(18, 29); ctx.lineTo(14, 29); ctx.lineTo(10, 14); ctx.closePath();
      // Linker Nebenkristall schräg
      ctx.moveTo(4, 10); ctx.lineTo(13, 17); ctx.lineTo(12, 27); ctx.lineTo(6, 23); ctx.closePath();
      // Rechter Nebenkristall schräg
      ctx.moveTo(28, 11); ctx.lineTo(26, 24); ctx.lineTo(19, 27); ctx.lineTo(19, 17); ctx.closePath();
      ctx.fill();

      // Leuchtendes Kern-Violett
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.moveTo(16, 5); ctx.lineTo(20, 14); ctx.lineTo(17, 27); ctx.lineTo(15, 27); ctx.lineTo(12, 14); ctx.closePath();
      ctx.moveTo(6, 12); ctx.lineTo(12, 18); ctx.lineTo(11, 25); ctx.lineTo(7, 22); ctx.closePath();
      ctx.moveTo(26, 13); ctx.lineTo(24, 23); ctx.lineTo(20, 25); ctx.lineTo(20, 18); ctx.closePath();
      ctx.fill();

      // Helle Lichtfacetten
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.moveTo(16, 5); ctx.lineTo(16, 26); ctx.lineTo(13, 14); ctx.closePath();
      ctx.fill();
      ctx.fillRect(7, 14, 2, 5);
      ctx.fillRect(23, 15, 2, 5);

      // Energie-Kern & schwebende Funken
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(15, 11, 2, 3);
      ctx.fillRect(15, 5, 2, 2);
      ctx.fillRect(5, 7, 1.5, 1.5);
      ctx.fillRect(26, 7, 1.5, 1.5);
    });

    // MARS-SCHACHTEINGANG: Expeditions-Fahne & Schachtrand-Markierung (96x80)
    createTexture('building_mars_mine_flag', 96, 80, (ctx) => {
      // 1. Linker Schachtrand-Begrenzungspfosten (kleiner Alu-Poller mit Warnstreifen)
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 75, 10, 5);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(13, 58, 4, 17);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(13, 62, 4, 3);
      ctx.fillRect(13, 68, 4, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(14, 56, 2, 2);

      // 2. Rechter Schachtrand: Stabiler Aluminium-Dreibein-Sockel für die Fahnenstange
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(72, 76, 16, 4);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(74, 76);
      ctx.lineTo(79, 68);
      ctx.lineTo(81, 68);
      ctx.lineTo(86, 76);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(78, 70, 4, 6);

      // 3. Hoher Aluminium-Fahnenmast (x=79..81, y=10..74)
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(79, 10, 3, 62);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(79, 10, 1, 62);
      // Mast-Spitze (silberne Kappe + bernsteinfarbener Pin)
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(78, 8, 5, 3);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(79, 6, 3, 2);

      // 4. Raumfahrt-Querstange (hält die Fahne in der dünnen Mars-Atmosphäre straff)
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(50, 12, 30, 2);

      // 5. Mars-Expeditionsfahne (weht nach links über den Schachteingang, x=50..79, y=14..32)
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.moveTo(79, 14);
      ctx.lineTo(50, 14);
      ctx.quadraticCurveTo(52, 23, 49, 32);
      ctx.quadraticCurveTo(64, 30, 79, 32);
      ctx.closePath();
      ctx.fill();

      // Helles Mars-Orange als Hauptfläche
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(78, 15);
      ctx.lineTo(52, 15);
      ctx.quadraticCurveTo(53, 22, 51, 30);
      ctx.quadraticCurveTo(64, 28, 78, 30);
      ctx.closePath();
      ctx.fill();

      // Weiß-Goldener ARES-Querstreifen & Chevron-Symbol auf der Fahne
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(52, 21, 26, 3);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(64, 17);
      ctx.lineTo(68, 22);
      ctx.lineTo(64, 27);
      ctx.lineTo(62, 25);
      ctx.lineTo(65, 22);
      ctx.lineTo(62, 19);
      ctx.closePath();
      ctx.fill();

      // Dezente Falten-Schattierung
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(58, 15, 2, 15);
      ctx.fillRect(70, 15, 2, 15);
    });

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

    // I2) MARS-BIODOME (228x90) - Realistischer Mars-Gewächshaus- & Habitat-Komplex (Kuppel + Rippen-Tunnel + Druckmodule)
    const drawMarsBiodome = (ctx: CanvasRenderingContext2D, state: 'idle' | 'active' | 'dry'): void => {
      // Bodenschatten & Fundament-Auflage
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(4, 85, 220, 5);

      // 1) HINTERGRUND-KUPPEL (Große gerippte Mars-Habitatkuppel rechts-mittig)
      const domeCx = 148;
      const domeBaseY = 74;
      const domeRx = 44;
      const domeRy = 38;

      // Kuppel-Grundkörper (warmes Raumfahrt-Weiß / Sand-Beige)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(domeCx, domeBaseY, domeRx, domeRy, 0, Math.PI, 0);
      ctx.closePath();
      const domeGrad = ctx.createRadialGradient(domeCx - 14, domeBaseY - 22, 4, domeCx, domeBaseY - 6, 48);
      domeGrad.addColorStop(0, '#f8f4ec');
      domeGrad.addColorStop(0.55, '#dfd5c3');
      domeGrad.addColorStop(0.85, '#b6a892');
      domeGrad.addColorStop(1, '#786d5d');
      ctx.fillStyle = domeGrad;
      ctx.fill();
      ctx.clip();

      // Horizontale Breitengrad-Rippen der Kuppel
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.36)';
      ctx.lineWidth = 1;
      [0.24, 0.46, 0.67, 0.85].forEach((f) => {
        const y = domeBaseY - domeRy * f;
        ctx.beginPath();
        ctx.moveTo(domeCx - domeRx, y);
        ctx.lineTo(domeCx + domeRx, y);
        ctx.stroke();
      });

      // Vertikale Längengrad-Rippen (gekrümmt zur Spitze)
      [-0.78, -0.54, -0.32, -0.11, 0.11, 0.32, 0.54, 0.78].forEach((f) => {
        ctx.beginPath();
        ctx.moveTo(domeCx + domeRx * f * 0.25, domeBaseY - domeRy);
        ctx.quadraticCurveTo(domeCx + domeRx * f * 0.92, domeBaseY - domeRy * 0.52, domeCx + domeRx * f, domeBaseY);
        ctx.stroke();
      });

      // Oberer Metall-Abschlussring (Scheitelkappe)
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(domeCx - 11, domeBaseY - domeRy, 22, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(domeCx - 9, domeBaseY - domeRy, 18, 1.5);
      ctx.restore();

      // Kuppel-Außenkontur & Drucksockel
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(domeCx, domeBaseY, domeRx, domeRy, 0, Math.PI, 0);
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.fillRect(domeCx - domeRx, domeBaseY, domeRx * 2, 11);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(domeCx - domeRx + 2, domeBaseY, domeRx * 2 - 4, 2);

      // 2) VERBINDUNGS-MAST / FUNKTURM ZWISCHEN TUNNEL & KUPPEL
      ctx.fillStyle = '#475569';
      ctx.fillRect(100, 32, 3, 44);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(101, 32, 1, 44);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(96, 36, 11, 2);
      ctx.fillRect(97, 42, 9, 1.5);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(100.5, 30, 2, 2);

      // Kleiner Druck-Knoten (Schleusenkuppel) am Übergang
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(102, 62, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(95, 62, 14, 14);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(98, 65, 8, 5);

      // 3) ZYLINDRISCHE DRUCKMODULE & TANK-RACK RECHTS
      const drawCylinderModule = (x: number, y: number, w: number, h: number, rings: number) => {
        const g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, '#f5efe6');
        g.addColorStop(0.4, '#e2d9c8');
        g.addColorStop(0.8, '#a69a86');
        g.addColorStop(1, '#5e5548');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, h * 0.42);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Druckringe
        ctx.fillStyle = '#475569';
        for (let i = 1; i <= rings; i++) {
          const rx = x + (w / (rings + 1)) * i;
          ctx.fillRect(rx - 1, y + 1, 2, h - 2);
        }
      };

      // Vorderes Verbindungsmodul (nahtlos zwischen Tunnel, Schleuse & Kuppel)
      drawCylinderModule(104, 68, 52, 16, 3);
      // Druckflansch-Verbinder zur mittleren Röhre
      ctx.fillStyle = '#334155';
      ctx.fillRect(152, 70, 6, 13);
      // Mittleres Druckmodul rechts
      drawCylinderModule(155, 70, 31, 14, 2);
      // Druckflansch-Verbinder zum Tank-Rack
      ctx.fillStyle = '#334155';
      ctx.fillRect(182, 72, 6, 11);
      // Oberer Verbindungsgang von der Hauptkuppel zum hinteren Speichermodul
      ctx.fillStyle = '#475569';
      ctx.fillRect(178, 63, 14, 7);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(178, 64, 14, 2);
      // Hinteres Speicher-Modul rechts oben (auf Stützen über dem Rack)
      ctx.fillStyle = '#334155';
      ctx.fillRect(193, 70, 3, 6);
      ctx.fillRect(212, 70, 3, 6);
      drawCylinderModule(188, 60, 32, 13, 2);

      // Externes Tank- & Versorgungs-Rack ganz rechts
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(184, 72, 40, 14);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(184.5, 72.5, 39, 13);
      // Vertikale Sauerstoff-/Wassertanks
      [188, 194, 200].forEach((tx) => {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(tx, 74, 4, 10);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(tx, 76, 4, 1.5);
      });
      // Liegender Kryo-Tank im Rack
      drawCylinderModule(206, 75, 16, 8, 1);

      // 4) VORDERGRUND LINKS: LANGER GEWÄCHSHAUS-RIPPENTUNNEL (wie Referenzfoto)
      const tunX = 14;
      const tunW = 104;
      const tunTop = 52;
      const tunBot = 86;
      const tunH = tunBot - tunTop;

      // Tunnel-Grundsockel (Beton/Stahl)
      ctx.fillStyle = '#334155';
      ctx.fillRect(tunX, tunBot - 4, tunW, 5);

      // Transluzenter Glastunnel-Innenraum mit Hydroponik-Beeten & Pflanzenlicht
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(tunX + 8, tunBot - 3);
      ctx.lineTo(tunX + 8, tunTop + 12);
      ctx.quadraticCurveTo(tunX + 8, tunTop, tunX + 22, tunTop);
      ctx.lineTo(tunX + tunW - 8, tunTop);
      ctx.quadraticCurveTo(tunX + tunW, tunTop, tunX + tunW, tunTop + 12);
      ctx.lineTo(tunX + tunW, tunBot - 3);
      ctx.closePath();
      ctx.clip();

      // Innerer Lichtschein je nach Biodome-Zustand (aktiv grün / trocken bernstein / leer neutral)
      const glassBg = ctx.createLinearGradient(tunX, tunTop, tunX, tunBot);
      if (state === 'active') {
        glassBg.addColorStop(0, 'rgba(209, 250, 229, 0.72)');
        glassBg.addColorStop(0.35, 'rgba(134, 239, 172, 0.58)');
        glassBg.addColorStop(0.75, 'rgba(16, 185, 129, 0.48)');
        glassBg.addColorStop(1, 'rgba(6, 78, 59, 0.85)');
      } else if (state === 'dry') {
        glassBg.addColorStop(0, 'rgba(254, 243, 199, 0.45)');
        glassBg.addColorStop(0.45, 'rgba(217, 119, 6, 0.35)');
        glassBg.addColorStop(1, 'rgba(69, 26, 3, 0.88)');
      } else {
        glassBg.addColorStop(0, 'rgba(226, 232, 240, 0.52)');
        glassBg.addColorStop(0.45, 'rgba(148, 163, 184, 0.28)');
        glassBg.addColorStop(1, 'rgba(15, 23, 42, 0.84)');
      }
      ctx.fillStyle = glassBg;
      ctx.fillRect(tunX, tunTop, tunW, tunH);

      // Hydroponik-Pflanzenreihen im Inneren je nach Zustand
      if (state === 'active') {
        ctx.fillStyle = '#065f46';
        ctx.fillRect(tunX + 12, tunBot - 15, tunW - 18, 12);
        for (let px = tunX + 14; px < tunX + tunW - 8; px += 7) {
          ctx.fillStyle = (px % 14 === 0) ? '#22c55e' : '#10b981';
          ctx.fillRect(px, tunBot - 19, 5, 10);
          ctx.fillStyle = '#86efac';
          ctx.fillRect(px + 1, tunBot - 21, 3, 3);
        }
        // Kräftiges Wachstumslicht-Band unter der Decke
        ctx.fillStyle = 'rgba(254, 249, 195, 0.85)';
        ctx.fillRect(tunX + 16, tunTop + 7, tunW - 24, 2.5);
        ctx.fillStyle = 'rgba(244, 114, 182, 0.5)';
        ctx.fillRect(tunX + 24, tunTop + 11, 36, 2.5);
      } else if (state === 'dry') {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(tunX + 12, tunBot - 13, tunW - 18, 10);
        for (let px = tunX + 14; px < tunX + tunW - 8; px += 9) {
          ctx.fillStyle = '#b45309';
          ctx.fillRect(px, tunBot - 14, 4, 4);
        }
        ctx.fillStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.fillRect(tunX + 16, tunTop + 7, tunW - 24, 2);
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(tunX + 12, tunBot - 13, tunW - 18, 10);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.fillRect(tunX + 16, tunTop + 7, tunW - 24, 1.8);
      }

      // Längsstreben (Purlins) & weißer Glas-Reflexionsstreifen
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.fillRect(tunX + 12, tunTop + 2, tunW - 18, 2.5);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tunX + 10, tunTop + 10); ctx.lineTo(tunX + tunW, tunTop + 10);
      ctx.moveTo(tunX + 10, tunTop + 19); ctx.lineTo(tunX + tunW, tunTop + 19);
      ctx.stroke();

      // Wiederholende gekrümmte Metall-Rippenbögen entlang des Tunnels
      for (let rx = tunX + 20; rx <= tunX + tunW - 6; rx += 9) {
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(rx - 3, tunTop);
        ctx.quadraticCurveTo(rx + 2, tunTop + 12, rx + 2, tunBot - 3);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(241, 245, 249, 0.65)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(rx - 3.6, tunTop);
        ctx.quadraticCurveTo(rx + 1.2, tunTop + 12, rx + 1.2, tunBot - 3);
        ctx.stroke();
      }
      ctx.restore();

      // Tunnel-Außenkontur (Metallbogen)
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tunX + 8, tunBot - 3);
      ctx.lineTo(tunX + 8, tunTop + 12);
      ctx.quadraticCurveTo(tunX + 8, tunTop, tunX + 22, tunTop);
      ctx.lineTo(tunX + tunW - 8, tunTop);
      ctx.quadraticCurveTo(tunX + tunW, tunTop, tunX + tunW, tunTop + 12);
      ctx.lineTo(tunX + tunW, tunBot - 3);
      ctx.stroke();

      // Linke Druck-Stirnwand des Tunnels (warmes Weiß/Beige mit Rundbogen)
      const capGrad = ctx.createLinearGradient(tunX, tunTop + 4, tunX, tunBot);
      capGrad.addColorStop(0, '#f5efe6');
      capGrad.addColorStop(0.6, '#d6cbb8');
      capGrad.addColorStop(1, '#8a7e6b');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.moveTo(tunX, tunBot - 2);
      ctx.lineTo(tunX, tunTop + 15);
      ctx.quadraticCurveTo(tunX, tunTop + 4, tunX + 12, tunTop + 4);
      ctx.lineTo(tunX + 18, tunTop + 4);
      ctx.lineTo(tunX + 18, tunBot - 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Externe Klima-/Luftschleusen-Einheit ganz links am Tunnel
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(6, tunBot - 17, 10, 15);
      ctx.fillStyle = '#475569';
      ctx.fillRect(7, tunBot - 16, 8, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, tunBot - 10, 6, 7);
      ctx.fillStyle = state === 'active' ? '#34d399' : (state === 'dry' ? '#fbbf24' : '#94a3b8');
      ctx.fillRect(13, tunBot - 14, 1.5, 1.5);
    };

    createTexture('building_mars_biodome', 228, 90, (ctx) => drawMarsBiodome(ctx, 'idle'));
    createTexture('building_mars_biodome_active', 228, 90, (ctx) => drawMarsBiodome(ctx, 'active'));
    createTexture('building_mars_biodome_dry', 228, 90, (ctx) => drawMarsBiodome(ctx, 'dry'));

    // KLEINER AUTONOMER MARS-KOLONIE-BOT (18x14) - Rollt zwischen den Kolonie-Modulen
    createTexture('mars_colony_bot', 18, 14, (ctx) => {
      // 2 kleine Räder
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 10, 4, 4);
      ctx.fillRect(12, 10, 4, 4);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(3, 11, 2, 2);
      ctx.fillRect(13, 11, 2, 2);
      // Keramik-weißer Mini-Körper mit orangem Streifen
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(2, 4, 14, 7);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(3, 4, 12, 2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(2, 8, 14, 2);
      // Dezente Metall-Gehäusefugen statt Fenster
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(6, 5, 1, 3);
      ctx.fillRect(11, 5, 1, 3);
      // Winzige Antenne
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, 1, 1, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(4.5, 0.5, 2, 1.2);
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
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(14, 34); ctx.lineTo(42, 34);
      ctx.lineTo(42, 66); ctx.lineTo(8, 66); ctx.lineTo(8, 40);
      ctx.arcTo(8, 34, 14, 34, 6);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(10, 36, 30, 28);

      // Blauer Labor-Akzentstreifen oben am Modul
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(10, 36, 30, 3);

      // Saubere Modulnummer "04" links (ohne abgeschnittenen Mini-Text)
      ctx.fillStyle = '#1e293b';
      ctx.font = '900 10px sans-serif';
      ctx.fillText('04', 12, 51);
      // Dezente Lüftungsschlitze unter der Nummer
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(12, 55, 10, 1.5);
      ctx.fillRect(12, 58, 10, 1.5);
      ctx.fillRect(12, 61, 7, 1.5);

      // Labor-Sichtfenster rechts (sauber getrennt, kein Überlappen)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(26, 42, 12, 16);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(28, 44, 8, 12);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(29, 45, 6, 7);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(29, 45, 5, 2);

      // 3. Große Forschungs-Glaskuppel rechts (cx=68, cy=66, r=26)
      const cx = 68;
      const cy = 66;
      const r = 26;

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0);
      ctx.fill();

      // Labor-Kammer-Glimmen (Forschungs-Cyan)
      ctx.fillStyle = 'rgba(14, 165, 233, 0.32)';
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

      // 4. Solide Parabol-Uplink-Antenne auf dem Labordach (fest verbunden, nach rechts oben gerichtet)
      // Dach-Sockel & Mast
      ctx.fillStyle = '#475569';
      ctx.fillRect(19, 31, 10, 3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(23, 21, 3, 10);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(23, 21, 1, 10);

      // Gefüllte Parabol-Schüssel (schräg nach rechts oben)
      ctx.save();
      ctx.translate(24, 19);
      ctx.rotate(-0.55);
      // Rückseite der Schüssel
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 4, 0, 0, Math.PI);
      ctx.fill();
      // Helle Innenfläche der Schüssel
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 6.5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Empfänger-Stab (Feed-Horn) aus der Schüsselmitte
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -7);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-1.5, -8.5, 3, 2.5);
      ctx.restore();

      // Kuppel-Spitzenlicht
      ctx.fillStyle = '#38bdf8';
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

    // =======================================================
    // EASTER EGG (3.000m ERDE): GROSSER PIXEL-BALROG (96x80, 2 Frames)
    // =======================================================
    const drawPixelBalrog = (ctx: CanvasRenderingContext2D, frame: number = 0): void => {
      const px = (x: number, y: number, w: number, h: number, col: string): void => {
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      };
      const f = frame % 2;

      // 1. FEUER-AURA & FLAMMENMÄHNE IM HINTERGRUND
      const flameCols = ['#7f1d1d', '#b91c1c', '#ea580c', '#f97316', '#facc15'];
      const maneSpikes: Array<[number, number, number, number]> = [
        [34, 10 - f, 4, 14], [38, 6 + f, 4, 16], [43, 4 - f, 4, 14],
        [48, 3 + f, 5, 15], [53, 6 - f, 4, 15], [57, 10 + f, 4, 14],
        [31, 18 + f, 4, 12], [61, 18 - f, 4, 12]
      ];
      maneSpikes.forEach(([sx, sy, sw, sh], idx) => {
        px(sx, sy, sw, sh, flameCols[idx % 2 === 0 ? 2 : 3]);
        px(sx + 1, sy + 2, sw - 2, sh - 3, '#facc15');
        px(sx + 1, sy - 2 + (idx % 2), 2, 3, '#ef4444');
      });

      // 2. RIESIGE SCHATTEN- & FEUERFLÜGEL (Links: x=2..36, Rechts: x=60..94)
      const drawWing = (mirror: boolean): void => {
        const mx = (x: number, w: number = 1): number => (mirror ? 96 - x - w : x);
        // Dunkle Schatten-Membran (gezackte Fledermaus-/Dämonen-Silhouetten)
        px(mx(4, 32), 14, 32, 6, '#0b0710');
        px(mx(2, 34), 20, 34, 8, '#120a18');
        px(mx(4, 30), 28, 30, 8, '#0b0710');
        px(mx(7, 25), 36, 25, 7, '#160b1c');
        px(mx(10, 18), 43, 18, 6, '#0b0710');
        // Zerfetzte Flügelspitzen unten
        px(mx(4, 4), 36, 4, 10 + f, '#120a18');
        px(mx(11, 4), 48, 4, 7 - f, '#0b0710');
        px(mx(18, 4), 49, 4, 6 + f, '#120a18');
        px(mx(25, 4), 46, 4, 6, '#0b0710');

        // Oberer knöcherner Flügelarm + Krallenspitze
        px(mx(4, 32), 12, 32, 3, '#1f1626');
        px(mx(8, 26), 11, 26, 2, '#3b2b44');
        px(mx(2, 4), 10, 4, 5, '#475569'); // Flügelkralle außen
        px(mx(1, 2), 9, 2, 3, '#94a3b8');

        // Glühende Magma-Adern in den Flügeln
        px(mx(10, 22), 16, 22, 2, '#991b1b');
        px(mx(14, 16), 17, 16, 1, '#ea580c');
        px(mx(8, 2), 20, 2, 16, '#991b1b');
        px(mx(16, 2), 20, 2, 22, '#b91c1c');
        px(mx(24, 2), 20, 2, 20, '#dc2626');
        px(mx(16, 1), 24 + f, 1, 12, '#f97316');
        px(mx(24, 1), 22 - f, 1, 14, '#f97316');
        // Glut-Spitzen an den Flügelfetzen
        px(mx(5, 2), 44 + f, 2, 3, '#f97316');
        px(mx(12, 2), 53 - f, 2, 2, '#ea580c');
        px(mx(19, 2), 53 + f, 2, 2, '#f97316');
      };
      drawWing(false);
      drawWing(true);

      // 3. MASSIVER OBSIDIAN-TORSO & SCHULTERN
      px(33, 24, 30, 14, '#140e1a'); // Breite Brust & Schultern
      px(36, 38, 24, 14, '#0f0a14'); // Bauch / Taille
      px(38, 52, 20, 6, '#181020');  // Hüfte
      // Schulter-Stacheln & Panzerung
      px(30, 22, 6, 8, '#1f1628');
      px(60, 22, 6, 8, '#1f1628');
      px(29, 20, 3, 4, '#334155');
      px(64, 20, 3, 4, '#334155');
      // Glühende Magma-Risse auf der Brust (inneres Feuer!)
      px(41, 27, 14, 3, '#dc2626');
      px(43, 28, 10, 2, '#f97316');
      px(45, 28, 6, 1, '#fef08a');
      px(39, 32, 6, 2, '#ea580c');
      px(51, 32, 6, 2, '#ea580c');
      px(46, 31, 4, 8, '#dc2626');
      px(47, 32, 2, 6, f ? '#fde047' : '#f97316');
      px(41, 41, 5, 2, '#b91c1c');
      px(50, 41, 5, 2, '#b91c1c');
      px(43, 45, 10, 2, '#ea580c');
      px(45, 45, 6, 1, '#facc15');

      // 4. DÄMONENKOPF MIT GESCHWUNGENEN HÖRNERN
      px(41, 12, 14, 13, '#0d0912'); // Schädel
      px(42, 13, 12, 10, '#1c1424'); // Gesicht
      px(43, 11, 10, 2, '#2d2038');  // Stirnpanzer
      // Riesige geschwungene Widder-/Dämonenhörner (links & rechts)
      // Linkes Horn
      px(37, 12, 5, 4, '#27272a');
      px(33, 9, 5, 4, '#3f3f46');
      px(31, 5, 4, 5, '#52525b');
      px(33, 3, 3, 3, '#94a3b8');
      // Rechtes Horn
      px(54, 12, 5, 4, '#27272a');
      px(58, 9, 5, 4, '#3f3f46');
      px(61, 5, 4, 5, '#52525b');
      px(60, 3, 3, 3, '#94a3b8');

      // Brennende Augen (stechend hellgelb mit rotem Glühen)
      px(43, 16, 4, 2, '#dc2626');
      px(49, 16, 4, 2, '#dc2626');
      px(44, 16, 2, 2, '#fef08a');
      px(50, 16, 2, 2, '#fef08a');
      px(45, 16, 1, 1, '#ffffff');
      px(50, 16, 1, 1, '#ffffff');

      // Brüllender Feuer-Rachen mit Reißzähnen
      px(44, 20, 8, 4, '#991b1b');
      px(45, 21, 6, 2, f ? '#fde047' : '#f97316');
      px(44, 20, 1, 2, '#f8fafc'); // Reißzahn links
      px(51, 20, 1, 2, '#f8fafc'); // Reißzahn rechts
      px(46, 23, 1, 1, '#f8fafc');
      px(49, 23, 1, 1, '#f8fafc');

      // 5. MUSKULÖSE BEINE & HUFE AUF GLÜHENDEM BODEN
      // Linkes Bein
      px(37, 56, 8, 10, '#140e1a');
      px(35, 65, 8, 9, '#0d0912');
      px(34, 73, 9, 3, '#27272a'); // Huf
      px(39, 59, 2, 6, '#ea580c'); // Magma-Ader
      // Rechtes Bein
      px(51, 56, 8, 10, '#140e1a');
      px(53, 65, 8, 9, '#0d0912');
      px(53, 73, 9, 3, '#27272a'); // Huf
      px(55, 59, 2, 6, '#ea580c');

      // Glut-Boden unter den Hufen
      px(26, 76, 44, 3, '#450a0a');
      px(32, 76, 32, 2, '#dc2626');
      px(38, 76, 20, 2, '#f97316');
      px(43, 76, 10, 1, '#fde047');

      // 6. LINKER ARM + FLAMMENSCHWERT (links im Bild)
      px(25, 29, 9, 7, '#140e1a');
      px(21, 35, 7, 10, '#0d0912');
      px(20, 44, 7, 5, '#1f1628'); // Faust
      // Schwertgriff & Parierstange
      px(17, 45, 11, 2, '#334155');
      px(18, 44, 2, 4, '#94a3b8');
      // Brennende Klinge diagonal nach links-unten
      for (let i = 0; i < 18; i++) {
        const bx = 20 - Math.floor(i * 0.85);
        const by = 47 + Math.floor(i * 1.45);
        if (bx >= 1 && by <= 77) {
          px(bx - 1, by, 5, 3, '#dc2626');
          px(bx, by, 3, 2, '#f97316');
          px(bx + 1, by, 1, 2, (i + f) % 2 === 0 ? '#fef08a' : '#ffffff');
        }
      }

      // 7. RECHTER ARM + FEUERPEITSCHE (rechts im Bild)
      px(62, 29, 9, 7, '#140e1a');
      px(68, 35, 7, 10, '#0d0912');
      px(69, 44, 7, 5, '#1f1628'); // Faust
      // Geschwungene Feuerpeitsche in S-Kurve
      const whipPts: Array<[number, number]> = [
        [74, 46], [78, 48], [82, 51], [85, 55], [86, 59],
        [83, 63], [79, 65], [75, 68], [74, 72], [78, 74], [83, 75], [88, 73], [91, 69 + f]
      ];
      whipPts.forEach(([wx, wy], idx) => {
        px(wx - 1, wy - 1, 4, 4, '#b91c1c');
        px(wx, wy, 2, 2, '#f97316');
        if ((idx + f) % 2 === 0) px(wx, wy, 1, 1, '#fef08a');
      });

      // 8. SCHWEBENDE GLUT-FUNKEN
      const sparks: Array<[number, number]> = f === 0
        ? [[24, 12], [72, 10], [16, 38], [84, 40], [30, 62], [68, 60]]
        : [[22, 9], [74, 13], [14, 34], [86, 36], [28, 58], [70, 56]];
      sparks.forEach(([sx, sy]) => {
        px(sx, sy, 2, 2, '#f97316');
        px(sx, sy, 1, 1, '#fef08a');
      });
    };

    createTexture('easter_balrog_0', 96, 80, (ctx) => drawPixelBalrog(ctx, 0));
    createTexture('easter_balrog_1', 96, 80, (ctx) => drawPixelBalrog(ctx, 1));
}