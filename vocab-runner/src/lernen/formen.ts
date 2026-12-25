// Aus einer Aussage des Materials werden Fragen verschiedener Bauart. Jede Regel verlangt einen Satzbau, den sie
// sicher versteht; passt keine, entsteht keine Frage. Stufe 1 = Wiedergeben, 2 = Verstehen und Zusammenhänge,
// 3 = Anwenden, Vergleichen und Beurteilen.
import type { Draft, Group } from './ablenker';
import { headStem, mayBeTrue, nounClass, related, wrongNumbers } from './ablenker';
import { hash } from './gliederung';
import { accusative, fromSubclause, isAdverbial, isNegated, lowerSubject, singular, takeList, takePhrase, textOf, toStatement, toSubclause, type Statement } from './bau';
import { brokenWord, cap, key, noParens, stems, strip, YEARISH, type Analysis, type Fact } from './inhalte';
import { ACTORS, ANY_YEAR, DASH, DATE, findPeople, findPlace, findTime, isSurname, PERSONS, useNames, YEAR, type When } from './namen';
import { ask, core, coreOf, lowerFirst, MONTHS, splitClause, squeeze, trimTail } from './satz';
import { COPULA, isAux, isParticiple, isPlural, PARTICLES, verbForm } from './verben';
import { effects, opposites } from './vorrat';
import { FIRST_NAMES, PLACES } from './woerter';
import type { Level, SubjectId } from './typen';

export const MAX_ANSWER = 62;
export const MAX_PROMPT = 130;

type New = Omit<Draft, 'facts'>;

const PRONOUN = /^(?:Er|Sie|Es|Dieser|Diese|Dieses|Dies|Dort|Dabei|Damit|Dadurch|Danach|Daraufhin|Hier|Beide|Man|Wir|Ich|Ihr)$/;
/** Beginnt das Satzglied mit einem Fürwort? „Das“ zählt nur allein: „Das Deutsche Reich“ ist ein Begriff. */
const vague = (front: string) => front === 'Das' || PRONOUN.test(front.split(' ')[0]);
const DANGLING = /\b(?:dies(?:er|e|es|em|en)?|jene[rsnm]?|dort|dabei|daran|darin|davon|dafür|dagegen|dazu|hierzu|letztere[rsn]?|ihn|ihm|ihnen|ihrerseits)\b|\b(?:für|mit|von|bei|zu|auf|an|über|unter|gegen|durch) (?:sie|ihr)\b|^(?:sie|er|es|ihr)\b(?! gibt| gab)/i;
const goodSubject = (s: string) => s.length > 1 && s.length <= 70 && !vague(s) && (!/,/.test(s) || takeList(s.split(' '))?.size === s.split(' ').length);
const removeAt = (s: string, at: number, len: number) => squeeze(`${s.slice(0, at)} ${s.slice(at + len)}`);
/** Subjekte, nach denen zu fragen nichts bringt */
export const TOO_WIDE = /^(?:(?:Der|Die|Das|Ein|Eine|Viele|Alle|Manche|Einige|Etwa|Rund|Fast|\p{Ll}+(?:e|er|es|en)) )*(?:Mensch(?:en)?|Leute|Dinge|Sache|Teil|Zahl|Prozent|Drittel|Hälfte|Beispiele?|Personen|\d.*)(?: |$)/u;
/** „Ursachen der Revolution waren …“ zählt auf und wird anders abgefragt */
export const LISTING = /^(?:(?:Ein|Eine) (?:weitere|wesentliche|wichtige|zentrale|andere|große)[rs]? |(?:Wichtige|Weitere|Zentrale|Die|Die wichtigsten) )?(?:Ursachen?|Folgen?|Gründe?|Auswirkungen|Ziele?|Forderungen|Merkmale|Aufgaben|Vorteile|Nachteile)\b/;
/** Tätigkeiten, die nur Menschen ausüben: „Karlstadt leitete …“ */
const HUMAN = /^(?:leitete|zog|floh|reiste|kehrte|schrieb|verfasste|predigte|heiratete|studierte|lehrte|regierte|herrschte|dankte|glaubte|dachte|wusste|sagte|sprach|las|malte|komponierte|erfand|entdeckte|forschte|kämpfte|starb|beschloss|weigerte|befahl|interessierte|versuchte|hoffte|kritisierte|reagierte)$/;
export const isPerson = (front: string) => isSurname(front) || PERSONS.test(takePhrase(front.split(' '))?.head ?? '') || findPeople(front).some((p) => front.endsWith(p.name));

/** Erklärung kürzen: ohne Nebensätze, notfalls bis zum letzten passenden Satzglied. */
export function shortDefinition(s: string): string {
  let t = trimTail(strip(s), MAX_ANSWER);
  if (t.length > MAX_ANSWER) {
    const cut = [...t.matchAll(/,\s|\s(?:und|sowie|oder|mit|bei|aus|von|in|im|über|auf)\s/g)].map((m) => m.index!).filter((i) => i > 18 && i <= MAX_ANSWER);
    if (cut.length) t = t.slice(0, cut[cut.length - 1]);
    // „ein Hohlraum mit einem Fassungsvermögen [von …]“: Ohne die Fortsetzung sagt der Zusatz nichts
    const loose = / mit (?:einem|einer|dem|der) \p{Lu}[\p{L}-]+$/u.exec(t);
    if (loose && loose.index > 14) t = t.slice(0, loose.index);
  }
  return squeeze(t);
}
/** Kürzen nur an Nebensätzen: Was dann noch zu lang ist, fällt weg. */
const clean = (s: string) => trimTail(squeeze(s), MAX_ANSWER);

const TERM = /^(?:(?:Der|Die|Das|Ein|Eine|Den|Dem|der|die|das|dem|den|einer|einem|ein|eine) )?"?(?:\p{Lu}[\p{L}-]+|pH-Werte?|[\p{Ll}]+(?:e|er|es|en) \p{Lu}[\p{L}-]+)(?: (?:und|von|der|des|im|in) \p{Lu}[\p{L}-]+| \p{Lu}[\p{L}-]+| \p{Ll}{4,9}$)*"?$/u;
/** Begriffe, die keine sind („Der Grund ist …“) */
export const VAGUE = /^(?:(?:Der|Die|Das|Ein|Eine|Wichtige|Weitere|Zentrale|Typisch[es]?) ?)?(?:wichtigste[nr]? )?(?:Grund|Gründe|Ursachen?|Folgen?|Ziel|Ziele|Forderungen|Auswirkungen|Ergebnis|Problem|Anlass|Auslöser|Situation|Menschen|Mensch|Folge|Lage|Zahl|Idee|Rest|Text|Bild|Abbildung|Quelle|Beispiele?|Unterschied|Besonderheit|Vorteil|Nachteil|Merkmal|Voraussetzung|Ort|Zeitpunkt|Name|Winter|Sommer|Temperatur(?:en)?|Löhne|Preise)(?: .*)?$/;
const ADVERBIAL = /^(?:Vor|Nach|In|Im|An|Am|Auf|Aus|Bei|Mit|Von|Durch|Für|Zu|Zur|Zum|Um|Seit|Unter|Während|Wegen|Trotz|Zwischen|Gegen|Ohne|Als|Damals|Heute|Dort|Später|Zuerst|Schließlich|Besonders|Auch|Nur|Typisch|Weiter)\s/;

/** Artikel weglassen und das Eigenschaftswort anpassen: „Der Dritte Stand“ → „Dritter Stand“ */
export function bareTerm(t: string): string {
  const m = /^(der|die|das|ein|eine|den|dem|einer|einem|einen) (.+)$/i.exec(t);
  if (!m) return cap(t);
  const adj = /^(\p{L}+?e)(n?) (\p{Lu}.*)$/u.exec(m[2]);
  if (!adj) return cap(m[2]);
  const art = m[1].toLowerCase();
  if (art === 'der' && !adj[2]) return cap(`${adj[1]}r ${adj[3]}`);
  if (art === 'den' || art === 'einen') return cap(`${adj[1]}r ${adj[3]}`);
  if (art === 'das' && !adj[2]) return cap(`${adj[1]}s ${adj[3]}`);
  if (art === 'die') return cap(`${adj[1]} ${adj[3]}`);
  return cap(m[2]);
}
/** „Unter der Sozialen Frage“ → „Soziale Frage“, „Unter Osmose“ → „Osmose“ */
const termOf = (t: string) => {
  const m = /^(der|dem) (\p{L}+)en (\p{Lu}.*)$/u.exec(t);
  // „Unter den Goldenen Zwanzigern“: dritter Fall Mehrzahl
  const many = /^den (?:(\p{L}+)en )?(\p{Lu}\p{L}+)$/u.exec(t);
  if (many) return cap(`${many[1] ? `${many[1]}e ` : ''}${many[2].replace(/((?:er|el|en|e))n$/, (x, y: string) => (y === 'en' ? x : y))}`);
  if (m) return cap(m[1] === 'der' ? `${m[2]}e ${m[3]}` : `${m[2]}er ${m[3]}`);
  return bareTerm(t);
};

