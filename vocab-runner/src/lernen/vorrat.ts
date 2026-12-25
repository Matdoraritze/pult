// Begriffe je Fach mit einer Kurzerklärung. Sie füllen falsche Antworten auf, wenn das eigene Material nicht genug
// Vergleichbares enthält – immer aus demselben Fach, und nie als richtige Antwort: Jede Erklärung gehört nachweislich zu
// einem anderen Begriff als dem gefragten.
import type { SubjectId } from './typen';

const LISTS: Partial<Record<SubjectId, string>> = {
  geschichte: `Monarchie|eine Staatsform mit einem König oder Kaiser an der Spitze
Republik|eine Staatsform mit gewähltem Staatsoberhaupt
Absolutismus|die uneingeschränkte Herrschaft eines Fürsten
Feudalismus|eine Ordnung aus Lehnsherren und Vasallen
Imperialismus|das Streben eines Staates nach einem Kolonialreich
Reformation|die Erneuerungsbewegung der Kirche im 16. Jahrhundert
Aufklärung|eine Denkrichtung, die auf Vernunft und Bildung setzt
Merkantilismus|eine staatlich gelenkte Wirtschaftspolitik im Absolutismus
Säkularisierung|die Übernahme von Kirchenbesitz durch den Staat
Verfassung|die Grundordnung eines Staates
Inflation|die anhaltende Entwertung des Geldes
Parlament|die gewählte Volksvertretung eines Staates
Nationalismus|die übersteigerte Betonung der eigenen Nation
Zunft|ein Zusammenschluss von Handwerkern eines Berufs
Ständeordnung|die Einteilung der Gesellschaft nach Geburt
Restauration|die Wiederherstellung der alten politischen Ordnung
Leibeigenschaft|die persönliche Abhängigkeit eines Bauern vom Grundherrn
Emanzipation|die Befreiung aus rechtlicher Abhängigkeit
Diktatur|die Herrschaft einer Person oder Partei ohne Kontrolle
Koalition|ein Bündnis mehrerer Parteien`,
  bio: `Osmose|die Wanderung von Wasser durch eine halbdurchlässige Membran
Diffusion|die Verteilung von Teilchen bis zum Ausgleich
Fotosynthese|der Aufbau von Traubenzucker mithilfe von Licht
Zellatmung|der Abbau von Traubenzucker zur Energiegewinnung
Mitose|die Teilung eines Zellkerns in zwei gleiche Kerne
Enzym|ein Eiweiß, das Reaktionen beschleunigt
Hormon|ein Botenstoff, der über das Blut wirkt
Symbiose|das Zusammenleben zweier Arten zum gegenseitigen Nutzen
Parasitismus|das Leben eines Tieres auf Kosten eines anderen
Selektion|die natürliche Auslese der am besten angepassten Lebewesen
Mutation|eine zufällige Veränderung des Erbguts
Art|eine Gruppe von Lebewesen, die fruchtbare Nachkommen zeugen
Biotop|der Lebensraum einer Lebensgemeinschaft
Produzent|ein Lebewesen, das selbst Nährstoffe aufbaut
Destruent|ein Lebewesen, das tote Stoffe zersetzt
Synapse|die Verbindungsstelle zwischen zwei Nervenzellen
Antikörper|ein Abwehrstoff gegen Krankheitserreger
Metamorphose|die Verwandlung von der Larve zum erwachsenen Tier
Gewebe|ein Verband gleichartiger Zellen
Reflex|eine schnelle, unwillkürliche Reaktion auf einen Reiz`,
  chemie: `Oxidation|eine Reaktion, bei der Elektronen abgegeben werden
Reduktion|eine Reaktion, bei der Elektronen aufgenommen werden
Katalysator|ein Stoff, der eine Reaktion beschleunigt, ohne verbraucht zu werden
Destillation|ein Trennverfahren nach unterschiedlichen Siedetemperaturen
Filtration|ein Trennverfahren nach unterschiedlicher Teilchengröße
Isotop|ein Atom desselben Elements mit anderer Neutronenzahl
Ion|ein elektrisch geladenes Teilchen
Molekül|ein Teilchen aus mindestens zwei verbundenen Atomen
Element|ein Reinstoff, der sich chemisch nicht zerlegen lässt
Verbindung|ein Reinstoff aus mehreren Elementen
Gemisch|ein Stoff aus mehreren Reinstoffen
Legierung|ein Gemisch aus mehreren Metallen
Emulsion|ein Gemisch aus zwei nicht mischbaren Flüssigkeiten
Suspension|ein Gemisch aus einer Flüssigkeit und einem Feststoff
Sublimation|der direkte Übergang vom festen in den gasförmigen Zustand
Kondensation|der Übergang vom gasförmigen in den flüssigen Zustand
Elektrolyse|die Zerlegung eines Stoffes durch elektrischen Strom
Aktivierungsenergie|die Energie, die eine Reaktion zum Start braucht
Dichte|das Verhältnis von Masse zu Volumen
Elektronegativität|die Fähigkeit eines Atoms, Bindungselektronen anzuziehen`,
  geo: `Erosion|die Abtragung von Gestein durch Wasser, Wind oder Eis
Sedimentation|die Ablagerung von mitgeführtem Material
Verwitterung|die Zersetzung von Gestein an Ort und Stelle
Monsun|ein Wind, der halbjährlich seine Richtung wechselt
Passat|ein beständiger Wind in Richtung Äquator
Kontinentalklima|ein Klima mit heißen Sommern und kalten Wintern
Seeklima|ein Klima mit milden Wintern und kühlen Sommern
Delta|eine verzweigte Flussmündung mit Ablagerungen
Desertifikation|die Ausbreitung der Wüste durch falsche Nutzung
Urbanisierung|das Wachstum der Städte durch Zuwanderung
Epizentrum|der Punkt an der Oberfläche über einem Erdbebenherd
Magma|geschmolzenes Gestein im Erdinneren
Lava|geschmolzenes Gestein an der Erdoberfläche
Moräne|von einem Gletscher abgelagertes Gestein
Oase|eine Wasserstelle mit Pflanzenwuchs in der Wüste
Gezeiten|der Wechsel von Ebbe und Flut
Bevölkerungsdichte|die Zahl der Einwohner je Quadratkilometer
Globalisierung|die weltweite Verflechtung von Wirtschaft und Kultur
Mangroven|Salzpflanzen an tropischen Küsten
Tagebau|der Abbau von Rohstoffen an der Oberfläche`,
};

