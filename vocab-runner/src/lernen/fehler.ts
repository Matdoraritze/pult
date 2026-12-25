// Fehlerliste: jede Frage, die danebenging, einmal – mit Zahl der Fehler und dem Termin der nächsten Wiederholung.
// Eine Frage gilt als gelernt, wenn sie an drei verschiedenen Tagen richtig war. Der Abstand wächst dabei (1, dann 3
// Tage). Wer nicht wiederholt, verliert nichts: Ein Termin läuft nicht ab, die Frage wartet einfach.
import type { Question } from '../game/quiz';
import { shelf } from '../vocab/ablage';
import { questionCaption } from '../vocab/languages';
import type { AnswerRecord, LangCode } from '../vocab/types';
import type { QuestionMeta } from './quelle';
import { dayKey } from './stand';
import type { Level, SubjectId } from './typen';

export type Origin = 'lauf' | 'quiz' | 'pruefung' | 'muendlich';
export const ORIGIN_NAMES: Record<Origin, string> = { lauf: 'Runner', quiz: 'Quiz', pruefung: 'Prüfung', muendlich: 'Mündlich' };

export interface Mistake {
  key: string;
  subject: SubjectId;
  topic: string;
  listId: string;
  entryId: string;
  asked: 'term' | 'translation';
  caption?: string;
  prompt: string;
  answer: string;
  /** zuletzt stattdessen gewählt oder geschrieben */
  chosen: string;
  /** falsche Antworten, die zur Wahl standen */
  wrong: string[];
  explain?: string;
  source?: string;
  where?: string;
  level?: Level;
  /** offene Frage: Schlüsselbegriffe der Musterantwort (`answer` ist dann die Musterantwort) */
  open?: string[];
  from: Origin;
  /** so oft falsch */
  count: number;
  first: number;
  last: number;
  /** richtige Wiederholungen seit dem letzten Fehler, höchstens eine je Tag */
  right: number;
  /** Zeitpunkt der letzten gezählten Wiederholung */
  rightAt: number;
  /** ab dann steht die Frage wieder an */
  due: number;
  /** gelernt am … */
  done?: number;
}

export interface MistakeBook {
  items: Mistake[];
  /** Frühere Fehler aus dem Spielstand sind schon übernommen */
  seeded: boolean;
}

/** So viele Tage muss eine Frage richtig sein, bis sie als gelernt gilt */
export const RIGHT_TO_LEARN = 3;
/** Tage bis zur nächsten Wiederholung nach der ersten und zweiten richtigen */
const GAPS = [1, 3];
const DAY = 86_400_000;
export const MAX_ITEMS = 300;

/** Dieselbe Frage hat denselben Schlüssel. Rechenaufgaben haben je Aufgabenart nur eine Kennung, darum zählt die Aufgabe mit. */
export const mistakeKey = (r: Pick<AnswerRecord, 'listId' | 'entryId' | 'asked' | 'prompt' | 'subject'>) => [r.listId, r.entryId, r.asked, r.subject === 'mathe' ? r.prompt : ''].join('|');

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const pos = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const texts = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x).slice(0, n).map((x) => x.slice(0, 200)) : []);

function cleanItem(raw: unknown): Mistake | null {
  const m = raw as Partial<Mistake> | null;
  if (!m || typeof m !== 'object' || !str(m.key, 400) || !str(m.prompt, 400) || !str(m.answer, 1200)) return null;
  return {
    key: str(m.key, 400),
    subject: (['vokabeln', 'geschichte', 'mathe', 'chemie', 'bio', 'geo'] as const).find((s) => s === m.subject) ?? 'vokabeln',
    topic: str(m.topic, 200),
    listId: str(m.listId, 80),
    entryId: str(m.entryId, 200),
    asked: m.asked === 'translation' ? 'translation' : 'term',
    ...(m.caption ? { caption: str(m.caption, 200) } : {}),
    prompt: str(m.prompt, 400),
    answer: str(m.answer, 1200),
    chosen: str(m.chosen, 1200),
    wrong: texts(m.wrong, 6),
    ...(m.explain ? { explain: str(m.explain, 400) } : {}),
    ...(m.source ? { source: str(m.source, 400) } : {}),
    ...(m.where ? { where: str(m.where, 200) } : {}),
    ...(m.level === 1 || m.level === 2 || m.level === 3 ? { level: m.level } : {}),
    ...(Array.isArray(m.open) ? { open: texts(m.open, 12) } : {}),
    from: (['lauf', 'quiz', 'pruefung', 'muendlich'] as const).find((s) => s === m.from) ?? 'lauf',
    count: Math.max(1, pos(m.count)),
    first: pos(m.first),
    last: pos(m.last),
    right: Math.min(RIGHT_TO_LEARN, pos(m.right)),
    rightAt: pos(m.rightAt),
    due: pos(m.due),
    ...(pos(m.done) ? { done: pos(m.done) } : {}),
  };
}

