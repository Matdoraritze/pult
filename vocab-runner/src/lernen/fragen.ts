// Aus eigenem Lernmaterial werden Fragen – nach festen Regeln, ohne KI und ohne Internet.
// Die Regeln erkennen Jahreszahlen, Personen, Orte, Begriffserklärungen, Ursachen und Folgen sowie Zahlen.
// Sie sind nicht unfehlbar: Jede Frage trägt ihren Ursprungssatz, Unsicheres ist markiert, und alles lässt sich
// vor dem Lauf prüfen und ändern.
import type { Card, CardKind, Page } from './material';
import { ask, cleanText, isPastVerb, lowerFirst, MONTHS, sentences, splitClause, squeeze, trimTail, type Clause } from './satz';
import { CAUSE_POOL, EFFECT_POOL, FIRST_NAMES, PERSON_POOL, PERSON_ROLES, PLACES, PLACE_POOL, ROLE_POOL, TERM_POOL, TITLES } from './woerter';
import type { Level } from './typen';

export const MAX_ANSWER = 62;
export const MAX_PROMPT = 130;

interface Draft {
  kind: CardKind;
  level: Level;
  prompt: string;
  answer: string;
  /** Antwortart: gleichartige Antworten anderer Fragen taugen als falsche Antworten */
  group: 'jahr' | 'zeitraum' | 'datum' | 'person' | 'rolle' | 'ort' | 'begriff' | 'erklaerung' | 'grund' | 'folge' | 'zahl';
  source: string;
  page: number;
  weak?: boolean;
  /** Antworten, die ebenfalls stimmen würden und deshalb nicht als falsch erscheinen dürfen */
  avoid?: string[];
}

const YEAR = '(?:1[0-9]{3}|20[0-9]{2})';
const BC = '(?:\\d{1,4} v\\. Chr\\.)';
const AD = '(?:\\d{1,4} n\\. Chr\\.)';
const ANY_YEAR = `(?:${BC}|${AD}|${YEAR})`;
const LEAD = '(?:(?:Bereits|bereits|Schon|schon|Erst|erst|Noch|noch|Etwa|etwa|Ungefähr|ungefähr|Um|um|Kurz nach|Seit|seit|Ab|ab) )?';
const DATE = `(?:\\d{1,2}\\. (?:${MONTHS}) ${YEAR})`;
const DASH = '\\s?(?:–|-|—|bis)\\s?';

/** Zeitangabe im Satz, wichtigste Form zuerst. */
const TIME_FORMS: readonly { re: RegExp; type: 'zeitraum' | 'datum' | 'jahr' }[] = [
  { re: new RegExp(`(?:[Ii]n den Jahren |[Vv]on |[Zz]wischen )(${ANY_YEAR})(?: bis | und )(?:zum Jahr )?(${ANY_YEAR})`), type: 'zeitraum' },
  { re: new RegExp(`(?:[Aa]m |[Vv]om |[Ss]eit dem )(${DATE})`), type: 'datum' },
  { re: new RegExp(`${LEAD}(?:[Ii]m (?:Jahre?|Frühjahr|Frühling|Sommer|Herbst|Winter|${MONTHS})(?: des Jahres)? |[Aa]nfang |[Mm]itte |[Ee]nde )?(${ANY_YEAR})(?![\\d%])`), type: 'jahr' },
];

interface When {
  type: 'zeitraum' | 'datum' | 'jahr';
  /** Text der Angabe samt Verhältniswort */
  text: string;
  at: number;
  answer: string;
  /** nur das Jahr */
  year: string;
}

export function findTime(s: string): When | null {
  for (const f of TIME_FORMS) {
    const m = f.re.exec(s);
    if (!m) continue;
    // „1500 Menschen“ ist keine Jahreszahl
    if (f.type === 'jahr' && /^\s(?:Menschen|Soldaten|Einwohner|Kilometer|Meter|Tonnen|Mark|Euro|Gulden|Mann|Schiffe|Tote|Personen|Jahre|Arbeiter|Bauern)/.test(s.slice(m.index + m[0].length))) continue;
    if (f.type === 'zeitraum') return { type: f.type, text: m[0], at: m.index, answer: `${m[1]} bis ${m[2]}`, year: m[1] };
    return { type: f.type, text: m[0], at: m.index, answer: m[1], year: /(\d{4}|\d{1,4} [vn]\. Chr\.)$/.exec(m[1])?.[0] ?? m[1] };
  }
  return null;
}

const NAME = "\\p{Lu}[\\p{L}'-]+";
const NOT_NAME = new Set(
  'Der Die Das Ein Eine Im In Am An Auf Aus Bei Nach Mit Von Vor Durch Für Zu Zur Zum Um Als Auch Er Sie Es Diese Dieser Dieses Januar Februar März April Mai Juni Juli August September Oktober November Dezember Krieg Weltkrieg Revolution Reich Republik Kaiserreich Bund Vertrag Kongress Frieden Schlacht Stadt Land Volk Partei Regierung Armee Sieg Jahr Jahre Jahrhundert Ende Beginn Anfang Zeit'.split(' '),
);

