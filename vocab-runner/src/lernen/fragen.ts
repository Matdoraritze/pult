// Aus eigenem Lernmaterial werden Fragen – nach festen Regeln, ohne KI und ohne Internet.
// Ablauf: Text gliedern (gliederung) → in Lerninhalte zerlegen (inhalte) → Fragen verschiedener Bauart bilden (formen)
// → falsche Antworten suchen (ablenker) → prüfen (guete) → so auswählen, dass der Stoff abgedeckt ist (abdeckung).
// Die Regeln sind nicht unfehlbar: Jede Frage trägt ihre Fundstelle, Unsicheres ist markiert, und alles lässt sich vor
// dem Lauf prüfen und ändern.
import { addWrong, type Draft, type Group, type Option, type Pool } from './ablenker';
import { choose, factsOf, nearTwin, type Candidate } from './abdeckung';
import { toSubclause, textOf } from './bau';
import { composites, draftsOf, isPerson, LISTING, MAX_ANSWER, MAX_PROMPT, predicate, TOO_WIDE, VAGUE } from './formen';
import { hash } from './gliederung';
import { usable } from './guete';
import { analyse, cap, key, words, stem, type Analysis, type Fact, type SourcePage } from './inhalte';
import { findPeople } from './namen';
import type { Card, MaterialTopic } from './material';
import type { SubjectId } from './typen';
import { reserveSubject } from './vorrat';
import { PLACES } from './woerter';

export { MAX_ANSWER, MAX_PROMPT };
export { findPeople, findTime } from './namen';

// ---------------------------------------------------------------- Vorrat an vergleichbaren Antworten

