# VEIN – Umsetzungsplan: Englische Übersetzung (i18n) & Google Play

> Arbeitsplan für die schrittweise Einführung von **Englisch (`en`)** neben **Deutsch (`de`)** in Web, Android (Capacitor) und Google Play.
> Ziel: Typsicher, zero-dependency, live umschaltbar, abwärtskompatibel zu bestehenden Saves, ohne bestehende 420+ Unit-Tests zu brechen.

---

## 1. Architektur-Entscheidungen (verbindlich)

### 1.1 Leichtgewichtiges, typsicheres i18n-Modul (`src/i18n/`)
Keine externe Library (kein `i18next`), stattdessen ein schlankes eigenes Modul:

- `src/i18n/index.ts`
  - `export type Locale = 'de' | 'en';`
  - `STORAGE_KEY = 'vein_lang'`
  - **Initiale Spracherkennung (`detectInitialLocale()`):**
    1. `localStorage.getItem('vein_lang')` (falls `'de'` oder `'en'`)
    2. `navigator.language` (funktioniert im Browser **und** in der Android-WebView): `/^de\b/i` → `'de'`, sonst `'en'`
    3. Fallback: `'de'`
  - **Kern-API:**
    - `getLocale(): Locale`
    - `setLocale(locale: Locale): void` (speichert in `localStorage`, setzt `document.documentElement.lang = locale`, ruft `applyStaticDomTranslations()` auf, emittiert `window` CustomEvent `'vein:locale-changed'`)
    - `t(key: TranslationKey, params?: Record<string, string | number>): string` (Interpolation mit `{param}`)
    - `formatNumber(n: number): string` (`de-DE` vs. `en-US`)
    - `formatCurrency(n: number): string` (`€1.250.000` vs. `€1,250,000` — Währung `€` oder optional `$`? **Empfehlung:** `€` beibehalten oder einheitlich `€`/`$` über `formatCash()` steuern; vorher kurz mit Nutzer klären)
    - `applyStaticDomTranslations(root?: ParentNode): void` (übersetzt `[data-i18n]`, `[data-i18n-title]`, `[data-i18n-aria-label]`, `[data-i18n-placeholder]` in `index.html`)
- `src/i18n/de.ts` — Master-Wörterbuch (`as const`)
- `src/i18n/en.ts` — `Record<TranslationKey, string>` → **TypeScript-Compiler erzwingt 100 % Vollständigkeit!** Fehlt ein Key in `en.ts`, schlägt `npm run typecheck` sofort fehl.
- `src/i18n/i18n.test.ts` — Unit-Tests für Spracherkennung, Interpolation, `de`/`en`-Parität, fehlende Platzhalter-Prüfung (`{count}` in DE muss auch in EN vorkommen).

### 1.2 Daten-/Config-Übersetzung (ohne IDs oder Save-Kompatibilität anzufassen)
- **Niemals** interne IDs (`oreKey`, `compKey`, `mission.id`, `building.id`, `TILE_TYPES.*`) übersetzen — Spielstände bleiben 100 % sprachunabhängig!
- Für Config-Objekte (`ORE_DATA`, `TANK_TIERS`, `DRILL_TIERS`, `MARS_FACTORY_PRODUCTS`, `MISSION_POOL`, `GEOLOGIST_QUESTS`, `XENO_LASER_TIERS` usw.):
  - Entweder optionale `nameEn`/`descEn`-Felder + zentrale Helper-Funktionen `getLocalizedName(item)` / `getLocalizedDesc(item)` (sehr geringes Refactoring-Risiko, ideal für große Arrays wie `missionConfig.ts`),
  - ODER Key-Lookup in `src/i18n/en.ts` über `data.<type>.<id>.name`.
  - **Empfehlung:** `localizeField(item, 'name')` (liest `item.nameEn` bei `en`, sonst `item.name`) für große Daten-Tabellen (`src/config/*`) + `t(...)` für alle UI-Strings, Toasts, Mails und Buttons.

### 1.3 Live-Sprachwechsel im laufenden Spiel
- In `PauseMenuModal.ts` (Einstellungen → Sprache): Segmented-Button `Deutsch | English`.
- Beim Wechsel:
  1. `setLocale(next)`
  2. `applyStaticDomTranslations()` (aktualisiert `index.html`: HUD-Labels, Buttons, Tooltips, Startscreen)
  3. Welt-Gebäudelabels neu setzen (`baseSystem.updateBuildingLabels?.()` / `updatePurchasableBuildingLabels?.()`)
  4. Aktives Modal / Pause-Menü neu rendern + `hud.update(true)`
  5. Kein Page-Reload nötig!

---

## 2. Phasenplan (sauber in prüfbare Pakete aufgeteilt)

