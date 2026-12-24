// Wortlisten für die Fragenerstellung: woran sich Personen und Orte erkennen lassen und womit fehlende
// falsche Antworten aufgefüllt werden. Der Vorrat liefert nur Ablenker – nie Fragen oder richtige Antworten.

export const TITLES =
  'König|Königin|Kaiser|Kaiserin|Zar|Zarin|Papst|Fürst|Fürstin|Herzog|Graf|General|Feldherr|Feldmarschall|Admiral|Präsident|US-Präsident|Reichspräsident|Bundespräsident|Reichskanzler|Bundeskanzler|Bundeskanzlerin|Kanzler|Ministerpräsident|Premierminister|Minister|Außenminister|Diktator|Pharao|Sultan|Mönch|Erzherzog|Thronfolger|Philosoph|Physiker|Physikerin|Chemiker|Chemikerin|Biologe|Naturforscher|Erfinder|Arzt|Seefahrer|Entdecker|Dichter|Kurfürst|Prinz|Prinzessin|Marschall';

export const FIRST_NAMES = new Set(
  (
    'Napoleon Otto Karl Friedrich Wilhelm Ludwig Maria Marie Adolf Winston Franklin Theodor Theodore Woodrow Abraham George Thomas John Josef Joseph Johann Johannes Martin Philipp Heinrich Konrad Willy Helmut Angela Ludwig Kurt Gustav Paul Franz Ferdinand Gavrilo Rosa Clara August Albert Anton Georg Hermann Hans Heinz Walter Walther Matthias ' +
    'Maximilien Georges Jean Jacques Jean-Jacques Jean-Paul Louis Olympe Camille Charles Charlotte Francois François Voltaire Robespierre Danton Marat Montesquieu Rousseau Denis Emmanuel Pierre Claude Antoine Germaine Simone ' +
    'Julius Gaius Marcus Augustus Nero Cicero Spartacus Hannibal Kleopatra Alexander Perikles Solon Sokrates Platon Aristoteles Archimedes Homer Konstantin Karl Otto Barbarossa Cäsar Caesar ' +
    'Christoph Christopher Vasco Ferdinand Hernán Hernando Francisco Amerigo Marco Galileo Nikolaus Isaac Leonardo Michelangelo Johannes Erasmus Ulrich Thomas Katharina Elisabeth Isabella Victoria Viktoria Sophie Anna Anne Hildegard Bertha Käthe ' +
    'Wladimir Lenin Josef Stalin Leo Leon Michail Boris Nikita Grigori Nikolai Peter Iwan Katharina Zar ' +
    'Benito Mussolini Hitler Bismarck Francisco Joseph Hermann Rudolf Erich Ernst Claus Hans Sophie Anne Oskar Kurt Erwin Dietrich Walter Erich Egon Martin Nelson Mahatma Mao Che Fidel Rosa Harry Richard Ronald Jimmy Bill Barack Margaret Ho Kemal Mustafa ' +
    'Gregor Charles Alfred Robert Louis Edward Rosalind James Francis Marie Pierre Dmitri Lothar Antoine Justus Fritz Otto Lise Alexander Carl Friedrich Ernest Niels Max Werner Wilhelm Emil Luther Kolumbus Amalie Ada Alan Konrad'
  ).split(' '),
);

