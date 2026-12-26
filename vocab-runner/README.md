# Vocab Runner

Lernen beim Laufen: ein Endless Runner im Browser für Vokabeln, Mathematik, Chemie, Biologie, Geografie und
Geschichte. Die Figur läuft auf drei Spuren, sammelt Münzen, weicht Hindernissen aus, springt darüber oder rutscht
darunter durch.

**Spielen:** <https://matdoraritze.github.io/pult/vocab-runner/> (leitet auf deinepräsentation.org/vocab-runner/ weiter)

Etwa alle 10 Sekunden erscheint oben eine Frage, zum Beispiel: „Was bedeutet das englische Wort *weather*?“.
Auf der Strecke stehen dann drei Tore, eins pro Spur, mit je einer Antwort. Davor bleibt die Figur stehen: Du hast
sieben Sekunden zum Überlegen und tippst, sobald du dir sicher bist. Die Wahl gilt, sobald die Figur durch ein Tor
läuft:

- **Richtig:** grünes Leuchten, Konfetti, Bonuspunkte und eine Münzspur.
- **Falsch:** rotes Signal. Die richtige Antwort bleibt kurz stehen, bei den Sachfächern mit einer kurzen Begründung.
  Nach zwei bis drei anderen Fragen kommt dieselbe noch einmal, als zweite Chance.

Die App läuft komplett im Browser. Sie braucht kein Konto, keinen Server und keine kostenpflichtigen Dienste.

## Funktionen

### Fächer

| Fach | Themen | Aufgaben |
| --- | --- | --- |
| Vokabeln | eigene Listen, dazu eine Beispielliste | so viele wie eingetragen |
| Mathematik | Grundrechenarten, Brüche, Prozentrechnung, Gleichungen, Geometrie | werden laufend neu erzeugt |
| Chemie | Elemente und Symbole, Periodensystem, Formeln, Fachbegriffe, Grundlagen | 306 |
| Biologie | Zellen, Organe, Körper, Pflanzen und Ökologie, Genetik und Evolution, Tiere | 155 |
| Geografie | Hauptstädte, Flüsse und Gebirge, Kontinente, Deutschland, Kartenwissen, Zusammenhänge | 440 |
| Geschichte | eigenes Lernmaterial | entstehen aus den hochgeladenen Seiten |

- Themen lassen sich einzeln wählen, die Stufe ist leicht, mittel, schwer oder automatisch nach Können.
- **Eigenes Lernmaterial** (Geschichte, Chemie, Biologie, Geografie): Fotos, Scans, PDFs oder Text hinzufügen, mehrere
  Seiten auf einmal. Die App liest den Text auf dem Gerät, ordnet ihn nach Überschriften und sucht darin Lerninhalte:
  Definitionen, Daten, Personen, Orte, Zahlen, Ursachen und Folgen, Abläufe, Vergleiche, Aufzählungen und Tabellen.
  - **Dateien:** Bilder (JPG, PNG, WebP, GIF, HEIC, wo der Browser es kann), PDFs mit Text, gescannte und gemischte PDFs,
    Textdateien (`.txt`, `.md`) auch aus älteren Windows-, Mac- und DOS-Programmen. Bei Word, PowerPoint und anderen
    Formaten steht da, welcher Weg stattdessen klappt.
  - **Lesen:** Quer oder kopfüber fotografierte Seiten werden aufgerichtet, unlesbare PDF-Texte mit der Texterkennung
    nachgelesen. Eine Seite, auf der nichts zu erkennen war, wird genannt und lässt sich erneut lesen. Übersprungen wird
    nichts stillschweigend, doppelte Seiten werden gemeldet.
  - **Ablauf:** Seiten hinzufügen, erkannten Text prüfen, Fragen ansehen, ändern, löschen oder ergänzen, dann bestätigen.
    Erst danach wird gespeichert. Der Fortschritt nennt den Schritt, der gerade wirklich läuft.
  - **Fragen:** Wissen, Begriffe in beide Richtungen, Ursache und Folge, Reihenfolge, Vergleich, „Welche Aussage
    stimmt?“, Anwendung und Verneinung. Jede hat genau eine richtige Antwort und zwei plausible falsche, zuerst aus demselben
    Text, sonst aus demselben Fachgebiet. Finden sich keine zwei guten falschen, entfällt die Frage.
  - **Qualitätskontrolle:** Mehrdeutige, unbelegte und doppelte Fragen fallen weg. Unsichere sind markiert, schlecht
    lesbare Stellen werden genannt.
  - **Abdeckung:** Je Thema steht da, wie viele der gefundenen Inhalte abgefragt werden und welche fehlen. Gemessen wird
    nur an dem, was die App im Text gefunden hat. Ob das wirklich alles ist, kann sie nicht wissen.
  - **Test zusammenstellen:** kurz, normal, umfangreich oder Prüfungssimulation, dazu Schwierigkeit und Themen. Vor dem
    Start lässt sich jede Frage ansehen, ändern, abwählen oder durch eigene ergänzen.
  - Die Fragen entstehen nach festen Regeln, ohne KI. Das klappt gut bei Sachtexten mit ganzen Sätzen, Stichpunkten mit
    Doppelpunkt und einfachen Tabellen, weniger gut bei Handschrift und losen Notizen. Ein Blick in die Liste lohnt sich
    deshalb immer. Die Regeln sind für deutsche Texte gemacht, aus englischen entstehen keine Fragen.

