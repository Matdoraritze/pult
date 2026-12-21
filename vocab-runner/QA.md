# QA-Checkliste: Vocab Runner

**Stand:** 21.12.2026, Branch `claude/festive-hopper-hzml4f`

**Prüfumgebung:** Linux-Container mit Chromium (Playwright 1.63). WebGL läuft dort als Software-Grafik
(SwiftShader, etwa 15 Bilder pro Sekunde). Echte Geräte standen nicht zur Verfügung.

**Zeichen:**

- [x] geprüft und bestanden
- [ ] offen: nur auf echten Geräten oder erst nach der Veröffentlichung prüfbar

## Automatische Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| Typprüfung (`tsc`, strict) | bestanden |
| Unit-Tests (`npm test`, 4 Dateien) | 66 von 66 bestanden |
| Build (`npm run build`) | bestanden: JS 777 kB (217 kB gzip), CSS 29 kB (7 kB gzip) |
| Browser-Test (`npm run test:e2e`) | 19 von 19 bestanden, in den letzten 4 Läufen nacheinander |

## Spiel

- [x] Die Figur läuft automatisch auf 3 Spuren. Spurwechsel, Springen und Rutschen funktionieren mit den
  Pfeiltasten und mit WASD (e2e).
- [x] Wischen in alle vier Richtungen. Die Aktion löst schon während der Bewegung aus, nicht erst beim
  Loslassen (e2e, bildgenau gemessen).
- [x] Ein Tastendruck wirkt im selben Bild (e2e).
- [x] Etwa alle 10 Sekunden kommt eine Frage. Gemessen wurden im Median 9,8 bis 10,0 s, die erste Frage kommt
  nach etwa 7 s (e2e).
- [x] Der Abstand ist von 7 bis 20 s einstellbar. Mit 8, 10 und 15 s stimmen die Abstände (Unit-Test). Die
  Einstellung bleibt nach dem Neuladen erhalten (e2e).
- [x] Die drei Antworten stehen auf Toren in der 3D-Welt. Gewertet wird beim Durchlaufen (e2e mit je zwei
  richtigen und zwei falschen Toren).
- [x] Bei richtiger Antwort: grünes Signal, +150 Punkte mal Multiplikator und eine Bonus-Münzspur (Unit-Test und
  e2e).
- [x] Bei falscher Antwort: rotes Signal, kurze Zeitlupe, die richtige Übersetzung wird gezeigt. Das Spiel
  läuft weiter (Unit-Test und e2e, Bild `04-falsch-lernmoment`).
- [x] Direkt vor und hinter den Toren stehen keine Hindernisse. Der erzeugte Weg ist ohne Sturz schaffbar
  (Unit-Tests).
- [x] Trefferboxen: Über Schranken kann man springen, unter Balken rutschen (Unit-Test).
- [x] Eine Kollision kostet ein Leben. Nach dem letzten Leben endet die Runde (e2e und Unit-Test).
- [x] Pause mit <kbd>Esc</kbd>, danach Weiter oder Runde beenden. In der Pause steht das Spiel still (e2e).
- [x] Die Auswertung zeigt die Antwortliste. Ein neuer Rekord erscheint auf der Startseite (e2e).
- [x] Münzen, Rekord und Rundenzahl werden gespeichert. Die Münzen dienen als Geldbeutel für einen späteren
  Shop (Unit-Test).
- [x] Ablenker (Unit-Tests):
  - drei verschiedene Antworten, genau eine richtig
  - nie eine zweite richtige Bedeutung
  - ähnliche Wortarten und frühere Verwechslungen werden bevorzugt
- [x] Lernkartei: Falsch beantwortete Wörter kommen öfter und in derselben Runde noch einmal. Dasselbe Wort
  kommt nie zweimal direkt hintereinander (Unit-Tests).
- [x] Auf dem Desktop braucht ein Bild 47–49 Draw Calls und 27 000–34 000 Dreiecke (e2e). Die Auflösung passt sich
  der Bildrate an. Shader werden vor dem Start vorübersetzt.
- [ ] Offen: Läuft das Spiel auf echten Smartphones flüssig mit 60 Bildern pro Sekunde (aktuelles iPhone,
  Android, älteres Gerät)? In der Testumgebung ohne Grafikkarte lässt sich das nicht messen.
- [ ] Offen: Ton und Vibration auf echten Geräten.

## Vokabeln

- [x] Eintippen, einzeln und mehrere auf einmal (e2e). Als Trenner gehen `–`, `=`, `:`, Tab und Punktlinie
  (Unit-Tests).
- [x] Bearbeiten, Löschen und Widerrufen (e2e). Seiten tauschen und Erkennen von Duplikaten (Unit-Tests).
- [x] Die Sprachen der Liste sind wählbar (Bildschirmfoto der Listeneinstellungen geprüft). Der Fragetext
  passt zur Sprache und unterscheidet Wort und Ausdruck (Unit-Test).
- [x] Die Vokabeln bleiben nach dem Neuladen erhalten (e2e).
- [x] Sicherung exportieren und importieren, auch auf einem neuen Gerät mit frischer Beispielliste (Unit-Test).

## Texterkennung

Die Erkennung ist echt. Es gibt keine simulierten Ergebnisse.