/** Personennamen: mit bekanntem Vornamen, mit Titel oder Herrschernamen („Ludwig XVI.“). */
export function findPeople(s: string): { name: string; at: number }[] {
  const out: { name: string; at: number }[] = [];
  const re = new RegExp(`(?:(${TITLES}) )?(${NAME})((?: (?:von(?: der| dem)?|van|de|da|du|zu) ${NAME}| [IVX]+\\.| (?!(?:${TITLES})\\b)${NAME})*)`, 'gu');
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const [all, title, first, more] = m;
    const roman = /^ [IVX]+\./.test(more);
    const known = FIRST_NAMES.has(first);
    if (NOT_NAME.has(first)) {
      re.lastIndex = m.index + all.length - more.length;
      continue;
    }
    if (!title && !roman && !known) {
      re.lastIndex = m.index + first.length;
      continue;
    }
    // Vorname allein („Karl“) reicht nur bei Herrschern mit Titel oder bei sehr bekannten Einzelnamen
    if (!title && !roman && !more && !['Napoleon', 'Cäsar', 'Caesar', 'Augustus', 'Kleopatra', 'Hitler', 'Stalin', 'Lenin', 'Bismarck', 'Robespierre', 'Luther', 'Kolumbus', 'Danton', 'Mussolini'].includes(first)) continue;
    let name = (first + more).trim();
    // angehängte Substantive wieder abschneiden: „Napoleon Kaiser“, „Bismarck Reichskanzler“
    const parts = name.split(' ');
    const cut = parts.findIndex((p, i) => i > 0 && NOT_NAME.has(p));
    if (cut > 0) name = parts.slice(0, cut).join(' ');
    out.push({ name, at: m.index + (title ? title.length + 1 : 0) });
  }
  return out;
}

function findPlace(s: string): { place: string; text: string; at: number } | null {
  const re = /(^| )(in|bei|nach|vor|In|Bei|Nach) (?:der |dem |den )?(\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}-]+)?)(?=[\s,.;)]|$)/gu;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const two = m[3];
    const one = two.split(' ')[0];
    const place = PLACES.has(two) ? two : PLACES.has(one) ? one : '';
    if (!place) {
      re.lastIndex = m.index + m[1].length + m[2].length + 1;
      continue;
    }
    // „nach Napoleon“ oder zeitliches „vor Leipzig“ kommen durch die Ortsliste nicht vor
    const at = m.index + m[1].length;
    return { place, text: s.slice(at, m.index + m[0].length - (two.length - place.length)), at };
  }
  return null;
}

const PRONOUN = /^(?:Er|Sie|Es|Dieser|Diese|Dieses|Dies|Dort|Dabei|Damit|Dadurch|Danach|Daraufhin|Hier|Beide|Man|Wir|Ich|Ihr)$/;
/** Beginnt das Satzglied mit einem Fürwort? „Das“ zählt nur allein: „Das Deutsche Reich“ ist ein Begriff. */
const vague = (front: string) => front === 'Das' || PRONOUN.test(front.split(' ')[0]);
/** Bezugswörter, die ohne den vorigen Satz unverständlich sind */
const DANGLING = /\b(?:dies(?:er|e|es|em|en)?|jene[rsnm]?|dort|dabei|daran|darin|davon|dafür|dagegen|dazu|hierzu|letztere[rsn]?|ihn|ihm|ihnen|ihrerseits)\b/i;
/** Arbeitsanweisungen aus Büchern und Arbeitsblättern */
const TASK_LINE = /^(?:Erkläre|Erläutere|Beschreibe|Nenne|Vergleiche|Begründe|Beurteile|Analysiere|Diskutiere|Lies|Lest|Notiere|Arbeite|Arbeitet|Ordne|Fasse|Stelle|Zeichne|Untersuche|Recherchiere|Überlege|Schreibe|Finde|Finden Sie|Vgl|Siehe|Quelle|Aufgabe|Aufgaben|Abb|Info)\b/;