### Lernkarten

Zu finden auf der Startseite und unter **Lernen**.

- **Räumliche Karten:** Antippen dreht die Karte um, mit Tiefe, Licht und Schatten. Danach schätzt du ein: Wiederholen,
  Unsicher oder Sicher. Am Handy geht das auch durch Wischen, am Computer mit Leertaste und 1, 2, 3.
- **Stapel:** Jede Vokabelliste, jedes Thema und jedes eigene Material ist von selbst ein Stapel. Eigene Stapel lassen sich
  anlegen, benennen und einem Fach zuordnen, Karten mit Text, Erklärung und Bild selbst schreiben, ändern und löschen.
- **Ein Lernstand:** Karten und Runner teilen sich den Stand jeder Aufgabe. Was hier „Wiederholen“ ist, kommt auch im Lauf
  öfter dran.
- Ein angefangener Durchgang geht dort weiter, wo du aufgehört hast. Schwierige Karten lassen sich einzeln wiederholen.

### Mindmaps

Zu finden auf der Startseite und unter **Lernen**.

- **Aus eigenem Material:** Text, Foto, PDF, vorhandenes Lernmaterial oder ein Kartenstapel wird zu einer Mindmap mit
  Hauptthema, Ästen und Details. Das übernehmen feste Regeln auf dem Gerät: Überschriften werden Äste, Definitionen,
  Zeittafeln, Tabellenzeilen und Aufzählungen werden Knoten. Jeder Text darin steht so im Material. Es ist keine KI,
  deshalb gibt es vor dem Öffnen eine Vorschau, und unsichere Knoten sind zum Prüfen markiert.
- **Bearbeiten:** Knoten verschieben, umhängen, umbenennen, einfärben, ergänzen, löschen und einklappen, mit Fingern, Maus
  oder Tastatur. Rückgängig und Wiederholen gehen jederzeit, gespeichert wird von selbst.
- **Ausgeben:** als Bild, als PDF, gedruckt oder als Gliederung in Textform.
- **Lernen:** Aus einem Ast oder der ganzen Mindmap werden Lernkarten oder Fragen für den Runner. Beim zweiten Mal werden
  sie aktualisiert, nicht verdoppelt.

### Spielmodi

| Modus | Worum es geht |
| --- | --- |
| Freier Lauf | drei Leben, so weit du kommst – auf Wunsch gegen den eigenen Ghost |
| Abenteuer | 16 Etappen in vier Kapiteln durch beide Welten, je Etappe bis zu drei Sterne |
| Boss-Kampf | richtige Antworten treffen den Wächter, falsche kosten ein Herz |
| Schatzsuche | Schlüssel sammeln, richtig antworten, Truhe öffnen: zwölf Schätze für die Sammlung |
| Zeitrennen | 60, 120 oder 180 Sekunden, eine falsche Antwort kostet fünf |
| Duell | zwei Personen, dieselben zehn Fragen und dieselbe Strecke: am selben Gerät oder über einen Link |
| Test | vier Längen ohne Lösungen unterwegs, danach Note, Stärken, Lücken, Ergebnis je Thema und die Fehler zum Üben |

Ein Duell über einen Link braucht keinen Server: Fragen, Strecke und Ergebnis stecken im Link selbst. Deshalb läuft man
nacheinander, nicht gleichzeitig.

### Prüfen und Üben ohne Laufen

Alle drei Bereiche nutzen denselben Lernstoff wie der Runner: die fertigen Fächer, eigene Vokabellisten und eigenes Material.
Gibt der Stoff nicht genug her, wird die Runde kürzer. Erfunden wird nichts.

