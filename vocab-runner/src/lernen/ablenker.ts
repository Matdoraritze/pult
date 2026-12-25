// Falsche Antworten: gleichartig, aus demselben Stoff – und nachweislich falsch. Quellen in dieser Reihenfolge:
// dieselbe Aussage ins Gegenteil verkehrt, vergleichbare Angaben aus dem Material, Begriffe desselben Fachs.
import type { CardKind } from './material';
import { toPurpose, toSubclause } from './bau';
import { stem, stems, words, key, keyOf, type Analysis, type Fact } from './inhalte';
import { hash } from './gliederung';
import { findVerb, MONTHS } from './satz';
import { isAux, verbForm } from './verben';
import { dative, effects, opposites, siblings, termPool } from './vorrat';
import { ACTORS, PERSONS } from './namen';
import { PERSON_POOL, PERSON_ROLES, PLACE_POOL } from './woerter';
import type { Level, SubjectId } from './typen';

/** Art der Antwort: Nur Gleichartiges taugt als falsche Antwort. */
export type Group = 'jahr' | 'zeitraum' | 'datum' | 'zahl' | 'person' | 'ort' | 'begriff' | 'erklaerung' | 'rolle' | 'grund' | 'folge' | 'subjekt' | 'praedikat' | 'ergaenzung' | 'umstand' | 'ereignis' | 'punkt' | 'zelle' | 'aussage' | 'verfahren';

export interface Draft {
  kind: CardKind;
  level: Level;
  prompt: string;
  answer: string;
  group: Group;
  /** Aussagen, die diese Frage abfragt (die erste ist die Fundstelle) */
  facts: Fact[];
  /** wovon die Rede ist: Was darauf auch zutrifft, darf nicht als falsch erscheinen */
  owner?: string;
  /** Mehrzahl, gemeinsames Verb, Tabellenspalte …: muss bei Ablenkern übereinstimmen */
  match?: string;
  /** fertige falsche Antworten (Vertauschungen) */
  wrong?: string[];
  /** Antworten, die ebenfalls stimmen würden */
  avoid?: string[];
  weak?: boolean;
  /** Begründung, falls der Ursprungssatz allein nicht reicht */
  explain?: string;
  /** Bauart der Frage – für Abwechslung */
  form: string;
  /** Güte der Bauart */
  rank: number;
}

export interface Option {
  text: string;
  group: Group;
  owner: string;
  fact: Fact;
  match?: string;
}