- [x] Foto-Import im Browser-Test: Die App erkennt eine fotografierte, schräge Druckseite. Alle 10 Paare
  stimmen exakt (e2e).
- [x] Zuschneiden: Das Blatt wird automatisch gefunden. Eine Ecke lässt sich mit dem Finger verschieben (e2e, Bild
  `07-foto-zuschneiden`).
- [x] Die erkannten Paare stehen in einer Prüfliste. Unsichere Paare sind markiert und vor dem Speichern
  korrigierbar (e2e, Bild `08-foto-pruefen`).
- [x] Testbilder: am Rechner erzeugte A4-Seiten. Die Foto-Varianten sind perspektivisch gekippt, haben einen
  Schatten und sind als JPEG gespeichert. Für das Heft wurde eine Handschrift-Schriftart verwendet, keine echte
  Handschrift. Ergebnis (richtige Paare / alle Paare):

  | Testbild | PaddleOCR (Hauptweg) | Tesseract (Ersatzweg) |
  | --- | --- | --- |
  | Lehrbuchseite, Druck mit Lautschrift | 14/14 | 14/14 |
  | Lehrbuchseite als Foto | 14/14 | 14/14 |
  | Vokabeltest-Blatt mit Kopfzeilen (Name, Datum) | 12/12 | 12/12 |
  | Heft, Handschrift-Schriftart | 12/12 | 11/12 |
  | Heft als Foto | 12/12 | 10/12 |
  | Französisch mit Akzenten | 10/10 | 10/10 |
  | Lehrbuchseite als 12-MP-JPEG mit EXIF-Drehung (wie vom Handy) | 14/14 | – |

  Mit PaddleOCR dauert ein Bild jeweils 4–8 s. Bei Tesseract waren einzelne Wörter verlesen (zum Beispiel
  „Briicke“). Diese lassen sich in der Prüfliste korrigieren.
- [x] Die rohen Ausgaben beider Erkenner zu diesen Bildern liegen als Testdaten vor (`tests/fixtures/ocr/`).
  Die Paarbildung wird daran geprüft, außerdem an Sonderfällen: zwei Spalten, vertauschte Seiten, Umbruch,
  Nummern und Lautschrift (Unit-Tests).
- [ ] Offen: echte Fotos mit der Handykamera (Licht, Verwackeln, echte Handschrift).
- [ ] Offen: erstes Laden der Modelle (etwa 46 MB) über Mobilfunk.

## Plattform und Veröffentlichung

- [x] Die App läuft unter einem Unterpfad (`/pult/vocab-runner/`), alle Pfade sind relativ (e2e).
- [x] Start ohne Netz über den Service Worker (e2e).
- [x] Keine Fehler in der Konsole, keine fehlenden Dateien (e2e).
- [x] Getestete Ansichten (e2e): Handy hochkant (390 × 844, Touch), Desktop (1280 × 800) und dunkle
  Darstellung.
- [x] Die Workflow-Datei ist gültiges YAML. Ihre Schritte für den Vocab Runner (`npm ci`, `npm test`,
  `npm run build`) liefen lokal durch.
- [ ] Offen bis nach dem Merge: Lauf des Workflows auf GitHub und Aufruf von
  `https://deinepräsentation.org/vocab-runner/`.
- [ ] Offen: iPhone mit Safari. Wischen, Foto aufnehmen, zum Home-Bildschirm hinzufügen.
- [ ] Offen: Android mit Chrome, dieselben Punkte.

## Bei der Prüfung gefundene und behobene Fehler

**Texterkennung und Vokabeln**

- Kopfzeilen von Formularen wurden als Vokabelpaare übernommen (zum Beispiel „Name – Datum“ oder
  „Vokabeltest Lektion 5 – Weather“). Solche Zeilen werden jetzt aussortiert.
- Ein richtig erkanntes Paar wurde als „unsicher“ markiert, wenn nur der Gedankenstrich schwach erkannt war.
- „word – Wort“ wurde fälschlich als Kopfzeile verworfen.
- Am Rand eines Worts blieben Anführungszeichen stehen.
- Beim Import einer Sicherung auf einem neuen Gerät verdrängte die frische Beispielliste die gesicherte Liste.

**Oberfläche**

- Beim Zuschneiden wurden Eckgriffe abgeschnitten, und der Knopf „Text erkennen“ brach um.
- In der Prüfliste wurden Übersetzungen auf schmalen Bildschirmen abgeschnitten. Dort stehen sie jetzt
  untereinander.
- Der Hinweis „Texterkennung wird geladen (100 %)“ blieb stehen, während die Modelle eingerichtet wurden. Jetzt
  steht dort „wird eingerichtet …“.

**Spielgrafik**

- Bei einem Wechsel der Auflösung blitzte kurz ein leeres 3D-Bild auf.
- Die Schilder der Tore blieben in der Zeitlupe groß im Bild. Jetzt blenden sie nach dem Durchlaufen aus.

**Browser-Test**

- Der Test für das Wischen hat in der langsamen Testumgebung zu spät gemessen. Er misst jetzt in jedem Bild.
- Die Handy-Seite rechnete während des Desktop-Tests im Hintergrund weiter. Sie wird jetzt vorher geschlossen.
