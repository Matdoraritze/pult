// Deutsche Sätze zerlegen: Text säubern, Sätze trennen, finites Verb finden, Sätze in Fragen umstellen.
// Bewusst einfache Regeln, die lieber einen Satz auslassen, als eine schiefe Frage zu bilden.

export const MONTHS = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember';

const ABBR = new Set(
  'z b d h u a o ä dr prof nr v chr n st bzw ca jh jhd jhdt mio mrd geb gest etc usw vgl abb s sog evtl ggf inkl max min str hl kgl ehem dt frz engl lat griech bspw ff f hrsg bd art abs kap ing dipl med jun sen co vs resp'.split(' '),
);
/** Wörter, die fast immer einen neuen Satz eröffnen */
const OPENERS = new Set(
  'Der Die Das Ein Eine Einen Einem Er Sie Es Im In Am An Auf Aus Bei Nach Mit Von Vor Seit Durch Für Zu Zur Zum Um Ab Bis Als Da Dann Danach Damit Dadurch Deshalb Daher Darum Dabei Dort Doch Aber Auch Viele Alle Diese Dieser Dieses Diesen Wegen Während Trotz Trotzdem Obwohl Weil Wenn Bereits Schon Erst So Nun Sein Seine Seinen Ihr Ihre Ihren Zwischen Unter Gegen Ohne Zwar Man Wer Was Wie Warum Welche'.split(' '),
);