export const shuffled = <T>(a: readonly T[], seed: number): T[] => {
  const out = [...a];
  let h = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const nounStems = (s: string) => (s.match(/\p{Lu}[\p{L}-]{2,}|\d+(?:[.,]\d+)*/gu) ?? []).map(stem);
/** Hauptwort eines Satzglieds: letztes großgeschriebenes Wort vor einem Genitiv oder Verhältniswort */
export function headStem(owner: string): string {
  const part = owner.split(/ (?:des|der|von|mit|in|im|aus|bei|für|an|am|und|wie|unter|über|zwischen) /)[0];
  const list = part.match(/\p{Lu}[\p{L}-]{2,}/gu) ?? owner.match(/\p{Lu}[\p{L}-]{2,}/gu) ?? [];
  // „Die Zelle“: Der Artikel ist kein Hauptwort
  const real = list.filter((w) => !/^(?:Der|Die|Das|Den|Dem|Ein|Eine|Alle|Viele|Auch|Nur|Etwa|Reines?|Diese[rs]?|Kein|Keine)$/.test(w));
  return real.length ? stem(real[real.length - 1]) : '';
}

/** Gehören zwei Dinge zusammen (Ober- und Unterbegriff, Teil und Ganzes)? Dann gilt für beide oft dasselbe. */
export function related(a: string, b: string): boolean {
  const [x, y] = [headStem(a), headStem(b)];
  if (!x || !y) return key(a) === key(b);
  if (x === y) {
    // „der äußere Kern“ und „der innere Kern“ sind verschieden, „Säuren“ und „konzentrierte Säuren“ nicht
    const [ax, bx] = [adjectives(a), adjectives(b)];
    if (!ax || !bx || ax === bx) return true;
    // „der äußere“ / „der innere“, „der erste“ / „der zweite“, „unter 7“ / „über 7“
    const ordinal = /^(?:erst|zweit|dritt|viert|funft|\D*\d)/;
    return !(opposite(a, b) || (ordinal.test(ax) && ordinal.test(bx)));
  }
  // „Magen“ und „Magenwand“, „Säure“ und „Salzsäure“
  return (x.length > 3 && (y.endsWith(x) || y.startsWith(x))) || (y.length > 3 && (x.endsWith(y) || x.startsWith(y)));
}
/** Unterscheiden sich zwei Satzglieder nur durch einen Gegensatz? */
const opposite = (a: string, b: string) => opposites(` ${a} `).some((o) => key(o) === key(b));
const adjectives = (s: string) => {
  const w = words(s).filter((t) => !/^(?:der|die|das|ein|eine|den|dem)$/i.test(t));
  const at = w.findIndex((t, i) => /^\p{Lu}/u.test(t) && (i > 0 || !/(?:e|er|es|en)$/.test(t) || w.length === 1));
  return w.slice(0, Math.max(0, at)).map(fold).concat(/\d/.test(s) ? [s.match(/(?:über|unter)? ?\d+/)?.[0] ?? ''] : []).join(' ');
};
const fold = (s: string) => stem(s);

/** Aussagen über eine Sache oder ihre Ober- und Unterbegriffe („Natronlauge“ → auch alles über „Laugen“) */
const kin = new WeakMap<Analysis, Map<string, Fact[]>>();
function about(a: Analysis, head: string): readonly Fact[] {
  let map = kin.get(a);
  if (!map) kin.set(a, (map = new Map()));
  let list = map.get(head);
  if (!list) {
    const all = new Set<Fact>();
    for (const [s, facts] of a.index) if (s === head || (s.length > 3 && head.endsWith(s)) || (head.length > 3 && (s.endsWith(head) || s.startsWith(head)))) for (const f of facts) all.add(f);
    list = [...all];
    map.set(head, list);
  }
  return list;
}

const HOLDS = /^(?:besitz|hab|hat|enth[aä]lt|besteh|bestand|gehör|umfass|bild|trag|träg)/;
/** Gehört das eine laut Material zum anderen („Pflanzenzellen besitzen Chloroplasten“)? Dann gilt vieles für beide. */
function belongs(a: Analysis, x: string, y: string): boolean {
  const [p, q] = [headStem(x), headStem(y)];
  if (!p || !q || p === q) return false;
  const holds = (outer: string, inner: string) => (a.index.get(outer) ?? []).some((f) => !!f.statement && HOLDS.test(f.statement.verb) && f.stems.has(inner) && stems(f.statement.front).has(outer) && !/\bkeine?n?\b/.test(f.statement.rest));
  return holds(p, q) || holds(q, p);
}

/** Sagt das Material irgendwo, dass `text` auch auf `owner` zutrifft? */
export function mayBeTrue(a: Analysis, owner: string, text: string, own: Fact): boolean {
  const head = headStem(owner);
  if (!head) return false;
  if (own.statement && belongs(a, owner, own.statement.front)) return true;
  const want = nounStems(text).filter((s) => s !== head);
  const all = want.length ? want : [...stems(text)];
  if (!all.length) return true;
  for (const f of about(a, head)) {
    if (f === own) continue;
    if (all.every((s) => f.stems.has(s)) && !/\b(?:kein|keine|keinen|nicht)\b/.test(f.plain) && !/\b(?:kein|keine|keinen|nicht)\b/.test(text)) return true;
  }
  return false;
}

/** Ähnlichkeit zweier Antworten 0–1 (gemeinsame Wortstämme) */
export function overlap(a: string, b: string): number {
  const x = stems(a), y = stems(b);
  if (!x.size || !y.size) return key(a) === key(b) ? 1 : 0;
  let n = 0;
  for (const s of x) if (y.has(s)) n++;
  return n / Math.min(x.size, y.size);
}

/** „weil …“, „um …“, Verb, Artikel …: Gleiche Bauart verrät die Lösung nicht. */
export function shape(s: string): string {
  const w = s.split(' ')[0].replace(/^["']/, '');
  if (/^(?:Weil|Da)$/i.test(w)) return 'weil';
  if (/^(?:Um|Indem|Wenn|Dass|Durch|Mit|Damit|Desto)$/i.test(w)) return w.toLowerCase();
  if (/^(?:Wegen|Aufgrund|Infolge)$/i.test(w)) return 'wegen';
  if (/^(?:Zur?|Zum)$/i.test(w)) return 'zu';
  if (/^(?:In|Im|An|Am|Auf|Aus|Bei|Beim|Unter|Über|Zwischen|Vor|Nach|Von|Vom)$/i.test(w)) return 'lage';
  // „welche Strecke ein Körper zurücklegt“ fiele zwischen lauter Hauptwörtern auf
  if (/^(?:welche[rsmn]?|wie|wann|wo|woher|wohin|ob|wer|was)$/.test(w)) return 'frage';
  if (/^\d/.test(w)) return 'zahl';
  if (/^\p{Ll}/u.test(w) && verbForm(w)) return isAux(w) ? `verb-${w}` : 'verb';
  return 'nomen';
}
const looseShape = (s: string) => shape(s).replace(/^verb.*/, 'verb');

// ---------------------------------------------------------------- Zahlen und Jahre

const numberOf = (s: string) => Number(/\d+/.exec(s)?.[0] ?? NaN);

function yearTraps(answer: string, others: string[], seed: number, rough: boolean): string[] {
  const n = numberOf(answer);
  // „1948/49“: ebenso geschriebene Doppeljahre
  if (/^\d{4}\/\d{2}$/.test(answer)) return shuffled([-3, 4, -7, 6], seed).map((d) => `${n + d}/${String((n + d + 1) % 100).padStart(2, '0')}`);
  const tail = / [vn]\. Chr\.$/.exec(answer)?.[0] ?? '';
  // Jahre aus demselben Material sind die besten Ablenker – sofern sie in der Nähe liegen
  const span = n < 1500 || tail ? 150 : 45;
  const near = others.filter((o) => !o.includes('/') && /Chr/.test(o) === !!tail && Math.abs(numberOf(o) - n) <= span && Math.abs(numberOf(o) - n) >= (rough ? 15 : 1));
  // „um 1770“: Ein Jahr daneben wäre nicht falsch
  const far = rough || n < 1500 || tail ? [30, -30, 50, -50, 70, -80] : n % 10 === 0 ? [10, -10, 20, -20, 5, -5] : [4, -4, 7, -7, 11, -11, 3, -6];
  const limit = new Date().getFullYear();
  return [...shuffled(near, seed).slice(0, 2), ...shuffled(far, seed).map((d) => n + d).filter((y) => y > 0 && (tail || y <= limit)).map((y) => `${y}${tail}`)];
}

/** Zahl in derselben Schreibweise: „2000“, „1,5“, „3.000“ */
function likeNumber(sample: string, x: number): string {
  const dec = /,(\d+)/.exec(sample)?.[1].length ?? 0;
  if (dec) return x.toFixed(dec).replace('.', ',');
  const n = Math.round(x);
  return /\d[. ]\d{3}/.test(sample) ? n.toLocaleString('de-DE') : String(n);
}
export function numberTraps(answer: string, unit: string, seed: number): string[] {
  const range = /^(\S+)( bis (?:zu )?)(\S+)$/.exec(answer);
  if (range) {
    const value = (t: string) => Number(t.replace(/(\d)[. ](?=\d{3})/g, '$1').replace(',', '.'));
    const [lo, hi] = [value(range[1]), value(range[3])];
    const w = Math.max(1, hi - lo);
    const steps = shuffled([[w * 2, w * 2], [-w, -w], [w * 3, w * 4], [lo, hi], [-lo / 2, -hi / 2]], seed);
    return steps.map(([p, q]) => [lo + p, hi + q]).filter(([p, q]) => p > 0 && q > p).map(([p, q]) => `${likeNumber(range[1], p)}${range[2]}${likeNumber(range[3], q)}`);
  }
  const n = Number(answer.replace(/(\d)[. ](?=\d{3})/g, '$1').replace(',', '.'));
  if (!Number.isFinite(n) || n === 0) return [];
  const mag = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(n))));
  const even = (x: number) => (n >= 10 && n % 10 === 0 ? Math.round(x / 10) * 10 : n >= 1000 ? Math.round(x / (mag / 10)) * (mag / 10) : x);
  const percent = /^(?:Prozent|%)/.test(unit);
  let list = [n * 2, n / 2, n * 3, n * 1.5, n + mag, n - mag / 2, n * 5];
  if (percent) list = [n - 20, n + 20, n / 2, 100 - n, n - 35, n + 35].filter((x) => x > 1 && x < 100);
  if (n < 10 && !/,/.test(answer)) list = [n + 1, n + 2, n - 1, n + 3, n * 2, n - 2];
  return shuffled([...new Set(list.map((x) => likeNumber(answer, even(x))))].filter((x) => x !== answer && Number(x.replace(/\./g, '').replace(',', '.')) > 0), seed);
}

