// Worttrennung für Antworttafeln und Fragekarte: eine gute Trennstelle nahe der Wortmitte.
// Am liebsten an der Fuge zwischen zwei Wortteilen („Rückfahr-karte“, „Mittag-essen“), sonst zwischen zwei Sprechsilben
// („Schmet-terling“). Die Wortteile sind an den Trennmustern von TeX geprüft; im Deutschen stimmen damit rund 95 % der
// Trennungen. Die vollständigen Trennmuster wären fünfzigmal so groß.

const VOWEL = /[aeiouyäöüàáâãåæèéêëìíîïòóôõøœùúûýÿāēīōūąęįųаеёиоуыэюяіїє]/;

/** Laute aus mehreren Buchstaben bleiben zusammen und zählen wie ein Konsonant. */
const SOUNDS: Record<string, string[]> = {
  de: ['sch', 'ch', 'ck', 'ph', 'th', 'qu'],
  en: ['tch', 'ch', 'ck', 'ph', 'th', 'sh', 'gh', 'wh', 'qu'],
  fr: ['ch', 'ph', 'th', 'gn', 'qu', 'gu'],
  es: ['ch', 'll', 'rr', 'qu'],
  it: ['ch', 'gh', 'gn', 'gl', 'sc', 'qu'],
};
/** Konsonanten, mit denen zusammen eine Silbe beginnt: Fa-brik, Pro-blem, Hand-schrift. */
const ONSET = /^[bcdfgkptv]r$|^[bcfgkp]l$|^sch[lrmnw]$/;
/** Ebenso s mit t oder p, wenn davor noch ein Konsonant steht: Burg-stall, Rück-sprung. */
const HISS = /^s[tp][rl]?$/;
/** Zwei und mehr Konsonanten, mit denen ein Wortteil beginnen kann (nicht „chr“ nach s, nicht „nm“). */
const START = /^(?:sch[lrmnw]?|s[cklmnptwhqz][lr]?|[bcdfgkptvw]r|[bcfgkp]l|ph[rl]?|th[rw]?|ch[rl]?|kn|gn|pf[rl]?|ps|qu|rh|ts|tw|wh|zw|dsch)$/;

interface Parts {
  /** So beginnt der hintere Wortteil. */
  heads: Set<string>;
  /** So endet der vordere Wortteil. */
  tails: Set<string>;
  /** Häufige Silbenanfänge und Silbenenden, die der Regel sonst entgehen. */
  starts: Set<string>;
  ends: Set<string>;
}

