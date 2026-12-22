# QA-Checkliste: Vocab Runner

**Stand:** 22.12.2026, Version 2.0.1

**Prüfumgebung:** Linux-Container mit Chromium (Playwright 1.63). WebGL läuft dort als Software-Grafik
(SwiftShader). Echte Geräte standen nicht zur Verfügung.

**Zeichen:**

- [x] geprüft und bestanden
- [ ] offen: nur auf echten Geräten prüfbar

## Automatische Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| Typprüfung (`tsc`, strict) | bestanden |
| Unit-Tests (`npm test`, 9 Dateien) | 118 von 118 bestanden |
| Build (`npm run build`) | bestanden: JS 887 kB (253 kB gzip), CSS 46 kB (11 kB gzip) |
| Browser-Test (`npm run test:e2e`) | 38 von 38 bestanden, gut zwei Minuten (sechs Teile, bis zu drei gleichzeitig) |

## Einfarbiges Bild beim Verlassen des Tunnels

**Ursache:** Vor jeder Tunnelöffnung hing eine beige Fläche, die das Tageslicht andeuten sollte. Sie war
undurchsichtig, und die Kamera lief mitten hindurch. Einige Bilder lang bestand das ganze Bild nur aus dieser
Fläche. Dazu kam ein Rechenfehler: Fehlte gerade eine Ein- oder Ausfahrt in der gebauten Strecke, wurde die
Helligkeit im Tunnel zu „keine Zahl“ (`NaN`).

**Behebung:** Die Fläche ist weg. Durch die Öffnung sieht man jetzt die echte Welt dahinter, und die Helligkeit
folgt der Entfernung zur Öffnung.

- [x] Nachgestellt in der veröffentlichten Fassung 1: 54 von 2.395 Bildern an den Ausfahrten waren vollständig beige.
- [x] Version 2: kein einfarbiges Bild in drei Durchläufen mit je drei Ausfahrten (Handy, Bild für Bild ausgelesen).
- [x] Der Browser-Test prüft das dauerhaft: 3 Ausfahrten, 1.327 ausgelesene Bilder, höchster Anteil einer Farbe 28 %.

Bei der Suche fanden sich zwei weitere Wege zu einem leeren Bild. Beide sind behoben:

- [x] **Kamera läuft davon:** Nach einer Blockade kann der Browser ein Bild mit einem älteren Zeitstempel melden. Die
  Kamerabewegung rechnete dann rückwärts und verließ die Welt. Negative Zeitschritte gibt es nicht mehr (Unit-Test
  und e2e).
- [x] **Gerät entzieht die 3D-Grafik** (knapper Speicher, App im Hintergrund): Früher lief das Spiel unsichtbar
  weiter. Jetzt pausiert der Lauf mit einer Meldung, das Bild kommt von selbst zurück. Bleibt es aus, sichert „Runde
  beenden“ Punkte und Münzen, und der Startbildschirm bietet „Neu laden“ an (e2e).

## Spiel

- [x] Die Figur läuft automatisch auf 3 Spuren. Spurwechsel, Springen und Rutschen funktionieren mit den
  Pfeiltasten und mit WASD (e2e).
- [x] Wischen in alle vier Richtungen. Die Aktion löst schon während der Bewegung aus, nicht erst beim
  Loslassen (e2e, bildgenau gemessen).
- [x] Eingaben wirken im selben Bild (e2e).
- [x] Etwa alle 10 Sekunden kommt eine Frage, die erste nach etwa 7 s (e2e). Der Abstand ist von 7 bis 20 s
  einstellbar (Unit-Test). Die Einstellung bleibt nach dem Neuladen erhalten (e2e).
- [x] Die drei Antworten stehen auf Toren in der 3D-Welt. Gewertet wird beim Durchlaufen (e2e mit richtigen und
  falschen Toren).
- [x] Direkt vor und hinter den Toren stehen keine Hindernisse. Der erzeugte Weg ist ohne Sturz schaffbar
  (Unit-Tests).
