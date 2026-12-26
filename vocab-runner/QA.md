# QA-Checkliste: Vocab Runner

**Stand:** 26.12.2026, Version 7.2.0

**Prüfumgebung:** Linux-Container mit Chromium (Playwright 1.63). WebGL läuft dort als Software-Grafik
(SwiftShader). Echte Geräte standen nicht zur Verfügung.

**Zeichen:**

- [x] geprüft und bestanden
- [ ] offen: nur auf echten Geräten prüfbar

## Automatische Prüfungen

| Prüfung | Ergebnis |
| --- | --- |
| Typprüfung (`tsc`, strict) | bestanden |
| Unit-Tests (`npm test`, 59 Dateien) | 979 von 979 bestanden |
| Build (`npm run build`) | bestanden: JS beim Start 2,0 MB (677 kB gzip, 22 kB mehr als 7.1.0), CSS 187 kB (41 kB gzip); Lernkarten und Mindmaps sind darin enthalten; Prüfungen, Quiz, Fehlerliste, die Lernreise (162 kB, 84 kB gzip), PDF.js und die Aufgaben der Fächer laden erst bei Bedarf |
| Browser-Test (`npm run test:e2e`) | 220 Prüfungen in 29 Teilen auf zufälligen Strecken: 218 im Gesamtlauf bestanden. Die beiden anderen lagen am Test: Er zählte dieselben zwei Bilder der Startwelt doppelt und gab einem Tab nur 20 s, während der zweite seine 3D-Welt ohne Grafikkarte aufbaute (7.1.0 braucht dort genauso lange). Nach der Anpassung bestanden beide Teile zweimal hintereinander, der App-Code blieb seit dem Gesamtlauf unverändert |

## Grafik

- [x] Alle Bilder, Modelle und Klänge laden: keine fehlenden Dateien, keine Fehler in der Konsole (e2e, in jedem
  Teil geprüft).
- [x] Alle 58 Weltabschnitte, Hindernisse, Tore, Münzen und Power-ups haben gültige Netze. Flächen zeigen nach außen, und
  jedes Modell bleibt unter seiner Obergrenze an Dreiecken (Unit-Tests).
- [x] Kein Bauteil steht offen: Auf einer Strecke durch alle Orte wird aus den Augen des Läufers jeder Bildpunkt geprüft.
  Überall ist die Vorderseite einer Fläche zu sehen (Unit-Test, höchstens 12 von 82 290 Bildpunkten weichen an Umrissen ab).
- [x] Einfache Fassung (aus der Ferne) und genaue Fassung (aus der Nähe) zeigen dasselbe in denselben Farben. Der Wechsel
  fällt beim Laufen nicht auf (Unit-Tests für alle Abschnitte, Hindernisse und Bahnen).
- [x] Hindernisse sehen so aus, wie sie sich verhalten: Breite, Höhe und Durchgang entsprechen der Trefferbox
  (Unit-Tests).
- [x] Acht Figuren erscheinen in der Auswahl und bewegen sich (e2e).
- [x] Grafikstufen: Umschalten wirkt sofort, das Bild bleibt vollständig, die Wahl bleibt gespeichert. Auch schnelles Hin
  und Her, Umschalten während des Ladens und nicht erreichbare Bilder enden in einem richtigen Bild (e2e).
- [x] „Auto“ erkennt gängige Grafikkarten von Handys und Computern und schaltet nur schrittweise zurück (Unit-Tests).
- [x] Die Tempelstadt durchläuft dieselben Tests wie das Bahnhofsviertel: Netze, offene Stellen, Trefferboxen, schaffbarer
  Weg, einfache und genaue Fassung (Unit-Tests). Der Wechsel zwischen den Welten gelingt im laufenden Spiel (e2e).
- [x] Alle Orte in allen vier Lichtstimmungen auf Bildschirmfotos angesehen (Handy hoch und quer, Computer).
- [ ] Offen: Farben und Helligkeit auf echten Displays, besonders draußen in der Sonne.

### Tunnel

In Version 1 bestand das Bild an der Tunnelausfahrt für einige Bilder nur aus einer beigen Fläche. Die Ursache ist seit
Version 2 behoben: Durch die Öffnung sieht man die echte Welt dahinter. In Version 3 wechselt im Berg zusätzlich die
Tageszeit.

- [x] Jedes Bild wird ausgelesen: kein einfarbiges Bild, kein Helligkeitssprung, hinein wie hinaus (e2e, schlechtester
  Wert aus mehreren Durchgängen auf verschiedenen Strecken).

  | Grafikstufe | Ausfahrten je Durchgang | Bilder je Durchgang | höchster Anteil einer Farbe | größter Helligkeitsschritt |
  | --- | --- | --- | --- | --- |
  | Niedrig | 3 | rund 1 400 | 24 % | 1,5 % |
  | Hoch | 3 | rund 1 450 | 23 % | 2,1 % |

- [x] Auch der Wechsel zwischen den Welten zeigt nie eine leere Fläche: Die alte Welt läuft weiter, bis die Bilder der neuen
  da sind. Beim Umbau bleibt ihr letztes Bild stehen und blendet direkt in die neue über (e2e, jedes Bild geprüft, auch
  mit langsamem Netz und ohne Netz).
- [x] Entzieht das Gerät die 3D-Grafik (knapper Speicher, App im Hintergrund), pausiert der Lauf mit einer Meldung. Das
  Bild kommt von selbst zurück, Punkte und Münzen bleiben (e2e).
- [x] Auch die Lichtwelle einer großen Combo blitzt im dunklen Tunnel nicht auf: Der Browser-Test löst sie kurz vor jeder
  Ausfahrt absichtlich aus, die Helligkeit ändert sich von Bild zu Bild um höchstens 3 %.
- [x] Endet eine Runde im Tunnel, steht die Figur auf dem Startbildschirm wieder im Freien (e2e).

### Bewegungen

Geprüft an allen acht Figuren bei 30, 60 und 120 Bildern pro Sekunde, Bild für Bild (Unit-Tests):

- [x] Kein Gelenk springt: Lauf, Sprung, Landung, Rutschen, Spurwechsel, Sturz und Gesten gehen fließend ineinander über.
- [x] Rutschen direkt nach der Landung und Springen aus dem Rutschen sind ebenso weich.
- [x] Die Füße versinken nicht im Boden.
- [x] Die Figur bleibt auch bei schnellen doppelten Spurwechseln im Bild (e2e).

### Leistung

Gemessen mit dem fertigen Build in Handygröße 390 × 844. Der Prozessor ist auf ein Viertel gedrosselt (etwa ein
schwächeres Handy), das Netz auf 10 Mbit/s. Für 60 Bilder pro Sekunde darf ein Bild 16,7 ms dauern.

| Welt, Grafikstufe | Rechenzeit je Bild (Mittel) | 99 % der Bilder unter | Zeichenaufrufe (Mittel) | Dreiecke (Mittel) |
| --- | --- | --- | --- | --- |
| Bahnhofsviertel, Niedrig | 4,2 ms | 12 ms | 80 | 173 000 |
| Bahnhofsviertel, Mittel | 6,1 ms | 19 ms | 97 | 205 000 |
| Bahnhofsviertel, Hoch | 5,2 ms | 16 ms | 97 | 225 000 |
| Tempelstadt, Niedrig | 4,2 ms | 13 ms | 77 | 116 000 |
| Tempelstadt, Mittel | 5,6 ms | 16 ms | 96 | 141 000 |
| Tempelstadt, Hoch | 4,8 ms | 14 ms | 95 | 146 000 |

Das erste Bild steht nach 4,2 bis 4,6 s (Niedrig) und 5,7 s (Hoch). Version 3 brauchte unter denselben Bedingungen 3,7 bis
4,1 s und 5,0 s: Fächer und Spielmodi bringen rund 100 kB mehr mit.

Die Arbeit der Grafikkarte kommt dazu und ist hier nicht messbar (siehe unten).

Version 5 im direkten Vergleich mit 4.2 (dieselbe Strecke, gleichzeitig gemessen, Stufe Hoch): 3,53 statt 3,54 ms je Bild,
91 statt 89 Zeichenaufrufe. Lichtwellen, Ballons, Laternen und Laufspuren kosten also praktisch nichts.

Version 5.1 gegen 5.0 (kleine Bildfläche, dieselbe Umgebung, abwechselnd gemessen, 5.1 mit Ghost, 5.0 ohne): 1,02 statt
0,88 ms je Bild. Der Ghost selbst kostet zwei Zeichenaufrufe und 27 000 Dreiecke, so viel wie eine Figur.

Version 5.2 gegen 5.1 bei klarem Wetter (gleicher Lauf, gleiche Stelle, abwechselnd gemessen): Faktor 0,99 bis 1,00 in der
niedrigen und hohen Stufe, 5.1 gegen sich selbst 0,99. Was der Regen kostet, steht unter „Tageszeit und Wetter“.

