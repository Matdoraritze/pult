# Vocab Runner

Vokabeln lernen beim Laufen: ein Endless Runner im Browser. Die Figur läuft durch eine Stadt mit drei Spuren
und sammelt Münzen. Sie weicht Straßenbahnen und Absperrungen aus, springt darüber oder rutscht darunter durch.

**Spielen:** <https://matdoraritze.github.io/pult/vocab-runner/> (leitet auf deinepräsentation.org/vocab-runner/ weiter)

Etwa alle 10 Sekunden erscheint oben eine Frage, zum Beispiel: „Was bedeutet das englische Wort *weather*?“.
Auf der Strecke stehen dann drei Tore, eins pro Spur, mit je einer Antwort. Die Wahl gilt, sobald die Figur
durch ein Tor läuft:

- **Richtig:** grünes Leuchten, Bonuspunkte und eine Münzspur.
- **Falsch:** rotes Signal. Die richtige Übersetzung bleibt kurz stehen.

Die falschen Antworten stammen aus der eigenen Vokabelliste und werden so gewählt, dass sie plausibel sind.

Die App läuft komplett im Browser. Sie braucht kein Konto, keinen Server und keine kostenpflichtigen Dienste.

## Funktionen

### Spiel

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
- **Power-ups** schweben in Blasen über der Strecke und werden beim Durchlaufen eingesammelt. Unten links stehen
  Symbol und Restzeit:

  | Power-up | Wirkung | Dauer |
  | --- | --- | --- |
  | Magnet | holt Münzen aus allen Spuren | 10 s |
  | Schild | fängt einen Aufprall ab, ist dann verbraucht | höchstens 30 s |
  | Münzen ×2 | jede Münze zählt doppelt | 15 s |
  | Turbo | die Figur rennt schneller, und Punkte zählen doppelt | 12 s |

- **Combos:** Bonus nach 3, 5 und 10 richtigen Antworten in Folge, danach nach jeweils 5 weiteren. Eine falsche
  Antwort setzt die Serie zurück.

  | In Folge | Punkte | Münzen |
  | --- | --- | --- |
  | 3 | 300 | 5 |
  | 5 | 600 | 10 |
  | 10 | 1.500 | 25 |
  | 15, 20, 25 … | 1.000 | 15 |

- **Zeitlupe:** Bei 10, 20 und 30 richtigen Antworten in Folge läuft das Spiel einen Moment langsamer: Die Kamera geht
  nah heran, die Zahl erscheint in Gold, und die Figur springt vor Freude. Jede Stufe ist größer als die vorige.
  Steuern lässt sich dabei wie sonst.

### Grafik und Ton

- **Welt:** Innenstadt, Bahnhof, Tunnel, Brücke und Park wechseln sich ab. In jedem Tunnel wechselt draußen das Licht:
  Nachmittag, Abendrot, Blaue Stunde, Morgen. Sonne, Schatten, Spiegelungen und Lampen gehen mit.
- **Figuren:** Lauf, Sprung, Landung, Rutschen und Spurwechsel gehen fließend ineinander über. Haare, Tücher und
  Rucksäcke schwingen nach.
- **Grafikstufen:** Niedrig, Mittel und Hoch. „Auto“ wählt nach dem Gerät und schaltet zurück, wenn es zu langsam wird.
- **Ton:** Klänge für alle Aktionen und Musik, die mit der Serie wächst. Lautstärke, Ton und Musik lassen sich
  einzeln einstellen. Der Browser gibt Ton erst nach der ersten Berührung frei.
- **Eigenbau:** Modelle, Texturen, Figuren, Klänge und Musik sind selbst erzeugt, siehe
  [grafik/README.md](grafik/README.md).

### Fortschritt

- **Figuren:** acht Läuferinnen und Läufer mit eigenem Aussehen. Juna ist von Anfang an dabei, die anderen
  schaltest du mit Münzen frei: Ben (250), Lia (500), Kenji (800), Zoe (1.200), Flinn (2.000), Robo R7 (3.500) und
  Nova (5.000).
- **Erfolge:** 18 Abzeichen in Bronze, Silber und Gold, jeweils mit Münzen als Belohnung. Die Übersicht zeigt
  Bedingung und Fortschritt.
- **Statistik:** Trefferquote, sicher gelernte Wörter, häufige Fehler und die zehn besten Läufe.

### Vokabeln

- Listen anlegen und Sprachen wählen. Vokabeln ansehen, bearbeiten, löschen (mit Widerrufen) und Seiten tauschen.
- Vokabeln eintippen, eine pro Zeile („Apple – Apfel“, „apple = Apfel“, Tab oder Punktlinie als Trenner).
- Foto aufnehmen oder Bilder hochladen.
- **Texterkennung:** übernommen aus dem Handschrift-Repository, siehe `src/ocr/handschrift/HERKUNFT.md`. Sie
  läuft auf dem Gerät, die Bilder verlassen es nicht.
  - Ablauf: Blatt zuschneiden, dann PaddleOCR PP-OCRv6. Tesseract dient als Ersatzweg.
  - Danach steht jedes erkannte Paar in einer Prüfliste. Unsichere Paare sind markiert und lassen sich vor dem
    Speichern korrigieren oder abwählen.

### Daten und Offline

- Alles wird lokal im Browser gespeichert, in IndexedDB oder ersatzweise in localStorage. Spielstände aus Version 1
  und 2 werden übernommen.
