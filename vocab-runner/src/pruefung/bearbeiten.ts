// Aufgaben vor der Prüfung von Hand ändern. Aus der Aufgabe wird ein Formular aus einfachen Texten und zurück. Fehlt etwas
// oder wäre die Lösung nicht mehr eindeutig, kommt statt der Aufgabe ein Satz zurück, der sagt, was zu tun ist.
import { answerKey } from '../vocab/text';
import type { Item, Part } from './aufgaben';

export interface Form {
  prompt: string;
  /** einfach: richtige Antwort · offen: Musterantwort */
  answer: string;
  /** einfach: falsche Antworten · kurz: gültige Lösungen · offen: Schlüsselbegriffe (je Zeile eine) */
  lines: string;
  /** mehrfach */
  statements: { text: string; right: boolean }[];
  /** zuordnen */
  pairs: { left: string; right: string }[];
  /** luecke: Sätze mit der Lösung in eckigen Klammern */
  gaps: string[];
  /** luecke: zusätzliche Wörter zur Auswahl, je Zeile eins */
  extra: string;
}

export function formOf(it: Item): Form {
  const f: Form = { prompt: it.prompt, answer: '', lines: '', statements: [], pairs: [], gaps: [], extra: '' };
  switch (it.kind) {
    case 'einfach':
      return { ...f, answer: it.answers[it.correct], lines: it.answers.filter((_, i) => i !== it.correct).join('\n') };
    case 'mehrfach':
      return { ...f, statements: it.statements.map(({ text, right }) => ({ text, right })) };
    case 'zuordnen':
      return { ...f, pairs: it.left.map((left, i) => ({ left, right: it.right[it.pairs[i]] })) };
    case 'luecke': {
      const used = new Set(it.sentences.map((s) => s.solution));
      return { ...f, gaps: it.sentences.map((s) => `${s.before}[${it.bank[s.solution]}]${s.after}`), extra: it.bank.filter((_, i) => !used.has(i)).join('\n') };
    }
    case 'kurz':
      return { ...f, lines: it.solutions.join('\n') };
    case 'offen':
      return { ...f, answer: it.model, lines: it.terms.join('\n') };
  }
}

const linesOf = (s: string) => [...new Set(s.split('\n').map((x) => x.trim()).filter(Boolean))];
const twice = (list: readonly string[]) => new Set(list.map((x) => answerKey(x) || x)).size < list.length;
/** Geänderter Teil: Frage und Lösung wie jetzt in der Aufgabe. Erklärungen zur alten Fassung passen nicht mehr. */
const part = (p: Part, prompt: string, answer: string, wrong: string[]): Part =>
  p.prompt === prompt && p.answer === answer ? { ...p, wrong } : { id: p.id, topic: p.topic, level: p.level, prompt, answer, wrong, ...(p.caption ? { caption: p.caption } : {}), ...(p.listId ? { listId: p.listId } : {}), ...(p.asked ? { asked: p.asked } : {}), ...(p.where ? { where: p.where } : {}) };

const sorted = (list: readonly string[], rng: () => number) => list.map((x) => ({ x, r: rng() })).sort((a, b) => a.r - b.r).map((o) => o.x);