Version 7 gegen 6.0.0 (kleine Bildfläche, gleiche Strecke, abwechselnd gemessen): 0,84 zu 0,84 ms je Bild in der niedrigen und 0,99 zu
1,10 ms in der hohen Stufe, ein Zeichenaufruf mehr. Die lebendige Welt kostet also praktisch nichts. Beim ersten Besuch (Prozessor auf
ein Viertel gedrosselt, 10 Mbit/s, Dateien ungepackt) steht die Startwelt nach 1,4 s. Spielbereit ist 7.0.0 nach 10,0 bis 10,2 s,
6.0.0 nach 9,8 s. Die Bilder der Startwelt sind rund 400 kB groß und kommen nur beim ersten Mal aus dem Netz.

Version 7.2 gegen 7.1.0 (kleine Bildfläche, abwechselnd gemessen, 7.2 mit Häusern an der Strecke): 0,94 zu 0,97 ms je Bild in der hohen und
0,80 zu 0,73 ms in der niedrigen Stufe, 74 zu 82 und 66 zu 64 Zeichenaufrufe. Das liegt im Rahmen der Messschwankung.
Spielbereit ist 7.2 in Software-Grafik nach 5,3 statt 5,2 s (Niedrig) und 8,4 statt 8,0 s (Hoch): Zwei neue Zeichenprogramme kommen dazu.

- [x] Der Grafikspeicher wächst beim Laufen nicht (e2e, zusätzlich über 2,5 km gemessen).
- [x] Reicht die Leistung nicht, sinkt zuerst die Auflösung, dann entfallen Lichtschein und Lichtstrahlen, zuletzt gilt die
  nächstkleinere Stufe. Beim Start wird die Auflösung nach einer kurzen Messung gewählt (Unit-Tests).
- [x] Im Stromsparmodus lassen iPhones und manche Browser nur 30 Bilder pro Sekunde zu. Das Spiel erkennt das und behält
  seine Grafik (Unit-Tests mit nachgestellten Geräten, zusätzlich im laufenden Spiel mit gedrosselter Bildrate geprüft).
- [ ] Offen: Läuft das Spiel auf echten Smartphones flüssig mit 60 Bildern pro Sekunde (aktuelles iPhone, Android,
  älteres Gerät)? Ohne Grafikkarte lässt sich das hier nicht messen.

## Ton

- [x] Vor der ersten Berührung bleibt alles still, danach setzt die Musik ein (e2e).
- [x] Jede Aktion klingt: Münze, Sprung, Landung, Rutschen, Spurwechsel, Power-ups, Schild, Sturz, richtige und falsche
  Antwort, Combo, große Serie, Erfolg, Start und Ende (e2e und Unit-Tests).
- [x] Lautstärke, Ton und Musik lassen sich einstellen und bleiben gespeichert. Pause ist still (e2e).
- [x] Jeder Klang ist sauber: nicht übersteuert, kein Knacken, nahtlose Schleifen. Häufige Klänge sind leiser als besondere
  (Unit-Tests).
- [x] Ganze Läufe als Aufnahme gemessen: −24 bis −20 LUFS, Spitzen höchstens 0,82 von 1.
- [x] Auf iPhone und iPad erklären die Einstellungen, dass ein stummgeschaltetes Gerät auch das Spiel stumm schaltet (außer
  im Hörmodus, siehe unten).
- [ ] Offen: Klang über echte Handy-Lautsprecher, Stummschalter am iPhone, Vibration.

## Lernkarten

- [x] Antippen dreht die Karte im Raum, die Rückseite steht richtig herum. Eine Einschätzung bringt die nächste Karte (e2e).
- [x] Schnelles Tippen, Tasten und Doppeltippen: Jede Karte zählt genau einmal, es bleibt keine halb gedreht liegen (e2e).
- [x] Eigener Stapel: anlegen, Karten schreiben, ändern, löschen, nach dem Neuladen da (e2e). Bilder werden verkleinert abgelegt und
  nach dem Löschen aufgeräumt, aber erst beim nächsten Öffnen, damit sich das Löschen widerrufen lässt (Unit-Tests).
- [x] Karten und Runner teilen sich den Lernstand jeder Aufgabe (Unit-Tests).
- [x] Ein angefangener Durchgang geht nach dem Schließen weiter, auch wenn sich der Stapel inzwischen geändert hat (Unit-Tests).
- [ ] Offen: Wie sich das Umdrehen und Wischen auf einem echten Handy anfühlt.

## Mindmaps

- [x] Text, PDF, Foto mit echter Texterkennung und eine abgelegte Datei werden zu einer Mindmap. Unlesbare Dateien werden beim Namen
  genannt (e2e).
- [x] Jeder Knoten steht so im Material. Hauptthema, Äste, Definitionen, Tabellen und Aufzählungen werden erkannt, Unsicheres ist
  markiert (Unit-Tests an den Beispieltexten).
- [x] Bearbeiten: Verschieben der Fläche und Aufziehen mit zwei Fingern (e2e). Umhängen nur dorthin, wo kein Kreis entsteht,
  Rückgängig und Wiederholen, Einklappen (Unit-Tests).
- [x] Als Bild und PDF sichern, Druckansicht auf genau einem Blatt (e2e, Dateien geöffnet und geprüft).
- [x] Aus der Mindmap werden Fragen für den Runner und Lernkarten. Beim zweiten Mal werden sie aktualisiert, nicht verdoppelt (e2e).
- [x] Eine Sicherung bringt Lernkarten und Mindmaps auf ein leeres Gerät (e2e).
- [x] Nichts verlässt das Gerät (e2e, jede Anfrage geprüft).
- Grenze: Die Mindmap entsteht nach festen Regeln, nicht durch KI. Aus Fließtext ohne Überschriften wird eine flachere Karte.

## Fächer und Aufgaben

- [x] Mathematik: Jede erzeugte Aufgabe wird im Test unabhängig nachgerechnet. Falsche Antworten sind nie gleich groß wie
  die richtige, auch nicht als anderer Bruch (Unit-Tests).
- [x] Chemie, Biologie und Geografie: 901 feste Aufgaben in 17 Themen, jedes Thema in allen drei Stufen. Keine doppelten
  Antworten, keine zu langen Texte, und keine Frage verrät ihre Antwort (Unit-Tests über alle Aufgaben).
- [x] Jedes Fach im Browser gespielt: Thema wählen, Lauf starten, die Fragen gehören zum gewählten Thema (e2e).
- [x] Falsch Beantwortetes kommt in derselben Runde wieder, dieselbe Frage nie zweimal direkt hintereinander, solange es
  andere gibt. Die automatische Stufe folgt dem Können (Unit-Tests).
- [ ] Offen: fachliche Durchsicht durch eine Lehrkraft. Die Aufgaben sind sorgfältig geprüft, aber nicht amtlich.

## Eigenes Lernmaterial

- [x] Drei Seiten auf einmal hochladen, ein Foto und eine PDF: Die App liest beides wirklich, ohne nachgestellte
  Ergebnisse (e2e).
- [x] Jede Frage lässt sich auf eine Stelle des hochgeladenen Textes zurückführen. Sie steht beim Bearbeiten dabei
  (Unit-Tests und e2e).
- [x] Gliederung, Definitionen, Daten, Ursachen, Abläufe, Vergleiche, Aufzählungen, Merkpaare und Tabellen werden erkannt
  (Unit-Tests mit acht Texten aus Geschichte, Biologie, Chemie und Geografie).
- [x] Jede Frage hat drei verschiedene Antworten, genau eine richtige und zwei plausible aus demselben Stoff. Fragen, die ihre
  Lösung verraten oder doppelt sind, fallen weg (Unit-Tests über alle erzeugten Fragen).
- [x] Falsche Antworten kommen zuerst aus dem Material. Reicht es nicht, ergänzt die App Begriffe aus dem Fach, zu dem der
  Text gehört, auch wenn ein anderes gewählt ist (Unit-Tests).
- [x] Die richtige Antwort liegt zufällig und gleich oft links, in der Mitte und rechts, nie nach festem Muster (Unit-Test).
- [x] Abdeckung: Jedes Thema zeigt gefundene und abgefragte Inhalte und nennt die fehlenden. Schlecht lesbare Stellen stehen
  dabei (Unit-Tests und e2e).
- [x] Test zusammenstellen: vier Längen, vier Schwierigkeiten, Themen, Vorschau und Änderungen vor dem Start (Unit-Tests und
  e2e).
- [x] Auswertung nach dem Test: Stärken, Lücken, Übungsvorschläge und je Thema das Ergebnis (e2e).
- [x] Fragen ändern, abwählen und eigene ergänzen. Alles bleibt nach dem Neuladen (e2e).
- [x] Lauf, Prüfung und alle anderen Modi mit eigenem Material (Unit-Tests, Lauf auch e2e).
- [x] Nichts wird übertragen: Der Test zeichnet jede Netzanfrage auf, während Seiten gelesen werden. Es gibt keine, die
  Inhalte verschickt (e2e).
- [x] Ohne Netz: Seite neu laden, Foto und PDF lesen (e2e, nachdem die Modelle einmal geladen waren).
- [x] Zeittafeln, Glossare, Lebensdaten, Abkürzungen und Silbentrennung am Zeilenende werden verstanden. Arbeitsaufträge
  und Bruchstücke ergeben keine Fragen (Unit-Tests).
