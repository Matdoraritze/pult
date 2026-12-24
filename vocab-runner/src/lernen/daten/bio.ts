// Aufgaben für den Biologie-Runner.
import type { TaskSource } from '../typen';
import { readSheet } from '../zettel';

const ZELLE = readSheet(
  'bio.zelle',
  'Welcher Zellbestandteil ist gemeint?',
  `
1 | Steuert die Zelle und enthält das Erbgut | Zellkern | Zellwand ; Vakuole ; Ribosom | Im Zellkern liegt die DNA.
1 | Kraftwerk der Zelle | Mitochondrium | Chloroplast ; Zellkern ; Vakuole | Hier läuft die Zellatmung ab.
1 | Hier findet die Fotosynthese statt | Chloroplast | Mitochondrium ; Zellkern ; Ribosom | Chloroplasten enthalten das grüne Chlorophyll.
1 | Gibt der Pflanzenzelle feste Form | Zellwand | Zellmembran ; Zellplasma ; Zellkern | Tierzellen haben keine Zellwand.
1 | Dünne Hülle, die Stoffe kontrolliert durchlässt | Zellmembran | Zellwand ; Zellkern ; Vakuole | Alle Zellen haben eine Zellmembran.
1 | Mit Zellsaft gefüllter Raum in Pflanzenzellen | Vakuole | Ribosom ; Zellkern ; Chloroplast | Sie speichert Wasser und Stoffe.
1 | Zähflüssige Grundsubstanz der Zelle | Zellplasma | Zellsaft ; Blutplasma ; Chlorophyll | Darin liegen die Zellorganellen.
2 | Stellt Proteine her | Ribosom | Vakuole ; Lysosom ; Zellwand | Ribosomen übersetzen den Bauplan der RNA.
2 | Verdaut Abfallstoffe in der Zelle | Lysosom | Ribosom ; Zellkern ; Chloroplast | Lysosomen enthalten Verdauungsenzyme.
2 | Verpackt und verschickt Proteine | Golgi-Apparat | Zellwand ; Vakuole ; Zellkern | Er heißt nach dem Forscher Camillo Golgi.
3 | Netz aus Membranen, das Stoffe transportiert | Endoplasmatisches Retikulum | Golgi-Apparat ; Zellwand ; Zytoskelett | Mit Ribosomen besetzt heißt es raues ER.
3 | Stützgerüst aus Proteinfäden | Zytoskelett | Zellwand ; Golgi-Apparat ; Vakuole | Es gibt der Zelle Form und bewegt sie.
# Zellen
1 | Was hat eine Tierzelle nicht? | Zellwand | Zellkern ; Zellmembran ; Mitochondrien | Auch Chloroplasten fehlen ihr.
1 | Womit kann man Zellen sehen? | Mikroskop | Fernglas ; Stethoskop ; Teleskop | Die meisten Zellen sind unter 0,1 mm groß.
1 | Welcher Stoff macht Blätter grün? | Chlorophyll | Cellulose ; Hämoglobin ; Stärke | Er fängt das Licht für die Fotosynthese ein.
2 | Welche Lebewesen haben keinen Zellkern? | Bakterien | Pilze ; Pflanzen ; Tiere | Ihre DNA liegt frei im Plasma.
2 | Woraus bestehen pflanzliche Zellwände vor allem? | Cellulose | Stärke ; Eiweiß ; Fett | Cellulose ist auch der Grundstoff von Papier.
2 | Wie heißt die Teilung von Körperzellen? | Mitose | Meiose ; Osmose ; Symbiose | Es entstehen zwei erbgleiche Zellen.
3 | Wie heißt die Zellteilung für Keimzellen? | Meiose | Mitose ; Osmose ; Knospung | Der Chromosomensatz wird halbiert.
2 | Was entsteht bei der Zellatmung? | CO₂ und Wasser | Sauerstoff ; Traubenzucker ; Stärke | Dabei wird Energie frei.
3 | Wie heißt der Energieträger der Zelle? | ATP | DNA ; RNA ; CO₂ | ATP steht für Adenosintriphosphat.
2 | Verband gleichartiger Zellen mit gleicher Aufgabe | Gewebe | Organ ; Organismus ; Kolonie | Mehrere Gewebe bilden ein Organ.
3 | Wasser wandert durch eine halbdurchlässige Membran | Osmose | Mitose ; Diffusion von Gas ; Fotosynthese | Darum platzen Kirschen im Regen.
3 | Wie heißen Zellen mit Zellkern? | Eukaryoten | Prokaryoten ; Viren ; Archaeen | Bakterien sind Prokaryoten.
2 | Wer prägte 1665 den Begriff „Zelle“? | Robert Hooke | Charles Darwin ; Louis Pasteur ; Gregor Mendel | Er sah Kork unter dem Mikroskop.
`,
);

