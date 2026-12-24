// Städte der Lernreise. Eine Zeile je Ort, Neues einfach ergänzen (tests/unit/reise.test.ts prüft jede Zeile):
//   Ländercode | Name (* davor: Hauptstadt) | Breite | Länge | Zeitzone | Rang | kurzer Satz (darf fehlen)
// Rang 1 steht schon auf der ganzen Kugel, 2 und 3 erscheinen beim Heranholen, 4 erst ganz nah.
// Lage und Zeitzonen: Natural Earth (gemeinfrei).
export const ORTE = `
AD|*Andorra la Vella|42.5|1.52|Europe/Madrid|3
AE|*Abu Dhabi|24.47|54.37|Asia/Dubai|3|Große Moschee aus weißem Marmor
AE|Dubai|25.23|55.28|Asia/Dubai|1|Der Burj Khalifa ist 828 Meter hoch
AF|*Kabul|34.52|69.18|Asia/Kabul|2|Auf rund 1800 Metern im Hindukusch
AG|*Saint John’s|17.12|-61.85|America/Antigua|3
AL|*Tirana|41.33|19.82|Europe/Tirane|3
AM|*Jerewan|40.18|44.51|Asia/Yerevan|3|Mit Blick auf den Berg Ararat
AO|*Luanda|-8.84|13.23|Africa/Luanda|2
AR|*Buenos Aires|-34.6|-58.4|America/Argentina/Buenos_Aires|1|Heimat des Tango
AR|Córdoba|-31.4|-64.18|America/Argentina/Cordoba|4
AR|Ushuaia|-54.79|-68.31|America/Argentina/Ushuaia|2|Eine der südlichsten Städte der Welt
AT|*Wien|48.2|16.36|Europe/Vienna|2|Schloss Schönbrunn und Kaffeehäuser
AT|Graz|47.08|15.41|Europe/Vienna|4|Uhrturm auf dem Schlossberg
AT|Innsbruck|47.28|11.41|Europe/Vienna|4|Goldenes Dachl mitten in den Alpen
AT|Salzburg|47.81|13.04|Europe/Vienna|4|Geburtsort Mozarts
AU|*Canberra|-35.28|149.13|Australia/Sydney|3|Als Hauptstadt auf dem Reißbrett entworfen
AU|Adelaide|-34.93|138.6|Australia/Adelaide|4|Umgeben von einem Gürtel aus Parks
AU|Brisbane|-27.45|153.03|Australia/Brisbane|2|Hier liegt das älteste Koala-Schutzgebiet Australiens
AU|Cairns|-16.89|145.76|Australia/Brisbane|4|Ausgangspunkt zum Great Barrier Reef
AU|Darwin|-12.43|130.85|Australia/Darwin|2|Benannt nach dem Naturforscher Charles Darwin
AU|Melbourne|-37.82|144.97|Australia/Melbourne|2|Straßenbahnen, Kaffee und Tennis
AU|Perth|-31.95|115.84|Australia/Perth|1|Eine der abgelegensten Großstädte der Welt
AU|Sydney|-33.92|151.18|Australia/Sydney|1|Opernhaus und Harbour Bridge
AW|Oranjestad|12.53|-70.03|America/Curacao|4
AZ|*Baku|40.4|49.86|Asia/Baku|3|Am Kaspischen Meer, 28 Meter unter dem Meeresspiegel
BA|*Sarajevo|43.85|18.38|Europe/Sarajevo|3
BA|Mostar|43.35|17.82|Europe/Sarajevo|4|Berühmt für die Alte Brücke
BB|*Bridgetown|13.1|-59.62|Australia/Perth|3
BD|*Dhaka|23.73|90.41|Asia/Dhaka|2|Hauptstadt der Rikschas
BE|*Brüssel|50.84|4.33|Europe/Brussels|2|Sitz der EU-Kommission
BF|*Ouagadougou|12.37|-1.53|Africa/Ouagadougou|3
BG|*Sofia|42.69|23.31|Europe/Sofia|3
BH|*Manama|26.24|50.58|Asia/Bahrain|3
BI|*Gitega|-3.43|29.84|Africa/Bujumbura|3
BJ|*Porto-Novo|6.48|2.62|Africa/Porto-Novo|3
BM|Hamilton|32.29|-64.78|Atlantic/Bermuda|4
BN|*Bandar Seri Begawan|4.88|114.93|Asia/Brunei|3
BO|*Sucre|-19.04|-65.26|America/La_Paz|3|Hauptstadt laut Verfassung, regiert wird in La Paz
BO|La Paz|-16.5|-68.15|America/La_Paz|2|Seilbahnen statt U-Bahn, auf über 3600 Metern
BR|*Brasília|-15.78|-47.92|America/Sao_Paulo|2|Aus der Luft geformt wie ein Flugzeug
BR|Manaus|-3.1|-60.0|America/Manaus|2|Opernhaus mitten im Regenwald
BR|Recife|-8.07|-34.92|America/Recife|4
BR|Rio de Janeiro|-22.92|-43.23|America/Sao_Paulo|1|Zuckerhut, Copacabana und Karneval
BR|Salvador da Bahia|-12.97|-38.48|America/Bahia|4|Afrobrasilianische Kultur und Capoeira
BR|São Paulo|-23.56|-46.63|America/Sao_Paulo|2|Größte Stadt Südamerikas
BS|*Nassau|25.08|-77.35|America/Nassau|3
BT|*Thimphu|27.47|89.64|Asia/Thimphu|3|Eine Hauptstadt ohne Ampeln
BW|*Gaborone|-24.65|25.91|Africa/Gaborone|3
BY|*Minsk|53.9|27.56|Europe/Minsk|3
BZ|*Belmopan|17.25|-88.77|America/Belize|3
CA|*Ottawa|45.42|-75.7|America/Montreal|3|Im Winter läuft man auf dem Kanal Schlittschuh
CA|Calgary|51.08|-114.08|America/Edmonton|4|Tor zu den Rocky Mountains
CA|Montreal|45.5|-73.59|America/Montreal|2|Größte französischsprachige Stadt Kanadas
CA|Québec|46.84|-71.25|America/Montreal|4|Altstadt mit Stadtmauer
CA|Toronto|43.7|-79.42|America/Toronto|1|Der CN Tower ist 553 Meter hoch
CA|Vancouver|49.28|-123.12|America/Vancouver|1|Zwischen Pazifik und Bergen
CD|*Kinshasa|-4.33|15.31|Africa/Kinshasa|1|Größte französischsprachige Stadt der Welt
CF|*Bangui|4.37|18.56|Africa/Bangui|3
CG|*Brazzaville|-4.26|15.28|Africa/Brazzaville|3
CH|*Bern|46.92|7.47|Europe/Zurich|2|Altstadt in einer Schleife der Aare
CH|Basel|47.58|7.59|Europe/Zurich|4|Dreiländereck am Rhein
CH|Genf|46.21|6.14|Europe/Zurich|4|Europäischer Sitz der Vereinten Nationen
CH|Zürich|47.38|8.55|Europe/Zurich|4|Größte Stadt der Schweiz
CI|*Yamoussoukro|6.82|-5.28|Africa/Abidjan|3
CI|Abidjan|5.32|-4.04|Africa/Abidjan|2
CL|*Santiago de Chile|-33.45|-70.67|America/Sao_Paulo|1|Vor der Kulisse der Anden
CL|Punta Arenas|-53.16|-70.94|America/Santiago|4|Hafen an der Magellanstraße
CM|*Yaoundé|3.87|11.51|Africa/Douala|2
CN|*Peking|39.93|116.39|Asia/Harbin|1|Verbotene Stadt mit fast tausend Gebäuden
CN|Chengdu|30.67|104.07|Asia/Chongqing|2|Heimat der Großen Pandas
CN|Chongqing|29.57|106.59|Asia/Chongqing|4|Hier fährt eine Bahn durch ein Wohnhaus
CN|Guangzhou|23.15|113.32|Asia/Chongqing|4
CN|Shanghai|31.22|121.43|Asia/Shanghai|1|Größte Stadt Chinas
CN|Shenzhen|22.55|114.12|Asia/Chongqing|4
CN|Wuhan|30.58|114.27|Asia/Shanghai|4
CN|Xi’an|34.28|108.89|Asia/Chongqing|4|Hier fand man die Terrakotta-Armee
CO|*Bogotá|4.6|-74.09|America/Bogota|1|Auf über 2600 Metern in den Anden
CO|Cartagena|10.4|-75.52|America/Bogota|4|Koloniale Festungsstadt an der Karibik
CO|Medellín|6.28|-75.58|America/Bogota|4|Stadt des ewigen Frühlings
CR|*San José|9.94|-84.09|America/Bogota|2|Hauptstadt eines Landes ohne Armee
CU|*Havanna|23.13|-82.37|America/Havana|2|Oldtimer und bunte Kolonialhäuser
CV|*Praia|14.92|-23.52|Atlantic/Cape_Verde|3
CY|*Nikosia|35.17|33.37|Asia/Nicosia|3
CZ|*Prag|50.09|14.46|America/Chicago|2|Karlsbrücke und Burg
DE|*Berlin|52.52|13.4|Europe/Berlin|1|Brandenburger Tor und Museumsinsel
DE|Bremen|53.08|8.8|Europe/Berlin|4|Heimat der Stadtmusikanten
DE|Dresden|51.05|13.75|Europe/Berlin|4|Frauenkirche und Zwinger an der Elbe
DE|Düsseldorf|51.22|6.78|Europe/Berlin|4|Mode, Kunst und Rheinufer
DE|Frankfurt am Main|50.1|8.68|Europe/Berlin|4|Hochhäuser am Main und Goethes Geburtshaus
DE|Hamburg|53.55|10.0|Europe/Berlin|2|Speicherstadt und einer der größten Häfen Europas
DE|Hannover|52.37|9.72|Europe/Berlin|4|Barockgarten Herrenhausen
DE|Köln|50.93|6.95|Europe/Berlin|4|Der Dom hat 157 Meter hohe Türme
DE|Leipzig|51.34|12.41|Europe/Berlin|4|Hier leitete Bach den Thomanerchor
DE|München|48.13|11.57|Europe/Berlin|2|Englischer Garten, größer als der Central Park
DE|Nürnberg|49.45|11.08|Europe/Berlin|4|Kaiserburg und Albrecht-Dürer-Haus
DE|Stuttgart|48.78|9.2|Europe/Berlin|4|Stadt im Kessel zwischen Weinbergen
DJ|*Dschibuti|11.6|43.15|Africa/Djibouti|3
DK|*Kopenhagen|55.68|12.56|Europe/Copenhagen|2|Die kleine Meerjungfrau und viele Fahrräder
DM|*Roseau|15.3|-61.39|America/Dominica|3
DO|*Santo Domingo|18.47|-69.9|America/Bogota|2|Älteste von Europäern gegründete Stadt Amerikas
DZ|*Algier|36.77|3.05|Africa/Algiers|2|Weiße Stadt am Mittelmeer
EC|*Quito|-0.21|-78.5|America/Guayaquil|2|Nur wenige Kilometer vom Äquator
EC|Guayaquil|-2.22|-79.92|America/Guayaquil|4
EE|*Tallinn|59.43|24.73|Europe/Tallinn|3|Mittelalterliche Altstadt am Finnischen Meerbusen
EG|Alexandria|31.2|29.95|Africa/Cairo|4|Hier stand eine der größten Bibliotheken der Antike
EG|*Kairo|30.05|31.25|Africa/Cairo|1|Die Pyramiden von Gizeh liegen am Stadtrand
ER|*Asmara|15.33|38.93|Africa/Asmara|3
ES|*Madrid|40.4|-3.69|Europe/Madrid|1|Höchstgelegene Hauptstadt der EU
ES|Barcelona|41.39|2.18|Europe/Madrid|2|Gaudís Sagrada Família, begonnen 1882
ES|Málaga|36.72|-4.42|Europe/Madrid|4|Geburtsort Picassos
ES|Palma|39.57|2.65|Europe/Madrid|4|Hauptstadt der Balearen
ES|Sevilla|37.41|-5.98|Europe/Madrid|4|Heimat des Flamenco
ES|Valencia|39.49|-0.4|Europe/Madrid|4|Heimat der Paella
ET|*Addis Abeba|9.04|38.7|Africa/Addis_Ababa|1|Sitz der Afrikanischen Union, auf über 2300 Metern
FI|*Helsinki|60.18|24.93|Europe/Helsinki|2|Land der Saunen an der Ostsee
FI|Rovaniemi|66.5|25.72|Europe/Helsinki|4|Direkt am Polarkreis
FJ|*Suva|-18.13|178.44|Pacific/Fiji|2|Hauptstadt der Fidschi-Inseln
FK|Stanley|-51.7|-57.85|Atlantic/Stanley|4
FM|*Palikir|6.92|158.15|Pacific/Ponape|3
FO|*Tórshavn|62.03|-6.82|Atlantic/Faroe|3|Hauptstadt der Färöer mit Grasdächern
FR|*Paris|48.87|2.33|Europe/Paris|1|Der Eiffelturm war 1889 das höchste Bauwerk der Welt
FR|Bordeaux|44.85|-0.6|Europe/Paris|4|Berühmte Weinregion
FR|Lyon|45.77|4.83|Europe/Paris|4|Hauptstadt der französischen Küche
FR|Marseille|43.29|5.37|Europe/Paris|4|Älteste Stadt Frankreichs
FR|Nizza|43.72|7.26|Europe/Paris|4|Strandpromenade an der Côte d’Azur
FR|Straßburg|48.58|7.75|Europe/Paris|4|Sitz des Europäischen Parlaments
FR|Toulouse|43.62|1.45|Europe/Paris|4|Hier baut Airbus Flugzeuge
GA|*Libreville|0.39|9.46|Africa/Libreville|3
GB|*London|51.5|-0.12|Europe/London|1|Big Ben, Tower Bridge und die älteste U-Bahn der Welt
GB|Belfast|54.6|-5.96|Europe/London|4
GB|Cardiff|51.5|-3.23|Australia/Sydney|4
GB|Edinburgh|55.95|-3.22|Europe/London|4|Burg auf einem erloschenen Vulkan
GB|Manchester|53.5|-2.25|Europe/London|4|Hier begann die Industrialisierung
GD|*St. George’s|12.05|-61.74|America/Grenada|3
GE|*Tiflis|41.73|44.79|Asia/Tbilisi|3|Altstadt mit Schwefelbädern
GH|*Accra|5.55|-0.22|Africa/Accra|2|Hauptstadt Ghanas am Golf von Guinea
GI|Gibraltar|36.13|-5.38|Europe/Gibraltar|4
GL|*Nuuk|64.2|-51.73|America/Godthab|1|Hauptstadt der größten Insel der Welt
GM|*Banjul|13.45|-16.59|Africa/Banjul|3
GN|*Conakry|9.53|-13.68|Africa/Conakry|3
GQ|*Malabo|3.75|8.78|Africa/Malabo|3
GR|*Athen|37.99|23.73|Europe/Athens|2|Die Akropolis steht seit rund 2500 Jahren
GR|Thessaloniki|40.7|22.88|Europe/Athens|4|Hafenstadt mit Blick zum Olymp
GT|*Guatemala-Stadt|14.62|-90.53|America/Guatemala|2|Umgeben von Vulkanen
GU|Hagåtña|13.47|144.75|Pacific/Guam|4
GW|*Bissau|11.87|-15.6|Africa/Bissau|3
GY|*Georgetown|6.8|-58.17|America/Guyana|3
HK|Hongkong|22.31|114.18|Asia/Hong_Kong|2|Hochhäuser zwischen Hafen und Bergen
HN|*Tegucigalpa|14.1|-87.22|America/Tegucigalpa|3
HR|*Zagreb|45.8|16.0|Europe/Zagreb|3
HR|Split|43.52|16.47|Europe/Zagreb|4|Altstadt in einem römischen Kaiserpalast
HT|*Port-au-Prince|18.54|-72.34|America/Port-au-Prince|3
HU|*Budapest|47.5|19.08|Europe/Budapest|2|Thermalbäder auf beiden Seiten der Donau
ID|*Jakarta|-6.17|106.83|Asia/Jakarta|1|Größte Stadt Südostasiens
ID|Denpasar (Bali)|-8.65|115.22|Asia/Makassar|2|Größte Stadt der Insel Bali
ID|Surabaya|-7.25|112.75|Asia/Jakarta|4
IE|*Dublin|53.34|-6.25|Europe/Dublin|2|Das Book of Kells ist über 1200 Jahre alt
IL|*Jerusalem|31.78|35.21|Asia/Jerusalem|2|Heilige Stadt für drei Weltreligionen
IL|Tel Aviv|32.08|34.77|Asia/Jerusalem|4|Weiße Stadt mit Bauhaus-Häusern
IN|*Neu-Delhi|28.6|77.2|Asia/Kolkata|1|Regierungssitz Indiens mit breiten Alleen
IN|Agra|27.17|78.01|Asia/Kolkata|4|Hier steht das Taj Mahal
IN|Bengaluru|12.97|77.56|Asia/Kolkata|2|Indiens Zentrum für Computertechnik
IN|Chennai|13.09|80.28|Asia/Kolkata|2|Einer der längsten Stadtstrände der Welt
IN|Jaipur|26.92|75.81|Asia/Kolkata|4|Die rosarote Stadt
IN|Kalkutta|22.5|88.32|Asia/Kolkata|2|Literaturstadt am Hugli
IN|Mumbai|19.02|72.86|Asia/Kolkata|1|Heimat der Bollywood-Filme
IN|Varanasi|25.33|83.0|Asia/Kolkata|4|Heilige Stadt am Ganges
IQ|*Bagdad|33.34|44.39|Asia/Baghdad|2|Im Mittelalter ein Zentrum der Wissenschaft
IR|*Teheran|35.67|51.42|Asia/Tehran|1|Am Fuß des Elburs-Gebirges
IR|Isfahan|32.7|51.7|Asia/Tehran|4|Prachtvoller Königsplatz mit blauen Kuppeln
IS|*Reykjavík|64.15|-21.95|Atlantic/Reykjavik|1|Nördlichste Hauptstadt eines Staates
IS|Akureyri|65.67|-18.1|Atlantic/Reykjavik|4
IT|*Rom|41.9|12.48|Europe/Rome|1|Kolosseum und Forum Romanum
IT|Florenz|43.78|11.25|Europe/Rome|4|Wiege der Renaissance
IT|Mailand|45.47|9.2|Europe/Rome|2|Dom, Mode und Leonardos Abendmahl
IT|Neapel|40.84|14.24|Europe/Rome|4|Heimat der Pizza, gleich am Vesuv
IT|Palermo|38.13|13.35|Europe/Rome|4|Größte Stadt Siziliens
IT|Venedig|45.44|12.33|Europe/Rome|4|Über 100 Inseln, verbunden durch rund 400 Brücken
JM|*Kingston|17.98|-76.77|America/Jamaica|3|Heimat des Reggae
JO|*Amman|31.95|35.93|Asia/Amman|3|Von hier geht es zur Felsenstadt Petra
JP|*Tokio|35.69|139.75|Asia/Tokyo|1|Einer der größten Ballungsräume der Welt
JP|Fukuoka|33.6|130.41|Asia/Tokyo|4
JP|Hiroshima|34.39|132.44|Asia/Tokyo|4|Friedenspark zum Gedenken an 1945
JP|Kyoto|35.03|135.75|Asia/Tokyo|4|Über tausend Jahre lang Kaiserstadt
JP|Osaka|34.75|135.46|Asia/Tokyo|2|Japans Küche unter freiem Himmel
JP|Sapporo|43.08|141.34|Asia/Tokyo|2|Schneefest mit riesigen Eisfiguren
KE|*Nairobi|-1.28|36.81|Africa/Nairobi|1|Nationalpark mit Löwen direkt vor der Stadt
KE|Mombasa|-4.04|39.69|Africa/Nairobi|4|Alte Hafenstadt am Indischen Ozean
KG|*Bischkek|42.88|74.58|Asia/Bishkek|3
KH|*Phnom Penh|11.55|104.91|Asia/Phnom_Penh|3|Hauptstadt am Mekong
KI|*South Tarawa|1.34|173.02|Pacific/Tarawa|3
KM|*Moroni|-11.7|43.24|Indian/Comoro|3
KN|*Basseterre|17.3|-62.72|America/St_Kitts|3
KP|*Pjöngjang|39.02|125.75|Asia/Pyongyang|3|Hauptstadt Nordkoreas am Taedong
KR|*Seoul|37.57|127.0|Asia/Seoul|1|Paläste zwischen Hochhäusern
KR|Busan|35.1|129.01|Asia/Seoul|4|Größter Hafen Südkoreas
KW|*Kuwait-Stadt|29.37|47.98|Asia/Kuwait|3
KZ|*Astana|51.18|71.43|Asia/Qyzylorda|2|Junge Hauptstadt in der Steppe
KZ|Almaty|43.33|76.91|Asia/Almaty|4|Aus dieser Gegend stammt der Apfel
LA|*Vientiane|17.97|102.6|Asia/Vientiane|3
LB|*Beirut|33.87|35.51|Asia/Beirut|3|Seit rund 5000 Jahren bewohnt
LC|*Castries|14.0|-61.0|Europe/Paris|3
LI|*Vaduz|47.13|9.52|Europe/Vaduz|4
LK|*Sri Jayewardenepura Kotte|6.9|79.95|Asia/Colombo|3
LK|Colombo|6.93|79.86|America/Sao_Paulo|2|Größte Stadt Sri Lankas
LR|*Monrovia|6.31|-10.8|Africa/Monrovia|3
LS|*Maseru|-29.32|27.48|Africa/Maseru|3
LT|*Vilnius|54.68|25.32|Europe/Vilnius|3|Barocke Altstadt
LU|*Luxemburg|49.61|6.13|Europe/Luxembourg|3|Festungsstadt über tiefen Tälern
LV|*Riga|56.95|24.1|Europe/Riga|3|Jugendstilhäuser in ganzen Straßenzügen
LY|*Tripolis|32.89|13.18|Africa/Tripoli|2
MA|*Rabat|34.03|-6.84|Africa/Casablanca|3|Hauptstadt am Atlantik
MA|Casablanca|33.6|-7.62|Africa/Casablanca|1|Eine der größten Moscheen der Welt am Atlantik
MA|Marrakesch|31.63|-8.0|Africa/Casablanca|2|Gaukler und Garküchen auf dem Djemaa el Fna
MC|*Monaco|43.74|7.41|Europe/Monaco|4
MD|*Chișinău|47.01|28.86|Europe/Chisinau|3
ME|*Podgorica|42.47|19.27|Europe/Podgorica|3
MG|*Antananarivo|-18.91|47.51|Indian/Antananarivo|1|Auf Madagaskar leben Lemuren, die es sonst nirgends gibt
MH|*Majuro|7.1|171.38|Pacific/Majuro|3
MK|*Skopje|42.0|21.43|Europe/Skopje|3
ML|*Bamako|12.65|-8.0|Africa/Bamako|2
MM|*Naypyidaw|19.77|96.12|Asia/Rangoon|3
MM|Rangun|16.79|96.16|Asia/Rangoon|2|Goldene Shwedagon-Pagode
MN|*Ulaanbaatar|47.92|106.91|Asia/Ulaanbaatar|2|Kälteste Hauptstadt der Welt
MO|Macau|22.2|113.55|America/Fortaleza|4
MR|*Nouakchott|18.09|-15.98|Africa/Nouakchott|3
MT|*Valletta|35.9|14.51|Europe/Malta|3
MU|*Port Louis|-20.17|57.5|Indian/Mauritius|3|Hauptstadt der Insel Mauritius
MV|*Malé|4.17|73.5|Europe/Rome|3|Eine der am dichtesten bebauten Inseln der Welt
MW|*Lilongwe|-13.98|33.78|Africa/Blantyre|3
MX|*Mexiko-Stadt|19.44|-99.13|America/Mexico_City|1|Erbaut auf der Aztekenstadt Tenochtitlan
MX|Cancún|21.17|-86.83|America/Cancun|2|Karibikstrände und Maya-Stätten in der Nähe
MX|Guadalajara|20.67|-103.33|America/Mexico_City|4
MX|Monterrey|25.67|-100.33|America/Monterrey|4
MY|*Kuala Lumpur|3.17|101.7|Asia/Kuala_Lumpur|2|Die Petronas-Türme sind 452 Meter hoch
MY|George Town|5.41|100.33|Asia/Kuala_Lumpur|4
MZ|*Maputo|-25.95|32.59|Africa/Maputo|2
NA|*Windhoek|-22.57|17.08|Africa/Windhoek|2|Tor zur Wüste Namib
NC|Nouméa|-22.26|166.44|Pacific/Noumea|4
NE|*Niamey|13.52|2.11|Africa/Niamey|3
NG|*Abuja|9.09|7.53|Africa/Lagos|3
NG|Lagos|6.45|3.39|Europe/Athens|1|Eine der größten Städte Afrikas
NI|*Managua|12.15|-86.27|America/Managua|3
NL|*Amsterdam|52.35|4.91|Europe/Amsterdam|2|Über 100 Kilometer Grachten
NL|Rotterdam|51.92|4.48|Europe/Amsterdam|4|Größter Hafen Europas
NO|*Oslo|59.92|10.75|Europe/Oslo|2|Hier wird der Friedensnobelpreis verliehen
NO|Bergen|60.39|5.32|Europe/Oslo|4|Tor zu den Fjorden
NO|Tromsø|69.64|18.99|Europe/Oslo|2|Polarlichter im Winter, Mitternachtssonne im Sommer
NP|*Kathmandu|27.72|85.31|Asia/Kathmandu|2|Tor zum Himalaja
NP|Pokhara|28.26|83.97|Asia/Kathmandu|4|See mit Blick auf den Annapurna
NZ|*Wellington|-41.3|174.78|Pacific/Auckland|2|Südlichste Hauptstadt eines Staates
NZ|Auckland|-36.85|174.76|Pacific/Auckland|1|Stadt auf rund 50 Vulkanen
NZ|Christchurch|-43.54|172.63|Pacific/Auckland|4|Gartenstadt auf der Südinsel
OM|*Maskat|23.61|58.59|Asia/Muscat|2|Alte Hafenstadt zwischen Meer und Gebirge
PA|*Panama-Stadt|8.97|-79.53|America/Panama|2|Am Kanal zwischen zwei Ozeanen
PE|*Lima|-12.05|-77.05|America/Lima|1|Hauptstadt an der Pazifikküste
PE|Cusco|-13.53|-71.97|America/Lima|2|Alte Hauptstadt der Inka, nahe Machu Picchu
PF|Papeete|-17.53|-149.57|Pacific/Tahiti|2|Hauptort der Insel Tahiti
PG|*Port Moresby|-9.46|147.19|Pacific/Port_Moresby|2
PH|*Manila|14.61|120.98|Asia/Manila|1|Hauptstadt eines Landes mit über 7000 Inseln
PH|Cebu|10.32|123.9|Asia/Manila|4
PK|*Islamabad|33.7|73.16|Asia/Karachi|3
PK|Karatschi|24.87|66.99|Asia/Karachi|1|Größte Stadt Pakistans
PK|Lahore|31.56|74.35|Asia/Karachi|4
PL|*Warschau|52.25|21.0|Europe/Warsaw|2|Altstadt nach dem Krieg Stein für Stein wieder aufgebaut
PL|Danzig|54.36|18.64|Europe/Warsaw|4|Alte Hansestadt an der Ostsee
PL|Krakau|50.06|19.96|Europe/Warsaw|4|Größter mittelalterlicher Marktplatz Europas
PR|San Juan|18.44|-66.13|America/Puerto_Rico|4
PS|*Ramallah|31.9|35.21|Asia/Gaza|3
PT|*Lissabon|38.72|-9.15|Europe/Lisbon|2|Straßenbahnen und sieben Hügel
PT|Funchal|32.65|-16.88|Atlantic/Madeira|4|Hauptstadt der Blumeninsel Madeira
PT|Porto|41.15|-8.62|Europe/Lisbon|4|Portwein und Brücken über den Douro
PW|*Ngerulmud|7.49|134.63|Pacific/Palau|3
PY|*Asunción|-25.29|-57.64|Asia/Manila|2|Eine der ältesten Städte Südamerikas
QA|*Doha|25.29|51.53|Asia/Qatar|3|Museum für Islamische Kunst am Wasser
RE|Saint-Denis|-20.88|55.45|Indian/Reunion|4
RO|*Bukarest|44.44|26.1|Europe/Bucharest|2
RS|*Belgrad|44.82|20.47|Europe/Belgrade|2
RU|*Moskau|55.75|37.61|Europe/Moscow|1|Kreml und Roter Platz
RU|Nowosibirsk|55.03|82.96|Asia/Novosibirsk|2|Größte Stadt Sibiriens
RU|Sankt Petersburg|59.94|30.31|Europe/Moscow|2|Eremitage und weiße Nächte
RU|Wladiwostok|43.13|131.91|Asia/Vladivostok|2|Endpunkt der Transsibirischen Eisenbahn
RW|*Kigali|-1.95|30.06|Africa/Kigali|3
SA|*Riad|24.64|46.77|Asia/Riyadh|2|Hauptstadt mitten in der Wüste
SA|Dschidda|21.52|39.22|Asia/Riyadh|4
SA|Mekka|21.43|39.82|Asia/Riyadh|4|Wichtigster Pilgerort des Islam
SB|*Honiara|-9.44|159.95|Pacific/Guadalcanal|3
SC|*Victoria|-4.62|55.45|Indian/Mahe|3|Hauptstadt der Seychellen
SD|*Khartum|15.59|32.53|Africa/Khartoum|2
SE|*Stockholm|59.35|18.1|Europe/Stockholm|1|Verteilt auf 14 Inseln
SE|Göteborg|57.75|12.0|Europe/Stockholm|4|Tor zu den Schären der Westküste
SG|*Singapur|1.29|103.85|Asia/Singapore|1|Stadt und Staat zugleich
SI|*Ljubljana|46.06|14.51|Europe/Ljubljana|3
SJ|Longyearbyen|78.22|15.55|Arctic/Longyearbyen|4|Einer der nördlichsten Orte der Welt
SK|*Bratislava|48.15|17.12|Europe/Bratislava|3
SL|*Freetown|8.47|-13.24|Africa/Freetown|3
SM|*San Marino|43.94|12.44|Europe/San_Marino|4
SN|*Dakar|14.72|-17.48|Africa/Dakar|2|Westlichste Großstadt auf dem afrikanischen Festland
SO|*Mogadischu|2.07|45.36|Africa/Mogadishu|2
SR|*Paramaribo|5.84|-55.17|America/Paramaribo|3
SS|*Juba|4.83|31.58|Africa/Khartoum|3
ST|*São Tomé|0.33|6.73|America/Fortaleza|3
SV|*San Salvador|13.71|-89.2|Asia/Manila|3
SY|*Damaskus|33.5|36.3|Asia/Damascus|3|Eine der ältesten Städte der Welt
SY|Aleppo|36.23|37.17|Asia/Damascus|4
SZ|*Mbabane|-26.32|31.13|Africa/Mbabane|3
TD|*N’Djamena|12.12|15.05|Africa/Ndjamena|3
TG|*Lomé|6.13|1.22|Africa/Lome|3
TH|*Bangkok|13.75|100.51|Asia/Bangkok|1|Hunderte Tempel und schwimmende Märkte
TH|Chiang Mai|18.8|98.98|Asia/Bangkok|4|Tempelstadt im Bergland
TH|Phuket|7.88|98.38|Asia/Bangkok|4|Größte Insel Thailands
TJ|*Duschanbe|38.56|68.77|Asia/Dushanbe|3
TL|*Dili|-8.56|125.58|Asia/Dili|3
TM|*Aschgabat|37.95|58.38|Asia/Ashgabat|3
TN|*Tunis|36.8|10.18|Africa/Tunis|2|Gleich daneben liegen die Ruinen von Karthago
TO|*Nukuʻalofa|-21.14|-175.22|Pacific/Tongatapu|3
TR|*Ankara|39.93|32.86|Europe/Istanbul|2|Seit 1923 Hauptstadt der Türkei
TR|Antalya|36.89|30.7|Europe/Istanbul|4|Badeorte vor dem Taurusgebirge
TR|Istanbul|41.11|29.01|Europe/Istanbul|1|Stadt auf zwei Kontinenten
TR|Izmir|38.44|27.15|Europe/Istanbul|4
TT|*Port of Spain|10.65|-61.52|America/Port_of_Spain|3
TV|*Funafuti|-8.52|179.22|Pacific/Funafuti|3
TW|*Taipeh|25.04|121.57|Asia/Taipei|2|Der Taipei 101 ist 508 Meter hoch
TW|Kaohsiung|22.63|120.27|Asia/Taipei|4
TZ|*Dodoma|-6.18|35.75|Africa/Dar_es_Salaam|3
TZ|Daressalam|-6.8|39.27|Africa/Dar_es_Salaam|2|Größte Stadt Tansanias
TZ|Sansibar-Stadt|-6.16|39.2|Africa/Dar_es_Salaam|4|Gewürzinsel mit Altstadt aus Korallenstein
UA|*Kiew|50.44|30.51|Europe/Kiev|2|Goldene Kuppeln über dem Dnipro
UA|Lwiw|49.83|24.03|Europe/Uzhgorod|4|Kaffeehäuser aus alter Zeit
UA|Odessa|46.49|30.71|Europe/Simferopol|4|Berühmte Hafentreppe am Schwarzen Meer
UG|*Kampala|0.32|32.58|Africa/Kampala|3
US|*Washington, D.C.|38.9|-77.01|America/New_York|2|Weißes Haus und Kapitol
US|Anchorage|61.22|-149.9|America/Juneau|1|Größte Stadt Alaskas
US|Atlanta|33.83|-84.4|America/New_York|4|Geburtsort von Martin Luther King
US|Boston|42.33|-71.07|America/New_York|2|Mit der Boston Tea Party begann der Weg zur Unabhängigkeit
US|Chicago|41.83|-87.75|America/Chicago|2|Hier entstanden die ersten Wolkenkratzer
US|Dallas|32.82|-96.84|America/Chicago|4|Metropole im Norden von Texas
US|Denver|39.74|-104.99|America/Denver|2|Die „Mile High City“ vor den Rocky Mountains
US|Honolulu|21.31|-157.86|Pacific/Honolulu|1|Strand von Waikiki unter einem Vulkankrater
US|Houston|29.82|-95.34|America/Chicago|2|Von hier werden Raumflüge gesteuert
US|Las Vegas|36.21|-115.22|America/Los_Angeles|2|Lichterstadt mitten in der Wüste
US|Los Angeles|33.99|-118.18|America/Los_Angeles|1|Hollywood und Pazifikstrände
US|Miami|25.79|-80.23|America/New_York|2|Strände und Art-déco-Häuser
US|New Orleans|30.0|-90.04|America/Chicago|2|Geburtsort des Jazz
US|New York|40.75|-73.98|America/New_York|1|Freiheitsstatue, Central Park und Broadway
US|Philadelphia|40.0|-75.17|America/New_York|4|Hier wurde 1776 die Unabhängigkeitserklärung unterschrieben
US|San Francisco|37.77|-122.42|America/Los_Angeles|2|Golden Gate Bridge und Cable Cars
US|Seattle|47.57|-122.34|America/Los_Angeles|2|Space Needle und Blick zum Mount Rainier
UY|*Montevideo|-34.86|-56.17|America/Chicago|2|Lange Uferpromenade am Río de la Plata
UZ|*Taschkent|41.31|69.29|Asia/Tashkent|2|Größte Stadt Zentralasiens
UZ|Samarkand|39.67|66.94|Asia/Samarkand|4|Glanzpunkt der Seidenstraße
VA|*Vatikanstadt|41.9|12.45|Europe/Vatican|4|Kleinster Staat der Welt
VC|*Kingstown|13.15|-61.21|America/New_York|3
VE|*Caracas|10.5|-66.92|America/Caracas|2|Hauptstadt in einem Hochtal nahe der Karibik
VN|*Hanoi|21.04|105.85|Asia/Ho_Chi_Minh|2|Tausendjährige Stadt am Roten Fluss
VN|Ho-Chi-Minh-Stadt|10.78|106.69|Asia/Ho_Chi_Minh|2|Größte Stadt Vietnams, früher Saigon
VN|Đà Nẵng|16.06|108.25|Asia/Ho_Chi_Minh|4|Eine Brücke in Drachenform, die Feuer speit
VU|*Port Vila|-17.73|168.32|Pacific/Efate|3
WS|*Apia|-13.84|-171.74|America/Bogota|3|Hauptstadt von Samoa
XK|*Pristina|42.67|21.17|Europe/Belgrade|3
YE|*Sanaa|15.36|44.2|Asia/Aden|3
ZA|*Pretoria|-25.7|28.23|Africa/Johannesburg|3
ZA|Durban|-29.86|30.98|Africa/Johannesburg|4|Surfstadt am Indischen Ozean
ZA|Johannesburg|-26.17|28.03|Africa/Johannesburg|2|Entstanden durch einen Goldrausch
ZA|Kapstadt|-33.92|18.43|Africa/Johannesburg|1|Zu Füßen des Tafelbergs
ZM|*Lusaka|-15.41|28.28|Africa/Lusaka|2
ZW|*Harare|-17.82|31.04|Africa/Harare|2|Hauptstadt im Hochland von Simbabwe
`;