- [x] Textdateien in UTF-8, UTF-16, Windows-, Mac- und DOS-Zeichensatz sowie doppelt umgewandelte Umlaute kommen richtig an, vom ersten
  bis zum letzten Satz (Unit-Tests, die ersten drei auch e2e).
- [x] Erzeugte Seitenfotos, quer nach beiden Seiten, kopfüber, schief mit Schatten, unscharf und dunkel, zwei Spalten, eine Tabelle:
  98 bis 100 % der Wörter der Vorlage gelesen (e2e, jeweils ein Blatt).
- [x] Stärker verwackelte Fotos tragen den Hinweis „Teilweise schwer lesbar“ oder „Nur wenig Text erkannt“, ganz unlesbare werden als
  fehlend genannt (e2e). Ein einzelnes schlecht gelesenes Wort reicht, damit die Zeile zum Nachsehen vorgelegt wird (Unit-Test).
- [x] Gemischte PDF mit Text, Scan, quer eingelegter und leerer Seite: alles gelesen, die leere Seite wird genannt (e2e).
- [x] Leere, beschädigte, mit Passwort geschützte und unpassende Dateien werden einzeln genannt, mit einem Weg, der klappt. Die guten
  Dateien aus derselben Auswahl bleiben (e2e), zu große ebenso (Unit-Test). PDFs mit Kopierschutz lassen sich lesen (e2e).
- [x] Vor dem Bestätigen ist nichts gespeichert, auch nicht nach dem Neuladen. Doppeltippen ergibt genau ein Material. Dieselben
  Seiten noch einmal gibt es nur nach Rückfrage (e2e).
- [x] Text in der Vorschau ändern: neue Fragen, eigene Änderungen an anderen Fragen bleiben (e2e).
- [x] Lange Texte und große PDFs: in Teile gegliedert, Seitenbereich wählbar, aus Anfang, Mitte und Ende entstehen Fragen (e2e).
- [x] Falsche Antworten, die im Text ebenfalls stimmen, Gegenbeispiele aus fremden Fächern und Fragen, die ihre Antwort nennen, fallen
  weg (Unit-Tests an eigens dafür geschriebenen Texten).
- [ ] Grenze: Die Fragen entstehen nach Regeln, nicht durch Verstehen. Verschachtelte Sätze und lose Stichpunkte ergeben
  wenige oder schiefe Fragen, Bilder und Diagramme gar keine. Deshalb steht die Durchsicht vor dem Speichern. Sehr kurze Texte
  geben oft keine zwei guten falschen Antworten her, dann entfällt die Frage. Aus englischen Texten entsteht nichts, das steht dann da.
- [ ] Grenze: Die Abdeckung misst nur, was die App im Text gefunden hat. Überlesene Inhalte kann sie nicht melden.
- [ ] Offen: echte Schulbuchseiten mit der Handykamera. Geprüft wurde mit selbst erzeugten Seiten.

## Spielmodi

- [x] Abenteuer: Etappe schaffen, Sterne, nächste Etappe offen, auch nach dem Neuladen (e2e). Alle 16 Etappen sind in
  ihrer Welt spielbar und haben ihr eigenes Ziel (Unit-Test).
- [x] Boss-Kampf: Der Lebensbalken sinkt, der Wächter wird besiegt, falsche Antworten kosten Herzen bis zur Niederlage (e2e).
- [x] Schatzsuche: Schlüssel, fünf Truhen, der Fund steht in der Sammlung (e2e).
- [x] Zeitrennen: endet nach Ablauf, der Bestwert je Dauer bleibt gespeichert (e2e).
- [x] Prüfung: unterwegs keine Lösung, am Ende Note, Ergebnis je Thema und die Fehler zum Üben (e2e).
- [x] Duell am selben Gerät und über einen Link in einem zweiten Browser: dieselben Fragen in derselben Reihenfolge,
  Vergleich am Ende (e2e). Kaputte oder veränderte Links führen zu einer Meldung, nicht zum Absturz (Unit-Test).
- [ ] Grenze: Im Duell läuft man nacheinander. Gleichzeitig ginge nur mit einem Server.

## Prüfungsmodus

- [x] Einrichten: Stoff, 5 bis 20 Aufgaben, Schwierigkeit, Aufgabenarten, Zeitlimit oder keines, Notenschlüssel (e2e).
- [x] Aufgaben sind eindeutig und vollständig lösbar, jede Aussage und jede falsche Antwort steht schon im Lernstoff. Gibt er nicht
  genug her, wird die Prüfung kürzer (Unit-Tests über alle Fächer, eine Vokabelliste und eigenes Material).
- [x] Vor dem Start ansehen, ändern, tauschen, streichen (e2e und Unit-Tests).
- [x] Vor und zurück, Merker, Übersicht, keine Lösung vor der Abgabe (e2e).
- [x] Neu laden und unterbrechen: Antworten bleiben, die Zeit läuft nur in der offenen Prüfung (e2e).
- [x] Zeit abgelaufen: Die Prüfung gibt von selbst ab, das Geschriebene zählt (e2e). Unbeantwortetes gibt null Punkte, gilt aber nicht
  als Fehler (Unit-Test).
- [x] Punkte, Prozent und Note: im Browser-Test unabhängig nachgerechnet, Notentabelle und Note für jede Punktzahl verglichen
  (Unit-Test).
- [x] Notenschlüssel verschieben; alte Prüfungen behalten ihren Schlüssel, ein neuer Versuch ändert das erste Ergebnis nicht (e2e und
  Unit-Tests).
- [ ] Grenze: Kurzantworten vergleicht die App mit Wortlaut, Schreibweisen und Tippfehlern. Eine richtige, aber ganz anders formulierte
  Antwort erkennt man selbst nachträglich an.

## Mündliche Prüfung

- [x] Offene Fragen, nie Ja oder Nein, immer mit Musterantwort und Schlüsselbegriffen aus dem Material (Unit-Tests und e2e).
- [x] Gefundene und fehlende Begriffe werden angezeigt. Ein Urteil fällt die App nicht, weiter geht es erst nach der eigenen
  Einschätzung (e2e).
- [x] Unterbrechen, neu laden, fortsetzen: Frage und angefangene Antwort sind noch da (e2e).
- [x] Ergebnis mit eigenen Antworten, Einschätzung und Themen zum Nachlernen. Unsichere Fragen kommen in die Fehlerliste (e2e).
- [x] Spracheingabe: startet erst nach Zustimmung, der Text landet im Feld, Fehler werden erklärt, der Text bleibt (e2e mit
  nachgestellter Erkennung). Ohne Erkennung im Browser steht das da, und alles geht schriftlich (e2e).
- [ ] Offen: echte Spracherkennung mit Mikrofon auf iPhone, Android und Computer.

## Quiz, Serie und Fehlerliste

- [x] Serie wächst mit jeder richtigen Antwort, Meilensteine bei 3, 5, 10, 15 und 20, Bonus von 10 bis höchstens 50 % (Unit-Tests,
  erster Meilenstein auch e2e). Grundpunkte und Bonus stehen getrennt da.
- [x] Eine falsche Antwort beendet die Serie. Die beste Serie bleibt nach dem Neuladen (e2e).
- [x] Effekte abschalten: kein Meilenstein mehr, die Punkte bleiben gleich (e2e).
- [x] Erklärung nach Fehlern: Lösung, Begründung, eigene Wahl, Merkhilfe. Fehlt die Begründung im Material, steht das da (Unit-Tests
  und e2e).
- [x] Textstelle zeigen: Nach einem Fehler öffnet sich der Text des Materials, der Satz ist markiert und im Blick (e2e). Trennstriche und
  Zeilenumbrüche stören nicht. Steht der Satz nicht mehr da, sagt die App das und rät nicht (Unit-Tests).
- [x] Fehlerliste: üben, an drei verschiedenen Tagen richtig gilt als gelernt, Pausen kosten nichts, entfernen, rückgängig, leeren (e2e
  mit verschobener Uhr und Unit-Tests).

## Hörmodus

- [x] Die eingebaute englische Stimme ist wirklich zu hören: Am Ausgang des Mischpults gemessen beim Einschalten, bei der
  Frage, beim Wiederholen, langsam, nach der Pause und nach der Antwort (e2e).
- [x] Der Hörmodus meldet dem iPhone die Tonart „playback“, die der Stummschalter nicht verstummen lässt. Ohne Hörmodus
  bleibt es bei „ambient“ (e2e und Unit-Tests mit nachgebauter Schnittstelle).
- [x] In einem Browser ganz ohne Stimmen und ohne Netz wird Englisch trotzdem vorgelesen (e2e im echten Browser).
- [x] Jede der 6958 Aufnahmen hat eine Spracherkennung mindestens einmal richtig verstanden. Die ersten 3600 Wörter
  (Startliste, Schulwortschatz, häufigste Wörter) wurden als fertige MP3-Dateien ein zweites Mal geprüft: 3367 bestanden
  sofort, 199 wurden neu aufgenommen und danach zweimal verstanden, 34 blieben beim zweiten Mal strittig (etwa „bus“,
  „boat“, „egg“). Bei den selteneren Wörtern verstand die Erkennung in einer Stichprobe rund 93 von 100 erneut.
