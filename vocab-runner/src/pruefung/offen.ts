// Offene Fragen für mündliche Prüfung und Prüfungsmodus: erklären, beschreiben, begründen, vergleichen, Rechenweg.
// Zu jeder gehört eine Musterantwort aus dem vorhandenen Lernstoff und die Schlüsselbegriffe daraus. Ja-Nein-Fragen
// entstehen hier nicht, und ohne Musterantwort gibt es keine Frage.
import { glossary, keyTerms, stemKey, termOf } from '../lernen/begriffe';
import { analyse, stems, type Fact } from '../lernen/inhalte';
import type { Material } from '../lernen/material';
import type { Level, SubjectId, Task } from '../lernen/typen';
import { answerKey, fold } from '../vocab/text';

export type OpenKind = 'definieren' | 'beschreiben' | 'begruenden' | 'vergleichen' | 'zusammenfassen' | 'rechenweg';
export const OPEN_NAMES: Record<OpenKind, string> = { definieren: 'Definieren', beschreiben: 'Beschreiben', begruenden: 'Begründen', vergleichen: 'Vergleichen', zusammenfassen: 'Zusammenfassen', rechenweg: 'Rechenweg erklären' };

export interface OpenQuestion {
  id: string;
  kind: OpenKind;
  topic: string;
  level: Level;
  prompt: string;
  /** Musterantwort, wörtlich aus dem Lernstoff */
  model: string;
  /** ihre einzelnen Punkte */
  points: string[];
  /** Schlüsselbegriffe daraus */
  terms: string[];
  where?: string;
  /** Begriffe, um die es geht – dieselben kommen in einer Prüfung nicht zweimal */
  covers: string[];
}

