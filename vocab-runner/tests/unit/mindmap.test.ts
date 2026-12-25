import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { playable, type Card } from '../../src/lernen/material';
import { loadTasks } from '../../src/lernen/faecher';
import { TOPIC_SUBJECTS, topicDeck, type Deck } from '../../src/karten/karten';
import { pdfWith } from '../../src/mindmap/bild';
import { REST, conceptOf, fromList, fromPages, fromTasks } from '../../src/mindmap/erzeugen';
import { guessSubject } from '../../src/mindmap/fach';
import { layout, linkPath, neighbour, wrap, guess, styleOf } from '../../src/mindmap/layout';
import {
  MAX_NODES,
  addNode,
  blankMap,
  branchOf,
  childrenOf,
  colorOf,
  confirmNode,
  deleteMap,
  duplicateMap,
  editNode,
  findMap,
  foldNode,
  mapBook,
  moveNode,
  nodeOf,
  removeNode,
  reparent,
  restoreMap,
  rootOf,
  saveMap,
  shiftNode,
  tidyUp,
  type MindMap,
} from '../../src/mindmap/mindmap';
import { cardsFrom, quizFrom, textOf } from '../../src/mindmap/nutzen';

const text = (name: string) => readFileSync(`tests/unit/material/${name}.txt`, 'utf8');
const samples = readdirSync('tests/unit/material').filter((f) => f.endsWith('.txt')).map((f) => f.slice(0, -4));
const made = (name: string, detail: 'kompakt' | 'ausfuehrlich' = 'ausfuehrlich'): MindMap => ({ ...blankMap(name, 'bio'), nodes: fromPages([{ text: text(name) }], detail).nodes });
const byText = (m: Pick<MindMap, 'nodes'>, t: string) => m.nodes.find((n) => n.text === t)!;
/** Mindmap aus einer eingerückten Gliederung: „Begriff: Erklärung“ */
function tree(lines: string): MindMap {
  let m = blankMap('Mitte', 'bio');
  const at: string[] = [rootOf(m).id];
  for (const l of lines.split('\n').filter((x) => x.trim())) {
    const depth = /^ */.exec(l)![0].length / 2;
    const [t, note] = l.trim().split(': ');
    const [next, id] = addNode(m, at[depth], { text: t, ...(note ? { note } : {}) });
    m = next;
    at[depth + 1] = id!;
  }
  return m;
}

beforeEach(() => mapBook.set({ maps: [] }));