- [ ] Offen: Kein Mensch hat alle Aufnahmen angehört. Klingt ein Wort seltsam, hilft „Wort zeigen“ oder die Gerätestimme.
- [x] Langsam heißt länger, aber nicht tiefer (Unit-Test). Die Startliste ist vollständig aufgenommen (Unit-Test).
- [x] Andere Sprachen und fehlende Wörter spricht das Gerät (e2e mit nachgebauter Sprachausgabe). Meldet es sich nicht, folgt
  ein zweiter Versuch, danach steht das Wort auf der Karte.
- [x] Die Frage wird vorgelesen, das Fremdwort steht nirgends (e2e).
- [x] Wiederholen, langsam, Taste R, „Wort zeigen“; in der Pause still, danach noch einmal (e2e).
- [x] Bleibt alles stumm, steht das Wort auf der Karte (e2e). Ist der Ton aus, führt ein Knopf direkt zur Hörprobe (e2e).
- [x] Ohne ausdrückliche Erlaubnis nur Stimmen auf dem Gerät (Unit-Tests und e2e).
- [x] Karte und Knöpfe auf 320×568, 390×844, 667×375 und 844×390 ganz im Bild; Tafeln und Countdown frei (e2e).
- [x] Umstieg von der veröffentlichten 4.1.0 mit gespeichertem Stand: Fortschritt und Einstellungen bleiben, die
  eingebaute Stimme ist gewählt und am Ausgang zu messen, auch wenn vorher eine stumme Gerätestimme eingestellt war.
- [ ] Offen: Hören auf echten Geräten. Der Weg über Stummschalter und Lautsprecher eines iPhones lässt sich hier nur
  nachbilden, nicht hören.

## Tageszeit und Wetter

- [x] Alle vier Tageszeiten auf Startbild und im Lauf angesehen, mit und ohne Schnee, Antworttafeln auch nachts gut lesbar.
- [x] Schnee von Dezember bis Februar, auf Wunsch immer oder nie, in der Tempelstadt nie (e2e und Unit-Test).
- [x] In Tunneln und unter dem Hallendach liegt kein Schnee, und es fallen dort keine Flocken (e2e und angesehen).
- [x] Dieselben Tunnel- und Lesbarkeitsprüfungen wie im Sommer auch im Schnee bestanden (`--monat=0`).
- [x] Der Schnee kostet in der Software-Grafik 3 bis 4 % mehr Zeichenzeit.
- [x] Regen auf Wunsch sofort und in beiden Welten. Bei „Auto“ regnet es nie am Anfang und nie zweimal hintereinander, und er
  beginnt und endet immer in einem Tunnel (Unit-Tests und e2e).
- [x] In Tunneln, in der Kristallhöhle und unter dem Hallendach bleibt es trocken (angesehen). Bei Schnee regnet es nicht.
- [x] Pfützen nur auf Straße, Platten und Erde, nicht auf Holz und Schotter. Alle zehn Orte beider Welten bei Tag angesehen,
  Straße und Dschungel auch bei Nacht, dazu alle drei Grafikstufen.
- [x] Dieselben Tunnel- und Lesbarkeitsprüfungen wie bei klarem Wetter auch im Regen bestanden (`--wetter=regen`).
- [x] Mit „Bewegung reduzieren“ fällt gut ein Drittel der Tropfen (e2e).
- [x] Regen kostet in der Software-Grafik 14 % mehr Zeichenzeit in der hohen Stufe und 7 % in der niedrigen, dort ohne
  Spiegelungen. Die Rechenzeit steigt von 1,7 auf 1,8 ms je Bild.
- [ ] Offen: Regen auf echten Handys, Bildrate und Klang.

## Spiel

### Überlegungszeit

- [x] Die Figur hält vor den Toren an, der Countdown läuft sieben Sekunden, danach geht es von selbst weiter (e2e, gemessen).
- [x] Tippen, Leertaste und Wischen nach oben beenden die Zeit sofort, Spurwechsel gehen auch im Stand (Unit-Tests und e2e).
- [x] Figur und alle drei Tafeln stehen dabei groß im Bild, und die Fragekarte verdeckt nichts: 320 × 568 bis 1280 × 720,
  auch mit sehr langen Antworten aus eigenem Material (e2e in sechs Größen).
- [x] 7 Sekunden, 12 Sekunden oder aus. Mit „aus“ spielt es sich wie in Version 3 (e2e).

### Grundlagen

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

### Power-ups

- [x] Alle fünf Arten lassen sich einsammeln, wirken und erscheinen unten links mit Symbol und Restzeit (e2e).
- [x] Sie laufen nach der angegebenen Zeit ab. Erneutes Einsammeln startet die Zeit neu (Unit-Tests, Ablauf auch e2e).
- [x] Magnet holt Münzen aus allen Spuren, aber nur bis zur festgelegten Entfernung (Unit-Tests).
- [x] Schild fängt genau einen Aufprall ab und verschwindet dann (Unit-Test und e2e).
- [x] Münzen ×2 verdoppelt genau die Münzen (Unit-Test).
- [x] Turbo macht die Figur wirklich schneller und verdoppelt die Punkte. Der Weg bleibt schaffbar, und vor den Toren ist
  genauso viel Zeit zum Lesen wie sonst (Unit-Tests).
- [x] Power-ups liegen regelmäßig auf dem freien Weg, nie hinter einem Hindernis (Unit-Test).

### Lebendige Welt

- [x] Sprung, Landung, Power-ups, Serien und Schub bewegen Laub, Lichter und Vögel, danach beruhigt sich alles wieder (e2e).
- [x] Der Lauf bleibt derselbe: 40 Sekunden mit und ohne Reaktionen ergeben auf die Tausendstel dieselbe Strecke, dieselben Punkte
  und Münzen (e2e).
- [x] Vögel bleiben neben der Strecke und sind weg, bevor die Figur dort ist (e2e).
- [x] In der Prüfung verrät die Welt nicht, ob eine Antwort stimmt. „Bewegung reduzieren“ schaltet die Reaktionen ab (e2e).
- [x] Im Lauf entstehen keine neuen Objekte und keine neuen Shader, auch nicht in der niedrigsten Grafikstufe (e2e).

### Wort-Tore und Rückspulen

- [x] Richtige Antwort: Die Tafel zerfällt in ihre Buchstaben, sie fliegen als Münzen zur Figur, danach ist alles weggeräumt. Punkte
  und Münzen sind dieselben wie ohne (Unit-Tests und e2e).
- [x] Falsche Antwort: Das Bild läuft zurück, hält vor den Toren an und holt wieder auf. Strecke, Zeit, Punkte und Münzen des Laufs
  bleiben dieselben (Unit-Tests und e2e).
- [x] Auch wenn die Figur dabei schnell die Spur wechselt, bleibt sie ganz im Bild: höchstens auf 90 % des Weges zum Rand (e2e, drei
  Handygrößen).
- [x] Pause mitten im Rückspulen hält auch das Bild an, danach geht es an derselben Stelle weiter (e2e).
- [x] Abgeschaltet, mit „Bewegung reduzieren“ und im Test bleibt beides aus (e2e).
- [x] Auf Bildschirmfotos angesehen: Handy hoch und quer, Computer, niedrige und hohe Grafikstufe.

### Wissensstadt an der Strecke

- [x] Mit und ohne Häuser ist es auf den Meter dieselbe Strecke (e2e).
- [x] Alle Hausformen in beiden Welten haben gültige, geschlossene Netze und bleiben unter der Obergrenze an Dreiecken (Unit-Tests).
- [x] Die Schilder tragen die Namen der Themen, im Test fehlen sie (e2e).
- [x] Der Grafikspeicher wächst in einer langen Runde nicht weiter, höchstens 24 Häuser werden gebaut (e2e und Unit-Tests).

### Hammer und Kisten

- [x] Ohne Hammer kosten Kisten ein Leben wie jedes Hindernis, mit Hammer zerspringen sie und bringen Münzen und Punkte
  (Unit-Tests und e2e).
- [x] Straßenbahnen, Schranken und Balken bleiben auch mit Hammer hart (Unit-Tests und e2e).
- [x] Die Wirkung endet nach der angezeigten Zeit. Hinter einem Hammer stehen mehr Kisten neben dem Weg als sonst, der Weg
  bleibt ohne Hammer schaffbar (Unit-Tests).
- [x] Splitter kommen aus einem festen Vorrat: Auch nach vierzig Kisten am Stück wächst die Szene nicht (e2e).

### Ghost Runner

- [x] Der Ghost läuft auf derselben Strecke zur selben Zeit wie aufgenommen: höchstens 5 cm Abweichung in Laufrichtung (e2e,
  Bild für Bild verglichen). Auf fünfzig weiteren Strecken gilt dasselbe, Spurwechsel aus einer
  Zeitlupe führt er höchstens 0,1 s später aus (Unit-Test).