- **Prüfungsmodus:** 5 bis 20 Aufgaben mit einer oder mehreren richtigen Antworten, Zuordnungen, Lückentexten, Kurzantworten und
  offenen Fragen, mit Zeitlimit oder ohne.
  - Vor dem Start lässt sich jede Aufgabe ansehen, ändern, tauschen oder streichen.
  - Während der Prüfung: Übersicht, Merker, vor und zurück. Lösungen gibt es erst nach der Abgabe. Die Zeit läuft nur, solange die
    Prüfung offen ist. Antworten bleiben beim Neuladen und Unterbrechen erhalten.
  - Auswertung mit Punkten, Prozent, Note, Ergebnis je Thema und Erklärungen. Offene Fragen schätzt man selbst ein.
  - **Notenschlüssel:** Einen für ganz Deutschland gültigen gibt es nicht. Die drei Vorschläge heißen deshalb Beispiele, jede
    Grenze lässt sich verschieben. Jede Prüfung merkt sich den Schlüssel, mit dem sie geschrieben wurde.
  - Ein neuer Versuch ist eine neue Prüfung. Das erste Ergebnis bleibt, wie es war.
- **Mündliche Prüfung:** offene Fragen in drei Stufen. Du antwortest schriftlich oder gesprochen und vergleichst dich danach mit
  einer Musterantwort aus dem Material. Die App zeigt, welche Schlüsselbegriffe vorkamen, und bewertet sonst nichts: Ob die
  Antwort sicher, teilweise sicher oder noch unsicher war, sagst du selbst.
  - **Spracheingabe** ist freiwillig und nutzt die Erkennung des Browsers. Viele Browser schicken die Aufnahme dafür an ihren
    Hersteller. Das steht vor dem ersten Mal da, ohne Zustimmung startet nichts. Fehlt die Erkennung, geht alles schriftlich.
- **Quiz:** zehn Fragen in Ruhe, mit Antwortserie und Erklärung nach jeder Antwort.
- **Antwortserie:** Ab 3 richtigen Antworten in Folge gibt es im Quiz 10 % Bonuspunkte, ab 5 sind es 20 %, ab 10 30 %, ab 15 40 % und
  ab 20 höchstens 50 %. Der Bonus steht immer einzeln da. Eine falsche Antwort beendet die Serie, die beste bleibt gespeichert.
  Pausen kosten nichts. Effekte und Töne lassen sich in den Einstellungen abschalten, die Punkte ändern sich dadurch nicht.
- **Erklärungen nach Fehlern:** warum die Lösung stimmt, was es mit der eigenen Wahl auf sich hat, eine Merkhilfe und, wo möglich,
  eine einfachere Fassung. Alles stammt aus dem vorhandenen Stoff. Reicht er nicht, steht das da.
- **Textstelle zeigen:** Bei Fragen aus eigenem Material öffnet ein Knopf nach dem Fehler den Text an der Stelle, aus der die Frage
  stammt, mit markiertem Satz. Findet sich die Stelle nicht (etwa bei selbst geschriebenen Fragen), fehlt der Knopf.
- **Fehlerliste:** sammelt Falsches aus Runner, Quiz und Prüfungen. Eine Frage kommt nach und nach wieder und gilt als gelernt, wenn
  sie an drei verschiedenen Tagen richtig war. Einträge lassen sich ansehen, gezielt üben und entfernen.

### Spiel

- **Steuerung:** Wischen oder Pfeiltasten (auch WASD und Leertaste) für Spurwechsel, Springen und Rutschen.
  Eine Aktion löst bereits während der Wischbewegung aus, nicht erst beim Loslassen.
  - Pause mit <kbd>Esc</kbd> oder <kbd>P</kbd>.
  - Drei Leben pro Runde.
- **Hörmodus:** Das Fremdwort wird vorgelesen statt angezeigt, du wählst die Bedeutung. Wiederholen (auch langsam, am
  Computer mit R) und „Wort zeigen“ gehen jederzeit.
  - Englisch spricht eine eingebaute Stimme mit rund 7000 fertigen Aufnahmen. Sie läuft über denselben Weg wie die
    Spielklänge, braucht keine installierte Stimme und funktioniert nach dem ersten Laden auch ohne Netz.
  - Andere Sprachen und fehlende Wörter spricht das Gerät, nur mit Stimmen, die auf dem Gerät laufen. Online-Stimmen muss
    man in den Einstellungen ausdrücklich erlauben.
  - Ist nichts zu hören, erscheint das Wort von selbst. Latein und „Andere Sprache“ kann kein Gerät vorlesen.
- **Tageszeit:** Die Welt folgt der Uhr (Morgen, Tag, Abendlicht, Nacht) oder bleibt auf einer festen Stimmung.
- **Überlegungszeit:** 7 Sekunden (Standard), 12 Sekunden oder aus. Tippen, Leertaste oder Wischen nach oben beendet
  sie sofort. Wer schnell sicher ist, bekommt mehr Punkte.
- **Fragen:**
  - Abstand 7–20 s, Standard 10 s.
  - Abfragerichtung: zum Beispiel Englisch → Deutsch, Deutsch → Englisch oder gemischt.
  - Tempo: entspannt, normal oder schnell.
  - Die falschen Antworten sind so gewählt, dass sie plausibel sind: bei Vokabeln aus der eigenen Liste, bei eigenem
    Material aus demselben Text.
  - Neue und falsch beantwortete Aufgaben kommen öfter dran, sichere seltener (Lernkartei). Was falsch
    war, kommt in derselben Runde nach wenigen Fragen noch einmal.