const PARTS: Record<string, Parts> = {
  de: {
    heads: words(
      'abfall abgabe abhäng ablauf abschluss abschnitt absicht abstand abteil adresse alarm album alltag analyse anfall ' +
      'anfang angabe angebot angriff anlage anruf anschluss anspruch anteil antrag antwort anwalt anzeige anzug apfel ' +
      'apotheke arbeit artig arznei arzt aufbau aufenthalt aufführ aufgabe aufgang auflage aufnahme aufsatz auftrag ' +
      'auftritt aufzug ausbildung ausdruck ausflug ausgabe ausgang auskunft aussage aussicht ausstellung austausch ' +
      'ausweis auto bad bahn ball band bank bar bau berg beruf beschreib besuch betrieb bett bewegung bild birne blatt ' +
      'blick blume boden boot brief brille brot bruch bruder brunnen brücke buch bude burg bus bühne büro dame decke ' +
      'dieb dienst dorf druck eigenschaft eingang einheit einrichtung einsatz eintritt element eltern energie ereignis ' +
      'erfahrung ergebnis erklärung erlaubnis erlebnis ernähr experiment experte export fach fahr fall familie fang ' +
      'farbe feder fehler feier feld fenster fern fertig fest feuer figur film finger fisch flasche fleisch flug fluss ' +
      'folge forder form forsch frage frau frei freund frisch frucht frühstück fähig förmig führ gang garten gast ' +
      'gebiet geburt gebäude gefahr gefühl geld gelände gericht gerät geschenk geschichte geschirr geschäft gesetz ' +
      'gespräch gesund getränk gewicht glas grenze griff grund gruppe gürtel hafen haken halle hals halt hand haus haut ' +
      'heft heim heit heizung hemd herr hilfe holz hotel huhn hund höhe hörnchen index industrie information ingenieur ' +
      'institut instrument interview jacke jahr jugend junge kaffee kampf kanne karte kasse kasten katze kauf keit ' +
      'keller kerze kette kind kino kirche kirsche kiste klasse kleid klima knopf koch koffer kontroll kopf korb kraft ' +
      'krank kraut kreis kreuz krieg kuchen kugel kultur kunde kunst kurs kurz käfer käse körper küche lade lager land ' +
      'lauf leer lehr leihe leiter lern lese leute linie liste loch luft lust länder löffel lösung macht mahlzeit maler ' +
      'mangel mann mantel marke markt maschine material mauer maß medizin meer meister melde menge mensch messer minute ' +
      'mittel monat musik mutter mädchen mäßig möbel mütze nachricht nacht nadel nagel nase nehmen netz niveau nummer ' +
      'obst oper orchester ordner ordnung organisation paar papier park partner party pause person pfanne pflanze ' +
      'pflege pflicht pilz plan platte platz polizei post preis presse problem produkt programm prüf pulver punkt puppe ' +
      'quelle radio rahmen rasen raum rechnung rede regal regel reich rest rezept richt risiko rohr ruf saal sache sack ' +
      'saft salat salz sam sand satz sauger schaden schaf schal schatten schein schere schicht schiff schild schirm ' +
      'schlafen schlag schlange schloss schluss schlüssel schmutz schnee schneider schokolade schrank schraube schreib ' +
      'schrift schritt schuh schuld schule schutz schwein schwester schüler schüssel see seife seil seite sekunde ' +
      'sendung senf sessel sicher sicht sieger signal sitz socke sofa sohn soldat sommer sonne sorge soße spaß speise ' +
      'spiegel spiel sprache spray sprung spur spüle stadt stamm stand start station staub steig stein stelle steuer ' +
      'stich stift stimme stock stoff strafe strand strauß straße strecke streifen streit strom student stufe stuhl ' +
      'stunde sturm stück suche suppe system sänger süß tabelle tafel tag tasche tasse taste taxi team technik tee ' +
      'teich teil telefon temperatur teppich termin test text theater thema ticket tier tisch titel tochter tod ' +
      'toilette tomate ton tor tour trainer treffen treppe trockner tropfen tuch tum turnier typ tüte umfang umgebung ' +
      'umschlag umzug unfall unternehmen unterricht unterschied urlaub ursache urteil vater verband verbot verein ' +
      'verkauf verkehr verlust verschmutz versicher versuch vertrag verzeichnis vogel volk voll waffe wagen wahl wald ' +
      'wand wasser wechsel weg weise welt werbung werk wert wesen wetter wiese winter wirt wissen woche wohn wolf wolke ' +
      'wort wunsch wurst wurzel wächter wäsche würdig zahl zahn zange zaun zeichen zeit zelt zentrum zettel zeug ziege ' +
      'ziel zimmer zirkus zitrone zone zoo zucker zug zunge zustand zweck ärzt öffner übergang übersetz übung',
    ),
    tails: words(
      'abend abfahrts abfall aller alltags arbeits aufgaben auto außen baby bahn bauern baum berufs besuchs bilder ' +
      'blitz blumen brief brillen brot bröt brücken bundes butter bücher computer damen donners doppel durch ehren eier ' +
      'eigen einkaufs einzel eisen eltern empfangs essens fahrrad familien feder fehler ferien fern feuer fieber finger ' +
      'flaschen fleisch flug fluss foto frauen frei freizeit freuden freund friedens früh frühstücks fuß fußball führer ' +
      'garten geburts gefühls geheim geld gemüse gepäck geschenk geschichts geschäfts gesell gesichts getränke gewitter ' +
      'glas glücks gold groß gruppen gummi hafen hals handels haupt hausauf heits herbst herren himmels hinter hitze ' +
      'hoch hochzeits holz honig hotel hühner jahres jugend kaffee kartoffel katzen keits kinder kino klassen kleider ' +
      'kletter klima knall koch kopf kranken kuchen kugel kunst kurz käse körper küchen landes lebens leder lehrer ' +
      'liebes lings links luft marien markt maschinen meeres mehr meister menschen milch mittags mittel mittwoch monats ' +
      'mond morgen mutter mädchen märchen müll nachbar nachrichten natur nebel neben notfall nuss ober oster papier ' +
      'parkplatz pausen pferde pflanzen polizei preis privat puppen quer radio rasen rechts regen regenbogen reihen ' +
      'riesen rohr rosen rund sach salat salz sammel sauer schafts schatten schiffs schlaf schlangen schnee schnell ' +
      'schokoladen schrauben schutz schwieger schüler see seiten selbst silber sommer sonder sonnen sonntags spitzen ' +
      'sport sprach staats stadt staub stellen steuer straßen strom stunden suppen süd tafel tages tank taschen tennis ' +
      'tiefen tions todes tomaten topf traum treppen trink trocken täts tür ungs unter urlaubs verkehrs vogel vokabel ' +
      'volks vor vorder wasser weihnachts welt welten wetter wider wieder winter wochen wolken wort wörter zahn zeichen ' +
      'ziel zimmer zitronen zucker zukunfts zurück zusammen zwiebel zwischen über',
    ),
    starts: words(
      'anl aussch best del dru entz fal fek fel fens fin gas industr kei koh komme lerin lig lings lung lys mas men mon ' +
      'mus nig nik nis nung organ oxid para pfl pisch pla pro recht rig rung schu sie sphär spi sprach stad stehen ' +
      'stell stimm stoss studi sung ten teri therap thes tig tik tio tis tiv trag träg tung vat ver wur zeh zei',
    ),
    ends: words(
      'andels assen ausge chafts chluss eichen enab euro eutsch fünf heo hydro iegs ions ium kampf königs medi nter ' +
      'ochen ocken ohlen opera rbeits reichs rfah risiko rkehrs saus sieben stoff syn triebs tronen ttel ver waffen ähn',
    ),
  },
  en: {
    heads: words(
      'able ably ache back bag ball band bar bath beam bell berry bird board boat body bone book boot bow box boy brain ' +
      'brake brand bread break bridge brow brush building burger burn cake call car case castle catcher chair child ' +
      'cious cling cloth coat corn count course craft crow cup cut daughter day dog door down dream dress drive drop ' +
      'dust face fall father field fight film fire fish flower fly folk foot form frame fruit ful fund gate gious girl ' +
      'glass grass green ground group guard guide hand head heart hold hole hood hook house ing ity keeper kick land ' +
      'language less light line lion load lock lord mail maker man mark mate meal men mill mind mother motor mouse ' +
      'mouth name neck ness night nose nut paint pan paper part pay pen phone piece pipe place plan plate play point ' +
      'port post power press print proof road rock room root sack sail sand screen seat self sell shake shape sheet ' +
      'shell shine ship shirt shoe shop short shot sick side sight sign size skin skirt slide smith some song space ' +
      'speak spoon spread stage stain stand star stick stone store storm strap stream string suit tail tape taste test ' +
      'text tie tight time tious tip tooth top town track tube turn type under view wall ward ware warm wash watch ' +
      'water wave way weight wheel whelming where while wife wind wise woman wood word work world worm worth writer ' +
      'yard'
    ),
    tails: words(
      'after air any appear athlet back base beach birth black blood blue board book bread break broad butter candle ' +
      'car cheer child clock cloud commu cow cross danger day design door double down draw dress drum earth every ' +
      'exhaust explor extreme eye face fairy farm favour finger fire fish flash flower foot foreign friend fright frost ' +
      'full gentle gold grand grass green ground hand head heart high home honey horse house inhab inter key lady land ' +
      'letter life light lip main mean milk moon motor mountain mouth news night north note opportu out over paint ' +
      'paper pepper percent play pocket police pop rail rain report rock round school screen shoe short silver skate ' +
      'sky slow smart snow some south spot spring star steam stomach street strong suit summer sun super sweet table ' +
      'teen there time tooth trav under univer walk wash water week what wheel when white wild wind window wood work ' +
      'wrist yester'
    ),
    starts: words(
      'cal cat cence cent cep cia cid cle colo fie for gan gis graphi mas mon mou nes nia ogist ogy phy pla plic pos ' +
      'raphy sion sis siv som son sor sur tain tari tent tial tifi tio tiv tud ture',
    ),
    ends: words(
      'abil atri ber con dis ead fer ful hyper ibil ick ifi iza lti nder ner ock ogi ommu onal posi psy ral sion struc ' +
      'sub sur syn tch ual',
    ),
  },
};