const PLACE_LIST =
  'Deutschland Frankreich Preußen Österreich Ungarn Russland England Großbritannien Schottland Irland Italien Spanien Portugal Polen Belgien Niederlande Holland Schweiz Serbien Bosnien Griechenland Türkei Bulgarien Rumänien Dänemark Schweden Norwegen Finnland Tschechoslowakei Jugoslawien Sowjetunion Europa Amerika Afrika Asien Australien Indien China Japan Korea Vietnam Kuba Ägypten Mesopotamien Persien Karthago Gallien Germanien Nordamerika Südamerika Lateinamerika Kanada Mexiko Peru Brasilien Bayern Sachsen Hannover Hessen Baden Württemberg Schlesien Pommern Ostpreußen Rheinland Ruhrgebiet Elsass Lothringen Elsass-Lothringen ' +
  'Paris Versailles Berlin Wien Weimar Frankfurt Hamburg München Leipzig Dresden Köln Nürnberg Potsdam Königsberg Danzig Warschau Prag Budapest Sarajevo Belgrad Moskau Petersburg Stalingrad Leningrad London Rom Venedig Florenz Mailand Genua Madrid Lissabon Sevilla Athen Sparta Troja Konstantinopel Byzanz Istanbul Jerusalem Kairo Alexandria Karthago Babylon Washington Philadelphia Boston Dallas Hiroshima Nagasaki Tokio Peking Verdun Waterloo Jena Auerstedt Austerlitz Moskau Elba Korsika Ajaccio Compiègne Wittenberg Worms Augsburg Münster Osnabrück Aachen Magdeburg Mainz Trier Speyer Erfurt Jalta Teheran Casablanca Normandie Auschwitz Dachau Buchenwald Theresienstadt Genf Brüssel Ypern Tannenberg Sedan Eisenach Bonn Marathon Salamis Helena Kreta Sizilien Reims Avignon Varennes Orléans Marseille Lyon Toulon Trafalgar Borodino Leipzig Kiel Wilhelmshaven Amiens Somme Marne';
export const PLACES = new Set(PLACE_LIST.split(' '));

export const PLACE_POOL = ['Paris', 'Wien', 'Berlin', 'London', 'Rom', 'Moskau', 'Frankfurt', 'Madrid', 'Prag', 'Versailles'];
export const PERSON_POOL = ['Klemens von Metternich', 'Friedrich der Große', 'Maria Theresia', 'Karl der Große', 'Martin Luther', 'Ludwig XIV.', 'Friedrich Ebert', 'Wilhelm II.', 'Katharina die Große', 'Winston Churchill'];
/** Ablenker für „Wer war …?“ */
export const PERSON_ROLES = [
  'ein Seefahrer und Entdecker',
  'ein berühmter Baumeister',
  'ein Erfinder',
  'ein Dichter',
  'ein General im Dreißigjährigen Krieg',
  'ein Maler der Renaissance',
  'ein Papst im Mittelalter',
  'ein Kaufmann aus Venedig',
];
export const ROLE_POOL = [
  'ein Seefahrer und Entdecker',
  'ein bekannter Erfinder',
  'eine Hafenstadt am Mittelmeer',
  'ein Friedensvertrag',
  'ein Bündnis mehrerer Staaten',
  'eine Handelsroute',
  'ein Gesetzbuch',
  'ein Philosoph der Antike',
  'eine Schlacht im Mittelalter',
  'eine Zeitung des Bürgertums',
];
export const TERM_POOL = ['Monarchie', 'Republik', 'Feudalismus', 'Absolutismus', 'Imperialismus', 'Verfassung', 'Reformation', 'Industrialisierung', 'Kolonie', 'Parlament', 'Aufklärung', 'Zunft'];
export const CAUSE_POOL = [
  'Weil eine lange Friedenszeit begann',
  'Weil es keine Steuern mehr gab',
  'Weil alle Staaten einverstanden waren',
  'Weil die Bevölkerung auswanderte',
  'Wegen eines Erdbebens',
  'Wegen einer neuen Handelsroute',
  'Wegen guter Ernten',
  'Um neue Straßen zu bauen',
  'Um den Handel zu verbieten',
  'Um einen Feiertag einzuführen',
  'Ein friedlicher Vertrag',
  'Überfluss an Nahrung',
  'Gleiche Rechte für alle',
  'Ein milder Winter',
];
export const EFFECT_POOL = [
  'Zu einem langen Stillstand',
  'Zu sinkenden Preisen für alle',
  'Zur Gründung einer neuen Hauptstadt',
  'Zu einem Verbot des Handels',
  'Dass sich nichts veränderte',
  'Dass alle Grenzen verschwanden',
  'Dass die Steuern abgeschafft wurden',
  'Eine lange Zeit ohne Veränderungen',
  'Den Bau vieler Schlösser',
  'Eine große Auswanderung nach Asien',
  'Die Abschaffung aller Schulen',
];
