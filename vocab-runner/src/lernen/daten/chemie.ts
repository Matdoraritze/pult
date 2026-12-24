// Aufgaben für den Chemie-Runner.
import type { Level, Task, TaskSource } from '../typen';
import { readSheet, taskId } from '../zettel';

type Group = 'Alkalimetalle' | 'Erdalkalimetalle' | 'Halogene' | 'Edelgase' | 'Übergangsmetalle' | 'andere';

/** Symbol, Name, Ordnungszahl, Periode, Gruppe, Stufe */
const ELEMENTS: readonly (readonly [string, string, number, number, Group, Level])[] = [
  ['H', 'Wasserstoff', 1, 1, 'andere', 1],
  ['He', 'Helium', 2, 1, 'Edelgase', 1],
  ['Li', 'Lithium', 3, 2, 'Alkalimetalle', 1],
  ['Be', 'Beryllium', 4, 2, 'Erdalkalimetalle', 2],
  ['B', 'Bor', 5, 2, 'andere', 2],
  ['C', 'Kohlenstoff', 6, 2, 'andere', 1],
  ['N', 'Stickstoff', 7, 2, 'andere', 1],
  ['O', 'Sauerstoff', 8, 2, 'andere', 1],
  ['F', 'Fluor', 9, 2, 'Halogene', 1],
  ['Ne', 'Neon', 10, 2, 'Edelgase', 1],
  ['Na', 'Natrium', 11, 3, 'Alkalimetalle', 1],
  ['Mg', 'Magnesium', 12, 3, 'Erdalkalimetalle', 1],
  ['Al', 'Aluminium', 13, 3, 'andere', 1],
  ['Si', 'Silicium', 14, 3, 'andere', 2],
  ['P', 'Phosphor', 15, 3, 'andere', 1],
  ['S', 'Schwefel', 16, 3, 'andere', 1],
  ['Cl', 'Chlor', 17, 3, 'Halogene', 1],
  ['Ar', 'Argon', 18, 3, 'Edelgase', 2],
  ['K', 'Kalium', 19, 4, 'Alkalimetalle', 1],
  ['Ca', 'Calcium', 20, 4, 'Erdalkalimetalle', 1],
  ['Ti', 'Titan', 22, 4, 'Übergangsmetalle', 2],
  ['Cr', 'Chrom', 24, 4, 'Übergangsmetalle', 2],
  ['Mn', 'Mangan', 25, 4, 'Übergangsmetalle', 2],
  ['Fe', 'Eisen', 26, 4, 'Übergangsmetalle', 1],
  ['Co', 'Cobalt', 27, 4, 'Übergangsmetalle', 2],
  ['Ni', 'Nickel', 28, 4, 'Übergangsmetalle', 2],
  ['Cu', 'Kupfer', 29, 4, 'Übergangsmetalle', 1],
  ['Zn', 'Zink', 30, 4, 'Übergangsmetalle', 1],
  ['As', 'Arsen', 33, 4, 'andere', 3],
  ['Se', 'Selen', 34, 4, 'andere', 3],
  ['Br', 'Brom', 35, 4, 'Halogene', 2],
  ['Kr', 'Krypton', 36, 4, 'Edelgase', 2],
  ['Rb', 'Rubidium', 37, 5, 'Alkalimetalle', 3],
  ['Sr', 'Strontium', 38, 5, 'Erdalkalimetalle', 3],
  ['Ag', 'Silber', 47, 5, 'Übergangsmetalle', 1],
  ['Cd', 'Cadmium', 48, 5, 'Übergangsmetalle', 3],
  ['Sn', 'Zinn', 50, 5, 'andere', 2],
  ['Sb', 'Antimon', 51, 5, 'andere', 3],
  ['I', 'Iod', 53, 5, 'Halogene', 2],
  ['Xe', 'Xenon', 54, 5, 'Edelgase', 3],
  ['Cs', 'Cäsium', 55, 6, 'Alkalimetalle', 3],
  ['Ba', 'Barium', 56, 6, 'Erdalkalimetalle', 2],
  ['W', 'Wolfram', 74, 6, 'Übergangsmetalle', 3],
  ['Pt', 'Platin', 78, 6, 'Übergangsmetalle', 2],
  ['Au', 'Gold', 79, 6, 'Übergangsmetalle', 1],
  ['Hg', 'Quecksilber', 80, 6, 'Übergangsmetalle', 2],
  ['Pb', 'Blei', 82, 6, 'andere', 2],
  ['Bi', 'Bismut', 83, 6, 'andere', 3],
  ['Rn', 'Radon', 86, 6, 'Edelgase', 3],
  ['Ra', 'Radium', 88, 7, 'Erdalkalimetalle', 3],
  ['U', 'Uran', 92, 7, 'andere', 2],
];

