// Satzbau: Satzglieder erkennen und deutsche Sätze umstellen – Subjekt nach vorn, Hauptsatz zu Nebensatz, Fürwörter
// auflösen. Jede Funktion gibt null zurück, wenn sie sich nicht sicher ist; daraus entsteht dann keine Frage.
import { splitClause, squeeze, lowerFirst, type Clause } from './satz';
import { isNameStart, NOT_NAME } from './namen';
import { FIRST_NAMES, PLACES } from './woerter';
import { COPULA, isAux, isParticiple, isPlural, PARTICLES, verbForm } from './verben';

export type Gender = 'm' | 'f' | 'n' | 'pl';

export interface Phrase {
  /** Wortlaut, z. B. „die roten Blutkörperchen“ */
  text: string;
  /** Anzahl Wörter */
  size: number;
  det: string;
  /** Hauptwort, z. B. „Blutkörperchen“ */
  head: string;
  gender?: Gender;
}

const DET = /^(?:der|die|das|ein|eine|den|dem|des|einen|einem|einer|eines|kein|keine|keinen|sein|seine|ihr|ihre|unser|unsere|viele|einige|mehrere|alle|beide|zahlreiche|manche|wenige|genügend|genug|viel|wenig|mehr|weniger|verschiedene|andere|weitere|bestimmte|solche|jeder|jede|jedes|dieser|diese|dieses|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|zwölf|etwa|rund|fast|nur|auch)$/i;
const ADJ = /^(?:\p{Ll}[\p{L}-]*(?:e|er|es|en|em)|rosa|lila|orange)$/u;
const NOT_ADJ = /^(?:der|die|das|den|dem|des|einer|eines|und|oder|aber|in|an|auf|aus|bei|mit|von|vor|zu|nach|über|unter|neben|zwischen|gegen|ohne|wegen|während|seit|durch|für|um|sowie|wie|als|unter|hier|dabei|daher|immer|wieder|später|weiter|gegenüber|besonders|er|sie|es|außer|entweder|weder|mehr|gerne?|heute|unten|oben|außen|innen|hinten|vorne|sehr)$/;
const UPPER = /^["'(]?\p{Lu}[\p{L}\d.'-]*[)"',]?$/u;
const bare = (w: string) => w.replace(/^["'(]+/, '').replace(/[,;:.!?"')]+$/, '');

/** Satzglied am Anfang der Wortfolge lesen: Artikel, Eigenschaftswörter, Hauptwort, Genitiv. */
export function takePhrase(words: readonly string[]): Phrase | null {
  let i = 0;
  let det = '';
  while (i < words.length && DET.test(bare(words[i])) && i < 3 && !(i > 0 && /^(?:der|die|das|des)$/.test(words[i]) && !/^(?:alle|beide|etwa|rund|fast|nur|auch)$/i.test(det))) {
    det = bare(words[i]).toLowerCase();
    i++;
    if (/[,;]$/.test(words[i - 1])) return null;
  }
  const start = i;
  while (i < words.length && (ADJ.test(bare(words[i])) || /^\d+(?:[.,]\d+)?$/.test(words[i])) && !NOT_ADJ.test(bare(words[i])) && !/[,;]$/.test(words[i]) && i - start < 4) i++;
  // „der größte und wichtigste Teil“
  if (i > start && /^(?:und|oder)$/.test(words[i] ?? '') && ADJ.test(bare(words[i + 1] ?? '')) && UPPER.test(words[i + 2] ?? '')) i += 2;
  if (i >= words.length || !UPPER.test(words[i]) || /^\d/.test(words[i])) return null;
  // „die Böhmische Reformation“, „der Westfälische Friede“
  if (det && UPPER.test(words[i + 1] ?? '') && (/^\p{Lu}\p{Ll}+ische[nrs]?$/u.test(words[i]) || NAMED_ADJ.test(words[i]) || PLACES.has(words[i].replace(/er$/, '')) || (/^\p{Lu}\p{Ll}{3,}er$/u.test(words[i]) && !isNameStart(bare(words[i + 1])) && !/^(?:Kaiser|Meister|Bruder|Vater|Dichter|Physiker|Chemiker|Philosoph|Herrscher|Politiker|Forscher|Erfinder|Maler)$/.test(words[i])))) i++;
  // „Französische und belgische Truppen“
  if (!det && /^\p{Lu}\p{Ll}+(?:e|er|es|en)$/u.test(words[i]) && /^(?:und|oder)$/.test(words[i + 1] ?? '') && ADJ.test(bare(words[i + 2] ?? '')) && !NOT_ADJ.test(bare(words[i + 2])) && UPPER.test(words[i + 3] ?? '')) i += 3;
  let head = bare(words[i]);
  const first = i;
  i++;
  // „rund 126 Millionen lichtempfindliche Sehzellen“: Die Mengenangabe ist nicht das Hauptwort
  if (QUANTITY.test(head) && !/[,;]$/.test(words[i - 1])) {
    let k = i;
    while (k < words.length && ADJ.test(bare(words[k])) && !NOT_ADJ.test(bare(words[k])) && !/[,;]$/.test(words[k]) && k - i < 3) k++;
    if (UPPER.test(words[k] ?? '')) {
      head = bare(words[k]);
      i = k + 1;
    }
  }
  // Eigennamen: „Otto von Bismarck“, „Ludwig XVI.“, „Erster Weltkrieg“
  while (i < words.length && !/[,;]$/.test(words[i - 1])) {
    const w = bare(words[i]);
    if (UPPER.test(words[i]) && (FIRST_NAMES.has(bare(words[first])) || /^[IVX]+\.?$/.test(w) || !det) && !NOT_NAME.has(w)) {
      head = w;
      i++;
      continue;
    }
    if (/^(?:von|van|de|da)$/.test(w) && FIRST_NAMES.has(bare(words[first])) && UPPER.test(words[i + 1] ?? '')) {
      head = bare(words[i + 1]);
      i += 2;
      continue;
    }
    // Genitiv: „die Wand des Magens“, „der Aufbau der Zelle“
    if (/^(?:des|der|eines|einer)$/.test(w)) {
      let k = i + 1;
      while (k < words.length && ADJ.test(bare(words[k])) && k - i < 3) k++;
      // „der Weimarer Republik“, „des Deutschen Reiches“
      if (UPPER.test(words[k + 1] ?? '') && !/[,;]$/.test(words[k]) && (/^\p{Lu}\p{Ll}+ische[nrs]?$/u.test(words[k]) || NAMED_ADJ.test(words[k]) || PLACES.has(words[k].replace(/er$/, '')))) k++;
      if (k < words.length && UPPER.test(words[k])) {
        i = k + 1;
        continue;
      }
    }
    // „die Sahelzone südlich der Sahara“
    if (/^(?:nördlich|südlich|östlich|westlich|oberhalb|unterhalb|innerhalb|außerhalb|jenseits)$/.test(w) && /^(?:des|der|von)$/.test(words[i + 1] ?? '')) {
      const q = takePhrase(words.slice(i + (words[i + 1] === 'von' ? 2 : 1)));
      if (q) {
        i += (words[i + 1] === 'von' ? 2 : 1) + q.size;
        continue;
      }
    }
    break;
  }
  const text = words.slice(0, i).join(' ').replace(/,$/, '');
  const gender: Gender | undefined = det === 'der' ? 'm' : det === 'das' ? 'n' : det === 'die' ? undefined : det === 'eine' || det === 'keine' ? 'f' : undefined;
  return { text, size: i, det, head, gender };
}

const QUANTITY = /^(?:Millionen?|Milliarden?|Tausend|Tausende|Hunderte|Prozent|Dutzend|Paar|Liter|Tonnen|Gramm|Kilogramm|Meter|Kilometer|Hektar|Quadratkilometer)$/;

/** großgeschriebene Eigenschaftswörter in Namen: „das Deutsche Kaiserreich“, „der Kalte Krieg“ */
const NAMED_ADJ = /^(?:Deutsch|Erst|Zweit|Dritt|Viert|Groß|Alt|Neu|Kalt|Sozial|Heilig|Schwarz|Rot|Weiß|Industriell|Golden|Vereint|Vereinigt|Nah|Fern|Eisern|Gelb|Blau|Grün|Nord|Süd)e[nrs]?$/;

const PREP = /^(?:In|Im|Ins|An|Am|Ans|Auf|Aus|Bei|Beim|Nach|Mit|Von|Vom|Vor|Durch|Für|Zu|Zum|Zur|Um|Unter|Über|Seit|Ab|Bis|Gegen|Ohne|Wegen|Trotz|Während|Zwischen|Neben|Hinter|Entlang|Innerhalb|Außerhalb|Infolge|Aufgrund|Dank|Mithilfe|Anstelle|Statt|Laut|Gegenüber|Pro|Je|Zugunsten|Zuungunsten|Entgegen|Angesichts|Anhand|Mittels|Hinsichtlich|Bezüglich|Anlässlich|Zwecks|Seitens|Ungeachtet|Jenseits|Diesseits|Oberhalb|Unterhalb|Inmitten|Samt|Nahe)$/;
const ADVERB = /^(?:Dort|Hier|Da|Dann|Danach|Dabei|Dadurch|Damit|Dafür|Daraus|Daran|Darin|Davon|Darunter|Darüber|Daneben|Dazu|Dagegen|Deshalb|Daher|Deswegen|Darum|Somit|Folglich|Außerdem|Zudem|Zusätzlich|Auch|Nur|Erst|Schon|Bereits|Heute|Damals|Früher|Später|Bald|Zuerst|Zunächst|Anschließend|Schließlich|Endlich|Nun|Jetzt|Oft|Häufig|Meist|Meistens|Manchmal|Immer|Besonders|Typisch|So|Ebenso|Trotzdem|Dennoch|Jedoch|Allerdings|Gleichzeitig|Inzwischen|Weiter|Insgesamt|Ursprünglich|Normalerweise|Vermutlich|Wahrscheinlich|Weltweit|Weiterhin|Umgekehrt|Bisher|Tatsächlich|Innen|Außen|Oben|Unten|Links|Rechts|Bisweilen|Mitunter|Seitdem|Seither|Zugleich|Ferner|Überdies|Immerhin|Vielmehr|Offenbar|Stattdessen|Zusammen|Gemeinsam|Kurz|Einst|Einmal|Zuletzt|Anfangs|Langsam|Rasch|Schnell|Plötzlich|Letztlich|Dementsprechend|Entsprechend|Noch|Kaum|Vielfach|Sogar|Ganz|Sehr|Ähnlich|Anders|Direkt|Selbst|Lediglich|Vorher|Nachher|Hinzu|Gleichwohl|Nichtsdestotrotz|Demnach|Dementgegen|Infolgedessen|Unterdessen|Mittlerweile|Höchstens|Mindestens|Spätestens|Frühestens|Schwieriger|Wichtiger|Leichter|Einfacher|Höher|Größer|Kleiner|Besser|Schlechter|Stärker|Schwächer|Schneller|Langsamer|Häufiger|Seltener|Weniger|Mehr|Wie|Verglichen|Gemessen|Abgesehen|Ausgehend|Bezogen|Bedingt|Angeregt|Beeinflusst|Aufschlussreich|Erfolgreich|Erfolglos|Zweifellos|Zahlreich|Aber|Doch|Denn|Und|Oder|Sondern)$/;
const ADVERB_END = /^\p{Lu}\p{Ll}+(?:weise|falls|mals|wärts|seits|dessen|halber|lich|ends|tags|abends|politisch|wirtschaftlich|haft|sam|mäßig|bar|gemäß|würdig)$/u;

/** Steht im Vorfeld eine Umstandsangabe („Im Dünndarm …“, „1789 …“, „Dort …“)? */
export const isAdverbial = (front: string) => {
  const [a, b] = front.split(' ');
  // „Auch Kinder“, „Nur Säuren“: Subjekt mit Betonung
  if (/^(?:Auch|Nur|Besonders)$/.test(a) && b && takePhrase(front.split(' ').slice(1))) return false;
  // „Ende 1536 …“, „Mitte des Jahrhunderts …“
  if (/^(?:Ende|Anfang|Mitte)$/.test(a) && b && /^(?:\d|des$|der$|(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)$)/.test(b)) return true;
  // „Geschätzt konnten …“, „Bekannt ist …“
  if (!b && (ADVERB_END.test(a) || isParticiple(a.toLowerCase()) || /^\p{Lu}\p{Ll}+ge\p{Ll}{3,}(?:t|en)$/u.test(a) || /^(?:Charakteristisch|Typisch|Attraktiv|Kennzeichnend|Entscheidend|Wichtig|Bekannt|Berühmt|Möglich|Notwendig|Nötig|Schwierig|Problematisch|Auffällig|Wesentlich|Maßgeblich|Bedeutend|Neu|Alt|Groß|Klein|Hoch|Niedrig|Stark|Schwach)$/.test(a))) return true;
  return PREP.test(a) || ADVERB.test(a) || /^\d/.test(a) || /^(?:Weil|Wenn|Obwohl|Nachdem|Bevor|Als|Damit|Sobald|Falls|Indem|Da)$/.test(a);
};
/** Weist der Satzanfang auf den vorigen Satz zurück? */
export const pointsBack = (front: string) => /^(?:Dabei|Dadurch|Damit|Dafür|Daraus|Daran|Darin|Davon|Darunter|Darüber|Daneben|Dazu|Dort|Hier|Dann|Danach|Daher|Deshalb|Deswegen|Darum|Somit|Folglich|So|Ebenso|Dieser|Diese|Dieses|Diesen|Diesem|Dies|Er|Sie|Es|Beide|Trotzdem|Dennoch|Jedoch|Allerdings|Gleichzeitig|Anschließend|Nun|Jetzt|Umgekehrt|Außerdem|Zudem|Ihr|Ihre|Sein|Seine|Dessen|Deren|Darauf|Daraufhin|Hierbei|Hierzu|In ihm|In ihr|In ihnen|Letztere[rs]?|Man)(?= |$)|^Das$/.test(front);

export interface Statement extends Clause {
  plural: boolean;
  /** Subjekt mit Artikel, wie es am Satzanfang steht */
  subject: string;
}

/** „Angetrieben“, „Vorherrschend“, „Besonders betroffen“: Das Vorfeld gehört zur Satzaussage */
const predicative = (front: string) => {
  const w = front.split(' ');
  const last = w[w.length - 1].toLowerCase();
  if (w.length > 3 || (w.length > 1 && !w.slice(1).every((x) => /^\p{Ll}/u.test(x))) || (w.length > 1 && !/^(?:Besonders|Sehr|Stark|Weit|Gut|Eng|Am|Nicht|Vor)$/.test(w[0]))) return '';
  if (/^Am /.test(front) && !/sten$/.test(last)) return '';
  if (isParticiple(last)) return 'partizip';
  return NOUNS_LIKE_ADJ.test(w[0]) || !/(?:ig|lich|isch|sam|bar|haft|end|los|voll|reich|arm|sten)$/.test(last) || /^(?:schließlich|endlich|nämlich|letztlich|ursprünglich|allmählich|plötzlich|gleichzeitig|ständig|häufig|nördlich|südlich|östlich|westlich|zusätzlich|während|ausreichend|anschließend)$/.test(last) ? '' : 'adjektiv';
};
const NOUNS_LIKE_ADJ = /^(?:Nachbar|Barbar|Honig|König|Käfig|Pfennig|Tisch|Fisch|Jugend|Abend|Tugend|Gegend|Haft|Wirtschaft|Kaisertum|Betisch)$/;

const NOMINATIVE = /^(?:der|die|das|ein|eine|kein|keine|sein|seine|ihr|ihre|viele|einige|mehrere|alle|beide|zahlreiche|manche|wenige|verschiedene|andere|weitere|bestimmte|jeder|jede|jedes|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|zwölf|etwa|rund|fast|nur|auch)?$/;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Satz so umstellen, dass das Subjekt vorn steht: „1792 wurde Frankreich eine Republik“ → „Frankreich wurde 1792 eine Republik“. */
export function toStatement(sentence: string): Statement | null {
  const c = splitClause(sentence);
  if (!c) return null;
  // „Hinzu kam …“, „Zu diesen Problemen kam …“: Ergänzung, keine eigene Aussage; „ist eine Republik war ein …“: Zitat verschluckt
  if (/^(?:kam|kamen|kommt|kommen)$/.test(c.verb) && (/^(?:Zu[mr]?|Hinzu|Dazu)\b/.test(c.front) || /(?:^| )hinzu(?: |$)/.test(c.rest))) return null;
  if (/^[^,]*(?:^| )(?:ist|sind|war|waren) (?:der|die|das|ein|eine|kein|keine) /.test(COPULA.test(c.verb) ? c.rest : '')) return null;
  // „Bisweilen wird die Reformation des 15. Jahrhunderts“: ohne Partizip, Eigenschaftswort oder Ergänzung fehlt das Ende
  if (/^(?:wird|werden|wurde|wurden)$/.test(c.verb) && isAdverbial(c.front)) {
    const all = c.rest.split(' ');
    const left = all.slice(takePhrase(all)?.size ?? 0);
    if (!left.length || /^(?:des|der)$/.test(left[0])) return null;
  }
  // „Die Thesen hatte Luther verfasst“: Das Vorfeld ist das Objekt
  if (!isAdverbial(c.front) && isNameStart(c.rest.split(' ')[0]) && /^(?:Die|Das|Den)\b/.test(c.front) && !/^(?:ist|sind|war|waren|heißt|hieß|heißen)$/.test(c.verb)) return null;
  // „Eine klare Definition gibt Polybios“: ebenso
  if (/^(?:Eine?|Die|Das) (?:\p{Ll}+ )?(?:Definition|Erklärung|Beschreibung|Darstellung|Antwort|Überblick|Beispiel|Beispiele|Hinweise?|Auskunft)$/u.test(c.front) && /^(?:gibt|geben|gab|gaben|liefert|liefern|lieferte|bietet|bieten|nennt|nannte)$/.test(c.verb)) return null;
  // „Geografischen Gliederung …“: Der Anfang des Satzes fehlt
  if (/^\p{Lu}\p{Ll}+(?:isch|lich|ig)en \p{Lu}/u.test(c.front) && !isPlural(c.verb)) return null;
  // „… wurden verbilligt und die Verzinsung … reduziert“: zwei Aussagen in einer
  if (/^(?:wird|werden|wurde|wurden)$/.test(c.verb) && /(?:,| und) (?:die |der |das )?\p{Lu}[^,]* \p{Ll}+(?:t|en)$/u.test(c.rest) && /\p{Ll}(?:t|en)(?:,| und) (?:die |der |das )?\p{Lu}/u.test(c.rest)) return null;
  const plural = isPlural(c.verb);
  // Zitat oder Bedingungssatz im Vorfeld, ausgelassenes Verb („… mild und die Sommer kühl“, „… und 1889 die Rentenversicherung“)
  if ((c.front.match(/"/g)?.length ?? 0) % 2 || /,$/.test(c.front) || / und \d{4} /.test(c.rest) || (/^(?:ist|sind|war|waren)$/.test(c.verb) && / und (?:die|der|das) \p{Lu}[\p{L}-]+ \p{Ll}+$/u.test(c.rest))) return null;
  if (!isAdverbial(c.front)) {
    const p = takePhrase(c.front.split(' '));
    const pronoun = /^(?:Er|Sie|Es|Man|Das|Dies|Beide|Alle|Viele|Diese|Einige|Manche)$/.test(c.front);
    if (!p && !pronoun) return null;
    // „Hus wiederum war …“: Nach dem Hauptwort darf nur eine Beifügung stehen
    const more = c.front.split(' ')[takeList(c.front.split(' '))?.size ?? 1];
    if (more && !/^(?:in|im|an|am|auf|aus|bei|beim|mit|von|vom|vor|für|zu|zum|zur|über|unter|nach|gegen|ohne|zwischen|wie|als|des|der|den|und|sowie|um|durch|(?:["(].*))$/.test(more) && !/^[\p{Lu}\d"(]/u.test(more)) return null;
    // „Den Handel kontrollierten die Zünfte“: Das Vorfeld ist nicht das Subjekt
    if (p && /^(?:den|dem|des|einen|einem|einer|diesen|diesem|keinen)$/.test(p.det)) return null;
    // „Diese Bewegung nennt man …“, „Die Reform setzte er durch“
    if (/^(?:man|er|sie|es|wir|ich)$/.test(c.rest.split(' ')[0])) return null;
    // Mehrzahl braucht ein Mehrzahl-Subjekt: „Die Truppen“, „Bauern und Bürger“, „Säuren“
    if (plural && p && /^(?:der|das|ein|eine|dieser|dieses)$/.test(p.det) && !/ (?:und|sowie) /.test(c.front)) return null;
    if (!plural && p && !p.det && / und /.test(c.front) && !/^(?:ist|war)$/.test(c.verb)) return null;
    return { ...c, plural, subject: c.front };
  }
  if (/,/.test(c.front)) return null;
  const words = c.rest.split(' ');
  const reflexive = words[0] === 'sich' ? 1 : 0;
  const rest = words.slice(reflexive);
  let p = takePhrase(rest);
  if (!p || !NOMINATIVE.test(p.det)) {
    if (/^(?:es|man|er|sie)$/.test(rest[0])) return null;
    return null;
  }
  // „Bauern, Handwerker und Bürger“
  let size = p.size;
  while (size < rest.length && (/,$/.test(rest[size - 1]) || /^(?:und|sowie|oder)$/.test(rest[size]))) {
    const skip = /^(?:und|sowie|oder)$/.test(rest[size]) ? 1 : 0;
    const q = takePhrase(rest.slice(size + skip));
    if (!q || (/^(?:der|die|das|den|dem)$/.test(q.det) && !skip)) break;
    size += skip + q.size;
  }
  const subject = rest.slice(0, size).join(' ').replace(/,$/, '');
  if (plural && /^(?:der|das|ein|eine)$/.test(p.det) && !/ (?:und|sowie) /.test(subject)) return null;
  if (!plural && /^(?:viele|einige|mehrere|alle|zahlreiche|manche|wenige|zwei|drei|vier|fünf)$/.test(p.det)) return null;
  // Nachtrag zum Subjekt: „der Klerus, also die Geistlichen“ – so umgestellt wäre der Satz schief
  if (/,$/.test(rest[size - 1])) return null;
  const after = rest.slice(size).join(' ');
  const own1 = /^(?:ist|sind|war|waren|wird|werden|wurde|wurden|bleibt|blieb)$/.test(c.verb) ? predicative(c.front) : '';
  if (own1) {
    // „Angetrieben werden die Platten durch …“ → „Die Platten werden durch … angetrieben“
    const said = c.front[0].toLowerCase() + c.front.slice(1);
    const all = squeeze(own1 === 'partizip' && !/,/.test(after) ? `${after} ${said}` : `${said} ${after}`);
    return { front: cap(subject), verb: c.verb, rest: all, plural, subject: cap(subject) };
  }
  const where = lowerFront(c.front);
  const [own, ...more] = after.split(' ');
  const all = !reflexive && own === 'sich' ? squeeze(`sich ${where} ${more.join(' ')}`) : squeeze(`${reflexive ? 'sich ' : ''}${where} ${after}`);
  return { front: cap(subject), verb: c.verb, rest: all, plural, subject: cap(subject) };
}

/** „Im Magen“ → „im Magen“; „Januar“ und Namen bleiben groß */
export const lowerFront = (front: string) => {
  const [a] = front.split(' ');
  return PREP.test(a) || ADVERB.test(a) || (a === front && ADVERB_END.test(a) && !NOUNS_LIKE_ADJ.test(a)) || /^(?:Weil|Wenn|Obwohl|Nachdem|Bevor|Als|Damit|Sobald|Falls|Indem|Da)$/.test(a) ? front[0].toLowerCase() + front.slice(1) : lowerFirst(front);
};

export const textOf = (c: Clause) => squeeze(`${c.front} ${c.verb} ${c.rest}`);

/** Hauptsatz als Nebensatz: „Säuren wirken ätzend“ + weil → „weil Säuren ätzend wirken“ */
export function toSubclause(word: string, s: Statement): string | null {
  let { rest } = s;
  // Zweites Verb („… und bildet …“) lässt sich so nicht umstellen
  if (/ (?:und|oder|aber|doch) (?:\p{Ll}+ )?/u.test(rest) && rest.split(/ (?:und|oder|aber) /).slice(1).some((t) => t.split(' ').slice(0, 3).some((w) => verbForm(bare(w)) && !isParticiple(bare(w))))) return null;
  let tail = '';
  const comma = rest.search(/,\s(?:der|die|das|den|dem|welche[rsn]?|wobei|obwohl|während|indem|um|als|weil|da|sodass|damit|bevor|nachdem|wo|wodurch|womit|wie|dass|wenn)\s/);
  if (comma > 0) {
    tail = rest.slice(comma);
    rest = rest.slice(0, comma);
  }
  if (/^,/.test(rest)) return null;
  const words = rest.split(' ').filter(Boolean);
  const last = words[words.length - 1] ?? '';
  let verb = s.verb;
  if (PARTICLES.has(last) && !isAux(s.verb) && !/^(?:mit|zu|um|vor|an|auf|aus|bei|nach|unter|über)$/.test(words[words.length - 2] ?? '')) {
    words.pop();
    verb = last + verb;
  }
  const subj = lowerSubject(s.front);
  return squeeze(`${word} ${subj} ${words.join(' ')} ${verb}${tail}`);
}

const LOWER_ART = /^(?:Der|Die|Das|Ein|Eine|Kein|Keine|Viele|Einige|Mehrere|Alle|Beide|Zahlreiche|Manche|Wenige|Sein|Seine|Ihr|Ihre|Dieser|Diese|Dieses|Man|Es|Er|Sie|Etwa|Rund|Fast|Nur|Auch|Zwei|Drei|Vier|Fünf|Jeder|Jede|Jedes)$/;
/** Subjekt für die Satzmitte: Artikel und Eigenschaftswörter klein, Hauptwörter und Namen groß */
export function lowerSubject(s: string): string {
  const [a, b = ''] = s.split(' ');
  if (LOWER_ART.test(a)) return s[0].toLowerCase() + s.slice(1);
  // „Konzentrierte Säuren“, „Heißes Gestein“ – aber „Französische Revolution“ (Eigenname) bleibt
  if (/^\p{Lu}\p{Ll}+(?:e|es|er)$/u.test(a) && /^\p{Lu}/u.test(b) && !FIRST_NAMES.has(a) && !PLACES.has(a) && !/^(?:Revolution|Reich|Republik|Nationalversammlung|Kaiser|König|Krieg|Weltkrieg|Bund|Platte|Union|Frage)/.test(b)) return s[0].toLowerCase() + s.slice(1);
  return s;
}

/** Satz verneint, im Nebensatz oder ohne eigenen Sinn? Dann taugt er nicht als Aussage. */
export const isNegated = (s: string) => /\b(?:nicht|kein(?:e[nmrs]?)?|nie|niemals|weder)\b/i.test(s);

/** Akkusativ eines Satzglieds mit bestimmtem Artikel („der Magen“ → „den Magen“); null = unsicher */
export function accusative(np: string): string | null {
  const words = np.split(' ');
  const det = words[0].toLowerCase();
  if (det === 'die' || det === 'das') return [det, ...words.slice(1)].join(' ');
  if (det !== 'der') return DET.test(det) ? null : np;
  const at = words.findIndex((w, i) => i > 0 && /^\p{Lu}/u.test(w));
  const head = words[at] ?? '';
  // schwach gebeugt: „den Menschen“, „den Präsidenten“
  if (!head || /(?:e|ist|ent|ant|at|oge|graf|Mensch|Herr|Fürst|Bauer|Nachbar|Held)$/.test(head)) return null;
  return ['den', ...words.slice(1).map((w, i) => (i + 1 < at || (i + 1 === at && /^(?:Erste|Zweite|Dritte)$/.test(w)) ? w.replace(/e$/, 'en') : /^(?:Erste|Zweite|Dritte|Letzte|Große|Deutsche)$/.test(w) ? `${w}n` : w))].join(' ');
}

/** Geschlecht des Subjekts aus Artikel und Verbform */
export function genderOf(front: string, plural: boolean): Gender | null {
  if (plural) return 'pl';
  const det = front.split(' ')[0];
  if (/^(?:Der|der)$/.test(det)) return 'm';
  if (/^(?:Die|die|Eine|eine)$/.test(det)) return 'f';
  if (/^(?:Das|das)$/.test(det)) return 'n';
  const head = takePhrase(front.split(' '))?.head ?? '';
  return bySuffix(head);
}
/** Geschlecht am Wortende erkennen */
export function bySuffix(noun: string): Gender | null {
  if (/(?:ung|heit|keit|schaft|tion|sion|tät|ik|ie|ur|enz|anz|these|ose|lyse|age|ade)$/.test(noun)) return 'f';
  if (/(?:chen|lein|ment|um|nis)$/.test(noun)) return 'n';
  if (/(?:ismus|ling|eur|ant|ent)$/.test(noun)) return 'm';
  return null;
}

/** Satzglieder mit „die/eine“, „den/einen“ oder „das“ in einem Satz – Kandidaten für „sie“, „ihn“, „es“ */
export function mentioned(s: string, g: 'f' | 'm' | 'n'): Phrase[] {
  const words = s.split(' ');
  const re = g === 'f' ? /^(?:die|eine)$/i : g === 'm' ? /^(?:den|einen|der)$/i : /^das$/i;
  const out: Phrase[] = [];
  words.forEach((w, i) => {
    if (!re.test(w)) return;
    const p = takePhrase(words.slice(i));
    if (p && !out.some((x) => x.head === p.head)) out.push(p);
  });
  return out;
}


/** Aufzählung oder einzelnes Satzglied am Anfang lesen: „Salzsäure und das Enzym Pepsin“ */
export function takeList(words: readonly string[]): { text: string; size: number; first: Phrase } | null {
  const p = takePhrase(words);
  if (!p) return null;
  let size = p.size;
  while (size < words.length && (/,$/.test(words[size - 1]) || /^(?:und|sowie|oder)$/.test(words[size]))) {
    const skip = /^(?:und|sowie|oder)$/.test(words[size]) ? 1 : 0;
    const q = takePhrase(words.slice(size + skip));
    if (!q || (!skip && /^(?:der|die|das|den|dem)$/.test(q.det))) break;
    // „…, der Dünndarm nimmt …“: neuer Hauptsatz
    size += skip + q.size;
  }
  return { text: words.slice(0, size).join(' ').replace(/,$/, ''), size, first: p };
}

const SINGULAR: Record<string, string> = { sind: 'ist', waren: 'war', haben: 'hat', hatten: 'hatte', werden: 'wird', wurden: 'wurde', können: 'kann', konnten: 'konnte', müssen: 'muss', mussten: 'musste', sollen: 'soll', sollten: 'sollte', wollen: 'will', wollten: 'wollte', dürfen: 'darf', durften: 'durfte' };
/** Einzahlform eines gebeugten Verbs („transportieren“ → „transportiert“) für Fragen mit „Was …?“ und „Wer …?“ */
export function singular(verb: string): string | null {
  const f = verbForm(verb);
  if (!isPlural(verb)) return verb;
  if (SINGULAR[verb]) return SINGULAR[verb];
  if (!f) return null;
  const base = verb.replace(/e?n$/, '');
  for (const v of [verb.slice(0, -1), base, `${base}t`, `${base}et`]) {
    const g = verbForm(v);
    if (g && !g.plural && g.past === f.past) return v;
  }
  return null;
}

/** Mehrere Verben zu einem Subjekt trennen: „besteht aus Cellulose und gibt der Zelle eine feste Form“ → zwei Aussagen */
export function splitPredicates(s: Statement): Statement[] | null {
  const words = s.rest.split(' ');
  const cuts: { at: number; verb: number }[] = [];
  for (let i = 1; i < words.length - 1; i++) {
    const and = words[i] === 'und';
    const comma = /,$/.test(words[i - 1]) && !and;
    if (!and && !comma) continue;
    const k = and ? i + 1 : i;
    const verb = bare(words[k] ?? '');
    const f = verbForm(verb);
    if (!f || isParticiple(verb) || f.plural !== s.plural || !/^\p{Ll}/u.test(words[k]) || (k < words.length - 1 && /[,;]$/.test(words[k]))) continue;
    if (cuts.length && cuts[cuts.length - 1].verb >= i) continue;
    cuts.push({ at: i, verb: k });
  }
  if (!cuts.length || (cuts.length === 1 && words[cuts[0].at] !== 'und')) return null;
  const head = words.slice(0, cuts[0].at).join(' ').replace(/,$/, '');
  // Nebensatz davor: „…, die Fette spaltet und …“ gehört dann vermutlich dorthin
  if (/,\s(?:der|die|das|den|dem|weil|da|wenn|dass|sodass|wo|was)\s/.test(head) || !head) return null;
  const out: Statement[] = [{ ...s, rest: head }];
  for (let n = 0; n < cuts.length; n++) {
    const tail = words
      .slice(cuts[n].verb + 1, cuts[n + 1]?.at)
      .join(' ')
      .replace(/,$/, '')
      .replace(/^(?:ebenfalls|auch|zudem|außerdem|dann|damit|dadurch|so) /, '');
    if (!tail || /^(?:ihn|sie|es|ihm|ihnen|ihr|dies)\b/.test(tail)) return null;
    out.push({ ...s, verb: bare(words[cuts[n].verb]), rest: tail });
  }
  return out;
}

/** Nebensatz mit Verb am Ende als Hauptsatz: „genügend Arbeitskräfte vorhanden waren“ → „Genügend Arbeitskräfte waren vorhanden“ */
export function fromSubclause(s: string): string | null {
  const words = s.split(' ');
  const verb = words[words.length - 1];
  if (!(verbForm(verb) || isAux(verb)) || isParticiple(verb) || /,/.test(s)) return null;
  const refl = words[0] === 'sich' ? 1 : 0;
  const list = /^(?:man|es)$/.test(words[refl]) ? { size: 1 } : takeList(words.slice(refl));
  if (!list || refl + list.size >= words.length - 1) return null;
  const subj = words.slice(refl, refl + list.size);
  let v = verb;
  let part = '';
  for (let n = 7; n >= 2; n--)
    if (PARTICLES.has(verb.slice(0, n)) && verbForm(verb.slice(n)) && !verbForm(verb)?.inf.startsWith(verb.slice(0, n))) {
      part = verb.slice(0, n);
      v = verb.slice(n);
      break;
    }
  return cap(squeeze(`${subj.join(' ')} ${v} ${refl ? 'sich' : ''} ${words.slice(refl + list.size, -1).join(' ')} ${part}`));
}

/** „Die Leber gibt Enzyme ab“ → „um Enzyme abzugeben“ */
export function toPurpose(s: Statement): string | null {
  const f = verbForm(s.verb);
  if (!f?.inf || isAux(s.verb) || /, /.test(s.rest) || isNegated(s.rest)) return null;
  const words = s.rest.split(' ');
  const last = words[words.length - 1];
  const apart = PARTICLES.has(last) && words.length > 1;
  const body = (apart ? words.slice(0, -1) : words).join(' ');
  if (!takeList(words) || /\d/.test(words[0])) return null;
  return body ? squeeze(`um ${body} ${apart ? `${last}zu${f.inf}` : `zu ${f.inf}`}`) : null;
}
