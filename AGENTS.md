---
description: Verbindliche Projektregeln für VEIN (Build, Release & Deployment)
---

# VEIN – Projektregeln

## Kommunikation & Entscheidungen
- **Bei Unklarheit erst fragen:** Wenn nicht eindeutig ist, ob der Nutzer lediglich ein Problem/eine Beobachtung beschreibt oder direkt eine Code-Änderung wünscht, **zuerst kurz rückfragen** statt eigenständig Änderungen vorzunehmen.
- **Konstruktiver Widerspruch statt blindem Umsetzen:** Wenn ein Wunsch oder Ansatz technisch schlecht, riskant, unnötig komplex oder dem Projekt abträglich erscheint, **nicht blind umsetzen** – stattdessen offen erklären, *warum* er problematisch ist, und eine bessere Alternative vorschlagen.

## Bauen & Hochladen (Build & Release)
- **Niemals eigenständig bauen oder hochladen:** Führe Release-Builds (`npm run android:aab`, `./android/gradlew bundleRelease` / `assembleRelease`, `npx cap sync`) und Store-Uploads (`npm run android:deploy:*`, `npm run android:upload`, `scripts/deploy-play.mjs` ohne `--check`) **ausschließlich auf ausdrücklichen Wunsch** des Nutzers aus.
- Reine lokale Code-Änderungen dürfen ohne Release-Build abgeschlossen werden; zur schnellen Verifikation genügt eine Syntaxprüfung (z. B. `node --check`), sofern kein Build angefragt wurde.
- Nach abgeschlossenen Änderungen darf kurz angeboten werden zu bauen/hochzuladen, aber niemals vorab ausführen.
