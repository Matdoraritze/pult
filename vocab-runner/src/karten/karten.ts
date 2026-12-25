// Lernkarten: Stapel aus dem, was schon da ist (Vokabellisten, eigenes Material, eingebaute Themen), und eigene Stapel.
//
// Für Vorhandenes wird nichts kopiert: Ein Stapel zu einer Liste zeigt deren Vokabeln, und „Sicher“, „Unsicher“ und
// „Wiederholen“ sind dieselben Leitner-Fächer, nach denen auch der Runner auswählt. Es gibt also nie zwei Lernstände zum
// selben Wort. Eigene Karten haben ihr Fach selbst dabei.
import { subject as subjectOf, SUBJECTS } from '../lernen/faecher';
import { KIND_NAMES, type Card, type Material } from '../lernen/material';
import type { SubjectId, Task, TaskSource } from '../lernen/typen';
import { shelf } from '../vocab/ablage';
import { emptyStats } from '../vocab/srs';
import { fold, tidy, uid } from '../vocab/text';
import type { LangCode, VocabList, WordStats } from '../vocab/types';

export type Rating = 'wiederholen' | 'unsicher' | 'sicher';
export type Status = Rating | 'neu';
export const RATINGS: readonly Rating[] = ['wiederholen', 'unsicher', 'sicher'];
export const STATUS_NAMES: Record<Status, string> = { neu: 'Neu', wiederholen: 'Wiederholen', unsicher: 'Unsicher', sicher: 'Sicher' };

/** Leitner-Fach → Status: ab Fach 4 gilt ein Wort im ganzen Programm als sicher gelernt. */
export function statusOf(stats: WordStats | undefined): Status {
  if (!stats || !stats.seen) return 'neu';
  return stats.box >= 4 ? 'sicher' : stats.box >= 1 ? 'unsicher' : 'wiederholen';
}

/** Selbsteinschätzung: verschiebt das Fach, zählt aber nicht als richtige oder falsche Antwort – geprüft hat es ja niemand. */
export function rateStats(prev: WordStats | undefined, rating: Rating, now: number): WordStats {
  const st = { ...emptyStats(), ...prev };
  const box = rating === 'sicher' ? Math.min(5, Math.max(4, st.box + 1)) : rating === 'unsicher' ? Math.max(1, Math.min(3, st.box)) : 0;
  return { ...st, box, seen: st.seen + 1, lastSeen: now };
}

// ---------------------------------------------------------------- Gespeichertes

export interface OwnCard {
  id: string;
  front: string;
  back: string;
  /** kurze Erklärung unter der Antwort */
  note?: string;
  /** Bild auf der Vorderseite (Kennung in cardImages) */
  image?: string;
  /** Woher die Karte stammt („map:<id>:<knoten>“) – daran erkennt ein zweiter Durchgang, dass es sie schon gibt */
  from?: string;
  createdAt: number;
  stats?: WordStats;
}

export interface OwnDeck {
  id: string;
  name: string;
  subject: SubjectId;
  topic: string;
  cards: OwnCard[];
  createdAt: number;
  updatedAt: number;
}

/** Ein angefangener Durchgang */
export interface Session {
  /** Karten in der Reihenfolge, in der sie noch kommen; die erste liegt oben */
  queue: string[];
  /** Einschätzungen in diesem Durchgang */
  marks: Record<string, Rating>;
  total: number;
  /** nur die schwierigen */
  hard: boolean;
}

export interface Use {
  /** zuletzt gelernt */
  at: number;
  /** Rückseite zuerst */
  flip: boolean;
  session: Session | null;
}

export interface CardBook {
  own: OwnDeck[];
  use: Record<string, Use>;
}

export const MAX_CARDS = 1000;
const MAX_SIDE = 600;

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const text = (v: unknown, max = MAX_SIDE) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const isRating = (v: unknown): v is Rating => RATINGS.includes(v as Rating);

