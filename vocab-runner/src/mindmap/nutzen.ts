// Aus einer Mindmap lernen: Knoten → Lernkarten und Knoten → Fragen für den Runner. Es entsteht nur, was eindeutig ist:
// eine Karte braucht zwei Seiten, eine Frage genau eine richtige Antwort und mindestens zwei falsche aus derselben Mindmap.
import type { Card, MaterialTopic } from '../lernen/material';
import type { CardInput } from '../karten/karten';
import { key, stem, words } from '../lernen/inhalte';
import { REST } from './erzeugen';
import { branchOf, childrenOf, nodeOf, pathOf, rootOf, type MapNode, type MindMap } from './mindmap';

const short = (n: MapNode) => n.text.length <= 60;

/** Lernkarten für die gewählten Knoten (ohne Auswahl: für alle). Knoten ohne Erklärung fragen nach ihren Unterpunkten. */
export function cardsFrom(m: MindMap, from: string = rootOf(m).id): CardInput[] {
  const root = rootOf(m);
  const inside = branchOf(m, from);
  const twice = new Map<string, number>();
  for (const n of m.nodes) twice.set(key(n.text), (twice.get(key(n.text)) ?? 0) + 1);
  const out: CardInput[] = [];
  for (const n of m.nodes) {
    if (!inside.has(n.id)) continue;
    // Derselbe Begriff an zwei Stellen: Der Ast dazu macht die Frage eindeutig
    const parent = nodeOf(m, n.parent);
    const front = parent && parent !== root && twice.get(key(n.text))! > 1 ? `${n.text} (${parent.text})` : n.text;
    const from = `map:${m.id}:${n.id}`;
    const kids = childrenOf(m, n.id);
    if (n.note) {
      const more = kids.filter((k) => !k.note && !childrenOf(m, k.id).length).map((k) => k.text);
      out.push({ front, back: n.note, from, ...(more.length ? { note: more.join('\n') } : {}) });
    } else if (kids.length >= 2 && kids.every(short) && !REST.includes(n.text) && !kids.some((k) => REST.includes(k.text))) out.push({ front: `Was gehört zu „${front}“?`, back: kids.map((k) => k.text).join('\n'), from });
  }
  return out;
}

/** Kommt der Begriff in der Erklärung vor, verrät sie die Antwort */
const gives = (note: string, term: string) => {
  const inNote = new Set(words(note).map(stem));
  return words(term).filter((w) => w.length > 3).some((w) => inNote.has(stem(w)));
};

export interface QuizDraft {
  cards: Card[];
  topics: MaterialTopic[];
  /** Knoten, aus denen keine eindeutige Frage wurde */
  left: number;
}

const topicId = (id: string) => id.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Fragen für den Runner. Reihenfolge und Kennungen sind fest: Ein zweiter Durchgang behält den Lernstand. */
export function quizFrom(m: MindMap, from: string = rootOf(m).id): QuizDraft {
  const root = rootOf(m);
  const inside = branchOf(m, from);
  const cards: Card[] = [];
  let left = 0;
  const branch = (n: MapNode) => {
    const path = pathOf(m, n.id);
    return path[path.length - 2] ?? root;
  };
  const used = new Map<string, MaterialTopic>();
  const topicFor = (n: MapNode) => {
    const b = branch(n);
    const id = topicId(b.id);
    const t = used.get(id) ?? { id, title: b.text, facts: 0 };
    used.set(id, { ...t, facts: t.facts! + 1 });
    return id;
  };
  const terms = m.nodes.filter((n) => n.note && short(n) && n.parent !== null);
  const notes = new Map<string, number>();
  for (const n of terms) notes.set(key(n.note!), (notes.get(key(n.note!)) ?? 0) + 1);

  for (const n of m.nodes) {
    if (!inside.has(n.id)) continue;
    const kids = childrenOf(m, n.id);
    let made = false;
    // „Welcher Begriff passt?“ – nur, wenn die Erklärung zu genau einem Begriff gehört und ihn nicht nennt
    if (n.note && n.parent !== null && short(n)) {
      const note = n.note.replace(/\n/g, ' · ');
      const others = terms.filter((x) => key(x.text) !== key(n.text) && !gives(note, x.text));
      const near = others.sort((a, b) => Number(b.parent === n.parent) - Number(a.parent === n.parent) || Math.abs(a.text.length - n.text.length) - Math.abs(b.text.length - n.text.length));
      const wrong = [...new Map(near.map((x) => [key(x.text), x.text])).values()].slice(0, 4);
      if (notes.get(key(n.note)) === 1 && !gives(note, n.text) && wrong.length >= 2 && note.length <= 170) {
        cards.push({ id: `b-${n.id}`, kind: 'begriff', level: n.parent === root.id ? 1 : 2, prompt: `Welcher Begriff passt: „${note}“?`, answer: n.text, wrong, on: true, topic: topicFor(n), ...(n.source ? { source: n.source.quote } : {}), ...(n.unsure ? { weak: true } : {}) });
        made = true;
      }
    }
    // „Was gehört zu …?“ – die falschen Antworten stehen an einem anderen Ast und nirgends unter diesem
    const items = REST.includes(n.text) ? [] : kids.filter((k) => !k.note && short(k) && k.text.length <= 48);
    const groups = m.nodes.filter((x) => x.id !== n.id && x.parent !== n.id);
    if (items.length >= 2 && n.parent !== null) {
      const mine = new Set([...branchOf(m, n.id)].map((id) => key(nodeOf(m, id)!.text)));
      const foreign = groups.filter((x) => !x.note && x.parent && !childrenOf(m, x.id).length && x.text.length <= 48 && !mine.has(key(x.text)) && !branchOf(m, n.id).has(x.id));
      const wrong = [...new Map(foreign.map((x) => [key(x.text), x.text])).values()].slice(0, 4);
      if (wrong.length >= 2)
        for (const k of items) {
          cards.push({ id: `g-${k.id}`, kind: 'zusammenhang', level: 2, prompt: `Was gehört zu „${n.text}“?`, answer: k.text, wrong, on: true, topic: topicFor(k), explain: `${n.text}: ${items.map((i) => i.text).join(', ')}`, ...(k.unsure ? { weak: true } : {}) });
          made = true;
        }
    }
    if (!made && n.parent !== null && (n.note || kids.length)) left++;
  }
  return { cards, topics: [...used.values()], left };
}

/** Mindmap als gegliederter Text (zum Kopieren) */
export function textOf(m: MindMap): string {
  const out: string[] = [];
  const walk = (n: MapNode, depth: number) => {
    const line = n.note ? `${n.text}: ${n.note.replace(/\n/g, '; ')}` : n.text;
    out.push(depth === 0 ? line : depth === 1 ? `\n${line}` : `${'  '.repeat(depth - 2)}• ${line}`);
    for (const k of childrenOf(m, n.id)) walk(k, depth + 1);
  };
  walk(rootOf(m), 0);
  return out.join('\n');
}
