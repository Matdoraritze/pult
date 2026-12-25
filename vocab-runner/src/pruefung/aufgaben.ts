// Prüfungsaufgaben: Aus Fragen, eigenem Material und Vokabeln werden sechs Arten von Aufgaben – aber nur dort, wo die
// Vorlage eine eindeutige Lösung hergibt. Reicht der Stoff nicht für die gewünschte Zahl, wird die Prüfung kürzer.
// Jede Aussage und jede falsche Antwort steht so schon im Lernstoff; dazuerfunden wird nichts.
import { stemKey, termOf, typos } from '../lernen/begriffe';
import { LEFT_OUT } from '../lernen/erklaeren';
import { stems } from '../lernen/inhalte';
import { levelPlan, POINTS, type TestLevel } from '../lernen/testarten';
import type { Level, SubjectId, Task } from '../lernen/typen';
import { valueOf } from '../lernen/zahl';
import { answerKey, fold, uid } from '../vocab/text';
import type { OpenQuestion } from './offen';

export type Kind = 'einfach' | 'mehrfach' | 'zuordnen' | 'luecke' | 'kurz' | 'offen';

export const KINDS: readonly { id: Kind; name: string; hint: string; rule: string; seconds: number }[] = [
  { id: 'einfach', name: 'Eine richtige Antwort', hint: 'Multiple Choice', rule: '1 bis 3 Punkte je nach Schwierigkeit', seconds: 40 },
  { id: 'mehrfach', name: 'Mehrere richtige Antworten', hint: 'Alle richtigen ankreuzen', rule: 'je richtiges Kreuz 1 Punkt, je falsches 1 Punkt weniger, nie unter 0', seconds: 70 },
  { id: 'zuordnen', name: 'Begriffe zuordnen', hint: 'Paare finden', rule: '1 Punkt je richtigem Paar', seconds: 75 },
  { id: 'luecke', name: 'Lückentext', hint: 'Wörter einsetzen', rule: '1 Punkt je Lücke', seconds: 65 },
  { id: 'kurz', name: 'Kurze Antwort', hint: 'Selbst schreiben', rule: '2 Punkte, mit einem Tippfehler 1 Punkt', seconds: 45 },
  { id: 'offen', name: 'Offene Frage', hint: 'In eigenen Worten', rule: '4 Punkte, du bewertest selbst mit der Musterantwort', seconds: 180 },
];
export const kindOf = (id: Kind) => KINDS.find((k) => k.id === id)!;
export const KIND_IDS = KINDS.map((k) => k.id);

/** Aufgabe aus dem Vorrat, bei Vokabeln samt Liste und Richtung */
export interface Raw extends Task {
  listId?: string;
  asked?: 'term' | 'translation';
  /** weitere richtige Schreibweisen */
  also?: string[];
}

/** Woran der Lernstand hängt: Jeder Teil einer Aufgabe geht auf eine bekannte Frage zurück. */
export interface Part {
  id: string;
  topic: string;
  level: Level;
  prompt: string;
  answer: string;
  wrong: string[];
  caption?: string;
  listId?: string;
  asked?: 'term' | 'translation';
  explain?: string;
  source?: string;
  where?: string;
}

interface Base {
  id: string;
  topic: string;
  level: Level;
  points: number;
  /** vor der Prüfung von Hand geändert */
  edited?: boolean;
  parts: Part[];
}
export interface Single extends Base {
  kind: 'einfach';
  caption: string;
  prompt: string;
  answers: string[];
  correct: number;
}
export interface Multi extends Base {
  kind: 'mehrfach';
  caption: string;
  prompt: string;
  statements: { text: string; right: boolean; /** Teil, zu dem die Aussage gehört */ part: number }[];
}
export interface Match extends Base {
  kind: 'zuordnen';
  caption: string;
  prompt: string;
  left: string[];
  right: string[];
  /** links i gehört zu rechts pairs[i] */
  pairs: number[];
}
export interface Gap extends Base {
  kind: 'luecke';
  prompt: string;
  sentences: { before: string; after: string; /** Nummer in der Wortliste */ solution: number }[];
  bank: string[];
}
export interface Short extends Base {
  kind: 'kurz';
  caption: string;
  prompt: string;
  solutions: string[];
  /** Zahl gesucht: gleich große Schreibweisen gelten */
  number?: boolean;
  /** Groß- und Kleinschreibung zählt (chemische Symbole) */
  exact?: boolean;
}
export interface Open extends Base {
  kind: 'offen';
  prompt: string;
  model: string;
  terms: string[];
}
export type Item = Single | Multi | Match | Gap | Short | Open;