/** Symbole, die naheliegen, aber falsch sind – teils erfunden, teils ein anderes Element. */
const TRAPS: Record<string, string[]> = {
  Na: ['Ne', 'Nt', 'N'],
  K: ['Ka', 'Kl', 'Ca'],
  Fe: ['Ei', 'F', 'Es'],
  Cu: ['Ku', 'Co', 'K'],
  Ag: ['Si', 'Au', 'Sb'],
  Au: ['Go', 'Ag', 'Gd'],
  Pb: ['Bl', 'B', 'Pt'],
  Hg: ['Qu', 'Ho', 'Q'],
  Sn: ['Zn', 'Zi', 'Si'],
  O: ['Sa', 'S', 'Ox'],
  H: ['Wa', 'W', 'He'],
  C: ['Ko', 'K', 'Ca'],
  N: ['St', 'Ni', 'S'],
  S: ['Sc', 'Sw', 'Si'],
  Mg: ['Mn', 'Ma', 'M'],
  Mn: ['Mg', 'Ma', 'Mo'],
  P: ['Ph', 'Po', 'Pb'],
  Cl: ['C', 'Ch', 'Cr'],
  W: ['Wo', 'V', 'H'],
};

const near = (z: number) => ELEMENTS.filter((e) => e[2] !== z).sort((a, b) => Math.abs(a[2] - z) - Math.abs(b[2] - z));

function symbols(): Task[] {
  const topic = 'chemie.symbole';
  const out: Task[] = [];
  for (const [sym, name, z, , , level] of ELEMENTS) {
    const alike = ELEMENTS.filter((e) => e[0] !== sym && (e[0][0] === sym[0] || e[1][0] === name[0]));
    const explain = `${name} hat das Symbol ${sym} und die Ordnungszahl ${z}.`;
    const others = [...alike, ...near(z)];
    out.push({ id: taskId(topic, `sym ${name}`, sym), topic, level, caption: 'Welches Symbol hat …', prompt: name, answer: sym, wrong: [...new Set([...(TRAPS[sym] ?? []), ...others.map((e) => e[0])])].slice(0, 6), explain });
    out.push({ id: taskId(topic, `name ${sym}`, name), topic, level, caption: 'Welches Element ist das?', prompt: sym, answer: name, wrong: [...new Set(others.map((e) => e[1]))].slice(0, 6), explain });
  }
  return out;
}