function cleanStats(v: unknown): WordStats | undefined {
  const s = v as Partial<WordStats> | null;
  if (!s || typeof s !== 'object' || !num(s.seen)) return undefined;
  return { box: Math.min(5, Math.floor(num(s.box))), seen: num(s.seen), correct: num(s.correct), wrong: num(s.wrong), streak: num(s.streak), lastSeen: num(s.lastSeen) };
}

function cleanCard(v: unknown): OwnCard | null {
  const c = v as Partial<OwnCard> | null;
  if (!c || typeof c !== 'object') return null;
  const front = text(c.front);
  const back = text(c.back);
  const image = text(c.image, 60);
  if ((!front && !image) || !back) return null;
  const stats = cleanStats(c.stats);
  return {
    id: text(c.id, 60) || uid('c'),
    front,
    back,
    createdAt: num(c.createdAt),
    ...(text(c.note) ? { note: text(c.note) } : {}),
    ...(image ? { image } : {}),
    ...(text(c.from, 200) ? { from: text(c.from, 200) } : {}),
    ...(stats ? { stats } : {}),
  };
}

function cleanDeck(v: unknown): OwnDeck | null {
  const d = v as Partial<OwnDeck> | null;
  if (!d || typeof d !== 'object' || !text(d.id, 60)) return null;
  const cards = (Array.isArray(d.cards) ? d.cards : []).map(cleanCard).filter((c): c is OwnCard => !!c);
  const seen = new Set<string>();
  return {
    id: text(d.id, 60),
    name: text(d.name, 60) || 'Stapel',
    subject: SUBJECTS.some((s) => s.id === d.subject) ? d.subject! : 'vokabeln',
    topic: text(d.topic, 60),
    cards: cards.filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, MAX_CARDS),
    createdAt: num(d.createdAt),
    updatedAt: num(d.updatedAt),
  };
}

function cleanSession(v: unknown): Session | null {
  const s = v as Partial<Session> | null;
  if (!s || typeof s !== 'object' || !Array.isArray(s.queue)) return null;
  const queue = s.queue.filter((id): id is string => typeof id === 'string');
  if (!queue.length) return null;
  const marks = Object.fromEntries(Object.entries(s.marks && typeof s.marks === 'object' ? s.marks : {}).filter(([, r]) => isRating(r)));
  return { queue, marks, total: Math.max(num(s.total), new Set([...queue, ...Object.keys(marks)]).size), hard: s.hard === true };
}

const emptyBook = (): CardBook => ({ own: [], use: {} });

function cleanUse(v: unknown): Record<string, Use> {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(
    Object.entries(v as Record<string, Partial<Use> | null>)
      .filter(([, u]) => u && typeof u === 'object')
      .map(([id, u]) => [id, { at: num(u!.at), flip: u!.flip === true, session: cleanSession(u!.session) }]),
  );
}

export const cardBook = shelf<CardBook>({
  key: 'karten',
  version: 1,
  empty: emptyBook,
  clean(raw) {
    const b = raw as Partial<CardBook> | null;
    if (!b || typeof b !== 'object' || !Array.isArray(b.own)) return null;
    const own = b.own.map(cleanDeck).filter((d): d is OwnDeck => !!d);
    if (b.own.length && !own.length) return null;
    return { own, use: cleanUse(b.use) };
  },
  merge(mine, theirs) {
    const own = [...mine.own];
    for (const d of theirs.own) {
      const i = own.findIndex((x) => x.id === d.id);
      if (i < 0) {
        own.push(d);
        continue;
      }
      // Karten vereinigen; bei derselben Karte gilt der Stand, der öfter gelernt wurde
      const cards = own[i].cards.map((c) => {
        const other = d.cards.find((x) => x.id === c.id);
        return other && (other.stats?.seen ?? 0) > (c.stats?.seen ?? 0) ? { ...c, stats: other.stats } : c;
      });
      own[i] = { ...own[i], cards: [...cards, ...d.cards.filter((x) => !cards.some((c) => c.id === x.id))].slice(0, MAX_CARDS) };
    }
    const use = { ...theirs.use };
    for (const [id, u] of Object.entries(mine.use)) if (!use[id] || use[id].at <= u.at) use[id] = u;
    return { own, use };
  },
  isEmpty: (b) => !b.own.length && !Object.keys(b.use).length,
});