export interface PoolTerm {
  term: string;
  text: string;
}
const parsed = new Map<string, PoolTerm[]>();
/** Begriffe des Fachs. Ohne erkennbares Fach bleibt der Vorrat leer: Lieber keine Frage als themenfremde Antworten. */
export function termPool(subject: SubjectId | undefined): PoolTerm[] {
  const id = subject && LISTS[subject] ? subject : undefined;
  if (!id) return [];
  let list = parsed.get(id);
  if (!list) {
    list = LISTS[id]!.split('\n').map((l) => {
      const [term, text] = l.split('|');
      return { term, text };
    });
    parsed.set(id, list);
  }
  return list;
}

/** Begriffe, die im Unterricht zusammen vorkommen und gern verwechselt werden: die besten falschen Antworten überhaupt */
const SETS = `Produzenten|Konsumenten|Destruenten
Arterien|Venen|Kapillaren
Protonen|Neutronen|Elektronen
Kationen|Anionen|Atome
Wasserstoff|Sauerstoff|Stickstoff|Chlor|Helium
Legislative|Exekutive|Judikative
Mitose|Meiose|Befruchtung
Oxidation|Reduktion|Neutralisation
Erdkruste|Erdmantel|Erdkern
Pepsin|Amylase|Lipase|Insulin
Chloroplasten|Mitochondrien|Ribosomen|Vakuolen
Eiweiße|Fette|Kohlenhydrate|Vitamine
Magmatite|Sedimente|Metamorphite
Wurzel|Spross|Blatt|Blüte
Zenit|Äquator|Pol|Wendekreis
Säugetiere|Reptilien|Amphibien|Vögel|Fische
Rechte Herzkammer|Linke Herzkammer|Rechter Vorhof|Linker Vorhof
Quelle|Mündung|Delta|Mäander
Natrium|Kalium|Kalzium|Magnesium
Liberalismus|Konservatismus|Sozialismus|Nationalismus`.split('\n').map((l) => l.split('|'));
/** Geschlecht der Einzahlwörter daraus – alle übrigen stehen in der Mehrzahl */
const GENDER = new Map(
  Object.entries({
    die: 'Legislative Exekutive Judikative Mitose Meiose Befruchtung Oxidation Reduktion Neutralisation Erdkruste Amylase Lipase Wurzel Blüte Quelle Mündung',
    der: 'Wasserstoff Sauerstoff Stickstoff Erdmantel Erdkern Spross Zenit Äquator Pol Wendekreis Mäander Liberalismus Konservatismus Sozialismus Nationalismus',
    das: 'Chlor Helium Pepsin Insulin Blatt Delta Natrium Kalium Kalzium Magnesium',
  }).flatMap(([g, list]) => list.split(' ').map((w): [string, string] => [w, g])),
);
export function siblings(term: string): string[] {
  const bare = term.replace(/^(?:der|die|das|den|ein|eine|einen) /i, '');
  const art = term.slice(0, term.length - bare.length);
  const set = SETS.find((s) => s.includes(bare));
  if (!set || (art && bare.includes(' '))) return [];
  // „Die Erdkruste“, aber nicht „Die Erdmantel“: Mit Artikel zählt nur dasselbe Geschlecht
  return set.filter((x) => x !== bare && (!art || GENDER.get(x) === GENDER.get(bare))).map((x) => art + x);
}