- [x] Er stößt nirgends an, hält nicht auf und kostet nie ein Leben, auch wenn beide ineinander laufen (e2e, mehrere hundert
  Bilder).
- [x] Die Strecke bleibt dieselbe bei Stürzen, Turbo, anderer Überlegungszeit und anderer Bildrate (Unit-Tests). Fokus-Modus
  und Goldregen räumen nur weg (Unit-Test auf drei Strecken über je sieben Minuten).
- [x] Pausen halten ihn an, eine Zeitlupe bremst ihn ebenso (Unit-Tests).
- [x] Speichern, ersetzen, abwählen, löschen und zurückholen. Nach dem Neuladen ist alles noch da (e2e).
- [x] Unlesbare Aufnahmen werden aussortiert, Aufnahmen von umgebauten Strecken als solche angezeigt (Unit-Tests).

### Kamera und knappes Ausweichen

- [x] Bei Sprung, Rutschen und Spurwechsel bleibt die Figur gut im Bild: höchstens auf halbem Weg zum Rand (e2e).
- [x] Die Kamera ruckt nicht: Die Ferne ändert ihr Tempo im Bild um höchstens 0,5 % der halben Breite je Bild (e2e).
- [x] Die Zeitlupe kommt nur, wenn das Ausweichen knapp war, dauert unter einer Sekunde und endet immer im vollen Tempo. Nie
  gegen die Uhr, in der Prüfung, vor einer Frage oder zweimal kurz nacheinander (Unit-Tests und e2e).
- [x] Beides lässt sich abschalten, ebenso die volle Menge an Splittern und Funken (e2e). „Bewegung reduzieren“ am Gerät gilt
  ohne eigenes Zutun (e2e).

### Fokus-Modus

- [x] Fünf richtige Antworten füllen ihn, eine falsche kostet nur ein Feld, eine genutzte zweite Chance bringt zwei
  (Unit-Tests, Anzeige auch e2e).
- [x] Solange er läuft, liegt kein Hindernis voraus, Punkte zählen doppelt, die Restzeit steht da (Unit-Test und e2e).
- [x] Fragen, Antworten und Zeit zum Lesen bleiben dieselben (Unit-Tests).

### Serien, zweite Chance und Zeitlupe

- [x] Bonus bei 3, 5, 10 und 15 richtigen Antworten in Folge, danach alle 5 (Unit-Test, erste Stufe auch e2e).
- [x] Goldregen bei 15: Münzen auf allen Spuren, kein Hindernis dazwischen, vor dem nächsten Tor zu Ende (Unit-Test).
- [x] Eine falsche Antwort unterbricht die Serie, ein Sturz nicht. Die Frage kommt nach zwei bis drei anderen genau einmal
  wieder, richtig beantwortet bringt sie die Serie zurück (Unit-Tests und e2e).
- [x] Zeitlupe bei 10, 20 und 30 in Folge, danach nur noch alle 50. Jede Stufe ist größer als die vorige (Unit-Tests).
- [x] In der Zeitlupe lässt sich normal steuern: Ein Spurwechsel dauert 0,18 s statt 0,13 s. Danach läuft das Spiel im
  normalen Tempo weiter, und die nächste Frage zählt richtig (e2e und Unit-Tests).

### Figuren und Trophäen

- [x] Freischalten mit Münzen: zu teure Figuren bleiben gesperrt, der Preis wird abgezogen (e2e).
- [x] Die gewählte Figur läuft, springt und rutscht im Spiel und ist nach dem Neuladen noch gewählt (e2e).
- [x] Lernziele: Bedingungen, fehlende Schritte, einmalige Münzen, bleiben erhalten (Unit-Tests).
- [x] Laufspuren: Bedingung und Stand sichtbar, nur verdiente lassen sich wählen, die Wahl bleibt (Unit-Tests und e2e).
- [x] Pausenhinweis erst nach 20 Minuten am Stück (Unit-Test).
- [x] Level, Lerntage, Entwicklung über Tage und Wochen und schwierige Themen stimmen, auch über die Umstellung auf
  Sommerzeit hinweg (Unit-Tests).
- [x] 52 Trophäen: Name, Beschreibung, eigenes Bild, Bedingung und Belohnung sind vollständig, alle sind erreichbar
  (Unit-Test). Die 45 Erfolge aus Version 6 sind dieselben geblieben, sieben sind neu.
- [x] Trophäen werden schon während der Runde freigeschaltet, genau einmal belohnt und sind nach dem Neuladen noch da, auch
  nach einer geschriebenen Prüfung, nach Lernkarten und nach der ersten Mindmap (Unit-Tests und e2e).
- [x] Trophäenraum: Alle Plätze stehen da, Fehlendes als Umriss mit Bedingung und Stand. Bereiche und „Nur freigeschaltete“ wirken,
  jede Trophäe lässt sich öffnen (e2e). Neues wird auf dem Podest enthüllt, höchstens sechs auf einmal (Unit-Test).
- [x] Bestenliste mit den zehn besten Läufen (Unit-Test und e2e).
- [x] Geldbeutel in der Auswertung: Die Zahl zählt nur vorwärts und endet genau beim gespeicherten Stand, auch beim Test. Liegt
  er auf kleinen Bildschirmen unter dem Rand, warten die Münzen, bis man dort ist (Unit-Tests, e2e und angesehen).

### Lesbarkeit der Antworttore

Diese Werte gelten ohne Überlegungszeit. Mit Überlegungszeit steht die Figur vor den Toren, und alles ist groß zu sehen.

Gemessen wird die Höhe der Großbuchstaben auf dem Bildschirm: ab 8 Pixeln lesbar, ab 11 Pixeln groß.

Zeit vor dem Tor, ab der das Wort mit der kleinsten Schrift lesbar bzw. groß ist (Median aus je 31 bis 33 Toren, beide
Versionen gleich gemessen):

| Handy, Tempo | Version 2.0.1 | Version 3 |
| --- | --- | --- |
| 390 × 844, nach zwei Minuten (19 m/s) | 2,9 s / 2,0 s | 3,2 s / 2,2 s |
| 390 × 844, Höchsttempo (21 m/s) | 2,6 s / 1,8 s | 2,6 s / 1,8 s |
| 844 × 390 quer, nach zwei Minuten (19 m/s) | 2,3 s / 1,5 s | 2,2 s / 1,5 s |
| 844 × 390 quer, Höchsttempo (21 m/s) | 2,0 s / 1,3 s | 2,0 s / 1,3 s |

Zum Vergleich: In Version 1 waren die Wörter auf 390 × 844 erst 0,8 s vorher lesbar.

- [x] Die reichere Welt kostet keine Lesezeit. Auf dem Handy im Hochformat sind die Tore eher etwas früher lesbar als in
  Version 2, im Querformat praktisch gleich früh.
- [x] Der Browser-Test misst das dauerhaft und prüft jedes Tor einzeln. Wie früh es lesbar ist, hängt vom Platz ab: In
  Tunnel und Bahnhof können die Tafeln in der Ferne kaum größer werden, ohne in Wände und Leuchten zu ragen. Kleinste
  Werte aus zwölf Strecken mit 204 Toren:

  | Platz | Hochformat, 16 m/s | Hochformat, 19 m/s | Querformat, 16 m/s |
  | --- | --- | --- | --- |
  | im Freien | 3,6 s | 3,1 s | 2,9 s |
  | Brücke | 3,3 s | 2,7 s | 2,5 s |
  | Tunnel und Bahnhof | 2,6 s | 2,1 s | 1,9 s |

- [x] Antworttafeln liegen vor Laternen und Masten (Bildschirmfotos geprüft). Die Fragekarte verdeckt sie weder im
  Hoch- noch im Querformat (e2e: höchstens 10 % einer Tafel erlaubt).
- [x] Die Schrift passt immer auf die Tafel. Lange Wörter werden an der Fuge oder zwischen zwei Silben getrennt
  („Rückfahr-karte“, „Schmet-terling“). Im Deutschen stimmen die Trennungen bei 95 % von 14 775 geprüften Wörtern mit den
  Trennmustern von TeX überein, in Version 2 waren es 74 % (Unit-Tests mit Schulwortschatz).
- [x] Die Fragekarte zeigt auch lange Wörter und Antworten vollständig, vom kleinsten Handy (320 × 568) bis zum Computer
  (e2e in sechs Größen).

## Oberfläche

- [x] Start und Figurenauswahl bei 320 × 568, 390 × 844, 768 × 1024, 844 × 390 und 1280 × 720: Die Figur steht ganz im
  freien Teil des Bildes, auch beim Springen. Alle Knöpfe sind erreichbar (e2e).
- [x] Meldungen im Spiel verdecken weder einander noch die Figur, auch wenn alles gleichzeitig erscheint: vier
  Power-ups und Fokus-Modus, Serie, Erfolg und letztes Leben (e2e in fünf Größen, alle Spuren).
- [x] Auf keiner Menüseite ist Text abgeschnitten oder die Seite zu breit (e2e, 27 Seiten in drei Größen, Startseite in allen
  Spielmodi, dazu Lernreise unterwegs und am Ziel, Timer und Auswertung mit Ghost).