/** Voll: Gelerntes fällt zuerst heraus, dann das, was am längsten zurückliegt. */
function trim(items: Mistake[]): Mistake[] {
  if (items.length <= MAX_ITEMS) return items;
  const keep = new Set([...items].sort((a, b) => Number(!!a.done) - Number(!!b.done) || b.last - a.last).slice(0, MAX_ITEMS));
  return items.filter((m) => keep.has(m));
}

export const mistakes = shelf<MistakeBook>({
  key: 'fehlerliste',
  version: 1,
  empty: () => ({ items: [], seeded: false }),
  clean(raw) {
    const b = raw as Partial<MistakeBook> | null;
    if (!b || typeof b !== 'object' || !Array.isArray(b.items)) return null;
    return { items: trim(b.items.map(cleanItem).filter((m): m is Mistake => !!m)), seeded: b.seeded === true };
  },
  // Dieselbe Frage aus zwei Ständen: Der jüngere Eintrag gilt
  merge(mine, theirs) {
    const by = new Map(mine.items.map((m) => [m.key, m]));
    for (const m of theirs.items) if ((by.get(m.key)?.last ?? -1) < m.last) by.set(m.key, m);
    return { items: trim([...by.values()].sort((a, b) => b.last - a.last)), seeded: true };
  },
  isEmpty: (b) => !b.items.length,
});

// ---------------------------------------------------------------- Eintragen

/** Nach einem Fehler: eintragen oder Zähler erhöhen. Die Frage steht sofort wieder an. */
export function withMistake(items: readonly Mistake[], r: AnswerRecord, from: Origin, open?: string[]): Mistake[] {
  const key = mistakeKey(r);
  const old = items.find((m) => m.key === key);
  const at = r.at || Date.now();
  const next: Mistake = {
    key,
    subject: r.subject ?? 'vokabeln',
    topic: r.topic ?? (r.listId ? `liste.${r.listId}` : ''),
    listId: r.listId,
    entryId: r.entryId,
    asked: r.asked,
    ...(r.caption ? { caption: r.caption } : {}),
    prompt: r.prompt,
    answer: r.correctAnswer,
    chosen: r.chosen,
    wrong: [...new Set([...(r.options ?? []).filter((o) => o !== r.correctAnswer), ...(old?.wrong ?? [])])].slice(0, 4),
    ...(r.explain ? { explain: r.explain } : {}),
    ...(r.source ? { source: r.source } : {}),
    ...(r.where ? { where: r.where } : {}),
    ...(r.level ? { level: r.level } : {}),
    ...(open ? { open } : {}),
    from,
    count: (old?.count ?? 0) + 1,
    first: old?.first ?? at,
    last: at,
    right: 0,
    rightAt: 0,
    due: at,
  };
  return trim([next, ...items.filter((m) => m.key !== key)]);
}

/** Nach einer richtigen Antwort: ein Schritt weiter, höchstens einer je Tag. null: Die Frage steht nicht in der Liste. */
export function withSuccess(items: readonly Mistake[], key: string, at: number): Mistake[] | null {
  const m = items.find((x) => x.key === key);
  if (!m || m.done || (m.rightAt && dayKey(m.rightAt) === dayKey(at))) return null;
  const right = m.right + 1;
  const next: Mistake = { ...m, right, rightAt: at, due: at + (GAPS[right - 1] ?? 0) * DAY, ...(right >= RIGHT_TO_LEARN ? { done: at } : {}) };
  return items.map((x) => (x === m ? next : x));
}

/** Woher die nächsten Antworten kommen – nur für die Anzeige in der Liste. */
let origin: Origin = 'lauf';
export function setOrigin(o: Origin) {
  origin = o;
}

/** Wird bei jeder verbuchten Antwort aufgerufen (Runner, Quiz, Prüfung). */
export function noteAnswer(r: AnswerRecord) {
  const b = mistakes.get();
  const items = r.correct ? withSuccess(b.items, mistakeKey(r), r.at || Date.now()) : withMistake(b.items, r, origin);
  if (items) mistakes.set({ ...b, items });
}

/** Offene Frage aus mündlicher Prüfung oder Prüfungsmodus: Die eigene Einschätzung entscheidet. */
export function noteOpen(q: { id: string; subject: SubjectId; topic: string; prompt: string; model: string; terms: string[]; where?: string; level: Level }, said: string, sure: boolean, from: Origin, at = Date.now()) {
  const r: AnswerRecord = { listId: '', entryId: q.id, prompt: q.prompt, correctAnswer: q.model, chosen: said, correct: sure, asked: 'term', at, subject: q.subject, topic: q.topic, level: q.level, ...(q.where ? { where: q.where } : {}) };
  const b = mistakes.get();
  const items = sure ? withSuccess(b.items, mistakeKey(r), at) : withMistake(b.items, r, from, q.terms);
  if (items) mistakes.set({ ...b, items });
}