type Rng = () => number;
const shuffle = <T>(list: readonly T[], rng: Rng): T[] => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------------------------------------------------------------- Vorrat

export interface Pool {
  subject: SubjectId;
  raw: Raw[];
  open: OpenQuestion[];
}

const partOf = (t: Raw): Part => ({
  id: t.id,
  topic: t.topic,
  level: t.level,
  prompt: t.prompt,
  answer: t.answer,
  wrong: t.wrong.slice(0, 4),
  ...(t.caption ? { caption: t.caption } : {}),
  ...(t.listId ? { listId: t.listId } : {}),
  ...(t.asked ? { asked: t.asked } : {}),
  ...(t.explain ? { explain: t.explain } : {}),
  ...(t.source ? { source: t.source } : {}),
  ...(t.where ? { where: t.where } : {}),
});

/** „Kraftwerk der Zelle → Mitochondrium“ und „Hauptstadt von Berlin → Deutschland“ fragen dasselbe wie ihre Umkehrung */
const factKeys = (t: Raw): string[] => {
  const keys = [[fold(t.prompt), fold(t.answer)].sort().join('|'), ...(t.facts ?? []).map((f) => `fakt:${f}`)];
  if (!t.form) return keys;
  // Eigenes Material: Derselbe Satz soll nicht in einer Aufgabe gefragt und in einer anderen verraten werden
  const said = [t.source ?? '', ...(t.form === 'falsch' ? t.wrong.slice(0, 3) : t.form === 'richtig' ? [t.answer] : [])];
  return [...keys, ...said.filter(Boolean).map((s) => `satz:${stemKey(s)}`)];
};

/** Frage und Antwort gehören fest zusammen, so wie Begriff und Umschreibung oder Land und Hauptstadt */
const pairable = (t: Raw) => !t.prompt.includes('?') || t.form === 'begriff' || t.form === 'erklaerung';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pairSides = (t: Raw): [string, string] => {
  const term = termOf(t);
  return term ? [term.term, term.meaning] : [t.prompt, t.answer];
};
/** Aufgaben gleicher Bauart: Nur sie stehen zusammen in einer Aufgabe */
const groupOf = (t: Raw) => (t.form ? `${t.topic.split('.').slice(0, 2).join('.')}|${termOf(t) ? 'begriff' : t.form}` : `${t.topic}|${t.caption}`);

/** Umkehrfragen („ist falsch“, „nicht“) taugen nur mit ihren eigenen Antworten */
const NEGATED = /\b(?:nicht|kein|keine|keinen|falsch)\b/i;

// ---------------------------------------------------------------- Einzelne Arten

function single(t: Raw, rng: Rng): Single | null {
  const wrong = [...new Map(t.wrong.filter((w) => answerKey(w) !== answerKey(t.answer)).map((w) => [w, w])).values()];
  if (wrong.length < 2) return null;
  const answers = shuffle([t.answer, ...wrong.slice(0, 3)], rng);
  return { kind: 'einfach', id: uid('a'), topic: t.topic, level: t.level, points: POINTS[t.level], parts: [partOf(t)], caption: t.caption, prompt: t.prompt, answers, correct: answers.indexOf(t.answer) };
}