function table(): Task[] {
  const topic = 'chemie.periodensystem';
  const out: Task[] = [];
  const groups: Group[] = ['Alkalimetalle', 'Erdalkalimetalle', 'Halogene', 'Edelgase', 'Übergangsmetalle'];
  for (const [sym, name, z, period, group, level] of ELEMENTS) {
    if (group !== 'andere')
      out.push({
        id: taskId(topic, `gruppe ${sym}`, group),
        topic,
        level: level === 1 ? 1 : 2,
        caption: 'Zu welcher Gruppe gehört …',
        prompt: name,
        answer: group,
        wrong: groups.filter((g) => g !== group),
        explain: `${name} (${sym}) gehört zu den ${group}n.`,
      });
    if (z <= 20) {
      out.push({
        id: taskId(topic, `z ${sym}`, String(z)),
        topic,
        level: z <= 10 ? 1 : 2,
        caption: 'Welche Ordnungszahl hat …',
        prompt: name,
        answer: String(z),
        wrong: [z + 1, z - 1, z + 2, z + 8].filter((n) => n > 0).map(String),
        explain: `${name} hat die Ordnungszahl ${z}, also ${z === 1 ? 'ein Proton' : `${z} Protonen`} im Kern.`,
      });
      out.push({
        id: taskId(topic, `periode ${sym}`, String(period)),
        topic,
        level: 3,
        caption: 'In welcher Periode steht …',
        prompt: name,
        answer: `${period}. Periode`,
        wrong: [1, 2, 3, 4, 5].filter((p) => p !== period).sort((a, b) => Math.abs(a - period) - Math.abs(b - period)).map((p) => `${p}. Periode`),
        explain: `${name} steht in der ${period}. Periode: Seine Elektronen verteilen sich auf ${period === 1 ? 'eine Schale' : `${period} Schalen`}.`,
      });
    }
  }
  return [
    ...out,
    ...readSheet(
      topic,
      'Periodensystem',
      `
1 | Wonach sind die Elemente im Periodensystem geordnet? | Ordnungszahl | Alter ; Farbe ; Dichte | Die Ordnungszahl gibt die Zahl der Protonen im Kern an.
1 | Wie heißen die waagerechten Zeilen? | Perioden | Gruppen ; Säulen ; Reihenfolgen | Zeilen sind Perioden, Spalten sind Gruppen.
1 | Wie heißen die senkrechten Spalten? | Gruppen | Perioden ; Zeilen ; Schalen | Spalten sind Gruppen, Zeilen sind Perioden.
2 | Was haben Elemente einer Hauptgruppe gemeinsam? | gleich viele Außenelektronen | gleiche Masse ; gleiche Farbe ; gleich viele Neutronen | Darum reagieren sie ähnlich.
2 | Was gibt die Periode an? | Zahl der Schalen | Zahl der Neutronen ; Schmelzpunkt ; Zahl der Isotope | In der dritten Periode sind drei Elektronenschalen besetzt.
2 | Wer veröffentlichte 1869 ein Periodensystem? | Dmitri Mendelejew | Marie Curie ; Isaac Newton ; Alfred Nobel | Mendelejew ließ sogar Lücken für unbekannte Elemente.
1 | Welche Elementgruppe reagiert kaum? | Edelgase | Halogene ; Alkalimetalle ; Erdalkalimetalle | Ihre äußere Schale ist voll besetzt.
2 | Welche Gruppe hat ein Außenelektron? | Alkalimetalle | Halogene ; Edelgase ; Erdalkalimetalle | Alkalimetalle geben ihr einziges Außenelektron leicht ab.
2 | Welche Gruppe hat sieben Außenelektronen? | Halogene | Edelgase ; Alkalimetalle ; Erdalkalimetalle | Halogene nehmen gern ein Elektron auf.
3 | Welche Hauptgruppe heißt auch Chalkogene? | VI. Hauptgruppe | IV. Hauptgruppe ; VII. Hauptgruppe ; II. Hauptgruppe | Dazu gehören Sauerstoff und Schwefel.
3 | Welches Metall ist bei Raumtemperatur flüssig? | Quecksilber | Blei ; Zinn ; Aluminium | Quecksilber schmilzt schon bei −39 °C.
3 | Welches Nichtmetall ist bei Raumtemperatur flüssig? | Brom | Iod ; Chlor ; Schwefel | Brom ist eine rotbraune Flüssigkeit.
`,
    ),
  ];
}