- **Power-ups** schweben in Blasen über der Strecke und werden beim Durchlaufen eingesammelt. Unten links stehen
  Symbol und Restzeit:

  | Power-up | Wirkung | Dauer |
  | --- | --- | --- |
  | Magnet | holt Münzen aus allen Spuren | 10 s |
  | Schild | fängt einen Aufprall ab, ist dann verbraucht | höchstens 30 s |
  | Münzen ×2 | jede Münze zählt doppelt | 15 s |
  | Turbo | die Figur rennt schneller, und Punkte zählen doppelt | 12 s |
  | Hammer | zerschlägt türkise Kisten und Krüge, darin stecken Münzen | 12 s |

- **Fokus-Modus:** Fünf richtige Antworten füllen die Leiste in der Serienanzeige. Dann ist die Bahn 18 Sekunden lang frei
  von Hindernissen, und Punkte zählen doppelt. Eine falsche Antwort kostet ein Feld, eine genutzte zweite Chance bringt
  zwei.
- **Serien:** Bonus nach 3, 5, 10 und 15 richtigen Antworten in Folge, danach nach jeweils 5 weiteren.

  | In Folge | Was passiert | Punkte | Münzen |
  | --- | --- | --- | --- |
  | 3 | kurzer Glanz, die Zahl erscheint | 150 | 3 |
  | 5 | Lichtwelle über die Strecke | 600 | 10 |
  | 10 | Zeitlupe, goldene Zahl | 1.500 | 25 |
  | 15 | Goldregen: Münzen auf allen Spuren | 2.000 | 40 |
  | 20, 25, 30 … | Lichtwelle, bei 20 und 30 Zeitlupe | 1.000 | 15 |

  Eine falsche Antwort unterbricht die Serie nur. Wer die Frage in der zweiten Chance richtig hat, macht dort weiter, wo die
  Serie stand. Als Bestleistung zählen nur Antworten ohne Unterbrechung.

- **Lebendige Welt:** Die Umgebung antwortet auf den Lauf. Alles davon ist nur Bild: Strecke, Hindernisse und Punkte bleiben
  gleich, und es passiert neben der Bahn.
  - Sprung, Landung, Power-ups und Combos laufen als Stoß durch Laub, Staub und Flammen. Der Magnet zieht sie heran.
  - Mit jeder Serie werden Fenster, Lampen und Glühwürmchen heller, nach einem Fehler beruhigen sie sich wieder.
  - Tauben und Papageien am Wegrand fliegen auf, wenn die Figur kommt. Im Regen spritzt die Landung, im Winter stäubt sie.
  - Bei großen Serien fliegen Vogelschwärme auf, über der Stadt fahren tagsüber Heißluftballons, abends steigen
    Himmelslaternen.
  - Im Test bleibt die Welt neutral, damit sie nichts verrät. „Bewegung reduzieren“ schaltet die Reaktionen ab, die
    niedrigste Grafikstufe vereinfacht sie.
- **Zeitlupe:** Bei 10, 20 und 30 richtigen Antworten in Folge läuft das Spiel einen Moment langsamer: Die Kamera geht
  nah heran, die Zahl erscheint in Gold, und die Figur springt vor Freude. Jede Stufe ist größer als die vorige.
  Steuern lässt sich dabei wie sonst.
- **Wort-Tore:** Ist die Antwort richtig, zerfällt die Tafel in ihre Buchstaben. Sie werden zu Münzen und fliegen der Figur
  zu. Das ist nur Bild: Punkte und Münzen bleiben, wie sie sind.
- **Rückspulen:** Nach einem Fehler läuft das Bild kurz zurück wie ein Videoband und bleibt vor den Toren stehen, bis die richtige
  Tafel gelesen ist. Der Lauf selbst geht in der Zeitlupe weiter, es kostet also nichts. Abschalten lässt es sich unter
  **Einstellungen → Zurückspulen nach Fehlern**. Im Test und mit „Bewegung reduzieren“ gibt es weder Wort-Tore noch Rückspulen,
  beim Wächter nur die Wort-Tore.
- **Knapp ausgewichen:** Gelingt ein Ausweichen im letzten Moment, wird das Spiel für einen Wimpernschlag langsamer, und
  es gibt Bonuspunkte. Höchstens alle acht Sekunden, damit es etwas Besonderes bleibt.
