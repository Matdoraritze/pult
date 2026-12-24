// Aufgaben für den Geografie-Runner.
import type { Level, Task, TaskSource } from '../typen';
import { readSheet, taskId } from '../zettel';

type Continent = 'Europa' | 'Asien' | 'Afrika' | 'Nordamerika' | 'Südamerika' | 'Ozeanien';

/** Land, Hauptstadt, Erdteil, Stufe, naheliegende falsche Städte. */
const COUNTRIES: readonly (readonly [string, string, Continent, Level, string?])[] = [
  ['Deutschland', 'Berlin', 'Europa', 1, 'München,Hamburg,Frankfurt'],
  ['Frankreich', 'Paris', 'Europa', 1, 'Lyon,Marseille'],
  ['Spanien', 'Madrid', 'Europa', 1, 'Barcelona,Sevilla'],
  ['Italien', 'Rom', 'Europa', 1, 'Mailand,Venedig'],
  ['Portugal', 'Lissabon', 'Europa', 1, 'Porto,Faro'],
  ['Österreich', 'Wien', 'Europa', 1, 'Salzburg,Graz'],
  ['Schweiz', 'Bern', 'Europa', 1, 'Zürich,Genf'],
  ['Polen', 'Warschau', 'Europa', 1, 'Krakau,Danzig'],
  ['Tschechien', 'Prag', 'Europa', 1, 'Brünn,Pilsen'],
  ['Niederlande', 'Amsterdam', 'Europa', 1, 'Den Haag,Rotterdam'],
  ['Belgien', 'Brüssel', 'Europa', 1, 'Antwerpen,Brügge'],
  ['Luxemburg', 'Luxemburg', 'Europa', 3],
  ['Dänemark', 'Kopenhagen', 'Europa', 1, 'Aarhus,Odense'],
  ['Schweden', 'Stockholm', 'Europa', 1, 'Göteborg,Malmö'],
  ['Norwegen', 'Oslo', 'Europa', 1, 'Bergen,Trondheim'],
  ['Finnland', 'Helsinki', 'Europa', 1, 'Tampere,Turku'],
  ['Island', 'Reykjavík', 'Europa', 2, 'Akureyri,Tórshavn'],
  ['Irland', 'Dublin', 'Europa', 1, 'Belfast,Cork'],
  ['Vereinigtes Königreich', 'London', 'Europa', 1, 'Manchester,Edinburgh'],
  ['Griechenland', 'Athen', 'Europa', 1, 'Thessaloniki,Korinth'],
  ['Ungarn', 'Budapest', 'Europa', 1, 'Bukarest,Debrecen'],
  ['Rumänien', 'Bukarest', 'Europa', 2, 'Budapest,Klausenburg'],
  ['Bulgarien', 'Sofia', 'Europa', 2, 'Warna,Plowdiw'],
  ['Kroatien', 'Zagreb', 'Europa', 2, 'Split,Dubrovnik'],
  ['Slowenien', 'Ljubljana', 'Europa', 2, 'Maribor,Bratislava'],
  ['Slowakei', 'Bratislava', 'Europa', 2, 'Ljubljana,Košice'],
  ['Serbien', 'Belgrad', 'Europa', 2, 'Novi Sad,Zagreb'],
  ['Bosnien und Herzegowina', 'Sarajevo', 'Europa', 3, 'Mostar,Skopje'],
  ['Albanien', 'Tirana', 'Europa', 3, 'Skopje,Durrës'],
  ['Nordmazedonien', 'Skopje', 'Europa', 3, 'Tirana,Sofia'],
  ['Montenegro', 'Podgorica', 'Europa', 3, 'Pristina,Sarajevo'],
  ['Estland', 'Tallinn', 'Europa', 2, 'Riga,Tartu'],
  ['Lettland', 'Riga', 'Europa', 2, 'Tallinn,Vilnius'],
  ['Litauen', 'Vilnius', 'Europa', 2, 'Riga,Kaunas'],
  ['Ukraine', 'Kyjiw', 'Europa', 1, 'Odessa,Lwiw'],
  ['Belarus', 'Minsk', 'Europa', 2, 'Brest,Vilnius'],
  ['Moldau', 'Chișinău', 'Europa', 3, 'Bukarest,Odessa'],
  ['Russland', 'Moskau', 'Europa', 1, 'Sankt Petersburg,Kasan'],
  ['Malta', 'Valletta', 'Europa', 3, 'Nikosia,Palermo'],
  ['Zypern', 'Nikosia', 'Europa', 3, 'Valletta,Limassol'],
  ['Türkei', 'Ankara', 'Asien', 1, 'Istanbul,Izmir'],
  ['Georgien', 'Tiflis', 'Asien', 3, 'Eriwan,Baku'],
  ['Armenien', 'Eriwan', 'Asien', 3, 'Tiflis,Baku'],
  ['Libanon', 'Beirut', 'Asien', 2, 'Damaskus,Amman'],
  ['Syrien', 'Damaskus', 'Asien', 2, 'Aleppo,Beirut'],
  ['Jordanien', 'Amman', 'Asien', 3, 'Beirut,Riad'],
  ['Irak', 'Bagdad', 'Asien', 2, 'Teheran,Basra'],
  ['Iran', 'Teheran', 'Asien', 2, 'Bagdad,Isfahan'],
  ['Saudi-Arabien', 'Riad', 'Asien', 2, 'Mekka,Dschidda'],
  ['Vereinigte Arabische Emirate', 'Abu Dhabi', 'Asien', 2, 'Dubai,Doha'],
  ['Katar', 'Doha', 'Asien', 2, 'Dubai,Maskat'],
  ['Afghanistan', 'Kabul', 'Asien', 2, 'Islamabad,Teheran'],
  ['Pakistan', 'Islamabad', 'Asien', 2, 'Karatschi,Lahore'],
  ['Indien', 'Neu-Delhi', 'Asien', 1, 'Mumbai,Kalkutta'],
  ['Nepal', 'Kathmandu', 'Asien', 2, 'Neu-Delhi,Lhasa'],
  ['Bangladesch', 'Dhaka', 'Asien', 3, 'Kalkutta,Kathmandu'],
  ['China', 'Peking', 'Asien', 1, 'Shanghai,Hongkong'],
  ['Mongolei', 'Ulan Bator', 'Asien', 2, 'Peking,Astana'],
  ['Japan', 'Tokio', 'Asien', 1, 'Kyoto,Osaka'],
  ['Südkorea', 'Seoul', 'Asien', 1, 'Busan,Pjöngjang'],
  ['Nordkorea', 'Pjöngjang', 'Asien', 2, 'Seoul,Busan'],
  ['Thailand', 'Bangkok', 'Asien', 1, 'Phuket,Hanoi'],
  ['Vietnam', 'Hanoi', 'Asien', 2, 'Ho-Chi-Minh-Stadt,Bangkok'],
  ['Kambodscha', 'Phnom Penh', 'Asien', 3, 'Hanoi,Vientiane'],
  ['Malaysia', 'Kuala Lumpur', 'Asien', 2, 'Singapur,Jakarta'],
  ['Philippinen', 'Manila', 'Asien', 2, 'Jakarta,Cebu'],
  ['Kasachstan', 'Astana', 'Asien', 3, 'Almaty,Taschkent'],
  ['Ägypten', 'Kairo', 'Afrika', 1, 'Alexandria,Luxor'],
  ['Marokko', 'Rabat', 'Afrika', 2, 'Casablanca,Marrakesch'],
  ['Algerien', 'Algier', 'Afrika', 2, 'Tunis,Oran'],
  ['Tunesien', 'Tunis', 'Afrika', 2, 'Algier,Sousse'],
  ['Libyen', 'Tripolis', 'Afrika', 3, 'Bengasi,Tunis'],
  ['Sudan', 'Khartum', 'Afrika', 3, 'Kairo,Dschuba'],
  ['Äthiopien', 'Addis Abeba', 'Afrika', 2, 'Nairobi,Asmara'],
  ['Kenia', 'Nairobi', 'Afrika', 1, 'Mombasa,Kampala'],
  ['Tansania', 'Dodoma', 'Afrika', 3, 'Daressalam,Nairobi'],
  ['Uganda', 'Kampala', 'Afrika', 3, 'Nairobi,Kigali'],
  ['Ruanda', 'Kigali', 'Afrika', 3, 'Kampala,Bujumbura'],
  ['Nigeria', 'Abuja', 'Afrika', 2, 'Lagos,Accra'],
  ['Ghana', 'Accra', 'Afrika', 2, 'Abuja,Lomé'],
  ['Senegal', 'Dakar', 'Afrika', 2, 'Bamako,Rabat'],
  ['Kamerun', 'Yaoundé', 'Afrika', 3, 'Douala,Libreville'],
  ['Namibia', 'Windhoek', 'Afrika', 2, 'Swakopmund,Kapstadt'],
  ['Madagaskar', 'Antananarivo', 'Afrika', 3, 'Maputo,Harare'],
  ['Angola', 'Luanda', 'Afrika', 3, 'Kinshasa,Windhoek'],
  ['Kanada', 'Ottawa', 'Nordamerika', 1, 'Toronto,Montreal'],
  ['USA', 'Washington, D.C.', 'Nordamerika', 1, 'New York,Los Angeles'],
  ['Mexiko', 'Mexiko-Stadt', 'Nordamerika', 1, 'Cancún,Guadalajara'],
  ['Kuba', 'Havanna', 'Nordamerika', 1, 'Kingston,Santiago'],
  ['Jamaika', 'Kingston', 'Nordamerika', 2, 'Havanna,Nassau'],
  ['Guatemala', 'Guatemala-Stadt', 'Nordamerika', 3, 'Managua,San José'],
  ['Costa Rica', 'San José', 'Nordamerika', 3, 'San Juan,Managua'],
  ['Panama', 'Panama-Stadt', 'Nordamerika', 2, 'San José,Bogotá'],
  ['Brasilien', 'Brasília', 'Südamerika', 1, 'Rio de Janeiro,São Paulo'],
  ['Argentinien', 'Buenos Aires', 'Südamerika', 1, 'Córdoba,Montevideo'],
  ['Chile', 'Santiago de Chile', 'Südamerika', 2, 'Valparaíso,Lima'],
  ['Peru', 'Lima', 'Südamerika', 1, 'Cusco,Quito'],
  ['Kolumbien', 'Bogotá', 'Südamerika', 2, 'Medellín,Caracas'],
  ['Venezuela', 'Caracas', 'Südamerika', 2, 'Bogotá,Maracaibo'],
  ['Ecuador', 'Quito', 'Südamerika', 2, 'Guayaquil,Lima'],
  ['Uruguay', 'Montevideo', 'Südamerika', 2, 'Asunción,Buenos Aires'],
  ['Paraguay', 'Asunción', 'Südamerika', 3, 'Montevideo,Sucre'],
  ['Bolivien', 'Sucre', 'Südamerika', 3, 'La Paz,Cusco'],
  ['Australien', 'Canberra', 'Ozeanien', 1, 'Sydney,Melbourne'],
  ['Neuseeland', 'Wellington', 'Ozeanien', 2, 'Auckland,Christchurch'],
  ['Fidschi', 'Suva', 'Ozeanien', 3, 'Apia,Honiara'],
  ['Papua-Neuguinea', 'Port Moresby', 'Ozeanien', 3, 'Suva,Honiara'],
];