const FORMULAS = readSheet(
  'chemie.formeln',
  'Welche Formel hat …',
  `
1 | Wasser | H₂O | HO₂ ; H₂O₂ ; OH | Zwei Wasserstoffatome und ein Sauerstoffatom.
1 | Kohlenstoffdioxid | CO₂ | CO ; C₂O ; CO₃ | „Di“ heißt zwei: zwei Sauerstoffatome.
1 | Kohlenstoffmonooxid | CO | CO₂ ; C₂O ; CO₃ | „Mono“ heißt eins.
1 | Kochsalz | NaCl | NaCl₂ ; KCl ; Na₂Cl | Kochsalz ist Natriumchlorid.
1 | Sauerstoff (als Gas) | O₂ | O ; O₃ ; O₄ | Sauerstoff besteht aus Molekülen mit zwei Atomen.
1 | Ozon | O₃ | O₂ ; O ; CO₃ | Ozon besteht aus drei Sauerstoffatomen.
1 | Methan | CH₄ | C₂H₆ ; CH₃ ; C₄H | Methan ist der einfachste Kohlenwasserstoff.
1 | Ammoniak | NH₃ | NH₄ ; N₂H ; NO₃ | Ein Stickstoffatom und drei Wasserstoffatome.
1 | Salzsäure | HCl | H₂Cl ; HClO ; NaCl | Salzsäure ist die Lösung von Chlorwasserstoff in Wasser.
2 | Schwefelsäure | H₂SO₄ | H₂SO₃ ; HNO₃ ; H₂S | Schwefelsäure enthält vier Sauerstoffatome.
2 | Schweflige Säure | H₂SO₃ | H₂SO₄ ; H₂S ; HNO₃ | Ein Sauerstoffatom weniger als Schwefelsäure.
2 | Salpetersäure | HNO₃ | HNO₂ ; H₂NO₃ ; H₃PO₄ | Ihre Salze heißen Nitrate.
2 | Kohlensäure | H₂CO₃ | HCO ; CO₂ ; H₃CO₂ | Sie zerfällt leicht in Wasser und CO₂.
2 | Phosphorsäure | H₃PO₄ | H₂PO₃ ; HPO₄ ; H₂SO₄ | Ihre Salze heißen Phosphate.
2 | Natronlauge | NaOH | NaO ; NaCl ; Na₂O₂ | Natriumhydroxid, in Wasser gelöst.
2 | Kalilauge | KOH | KCl ; K₂O ; KO₂ | Kaliumhydroxid, in Wasser gelöst.
2 | Kalk | CaCO₃ | CaO ; CaCl₂ ; Ca(OH)₂ | Kalk ist Calciumcarbonat.
2 | Branntkalk | CaO | CaCO₃ ; Ca(OH)₂ ; CaCl₂ | Entsteht beim Brennen von Kalk.
3 | Löschkalk | Ca(OH)₂ | CaO ; CaCO₃ ; CaH₂ | Branntkalk und Wasser ergeben Löschkalk.
2 | Eisenoxid (Hämatit) | Fe₂O₃ | FeO₃ ; Fe₃O ; FeS₂ | Eisen ist hier dreiwertig.
3 | Magnetit | Fe₃O₄ | Fe₂O₃ ; FeO ; FeS | Magnetit ist ein magnetisches Eisenoxid.
2 | Magnesiumoxid | MgO | Mg₂O ; MgO₂ ; MnO | Entsteht mit greller Flamme beim Verbrennen von Magnesium.
2 | Aluminiumoxid | Al₂O₃ | AlO ; Al₃O₂ ; AlO₃ | Aluminium ist dreiwertig, Sauerstoff zweiwertig.
2 | Schwefeldioxid | SO₂ | SO₃ ; H₂S ; S₂O | Entsteht beim Verbrennen von Schwefel.
3 | Schwefelwasserstoff | H₂S | HS₂ ; SO₂ ; H₂SO₄ | Riecht nach faulen Eiern.
2 | Wasserstoffperoxid | H₂O₂ | H₂O ; HO ; H₃O | Ein Sauerstoffatom mehr als Wasser.
2 | Ethan | C₂H₆ | CH₄ ; C₂H₄ ; C₃H₈ | Alkane folgen der Formel CₙH₂ₙ₊₂.
2 | Propan | C₃H₈ | C₃H₆ ; C₂H₆ ; C₄H₁₀ | Drei Kohlenstoffatome, acht Wasserstoffatome.
3 | Butan | C₄H₁₀ | C₄H₈ ; C₃H₈ ; C₅H₁₂ | Butan steckt in Feuerzeuggas.
2 | Ethanol (Trinkalkohol) | C₂H₅OH | CH₃OH ; C₂H₆ ; C₃H₇OH | Die OH-Gruppe macht daraus einen Alkohol.
3 | Methanol | CH₃OH | C₂H₅OH ; CH₄ ; HCOOH | Giftig, schon kleine Mengen schaden den Augen.
3 | Essigsäure | CH₃COOH | HCOOH ; CH₃OH ; C₂H₅OH | Die COOH-Gruppe ist typisch für organische Säuren.
2 | Traubenzucker (Glucose) | C₆H₁₂O₆ | C₁₂H₂₂O₁₁ ; C₆H₆ ; C₆H₁₀O₅ | Glucose entsteht bei der Fotosynthese.
3 | Haushaltszucker (Saccharose) | C₁₂H₂₂O₁₁ | C₆H₁₂O₆ ; C₁₂H₂₄O₁₂ ; C₆H₁₀O₅ | Ein Glucose- und ein Fructosebaustein.
3 | Benzol | C₆H₆ | C₆H₁₂ ; C₆H₁₄ ; C₇H₈ | Ein Ring aus sechs Kohlenstoffatomen.
3 | Kupfersulfat | CuSO₄ | Cu₂S ; CuO ; CuCl₂ | Mit Kristallwasser leuchtet es blau.
3 | Silbernitrat | AgNO₃ | Ag₂O ; AgCl ; AuNO₃ | Damit weist man Chlorid-Ionen nach.
3 | Natriumhydrogencarbonat | NaHCO₃ | Na₂CO₃ ; NaOH ; NaCO | Bekannt als Natron.
# Welcher Stoff ist das?
1 | H₂O | Wasser | Wasserstoff ; Sauerstoff ; Säure | Wasser besteht aus Wasserstoff und Sauerstoff.
1 | CO₂ | Kohlenstoffdioxid | Kohlenstoffmonooxid ; Kohlensäure ; Methan | Wir atmen es aus, Pflanzen nehmen es auf.
1 | NaCl | Kochsalz | Natronlauge ; Salzsäure ; Kalk | Natriumchlorid ist Kochsalz.
2 | HCl | Salzsäure | Kochsalz ; Schwefelsäure ; Chlorgas | Magensäure enthält Salzsäure.
2 | NH₃ | Ammoniak | Salpetersäure ; Stickstoff ; Methan | Ein stechend riechendes Gas.
2 | CH₄ | Methan | Ethan ; Ethanol ; Ammoniak | Hauptbestandteil von Erdgas.
2 | CaCO₃ | Kalk | Kochsalz ; Gips ; Natron | Marmor und Kreide bestehen daraus.
2 | H₂SO₄ | Schwefelsäure | Salzsäure ; Salpetersäure ; Schwefeldioxid | Sie steckt in Autobatterien.
3 | NaOH | Natriumhydroxid | Natriumchlorid ; Natriumoxid ; Natron | In Wasser gelöst heißt es Natronlauge.
3 | HNO₃ | Salpetersäure | Ammoniak ; Phosphorsäure ; Kohlensäure | Ihre Salze sind die Nitrate.
`,
);