- [x] Trefferboxen: Über Schranken kann man springen, unter Balken rutschen (Unit-Test).
- [x] Eine Kollision kostet ein Leben. Nach dem letzten Leben endet die Runde (e2e und Unit-Test).
- [x] Pause, Auswertung mit Antwortliste und neuer Rekord auf der Startseite (e2e).
- [x] Ablenker (Unit-Tests):
  - drei verschiedene Antworten, genau eine richtig
  - nie eine zweite richtige Bedeutung
  - ähnliche Wortarten und frühere Verwechslungen werden bevorzugt
- [x] Lernkartei: Falsch beantwortete Wörter kommen öfter und in derselben Runde noch einmal. Dasselbe Wort
  kommt nie zweimal direkt hintereinander (Unit-Tests).
- [ ] Offen: Ton und Vibration auf echten Geräten.

### Power-ups

- [x] Alle vier Arten lassen sich einsammeln, wirken und erscheinen unten links mit Symbol und Restzeit (e2e).
- [x] Sie laufen nach der angegebenen Zeit ab. Erneutes Einsammeln startet die Zeit neu (Unit-Tests, Ablauf auch e2e).
- [x] Magnet holt Münzen aus allen Spuren, aber nur bis zur festgelegten Entfernung (Unit-Tests).
- [x] Schild fängt genau einen Aufprall ab und verschwindet dann (Unit-Test und e2e).
- [x] Münzen ×2 und Punkte ×2 verdoppeln genau das, was sie sollen (Unit-Test).
- [x] Power-ups liegen regelmäßig auf dem freien Weg, nie hinter einem Hindernis (Unit-Test).

### Combos

- [x] Bonus bei 3, 5 und 10 richtigen Antworten in Folge, danach alle 5 (Unit-Test, erste Stufe auch e2e).
- [x] Eine falsche Antwort setzt die Serie zurück, ein Sturz nicht (Unit-Tests, Rücksetzen auch e2e).

### Figuren und Erfolge

- [x] Freischalten mit Münzen: zu teure Figuren bleiben gesperrt, der Preis wird abgezogen (e2e).
- [x] Die gewählte Figur läuft, springt und rutscht im Spiel und ist nach dem Neuladen noch gewählt (e2e).
- [x] 18 Erfolge: Name, Beschreibung, eigenes Symbol, Bedingung und Belohnung sind vollständig, alle sind erreichbar
  (Unit-Test).
- [x] Erfolge werden schon während der Runde freigeschaltet, genau einmal belohnt und sind nach dem Neuladen noch da
  (Unit-Test und e2e).
- [x] Bestenliste mit den zehn besten Läufen (Unit-Test und e2e).

### Lesbarkeit der Antworttore

Gemessen wird die Höhe der Großbuchstaben auf dem Bildschirm: ab 8 Pixeln lesbar, ab 11 Pixeln groß.

Zeit vor dem Tor, ab der das Wort mit der kleinsten Schrift lesbar bzw. groß ist (Median aus je 14 Toren, beide
Versionen gleich gemessen):

| Handy, Tempo | Version 1 | Version 2 |
| --- | --- | --- |
| 390 × 844, Rundenanfang (16 m/s) | 0,9 s / 0,5 s | **3,6 s / 2,7 s** |
| 390 × 844, schneller (18 m/s) | 0,8 s / 0,4 s | **3,3 s / 2,4 s** |
| 360 × 640, Rundenanfang (16 m/s) | 0,7 s / 0,4 s | **2,9 s / 1,9 s** |
| 360 × 640, schneller (18 m/s) | 0,5 s / 0,3 s | **2,3 s / 1,5 s** |

- [x] Selbst das ungünstigste Tor (langes Wort, kleines Handy, hohes Tempo) ist jetzt 1,4 s vorher lesbar, also früher
  als ein durchschnittliches Tor in Version 1.
- [x] Der Browser-Test verlangt dauerhaft mindestens 3,0 s (Rundenanfang) und 2,6 s (nach zwei Minuten).

- [x] Antworttafeln liegen vor Laternen und Masten (Bildschirmfotos geprüft). Die Fragekarte verdeckt sie weder im
  Hoch- noch im Querformat (e2e: höchstens 10 % einer Tafel erlaubt).
- [x] Die Schrift passt immer auf die Tafel. Lange Wörter werden an sinnvollen Stellen getrennt (Unit-Tests).

### Leistung