const ORGANE = readSheet(
  'bio.organe',
  'Welches Organ ist gemeint?',
  `
1 | Pumpt das Blut durch den Körper | Herz | Lunge ; Leber ; Niere | Es schlägt etwa 100 000-mal am Tag.
1 | Nimmt Sauerstoff aus der Luft auf | Lunge | Herz ; Magen ; Milz | Der Austausch geschieht in den Lungenbläschen.
1 | Filtert das Blut und bildet Harn | Niere | Leber ; Milz ; Blase | Der Mensch hat zwei Nieren.
1 | Sammelt den Harn | Harnblase | Gallenblase ; Niere ; Darm | Sie fasst rund einen halben Liter.
1 | Zersetzt Nahrung mit Säure | Magen | Dünndarm ; Leber ; Speiseröhre | Magensäure enthält Salzsäure.
1 | Nimmt die meisten Nährstoffe auf | Dünndarm | Dickdarm ; Magen ; Speiseröhre | Zotten vergrößern seine Oberfläche.
1 | Entzieht dem Nahrungsrest Wasser | Dickdarm | Dünndarm ; Magen ; Blase | Danach folgt der Enddarm.
1 | Größtes Organ des Menschen | Haut | Leber ; Lunge ; Gehirn | Sie misst fast zwei Quadratmeter.
1 | Steuert Denken und Bewegung | Gehirn | Rückenmark ; Herz ; Schilddrüse | Es braucht ein Fünftel unserer Energie.
2 | Entgiftet das Blut und bildet Galle | Leber | Niere ; Milz ; Bauchspeicheldrüse | Sie ist die größte Drüse des Körpers.
2 | Bildet Insulin | Bauchspeicheldrüse | Leber ; Schilddrüse ; Milz | Insulin senkt den Blutzucker.
2 | Speichert die Galle | Gallenblase | Harnblase ; Leber ; Milz | Galle hilft bei der Fettverdauung.
2 | Baut alte rote Blutzellen ab | Milz | Niere ; Magen ; Lunge | Sie gehört auch zum Immunsystem.
2 | Steuert mit Hormonen den Stoffwechsel | Schilddrüse | Speicheldrüse ; Milz ; Gallenblase | Dafür braucht sie Iod.
2 | Leitet Reize zwischen Gehirn und Körper | Rückenmark | Speiseröhre ; Aorta ; Zwerchfell | Es liegt geschützt in der Wirbelsäule.
2 | Wichtigster Atemmuskel | Zwerchfell | Bizeps ; Herzmuskel ; Bauchdecke | Beim Einatmen senkt es sich.
3 | Bildet das Hormon Adrenalin | Nebenniere | Schilddrüse ; Niere ; Hypophyse | Adrenalin macht bei Gefahr leistungsfähig.
3 | Oberste Hormondrüse im Gehirn | Hypophyse | Kleinhirn ; Schilddrüse ; Nebenniere | Sie heißt auch Hirnanhangsdrüse.
3 | Koordiniert Gleichgewicht und Bewegung | Kleinhirn | Großhirn ; Hirnstamm ; Hypophyse | Es liegt hinten unter dem Großhirn.
3 | Lässt Abwehrzellen reifen | Thymus | Milz ; Leber ; Blinddarm | Dort reifen die T-Zellen.
`,
);

