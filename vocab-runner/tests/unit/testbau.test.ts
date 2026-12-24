// Tests zusammenstellen: Länge nach Stoff, Themen nach Gewicht, Stufen, keine Zwillinge, verteilte Antwortplätze, Speichern.
import { readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Question } from '../../src/game/quiz';
import { nearTwin } from '../../src/lernen/abdeckung';
import { makeCards, topicsOf } from '../../src/lernen/fragen';
import { KIND_NAMES, playable, type Material, type Page } from '../../src/lernen/material';
import type { QuestionMeta } from '../../src/lernen/quelle';
import { contentOf, createSession, drawTest, topicQuestions } from '../../src/lernen/runde';
import { balancedSlots, composeTest, orderTest, placeAt, slotMachine } from '../../src/lernen/test';
import { TEST_LENGTHS, TEST_LEVELS, levelPlan, materialSizes, testSizes } from '../../src/lernen/testarten';
import { memoryKv } from '../../src/vocab/kv';
import { createMaterial, findMaterial, flush, getState, initStore, setChoice, updateMaterial } from '../../src/vocab/store';

const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const DIR = new URL('./material/', import.meta.url);
const texts = readdirSync(DIR).map((f) => ({ name: f.replace('.txt', ''), text: readFileSync(new URL(f, DIR), 'utf8') }));
const materials: Material[] = texts.map(({ name, text }) => {
  const pages: Page[] = [{ id: 'p', name: 'Seite 1', text, source: 'text' }];
  return { id: name, name, subject: 'bio', pages, cards: makeCards(pages), topics: topicsOf(pages), createdAt: 0, updatedAt: 0 };
});

beforeEach(async () => {
  await initStore(memoryKv());
});

describe('Testlänge', () => {
  it('richtet sich nach dem Stoff und wächst nie über die vorhandenen Fragen hinaus', () => {
    for (const [facts, pool] of [[4, 6], [12, 20], [30, 45], [120, 160], [0, 25]]) {
      const s = testSizes(facts, pool);
      expect(s.kurz).toBeLessThanOrEqual(s.normal);
      expect(s.normal).toBeLessThanOrEqual(s.lang);
      expect(s.normal).toBeLessThanOrEqual(s.simulation);
      expect(Math.max(...Object.values(s))).toBeLessThanOrEqual(Math.min(pool, 36));
    }
    expect(testSizes(30, 45)).toEqual({ kurz: 10, normal: 20, lang: 33, simulation: 27 });
    expect(testSizes(5, 5)).toEqual({ kurz: 5, normal: 5, lang: 5, simulation: 5 });
  });

  it('teilt die Stufen auf', () => {
    expect(levelPlan(20, 'gemischt')).toEqual([7, 8, 5]);
    expect(levelPlan(10, 'leicht')).toEqual([8, 2, 0]);
    expect(levelPlan(10, 'schwer').reduce((a, b) => a + b)).toBe(10);
    expect(levelPlan(10, 'schwer')[0]).toBe(0);
  });
});

describe('Auswahl der Fragen', () => {
  for (const m of materials)
    it(`${m.name}: alle Themen, viele Inhalte, keine Zwillinge – in jeder Länge und Stufe`, () => {
      const sizes = materialSizes(m);
      const pool = m.cards.filter(playable);
      const withQuestions = new Set(pool.map((c) => c.topic));
      for (const l of TEST_LENGTHS)
        for (const lv of TEST_LEVELS) {
          const t = composeTest(m, sizes[l.id], lv.id, rng(7));
          expect(new Set(t.map((c) => c.id)).size).toBe(t.length);
          t.forEach((x, i) => t.slice(i + 1).forEach((y) => expect(nearTwin(x, y), `${x.prompt} / ${y.prompt}`).toBe(false)));
          // Mindestens vier Fünftel der gewünschten Länge – der Rest wären Wiederholungen
          expect(t.length, `${l.id} ${lv.id}`).toBeGreaterThanOrEqual(Math.floor(sizes[l.id] * 0.8));
        }
      const normal = composeTest(m, sizes.normal, 'gemischt', rng(3));
      const covered = new Set(normal.map((c) => c.topic));
      expect(covered.size, `${[...covered]} von ${[...withQuestions]}`).toBeGreaterThanOrEqual(Math.min(withQuestions.size, Math.floor(normal.length * 0.75)));
      // Kaum Doppelfragen zum selben Inhalt
      const facts = normal.map((c) => c.facts![0]);
      expect(new Set(facts).size).toBeGreaterThanOrEqual(normal.length * 0.85);
    });

  it('leicht und schwer unterscheiden sich deutlich', () => {
    for (const m of materials) {
      const n = materialSizes(m).kurz;
      const mean = (lv: 'leicht' | 'schwer') => composeTest(m, n, lv, rng(5)).reduce((a, c) => a + c.level, 0) / n;
      expect(mean('schwer') - mean('leicht'), m.name).toBeGreaterThan(0.5);
    }
  });

  it('ein neuer Test bringt andere Fragen, wenn der Stoff es hergibt', () => {
    const m = materials.find((x) => x.name === 'verdauung')!;
    const first = composeTest(m, 10, 'gemischt', rng(1));
    const ids = new Set(first.map((c) => c.id));
    const second = composeTest(m, 10, 'gemischt', rng(1), (c) => (ids.has(c.id) ? Date.now() : 0));
    expect(second.filter((c) => ids.has(c.id)).length).toBeLessThanOrEqual(5);
  });

  it('beginnt leicht, wechselt die Themen; die Simulation steigert sich', () => {
    const list = Array.from({ length: 12 }, (_, i) => ({ level: ((i % 3) + 1) as 1 | 2 | 3, topic: `t${i % 4}` }));
    const mixed = orderTest(list, false, rng(4));
    expect(mixed).toHaveLength(12);
    expect(mixed[0].level).toBe(1);
    expect(mixed.slice(0, 8).filter((c, i) => i && c.topic === mixed[i - 1].topic)).toHaveLength(0);
    const levels = orderTest(list, true, rng(4)).map((c) => c.level);
    expect(levels).toEqual([...levels].sort());
  });
});