/** Übliche Folgen im Fach, als falsche Antworten auf „Wozu führte …?“ und „Was löste … aus?“ */
const EFFECTS: Partial<Record<SubjectId, string>> = {
  geschichte: 'ein Friedensvertrag|ein Militärbündnis|ein Thronwechsel|eine Auswanderungswelle|eine Währungsreform|ein Handelsverbot|eine Kirchenspaltung|eine Volkszählung|eine Verkleinerung des Heeres',
  geo: 'eine Dürre|ein Erdbeben|eine Überschwemmung|ein Erdrutsch|eine Versalzung des Bodens|ein Vulkanausbruch|eine Hungersnot',
  bio: 'eine Entzündung|eine Allergie|eine Zellteilung|ein Anstieg der Körpertemperatur|eine Vergiftung|ein Knochenbruch',
  chemie: 'eine Explosion|eine Trübung der Lösung|eine Verdunstung des Wassers|ein Farbwechsel',
};
export const effects = (subject: SubjectId | undefined): readonly string[] => EFFECTS[subject ?? 'mathe']?.split('|') ?? [];
/** „ein Bürgerkrieg“ → „einem Bürgerkrieg“ */
export const dative = (s: string): string => s.replace(/^ein /, 'einem ').replace(/^eine /, 'einer ');

/** Woran sich das Fach eines Textes erkennen lässt */
const SIGNS: readonly [SubjectId, RegExp][] = [
  ['geschichte', /\b(?:1[0-9]{3}|v\. Chr|Kaiser\p{L}*|König\p{L}*|Krieg\p{L}*|\p{L}*krieg\p{L}*|Revolution\p{L}*|Reich\p{L}*|Republik|Herrsch\p{L}*|Adel\p{L}*|Mittelalter\p{L}*|Schlacht|Bauern|Bürger\p{L}*|Verfassung|Nationalversammlung|Parlament|Politik\p{L}*)/gu],
  ['bio', /\b(?:Zell\p{L}*|\p{L}*zell\p{L}*|Pflanz\p{L}*|Tier\p{L}*|Blut\p{L}*|Herz\p{L}*|Enzym\p{L}*|Organ\p{L}*|Muskel\p{L}*|Knochen|Gen\p{L}{0,3}|Chromosom\p{L}*|Fotosynthese|Nährstoff\p{L}*|Körper\p{L}*|Bakteri\p{L}*|Lebewesen|Atmung|Zellatmung|Evolution|Nerv\p{L}*|Hormon\p{L}*|Osmose|Skelett|\p{L}*darm)/gu],
  ['chemie', /\b(?:Säure\p{L}*|Laug\p{L}*|pH|Ion\p{L}*|Atom\p{L}*|Molekül\p{L}*|Element\p{L}*|Reaktion\p{L}*|Oxid\p{L}*|Metall\p{L}*|Salz\p{L}*|Elektron\p{L}*|Verbindung\p{L}*|Lösung\p{L}*|Wasserstoff\p{L}*|Neutralisation|Indikator\p{L}*|Stoffgemisch\p{L}*|Periodensystem|Bindung\p{L}*)/gu],
  ['geo', /\b(?:Klima\p{L}*|\p{L}*klima|Zone\p{L}*|Erd(?:kruste|mantel|kern|beben|oberfläche|e)|Platt\p{L}*|Vulkan\p{L}*|Niederschl\p{L}*|Äquator|Wendekreis\p{L}*|Wüst\p{L}*|Regenwald\p{L}*|Kontinent\p{L}*|Bevölkerungs\p{L}*|Landwirtschaft|Fluss\p{L}*|Gebirge\p{L}*|Boden|Stadtviertel|Tourismus|Rohstoff\p{L}*|Gestein\p{L}*)/gu],
];
/** Das Fach, dessen Wortschatz deutlich überwiegt – sonst keins */
export function guessSubject(text: string): SubjectId | undefined {
  const n = signs(text);
  return n[0].n >= 2 && n[0].n >= n[1].n * 1.4 ? n[0].id : undefined;
}
const signs = (text: string) => SIGNS.map(([id, re]) => ({ id, n: text.match(re)?.length ?? 0 })).sort((x, y) => y.n - x.n);
/**
 * Aus welchem Fach Begriffe ergänzt werden dürfen, wenn das Material selbst nicht genug hergibt. Ist der Text eindeutig,
 * zählt er mehr als das gewählte Fach: Ein Klimatext unter Biologie bekommt sonst „Antikörper“ als falsche Antwort.
 */