const KOERPER = readSheet(
  'bio.koerper',
  'Körper und Prozesse',
  `
1 | Wie viele Herzkammern hat der Mensch? | zwei | drei ; vier ; eine | Dazu kommen zwei Vorhöfe.
1 | Welche Blutzellen tragen Sauerstoff? | rote Blutzellen | weiße Blutzellen ; Blutplättchen ; Nervenzellen | Ihr Farbstoff heißt Hämoglobin.
1 | Welche Blutzellen wehren Erreger ab? | weiße Blutzellen | rote Blutzellen ; Blutplättchen ; Muskelzellen | Sie gehören zum Immunsystem.
1 | Was schließt Wunden? | Blutplättchen | rote Blutzellen ; Speichel ; Hormone | Sie lassen das Blut gerinnen.
1 | Wohin fließt Blut in Arterien? | vom Herzen weg | zum Herzen hin ; nur zur Lunge ; nur ins Gehirn | Venen führen zum Herzen zurück.
1 | Wohin fließt Blut in Venen? | zum Herzen hin | vom Herzen weg ; nur in die Beine ; in den Magen | Venenklappen verhindern den Rückfluss.
1 | Wo beginnt die Verdauung? | im Mund | im Magen ; im Darm ; in der Leber | Speichel spaltet schon Stärke.
1 | Welches Gas geben wir beim Ausatmen ab? | Kohlenstoffdioxid | Wasserstoff ; Helium ; Ozon | Es entsteht bei der Zellatmung.
1 | Wie viele Knochen hat ein Erwachsener etwa? | 206 | 106 ; 306 ; 512 | Babys haben mehr, manche wachsen zusammen.
1 | Welches Vitamin bildet die Haut im Sonnenlicht? | Vitamin D | Vitamin C ; Vitamin A ; Vitamin K | Es stärkt die Knochen.
2 | Wie heißt der größte Knochen des Menschen? | Oberschenkelknochen | Schienbein ; Oberarmknochen ; Becken | Er trägt das ganze Körpergewicht.
2 | Wie heißen die feinsten Blutgefäße? | Kapillaren | Arterien ; Venen ; Aorta | Hier findet der Stoffaustausch statt.
2 | Wie heißt die größte Arterie? | Aorta | Hohlvene ; Pfortader ; Kapillare | Sie entspringt der linken Herzkammer.
2 | Wo tauscht die Lunge Gase aus? | Lungenbläschen | Luftröhre ; Bronchien ; Zwerchfell | Es gibt rund 300 Millionen davon.
2 | Wie heißt der Gegenspieler des Bizeps? | Trizeps | Quadrizeps ; Wadenmuskel ; Zwerchfell | Der Bizeps beugt, der Trizeps streckt.
2 | Welcher Nährstoff liefert schnell Energie? | Kohlenhydrate | Vitamine ; Mineralstoffe ; Wasser | Zum Beispiel aus Brot und Nudeln.
2 | Welcher Nährstoff baut Muskeln auf? | Eiweiß | Zucker ; Ballaststoffe ; Wasser | Er steckt in Bohnen, Milch und Fisch.
2 | Welcher Teil des Auges regelt den Lichteinfall? | Pupille | Netzhaut ; Linse ; Hornhaut | Die Iris macht sie enger oder weiter.
2 | Wo liegen die Sehzellen? | Netzhaut | Hornhaut ; Linse ; Pupille | Es gibt Stäbchen und Zapfen.
2 | Womit hören wir? | Hörschnecke | Bogengänge ; Netzhaut ; Riechzellen | Sie liegt im Innenohr.
2 | Wo sitzt der Gleichgewichtssinn? | im Innenohr | im Auge ; in der Nase ; im Rückenmark | Die Bogengänge melden Drehungen.
3 | Welche Sehzellen erkennen Farben? | Zapfen | Stäbchen ; Linsenzellen ; Hornzellen | Merke: Zapfen für Farbe.
3 | Wie heißt die Verbindung zwischen Nervenzellen? | Synapse | Axon ; Dendrit ; Myelin | Botenstoffe überbrücken den Spalt.
3 | Wie heißt der lange Fortsatz einer Nervenzelle? | Axon | Dendrit ; Synapse ; Zellkern | Er leitet Signale weiter.
3 | Welcher Stoff in roten Blutzellen bindet Sauerstoff? | Hämoglobin | Insulin ; Adrenalin ; Keratin | Er enthält Eisen.
2 | Welches Hormon senkt den Blutzucker? | Insulin | Glukagon ; Adrenalin ; Testosteron | Glukagon hebt ihn an.
3 | Welche Stoffe spalten die Nahrung? | Enzyme | Hormone ; Vitamine ; Antikörper | Amylase spaltet zum Beispiel Stärke.
3 | Welche Moleküle markieren Krankheitserreger? | Antikörper | Antibiotika ; Enzyme ; Hormone | Sie passen wie ein Schlüssel zum Antigen.
2 | Welche Impfung liefert abgeschwächte Erreger? | aktive Impfung | passive Impfung ; Heilimpfung ; Antibiotikum | Der Körper bildet selbst Antikörper.
3 | Welche Blutgruppe gilt als Universalspender? | 0 negativ | AB positiv ; A positiv ; B negativ | AB positiv kann alle empfangen.
`,
);

