# Vocab Runner

Vokabeln lernen beim Laufen: ein Endless Runner im Browser. Die Figur läuft durch eine Stadt mit drei Spuren
und sammelt Münzen. Sie weicht Straßenbahnen und Absperrungen aus, springt darüber oder rutscht darunter durch.

Etwa alle 10 Sekunden erscheint oben eine Frage, zum Beispiel: „Was bedeutet das englische Wort *weather*?“.
Kurz danach stehen drei Tore auf der Strecke, eins pro Spur, mit je einer Antwort. Die Wahl gilt, sobald die
Figur durch ein Tor läuft:

- **Richtig:** grünes Leuchten, Bonuspunkte und eine Münzspur.
- **Falsch:** rotes Signal. Die richtige Übersetzung bleibt kurz stehen.

Die falschen Antworten stammen aus der eigenen Vokabelliste und werden so gewählt, dass sie plausibel sind.

Die App läuft komplett im Browser. Sie braucht kein Konto, keinen Server und keine kostenpflichtigen Dienste.

## Funktionen

- **Steuerung:** Wischen oder Pfeiltasten (auch WASD und Leertaste) für Spurwechsel, Springen und Rutschen.
  Eine Aktion löst bereits während der Wischbewegung aus, nicht erst beim Loslassen.
  - Pause mit <kbd>Esc</kbd> oder <kbd>P</kbd>.
  - Drei Leben pro Runde.
- **Fragen:**
  - Abstand 7–20 s, Standard 10 s.
  - Abfragerichtung: zum Beispiel Englisch → Deutsch, Deutsch → Englisch oder gemischt.
  - Tempo: entspannt, normal oder schnell.
  - Neue und falsch beantwortete Vokabeln kommen öfter dran, sichere seltener (Lernkartei). Ein falsch
    beantwortetes Wort kommt in derselben Runde nach wenigen Fragen noch einmal.
- **Vokabeln:**
  - Listen anlegen und Sprachen wählen. Vokabeln ansehen, bearbeiten, löschen (mit Widerrufen) und Seiten tauschen.
  - Vokabeln eintippen, eine pro Zeile („Apple – Apfel“, „apple = Apfel“, Tab oder Punktlinie als Trenner).
  - Foto aufnehmen oder Bilder hochladen.
- **Texterkennung:** übernommen aus dem Handschrift-Repository, siehe `src/ocr/handschrift/HERKUNFT.md`. Sie
  läuft auf dem Gerät, die Bilder verlassen es nicht.
  - Ablauf: Blatt zuschneiden, dann PaddleOCR PP-OCRv6. Tesseract dient als Ersatzweg.
  - Danach steht jedes erkannte Paar in einer Prüfliste. Unsichere Paare sind markiert und lassen sich vor dem
    Speichern korrigieren oder abwählen.
- **Fortschritt:**
  - Punkte, Münzen und Rekord. Die Münzen werden für einen späteren Shop gespeichert.
  - Statistik mit Trefferquote, sicher gelernten Wörtern und häufigen Fehlern.
- **Daten:** Alles wird lokal im Browser gespeichert, in IndexedDB oder ersatzweise in localStorage. Eine
  Sicherung lässt sich als Datei exportieren und wieder importieren.
- **Offline:** Nach dem ersten Besuch startet die App auch ohne Netz (Service Worker). Sie lässt sich zum
  Home-Bildschirm hinzufügen.

## Lokal starten

Voraussetzung: Node.js ab 20.19.

```bash
cd vocab-runner
npm ci
npm run dev        # http://localhost:5173
```

Beim ersten Start lädt `scripts/prepare-ocr-assets.mjs` die Erkennungsmodelle (etwa 46 MB) nach `public/ocr/`.
Jede Datei wird per SHA-256 geprüft. Der Ordner steht nicht im Git-Repository.

## Tests