const TERMS = readSheet(
  'chemie.begriffe',
  'Welcher Begriff passt?',
  `
1 | Kleinstes Teilchen eines Elements | Atom | Molekül ; Ion ; Elektron | Atome bestehen aus Kern und Hülle.
1 | Verbund aus mindestens zwei Atomen | Molekül | Atom ; Proton ; Kristall | Zum Beispiel H₂O oder O₂.
1 | Elektrisch geladenes Teilchen | Ion | Molekül ; Neutron ; Isotop | Ionen haben Elektronen aufgenommen oder abgegeben.
2 | Positiv geladenes Ion | Kation | Anion ; Neutron ; Isotop | Kationen wandern zur Kathode.
2 | Negativ geladenes Ion | Anion | Kation ; Proton ; Radikal | Anionen wandern zur Anode.
1 | Stoff aus nur einer Atomsorte | Element | Verbindung ; Gemisch ; Lösung | Zum Beispiel Eisen oder Sauerstoff.
1 | Reinstoff aus mehreren Elementen | Verbindung | Element ; Gemisch ; Legierung | Zum Beispiel Wasser oder Kochsalz.
2 | Gemisch aus mehreren Metallen | Legierung | Emulsion ; Verbindung ; Suspension | Bronze besteht aus Kupfer und Zinn.
2 | Gemisch zweier nicht mischbarer Flüssigkeiten | Emulsion | Suspension ; Lösung ; Legierung | Milch ist eine Emulsion aus Fett und Wasser.
2 | Feststoffteilchen in einer Flüssigkeit | Suspension | Emulsion ; Lösung ; Nebel | Zum Beispiel Lehmwasser.
2 | Flüssigkeitströpfchen in einem Gas | Nebel | Rauch ; Schaum ; Suspension | Rauch dagegen enthält feste Teilchen.
1 | Übergang von fest zu flüssig | Schmelzen | Verdampfen ; Erstarren ; Kondensieren | Eis schmilzt bei 0 °C.
1 | Übergang von flüssig zu fest | Erstarren | Schmelzen ; Sublimieren ; Verdampfen | Bei Wasser sagt man Gefrieren.
1 | Übergang von gasförmig zu flüssig | Kondensieren | Verdampfen ; Schmelzen ; Erstarren | So entstehen Tropfen am kalten Fenster.
2 | Übergang von fest direkt zu gasförmig | Sublimieren | Resublimieren ; Schmelzen ; Kondensieren | Trockeneis sublimiert.
1 | Reaktion eines Stoffs mit Sauerstoff | Oxidation | Reduktion ; Neutralisation ; Destillation | Dabei entsteht ein Oxid.
2 | Abgabe von Elektronen | Oxidation | Reduktion ; Hydrolyse ; Neutralisation | Merke: Oxidation gibt Elektronen ab.
2 | Aufnahme von Elektronen | Reduktion | Oxidation ; Dissoziation ; Synthese | Reduktion und Oxidation laufen gemeinsam ab.
2 | Reaktion mit Elektronenübertragung | Redoxreaktion | Neutralisation ; Fällung ; Lösung | Oxidation und Reduktion zugleich.
1 | Säure und Base reagieren miteinander | Neutralisation | Oxidation ; Destillation ; Filtration | Es entstehen Salz und Wasser.
2 | Reaktion, die Wärme abgibt | exotherm | endotherm ; isotherm ; neutral | Verbrennungen sind exotherm.
2 | Reaktion, die Wärme aufnimmt | endotherm | exotherm ; isotherm ; katalytisch | Sie braucht ständig Energie von außen.
2 | Beschleunigt eine Reaktion, ohne verbraucht zu werden | Katalysator | Indikator ; Reaktant ; Lösungsmittel | Er senkt die Aktivierungsenergie.
2 | Zeigt durch Farbe Säuren oder Basen an | Indikator | Katalysator ; Isotop ; Emulgator | Universalindikator wird in Säure rot.
2 | Atome gleicher Protonen-, aber anderer Neutronenzahl | Isotope | Ionen ; Isomere ; Moleküle | Zum Beispiel C-12 und C-14.
3 | Gleiche Summenformel, andere Struktur | Isomere | Isotope ; Polymere ; Ionen | Butan und Isobutan sind Isomere.
2 | Ausgangsstoffe einer Reaktion | Edukte | Produkte ; Katalysatoren ; Oxide | Aus Edukten werden Produkte.
2 | Endstoffe einer Reaktion | Produkte | Edukte ; Reagenzien ; Isotope | Aus Edukten werden Produkte.
3 | Zerlegung eines Stoffs durch elektrischen Strom | Elektrolyse | Hydrolyse ; Destillation ; Synthese | Wasser wird dabei zu Wasserstoff und Sauerstoff.
3 | Stoffmenge von 6,022 · 10²³ Teilchen | ein Mol | ein Gramm ; ein Liter ; ein Pascal | Das ist die Avogadro-Zahl.
3 | Fähigkeit, Bindungselektronen anzuziehen | Elektronegativität | Ionisierungsenergie ; Leitfähigkeit ; Wertigkeit | Fluor hat den höchsten Wert.
3 | Protonendonator nach Brønsted | Säure | Base ; Salz ; Katalysator | Säuren geben Protonen ab, Basen nehmen sie auf.
3 | Langkettiges Molekül aus vielen gleichen Bausteinen | Polymer | Monomer ; Isomer ; Dimer | Kunststoffe sind Polymere.
3 | Fester Stoff, der aus einer Lösung ausfällt | Niederschlag | Filtrat ; Destillat ; Katalysator | Silberchlorid ist ein weißer Niederschlag.
`,
);