/** Bilder eigener Karten liegen getrennt: Jede Einschätzung speichert den Stapel neu, die Bilder ändern sich dabei nicht. */
export const cardImages = shelf<Record<string, string>>({
  key: 'kartenbilder',
  version: 1,
  empty: () => ({}),
  clean: (raw) => (raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/.test(v))) : null),
  merge: (mine, theirs) => ({ ...theirs, ...mine }),
  isEmpty: (v) => !Object.keys(v).length,
});

// ---------------------------------------------------------------- Stapel aus allen Quellen

export type DeckKind = 'eigen' | 'liste' | 'material' | 'thema';
export const DECK_KINDS: Record<DeckKind, string> = { eigen: 'Eigene Stapel', liste: 'Vokabellisten', material: 'Eigenes Material', thema: 'Eingebaute Themen' };

/** Eine Karte, wie sie auf dem Tisch liegt */
export interface FlashCard {
  id: string;
  front: string;
  back: string;
  /** kleine Zeile über der Frage */
  caption?: string;
  note?: string;
  image?: string;
  topic?: string;
  /** Fundstelle im Material oder Herkunft */
  source?: string;
  frontLang?: LangCode;
  backLang?: LangCode;
  stats?: WordStats;
}

export interface Deck {
  id: string;
  kind: DeckKind;
  /** Kennung der Liste, des Materials, des Themas oder des eigenen Stapels */
  ref: string;
  name: string;
  subject: SubjectId;
  topic?: string;
  cards: readonly FlashCard[];
}

const PREFIX: Record<DeckKind, string> = { eigen: 'eigen', liste: 'liste', material: 'material', thema: 'thema' };
export const deckId = (kind: DeckKind, ref: string) => `${PREFIX[kind]}:${ref}`;
export function parseDeckId(id: string): { kind: DeckKind; ref: string } | null {
  const i = id.indexOf(':');
  const kind = id.slice(0, i) as DeckKind;
  return i > 0 && kind in PREFIX && id.length > i + 1 ? { kind, ref: id.slice(i + 1) } : null;
}

export const listDeck = (l: VocabList): Deck => ({
  id: deckId('liste', l.id),
  kind: 'liste',
  ref: l.id,
  name: l.name,
  subject: 'vokabeln',
  cards: l.entries.map((e) => ({ id: e.id, front: e.term, back: e.translation, frontLang: l.sourceLang, backLang: l.targetLang, stats: e.stats })),
});

/** Kennung, unter der eine Materialfrage ihren Lernstand führt (dieselbe wie im Runner, siehe runde.ts) */
export const taskIdOf = (m: Pick<Material, 'id'>, c: Pick<Card, 'id'>) => `m:${m.id}:${c.id}`;

/** „Stimmt das?“-Fragen und Lückentexte ergeben ohne ihre Auswahl keine Karte */
export const fitsCard = (c: Card) => c.on && !!c.prompt.trim() && !!c.answer.trim() && c.kind !== 'aussage' && !/^welche\b.*\b(?:nicht|falsch)\b/i.test(c.prompt);

export const materialDeck = (m: Material, tasks: Readonly<Record<string, WordStats>>): Deck => ({
  id: deckId('material', m.id),
  kind: 'material',
  ref: m.id,
  name: m.name,
  subject: m.subject,
  cards: m.cards.filter(fitsCard).map((c) => {
    const topic = c.topic ? m.topics?.find((t) => t.id === c.topic)?.title : KIND_NAMES[c.kind];
    const note = c.explain || c.source;
    return {
      id: taskIdOf(m, c),
      front: c.prompt,
      back: c.answer,
      ...(note && fold(note) !== fold(c.answer) ? { note } : {}),
      ...(topic ? { topic } : {}),
      ...(c.page !== undefined ? { source: m.pages[c.page]?.name || `Seite ${c.page + 1}` } : {}),
      stats: tasks[taskIdOf(m, c)],
    };
  }),
});