/** Länder mit Artikel */
const GENITIVE: Record<string, string> = {
  Schweiz: 'der Schweiz',
  Slowakei: 'der Slowakei',
  Ukraine: 'der Ukraine',
  Türkei: 'der Türkei',
  Mongolei: 'der Mongolei',
  USA: 'der USA',
  Philippinen: 'der Philippinen',
  'Vereinigtes Königreich': 'des Vereinigten Königreichs',
  'Vereinigte Arabische Emirate': 'der Vereinigten Arabischen Emirate',
  Libanon: 'des Libanon',
  Irak: 'des Irak',
  Iran: 'des Iran',
  Sudan: 'des Sudan',
  Niederlande: 'der Niederlande',
};
const PLACE: Record<string, string> = { USA: 'Die USA liegen', Philippinen: 'Die Philippinen liegen', 'Vereinigte Arabische Emirate': 'Die Vereinigten Arabischen Emirate liegen', Mongolei: 'Die Mongolei liegt', Libanon: 'Der Libanon liegt', Irak: 'Der Irak liegt', Iran: 'Der Iran liegt', Sudan: 'Der Sudan liegt' };

function capitals(): Task[] {
  const topic = 'geo.hauptstaedte';
  const out: Task[] = [];
  for (const [land, city, continent, level, traps] of COUNTRIES) {
    const like = COUNTRIES.filter((c) => c[0] !== land && Math.abs(c[3] - level) <= 1);
    const same = like.filter((c) => c[2] === continent);
    // Ozeanien hat nur wenige Länder in der Liste: mit Nachbarn aus Asien auffüllen
    const near = same.length >= 4 ? same : [...same, ...like.filter((c) => c[2] === 'Asien')];
    const explain = land === 'Bolivien' ? 'Sucre ist die Hauptstadt, in La Paz sitzt die Regierung.' : land === 'Niederlande' ? 'Amsterdam ist die Hauptstadt, in Den Haag sitzt die Regierung.' : `${city} ist die Hauptstadt ${GENITIVE[land] ?? `von ${land}`}.`;
    const wrongCity = [...(traps?.split(',') ?? []), ...near.map((c) => c[1])].filter((x) => x !== city);
    if (land !== city) {
      out.push({ id: taskId(topic, `stadt ${land}`, city), topic, level, caption: 'Wie heißt die Hauptstadt?', prompt: land, answer: city, wrong: [...new Set(wrongCity)].slice(0, 6), explain });
      // „Mexiko-Stadt“ verrät das Land schon: nur in der einen Richtung fragen
      if (!city.includes(land)) out.push({ id: taskId(topic, `land ${city}`, land), topic, level, caption: 'Hauptstadt von welchem Land?', prompt: city, answer: land, wrong: near.slice().sort((a, b) => Math.abs(a[0].length - land.length) - Math.abs(b[0].length - land.length)).slice(0, 7).map((c) => c[0]), explain });
    }
  }
  return out;
}