/** Aussage aus Frage und Antwort */
function statementOf(t: Raw, answer: string): string {
  const term = termOf(t);
  if (term) return answerKey(t.answer) === answerKey(term.term) ? `${answer}: ${term.meaning}` : `${term.term}: ${answer}`;
  if (/^[\d\s.,+\-−·:/()%√²³a-z=]+$/i.test(t.prompt) && /\d/.test(t.prompt) && !/=/.test(t.prompt) && /^Wie viel/.test(t.caption)) return `${t.prompt} = ${answer}`;
  return `${t.prompt} → ${answer}`;
}

function multi(group: readonly Raw[], rng: Rng): Multi | null {
  const list = shuffle(group.filter((t) => t.wrong.length && !NEGATED.test(t.prompt)), rng);
  if (list.length < 4) return null;
  const use = list.slice(0, Math.min(5, list.length));
  const right = use.length === 5 ? 2 + Math.floor(rng() * 2) : 2;
  const answers = new Set(use.map((t) => answerKey(t.answer)));
  const statements = use.map((t, i) => {
    if (i < right) return { text: statementOf(t, t.answer), right: true, part: i };
    // Eine falsche Antwort, die in keiner anderen Aussage richtig steht – sonst verrät sie sich gegenseitig
    const w = t.wrong.find((x) => !answers.has(answerKey(x))) ?? t.wrong[0];
    return { text: statementOf(t, w), right: false, part: i };
  });
  const level = Math.min(3, Math.max(...use.map((t) => t.level))) as Level;
  const prompt = use[0].topic.startsWith('mathe.') ? 'Welche Ergebnisse stimmen?' : use[0].listId ? 'Welche Übersetzungen stimmen?' : 'Welche Zuordnungen stimmen?';
  return { kind: 'mehrfach', id: uid('a'), topic: use[0].topic, level, points: right, parts: use.map(partOf), caption: use[0].listId ? '' : use[0].caption, prompt, statements: shuffle(statements, rng) };
}

/** Aussagen beurteilen: Die Materialfrage „Welche Aussage ist falsch?“ bringt gleich mehrere richtige Aussagen mit. */
function multiFromStatements(list: readonly Raw[], rng: Rng): Multi | null {
  const odd = list.find((t) => t.form === 'falsch' && t.wrong.length >= 2);
  if (!odd) return null;
  const other = list.find((t) => t.form === 'richtig' && t.topic === odd.topic);
  const rights = odd.wrong.slice(0, 3);
  const wrongs = [odd.answer, ...(other ? other.wrong.slice(0, 1) : [])].filter((w) => !rights.includes(w));
  const theme = /„(.+)“/.exec(odd.prompt)?.[1];
  const statements = [...rights.map((text) => ({ text, right: true, part: 0 })), ...[...new Set(wrongs)].map((text, i) => ({ text, right: false, part: i && other ? 1 : 0 }))];
  return { kind: 'mehrfach', id: uid('a'), topic: odd.topic, level: 3, points: rights.length, parts: [partOf(odd), ...(statements.some((x) => x.part === 1) ? [partOf(other!)] : [])], caption: odd.caption, prompt: theme ? `Welche Aussagen zum Thema „${theme}“ sind richtig?` : 'Welche Aussagen sind richtig?', statements: shuffle(statements, rng) };
}