const WORDS = ['zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht'];
/** Zahl oder Jahr in einer Aussage verändern */
export function wrongNumbers(s: string, seed: number): string[] {
  // „von 1914 bis 1918“: beide Jahre gemeinsam verschieben
  const span = /\b(1\d{3}|20\d{2}) (bis|und) (1\d{3}|20\d{2})\b/.exec(s);
  if (span) return shuffled([-4, 3, 6, -7], seed).slice(0, 2).map((d) => s.replace(span[0], `${Number(span[1]) + d} ${span[2]} ${Number(span[3]) + d}`));
  const range = /(\d+(?:,\d+)?) bis (\d+(?:,\d+)?)(?= \p{L}| ?%|°)/u.exec(s);
  if (range) return numberTraps(range[0], '', seed).slice(0, 2).map((t) => s.replace(range[0], t));
  // „in zwei Hälften“ lässt sich nicht sinnvoll verändern
  const word = new RegExp(`(^|\\s)(${WORDS.join('|')})(?=\\s(?!\\p{L}*[Hh]älften))`, 'u').exec(s);
  if (word && !/\d/.test(s)) return shuffled(WORDS.slice(0, 5).filter((w) => w !== word[2]), seed).slice(0, 2).map((w) => s.replace(word[0], word[1] + w));
  const m = /(?:^|\s)((?:\d{1,3}(?:[. ]\d{3})+|\d+(?:,\d+)?))(?=[\s.,%]|$)(?!\. )/.exec(s);
  if (!m) return [];
  const at = m.index + m[0].indexOf(m[1]);
  const after = s.slice(at + m[1].length).trim();
  const traps = /^(?:1\d{3}|20\d{2})$/.test(m[1]) && !/^(?:mm|m|km|Menschen|Liter|Tonnen|Einwohner)\b/.test(after) ? yearTraps(m[1], [], seed, /(?:um|etwa|rund|gegen) $/.test(s.slice(0, at))) : numberTraps(m[1], after, seed);
  return traps.slice(0, 2).map((t) => s.slice(0, at) + t + s.slice(at + m[1].length));
}