function words(list: string): Set<string> {
  return new Set(list.split(' '));
}

/** Silbengrenzen: Vor dem letzten Konsonanten zwischen zwei Vokalen beginnt die nächste Silbe. */
function syllables(w: string, lang: string): number[] {
  const sounds = SOUNDS[lang] ?? SOUNDS.de;
  // Stummes e am englischen Wortende: com-pletely, nicht comple-tely
  const mute = lang !== 'en' ? -1 : /[^aeiouy]ely$/.test(w) ? w.length - 3 : /[^aeiouydt]ed$|[^aeiouycghsxz]es$/.test(w) ? w.length - 2 : -1;
  const at: number[] = [];
  const vowel: boolean[] = [];
  for (let i = 0; i < w.length; ) {
    let s = sounds.find((x) => w.startsWith(x, i));
    // Gast-haus, Wurst-haut: Nach einem Konsonanten gehören t und h zu verschiedenen Wörtern
    if (s === 'th' && lang === 'de' && i && !VOWEL.test(w[i - 1])) s = undefined;
    at.push(i);
    vowel.push(!s && i !== mute && VOWEL.test(w[i]));
    i += s ? s.length : 1;
  }
  at.push(w.length);
  const out: number[] = [];
  for (let k = 1; k < vowel.length; k++) {
    if (vowel[k] || !vowel[k - 1]) continue;
    let end = k;
    while (end < vowel.length && !vowel[end]) end++;
    if (end === vowel.length) break;
    const group = (from: number) => w.slice(at[from], at[end]);
    const before = w.slice(0, at[k]);
    const prefixed = lang === 'de' ? /^[bg]e$/.test(before) && HISS.test(group(k)) : lang === 'en' && /^(?:de|re|pre)$/.test(before) && /^s(?:cr|tr|p[ol])/.test(w.slice(at[k]));
    if (prefixed) {
      out.push(at[k]); // be-stellen, Ge-spräch, pre-scription
      continue;
    }
    let cut = end - 1;
    if (end - k >= 2 && ONSET.test(group(end - 2))) cut = end - 2;
    if (lang !== 'fr' && lang !== 'es') cut = [end - 3, end - 2].find((i) => i > k && HISS.test(group(i))) ?? cut;
    if (lang === 'en' && /^(?:ck|tch|gh)$/.test(group(end - 1))) cut = end; // kitch-en, cock-erel
    out.push(at[cut]);
  }
  return out;
}