function match(group: readonly Raw[], rng: Rng): Match | null {
  const seen = new Set<string>();
  const use: { t: Raw; left: string; right: string }[] = [];
  for (const t of shuffle(group.filter(pairable), rng)) {
    const [left, right] = pairSides(t);
    const a = answerKey(left);
    const b = answerKey(right);
    if (!a || !b || seen.has(`l${a}`) || seen.has(`r${b}`) || left.length > 80 || right.length > 90) continue;
    // Verrät sich die Lösung, weil ein Wort auf beiden Seiten steht?
    if ([...stems(left)].some((s) => s.length > 3 && [...stems(right)].some((x) => x.includes(s)))) continue;
    seen.add(`l${a}`).add(`r${b}`);
    use.push(t.form ? { t, left: cap(left), right: cap(right) } : { t, left, right });
    if (use.length === 4) break;
  }
  if (use.length < 3) return null;
  const right = shuffle(use.map((u) => u.right), rng);
  const level = Math.max(...use.map((u) => u.t.level)) as Level;
  return { kind: 'zuordnen', id: uid('a'), topic: use[0].t.topic, level, points: use.length, parts: use.map((u) => partOf(u.t)), caption: use[0].t.form || use[0].t.listId ? '' : use[0].t.caption, prompt: 'Was gehört zusammen?', left: use.map((u) => u.left), right, pairs: use.map((u) => right.indexOf(u.right)) };
}

/** Satz, in dem die Antwort genau einmal wörtlich vorkommt */
export function gapOf(t: Raw): { before: string; after: string; word: string } | null {
  const text = (t.source && t.source.includes(t.answer) ? t.source : (t.explain ?? '')).replace(/^Merke: /, '').trim();
  if (!text || t.topic.startsWith('mathe.') || t.answer.length > 28 || t.answer.split(' ').length > 3 || NEGATED.test(t.prompt)) return null;
  const at = text.indexOf(t.answer);
  if (at < 0 || text.indexOf(t.answer, at + 1) >= 0) return null;
  const edge = (c: string | undefined) => !c || !/[\p{L}\d]/u.test(c);
  if (!edge(text[at - 1]) || !edge(text[at + t.answer.length])) return null;
  const before = text.slice(0, at);
  const after = text.slice(at + t.answer.length);
  // Ohne die Lücke muss noch genug dastehen, und auf etwas davor darf der Satz nicht verweisen
  if (stems(`${before} ${after}`).size < 2 || /^(?:Er|Sie|Es|Ihr|Ihre|Sein|Seine|Dabei|Dazu|Daraus|Hier|Darum|Dort|Damit|Diese[rsmn]?)\b/.test(text)) return null;
  return { before, after, word: t.answer };
}

function gap(list: readonly Raw[], rng: Rng): Gap | null {
  const use: { t: Raw; g: NonNullable<ReturnType<typeof gapOf>> }[] = [];
  const taken = new Set<string>();
  for (const t of shuffle(list, rng)) {
    const g = gapOf(t);
    const k = answerKey(t.answer);
    if (!g || taken.has(k)) continue;
    // Kein Satz darf die Lösung eines anderen verraten
    if (use.some((u) => fold(u.g.before + u.g.after).includes(k) || fold(g.before + g.after).includes(answerKey(u.g.word)))) continue;
    // Gleichartige Lücken nur, wenn die Sätze sie eindeutig machen: Steht eine Lösung bei einer anderen als falsch, ist sie dort sicher falsch
    taken.add(k);
    use.push({ t, g });
    if (use.length === 3) break;
  }
  if (use.length < 2) return null;
  const extra = use.flatMap((u) => u.t.wrong).find((w) => !taken.has(answerKey(w)) && w.length <= 40);
  const bank = shuffle([...use.map((u) => u.g.word), ...(extra ? [extra] : [])], rng);
  return { kind: 'luecke', id: uid('a'), topic: use[0].t.topic, level: Math.max(...use.map((u) => u.t.level)) as Level, points: use.length, parts: use.map((u) => partOf(u.t)), prompt: 'Setze die passenden Wörter ein.', sentences: use.map((u) => ({ before: u.g.before, after: u.g.after, solution: bank.indexOf(u.g.word) })), bank };
}