function spanTraps(answer: string, same: string[], seed: number): string[] {
  const [a, b] = answer.split(' bis ');
  const [na, nb] = [numberOf(a), numberOf(b)];
  const t = (x: string) => / [vn]\. Chr\.$/.exec(x)?.[0] ?? '';
  const shift = (p: number, q: number) => `${na + p}${t(a)} bis ${nb + q}${t(b)}`;
  const w = Math.max(3, Math.min(20, Math.abs(nb - na)));
  return [...same.slice(0, 2), ...shuffled([shift(-w, -w), shift(w, w), shift(0, w), shift(-w, 0), shift(-2, 3)], seed)];
}

function dateTraps(answer: string, same: string[], seed: number): string[] {
  const m = /^(\d{1,2})\. (\p{L}+) (\d{4})$/u.exec(answer);
  if (!m) return same;
  const months = MONTHS.split('|');
  const at = months.indexOf(m[2]);
  const day = Number(m[1]);
  return [
    ...same.slice(0, 2),
    ...shuffled([`${day}. ${months[(at + 2) % 12]} ${m[3]}`, `${day > 14 ? day - 9 : day + 8}. ${m[2]} ${m[3]}`, `${day}. ${months[(at + 9) % 12]} ${m[3]}`, `${day > 14 ? day - 6 : day + 12}. ${months[(at + 1) % 12]} ${m[3]}`].filter((d) => !/^(?:29|30|31)\. Februar|^31\. (?:April|Juni|September|November)/.test(d)), seed),
  ];
}

// ---------------------------------------------------------------- Auswahl

export interface Pool {
  a: Analysis;
  subject?: SubjectId;
  options: readonly Option[];
  byGroup: ReadonlyMap<Group, readonly Option[]>;
  people: readonly string[];
  places: readonly string[];
  /** alles, was im Material vorkommt (Wortstämme) */
  known: ReadonlySet<string>;
  /** Dinge, von denen das Material handelt → Abschnitt und ob es dessen Überschrift ist */
  things: Map<string, { section: string; title: boolean }>;
}