function continents(): Task[] {
  const topic = 'geo.kontinente';
  const all: Continent[] = ['Europa', 'Asien', 'Afrika', 'Nordamerika', 'Südamerika', 'Ozeanien'];
  // Länder auf zwei Erdteilen eignen sich nicht als eindeutige Frage
  const unclear = new Set(['Russland', 'Türkei', 'Georgien', 'Armenien', 'Zypern', 'Kasachstan', 'Ägypten']);
  return COUNTRIES.filter((c) => !unclear.has(c[0]) && c[2] !== 'Europa').map(([land, , continent, level]) => ({
    id: taskId(topic, `erdteil ${land}`, continent),
    topic,
    level,
    caption: 'Auf welchem Erdteil liegt …',
    prompt: land,
    answer: continent,
    wrong: all.filter((c) => c !== continent),
    explain: `${PLACE[land] ?? `${land} liegt`} in ${continent}.`,
  }));
}

const FLUESSE = readSheet(
  'geo.fluesse',
  'Flüsse, Berge und Meere',
  `
1 | Längster Fluss auf deutschem Gebiet | Rhein | Elbe ; Donau ; Weser | Rund 865 km des Rheins liegen in Deutschland.
1 | Welcher Fluss fließt durch Köln? | Rhein | Main ; Elbe ; Donau | Auch Basel, Mainz und Düsseldorf liegen am Rhein.
1 | Welcher Fluss fließt durch Hamburg? | Elbe | Weser ; Rhein ; Spree | Auch Dresden liegt an der Elbe.
1 | Welcher Fluss fließt durch Wien? | Donau | Rhein ; Inn ; Moldau | Die Donau berührt vier Hauptstädte.
1 | Welcher Fluss fließt durch Paris? | Seine | Loire ; Rhone ; Themse | Sie mündet in den Ärmelkanal.
1 | Welcher Fluss fließt durch London? | Themse | Seine ; Severn ; Shannon | Sie mündet in die Nordsee.
1 | Welcher Fluss fließt durch Kairo? | Nil | Niger ; Kongo ; Euphrat | Der Nil mündet ins Mittelmeer.
2 | Welcher Fluss fließt durch Prag? | Moldau | Donau ; Oder ; Elbe | Sie mündet in die Elbe.
2 | Welcher Fluss fließt durch Rom? | Tiber | Po ; Arno ; Etsch | Der Arno fließt durch Florenz.
2 | Welcher Fluss fließt durch Berlin? | Spree | Oder ; Saale ; Neiße | Sie mündet in Spandau in die Havel.
2 | Welcher Fluss fließt durch Würzburg und Schweinfurt? | Main | Neckar ; Lahn ; Mosel | Er mündet bei Mainz in den Rhein.
1 | Höchster Berg der Erde | Mount Everest | K2 ; Mont Blanc ; Kilimandscharo | Er ist rund 8 849 Meter hoch.
1 | Höchster Berg Deutschlands | Zugspitze | Watzmann ; Brocken ; Feldberg | Sie ist 2 962 Meter hoch.
1 | Höchster Berg der Alpen | Mont Blanc | Matterhorn ; Zugspitze ; Großglockner | Er liegt zwischen Frankreich und Italien.
1 | Höchster Berg Afrikas | Kilimandscharo | Mount Kenya ; Atlas ; Tafelberg | Er steht in Tansania.
2 | Höchster Berg Südamerikas | Aconcagua | Cotopaxi ; Chimborazo ; Fitz Roy | Er liegt in Argentinien.
2 | Höchster Berg Nordamerikas | Denali | Mount Rainier ; Popocatépetl ; Mount Logan | Er steht in Alaska.
1 | In welchem Gebirge liegt der Mount Everest? | Himalaya | Anden ; Alpen ; Ural | Es ist das höchste Gebirge der Erde.
1 | Längstes Gebirge der Erde (an Land) | Anden | Himalaya ; Rocky Mountains ; Alpen | Die Anden sind rund 7 000 km lang.
2 | Gebirge zwischen Spanien und Frankreich | Pyrenäen | Alpen ; Apennin ; Karpaten | Mittendrin liegt Andorra.
2 | Gebirge zwischen Europa und Asien | Ural | Kaukasus ; Altai ; Karpaten | Er verläuft durch Russland.
2 | Gebirge, das Italien durchzieht | Apennin | Pyrenäen ; Karpaten ; Dinariden | Er reicht vom Norden bis Kalabrien.
2 | Gebirge in Rumänien und der Slowakei | Karpaten | Alpen ; Pyrenäen ; Ural | Dort leben viele Braunbären.
2 | Wasserreichster Fluss der Erde | Amazonas | Nil ; Kongo ; Jangtse | Er führt rund ein Fünftel allen Flusswassers.
2 | Längster Fluss Asiens | Jangtsekiang | Mekong ; Ganges ; Gelber Fluss | Er ist rund 6 300 km lang.
2 | Längster Fluss Europas | Wolga | Donau ; Rhein ; Dnepr | Sie mündet ins Kaspische Meer.
2 | Welcher Fluss gilt in Indien als heilig? | Ganges | Indus ; Mekong ; Euphrat | Millionen Menschen baden darin.
2 | In welches Meer mündet die Donau? | Schwarzes Meer | Mittelmeer ; Nordsee ; Ostsee | Ihr Delta liegt in Rumänien und der Ukraine.
1 | In welches Meer mündet die Elbe? | Nordsee | Ostsee ; Mittelmeer ; Schwarzes Meer | Bei Cuxhaven.
2 | In welches Meer mündet die Oder? | Ostsee | Nordsee ; Schwarzes Meer ; Mittelmeer | Über das Stettiner Haff.
1 | Größter Ozean der Erde | Pazifik | Atlantik ; Indischer Ozean ; Nordpolarmeer | Er ist größer als alle Landflächen zusammen.
1 | Ozean zwischen Europa und Amerika | Atlantik | Pazifik ; Indischer Ozean ; Nordpolarmeer | Kolumbus überquerte ihn 1492.
2 | Größter See der Erde | Kaspisches Meer | Baikalsee ; Victoriasee ; Oberer See | Trotz seines Namens ist es ein See.
2 | Tiefster See der Erde | Baikalsee | Bodensee ; Totes Meer ; Gardasee | Er ist über 1 600 Meter tief.
2 | Größter See Deutschlands | Bodensee | Müritz ; Chiemsee ; Starnberger See | An ihm liegen auch die Schweiz und Österreich.
2 | Größter See Afrikas | Victoriasee | Tanganjikasee ; Tschadsee ; Malawisee | Er liegt in Tansania, Uganda und Kenia.
3 | Tiefste Stelle der Weltmeere | Marianengraben | Atlantischer Rücken ; Sundagraben ; Rotes Meer | Er ist rund 11 000 Meter tief.
3 | Zweithöchster Berg der Erde | K2 | Lhotse ; Makalu ; Nanga Parbat | Er liegt im Karakorum.
3 | Quellflüsse der Donau | Brigach und Breg | Werra und Fulda ; Spree und Havel ; Iller und Lech | „Brigach und Breg bringen die Donau zuweg.“
3 | Quellflüsse der Weser | Werra und Fulda | Brigach und Breg ; Saale und Unstrut ; Eder und Lahn | Sie vereinen sich in Hann. Münden.
3 | Welcher Fluss bildet den Grand Canyon? | Colorado | Missouri ; Rio Grande ; Yukon | Er grub sich über Millionen Jahre ein.
3 | Meerenge zwischen Europa und Afrika | Straße von Gibraltar | Bosporus ; Ärmelkanal ; Beringstraße | An der engsten Stelle sind es 14 km.
3 | Meerenge zwischen Asien und Nordamerika | Beringstraße | Bosporus ; Straße von Malakka ; Magellanstraße | Sie trennt Sibirien und Alaska.
3 | Meerenge bei Istanbul | Bosporus | Dardanellen ; Øresund ; Skagerrak | Sie trennt Europa und Asien.
`,
);

