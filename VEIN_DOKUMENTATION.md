# VEIN – Vollständige Spiel- & Technik-Dokumentation

> **Projekt:** VEIN (`com.benelabs.vein`) · **Version:** `1.0.4` (`versionCode 5`)  
> **Plattformen:** Web / PWA (Desktop & Mobile) sowie native Android-App (Capacitor, Querformat / `sensorLandscape`)  
> **Codebasis:** 100 % striktes TypeScript (`strict: true`, `allowJs: false`) · **Tests:** 34 Testdateien / 136 Unit-Tests

---

## Inhaltsverzeichnis

1. [Teil 1: Das Spiel (Spielerische Erklärung)](#teil-1-das-spiel-spielerische-erklärung)
   - [1.1 Spielidee & Kern-Loop](#11-spielidee--kern-loop)
   - [1.2 Steuerung (Desktop & Mobile)](#12-steuerung-desktop--mobile)
   - [1.3 Welten, Schichten, Erze & Gefahren](#13-welten-schichten-erze--gefahren)
   - [1.4 Die Basis an der Oberfläche](#14-die-basis-an-der-oberfläche)
   - [1.5 Untertage-Infrastruktur, Funknetz & Notfallsystem](#15-untertage-infrastruktur-funknetz--notfallsystem)
   - [1.6 Fortschritt, Upgrades, Ränge & Tutorial](#16-fortschritt-upgrades-ränge--tutorial)
   - [1.7 Mars-Expedition & Endgame](#17-mars-expedition--endgame)
2. [Teil 2: Technische Architektur](#teil-2-technische-architektur)
   - [2.1 Tech-Stack & Laufzeitumgebung](#21-tech-stack--laufzeitumgebung)
   - [2.2 Verzeichnis- & Modulstruktur](#22-verzeichnis--modulstruktur)
   - [2.3 Szenen-Lebenszyklus & System-Architektur](#23-szenen-lebenszyklus--system-architektur)
   - [2.4 Weltgenerierung, Culling & Fog of War](#24-weltgenerierung-culling--fog-of-war)
   - [2.5 Prozedurale Grafik, Brennkammer-Feuer & Audio](#25-prozedurale-grafik-brennkammer-feuer--audio)
   - [2.6 UI-System, Modals & Design-Konventionen](#26-ui-system-modals--design-konventionen)
   - [2.7 Spielstände, Export-Codes & Offline-Schicht](#27-spielstände-export-codes--offline-schicht)
   - [2.8 Highscores & Backend](#28-highscores--backend)
   - [2.9 Tests, Build & Release-Pipeline](#29-tests-build--release-pipeline)

---

# Teil 1: Das Spiel (Spielerische Erklärung)

## 1.1 Spielidee & Kern-Loop

**VEIN** ist ein 2D-Tiefenbergbau- und Ressourcen-Management-Spiel im industriellen Sci-Fi-Look. Du steuerst ein schweres Bohrfahrzeug, gräbst dich immer tiefer durch geologische Schichten, birgst Erze, Fossilien und Proben und baust deine oberirdische Basis schrittweise bis zur bemannten **Mars-Expedition** aus.

Der zentrale Spielkreislauf basiert auf **Risiko vs. Belohnung** (insbesondere beim Treibstoff):

```
[Schacht betreten & bohren]
        │
        ▼
[Erze, Adern & Geoden finden] ──► (Achtung: Rückkehr-Reserve / Tank-Limit!)
        │
        ▼
[An die Oberfläche zurückfliegen & am Hangar tanken/reparieren]
        │
        ├──► [Fabrik: Kohle in Brennkammer → Erze zu Barren & Bauteilen verarbeiten]
        ├──► [Depot: Rohstoffe & Waren sicher zwischenlagern]
        ├──► [Erzbörse: Erze & Waren verkaufen (Börsen-Booms nutzen!)]
        ├──► [Büro / Geologe: Aufträge & Proben abgeben → Geld, XP & High-Tech-Bauteile]
        │
        ▼
[Labor: Neue Modul-Stufen erforschen] ──► [Hangar: Module mit Bauteilen montieren]
        │
        ▼
[Tiefer in neue Schichten vorstoßen → bis zur Mars-Rakete]
```

**Besonderheit – Point of No Return:**  
Das HUD berechnet laufend anhand deiner aktuellen Tiefe und deiner Triebwerkseffizienz, wie viel Treibstoff du mindestens für den Rückflug zur Oberfläche brauchst. Erreicht dein Tank diese rote Markierung, warnt dich das Cockpit mit **„UMKEHREN!“**. Wer zu gierig bleibt und mit 0 L oder 0 HP liegenbleibt, muss eine **Notfall-Bergung** anfordern.

---

## 1.2 Steuerung (Desktop & Mobile)

Das Spiel unterstützt Desktop und Mobile (auf Mobilgeräten fest im **Querformat**):

- **Desktop (Tastatur):**
  - `W / A / S / D` oder `Pfeiltasten`: Fahren, Bohren (gegen Gestein) und Fliegen (`W` / `↑`).
  - `B` / `T` / `1`: Dynamit platzieren · `Z` / `Leertaste`: Alle TNT-Ladungen zünden.
  - `F` / `2`: Notfall-Treibstoffkanister · `R` / `3`: Feld-Reparatur-Kit.
  - `E`: Mit Untertage-Station interagieren · `L`: Arbeitsbeleuchtung umschalten.
  - `M`: Minen-Karte öffnen/schließen · `Q`: Seismischer Sonar-Ping.
  - `ESC` / `P`: Aktives Menü schließen bzw. Spielmenü öffnen.
- **Mobile (Touch):**
  - **Floating-Joystick:** Überall auf dem Spielfeld berühren und ziehen.
  - **Tempomat / Dauerbohren (Direction Lock):** Wird der Joystick mindestens 400 ms über 65 % in eine Richtung gehalten, rastet er ein (erkennbar am Status *Tempomat* bzw. *Dauerbohren* inkl. Live-km/h). Ein kurzes Tippen bricht das Einrasten sofort ab.
  - **Aufstiegs-Button:** Dedizierter Jetpack-Button für schnellen Aufstieg.
  - **Direktes Antippen:** Tippen auf Gebäude öffnet das jeweilige Menü; Tippen auf das eigene Fahrzeug öffnet das **Tablet**; Tippen auf aufgedeckte Erze oder Gefahren unter Tage öffnet direkt die **Erz-/Gefahren-Info**.
  - **Wischgeste:** Wischen vom linken Bildschirmrand nach rechts (oder Android-Zurück-Taste) schließt offene Menüs.

---

## 1.3 Welten, Schichten, Erze & Gefahren

### Erde (0 m – 2.000+ m)
Die Erdkruste gliedert sich in zunehmend härtere Gesteinszonen:
1. **0 – 50 m (Mutterboden / Erde):** Weiches Einstiegsgestein (`48 HP`), ideal für Kohle & Kupfer.
2. **51 – 100 m (Übergangszone Stein):** Sanfter Anstieg (`110 HP`), Eisen & Zinn werden häufiger.
3. **101 – 180 m (Schiefer / Stein):** `160 HP`, Silber & erste Goldadern.
4. **181 – 480 m (Granit):** `320 HP`, Gold, Smaragd, Saphir, Rubin.
5. **481 – 950 m (Obsidian-Übergang):** `600 HP`, Diamant, Titan, Platin.
6. **951 – 1.600+ m (Tiefenkern / Ur-Obsidian):** `1.100 – 1.800 HP`, Uran, Obsidian-Kern und Dunkelmaterie.

Flache Erze klingen in großen Tiefen mathematisch realistisch ab (Kohle behält einen Mindestanteil als Brennstoff), während wertvolle Erze dominieren.

### Geologische Formationen & Gefahren
- **Natürliche Erz-Linsen:** Zusammenhängende 3–4-Block-Erzadern, die gezieltes Verfolgen belohnen.
- **Kristall-Geoden (ab 45 m):** Seltene Hohlräume, deren Wände mit besonders wertvollen Erzen der aktuellen Tiefe ausgekleidet sind.
- **Risiko-Belohnung:** Direkt neben Gas- oder Lavataschen ist die Erz-Wahrscheinlichkeit deutlich erhöht (`62 %` statt `28 %`).
- **Instabiles Geröll (ab 12 m):** Wird der Block darunter weggebohrt, stürzt der Felsbrocken herab und verursacht bei Treffern `25 HP` Schaden.
- **Methan-Gastachen (ab 75 m):** Druckstoß (`14 HP` Schaden + Kamera-Erschütterung).
- **Magma / Lava (ab 160 m):** Hitzeschaden (`16 HP`).
- **Fossilien (ab 15 m):** Liefern beim Ausgraben skalierende Geld- oder XP-Prämien (Ammonit, Trilobit, Bernstein) und werden im Logbuch gezählt.

---

## 1.4 Die Basis an der Oberfläche

Alle zentralen Gebäude liegen nebeneinander an der Oberfläche und sind direkt über die linke Basis-Leiste oder durch Antippen in der Welt erreichbar:

1. **Hangar (`Werkstatt` · `Ausrüstung` · `Versicherung`):**
   - Automatisches Auftanken und Reparieren beim Parken über dem Hangar (Geschwindigkeit über 5 Hangar-Stufen und das Kraftwerk steigerbar).
   - **Werkstatt:** Einbau erforschter Fahrzeug-Upgrades (mit Bauteilen aus Fabrik/Geologe) sowie Fahrzeug-Lackierungen.
   - **Ausrüstung:** Kauf von Untertage-Stationen, Funk-Repeatern, Dynamit, Treibstoffkanistern und Reparatur-Kits.
   - **Versicherung:** Schutzpakete für günstigere oder kostenlose Bergungen.
2. **Fabrik (Skeuomorphes Industrie-Interface):**
   - **Brennkammer:** Wird mit Kohle befeuert. Je mehr Kohle geladen ist, desto höher steigen Druck (Barometer) und Echtzeit-Glut hinter dem Bullauge. Ohne Kohle stehen Hochofen und Fertigung still.
   - **Hochofen (Slots H-01 bis H-03):** Schmelzt Roherze zu wertvollen Barren, Briketts, geschliffenen Edelsteinen oder Brennstäben.
   - **Fertigung (Slots F-01 bis F-03):** Verarbeitet Barren zu lukrativen Handelswaren (~28 % Marge über Materialwert) und mechanischen **Montage-Bauteilen** (z. B. Stahl-Rohr, Bronze-Getriebe, Silber-Spule, Kristall-Linse, Titan-Bolzen, Quanten-Kern).
   - Hochofen und Fertigung sind separat ausbaubar (Geschwindigkeit & parallele Slots).
3. **Depot:**
   - Sicheres Rohstoff- und Warenlager an der Oberfläche (10 Ausbaustufen), damit der Frachtraum des Bohrers frei bleibt.
4. **Erzbörse (Markt):**
   - Verkauf von Roherzen, Barren, Fabrikwaren und Mars-Wasserproben.
   - Dynamische **Börsen-Booms** erhöhen zeitweise die Verkaufspreise einzelner Rohstoffe.
5. **Büro / Postfach (`Aufträge` · `Ränge` · `Geologe` · `Postfach`):**
   - **Aufträge:** Bis zu 3 aktive Kontrakte gleichzeitig (Abbau-, Tiefen-, Verkaufs- & Produktionsziele).
   - **Geologe:** Tauscht gesuchte Erzproben (aus Frachtraum & Depot) gegen seltene **High-Tech-Bauteile** (Mikroprozessor, Druck-Kondensator, Spektrometer, Plasma-Injektor, Gravitations-Modulator, Quanten-Prozessor). Wiederholbare Aufträge rotieren in Varianten und skalieren ab der 2. Abgabe auf Bulk-Belohnungen (`2×` Bauteil, `1,5×` Geld/XP).
6. **Labor (`Bohrfahrzeug-Module` · `Infrastruktur`):**
   - Erforscht neue Stufen für alle 6 Fahrzeugsysteme sowie Infrastruktur (Sprengtechnik, Notfallsets, VEIN-Link Repeater, Förderschächte, Tankanlagen).
7. **Ausbaubare Bauplätze (ab höherem Level):**
   - **Drohnen-Hangar (3 Stufen):** Fördert automatisch entdeckte Erze ins Depot (inkl. Offline-Ertrag) und kann Kohle direkt in die Fabrik liefern.
   - **Geothermie-Kraftwerk (3 Stufen):** Erzeugt passives Einkommen oder boostet Fabrik/Drohnen/Hangar (Modi: `Netz-Verkauf`, `Fabrik-Boost`, `Drohnen-Boost`).
   - **Teleporter:** Schneller Rücktransport zwischen Tiefe und Oberfläche.

---

## 1.5 Untertage-Infrastruktur, Funknetz & Notfallsystem

- **VEIN-Link Funknetz:** Unter Tage nimmt die Funkverbindung zur Oberfläche mit der Tiefe ab. Mit **VEIN-Link Repeatern** baust du ein Mesh-Funknetz auf, über das unterirdische Stationen verbunden bleiben.
- **Untertage-Tankanlagen & Erzförderschächte:** Direkt im Schacht platzierbare Stationen (je nach Schicht in Stufe 1–3), um tief unter Tage nachzutanken oder Erze direkt an die Oberfläche zu fördern.
- **Notfall-Bergung:** Bei 0 L Treibstoff oder 0 HP greift das Bergungssystem (erste Bergung kostenlos, danach gebührenpflichtig oder über eine aktive Versicherung abgedeckt).

---

## 1.6 Fortschritt, Upgrades, Ränge & Tutorial

- **6 Fahrzeugsysteme mit je 15 Stufen** (Stufen 1–10 Erde, Stufen 11–15 Mars):
  - **Treibstoff-Tank:** 60 L → 10.000 L + steigende Effizienz.
  - **Panzerung (Hülle):** 50 HP → 15.000 HP.
  - **Bohrkopf:** 38 DPS → Extrem-DPS für Mars-Kern.
  - **Antrieb:** Steigende Kriech- und Steigfluggeschwindigkeit (bis 140 km/h).
  - **Frachtraum:** 12 Plätze → 750 Plätze.
  - **Radar / Sensor:** 1,8 Kacheln → 25 Kacheln Aufdeckradius.
- **20 Bergmann-Ränge:** Von *Novize* bis *Herrscher des Universums* mit einmaligen Level-Boni und Freischaltungen.
- **Live-Tutorial:** Neue Spieler können beim Start zwischen *„Es ist mein erster Tag im Bergbau“* (8 geführte, nicht-blockierende Live-Schritte vom ersten Bohren über Umkehren, Fabrik, Markt bis zum ersten Upgrade für €650 und Logbuch) und *„Ich bin erfahren“* wählen.
- **Offline-Schichtbericht:** Kehrt der Spieler nach ≥ 60 Sekunden zurück, werden abgeschlossene Raffinerie-/Mars-Fabrik-Aufträge, Kraftwerks-Einnahmen (gekappt auf 3 Std.) und Drohnen-Lieferungen (max. 25 Erze) automatisch verbucht und zusammengefasst angezeigt.

---

## 1.7 Mars-Expedition & Endgame

Im Lategame (ab Level 10+) schaltet sich die **Mars-Mission** frei:
- Nach dem Bau/Start der Rakete wechselst du auf den **Mars** mit eigener Weltkarte, eigenen Schächten und separatem Mars-Depot.
- **Mars-Schichten & Mineralien:** Basalt, Andesit, Olivin, Karbonat und der extrem wertvolle **Ares-Kern** sowie **extraterrestrische Wasserproben** (auf der Erde für €85.000/Stk einlösbar).
- **Mars-Forschung & Exo-Stufen (Tier 11–15):** Über Mars-Fabrik-Synthesebauteile rüstest du deinen Bohrer bis zur Omega-Klasse auf und schließt das Spiel mit der **Siegesurkunde** (`VictoryCertificateModal`) ab.

---

# Teil 2: Technische Architektur

## 2.1 Tech-Stack & Laufzeitumgebung

| Bereich | Technologie | Zweck |
|---|---|---|
| **Sprache** | TypeScript 7 (`strict: true`, `allowJs: false`) | Typensicherheit über 100 % von `src/` |
| **Game Engine** | Phaser 4 (`phaser@^4.2.1`) | 2D-Canvas/WebGL-Rendering, Kamera, Tweens, Input |
| **Bundler / Dev** | Vite 8 (`vite@^8.2.2`) | Schneller Dev-Server & Produktions-Bundle |
| **Tests** | Vitest 5 (`vitest@^5.1.2`) | 34 Testdateien, 136 Unit-Tests für Logik & Edge Cases |
| **Icons** | Lucide (`lucide@^1.41.0`) + eigene SVGs | Einheitliche Vektor-Icons (`IconHelper.ts`) |
| **Mobile Wrapper** | Capacitor 9 (`@capacitor/android`) | Native Android-App (`com.benelabs.vein`), Querformat |
| **Backend / Highscores** | Vercel API (`/api/leaderboard`) + Supabase (`@supabase/supabase-js`) | Globale Rangliste (Upstash Redis im Web, Supabase auf Android/Lokal) |

---

## 2.2 Verzeichnis- & Modulstruktur

```text
vein/
├── index.html                  # App-Shell, Boot-Splash, HUD-Container, lädt /src/main.ts
├── tsconfig.json               # Strict TypeScript (allowJs: false, moduleResolution: bundler)
├── vite.config.js              # Vite-Build & Asset-Konfiguration
├── capacitor.config.json       # Capacitor-App-Konfiguration (com.benelabs.vein)
├── api/leaderboard.js          # Vercel Serverless Endpoint (Upstash Redis)
├── scripts/deploy-play.mjs     # Automatisierter Google Play Console AAB-Upload
├── android/                    # Natives Android-Projekt (Gradle, Signing, Manifest)
└── src/
    ├── main.ts                 # Bootstrap, Phaser.Game-Init, Mobile-Viewport, Swipe-Back
    ├── types/
    │   └── game.ts             # Zentrale Domain-Typen (PlanetId, Tier-Interfaces, etc.)
    ├── utils/
    │   ├── inventory.ts        # Cargo- & Inventar-Aggregation (countCargoItems etc.)
    │   └── formatters.ts       # Zahlen-, Währungs- & Zeitformatierung
    ├── config/                 # Reine, deklarative Spiel- & Balancing-Konfiguration
    │   ├── oreConfig.ts        # 15 Erd- + 5 Mars-Erze, Tiefen-Tints, Fossilien, hashCoord
    │   ├── vehicleTiers.ts     # 15 Tiers für Tank, Hülle, Antrieb, Cargo, Radar, Ränge, Farben
    │   ├── refineryConfig.ts   # Schmelzzeiten, Fabrik-Rezepte, Mars-Synthese
    │   ├── buildingsConfig.ts  # Hangar-, Depot-, Drohnen-, Kraftwerk-, Repeater-Tiers
    │   ├── geologistConfig.ts  # Geologen-Quests (Erde/Mars) & Varianten-/Bulk-Logik
    │   ├── missionConfig.ts    # Kontrakt-Pool
    │   ├── baseConfig.ts       # Re-Export-Hub für Basis-Konfigurationen
    │   └── devPresets.ts       # Early-, Mid-, Late- & Endgame-Testspielstände
    ├── core/                   # Spiel-Logik, Simulation & Persistenz
    │   ├── WorldGenerator.ts   # Phaser-freie prozedurale Weltgenerierung
    │   ├── GridSystem.ts       # Kachel-Verwaltung, Viewport-Culling, Fog-of-War, Lichtglocke
    │   ├── Player.ts           # Bohrer-Zustandsmaschine, Physik, Bewegung, Bohren, Verbrauch
    │   ├── PlayerStats.ts      # Reine Berechnungen (Rückkehr-Treibstoff, Effizienz, XP)
    │   ├── BaseSystem.ts       # Zentrale Basis-Koordination, Gebäude, Mars-Logik, Mixin-Host
    │   ├── RefineryLogic.ts    # Reine Brennkammer-, Hochofen- & Fertigungs-Logik
    │   ├── DepotLogic.ts       # Reine Depot-Kapazitäts- & Transfer-Logik
    │   ├── VeinLinkSystem.ts   # Funknetz-Mesh-Berechnung & Stations-Erreichbarkeit
    │   ├── MissionSystem.ts    # Auftrags-Board, Fortschritts-Tracking & Belohnungen
    │   ├── InputHandler.ts     # Tastatur, Floating-Joystick, Direction-Lock, Tap-to-Inspect
    │   ├── SaveSystem.ts       # 3 Speicher-Slots, Backup-Recovery, Überschreibschutz
    │   ├── SaveCodec.ts        # FNV-1a-Prüfsumme + XOR-Stream + Base64Url für Save-Codes
    │   ├── OfflineShiftCalculator.ts # Berechnung & Verbuchung von Offline-Erträgen
    │   ├── LeaderboardService.ts # Highscore-Sync & case-insensitive Deduplizierung
    │   ├── SoundEffects.ts     # 100 % prozedurale WebAudio-Synthese (Motor, Bohrer, UI, Musik)
    │   └── Haptics.ts          # Vibrationsmuster für Mobile
    ├── scenes/
    │   ├── BootScene.ts        # Erzeugt alle prozeduralen Texturen via AssetLoader
    │   ├── MenuScene.ts        # Entkoppelter Attract-Mode-Startbildschirm (Erz-Logo + Bohrer)
    │   └── MiningScene.ts      # Haupt-Spielszene (Update-Loop, Kamera, Effekte, Raketenstart)
    ├── assets/                 # Prozedurale Canvas-Texturen (kein externes Spritesheet nötig)
    │   ├── AssetLoader.ts      # Orchestrierung aller Textur-Generatoren
    │   ├── tileTextures.ts     # Gesteine, Erze, Risse, Gefahren, Schachtwände
    │   ├── drillerTextures.ts  # Bohrfahrzeug in allen Tiers, Richtungen & Lackierungen
    │   ├── buildingTextures.ts # Oberflächengebäude & Bauplätze
    │   ├── marsAndEasterTextures.ts # Mars-Texturen, Rakete & Easter Eggs
    │   └── spriteManifest.ts   # Zentrale Liste aller Atlas-Keys
    ├── ui/                     # DOM-basiertes UI-System über dem Phaser-Canvas
    │   ├── HUD.ts              # Live-HUD, Balken, Warnungen, Action-FAB, Pause-Menü
    │   ├── MenuShell.ts        # Einheitliche Basis-Shell mit linker Seitenleiste
    │   ├── ModalManager.ts     # Zentrale Modal-Verwaltung & Close-Synchronisation
    │   ├── IconHelper.ts       # Lucide-Integration + eigene SVGs (Erz-Stein, Barren, Brikett)
    │   ├── ToastManager.ts     # Deduplizierte Warn-/Info-Toasts mit Emoji-Bereinigung
    │   ├── StartScreen.ts      # Startmenü, Slot-Auswahl, Highscores, Import/Export
    │   ├── InteractiveTutorial.ts # Live-Tutorial-Tracker
    │   ├── TutorialModal.ts    # Kamera-geführte Basis-Tour
    │   ├── MapModal.ts         # Interaktive zoombare Minen-Karte & Wegpunkte
    │   ├── DrillerMenuModal.ts # Fahrzeug-Tablet (Fracht, Diagnose, Licht, Steuerung)
    │   ├── TabletAppsModal.ts  # Tablet-Apps (Drohnen, Kraftwerk, Funknetz)
    │   ├── MissionsProgressModal.ts # Büro (Aufträge, Ränge, Geologe, Postfach, Versicherung)
    │   ├── MinerBookModal.ts   # Logbuch (Erze, Schichten, Statistiken, Meilensteine)
    │   ├── OreInfoModal.ts     # Detail-Modal für Erze, Waren & Gefahren
    │   ├── EmergencyRescueModal.ts # Notfall-Bergungsdialog
    │   ├── VictoryCertificateModal.ts # Mars-Abschlussurkunde
    │   └── modals/             # Ausgelagerte Gebäude-Modals (via Mixin an BaseSystem)
    │       ├── RefineryModal.ts        # Fabrik-UI (Brennkammer, Hochofen, Fertigung)
    │       ├── BurnerFireRenderer.ts   # Echtzeit-44×44-Feuersimulation + SVG-Funken
    │       ├── RefineryUpgradeModals.ts# Ausbau-Dialoge für Hochofen & Fertigung
    │       ├── DepotModal.ts           # Depot-UI & Ausbau
    │       ├── MarketModal.ts          # Erzbörse & Boom-Anzeige
    │       ├── LabAndBuildModal.ts     # Labor & Bauplatz-Ausbau
    │       ├── DronePowerModal.ts      # Drohnen-Hangar & Geothermie-Kraftwerk
    │       └── MarsModals.ts           # Mars-Hangar, Mars-Fabrik, Mars-Depot, Raketenflug
    └── styles/
        ├── main.css            # Haupt-Stylesheet inkl. einheitlicher `.vein-*` Utility-Klassen
        └── screens.css         # Startbildschirm & Vollbild-Overlays
```

*(Zu nahezu allen Logik-, Config- und UI-Modulen existiert direkt daneben eine `*.test.ts`-Datei.)*

---

## 2.3 Szenen-Lebenszyklus & System-Architektur

```mermaid
flowchart LR
  Main["main.ts\n(Phaser.Game + UI-Shield)"] --> Boot["BootScene\n(AssetLoader)"]
  Boot --> Menu["MenuScene\n(Attract-Mode + StartScreen)"]
  Menu --> Mining["MiningScene\n(Haupt-Gameplay)"]

  subgraph MiningCore["MiningScene Subsysteme"]
    Grid["GridSystem\n+ WorldGenerator"]
    Player["Player\n+ PlayerStats"]
    Base["BaseSystem\n+ Modals-Mixins"]
    Mission["MissionSystem"]
    Input["InputHandler"]
    HUD["HUD + MenuShell\n+ ModalManager"]
  end

  Mining --> Grid
  Mining --> Player
  Mining --> Base
  Mining --> Mission
  Mining --> Input
  Mining --> HUD
  Mining --> Save["SaveSystem\n+ SaveCodec + OfflineShift"]
  Mining --> LB["LeaderboardService"]
```

- **Entkopplung beim Start:** `MenuScene` lädt bewusst kein `GridSystem`, kein `BaseSystem` und kein `HUD`, sodass der Startbildschirm sofort flüssig steht und erst beim Klick auf *Spielen* die `MiningScene` initialisiert wird.
- **UI-Abschirmung (`shieldUiElements` in `main.ts`):** Alle Pointer-/Touch-Events auf HTML-UI-Elementen werden vor dem Durchreichen an den Phaser-Canvas gestoppt, sodass Klicks in Menüs niemals ungewollt den Bohrer steuern.

---

## 2.4 Weltgenerierung, Culling & Fog of War

- **Deterministische endlose Welt (`WorldGenerator.ts`):** Jede Koordinate `(gx, gy)` wird über eine schnelle Integer-Hashfunktion (`hashCoord`) deterministisch berechnet. Dadurch muss nur gespeichert werden, welche Kacheln **abgebaut** (`destroyedTiles`) oder **aufgedeckt** (`exploredTiles`) wurden – nicht die gesamte unendliche Welt.
- **Erde & Mars getrennt:** `GridSystem` hält getrennte Maps/Sets (`earthTiles` / `marsTiles`, `earthDestroyedTiles` / `marsDestroyedTiles`) und wechselt beim Planetenflug per Referenztausch ohne teures Klonen.
- **Viewport-Culling:** `GridSystem.updateViewport()` erstellt und aktualisiert Sprites nur im sichtbaren Kamerabereich plus 4 Kacheln Puffer und zerstört außerhalb liegende Sprites.
- **World-Space Fog-of-War-Puffer:** Statt jeden Frame eine große Nebel-Textur neu zu zeichnen, rendert `GridSystem` einen gepufferten Canvas im World-Space. Neu entdeckte Kacheln werden inkrementell via `destination-out` ausgestanzt (`canIncrementalCarve`); ein Voll-Redraw erfolgt nur, wenn die Kamera den Sicherheitsrand verlässt.
- **Dynamische Lichtglocke:** `getTileIllumination` und `calculateLitTint` erhellen Kacheln im 220-px-Radius um das Fahrzeug in Echtzeit auf Tageslichtniveau.

---

## 2.5 Prozedurale Grafik, Brennkammer-Feuer & Audio

- **100 % prozedurale Texturen (`src/assets/`):** Beim Booten zeichnet `AssetLoader` alle Gesteine, Erze, Risse, Gebäude, Lackierungen und animierten Bohrer-Frames direkt auf Offscreen-Canvases und registriert sie als Phaser-Texturen. Das hält die App-Größe extrem klein (~5,25 MB als fertiges Android-AAB).
- **Echtzeit-Feuersimulation (`BurnerFireRenderer.ts`):** Die Brennkammer in der Fabrik simuliert auf einem `44×44`-Canvas ein aufwärts advektiertes turbulentes Temperaturfeld mit Blackbody-Farbtabelle hinter einem verschraubten Glas-Bullauge, ergänzt durch ein eigenes SVG-Funken-Partikelsystem (`<line>`-Schweife mit Böen-Physik) und weich interpolierte Manometer-Zeiger.
- **Prozedurale WebAudio-Engine (`SoundEffects.ts`):** Alle Geräusche (Bohrer-Loop, Motor, Jetpack, Explosionen, UI-Klicks, Alarme, Hintergrund-Ambiente) werden per Web Audio API (Oszillatoren, Rauschgeneratoren, Filter) zur Laufzeit erzeugt – ganz ohne große Audiodateien.

---

## 2.6 UI-System, Modals & Design-Konventionen

- **Hybrid-Architektur:** Das Spielfeld läuft im Phaser-Canvas, sämtliche Menüs, HUD-Leisten, Karten und Dialoge liegen als leichtgewichtige, responsive HTML/CSS-Overlays darüber (`src/ui/`).
- **Einheitliche Shell (`MenuShell.ts` & `ModalManager.ts`):** Alle Basis-Menüs teilen sich dieselbe Seitenleiste (Hangar, Fabrik, Depot, Labor, Markt) und eine zentrale Schließ-Logik (inkl. `#btn-pause`, `ESC`, Android-Back-Button und Rand-Wischgeste).
- **Klare visuelle Hierarchie (`src/styles/main.css`):**
  - Einheitliche 1-px-Rahmen (keine dicken farbigen Seitenbalken).
  - Strikte Trennung zwischen **interaktiven Buttons** und **reinen Info-/Upgrade-Angaben** über gemeinsame Utility-Klassen:
    - `.vein-upgrade-stat`: rahmenlose grüne Upgrade-Angabe mit `↑`-Pfeil.
    - `.vein-req-inline`: rahmenlose Bauteil-/Level-/Vorrats-Angabe.
    - `.vein-cost-inline`: rahmenlose €-Kosten in Gold/Rot.

---

## 2.7 Spielstände, Export-Codes & Offline-Schicht

- **3 Speicher-Slots (`SaveSystem.ts`):** Gespeichert in `localStorage` (`deep_miner_save_v1`, `deep_miner_save_slot_2`, `deep_miner_save_slot_3`) inklusive rollierendem `*_backup`-Schlüssel.
- **Datenverlust-Schutz:**
  - Bei defektem Primär-JSON wird automatisch das Backup geladen.
  - Schlägt das Laden trotz vorhandener Rohdaten fehl (`lastLoadFailed = true`), blockiert `SaveSystem.saveToSlot` jedes Überschreiben, damit kein existierender Spielstand durch ein leeres Neuspiel zerstört wird.
  - Bei `QuotaExceededError` werden automatisch Backups und alte `exploredStamps` bereinigt und der Speicherstand kompakt neu geschrieben.
- **Export- & Import-Codes (`SaveCodec.ts`):** Spielstände lassen sich als kompakte, prüfsummengesicherte Codes (`FNV-1a` + `XOR-Stream` + `Base64Url`) exportieren und auf anderen Geräten importieren.
- **Offline-Erträge (`OfflineShiftCalculator.ts`):** Rechnet verstrichene Zeit seit `data.timestamp` sauber und gekappt in fertige Fabrik-Aufträge, Kraftwerk-Cash und Drohnen-Erze um.

---

## 2.8 Highscores & Backend

- **Dual-Backend (`LeaderboardService.ts`):**
  - **Web (Vercel):** Nutzt `/api/leaderboard` (Upstash Redis).
  - **Android / Lokal:** Fällt automatisch auf **Supabase** (`leaderboard`-Tabelle) zurück.
- **Deduplizierung:** Beim Eintragen prüft Supabase case-insensitiv per `.ilike('name', cleanName)` und aktualisiert nur bei neuer Rekordtiefe oder höherem Level; beim Abruf bereinigt `dedupeLeaderboardScores` eventuelle Alt-Duplikate.

---

## 2.9 Tests, Build & Release-Pipeline

| Befehl | Funktion |
|---|---|
| `npm run dev` | Startet lokalen Vite-Dev-Server (`http://localhost:3000`) |
| `npm run typecheck` | Prüft 100 % der TypeScript-Codebasis (`tsc --noEmit`, `strict: true`, `allowJs: false`) |
| `npm test` | Führt alle **34 Vitest-Testdateien (136 Unit-Tests)** aus |
| `npm run build` | Erzeugt das produktive Web-Bundle in `dist/` |
| `npm run android:sync` | Web-Build + `npx cap sync android` |
| `npm run android:aab` | Baut das signierte Android App Bundle (`android/app/build/outputs/bundle/release/app-release.aab`) |
| `npm run android:deploy:check` | Prüft Google-Play-Service-Account & aktuelle Track-Stände (nur lesend) |
| `npm run android:deploy:internal` | Baut die signierte AAB und veröffentlicht sie im Google Play Track `internal` |