const fits = (w: string, i: number, heads: Set<string>, tails: Set<string>) => {
  for (let n = 3; n <= 12 && i + n <= w.length; n++) if (heads.has(w.slice(i, i + n))) return true;
  for (let n = 3; n <= 12 && n <= i; n++) if (tails.has(w.slice(i - n, i))) return true;
  return false;
};

/** Kann der hintere Teil ab i so beginnen? */
function sayable(w: string, i: number, lang: string): boolean {
  if (w[i] === 'y' && !VOWEL.test(w[i + 1])) return false; // fairy-tale, nicht fair-ytale
  let end = i;
  while (end < w.length && !VOWEL.test(w[end])) end++;
  if (lang === 'de' && w[i - 1] === 's' && w.startsWith('ch', i)) return false;
  return end - i < 2 || START.test(w.slice(i, end));
}

/**
 * Trennstelle eines langen Wortes nahe der Mitte (Index, vor dem getrennt wird) – oder −1.
 * Beide Teile behalten mindestens drei Buchstaben und einen Vokal. Satzzeichen und Apostrophe zählen nicht mit
 * („Entschul-digung!“, „l’anniver-saire“).
 * @param lang Sprache des Wortes (z. B. „de“, „en“)
 */
export function hyphenPoint(word: string, lang = 'de'): number {
  let core = '';
  let from = 0;
  for (const m of word.matchAll(/\p{L}+/gu)) if (m[0].length > core.length) [core, from] = [m[0], m.index];
  const w = core.toLowerCase();
  if (w.length < 8 || w.length !== core.length) return -1;
  const i = cutPoint(w, lang);
  return i < 0 ? -1 : from + i;
}

/** Text mit weichen Trennstrichen in sehr langen Wörtern (Listen auf schmalen Handys). */
export const softHyphens = (text: string, lang?: string, from = 15) =>
  text.replace(/\S+/g, (w) => {
    if (w.length < from) return w;
    const i = hyphenPoint(w, lang);
    return i < 0 ? w : `${w.slice(0, i)}\u00ad${w.slice(i)}`;
  });

function cutPoint(w: string, lang: string): number {
  const n = w.length;
  // 3 = Wortfuge, 2 = bekannter Silbenrand, 1 = Silbengrenze nach der Regel
  const rank = new Array<number>(n).fill(0);
  for (const i of syllables(w, lang)) rank[i] = 1;
  const parts = PARTS[lang];
  for (let i = 3; parts && i <= n - 3; i++) {
    // run-ning, nicht runn-ing
    if (lang === 'en' && w[i - 1] === w[i - 2] && VOWEL.test(w[i]) && !/[flsz]/.test(w[i - 1])) continue;
    if (!sayable(w, i, lang)) continue;
    if (fits(w, i, parts.heads, parts.tails)) rank[i] = 3;
    else if (fits(w, i, parts.starts, parts.ends)) rank[i] = 2;
  }
  let best = -1;
  let bestScore = Infinity;
  for (let i = 3; i <= n - 3; i++) {
    if (!rank[i] || !VOWEL.test(w.slice(0, i)) || !VOWEL.test(w.slice(i))) continue;
    // Dicht neben einer sichereren Stelle ist die unsichere falsch (Stellen-angebot, nicht Stelle-nangebot)
    if (rank.slice(i - 2, i + 3).some((r) => r > rank[i])) continue;
    const score = Math.abs(i - n / 2) + (rank[i] === 3 ? 0 : rank[i] === 2 ? 1.5 : 2.4);
    if (score < bestScore) [best, bestScore] = [i, score];
  }
  return best;
}