- Eine Sicherung lässt sich als Datei exportieren und auf einem anderen Gerät importieren.
- Nach dem ersten Besuch startet die App auch ohne Netz (Service Worker). Sie lässt sich zum Home-Bildschirm
  hinzufügen.
- Eine neue Version erscheint beim nächsten Öffnen von selbst.
- **Browser:** ausgelegt für Safari ab iOS 15.4 und andere Browser ab etwa 2021, mit WebGL 2.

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
npm test                          # Unit-Tests: Spiellogik, Welt, Modelle, Bewegungen, Klänge, Fragen, Speicher, Vokabel-Erkennung
npm run build                     # Typprüfung und Build nach dist/
npx playwright install chromium   # einmalig, falls noch kein Chromium für Playwright installiert ist
npm run test:e2e                  # Browser-Test mit dem gebauten dist/ unter einem Unterpfad
npm run test:e2e -- --teil=welt   # nur ein Teil davon
```

Der Browser-Test spielt die App wirklich durch:

- Steuerung, Fragen und Tore (richtig und falsch), Kollision, Pause und Auswertung
- Power-ups, Schild, Combos, Zeitlupe, Figuren, Erfolge und Bestenliste
- Tunnel hinein und hinaus Bild für Bild, in niedrigster und höchster Grafikstufe
- Lesbarkeit der Tore, Bildschirmgrößen vom kleinen Handy bis zum Computer
- Ton erst nach der ersten Berührung, Klänge aller Aktionen, Lautstärke, Ton und Musik an und aus
- Grafikstufen umschalten, alle acht Figuren, Verlust der 3D-Grafik, ältere Browser
- Vokabeln verwalten und Foto-Import mit echter Texterkennung
- Speicherung, Start ohne Netz, neue Version, Desktop- und Dunkelansicht

Er besteht aus neun unabhängigen Teilen, von denen bis zu drei gleichzeitig laufen (`tests/e2e/run.mjs`).
Bildschirmfotos landen in `test-results/e2e/`. Ergebnisse und offene Punkte stehen in [QA.md](QA.md).

## Veröffentlichung (GitHub Pages)

Der Vocab Runner wird mit dem bestehenden Workflow des Repositorys veröffentlicht
(`.github/workflows/deploy.yml`). Bei jedem Push auf `main` passiert Folgendes:

1. Der Workflow baut Pult wie bisher.
2. Danach baut er den Vocab Runner (`npm ci`, `npm test`, `npm run build`).
3. Er kopiert `dist/` nach `/vocab-runner/` der Seite.
4. Er legt alles auf den Branch `gh-pages`, den GitHub Pages ausliefert.

Einzurichten ist nichts. Der Stand der Veröffentlichung steht unter **Actions**: Erst muss der Lauf „Deploy“ grün
sein, danach „pages build and deployment“.

Die Erkennungsmodelle kommen aus dem Actions-Cache. Scheitert ihr Download einmal, bricht der Build nicht ab. Die
App lädt die Modelle dann zur Laufzeit aus den hinterlegten öffentlichen Quellen (jsDelivr, Hugging Face), mit
denselben Prüfsummen.

**HTTPS:** Offline-Start und Zwischenspeicher der Texterkennung brauchen eine verschlüsselte Adresse. Wer die App zum
ersten Mal über `http://` öffnet, wird deshalb auf `https://` umgeleitet, sofern sie dort erreichbar ist. Bestehende
Spielstände unter `http://` bleiben unberührt. Endgültig regelt das die Einstellung **Settings → Pages → Enforce
HTTPS**.

**Andere Adresse:** Alle Pfade im Build sind relativ (`base: './'`). Deshalb läuft `dist/` unter jeder
(Unter-)Adresse, auch in einem eigenen Repository oder auf einem anderen statischen Hoster. Es reicht, den
Inhalt von `dist/` hochzuladen.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/game/` | Spiel: Simulation ohne Grafik (`sim.ts`, `runner.ts`, `track.ts`, `quiz.ts`), Figuren (`characters.ts`), Werte zum Einstellen (`config.ts`), Darstellung mit Three.js (`engine.ts`, `view/`) und Ton (`audio.ts`, `klang/`) |
| `src/vocab/` | Vokabellisten, Speicher, Erfolge, Ablenker, Eingabe-Parser, Wiederholung, Sprachen |
| `src/ocr/` | Texterkennung: `handschrift/` (übernommen), `scan.ts` (Ablauf), `vocab-extract.ts` (Zeilen → Vokabelpaare) |
| `src/ui/` | Oberfläche (Preact) |
| `scripts/` | `prepare-ocr-assets.mjs`: Erkennungsmodelle bereitstellen |
| `grafik/` | Werkstatt: erzeugt Texturen, Figuren und Porträts (nur für die Entwicklung) |
| `tests/` | `unit/` (Vitest), `e2e/` (Playwright), `fixtures/` (echte Ausgaben der Texterkennung) |

## Lizenzen

- three.js: MIT
- Preact: MIT
- meshoptimizer: MIT
- ONNX Runtime Web: MIT
- PP-OCRv6 (PaddleOCR): Apache-2.0
- tesseract.js und Tesseract: Apache-2.0
- Schrift Inter: SIL OFL 1.1

Details stehen in der App unter **Einstellungen → Lizenzen** und nach dem Build in `ocr/LIZENZEN.txt`.
