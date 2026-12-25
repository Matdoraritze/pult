// Deutsche Sätze zerlegen: Text säubern, Sätze trennen, finites Verb finden, Sätze in Fragen umstellen.
// Bewusst einfache Regeln, die lieber einen Satz auslassen, als eine schiefe Frage zu bilden.
import { isAux, isParticiple, maybeAdjective, PARTICLES, verbForm } from './verben';

export const MONTHS = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember';

const ABBR = new Set(
  'z b d h u a o ä dr prof nr v chr n st bzw ca jh jhd jhdt mio mrd geb gest etc usw vgl abb s sog evtl ggf inkl max min str hl kgl ehem dt frz engl lat griech bspw ff f hrsg bd art abs kap ing dipl med jun sen co vs resp'.split(' '),
);
/** Wörter, die fast immer einen neuen Satz eröffnen */
const OPENERS = new Set(
  'Der Die Das Ein Eine Einen Einem Er Sie Es Im In Am An Auf Aus Bei Nach Mit Von Vor Seit Durch Für Zu Zur Zum Um Ab Bis Als Da Dann Danach Damit Dadurch Deshalb Daher Darum Dabei Dort Doch Aber Auch Viele Alle Diese Dieser Dieses Diesen Wegen Während Trotz Trotzdem Obwohl Weil Wenn Bereits Schon Erst So Nun Sein Seine Seinen Ihr Ihre Ihren Zwischen Unter Gegen Ohne Zwar Man Wer Was Wie Warum Welche'.split(' '),
);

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
  // „von 0 bis 14. Lösungen …“ ist ein Satzende, „14. Juli“ nicht
  if (/^\d{1,2}$/.test(token) && /(?:bis|von|unter|über|auf|nur|etwa|rund|Wert|Zahl|beträgt|=|:|mal|durch|minus|plus|und) \d{1,2}$/i.test(before) && /^\p{Lu}/u.test(next) && !new RegExp(`^(?:${MONTHS}|Jahrhundert|Klasse|Weltkrieg)`).test(next)) return true;
  if (/^\d{1,2}$/.test(token)) return OPENERS.has(next) && !/(?:am|den|dem|der|des|im|vom|zum) \d{1,2}$/i.test(before);
  if (/^[IVXLC]+$/.test(token)) return OPENERS.has(next);
  if (/^\p{L}$/u.test(token) || ABBR.has(token.toLowerCase())) {
    // „v. Chr.“ kann am Satzende stehen
    return token === 'Chr' && OPENERS.has(next);
  }
  return true;
}

// ---------------------------------------------------------------- Finites Verb

const NOT_VERB = new Set('heute seiten arten seite gestern leute mitte bitte hunderte tausende mitten unten hinten selten einige einigen vielen wenigen'.split(' '));
const BEFORE_ADJ = /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|kein|keine|keinen|sein|seine|seinen|seiner|ihr|ihre|ihren|ihrer|im|am|zum|zur|vom|beim|mit|von|viele|einige|alle|mehrere|dieser|diese|dieses|diesen|als|und|oder|sehr|so|zu|besonders|neu|gut|frisch|schwer|leicht|stark)$/i;
/** eröffnet einen Nebensatz */
export const SUB_START = /^(?:weil|da|wenn|obwohl|während|nachdem|bevor|als|damit|sobald|solange|falls|indem|ob|dass|sodass|bis|seit|seitdem|wo|wie|warum|je|was|wer)$/i;
/** Bezugswort nach einem Komma: „…, die …“, „…, in dem …“, „…, weil …“ */
const RELATIVE = /^(?:der|die|das|den|dem|deren|dessen|denen|welche[rsnm]?|wo|wobei|wodurch|womit|weil|da|wenn|obwohl|während|also|etwa|insbesondere|genauer|sogenannte?|auch|vor|zum|z\.|d\.)$/;