### Phase 1 – Fundament & Statisches HTML (~1 Session)
- [ ] `src/i18n/index.ts`, `src/i18n/de.ts`, `src/i18n/en.ts`, `src/i18n/i18n.test.ts` anlegen
- [ ] `index.html` (559 Zeilen): Statische HUD-Buttons, Labels, Tooltips, Modal-Skelett mit `data-i18n` / `data-i18n-title` / `data-i18n-aria-label` versehen
- [ ] Sprach-Umschalter in `src/ui/PauseMenuModal.ts` (Einstellungen) & `src/ui/StartScreen.ts` einbauen
- [ ] `src/main.ts`: `initI18n()` beim Boot aufrufen
- [ ] Verify: `npm run verify` grün

### Phase 2 – Spiel-Daten & Configs (~1–2 Sessions)
Alle Daten-Dateien mit `nameEn` / `descEn` (bzw. Helper) ausstatten:
- [ ] `src/config/oreConfig.ts` (330 Zeilen) – alle Erd- & Mars-Erze, Schichten, Spezial-Kacheln
- [ ] `src/config/vehicleTiers.ts` (178 Zeilen) – Tank, Hülle, Antrieb, Fracht, Sensor (Stufen 1–15)
- [ ] `src/config/buildingsConfig.ts` (562 Zeilen) – Bohrer 1–15, Depot, Hangar, Kraftwerk, Drohnen, Rakete, Expeditions-Items, `XENO_LASER_TIERS`
- [ ] `src/config/refineryConfig.ts` (503 Zeilen) – Barren, Fabrik-Produkte, Mars-Verarbeitung, Maschinenstufen
- [ ] `src/config/geologistConfig.ts` (220 Zeilen) – Bauteile, Erd- & Mars-Geologen-Aufträge
- [ ] `src/config/missionConfig.ts` (674 Zeilen) – alle Erd- & Mars-Verträge
- [ ] `src/config/devPresets.ts` (296 Zeilen) – Preset-Namen/Hinweise
- [ ] Verify: `npm run verify` grün

### Phase 3 – Kern-UI & Erd-Modals (~2 Sessions)
- [ ] `src/ui/StartScreen.ts` (949 Zeilen) – Startmenü, Slots, Import/Export, Leaderboard-Opt-In
- [ ] `src/ui/HUD.ts` (2166 Zeilen) – Statusanzeigen, Tooltips, Minimap (`NO SIGNAL` / `REPEATER NEEDED`), Action-FAB, Warnungen
- [ ] `src/ui/MenuShell.ts` (614 Zeilen) & `src/ui/ModalManager.ts` (336 Zeilen)
- [ ] `src/ui/PauseMenuModal.ts` (1279 Zeilen) – Spielmenü, Einstellungen, Audio, Grafik, Entwicklermodus, Rechtliches
- [ ] `src/ui/modals/HangarModal.ts` (1107 Zeilen) – Hangar-Ausbau, Fahrzeug-Wechsel & Xeno-Ausbau, Lackierungen, Modul-Montage
- [ ] `src/ui/modals/DepotModal.ts` (1364 Zeilen) & `src/ui/modals/MarketModal.ts` (666 Zeilen)
- [ ] `src/ui/modals/RefineryModal.ts` (1565 Zeilen) & `src/ui/modals/RefineryUpgradeModals.ts` (292 Zeilen)
- [ ] `src/ui/modals/LabAndBuildModal.ts` (1304 Zeilen) & `src/ui/modals/DronePowerModal.ts` (1029 Zeilen)
- [ ] Verify: `npm run verify` grün

### Phase 4 – Mars, Mails, Tablet, Tutorial & Kern-Toasts (~2 Sessions)
- [ ] `src/ui/modals/MarsModals.ts` (2894 Zeilen) – Mars-Kolonie, Bauplätze, Biodome, Mars-Fabrik, Mars-Labor, Exo-Hangar, Shuttle-Manifest, Xeno-Fräse
- [ ] `src/ui/MissionsProgressModal.ts` (2216 Zeilen) – Postfach, Verträge, Geologen-Mails, Wasser-Mail, Alien-Signal-Mail (Humor & Tonfall im Englischen erhalten!), Fun-Mails, Versicherung
- [ ] `src/ui/MinerBookModal.ts` (1794 Zeilen), `src/ui/OreInfoModal.ts` (1005 Zeilen), `src/ui/DrillerMenuModal.ts` (1146 Zeilen)
- [ ] `src/ui/MapModal.ts` (1067 Zeilen), `src/ui/TabletAppsModal.ts` (708 Zeilen), `src/ui/HudLayoutEditor.ts` (513 Zeilen)
- [ ] `src/ui/InteractiveTutorial.ts` (594 Zeilen), `src/ui/FeatureHints.ts` (113 Zeilen), `src/ui/EmergencyRescueModal.ts` (637 Zeilen), `src/ui/OfflineReportModal.ts` (492 Zeilen), `src/ui/VictoryCertificateModal.ts` (215 Zeilen), `src/ui/WhatsNewModal.ts` (239 Zeilen)
- [ ] `src/core/Player.ts`, `src/core/GridSystem.ts`, `src/core/BaseSystem.ts`, `src/core/SubsurfaceStationSystem.ts`, `src/scenes/MiningScene.ts`, `src/scenes/MiningCutscenes.ts` – alle `showToast(...)`, `notify`, Welt-Labels und Layer-Banner
- [ ] `src/ui/ToastManager.ts` – `inferToastType()` / `NOTIFY_WARNING_PATTERN` / `NOTIFY_SUCCESS_PATTERN` um englische Keywords erweitern (z. B. `not enough|full|locked|failed|missing` / `success|unlocked|built|purchased|completed`)!
- [ ] Verify: `npm run verify` grün

