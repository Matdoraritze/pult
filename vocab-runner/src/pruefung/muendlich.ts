// Mündliche Prüfung: Fragen der Reihe nach, eigene Antwort, dann Musterantwort und eigene Einschätzung. Der Abgleich
// zählt nur, welche Schlüsselbegriffe vorkommen. Ob eine Antwort stimmt, entscheidet die lernende Person selbst.
import { shelf } from '../vocab/ablage';
import { uid } from '../vocab/text';
import { matchTerms } from '../lernen/begriffe';
import { noteOpen } from '../lernen/fehler';
import type { Level, SubjectId } from '../lernen/typen';
import type { SelfCheck } from './aufgaben';
import { OPEN_NAMES, type OpenKind, type OpenQuestion } from './offen';

export interface Turn {
  q: OpenQuestion;
  text: string;
  /** nach „Musterantwort zeigen“ */
  shown?: boolean;
  found: string[];
  missing: string[];
  self?: SelfCheck;
}

export interface Talk {
  id: string;
  subject: SubjectId;
  title: string;
  startedAt: number;
  endedAt?: number;
  at: number;
  turns: Turn[];
}
export interface TalkBook {
  running: Talk | null;
  done: Talk[];
  /** Spracheingabe: Hinweis zur Verarbeitung gelesen und zugestimmt */
  dictation: boolean;
}
export const MAX_TALKS = 20;
const CHECKS: readonly SelfCheck[] = ['sicher', 'teilweise', 'unsicher'];

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

function cleanQuestion(raw: unknown): OpenQuestion | null {
  const q = raw as Partial<OpenQuestion> | null;
  if (!q || typeof q !== 'object' || typeof q.id !== 'string' || typeof q.prompt !== 'string' || typeof q.model !== 'string') return null;
  return {
    id: q.id,
    kind: q.kind && q.kind in OPEN_NAMES ? (q.kind as OpenKind) : 'beschreiben',
    topic: String(q.topic ?? ''),
    level: q.level === 1 || q.level === 3 ? q.level : 2,
    prompt: q.prompt,
    model: q.model,
    points: texts(q.points).length ? texts(q.points) : [q.model],
    terms: texts(q.terms),
    covers: texts(q.covers),
    ...(typeof q.where === 'string' && q.where ? { where: q.where } : {}),
  };
}

function cleanTalk(raw: unknown): Talk | null {
  const t = raw as Partial<Talk> | null;
  if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !Array.isArray(t.turns)) return null;
  const turns = t.turns.flatMap((x): Turn[] => {
    const q = cleanQuestion(x?.q);
    const self = CHECKS.find((s) => s === x?.self);
    return q ? [{ q, text: String(x.text ?? '').slice(0, 6000), ...(x.shown ? { shown: true } : {}), found: texts(x.found), missing: texts(x.missing), ...(self ? { self } : {}) }] : [];
  });
  if (!turns.length) return null;
  return {
    id: t.id,
    subject: (['vokabeln', 'geschichte', 'mathe', 'chemie', 'bio', 'geo'] as const).find((s) => s === t.subject) ?? 'bio',
    title: String(t.title ?? ''),
    startedAt: num(t.startedAt),
    ...(num(t.endedAt) ? { endedAt: num(t.endedAt) } : {}),
    at: Math.min(turns.length - 1, Math.floor(num(t.at))),
    turns,
  };
}

const newest = (list: Talk[]) => list.sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0)).slice(0, MAX_TALKS);

export const talks = shelf<TalkBook>({
  key: 'muendlich',
  version: 1,
  empty: () => ({ running: null, done: [], dictation: false }),
  clean(raw) {
    const b = raw as Partial<TalkBook> | null;
    if (!b || typeof b !== 'object') return null;
    const r = cleanTalk(b.running);
    return { running: r && !r.endedAt ? r : null, done: newest((Array.isArray(b.done) ? b.done : []).map(cleanTalk).filter((t): t is Talk => !!t?.endedAt)), dictation: b.dictation === true };
  },
  merge(mine, theirs) {
    const by = new Map([...theirs.done, ...mine.done].map((t) => [t.id, t]));
    // Eine ältere Sicherung kann ein Gespräch noch offen zeigen, das hier längst beendet ist
    const open = theirs.running && !by.has(theirs.running.id) ? theirs.running : null;
    return { running: mine.running ?? open, done: newest([...by.values()]), dictation: mine.dictation };
  },
  isEmpty: (b) => !b.running && !b.done.length && !b.dictation,
});

export type TalkLevel = 'leicht' | 'mittel' | 'schwer' | 'gemischt';
export const TALK_LEVELS: readonly { id: TalkLevel; name: string; text: string }[] = [
  { id: 'leicht', name: 'Leicht', text: 'Begriffe erklären' },
  { id: 'mittel', name: 'Mittel', text: 'Beschreiben und begründen' },
  { id: 'schwer', name: 'Schwer', text: 'Vergleichen und zusammenfassen' },
  { id: 'gemischt', name: 'Gemischt', text: 'Von leicht nach schwer' },
];