const BASICS = readSheet(
  'chemie.grundlagen',
  'Grundlagen der Chemie',
  `
1 | Welche Teilchen sitzen im Atomkern? | Protonen und Neutronen | Elektronen ; Moleküle ; Ionen | Die Elektronen bilden die Hülle.
1 | Welche Ladung hat ein Elektron? | negativ | positiv ; neutral ; wechselnd | Protonen sind positiv, Neutronen neutral.
1 | Welche Ladung hat ein Neutron? | keine | positiv ; negativ ; doppelt positiv | Der Name sagt es: neutral.
1 | Welchen pH-Wert hat reines Wasser? | 7 | 0 ; 14 ; 3 | pH 7 ist neutral.
1 | Welcher pH-Wert ist sauer? | 3 | 7 ; 9 ; 12 | Unter 7 ist sauer, über 7 basisch.
1 | Welcher pH-Wert ist stark basisch? | 13 | 1 ; 5 ; 7 | Je höher über 7, desto basischer.
1 | Bei wie viel Grad siedet Wasser (Normaldruck)? | 100 °C | 80 °C ; 90 °C ; 120 °C | Mit sinkendem Luftdruck sinkt der Siedepunkt.
1 | Welches Gas brauchen Flammen? | Sauerstoff | Stickstoff ; Helium ; Kohlenstoffdioxid | Ohne Sauerstoff erstickt eine Flamme.
1 | Welches Gas macht den größten Teil der Luft aus? | Stickstoff | Sauerstoff ; Kohlenstoffdioxid ; Wasserstoff | Rund 78 % der Luft sind Stickstoff.
1 | Wie viel Sauerstoff enthält Luft ungefähr? | 21 % | 50 % ; 78 % ; 5 % | Der Rest ist vor allem Stickstoff.
1 | Wie trennt man Sand und Wasser? | Filtrieren | Magnet ; Verbrennen ; Mischen | Der Sand bleibt im Filter zurück.
1 | Wie trennt man Salz aus Salzwasser? | Eindampfen | Filtrieren ; Sieben ; Magnet | Das Wasser verdampft, das Salz bleibt.
2 | Welches Verfahren trennt nach Siedepunkten? | Destillation | Filtration ; Extraktion ; Zentrifugieren | So gewinnt man Alkohol aus Wein.
2 | Welches Verfahren trennt Farbstoffe im Filzstift? | Chromatografie | Destillation ; Magnettrennung ; Sieben | Die Farbstoffe wandern verschieden weit.
1 | Wie weist man Wasserstoff nach? | Knallgasprobe | Glimmspanprobe ; Kalkwasserprobe ; Lackmustest | Es knallt oder pfeift beim Entzünden.
1 | Wie weist man Sauerstoff nach? | Glimmspanprobe | Knallgasprobe ; Kalkwasserprobe ; Flammenfärbung | Ein glimmender Span flammt auf.
2 | Wie weist man Kohlenstoffdioxid nach? | Kalkwasserprobe | Glimmspanprobe ; Knallgasprobe ; Silbernitrat | Kalkwasser wird trüb.
2 | Was entsteht aus Säure und Lauge? | Salz und Wasser | Gas und Metall ; nur Wasser ; Alkohol | Das ist die Neutralisation.
2 | Welche Bindung hält Kochsalz zusammen? | Ionenbindung | Atombindung ; Metallbindung ; Wasserstoffbrücke | Natrium- und Chlorid-Ionen ziehen sich an.
2 | Welche Bindung verbindet Nichtmetallatome? | Atombindung | Ionenbindung ; Metallbindung ; Magnetismus | Die Atome teilen sich Elektronenpaare.
2 | Warum leiten Metalle Strom? | frei bewegliche Elektronen | bewegliche Protonen ; feste Ionen ; viele Neutronen | Man spricht vom Elektronengas.
2 | Wie viele Elektronen fasst die erste Schale? | 2 | 8 ; 1 ; 18 | Die zweite Schale fasst acht.
2 | Was bleibt bei jeder Reaktion gleich? | Gesamtmasse | Farbe ; Temperatur ; Aggregatzustand | Das ist der Satz von der Erhaltung der Masse.
2 | Was besagt die Oktettregel? | acht Außenelektronen | acht Protonen ; acht Schalen ; acht Neutronen | Atome streben eine volle Außenschale an.
2 | Was gibt die Massenzahl an? | Protonen und Neutronen | nur Protonen ; nur Elektronen ; Zahl der Schalen | Elektronen sind fast masselos.
2 | Welche Farbe zeigt Natrium in der Flamme? | gelb | grün ; violett ; blau | Kalium färbt die Flamme violett.
3 | Welche Farbe zeigt Kupfer in der Flamme? | grün | gelb ; violett ; rot | Darum gibt es grünes Feuerwerk.
2 | Was entsteht beim Rosten? | Eisenoxid | Eisensulfid ; Kohlenstoff ; Zinkoxid | Eisen reagiert mit Sauerstoff und Wasser.
3 | Wie rechnet man die Stoffmenge aus? | n = m : M | n = M : m ; n = m · M ; n = V · c² | Masse geteilt durch molare Masse.
3 | Wie viele Bindungen geht Kohlenstoff ein? | 4 | 2 ; 3 ; 6 | Er hat vier Außenelektronen.
3 | Wie heißt die Kraft zwischen Wassermolekülen? | Wasserstoffbrücken | Ionenbindung ; Metallbindung ; Kernkraft | Darum siedet Wasser erst bei 100 °C.
3 | Was entsteht bei vollständiger Verbrennung von Methan? | CO₂ und H₂O | CO und H₂ ; C und O₂ ; nur CO₂ | CH₄ + 2 O₂ → CO₂ + 2 H₂O.
3 | Welche Teilchen machen Lösungen sauer? | H₃O⁺-Ionen | OH⁻-Ionen ; Na⁺-Ionen ; Cl⁻-Ionen | Oxonium-Ionen senken den pH-Wert.
3 | Welche Teilchen machen Lösungen basisch? | OH⁻-Ionen | H₃O⁺-Ionen ; Cl⁻-Ionen ; K⁺-Ionen | Hydroxid-Ionen heben den pH-Wert.
2 | Welches Modell beschreibt Elektronen auf Bahnen? | Schalenmodell | Kugelmodell ; Rosinenkuchenmodell ; Teilchenmodell | Es geht auf Niels Bohr zurück.
`,
);

export const CHEMIE: readonly TaskSource[] = [
  { topic: 'chemie.symbole', tasks: symbols() },
  { topic: 'chemie.periodensystem', tasks: table() },
  { topic: 'chemie.formeln', tasks: FORMULAS },
  { topic: 'chemie.begriffe', tasks: TERMS },
  { topic: 'chemie.grundlagen', tasks: BASICS },
];