- [x] Helle und dunkle Darstellung (e2e).
- [x] Kontrast: Auf 23 Seiten hell und dunkel, mit vollem und leichtem Glas am fertigen Bild nachgemessen (je 812 Texte). Jeder Text hat
  mindestens 4,5 : 1 (große Schrift 3 : 1). Ausgenommen sind Text auf Bildern, gesperrte Knöpfe und Zeilen, die gerade unter eine
  Leiste rollen.
- [x] Kontrast der neuen Seiten (Wissensstadt, Reisepass, Wochenrückblick, verblasste Wörter), hell und dunkel am fertigen Bild
  nachgemessen: Jeder neue Text hat mindestens 4,5 : 1 (große Schrift 3 : 1).
- [x] Rückwege: Von Material, Karten, Mindmap und Sammlung führt „Zurück“ dorthin, woher man kam, und der Knopf heißt so (e2e).
- [x] Viele Listen, Materialien und Ergebnisse: gekürzt, nach Fach gefiltert und durchsuchbar, keins fehlt (e2e).

### Glas, Übergänge und Startwelt

- [x] Volles Glas, leichtes Glas und Browser ohne Unschärfe: Ohne Unschärfe werden die Flächen dicht, Text bleibt lesbar (e2e).
- [x] Seitenwechsel: Die neue Seite ist sofort da und bedienbar, das Abbild der alten fängt keine Eingaben ab und bleibt nicht liegen,
  nie steht ein leeres Bild da (e2e, jedes Bild geprüft).
- [x] Mehrfach antippen und mitten im Übergang zurück: Am Ende steht genau eine Seite da, an der Stelle, wo man war (e2e).
- [x] „Bewegung reduzieren“: Seiten wechseln ohne Bewegung (e2e).
- [x] Ein Doppeltipp auf „Spielen“ startet genau einen Lauf (e2e).
- [x] Startwelt: Die Szene steht vor der 3D-Welt da, lädt höchstens zwei Bilder und verschwindet danach. Lädt die 3D-Welt nicht oder
  nimmt das Gerät sie weg, bleibt die Szene, mit einem Knopf für den nächsten Versuch. Lernkarten gehen auch dann (e2e).
- [x] 25 Seiten in fünf Größen, hell und dunkel: nichts abgeschnitten, nichts zu breit, jede Tippfläche mindestens 36 Punkte hoch
  (e2e).

### Wissensstadt und Wochenrückblick

- [x] Wissensstadt: ein Haus je geübtem Thema, 1 bis 7 Stockwerke nach Sicherheit und Zahl der Antworten. Nach falschen Antworten wird es
  wieder kleiner. „Üben“ startet genau dieses Thema (Unit-Tests und e2e).
- [x] Wochenrückblick: zählt nur, was mit Datum gespeichert ist, von Montag bis Sonntag, auch über Zeitumstellung und Jahreswechsel
  (Unit-Tests). Das Bild ist 1080 × 1350 Punkte groß und lässt sich sichern (e2e). Ohne Lerntag gibt es keins.
- [ ] Offen: das Teilen-Menü auf echten Handys. Die Testumgebung hat keins.

## Lernreise

- [x] Orte suchen, Entfernung und Flugzeit: Berlin–New York ergibt 6.380 km und etwa 8 h (e2e, weitere Strecken in Unit-Tests).
- [x] Runden und Lernuhr bringen die Reise weiter, auch über mehrere Tage und nach dem Neuladen. Jede Etappe wird genau einmal
  gestempelt, Pausen zählen nicht (Unit-Tests und e2e mit vorgestellter Uhr).
- [x] Pausieren, fortsetzen, anpassen, abbrechen, ankommen und von dort weiterfliegen (e2e).
- [x] Ankunft: Das Flugzeug setzt am Ziel auf, danach kommt die Karte mit dem Stempel. Die Landung lässt sich wiederholen,
  auch wenn man dabei am Globus dreht. Nach dem Neuladen läuft sie nicht noch einmal (Unit-Tests und e2e).
- [x] Mit „Bewegung reduzieren“ stehen Karte und Stempel sofort da, alle Knöpfe sind bedienbar (e2e).
- [x] Globus und Karte: Wischen, Aufziehen mit zwei Fingern, Maus, Mausrad, Pfeiltasten und Knöpfe (e2e).
- [x] Nach dem ersten Besuch auch ohne Netz da. Fehlt die Karte, steht das dort, mit einem Knopf für den nächsten Versuch (e2e).
- [x] Kein Kartendienst, keine Anfrage an fremde Adressen (e2e, jede Anfrage geprüft).
- [x] Reisepass: Jedes erreichte Ziel hat genau einen Stempel mit Datum und dem Thema, das am längsten gelernt wurde. Reisen, die vor
  7.2 zu Ende waren, zeigen statt des Themas die gelernte Zeit (Unit-Tests und e2e).

## Eiswürfel-Timer

- [x] Gewürfelt wird genau einmal, beim Start. Die Dauer liegt immer im gewählten Bereich und bleibt nach dem Neuladen
  dieselbe (Unit-Tests und e2e).
- [x] Das Eis schmilzt im Verhältnis zur vergangenen Zeit. Gemessen an der Oberkante im Bild: 18, 25, 37 und 49 % Abstand nach 8,
  35, 70 und 93 % der Zeit (e2e).
- [x] Nach Tab-Wechsel, Neuladen und Stunden in der Pause stimmt die Restzeit (Unit-Tests und e2e).
- [x] Im Spiel verdeckt der kleine Würfel keine Anzeige, Wischen über ihm steuert weiter die Figur, und die große Ansicht lässt
  keine Eingabe durch (e2e).
- [x] Zeit um: Hinweis am Rand, Klang nur bei eingeschaltetem Ton, das Spiel läuft weiter (e2e).
- [x] Tropfen laufen auf der Oberfläche des Eises nach unten und schlagen Ringe in der Pfütze (Unit-Tests). Am Ende glitzert
  das Wasser gut drei Sekunden, danach wird nichts mehr gezeichnet (e2e).
- [x] Das Bild kostet so viel wie in 5.1: 26, 28 und 21 ms in Software-Grafik statt 23, 27 und 22 ms bei 15, 50 und 85 %
  geschmolzen.
- [ ] Offen: Ist die Seite ganz geschlossen oder das Handy gesperrt, kann eine Website ohne Server kein Signal geben. Der
  Hinweis erscheint dann beim nächsten Öffnen.

## Vokabeln

- [x] Eintippen, einzeln und mehrere auf einmal (e2e). Als Trenner gehen `–`, `=`, `:`, Tab und Punktlinie
  (Unit-Tests).
- [x] Bearbeiten, Löschen und Widerrufen (e2e). Seiten tauschen, Erkennen von Duplikaten und das Widerrufen einer gelöschten Liste
  samt Lernstand (Unit-Tests).
- [x] Verblassende Wörter: vergilben je nach Lernstand nach 3 bis 35 Tagen, „Auffrischen“ fragt genau sie ab, danach sind sie wieder
  frisch. Neue Wörter verblassen nicht, der Lernstand bleibt unberührt (Unit-Tests und e2e mit verschobener Uhr).
- [x] „Mit dieser Liste spielen“ fragt aus dieser Liste, auch wenn vorher ein anderes Fach gewählt war (e2e).
- [x] Die Sprachen der Liste sind wählbar. Der Fragetext passt zur Sprache und unterscheidet Wort und Ausdruck
  (Unit-Test).

## Speicherung

- [x] Vokabeln, Einstellungen, Münzen, Figuren, Erfolge und Bestenliste bleiben nach dem Neuladen erhalten (e2e und
  Unit-Tests).
- [x] Änderungen werden sofort gespeichert, nicht erst nach einer Wartezeit.
- [x] Spielstände aus Version 1, 2 und 3 bleiben vollständig erhalten. Beschädigte Werte führen nie zu einem kaputten Profil
  (Unit-Tests).
- [x] Umstieg von der veröffentlichten 4.2.0 auf 5.0.0 mit einem dort erspielten Stand samt eigenem Material: Alle
  gespeicherten Felder sind gleich, das alte Material lässt sich weiter spielen (mit beiden fertigen Versionen im Browser
  geprüft).
- [x] Umstieg von der veröffentlichten 5.0.0 auf 5.1.0 mit einem dort erspielten Stand samt eigenem Material: Alle gespeicherten
  Felder sind gleich, der alte Stand liegt zusätzlich unverändert als Kopie bereit (mit beiden fertigen Versionen im Browser
  geprüft).
- [x] Umstieg von 5.1.0 und von der veröffentlichten 5.2.0 auf 6.0.0 mit einem dort erspielten Stand samt eigenem Material: kein gespeicherter Wert
  hat sich geändert. Was dort zuletzt falsch war, steht in der neuen Fehlerliste (mit beiden fertigen Versionen im Browser
  geprüft).