const sentence = (s: string) => (/[.!?…]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const quote = (s: string) => `„${s}“`;

function build(q: Omit<OpenQuestion, 'terms' | 'model'> & { terms?: string[] }): OpenQuestion | null {
  const model = q.points.map(sentence).join(' ');
  // Bei mehreren Punkten soll jeder vertreten sein
  const each = q.kind === 'zusammenfassen' || q.kind === 'vergleichen';
  const terms = q.terms ?? (each ? [...new Map(q.points.flatMap((p) => keyTerms(p, q.prompt, q.kind === 'vergleichen' ? 3 : 2)).map((w) => [stemKey(w), w])).values()] : keyTerms(model, q.prompt));
  return terms.length ? { ...q, model, terms } : null;
}

const WHY = /^(?:Warum|Weshalb|Wieso|Wodurch|Wozu|Wie entsteh|Wie funktionier|Was verursach|Was passier|Was geschieh|Welche Folge|Welche Ursache)/;

/** Steht in der Begründung mehr als in Frage und Antwort? */
const adds = (explain: string | undefined, ...known: string[]) => {
  if (!explain) return false;
  const have = stems(known.join(' '));
  return [...stems(explain)].some((s) => !have.has(s));
};

/** Lohnt sich der Vergleich? Im eigenen Material nur, wenn beide Erklärungen ein Wort teilen („Krise“, „Zelle“). */
const comparable = (a: { t: Task; term: string; meaning: string }, b: { term: string; meaning: string }) => !a.t.form || [...stems(`${a.term} ${a.meaning}`)].some((s) => stems(`${b.term} ${b.meaning}`).has(s));

/** Aus eingebauten Aufgaben und Materialfragen */
function fromTasks(tasks: readonly Task[]): OpenQuestion[] {
  const out: OpenQuestion[] = [];
  const add = (q: OpenQuestion | null) => q && out.push(q);
  const defined: { t: Task; term: string; meaning: string }[] = [];
  for (const t of tasks) {
    const term = termOf(t);
    if (term) {
      const extra = t.source && fold(t.source).includes(fold(term.meaning).slice(0, 24)) ? undefined : (t.explain ?? t.source);
      const more = adds(extra, term.term, term.meaning) ? extra : undefined;
      if (/^\d/.test(term.term)) continue;
      defined.push({ t, ...term });
      const person = /^Wer /.test(t.prompt);
      add(build({ id: `offen:${t.id}`, kind: more || person ? 'beschreiben' : 'definieren', topic: t.topic, level: more ? 2 : 1, prompt: person ? t.prompt : more ? `Beschreibe ${quote(term.term)} in eigenen Worten.` : `Erkläre den Begriff ${quote(term.term)}.`, points: [cap(term.meaning), ...(more ? [more] : [])], covers: [stemKey(term.term)], ...(t.where ? { where: t.where } : {}) }));
      continue;
    }
    if (WHY.test(t.prompt) && t.prompt.endsWith('?')) {
      const more = t.source ?? t.explain;
      const points = adds(more, t.prompt, t.answer) || !t.answer ? [cap(t.answer), more!] : [cap(t.answer)];
      add(build({ id: `offen:${t.id}`, kind: /^(?:Warum|Weshalb|Wieso|Wodurch|Was verursach)/.test(t.prompt) ? 'begruenden' : 'beschreiben', topic: t.topic, level: t.level === 3 ? 3 : 2, prompt: t.prompt, points, covers: [stemKey(t.prompt)], ...(t.where ? { where: t.where } : {}) }));
    }
  }
  // Vergleichen: zwei Begriffe, die in den Aufgaben als Verwechslung füreinander stehen
  const by = new Map(defined.map((d) => [answerKey(d.term), d]));
  const paired = new Set<string>();
  for (const d of defined) {
    const other = d.t.wrong.map((w) => by.get(answerKey(w))).find((o) => o && o.t.topic === d.t.topic && !paired.has(answerKey(o.term)) && comparable(d, o) && o.t.wrong.some((w) => answerKey(w) === answerKey(d.term)));
    if (!other || paired.has(answerKey(d.term))) continue;
    paired.add(answerKey(d.term)).add(answerKey(other.term));
    add(build({ id: `offen:vergleich:${d.t.id}:${other.t.id}`, kind: 'vergleichen', topic: d.t.topic, level: 3, prompt: `Worin unterscheiden sich ${quote(d.term)} und ${quote(other.term)}?`, points: [`${d.term}: ${d.meaning}`, `${other.term}: ${other.meaning}`], covers: [stemKey(d.term), stemKey(other.term)], ...(d.t.where ? { where: d.t.where } : {}) }));
  }
  return out;
}

/** Rechenwege: nur, wenn die Aufgabe mehr als das Ergebnis erklärt */
function fromMath(tasks: readonly Task[]): OpenQuestion[] {
  return tasks.flatMap((t) => {
    const why = t.explain ?? '';
    if (!/\d/.test(t.prompt) || !/\p{L}{4,}/u.test(why.replace(/^\d.*$/, '')) || /^[\d\s·:+−]+/.test(why)) return [];
    const words = keyTerms(why.replace(/[=].*$/, ''), t.prompt, 4).filter((w) => /\p{L}{3,}/u.test(w));
    const result = t.answer.replace(/^x = /, '');
    const q = build({ id: `offen:${t.id}:${t.prompt}`, kind: 'rechenweg', topic: t.topic, level: t.level, prompt: `Erkläre deinen Rechenweg: ${t.caption.replace(/[?…]$/, '').trim()} – ${t.prompt}`, points: [why, ...(why.includes(t.answer) ? [] : [`Ergebnis: ${t.answer}`])], terms: [...words, ...(/^[−\d]/.test(result) ? [result.split(' ')[0]] : [])], covers: [fold(`${t.caption} ${t.prompt}`)] });
    return q ? [q] : [];
  });
}

/** Begriffsliste des Fachs */
function fromGlossary(subject: SubjectId, topics: readonly string[], tasks: readonly Task[]): OpenQuestion[] {
  const text = topics.length ? stems(tasks.map((t) => `${t.prompt} ${t.answer} ${t.explain ?? ''}`).join(' ')) : null;
  return glossary(subject).flatMap((g) => {
    // Bei gewählten Themen nur Begriffe, die dort auch vorkommen
    if (text && ![...stems(g.term)].every((s) => text.has(s))) return [];
    const q = build({ id: `offen:begriff:${subject}:${g.term}`, kind: 'definieren', topic: `${subject}.fachbegriffe`, level: 1, prompt: `Erkläre den Fachbegriff ${quote(g.term)}.`, points: [cap(g.meaning)], covers: [stemKey(g.term)] });
    return q ? [q] : [];
  });
}

/** Ganze Abschnitte des eigenen Materials zusammenfassen */
function fromMaterial(m: Material, topics: readonly string[]): OpenQuestion[] {
  const a = analyse(m.pages);
  const usable = (f: Fact) => !f.dangling && !f.unsure && f.plain.length > 20 && f.plain.length < 190;
  return a.sections.flatMap((s) => {
    const topic = `mat.${m.id}.t-${s.id}`;
    if (topics.length && !topics.includes(topic)) return [];
    const facts = a.facts.filter((f) => f.section === s.id && usable(f));
    const main = facts.filter((f) => f.weight >= 2);
    const list = (main.length >= 3 ? main : facts).slice(0, 5);
    if (list.length < 3 || !s.title) return [];
    const q = build({ id: `offen:thema:${m.id}:${s.id}`, kind: 'zusammenfassen', topic, level: 3, prompt: `Fasse zusammen, was du über „${s.title}“ weißt.`, points: list.map((f) => f.plain), covers: [stemKey(s.title)], where: [m.pages[list[0].page]?.name, s.title].filter((x, i, l) => x && l.indexOf(x) === i).join(' · ') });
    return q ? [q] : [];
  });
}

/** @param topics gewählte Themen (leer = alle) */
export function openQuestions(o: { subject: SubjectId; tasks: readonly Task[]; topics?: readonly string[]; material?: Material }): OpenQuestion[] {
  const topics = o.topics ?? [];
  if (o.subject === 'vokabeln') return [];
  if (o.subject === 'mathe') return fromMath(o.tasks);
  const list = [...fromTasks(o.tasks), ...(o.material ? fromMaterial(o.material, topics) : fromGlossary(o.subject, topics, o.tasks))];
  // Derselbe Begriff aus zwei Quellen: Die ausführlichere Musterantwort bleibt
  const best = new Map<string, OpenQuestion>();
  for (const q of list) {
    const k = `${q.kind === 'definieren' || q.kind === 'beschreiben' ? 'begriff' : q.kind}|${q.covers.join('|')}`;
    const old = best.get(k);
    if (!old || q.model.length > old.model.length) best.set(k, q);
  }
  return [...best.values()];
}