describe('Platz der richtigen Antwort', () => {
  it('jeder Platz gleich oft, nie dreimal hintereinander derselbe, bei jedem Test anders', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const n = 5 + (seed % 26);
      const a = balancedSlots(n, rng(seed));
      const count = [0, 1, 2].map((s) => a.filter((x) => x === s).length);
      expect(count.reduce((x, y) => x + y)).toBe(n);
      expect(Math.max(...count) - Math.min(...count)).toBeLessThanOrEqual(1);
      a.forEach((x, i) => expect(i >= 2 && x === a[i - 1] && x === a[i - 2], `${seed}: ${a.join('')}`).toBe(false));
      if (n === 12) seen.add(a.join(''));
    }
    expect(seen.size).toBeGreaterThan(6);
  });

  it('auch im Lauf ohne festes Ende', async () => {
    const next = slotMachine(rng(8));
    const a = Array.from({ length: 600 }, next);
    for (const s of [0, 1, 2]) expect(a.filter((x) => x === s).length).toBeGreaterThan(185);
    a.forEach((x, i) => expect(i >= 2 && x === a[i - 1] && x === a[i - 2]).toBe(false));
    setChoice({ subject: 'geo' });
    const session = await createSession(contentOf(getState().profile.choice), 'auto', rng(3));
    const lanes = Array.from({ length: 90 }, () => session.next()!.correctIndex);
    for (const s of [0, 1, 2]) expect(lanes.filter((x) => x === s).length).toBeGreaterThan(24);
  });

  it('beim Umstellen bleiben Beschriftung und voller Text beisammen', () => {
    const q = { caption: '', prompt: 'x', answers: ['a', 'b', 'c'], correctIndex: 0, meta: { full: ['A', 'B', 'C'] } } as unknown as Question;
    const moved = placeAt(q, 2);
    expect(moved.answers).toEqual(['c', 'b', 'a']);
    expect((moved.meta as QuestionMeta).full).toEqual(['C', 'B', 'A']);
    expect(moved.correctIndex).toBe(2);
    expect(placeAt(q, 0)).toBe(q);
  });
});

describe('Material im Speicher', () => {
  it('nach dem Neuladen ist alles noch da: Thema, Inhalte, Erklärung, Bauart, unsichere Zeilen, Abbildungen', async () => {
    const kv = memoryKv();
    await initStore(kv);
    const src = materials.find((x) => x.name === 'saeuren')!;
    const pages: Page[] = [{ ...src.pages[0], unsure: 0.1, doubt: ['Der pH-Wcrt'], pictures: 2 }];
    const m = createMaterial('Säuren', 'chemie', pages, src.cards, src.topics!);
    updateMaterial(m.id, { cards: [...m.cards, { id: 'e1', kind: 'eigene', level: 2, prompt: 'Eigene?', answer: 'ja', wrong: ['nein', 'vielleicht'], on: true, topic: src.topics![0].id, explain: 'Darum.' }] });
    await flush();
    await initStore(kv);
    const back = findMaterial(m.id)!;
    expect(back.pages).toEqual(pages);
    expect(back.topics).toEqual(src.topics);
    expect(back.cards.slice(0, -1)).toEqual(src.cards);
    expect(back.cards[back.cards.length - 1]).toMatchObject({ kind: 'eigene', explain: 'Darum.', topic: src.topics![0].id });
    expect(new Set(back.cards.map((c) => c.kind)).size).toBeGreaterThan(4);
    for (const c of back.cards) expect(KIND_NAMES[c.kind]).toBeTruthy();
  });

  it('Antworten nennen Begründung und Fundstelle; gezieltes Üben bleibt beim Thema', async () => {
    const src = materials.find((x) => x.name === 'verdauung')!;
    const m = createMaterial('Verdauung', 'bio', src.pages, src.cards, src.topics!);
    setChoice({ subject: 'bio', materials: { bio: m.id } });
    const test = await drawTest(contentOf(getState().profile.choice), 'normal', 'gemischt', rng(2));
    for (const q of test) {
      const meta = q.meta as QuestionMeta;
      expect(meta.explain, q.prompt).toBeTruthy();
      expect(meta.where, q.prompt).toMatch(/^Seite 1/);
      const card = m.cards.find((c) => c.id === meta.entryId.split(':').pop())!;
      expect(meta.full[q.correctIndex]).toBe(card.answer);
    }
    const topic = (test[0].meta as QuestionMeta).topic;
    const drill = topicQuestions(m, [topic], 6, rng(2));
    expect(drill.length).toBeGreaterThan(1);
    expect(drill.every((q) => (q.meta as QuestionMeta).topic === topic)).toBe(true);
  });

  it('alte Einstellung „30 Fragen, schwer“ wird übernommen', async () => {
    const kv = memoryKv();
    await initStore(kv);
    const p = getState().profile;
    const { test: _, testLevel: __, ...old } = p.choice;
    await kv.set('profile', { ...p, choice: { ...old, questions: 30, level: 3 } });
    await initStore(kv);
    expect(getState().profile.choice).toMatchObject({ test: 'lang', testLevel: 'schwer' });
  });
});