export function reserveSubject(text: string, chosen?: SubjectId): SubjectId | undefined {
  if (!chosen) return guessSubject(text);
  const n = signs(text);
  const own = n.find((x) => x.id === chosen)?.n ?? 0;
  if (n[0].n >= (own ? 4 : 2) && n[0].n >= own * 2) return n[0].id;
  // Kein einziges Wort des gewählten Fachs in einem längeren Text: Dann passt auch dessen Wortschatz nicht
  return own || text.length < 500 ? chosen : undefined;
}

/** Gegensätze: Ein ausgetauschtes Wort macht aus einer richtigen Aussage eine falsche, die trotzdem glaubhaft klingt. */
const PAIRS =
  'steigt sinkt|steigen sinken|stieg sank|stiegen sanken|erhöht senkt|erhöhen senken|erhöhte senkte|erhöhten senkten|erhöhtem verringertem|vergrößert verkleinert|vergrößern verkleinern|vergrößerte verkleinerte|größer kleiner|größere kleinere|größeren kleineren|größerer kleinerer|größte kleinste|größten kleinsten|höher niedriger|höhere niedrigere|höheren niedrigeren|höchste niedrigste|höchsten niedrigsten|hoch niedrig|hohe niedrige|hohen niedrigen|hoher niedriger|hohem niedrigem|hohes niedriges|' +
  'mehr weniger|viel wenig|viele wenige|vielen wenigen|stark schwach|starke schwache|starken schwachen|starker schwacher|stärker schwächer|schnell langsam|schneller langsamer|schnelle langsame|schnellen langsamen|warm kalt|warme kalte|warmen kalten|warmes kaltes|wärmer kälter|heiß kühl|heiße kalte|heißen kalten|heißes kaltes|mild streng|kühl heiß|hell dunkel|helle dunkle|lang kurz|lange kurze|langen kurzen|länger kürzer|längste kürzeste|längsten kürzesten|dick dünn|dicke dünne|dicken dünnen|dickste dünnste|äußere innere|äußeren inneren|äußerste innerste|außen innen|oben unten|obere untere|oberen unteren|' +
  'positiv negativ|positive negative|positiven negativen|sauer alkalisch|saure alkalische|sauren alkalischen|reich arm|reiche arme|reichen armen|schwer leicht|schwere leichte|schweren leichten|schwerere leichtere|flach steil|trocken feucht|trockene feuchte|trockenen feuchten|flüssig fest|erlaubt verboten|erlaubte verbot|gewinnen verlieren|gewann verlor|gewannen verloren|nimmt gibt|auf ab|aufgenommen abgegeben|abgegeben aufgenommen|aufnehmen abgeben|abgeben aufnehmen|frei gebunden|Norden Süden|Westen Osten|nördlich südlich|nördlichen südlichen|westlich östlich|westlichen östlichen|Winter Sommer|' +
  'schließt öffnet|schließen öffnen|fördert hemmt|fördern hemmen|förderte hemmte|förderten hemmten|verstärkt schwächt|verstärken schwächen|verstärkte schwächte|erleichtert erschwert|erleichterte erschwerte|beschleunigt verlangsamt|beschleunigen verlangsamen|ermöglicht verhindert|ermöglichen verhindern|ermöglichte verhinderte|zunimmt abnimmt|zunehmen abnehmen|zunahm abnahm|immer nie|gleich verschieden|gleiche verschiedene|gleichen verschiedenen|aktiv passiv|aktiven passiven|Säure Lauge|Säuren Laugen|Protonen Elektronen|voneinander aufeinander|zusammen auseinander|weg zu|ohne mit|gemeinsam getrennt|freiwillig gezwungen|öffentlich geheim|größtenteils kaum|überwiegend kaum|vollständig teilweise|nützliche schädliche|nützlichen schädlichen|alt jung|neue alte|neuen alten|senkrecht flach|unabhängig abhängig|rechts links|rechten linken|erste letzte|zuerst zuletzt|Gewinn Verlust|Import Export|bezahlte unbezahlte|unbezahlte bezahlte|löslich unlöslich|sichtbar unsichtbar|teuer billig|fleischfressend pflanzenfressend|Pflanzenfresser Fleischfresser';