const KONTINENTE = readSheet(
  'geo.kontinente',
  'Kontinente und Regionen',
  `
1 | Größter Kontinent der Erde | Asien | Afrika ; Nordamerika ; Europa | Er nimmt fast ein Drittel der Landfläche ein.
1 | Kleinster Kontinent der Erde | Australien | Europa ; Antarktika ; Südamerika | Er ist zugleich ein Land.
1 | Welcher Kontinent liegt am Südpol? | Antarktika | Arktis ; Australien ; Südamerika | Die Arktis liegt am Nordpol und ist ein Meer.
1 | Wo leben die meisten Menschen? | Asien | Afrika ; Europa ; Nordamerika | Rund 60 % der Weltbevölkerung.
1 | Flächengrößtes Land der Erde | Russland | Kanada ; China ; USA | Es reicht über elf Zeitzonen.
2 | Zweitgrößtes Land der Erde nach Fläche | Kanada | China ; USA ; Brasilien | Es hat auch die längste Küste.
1 | Größte heiße Wüste der Erde | Sahara | Gobi ; Namib ; Atacama | Sie ist fast so groß wie die USA.
2 | Wüste in der Mongolei und China | Gobi | Sahara ; Kalahari ; Negev | Dort wird es im Winter bis −40 °C kalt.
2 | Trockenste Wüste der Erde | Atacama | Sahara ; Gobi ; Mojave | Sie liegt in Chile.
1 | Größter tropischer Regenwald | Amazonien | Kongobecken ; Borneo ; Taiga | Er liegt größtenteils in Brasilien.
1 | Größte Insel der Erde | Grönland | Madagaskar ; Borneo ; Island | Sie gehört politisch zu Dänemark.
2 | Zu welchem Staat gehört Grönland? | Dänemark | Norwegen ; Island ; Kanada | Es verwaltet sich weitgehend selbst.
2 | Kleinster Staat der Erde | Vatikanstadt | Monaco ; San Marino ; Malta | Er liegt mitten in Rom.
2 | Welches Land liegt auf zwei Kontinenten? | Türkei | Schweden ; Indien ; Polen | Ein kleiner Teil liegt in Europa.
2 | Halbinsel mit Spanien und Portugal | Iberische Halbinsel | Balkan ; Skandinavien ; Krim | Auch Andorra liegt dort.
2 | Region mit Norwegen, Schweden und Dänemark | Skandinavien | Baltikum ; Balkan ; Benelux | Finnland zählt zu den nordischen Ländern.
2 | Estland, Lettland und Litauen bilden das … | Baltikum | Benelux ; Balkan ; Skandinavien | Alle drei liegen an der Ostsee.
2 | Belgien, Niederlande und Luxemburg heißen … | Benelux | Baltikum ; Balkan ; Alpenländer | Der Name setzt sich aus den Anfangssilben zusammen.
3 | Ohne Küste: Welches Land ist ein Binnenstaat? | Ungarn | Kroatien ; Polen ; Rumänien | Es ist ganz von Land umgeben.
3 | Region am Südrand der Sahara | Sahelzone | Serengeti ; Maghreb ; Kongobecken | Dort breitet sich die Wüste aus.
3 | Marokko, Algerien und Tunesien bilden den … | Maghreb | Nahen Osten ; Sahel ; Levante | Das Wort bedeutet „Westen“.
3 | Kaltes Nadelwaldgebiet im Norden | Taiga | Tundra ; Savanne ; Steppe | Nördlich davon beginnt die Tundra.
3 | Baumloses Gebiet mit Dauerfrost | Tundra | Taiga ; Savanne ; Pampa | Nur Moose, Flechten und Zwergsträucher wachsen.
2 | Grasland mit einzelnen Bäumen in Afrika | Savanne | Tundra ; Taiga ; Regenwald | Dort leben Löwen und Elefanten.
3 | Grasland in Argentinien | Pampa | Prärie ; Savanne ; Puszta | Die Prärie liegt in Nordamerika.
3 | Bevölkerungsreichstes Land der Erde (seit 2023) | Indien | China ; USA ; Indonesien | Indien hat China knapp überholt.
3 | Bevölkerungsreichstes Land Afrikas | Nigeria | Ägypten ; Äthiopien ; Kenia | Dort leben über 200 Millionen Menschen.
`,
);