/** Zeilenumbrüche, Trennstriche und Beiwerk aus Buchseiten entfernen. Absätze bleiben als Leerzeile erhalten. */
export function cleanText(raw: string): string {
  const lines = raw
    .replace(/\r/g, '')
    .replace(/[\u00ad\u200b]/g, '')
    .replace(/[„“”«»]/g, '"')
    .replace(/[‚‘’`´]/g, "'")
    .replace(/[\u2010\u2011]/g, '-')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim());
  const out: string[] = [];
  let cur = '';
  // übliche Zeilenlänge: Eine deutlich kürzere Zeile ohne Satzzeichen ist eine Überschrift
  const lengths = lines.filter((l) => l.length > 12).map((l) => l.length).sort((a, b) => a - b);
  const usual = lengths[Math.floor(lengths.length * 0.6)] ?? 0;
  const flush = () => {
    if (cur) out.push(cur);
    cur = '';
  };
  for (const [i, line] of lines.entries()) {
    // Seitenzahlen, Quellen- und Bildkennungen
    if (!line || /^\d{1,3}$/.test(line) || /^(?:Abb\.?|Bild|M|Q|D|T)\s?\d{1,3}[a-z]?$/i.test(line) || /^[^\p{L}\d]+$/u.test(line)) {
      flush();
      continue;
    }
    const text = line.replace(/^(?:[•●▪■–—*-]|\d{1,2}[.)])\s+(?=\p{L})/u, '').replace(/^(?:M|Q|D|T)\s?\d{1,3}[a-z]?\s+(?=\p{Lu})/u, '');
    const bullet = text !== line && /^[•●▪■–—*-]/.test(line);
    if (bullet) flush();
    // Zwischenüberschrift mitten im Text: nach einem Satzende, kurz, und danach beginnt etwas Neues
    if (cur && /[.!?]["')]?$/.test(cur) && text.length < usual * 0.72 && heading(text) && /^["\p{Lu}\d]/u.test(lines[i + 1] ?? '')) {
      flush();
      out.push(text);
      continue;
    }
    // Überschriften: kurz, ohne Satzzeichen am Ende, danach geht es groß weiter
    if (!cur) cur = text;
    else if (/[\p{L}]-$/u.test(cur) && /^\p{Ll}/u.test(text) && !/^(?:und|oder|bzw)\b/.test(text)) cur = cur.slice(0, -1) + text;
    else if (/[\p{L}]-$/u.test(cur) && /^\p{Lu}/u.test(text)) cur += text;
    else if (heading(cur) && /^["\p{Lu}\d]/u.test(text)) {
      flush();
      cur = text;
    } else cur += ` ${text}`;
  }
  flush();
  return out.join('\n\n');
}

/** Sieht die (bisher allein stehende) Zeile wie eine Überschrift aus? */
function heading(line: string): boolean {
  if (/[.!?:;,]$/.test(line) || line.length > 64) return false;
  const words = line.split(' ');
  if (words.length > 9) return false;
  // Zeilen, die mitten im Satz enden, haben meist ein Verb oder enden klein
  return /^\p{Lu}/u.test(line) && !/\p{Ll}/u.test(words[words.length - 1][0]) && findVerb(words) < 0;
}

export interface Sentence {
  text: string;
  /** Nummer des Absatzes */
  para: number;
}

/** Text in Sätze trennen (Abkürzungen, Ordnungszahlen und Herrschernamen trennen nicht). */
export function sentences(clean: string): Sentence[] {
  const out: Sentence[] = [];
  clean.split(/\n{2,}/).forEach((para, pi) => {
    let start = 0;
    for (let i = 0; i < para.length; i++) {
      const ch = para[i];
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;
      let j = i + 1;
      while (j < para.length && /["')\]]/.test(para[j])) j++;
      if (j < para.length && para[j] !== ' ') continue;
      const rest = para.slice(j + 1);
      if (ch === '.' && rest && !endsHere(para.slice(start, i), rest)) continue;
      push(para.slice(start, j), pi);
      start = j + 1;
    }
    push(para.slice(start), pi);
  });
  function push(s: string, para: number) {
    const t = s.trim();
    if (t) out.push({ text: t, para });
  }
  return out;
}

function endsHere(before: string, rest: string): boolean {
  const next = /^["'(]*([\p{L}\d]+)/u.exec(rest)?.[1] ?? '';
  if (/^\p{Ll}/u.test(next)) return false;
  const token = /([\p{L}\d]+)$/u.exec(before)?.[1] ?? '';
  // „1. Weltkrieg“, „14. Juli“ – aber „… im Jahr 1789. Danach“ endet
  if (/^\d{1,2}$/.test(token)) return OPENERS.has(next) && !/(?:am|den|dem|der|des|im|vom|zum) \d{1,2}$/i.test(before);
  if (/^[IVXLC]+$/.test(token)) return OPENERS.has(next);
  if (/^\p{L}$/u.test(token) || ABBR.has(token.toLowerCase())) {
    // „v. Chr.“ kann am Satzende stehen
    return token === 'Chr' && OPENERS.has(next);
  }
  return true;
}

// ---------------------------------------------------------------- Finites Verb

const VERBS = new Set(
  (
    'war waren wurde wurden ist sind hat haben hatte hatten wird werden kann können konnte konnten muss müssen musste mussten soll sollen sollte sollten will wollen wollte wollten darf dürfen durfte durften ' +
    'begann begannen endete endeten starb starben entstand entstanden kam kamen ging gingen fand fanden gab gaben stand standen nahm nahmen fiel fielen rief riefen schloss schlossen trat traten zog zogen verlor verloren gewann gewannen ' +
    'schrieb schrieben hielt hielten ließ ließen brach brachen erhielt erhielten verbot verboten übernahm übernahmen unterschrieb unterschrieben zwang zwangen trug trugen lag lagen blieb blieben hieß hießen sprach sprachen traf trafen ' +
    'griff griffen schlug schlugen wuchs wuchsen sank sanken stieg stiegen floh flohen befahl befahlen erschien erschienen beschloss beschlossen bestand bestanden betrug betrugen brachte brachten dachte dachten kannte kannten nannte nannten sah sahen ' +
    'tat taten galt galten half halfen erschoss erschossen verlieh verliehen erließ erließen unterlag unterlagen überfiel überfielen marschierte entschied entschieden vertrieb vertrieben zerfiel zerfielen gebar umfasste ' +
    'löste lösten führte führten machte machten setzte setzten stürzte stürzten krönte krönten eroberte eroberten besetzte besetzten gründete gründeten erklärte erklärten forderte forderten siegte siegten besiegte besiegten regierte regierten herrschte herrschten ' +
    'bildet bilden besteht bestehen gilt gelten liegt liegen heißt heißen bezeichnet bezeichnen bedeutet bedeuten beginnt beginnen endet enden entsteht entstehen führt führen gehört gehören gibt geben nennt nennen steht stehen findet finden ' +
    'enthält enthalten dient dienen regelt regeln schützt schützen nimmt nehmen wandelt wandeln umfasst umfassen beschreibt beschreiben erhält erhalten lebt leben wirkt wirken verbindet verbinden'
  ).split(' '),
);
const NOT_VERB = new Set('heute seiten arten weiten geraten zeiten hätten sechsten siebten achten neunten zehnten seite gestern leute weite breite mitte bitte hätte könnte müsste sollte alte letzte erste zweite dritte vierte fünfte beste größte gesamte bekannte sogenannte genannte gute kalte harte rechte echte dichte leichte schlechte späte hunderte tausende mitten unten hinten konnten selten letzten ersten zweiten besten meisten alten gesamten bekannten'.split(' '));
const BEFORE_ADJ = /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|kein|keine|sein|seine|seinen|ihr|ihre|ihren|im|am|zum|zur|vom|beim|mit|von|viele|einige|alle|mehrere|dieser|diese|dieses|diesen|als|und|sehr|so)$/i;

/** Bekanntes Verb oder regelmäßige Vergangenheitsform (ohne Eigenschaftswörter auf -te)? */
export const isPastVerb = (w: string) => VERBS.has(w) || (/te$/.test(w) && w.length > 5 && !NOT_VERB.has(w));

/** Stelle des finiten Verbs im Hauptsatz (−1 = nicht sicher gefunden). */
export function findVerb(words: readonly string[], from = 1): number {
  for (let i = from; i < words.length; i++) {
    const raw = words[i];
    if (/,$/.test(words[i - 1] ?? '')) return -1; // Einschub oder Nebensatz vor dem Verb: zu unsicher
    const w = raw.replace(/[,;:.!?"]+$/, '');
    if (!/^\p{Ll}+$/u.test(w)) continue;
    const prev = words[i - 1] ?? '';
    if (VERBS.has(w) && !BEFORE_ADJ.test(prev.replace(/["']/g, ''))) return i;
    const afterNoun = /^["']?[\p{Lu}\d]/u.test(prev);
    // Vorsilbe vor einem bekannten Verb: „entließ“, „besiegte“, „zerbrach“
    const stem = /^(?:ent|ver|be|er|zer|über|unter|hinter|miss|voll)(\p{Ll}{3,})$/u.exec(w)?.[1];
    if (stem && VERBS.has(stem) && afterNoun) return i;
    // regelmäßige Vergangenheit nach einem Substantiv oder Namen: „Napoleon eroberte …“
    if (/ten?$/.test(w) && w.length > 4 && !NOT_VERB.has(w) && afterNoun) return i;
  }
  return -1;
}

const LOWER_START = /^(?:Der|Die|Das|Den|Dem|Des|Ein|Eine|Einen|Einem|Einer|Kein|Keine|Viele|Einige|Mehrere|Alle|Beide|Zahlreiche|Tausende|Hunderte|Sein|Seine|Seinen|Ihr|Ihre|Ihren|Diese|Dieser|Dieses|Im|In|Am|An|Auf|Aus|Bei|Nach|Mit|Von|Vor|Durch|Für|Zu|Zur|Zum|Um|Als|Auch|Erst|Bereits|Schon|Rund|Etwa|Fast|Weite|Große|Immer|Zwei|Drei|Vier|Fünf|Zehn|Weil|Da|Unter|Zwischen|Gegen|Ohne|Sogar|Nur)$/;

/** Satzanfang kleinschreiben, wenn dort kein Substantiv oder Name steht. */
export function lowerFirst(s: string): string {
  const [first, second = ''] = s.split(' ');
  if (LOWER_START.test(first)) return s[0].toLowerCase() + s.slice(1);
  // Adjektiv vor Substantiv: „Französische Truppen“ – aber „Französische Revolution“ ist ein Eigenname
  if (/(?:ische|ischen|ischer|liche|lichen|reiche|große|neue|junge|arme|adlige|weitere|andere)$/.test(first) && /^\p{Lu}/u.test(second) && !/^(?:Revolution|Reich|Republik|Nationalversammlung|Kaiser|König|Krieg|Bund)/.test(second)) return s[0].toLowerCase() + s.slice(1);
  return s;
}

export interface Clause {
  /** Satzglied vor dem Verb */
  front: string;
  verb: string;
  /** alles nach dem Verb, ohne Schlusszeichen */
  rest: string;
}

/** Hauptsatz an der Verbstelle auftrennen. */
export function splitClause(sentence: string): Clause | null {
  const t = sentence.replace(/[.!]+["']?$/, '').trim();
  const words = t.split(' ');
  const v = findVerb(words);
  if (v < 1 || v > 12) return null;
  return { front: words.slice(0, v).join(' '), verb: words[v].replace(/,$/, ''), rest: words.slice(v + 1).join(' ') };
}

export const squeeze = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[,;\s]+|[,;\s]+$/g, '')
    .trim();

/** Frage bauen: Fragewort + Verb + Satzglied + Rest. */
export function ask(word: string, verb: string, subject: string, rest: string): string {
  return `${squeeze(`${word} ${verb} ${lowerFirst(subject)} ${rest}`)}?`;
}

/** Am ersten Nebensatz abschneiden, wenn der Teil davor für sich steht. */
export function trimTail(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.search(/,\s(?:der|die|das|den|dem|welche[rsn]?|wobei|obwohl|während|indem|um|als|weil|da|sodass|damit|bevor|nachdem|wo|wodurch|womit|in der|in dem|bei dem|bei der)\s/);
  return cut > 12 ? s.slice(0, cut) : s;
}