/** Zu jeder Frage bis zu vier falsche Antworten, die beste zuerst. Weniger als zwei heißt: Frage verwerfen. */
export function addWrong(d: Draft, p: Pool): string[] {
  const seed = hash(d.prompt + d.answer);
  const main = d.facts[0];
  const right = keyOf(d.answer);
  const inPrompt = key(d.prompt);
  const avoid = new Set((d.avoid ?? []).map(key));
  const same = (p.byGroup.get(d.group) ?? []).filter((o) => !d.facts.includes(o.fact) && o.match === d.match);
  const texts = [...new Set(same.map((o) => o.text))];

  type Cand = { text: string; score: number };
  const cands: Cand[] = [];
  const push = (text: string, score: number) => cands.push({ text, score });

  switch (d.group) {
    case 'jahr':
      // Ungefähr ist nur gemeint, was direkt vor dem Jahr steht – „rund 200 Milliarden“ im selben Satz zählt nicht
      yearTraps(d.answer, texts, seed, new RegExp(`(?:^|[\\s(])(?:um|etwa|rund|ungefähr|gegen|circa|ca\\.) (?:das Jahr |im Jahr )?${d.answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(`${main.plain} ${main.text}`)).forEach((t, i) => push(t, 10 - i));
      break;
    case 'zeitraum':
      spanTraps(d.answer, texts, seed).forEach((t, i) => push(t, 10 - i));
      break;
    case 'datum':
      dateTraps(d.answer, texts, seed).forEach((t, i) => push(t, 10 - i));
      break;
    case 'zahl':
      numberTraps(d.answer, d.match ?? '', seed).forEach((t, i) => push(t, 10 - i));
      break;
    default: {
      for (const w of d.wrong ?? []) push(w, 12);
      // Vergleiche und Beurteilungen bringen ihre geprüften Gegenstücke selbst mit
      if ((d.group === 'aussage' && d.wrong) || d.form === 'luecke' || d.form === 'nicht') break;
      if (/^(?:praedikat|ergaenzung|grund|folge|aussage|umstand)$/.test(d.group) && !d.wrong?.length) [...opposites(d.answer).slice(0, 2), ...wrongNumbers(d.answer, seed).slice(0, opposites(d.answer).length ? 1 : 2)].forEach((t, i) => push(t, 7.5 - i * 2.2));
      // „hoher Schmelzpunkt“ – „niedriger Schmelzpunkt“
      if (d.group === 'punkt' && !d.wrong?.length) opposites(d.answer).slice(0, 2).forEach((t, i) => push(t, 6 - i));
      // „Produzenten“ – „Konsumenten“, „Destruenten“
      if (/^(?:begriff|erklaerung|ergaenzung|subjekt|punkt)$/.test(d.group))
        siblings(d.answer).filter((t) => !main.stems.has(stem(t)) && !mayBeTrue(p.a, t, d.prompt, main)).forEach((t, i) => push(t, 6.6 - i * 0.4));
      // erst derselbe Abschnitt, dann eine Auswahl aus dem übrigen Material (lange Kapitel bleiben so schnell)
      const mixed = shuffled(same, seed);
      const near = [...mixed.filter((o) => o.fact.section === main.section).slice(0, 40), ...mixed.filter((o) => o.fact.section !== main.section).slice(0, 40)];
      for (const o of near) {
        // „Industrialisierung“ ist auch das Thema der anderen Aufzählungen auf diesem Blatt: Deren Punkte wären nicht falsch
        if (d.group === 'punkt' && d.owner && o.fact.section === main.section && (covers(p.a, main.section, d.owner) || covers(p.a, main.section, o.owner))) continue;
        if (d.owner && (related(d.owner, o.owner) || (d.group !== 'begriff' && belongs(p.a, d.owner, o.owner)) || (d.group !== 'begriff' && mayBeTrue(p.a, d.owner, o.text, main)))) continue;
        // „Was zerlegt …?“: Trifft das laut Material auch auf den Ablenker zu?
        if (d.group === 'subjekt' && mayBeTrue(p.a, o.text, d.prompt, main)) continue;
        // Ursachen und Folgen aus demselben Gedankengang könnten ebenfalls stimmen
        if ((d.group === 'grund' || d.group === 'folge') && ((o.fact.section === main.section && Math.abs(o.fact.order - main.order) <= 2) || overlap(o.text, d.answer) >= 0.5 || overlap(o.text, d.prompt) >= 0.6)) continue;
        let s = 4;
        if (o.fact.section === main.section) s += 1.6;
        else if (p.a.sections.find((x) => x.id === o.fact.section)?.parent === p.a.sections.find((x) => x.id === main.section)?.parent) s += 0.5;
        s += Math.min(1, overlap(o.text, `${d.answer} ${d.prompt}`) * 1.5);
        s += closeness(o.text, d.answer);
        if (shape(o.text) === shape(d.answer)) s += 1.2;
        else if (looseShape(o.text) !== looseShape(d.answer)) s -= 3;
        // „Zum Zusammenbruch …“ neben einem ganzen Satz fällt sofort auf
        if (d.group === 'folge' && sentence(o.text) !== sentence(d.answer)) continue;
        // Menschen, Vorgänge, Messwerte und Dinge nicht mischen: „Wer durfte wählen? – Kredite aus den USA“ schließt jeder aus
        if (d.group === 'subjekt') {
          if (person(p, o.text) !== person(p, d.answer) || named(p, o.text) !== named(p, d.answer)) continue;
          if (nounClass(o.text) !== nounClass(d.answer)) s -= 2;
        }
        // „dankte 1918 ab“ sagt man nur von Menschen
        if (d.group === 'praedikat' && person(p, o.owner) !== person(p, d.owner ?? '')) continue;
        // Verneintes fällt auf und lässt sich oft ohne Wissen ausschließen
        if (/\b(?:kein|keine|keinen|nicht|nie)\b/.test(o.text) !== /\b(?:kein|keine|keinen|nicht|nie)\b/.test(d.answer)) s -= 1.5;
        push(o.text, s);
      }
      // „weil …“, „um …“, „damit …“: Andere Aussagen des Materials in dieselbe Form bringen
      const word = /^(?:Weil|Dass|Damit|Wenn|Um)\b/i.exec(d.answer)?.[0].toLowerCase();
      if (word && (d.group === 'grund' || d.group === 'folge')) {
        const facts = shuffled(p.a.facts.filter((f) => f.statement && !f.dangling && !f.unsure && !(f.section === main.section && Math.abs(f.order - main.order) <= 2)), seed);
        for (const f of [...facts.filter((x) => x.section === main.section), ...facts.filter((x) => x.section !== main.section)].slice(0, 24)) {
          const text = word === 'um' ? toPurpose(f.statement!) : toSubclause(word, f.statement!);
          if (!text || text.length > 62 || overlap(text, d.answer) >= 0.5 || overlap(text, d.prompt) >= 0.6 || (d.owner && related(d.owner, f.statement!.front))) continue;
          push(text, 3.4 + (f.section === main.section ? 1.4 : 0) + closeness(text, d.answer));
        }
      }
      // „Zum Zusammenbruch der alten Ordnung“, „Die Julikrise“: gängige Folgen aus dem Fach, die das Material nicht erwähnt
      if (d.group === 'folge' && /^(?:zu|nomen)$/.test(shape(d.answer)) && !sentence(d.answer))
        shuffled(effects(p.subject), seed)
          .filter((t) => !nounStems(t).some((s) => p.known.has(s)))
          .forEach((t) => push(shape(d.answer) === 'zu' ? `Zu ${dative(t)}` : cap(t), 4.4 + closeness(t, d.answer)));
      // „Was nennt das Material als Ursache …?“: ebenso
      if (d.group === 'grund' && d.match === 'nennt')
        shuffled(effects(p.subject), seed)
          .filter((t) => !nounStems(t).some((s) => p.known.has(s)))
          .forEach((t) => push(cap(/^\p{Lu}\p{L}*$/u.test(d.answer) || !/^(?:eine?|der|die|das) /i.test(d.answer) ? t.replace(/^eine? /, '') : t), 3 + closeness(t, d.answer)));
      // „in den Mitochondrien“: dieselbe Fügung mit einem anderen Hauptwort des Materials
      const pp = d.group === 'umstand' && /^(\p{Ll}+ (?:(der|die|das|den|dem|einer|einem|eine|einen) )?)(\p{Lu}[\p{L}-]+)$/u.exec(d.answer);
      if (pp) {
        const det = pp[2] ?? (/^(?:im|am|zum|zur|vom|beim) /.test(pp[1]) ? pp[1].trim() : '');
        shuffled([...p.a.dets].filter(([w, seen]) => seen.has(det) && w.slice(-1) === pp[3].slice(-1) && !related(w, pp[3]) && !main.stems.has(stem(w)) && nounClass(w) === nounClass(pp[3]) && !(d.owner && mayBeTrue(p.a, d.owner, w, main))).map(([w]) => w), seed)
          .slice(0, 5)
          .forEach((t) => push(pp[1] + t, 2.4));
      }
      // einzelnes Fachwort als Antwort: andere Hauptwörter des Materials ohne Artikel
      if (d.group === 'ergaenzung' && /^\p{Lu}[\p{L}-]+$/u.test(d.answer))
        shuffled([...p.a.dets].filter(([w, seen]) => seen.has('') && w.slice(-1) === d.answer.slice(-1) && !related(w, d.answer) && !main.stems.has(stem(w))).map(([w]) => w), seed)
          .slice(0, 6)
          .forEach((t) => push(t, 1.5 + closeness(t, d.answer)));
      // „das Land“, „die Krankenversicherung“: andere Hauptwörter, die im Material mit demselben Artikel stehen
      const np = d.group === 'ergaenzung' && /^(das|die|den|einen|eine) (\p{Lu}[\p{L}-]+)$/u.exec(d.answer);
      if (np)
        shuffled([...p.a.dets].filter(([w, seen]) => seen.has(np[1]) && !related(w, np[2]) && !main.stems.has(stem(w)) && nounClass(w) === nounClass(np[2]) && !(d.owner && mayBeTrue(p.a, d.owner, w, main))).map(([w]) => w), seed)
          .slice(0, 6)
          .forEach((t) => push(`${np[1]} ${t}`, 1.6 + closeness(t, np[2])));
      // „Arten von Sehzellen: Stäbchen und Zapfen“ – ohne zweite Aufzählung helfen andere Dinge, von denen das Material handelt
      const single = d.group === 'punkt' && d.match !== 'pfeil' && /^\p{Lu}[\p{L}-]+$/u.test(d.answer);
      if (single)
        for (const [w, { section }] of p.things) {
          if (related(w, d.answer) || (d.avoid ?? []).some((x) => related(x, w)) || (d.owner && (related(w, d.owner) || mayBeTrue(p.a, w, d.owner, main))) || covers(p.a, main.section, d.owner ?? '')) continue;
          if (p.a.number.get(w) && p.a.number.get(d.answer) && p.a.number.get(w) !== p.a.number.get(d.answer)) continue;
          push(w, 2 + (section === main.section ? 0.5 : 0) + (nounClass(w) === nounClass(d.answer) ? 0.5 : -1) + closeness(w, d.answer) * 0.4);
        }
      if (d.group === 'person') {
        shuffled(p.people, seed).forEach((t) => push(t, 3));
        if (p.subject === 'geschichte') shuffled(PERSON_POOL, seed).forEach((t) => push(t, 1));
      }
      if (d.group === 'ort') {
        shuffled(p.places, seed).forEach((t) => push(t, 3));
        if (p.subject === 'geschichte' || p.subject === 'geo') shuffled(PLACE_POOL, seed).forEach((t) => push(t, 1));
      }
      if (d.group === 'begriff') {
        // Begriffe aus dem Material gehen dem Wortschatz des Fachs vor
        const plural = /(?:en|n|e|s)$/.test(d.answer) && !p.a.dets.get(d.answer)?.has('das') && !p.a.dets.get(d.answer)?.has('der');
        const topic = !!p.things.get(d.answer)?.title;
        for (const [w, { section, title }] of p.things) {
          if (related(w, d.answer) || main.stems.has(stem(w)) || mayBeTrue(p.a, w, d.prompt, main)) continue;
          push(w, 2.2 + (nounClass(w) === nounClass(d.answer) ? 1 : 0) + (section === main.section ? 0.4 : 0) + (title && topic ? 1.2 : 0) + closeness(w, d.answer) * 0.4 + (plural === /(?:en|n)$/.test(w) ? 0.2 : 0));
        }
        const terms = shuffled(termPool(p.subject), seed).filter((t) => t.term !== d.answer && overlap(t.text, d.prompt) < 0.4);
        terms.slice(0, 6).forEach((t) => push(t.term, 1.5 + (p.known.has(stem(t.term)) ? 0.5 : 0)));
      }
      if (d.group === 'rolle' && p.subject === 'geschichte') shuffled(PERSON_ROLES, seed).forEach((t) => push(t, 1 + closeness(t, d.answer)));
      if (d.group === 'erklaerung' && shape(d.answer) === 'nomen')
        shuffled(termPool(p.subject), seed)
          .filter((t) => !inPrompt.includes(key(t.term)) && overlap(t.text, d.answer) < 0.5 && overlap(t.text, d.owner ?? d.prompt) === 0)
          .forEach((t) => {
            // was mit Wörtern aus dem Material auskommt, klingt am ehesten danach
            const near = nounStems(t.text);
            const fits = near.length ? near.filter((s) => p.known.has(s)).length / near.length : 0;
            push(t.text, 0.6 + closeness(t.text, d.answer) + fits * 1.4 + (opener(t.text) === opener(d.answer) ? 0.9 : 0));
          });
    }
  }

  const long = Math.max(8, d.answer.length);
  const out: string[] = [];
  const seen = new Set([right]);
  for (const c of cands.sort((x, y) => y.score - x.score)) {
    if (c.score < 0) break;
    const text = /^(?:ergaenzung|umstand|punkt|zelle|praedikat)$/.test(d.group) ? c.text : matchCase(c.text, d.answer);
    const k = keyOf(text);
    if (!k || seen.has(k) || avoid.has(k)) continue;
    // „Weil …“ neben „Um … zu …“ fiele auf: nur, wenn sonst nichts da ist
    if (d.group === 'grund' && out.length >= 2 && shape(text) !== shape(d.answer)) continue;
    if (!/^(?:jahr|zeitraum|datum|zahl)$/.test(d.group)) {
      // Teilstücke der richtigen Antwort („Napoleon“ / „Napoleon Bonaparte“) und Wörter aus der Frage scheiden aus
      if (right.includes(k) || k.includes(right)) continue;
      if (k.length > 3 && inPrompt.includes(k)) continue;
      if (d.group === 'person' && k.split(' ').some((w) => w.length > 4 && right.split(' ').includes(w))) continue;
      if (d.group === 'person' && out.some((o) => key(o).includes(k) || k.includes(key(o)))) continue;
      // auffällig länger oder kürzer als die Lösung
      if (text.length > long * 2.4 + 8 || text.length * 2.4 + 8 < d.answer.length) continue;
      // zu ähnlich untereinander, ohne klaren Gegensatz
      if (out.some((o) => overlap(o, text) > 0.85 && !opposites(o).some((x) => key(x) === k)) && d.group !== 'aussage') continue;
    }
    seen.add(k);
    out.push(text);
    if (out.length >= 4) break;
  }
  return out;
}

const CLASSES: readonly [RegExp, string][] = [
  [/(?:Menschen?|leute|Bauern?|Adel|Klerus|König(?:e|in)?|Kaiser(?:in)?|Kinder|Frauen|Männer|Soldaten|Truppen|Bürger|[Hh]err(?:en)?|Fürst(?:en)?|Papst|Mönche|Geistlichen?|[Aa]rbeiter|Handwerker|Händler|Ritter|Sklaven|Römer|Griechen|Franzosen|Deutschen|[Pp]räsident(?:en)?|[Kk]anzler|[Mm]inister|[Kk]önige?|[Kk]aiser|[Rr]egierung|Reichstag|[Vv]ersammlung|Partei(?:en)?|Armee|[Tt]ruppen|[Ss]oldaten|Wähler|Politiker|Abgeordneten|Siegermächte|Alliierten|Unternehmer|Nationalsozialisten|Sozialdemokraten|Kommunisten)$/, 'mensch'],
  [/(?:Temperatur(?:en)?|[Ww]ert(?:e)?|Skala|Zahl|Dichte|Höhe|Anteil|Löhne|Preise|Kosten|[Tt]ag|Jahr|Druck|Geschwindigkeit|Menge|Rate|Größe|Wärme|Energie)$/, 'mass'],
  [/(?:ung|these|lyse|ose|tion|sion|ismus|[Kk]rieg|Krise|Pest|Hunger|bau|klima|Klima|Wetter)$/, 'vorgang'],
];
/** grobe Art eines Subjekts: Mensch, Vorgang, Messwert oder Ding */
export function nounClass(front: string): string {
  const part = front.split(/ (?:des|der|von|mit|in|im|aus|bei|für|an|am|wie|unter|über) /)[0];
  const head = (part.match(/\p{Lu}[\p{L}-]+/gu) ?? []).pop() ?? '';
  return PERSONS.test(head) || ACTORS.test(head) ? 'mensch' : (CLASSES.find(([re]) => re.test(head))?.[1] ?? 'ding');
}

/** Eigenname einer Person (nicht „der König“ oder „die Bauern“) */
const named = (p: Pool, front: string) => p.a.names.has(front) || p.people.some((n) => front.endsWith(n));
/** Ist das Stichwort selbst die Überschrift des Abschnitts? */
const covers = (a: Analysis, section: string, label: string) => {
  const s = a.sections.find((x) => x.id === section);
  // „Folgen – Industrialisierung“ ist nur ein Teil davon
  return !!s && !!label && !label.includes(' – ') && (key(s.title) === key(label) || (!s.unnamed && related(s.title, label)));
};
const person = (p: Pool, front: string) => nounClass(front) === 'mensch' || p.a.names.has(front) || p.people.some((n) => front.endsWith(n));

/** ganzer Satz oder nur ein Satzglied? */
const sentence = (s: string) => /^(?:Dass|Es)\b/.test(s) || findVerb(s.split(' ')) > 0;
const opener = (s: string) => /^(?:eine?|der|die|das)\b/i.exec(s)?.[0].toLowerCase() ?? '';
/** Länge der Antworten vergleichbar? */
const closeness = (a: string, b: string) => 1.4 * (1 - Math.min(1, Math.abs(a.length - b.length) / Math.max(16, b.length)));
/** Groß- und Kleinschreibung am Anfang wie bei der richtigen Antwort */
function matchCase(w: string, answer: string): string {
  if (/^\p{Lu}/u.test(answer) && /^\p{Ll}/u.test(w)) return cap(w);
  if (/^\p{Ll}/u.test(answer) && /^(?:Der|Die|Das|Ein|Eine|Weil|Um|Im|In|Am|An|Zur?|Zum)\b/.test(w)) return w[0].toLowerCase() + w.slice(1);
  return w;
}