### Phase 5 – Android Native & Google Play Store (~0.5 Session)
- [ ] **Android native Strings:**
  - `android/app/src/main/res/values/strings.xml` (Standard / EN)
  - `android/app/src/main/res/values-de/strings.xml` (DE)
  - Prüfen, ob `app_name` (`VEIN`) und eventuelle System-Strings sauber lokalisiert sind.
- [ ] **Google Play Release Notes mehrsprachig (`scripts/deploy-play.mjs`):**
  - `scripts/deploy-play.mjs` erweitern, sodass `releaseNotes` optional für `de-DE` und `en-US` aus `store/release-notes.json` (oder CLI-Args) geladen und an `edits.tracks.update` übergeben werden:
    ```json
    [
      { "language": "de-DE", "text": "..." },
      { "language": "en-US", "text": "..." }
    ]
    ```
- [ ] **Google Play Store-Listing (`en-US` / `en-GB`):**
  - Entweder direkt in der Play Console unter *Präsenz im Store → Haupteintrag im Store → Übersetzungen verwalten → Englisch (USA)* eintragen:
    - Titel (`VEIN – Deep Mining & Mars Colony` o. ä., max. 30 Zeichen)
    - Kurzbeschreibung (max. 80 Zeichen)
    - Vollständige Beschreibung (max. 4.000 Zeichen, Mars-spoilerfrei falls gewünscht!)
  - Oder optional als `store/listings.json` + Script-Flag `node scripts/deploy-play.mjs --sync-listings` über `edits.listings.update` automatisieren.
- [ ] **Datenschutzerklärung (`/privacy`):**
  - Englische Übersetzung / zweisprachige Ansicht ergänzen (wichtig für internationale Play-Store-Listings).

---

## 3. Wichtige Stolperfallen (unbedingt beachten!)

1. **Test-Kompatibilität:** Viele bestehende Vitest-Tests prüfen auf deutsche Strings (z. B. `expect(html).toContain('Quanten-Kern')` oder `expect(...).toContain('Treibstoff')`).
   - Lösung: Im Test-Setup (`vitest` / Node ohne `navigator.language = 'en'`) muss der Default-Fallback **Deutsch (`'de'`)** bleiben, sodass alle 420+ bestehenden Tests unverändert grün bleiben. Neue i18n-Tests testen explizit `setLocale('en')`.
2. **`ToastManager` & `inferNotifyToastType`:** Die Regex-Heuristiken für Warning/Success-Toasts (`HUD.ts`, `ToastManager.ts`) matchen aktuell nur deutsche Wörter → in Phase 4 zwingend englische Muster ergänzen!
3. **Zahlenformatierung:** Überall `toLocaleString('de-DE')` durch `formatNumber(n)` ersetzen, damit im Englischen `1,500,000` statt `1.500.000` steht (und Dezimalzahlen `2.5×` statt `2,5×`).
4. **Canvas-Texte & Welt-Labels:** Gebäudenamen an der Oberfläche (`HANGAR`, `DEPOT`, `RAFFINERIE`, `ERZBÖRSE`, `LABOR`, `KRAFTWERK`, `BIODOME`, `MARS-LABOR` usw.) sowie die Minimap (`KEIN EMPFANG` / `NO SIGNAL`) und die Sieges-Ehrenurkunde nicht vergessen.
5. **Layout-Längen:** Englische Wörter sind oft kürzer, manche aber länger (z. B. *Lager* → *Storage*, *Ausbau* → *Upgrade*, *Zünden* → *Detonate*). Nach Phase 3/4 einmal im Browser auf Mobile-Breite (`390×844`) auf `en` prüfen, ob Buttons sauber passen.
6. **Kein Mars-Spoiler im Play-Store-Text / `WhatsNewModal.ts`**, falls das weiterhin gewünscht ist.

---

## 4. Offene Fragen vor Start von Phase 1
1. **Währung auf Englisch:** Soll es im Englischen bei `€` bleiben (fiktive/europäische Bergbau-Firma) oder auf `$` wechseln?
2. **Mars-Spoiler im englischen Play-Store-Listing:** Soll das englische Store-Listing (wie bisher) den Mars geheim halten oder explizit bewerben?
3. **Store-Listing-Pflege:** Reicht manueller Eintrag in der Play Console (wir liefern fertige Copy-Paste-Texte) oder soll `deploy-play.mjs` auch die Store-Texte per API synchronisieren?