const STATES: readonly (readonly [string, string, Level])[] = [
  ['Bayern', 'München', 1],
  ['Baden-Württemberg', 'Stuttgart', 1],
  ['Nordrhein-Westfalen', 'Düsseldorf', 1],
  ['Hessen', 'Wiesbaden', 1],
  ['Rheinland-Pfalz', 'Mainz', 2],
  ['Saarland', 'Saarbrücken', 1],
  ['Niedersachsen', 'Hannover', 1],
  ['Schleswig-Holstein', 'Kiel', 2],
  ['Mecklenburg-Vorpommern', 'Schwerin', 2],
  ['Brandenburg', 'Potsdam', 1],
  ['Sachsen', 'Dresden', 1],
  ['Sachsen-Anhalt', 'Magdeburg', 2],
  ['Thüringen', 'Erfurt', 2],
];
const STATE_TRAPS: Record<string, string[]> = {
  Hessen: ['Frankfurt am Main', 'Kassel'],
  'Nordrhein-Westfalen': ['Köln', 'Dortmund'],
  'Mecklenburg-Vorpommern': ['Rostock', 'Stralsund'],
  Sachsen: ['Leipzig', 'Chemnitz'],
  'Sachsen-Anhalt': ['Halle', 'Dessau'],
  Bayern: ['Nürnberg', 'Augsburg'],
  Thüringen: ['Weimar', 'Jena'],
};