export function applyForm(it: Item, f: Form, rng: () => number = Math.random): { item: Item } | { error: string } {
  const prompt = f.prompt.trim();
  const answer = f.answer.trim();
  if (!prompt) return { error: 'Die Frage darf nicht leer sein.' };
  switch (it.kind) {
    case 'einfach': {
      const wrong = linesOf(f.lines);
      if (!answer) return { error: 'Es fehlt die richtige Antwort.' };
      if (wrong.length < 2) return { error: 'Es braucht mindestens zwei falsche Antworten, jede in einer eigenen Zeile.' };
      if (wrong.length > 5) return { error: 'Höchstens fünf falsche Antworten, sonst wird die Aufgabe unübersichtlich.' };
      if (twice([answer, ...wrong])) return { error: 'Zwei Antworten sind gleich. Nur eine darf richtig sein.' };
      const answers = sorted([answer, ...wrong], rng);
      return { item: { ...it, edited: true, prompt, answers, correct: answers.indexOf(answer), parts: [part(it.parts[0], prompt, answer, wrong)] } };
    }
    case 'mehrfach': {
      const list = f.statements.map((s, i) => ({ ...s, text: s.text.trim(), old: it.statements[i] })).filter((s) => s.text);
      const right = list.filter((s) => s.right).length;
      if (list.length < 3) return { error: 'Es braucht mindestens drei Aussagen.' };
      if (!right) return { error: 'Mindestens eine Aussage muss richtig sein.' };
      if (twice(list.map((s) => s.text))) return { error: 'Zwei Aussagen sind gleich.' };
      const parts: Part[] = [];
      const statements = list.map((s) => {
        const p = it.parts[s.old?.part ?? 0];
        const same = !!s.old && s.old.text === s.text && s.old.right === s.right;
        const own = same ? p : part(p, `Stimmt das? „${s.text}“`, s.right ? 'Ja' : 'Nein', [s.right ? 'Nein' : 'Ja']);
        // Unveränderte Aussagen derselben Vorlage bleiben zusammen
        let at = same ? parts.indexOf(own) : -1;
        if (at < 0) at = parts.push(own) - 1;
        return { text: s.text, right: s.right, part: at };
      });
      return { item: { ...it, edited: true, prompt, statements, parts, points: right } };
    }
    case 'zuordnen': {
      const list = f.pairs.map((p, i) => ({ left: p.left.trim(), right: p.right.trim(), i })).filter((p) => p.left || p.right);
      if (list.some((p) => !p.left || !p.right)) return { error: 'Jede Zeile braucht beide Seiten.' };
      if (list.length < 3) return { error: 'Es braucht mindestens drei Paare.' };
      if (twice(list.map((p) => p.left)) || twice(list.map((p) => p.right))) return { error: 'Ein Begriff steht doppelt da. Dann ist die Zuordnung nicht eindeutig.' };
      const right = sorted(list.map((p) => p.right), rng);
      return { item: { ...it, edited: true, prompt, points: list.length, left: list.map((p) => p.left), right, pairs: list.map((p) => right.indexOf(p.right)), parts: list.map((p) => {
            const old = it.parts[Math.min(p.i, it.parts.length - 1)];
            return it.left[p.i] === p.left && it.right[it.pairs[p.i]] === p.right ? old : part(old, p.left, p.right, list.filter((x) => x !== p).map((x) => x.right));
          }) } };
    }
    case 'luecke': {
      const rows = f.gaps.map((s, i) => ({ s: s.trim(), i })).filter((g) => g.s);
      if (!rows.length) return { error: 'Es braucht mindestens einen Satz.' };
      const cut = rows.map(({ s, i }) => ({ m: /^([^[\]]*)\[([^[\]]+)\]([^[\]]*)$/.exec(s), i }));
      if (cut.some((c) => !c.m || !c.m[2].trim())) return { error: 'In jedem Satz steht genau eine Lösung in eckigen Klammern, zum Beispiel: Wasser siedet bei [100 °C].' };
      const words = cut.map((c) => c.m![2].trim());
      const extra = linesOf(f.extra);
      if (twice([...words, ...extra])) return { error: 'Ein Wort steht doppelt in der Auswahl.' };
      if (words.length + extra.length < 2) return { error: 'Es braucht mindestens zwei Wörter zur Auswahl.' };
      const bank = sorted([...words, ...extra], rng);
      return {
        item: {
          ...it,
          edited: true,
          prompt,
          points: rows.length,
          bank,
          sentences: cut.map((c, k) => ({ before: c.m![1], after: c.m![3], solution: bank.indexOf(words[k]) })),
          parts: cut.map((c, k) => {
            const p = it.parts[Math.min(c.i, it.parts.length - 1)];
            const old = it.sentences[c.i];
            const same = !!old && old.before === c.m![1] && old.after === c.m![3] && it.bank[old.solution] === words[k];
            return same ? p : part(p, `${c.m![1]}…${c.m![3]}`, words[k], bank.filter((w) => w !== words[k]));
          }),
        },
      };
    }
    case 'kurz': {
      const solutions = linesOf(f.lines);
      if (!solutions.length) return { error: 'Es fehlt die Lösung.' };
      return { item: { ...it, edited: true, prompt, solutions, parts: [part(it.parts[0], prompt, solutions[0], it.parts[0].wrong.filter((w) => !solutions.includes(w)))] } };
    }
    case 'offen': {
      if (!answer) return { error: 'Es fehlt die Musterantwort. Ohne sie lässt sich nichts vergleichen.' };
      return { item: { ...it, edited: true, prompt, model: answer, terms: linesOf(f.lines), parts: [part(it.parts[0], prompt, answer, [])] } };
    }
  }
}