export function topicDeck(id: string, sources: readonly TaskSource[], tasks: Readonly<Record<string, WordStats>>): Deck | null {
  const subject = SUBJECTS.find((s) => s.topics.some((t) => t.id === id));
  const list = sources.find((s) => s.topic === id)?.tasks;
  if (!subject || !list?.length) return null;
  return { id: deckId('thema', id), kind: 'thema', ref: id, name: subject.topics.find((t) => t.id === id)!.name, subject: subject.id, cards: list.map((t) => taskCard(t, tasks)) };
}

const taskCard = (t: Task, tasks: Readonly<Record<string, WordStats>>): FlashCard => ({
  id: t.id,
  front: t.prompt,
  back: t.answer,
  caption: t.caption,
  ...(t.explain && fold(t.explain) !== fold(t.answer) ? { note: t.explain } : {}),
  stats: tasks[t.id],
});

export const ownDeck = (d: OwnDeck): Deck => ({
  id: deckId('eigen', d.id),
  kind: 'eigen',
  ref: d.id,
  name: d.name,
  subject: d.subject,
  ...(d.topic ? { topic: d.topic } : {}),
  cards: d.cards,
});

/** Fächer mit festem Aufgabenvorrat (Mathematik stellt ihre Aufgaben jedes Mal neu) */
export const TOPIC_SUBJECTS = SUBJECTS.filter((s) => s.topics.length && s.id !== 'mathe');

export interface Tally {
  total: number;
  neu: number;
  wiederholen: number;
  unsicher: number;
  sicher: number;
}
export function tally(cards: readonly Pick<FlashCard, 'stats'>[]): Tally {
  const t: Tally = { total: cards.length, neu: 0, wiederholen: 0, unsicher: 0, sicher: 0 };
  for (const c of cards) t[statusOf(c.stats)]++;
  return t;
}

/** Schwierig ist, was beim letzten Mal nicht sicher saß */
export const isHard = (c: Pick<FlashCard, 'stats'>) => ['wiederholen', 'unsicher'].includes(statusOf(c.stats));

export type Sorting = 'zuletzt' | 'fach' | 'quelle';
/** Stapel für die Übersicht ordnen: nach letzter Nutzung in einer Reihe, sonst in Gruppen mit Überschrift. */
export function arrange(decks: readonly Deck[], use: Readonly<Record<string, Use>>, by: Sorting): { title: string; decks: Deck[] }[] {
  const at = (d: Deck) => use[d.id]?.at ?? 0;
  const byName = (a: Deck, b: Deck) => (a.topic ?? '').localeCompare(b.topic ?? '', 'de') || a.name.localeCompare(b.name, 'de');
  if (by === 'zuletzt') {
    const used = decks.filter(at).sort((a, b) => at(b) - at(a));
    const fresh = decks.filter((d) => !at(d));
    return [
      { title: 'Zuletzt gelernt', decks: used },
      { title: used.length ? 'Noch nicht gelernt' : 'Alle Stapel', decks: fresh },
    ].filter((g) => g.decks.length);
  }
  const groups = by === 'fach' ? SUBJECTS.map((s) => ({ title: s.name, decks: decks.filter((d) => d.subject === s.id).sort(byName) })) : (Object.keys(DECK_KINDS) as DeckKind[]).map((k) => ({ title: DECK_KINDS[k], decks: decks.filter((d) => d.kind === k).sort(byName) }));
  return groups.filter((g) => g.decks.length);
}

/** Beschreibung unter dem Namen: Fach und Thema bzw. Quelle */
export const deckHint = (d: Deck) => (d.kind === 'liste' ? 'Vokabelliste' : [subjectOf(d.subject).name, d.topic, d.kind === 'material' ? 'Eigenes Material' : ''].filter(Boolean).join(' · '));

// ---------------------------------------------------------------- Durchgang