- **Kamera:** Sie geht bei Sprung, Rutschen, Spurwechsel und Turbo mit. Tore und Hindernisse bleiben immer im Bild.
- **Ghost Runner:** Ein freier Lauf lässt sich am Ende als Ghost speichern (bis zu sechs). Beim nächsten Mal läuft er
  durchscheinend mit, auf derselben Strecke und im selben Tempo. Die Anzeige unten links sagt, wer vorne liegt, die
  Auswertung vergleicht beide Läufe. Verwalten unter **Spielmodus → Freier Lauf → Ghost**.

  Fokus-Modus und Goldregen räumen die Bahn nur für dich frei, dahinter bleibt es dieselbe Strecke. Aufgezeichnet werden nur
  Bewegungen, keine Fragen oder Antworten. Nach einer Änderung der Strecke in einer neuen
  Fassung laufen alte Ghosts nicht mehr mit, bleiben aber gespeichert.

### Lernreise

Die Lernreise unter **Sammlung** macht aus Lernzeit einen Flug. Man wählt Start und Ziel aus 367 Städten oder tippt auf die
Karte und legt die Lernzeit fest. Vorgeschlagen wird die echte Flugzeit.

- Jede Runde zählt mit ihrer Dauer. Wer ohne Spiel lernt, benutzt die Lernuhr auf derselben Seite.
- Unterwegs gibt es Zwischenstopps mit Stempel, am Ziel einen Eintrag im Reisebuch.
- Bei der Ankunft landet das Flugzeug auf dem Globus, danach wird der Stempel eingedrückt. Die Landung lässt sich noch mal
  ansehen.
- Globus und flache Karte lassen sich drehen, verschieben und zoomen, auch mit Tastatur. Antippen zeigt Land, Ortszeit und
  Wissenswertes.
- **Reisepass** (unter **Sammlung**): Jedes erreichte Ziel bringt einen Stempel mit Datum und dem Thema, das unterwegs am meisten
  geübt wurde. Reisen, die vor Version 7.2 zu Ende waren, bekommen ihren Stempel auch, nur ohne Thema.
- Alle Karten liegen in der App. Es werden keine Kartendienste benutzt.

### Eiswürfel-Timer

Der Würfel oben auf der Startseite stellt einen Timer. Entweder wird die Dauer aus einem Bereich gewürfelt, zum Beispiel
1 bis 4 Stunden, oder sie ist fest. Möglich sind 1 Minute bis 12 Stunden.

- Am Rand schmilzt so lange ein kleiner Eiswürfel, auch während des Spiels. Antippen zeigt ihn groß mit Restzeit, Pause und
  Beenden. Das Spiel hält dabei an.
- Tropfen laufen an ihm herunter, die Pfütze wächst mit. Ist die Zeit um, glitzert das Wasser noch einmal.
- Der Timer rechnet mit der Uhr des Geräts. Er stimmt deshalb auch nach gesperrtem Bildschirm oder neu geöffneter Seite.
- **Grenze:** Das Signal am Ende kommt nur sicher, solange die Seite offen im Vordergrund ist. Eine Benachrichtigung bei
  geschlossener Seite bräuchte einen Server, und den gibt es hier nicht.

### Grafik und Ton

- **Zwei Welten:** das Bahnhofsviertel und die Versunkene Tempelstadt mit Vorplatz, Dschungel, Schlucht, Wassergärten und
  Kristallhöhle. Die Tempelstadt öffnet sich ab Level 2 oder für 150 Münzen.
- **Bahnhofsviertel:** Innenstadt, Bahnhof, Tunnel, Brücke und Park wechseln sich ab. In jedem Tunnel wechselt draußen das Licht:
  Nachmittag, Abendrot, Blaue Stunde, Morgen. Sonne, Schatten, Spiegelungen und Lampen gehen mit.
- **Winter:** Von Dezember bis Februar liegt im Bahnhofsviertel Schnee, Flocken fallen, und nachts leuchten Lichterketten in den
  Bäumen.
- **Regen:** In beiden Welten regnet es ab und zu, immer erst hinter einem Tunnel. Die Straße wird nass, in Pfützen spiegeln
  sich Häuser und Lampen, und man hört es prasseln. In Tunneln und unter Dächern bleibt es trocken.
- **Wetter wählen:** Unter **Einstellungen → Wetter** stehen Auto, Klar, Regen und Schnee. „Auto“ zeigt im Winter Schnee statt
  Regen, aber nur im Bahnhofsviertel.
- **Figuren:** Lauf, Sprung, Landung, Rutschen und Spurwechsel gehen fließend ineinander über. Haare, Tücher und
  Rucksäcke schwingen nach.
- **Bewegung und Effekte:** Kamera, Zeitlupe und die Menge an Splittern und Funken lassen sich einzeln einstellen.
  „Bewegung reduzieren“ am Gerät wird übernommen.