describe('Mindmap aus Text', () => {
  it('macht aus Überschriften Äste und aus Aussagen Begriffe mit Erklärung', () => {
    const m = made('verdauung');
    expect(rootOf(m).text).toBe('Die Verdauung des Menschen');
    expect(childrenOf(m, rootOf(m).id).map((n) => n.text)).toEqual(['Allgemein', 'Mund und Speiseröhre', 'Der Magen', 'Dünndarm und Dickdarm']);
    const mouth = byText(m, 'Mund und Speiseröhre');
    expect(childrenOf(m, mouth.id).map((n) => n.text)).toContain('Speichel');
    expect(byText(m, 'Der Magen').note).toBe('ein muskulöser Hohlraum mit einem Fassungsvermögen von etwa 1,5 Litern');
  });

  it('fasst Tabellenzeilen zusammen und hält Aufzählungen beieinander', () => {
    expect(byText(made('verdauung'), 'Lipase').note).toBe('Bildungsort: Bauchspeicheldrüse\nWirkung: spaltet Fette');
    const notes = made('notizen');
    expect(childrenOf(notes, byText(notes, 'Ausgangsstoffe').id).map((n) => n.text)).toEqual(['Wasser', 'Kohlenstoffdioxid']);
  });

  it.each(samples)('%s: jeder Knoten ist belegt, nichts ist erfunden', (name) => {
    const source = text(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
    for (const detail of ['kompakt', 'ausfuehrlich'] as const) {
      const { nodes, report } = fromPages([{ text: text(name) }], detail);
      const words = nodes.filter((n) => !REST.includes(n.text)).flatMap((n) => `${n.text} ${n.note ?? ''}`.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
      // „den durchschnittlichen Zustand“ → „der durchschnittliche Zustand“: gleicher Wortstamm genügt
      for (const w of words) expect(source, `${name}: ${w}`).toContain(w.slice(0, Math.max(4, w.length - 2)));
      expect(nodes.filter((n) => n.parent === null)).toHaveLength(1);
      for (const n of nodes) if (n.parent) expect(nodes.some((x) => x.id === n.parent)).toBe(true);
      expect(report.nodes).toBe(nodes.length - 1);
      expect(report.unsure).toBe(nodes.filter((n) => n.unsure).length);
    }
  });

  it('bildet keine doppelten Geschwister und kürzt in der kompakten Fassung', () => {
    for (const name of samples) {
      const m = made(name);
      for (const n of m.nodes) {
        const kids = childrenOf(m, n.id).map((k) => k.text.toLowerCase());
        expect(new Set(kids).size, `${name}: ${n.text}`).toBe(kids.length);
      }
      expect(made(name, 'kompakt').nodes.length).toBeLessThanOrEqual(m.nodes.length);
    }
  });

  it('markiert, was sich auf etwas Vorheriges bezieht', () => {
    const m = made('verdauung');
    const p = byText(m, 'Peristaltik');
    expect(p.unsure).toBeTruthy();
    expect(p.source?.quote).toContain('Peristaltik');
    expect(confirmNode(m, p.id).nodes.find((n) => n.id === p.id)!.unsure).toBeUndefined();
  });

  it('sagt offen, wenn der Text keine Überschriften hat', () => {
    const flat = text('industrie').split('\n').filter((l) => /[.]\s*$/.test(l)).join('\n');
    const d = fromPages([{ text: flat }], 'ausfuehrlich');
    expect(d.report.grouped).toBe(true);
    expect(childrenOf(d, d.nodes[0].id).every((n) => n.unsure)).toBe(true);
  });

  it('liefert bei leerem oder sinnlosem Text nur den Hauptbegriff', () => {
    expect(fromPages([{ text: '' }], 'ausfuehrlich').nodes).toHaveLength(1);
    expect(fromPages([{ text: '12 34 56 78\n--- ***' }], 'ausfuehrlich').nodes.length).toBeLessThan(3);
  });

  it('erkennt, was als Begriff taugt', () => {
    expect(conceptOf('Der Speichel')).toBe('Speichel');
    expect(conceptOf('Der zweite Stand')).toBe('Der zweite Stand');
    expect(conceptOf('unverdauliche Reste')).toBe('Unverdauliche Reste');
    expect(conceptOf('Diese Reaktion')).toBeNull();
    expect(conceptOf('Man')).toBeNull();
  });
});

describe('Mindmap aus Themen und Listen', () => {
  it('sortiert Zuordnungen nach der Antwort und dreht Fragen nach dem Begriff um', async () => {
    const all = (await Promise.all(TOPIC_SUBJECTS.map((s) => loadTasks(s.id)))).flat();
    const animals = fromTasks('Tiere', all.find((t) => t.topic === 'bio.tiere')!.tasks!, 'ausfuehrlich');
    const mammals = byText(animals, 'Säugetiere');
    expect(childrenOf(animals, mammals.id).map((n) => n.text)).toContain('Delfin');
    const cell = fromTasks('Zelle', all.find((t) => t.topic === 'bio.zelle')!.tasks!, 'ausfuehrlich');
    expect(byText(cell, 'Zellkern').note).toBe('Steuert die Zelle und enthält das Erbgut');
    // Hauptstädte werden von beiden Seiten gefragt – in der Mindmap stehen sie einmal
    const capitals = fromTasks('Hauptstädte', all.find((t) => t.topic === 'geo.hauptstaedte')!.tasks!, 'ausfuehrlich');
    expect(capitals.nodes.filter((n) => n.text === 'Berlin' || n.text === 'Deutschland')).toHaveLength(1);
    expect(capitals.report.left).toBeGreaterThan(50);
  });

  it('ordnet Vokabeln nach Wortart', () => {
    const e = (term: string, translation: string) => ({ id: term, term, translation });
    const d = fromList({ id: 'l', name: 'Unit 1', sourceLang: 'en', targetLang: 'de', entries: [e('to run', 'laufen'), e('house', 'das Haus'), e('dog', 'Hund'), e('How are you?', 'Wie geht es dir?'), e('quick', 'schnell')] } as never, 'ausfuehrlich');
    expect(childrenOf(d, d.nodes[0].id).map((n) => [n.text, childrenOf(d, n.id).map((k) => k.text)])).toEqual([
      ['Verben', ['to run']],
      ['Nomen', ['house', 'dog']],
      ['Wendungen', ['How are you?']],
      ['Weitere Wörter', ['quick']],
    ]);
  });

  it('schlägt das passende Fach vor', async () => {
    const all = (await Promise.all(TOPIC_SUBJECTS.map((s) => loadTasks(s.id)))).flat();
    const decks = TOPIC_SUBJECTS.flatMap((s) => s.topics.map((t) => topicDeck(t.id, all, {}))).filter((d): d is Deck => !!d);
    expect(guessSubject(text('zelle'), decks)).toBe('bio');
    expect(guessSubject(text('saeuren'), decks)).toBe('chemie');
    expect(guessSubject(text('platten'), decks)).toBe('geo');
    expect(guessSubject(text('industrie'), decks)).toBe('geschichte');
    expect(guessSubject('Hallo Welt', decks)).toBeNull();
  });
});

describe('Bearbeiten', () => {
  it('fügt an, ändert, löscht mit allem darunter – der Hauptbegriff bleibt', () => {
    const m = tree('A\n  A1: eins\n  A2\n    A2a\nB');
    expect(childrenOf(m, rootOf(m).id).map((n) => n.side)).toEqual([1, -1]);
    const a = byText(m, 'A');
    expect(branchOf(m, a.id).size).toBe(4);
    expect(removeNode(m, a.id).nodes.map((n) => n.text)).toEqual(['Mitte', 'B']);
    expect(removeNode(m, rootOf(m).id)).toBe(m);
    expect(nodeOf(editNode(m, a.id, { text: '  Neu  ', note: ' ' }), a.id)).toMatchObject({ text: 'Neu', note: undefined });
    // Ein leerer Begriff löscht den alten nicht
    expect(nodeOf(editNode(m, a.id, { text: '   ' }), a.id)!.text).toBe('A');
    expect(addNode(m, a.id, { text: '  ' })[1]).toBeNull();
    expect(addNode(m, 'gibtsnicht', { text: 'x' })[1]).toBeNull();
  });

  it('hat eine Obergrenze', () => {
    const m = blankMap('Voll', 'bio');
    const full = { ...m, nodes: [...m.nodes, ...Array.from({ length: MAX_NODES - 1 }, (_, i) => ({ id: `n${i}`, parent: m.nodes[0].id, text: `${i}` }))] };
    expect(addNode(full, m.nodes[0].id, { text: 'zu viel' })).toEqual([full, null]);
  });

  it('hängt um, aber nie unter sich selbst', () => {
    const m = tree('A\n  A1\n    A1a\nB');
    const [a, a1, a1a, b] = ['A', 'A1', 'A1a', 'B'].map((t) => byText(m, t).id);
    expect(reparent(m, a, a1a)).toBe(m);
    expect(reparent(m, a, a)).toBe(m);
    expect(reparent(m, a1, a)).toBe(m);
    const moved = reparent(m, a1, b);
    expect(childrenOf(moved, b).map((n) => n.id)).toEqual([a1]);
    expect(childrenOf(moved, a1).map((n) => n.id)).toEqual([a1a]);
    // Wird ein Unterpunkt zum Ast, behält er seine Farbe
    const up = reparent(m, a1, rootOf(m).id);
    expect(colorOf(up, a1)).toBe(colorOf(m, a1));
  });

  it('tauscht Geschwister und klappt ein', () => {
    const m = tree('A\n  1\n  2\n  3');
    const a = byText(m, 'A').id;
    expect(childrenOf(shiftNode(m, byText(m, '3').id, -1), a).map((n) => n.text)).toEqual(['1', '3', '2']);
    expect(shiftNode(m, byText(m, '1').id, -1)).toBe(m);
    const folded = foldNode(m, a, true);
    const l = layout(folded);
    expect(l.boxes.size).toBe(2);
    expect(l.boxes.get(a)!.hidden).toBe(3);
    // Wer etwas anhängt, will es sehen
    expect(nodeOf(addNode(folded, a, { text: 'neu' })[0], a)!.folded).toBe(false);
  });

  it('behält von Hand Verschobenes beim automatischen Anordnen', () => {
    const m = tree('A\n  1\nB\nC');
    const moved = moveNode(m, byText(m, 'A').id, { x: 512.4, y: -90 });
    const at = (x: MindMap) => layout(x).boxes.get(byText(m, 'A').id)!;
    expect(at(moved)).toMatchObject({ x: 512, y: -90 });
    // neue Knoten daneben ändern daran nichts
    expect(at(addNode(moved, rootOf(m).id, { text: 'D' })[0])).toMatchObject({ x: 512, y: -90 });
    expect(at(tidyUp(moved, false))).toMatchObject({ x: 512, y: -90 });
    expect(nodeOf(tidyUp(moved, true), byText(m, 'A').id)!.at).toBeUndefined();
    expect(moveNode(m, rootOf(m).id, { x: 5, y: 5 }).nodes).toEqual(m.nodes);
  });
});

describe('Anordnung', () => {
  it.each(samples)('%s: kein Kasten überdeckt einen anderen', (name) => {
    const l = layout(made(name));
    const all = [...l.boxes.values()];
    for (const a of all)
      for (const b of all)
        if (a !== b) expect(Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2, `${a.node.text} / ${b.node.text}`).toBe(false);
    expect(l.edges).toHaveLength(all.length - 1);
    expect(l.x0).toBeLessThan(0);
    expect(l.x1).toBeGreaterThan(0);
  });

  it('bricht um, ohne Buchstaben zu verlieren', () => {
    const s = styleOf(2).text;
    const long = 'Donaudampfschifffahrtsgesellschaftskapitänsmütze und kurz';
    const lines = wrap(long, 120, s, guess);
    expect(lines.join('').replace(/-/g, '').replace(/\s/g, '')).toBe(long.replace(/\s/g, ''));
    for (const l of lines) expect(guess(l, s)).toBeLessThanOrEqual(121);
    expect(wrap('eins zwei drei vier fünf sechs sieben acht neun zehn', 60, s, guess, 2)).toHaveLength(2);
    expect(wrap('eins zwei drei vier fünf sechs sieben acht', 60, s, guess, 2)[1]).toMatch(/…$/);
  });

  it('zeichnet jede Linienart und findet Nachbarn', () => {
    const m = tree('A\n  1\n  2\nB');
    const l = layout(m);
    const root = l.boxes.get(rootOf(m).id)!;
    const a = l.boxes.get(byText(m, 'A').id)!;
    expect(linkPath(root, a, 'bogen')).toMatch(/^M[-\d. ]+C/);
    expect(linkPath(root, a, 'gerade')).toMatch(/^M[-\d. ]+L/);
    expect(linkPath(root, a, 'ecke')).toMatch(/^M[-\d. ]+H/);
    expect(neighbour(l, root.node.id, 'right')).toBe(a.node.id);
    expect(neighbour(l, root.node.id, 'left')).toBe(byText(m, 'B').id);
    expect(neighbour(l, byText(m, '1').id, 'down')).toBe(byText(m, '2').id);
    expect(neighbour(l, byText(m, '1').id, 'left')).toBe(a.node.id);
  });
});

describe('Speicher', () => {
  it('sichert, dupliziert, löscht und stellt wieder her', () => {
    const m = saveMap({ ...tree('A\n  1'), deck: 'd1', quiz: 'q1' });
    expect(findMap(m.id)!.nodes).toHaveLength(3);
    const copy = duplicateMap(m);
    expect(copy.id).not.toBe(m.id);
    expect(copy.name).toBe('Mitte (Kopie)');
    expect(copy.deck).toBeUndefined();
    expect(copy.nodes.map((n) => n.text)).toEqual(m.nodes.map((n) => n.text));
    expect(copy.nodes.some((n) => m.nodes.some((x) => x.id === n.id))).toBe(false);
    expect(layout(copy).boxes.size).toBe(3);
    const gone = deleteMap(m.id)!;
    expect(findMap(m.id)).toBeNull();
    restoreMap(gone);
    restoreMap(gone);
    expect(mapBook.get().maps.filter((x) => x.id === m.id)).toHaveLength(1);
  });
});

describe('Karten und Fragen aus Knoten', () => {
  it('macht Karten für den gewählten Ast und benennt doppelte Begriffe genauer', () => {
    const m = tree('Magen\n  Pepsin: spaltet Eiweiß\nDarm\n  Pepsin: wird hier zerlegt\n  Teile\n    Dünndarm\n    Dickdarm');
    const all = cardsFrom(m);
    expect(all.map((c) => c.front)).toEqual(['Was gehört zu „Mitte“?', 'Pepsin (Magen)', 'Was gehört zu „Darm“?', 'Pepsin (Darm)', 'Was gehört zu „Teile“?']);
    expect(new Set(all.map((c) => c.from)).size).toBe(all.length);
    const part = cardsFrom(m, byText(m, 'Magen').id);
    expect(part).toEqual([expect.objectContaining({ front: 'Pepsin (Magen)', back: 'spaltet Eiweiß' })]);
  });

  it('stellt nur eindeutige Fragen', () => {
    for (const name of samples) {
      const m = made(name);
      const q = quizFrom(m);
      expect(q.cards.length, name).toBeGreaterThanOrEqual(3);
      expect(new Set(q.cards.map((c) => c.id)).size).toBe(q.cards.length);
      for (const c of q.cards as Card[]) {
        expect(playable(c), c.prompt).toBe(true);
        expect(c.wrong.map((w) => w.toLowerCase())).not.toContain(c.answer.toLowerCase());
        expect(new Set(c.wrong.map((w) => w.toLowerCase())).size).toBe(c.wrong.length);
        if (c.kind === 'begriff') expect(c.prompt.toLowerCase()).not.toContain(` ${c.answer.toLowerCase()} `);
        expect(q.topics.some((t) => t.id === c.topic)).toBe(true);
      }
    }
  });

  it('fragt nicht, wenn zwei Begriffe dieselbe Erklärung haben oder falsche Antworten fehlen', () => {
    expect(quizFrom(tree('A: gleich\nB: gleich\nC: anders\nD: noch anders')).cards.map((c) => c.answer)).toEqual(['C', 'D']);
    expect(quizFrom(tree('A: eins\nB: zwei')).cards).toEqual([]);
    // Unterpunkte, die auch anderswo stehen könnten, sind keine falschen Antworten
    const m = tree('Obst\n  Apfel\n  Birne\nGemüse\n  Lauch\n  Kohl\n  Apfel');
    for (const c of quizFrom(m).cards.filter((c) => c.prompt.includes('Obst'))) expect(c.wrong).not.toContain('Apfel');
  });

  it('gibt die Gliederung als Text aus', () => {
    expect(textOf(tree('A: eins\n  1\nB'))).toBe('Mitte\n\nA: eins\n• 1\n\nB');
  });
});

it('baut ein gültiges PDF: Verweise zeigen genau auf ihre Objekte', () => {
  const pdf = pdfWith(new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]), 1200, 800, 'Säuren – Überblick');
  const s = Buffer.from(pdf).toString('latin1');
  expect(s.startsWith('%PDF-1.4')).toBe(true);
  const start = Number(/startxref\n(\d+)/.exec(s)![1]);
  expect(s.slice(start, start + 4)).toBe('xref');
  const rows = s.slice(start).split('\n').slice(3, 9);
  rows.forEach((r, i) => expect(s.slice(Number(r.slice(0, 10))).startsWith(`${i + 1} 0 obj`)).toBe(true));
  expect(s).toContain('/MediaBox [0 0 842 595]');
  expect(s).toContain('/Length 7 ');
});
