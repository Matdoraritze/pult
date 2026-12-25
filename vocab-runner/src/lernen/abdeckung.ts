// Abdeckung: Welche Lerninhalte sind schon abgefragt, welche fehlen? Gemessen wird an den Aussagen, die die Auswertung
// im Text gefunden hat – mehr kann das Programm nicht wissen, und genau so sagt es die Oberfläche auch.
import type { Draft } from './ablenker';
import { overlap } from './ablenker';
import { key, stems, type Analysis, type Fact } from './inhalte';
import { playable, type Card } from './material';

export type CoverState = 'gut' | 'teilweise' | 'offen';
export const COVER_NAMES: Record<CoverState, string> = { gut: 'gut abgedeckt', teilweise: 'teilweise abgedeckt', offen: 'noch nicht ausreichend berücksichtigt' };

export interface TopicCover {
  id: string;
  title: string;
  parent?: string;
  page: number;
  /** gefundene Lerninhalte und davon abgefragte */
  facts: number;
  asked: number;
  questions: number;
  /** gewichteter Anteil 0–1 */
  share: number;
  state: CoverState;
  missing: Fact[];
}
export interface Cover {
  topics: TopicCover[];
  facts: number;
  asked: number;
  share: number;
}

const GOOD = 0.75;
const PART = 0.35;
const stateOf = (share: number): CoverState => (share >= GOOD ? 'gut' : share >= PART ? 'teilweise' : 'offen');

/** Lerninhalte, die eine Frage abdeckt (ältere und eigene Fragen: über Fundstelle oder Wortlaut) */
export function factsOf(a: Analysis, c: Card): Fact[] {
  if (c.facts?.length) {
    const ids = new Set(c.facts);
    const hit = a.facts.filter((f) => ids.has(f.id));
    if (hit.length) return hit;
  }
  if (c.source) {
    const s = key(c.source);
    const hit = a.facts.filter((f) => key(f.text) === s);
    // Satz mit zwei Aussagen: Nur die abgefragte zählt
    if (hit.length > 1) {
      const best = [...hit].sort((x, y) => overlap(`${c.prompt} ${c.answer}`, y.plain) - overlap(`${c.prompt} ${c.answer}`, x.plain));
      return best.slice(0, 1);
    }
    if (hit.length) return hit;
  }
  const own = stems(`${c.prompt} ${c.answer}`);
  const near = new Set<Fact>();
  for (const s of stems(c.answer)) for (const f of a.index.get(s) ?? []) near.add(f);
  return [...near].filter((f) => f.stems.size >= 2 && [...f.stems].filter((s) => own.has(s)).length / f.stems.size >= 0.6).slice(0, 2);
}

export function coverage(a: Analysis, cards: readonly Card[]): Cover {
  const asked = new Set<string>();
  const count = new Map<string, number>();
  for (const c of cards) {
    if (!playable(c)) continue;
    const facts = factsOf(a, c);
    for (const f of facts) asked.add(f.id);
    const topic = c.topic ?? facts[0]?.section;
    if (topic) count.set(topic, (count.get(topic) ?? 0) + 1);
  }
  // Englische Sätze kann die Auswertung nicht abfragen – darauf weist sie eigens hin, statt sie als Lücke zu zählen
  const known = a.facts.filter((f) => !f.foreign || asked.has(f.id));
  const topics = a.sections.map((s): TopicCover => {
    const facts = known.filter((f) => f.section === s.id);
    const hit = facts.filter((f) => asked.has(f.id));
    const sum = (l: readonly Fact[]) => l.reduce((n, f) => n + f.weight, 0);
    const share = facts.length ? sum(hit) / sum(facts) : 0;
    return { id: s.id, title: s.title, parent: s.parent, page: s.page, facts: facts.length, asked: hit.length, questions: count.get(s.id) ?? 0, share, state: stateOf(share), missing: facts.filter((f) => !asked.has(f.id)).sort((x, y) => y.weight - x.weight || x.order - y.order) };
  });
  const total = known.reduce((n, f) => n + f.weight, 0);
  const got = known.reduce((n, f) => n + (asked.has(f.id) ? f.weight : 0), 0);
  return { topics, facts: known.length, asked: asked.size, share: total ? got / total : 0 };
}

// ---------------------------------------------------------------- Auswahl aus allen möglichen Fragen

export interface Candidate {
  draft: Draft;
  card: Card;
}

/** Gemeinsamer Wortlaut zweier Fragen (0–1, streng: bezogen auf beide) */
function likeness(x: string, y: string): number {
  const [a, b] = [stems(x), stems(y)];
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const s of a) if (b.has(s)) n++;
  return n / (a.size + b.size - n);
}
export function nearTwin(a: Pick<Card, 'prompt' | 'answer'>, b: Pick<Card, 'prompt' | 'answer'>): boolean {
  if (key(a.prompt) === key(b.prompt)) return key(a.answer) === key(b.answer) || !/^Welche Aussage|^Was geschah zu/.test(a.prompt);
  // gleiche Antwort auf fast dieselbe Frage
  if (key(a.answer) === key(b.answer)) return likeness(a.prompt, b.prompt) >= 0.6;
  return likeness(`${a.prompt} ${a.answer}`, `${b.prompt} ${b.answer}`) >= 0.92 && likeness(a.prompt, b.prompt) >= 0.8;
}