const PFLANZEN = readSheet(
  'bio.pflanzen',
  'Pflanzen und Ökologie',
  `
1 | Was braucht eine Pflanze für die Fotosynthese? | Licht, CO₂ und Wasser | Sauerstoff und Zucker ; nur Erde ; Dunkelheit | Daraus macht sie Zucker und Sauerstoff.
1 | Welches Gas entsteht bei der Fotosynthese? | Sauerstoff | Kohlenstoffdioxid ; Stickstoff ; Methan | Ohne Pflanzen gäbe es kaum Sauerstoff.
1 | Welcher Pflanzenteil nimmt Wasser auf? | Wurzel | Blüte ; Blatt ; Frucht | Feine Wurzelhaare vergrößern die Oberfläche.
1 | Welcher Teil lockt Insekten an? | Blütenblätter | Wurzeln ; Stängel ; Keimblätter | Farbe und Duft weisen den Weg.
1 | Wie heißt die Übertragung von Pollen? | Bestäubung | Befruchtung ; Keimung ; Verdunstung | Danach kann die Befruchtung folgen.
1 | Wie heißen Lebewesen am Anfang jeder Nahrungskette? | Erzeuger | Zersetzer ; Pflanzenfresser ; Fleischfresser | Das sind vor allem grüne Pflanzen.
1 | Wie heißt ein Tier, das nur Pflanzen frisst? | Pflanzenfresser | Fleischfresser ; Allesfresser ; Zersetzer | Rehe und Hasen sind Beispiele.
2 | Wie heißen männliche Blütenorgane? | Staubblätter | Fruchtblätter ; Kelchblätter ; Kronblätter | Sie bilden den Pollen.
2 | Woraus entwickelt sich die Frucht? | Fruchtknoten | Staubblatt ; Kelchblatt ; Wurzel | Darin liegen die Samenanlagen.
2 | Durch welche Öffnungen atmen Blätter? | Spaltöffnungen | Wurzelhaare ; Leitbündel ; Staubbeutel | Sie sitzen meist auf der Blattunterseite.
2 | Wer baut tote Pflanzen und Tiere ab? | Zersetzer | Erzeuger ; Verbraucher ; Räuber | Pilze und Bakterien gehören dazu.
2 | Zusammenleben zum Vorteil beider Arten | Symbiose | Parasitismus ; Konkurrenz ; Räuber-Beute | Zum Beispiel Biene und Blüte.
2 | Eine Art lebt auf Kosten einer anderen | Parasitismus | Symbiose ; Konkurrenz ; Fotosynthese | Zecken sind Parasiten.
2 | Alle Lebewesen eines Gebiets | Biozönose | Biotop ; Population ; Biosphäre | Zusammen mit dem Biotop: Ökosystem.
2 | Der Lebensraum selbst | Biotop | Biozönose ; Population ; Nische | Zum Beispiel ein Teich.
2 | Lebensraum und Lebewesen zusammen | Ökosystem | Biotop ; Population ; Organismus | Wald und See sind Ökosysteme.
2 | In welcher Form speichern Pflanzen Zucker? | Stärke | Fett ; Eiweiß ; Chlorophyll | Kartoffeln bestehen zu einem Teil daraus.
3 | Wie heißt Wasserabgabe über die Blätter? | Transpiration | Assimilation ; Osmose ; Respiration | Sie zieht Wasser aus der Wurzel nach.
3 | Welches Gewebe leitet Wasser nach oben? | Xylem | Phloem ; Epidermis ; Kambium | Das Phloem leitet Zucker.
3 | Welche Bakterien binden Luftstickstoff? | Knöllchenbakterien | Milchsäurebakterien ; Kolibakterien ; Essigsäurebakterien | Sie leben an Wurzeln von Bohnen und Klee.
2 | Welche Pflanzen haben nackte Samen? | Nadelbäume | Laubbäume ; Gräser ; Rosen | Man nennt sie Nacktsamer.
1 | Woran erkennt man das Alter eines Baums? | Jahresringe | Blattzahl ; Rindenfarbe ; Wurzellänge | Jedes Jahr kommt ein Ring dazu.
3 | Wie viel Energie erreicht die nächste Stufe der Nahrungskette? | rund 10 % | rund 50 % ; rund 90 % ; 100 % | Der Rest geht vor allem als Wärme verloren.
3 | Lebewesen, die saubere oder schmutzige Luft anzeigen | Zeigerarten | Neophyten ; Parasiten ; Zersetzer | Viele Flechten wachsen nur bei sauberer Luft.
2 | Tier- oder Pflanzenarten, die neu eingewandert sind | Neobiota | Fossilien ; Zeigerarten ; Biotope | Die Waschbären in Europa zählen dazu.
`,
);