```bash
npm test                          # Unit-Tests: Spiellogik, Fragen, Ablenker, Speicher, Vokabel-Erkennung
npm run build                     # Typprüfung und Build nach dist/
npx playwright install chromium   # einmalig, falls noch kein Chromium für Playwright installiert ist
npm run test:e2e                  # Browser-Test mit dem gebauten dist/ unter einem Unterpfad
```

Der Browser-Test spielt die App wirklich durch:

- Steuerung, Fragen und Tore (richtig und falsch), Kollision, Pause und Auswertung
- Vokabeln verwalten und Foto-Import mit echter Texterkennung
- Speicherung, Start ohne Netz, Desktop- und Dunkelansicht

Bildschirmfotos landen in `test-results/e2e/`. Ergebnisse und offene Punkte stehen in [QA.md](QA.md).

## Veröffentlichung (GitHub Pages)

Der Vocab Runner wird mit dem bestehenden Workflow des Repositorys veröffentlicht
(`.github/workflows/deploy.yml`). Bei jedem Push auf `main` passiert Folgendes:

1. Der Workflow baut Pult wie bisher.
2. Danach baut er den Vocab Runner (`npm ci`, `npm test`, `npm run build`).
3. Er kopiert `dist/` nach `/vocab-runner/` der Seite.
4. Er legt alles auf den Branch `gh-pages`, den GitHub Pages ausliefert.

Die Erkennungsmodelle kommen nach dem ersten Lauf aus dem Actions-Cache. Scheitert ihr Download einmal, bricht
der Build nicht ab. Die App lädt die Modelle dann zur Laufzeit aus den hinterlegten öffentlichen Quellen
(jsDelivr, Hugging Face), mit denselben Prüfsummen.

**Was du tun musst:**

1. Den Pull Request mit dem Vocab Runner in `main` mergen.
2. Unter **Actions → Deploy** warten, bis der Lauf grün ist. Der erste Lauf dauert wegen der Modelle etwas länger.
3. Die Seite öffnen. Mit der eigenen Domain aus der Datei `CNAME` lautet die Adresse voraussichtlich
   **`https://deinepräsentation.org/vocab-runner/`**. Ohne eigene Domain lautet sie
   `https://<benutzer>.github.io/<repo>/vocab-runner/`.

Stand jetzt ist unter dieser Adresse noch **nichts veröffentlicht**. Die App erscheint dort erst, wenn der
Workflow nach dem Merge erfolgreich durchgelaufen ist.

Weiter ist nichts einzurichten. GitHub Pages ist für Pult bereits auf den Branch `gh-pages` eingestellt.

**Andere Adresse:** Alle Pfade im Build sind relativ (`base: './'`). Deshalb läuft `dist/` unter jeder
(Unter-)Adresse, auch in einem eigenen Repository oder auf einem anderen statischen Hoster. Es reicht, den
Inhalt von `dist/` hochzuladen.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/game/` | Spiel: Simulation ohne Grafik (`sim.ts`, `runner.ts`, `track.ts`, `quiz.ts`) und Darstellung mit Three.js (`engine.ts`, `view/`) |
| `src/vocab/` | Vokabellisten, Speicher, Ablenker, Eingabe-Parser, Wiederholung, Sprachen |
| `src/ocr/` | Texterkennung: `handschrift/` (übernommen), `scan.ts` (Ablauf), `vocab-extract.ts` (Zeilen → Vokabelpaare) |
| `src/ui/` | Oberfläche (Preact) |
| `scripts/` | `prepare-ocr-assets.mjs`: Erkennungsmodelle bereitstellen |
| `tests/` | `unit/` (Vitest), `e2e/` (Playwright), `fixtures/` (echte Ausgaben der Texterkennung) |

## Lizenzen

- three.js: MIT
- Preact: MIT
- ONNX Runtime Web: MIT
- PP-OCRv6 (PaddleOCR): Apache-2.0
- tesseract.js und Tesseract: Apache-2.0
- Schrift Inter: SIL OFL 1.1

Details stehen in der App unter **Einstellungen → Lizenzen** und nach dem Build in `ocr/LIZENZEN.txt`.