- [x] Umstieg von der veröffentlichten 6.0.0 auf 7.0.0 mit einem dort erspielten Stand samt eigenem Material und angefangener
  Prüfung: kein gespeicherter Wert hat sich geändert. Die Prüfung lässt sich fortsetzen, alle sieben dort verdienten Trophäen stehen im
  Trophäenraum, und aus dem alten Material entstehen Lernkarten und eine Mindmap (mit beiden fertigen Versionen im Browser geprüft).
- [x] Umstieg von der veröffentlichten 7.0.0 auf 7.1.0 mit dort angelegtem Material, Quizantworten, Lernkarten, Vokabel, geänderter
  Einstellung und angefangener Prüfung: kein gespeicherter Wert hat sich geändert, das Material öffnet sich mit allen Fragen, die
  Prüfung läuft noch (mit beiden fertigen Versionen im Browser geprüft).
- [x] Umstieg von der veröffentlichten 7.1.0 auf 7.2.0 mit dort angelegtem Material, Quizantworten, Lernkarten, Vokabel, geänderter
  Einstellung und angefangener Prüfung: kein gespeicherter Wert hat sich geändert. Die Themen von dort stehen sofort als Häuser in der
  Wissensstadt (mit beiden fertigen Versionen im Browser geprüft).
- [x] Voller Speicher: Es steht sofort da, der offene Tab behält alles, und sobald wieder Platz ist, wird von selbst gespeichert
  (Unit-Tests und e2e).
- [x] Zwei offene Tabs überschreiben sich nicht (Unit-Tests und e2e).
- [x] Beschädigte Einträge halten die App nicht auf: Alles andere lädt, das Unlesbare wird beiseitegelegt und lässt sich in den
  Einstellungen als Datei speichern (Unit-Tests und e2e).
- [x] Umstieg von 3.0.0 mit einem dort erspielten Stand: Vokabeln, Münzen, Rekord, Bestenliste, Figuren, Erfolge und
  Einstellungen sind Feld für Feld gleich. Die neue Version erscheint schon beim ersten Öffnen (mit beiden fertigen
  Versionen im Browser geprüft).
- [x] Sicherung exportieren und importieren, auch auf einem neuen Gerät (Unit-Test, Import auch e2e). Auf einem benutzten Gerät bleiben
  Münzen, Figuren, Rekorde, Prüfungen, Vokabeln und eigene Fragen beider Stände. Eine ältere Sicherung öffnet keine abgeschlossene
  Prüfung oder Reise wieder (Unit-Tests).

## Texterkennung

Die Erkennung ist echt. Es gibt keine simulierten Ergebnisse. Für Vokabeln ist der Teil seit Version 1 unverändert,
für Lernmaterial kam die Zusammensetzung zu Fließtext dazu.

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
- [x] Start ohne Netz über den Service Worker, auch Prüfung, Quiz und Fehlerliste (e2e). Beim ersten Besuch werden 6,8 MB vorgeladen,
  weitere Figuren und PDF.js erst, wenn man sie braucht.
- [x] Fehlt eine Fragendatei, antwortet der Server nicht oder mit einem Fehler, steht eine Meldung da oder die gespeicherte Fassung
  öffnet sich (e2e).
- [x] Eine neue Version erscheint beim nächsten Öffnen, und die App tauscht ihre gespeicherten Dateien sofort aus (e2e).
- [x] Über `http://` geöffnet: Beim ersten Besuch wechselt die App auf `https://`, wenn es dort erreichbar ist.
  Vorhandene Spielstände bleiben, wo sie sind (e2e).
- [x] Die ganze Website (Pult und Vocab Runner) lokal unter ihrem echten Namen nachgestellt: Beide Apps öffnen sich,
  alle Dateien sind da, Spielstände bleiben, und keine App stört die Daten der anderen.
- [x] Ältere Browser: im echten Chromium 93 von 2021 gespielt (Version 5 in niedriger Grafikstufe, mit Text einfügen, Test und Auswertung). Start, Lauf, Fragen, Tore
  und alle neuen Seiten funktionieren ohne Fehler. Dort fehlen ähnlich viele neuere Funktionen wie auf einem iPhone mit
  iOS 15.
- [x] Damit das so bleibt, läuft das Spiel im Browser-Test ohne Hintergrund-Worker und ohne neuere Funktionen (e2e). Ein
  Unit-Test sucht im Quelltext nach allem, was iOS 15 nicht kennt.
- [ ] Offen: Selten wartet der Browser nach einem Update bis zu einer halben Minute oder länger, bevor er den alten
  Offline-Vorrat austauscht (auch mit 5.0.0 beobachtet). Die neue Version läuft da schon, sie kommt immer zuerst aus dem Netz.
- [ ] Offen: die öffentliche Adresse selbst. Die Testumgebung darf `deinepräsentation.org` nicht aufrufen.
- [ ] Offen: iPhone mit Safari. Wischen, Foto aufnehmen, zum Home-Bildschirm hinzufügen.
- [ ] Offen: Android mit Chrome, dieselben Punkte.

## In Version 7.2 gefundene und behobene Fehler

- Eine nachgeladene Seite (Prüfung, Quiz, Fehlerliste) verschwand selten gleich nach dem Erscheinen noch einmal für 0,4 Sekunden hinter
  dem Ladebild: Wurde sie genau fertig, als das Ladebild fällig war, galt dessen Uhr noch. Der Fehler steckte schon in 7.1.0 und ist dort
  mit derselben Prüfung nachgestellt.

Vor der Veröffentlichung aufgefallen und behoben:

- Beim Rückspulen im Hochformat ragte die Figur bei schnellem Spurwechsel mit der Schulter aus dem Bild.
- Einige Stempel und stark verblasste Wörter waren in der dunklen Darstellung etwas zu blass.

## In Version 7.1 gefundene und behobene Fehler

Lernmaterial:

- Textdateien aus älteren Programmen kamen mit kaputten Umlauten an, zu lange Texte wurden abgeschnitten.
- Quer oder kopfüber fotografierte Seiten ergaben keinen Text. PDFs mit unbrauchbarer Textebene wurden trotzdem übernommen.
- Seiten ohne erkannten Text verschwanden, ohne dass es auffiel. Einzelne falsch gelesene Wörter und fast leer gelesene Fotos blieben
  ohne Hinweis.
- Absätze vor Aufzählungen gingen verloren, Kopf- und Fußzeilen zerschnitten Sätze.
- Manche falsche Antwort war laut Text auch richtig, oder sie stammte aus einem fremden Fach.
- Material wurde gespeichert, bevor man die Fragen gesehen hatte.

Bedienung:

- „Zurück“ führte öfter auf eine andere Seite als die, von der man kam.
- „Prüfung“ hieß sowohl die geschriebene Prüfung als auch der Lauf mit Note. Der Lauf heißt jetzt „Test“.
- „Mit dieser Liste spielen“ fragte aus einem anderen Fach, wenn dort zuletzt gespielt wurde.
- Ein Filter im Kartenstapel ließ sich nicht mehr abwählen, wenn seine letzte Karte gelöscht war.

Speicher und Ausfälle:

- War der Speicher voll, ging Fortschritt ohne Hinweis verloren.
- Zwei offene Tabs überschrieben sich gegenseitig.
- Eine Sicherung ersetzte den ganzen Spielstand, wenn sie mehr Runden hatte: Münzen, Figuren und Rekorde vom Gerät waren weg. Hatte sie
  weniger, wurde der Spielstand darin übergangen.
- Fehlten die Fragen eines Fachs, blieben Lauf, Duell und Üben ohne Meldung stehen. Antwortete der Server nicht, öffnete sich die App nicht.
- In der Fehlerliste war eine Frage erst zur Uhrzeit der letzten Übung wieder dran, nicht am Morgen des Tages.
- „Widerrufen“ brachte gelöschtes Material ohne Lernstand zurück.
- Wer bei einer offenen Frage die Einschätzung mehrmals antippte, zählte denselben Fehler mehrmals.

## In Version 7 gefundene und behobene Fehler

- Nach einer Prüfung im Prüfungsmodus gab es Trophäen, Level-Münzen und Laufspuren erst nach dem nächsten Lauf. Sie kommen jetzt
  sofort.
- Entzog das Gerät die 3D-Grafik, stand die Startseite oben leer. Jetzt springt die Startwelt ein.
- In der Auswertung ragte ein Verlauf auf kleinen Handys 20 Punkte über das Blatt hinaus.
- In dunklem Glas waren Nebenschrift und Umschalter knapp zu blass, und die Schlösser an gesperrten Figuren nicht zu sehen. Ein
  Unit-Test verhindert, dass Glas noch einmal als Schrift- oder Randfarbe benutzt wird.
- Im Eiswürfel-Timer und beim Lernen mit Karten war auf schmalen Handys Text abgeschnitten oder überdeckt.
- Zwei Bereiche benutzten denselben Klassennamen: Im Trophäenraum zählte dadurch ein Platz zu viel.
- Drei Hinweisflächen im Glas waren ohne Unschärfe leicht durchsichtig, Text dahinter schien durch. Sie sind jetzt ganz dicht.

## In Version 6 gefundene und behobene Fehler