const GENETIK = readSheet(
  'bio.genetik',
  'Genetik und Evolution',
  `
1 | Wo steht der Bauplan des Körpers? | in der DNA | im Blutplasma ; in Vitaminen ; im Fett | DNA liegt vor allem im Zellkern.
1 | Welche Form hat die DNA? | Doppelhelix | Kugel ; Ring aus Eiweiß ; Würfel | Sie sieht aus wie eine verdrehte Leiter.
2 | Wie viele Chromosomen hat eine Körperzelle des Menschen? | 46 | 23 ; 48 ; 64 | Es sind 23 Paare.
2 | Wie viele Chromosomen hat eine Eizelle? | 23 | 46 ; 12 ; 92 | Bei der Befruchtung werden es wieder 46.
2 | Welche Geschlechtschromosomen hat eine Frau meist? | XX | XY ; YY ; XO | Männer haben meist XY.
2 | Abschnitt der DNA mit einer Erbinformation | Gen | Zelle ; Enzym ; Protein | Der Mensch hat rund 20 000 davon.
2 | Wer entdeckte Vererbungsregeln an Erbsen? | Gregor Mendel | Charles Darwin ; Robert Koch ; Louis Pasteur | Er war Mönch in Brünn.
2 | Zufällige Veränderung im Erbgut | Mutation | Selektion ; Meiose ; Isolation | Sie liefert neue Varianten.
2 | Merkmal, das sich durchsetzt | dominant | rezessiv ; neutral ; intermediär | Rezessive Merkmale treten zurück.
2 | Merkmal, das zurücktritt | rezessiv | dominant ; aktiv ; konstant | Es zeigt sich nur bei zwei gleichen Anlagen.
2 | Von wem stammt die Theorie der natürlichen Auslese? | Charles Darwin | Gregor Mendel ; Isaac Newton ; Carl von Linné | Er veröffentlichte sie 1859.
2 | Besser angepasste Lebewesen überleben eher | Selektion | Mutation ; Isolation ; Kreuzung | Man nennt sie auch natürliche Auslese.
1 | Versteinerte Reste früherer Lebewesen | Fossilien | Mineralien ; Kristalle ; Sedimente | Sie belegen die Evolution.
1 | Mit wem ist der Mensch am engsten verwandt? | Schimpanse | Gorilla ; Pavian ; Delfin | Rund 99 % der DNA stimmen überein.
2 | Von welchen Tieren stammen die Vögel ab? | Dinosaurier | Fledermäuse ; Flugfische ; Krokodile | Archaeopteryx zeigt Merkmale von beiden.
3 | Welche Base paart mit Adenin? | Thymin | Guanin ; Cytosin | Guanin paart mit Cytosin.
3 | Welche Base paart mit Cytosin? | Guanin | Adenin ; Thymin ; Uracil | Adenin paart mit Thymin.
3 | Erbanlagen eines Lebewesens | Genotyp | Phänotyp ; Karyotyp ; Archetyp | Der Phänotyp ist das Erscheinungsbild.
3 | Sichtbares Erscheinungsbild | Phänotyp | Genotyp ; Allel ; Genom | Umwelt und Gene formen ihn gemeinsam.
3 | Verschiedene Formen eines Gens | Allele | Chromosomen ; Isotope ; Proteine | Zum Beispiel für blaue oder braune Augen.
3 | Umschreiben der DNA in RNA | Transkription | Translation ; Replikation ; Mutation | Danach folgt die Translation.
3 | Übersetzen der RNA in Eiweiß | Translation | Transkription ; Replikation ; Selektion | Das geschieht an den Ribosomen.
3 | Verdoppeln der DNA | Replikation | Translation ; Transkription ; Mutation | Vor jeder Zellteilung nötig.
3 | Gleicher Bauplan, andere Funktion | Homologie | Analogie ; Symbiose ; Mimikry | Menschenarm und Walflosse sind homolog.
3 | Ähnliche Funktion, anderer Ursprung | Analogie | Homologie ; Mutation ; Isolation | Vogelflügel und Insektenflügel sind analog.
2 | Rückgebildetes Organ ohne wichtige Aufgabe | Rudiment | Fossil ; Allel ; Organell | Das Steißbein ist so ein Rest.
`,
);

