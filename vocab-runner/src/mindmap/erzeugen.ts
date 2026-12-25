// Mindmap aus Lernstoff: feste Regeln, keine KI. Äste sind die Überschriften des Textes, Knoten die Begriffe darin:
//   · „Begriff: Erklärung“, Zeittafeln und Tabellenzeilen → Begriff mit Erklärung
//   · „X ist …“, „Unter X versteht man …“, „… nennt man X“ → X mit dem Rest des Satzes
//   · Aufzählungen mit Einleitung → Knoten mit Unterpunkten
//   · mehrere Aussagen über denselben Begriff → ein Knoten, die weiteren hängen daran
// Jeder Text eines Knotens steht so im Material; nichts wird ergänzt. Was die Regeln nicht sicher zuordnen konnten, ist
// markiert, was sie weggelassen haben, wird gezählt.
import { squeeze, splitClause, type Clause } from '../lernen/satz';
import { analyse, cap, isAdverbial, key, noParens, stem, strip, words, type Fact, type SourcePage } from '../lernen/inhalte';
import { titleOf } from '../lernen/gliederung';
import type { Task } from '../lernen/typen';
import type { VocabList } from '../vocab/types';
import { fold, uid } from '../vocab/text';
import { MAX_NOTE, MAX_TEXT, tidyUp, type MapNode, type MindMap } from './mindmap';

/** Sammeläste ohne eigenen Inhalt */
export const REST = ['Allgemein', 'Weiteres', 'Weitere Wörter'];

export type Detail = 'kompakt' | 'ausfuehrlich';

export interface Report {
  /** Hauptäste und Knoten insgesamt (ohne Hauptbegriff) */
  branches: number;
  nodes: number;
  /** markierte Knoten */
  unsure: number;
  /** Einzelheiten, die nicht aufgenommen wurden */
  left: number;
  /** Stellen im Material, die sich nicht lesen ließen */
  unread: number;
  /** Text ohne Überschriften: Die Äste sind häufige Begriffe */
  grouped: boolean;
}
export interface Draft {
  title: string;
  nodes: MapNode[];
  report: Report;
}

const LIMITS: Record<Detail, { concepts: number; more: number; weight: number }> = {
  kompakt: { concepts: 6, more: 2, weight: 2 },
  ausfuehrlich: { concepts: 12, more: 4, weight: 1 },
};

const UNCLEAR = 'Der Satz bezieht sich auf etwas, das davor steht.';
const PERSON = 'Ein Fürwort wurde durch einen Namen ersetzt – stimmt der Bezug?';
const OCR = 'Diese Stelle war schwer zu lesen.';
const GROUPED = 'Der Text hat keine Überschriften. Dieser Ast fasst Sätze mit demselben Begriff zusammen.';

const BEFORE = 'Die Erklärung stammt aus dem Satz davor – passt sie?';

const ARTICLE = /^(?:der|die|das|ein|eine|einen|einem|einer|den|dem|des)\s+/i;
/** Diese Wörter allein sind kein Begriff */
const EMPTY = /^(?:man|es|er|sie|wir|ihr|ich|beide|diese[rsn]?|jene[rsn]?|viele|alle|einige|manche|andere|dies|das|kein|keine|jeder|jede|jedes)$/i;
/** „Diese Reaktion“ meint etwas, das davor steht */
const POINTS = /^(?:diese[rsnm]?|solche[rsnm]?|jene[rsnm]?|dessen|deren)\b/i;