const WIDE = /^(?:richtig|falsch|vergleich|gemeinsam|reihenfolge|nicht|anwenden|umkehrung)$/;

/**
 * Erst bekommt jeder Lerninhalt seine beste Frage, dann wichtige Inhalte eine zweite und Kernaussagen eine dritte in
 * anderer Form. Zum Schluss kommen Fragen dazu, die mehrere Inhalte verbinden. Der Rest bleibt als Vorrat.
 */
export function choose(all: readonly Candidate[], a: Analysis): Card[] {
  const single = new Map<string, Candidate[]>();
  const wide: Candidate[] = [];
  for (const c of all) {
    if (WIDE.test(c.draft.form) && c.draft.form !== 'umkehrung') wide.push(c);
    else {
      const id = c.draft.facts[0].id;
      single.set(id, [...(single.get(id) ?? []), c]);
    }
  }
  const chosen: Candidate[] = [];
  const byStem = new Map<string, Candidate[]>();
  const used = new Map<string, number>();
  const twin = (c: Candidate) => {
    const near = new Set<Candidate>();
    for (const s of stems(c.card.answer)) for (const x of byStem.get(s) ?? []) near.add(x);
    for (const x of byStem.get(`#${key(c.card.prompt)}`) ?? []) near.add(x);
    return [...near].some((x) => nearTwin(x.card, c.card));
  };
  const take = (c: Candidate) => {
    chosen.push(c);
    for (const s of [...stems(c.card.answer), `#${key(c.card.prompt)}`]) byStem.set(s, [...(byStem.get(s) ?? []), c]);
    const k = `${c.card.topic}|${c.draft.form}`;
    used.set(k, (used.get(k) ?? 0) + 1);
  };
  // gleiche Bauart nicht ständig wiederholen
  const value = (c: Candidate) => c.draft.rank - Math.min(2.4, (used.get(`${c.card.topic}|${c.draft.form}`) ?? 0) * 0.6) - (c.card.weak ? 1.5 : 0);
  // Lückentexte sind die schwächste Form: höchstens jede fünfte Frage
  const gaps = () => chosen.filter((c) => c.draft.form === 'luecke').length;
  const gapLimit = Math.max(3, Math.round(a.facts.length / 5));
  // Ganz kurze Texte: jeden Inhalt von zwei Seiten abfragen, sonst ist der Lauf nach drei Toren vorbei
  const few = a.facts.length < 8;
  const facts = [...a.facts].sort((x, y) => y.weight - x.weight || x.order - y.order);
  for (let round = 1; round <= 3; round++)
    for (const f of facts) {
      if (round > 1 && ((f.weight < round && !(few && round === 2)) || f.kind === 'zelle')) continue;
      const mine = chosen.filter((c) => c.draft.facts[0] === f);
      if (mine.length >= round) continue;
      const forms = new Set(mine.map((c) => c.draft.form));
      const best = (single.get(f.id) ?? [])
        .filter((c) => !mine.includes(c) && !forms.has(c.draft.form) && (round === 1 || c.draft.rank >= 6) && !(c.draft.form === 'luecke' && (mine.length || gaps() >= gapLimit)))
        .sort((x, y) => value(y) - value(x))
        .find((c) => !twin(c));
      if (best) take(best);
    }
  // Verbindende Fragen: ungefähr eine auf vier Inhalte eines Themas, verschiedene Bauarten
  for (const s of a.sections) {
    const n = a.facts.filter((f) => f.section === s.id).length;
    const list = wide.filter((c) => c.card.topic === s.id);
    const limit = Math.max(1, Math.round(n / 3.5));
    const seen = new Set<string>();
    const open = (c: Candidate) => !chosen.some((x) => x.draft.facts.includes(c.draft.facts[0]));
    for (let k = 0; k < limit + 3; k++) {
      const next = list
        .filter((c) => !chosen.includes(c) && !twin(c) && !seen.has(`${c.draft.form}|${c.draft.facts[0].id}`) && !(/^(?:richtig|falsch)$/.test(c.draft.form) && seen.has(c.draft.facts[0].id)))
        // „Welche Aussage ist richtig?“ höchstens zweimal je Thema
        .filter((c) => (used.get(`${c.card.topic}|${c.draft.form}`) ?? 0) < (/^(?:richtig|falsch)$/.test(c.draft.form) ? 2 : 3))
        // zuerst Inhalte, zu denen es noch gar keine Frage gibt
        .filter((c) => k < limit || open(c))
        .sort((x, y) => value(y) + (open(y) ? 3 : 0) - value(x) - (open(x) ? 3 : 0))[0];
      if (!next) break;
      take(next);
      seen.add(`${next.draft.form}|${next.draft.facts[0].id}`);
      seen.add(next.draft.facts[0].id);
    }
  }
  const at = new Map(a.facts.map((f) => [f.id, f.order]));
  return chosen.sort((x, y) => (at.get(x.draft.facts[0].id) ?? 0) - (at.get(y.draft.facts[0].id) ?? 0) || x.card.level - y.card.level).map((c) => c.card);
}