const TIERE = readSheet(
  'bio.tiere',
  'Zu welcher Tierklasse gehört …',
  `
1 | Delfin | Säugetiere | Fische ; Reptilien ; Amphibien | Er atmet mit Lungen und säugt seine Jungen.
1 | Frosch | Amphibien | Reptilien ; Fische ; Insekten | Als Kaulquappe atmet er mit Kiemen.
1 | Schlange | Reptilien | Amphibien ; Säugetiere ; Weichtiere | Reptilien haben eine Haut aus Hornschuppen.
1 | Pinguin | Vögel | Säugetiere ; Fische ; Reptilien | Er hat Federn und legt Eier.
1 | Fledermaus | Säugetiere | Vögel ; Insekten ; Reptilien | Sie ist das einzige Säugetier, das aktiv fliegt.
2 | Molch | Amphibien | Reptilien ; Fische ; Weichtiere | Er lebt im Wasser und an Land.
2 | Schildkröte | Reptilien | Amphibien ; Weichtiere ; Krebstiere | Sie legt Eier an Land.
2 | Schnabeltier | Säugetiere | Vögel ; Reptilien ; Amphibien | Es legt Eier und säugt trotzdem.
2 | Spinne | Spinnentiere | Insekten ; Krebstiere ; Weichtiere | Acht Beine statt sechs.
2 | Tintenfisch | Weichtiere | Fische ; Krebstiere ; Reptilien | Er ist mit den Schnecken verwandt.
2 | Seepferdchen | Fische | Säugetiere ; Krebstiere ; Reptilien | Es atmet mit Kiemen.
# Tiere
1 | Wie viele Beine hat ein Insekt? | sechs | acht ; vier ; zehn | Der Körper ist dreigeteilt.
1 | Wie viele Beine hat eine Spinne? | acht | sechs ; zehn ; vier | Spinnen sind keine Insekten.
1 | Womit atmen Fische? | Kiemen | Lungen ; Tracheen ; Haut | Kiemen nehmen Sauerstoff aus dem Wasser auf.
1 | Welches Tier ist das größte der Erde? | Blauwal | Elefant ; Walhai ; Giraffe | Er kann rund 30 Meter lang werden.
1 | Wie heißt der Winterschlaf-Meister mit Stacheln? | Igel | Dachs ; Marder ; Maulwurf | Er senkt Herzschlag und Temperatur.
1 | Welches Landtier ist das schnellste? | Gepard | Löwe ; Antilope ; Pferd | Er schafft rund 100 km/h.
2 | Womit atmen Insekten? | Tracheen | Lungen ; Kiemen ; Haut | Feine Röhren durchziehen den Körper.
2 | Tiere mit gleichbleibender Körpertemperatur | gleichwarm | wechselwarm ; kaltblütig ; winterstarr | Säugetiere und Vögel sind gleichwarm.
2 | Tiere, deren Temperatur sich der Umgebung anpasst | wechselwarm | gleichwarm ; warmblütig ; heißblütig | Zum Beispiel Eidechsen.
2 | Verwandlung von der Raupe zum Falter | Metamorphose | Häutung ; Mitose ; Mutation | Dazwischen liegt die Puppe.
2 | Welches Tier hat drei Herzen? | Krake | Hai ; Frosch ; Regenwurm | Zwei davon pumpen Blut durch die Kiemen.
2 | Wie orientieren sich Fledermäuse? | mit Ultraschall | mit Magnetsinn ; am Geruch ; mit Infrarot | Sie hören das Echo ihrer Rufe.
2 | Tiere mit Wirbelsäule | Wirbeltiere | Weichtiere ; Gliedertiere ; Hohltiere | Fische, Amphibien, Reptilien, Vögel, Säugetiere.
3 | Außenskelett der Insekten besteht aus … | Chitin | Keratin ; Knochen ; Kalk | Beim Wachsen müssen sie sich häuten.
3 | Woraus bestehen Haare, Federn und Krallen? | Keratin | Chitin ; Kalk ; Cellulose | Auch unsere Fingernägel bestehen daraus.
3 | Nachahmen einer gefährlichen Art | Mimikry | Mimese ; Symbiose ; Balz | Schwebfliegen sehen aus wie Wespen.
3 | Aussehen wie die Umgebung | Mimese | Mimikry ; Metamorphose ; Balz | Stabschrecken wirken wie Zweige.
3 | Tiere, die ihre Jungen im Beutel tragen | Beuteltiere | Nagetiere ; Kloakentiere ; Huftiere | Kängurus und Koalas zum Beispiel.
`,
);

export const BIO: readonly TaskSource[] = [
  { topic: 'bio.zelle', tasks: ZELLE },
  { topic: 'bio.organe', tasks: ORGANE },
  { topic: 'bio.koerper', tasks: KOERPER },
  { topic: 'bio.pflanzen', tasks: PFLANZEN },
  { topic: 'bio.genetik', tasks: GENETIK },
  { topic: 'bio.tiere', tasks: TIERE },
];