function germany(): Task[] {
  const topic = 'geo.deutschland';
  const out: Task[] = [];
  for (const [state, city, level] of STATES) {
    const others = STATES.filter((s) => s[0] !== state);
    const explain = `${city} ist die Landeshauptstadt von ${state}.`;
    out.push({ id: taskId(topic, `stadt ${state}`, city), topic, level, caption: 'Landeshauptstadt von …', prompt: state, answer: city, wrong: [...(STATE_TRAPS[state] ?? []), ...others.map((s) => s[1])].slice(0, 7), explain });
    out.push({ id: taskId(topic, `land ${city}`, state), topic, level, caption: 'Hauptstadt welches Bundeslands?', prompt: city, answer: state, wrong: others.map((s) => s[0]), explain });
  }
  return [
    ...out,
    ...readSheet(
      topic,
      'Deutschland',
      `
1 | Wie viele Bundesländer hat Deutschland? | 16 | 12 ; 14 ; 18 | Drei davon sind Stadtstaaten.
1 | Welches Bundesland ist das größte? | Bayern | Niedersachsen ; Sachsen ; Hessen | Es hat rund 70 500 km².
2 | Welches Bundesland hat die meisten Einwohner? | Nordrhein-Westfalen | Bayern ; Berlin ; Hessen | Rund 18 Millionen Menschen.
2 | Welches Bundesland ist das kleinste? | Bremen | Saarland ; Hamburg ; Berlin | Es besteht aus Bremen und Bremerhaven.
2 | Welche Stadt ist ein eigenes Bundesland? | Bremen | Köln ; München ; Leipzig | Stadtstaaten sind Berlin, Hamburg und Bremen.
1 | Wie viele Nachbarländer hat Deutschland? | neun | sieben ; acht ; zehn | Von Dänemark bis zur Schweiz.
2 | Welches Land grenzt an Sachsen und Bayern? | Tschechien | Slowakei ; Österreich ; Ungarn | Polen grenzt nur an Sachsen.
1 | Größte deutsche Insel | Rügen | Sylt ; Usedom ; Fehmarn | Bekannt sind ihre Kreidefelsen.
2 | An welchem Meer liegt Sylt? | Nordsee | Ostsee ; Mittelmeer ; Atlantik | Sylt gehört zu den Nordfriesischen Inseln.
2 | In welchem Gebirge steht der Brocken? | Harz | Eifel ; Rhön ; Schwarzwald | Er ist 1 141 Meter hoch.
2 | In welchem Gebirge steht der Feldberg (1 493 m)? | Schwarzwald | Harz ; Eifel ; Erzgebirge | Ein kleinerer Feldberg liegt im Taunus.
2 | Mittelgebirge mit alten Vulkanen und Maaren | Eifel | Harz ; Spessart ; Thüringer Wald | Maare sind mit Wasser gefüllte Vulkankrater.
3 | Gebirge an der Grenze zu Tschechien in Sachsen | Erzgebirge | Harz ; Rothaargebirge ; Vogelsberg | Es ist für Bergbau und Schnitzkunst bekannt.
2 | Größtes Industriegebiet Deutschlands | Ruhrgebiet | Lausitz ; Emsland ; Allgäu | Hier wurde lange Kohle gefördert.
2 | Größter deutscher Seehafen | Hamburg | Rostock ; Kiel ; Bremerhaven | Er liegt rund 100 km von der Nordsee entfernt.
3 | Heide zwischen Hamburg und Hannover | Lüneburger Heide | Wahner Heide ; Senne ; Schorfheide | Sie blüht im Spätsommer lila.
3 | Welcher Fluss bildet die Grenze zu Polen? | Oder | Elbe ; Spree ; Saale | Zusammen mit der Neiße.
`,
    ),
  ];
}