const bareWord = (w: string) => w.replace(/^["'(]+/, '').replace(/[,;:.!?"')]+$/, '');
const isUpper = (w: string) => /^["'(]?[\p{Lu}\d]/u.test(w);

/** Bekanntes Verb oder regelmäßige Vergangenheitsform (ohne Eigenschaftswörter auf -te)? */
export const isPastVerb = (w: string) => !maybeAdjective(w) && !NOT_VERB.has(w) && (!!verbForm(w) || (/te$/.test(w) && w.length > 5));

/** Steht hier ein gebeugtes Verb? (Umgebung entscheidet über Zweifelsfälle) */
function finiteAt(words: readonly string[], i: number): boolean {
  const w = bareWord(words[i]);
  if (!/^\p{Ll}+$/u.test(w) || NOT_VERB.has(w)) return false;
  const prev = bareWord(words[i - 1] ?? '');
  const next = bareWord(words[i + 1] ?? '');
  const known = verbForm(w);
  const afterNoun = isUpper(words[i - 1] ?? '');
  if (maybeAdjective(w)) return !!known && afterNoun && !isUpper(words[i + 1] ?? '') && !!next;
  if (known) return !BEFORE_ADJ.test(prev) || isAux(w);
  // Vorsilbe vor einem bekannten Verb: „entließ“, „zerbrach“
  const stem = /^(?:ent|ver|be|er|zer|über|unter|hinter|miss|voll|durch|um)(\p{Ll}{3,})$/u.exec(w)?.[1];
  if (stem && verbForm(stem) && afterNoun) return true;
  // regelmäßige Vergangenheit nach einem Substantiv oder Namen: „Napoleon eroberte …“
  if (/ten?$/.test(w) && w.length > 4 && afterNoun && !BEFORE_ADJ.test(prev)) return true;
  return false;
}

/** Stelle des finiten Verbs im Hauptsatz (−1 = nicht sicher gefunden). */
export function findVerb(words: readonly string[], from = 1): number {
  // „Weil die Ernte schlecht war, hungerten viele“: Das Verb folgt auf den Nebensatz
  if (from === 1 && SUB_START.test(words[0] ?? '') && !/^(?:Seit|Bis) \d/.test(words.slice(0, 2).join(' '))) {
    const end = words.findIndex((w, i) => i > 1 && /,$/.test(w) && isVerbish(bareWord(w)));
    if (end > 0) {
      const at = /^(?:so|dann|desto|umso)$/.test(words[end + 1] ?? '') ? end + 2 : end + 1;
      return at < words.length && verbForm(bareWord(words[at])) ? at : -1;
    }
    if (/^(?:Weil|Wenn|Obwohl|Nachdem|Bevor|Sobald|Solange|Falls|Indem|Dass|Je|Was|Wer)$/.test(words[0])) return -1;
  }
  // „Die in Stücke zerlegte Nahrung …“: zu verschachtelt
  if (from === 1 && /^(?:Der|Die|Das|Den|Dem)$/.test(words[0] ?? '') && /^(?:in|an|von|aus|mit|durch|bei|auf|für|zu|im|am|zur|zum|vom|über|unter)$/.test(words[1] ?? '')) return -1;
  for (let i = from; i < words.length; i++) {
    if (/,$/.test(words[i - 1] ?? '') && RELATIVE.test(words[i])) {
      // Einschub überspringen: „Pflanzen, die wenig Wasser brauchen, nennt man …“
      const end = words.findIndex((w, k) => k >= i && /,$/.test(w));
      if (end < 0) return -1;
      i = end;
      continue;
    }
    if (/^[–(]/.test(words[i])) {
      const end = words.findIndex((w, k) => k >= i && (words[i][0] === '(' ? /\)[,;:]?$/.test(w) : k > i && /^–$/.test(w)));
      if (end < 0) return -1;
      i = end;
      continue;
    }
    if (finiteAt(words, i)) return i;
    if (/[;:]$/.test(words[i])) return -1;
  }
  // Unbekanntes Verb in der Gegenwart: „Der Akku speist die Lampe“
  for (let i = from; i < Math.min(words.length - 1, 8); i++) {
    if (/,$/.test(words[i - 1] ?? '')) return -1;
    const w = bareWord(words[i]);
    if (/^\p{Ll}{3,}t$/u.test(w) && !isParticiple(w) && !/(?:keit|icht|haft|fort|dort|statt|selbst|erst|meist|längst|fast|einst|sonst|jetzt|nicht|leicht|bereits|insgesamt|konstant|bekannt)$/.test(w) && isUpper(words[i - 1] ?? '') && /^(?:der|die|das|den|dem|ein|eine|einen|einem|im|in|an|auf|sich|aus|mit|zu|zur|zum|vor|für|nach|durch)$/.test(bareWord(words[i + 1]))) return i;
  }
  return -1;
}

/** Irgendeine Verbform – auch Partizip, Grundform oder mit Vorsilbe am Verb („abgibt“)? */
export function isVerbish(w: string): boolean {
  if (!/^\p{Ll}/u.test(w)) return false;
  if (verbForm(w) || isParticiple(w)) return true;
  for (let n = 2; n <= 8; n++) if (PARTICLES.has(w.slice(0, n)) && (verbForm(w.slice(n)) || /^zu/.test(w.slice(n)))) return true;
  return /(?:ieren|iert|ierte|ierten)$/.test(w);
}

const LOWER_START = /^(?:Der|Die|Das|Den|Dem|Des|Ein|Eine|Einen|Einem|Einer|Kein|Keine|Viele|Einige|Mehrere|Alle|Beide|Zahlreiche|Tausende|Hunderte|Sein|Seine|Seinen|Ihr|Ihre|Ihren|Diese|Dieser|Dieses|Im|In|Am|An|Auf|Aus|Bei|Nach|Mit|Von|Vor|Durch|Für|Zu|Zur|Zum|Um|Als|Auch|Erst|Bereits|Schon|Rund|Etwa|Fast|Weite|Große|Immer|Zwei|Drei|Vier|Fünf|Zehn|Weil|Da|Unter|Zwischen|Gegen|Ohne|Sogar|Nur)$/;

/** Satzanfang kleinschreiben, wenn dort kein Substantiv oder Name steht. */
export function lowerFirst(s: string): string {
  const [first, second = ''] = s.split(' ');
  if (LOWER_START.test(first)) return s[0].toLowerCase() + s.slice(1);
  // Adjektiv vor Substantiv: „Französische Truppen“ – aber „Französische Revolution“ ist ein Eigenname
  if (/(?:ische|ischen|ischer|liche|lichen|reiche|große|neue|junge|arme|adlige|weitere|andere)$/.test(first) && /^\p{Lu}/u.test(second) && !/^(?:Revolution|Reich|Republik|Nationalversammlung|Kaiser|König|Krieg|Bund)/.test(second)) return s[0].toLowerCase() + s.slice(1);
  // „Saurer Regen“, „Warme Luft“ – nicht „Weimarer Verfassung“, „Schwarzer Tod“
  if (/^(?:Sau(?:er|r)|Warm|Kalt|Heiß|Ho(?:ch|h)|Niedrig|Stark|Schwach|Klein|Trocken|Feucht|Flüssig|Fest|Schnell|Langsam|Lang|Kurz|Rein|Hell|Dunkel|Viel|Wenig|Einig|Mehrer|Verschieden|Bestimmt|Einfach|Wichtig|Schwer|Leicht|Frisch|Gut|Schlecht)(?:e|er|es|en)$/.test(first) && /^\p{Lu}/u.test(second)) return s[0].toLowerCase() + s.slice(1);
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
  if (v < 1 || v > 18) return null;
  // „…, sagte er“ und Aufzählungen von Verben: Das Komma gehört zum Rest
  const comma = /,$/.test(words[v]) ? ', ' : '';
  return { front: words.slice(0, v).join(' '), verb: words[v].replace(/,$/, ''), rest: `${comma}${words.slice(v + 1).join(' ')}` };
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

const CLAUSE = /,\s(?:der|die|das|den|dem|deren|dessen|welche[rsn]?|wobei|obwohl|während|indem|um|als|weil|da|sodass|damit|bevor|nachdem|wo|wodurch|womit|etwa|zum Beispiel|also|(?:in|bei|auf|aus|mit|an|von) (?:der|dem|denen))\s/;
const INFINITIVE = /^(?:der|die|das|den|dem|in|bei|auf|aus|mit|an|von) .*(?: zu \p{Ll}+n|\p{Ll}{2}zu\p{Ll}{3,}n)$/u;
/** Nur der Hauptsatz: alle angehängten Nebensätze weg (außer „davor, sich …“ und „an, wie …“, die dazugehören) */
export function core(s: string): string {
  // „…, in Teilen Osteuropas bildete sich …“, „…, und danach wurde …“: angehängter zweiter Hauptsatz
  for (const m of s.matchAll(/,\s(?:und |aber |doch |sondern )?/g)) {
    const at = m.index!;
    if (at < 3) continue;
    const rest = s.slice(at + m[0].length).split(' ');
    const v = SUB_START.test(rest[0]) ? -1 : findVerb(rest);
    if (v >= 1 && v <= 7 && v < rest.length - 1 && !/,$/.test(rest[v])) {
      const head = s.slice(0, at);
      return head.search(CLAUSE) > 2 ? core(head) : head;
    }
  }
  let cut = s.search(CLAUSE);
  // „versuchte, das Land zu befreien“: Die Grundform mit „zu“ gehört zur Aussage
  while (cut > 2 && INFINITIVE.test(s.slice(cut + 2).split(/[,;]/)[0])) {
    const next = s.slice(cut + 2).search(CLAUSE);
    if (next < 0) return s;
    cut += 2 + next;
  }
  return cut > 2 && !/\b(?:davor|darin|dazu|darauf|daran|darum|so|als)$/.test(s.slice(0, cut)) ? s.slice(0, cut) : s;
}
/** Nach „ist/sind“ gehört der Relativsatz zur Aussage: „Säuren sind Stoffe, die …“ – ohne ihn wäre sie leer. */
const LOOSE_CLAUSE = /,\s(?:wobei|obwohl|während|indem|um|weil|da|sodass|damit|etwa|zum Beispiel|also)\s/;
export function coreOf(verb: string, rest: string): string {
  if (!/^(?:ist|sind|war|waren)$/.test(verb)) return core(rest);
  const cut = rest.search(LOOSE_CLAUSE);
  return cut > 2 ? rest.slice(0, cut) : rest;
}