/** Lässt sich die Antwort ohne Auswahl eindeutig hinschreiben? */
function short(t: Raw): Short | null {
  const base = { kind: 'kurz' as const, id: uid('a'), topic: t.topic, level: t.level, points: 2, parts: [partOf(t)], caption: t.caption, prompt: t.prompt };
  if (NEGATED.test(t.prompt)) return null;
  if (t.listId) return { ...base, solutions: [t.answer, ...(t.also ?? [])] };
  if (t.topic.startsWith('mathe.')) return Number.isFinite(valueOf(t.answer)) && !/gleich groß|Kürze|kürze/.test(t.caption) ? { ...base, solutions: [t.answer], number: true } : null;
  if (t.answer.length > 28 || t.answer.split(' ').length > 3) return null;
  if (t.form) {
    if (t.form !== 'begriff' && t.form !== 'zeit' && t.form !== 'person') return null;
    const last = t.answer.split(' ').pop()!;
    return { ...base, solutions: [t.answer, ...(t.form === 'person' && last !== t.answer && !/\./.test(last) ? [last] : [])] };
  }
  // Begriff zur Umschreibung, Symbol, Formel, Hauptstadt – nicht aber offene Fragen mit mehreren möglichen Antworten
  const clear = !!termOf(t) || /^(?:Welches Symbol|Welche Formel|Welche Ordnungszahl|Wie heißt die Hauptstadt|Hauptstadt|Landeshauptstadt|Welches Element|Welcher Stoff)/.test(t.caption);
  return clear ? { ...base, solutions: [t.answer], ...(/Symbol|Formel/.test(t.caption) ? { exact: true } : {}) } : null;
}

const openItem = (q: OpenQuestion): Open => ({ kind: 'offen', id: uid('a'), topic: q.topic, level: q.level, points: 4, parts: [{ id: q.id, topic: q.topic, level: q.level, prompt: q.prompt, answer: q.model, wrong: [], ...(q.where ? { where: q.where } : {}) }], prompt: q.prompt, model: q.model, terms: q.terms });

// ---------------------------------------------------------------- Zusammenstellen

export interface Setup {
  count: number;
  level: TestLevel;
  kinds: readonly Kind[];
}

/** Welche Arten sind mit diesem Stoff überhaupt möglich? */
export function possible(pool: Pool): Record<Kind, boolean> {
  const rng = () => 0.5;
  const groups = grouped(pool.raw);
  return {
    einfach: pool.raw.some((t) => t.wrong.length >= 2),
    mehrfach: groups.some((g) => multi(g, rng)) || !!multiFromStatements(pool.raw, rng),
    zuordnen: groups.some((g) => match(g, rng)),
    luecke: [...new Set(pool.raw.map((t) => t.topic))].some((id) => !!gap(pool.raw.filter((t) => t.topic === id).slice(0, 60), rng)) || !!gap(pool.raw.slice(0, 60), rng),
    kurz: pool.raw.some((t) => short(t)),
    offen: pool.open.length > 0,
  };
}

function grouped(raw: readonly Raw[]): Raw[][] {
  const by = new Map<string, Raw[]>();
  for (const t of raw) {
    const k = groupOf(t);
    const g = by.get(k);
    if (g) g.push(t);
    else by.set(k, [t]);
  }
  return [...by.values()];
}