/** Verschachtelt oder zerlegt: Solche Fragen versteht niemand auf Anhieb. */
export function tangled(prompt: string, answer: string): boolean {
  // die eigentliche Frage ohne vorangestellten Satz
  const q = prompt.replace(/([.:]) (?=\p{Lu})/gu, '$1\n').split('\n').pop()!;
  const commas = (q.match(/,/g) ?? []).length;
  if (/^W/.test(q) && /\?$/.test(q) && (commas > 2 || (commas === 2 && !/ (?:und|oder|sowie) /.test(q)))) return true;
  // „Wo kam Zu den Problemen …“: großgeschriebenes Verhältniswort mitten in der Frage
  if (/\?$/.test(q) && / (?:Zu|Zum|Zur|In|Im|An|Am|Auf|Aus|Bei|Bis|Mit|Von|Vom|Nach|Vor|Seit|Hinzu|Unter|Über|Für|Durch|Bereits|Schon|Erst|Um|Ab|Entgegen|Angesichts|Zugunsten|Trotz|Wegen|Während) /.test(q.replace(/["„][^"“]*["“]/g, ''))) return true;
  if (/^W/.test(q) && /: /.test(q.replace(/["„][^"“]*["“]/g, ''))) return true;
  // „weil sie dem Evangelium widerspreche“: wiedergegebene Meinung
  if (/ (?:sei|seien|habe|werde|könne|müsse|solle|dürfe|gebe|komme|gehe|stehe|widerspreche|bestehe|bedeute)$/.test(answer)) return true;
  // „mit Blutgefäßen:“, „Faktoren, z. B. Licht“: angefangene Aufzählung
  if (/:$|: |\bz\. ?B\.|\bzum Beispiel\b/.test(answer) && !/^[^:]{2,20}: /.test(prompt)) return true;
  // „wird vom Rhonetal“: Das Verb am Ende fehlt
  if (/^(?:wird|werden|wurde|wurden) (?:vo[nm]|durch|in|im|an|am|auf|aus|mit|bei|zu[mr]?|für) /.test(answer) && !answer.split(' ').some((w, i) => i > 0 && (isParticiple(w) || /^\p{Ll}+(?:t|en|ig|lich|isch)$/u.test(w) && i === answer.split(' ').length - 1))) return true;
  // Verweise in der Antwort („um dieser Gefahr zu begegnen“)
  if (/\bdies(?:er|e|es|em|en)\b/i.test(answer)) return true;
  // zwei Satzaussagen ohne Komma: „ist eine Republik war ein Kompromiss“
  if (!answer.includes(',') && (answer.match(/(?:^| )(?:ist|sind|war|waren|wird|werden|wurde|wurden)(?= )/g) ?? []).length > 1 && !/ (?:und|oder) /.test(answer)) return true;
  // „ihren Verfasser“: Wessen? Und „eine Art“ sagt nichts
  if (/^(?:Ende|Anfang|Mitte) |^(?:ihr|sein)(?:e|en|er|em|es)? \p{L}|^(?:eine Art|ein Teil|einen Teil|die Hälfte)$/u.test(answer)) return true;
  // „zahlte pro Person drei?“, „… als eine der?“: Beim Kürzen ging das Ende verloren
  if (/ (?:pro|von|für|mit|der|die|das|den|dem|des|eine|einer|einem|einen|und|oder|sowie|zwei|drei|vier|fünf|als|wie|sehr|immer|weder|sowohl|zwischen)\?$/.test(q)) return true;
  if (!/,/.test(answer) && / (?:einer|eines|einem|der|des|dem|den|die) (?:(?:von|in|mit|durch) (?:\p{Lu}\S+ (?:und )?)+)?(?:\p{Ll}+ )*\p{Ll}+en$/u.test(` ${answer}`) && !/ (?:zu|um) /.test(answer) && !verbForm(answer.split(' ')[0])) return true;
  // Eigenschaftswort ohne Hauptwort als Antwort: „die unter anderen“
  return /^(?:der|die|das|den|dem|ein|eine|einen) (?:\p{Ll}+ ?)+$/u.test(answer);
}

/** Fehlt der Aussage nach dem Kürzen das Eigentliche („vertraten die Auffassung“, „erfuhr … erst“)? */
const hollow = (full: string, cut: string) =>
  (full !== cut && /(?:Auffassung|Meinung|Ansicht|These|Idee|Frage|Grundsatz|Theorie|Forderung|Vorstellung|Position|Eindruck|Tatsache|Annahme|erst|nur|auch|so|darauf|davon|dazu|dafür|daran|dadurch)$/.test(cut)) ||
  // ausgelassenes Verb: „… war das Gesetz Gottes, Christus dessen Überbringer“
  (/, /.test(cut) && !/ (?:und|oder|sowie|bzw\.) /.test(cut) && !/, .*\bzu \p{Ll}+n$|\p{Ll}(?:e|er|es|en), \p{Ll}+(?:e|er|es|en) \p{Lu}/u.test(cut) && !/, (?:die|der|das|den|dem|deren|dessen|in|mit|von|zu|wenn|weil|dass|wie|ob|als|was|wo|um|indem|sodass) /.test(cut));

interface Ctx {
  a: Analysis;
  f: Fact;
  add: (d: New) => void;
  weak: boolean;
  st?: Statement;
}

// ---------------------------------------------------------------- Einstieg

/** „Wo befindet die Iris sich?“ → „Wo befindet sich die Iris?“ */
export function reflexive(q: string): string {
  if (!/\?$/.test(q) || !/ sich[ ?]/.test(q)) return q;
  const at = q.search(/(?:^|[.:!?] )W\p{Ll}/u);
  if (at < 0) return q;
  const from = q[at] === 'W' ? at : at + 2;
  const words = q.slice(from, -1).split(' ');
  const verb = words.findIndex((w, i) => i > 0 && i < 4 && (!!verbForm(w) || isAux(w)));
  const pos = words.indexOf('sich');
  // Im Nebensatz oder vor einer Grundform mit „zu“ gehört „sich“ dorthin, wo es steht
  if (verb < 0 || pos <= verb + 1 || words.slice(0, pos).some((w) => /[,:]$/.test(w)) || words.slice(pos).includes('zu')) return q;
  words.splice(pos, 1);
  words.splice(verb + 1, 0, 'sich');
  return `${q.slice(0, from)}${words.join(' ')}?`;
}

const ROBUST = /^(?:zeit|begriff|erklaerung|zahl|luecke|geburt|tod|person)$/;
/** Alle Fragen, die sich zu einer einzelnen Aussage bilden lassen. */
export function draftsOf(a: Analysis, f: Fact): Draft[] {
  useNames(a.names);
  const out: Draft[] = [];
  if (f.foreign) return out;
  const weak = f.resolved === 'person' || !!f.unsure;
  // Lange Schachtelsätze versteht die Zerlegung nicht zuverlässig: dort nur die einfachsten Bauarten
  const long = f.kind === 'satz' ? f.text.split(' ').length : 0;
  // Weiterer Satz zu einem Eintrag („Transformstörung: … Dabei …“): Der Begriff gehört in die Frage
  const lead = f.kind === 'satz' && f.term && !f.dangling ? `${f.term}: ` : '';
  const add = (d: New) => {
    const prompt = reflexive(squeeze(lead + (/^W/.test(d.prompt) || /\?$/.test(d.prompt) ? d.prompt.replace(/(\p{L}) (?:zudem|somit|demnach|daraufhin|unterdessen|allerdings|jedoch|aber|freilich|hingegen|außerdem|doch(?= auch))(?= \p{L})/gu, '$1') : d.prompt)));
    const answer = squeeze(d.answer);
    if (brokenWord(`${prompt} ${answer}`)) return;
    if (long > 24 && !ROBUST.test(d.form)) return;
    if (!answer || answer.length > MAX_ANSWER || prompt.length > MAX_PROMPT || prompt.length < 8 || tangled(prompt, answer)) return;
    out.push({ ...d, prompt, answer, facts: [f], ...(weak || d.weak ? { weak: true } : {}) });
  };
  const c: Ctx = { a, f, add, weak, st: f.statement };
  if (f.kind === 'zeit') timeline(c);
  else if (f.kind === 'eintrag') entry(c);
  else if (f.kind === 'punkt') point(c);
  else if (f.kind === 'zelle') cell(c);
  else {
    lifeDates(c);
    definition(c);
    if (!f.dangling) contrast(c);
    const why = causes(c);
    if (f.dangling) {
      follow(c);
      // „Deshalb berief der König die Generalstände ein“ steht ohne „deshalb“ für sich
      if (f.linked && c.st) {
        objects(c, c.st);
        circumstances(c, c.st);
        subject(c, c.st);
      }
      gap(c);
    } else {
      dates(c, why);
      if (c.st) {
        objects(c, c.st);
        circumstances(c, c.st);
        subject(c, c.st);
        complete(c, c.st);
      }
      gap(c);
    }
    numbers(c);
  }
  return out;
}

// ---------------------------------------------------------------- Einträge, Aufzählungen, Tabellen

function timeline({ f, add }: Ctx) {
  const m = new RegExp(`^(${ANY_YEAR})${DASH}(${ANY_YEAR})$`).exec(f.term!);
  // „1789 (→ Republik)“ steht so nur in Notizen; gefragt wird nach dem Ereignis
  const answer = m ? `${m[1]} bis ${m[2]}` : f.term!;
  const group: Group = m ? 'zeitraum' : new RegExp(`^${DATE}$`).test(answer) ? 'datum' : 'jahr';
  add({ kind: 'jahr', level: m ? 2 : 1, prompt: `Zeittafel: ${cap(f.value!)}`, answer, group, form: 'zeit', rank: 9 });
  add({ kind: 'jahr', level: 2, prompt: `Zeittafel: Was gehört zu ${answer}?`, answer: cap(clean(f.value!)), group: 'ereignis', form: 'ereignis', rank: 6, owner: answer });
}

function entry(c: Ctx) {
  const { f, add, a } = c;
  const term = f.term!;
  const value = f.value!.replace(/, (?:hier|dort|dabei) .*$/, '');
  const head = a.sections.find((s) => s.id === f.section);
  // Notiz mit Pfeil: Was er bedeutet, steht nirgends – gefragt wird nur nach dem, was dahinter steht
  if (f.arrow) {
    const e = clean(value);
    if (e.length <= MAX_ANSWER) add({ kind: 'zusammenhang', level: 1, prompt: `Ergänze: ${term} → …`, answer: cap(e), group: 'punkt', match: 'pfeil', owner: term, form: 'eintrag', rank: 8 });
    return;
  }
  const formula = /^(\S{1,8}) = (.{3,30})$/.exec(value);
  if (formula || f.formula) {
    const right = formula ? formula[2] : value;
    const wrong = formulaTraps(right);
    if (wrong.length >= 2) add({ kind: 'merkmal', level: 2, prompt: formula ? `${term}: Ergänze die Formel ${formula[1]} = …` : `Ergänze die Formel: ${term} = …`, answer: right, group: 'verfahren', owner: term, form: 'formel', rank: 9, wrong });
    return;
  }
  const words = value.split(' ').length;
  // „Energiequelle: Sonnenlicht“
  if (words <= 2 && !/^(?:ein|eine|der|die|das) /i.test(value)) {
    const topic = head && !head.unnamed && key(head.title) !== key(term) ? `${head.title} – ` : '';
    add({ kind: 'merkmal', level: 1, prompt: `${topic}Was gehört zu „${term}“?`, answer: value, group: 'punkt', owner: term, form: 'eintrag', rank: 7 });
    return;
  }
  const c1 = splitClause(value);
  const c0 = c1 && takePhrase(c1.front.split(' '))?.size === c1.front.split(' ').length ? c1 : null;
  const verbFirst = !!verbForm(value.split(' ')[0]) && /^\p{Ll}/u.test(value);
  const short = clean(value);
  // „enthält die Erbinformation und steuert …“: notfalls nur die erste Aussage
  const e = verbFirst || c0 ? (short.length > MAX_ANSWER ? short.replace(/ und \p{Ll}+t .+$/u, '') : short) : shortDefinition(value);
  if (e.length > MAX_ANSWER || e.length < 6) return;
  if (verbFirst || c0) {
    add({ kind: 'begriff', level: 1, prompt: `Was trifft auf „${term}“ zu?`, answer: verbFirst ? e : cap(e), group: verbFirst ? 'praedikat' : 'aussage', ...(verbFirst ? { match: isPlural(value.split(' ')[0]) ? 'pl' : 'sg' } : {}), owner: term, form: 'erklaerung', rank: 9 });
    add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: term, group: 'begriff', owner: term, form: 'begriff', rank: 9 });
  } else {
    add({ kind: 'begriff', level: 1, prompt: `Was bedeutet „${term}“?`, answer: e, group: 'erklaerung', owner: term, form: 'erklaerung', rank: 10 });
    if (e.length >= 12 && !key(e).includes(key(term))) add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: term, group: 'begriff', owner: term, form: 'begriff', rank: 9 });
  }
}

/** „m · a“ → „m / a“, „a / m“, „m + a“: dieselben Größen, falsch verknüpft */
export function formulaTraps(right: string): string[] {
  const m = /^(\S+) ([·*×/:+−-]) (\S+)$/.exec(right.trim());
  if (!m || m[1] === m[3]) return [];
  const [, x, op, y] = m;
  const times = /[*×]/.test(op) ? op : '·';
  const over = op === ':' ? ':' : '/';
  if (/[·*×]/.test(op)) return [`${x} ${over} ${y}`, `${y} ${over} ${x}`, `${x} + ${y}`];
  if (/[/:]/.test(op)) return [`${y} ${over} ${x}`, `${x} ${times} ${y}`, `${x} − ${y}`];
  return [op === '+' ? `${x} − ${y}` : `${x} + ${y}`, `${x} ${times} ${y}`, `${x} ${over} ${y}`];
}

function point({ a, f, add }: Ctx) {
  const g = f.group!;
  if (key(f.plain).includes(key(g))) return;
  const first = !a.facts.some((x) => x.kind === 'punkt' && x.section === f.section && x.group === g && x.order < f.order);
  // Weitere Punkte: Die anderen stehen in der Frage, einer fehlt
  if (!first) {
    const rest = f.siblings!.filter((x) => key(x) !== key(f.plain)).slice(0, 3);
    return add({ kind: 'merkmal', level: 2, prompt: `„${g}“: Neben ${rest.join(', ')} gehört dazu auch …`, answer: f.plain, group: 'punkt', owner: g, avoid: f.siblings, form: 'aufzaehlung', rank: 7 });
  }
  add({ kind: 'merkmal', level: 1, prompt: `Was nennt das Material unter „${g}“?`, answer: f.plain, group: 'punkt', owner: g, avoid: f.siblings, form: 'aufzaehlung', rank: 7 });
}

// Spaltenüberschriften: „Welches Enzym …?“ braucht das Geschlecht. Ist es nicht sicher, fragt die Tabelle neutral.
const HEADS: [RegExp, string][] = [
  [/(?:enzym|hormon|merkmal|jahr|ereignis|beispiel|land|symbol|element|organ|tier|gas|metall|salz|gestein|gebirge|meer|material|werk|gesetz|datum|alter|zeichen|ergebnis|verfahren|gerät|produkt|kennzeichen|vitamin|ziel|problem|mittel|bundesland|teilchen)$/i, 'Welches'],
  [/(?:begriff|name|stoff|ort|vorgang|bestandteil|planet|fluss|berg|nährstoff|rohstoff|bereich|abschnitt|zeitraum|kontinent|vertreter|autor|herrscher|kaiser|könig|staat|wert|grund|baustein|typ|körperteil|lebensraum|laut|indikator|schritt|einfluss|nachteil|vorteil|unterschied)$/i, 'Welcher'],
  [/(?:art|funktion|aufgabe|eigenschaft|zeit|person|wirkung|ursache|folge|hauptstadt|bezeichnung|formel|phase|farbe|säure|base|lauge|stadt|zelle|schicht|gruppe|epoche|größe|einheit|sprache|stelle|rolle|form|pflanze|temperatur|energie|maßnahme|partei|lösung|\p{Ll}(?:ung|heit|keit|schaft|tät|ion))$/iu, 'Welche'],
];
export const which = (noun: string) => (/^\p{Lu}[\p{Ll}-]+$/u.test(noun) ? (HEADS.find(([re]) => re.test(noun))?.[1] ?? '') : '');

function cell({ a, f, add }: Ctx) {
  const t = a.tables.find((x) => x.section === f.section && x.rows.some((r) => r[0] === f.row));
  if (!t) return;
  const j = t.head.indexOf(f.column!);
  const same = t.rows.filter((r) => r[j] === f.value).map((r) => r[0]);
  const others = [...new Set(t.rows.map((r) => r[j]).filter((v) => v && v !== f.value))];
  const what = `${f.column}: ${f.value}`;
  add({ kind: 'merkmal', level: 1, prompt: which(f.column!) ? `${which(f.column!)} ${f.column} gehört zu „${f.row}“?` : `${f.column}: Was gehört zu „${f.row}“?`, answer: f.value!, group: 'zelle', match: `s${j}`, owner: f.row, form: 'tabelle', rank: 8, ...(others.length >= 2 ? { wrong: others } : {}) });
  if (same.length === 1) add({ kind: 'merkmal', level: 2, prompt: `${which(t.head[0]) ? `${which(t.head[0])} ${t.head[0]}` : 'Was'} passt zu „${what}“?`, answer: f.row!, group: 'zelle', match: 's0', owner: f.row, form: 'tabelle-um', rank: 7.5, ...(t.rows.length >= 3 ? { wrong: t.rows.map((r) => r[0]).filter((x) => x !== f.row) } : {}) });
}

// ---------------------------------------------------------------- Erklärungen

function definition({ f, add, weak }: Ctx) {
  const s = f.plain;
  const bare = (t: string) => squeeze(t.replace(/^["']|["']$/g, ''));
  const both = (term: string, expl: string, plural = false, past = false, label = false) => {
    const t = bare(term);
    const e = shortDefinition(expl.replace(/^dass /, ''));
    // „eine seit dem 14. Jahrhundert …“: Beim Kürzen ging das Hauptwort verloren
    if (/^(?:der|die|das|ein|eine|kein|keine) /.test(e) && !takePhrase(e.split(' '))) return;
    // „Attraktiv waren Ideen …“, „Charakteristisch ist …“
    if (/^\p{Lu}\p{Ll}+(?:iv|lich|ig|isch|sam|bar|haft|los|ell|al|ent|ant|end)$/u.test(t) && !/^(?:Metall|Kristall|Kanal|Kapital|Element|Kontinent|Elefant|Dialekt|Honig|Käfig|Pfennig|König|Tribunal|Potenzial|Mineral|Signal|Tisch|Fisch|Motiv|Archiv|Adjektiv|Substantiv|Perfekt|Parlament|Fundament|Pigment|Experiment|Moment|Segment|Testament|Instrument|Dokument|Medikament|Student|Präsident|Quotient|Koeffizient|Gradient|Akzent|Prozent|Hydrant|Konsonant|Diamant|Garant)$/.test(t) && !f.kind.startsWith('ein')) return;
    // „30 bis 70 km dick“, „teilweise zähflüssig“: eine Eigenschaft, keine Erklärung
    if (!takePhrase(e.split(' ')) && !/^(?:wenn|dass) /.test(e)) return;
    if (e.length < 5 || t.length > 44 || VAGUE.test(t) || LISTING.test(t) || PRONOUN.test(t) || ADVERBIAL.test(t)) return;
    const verb = plural ? (past ? 'waren' : 'sind') : past ? 'war' : 'ist';
    const plain = bareTerm(t);
    // „Die Speiche ist ein Knochen“: gekürzte Erklärungen müssen noch etwas aussagen
    add({ kind: 'begriff', level: 1, prompt: label ? `Was bedeutet „${t}“?` : `Was ${verb} ${lowerSubject(t)}?`, answer: e, group: 'erklaerung', owner: t, match: plural ? 'pl' : undefined, form: 'erklaerung', rank: 10, weak });
    if (e.length >= 14 && !key(e).includes(key(plain))) add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: plain, group: 'begriff', owner: t, form: 'begriff', rank: 9.5, weak });
  };

  let m = /^Unter (.{3,50}?) versteht man (.{8,})$/.exec(s);
  if (m) {
    const e = shortDefinition(m[2]);
    const term = bare(m[1]);
    add({ kind: 'begriff', level: 1, prompt: `Was versteht man unter ${term}?`, answer: e, group: 'erklaerung', owner: term, form: 'erklaerung', rank: 10 });
    add({ kind: 'begriff', level: 2, prompt: `Welcher Begriff ist gemeint? ${cap(e)}`, answer: termOf(term), group: 'begriff', owner: term, form: 'begriff', rank: 9.5 });
    return;
  }
  m = /^Als (.{3,44}?) (?:bezeichnet|bezeichnete|nennt|nannte) man (.{8,})$/.exec(s);
  if (m) return both(m[1], m[2].replace(/^den (\p{L}+)en (\p{Lu})/u, 'der $1e $2'), false, false, true);
  if (f.dangling) return;
  m = /^(.{8,90}?),? (?:nennt|nannte|bezeichnet|bezeichnete) man (?:als |auch |daher |deshalb )?(.{3,44})$/.exec(s);
  if (m && TERM.test(bare(m[2]))) {
    const e = trimTail(m[1], 90);
    add({ kind: 'begriff', level: 1, prompt: `Wie nennt man ${lowerFirst(e)}?`, answer: cap(bare(m[2]).replace(/^(?:der|die|das|ein|eine|einen|den) /, '')), group: 'begriff', form: 'begriff', rank: 10 });
    return;
  }
  // „Die Stelle, an der der Sehnerv das Auge verlässt, heißt blinder Fleck“, „… wird Pupille genannt“
  m = /^(?!(?:Dies|Das) h)(.{4,110}?),? (heißt|heißen|hieß|hießen) (?:auch |daher |deshalb )?(.{3,44})$/.exec(s);
  if (m && naming(m[1], m[3])) {
    // „Die Elektronenpaarbindung heißt auch Atombindung“
    if (/^.{4,110}?,? (?:heißt|heißen|hieß|hießen) auch /.test(s)) return add({ kind: 'begriff', level: 1, prompt: `Welcher andere Name steht für „${bareTerm(m[1])}“?`, answer: cap(bareTerm(bare(m[3]))), group: 'begriff', owner: m[1], form: 'begriff', rank: 10 });
    add({ kind: 'begriff', level: 1, prompt: `Wie ${m[2]} ${lowerSubject(m[1])}?`, answer: cap(bareTerm(bare(m[3]))), group: findPeople(m[3]).length ? 'person' : 'begriff', form: 'begriff', rank: 10 });
    return;
  }
  m = /^(?!(?:Dies|Das) w)(.{4,110}?),? (wird|werden|wurde|wurden) (?:auch |daher |deshalb |oft |häufig )?(?:als )?(["(]?\p{Lu}.{2,40}) (genannt|bezeichnet)$/u.exec(s);
  if (m && naming(m[1], m[3])) {
    add({ kind: 'begriff', level: 1, prompt: `Wie ${m[2]} ${lowerSubject(m[1])} ${m[4]}?`, answer: cap(bareTerm(bare(m[3]))), group: findPeople(m[3]).length ? 'person' : 'begriff', form: 'begriff', rank: 10 });
    return;
  }
  // „Ein Beispiel für eine Schwermetallvergiftung ist …“
  m = /^(Ein|Das bekannteste|Ein bekanntes|Ein typisches|Ein wichtiges) Beispiel für (.{3,50}?) (ist|sind|war|waren) (.{3,})$/.exec(s);
  if (m && takeList(m[2].split(' '))?.size === m[2].split(' ').length) {
    add({ kind: 'merkmal', level: 2, prompt: `Was ${m[3].replace('sind', 'ist').replace('waren', 'war')} ${m[1][0].toLowerCase()}${m[1].slice(1)} Beispiel für ${m[2]}?`, answer: shortDefinition(m[4]), group: 'subjekt', owner: m[2], form: 'beispiel', rank: 9.5 });
    return;
  }
  // „Taucht eine Platte unter eine andere ab, spricht man von Subduktion“
  m = /^(.{12,90}), spricht man vo[nm] (?:eine[mr] |der |dem )?(\p{Lu}[\p{L} -]{2,40})$/u.exec(s);
  if (m) {
    const w = m[1].split(' ');
    const main = /^(?:Wenn|Falls)$/.test(w[0]) ? null : unfold(m[1]);
    add({ kind: 'begriff', level: 2, prompt: main ? `${main}. Wie heißt der Fachbegriff dafür?` : `Wie heißt der Fachbegriff, ${lowerFirst(m[1])}?`, answer: m[2], group: 'begriff', form: 'begriff', rank: 10 });
    return;
  }
  const c = splitClause(s);
  if (c && COPULA.test(c.verb) && TERM.test(c.front) && !isAdverbial(c.front) && /^(?:(?:ein|eine|der|die|das|kleine|große|kleinste|besondere|ehemalige|zähe|dünne|dicke|\p{Ll}{3,}(?:e|er|es)) |\p{Lu}[\p{L}-]{4,})/u.test(c.rest)) {
    if (!isPersonName(c.front) && !new RegExp(ANY_YEAR).test(c.front) && !/^\p{Ll}+(?:er|e|es) (?:als|wie)\b/u.test(c.rest)) both(c.front, c.rest.replace(/^also /, ''), /^(?:sind|waren)$/.test(c.verb), /^war/.test(c.verb));
    return;
  }
  m = /^(.{3,44}?) (?:bedeutet|bezeichnet|meint|heißt übersetzt) (.{8,})$/.exec(s);
  if (m && TERM.test(m[1])) add({ kind: 'begriff', level: 1, prompt: `Was bedeutet ${lowerSubject(bare(m[1]))}?`, answer: shortDefinition(m[2].replace(/^,? ?dass /, 'dass ')), group: 'erklaerung', owner: m[1], form: 'erklaerung', rank: 10 });
  // „Der pH-Wert gibt an, wie sauer oder alkalisch eine Lösung ist“
  m = /^(.{3,44}?) (gibt an|geben an|beschreibt|beschreiben|zeigt|zeigen), (.{8,})$/.exec(s);
  if (m && TERM.test(m[1])) {
    const [v, part = ''] = m[2].split(' ');
    add({ kind: 'begriff', level: 1, prompt: `Was ${v} ${lowerSubject(m[1])} ${part}?`, answer: clean(m[3]), group: 'erklaerung', owner: m[1], form: 'erklaerung', rank: 9 });
    if (part === 'an') add({ kind: 'begriff', level: 2, prompt: `Was gibt an, ${m[3]}?`, answer: m[1], group: 'subjekt', owner: m[1], form: 'begriff', rank: 9 });
  }
}
/** Benennt der Satz eine Sache? „Die Öffnung, durch die …“ / „Pupille“ – aber nicht „Er“ / „es“ */
const naming = (what: string, name: string) => {
  const w = what.split(' ');
  const p = takePhrase(w);
  const whole = !!p && (p.size === w.length || /,$/.test(w[p.size - 1]) || /^(?:in|im|an|am|auf|aus|mit|von|vor|zwischen|unter|über|bei|für)$/.test(w[p.size] ?? ''));
  return whole && !vague(what) && !isAdverbial(what) && !DANGLING.test(what.split(',')[0]) && TERM.test(name.replace(/^["']|["']$/g, '').replace(/^(\p{Ll}\p{L}*(?:er|e|es)) (?=\p{Lu})/u, 'der $1 ')) && !/^(?:es|sie|er|also|zu)\b/i.test(name);
};
/** Steht vor dem Namen nichts oder nur ein Titel? */
const plainTitle = (t: string) => !t.trim() || /^(?:(?:Der|Die|Auch|Nur) )?(?:\p{Ll}+(?:e|er) )?(?:\p{Lu}[\p{L}-]+(?:er|in|or|ist|iker|kaiser|könig|Kaiser|König|Papst|Mönch|Zar|Graf|Herzog|Arzt|General|Kanzler|Präsident|Philosoph|Biologe|Geograph|Geologe|Theologe) )?$/u.test(t);
const isPersonName = (front: string) => isSurname(front) || findPeople(front).some((p) => front.endsWith(p.name));

/** Bedingung mit Verb am Anfang auffalten: „Taucht eine Platte … ab“ → „Eine Platte taucht … ab“ */
function unfold(s: string): string | null {
  const w = s.split(' ');
  if (!verbForm(w[0].toLowerCase()) || /^(?:Wenn|Falls)$/.test(w[0])) return null;
  const rest = w.slice(1);
  const size = /^(?:man|es|sie|er)$/.test(rest[0]) ? 1 : (takeList(rest)?.size ?? 0);
  if (!size) return null;
  return cap(squeeze(`${rest.slice(0, size).join(' ')} ${w[0].toLowerCase()} ${rest.slice(size).join(' ')}`));
}

// ---------------------------------------------------------------- Ursache, Folge, Bedingung, Zweck

/** Hauptsatz mit Verb am Anfang („schließt sie die Spaltöffnungen“) als Aussage */
function mainOf(s: string): Statement | null {
  const pro = /^(\p{Ll}+) (man|es|sie|er) (.+)$/u.exec(s);
  if (pro && verbForm(pro[1])) return { front: cap(pro[2]), verb: pro[1], rest: pro[3], plural: isPlural(pro[1]), subject: cap(pro[2]) };
  return toStatement(`Dann ${s}`)?.rest !== undefined ? drop(toStatement(`Dann ${s}`)!, 'dann') : null;
}
const drop = (st: Statement, w: string): Statement => ({ ...st, rest: squeeze(st.rest.replace(new RegExp(`(?:^| )${w}(?= |$)`), ' ')) });
const PAST = (v: string) => !!verbForm(v)?.past || /^(?:war|waren|wurde|wurden|hatte|hatten|konnte|konnten|musste|mussten|wollte|wollten|durfte|durften|sollte|sollten)$/.test(v) || /ten?$/.test(v);

function causes(c: Ctx): boolean {
  const { f, add } = c;
  const s = f.plain;
  const why = (prompt: string, answer: string, group: 'grund' | 'folge', extra: Partial<New> = {}) => add({ kind: 'zusammenhang', level: 2, prompt, answer: cap(clean(answer)), group, form: group, rank: 10, ...extra });
  const main = (t: string) => {
    const short = /^((?:(?:Der|Die|Das|Viele|Manche|Einige|Alle|Unsere) )?\p{Lu}[\p{L}-]+) (\p{Ll}+(?:en|t))((?: .{2,40})?)$/u.exec(t);
    const k = splitClause(t) ?? (short && { front: short[1], verb: short[2], rest: short[3].trim() });
    return k && goodSubject(k.front) && !DANGLING.test(t) ? k : null;
  };
  const q = (word: string, k: { front: string; verb: string; rest: string }) => ask(word, k.verb, k.front, k.rest);
  const open = f.dangling;

  let m = /^(.{12,110}?), (weil|da) (.{8,})$/.exec(s);
  if (m && !open) {
    const k = main(m[1]);
    if (k) {
      why(q('Warum', k), `weil ${m[3]}`, 'grund', { owner: k.front });
      return true;
    }
  }
  m = /^(?:Weil|Da) (.{8,110}?), (\p{Ll}+) (.{6,})$/u.exec(s);
  if (m && !DANGLING.test(m[3]) && verbForm(m[2])) {
    why(`Warum ${m[2]} ${m[3]}?`, `weil ${m[1]}`, 'grund');
    return true;
  }
  m = /^(?:Wegen|Aufgrund|Infolge) (.{6,70})$/.exec(s);
  if (m && !open) {
    const k = splitClause(s);
    if (k && k.rest.length > 6 && !DANGLING.test(k.rest)) {
      why(`Warum ${k.verb} ${k.rest}?`, k.front[0].toLowerCase() + k.front.slice(1), 'grund');
      return true;
    }
  }
  // „Um die Ausgaben zu decken, druckte der Staat Geld“
  m = /^Um (.{4,} zu \p{Ll}+|.{4,}zu\p{Ll}+en), (\p{Ll}+) (.{6,})$/u.exec(s);
  if (m && !open && verbForm(m[2]) && !DANGLING.test(m[3])) {
    why(`Wozu ${m[2]} ${m[3]}?`, `um ${m[1]}`, 'grund', { owner: takePhrase(m[3].split(' '))?.text });
    return true;
  }
  // „Der Boden ist gefroren, deshalb wachsen dort keine Bäume“: Grund und Folge in einem Satz
  m = /^(.{12,100}?)[,;] (?:und )?(deshalb|daher|darum|deswegen|somit|folglich) (\p{Ll}+ .{6,})$/u.exec(s);
  if (m && !open) {
    const cause = toStatement(m[1]);
    const st = toStatement(`Dann ${m[3]}`);
    if (cause && st && !vague(cause.front) && !DANGLING.test(textOf(cause))) {
      const effect = drop(st, 'dann');
      const reason = toSubclause('weil', { ...cause, rest: core(cause.rest) });
      const clear = !DANGLING.test(textOf(effect)) && !vague(effect.front);
      if (reason && clear) why(ask('Warum', effect.verb, effect.front, effect.rest), reason, 'grund', { owner: effect.front });
      why(`${m[1]}. Was ${PAST(effect.verb) ? 'war' : 'ist'} die Folge?`, textOf(effect), 'folge', { owner: cause.front, form: 'folge', rank: 9 });
      return true;
    }
  }
  // „Deshalb …“, „… dadurch …“: Der Grund steht im Satz davor
  const link = /\b(?:Deshalb|Daher|Darum|Aus diesem Grund|Deswegen|Dadurch|Somit|Folglich)\b/i.exec(s) ?? /^Dann\b/.exec(s);
  if (link && f.context) {
    const st = linked(s, link[0]);
    const before = toStatement(f.context);
    if (st && !DANGLING.test(textOf(st).replace(/\b(?:dort|dabei)\b/g, '')) && (!vague(st.front) || st.front === 'Es' || st.front === 'Man')) {
      const effect = textOf(st);
      const reason = before && !vague(before.front) ? toSubclause('weil', { ...before, rest: core(before.rest) }) : null;
      if (reason && reason.length <= MAX_ANSWER) why(ask('Warum', st.verb, st.front, st.rest), reason, 'grund', { owner: st.front, explain: `${f.context}. ${f.text}` });
      const lead = trimTail(f.context, 88);
      if (effect.length <= MAX_ANSWER && !/^(?:sprech|sprich|sprach|nenn|nann|bezeichne)/.test(st.verb)) why(`${lead}. Was ${PAST(st.verb) ? 'war' : 'ist'} die Folge?`, effect, 'folge', { owner: st.front, form: 'folge', rank: 9, explain: `${f.context}. ${f.text}` });
      return true;
    }
  }
  m = /^(.{4,80}?) (führte|führten|führt|führen) (?:(?:schließlich|letztlich|dazu|bald|später|direkt|1\d{3}|auch|im Jahr 1\d{3}) )?(?:zu(?:r|m)?) (.{4,90})$/.exec(s);
  if (m && goodSubject(m[1]) && !DANGLING.test(m[1])) {
    const way = /(?:zur|zum|zu) (?=.{4,90}$)/.exec(s.slice(m[1].length))?.[0] ?? '';
    why(`Wozu ${m[2]} ${lowerSubject(m[1])}?`, `${way.trim()} ${m[3]}`, 'folge', { owner: m[1] });
    return true;
  }
  m = /^(.{4,80}?) (führte|führten|führt|führen) dazu, dass (.{6,90})$/.exec(s);
  if (m && goodSubject(m[1])) {
    why(`Wozu ${m[2]} ${lowerSubject(m[1])}?`, `dass ${m[3]}`, 'folge', { owner: m[1] });
    return true;
  }
  m = /^(.{4,80}?) (löste|lösten|löst|lösen) (.{4,80}) aus$/.exec(s);
  if (m && goodSubject(m[1])) {
    why(`Was ${m[2]} ${lowerSubject(m[1])} aus?`, m[3], 'folge', { owner: m[1] });
    return true;
  }
  m = /^(.{4,80}?) (hatte|hatten|hat|haben) (.{4,90}) zur Folge$/.exec(s);
  if (m && goodSubject(m[1])) {
    why(`Welche Folge ${m[2]} ${lowerSubject(m[1])}?`, m[3], 'folge', { owner: m[1] });
    return true;
  }
  m = /^(.{4,80}?) (verursachte|verursachten|verursacht|verursachen|bewirkte|bewirkten|bewirkt|bewirken) (.{4,90})$/.exec(s);
  if (m && goodSubject(m[1])) {
    why(`Was ${m[2]} ${lowerSubject(m[1])}?`, m[3], 'folge', { owner: m[1] });
    return true;
  }
  // „Ursachen der Revolution waren Hunger, hohe Steuern und Ungleichheit“
  m = /^(?:Wichtige |Weitere |Zentrale |Die |Die wichtigsten )?(Ursachen?|Folgen?|Gründe|Auswirkungen|Ziele|Forderungen|Merkmale|Aufgaben|Bestandteile|Vorteile|Nachteile) (.{3,60}?) (waren|sind|war|ist) (.{6,})$/i.exec(s);
  if (m && !open && !/^(?:dafür|davon|daran)$/.test(m[2])) {
    const items = m[4].split(/, | und | sowie /).map((x) => squeeze(x)).filter((x) => x.length > 2);
    const word = cap(m[1].toLowerCase());
    const ONE: readonly [RegExp, string][] = [[/^Grün/, 'ein Grund'], [/^Ziel/, 'ein Ziel'], [/^Forder/, 'eine Forderung'], [/^Auswirk/, 'eine Auswirkung'], [/^Folge/, 'eine Folge'], [/^Merkm/, 'ein Merkmal'], [/^Aufgab/, 'eine Aufgabe'], [/^Bestand/, 'ein Bestandteil'], [/^Vorteil/, 'ein Vorteil'], [/^Nachteil/, 'ein Nachteil'], [/./, 'eine Ursache']];
    const one = ONE.find(([re]) => re.test(word))![1];
    // „als Ursache nennt das Material“: Weitere Ursachen kann es immer geben, belegt sind nur diese
    for (const it of items.slice(0, 2)) why(`Was nennt das Material als ${one.replace(/^eine? /, '')} ${m[2]}?`, it, 'grund', { match: 'nennt', avoid: items.map((x) => cap(x)), form: `ursache-${key(it)}` });
    return items.length > 0;
  }
  m = /^(.{12,100}?), um (.{8,} zu \p{Ll}+|.{8,}zu\p{Ll}+en)$/u.exec(s);
  if (m && !open) {
    const k = main(m[1]);
    if (k) {
      why(q('Wozu', k), `um ${m[2]}`, 'grund', { owner: k.front });
      return true;
    }
  }
  m = /^(.{12,100}?), indem (.{8,})$/.exec(s);
  if (m && !open) {
    const k = main(m[1]);
    if (k) {
      why(q('Auf welche Weise', k), `indem ${m[2]}`, 'grund', { owner: k.front });
      return true;
    }
  }
  m = /^(.{12,90}?), (?:sodass|so dass) (.{8,})$/.exec(s);
  if (m && !open) {
    why(`${m[1]}. Was ${PAST(splitClause(m[1])?.verb ?? '') ? 'war' : 'ist'} die Folge?`, fromSubclause(m[2]) ?? `dass ${m[2]}`, 'folge', { form: 'folge' });
    return true;
  }
  m = /^(.{12,90}?), damit (.{8,})$/.exec(s);
  if (m && !open) {
    const k = main(m[1]);
    if (k) {
      why(q('Wozu', k), `damit ${m[2]}`, 'grund', { owner: k.front });
      return true;
    }
  }
  // „Je mehr Licht vorhanden ist, desto höher ist die Rate“
  m = /^Je (.{4,60}?), (?:desto|umso) (.{4,60})$/.exec(s);
  if (m) {
    const flip = opposites(m[2]);
    add({ kind: 'zusammenhang', level: 2, prompt: `Je ${m[1]}, …`, answer: `desto ${m[2]}`, group: 'folge', match: 'desto', form: 'je', rank: 10, wrong: [...flip.slice(0, 1), stable(m[2])].filter(Boolean).map((x) => `desto ${x}`.replace(/^desto (desto|die|der|das)/, '$1')) });
    // Umkehrung: „Je weniger Licht …“ – nur anwendbar, wenn beide Seiten einen klaren Gegensatz haben
    const other = opposites(m[1])[0];
    if (other && flip[0]) add({ kind: 'anwendung', level: 3, prompt: `Je ${other}, …`, answer: `desto ${flip[0]}`, group: 'folge', match: 'desto', form: 'umkehrung', rank: 8.5, wrong: [`desto ${m[2]}`, `desto ${stable(m[2])}`], explain: `${strip(f.text)}. Umgekehrt gilt also auch das Gegenteil.` });
    return true;
  }
  // Bedingung: „Wenn der Pflanze Wasser fehlt, schließt sie die Spaltöffnungen“, „Ist es zu kalt, arbeiten …“
  m = /^(?:Wenn|Falls|Sobald) (.{6,90}?), (?:so |dann )?(\p{Ll}+ .{4,})$/u.exec(s);
  if (m && verbForm(m[2].split(' ')[0])) {
    const st = mainOf(m[2]);
    if (st) {
      add({ kind: 'anwendung', level: 2, prompt: `Was geschieht, wenn ${m[1]}?`, answer: cap(clean(textOf(st))), group: 'folge', owner: st.front, form: 'bedingung', rank: 10 });
      return true;
    }
  }
  // Mit „so“ ist klar, wo die Bedingung endet – auch wenn sie selbst einen Nebensatz enthält
  m = /^(\p{Lu}\p{Ll}+ .{6,110}), so (\p{Ll}+ .{4,})$/u.exec(s) ?? /^(\p{Lu}\p{Ll}+ .{6,90}?), (?:so |dann )?(\p{Ll}+ .{4,})$/u.exec(s);
  if (m && verbForm(m[1].split(' ')[0].toLowerCase()) && verbForm(m[2].split(' ')[0]) && !/^spricht man/.test(m[2])) {
    const cond = unfold(m[1]);
    const st = mainOf(m[2]);
    if (cond && st) {
      add({ kind: 'anwendung', level: 2, prompt: `${cond}. Was ist die Folge?`, answer: cap(clean(textOf(st))), group: 'folge', owner: st.front, form: 'bedingung', rank: 10 });
      return true;
    }
  }
  m = /^(.{6,60}?) (entstehen|entsteht|bilden sich|bildet sich),? wenn (.{8,60})$/.exec(s);
  if (m && goodSubject(m[1])) {
    add({ kind: 'zusammenhang', level: 2, prompt: `Wann ${m[2].split(' ')[0]} ${m[2].split(' ')[1] ?? ''} ${lowerSubject(m[1])}?`, answer: `Wenn ${m[3]}`, group: 'grund', owner: m[1], form: 'grund', rank: 9 });
    return true;
  }
  return false;
}
/** „höher ist die Rate“ → „die Rate bleibt gleich“ als dritte Möglichkeit */
const stable = (s: string) => {
  const m = /^\p{Ll}+(?: \p{Ll}+)? (?:ist|sind|wird|werden|steigt|sinkt) (.+)$/u.exec(s);
  return m ? `weniger ändert sich ${m[1]}` : '';
};

/** „Deshalb ist es dort sehr kalt“, „Der Boden erwärmt sich dadurch …“ ohne das Bindewort als Aussage */
function linked(s: string, word: string): Statement | null {
  const c = splitClause(s);
  if (!c) return null;
  if (key(c.front) === key(word)) {
    const es = /^es (.+)$/.exec(c.rest);
    if (es) return { front: 'Es', verb: c.verb, rest: es[1], plural: false, subject: 'Es' };
    const st = toStatement(s);
    return st ? drop(st, word[0].toLowerCase() + word.slice(1)) : null;
  }
  const st = toStatement(s);
  return st ? drop(st, word.toLowerCase()) : null;
}

// ---------------------------------------------------------------- Sätze, die sich auf den vorigen beziehen

/** Die Frage nennt den vorigen Satz mit, damit sie für sich verständlich ist. */
function follow({ f, add }: Ctx) {
  const s = f.plain;
  if (!f.context) return;
  const put = (question: string, answer: string, group: Group, d: Partial<New> = {}) => {
    const lead = trimTail(f.context!, MAX_PROMPT - question.length - 2);
    add({ kind: 'begriff', level: 2, prompt: `${lead}. ${question}`, answer, group, form: 'begriff', rank: 9, explain: `${f.context}. ${f.text}`, ...d });
  };
  let m = /^(Diese[nrsm]? .{3,40}?|Dies|Das) (nennt|nannte|bezeichnet|bezeichnete) man (?:als |auch )?(.{3,44})$/.exec(s);
  if (m) return put(`Wie ${m[2] === 'nannte' ? 'nannte' : 'nennt'} man ${m[1][0].toLowerCase()}${m[1].slice(1)}?`, cap(bareTerm(m[3])), 'begriff', { level: 1, rank: 10 });
  m = /^(Diese[rs]? .{3,40}?|Dies|Das) (?:heißt|heißen) (.{3,44})$/.exec(s);
  if (m) return put(`Wie heißt ${m[1][0].toLowerCase()}${m[1].slice(1)}?`, cap(bareTerm(m[2])), 'begriff', { level: 1, rank: 10 });
  // „Elektronenpaarbindung: … Sie heißt auch Atombindung“
  m = f.term ? /^(?:Sie|Er|Es) (?:heißt|heißen) auch (.{3,44})$/.exec(s) : null;
  if (m) return add({ kind: 'begriff', level: 1, prompt: `Welcher andere Name steht für „${f.term}“?`, answer: cap(bareTerm(m[1])), group: 'begriff', owner: f.term, form: 'begriff', rank: 10, explain: `${f.context}. ${f.text}` });
  // „Das führte zu einer Hungersnot“
  m = /^(?:Dies|Das) (führte|führt) (dazu, dass .{6,}|zu[mr]? .{4,})$/.exec(s);
  if (m) return put(`Wozu ${m[1]} das?`, cap(m[2].replace(/^dazu, /, '')), 'folge', { kind: 'zusammenhang', form: 'folge', rank: 10 });
  m = /^(?:Man spricht (?:dort|hier|dabei|deshalb|daher|dann|auch)|(?:Dort|Hier|Dabei|Deshalb|Daher|Dann) spricht man) (?:auch )?vo[mn] (?:eine[mr] |der |dem )?(\p{Lu}[\p{L} -]{2,40})$/u.exec(s);
  if (m) return put('Welcher Fachbegriff passt dazu?', m[1], 'begriff', { rank: 10 });
  m = /^(Dort|Hier|Dabei|In dieser Zeit|In ihr|In ihm) (gibt|gab|entsteht|entstehen|entstand|entstanden) (?:es )?(.{4,})$/.exec(s);
  if (m) {
    const es = /^(?:gibt|gab)$/.test(m[2]) ? 'es ' : '';
    return put(`Was ${es ? m[2] : (singular(m[2]) ?? m[2])} ${es}${m[1][0].toLowerCase()}${m[1].slice(1)}?`, clean(m[3]), 'ergaenzung', { kind: 'merkmal', form: 'objekt', rank: 8 });
  }
  // „Darunter liegt der Erdmantel“
  m = /^(Darunter|Darüber|Daneben|Dahinter|Davor|Darin) (liegt|liegen|lag|lagen|befindet sich|befinden sich|folgt|folgen) (.{4,})$/.exec(s);
  if (m && takeList(m[3].split(' '))?.size === m[3].split(' ').length) return put(`Was ${m[2].replace('liegen', 'liegt').replace('befinden', 'befindet').replace('folgen', 'folgt').replace('lagen', 'lag')} ${m[1].toLowerCase()}?`, cap(m[3]), 'subjekt', { kind: 'merkmal', form: 'subjekt', rank: 8, owner: m[3] });
  m = /^Es (entsteht|entstehen|entstand|bildet sich|bilden sich) (.{4,})$/.exec(s);
  if (m) return put(`Was ${m[1].replace('entstehen', 'entsteht').replace('bilden', 'bildet')} dabei?`, clean(m[2]), 'ergaenzung', { kind: 'zusammenhang', form: 'folge', rank: 9 });
  m = /^(Ursache|Grund|Auslöser|Voraussetzung) (?:dafür|hierfür) (?:ist|sind|war|waren) (.{4,})$/.exec(s);
  if (m) return put(`Was ist ${m[1] === 'Grund' || m[1] === 'Auslöser' ? 'der' : 'die'} ${m[1]} dafür?`, clean(m[2]), 'grund', { kind: 'zusammenhang', form: 'grund', rank: 10 });
  m = /^(.{3,50}?) (wollte|wollten|will|wollen) damit (.{8,})$/.exec(s);
  if (m && goodSubject(m[1])) return put(`Was ${m[2]} ${lowerSubject(m[1])} damit erreichen?`, m[3].length > MAX_ANSWER ? m[3].replace(/ und .+$/, '') : m[3], 'ergaenzung', { kind: 'zusammenhang', match: 'tun', form: 'grund', rank: 9 });
  // „Dabei wird Sauerstoff frei“
  if (/\bdabei\b/i.test(s)) {
    const c = splitClause(s);
    const st = c?.front === 'Dabei' && /^es /.test(c.rest) ? { front: 'Es', verb: c.verb, rest: c.rest.slice(3) } : linked(s, 'dabei');
    const t = st && squeeze(`${st.front} ${st.verb} ${core(st.rest)}`);
    if (t && !DANGLING.test(t) && t.length <= MAX_ANSWER) put(`Was ${st && PAST(st.verb) ? 'geschah' : 'geschieht'} dabei?`, cap(t), 'folge', { kind: 'zusammenhang', form: 'folge', rank: 9 });
  }
}

// ---------------------------------------------------------------- Zeit, Personen, Orte

function lifeDates({ f, add }: Ctx) {
  for (const p of findPeople(f.text)) {
    const tail = f.text.slice(p.at + p.name.length);
    const m = new RegExp(`^\\s?\\((?:geb(?:oren|\\.)? |\\*\\s?)?(?:\\d{1,2}\\. (?:${MONTHS}) )?(${ANY_YEAR})[^)]{0,30}?(?:–|-|—|bis|†|gest(?:orben|\\.))\\s?(?:\\d{1,2}\\. (?:${MONTHS}) )?(${ANY_YEAR})[^)]{0,30}\\)`).exec(tail);
    if (!m) continue;
    add({ kind: 'jahr', level: 1, prompt: `Wann wurde ${p.name} geboren?`, answer: m[1], group: 'jahr', form: 'geburt', rank: 4 });
    add({ kind: 'jahr', level: 2, prompt: `In welchem Jahr starb ${p.name}?`, answer: m[2], group: 'jahr', form: 'tod', rank: 3 });
  }
}

const WHEN_WORD: Record<When['type'], string> = { jahr: 'In welchem Jahr', datum: 'Wann', zeitraum: 'Von wann bis wann' };

function dates({ f, add, weak }: Ctx, why: boolean) {
  const main = f.statement ? textOf({ ...f.statement, rest: coreOf(f.statement.verb, f.statement.rest) }) : core(f.plain);
  const st = splitClause(main);
  const short = core(f.plain);
  const raw = splitClause(short);
  if (!st || !raw) return;
  // „ließ der Mönch …, einer der bekanntesten, Ablassbriefe verkaufen“: Nach dem Schnitt fehlt das zweite Verb
  if (short !== f.plain && (isAux(raw.verb) || /^(?:ließ|ließen|lässt|lassen)$/.test(raw.verb)) && !COPULA.test(raw.verb) && !/\p{Ll}+(?:en|n|t)$/u.test(short)) return;
  const people = findPeople(main);
  const explains = COPULA.test(st.verb) && /^(?:der|die|das|ein|eine) /.test(st.rest);
  // ursprünglicher Satzbau, sonst mit vorangestelltem Subjekt
  const c = raw;
  const when = findTime(`${c.front} ${c.verb} ${c.rest}`);
  const bad = DANGLING.test(main);

  // „Rosenbergs Werk von 1935 hieß …“: Das Jahr gehört zum Hauptwort. Zwei Jahre in einem Satz sind zu viel.
  const attached = when && new RegExp(`\\p{Lu}\\p{L}+ (?:von|vom|aus|bis) (?:dem Jahr |zum Jahr |Jahr |(?:${MONTHS}) )?${when.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(`${c.front} ${c.verb} ${c.rest}`);
  const second = when && when.type === 'jahr' && new RegExp(`(?:^| )(?:und|oder) .*\\b1\\d{3}\\b`).test(c.rest.replace(when.text, ''));
  // „für die Unterzeichnung des Abkommens 1918 angefeindet“: Das Jahr datiert nur das Hauptwort davor
  const loose = when && new RegExp(`(?:^| )(?:des|der|dem|den|vom|zum|zur|im|am|die|das) (?:\\p{Ll}+ )*\\p{Lu}[\\p{L}-]+ ${when.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(c.rest) && /^\d/.test(when.text) && !(isAdverbial(c.front) && c.rest.indexOf(when.text) <= (takePhrase(c.rest.split(' '))?.text.length ?? 0) + 1);
  if (when && !bad && !explains && !attached && !second && !loose && !/(?:^| )bis (?:zum Jahr )?$/.test(`${c.front} ${c.verb} ${c.rest}`.slice(0, when.at))) {
    const inFront = when.at < c.front.length;
    const askTime = (word: string, answer: string, level: Level, group: Group, rank: number) => {
      const d = { kind: 'jahr' as const, level, answer, group, form: 'zeit', rank };
      if (inFront) {
        const more = squeeze(c.front.replace(when.text, ''));
        if (!more || /^(?:im|in|am|an|seit|ab|um|vom|von)$/i.test(more)) add({ ...d, prompt: `${word} ${c.verb} ${c.rest}?` });
        else if (goodSubject(more)) add({ ...d, prompt: ask(word, c.verb, more, c.rest) });
      } else if (goodSubject(c.front) && !isAdverbial(c.front)) {
        const at = c.rest.indexOf(when.text);
        if (at >= 0) add({ ...d, prompt: `${squeeze(`${word} ${c.verb} ${lowerSubject(c.front)} ${removeAt(c.rest, at, when.text.length)}`)}?` });
      }
    };
    const since = /^(?:seit|ab)\b/i.test(when.text);
    const rough = /^(?:um|etwa|ungefähr|gegen|rund) /i.test(when.text);
    if (when.type === 'datum') {
      askTime(WHEN_WORD.jahr, when.year, 1, 'jahr', 9);
      askTime('An welchem Tag', when.answer, 3, 'datum', 5);
    } else if (when.type === 'zeitraum') askTime(WHEN_WORD.zeitraum, when.answer, 2, 'zeitraum', 9);
    else askTime(since ? 'Seit welchem Jahr' : rough ? 'Um welches Jahr' : WHEN_WORD.jahr, when.year, /Chr/.test(when.year) ? 2 : 1, 'jahr', 9);
  }

  // „Karl Marx und Friedrich Engels forderten …“
  const both = people.length >= 2 && st.front === `${people[0].name} und ${people[1].name}` && singular(st.verb);
  if (both && !DANGLING.test(st.rest)) add({ kind: 'person', level: 1, prompt: `Wer ${both} ${core(st.rest)}?`, answer: st.front, group: 'person', form: 'person', rank: 9 });
  const found = people.find((p) => p.at <= 24 && st.front.endsWith(p.name));
  // „Das Ziel Karls V.“, „Rosenbergs Werk“: Der Name ist dort nicht das Subjekt
  const lead = found && plainTitle(st.front.slice(0, found.at)) && !/^\p{L}+s(?: |$)/u.test(found.name.replace(/^(?:Thomas|James|Charles|Hans|Johannes|Nikolaus|Klaus|Andreas|Markus|Lukas|Matthias|Louis|Francis|Jacques|Niels|Moses|Julius|Augustus|Justus|Aristoteles|Sokrates|Archimedes)/, '')) ? found : undefined;
  if (lead && !/(?:en|ten|aren|sind|haben|werden)$/.test(st.verb) && !DANGLING.test(st.rest)) {
    const titled = st.front.slice(0, lead.at);
    const role = COPULA.test(st.verb) && /^(?:der|die|das|ein|eine)\b/.test(st.rest);
    if (st.rest.length > 8) add({ kind: 'person', level: 1, prompt: `Wer ${st.verb} ${st.rest}?`, answer: lead.name, group: 'person', form: 'person', rank: 9, weak: weak || /\bseine[nmrs]?\b/.test(st.rest) });
    if (role && !titled) add({ kind: 'person', level: 1, prompt: `Wer ${st.verb} ${lead.name}?`, answer: shortDefinition(st.rest), group: 'rolle', owner: lead.name, form: 'erklaerung', rank: 8.5 });
  } else {
    const by = people.find((p) => /\b(?:von|unter|durch) (?:(?:den|dem|der) )?(?:\p{Lu}\p{L}+ )?$/u.test(main.slice(0, p.at)) && p.at > st.front.length && !/(?:ung|tion|schaft|heit|keit|[Tt]od|[Ss]turz|[Ww]ahl|[Rr]ede|[Ll]ehre|[Tt]ochter|[Ss]ohn|[Ff]rau|[Ii]dee|[Ww]erk|[Bb]uch) von (?:(?:den|dem|der) )?(?:\p{Lu}\p{L}+ )?$/u.test(main.slice(0, p.at)) && plainTitle(/(?:\p{Lu}\p{L}+ )?$/u.exec(main.slice(0, p.at))![0]));
    if (by && /^(?:wurde|wurden|war|waren|wird|werden)$/.test(st.verb) && !bad && goodSubject(st.front)) {
      const m = /\b(von|unter|durch) (?:(?:den|dem|der) )?(?:\p{Lu}\p{L}+ )?$/u.exec(main.slice(0, by.at))!;
      const start = m.index - (st.front.length + st.verb.length + 2);
      const word = m[1] === 'von' ? 'Von wem' : m[1] === 'unter' ? 'Unter wem' : 'Durch wen';
      if (start >= 0) add({ kind: 'person', level: 1, prompt: `${squeeze(`${word} ${st.verb} ${lowerSubject(st.front)} ${removeAt(st.rest, start, m[0].length + by.name.length)}`)}?`, answer: by.name, group: 'person', form: 'person', rank: 8 });
    }
  }

  const joined = `${c.front} ${c.verb} ${c.rest}`;
  const place = findPlace(joined);
  const bound = place && /(?:Schlacht|Frieden|Vertrag|Kongress|Attentat|Sturm|Angriff|Krieg|Aufstand|Universität|Regierung|Bürger|König|Kaiser) $/.test(joined.slice(0, place.at));
  if (place && !bad && !why && !explains && !bound && toStatement(core(f.plain)) && !/(?:^| )hinzu(?: |$)/i.test(joined)) {
    const word = /^nach/i.test(place.text) ? 'Wohin' : 'Wo';
    const inFront = place.at < c.front.length;
    const more = inFront ? squeeze(c.front.replace(place.text, '')) : '';
    const d = { kind: 'ort' as const, level: 1 as const, answer: place.place, group: 'ort' as const, form: 'ort', rank: 7 };
    if (inFront && !more) add({ ...d, prompt: `${word} ${c.verb} ${c.rest}?` });
    else if (!inFront && goodSubject(c.front) && (!isAdverbial(c.front) || c.front === when?.text)) {
      const at = c.rest.indexOf(place.text);
      const left = at >= 0 ? removeAt(c.rest, at, place.text.length) : '';
      const timeOnly = when && when.at === 0 && c.front === when.text;
      if (left.length > 3) add({ ...d, prompt: timeOnly ? `${word} ${c.verb} ${left} (${when.answer})?` : `${squeeze(`${word} ${c.verb} ${lowerSubject(c.front)} ${left}`)}?` });
    }
  }
}

const UNIT = 'Prozent|%|Millionen|Milliarden|Tausend|Kilometern?|km|Metern?|Zentimetern?|cm|mm|m|Jahren?|Tagen?|Monaten?|Wochen|Stunden|Minuten|Sekunden|Litern?|Menschen|Soldaten|Einwohnern?|Staaten|Ländern?|Tonnen|Kilogramm|kg|Gramm|g|Arten|Knochen|Grad|°C|Chromosomen|Tote|Mitgliedern?|Abgeordneten?|Stände|Teile|Volt|Ampere|Euro|Mark|Mal';
const NUMBER = new RegExp(`(?:^| )(\\d{1,3}(?:[. ]\\d{3})+|\\d+(?:,\\d+)?)( bis (?:zu )?(?:\\d{1,3}(?:[. ]\\d{3})+|\\d+(?:,\\d+)?))? ?(${UNIT})(?=[\\s,.;)]|$)`);

/** Zahlen als Lücke: „Rund ___ Millionen Menschen starben …“ */
function numbers({ f, add }: Ctx) {
  const main = core(f.plain);
  if (f.dangling && !f.context) return;
  const m = NUMBER.exec(main);
  if (!m || (/^(?:1\d{3}|20\d{2})$/.test(m[1]) && /^(?:Menschen|Jahre)/.test(m[3]))) return;
  const answer = `${m[1]}${m[2] ?? ''}`;
  const text = `${main.replace(answer, '___')}.`;
  // zwei Zahlen im selben Satz: Die andere bleibt stehen, das ist in Ordnung
  if (vague(splitClause(main)?.front ?? 'Er')) return;
  add({ kind: 'zahl', level: 2, prompt: f.dangling ? `${f.context}. ${text}` : text, answer, group: 'zahl', match: m[3], form: 'zahl', rank: 8 });
}

// ---------------------------------------------------------------- Aufbau des Satzes

/** führende Umstandsangaben: „1712“, „täglich“, „zusätzlich“, „meist“ */
function leading(words: string[]): number {
  let i = 0;
  while (i < words.length && (/^(?:täglich|jährlich|zusätzlich|meist|meistens|oft|häufig|auch|bereits|erst|schon|heute|damals|später|früher|zunächst|zuerst|dann|vor allem|hauptsächlich|vorwiegend|insgesamt|ebenfalls|noch|dauerhaft|besonders|direkt|schließlich|nur|rund|etwa|also|so|ständig)$/.test(words[i]) || /^1\d{3}$|^20\d{2}$/.test(words[i]))) i++;
  // „vor allem“
  if (words[i] === 'vor' && words[i + 1] === 'allem') i += 2;
  // „im Jahr 1712“
  if (/^(?:im|in)$/.test(words[i]) && /^Jahr$/.test(words[i + 1] ?? '') && /^\d{4}$/.test(words[i + 2] ?? '')) i += 3;
  // „rund 2 Liter“ gehört zum Objekt
  while (i > 0 && /^(?:rund|etwa|nur|auch)$/.test(words[i - 1])) i--;
  return i;
}

/**
 * „Was bestimmt die Iris?“ kann nach beidem fragen: was sie bestimmt und wovon sie bestimmt wird. Eindeutig ist die
 * Frage nur, wenn das Subjekt an der Form zu erkennen ist („der Muskel“, Mehrzahl), ein Mensch handelt oder das Verb nur
 * eine Richtung zulässt („Was enthält das Blut?“).
 */
const ONE_WAY = /^(?:enth[aä]lt|enthielt|besitzt|besaß|umfasst|umfasste|produziert|produzierte|erzeugt|erzeugte|benötigt|benötigte|braucht|brauchte|betreibt|speichert|speicherte|transportiert|transportierte|nimmt|nahm|gibt|gab|erhält|erhielt|bekam|verlor|gewann|forderte|fordert|verbraucht|liefert|lieferte|verlangte|verkauft|verkaufte|baute|gründete|scheidet|filtert|spaltet|zerlegt|beinhaltet|leistet|leistete|importiert|exportiert|atmet|frisst|bietet|bot|besetzte|eroberte|plante|versprach|führte|wollte)$/;
export function twoWays(st: Statement): boolean {
  if (st.plural || ONE_WAY.test(st.verb) || isPerson(st.front) || ACTORS.test(st.front.split(' ')[1] ?? '')) return false;
  return !/^(?:Der|Ein \p{Ll}+er|Dieser|Jeder|Kein \p{Ll}+er)$/u.test(/^(?:Ein|Kein) /.test(st.front) ? st.front.split(' ').slice(0, 2).join(' ') : st.front.split(' ')[0]);
}

/** abgetrennte Vorsilbe am Satzende: „gibt Enzyme … ab“ */
function particle(st: Statement, rest: string): [string, string] {
  const m = /^(.+) (\p{Ll}+)$/u.exec(rest);
  if (m && PARTICLES.has(m[2]) && !isAux(st.verb) && !/^(?:von|bis|nach|mit|zu)$/.test(m[1].split(' ').pop()!)) return [m[1], m[2]];
  return [rest, ''];
}

const NO_OBJECT = /^(?:ist|sind|war|waren|wird|werden|wurde|wurden|heißt|heißen|hieß|bleibt|bleiben|blieb|gehört|gehören|gehörte|gehörten|dauert|dauerte|dauern|kostet|wiegt|gilt|gelten|galt|galten|folgt|folgte|folgten|entsteht|entstehen|entstand|fuhr|fährt|kann|können|konnte|konnten|muss|müssen|musste|mussten|soll|sollen|darf|dürfen|will|wollte|wollten|hat|haben|hatte|hatten|fehlt|wuchs|wächst|starb|gleicht|ähnelt|dient|dienen|fallen|fiel|fielen|liegt|liegen|lag|lagen|steigt|sinkt|nennt|nennen|nimmt|nehmen|macht|machen)$/;

/** „Was enthält der Magensaft?“, „Woraus besteht die Zellwand?“, „Was mussten die Bauern tun?“ */
function objects(c: Ctx, st: Statement) {
  const { add } = c;
  if (!goodSubject(st.front) || DANGLING.test(st.rest)) return;
  const subj = lowerSubject(st.front);
  const full = core(st.rest);
  // „vertraten die Auffassung, dass …“: Ohne den Nebensatz sagt die Antwort nichts aus
  if (hollow(st.rest, full)) return;
  // „erlaubte den Fürsten, den Glauben zu bestimmen“: Gefragt wäre nach „wem“, nicht nach „was“
  if (/, (?!um |ohne |statt |anstatt )(?:.* )?(?:zu \p{Ll}+n|\p{Ll}+zu\p{Ll}+en)\.?$/u.test(st.rest)) return;
  const [rest, part] = particle(st, full);

  let m = /^(?:vor allem |hauptsächlich |überwiegend |meist )?aus (.{3,})$/.exec(rest);
  if (m && /^(?:besteht|bestehen|bestand|bestanden|entsteht|entstehen|stammt|stammen|gewinnt|bildet)/.test(st.verb)) {
    add({ kind: 'merkmal', level: 1, prompt: `Woraus ${st.verb} ${subj}?`, answer: clean(`aus ${m[1]}`), group: 'ergaenzung', match: 'aus', owner: st.front, form: 'objekt', rank: 9 });
    return;
  }
  m = /^(zu[mr]?) (.{3,})$/.exec(rest);
  if (m && /^(?:gehört|gehören|gehörte|gehörten|dient|dienen|diente|dienten)$/.test(st.verb)) {
    if (/^gehör/.test(st.verb)) add({ kind: 'merkmal', level: 1, prompt: `${isPerson(st.front) ? 'Wer' : 'Was'} ${singular(st.verb)} ${m[1]} ${m[2]}?`, answer: st.front, group: 'subjekt', owner: m[2], form: 'subjekt', rank: 8.5 });
    else add({ kind: 'merkmal', level: 1, prompt: `Wozu ${st.verb} ${subj}?`, answer: clean(`${m[1]} ${m[2]}`), group: 'ergaenzung', match: 'zu', owner: st.front, form: 'objekt', rank: 9 });
    return;
  }
  m = /^von (.{3,})$/.exec(rest);
  if (m && ((part === 'ab' && /^h[äi]ng/.test(st.verb)) || /^ernähr/.test(st.verb))) add({ kind: 'zusammenhang', level: 1, prompt: `Wovon ${st.verb} ${subj} ${part}?`, answer: clean(`von ${m[1]}`), group: 'ergaenzung', match: 'von', owner: st.front, form: 'objekt', rank: 9 });

  // „mussten Abgaben leisten“: Was mussten die Bauern tun?
  if (/^(?:muss|müssen|musste|mussten|darf|dürfen|durfte|durften|wollte|wollten|will|wollen)$/.test(st.verb) && /\p{Ll}+(?:en|ern|eln)$/u.test(full) && !isNegated(full)) {
    // „Was mussten viele Betriebe tun? – schließen“ prüft nichts
    if (!full.includes(' ')) return;
    add({ kind: 'merkmal', level: 1, prompt: `Was ${st.verb} ${subj} tun?`, answer: clean(full), group: 'ergaenzung', match: 'tun', owner: st.front, form: 'objekt', rank: 8 });
    return;
  }
  if (NO_OBJECT.test(st.verb) || isNegated(rest) || / (?:und|oder) \p{Ll}+(?:t|en|te|ten) /u.test(` ${rest} `)) return;
  const words = rest.split(' ');
  if (words[0] === 'sich') return;
  const at = leading(words);
  const list = takeList(words.slice(at));
  if (!list || /^(?:dem|der|des|einer|einem|eines|beide|jeder|allen|vielen|beiden|einigen|diesen)$/i.test(list.first.det) || findPeople(words.slice(at).join(' ')).some((p) => p.at < 12)) return;
  // Umstände gehören in die Frage („… in kleinere Bruchstücke“), Beifügungen zur Antwort („die Nachfrage nach Eisen“)
  const tail = words.slice(at + list.size);
  const apart = tail.length > 0 && (/^(?:durch|auf|davor|täglich|jährlich|ins|zu|zum|zur|als|bis|unter|gegen|während)$/.test(tail[0]) || (tail[0] === 'in' && /^(?:den|die|das|eine|einen|\p{Ll}+e)$/u.test(tail[1] ?? '')) || /^\p{Ll}+$/u.test(tail[tail.length - 1]));
  const answer = apart ? list.text : clean(words.slice(at).join(' '));
  // „den Aufstieg der NSDAP | zu einer bedeutenden Kraft“: Der Rest gehört noch zum Hauptwort
  // „Was mussten viele Betriebe tun? schließen“ und „Was gewannen …? immer mehr Stimmen“
  if (/^(?:mehr|weniger|größer|kleiner|öfter|wieder|weiter)\b/.test(answer) && words[at - 1] === 'immer') return;
  if (apart && (list.text.split(' ').length > 5 || /(?:stieg|gang|kehr|nahme|tritt|spruch|ung|tion)(?: |$)/.test(list.text)) && /^(?:zu|zum|zur|als|auf|in|gegen)$/.test(tail[0])) return;
  const open = twoWays(st);
  const before = words.slice(0, at).join(' ');
  const after = squeeze(`${apart ? tail.join(' ') : ''} ${part}`);
  add({ kind: 'merkmal', level: 1, prompt: open ? squeeze(`${st.front} ${st.verb} ${before} ${after ? `___ ${after}.` : '…'}`) : `${squeeze(`Was ${st.verb} ${subj} ${before} ${after}`)}?`, answer, group: 'ergaenzung', match: 'objekt', owner: st.front, form: 'objekt', rank: 8.5 });
}

const NO_PLACE = /^(?:Regel|Folge|Fall|Zeit|Jahre?n?|Jahrhunderts?|Monate?n?|Stunden?|Lage|Art|Weise|Form|Teile?|Wirklichkeit|Gegensatz|Verbindung|Bezug|Stufen|Schritte?n?|Sommer|Winter|Frühjahr|Herbst|Nacht|Tag|Mitte|Ende|Anfang|Beginn|Laufe|Vergleich|Grund|Hinsicht|Prozess|Bewegung|Gefahr|Kraft|Dienst|Krieg|Menge|Ernte|Kontakt|Zustand|Zusammenhang|Alter|Abständen|Stände|Kindesalter|Interesse|Zentrum|Vordergrund|Mittelpunkt|Hand|Händen|Besitz|Rahmen|Sinne?|Spitze|Seite|Gang|Umlauf|Stelle|Rolle|Anspruch|Verlauf|Rückgang|Verdacht)$/;
const PLACE_VERB = /^(?:liegt|liegen|lag|lagen|befindet|befinden|befand|findet|finden|fand|fanden|lebt|leben|lebte|lebten|entsteht|entstehen|entstand|entstanden|wächst|wachsen|wuchs|läuft|laufen|wird|werden|wurde|wurden|arbeitet|arbeiten|arbeiteten|kommt|kommen|kam|sitzt|sitzen|steht|stehen|stand|beginnt|begann|speichert|gibt|gab|bildet)$/;

/** „Wo findet die Fotosynthese statt?“, „Wodurch wird die Nahrung zerkleinert?“ */
function circumstances(c: Ctx, st: Statement) {
  const { add } = c;
  if (!goodSubject(st.front) || DANGLING.test(st.rest)) return;
  const subj = lowerSubject(st.front);
  const rest = core(st.rest);
  const words = rest.split(' ');
  const cut = (i: number, n: number) => squeeze([...words.slice(0, i), ...words.slice(i + n)].join(' '));

  const by = words.findIndex((w) => w === 'durch');
  // „von der Duldung durch Parteien“, „durch die Annexion Südfrankreichs“: gehört zum Hauptwort davor oder geht weiter
  const noun = by > 0 && /(?:ung|tion|nahme|kehr|schaft|sion)$/.test(words[by - 1]);
  if (by >= 0 && !noun && !COPULA.test(st.verb)) {
    const np = takeList(words.slice(by + 1));
    if (np && !/^\p{Lu}/u.test(words[by + 1 + np.size] ?? '')) {
      const left = cut(by, np.size + 1);
      const answer = `durch ${np.text}`;
      if (left && !/^(?:und|den|die)$/.test(left)) add({ kind: 'zusammenhang', level: 2, prompt: `Wodurch ${st.verb} ${subj} ${left}?`, answer, group: 'umstand', match: 'durch', owner: st.front, form: 'umstand', rank: 8.8 });
      else if (!left) add({ kind: 'zusammenhang', level: 2, prompt: `Wodurch ${st.verb} ${subj}?`, answer, group: 'umstand', match: 'durch', owner: st.front, form: 'umstand', rank: 8.8 });
    }
  }
  if (!PLACE_VERB.test(st.verb) || findPlace(` ${rest} `)) return;
  for (let i = 0; i < words.length; i++) {
    const p = words[i];
    if (!/^(?:im|in|am|an|auf|zwischen|unter|bei|beim|vor|hinter|über|neben)$/.test(p) || (i > 0 && /^\p{Lu}/u.test(words[i - 1]) && i > 1 && !isAux(st.verb))) continue;
    const np = takePhrase(words.slice(i + 1));
    if (!np || NO_PLACE.test(np.head) || /(?:teile|hälften|gruppen|arten|schritten|formen)$/i.test(np.head) || /^(?:die|das|einen|ein|eine|zwei|drei|vier|fünf|sechs|sieben|acht|zehn|zwölf|mehrere|verschiedene|viele|einige)$/.test(np.det) || /\d/.test(np.text)) continue;
    // „in den Dünndarm“ (wohin) und „in den Chloroplasten“ (wo) unterscheidet hier nur das Verb
    if (np.det === 'den' && /^(?:gibt|kommt|kam|gab)$/.test(st.verb)) continue;
    let n = np.size + 1;
    if (p === 'zwischen' && words[i + n] === 'und') n += 1 + (takePhrase(words.slice(i + n + 1))?.size ?? 0);
    const left = cut(i, n);
    if (/(?:^| )(?:und|oder)$/.test(left)) continue;
    // Passiv ohne Partizip oder leeres „wird“ ergibt keine Frage
    if (/^(?:wird|werden|wurde|wurden)$/.test(st.verb) && !words.some((w) => isParticiple(w) || w === 'frei')) continue;
    add({ kind: 'ort', level: 1, prompt: `Wo ${st.verb} ${subj}${left ? ` ${left}` : ''}?`, answer: words.slice(i, i + n).join(' ').replace(/,$/, ''), group: 'umstand', match: 'wo', owner: st.front, form: 'umstand', rank: 8.6 });
    break;
  }
}

/** „Was macht den Bissen gleitfähig?“ */
function subject(c: Ctx, st: Statement) {
  const { add } = c;
  const front = st.front;
  if (!goodSubject(front) || TOO_WIDE.test(front) || LISTING.test(front) || isPersonName(front) || DANGLING.test(st.rest) || /^(?:Auch|Nur|Kein|Keine|Beide|Etwa|Rund|Fast|Sein|Seine|Ihr|Ihre) /.test(front)) return;
  const verb = singular(st.verb);
  const rest = core(st.rest);
  if (hollow(st.rest, rest)) return;
  if (!verb || rest.length < 5 || /^(?:folgt|folgte|sich)$/.test(verb) || /\b(?:ihre[nmrs]?|seine[nmrs]?)\b/.test(rest)) return;
  if (COPULA.test(st.verb) && /^(?:ein|eine|der|die|das|\p{Lu})/u.test(rest)) return;
  // „Was war rechtlich gesehen Vereine?“
  if (COPULA.test(st.verb) && isPlural(st.verb) && /^(?:\p{Ll}+ )*\p{Lu}[\p{L}-]+$/u.test(rest) && !/ (?:in|im|an|am|auf|aus|bei|beim|mit|von|vom|zu|zum|zur|für|gegen|über|unter|vor|nach|durch) (?:\p{Ll}+ )*\p{Lu}[\p{L}-]+$/u.test(` ${rest}`)) return;
  const wer = isPerson(front) || ACTORS.test(takePhrase(front.split(' '))?.head ?? '') || (/^\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}.-]*)*$/u.test(front) && !PLACES.has(front) && HUMAN.test(st.verb));
  // „Was hatte das Ende zur Folge?“, „Was enthält das Enzym?“: Wer hier Subjekt ist, verrät die Frage nicht
  const next = rest.split(' ').slice(leading(rest.split(' ')));
  const object = takeList(next);
  // „Wer besaß das Land?“ ist eindeutig: „Wer“ fragt immer nach dem Handelnden
  if (!wer && object && !isAux(st.verb) && !COPULA.test(st.verb) && /^(?:die|das|eine|ein|)$/.test(object.first.det) && !/ (?:und|sowie|oder) |,/.test(object.text) && !/^\p{Ll}/u.test(object.first.det ? '' : next[0])) return;
  if (/^(?:hatte|hat)$/.test(verb) && / zur Folge$/.test(rest)) return;
  // zweites Mehrzahlverb im Rest („… und stehen am Anfang“) passt nicht zur Einzahl
  if (st.plural && / und \p{Ll}+en /u.test(` ${rest} `)) return;
  add({ kind: 'merkmal', level: 1, prompt: `${wer ? 'Wer' : 'Was'} ${verb} ${rest}?`, answer: front, group: 'subjekt', match: wer ? 'wer' : undefined, owner: front, form: 'subjekt', rank: stems(rest).size < 2 ? 4 : st.rest.length > 60 ? 5 : 7 });
}

/** Aussage fertigstellen: „Der Magen …“ → „ist ein muskulöser Hohlraum“ */
function complete(c: Ctx, st: Statement) {
  const { add } = c;
  if (!goodSubject(st.front) || TOO_WIDE.test(st.front) || LISTING.test(st.front) || DANGLING.test(st.rest) || isPerson(st.front) || /^(?:Auch|Nur|Kein|Keine|Sein|Seine|Ihr|Ihre|Ein weiterer|Eine weitere|Ein solcher|Eine solche) /.test(st.front)) return;
  // Nur die ersten Worte einer langen Aussage zu nennen, wäre ungenau
  if (coreOf(st.verb, st.rest) !== st.rest && st.rest.length > 90) return;
  const answer = predicate(st);
  if (!answer) return;
  add({ kind: 'merkmal', level: 2, prompt: `${st.front} …`, answer, group: 'praedikat', match: st.plural ? 'pl' : 'sg', owner: st.front, form: 'ergaenzen', rank: 6 });
}
/** Satzaussage, kurz genug für eine Antwort */
export function predicate(st: Statement): string | null {
  if (hollow(st.rest, coreOf(st.verb, st.rest))) return null;
  const t = squeeze(`${st.verb} ${coreOf(st.verb, st.rest)}`);
  // „wird vom Rhonetal“, „kann sich“: Das zweite Verb ist beim Kürzen verloren gegangen
  if (/^(?:wird|werden|wurde|wurden|kann|können|muss|müssen|soll|sollen|darf|dürfen|konnte|konnten|musste|mussten|hat|haben|hatte|hatten) (?:vo[nm]|durch|in|im|an|am|auf|aus|mit|bei|sich|zu[mr]?|für) /.test(t) && !/ (?:\p{Ll}+(?:en|t|n|ig|lich|isch|sam|bar))$/u.test(t)) return null;
  return t.length <= MAX_ANSWER && t.includes(' ') ? t : null;
}

const DATIVE_SG = /^(?:im|am|zum|vom|beim|dem|einem)$/;
/** gleiche Endung („Anionen“ / „Kationen“) macht einen Ablenker glaubwürdig */
const alike = (x: string, y: string) => {
  let n = 0;
  while (n < Math.min(x.length, y.length) && x[x.length - 1 - n].toLowerCase() === y[y.length - 1 - n].toLowerCase()) n++;
  return n >= 3 ? n * 2 : 0;
};

/** „In den Tropen gibt es keine Jahreszeiten, sondern ein Tageszeitenklima“: Gefragt ist, was stattdessen stimmt */
function contrast({ f, add }: Ctx) {
  const m = /^(.{8,120}, sondern) (.{3,70})$/.exec(f.plain);
  if (!m || !/\b(?:kein|keine|keinen|keinem|keiner|nicht)\b/.test(m[1]) || /\bnicht nur\b/.test(m[1]) || DANGLING.test(m[1]) || vague(m[1]) || /[,;]/.test(m[2])) return;
  add({ kind: 'merkmal', level: 2, prompt: `${m[1]} …`, answer: m[2], group: 'ergaenzung', owner: splitClause(m[1])?.front, form: 'ergaenzen', rank: 8 });
}

const context0 = (f: Fact) => !!f.dangling && !!f.context;
/** Lücke für ein Fachwort – nur, wenn sonst nichts passt. Eingesetzt werden nur Wörter, die grammatisch hineinpassen. */
function gap({ a, f, add }: Ctx) {
  const s = core(f.plain);
  if (!splitClause(s) || s.length > 105 || (!context0(f) && s.length < 28) || (!toStatement(s) && !f.dangling) || hollow(f.plain, s)) return;
  const context = f.dangling ? f.context : '';
  if (f.dangling && !context) return;
  if (!context && (DANGLING.test(s) || vague(s))) return;
  const list = [...s.matchAll(/(?:(?:^|\s)(der|die|das|den|dem|des|ein|eine|einen|einem|einer|im|am|zum|zur|vom|beim)\s(?:\p{Ll}+(?:e|en|er|es)\s)?)?(\p{Lu}[\p{L}-]{4,})(?![\p{L}-])/giu)].filter((m) => /^\p{Lu}/u.test(m[2]) && m.index! > 0 && !PERSONS.test(m[2]) && !a.names.has(m[2]) && !FIRST_NAMES.has(m[2]) && !/^(?:Jahre?n?|Beispiel|Prozent|Millionen|Liter|Meter|Stand|Mittelalter|Menschen)/.test(m[2]) && !key(context ?? '').includes(key(m[2])) && ((a.terms.get(m[2]) ?? 0) >= 2 || f.weight >= 2 || !!context || s.length <= 60));
  const value = (w: string) => (a.terms.get(w) ?? 0) * 3 + w.length;
  for (const m of list.sort((x, y) => value(y[2]) - value(x[2])).slice(0, 2)) {
    const [word, det] = [m[2], (m[1] ?? '').toLowerCase()];
    // Nach „mit“, „aus“, „von“ … steht das Wort gebeugt; ohne Artikel ist nicht zu sehen, ob ein anderes ebenso passt
    const before = s.slice(0, m.index! + m[0].length - word.length);
    const bent = !det && /(?:^|\s)(?:mit|von|aus|bei|zu|nach|seit|außer|in|an|auf|unter|über|vor|zwischen|neben)(?:\s\p{Ll}+en)?\s$/iu.test(before);
    const same = DATIVE_SG.test(det) ? DATIVE_SG : null;
    const mine = a.number.get(word);
    const fits = [...a.dets]
      .filter(([w, seen]) => w !== word && w.length > 3 && (bent ? seen.has('dativ') : same ? [...seen].some((d) => same.test(d)) : seen.has(det)) && w.slice(-1) === word.slice(-1) && !key(s).includes(key(w)) && !PERSONS.test(w) && !related(w, word))
      // Einzahl neben Mehrzahl verrät die Lösung schon durch die Grammatik
      .filter(([w]) => (!mine || !a.number.get(w) ? !!det && det !== 'die' && det !== 'den' : mine === a.number.get(w)) && nounClass(w) === nounClass(word))
      .map(([w]) => w);
    if (fits.length < 2 || /^(?:Folge|Regel|Lage|Rahmen|Bezug|Grunde|Reihe|Linie|Hinsicht|Weise|Anfang|Ende|Mitte)$/.test(word)) continue;
    const at = m.index! + m[0].length - word.length;
    add({ kind: 'luecke', level: 2, prompt: `${context ? `${context}. ` : ''}${s.slice(0, at)}___${s.slice(at + word.length)}.`, answer: word, group: 'begriff', match: 'luecke', form: 'luecke', rank: 3, owner: word, wrong: fits.sort((x, y) => value(y) + alike(y, word) - value(x) - alike(x, word)).slice(0, 4) });
    return;
  }
}

// ---------------------------------------------------------------- Fragen über mehrere Aussagen

const sentenceOf = (f: Fact): string | null => {
  if (f.foreign || f.dangling || f.unsure || f.resolved === 'person' || (f.kind === 'satz' && f.text.split(' ').length > 24)) return null;
  if (f.kind === 'zelle' && f.value && f.row) return null;
  if (f.kind === 'satz' && !f.statement) return f.plain.length <= MAX_ANSWER && f.plain.length >= 20 && splitClause(f.plain) && !vague(f.plain) && !DANGLING.test(f.plain) && !/[,:"]/.test(f.plain) ? f.plain : null;
  if (f.kind !== 'satz' || !f.statement || vague(f.statement.front) || DANGLING.test(f.statement.rest)) return null;
  if (hollow(f.statement.rest, coreOf(f.statement.verb, f.statement.rest)) || /^(?:Ein|Das) (?:\p{Ll}+ )?Beispiel /u.test(f.plain)) return null;
  const t = textOf({ ...f.statement, rest: coreOf(f.statement.verb, f.statement.rest) });
  return t.length <= MAX_ANSWER && t.length >= 12 ? t : null;
};

/** Vergleichen, Beurteilen, Ordnen: Fragen, die mehrere Aussagen verbinden */
export function composites(a: Analysis, subject?: SubjectId): Draft[] {
  useNames(a.names);
  const out: Draft[] = [];
  const add = (d: New, facts: Fact[]) => {
    const prompt = squeeze(d.prompt);
    if (d.answer.length <= MAX_ANSWER && prompt.length <= MAX_PROMPT) out.push({ ...d, prompt, facts });
  };
  for (const sec of a.sections) {
    const facts = a.facts.filter((f) => f.section === sec.id);
    const about = !sec.unnamed && sec.title.length <= 48 ? ` zum Thema „${sec.title.replace(/[?!.]$/, '')}“` : '';
    const good = facts.map((f) => ({ f, t: sentenceOf(f) })).filter((x): x is { f: Fact; t: string } => !!x.t);
    judge(a, good, about, add);
    compare(a, facts, good, add);
    lists(a, facts, add);
    causesListed(a, facts, add, subject);
  }
  order(a, add);
  steps(a, add);
  thresholds(a, add);
  return out;
}

type Put = (d: New, facts: Fact[]) => void;
type Good = { f: Fact; t: string };

/** Aussagen über Ereignisse und Handelnde: dort ergibt ein anderes Subjekt selten Sinn */
const EVENT = /\b(?:dauert\p{L}*|begann\p{L}*|begonnen|endet\p{L}*|hingerichtet|gegründet|krön\p{L}*|gekrönt|unterzeichn\p{L}*|unterschrieben|beschloss\p{L}*|beschlossen|erklär\p{L}*|stürm\p{L}*|rüst\p{L}*|kämpf\p{L}*|trat\p{L}*|dankt\p{L}*|starb\p{L}*|führte\p{L}*|veränder\p{L}*|eröffnet\p{L}*)\b/u;
/** falsche Fassungen einer Aussage */
function twisted(a: Analysis, x: Good, others: readonly Good[]): string[] {
  const fits = (t: string) => t.length <= MAX_ANSWER && !(x.f.statement && mayBeTrue(a, x.f.statement.front, t, x.f));
  const out = opposites(x.t).filter(fits);
  for (const y of others) {
    if (y === x || !x.f.statement || !y.f.statement || x.f.statement.plural !== y.f.statement.plural) continue;
    if (related(x.f.statement.front, y.f.statement.front) || nounClass(x.f.statement.front) !== nounClass(y.f.statement.front)) continue;
    // „Kinder lebten in Mietskasernen“ stimmt womöglich genauso: Bei Menschen und Mengen wird nicht getauscht
 // Vertauscht wird nur, was der Text selbst nebeneinanderstellt („Stäbchen und Zapfen“) oder was offensichtlich ein
    // Gegenstück ist – bei allem anderen könnte die Aussage auch so stimmen
    if (!counterpart(x.f.statement.front, y.f.statement.front) && !coordinated(a, x.f.statement.front, y.f.statement.front)) continue;
    if (/^(?:Auch|Nur|Selbst|Sogar) /.test(y.f.statement.front) || /^(?:Auch|Nur|Selbst|Sogar) /.test(x.f.statement.front) || nounClass(x.f.statement.front) === 'mensch' || TOO_WIDE.test(y.f.statement.front) || TOO_WIDE.test(x.f.statement.front) || isPersonName(y.f.statement.front)) continue;
    const rest = coreOf(x.f.statement.verb, x.f.statement.rest);
    // Erklärungen („war ein Gefängnis in Paris“) und Datiertes passen nur zu einem echten Gegenstück, sonst wird es albern
    const special = (COPULA.test(x.f.statement.verb) && /(?:^| )(?:der|die|das|ein|eine) (?:\p{Ll}+ )*\p{Lu}\S*$/u.test(rest)) || (COPULA.test(x.f.statement.verb) && /^(?:der|die|das|ein|eine) /.test(rest)) || new RegExp(ANY_YEAR).test(rest) || EVENT.test(`${x.f.statement.verb} ${rest}`);
    if (special && !counterpart(x.f.statement.front, y.f.statement.front)) continue;
    if (isPersonName(x.f.statement.front)) continue;
    if (mayBeTrue(a, y.f.statement.front, rest, x.f)) continue;
    // „Der Magensaft enthält …“ mit dem Magen als Subjekt würde sich selbst verraten
    if (stems(rest).has(headStem(y.f.statement.front))) continue;
    const t = squeeze(`${y.f.statement.front} ${x.f.statement.verb} ${rest}`);
    if (t.length <= MAX_ANSWER) out.push(t);
  }
  return [...out, ...wrongNumbers(x.t, hash(x.t)).filter(fits)];
}

/** Nennt das Material beides in einem Atemzug: „Stäbchen und Zapfen“, „Zellkern, Mitochondrien und Vakuole“? */
export function coordinated(a: Analysis, x: string, y: string): boolean {
  const [p, q] = [headStem(x), headStem(y)];
  if (!p || !q || p === q) return false;
  return (a.index.get(p) ?? []).some((f) => {
    if (!f.stems.has(q)) return false;
    if (f.kind === 'punkt') return false;
    const w = f.plain.split(' ');
    const at = (h: string) => w.findIndex((t) => /^\p{Lu}/u.test(t) && headStem(t) === h);
    const [i, j] = [at(p), at(q)].sort((m, n) => m - n);
    return i >= 0 && j > i && j - i <= 6 && w.slice(i, j).some((t) => /,$|^(?:und|sowie|oder)$/.test(t)) && w.slice(i + 1, j).every((t) => /^(?:und|sowie|oder|der|die|das|den)$|^\p{Lu}/u.test(t));
  }) || a.facts.some((f) => f.kind === 'punkt' && headStem(f.plain) === p && f.siblings!.some((s) => headStem(s) === q));
}

function judge(a: Analysis, good: readonly Good[], about: string, add: Put) {
  if (good.length < 3) return;
  good.forEach((x, i) => {
    if (isNegated(x.t) && opposites(x.t).length === 0) return;
    const others = good.filter((y) => y !== x);
    const own = twisted(a, x, good);
    // zwei falsche Fassungen, möglichst aus verschiedenen Sätzen
    const alt = [...others.slice(i), ...others.slice(0, i)].slice(0, 4).map((o) => twisted(a, o, good)[0]);
    const wrong = [own[0], ...alt.slice(0, 2), own[1], ...alt.slice(2)].filter((t): t is string => !!t);
    if (wrong.length >= 2) add({ kind: 'aussage', level: 3, prompt: `Welche Aussage${about} ist richtig?`, answer: x.t, group: 'aussage', form: 'richtig', rank: 6.5, wrong }, [x.f]);
    const lie = own[0];
    if (lie && others.length >= 2) {
      const truths = [others[i % others.length], others[(i + 1) % others.length], others[(i + 2) % others.length]].filter((v, k, all) => all.indexOf(v) === k);
      add({ kind: 'aussage', level: 3, prompt: `Welche Aussage${about} ist falsch?`, answer: lie, group: 'aussage', form: 'falsch', rank: 6.6, wrong: truths.map((y) => y.t), explain: `Richtig wäre: ${strip(x.f.text)}.` }, [x.f]);
    }
  });
}

/** Zwei Dinge, die das Material einander gegenüberstellt: „Pflanzenzellen“ / „Tierzellen“, „Säuren“ / „Laugen“ */
export function counterpart(x: string, y: string): boolean {
  const [p, q] = [headStem(x), headStem(y)];
  if (!p || !q || p === q) return p === q && !!p && !related(x, y);
  if (opposites(` ${bareTerm(x)} `).some((o) => key(o) === key(bareTerm(y)))) return true;
  let n = 0;
  while (n < Math.min(p.length, q.length) && p[p.length - 1 - n] === q[q.length - 1 - n]) n++;
  const shared = p.slice(p.length - n);
  // Gemeinsames Grundwort („-zelle“, „-versicherung“), nicht bloß dieselbe Endung („-erung“)
  return n >= 4 && n < p.length && n < q.length && !/^.{0,4}(?:ung|tion|ismu|schaft|keit|heit|these)$/.test(shared);
}

function compare(a: Analysis, facts: readonly Fact[], good: readonly Good[], add: Put) {
  const pairs: [Good, Good][] = [];
  for (const x of good) for (const y of good) if (x.f.statement && y.f.statement && x.f.order < y.f.order && x.f.statement!.plural === y.f.statement!.plural && counterpart(x.f.statement!.front, y.f.statement!.front)) pairs.push([x, y]);
  for (const [x, y] of pairs.slice(0, 6)) {
    const [A, B] = [x.f.statement!, y.f.statement!];
    const swap1 = squeeze(`${B.front} ${A.verb} ${coreOf(A.verb, A.rest)}`);
    const swap2 = squeeze(`${A.front} ${B.verb} ${coreOf(B.verb, B.rest)}`);
    const ok1 = !mayBeTrue(a, B.front, core(A.rest), x.f);
    const ok2 = !mayBeTrue(a, A.front, core(B.rest), y.f);
    if (!ok1 || !ok2 || swap1.length > MAX_ANSWER || swap2.length > MAX_ANSWER) continue;
    const names = `${lowerSubject(A.front)} und ${lowerSubject(B.front)}`;
    add({ kind: 'vergleich', level: 3, prompt: `Vergleiche ${names.replace(/\bder (?=\p{Lu}|\p{Ll}+e )/gu, 'den ')}: Welche Aussage stimmt?`, answer: x.t, group: 'aussage', form: 'vergleich', rank: 9, wrong: [swap1, swap2], explain: `${strip(x.f.text)}. ${x.f.text === y.f.text ? '' : `${strip(y.f.text)}.`}`.trim() }, [x.f, y.f]);
  }
  // „Beide besitzen einen Zellkern …“
  for (const f of facts) {
    const m = /^Beide (besitzen|haben|enthalten|bestehen aus|brauchen|gehören zu[mr]?) (.{4,})$/.exec(f.plain);
    const two = f.context && /(\p{Lu}[\p{L}-]+) und (\p{Lu}[\p{L}-]+)/u.exec(f.context);
    if (m && two) add({ kind: 'vergleich', level: 3, prompt: `Was haben ${two[1]} und ${two[2]} gemeinsam?`, answer: cap(clean(`${m[1]} ${m[2]}`)).replace(/^(?:Besitzen|Haben) (.)/, (_, x: string) => x.toUpperCase()), group: 'ergaenzung', match: 'objekt', form: 'gemeinsam', rank: 10, explain: `${f.context}. ${f.text}` }, [f]);
  }
}

/** „Was nennt das Material nicht unter …?“ – fragt mehrere Punkte einer Aufzählung auf einmal ab */
// „Gehört nicht zu Organe“ wäre strittig, wenn das Blatt nur einige aufzählt – was im Material steht, ist eindeutig
function lists(a: Analysis, facts: readonly Fact[], add: Put) {
  const groups = new Map<string, Fact[]>();
  for (const f of facts) if (f.kind === 'punkt') groups.set(f.group!, [...(groups.get(f.group!) ?? []), f]);
  for (const [name, items] of groups) {
    if (items.length < 2) continue;
    // Steht die Aufzählung unter der Überschrift des Abschnitts, gehören auch die anderen Punkte des Blatts dazu
    const wide = a.sections.some((s) => s.id === items[0].section && (key(s.title) === key(name) || related(s.title, name)));
    const foreign = a.facts.find((f) => f.kind === 'punkt' && f.group !== name && !(f.section === items[0].section && (wide || related(f.group!, name))) && !items.some((i) => key(i.plain) === key(f.plain)) && f.plain.length <= MAX_ANSWER);
    if (foreign) add({ kind: 'merkmal', level: 2, prompt: `Was nennt das Material nicht unter „${name}“?`, answer: foreign.plain, group: 'punkt', form: 'nicht', rank: 7.5, wrong: items.map((i) => i.plain).slice(0, 4), explain: `Zu „${name}“ gehören: ${items.map((i) => i.plain).join(', ')}.` }, items);
  }
}

/** „Ursachen der Revolution waren …“: Was nennt das Material nicht? Das ist sicher, auch wenn es weitere Ursachen gab. */
function causesListed(a: Analysis, facts: readonly Fact[], add: Put, subject?: SubjectId) {
  for (const f of facts) {
    const m = /^(?:Wichtige |Weitere |Zentrale |Die |Die wichtigsten )?(Ursache|Folge|Grund|Gründe|Auswirkung|Ziel|Forderung|Merkmal|Aufgabe|Vorteil|Nachteil)(?:en|n|e)? (.{3,60}?) (?:waren|sind) (.{6,})$/.exec(f.plain);
    if (!m || f.dangling) continue;
    const items = m[3].split(/, | und | sowie /).map((x) => cap(squeeze(x))).filter((x) => x.length > 2 && x.length <= MAX_ANSWER);
    if (items.length < 2) continue;
    const own = a.facts
      .filter((x) => x !== f && x.statement && !x.dangling && !x.unsure && x.statement.front.length <= 40 && !vague(x.statement.front) && !isPerson(x.statement.front) && !PLACES.has(x.statement.front) && !TOO_WIDE.test(x.statement.front) && !LISTING.test(x.statement.front) && !stems(x.statement.front).has(headStem(m[2])) && ![...stems(x.statement.front)].some((s) => f.stems.has(s)))
      .map((x) => x.statement!.front)
      // Gleichartiges, sonst fällt es auf: neben „Hunger“ und „Krieg“ kein Gegenstand
      .find((x) => takePhrase(x.split(' ')) && !related(x, m[2]) && items.some((i) => nounClass(i) === nounClass(x) && nounClass(x) !== 'ding'));
    const word = m[1] === 'Gründe' ? 'Grund' : m[1];
    // sonst etwas Übliches aus dem Fach, das im Material nirgends vorkommt
    const other = effects(subject).find((t) => ![...stems(t)].some((x) => a.index.has(x)));
    const foreign = own ?? (other && !/^eine? /i.test(items[0]) ? cap(other.replace(/^eine? /, '')) : other && cap(other));
    if (foreign) add({ kind: 'zusammenhang', level: 2, prompt: `Was nennt das Material nicht als ${word} ${m[2]}?`, answer: foreign, group: 'punkt', form: 'nicht', rank: 8.5, wrong: items.slice(0, 4), explain: `${strip(f.text)}.` }, [f]);
  }
}

/** Nummerierte Abläufe: Was kommt zuerst, was folgt worauf? */
function steps(a: Analysis, add: Put) {
  const chains = new Map<string, Fact[]>();
  for (const f of a.facts) if (f.chain && !f.dangling && !f.unsure && !f.foreign) chains.set(`${f.section}|${f.chain}`, [...(chains.get(`${f.section}|${f.chain}`) ?? []), f]);
  for (const list of chains.values()) {
    const t = list.map((f) => cap(strip(f.plain)));
    // Nur lückenlos: Fehlt ein Schritt, wäre „folgt direkt“ falsch
    if (list.length < 3 || list.some((f, i) => f.step !== i + 1) || t.some((x) => x.length > MAX_ANSWER) || new Set(t.map(key)).size < t.length) continue;
    const name = list[0].chain!;
    const explain = t.map((x, i) => `${i + 1}. ${x}`).join(' · ');
    const put = (prompt: string, right: number, wrong: number[], facts: Fact[]) => add({ kind: 'ablauf', level: right ? 3 : 2, prompt, answer: t[right], group: 'aussage', form: 'reihenfolge', rank: 9, wrong: wrong.map((i) => t[i]), explain }, facts);
    const all = t.map((_, i) => i);
    put(`„${name}“: Was kommt zuerst?`, 0, all.slice(1, 4), [list[0]]);
    // „Mund“ zu nennen genügt, ein ganzer Satz steht in Anführungszeichen
    if (t.length >= 4) for (let i = 1; i < t.length - 1; i += 2) put(`„${name}“: Was folgt direkt auf „${t[i]}“?`, i + 1, all.filter((x) => x !== i && x !== i + 1).sort((x, y) => Math.abs(x - i) - Math.abs(y - i)).slice(0, 3), [list[i + 1], list[i]]);
  }
}

/** Reihenfolge datierter Ereignisse */
function order(a: Analysis, add: Put) {
  const dated: { f: Fact; year: number; t: string }[] = [];
  for (const f of a.facts) {
    if (f.dangling || f.unsure) continue;
    if (f.kind === 'zeit') {
      const y = Number(/\d{1,4}/.exec(f.term!)?.[0]) * (/v\. Chr/.test(f.term!) ? -1 : 1);
      if (YEARISH.test(f.term!) && Number.isFinite(y) && f.value!.length <= MAX_ANSWER) dated.push({ f, year: y, t: cap(f.value!) });
      continue;
    }
    const st = f.statement;
    const when = st && findTime(st.rest);
    if (!st || !when || when.type === 'zeitraum' || vague(st.front)) continue;
    const t = squeeze(`${st.front} ${st.verb} ${core(st.rest.replace(when.text, ''))}`);
    const y = Number(/\d{4}/.exec(when.year)?.[0] ?? NaN);
    if (Number.isFinite(y) && t.length <= MAX_ANSWER && t.split(' ').length > 2 && !/\d{4}/.test(t) && !COPULA.test(st.verb)) dated.push({ f, year: y, t });
  }
  for (let i = 0; i + 2 < dated.length; i += 3) {
    const three = dated.slice(i, i + 3);
    if (new Set(three.map((x) => x.year)).size < 3) continue;
    const sorted = [...three].sort((x, y) => x.year - y.year);
    const first = i % 2 === 0;
    const right = first ? sorted[0] : sorted[2];
    add({ kind: 'ablauf', level: 3, prompt: `Was geschah ${first ? 'zuerst' : 'zuletzt'}?`, answer: right.t, group: 'aussage', form: 'reihenfolge', rank: 8, wrong: three.filter((x) => x !== right).map((x) => x.t), explain: sorted.map((x) => `${Math.abs(x.year)}${x.year < 0 ? ' v. Chr.' : ''}: ${x.t}`).join(' · ') }, three.map((x) => x.f));
  }
}

/** Grenzwerte anwenden: „Lösungen mit einem pH-Wert unter 7 sind sauer“ → „pH-Wert 3 …?“ */
function thresholds(a: Analysis, add: Put) {
  const rules = a.facts.flatMap((f) => {
    const m = /^(\p{Lu}[\p{L}-]+) mit (?:einem|einer) (\p{L}[\p{L}-]+) (unter|über|ab|bis) (\d+) (sind|gelten als|heißen) (.{3,40})$/u.exec(f.plain);
    return m ? [{ f, what: m[1], of: m[2], dir: m[3], n: Number(m[4]), verb: m[5], is: m[6] }] : [];
  });
  for (const r of rules) {
    const twin = rules.find((x) => x !== r && x.what === r.what && x.of === r.of && x.is !== r.is);
    if (!twin) continue;
    const value = /unter|bis/.test(r.dir) ? Math.max(0, Math.round(r.n * 0.4)) : Math.round(r.n * 1.4);
    if (value === r.n) continue;
    add({ kind: 'anwendung', level: 3, prompt: `Gemessen wird: ${r.of} ${value}. Was trifft zu?`, answer: `${r.what} mit diesem Wert ${r.verb} ${r.is}`, group: 'aussage', form: 'anwenden', rank: 9.5, wrong: [`${r.what} mit diesem Wert ${r.verb} ${twin.is}`, `Der Wert ${value} liegt genau an der Grenze`], explain: `${strip(r.f.text)}.` }, [r.f]);
  }
}

export { accusative, noParens, YEAR };