function poolOf(a: Analysis, drafts: readonly Draft[], subject?: SubjectId): Pool {
  const options: Option[] = [];
  const seen = new Set<string>();
  const add = (o: Option) => {
    const k = `${o.group}|${o.match ?? ''}|${key(o.owner)}|${key(o.text)}`;
    if (o.text.length > MAX_ANSWER || seen.has(k)) return;
    seen.add(k);
    options.push(o);
  };
  for (const d of drafts) add({ text: d.answer, group: d.group, owner: d.owner ?? d.answer, fact: d.facts[0], match: d.match });
  for (const f of a.facts) {
    if (f.kind === 'eintrag') add({ text: f.term!, group: 'begriff', owner: f.term!, fact: f });
    if (f.kind === 'punkt') add({ text: f.plain, group: 'punkt', owner: f.group!, fact: f });
    const st = f.statement;
    if (!st || f.dangling || f.unsure || f.foreign) continue;
    const text = textOf(st);
    // Aussagen als denkbare Gründe und Folgen
    const why = toSubclause('weil', st);
    if (why) add({ text: cap(why), group: 'grund', owner: st.front, fact: f });
    const that = toSubclause('dass', st);
    if (that) add({ text: cap(that), group: 'folge', owner: st.front, fact: f });
    add({ text, group: 'folge', owner: st.front, fact: f });
    add({ text, group: 'aussage', owner: st.front, fact: f });
    const p = predicate(st);
    // Subjekte sind untereinander austauschbar: „Wer besaß …?“ – Grundherr, Klerus, Bauern
    if (st.front.length <= 45 && !/^(?:Auch|Nur|Man|Es|Er|Sie|Etwa|Rund|Fast|Kein|Keine) ?\b/.test(st.front) && !/[,"]/.test(st.front) && !TOO_WIDE.test(st.front) && !LISTING.test(st.front)) add({ text: st.front, group: 'subjekt', owner: st.front, fact: f, ...(isPerson(st.front) ? { match: 'wer' } : {}) });
    if (p && !LISTING.test(st.front) && !TOO_WIDE.test(st.front)) add({ text: p, group: 'praedikat', owner: st.front, fact: f, match: st.plural ? 'pl' : 'sg' });
  }
  // Wovon das Material handelt: Überschriften und Satzanfänge aus einem einzigen Hauptwort („Der Dünndarm …“)
  const things: Pool['things'] = new Map();
  const thing = (s: string, section: string, title = false) => {
    const w = /^(?:(?:der|die|das) )?(\p{Lu}[\p{L}-]{3,})$/iu.exec(s.trim())?.[1];
    if (w && /^\p{Lu}/u.test(w) && !TOO_WIDE.test(w) && !VAGUE.test(w) && !isPerson(s) && !PLACES.has(w) && !a.names.has(w) && !things.has(w)) things.set(w, { section, title });
  };
  for (const s of a.sections) s.title.split(/ und |, /).forEach((t) => thing(t, s.id, true));
  for (const o of options) if (o.group === 'subjekt' && !o.match) thing(o.text, o.fact.section);
  const text = a.facts.map((f) => f.plain).join('. ');
  const byGroup = new Map<Group, Option[]>();
  for (const o of options) byGroup.set(o.group, [...(byGroup.get(o.group) ?? []), o]);
  return {
    a,
    subject,
    options,
    byGroup,
    people: [...new Set(findPeople(text).map((p) => p.name))],
    places: [...new Set((text.match(/\p{Lu}[\p{L}-]+/gu) ?? []).filter((w) => PLACES.has(w)))],
    known: new Set(words(text).map(stem)),
    things,
  };
}

// ---------------------------------------------------------------- Alle möglichen Fragen

const cache = new WeakMap<object, { subject?: SubjectId; all: Candidate[] }>();

/** Vorrat an falschen Antworten zu diesen Seiten (für Auswertung und Tests einzeln zugänglich) */
export function poolFor(pages: readonly SourcePage[], subject?: SubjectId): Pool {
  const a = analyse(pages);
  const reserve = reserveSubject(pages.map((p) => p.text).join(' '), subject);
  return poolOf(a, [...a.facts.flatMap((f) => draftsOf(a, f)), ...composites(a, reserve)], reserve);
}

/** Alles, was die Regeln zu diesen Seiten hergeben – geprüft, aber noch nicht ausgewählt. */
export function candidates(pages: readonly SourcePage[], subject?: SubjectId): Candidate[] {
  const known = cache.get(pages);
  if (known && known.subject === subject) return known.all;
  const a = analyse(pages);
  const reserve = reserveSubject(pages.map((p) => p.text).join(' '), subject);
  const drafts = [...a.facts.flatMap((f) => draftsOf(a, f)), ...composites(a, reserve)];
  const pool = poolOf(a, drafts, reserve);
  const out: Candidate[] = [];
  const ids = new Set<string>();
  for (const d of drafts) {
    const wrong = addWrong(d, pool);
    const f: Fact = d.facts[0];
    const source = f.text;
    const proof = [source, d.explain, f.context, f.plain, f.group, ...(f.siblings ?? []), ...d.facts.slice(1).map((x) => x.text)].filter(Boolean).join(' ');
    if (!usable({ prompt: d.prompt, answer: d.answer, wrong, source: proof, form: d.form })) continue;
    // Bei Aussagen zum Beurteilen ist der Fragetext immer gleich, erst die Antwort unterscheidet sie
    const same = /^(?:Welche Aussage|Was geschah zu)/.test(d.prompt);
    const id = `f${hash(d.kind + d.prompt + (same ? d.answer : '')).toString(36)}`;
    if (ids.has(id)) continue;
    ids.add(id);
    out.push({
      draft: d,
      card: { id, kind: d.kind, level: d.level, prompt: d.prompt, answer: d.answer, wrong, source, page: f.page, on: true, topic: f.section, facts: d.facts.map((x) => x.id), form: d.form, ...(d.explain ? { explain: d.explain } : {}), ...(d.weak ? { weak: true } : {}) },
    });
  }
  cache.set(pages, { subject, all: out });
  return out;
}

/** Themen des Materials mit der Zahl ihrer Lerninhalte – wird mit dem Material gespeichert. */
export function topicsOf(pages: readonly SourcePage[]): MaterialTopic[] {
  const a = analyse(pages);
  return a.sections.map((s) => ({ id: s.id, title: s.title, facts: a.facts.filter((f) => f.section === s.id && !f.foreign).length }));
}

/** Aus allen Seiten eines Materials Fragen bilden: jeder Lerninhalt möglichst einmal, wichtige öfter. */
export function makeCards(pages: readonly SourcePage[], subject?: SubjectId): Card[] {
  return choose(candidates(pages, subject), analyse(pages)).map((c) => ({ ...c }));
}

/**
 * Weitere Frage zu einem Thema: zuerst zu Inhalten, die noch niemand abfragt, sonst in neuer Form.
 * null heißt: Die Regeln geben zu diesem Thema nichts Brauchbares mehr her.
 */
export function moreFor(pages: readonly SourcePage[], cards: readonly Card[], topic: string, subject?: SubjectId): Card | null {
  const a = analyse(pages);
  const asked = new Map<string, number>();
  for (const c of cards) for (const f of factsOf(a, c)) asked.set(f.id, (asked.get(f.id) ?? 0) + 1);
  const ids = new Set(cards.map((c) => c.id));
  const best = candidates(pages, subject)
    .filter((c) => c.card.topic === topic && !ids.has(c.card.id) && !cards.some((x) => nearTwin(x, c.card)))
    .map((c) => ({ c, score: c.draft.rank - (asked.get(c.draft.facts[0].id) ?? 0) * 4 + c.draft.facts[0].weight - (c.card.weak ? 1.5 : 0) }))
    .sort((x, y) => y.score - x.score)[0];
  return best ? { ...best.c.card } : null;
}

/**
 * Fragen nach einer Änderung am Text neu bilden. Eigene und von Hand geänderte Fragen bleiben, ebenso die Auswahl.
 * `onlyFrom`: nur ab dieser Seite Neues aufnehmen (Seiten angehängt), der Rest bleibt, wie er ist.
 */
export function renewCards(old: readonly Card[], pages: readonly SourcePage[], onlyFrom = 0, subject?: SubjectId): Card[] {
  const fresh = makeCards(pages, subject);
  const known = new Map(old.map((c) => [c.id, c]));
  const prompts = new Set(old.map((c) => key(c.prompt)));
  if (onlyFrom > 0) return [...old, ...fresh.filter((c) => (c.page ?? 0) >= onlyFrom && !known.has(c.id) && !prompts.has(key(c.prompt)))];
  return keepEdits(old, fresh);
}

/** Neu gebildete Fragen, aber mit allem, was jemand daran schon geändert hat: eigene, bearbeitete, abgewählte und gelöschte. */
export function keepEdits(old: readonly Card[], fresh: readonly Card[], dropped: ReadonlySet<string> = new Set()): Card[] {
  const known = new Map(old.map((c) => [c.id, c]));
  const mine = old.filter((c) => c.edited || c.kind === 'eigene');
  const kept = new Set(mine.map((c) => c.id));
  return [...fresh.filter((c) => !kept.has(c.id) && !dropped.has(c.id)).map((c) => (known.get(c.id)?.on === false ? { ...c, on: false } : c)), ...mine].sort((x, y) => (x.page ?? 1e6) - (y.page ?? 1e6));
}