- **Grafikstufen:** Niedrig, Mittel und Hoch. „Auto“ wählt nach dem Gerät und schaltet zurück, wenn es zu langsam wird.
- **Ton:** Klänge für alle Aktionen und Musik, die mit der Serie wächst. Lautstärke, Ton und Musik lassen sich
  einzeln einstellen. Der Browser gibt Ton erst nach der ersten Berührung frei.
- **Eigenbau:** Modelle, Texturen, Figuren, Klänge und Musik sind selbst erzeugt, siehe
  [grafik/README.md](grafik/README.md).

### Fortschritt

- **Level:** Erfahrungspunkte gibt es für jede Antwort, mehr für schwere Fragen, für Umgelerntes (früher falsch, jetzt
  richtig) und fürs Dranbleiben ab zehn Fragen in einer Runde.
- **Lernziele je Thema:** Geübt, Sicher, Gemeistert. Die Bedingung und was noch fehlt steht dabei. Erreichte Ziele bleiben.
- **Wissensstadt** (unter **Sammlung** und **Fortschritt**): Jedes geübte Thema ist ein Haus mit ein bis sieben Stockwerken. Es wächst
  mit der Sicherheit und mit der Zahl der Antworten, und es schrumpft, wenn die Antworten schlechter werden. Die Seite zeigt,
  wie viele richtige Antworten bis zum nächsten Stockwerk ungefähr fehlen.
  - Bis zu 24 dieser Häuser stehen auch an der Laufstrecke, mit dem Namen des Themas am Haus. Im Test fehlen die
    Schilder, damit sie nichts verraten. An Hindernissen und Weg ändert sich nichts.
- **Wochenrückblick** (unter **Fortschritt**): fasst sieben Tage zusammen: Lerntage, Antworten, Höhepunkte. Das Bild lässt sich
  sichern oder über das Teilen-Menü des Geräts weitergeben. Es entsteht auf dem Gerät. Ohne Lerntag gibt es keinen Rückblick.
- **Laufspuren:** Blätterwirbel, Funken, Goldspur, Sternenstaub und Lichtband. Sie kosten nichts, man verdient sie sich mit
  Lernzielen, Umgelerntem, schweren Fragen und Serien.
- **Figuren:** acht Läuferinnen und Läufer mit eigenem Aussehen. Juna ist von Anfang an dabei, die anderen
  schaltest du mit Münzen frei: Ben (250), Lia (500), Kenji (800), Zoe (1.200), Flinn (2.000), Robo R7 (3.500) und
  Nova (5.000).
- **Trophäenraum** (unter **Sammlung**): 52 Trophäen in Bronze, Silber und Gold stehen in den Regalen Lernen, Laufen und Entdecken, jede mit
  Münzen als Belohnung. Neues wird auf dem Podest enthüllt, Fehlendes steht als Umriss da. Bedingung und Stand sind immer
  zu sehen, dazu die nächsten Ziele und die Bestleistungen.
- **Geldbeutel:** In der Auswertung fliegen die Münzen der Runde hinein, und die Zahl zählt mit. Darunter steht, was gesammelt
  und was Belohnung war.
- **Statistik:** Entwicklung über Tage, Wochen und die letzten Runden, richtig und falsch je Fach, Lernziele je Thema,
  schwierige Themen, Tests im Runner mit Note, beste Serie, häufige Fehler und die zehn besten Läufe. Jedes Thema lässt sich von dort direkt
  üben.
- **Ohne Druck:** keine Tagesserien, keine Zufallsbelohnungen, nichts läuft ab, keine Push-Nachrichten. Nach etwa 20 Minuten
  am Stück gibt es einen Hinweis auf eine Pause. Die Begründungen mit Quellen stehen in [docs/LERNDESIGN.md](docs/LERNDESIGN.md).

### Oberfläche

- **Glas:** Karten, Leisten und Blätter sind durchscheinend, mit geschliffener Kante und Licht, das der Bewegung folgt. Unter
  **Einstellungen → Glasflächen** gibt es auch eine dichte Fassung. Auf schwachen Geräten und in Browsern ohne Unschärfe
  werden die Flächen von selbst dicht.
- **Übergänge:** Tiefer geht es durch die Scheibe hindurch, zurück auf demselben Weg. Die neue Seite ist sofort bedienbar,
  es gibt keine Wartezeit.
- **Start:** Beim Laden läuft die Figur schon durch die gewählte Welt, bei der richtigen Tageszeit. Antippen lässt sie
  springen. Der Balken zeigt die wirklichen Schritte, und wenn etwas nicht lädt, steht da, was hilft.

### Vokabeln

- Listen anlegen und Sprachen wählen. Vokabeln ansehen, bearbeiten und Seiten tauschen. Gelöschte Vokabeln und Listen lassen sich
  widerrufen, samt Lernstand.