Rechenzeit je Bild bei vierfach gedrosseltem Prozessor, 90 Sekunden Lauf, je zwei Durchgänge:

| | Version 1 | Version 2 |
| --- | --- | --- |
| Mittelwert | 2,3–2,5 ms | 1,6–2,1 ms |
| 99 % aller Bilder unter | 9,2–11,6 ms | 7,7–9,2 ms |
| langsamstes Bild | 90–166 ms | 32–46 ms |

- [x] Höchstens 60 Draw Calls und 70.000 Dreiecke je Bild.
- [x] Der Grafikspeicher wächst beim Laufen nicht (e2e). Der Arbeitsspeicher bleibt über 90 Sekunden gleich.
- [x] Kein Zittern und keine fehlenden Teile nach 300 km Strecke (einmalig geprüft).
- [ ] Offen: Läuft das Spiel auf echten Smartphones flüssig mit 60 Bildern pro Sekunde (aktuelles iPhone,
  Android, älteres Gerät)? In der Testumgebung ohne Grafikkarte lässt sich das nicht messen. Bei zu niedriger
  Bildrate senkt das Spiel die Auflösung von selbst.

## Oberfläche

- [x] Start und Figurenauswahl bei 320 × 568, 390 × 844, 768 × 1024, 844 × 390 und 1280 × 720: Die Figur steht ganz im
  freien Teil des Bildes, auch beim Springen. Alle Knöpfe sind erreichbar (e2e).
- [x] Meldungen im Spiel verdecken weder einander noch die Figur, auch wenn alles gleichzeitig erscheint: vier
  Power-ups, Combo, Erfolg und letztes Leben (e2e in fünf Größen, alle Spuren).
- [x] Helle und dunkle Darstellung (e2e).

## Vokabeln

- [x] Eintippen, einzeln und mehrere auf einmal (e2e). Als Trenner gehen `–`, `=`, `:`, Tab und Punktlinie
  (Unit-Tests).
- [x] Bearbeiten, Löschen und Widerrufen (e2e). Seiten tauschen und Erkennen von Duplikaten (Unit-Tests).
- [x] Die Sprachen der Liste sind wählbar. Der Fragetext passt zur Sprache und unterscheidet Wort und Ausdruck
  (Unit-Test).

## Speicherung

- [x] Vokabeln, Einstellungen, Münzen, Figuren, Erfolge und Bestenliste bleiben nach dem Neuladen erhalten (e2e und
  Unit-Tests).
- [x] Spielstände aus Version 1 bleiben vollständig erhalten. Beschädigte Werte führen nie zu einem kaputten Profil
  (Unit-Tests).
- [x] Einmalig mit den veröffentlichten Dateien von Version 1 geprüft: dort gespielt, eine Vokabel angelegt und eine
  Einstellung geändert, dann im selben Browser auf Version 2 gewechselt. Münzen, Rekord, Vokabeln, Lernstand,
  Fehlerliste und Einstellungen waren unverändert, und die nächste Runde zählte darauf weiter.
- [x] Sicherung exportieren und importieren, auch auf einem neuen Gerät (Unit-Test, Import auch e2e).

## Texterkennung

Die Erkennung ist echt. Es gibt keine simulierten Ergebnisse. Der Teil ist seit Version 1 unverändert.

- [x] Foto-Import im Browser-Test: Die App erkennt eine fotografierte, schräge Druckseite. Alle 10 Paare
  stimmen exakt (e2e).
- [x] Zuschneiden: Das Blatt wird automatisch gefunden. Eine Ecke lässt sich mit dem Finger verschieben (e2e, Bild
  `07-foto-zuschneiden`).
- [x] Die erkannten Paare stehen in einer Prüfliste. Unsichere Paare sind markiert und vor dem Speichern
  korrigierbar (e2e, Bild `08-foto-pruefen`).