/** Aufgaben für eine Prüfung. Es kann weniger herauskommen als gewünscht – nie etwas Unsicheres oder Doppeltes. */
export function compose(pool: Pool, setup: Setup, rng: Rng = Math.random, taken: ReadonlySet<string> = new Set()): Item[] {
  const used = new Set(taken);
  const free = (t: Raw) => factKeys(t).every((k) => !used.has(k));
  const use = (list: readonly Raw[]) => list.forEach((t) => factKeys(t).forEach((k) => used.add(k)));
  const raw = shuffle(pool.raw, rng);
  const byId = new Map(raw.map((t) => [`${t.id}|${t.prompt}`, t]));
  const rawOf = (it: Item) => it.parts.map((p) => byId.get(`${p.id}|${p.prompt}`)).filter((t): t is Raw => !!t);
  const topicCount = new Map<string, number>();
  /** Freie Vorlagen, seltene Themen zuerst, dann die gewünschte Stufe */
  const ordered = (level: Level) => {
    const allowed = setup.level === 'gemischt' ? [1, 2, 3] : setup.level === 'leicht' ? [1, 2] : setup.level === 'mittel' ? [2, 1, 3] : [3, 2];
    return raw.filter((t) => free(t) && allowed.includes(t.level)).sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || (topicCount.get(a.topic) ?? 0) - (topicCount.get(b.topic) ?? 0));
  };
  const openLeft = shuffle(pool.open, rng);
  const openUsed = new Set<string>();

  const make = (kind: Kind, level: Level): Item | null => {
    const list = ordered(level);
    switch (kind) {
      case 'einfach':
        for (const t of list) {
          const it = single(t, rng);
          if (it) return it;
        }
        return null;
      case 'kurz':
        for (const t of list) {
          const it = short(t);
          if (it) return it;
        }
        return null;
      case 'mehrfach': {
        const it = multiFromStatements(list, rng);
        if (it) return it;
        for (const g of grouped(list).filter((x) => x.length >= 4)) {
          const m = multi(g.slice(0, 14), rng);
          if (m) return m;
        }
        return null;
      }
      case 'zuordnen':
        for (const g of grouped(list.filter(pairable)).filter((x) => x.length >= 3)) {
          const m = match(g.slice(0, 16), rng);
          if (m) return m;
        }
        return null;
      case 'luecke':
        for (const topic of new Set(list.map((t) => t.topic))) {
          const m = gap(list.filter((t) => t.topic === topic).slice(0, 24), rng);
          if (m) return m;
        }
        // Kleine Themen: Sätze verschiedener Themen dürfen gemischt sein
        return gap(list.slice(0, 40), rng);
      case 'offen': {
        const wish = setup.level === 'leicht' ? 1 : setup.level === 'schwer' ? 3 : level;
        const next = openLeft.filter((q) => !openUsed.has(q.id) && !q.covers.some((c) => used.has(`offen:${c}`))).sort((a, b) => Math.abs(a.level - wish) - Math.abs(b.level - wish))[0];
        if (!next) return null;
        openUsed.add(next.id);
        next.covers.forEach((c) => used.add(`offen:${c}`));
        return openItem(next);
      }
    }
  };

  const plan = levelPlan(setup.count, setup.level);
  const levels = shuffle(plan.flatMap((n, i) => Array<Level>(n).fill((i + 1) as Level)), rng);
  // Offene Fragen brauchen Zeit: höchstens jede vierte Aufgabe
  const kinds = [...setup.kinds];
  const maxOpen = kinds.length === 1 ? Infinity : Math.max(1, Math.floor(setup.count / 4));
  const out: Item[] = [];
  const dry = new Set<Kind>();
  let opens = 0;
  for (let i = 0; out.length < setup.count && dry.size < kinds.length && i < setup.count * 12; i++) {
    const kind = kinds[i % kinds.length];
    if (dry.has(kind)) continue;
    if (kind === 'offen' && opens >= maxOpen) {
      dry.add(kind);
      continue;
    }
    const it = make(kind, levels[out.length] ?? 2);
    if (!it) {
      dry.add(kind);
      continue;
    }
    if (kind === 'offen') opens++;
    use(rawOf(it));
    it.parts.forEach((p) => topicCount.set(p.topic, (topicCount.get(p.topic) ?? 0) + 1));
    out.push(it);
  }
  // Auswahl zuerst, Schreiben am Ende – so wie in den meisten Klassenarbeiten
  const place: Record<Kind, number> = { einfach: 0, mehrfach: 0, zuordnen: 1, luecke: 1, kurz: 2, offen: 3 };
  return out.map((it, i) => ({ it, i })).sort((a, b) => place[a.it.kind] - place[b.it.kind] || a.i - b.i).map((x) => x.it);
}