/** Fragen auswählen: gewünschte Stufe zuerst, jede Sache nur einmal, möglichst verschiedene Themen und Frageformen. */
export function pickQuestions(all: readonly OpenQuestion[], count: number, level: TalkLevel, rng: () => number = Math.random): OpenQuestion[] {
  const want: Level | null = level === 'leicht' ? 1 : level === 'mittel' ? 2 : level === 'schwer' ? 3 : null;
  const pool = all.map((q) => ({ q, r: rng() }));
  const used = new Set<string>();
  const topics = new Map<string, number>();
  const kinds = new Map<string, number>();
  const out: OpenQuestion[] = [];
  while (out.length < count) {
    const goal = want ?? ((1 + (out.length % 3)) as Level);
    let best: { q: OpenQuestion; cost: number } | null = null;
    for (const { q, r } of pool) {
      if (out.includes(q) || q.covers.some((c) => used.has(c))) continue;
      const cost = Math.abs(q.level - goal) * 10 + (topics.get(q.topic) ?? 0) * 2 + (kinds.get(q.kind) ?? 0) + r;
      if (!best || cost < best.cost) best = { q, cost };
    }
    if (!best) break;
    out.push(best.q);
    best.q.covers.forEach((c) => used.add(c));
    topics.set(best.q.topic, (topics.get(best.q.topic) ?? 0) + 1);
    kinds.set(best.q.kind, (kinds.get(best.q.kind) ?? 0) + 1);
  }
  return out.map((q, i) => ({ q, i })).sort((a, b) => a.q.level - b.q.level || a.i - b.i).map((x) => x.q);
}

export function beginTalk(o: { subject: SubjectId; title: string; questions: readonly OpenQuestion[] }, now = Date.now()): Talk {
  const t: Talk = { id: uid('mu'), subject: o.subject, title: o.title, startedAt: now, at: 0, turns: o.questions.map((q) => ({ q, text: '', found: [], missing: [] })) };
  talks.set({ ...talks.get(), running: t });
  return t;
}

function patchTurn(change: (t: Turn) => Turn) {
  const b = talks.get();
  const r = b.running;
  if (r) talks.set({ ...b, running: { ...r, turns: r.turns.map((t, i) => (i === r.at ? change(t) : t)) } });
}

export const say = (text: string) => patchTurn((t) => (t.shown ? t : { ...t, text }));

/** Musterantwort aufdecken. Danach ist die eigene Antwort fest – sonst wäre der Vergleich keiner mehr. */
export const reveal = () => patchTurn((t) => ({ ...t, shown: true, ...matchTerms(t.text, t.q.terms) }));
export const judge = (self: SelfCheck) => patchTurn((t) => ({ ...t, self }));

/** Die Einschätzung der offenen Frage in der Fehlerliste verbuchen */
function noteTurn(r: Talk, now: number) {
  const t = r.turns[r.at];
  if (t?.shown && t.self) noteOpen({ id: t.q.id, subject: r.subject, topic: t.q.topic, prompt: t.q.prompt, model: t.q.model, terms: t.q.terms, level: t.q.level, ...(t.q.where ? { where: t.q.where } : {}) }, t.text, t.self === 'sicher', 'muendlich', now);
}

/** Weiter zur nächsten Frage – nach der letzten ist die Prüfung zu Ende. */
export function nextTurn(now = Date.now()): Talk | null {
  const b = talks.get();
  const r = b.running;
  if (!r) return null;
  if (r.at < r.turns.length - 1) {
    noteTurn(r, now);
    talks.set({ ...b, running: { ...r, at: r.at + 1 } });
    return null;
  }
  return finishTalk(now);
}

/** Beenden – auch vorzeitig. Fragen ohne Antwort und Einschätzung stehen nicht im Ergebnis. */
export function finishTalk(now = Date.now()): Talk | null {
  const b = talks.get();
  if (!b.running) return null;
  // Auch wer gleich nach der Einschätzung aufhört, findet die Frage in der Fehlerliste
  noteTurn(b.running, now);
  const turns = b.running.turns.filter((t) => t.shown);
  if (!turns.length) {
    talks.set({ ...b, running: null });
    return null;
  }
  const done: Talk = { ...b.running, turns, at: 0, endedAt: now };
  talks.set({ ...b, running: null, done: newest([done, ...b.done]) });
  return done;
}

export const findTalk = (id: string) => talks.get().done.find((t) => t.id === id) ?? null;
export function removeTalk(id: string): Talk | null {
  const t = findTalk(id);
  if (t) talks.set({ ...talks.get(), done: talks.get().done.filter((x) => x.id !== id) });
  return t;
}
export const restoreTalk = (t: Talk) => talks.set({ ...talks.get(), done: newest([t, ...talks.get().done.filter((x) => x.id !== t.id)]) });
/** Alle Ergebnisse löschen („Statistik zurücksetzen“) */
export const clearTalks = () => talks.set({ ...talks.get(), running: null, done: [] });
export const allowDictation = (on: boolean) => talks.set({ ...talks.get(), dictation: on });

export interface TalkResult {
  sure: number;
  partly: number;
  unsure: number;
  /** Themen, bei denen mindestens eine Frage nicht sicher war */
  relearn: string[];
}
export function talkResult(t: Talk): TalkResult {
  const n = (s: SelfCheck) => t.turns.filter((x) => x.self === s).length;
  const relearn = [...new Set(t.turns.filter((x) => x.self !== 'sicher').map((x) => x.q.topic))];
  return { sure: n('sicher'), partly: n('teilweise'), unsure: n('unsicher'), relearn };
}