- **Verblassende Wörter:** Lange nicht geübte Vokabeln vergilben in der Liste, unsichere ab 3 Tagen, sichere erst ab 35. Nach der
  nächsten Übung sind sie wieder frisch. „Auffrischen“ übt genau diese Wörter. Der Lernstand ändert sich dadurch nicht.
- Vokabeln eintippen, eine pro Zeile („Apple – Apfel“, „apple = Apfel“, Tab oder Punktlinie als Trenner).
- Foto aufnehmen oder Bilder hochladen.
- **Texterkennung:** übernommen aus dem Handschrift-Repository, siehe `src/ocr/handschrift/HERKUNFT.md`. Sie
  läuft auf dem Gerät, die Bilder verlassen es nicht.
  - Ablauf: Blatt zuschneiden, dann PaddleOCR PP-OCRv6. Tesseract dient als Ersatzweg.
  - Lernmaterial nutzt dieselbe Erkennung. PDFs mit Text liest PDF.js direkt, gescannte PDFs gehen durch die Texterkennung.
  - Danach steht jedes erkannte Paar in einer Prüfliste. Unsichere Paare sind markiert und lassen sich vor dem
    Speichern korrigieren oder abwählen.

### Daten und Offline

- Alles wird lokal im Browser gespeichert, in IndexedDB oder ersatzweise in localStorage. Spielstände aus
  früheren Versionen werden übernommen.
- Hochgeladene Seiten verlassen das Gerät nicht. Gespeichert werden nur der erkannte Text und die Fragen.
- Eine Sicherung lässt sich als Datei exportieren und auf einem anderen Gerät importieren. Lernkarten, Mindmaps, Ghosts,
  Lernreisen, Fehlerliste, Prüfungen und Notenschlüssel sind dabei. Der Import ergänzt nur: Münzen, Figuren, Rekorde,
  Prüfungen, Vokabeln und eigene Fragen beider Stände bleiben, bei Zahlen gilt der höhere Wert.
- Ist der Speicher voll oder gesperrt, sagt die App das und versucht es von selbst weiter. In zwei offenen Tabs gleicht sich
  der Stand ab.
- Vor dem ersten Start einer neuen Fassung des Speichers wird der alte Stand aufgehoben. Er lässt sich unter
  **Einstellungen → Daten** herunterladen.
- Beschädigte Einträge werden beiseitegelegt, nicht gelöscht. Der Rest lädt normal, und die Startseite sagt Bescheid.
- Nach dem ersten Besuch startet die App auch ohne Netz (Service Worker), einschließlich PDF und Texterkennung,
  sobald die Modelle einmal geladen sind. Antwortet der Server nicht, öffnet sich nach vier Sekunden die gespeicherte Fassung. Die
  App lässt sich zum Home-Bildschirm hinzufügen.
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
- Prüfungsmodus mit und ohne Zeitlimit, Notenschlüssel, mündliche Prüfung schriftlich und mit nachgestellter Spracherkennung,
  Quiz mit Serie, Erklärungen und Fehlerliste, jeweils auch nach dem Neuladen
- Power-ups, Schild, Serien, zweite Chance, Fokus-Modus, Zeitlupe, Figuren, Laufspuren, Trophäenraum und Bestenliste
- Tunnel hinein und hinaus Bild für Bild, in niedrigster und höchster Grafikstufe
- Alle Fächer und Spielmodi bis zur Auswertung, Überlegungszeit, Duell am selben Gerät und über einen Link
- Lernmaterial: Foto und PDF hochladen, echte Texterkennung, Abdeckung, Fragen ändern, Test zusammenstellen, damit spielen, auch
  ohne Netz
- Schwierige Dateien: gescannte, gemischte und geschützte PDFs, gedrehte und unscharfe Fotos, leere und beschädigte Dateien, alte
  Zeichensätze, doppelte Seiten; dazu Vorschau, Abbruch und Speichern erst nach der Bestätigung
- Wege: Material, Tests und Ergebnisse finden, Suche und Filter bei vielen Einträgen, richtige Rückwege
- Ausfälle: voller Speicher, zwei offene Tabs, fehlende Fragenpakete, ein Server, der nicht antwortet
- Hörmodus: Ton der eingebauten Stimme am Ausgang gemessen, Gerätestimme, ohne Netz, ganz ohne Stimme, kleine Bildschirme
- Licht nach Uhrzeit, Schnee und Regen
- Ghosts, Hammer und Kisten, Kamera und Zeitlupe, Lernreise, Eiswürfel-Timer, beschädigte und alte Spielstände
- Lesbarkeit der Tore, Bildschirmgrößen vom kleinen Handy bis zum Computer
- Ton erst nach der ersten Berührung, Klänge aller Aktionen, Lautstärke, Ton und Musik an und aus
- Grafikstufen umschalten, alle acht Figuren, Verlust der 3D-Grafik, ältere Browser
- Vokabeln verwalten und Foto-Import mit echter Texterkennung
- Lernkarten drehen, bewerten und schreiben; Mindmap aus Text, mit Fingern bearbeiten, sichern, drucken, daraus Karten und Fragen
- Reaktionen der Spielwelt: gleicher Lauf mit und ohne, nichts über der Strecke, Grafikspeicher bleibt gleich
- Wissensstadt an der Strecke und als Seite, Wort-Tore, Rückspulen, Textstelle, verblassende Wörter, Reisepass und Wochenrückblick
- Startwelt, Fehlerwege, Seitenwechsel ohne leeres Bild, reduzierte Bewegung, Ersatz ohne Unschärfe
- Speicherung, Start ohne Netz, neue Version, Desktop- und Dunkelansicht