export function shuffle<T>(list: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Neuer Durchgang: Schwieriges zuerst, dann Neues, Sicheres zuletzt – innerhalb der Gruppen gemischt. */
export function startSession(cards: readonly FlashCard[], hard: boolean, rng: () => number = Math.random): Session | null {
  const order: Record<Status, number> = { wiederholen: 0, unsicher: 1, neu: 2, sicher: 3 };
  const pick = hard ? cards.filter(isHard) : cards;
  if (!pick.length) return null;
  const queue = shuffle(pick, rng).sort((a, b) => order[statusOf(a.stats)] - order[statusOf(b.stats)]);
  return { queue: queue.map((c) => c.id), marks: {}, total: queue.length, hard };
}

/** So viele andere Karten liegen dazwischen, bis „Wiederholen“ noch einmal kommt */
export const COMES_BACK = 4;

/** Oberste Karte einschätzen. „Wiederholen“ steckt sie weiter hinten noch einmal in den Stapel. */
export function mark(s: Session, rating: Rating): Session {
  const [id, ...rest] = s.queue;
  if (!id) return s;
  const queue = rating === 'wiederholen' ? [...rest.slice(0, COMES_BACK), id, ...rest.slice(COMES_BACK)] : rest;
  return { ...s, queue, marks: { ...s.marks, [id]: rating } };
}

/** Nach Änderungen am Stapel: Gelöschte Karten fallen aus dem Durchgang. null: Es ist nichts übrig. */
export function fitSession(s: Session | null, cards: readonly Pick<FlashCard, 'id'>[]): Session | null {
  if (!s) return null;
  const have = new Set(cards.map((c) => c.id));
  const queue = s.queue.filter((id) => have.has(id));
  if (!queue.length) return null;
  if (queue.length === s.queue.length) return s;
  const marks = Object.fromEntries(Object.entries(s.marks).filter(([id]) => have.has(id)));
  return { ...s, queue, marks, total: new Set([...queue, ...Object.keys(marks)]).size };
}

/** Stand eines Durchgangs: wie viele Karten erledigt sind (Wiederholtes erst, wenn es sitzt) */
export function progressOfSession(s: Session): { done: number; total: number; marks: Record<Rating, number> } {
  const marks = { wiederholen: 0, unsicher: 0, sicher: 0 };
  for (const r of Object.values(s.marks)) marks[r]++;
  return { done: s.total - new Set(s.queue).size, total: s.total, marks };
}

// ---------------------------------------------------------------- Ändern

const change = (fn: (b: CardBook) => CardBook) => cardBook.set(fn(cardBook.get()));
const changeDeck = (id: string, fn: (d: OwnDeck) => OwnDeck) => change((b) => ({ ...b, own: b.own.map((d) => (d.id === id ? { ...fn(d), updatedAt: Date.now() } : d)) }));

export const useOf = (id: string): Use => cardBook.get().use[id] ?? { at: 0, flip: false, session: null };
export const setUse = (id: string, patch: Partial<Use>) => change((b) => ({ ...b, use: { ...b.use, [id]: { ...(b.use[id] ?? { at: 0, flip: false, session: null }), ...patch } } }));

export const findOwn = (id: string) => cardBook.get().own.find((d) => d.id === id) ?? null;

export function createDeck(name: string, subject: SubjectId, topic = ''): OwnDeck {
  const now = Date.now();
  const deck: OwnDeck = { id: uid('k'), name: tidy(name).slice(0, 60) || 'Neuer Stapel', subject, topic: tidy(topic).slice(0, 60), cards: [], createdAt: now, updatedAt: now };
  change((b) => ({ ...b, own: [deck, ...b.own] }));
  return deck;
}

export const updateDeck = (id: string, patch: Partial<Pick<OwnDeck, 'name' | 'subject' | 'topic'>>) =>
  changeDeck(id, (d) => ({ ...d, ...patch, name: patch.name !== undefined ? tidy(patch.name).slice(0, 60) || d.name : d.name, topic: patch.topic !== undefined ? tidy(patch.topic).slice(0, 60) : d.topic }));

export function deleteDeck(id: string): OwnDeck | null {
  const deck = findOwn(id);
  change((b) => {
    const { [deckId('eigen', id)]: _gone, ...use } = b.use;
    return { ...b, own: b.own.filter((d) => d.id !== id), use };
  });
  return deck;
}
export const restoreDeck = (d: OwnDeck) => change((b) => (b.own.some((x) => x.id === d.id) ? b : { ...b, own: [d, ...b.own] }));

export type CardInput = Pick<OwnCard, 'front' | 'back'> & Partial<Pick<OwnCard, 'note' | 'image' | 'from'>>;

/**
 * Karten in einen eigenen Stapel legen. Dieselbe Karte (gleiche Herkunft oder gleiche Seiten) gibt es danach nur einmal:
 * Hat sich der Text ihrer Herkunft geändert, wird sie aktualisiert und behält ihren Lernstand.
 */
export function addCards(id: string, input: readonly CardInput[]): { added: number; updated: number } {
  const res = { added: 0, updated: 0 };
  const now = Date.now();
  changeDeck(id, (d) => {
    const cards = [...d.cards];
    const same = (c: Pick<OwnCard, 'front' | 'back' | 'image'>) => `${fold(c.front)}\u0000${fold(c.back)}\u0000${c.image ?? ''}`;
    input.forEach((raw, i) => {
      const c = cleanCard({ ...raw, id: uid('c'), createdAt: now + i });
      if (!c) return;
      const at = cards.findIndex((x) => (c.from && x.from === c.from) || same(x) === same(c));
      if (at < 0) {
        if (cards.length >= MAX_CARDS) return;
        cards.push(c);
        res.added++;
      } else if (cards[at].from === c.from && same(cards[at]) !== same(c)) {
        cards[at] = { ...cards[at], front: c.front, back: c.back, note: c.note };
        res.updated++;
      }
    });
    return { ...d, cards };
  });
  return res;
}

export const updateCard = (id: string, cardId: string, patch: CardInput) =>
  changeDeck(id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === cardId ? (cleanCard({ ...c, note: undefined, image: undefined, ...patch }) ?? c) : c)) }));