/** „Der Speichel“ → „Speichel“, „unverdauliche Reste“ → „Unverdauliche Reste“. null: taugt nicht als Begriff */
export function conceptOf(subject: string): string | null {
  const full = squeeze(noParens(subject)).replace(/^(?:auch|nur|sogar|selbst|besonders) /i, '');
  // „Der zweite Stand“: Ohne Artikel stimmte die Endung nicht mehr
  const s = (/^(?:der|das) \p{Ll}+e \p{Lu}/iu.test(full) ? full : full.replace(ARTICLE, '')).replace(/^["']|["']$/g, '').trim();
  if (!s || POINTS.test(s) || EMPTY.test(s) || !/\p{Lu}/u.test(s) || s.length > 42 || s.split(' ').length > 5) return null;
  return cap(s);
}

/** „ist die kleinste Einheit“ → „die kleinste Einheit“; andere Verben bleiben stehen */
const predicate = (c: Clause) => squeeze(`${c.verb} ${c.rest}`.replace(/^(?:ist (?=(?:der|die|das|ein|eine|kein|keine) )|sind (?=(?:die|keine) ))(?!\S+ (?:das|die) (?:ganze|meiste|gesamte))/, ''));
/** „versteht man den durchschnittlichen Zustand“ → „der durchschnittliche Zustand“ */
const nominative = (s: string) =>
  s
    .replace(/^den (\p{Ll}+)en (?=\p{Lu})/u, 'der $1e ')
    .replace(/^den (?=\p{Lu})/u, 'der ')
    .replace(/^einen (\p{Ll}+)en (?=\p{Lu})/u, 'ein $1er ')
    .replace(/^einen (?=\p{Lu})/u, 'ein ');

interface Idea {
  term: string;
  note: string;
  /** Der Satz erklärt den Begriff ausdrücklich */
  defines?: boolean;
  unsure?: string;
}

/** Aussage in Begriff und Erklärung zerlegen */
export function ideaOf(f: Fact, common: ReadonlyMap<string, number>, avoid = '', before = f.context): Idea | null {
  if (f.term && f.value) return { term: f.term, note: f.value, defines: true };
  if (f.row && f.column && f.value) return { term: f.row, note: `${f.column}: ${f.value}` };
  const plain = squeeze(strip(f.plain));
  const def =
    /^Unter (?:der |dem |den |einer |einem |einen )?(.{3,42}?) versteht man (.+)$/u.exec(plain) ??
    /^Als (?:den |die |das |eine[nr]? )?(.{3,42}?) bezeichnet man (.+)$/u.exec(plain);
  if (def) {
    // „Unter der Sozialen Frage“ → „Soziale Frage“
    const term = conceptOf(/^Unter der /.test(plain) ? def[1].replace(/^(\p{L}+)en (?=\p{Lu})/u, '$1e ') : def[1]);
    if (term) return { term, note: nominative(def[2]), defines: true };
  }
  const named = /^(.{8,}?) (?:nennt man|bezeichnet man als|heißt|heißen) (?:auch )?(?:den |die |das |eine[nr]? )?(\p{Lu}[\p{L} -]{2,40})$/u.exec(plain);
  if (named) {
    // „Diese Bewegung nennt man Peristaltik“: Was gemeint ist, steht im Satz davor
    if (!POINTS.test(named[1])) return { term: cap(named[2]), note: nominative(named[1]), defines: true };
    if (before) return { term: cap(named[2]), note: squeeze(strip(before)), unsure: BEFORE };
    return null;
  }
  if (f.statement) {
    const term = conceptOf(f.statement.subject);
    if (term) return { term, note: predicate({ front: '', verb: f.statement.verb, rest: f.statement.rest }) };
  }
  // Kein brauchbares Subjekt: ein einzelnes Wort vor dem Verb, sonst das im Material häufigste Hauptwort (bei Gleichstand
  // das erste). Der Satz bleibt ganz
  const front = splitClause(plain)?.front ?? '';
  if (/^\p{Lu}[\p{L}-]{4,}$/u.test(front) && !isAdverbial(front) && !EMPTY.test(front) && !POINTS.test(front) && !/^(?:Typisch|Zusätzlich|Außerdem|Ursache|Folge)/.test(front)) return { term: front, note: plain };
  const skip = new Set(words(avoid).map(stem));
  const often = (w: string) => common.get(w) ?? common.get(w.replace(/^\p{Ll}+/u, '')) ?? 0;
  const nouns = [...plain.matchAll(/[^\p{L}-](\p{Ll}?\p{Lu}[\p{L}-]{3,})/gu)].map((m) => m[1]).filter((w) => !skip.has(stem(w)) && often(w));
  const term = nouns.reduce((best, w) => (often(w) > often(best) ? w : best), nouns[0] ?? '');
  return term ? { term, note: plain } : null;
}

const sameTerm = (a: string, b: string) => {
  const norm = (s: string) => words(s.replace(ARTICLE, '')).map(stem).join(' ');
  return norm(a) === norm(b);
};

class Builder {
  nodes: MapNode[] = [];
  left = 0;
  add(parent: string | null, text: string, over: Partial<MapNode> = {}): MapNode {
    const n: MapNode = { id: uid('n'), parent, text: squeeze(text).slice(0, MAX_TEXT), ...over };
    if (n.note) n.note = n.note.slice(0, MAX_NOTE);
    this.nodes.push(n);
    return n;
  }
  kids(id: string) {
    return this.nodes.filter((n) => n.parent === id);
  }
}

const doubtOf = (f: Fact) => (f.unsure ? OCR : f.dangling ? UNCLEAR : f.resolved === 'person' ? PERSON : undefined);

/** Aus Seiten (Material, eingefügter Text) */
export function fromPages(pages: readonly SourcePage[], detail: Detail, name?: string): Draft {
  const a = analyse(pages);
  const limit = LIMITS[detail];
  const b = new Builder();
  const title = name?.trim() || titleOf(pages);
  const root = b.add(null, title);
  const place = (f: Fact) => {
    const s = a.sections.find((x) => x.id === f.section);
    return [pages.length > 1 ? pages[f.page]?.name || `Seite ${f.page + 1}` : '', s && !s.unnamed ? s.title : ''].filter(Boolean).join(' · ');
  };
  /** Satz davor im selben Abschnitt */
  const previous = (f: Fact) => f.context ?? a.facts.filter((x) => x.section === f.section && x.order < f.order && x.kind === 'satz').at(-1)?.text;
  const read = (f: Fact, avoid = ''): Idea | null => {
    const idea = ideaOf(f, a.terms, avoid, previous(f));
    // „Bismarck“ und „Otto von Bismarck“ sind derselbe
    return idea && { ...idea, term: a.names.get(idea.term) ?? idea.term };
  };
  const sourceOf = (f: Fact) => ({ quote: f.text.slice(0, 600), ...(place(f) ? { place: place(f) } : {}) });

  /** Aussagen eines Abschnitts als Knoten unter `at` einhängen */
  const fill = (at: MapNode, facts: readonly Fact[], max: number) => {
    const wanted = [...facts].sort((x, y) => x.order - y.order).filter((f) => {
      if (f.weight >= limit.weight && !(f.dangling && f.weight < 2)) return true;
      // Punkte einer Aufzählung gehören zusammen, auch wenn jeder für sich unscheinbar ist
      if (f.kind === 'punkt' || f.kind === 'eintrag' || f.kind === 'zeit') return true;
      b.left++;
      return false;
    });
    // Zu viele Begriffe? Die wichtigsten bleiben, in der Reihenfolge des Textes
    const terms: { label: string; facts: Fact[]; ideas: (Idea | null)[]; weight: number; group?: boolean }[] = [];
    for (const f of wanted) {
      if (f.kind === 'punkt' && f.group) {
        const label = sameTerm(f.group, at.text) ? at.text : f.group;
        const t = terms.find((x) => x.group && x.label === label);
        if (t) t.facts.push(f), (t.weight += 0.5);
        else terms.push({ label, facts: [f], ideas: [], weight: f.weight + 1, group: true });
        continue;
      }
      const idea = read(f, at.text);
      if (!idea) {
        b.left++;
        continue;
      }
      const t = terms.find((x) => !x.group && sameTerm(x.label, idea.term));
      if (t) t.facts.push(f), t.ideas.push(idea), (t.weight += f.weight * 0.6);
      else terms.push({ label: idea.term, facts: [f], ideas: [idea], weight: f.weight });
    }
    const keep = new Set([...terms].sort((x, y) => y.weight - x.weight).slice(0, max));
    for (const t of terms) {
      if (!keep.has(t)) {
        b.left += t.facts.length;
        continue;
      }
      if (t.group) {
        const own = t.label === at.text;
        const node = own ? at : b.add(at.id, t.label, { source: sourceOf(t.facts[0]) });
        for (const f of t.facts) if (!b.kids(node.id).some((k) => key(k.text) === key(f.plain))) b.add(node.id, f.plain, { source: sourceOf(f), ...(doubtOf(f) ? { unsure: doubtOf(f) } : {}) });
        continue;
      }
      // Aussagen über den Ast selbst gehören an den Ast
      const self = sameTerm(t.label, at.text) || (at === root && sameTerm(t.label, title));
      // Die Erklärung zuerst, Sätze mit unklarem Bezug zuletzt
      const rank = (i: number) => (t.ideas[i]!.defines ? 0 : 1) + (t.facts[i].dangling ? 3 : 0);
      const order = t.facts.map((_, i) => i).sort((x, y) => rank(x) - rank(y) || x - y);
      t.facts = order.map((i) => t.facts[i]);
      t.ideas = order.map((i) => t.ideas[i]);
      const [first] = t.facts;
      const idea = t.ideas[0]!;
      const doubt = idea.unsure ?? doubtOf(first);
      const row = first.kind === 'zelle';
      const note = row ? t.ideas.map((i) => i!.note).join('\n') : idea.note;
      const node = self ? at : b.add(at.id, t.label);
      if (!node.note) {
        node.note = note.slice(0, MAX_NOTE);
        node.source = sourceOf(first);
        if (doubt) node.unsure = doubt;
      } else if (!self || t.ideas.length) b.add(node.id, note, { source: sourceOf(first) });
      if (row) continue;
      t.ideas.slice(1).forEach((i, k) => {
        const f = t.facts[k + 1];
        if (key(i!.note) === key(node.note ?? '') || b.kids(node.id).some((x) => key(x.text) === key(i!.note))) return;
        if (k >= limit.more + (self ? 3 : 0)) return void b.left++;
        b.add(node.id, i!.note, { source: sourceOf(f), ...(doubtOf(f) ? { unsure: doubtOf(f) } : {}) });
      });
    }
  };

  const named = a.sections.filter((s) => !s.unnamed);
  let grouped = false;
  if (named.length > 1 || (named.length === 1 && !sameTerm(named[0].title, title))) {
    const at = new Map<string, MapNode>();
    const titles = new Map(named.map((s) => [s.title.toLowerCase(), s]));
    const nodeFor = (s: (typeof named)[number]): MapNode => {
      const known = at.get(s.id);
      if (known) return known;
      at.set(s.id, root); // Schutz vor Kreisen
      const up = s.parent && titles.get(s.parent.toLowerCase());
      const parent = sameTerm(s.title, title) ? null : up && up !== s ? nodeFor(up) : root;
      const node = parent ? b.add(parent.id, s.title) : root;
      at.set(s.id, node);
      return node;
    };
    // erst alle Äste in der Reihenfolge des Textes, dann ihr Inhalt
    for (const s of named) nodeFor(s);
    for (const s of a.sections) {
      const facts = a.facts.filter((f) => f.section === s.id);
      const node = s.unnamed ? root : at.get(s.id)!;
      if (node !== root) fill(node, facts, limit.concepts);
      else {
        // Einleitung vor der ersten Zwischenüberschrift: was über das Thema selbst gesagt wird, steht beim Hauptbegriff
        const own = facts.filter((f) => f.kind !== 'punkt' && sameTerm(read(f)?.term ?? '', title));
        const rest = facts.filter((f) => !own.includes(f));
        if (own.length) fill(root, own, limit.concepts);
        if (rest.length > 2) {
          // steht im Text vor den Abschnitten, also auch hier
          const general = b.add(root.id, 'Allgemein');
          b.nodes.splice(b.nodes.indexOf(general), 1);
          b.nodes.splice(1, 0, general);
          fill(general, rest, limit.concepts);
        } else if (rest.length) fill(root, rest, limit.concepts);
      }
    }
  } else {
    // Ein einziger Abschnitt oder gar keine Überschrift
    const ideas = a.facts.map((f) => ({ f, idea: f.kind === 'punkt' ? null : read(f, title) }));
    const distinct = new Set(ideas.map((i) => (i.idea ? i.idea.term.toLowerCase() : `g:${i.f.group ?? ''}`)));
    if (distinct.size <= 9) fill(root, a.facts, 9);
    else {
      grouped = true;
      const free = new Set(a.facts);
      const top = [...a.terms].filter(([t]) => !sameTerm(t, title)).sort((x, y) => y[1] - x[1]).slice(0, detail === 'kompakt' ? 5 : 7);
      for (const [term, n] of top) {
        const st = stem(term);
        const mine = [...free].filter((f) => f.stems.has(st) || (f.group && words(f.group).some((w) => stem(w) === st)));
        if (n < 2 || mine.length < 2) continue;
        for (const f of mine) free.delete(f);
        fill(b.add(root.id, term, { unsure: GROUPED }), mine, limit.concepts);
      }
      if (free.size) fill(b.add(root.id, 'Weiteres', { unsure: GROUPED }), [...free], limit.concepts);
    }
  }
  return finish(b, title, a.troubles.filter((t) => t.kind !== 'abbildung' && t.kind !== 'leer' && t.kind !== 'sprache').length, grouped);
}

function finish(b: Builder, title: string, unread: number, grouped: boolean): Draft {
  // Leere Äste (nur Aufgaben oder Bilder unter der Überschrift) sagen nichts
  const root = b.nodes[0];
  const nodes = b.nodes.filter((n) => n.parent !== root.id || n.note || b.kids(n.id).length || b.nodes.length < 4);
  nodes.filter((n) => n.parent === root.id).forEach((n, i) => (n.color = i % 7));
  const map = tidyUp({ nodes } as MindMap, true);
  return { title, nodes: map.nodes, report: { branches: map.nodes.filter((n) => n.parent === root.id).length, nodes: map.nodes.length - 1, unsure: map.nodes.filter((n) => n.unsure).length, left: b.left, unread, grouped } };
}

/** „Welches Organ ist gemeint?“ – hier ist die Antwort der Begriff und die Frage seine Erklärung */
const ASKS_TERM = /gemeint|passt\?|ist das\?/i;

/** Eingebautes Thema: Aufgaben nach ihrer Art gruppiert */
export function fromTasks(title: string, tasks: readonly Pick<Task, 'caption' | 'prompt' | 'answer' | 'explain'>[], detail: Detail): Draft {
  const b = new Builder();
  const root = b.add(null, title);
  const most = detail === 'kompakt' ? 8 : 16;
  type T = (typeof tasks)[number];
  const groups = new Map<string, T[]>();
  const pairs = new Set<string>();
  for (const t of tasks) {
    // „Hauptstadt von …?“ und „Welches Land …?“ fragen dasselbe Paar von beiden Seiten
    if (pairs.has(`${t.answer}|${t.prompt}`)) continue;
    pairs.add(`${t.prompt}|${t.answer}`);
    groups.set(t.caption, [...(groups.get(t.caption) ?? []), t]);
  }
  const why = (t: T) => (t.explain ? { source: { quote: t.explain, place: 'Merksatz' } } : {});
  const some = <X>(list: readonly X[], n: number) => {
    b.left += Math.max(0, list.length - n);
    return list.slice(0, n);
  };
  for (const [caption, list] of groups) {
    const branch = groups.size === 1 ? root : b.add(root.id, caption.replace(/\s*…$/, ''));
    const answers = new Map<string, T[]>();
    for (const t of list) answers.set(t.answer, [...(answers.get(t.answer) ?? []), t]);
    if (list.length >= 6 && answers.size <= list.length * 0.65 && [...answers.values()].every((l) => l.every((t) => t.prompt.length < 40)))
      // Zuordnungen („Zu welcher Tierklasse gehört …“) nach der Antwort sortiert
      for (const [answer, l] of answers) {
        const node = b.add(branch.id, answer);
        for (const t of some(l, detail === 'kompakt' ? 3 : 8)) b.add(node.id, t.prompt, why(t));
      }
    else for (const t of some(list, most)) ASKS_TERM.test(caption) ? b.add(branch.id, t.answer, { note: t.prompt, ...why(t) }) : b.add(branch.id, t.prompt, { note: t.answer, ...why(t) });
  }
  return finish(b, title, 0, false);
}

/** Vokabelliste: nach Wortart, soweit man sie der Schreibweise ansieht */
export function fromList(l: VocabList, detail: Detail): Draft {
  const b = new Builder();
  const root = b.add(null, l.name);
  const most = detail === 'kompakt' ? 10 : 30;
  const groups: Record<string, VocabList['entries']> = { Verben: [], Nomen: [], Wendungen: [], 'Weitere Wörter': [] };
  for (const e of l.entries) {
    const de = l.targetLang === 'de' ? e.translation : l.sourceLang === 'de' ? e.term : '';
    const other = de === e.translation ? e.term : e.translation;
    const one = de.replace(/^(?:der|die|das|ein|eine|sich)\s+/i, '').split(/[,;/(]/)[0].trim();
    const bare = fold(one).split(' ').length;
    if (/^to \w+/.test(other) || (/^\p{Ll}+(?:en|eln|ern)$/u.test(one) && bare === 1)) groups.Verben.push(e);
    else if (bare > 2 || other.split(' ').length > 3) groups.Wendungen.push(e);
    else if (/^\p{Lu}/u.test(one)) groups.Nomen.push(e);
    else groups['Weitere Wörter'].push(e);
  }
  for (const [name, list] of Object.entries(groups)) {
    if (!list.length) continue;
    const branch = b.add(root.id, name);
    for (const e of list.slice(0, most)) b.add(branch.id, e.term, { note: e.translation });
    b.left += Math.max(0, list.length - most);
  }
  return finish(b, l.name, 0, false);
}