const KARTE = readSheet(
  'geo.karte',
  'Kartenwissen',
  `
1 | Welche Himmelsrichtung liegt auf Karten meist oben? | Norden | Süden ; Osten ; Westen | Darum sagt man „eingenordet“.
1 | Wo geht die Sonne auf? | im Osten | im Westen ; im Norden ; im Süden | Mittags steht sie im Süden, abends im Westen.
1 | Welche Himmelsrichtung liegt rechts auf der Karte? | Osten | Westen ; Süden ; Norden | „Nie ohne Seife waschen“: N, O, S, W.
1 | Was erklärt die Zeichen auf einer Karte? | Legende | Maßstab ; Register ; Gradnetz | Dort stehen Farben und Symbole.
1 | Was zeigt eine Windrose? | Himmelsrichtungen | Windstärke ; Höhen ; Entfernungen | Sie hilft beim Ausrichten der Karte.
1 | Welche Farbe haben Gewässer auf Karten? | Blau | Grün ; Braun ; Rot | Tiefland ist oft grün, Gebirge braun.
2 | Welche Farbe hat Tiefland auf physischen Karten? | Grün | Braun ; Blau ; Rot | Grün heißt hier „niedrig“, nicht „bewaldet“.
2 | 1 cm bei 1 : 100 000 sind in Wirklichkeit … | 1 km | 100 m ; 10 km ; 100 km | 100 000 cm sind 1 000 m.
2 | 1 cm bei 1 : 25 000 sind in Wirklichkeit … | 250 m | 25 m ; 2,5 km ; 25 km | 25 000 cm sind 250 m.
2 | 4 cm bei 1 : 50 000 sind in Wirklichkeit … | 2 km | 500 m ; 4 km ; 20 km | 1 cm sind 500 m.
3 | 2 cm bei 1 : 1 000 000 sind in Wirklichkeit … | 20 km | 2 km ; 200 km ; 10 km | 1 cm sind 10 km.
2 | Welcher Maßstab zeigt mehr Einzelheiten? | 1 : 10 000 | 1 : 100 000 ; 1 : 1 000 000 ; 1 : 50 000 | Je kleiner die Zahl, desto genauer die Karte.
1 | Linie, die die Erde in Nord und Süd teilt | Äquator | Nullmeridian ; Wendekreis ; Polarkreis | Er ist rund 40 000 km lang.
2 | Durch welchen Ort läuft der Nullmeridian? | Greenwich | Paris ; Berlin ; Rom | Greenwich ist ein Stadtteil von London.
2 | Wie heißen die Linien parallel zum Äquator? | Breitenkreise | Längengrade ; Meridiane ; Höhenlinien | Sie werden zu den Polen hin kürzer.
2 | Wie heißen die Linien von Pol zu Pol? | Meridiane | Breitenkreise ; Höhenlinien ; Isobaren | Sie geben die geografische Länge an.
2 | Wie viele Längengrade gibt es insgesamt? | 360 | 180 ; 90 ; 24 | 180 nach Osten und 180 nach Westen.
2 | Bis zu welchem Grad reichen die Breitenkreise? | 90 | 180 ; 360 ; 60 | Die Pole liegen bei 90° Nord und Süd.
2 | Verbinden Orte gleicher Höhe | Höhenlinien | Breitenkreise ; Isobaren ; Meridiane | Liegen sie eng, ist der Hang steil.
3 | Verbinden Orte gleichen Luftdrucks | Isobaren | Isothermen ; Höhenlinien ; Meridiane | Man findet sie auf der Wetterkarte.
3 | Verbinden Orte gleicher Temperatur | Isothermen | Isobaren ; Höhenlinien ; Isohyeten | Isohyeten zeigen gleichen Niederschlag.
2 | Karte mit Staaten und Grenzen | politische Karte | physische Karte ; Wetterkarte ; Klimakarte | Die physische Karte zeigt Berge und Flüsse.
3 | Was zeigt ein Klimadiagramm? | Temperatur und Niederschlag | Höhe und Tiefe ; Wind und Wellen ; Einwohner und Fläche | Für jeden Monat des Jahres.
2 | Gerät, das Satellitensignale zur Ortung nutzt | GPS-Empfänger | Kompass ; Barometer ; Sextant | Mindestens vier Satelliten sind nötig.
1 | Worauf zeigt die Kompassnadel? | Norden | Osten ; Mond ; Äquator | Sie richtet sich nach dem Erdmagnetfeld.
3 | Was ist an der Mercator-Karte verzerrt? | Flächen | Winkel ; Himmelsrichtungen ; Meridiane | Grönland wirkt viel zu groß.
`,
);