export const removeCards = (id: string, ids: readonly string[]) => changeDeck(id, (d) => ({ ...d, cards: d.cards.filter((c) => !ids.includes(c.id)) }));
export const restoreCards = (id: string, cards: readonly OwnCard[]) =>
  changeDeck(id, (d) => ({ ...d, cards: [...d.cards, ...cards.filter((c) => !d.cards.some((x) => x.id === c.id))].sort((a, b) => a.createdAt - b.createdAt) }));

/** Einschätzung einer eigenen Karte speichern (Vorhandenes: rateKnown in store.ts) */
export const rateOwn = (id: string, cardId: string, stats: WordStats | undefined) => changeDeck(id, (d) => ({ ...d, cards: d.cards.map((c) => (c.id === cardId ? { ...c, stats } : c)) }));

/** Lernstand eigener Karten löschen (Einstellungen: „Statistik zurücksetzen“); die Karten bleiben */
export const resetOwnStats = () => change((b) => ({ own: b.own.map((d) => ({ ...d, cards: d.cards.map(({ stats: _s, ...c }) => c) })), use: {} }));

export function addImage(dataUrl: string): string {
  const id = uid('b');
  cardImages.set({ ...cardImages.get(), [id]: dataUrl });
  return id;
}

/** Bilder, die keine Karte mehr zeigt, aufräumen. Ohne eigene Stapel bleibt alles liegen: Vielleicht war die Ablage unlesbar. */
export function dropImages() {
  if (!cardBook.get().own.length) return;
  const used = new Set(cardBook.get().own.flatMap((d) => d.cards.map((c) => c.image)));
  const all = cardImages.get();
  const keep = Object.fromEntries(Object.entries(all).filter(([id]) => used.has(id)));
  if (Object.keys(keep).length !== Object.keys(all).length) cardImages.set(keep);
}