/** Eine andere Aufgabe derselben Art. null: Der Stoff gibt keine weitere her. */
export function replacement(pool: Pool, items: readonly Item[], old: Item, level: TestLevel, rng: Rng = Math.random): Item | null {
  const byId = new Map(pool.raw.map((t) => [`${t.id}|${t.prompt}`, t]));
  const taken = new Set(items.flatMap((it) => it.parts.flatMap((p) => (it.kind === 'offen' ? [`offen:${pool.open.find((q) => q.id === p.id)?.covers[0] ?? p.id}`] : byId.has(`${p.id}|${p.prompt}`) ? factKeys(byId.get(`${p.id}|${p.prompt}`)!) : []))));
  return compose(pool, { count: 1, level, kinds: [old.kind] }, rng, taken)[0] ?? null;
}

/** Geschätzte Bearbeitungszeit in Minuten */
export const estimate = (items: readonly { kind: Kind }[]) => Math.max(1, Math.ceil(items.reduce((n, i) => n + kindOf(i.kind).seconds, 0) / 60));

// ---------------------------------------------------------------- Antworten und Punkte

export type SelfCheck = 'sicher' | 'teilweise' | 'unsicher';
export const SELF_NAMES: Record<SelfCheck, string> = { sicher: 'Sicher', teilweise: 'Teilweise sicher', unsicher: 'Noch unsicher' };

export interface Reply {
  /** einfach, mehrfach: gewählte Nummern · zuordnen, luecke: je Zeile die Nummer rechts bzw. in der Wortliste */
  pick?: (number | null)[];
  text?: string;
  /** offene Frage nach der Abgabe: eigene Einschätzung */
  self?: SelfCheck;
  /** Kurzantwort: nach der Abgabe von Hand anerkannt */
  accepted?: boolean;
}

export type State = 'leer' | 'angefangen' | 'fertig';

export function stateOf(it: Item, r: Reply | undefined): State {
  switch (it.kind) {
    case 'einfach':
    case 'mehrfach':
      return r?.pick?.length ? 'fertig' : 'leer';
    case 'zuordnen':
    case 'luecke': {
      const need = it.kind === 'zuordnen' ? it.left.length : it.sentences.length;
      const n = (r?.pick ?? []).filter((x) => x !== null && x !== undefined).length;
      return !n ? 'leer' : n < need ? 'angefangen' : 'fertig';
    }
    default:
      return r?.text?.trim() ? 'fertig' : 'leer';
  }
}

export type TextCheck = 'richtig' | 'tippfehler' | 'falsch';

const plainKey = (s: string) => answerKey(s.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))));
/** „ä“ darf auch „ae“ geschrieben sein */
const spelled = (s: string) => {
  const long = s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  return [plainKey(s), plainKey(long)];
};

export function checkText(it: Pick<Short, 'solutions' | 'number' | 'exact'>, text: string): TextCheck {
  const said = text.trim();
  if (!said) return 'falsch';
  if (it.number) {
    const clean = said.replace(/\s+/g, ' ').replace(/^-/, '−').replace(/= ?-/, '= −').replace(/^x ?= ?/i, 'x = ').replace(/(\d)\.(\d{1,2})(?!\d)/, '$1,$2');
    const a = valueOf(clean);
    const ok = it.solutions.some((s) => Math.abs(valueOf(s) - a) < 1e-9);
    return ok ? 'richtig' : 'falsch';
  }
  if (it.exact) {
    const bare = (s: string) => s.normalize('NFKD').replace(/\s/g, '');
    if (it.solutions.some((s) => bare(s) === bare(said))) return 'richtig';
    return it.solutions.some((s) => bare(s).toLowerCase() === bare(said).toLowerCase()) ? 'tippfehler' : 'falsch';
  }
  // Mehrere Bedeutungen in einem Eintrag („Wissen, Kenntnis“): Eine davon genügt
  const all = it.solutions.flatMap((s) => [s, ...s.split(/\s*[;,/]\s*/)]).filter((s) => plainKey(s));
  const mine = spelled(said);
  if (all.some((s) => spelled(s).some((x) => mine.includes(x)))) return 'richtig';
  const near = all.some((s) => {
    const k = plainKey(s);
    return !/\d/.test(k) && k.length >= 5 && typos(k, mine[0], 2) <= (k.length >= 10 ? 2 : 1);
  });
  return near ? 'tippfehler' : 'falsch';
}