const ZUSAMMENHAENGE = readSheet(
  'geo.zusammenhaenge',
  'Geografische Zusammenhänge',
  `
1 | Warum gibt es Tag und Nacht? | Erde dreht sich um sich selbst | Erde umkreist die Sonne ; Mond verdeckt die Sonne ; Wolken ziehen auf | Eine Drehung dauert rund 24 Stunden.
1 | Warum gibt es Jahreszeiten? | Erdachse ist geneigt | Sonne wird kälter ; Mond zieht vorbei ; Erde steht still | Die Achse ist um rund 23,5° geneigt.
1 | Was verursacht Ebbe und Flut? | Anziehung des Mondes | Wind ; Erdbeben ; Flüsse | Auch die Sonne wirkt mit.
1 | Was tritt bei einem Vulkanausbruch aus? | Lava | Erdöl ; Salz ; Kalk | Unter der Erde heißt sie Magma.
2 | Wie heißt geschmolzenes Gestein im Erdinneren? | Magma | Lava ; Asche ; Basalt | Erst an der Oberfläche heißt es Lava.
2 | Was löst die meisten Erdbeben aus? | Bewegung der Erdplatten | Stürme ; Gezeiten ; Bergbau | Spannungen entladen sich ruckartig.
2 | Was löst ein Seebeben oft aus? | Tsunami | Hurrikan ; Ebbe ; Nordlicht | Die Welle wird erst an der Küste hoch.
2 | Wie entstand der Himalaya? | Zusammenstoß zweier Platten | Vulkanausbruch ; Meteorit ; Gletscher | Indien schiebt sich gegen Asien.
2 | Wo liegen viele aktive Vulkane? | am Pazifischen Feuerring | in Mitteleuropa ; in Australien ; in Sibirien | Dort stoßen mehrere Platten aneinander.
2 | Wie heißt die Theorie der wandernden Kontinente? | Plattentektonik | Evolution ; Urknall ; Relativität | Alfred Wegener schlug die Kontinentaldrift 1912 vor.
3 | Wie hieß der Urkontinent? | Pangäa | Eurasien ; Atlantis ; Ozeanien | Er zerbrach vor rund 200 Millionen Jahren.
2 | Warum ist es am Äquator so warm? | Sonne steht steil | näher an der Sonne ; viele Vulkane ; wenig Wind | Steile Strahlen verteilen sich auf weniger Fläche.
2 | Welche Strömung hält Europa mild? | Golfstrom | Humboldtstrom ; Labradorstrom ; Benguelastrom | Er bringt warmes Wasser aus der Karibik.
2 | Wie ändert sich die Temperatur mit der Höhe? | Sie sinkt | Sie steigt ; Sie bleibt gleich ; Sie schwankt stündlich | Rund 6 °C je 1 000 Meter.
2 | Welches Klima hat Deutschland? | gemäßigtes Klima | tropisches Klima ; Wüstenklima ; Polarklima | Mit vier deutlichen Jahreszeiten.
2 | Woran erkennt man Mittelmeerklima? | trockene Sommer, milde Winter | nasse Sommer ; Schnee im Juli ; Dauerfrost | Olivenbäume kommen damit gut zurecht.
2 | Welches Gas verstärkt den Treibhauseffekt besonders? | Kohlenstoffdioxid | Sauerstoff ; Stickstoff ; Argon | Es entsteht beim Verbrennen von Kohle, Öl und Gas.
2 | Was passiert, wenn Gletscher an Land schmelzen? | Meeresspiegel steigt | Meeresspiegel sinkt ; Ozeane gefrieren ; Tage werden kürzer | Auch erwärmtes Wasser dehnt sich aus.
2 | Wie heißt das Zusammenwachsen der Weltwirtschaft? | Globalisierung | Urbanisierung ; Erosion ; Migration | Waren, Geld und Daten reisen um die Welt.
2 | Menschen ziehen vom Land in die Stadt | Landflucht | Pendeln ; Tourismus ; Erosion | Die Städte wachsen dadurch.
3 | Wachstum der Städte und ihrer Einwohnerzahl | Urbanisierung | Globalisierung ; Desertifikation ; Rodung | Heute lebt über die Hälfte der Menschen in Städten.
3 | Fruchtbares Land wird zur Wüste | Desertifikation | Vergletscherung ; Urbanisierung ; Verlandung | Überweidung und Dürre treiben sie an.
2 | Abtragung von Boden durch Wasser und Wind | Erosion | Sedimentation ; Verdunstung ; Kondensation | So entstehen Täler und Schluchten.
3 | Wind, der im Sommer Regen nach Indien bringt | Monsun | Passat ; Föhn ; Mistral | Im Winter weht er trocken vom Land.
3 | Warmer, trockener Fallwind in den Alpen | Föhn | Monsun ; Mistral ; Bora | Er lässt Schnee schnell schmelzen.
2 | Welche Energie kommt aus der Erdwärme? | Geothermie | Windkraft ; Biomasse ; Kernkraft | Island heizt damit fast alle Häuser.
2 | Welcher Rohstoff ist erneuerbar? | Holz | Erdöl ; Kohle ; Erdgas | Fossile Rohstoffe brauchen Millionen Jahre.
3 | Bereich der Wirtschaft: Dienstleistungen | tertiärer Sektor | primärer Sektor ; sekundärer Sektor ; Exportsektor | Primär: Rohstoffe. Sekundär: Industrie.
3 | Kanal zwischen Mittelmeer und Rotem Meer | Suezkanal | Panamakanal ; Nord-Ostsee-Kanal ; Kanal von Korinth | Er spart Schiffen den Weg um Afrika.
3 | Kanal zwischen Atlantik und Pazifik | Panamakanal | Suezkanal ; Welland-Kanal ; Rhein-Main-Kanal | Er ist rund 80 km lang.
`,
);

export const GEO: readonly TaskSource[] = [
  { topic: 'geo.hauptstaedte', tasks: capitals() },
  { topic: 'geo.fluesse', tasks: FLUESSE },
  { topic: 'geo.kontinente', tasks: [...KONTINENTE, ...continents()] },
  { topic: 'geo.deutschland', tasks: germany() },
  { topic: 'geo.karte', tasks: KARTE },
  { topic: 'geo.zusammenhaenge', tasks: ZUSAMMENHAENGE },
];