- Die Liste für den Start ohne Netz nannte eine Datei, die Vite am Ende des Builds wieder entfernt. Der Service Worker wäre nie
  fertig geworden. Sie entsteht jetzt als Letztes, und der Build bricht ab, wenn darin etwas fehlt.
- Zwei Bereiche benutzten denselben Klassennamen. Dadurch standen die Erklärungen in der Auswertung eines Laufs in einer schmalen
  Spalte.
- Auf 320 Punkten Breite ragten Spielmodus und Prüfung über den Rand, im Querformat die Kopfzeile der Lernreise.
- Lange Fragen waren in Ergebnissen nach zwei Zeilen abgeschnitten.
- Gesperrte Etappen, verborgene Schätze und einige Hinweise waren zu blass.
- Wer Quiz, Prüfung oder Fehlerliste direkt öffnete, wartete auf die 3D-Welt, obwohl sie dort nicht zu sehen ist. Im Testbrowser
  waren das 5 bis 6 Sekunden, in denen kein Tippen ankam. Jetzt entsteht sie erst auf dem Weg zum Spiel.
- Beim Üben aus der Fehlerliste fehlte über Vokabeln die Einleitung „Was bedeutet das englische Wort“.
- Im Eiswürfel-Timer stand bei 375 Punkten Breite nur „Mindest…“.

## In Version 5.2 gefundene und behobene Fehler

Alle vor der Veröffentlichung gefunden:

- Mit „Bewegung reduzieren“ war die Ankunftskarte zerlegt und ihre Knöpfe nicht bedienbar.
- Auf 320 Pixel breiten Handys ragte „Weiterfliegen“ über die Karte, im Querformat verdeckte die Kopfzeile den Stempel.
- Der Münzflug konnte ausbleiben, wenn der Browser zwei Meldungen über die Sichtbarkeit auf einmal schickte.

## In Version 5.1 gefundene und behobene Fehler

- Im Fokus-Modus wurde die Strecke anders ausgewürfelt als ohne ihn. Ghost und eigener Lauf hätten danach verschiedene
  Hindernisse gehabt, ebenso die beiden Seiten eines Duells. Jetzt räumt er nur weg.
- Begann eine Aufnahme in einer Außenspur (etwa nach „Nochmal“), lief ihr Ghost bis zum ersten Spurwechsel in der Mitte. Die
  Startspur gehört jetzt zur Aufnahme.
- Der Blick der Kamera sprang beim Spurwechsel mit der Seitengeschwindigkeit der Figur. Jetzt läuft er weich an und aus.
- War ein Teil des Speichers unlesbar, meldete die App das bei jedem Start neu, und ein zweiter Schaden überschrieb die Kopie
  des ersten.
- Der kleine Eiswürfel lag über den Steuerungshinweisen, und Meldungen am unteren Rand verdeckten den Abstand zum Ghost.

## In Version 5 gefundene und behobene Fehler

- Falsch beantwortete Fragen konnten schon nach einer einzigen anderen wiederkommen, und dasselbe Wort danach gleich noch
  einmal. Jetzt liegen immer zwei bis drei andere dazwischen, solange es genug Fragen gibt.
- Lag ein Text unter dem falschen Fach, kamen falsche Antworten aus diesem: „Antikörper“ in einem Klimatext.
- Die neue Lichtwelle ließ das Bild im Tunnel von einem Bild zum nächsten um bis zu 15 % heller werden. Gefunden vom
  Tunneltest, bevor es veröffentlicht war.
- Material mit Kopfzeile („Name: ____ Datum: ____“) hieß nach dem Datum statt nach seiner Überschrift.
- Tabellen in PDFs und auf Fotos wurden zeilenweise zu Sätzen zusammengezogen und ergaben unsinnige Fragen.
- Themen aus eigenem Material ließen sich in der Statistik nur mit dem ganzen Material üben, nicht einzeln.

## In Version 4.2 gefundene und behobene Fehler

- Der Hörmodus blieb auf stumm geschalteten iPhones lautlos: Das Spiel hatte seinen Ton als „ambient“ angemeldet.
- Das Vorwärmen der Sprachausgabe galt nach der ersten Berührung als erledigt, auch wenn das iPhone sie abgelehnt hatte.
- War auf dem Gerät keine englische Stimme geladen, gab es nichts zu hören. Jetzt ist eine eingebaut.
- Reagierte die Sprachausgabe nicht, blieb es bei einem einzigen Versuch.
- Nach Anrufen konnte der Ton des Spiels stehen bleiben, obwohl der Browser ihn als laufend meldete.

## In Version 4 gefundene und behobene Fehler

- Bei schnellen doppelten Spurwechseln während der Überlegungszeit lief die Figur seitlich aus dem Bild.
- Sehr lange Antworten aus eigenem Material verdeckten auf kleinen Handys die Tafeln und ragten im Querformat aus dem Bild.
- Themen mit nur einer Aufgabe stellten dieselbe Frage zweimal kurz hintereinander.
- Einzelne Fragen verrieten ihre Antwort („Welcher Fluss fließt durch Frankfurt (Main) …?“, „Mexiko-Stadt“ → „Mexiko“).
- Beim Wechsel der Spielwelt blieb das Bild leer, bis die neue Welt geladen und gebaut war.
- Die Quote in der Fächerliste klebte am Namen, und auf dem Computer endete die Kopfleiste sichtbar an der Textspalte.
- In der Auswertung waren lange Listen in einem kleinen Fenster gefangen, und „Nochmal“ stand außerhalb des Bildes.

## In Version 3 gefundene und behobene Fehler

**Spiel**

- Ein Sprung ging verloren, wenn der Browser direkt nach der Eingabe ein Bild ohne vergangene Zeit lieferte.
- Beim Rutschen gleich nach der Landung sackte die Figur in einem einzigen Bild um 11 cm ab, beim Spurwechsel drehten sich
  die Schultern ruckartig, und Haare oder Tücher klappten auf die andere Seite um.
- Beim Drehen des Handys zuckte der Bildausschnitt für ein Bild.

**Spielwelt**

- Beim Wechsel von der einfachen auf die genaue Fassung sprangen Bäume, Laternen, Fassadenteile und Hindernisse sichtbar
  um. Beide Fassungen entstehen jetzt aus denselben Bauteilen an denselben Stellen.
- Stirnseiten von Gesimsen, Fensterbänken und Balkonplatten zeigten nach innen. Dazu kamen offene Stellen an
  Bahnhofsportal, Bahnsteigkante, Brückenkopf, Dachrändern, Arkaden, Tunnelleuchten und Rohren: Dort sah man durch das
  Bauteil hindurch.
- Die untere Hälfte der seitlichen Bahnfenster und ein Strich auf dem Bahndach blieben schwarz.
- Nach jedem Öffnen der Seite begann dieselbe Strecke. Jetzt ist sie jedes Mal neu.

**Grafikstufen**

- Bei langsamem Netz und schnellem Umschalten blieben in „Niedrig“ die großen Bilder geladen.
- Nach dem Wechsel von „Niedrig“ auf „Hoch“ behielt die Figur ihre groben Texturen bis zum nächsten Start.
- „Auto“ nannte in den Einstellungen noch die vorherige Stufe.

**Ältere Handys**

- Auf iPhones vor iOS 16.4 konnte die App nicht starten: Eine Suchregel im Vokabel-Einleser war in einer Schreibweise
  verfasst, die Safari dort nicht kennt. Safari lehnt dann die ganze Programmdatei ab, und die Seite bleibt bei „Vocab
  Runner wird geladen …“ stehen. Der Fehler bestand seit Version 1.
- In Browsern vor Safari 16 und Chrome 99 startete die 3D-Welt nicht, weil die Tafeln mit einem neueren Zeichenbefehl
  gemalt wurden (im Chromium 93 nachgestellt). Der Fehler bestand seit Version 2.
- Vor iOS 16.2 fehlten einige getönte Flächen, zum Beispiel der Hintergrund der oberen Leiste.

**iPhone und iPad** (beim Durchsehen des Codes gefunden, hier nur nachgestellt)

- Im Stromsparmodus hielt die Automatik das Gerät für zu langsam. Sie senkte Schärfe und Lichteffekte und merkte sich für
  die nächsten Starts eine niedrigere Stufe, obwohl das nichts beschleunigt.
- Safari verwirft in Bildern die Farbe unter durchsichtigen Stellen. Dadurch hätten Baumkronen feine dunkle Ränder
  bekommen. Farbe und Umriss der Blätter liegen jetzt in zwei getrennten Bildern.

**Oberfläche und Speicher**

- Auf schmalen Handys waren Angaben in Listen und Einstellungen abgeschnitten („48 Vokabeln · Englisch → Deu…“).
- In der Fragekarte konnte das Fragezeichen allein in eine neue Zeile rutschen.
- Lange Wörter wurden auf den Toren oft falsch getrennt („Rückfah-rkarte“) und in der Fragekarte abgeschnitten
  („Herausford…“).
- Auf 360 Pixel breiten Handys schoben zwei ×2-Marken den Pause-Knopf teilweise aus dem Bild.
- Einstellungen wurden erst nach 0,35 s gespeichert und gingen verloren, wenn man die Seite sofort schloss.