/**
 * Beim ersten Start mit Fehlerliste: die letzten Fehler aus dem Spielstand übernehmen (dort stehen die neuesten vorn).
 * @param open  Ging die Frage beim letzten Mal noch daneben? Was inzwischen richtig war, muss nicht in die Liste.
 */
export function seedMistakes(old: readonly AnswerRecord[], open: (r: AnswerRecord) => boolean = () => true) {
  const b = mistakes.get();
  if (b.seeded) return;
  let items: Mistake[] = [];
  const known = new Set(b.items.map((m) => m.key));
  for (const r of [...old].reverse()) if (r.entryId && !known.has(mistakeKey(r)) && open(r)) items = withMistake(items, r, 'lauf');
  mistakes.set({ items: trim([...b.items, ...items]), seeded: true });
}

// ---------------------------------------------------------------- Liste lesen und verwalten

/** Termine gelten für den ganzen Tag: Wer gestern Abend geübt hat, ist heute Mittag schon wieder dran. */
export const isDue = (m: Mistake, now: number) => !m.done && (m.due <= now || startOfDay(m.due) <= startOfDay(now));
export const openMistakes = (items: readonly Mistake[]) => items.filter((m) => !m.done);
/** Was jetzt dran ist: am häufigsten falsch zuerst */
export const dueMistakes = (items: readonly Mistake[], now: number) => items.filter((m) => isDue(m, now)).sort((a, b) => b.count - b.right - (a.count - a.right) || b.last - a.last);

/** „heute“, „morgen“, „in 3 Tagen“ */
export function dueText(m: Mistake, now: number): string {
  if (m.done) return 'gelernt';
  if (isDue(m, now)) return 'jetzt dran';
  const days = Math.max(1, Math.round((startOfDay(m.due) - startOfDay(now)) / DAY));
  return days === 1 ? 'morgen wieder' : `in ${days} Tagen`;
}
const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0);

export function removeMistakes(keys: readonly string[]): Mistake[] {
  const drop = new Set(keys);
  const b = mistakes.get();
  const gone = b.items.filter((m) => drop.has(m.key));
  if (gone.length) mistakes.set({ ...b, items: b.items.filter((m) => !drop.has(m.key)) });
  return gone;
}

/** Entfernte Einträge zurückholen (Rückgängig). */
export function restoreMistakes(gone: readonly Mistake[]) {
  const b = mistakes.get();
  const have = new Set(b.items.map((m) => m.key));
  mistakes.set({ ...b, items: [...b.items, ...gone.filter((m) => !have.has(m.key))].sort((a, c) => c.last - a.last) });
}

/** Alles vergessen („Statistik zurücksetzen“). seeded bleibt, damit nichts Altes zurückkommt. */
export const clearMistakes = () => mistakes.set({ items: [], seeded: true });

/** Eintrag wieder als Frage mit drei Antworten. null: Es sind keine falschen Antworten bekannt. */
export function questionOfMistake(m: Mistake, index: number, list?: { sourceLang: LangCode; targetLang: LangCode }): Question | null {
  const wrong = m.wrong.filter((w) => w !== m.answer);
  if (m.open || wrong.length < 2) return null;
  const answers = [m.answer, ...wrong.slice(0, 2)];
  const meta: QuestionMeta = {
    subject: m.subject,
    topic: m.topic,
    entryId: m.entryId,
    listId: m.listId,
    asked: m.asked,
    index,
    full: answers,
    ...(m.explain ? { explain: m.explain } : {}),
    ...(m.source ? { source: m.source } : {}),
    ...(m.where ? { where: m.where } : {}),
    ...(m.level ? { level: m.level } : {}),
  };
  const [lang, promptLang]: LangCode[] = !list ? ['de', 'de'] : m.asked === 'term' ? [list.targetLang, list.sourceLang] : [list.sourceLang, list.targetLang];
  return { caption: captionOf(m, list), prompt: m.prompt, answers, correctIndex: 0, lang, promptLang, meta };
}

/** Einleitung zur Frage. Bei Vokabeln steht sie nicht im Eintrag, sondern ergibt sich aus der Sprache der Liste. */
export function captionOf(m: Mistake, list?: { sourceLang: LangCode }): string {
  return m.caption ?? (m.subject === 'vokabeln' ? questionCaption(list?.sourceLang ?? 'other', m.asked, m.prompt) : '');
}