const FLIP = new Map<string, string>();
/** Wörter, die nur in dieser Richtung getauscht werden (sonst entstünde Unsinn) */
const ONE_WAY = new Set(['auf', 'weg', 'ohne', 'frei', 'kühl', 'senkrecht', 'nimmt', 'überwiegend', 'größtenteils', 'erste']);
for (const p of PAIRS.split('|')) {
  const [a, b] = p.split(' ');
  if (!FLIP.has(a)) FLIP.set(a, b);
  if (!FLIP.has(b) && !ONE_WAY.has(a)) FLIP.set(b, a);
}
for (const w of ['auf', 'weg', 'mit', 'zu', 'ab', 'nimmt', 'gibt', 'ohne', 'frei', 'fest', 'erste', 'letzte', 'gleich', 'zusammen', 'auseinander', 'öffentlich', 'geheim']) FLIP.delete(w);

/** Eigenschaften, die an Verb und Vorsilbe hängen: „nimmt … zu“ ↔ „nimmt … ab“ */
const TWO: readonly [RegExp, string][] = [
  [/\b(nimmt|nehmen|nahm|nahmen) (.*?)\bzu\b/, '$1 $2ab'],
  [/\b(nimmt|nehmen|nahm|nahmen) (.*?)\bab\b/, '$1 $2zu'],
  [/\bvom (\p{Lu}\p{L}+) weg\b/u, 'zum $1 hin'],
  [/\bzum (\p{Lu}\p{L}+) hin\b/u, 'vom $1 weg'],
  [/\bvoneinander weg\b/, 'aufeinander zu'],
  [/\baufeinander zu\b/, 'voneinander weg'],
  [/\bunter (?=\d)/, 'über '],
  [/\büber (?=\d)/, 'unter '],
  [/\bnicht mehr\b/, 'immer noch'],
  [/\bsteigt (.*?)\bauf\b/, 'sinkt $1ab'],
  [/\bsteigen (.*?)\bauf\b/, 'sinken $1ab'],
  [/\b(steigt|steigen|stieg|stiegen|wächst|wachsen|wuchs|wuchsen|sinkt|sinken|sank|sanken) (.*?)(?:deutlich|stark|schnell|rasch)\b/, '$1 $2kaum'],
];

/** Dieselbe Aussage mit einem ins Gegenteil verkehrten Wort (jede Möglichkeit einzeln) */
export function opposites(s: string): string[] {
  const out: string[] = [];
  for (const [re, to] of TWO) if (re.test(s)) out.push(s.replace(re, to));
  const parts = s.match(/[\s"(,.;:!?)]|[^\s"(,.;:!?)]+/g) ?? [];
  parts.forEach((w, i) => {
    const t = FLIP.get(w);
    // „mehr als 2000 mm“ → „weniger als …“; „immer mehr“ bliebe unklar
    if (!t || (w === 'mehr' && /immer|nicht|kein/.test(parts.slice(Math.max(0, i - 3), i).join('')))) return;
    // „12 Zeichen lang“ ist ein Maß, kein Gegensatz zu „kurz“
    if (/^(?:lang|hoch|dick|schwer|alt)$/.test(w) && /(?:\d|eine?n?|halben?|viele|wenige|mehrere) \p{Lu}\p{L}* $/u.test(parts.slice(0, i).join(''))) return;
    if (w === 'immer' && /^ ?(?:\p{Ll}+er|weiter|mehr|wieder)\b/u.test(parts.slice(i + 1).join('').trim())) return;
    if (/^(?:steigt|steigen|stieg|stiegen)$/.test(w) && /\bauf\b/.test(parts.slice(i).join(''))) return;
    // „in Säuren rot und in Laugen blau“: beide tauschen, sonst widerspricht sich der Satz selbst
    out.push(parts.map((x, k) => (k === i ? t : x === t ? w : x)).join(''));
  });
  return [...new Set(out)].filter((x) => x !== s);
}
