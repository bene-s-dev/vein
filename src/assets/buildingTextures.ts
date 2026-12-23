import type Phaser from "phaser";
import type { AssetLoaderHost, CreateTextureFn } from "./AssetLoader.js";

export function registerBuildingTextures(
  createTexture: CreateTextureFn,
  _TILE_SIZE: number,
  _AssetLoader: AssetLoaderHost,
  scene: Phaser.Scene
): void {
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

    // B2-T2) INTERMEDIATE-DEPOT TIER 2-3 (74x54) - Industrielle Lagerhalle mit Laderampe & Kran-Ausleger
    createTexture('building_depot_t2', 74, 54, (ctx) => {
      // 1. Schwerlast-Betonfundament mit Verankerungsbolzen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 50, 74, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 46, 70, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 45, 70, 1.5);
      for (let ax = 6; ax < 70; ax += 14) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ax, 47, 3, 3);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax + 0.5, 47.5, 2, 1);
      }

      // 2. Profilstahl-Lagerhalle mit Wellblech-Rippen
      ctx.fillStyle = '#111827';
      ctx.fillRect(4, 13, 66, 33);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(5, 14, 64, 31);
      for (let rx = 7; rx < 68; rx += 4) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(rx, 14, 1, 31);
        ctx.fillStyle = '#334155';
        ctx.fillRect(rx + 1, 14, 1, 31);
      }
      // Vertikale Stahlstützen
      for (const sx of [5, 43, 66]) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(sx, 14, 3, 31);
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx + 0.8, 14, 1.4, 31);
      }

      // 3. Dachrahmen, Oberlicht & kleiner Lade-Ausleger
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(3, 10, 68, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(4, 9, 66, 1.5);
      // Oberlicht-Aufbau (Cyan-Industrieglas)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(14, 5, 22, 5);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(16, 6, 18, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(17, 6.5, 6, 1.2);
      ctx.fillRect(26, 6.5, 6, 1.2);
      // Lüftungshaube + Lade-Ausleger rechts
      ctx.fillStyle = '#334155';
      ctx.fillRect(46, 5, 10, 5);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(58, 3, 4, 7);
      ctx.fillRect(58, 3, 12, 2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(67, 5, 1, 6);

      // 4. Sektional-Rolltor mit Warnbalken (links/Mitte)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(11, 20, 28, 25);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(11, 20, 28, 2.5);
      ctx.fillStyle = '#0f172a';
      for (let sx = 11; sx < 39; sx += 5) {
        ctx.fillRect(sx, 20, 2.5, 2.5);
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(12, 23, 26, 22);
      for (let ry = 25; ry < 44; ry += 4) {
        ctx.fillStyle = '#334155';
        ctx.fillRect(13, ry, 24, 1.5);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(13, ry + 1.5, 24, 0.8);
      }
      // Status-LED neben Tor
      ctx.fillStyle = '#10b981';
      ctx.fillRect(40, 21, 2, 2);

      // 5. Laderampe & Industrie-Container rechts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(46, 36, 20, 9);
      ctx.fillStyle = '#334155';
      ctx.fillRect(47, 37, 18, 7);
      // Warnkante an der Rampe
      ctx.fillStyle = '#eab308';
      ctx.fillRect(47, 37, 18, 1.5);
      // Container-Kiste mit Stahlbändern
      ctx.fillStyle = '#92400e';
      ctx.fillRect(49, 25, 14, 11);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(50, 26, 12, 9);
      ctx.fillStyle = '#475569';
      ctx.fillRect(50, 28, 12, 1);
      ctx.fillRect(50, 32, 12, 1);
      ctx.fillRect(55, 26, 1.5, 9);
      // Kleiner Kontroll-Monitor über Rampe
      ctx.fillStyle = '#090d16';
      ctx.fillRect(50, 16, 12, 6);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(51, 17, 10, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(52, 18, 4, 1.5);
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
      const src = scene.textures.get('building_factory').getSourceImage() as CanvasImageSource | null;
      if (src) ctx.drawImage(src, 0, 0);
    });

    // C4) FABRIK AUSBAUSTUFE 5 (118x76) - Großwerk + rechter Hochofen-Anbau & Rohrbrücke (5 Slots)
    createTexture('building_factory_t5', 118, 76, (ctx) => {
      const base = scene.textures.get('building_factory').getSourceImage() as CanvasImageSource | null;
      // 1. Durchgehendes Schwerlast-Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 73, 118, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 70, 114, 4);

      // 2. Hauptwerk (links-mittig, bündig auf dem Fundament)
      if (base) ctx.drawImage(base, 0, 4);

      // 3. Neuer rechter Hochofen- & Schmelz-Anbau (Slot-Upgrade!)
      ctx.fillStyle = '#111827';
      ctx.fillRect(98, 28, 18, 44);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(100, 30, 14, 40);
      // Stahl-Rippen & Dachkante
      ctx.fillStyle = '#334155';
      ctx.fillRect(97, 26, 20, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(98, 25, 18, 1);

      // Zusätzlicher Industrie-Schornstein rechts mit Warnstreifen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(104, 4, 8, 22);
      ctx.fillStyle = '#334155';
      ctx.fillRect(105, 4, 3, 22);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(104, 7, 8, 2);
      ctx.fillRect(104, 12, 8, 2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(103, 3, 10, 2);

      // Glühendes Schmelzofen-Sichtfenster im Anbau
      ctx.fillStyle = '#090d16';
      ctx.fillRect(102, 48, 10, 14);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(103, 50, 8, 10);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(104, 53, 6, 5);
      // Gitterstäbe vor dem Ofen
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(105, 49, 1, 12);
      ctx.fillRect(108, 49, 1, 12);

      // Verbindungs-Rohrbrücke zum Hauptgebäude
      ctx.fillStyle = '#475569';
      ctx.fillRect(88, 34, 14, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(88, 34, 14, 1);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(93, 33, 3, 6);
    });

    // C5) FABRIK AUSBAUSTUFE 6 (132x80) - Voll ausgebauter VEIN-Industriekomplex (6/6 Slots)
    createTexture('building_factory_t6', 132, 80, (ctx) => {
      const t5 = scene.textures.get('building_factory_t5').getSourceImage() as CanvasImageSource | null;
      // 1. Verbreitertes Schwerlast-Fundament
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 77, 132, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 74, 128, 4);

      // 2. Linker Fertigungs- & Pressen-Flügel (Slot 6 Anbau!)
      ctx.fillStyle = '#111827';
      ctx.fillRect(2, 34, 16, 42);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, 36, 12, 38);
      ctx.fillStyle = '#334155';
      ctx.fillRect(1, 32, 18, 3);
      // Kühlrippen & Cyan-Kontrollfenster der Industriemaschine
      ctx.fillStyle = '#090d16';
      ctx.fillRect(6, 40, 8, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(7, 41, 6, 6);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(8, 42, 2, 2);
      // Hydraulik-Kolben / Drucktank links
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 52, 8, 18);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(7, 52, 2, 18);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(5, 58, 10, 2);
      // Funk- & Warnmast auf dem linken Flügel
      ctx.fillStyle = '#64748b';
      ctx.fillRect(9, 18, 2, 14);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(8, 16, 4, 3);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(9, 17, 2, 1);

      // 3. Bestehenden T5-Komplex nahtlos daneben setzen
      if (t5) ctx.drawImage(t5, 14, 4);

      // 4. Verbindungs-Rohrleitung links -> Hauptwerk & Dach-Kühlmodul oben
      ctx.fillStyle = '#475569';
      ctx.fillRect(14, 42, 12, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(14, 42, 12, 1);
      // Dach-Kühlaggregat & Status-LEDs
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(54, 14, 24, 9);
      ctx.fillStyle = '#334155';
      ctx.fillRect(56, 16, 20, 5);
      for (let lx = 58; lx <= 72; lx += 4) {
        ctx.fillStyle = '#10b981';
        ctx.fillRect(lx, 17, 2, 2);
      }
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

    // C1-T2) INTERMEDIATE-FABRIK TIER 2 (78x56) - Erweitertes Stahl-Schmelzwerk mit Doppel-Sheddach, Leitstand & Kühlaggregat
    createTexture('building_factory_t2', 78, 56, (ctx) => {
      // 1. Schwerlast-Fundament mit Verankerungsflanschen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 52, 78, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 48, 74, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 47, 74, 1.5);
      for (let ax = 6; ax < 74; ax += 14) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ax, 49, 3, 3.5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax + 0.5, 49.5, 2, 1.2);
      }

      // 2. Industriehalle aus anthrazitfarbenem Profilstahl
      ctx.fillStyle = '#111827';
      ctx.fillRect(4, 14, 70, 34);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(5, 15, 68, 32);

      // Feine horizontale Stahlblech-Fugen
      for (let fy = 20; fy < 46; fy += 6) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.fillRect(5, fy, 68, 1);
      }

      // Sheddach-Aufbauten (2 größere Oberlichter mit blauem Industrieglas)
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.moveTo(22, 15);
      ctx.lineTo(33, 7);
      ctx.lineTo(33, 15);
      ctx.lineTo(44, 7);
      ctx.lineTo(44, 15);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(24, 14);
      ctx.lineTo(32, 8.5);
      ctx.lineTo(32, 14);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(35, 14);
      ctx.lineTo(43, 8.5);
      ctx.lineTo(43, 14);
      ctx.closePath();
      ctx.fill();

      // Glas-Reflexionen
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(29, 10.5, 2, 2);
      ctx.fillRect(40, 10.5, 2, 2);

      // Vertikale Doppel-T-Träger (Stahlstützen)
      for (let cx = 6; cx < 72; cx += 13) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx, 15, 2.5, 32);
        ctx.fillStyle = '#374151';
        ctx.fillRect(cx + 0.7, 15, 1.1, 32);
      }

      // 3. Hoher Haupt-Schornstein rechts (x=53..63, passend zur Rauch-Position) mit Warnstreifen & Leiter
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(53, 0, 10, 16);
      ctx.fillStyle = '#334155';
      ctx.fillRect(54, 0, 8, 16);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(52, 0, 12, 2.5);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(52, 2.5, 12, 2);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(52, 4.5, 12, 2);
      // Verstärkungsbänder & Wartungsleiter
      ctx.fillStyle = '#475569';
      ctx.fillRect(53, 9.5, 10, 1.5);
      ctx.fillRect(53, 13.5, 10, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(62, 1, 1, 15);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(54, 0, 8, 1);

      // Sekundäres Filter-/Abluftrohr links
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11, 7, 5, 9);
      ctx.fillStyle = '#475569';
      ctx.fillRect(12, 7, 3, 9);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, 6, 7, 2);

      // 4. Zentraler Hochofen mit Graphit-Elektroden, Schauglas & Schmelzstrahl
      ctx.fillStyle = '#090d16';
      ctx.fillRect(24, 19, 25, 28);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(25, 20, 23, 26);
      ctx.fillStyle = '#334155';
      ctx.fillRect(26, 21, 21, 24);

      // Warnstreifen über dem Ofenportal
      ctx.fillStyle = '#eab308';
      ctx.fillRect(26, 21, 21, 2);
      ctx.fillStyle = '#0f172a';
      for (let wx = 26; wx < 47; wx += 4) {
        ctx.fillRect(wx, 21, 2, 2);
      }

      // Graphit-Elektroden & Kupfer-Stromschiene oben
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(29, 16, 3.5, 5);
      ctx.fillRect(40, 16, 3.5, 5);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(27, 17.5, 19, 1.8);

      // Rundes Schauglas mit 4-stufiger Glut
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(36.5, 29, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(36.5, 29, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(36.5, 29, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(36.5, 29, 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Abstich-Rinne & fließender Schmelzstrahl
      ctx.fillStyle = '#090d16';
      ctx.fillRect(32, 35, 9, 3);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(33, 35.5, 7, 2);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(35, 36.5, 3, 9);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(35.8, 36.5, 1.4, 9);

      // Auffang-Tiegel unten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(30, 42, 13, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(31, 43, 11, 4);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(32, 42.5, 9, 1.8);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(34, 42.5, 5, 1);

      // 5. Leitstand-Büro links oben (Cyan) + Barren-Palette links unten
      ctx.fillStyle = '#090d16';
      ctx.fillRect(8, 19, 12, 9);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(9, 20, 10, 7);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(10, 21, 3, 2.5);
      ctx.fillRect(15, 21, 2.5, 2.5);
      // Gestapelte Barren auf Palette links unten
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, 43, 12, 4);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(9, 39, 4.5, 3.5);
      ctx.fillRect(14.5, 39, 4.5, 3.5);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(11.5, 36, 5, 3);

      // 6. Kühl-/Hydraulik-Aggregat rechts (x=53..70)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(53, 23, 16, 24);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(54, 24, 14, 22);
      // Kühlrippen & Druckrohre
      ctx.fillStyle = '#475569';
      ctx.fillRect(56, 27, 10, 2);
      ctx.fillRect(56, 31, 10, 2);
      ctx.fillRect(56, 35, 10, 2);
      // Druckmanometer & Betriebs-LED
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(56, 40, 5, 3);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(64, 40, 2.5, 2.5);
      // Verbindungsrohr zum Ofen
      ctx.fillStyle = '#64748b';
      ctx.fillRect(49, 29, 4, 2);
      ctx.fillRect(49, 38, 4, 2);
    });

    // C1-T3) ADVANCED-FABRIK TIER 3 (92x64) - Industrie-Gießerei mit 3x Sheddach, Lichtbogenofen & Wärmetauscher
    createTexture('building_factory_t3', 92, 64, (ctx) => {
      // 1. Schwerlast-Betonfundament mit Verankerungsflanschen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 60, 92, 4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(2, 55, 88, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2, 54, 88, 1.5);
      for (let ax = 6; ax < 88; ax += 15) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(ax, 56, 3.5, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ax + 0.8, 56.8, 2, 1.5);
      }

      // 2. Industriehalle aus anthrazitfarbenem Profilstahl
      ctx.fillStyle = '#111827';
      ctx.fillRect(4, 16, 84, 39);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(5, 17, 82, 37);

      // Horizontale Fassaden-Fugen
      for (let fy = 23; fy < 52; fy += 7) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.fillRect(5, fy, 82, 1);
      }

      // Sheddach-Aufbauten oben mit 3 Oberlichtern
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

      // Oberlicht-Verglasung (blaues Industrieglas + Reflexe)
      const skylights = [34, 46, 58];
      skylights.forEach(sx => {
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(sx, 16);
        ctx.lineTo(sx + 9, 10.5);
        ctx.lineTo(sx + 9, 16);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(sx + 5.5, 12.5, 2, 2);
      });

      // Vertikale Doppel-T-Stahlträger
      for (let cx = 7; cx < 86; cx += 14) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx, 17, 3, 37);
        ctx.fillStyle = '#374151';
        ctx.fillRect(cx + 0.8, 17, 1.4, 37);
      }

      // 3. Großer Industrie-Schornstein links (x=16..29, passend zu Rauch-Position) mit Warnstreifen & Leiter
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(16, 0, 13, 18);
      ctx.fillStyle = '#334155';
      ctx.fillRect(17, 0, 11, 18);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(15, 0, 15, 3);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(15, 3, 15, 2.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(15, 5.5, 15, 2.5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(16, 11, 13, 1.5);
      ctx.fillRect(16, 15, 13, 1.5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(28, 1, 1, 17);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(17, 0, 11, 1);

      // Sekundär-Abluftturm rechts oben
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(73, 7, 7, 10);
      ctx.fillStyle = '#475569';
      ctx.fillRect(74, 7, 5, 10);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(72, 6, 9, 2);

      // 4. Leitstand links (doppeltes Cyan-Kontrollfenster) + Barren-Förderband links unten
      ctx.fillStyle = '#090d16';
      ctx.fillRect(9, 21, 16, 11);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(10, 22, 6.5, 9);
      ctx.fillRect(17.5, 22, 6.5, 9);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(11, 23, 3, 3);
      ctx.fillRect(18.5, 23, 3, 3);
      // Förderband mit fertigen Barren links unten
      ctx.fillStyle = '#090d16';
      ctx.fillRect(9, 46, 16, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, 47, 14, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(11, 43, 4.5, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(17.5, 43, 4.5, 3);

      // 5. Hochleistungs-Lichtbogenofen (Mitte, x=28..59) mit 3 Elektroden, Schauglas & Gießpfanne
      ctx.fillStyle = '#090d16';
      ctx.fillRect(28, 22, 31, 32);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(29, 23, 29, 30);
      ctx.fillStyle = '#334155';
      ctx.fillRect(30, 24, 27, 28);

      // Warnbalken über dem Schmelzbereich
      ctx.fillStyle = '#eab308';
      ctx.fillRect(30, 24, 27, 2.5);
      ctx.fillStyle = '#0f172a';
      for (let wx = 30; wx < 57; wx += 5) {
        ctx.fillRect(wx, 24, 2.5, 2.5);
      }

      // 3 Graphit-Elektroden & Kupfer-Sammelschiene
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(34, 18, 3.5, 6);
      ctx.fillRect(41.5, 18, 3.5, 6);
      ctx.fillRect(49, 18, 3.5, 6);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(32, 19.5, 23, 2);

      // Großes Schauglas mit 4-stufiger Glut
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(43.5, 33, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(43.5, 33, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(43.5, 33, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(43.5, 33, 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Abstichrinne, Schmelzstrahl & Gießpfanne
      ctx.fillStyle = '#090d16';
      ctx.fillRect(38, 40, 11, 3.5);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(39, 40.5, 9, 2.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(42, 42, 3, 10);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(42.8, 42, 1.4, 10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(36, 48, 15, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(37, 49, 13, 4.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(38, 48.5, 11, 2);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(40, 48.5, 7, 1.2);

      // 6. Drucktank / Wärmetauscher-Turm rechts (x=64..83)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(64, 22, 19, 32);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(65, 23, 17, 30);
      // Flanschringe & Kühlrippen
      ctx.fillStyle = '#475569';
      ctx.fillRect(66, 27, 15, 2);
      ctx.fillRect(66, 33, 15, 2);
      ctx.fillRect(66, 44, 15, 2);
      // Druckanzeige & Status-LEDs
      ctx.fillStyle = '#090d16';
      ctx.fillRect(68, 37, 8, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(69, 38, 6, 3);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(78, 38, 2.5, 2.5);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(78, 48, 2.5, 2.5);
      // Verbindungsrohre zum Ofen
      ctx.fillStyle = '#64748b';
      ctx.fillRect(59, 29, 5, 2.5);
      ctx.fillRect(59, 41, 5, 2.5);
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



    // 3. Geothermie-Kraftwerk (Seitenansicht: Turbinenhalle + zwei Kühltürme + Transformator) - 96x76
    createTexture('building_powerplant', 96, 76, (ctx) => {
      // 1. Massives Beton-Fundament am Boden (y = 68..76)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 70, 92, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 68, 88, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 68, 84, 1);

      // 2. Zwei konische Industrie-Kühltürme (fest verbunden mit der Halle, links & rechts)
      const drawCoolingTower = (cx: number): void => {
        // Konischer Turmkörper (unten breit 22px, oben 16px, y = 10..42)
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(cx - 11, 42);
        ctx.lineTo(cx - 8, 10);
        ctx.lineTo(cx + 8, 10);
        ctx.lineTo(cx + 11, 42);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(cx - 10, 42);
        ctx.lineTo(cx - 7, 11);
        ctx.lineTo(cx + 7, 11);
        ctx.lineTo(cx + 10, 42);
        ctx.closePath();
        ctx.fill();

        // Hellere Stahl-Lichtkante links
        ctx.fillStyle = '#334155';
        ctx.fillRect(cx - 6, 12, 3, 28);

        // Dampf-Auslasskragen oben (y = 8..12)
        ctx.fillStyle = '#334155';
        ctx.fillRect(cx - 9, 8, 18, 4);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(cx - 8, 8, 16, 1);

        // Grünes Geothermie-Leuchtband + Lüftungsschlitze
        ctx.fillStyle = '#10b981';
        ctx.fillRect(cx - 7, 14, 14, 2);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - 6, 20, 12, 2);
        ctx.fillRect(cx - 7, 26, 14, 2);
        ctx.fillRect(cx - 8, 32, 16, 2);
      };
      drawCoolingTower(19);
      drawCoolingTower(77);

      // 3. Fest verschraubter Hochspannungs-Transformator auf dem Hallendach (Mitte, y = 26..40)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(34, 28, 28, 12);
      ctx.fillStyle = '#293548';
      ctx.fillRect(35, 29, 26, 11);
      // Kühlrippen am Trafo
      ctx.fillStyle = '#0f172a';
      for (let rx = 38; rx <= 56; rx += 4) {
        ctx.fillRect(rx, 31, 2, 7);
      }
      // Zwei feste Keramik-Isolatoren direkt auf dem Trafo (nichts schwebt!)
      [40, 54].forEach(ix => {
        ctx.fillStyle = '#475569';
        ctx.fillRect(ix - 1, 22, 2, 7);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(ix - 3, 23, 6, 2);
        ctx.fillRect(ix - 3, 26, 6, 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(ix - 1, 20, 2, 2);
      });
      // Verbindungs-Stromschiene zwischen beiden Isolatoren
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(40, 21, 14, 1);

      // 4. Haupt-Turbinenhalle (x = 4..92, y = 38..68)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, 38, 88, 30);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(6, 40, 84, 28);
      // Dach-Kante
      ctx.fillStyle = '#475569';
      ctx.fillRect(4, 38, 88, 3);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(6, 38, 84, 1);

      // Seitliche Stahlstreben
      ctx.fillStyle = '#293548';
      ctx.fillRect(6, 41, 8, 27);
      ctx.fillRect(82, 41, 8, 27);
      ctx.fillStyle = '#475569';
      for (let sy = 44; sy <= 64; sy += 6) {
        ctx.fillRect(9, sy, 2, 2);
        ctx.fillRect(85, sy, 2, 2);
      }

      // 5. Wartungstür links (x = 16..26, y = 51..68) + Warnstreifen
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(16, 51, 10, 17);
      ctx.fillStyle = '#334155';
      ctx.fillRect(17, 52, 8, 16);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(17, 52, 8, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(23, 59, 1, 3);

      // 6. Zentrales Geothermie-Turbinenfenster (x = 31..65, y = 45..63)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(31, 45, 34, 18);
      // Smaragdgrüner Reaktor-/Turbinenglanz
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(33, 47, 30, 14);
      ctx.fillStyle = '#059669';
      ctx.fillRect(36, 48, 24, 12);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(40, 50, 16, 8);
      ctx.fillStyle = '#a7f3d0';
      ctx.fillRect(44, 52, 8, 4);
      // Horizontale Schutzgitter-Streben über dem Fenster
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(32, 50, 32, 1.5);
      ctx.fillRect(32, 56, 32, 1.5);
      // Vertikale Mittelstrebe
      ctx.fillRect(47, 46, 2, 16);

      // 7. Druckrohre & Manometer rechts (x = 69..80, y = 44..66)
      ctx.fillStyle = '#475569';
      ctx.fillRect(70, 44, 3, 22);
      ctx.fillRect(76, 44, 3, 22);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(69, 51, 5, 2);
      ctx.fillRect(75, 57, 5, 2);
      // Grüne Betriebs-LEDs unter dem Dach
      ctx.fillStyle = '#10b981';
      ctx.fillRect(18, 44, 2, 2);
      ctx.fillRect(73, 44, 2, 2);
    });

    // 4. Automatisierter Drohnen-Hangar (Seitenansicht: Industrie-Garage für Raupen-Drohnen) - 84x70
    createTexture('building_drone_hangar', 84, 70, (ctx) => {
      // 1. Massives Beton-Fundament am Boden (y = 62..70)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 64, 80, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 62, 76, 3);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 62, 72, 1);

      // 2. Gepanzertes Hallen-Gebäude (Seitenansicht, x = 6..78, y = 24..62)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(6, 24, 72, 38);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 26, 68, 36);

      // Abgeschrägtes Industrie-Dach mit Oberlicht-Kante
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 21, 76, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 20, 72, 2);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(10, 20, 64, 1);

      // Seitliche Stahlpfeiler mit Nieten
      ctx.fillStyle = '#293548';
      ctx.fillRect(8, 26, 10, 36);
      ctx.fillRect(66, 26, 10, 36);
      ctx.fillStyle = '#475569';
      for (let ry = 30; ry <= 58; ry += 7) {
        ctx.fillRect(11, ry, 2, 2);
        ctx.fillRect(71, ry, 2, 2);
      }

      // 3. Industrie-Warnstreifen über dem Garagentor (y = 28..31)
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(18, 28, 48, 4);
      ctx.fillStyle = '#f59e0b';
      for (let hx = 19; hx < 64; hx += 6) {
        ctx.fillRect(hx, 29, 3, 2);
      }

      // 4. Großes offenes Rolltor / Drohnen-Einfahrt (x = 18..66, y = 34..62)
      ctx.fillStyle = '#090d16';
      ctx.fillRect(18, 34, 48, 28);
      // Aufgerollte Tor-Lamellen oben im Durchgang
      ctx.fillStyle = '#334155';
      ctx.fillRect(19, 34, 46, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(19, 36, 46, 1);
      ctx.fillRect(19, 38, 46, 1);

      // Dezenter warmer Hallen-Lichtkegel von oben
      ctx.fillStyle = 'rgba(250, 149, 73, 0.12)';
      ctx.fillRect(22, 39, 40, 23);

      // Ladestation / Dock-Schiene hinten in der Garage
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(22, 50, 10, 12);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(24, 52, 2, 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 52, 2, 2);

      // Geparkte Mini-Raupendrohne in Seitenansicht auf dem Garagenboden (y = 51..62)
      // Kettenfahrwerk
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(36, 58, 20, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(38, 59, 3, 2);
      ctx.fillRect(44, 59, 3, 2);
      ctx.fillRect(50, 59, 3, 2);
      // Drohnen-Karosserie (VEIN-Amber)
      ctx.fillStyle = '#d97706';
      ctx.fillRect(38, 52, 16, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(39, 53, 14, 4);
      // Cyan-Sensorauge vorn rechts
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(49, 53, 5, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(50, 54, 3, 1);
      // Kleine Funk-Antenne auf der Drohne
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(41, 49, 1, 3);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(41, 48, 1, 1);

      // 5. Status-LEDs links & rechts am Torrahmen
      ctx.fillStyle = '#10b981';
      ctx.fillRect(15, 35, 2, 2);
      ctx.fillRect(67, 35, 2, 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(15, 58, 2, 2);
      ctx.fillRect(67, 58, 2, 2);

      // 6. Dach-Aufbau: Telemetrie-Box & Parabolantenne
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(14, 14, 18, 6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(16, 15, 14, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(18, 16, 4, 2);

      ctx.fillStyle = '#475569';
      ctx.fillRect(64, 7, 3, 13);
      ctx.beginPath();
      ctx.arc(65.5, 9, 6, Math.PI * 0.75, Math.PI * 1.85);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(62, 6, 2, 2);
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
    const buildBeamTexture = (texKey: string, isSingle: boolean = false): void => {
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

}