Mit `--monat=0` läuft alles im verschneiten Januar statt im Juni, mit `--wetter=regen` alles im Regen.
Er besteht aus neunundzwanzig unabhängigen Teilen, von denen bis zu drei gleichzeitig laufen (`tests/e2e/run.mjs`).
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
| `src/lernen/` | Fächer, Themen und Aufgaben, Auswahl nach Lernstand, eigenes Material: Text → Gliederung und Lerninhalte (`gliederung.ts`, `inhalte.ts`) → Fragen (`fragen.ts`, `formen.ts`, `ablenker.ts`) → Prüfung und Abdeckung (`guete.ts`, `abdeckung.ts`) → Test (`test.ts`) |
| `src/karten/` | Lernkarten: Stapel aus vorhandenen Inhalten, eigene Stapel, Durchgang |
| `src/mindmap/` | Mindmaps: Text → Baum, Anordnung, Zeichnung, Bild und PDF, Karten und Fragen aus Knoten |
| `src/pruefung/` | Prüfungsmodus und mündliche Prüfung: Aufgaben (`aufgaben.ts`, `offen.ts`, `vorrat.ts`), Ablauf (`versuch.ts`, `muendlich.ts`), Notenschlüssel (`schluessel.ts`) |
| `src/modi/` | Spielmodi: Regeln je Runde (`plan.ts`), Prüfung, Duell, Abenteuer, Schätze, Welten, Ghosts |
| `src/reise/` | Lernreise: Orte, Länder, Fortschritt (`reise.ts`), Globus und Karte (`weltbild.ts`), Kartendaten (`daten/`) |
| `src/timer/` | Eiswürfel-Timer: Zeitrechnung (`timer.ts`) und das schmelzende Eis (`eis.ts`) |
| `src/vocab/` | Vokabellisten, Speicher (`store.ts`, `ablage.ts`), Trophäen, Ablenker, Eingabe-Parser, Wiederholung, Sprachen |
| `src/ocr/` | Texterkennung: `handschrift/` (übernommen), `scan.ts` (Ablauf), `vocab-extract.ts` (Zeilen → Vokabelpaare), `lesen.ts` (Zeilen → Fließtext), `dateien.ts` (Dateiart, Zeichensätze), `ausrichtung.ts` (gedrehte Seiten), `pdf.ts`, `seite.ts` (PDF-Text oder Texterkennung) |
| `src/ui/` | Oberfläche (Preact); Aussehen, Glas und Übergänge in `design/` |
| `scripts/` | `prepare-ocr-assets.mjs`: Erkennungsmodelle bereitstellen |
| `stimme/` | Werkstatt: hat die Aufnahmen der eingebauten Stimme erzeugt (nur für die Entwicklung) |
| `grafik/` | Werkstatt: erzeugt Texturen, Figuren, Porträts und die Weltkarte (nur für die Entwicklung) |
| `docs/` | `LERNDESIGN.md`: Forschung und Designentscheidungen |
| `tests/` | `unit/` (Vitest), `e2e/` (Playwright), `fixtures/` (echte Ausgaben der Texterkennung) |

## Lizenzen

- three.js: MIT
- Preact: MIT
- meshoptimizer: MIT
- ONNX Runtime Web: MIT
- PP-OCRv6 (PaddleOCR): Apache-2.0
- tesseract.js und Tesseract: Apache-2.0
- PDF.js: Apache-2.0
- Schriften Inter und Gabarito: SIL OFL 1.1
- Weltkarte: Natural Earth, gemeinfrei
- Eingebaute Stimme: erzeugt mit Piper aus einer Stimme auf Grundlage des CSTR VCTK Corpus (Yamagishi, Veaux, MacDonald),
  CC BY 4.0, einzelne Wörter mit der gemeinfreien Stimme „cori“, siehe [stimme/README.md](stimme/README.md)

Details stehen in der App unter **Einstellungen → Lizenzen** und nach dem Build in `ocr/LIZENZEN.txt`.