export interface Mark {
  points: number;
  max: number;
  /** offene Frage ohne eigene Einschätzung: Punkte stehen noch aus */
  pending: boolean;
  /** je Teil der Aufgabe: richtig gelöst? (null: nicht beantwortet) */
  parts: (boolean | null)[];
}

const SELF_POINTS: Record<SelfCheck, number> = { sicher: 1, teilweise: 0.5, unsicher: 0 };

export function mark(it: Item, r: Reply | undefined): Mark {
  const max = it.points;
  const pick = r?.pick ?? [];
  switch (it.kind) {
    case 'einfach': {
      const ok = pick.length ? pick[0] === it.correct : null;
      return { points: ok ? max : 0, max, pending: false, parts: [ok] };
    }
    case 'mehrfach': {
      const hits = pick.filter((i) => i !== null && it.statements[i]?.right).length;
      const slips = pick.length - hits;
      const parts = it.parts.map((_, p) => (pick.length ? it.statements.every((s, i) => s.part !== p || s.right === pick.includes(i)) : null));
      return { points: Math.max(0, hits - slips), max, pending: false, parts };
    }
    case 'zuordnen': {
      const parts = it.left.map((_, i) => (pick[i] === null || pick[i] === undefined ? null : pick[i] === it.pairs[i]));
      return { points: parts.filter(Boolean).length, max, pending: false, parts };
    }
    case 'luecke': {
      const parts = it.sentences.map((s, i) => (pick[i] === null || pick[i] === undefined ? null : pick[i] === s.solution));
      return { points: parts.filter(Boolean).length, max, pending: false, parts };
    }
    case 'kurz': {
      if (!r?.text?.trim()) return { points: 0, max, pending: false, parts: [null] };
      const c = r.accepted ? 'richtig' : checkText(it, r.text);
      return { points: c === 'richtig' ? max : c === 'tippfehler' ? max / 2 : 0, max, pending: false, parts: [c !== 'falsch'] };
    }
    case 'offen': {
      if (!r?.text?.trim()) return { points: 0, max, pending: false, parts: [null] };
      if (!r.self) return { points: 0, max, pending: true, parts: [null] };
      return { points: max * SELF_POINTS[r.self], max, pending: false, parts: [r.self === 'sicher'] };
    }
  }
}

/** Was wurde geantwortet, in Worten – für Auswertung und Fehlerliste. Je Teil der Aufgabe eine Angabe. */
export function saidIn(it: Item, r: Reply | undefined): string[] {
  const pick = r?.pick ?? [];
  switch (it.kind) {
    case 'einfach':
      return [pick.length ? (it.answers[pick[0]!] ?? '') : ''];
    case 'mehrfach':
      return it.parts.map((p, i) => {
        const s = it.statements.findIndex((x) => x.part === i);
        return s < 0 || !pick.length ? '' : it.statements[s].right === pick.includes(s) ? p.answer : it.statements[s].right ? LEFT_OUT : (p.wrong[0] ?? '');
      });
    case 'zuordnen':
      return it.left.map((_, i) => (pick[i] === null || pick[i] === undefined ? '' : (it.right[pick[i]!] ?? '')));
    case 'luecke':
      return it.sentences.map((_, i) => (pick[i] === null || pick[i] === undefined ? '' : (it.bank[pick[i]!] ?? '')));
    default:
      return [r?.text?.trim() ?? ''];
  }
}