- [x] Testbilder: am Rechner erzeugte A4-Seiten. Die Foto-Varianten sind perspektivisch gekippt, haben einen
  Schatten und sind als JPEG gespeichert. Für das Heft wurde eine Handschrift-Schriftart verwendet, keine echte
  Handschrift. Ergebnis aus Version 1 (richtige Paare / alle Paare):

  | Testbild | PaddleOCR (Hauptweg) | Tesseract (Ersatzweg) |
  | --- | --- | --- |
  | Lehrbuchseite, Druck mit Lautschrift | 14/14 | 14/14 |
  | Lehrbuchseite als Foto | 14/14 | 14/14 |
  | Vokabeltest-Blatt mit Kopfzeilen (Name, Datum) | 12/12 | 12/12 |
  | Heft, Handschrift-Schriftart | 12/12 | 11/12 |
  | Heft als Foto | 12/12 | 10/12 |
  | Französisch mit Akzenten | 10/10 | 10/10 |
  | Lehrbuchseite als 12-MP-JPEG mit EXIF-Drehung (wie vom Handy) | 14/14 | – |

- [x] Die rohen Ausgaben beider Erkenner zu diesen Bildern liegen als Testdaten vor (`tests/fixtures/ocr/`).
  Die Paarbildung wird daran geprüft, außerdem an Sonderfällen: zwei Spalten, vertauschte Seiten, Umbruch,
  Nummern und Lautschrift (Unit-Tests).
- [ ] Offen: echte Fotos mit der Handykamera (Licht, Verwackeln, echte Handschrift).
- [ ] Offen: erstes Laden der Modelle (etwa 46 MB) über Mobilfunk.

## Plattform und Veröffentlichung

- [x] Die App läuft unter einem Unterpfad (`/pult/vocab-runner/`), alle Pfade sind relativ (e2e).
- [x] Start ohne Netz über den Service Worker (e2e).
- [x] Eine neue Version erscheint beim nächsten Öffnen, und die App tauscht ihre gespeicherten Dateien sofort aus (e2e).
- [x] Über `http://` geöffnet: Beim ersten Besuch wechselt die App auf `https://`, wenn es dort erreichbar ist.
  Vorhandene Spielstände bleiben, wo sie sind (e2e).
- [x] Bleibt es bei `http://`, funktioniert trotzdem alles außer dem Start ohne Netz: Spielen, Speichern, Foto-Import,
  Figuren und Erfolge (einmalig mit zwei Teilen des Browser-Tests über eine unverschlüsselte Adresse geprüft).
- [x] Keine Fehler in der Konsole, keine fehlenden Dateien (e2e).
- [x] Die komplette veröffentlichte Website lokal unter ihrem echten Namen nachgestellt: Pult im Hauptverzeichnis, das
  Spiel unter `/vocab-runner/`. Beide laufen nebeneinander, mit getrennten Daten (einmalig geprüft).
- [ ] Offen: die öffentliche Adresse selbst. Die Testumgebung darf `deinepräsentation.org` nicht aufrufen.
- [ ] Offen: iPhone mit Safari. Wischen, Foto aufnehmen, zum Home-Bildschirm hinzufügen.
- [ ] Offen: Android mit Chrome, dieselben Punkte.

## In Version 2 gefundene und behobene Fehler

**Spiel**

- Einfarbiges Bild an der Tunnelausfahrt und zwei weitere Ursachen für leere Bilder (siehe oben).
- Ruckler: Beschriftete Tafeln wurden mitten im Lauf auf die Grafikkarte geladen. Das passiert jetzt verteilt und
  vor dem ersten Lauf.
- Bei schnellen doppelten Spurwechseln lief die Figur im Hochformat fast aus dem Bild. Die Kamera folgt jetzt schneller.

**Oberfläche**

- Auf kleinen Handys und im Querformat verdeckte das Menü die Figur.
- Im Querformat lag die Fragekarte über den Antworttafeln.
- Lange Antworten liefen aus der Ergebniskarte heraus.
- Sammelte man im allerersten Lauf ein Power-up ein, bevor man etwas gedrückt oder gewischt hatte, lag die
  Steuerungshilfe über den Anzeigen und schob die Erfolgsmeldung vor die Figur. Sie macht jetzt Platz (2.0.1).

**Speicher und Updates**

- Wer die Beispielliste löschte, bevor er gespielt hatte, bekam sie nach dem Neuladen zurück.
- Nach einem Update blieben die Dateien der alten Version aktiv, solange die 3D-Bühne lief: Der Browser sucht nur im
  Leerlauf nach einer neuen Fassung. Die App fragt jetzt beim Start selbst nach.