const strip = (s: string) => squeeze(s.replace(/[.!]+["']?$/, ''));
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** Klammerbemerkungen entfernen (Lebensdaten werden vorher ausgewertet) */
const noParens = (s: string) => squeeze(s.replace(/\s*\([^)]*\)/g, ''));

/** Satzglied vor dem Verb als eigenständiges Subjekt brauchbar? */
const goodSubject = (s: string) => s.length > 1 && s.length <= 70 && !vague(s) && !/,/.test(s);

const removeAt = (s: string, at: number, len: number) => squeeze(`${s.slice(0, at)} ${s.slice(at + len)}`);

const WHEN_WORD: Record<When['type'], string> = { jahr: 'In welchem Jahr', datum: 'Wann', zeitraum: 'Von wann bis wann' };

/** Satz als Frage „Warum …?“ usw. formulieren; das Vorfeld rückt hinter das Verb. */
const asQuestion = (word: string, c: Clause, rest = c.rest) => ask(word, c.verb, c.front, rest);

export function draftsFrom(text: string, page: number): { drafts: Draft[]; gaps: { s: string; source: string }[] } {
  const out: Draft[] = [];
  const gaps: { s: string; source: string }[] = [];
  const list = sentences(cleanText(text));
  /** zuletzt genannte Person und Subjekt des vorigen Satzes – im selben Absatz */
  let person = '';
  let topic = '';
  let personPara = -1;
  let prev = '';

  for (const { text: raw, para } of list) {
    if (para !== personPara) {
      person = '';
      topic = '';
      personPara = para;
    }
    const found = out.length;
    const source = raw;
    const add = (d: Omit<Draft, 'source' | 'page'>) => {
      const prompt = squeeze(d.prompt);
      const answer = squeeze(d.answer);
      if (!answer || answer.length > MAX_ANSWER || prompt.length > MAX_PROMPT || prompt.length < 8) return;
      out.push({ ...d, prompt, answer, source, page });
    };
    const before = prev;
    prev = raw;
    if (/\?$/.test(raw) || TASK_LINE.test(raw)) continue;

    // Zeittafel: „1789: Sturm auf die Bastille“
    const line = new RegExp(`^(${DATE}|${YEAR}${DASH}${YEAR}|${ANY_YEAR})\\s?(?::|–|-|—)\\s?(.{6,90})$`).exec(raw);
    if (line) {
      const what = strip(line[2]);
      const range = new RegExp(`^(${YEAR})${DASH}(${YEAR})$`).exec(line[1]);
      add({ kind: 'jahr', level: range ? 2 : 1, prompt: `Zeittafel: ${what}`, answer: range ? `${range[1]} bis ${range[2]}` : line[1], group: range ? 'zeitraum' : new RegExp(`^${DATE}$`).test(line[1]) ? 'datum' : 'jahr' });
      continue;
    }

    // Lebensdaten in Klammern: „Napoleon Bonaparte (1769–1821)“, „(* 1769 in Ajaccio; † 1821)“
    for (const p of findPeople(raw)) {
      const tail = raw.slice(p.at + p.name.length);
      const m = new RegExp(`^\\s?\\((?:geb(?:oren|\\.)? |\\*\\s?)?(?:\\d{1,2}\\. (?:${MONTHS}) )?(${ANY_YEAR})[^)]{0,30}?(?:–|-|—|bis|†|gest(?:orben|\\.))\\s?(?:\\d{1,2}\\. (?:${MONTHS}) )?(${ANY_YEAR})[^)]{0,30}\\)`).exec(tail);
      if (m) {
        add({ kind: 'jahr', level: 1, prompt: `Wann wurde ${p.name} geboren?`, answer: m[1], group: 'jahr' });
        add({ kind: 'jahr', level: 2, prompt: `In welchem Jahr starb ${p.name}?`, answer: m[2], group: 'jahr' });
      }
    }

    let s = strip(noParens(raw));
    let weak = false;
    const words0 = s.split(' ');
    // „Er“ und „Sie“ auflösen: Subjekt des vorigen Satzes, sonst die zuletzt genannte Person des Absatzes
    if (/^(?:Er|Sie)$/.test(words0[0]) && para === personPara) {
      const who = topic && (words0[0] === 'Er') === topic.startsWith('Der ') ? topic : person;
      if (who) {
        s = `${who} ${words0.slice(1).join(' ')}`;
        weak = true;
      }
    }
    // „Im Jahr 1799 stürzte er die Regierung“: Hier steht das Fürwort hinter dem Verb
    let unclear = false;
    const inner = splitClause(s);
    const pronoun = inner && /^(er|sie|ihn|ihm|ihnen) /.exec(inner.rest);
    if (pronoun) {
      if (pronoun[1] === 'er' && person && para === personPara && !findPeople(inner.front).length) {
        s = `${inner.front} ${inner.verb} ${person} ${inner.rest.slice(3)}`;
        weak = true;
      } else unclear = true;
    }
    topic = '';
    const people = findPeople(s);
    if (people.length === 1 || (people.length && people[0].at < 4)) person = people[0].name;

    definition(s, raw, weak, add);
    const why = causes(s, before, weak, add);

    // Der Hauptsatz ohne angehängte Nebensätze ergibt die klareren Fragen
    let main = trimTail(s, 0);
    // zweites Verb nach „und“ abtrennen: „begann 1789 und veränderte ganz Europa“
    const second = [...main.matchAll(/ und (\p{Ll}{4,}) /gu)].find((m) => m.index! > 20 && isPastVerb(m[1]));
    if (second) main = main.slice(0, second.index);
    const c = splitClause(main);
    if (!c) continue;
    if (/^(?:Der|Die) \p{Lu}/u.test(c.front) && c.front.length <= 44 && !/(?:en|aren|sind|haben)$/.test(c.verb)) topic = c.front;
    // „… war ein Gefängnis in Paris“ ist eine Erklärung, kein Ereignis mit Ort und Zeit
    const explains = /^(?:ist|sind|war|waren)$/.test(c.verb) && /^(?:der|die|das|ein|eine) /.test(c.rest);
    const dangling = unclear || DANGLING.test(main) || (vague(c.front) && !weak);

    const when = findTime(main);
    if (when && !dangling && !explains) {
      const inFront = when.at < c.front.length;
      const askTime = (word: string, answer: string, level: Level, group: Draft['group'], left = '') => {
        if (inFront) {
          // Steht nur die Zeitangabe vorn, bleibt der Satzbau erhalten: „1789 begann die Revolution“
          const more = squeeze(c.front.replace(when.text, left));
          if (!more || /^(?:im|in|am|an|seit|ab|um|vom|von)$/i.test(more)) add({ kind: 'jahr', level, prompt: `${word} ${c.verb} ${c.rest}?`, answer, group, weak });
          else if (goodSubject(more)) add({ kind: 'jahr', level, prompt: ask(word, c.verb, more, c.rest), answer, group, weak });
        } else if (goodSubject(c.front)) {
          const at = c.rest.indexOf(when.text);
          if (at < 0) return;
          add({ kind: 'jahr', level, prompt: asQuestion(word, c, removeAt(c.rest, at, when.text.length)), answer, group, weak });
        }
      };
      const since = /^(?:seit|ab)\b/i.test(when.text);
      if (when.type === 'datum') {
        askTime(WHEN_WORD.jahr, when.year, 1, 'jahr');
        askTime('An welchem Tag', when.answer, 3, 'datum');
      } else if (when.type === 'zeitraum') askTime(WHEN_WORD.zeitraum, when.answer, 2, 'zeitraum');
      else askTime(since ? 'Seit welchem Jahr' : WHEN_WORD.jahr, when.year, /Chr/.test(when.year) ? 2 : 1, 'jahr');
    }

    // Personen: „Napoleon krönte sich 1804 zum Kaiser“ → „Wer krönte sich …?“
    const lead = people.find((p) => p.at <= 24 && c.front.endsWith(p.name));
    if (lead && !/(?:en|ten|aren|sind|haben|werden)$/.test(c.verb) && !DANGLING.test(c.rest)) {
      const titled = c.front.slice(0, lead.at);
      // „Otto von Bismarck war der erste Reichskanzler“
      const role = /^(?:war|ist|wurde)$/.test(c.verb) && /^(?:der|die|das|ein|eine|seit|ab|von|1\d{3})\b/.test(c.rest);
      if (c.rest.length > 8) add({ kind: 'person', level: weak ? 2 : 1, prompt: `Wer ${c.verb} ${c.rest}?`, answer: lead.name, group: 'person', weak: weak || /\bseine[nmrs]?\b/.test(c.rest) });
      if (role && !titled && c.verb !== 'wurde' && /^(?:der|die|das|ein|eine)\b/.test(c.rest)) add({ kind: 'person', level: 2, prompt: `Wer ${c.verb} ${lead.name}?`, answer: shortDefinition(c.rest), group: 'rolle', weak });
    } else {
      // Passiv und Angaben: „… von Maximilien de Robespierre geführt“, „wurde Otto von Bismarck Ministerpräsident“
      const by = people.find((p) => /\b(?:von|unter|durch) (?:(?:den|dem|der) )?(?:\p{Lu}\p{L}+ )?$/u.test(main.slice(0, p.at)) && p.at > c.front.length);
      if (by && /^(?:wurde|wurden|war|waren|wird|werden)$/.test(c.verb) && !dangling && goodSubject(c.front)) {
        const m = /\b(von|unter|durch) (?:(?:den|dem|der) )?(?:\p{Lu}\p{L}+ )?$/u.exec(main.slice(0, by.at))!;
        const start = m.index - (c.front.length + c.verb.length + 2);
        const word = m[1] === 'von' ? 'Von wem' : m[1] === 'unter' ? 'Unter wem' : 'Durch wen';
        if (start >= 0) add({ kind: 'person', level: 2, prompt: asQuestion(word, c, removeAt(c.rest, start, m[0].length + by.name.length)), answer: by.name, group: 'person', weak });
      }
    }

    // Orte
    const place = findPlace(main);
    // „die Schlacht bei Waterloo“, „die Bürger von Paris“: Ort gehört zum Substantiv, nicht zum Geschehen
    const bound = place && /(?:Schlacht|Frieden|Vertrag|Kongress|Attentat|Sturm|Angriff|Krieg|Aufstand|Universität|Regierung) $/.test(main.slice(0, place.at));
    if (place && !dangling && !why && !explains && !bound) {
      const word = /^nach/i.test(place.text) ? 'Wohin' : 'Wo';
      const inFront = place.at < c.front.length;
      const more = inFront ? squeeze(c.front.replace(place.text, '')) : '';
      if (inFront && !more) add({ kind: 'ort', level: 2, prompt: `${word} ${c.verb} ${c.rest}?`, answer: place.place, group: 'ort', weak });
      else if (!inFront && goodSubject(c.front)) {
        const at = c.rest.indexOf(place.text);
        const left = at >= 0 ? removeAt(c.rest, at, place.text.length) : '';
        // Eine Zeitangabe im Vorfeld rückt ans Ende: „Wo krönte sich Napoleon zum Kaiser (1804)?“
        const timeOnly = when && when.at === 0 && c.front === when.text;
        const prompt = timeOnly ? `${word} ${c.verb} ${left} (${when.answer})?` : asQuestion(word, c, left);
        if (left.length > 3) add({ kind: 'ort', level: 2, prompt, answer: place.place, group: 'ort', weak });
      }
    }

    // Zahlen als Lücke: „Rund ___ Millionen Menschen starben …“
    const num = /(?:^| )((?:\d{1,3}(?:[. ]\d{3})+|\d+(?:,\d+)?)) ?(Prozent|%|Millionen|Milliarden|Tausend|Kilometer|km|Meter|Jahre|Tage|Monate|Menschen|Soldaten|Einwohner|Staaten|Länder|Tonnen|Arten|Knochen|Grad|°C|Chromosomen|Tote|Mitglieder|Abgeordnete)/.exec(main);
    if (num && !vague(c.front) && main.length <= MAX_PROMPT - 4 && !/^(?:1\d{3}|20\d{2})$/.test(num[1])) {
      add({ kind: 'zahl', level: 3, prompt: main.replace(`${num[1]}`, '___') + '.', answer: num[1], group: 'zahl', weak: weak || dangling });
    }

    if (out.length === found && !dangling && !weak && main === s && main.length <= MAX_PROMPT - 6) gaps.push({ s: main, source: raw });
  }
  return { drafts: out, gaps };
}

/** Lücken in Sätze reißen, aus denen sonst keine Frage entstand – nur bei Wörtern, die im Material eine Rolle spielen. */
function gapDrafts(gaps: readonly { s: string; source: string }[], page: number, important: ReadonlySet<string>): Draft[] {
  const out: Draft[] = [];
  for (const g of gaps) {
    const words = [...g.s.matchAll(/\p{Lu}[\p{L}-]{4,}/gu)].filter((m) => m.index! > 0 && important.has(m[0]));
    if (!words.length) continue;
    const w = words.sort((a, b) => b[0].length - a[0].length)[0];
    out.push({ kind: 'luecke', level: 2, prompt: `${g.s.slice(0, w.index)}___${g.s.slice(w.index! + w[0].length)}.`, answer: w[0], group: PLACES.has(w[0]) ? 'ort' : 'begriff', source: g.source, page, weak: true });
  }
  return out;
}

/** Substantive, die im Material mehrfach vorkommen */
function importantWords(text: string): Set<string> {
  const count = new Map<string, number>();
  for (const m of text.matchAll(/(.?.?)(\p{Lu}[\p{L}-]{4,})/gu)) {
    const [, before, word] = m;
    // Satzanfänge zählen nicht: dort steht vieles groß
    if (!before || /[.!?:\n]\s?$/.test(before) || NOT_NAME.has(word)) continue;
    count.set(word, (count.get(word) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= 2).map(([w]) => w));
}

/** Erklärung kürzen: ohne Nebensätze, notfalls bis zum ersten „und“. */
function shortDefinition(s: string): string {
  let t = trimTail(strip(s), MAX_ANSWER);
  if (t.length > MAX_ANSWER) {
    const cut = [...t.matchAll(/,\s|\s(?:und|sowie|oder|mit|bei|aus|von|in|im)\s/g)].map((m) => m.index!).filter((i) => i > 18 && i <= MAX_ANSWER);
    if (cut.length) t = t.slice(0, cut[cut.length - 1]);
  }
  return squeeze(t);
}

type Add = (d: Omit<Draft, 'source' | 'page'>) => void;

const TERM = /^(?:(?:Der|Die|Das|Ein|Eine|Den|Dem|der|die|das|dem|den|einer|einem|ein|eine) )?"?(?:\p{Lu}[\p{L}-]+|[\p{Ll}]+(?:e|er|es|en) \p{Lu}[\p{L}-]+)(?: (?:und|von|der|des|im|in) \p{Lu}[\p{L}-]+| \p{Lu}[\p{L}-]+| \p{Ll}{4,9}$)*"?$/u;
/** Begriffe, die keine sind („Der Grund ist …“) */
const VAGUE = /^(?:(?:Der|Die|Das|Ein|Eine|Wichtige|Weitere|Zentrale) )?(?:wichtigste[nr]? )?(?:Grund|Gründe|Ursachen?|Folgen?|Ziel|Ziele|Forderungen|Auswirkungen|Ergebnis|Problem|Anlass|Auslöser|Situation|Menschen|Folge|Lage|Zahl|Idee|Rest|Text|Bild|Abbildung|Quelle)(?: .*)?$/;
/** „Vor der Revolution war …“ beginnt mit einer Umstandsangabe, nicht mit einem Begriff */
const ADVERBIAL = /^(?:Vor|Nach|In|Im|An|Am|Auf|Aus|Bei|Mit|Von|Durch|Für|Zu|Zur|Zum|Um|Seit|Unter|Während|Wegen|Trotz|Zwischen|Gegen|Ohne|Als|Damals|Heute|Dort|Später|Zuerst|Schließlich|Besonders|Auch|Nur)\s/;

/** Artikel weglassen und das Eigenschaftswort anpassen: „Der Dritte Stand“ → „Dritter Stand“ */
export function bareTerm(t: string): string {
  const m = /^(der|die|das|ein|eine|den|dem|einer|einem) (.+)$/i.exec(t);
  if (!m) return cap(t);
  const adj = /^(\p{L}+?e)(n?) (\p{Lu}.*)$/u.exec(m[2]);
  if (!adj) return cap(m[2]);
  const art = m[1].toLowerCase();
  if (art === 'der' && !adj[2]) return cap(`${adj[1]}r ${adj[3]}`);
  if (art === 'das' && !adj[2]) return cap(`${adj[1]}s ${adj[3]}`);
  if (art === 'die') return cap(`${adj[1]} ${adj[3]}`);
  return cap(m[2]);
}

function definition(s: string, raw: string, weak: boolean, add: Add) {
  const bare = (t: string) => squeeze(t.replace(/^["']|["']$/g, ''));
  const both = (term: string, expl: string, plural = false, past = false, label = false) => {
    const t = bare(term);
    const e = shortDefinition(expl.replace(/^dass /, ''));
    if (e.length < 8 || t.length > 44 || VAGUE.test(t) || PRONOUN.test(t) || ADVERBIAL.test(t)) return;
    const verb = plural ? (past ? 'waren' : 'sind') : past ? 'war' : 'ist';
    add({ kind: 'begriff', level: 2, prompt: label ? `Was bedeutet „${t}“?` : `Was ${verb} ${lowerFirst(t)}?`, answer: e, group: 'erklaerung', weak });
    const plain = bareTerm(t);
    if (e.length >= 14 && !e.toLowerCase().includes(plain.toLowerCase())) add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: plain, group: 'begriff', weak });
  };

  let m = /^Unter (.{3,50}?) versteht man (.{8,})$/.exec(s);
  if (m) {
    const e = shortDefinition(m[2]);
    const term = bare(m[1]);
    add({ kind: 'begriff', level: 2, prompt: `Was versteht man unter ${term}?`, answer: e, group: 'erklaerung' });
    const plain = bareTerm(term);
    add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: plain, group: 'begriff' });
    return;
  }
  m = /^Als (.{3,44}?) (?:bezeichnet|bezeichnete|nennt|nannte) man (.{8,})$/.exec(s);
  if (m) return both(m[1], m[2], false, false, true);
  m = /^(.{8,80}?),? (?:nennt|nannte|bezeichnet|bezeichnete) man (?:als |auch |daher |deshalb )?(.{3,44})$/.exec(s);
  if (m && TERM.test(bare(m[2]))) {
    const e = shortDefinition(m[1]);
    add({ kind: 'begriff', level: 2, prompt: `Wie nennt man ${lowerFirst(e)}?`, answer: cap(bare(m[2]).replace(/^(?:der|die|das|ein|eine|einen|den) /, '')), group: 'begriff' });
    return;
  }
  // Glossarzeile: „Dritter Stand: Bauern, Handwerker und Bürger“
  m = /^([^:.,\d]{3,40}): (.{10,140})$/.exec(raw.replace(/[.]$/, ''));
  if (m && TERM.test(bare(m[1])) && !/^(?:Zeittafel|Ursachen?|Folgen?|Merke|Beispiel|Hinweis|Tipp|Quelle|Aufgabe|Thema|Kapitel)/.test(m[1])) return both(m[1], m[2], false, false, true);
  // „Die Gironde war eine gemäßigte Gruppe …“
  const c = splitClause(s);
  if (c && /^(?:ist|sind|war|waren)$/.test(c.verb) && TERM.test(c.front) && /^(?:(?:ein|eine|der|die|das|kleine|große|kleinste|besondere|ehemalige) |\p{Lu}[\p{L}-]{4,})/u.test(c.rest)) {
    const isPerson = findPeople(c.front).some((p) => c.front.endsWith(p.name));
    if (!isPerson && !new RegExp(ANY_YEAR).test(c.front)) both(c.front, c.rest, /^(?:sind|waren)$/.test(c.verb), /^war/.test(c.verb));
    return;
  }
  m = /^(.{3,44}?) (?:bedeutet|bezeichnet|meint|heißt übersetzt) (.{8,})$/.exec(s);
  if (m && TERM.test(m[1])) {
    const e = shortDefinition(m[2].replace(/^,? ?dass /, 'dass '));
    add({ kind: 'begriff', level: 2, prompt: `Was bedeutet ${lowerFirst(bare(m[1]))}?`, answer: e, group: 'erklaerung', weak });
  }
}

/** Ursache und Wirkung. Gibt an, ob etwas gefunden wurde. */
function causes(s: string, before: string, weak: boolean, add: Add): boolean {
  const put = (prompt: string, answer: string, group: 'grund' | 'folge', w = weak, avoid?: string[]) => add({ kind: 'zusammenhang', level: 3, prompt, answer: cap(shortDefinition(answer)), group, weak: w, avoid });
  const main = (t: string) => {
    // Gegenwart mit unbekanntem Verb: „Die Pflanzen welken“ – kurz genug, um sicher zu sein
    const short = /^((?:(?:Der|Die|Das|Viele|Manche|Einige|Alle|Unsere) )?\p{Lu}[\p{L}-]+) (\p{Ll}+(?:en|t))((?: .{2,40})?)$/u.exec(t);
    const c = splitClause(t) ?? (short && { front: short[1], verb: short[2], rest: short[3].trim() });
    return c && goodSubject(c.front) && !DANGLING.test(t) ? c : null;
  };

  // „…, weil …“ / „…, da …“ (Verb am Ende)
  let m = /^(.{12,110}?), (weil|da) (.{10,})$/.exec(s);
  if (m) {
    const c = main(m[1]);
    if (c) {
      put(asQuestion('Warum', c), `weil ${m[3]}`, 'grund');
      return true;
    }
  }
  m = /^(?:Weil|Da) (.{10,110}?), (\p{Ll}+) (.{6,})$/u.exec(s);
  if (m && !DANGLING.test(m[3])) {
    put(`Warum ${m[2]} ${m[3]}?`, `weil ${m[1]}`, 'grund');
    return true;
  }
  // „Wegen der hohen Steuern hungerten viele Bauern.“
  m = /^(?:Wegen|Aufgrund|Infolge) (.{6,70})$/.exec(s);
  if (m) {
    const c = splitClause(s);
    if (c && c.rest.length > 6 && !DANGLING.test(c.rest)) {
      put(`Warum ${c.verb} ${c.rest}?`, lowerKeep(c.front), 'grund');
      return true;
    }
  }
  // „Deshalb berief der König die Generalstände ein.“ – der Grund steht im Satz davor
  m = /^(?:Deshalb|Daher|Darum|Aus diesem Grund|Deswegen) (\p{Ll}+) (.{8,})$/u.exec(s);
  if (m && before && !DANGLING.test(m[2]) && !/\?$/.test(before)) {
    const reason = shortDefinition(noParens(before));
    if (reason.length <= MAX_ANSWER && !vague(reason)) {
      put(`Warum ${m[1]} ${m[2]}?`, reason, 'grund', true);
      return true;
    }
  }
  // Folgen
  m = /^(.{4,80}?) (führte|führten|führt|führen) (?:(?:schließlich|letztlich|dazu|bald|später|direkt|1\d{3}|auch|im Jahr 1\d{3}) )?(?:zu(?:r|m)?) (.{4,90})$/.exec(s);
  if (m && goodSubject(m[1]) && !DANGLING.test(m[1])) {
    const link = /(?:zur|zum|zu) (?=.{4,90}$)/.exec(s.slice(m[1].length));
    const effect = m[3];
    put(`Wozu ${m[2]} ${lowerFirst(m[1])}?`, `${/zur /.test(link?.[0] ?? '') ? 'zur ' : /zum /.test(link?.[0] ?? '') ? 'zum ' : 'zu '}${effect}`, 'folge');
    return true;
  }
  m = /^(.{4,80}?) (führte|führten|führt|führen) dazu, dass (.{6,90})$/.exec(s);
  if (m && goodSubject(m[1])) {
    put(`Wozu ${m[2]} ${lowerFirst(m[1])}?`, `dass ${m[3]}`, 'folge');
    return true;
  }
  m = /^(.{4,80}?) (löste|lösten|löst|lösen) (.{4,80}) aus$/.exec(s);
  if (m && goodSubject(m[1])) {
    put(`Was ${m[2]} ${lowerFirst(m[1])} aus?`, m[3], 'folge');
    return true;
  }
  m = /^(.{4,80}?) (hatte|hatten|hat|haben) (.{4,90}) zur Folge$/.exec(s);
  if (m && goodSubject(m[1])) {
    put(`Welche Folge ${m[2]} ${lowerFirst(m[1])}?`, m[3], 'folge');
    return true;
  }
  m = /^(.{4,80}?) (verursachte|verursachten|verursacht|verursachen|bewirkte|bewirkten|bewirkt|bewirken) (.{4,90})$/.exec(s);
  if (m && goodSubject(m[1])) {
    put(`Was ${m[2]} ${lowerFirst(m[1])}?`, m[3], 'folge');
    return true;
  }
  // Aufzählung: „Ursachen der Revolution waren Hunger, hohe Steuern und Ungleichheit.“
  m = /^(?:Wichtige |Weitere |Zentrale |Die |Die wichtigsten )?(Ursachen?|Folgen?|Gründe|Auswirkungen|Ziele|Forderungen) (.{3,60}?) (?:waren|sind|war|ist) (.{6,})$/i.exec(s);
  if (m) {
    const items = m[3].split(/, | und | sowie /).map((x) => squeeze(x)).filter((x) => x.length > 2);
    const word = cap(m[1].toLowerCase());
    const one = word.startsWith('Grün') ? 'ein Grund' : word.startsWith('Ziel') ? 'ein Ziel' : word.startsWith('Forder') ? 'eine Forderung' : word.startsWith('Auswirk') ? 'eine Auswirkung' : word.startsWith('Folge') ? 'eine Folge' : 'eine Ursache';
    for (const it of items.slice(0, 2)) put(`Was war ${one} ${m[2]}?`, it, word.startsWith('Folge') || word.startsWith('Auswirk') ? 'folge' : 'grund', weak, items.map((x) => cap(x)));
    return items.length > 0;
  }
  // „…, um … zu …“
  m = /^(.{12,100}?), um (.{8,} zu \p{Ll}+|.{8,}zu\p{Ll}+en)$/u.exec(s);
  if (m) {
    const c = main(m[1]);
    if (c) {
      put(asQuestion('Wozu', c), `um ${m[2]}`, 'grund');
      return true;
    }
  }
  return false;
}
/** „Wegen der Steuern“ → „wegen der Steuern“ (cap setzt es später wieder groß) */
const lowerKeep = (s: string) => s[0].toLowerCase() + s.slice(1);

// ---------------------------------------------------------------- Falsche Antworten

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const shuffled = <T>(a: readonly T[], seed: number): T[] => {
  const out = [...a];
  let h = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim();

function yearTraps(answer: string, others: string[], seed: number): string[] {
  const n = Number(/\d+/.exec(answer)![0]);
  const tail = / [vn]\. Chr\.$/.exec(answer)?.[0] ?? '';
  // Jahre aus demselben Material sind die besten Ablenker – sofern sie in der Nähe liegen
  const near = others.filter((o) => !!/Chr/.exec(o) === !!tail && Math.abs(Number(/\d+/.exec(o)![0]) - n) <= 40);
  const steps = shuffled([1, -1, 2, -2, 3, -4, 5, -6, 10, -10], seed);
  return [...shuffled(near, seed).slice(0, 2), ...steps.map((d) => `${n + d}${tail}`).filter((y) => tail || Number(y) <= 2030)];
}

/** Zu jeder Frage drei bis vier falsche Antworten: zuerst gleichartige aus dem Material, dann aus einem Vorrat. */
export function addWrong(d: Draft, all: readonly Draft[], peopleInText: readonly string[], placesInText: readonly string[]): string[] {
  const seed = hash(d.prompt + d.answer);
  const same = shuffled([...new Set(all.filter((x) => x.group === d.group && x.prompt !== d.prompt).map((x) => x.answer))], seed);
  let list: string[] = [];
  switch (d.group) {
    case 'jahr':
      list = yearTraps(d.answer, same, seed);
      break;
    case 'zeitraum': {
      const [a, b] = d.answer.split(' bis ');
      const [na, nb] = [Number(/\d+/.exec(a)![0]), Number(/\d+/.exec(b)![0])];
      const t = (x: string) => / [vn]\. Chr\.$/.exec(x)?.[0] ?? '';
      const shift = (p: number, q: number) => `${na + p}${t(a)} bis ${nb + q}${t(b)}`;
      list = [...same.slice(0, 1), ...shuffled([shift(1, 1), shift(-2, -1), shift(0, 2), shift(-3, 0), shift(2, 3)], seed)];
      break;
    }
    case 'datum': {
      const m = /^(\d{1,2})\. (\p{L}+) (\d{4})$/u.exec(d.answer)!;
      const months = MONTHS.split('|');
      const at = months.indexOf(m[2]);
      const day = Number(m[1]);
      list = shuffled(
        [...same.slice(0, 2), `${day}. ${months[(at + 1) % 12]} ${m[3]}`, `${day > 14 ? day - 9 : day + 8}. ${m[2]} ${m[3]}`, `${day}. ${m[2]} ${Number(m[3]) + 1}`, `${day}. ${months[(at + 10) % 12]} ${m[3]}`],
        seed,
      );
      break;
    }
    case 'zahl': {
      const n = Number(d.answer.replace(/[. ]/g, '').replace(',', '.'));
      const f = (x: number) => {
        const r = n >= 1000 ? Math.round(x / 10 ** Math.max(0, String(Math.round(n)).length - 2)) * 10 ** Math.max(0, String(Math.round(n)).length - 2) : n % 1 ? Math.round(x * 10) / 10 : Math.round(x);
        return r >= 1000 ? r.toLocaleString('de-DE') : String(r).replace('.', ',');
      };
      list = shuffled([f(n * 2), f(n / 2), f(n * 1.5), f(n * 3), f(n + Math.max(1, n * 0.2)), f(Math.max(1, n - Math.max(1, n * 0.3)))], seed);
      break;
    }
    case 'person':
      list = [...same, ...shuffled(peopleInText, seed), ...shuffled(PERSON_POOL, seed)];
      break;
    case 'ort':
      list = [...same, ...shuffled(placesInText, seed), ...shuffled(PLACE_POOL, seed)];
      break;
    case 'rolle':
      // „Wer war …?“ braucht Menschen als Ablenker, „Was war …?“ Sachen
      list = [...same, ...shuffled(/^Wer /.test(d.prompt) ? PERSON_ROLES : ROLE_POOL, seed)];
      break;
    case 'begriff':
      list = [...same, ...shuffled(TERM_POOL, seed)];
      break;
    case 'erklaerung':
      list = [...same, ...shuffled(all.filter((x) => x.group === 'rolle').map((x) => x.answer), seed), ...shuffled(ROLE_POOL, seed + 1)];
      break;
    case 'grund':
      list = [...same.filter(shapeLike(d.answer)), ...shuffled(CAUSE_POOL, seed).filter(shapeLike(d.answer))];
      if (list.length < 3) list.push(...same, ...CAUSE_POOL.filter(shapeLike('')));
      break;
    case 'folge':
      list = [...same.filter(shapeLike(d.answer)), ...shuffled(EFFECT_POOL, seed).filter(shapeLike(d.answer))];
      if (list.length < 3) list.push(...same, ...EFFECT_POOL.filter(shapeLike('')));
      break;
  }
  const right = key(d.answer);
  const avoid = new Set((d.avoid ?? []).map(key));
  const inPrompt = key(d.prompt);
  const out: string[] = [];
  const seen = new Set([right]);
  for (const w of list) {
    const k = key(w);
    if (!k || seen.has(k) || avoid.has(k)) continue;
    // Teilstücke der richtigen Antwort („Napoleon“ und „Napoleon Bonaparte“) und Wörter aus der Frage scheiden aus
    if (d.group === 'person' && (right.includes(k) || k.includes(right) || inPrompt.includes(k) || k.split(' ').some((p) => p.length > 4 && right.split(' ').includes(p)))) continue;
    if ((d.group === 'ort' || d.group === 'begriff') && (inPrompt.includes(k) || right.includes(k) || k.includes(right))) continue;
    if (d.group === 'jahr' && Number(/\d+/.exec(w)) <= 0) continue;
    // dieselbe Person in Kurz- und Langform nur einmal anbieten
    if (d.group === 'person' && out.some((o) => key(o).includes(k) || k.includes(key(o)))) continue;
    seen.add(k);
    out.push(w);
    if (out.length >= 4) break;
  }
  return out;
}

/** „weil …“, „um …“, „zu …“ oder bloßes Satzglied: gleiche Bauart verrät die Lösung nicht */
const shape = (s: string) => /^(Weil|Um|Wegen|Aufgrund|Zur?|Zum|Dass)\b/.exec(s)?.[1].replace(/^Zu[rm]$/, 'Zu').replace('Aufgrund', 'Wegen') ?? '';
const shapeLike = (answer: string) => (w: string) => shape(w) === shape(answer);

/** Wie viele Fragen je Art höchstens, damit eine lange Zeittafel nicht alles überdeckt. */
const LIMIT: Partial<Record<CardKind, number>> = { jahr: 40, person: 24, ort: 14, begriff: 30, zusammenhang: 24, zahl: 10, luecke: 12 };

/** Aus allen Seiten eines Materials Fragen bilden. */
export function makeCards(pages: readonly Pick<Page, 'text'>[]): Card[] {
  const found = pages.map((p, i) => draftsFrom(p.text, i));
  const joined = pages.map((p) => cleanText(p.text)).join('\n\n');
  const people = [...new Set(findPeople(joined).map((p) => p.name))];
  const places = [...new Set([...joined.matchAll(/\p{Lu}[\p{L}-]+/gu)].map((m) => m[0]).filter((w) => PLACES.has(w)))];
  const important = importantWords(joined);
  const drafts = [...found.flatMap((f) => f.drafts), ...found.flatMap((f, i) => gapDrafts(f.gaps, i, important))];
  const seen = new Set<string>();
  const count = new Map<CardKind, number>();
  const out: Card[] = [];
  for (const d of drafts) {
    const k = key(d.prompt);
    if (seen.has(k)) continue;
    const n = count.get(d.kind) ?? 0;
    if (n >= (LIMIT[d.kind] ?? 20)) continue;
    // Die Antwort darf nicht schon in der Frage stehen
    if (d.answer.length > 3 && ` ${k} `.includes(` ${key(d.answer)} `)) continue;
    const wrong = addWrong(d, drafts, people, places);
    if (wrong.length < 2) continue;
    seen.add(k);
    count.set(d.kind, n + 1);
    out.push({ id: `f${hash(d.kind + d.prompt).toString(36)}`, kind: d.kind, level: d.level, prompt: d.prompt, answer: d.answer, wrong, source: d.source, page: d.page, on: true, ...(d.weak ? { weak: true } : {}) });
  }
  return out;
}

/**
 * Fragen nach einer Änderung am Text neu bilden. Eigene und von Hand geänderte Fragen bleiben, ebenso die Auswahl.
 * `onlyFrom`: nur ab dieser Seite Neues aufnehmen (Seiten angehängt), der Rest bleibt, wie er ist.
 */
export function renewCards(old: readonly Card[], pages: readonly Pick<Page, 'text'>[], onlyFrom = 0): Card[] {
  const fresh = makeCards(pages);
  const known = new Map(old.map((c) => [c.id, c]));
  const prompts = new Set(old.map((c) => key(c.prompt)));
  if (onlyFrom > 0) return [...old, ...fresh.filter((c) => (c.page ?? 0) >= onlyFrom && !known.has(c.id) && !prompts.has(key(c.prompt)))];
  const mine = old.filter((c) => c.edited || c.kind === 'eigene');
  const kept = new Set(mine.map((c) => c.id));
  return [...fresh.filter((c) => !kept.has(c.id)).map((c) => (known.get(c.id)?.on === false ? { ...c, on: false } : c)), ...mine].sort((a, b) => (a.page ?? 1e6) - (b.page ?? 1e6));
}
