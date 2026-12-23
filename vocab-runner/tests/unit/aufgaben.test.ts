// Prüft jede einzelne Aufgabe der eingebauten Fächer: genug falsche Antworten, keine Doppelten, lesbare Längen.
import { describe, expect, it } from 'vitest';
import { SUBJECTS, loadTasks, topicById } from '../../src/lernen/faecher';
import { valueOf } from '../../src/lernen/mathe';
import { autoLevel, createPicker, mixAnswers } from '../../src/lernen/quelle';
import { recentRate, updateTopic, type TopicStats } from '../../src/lernen/stand';
import type { Level, Task } from '../../src/lernen/typen';
import { makeRng } from '../../src/game/util';

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
/** als eigenes Wort (oder eigene Wörter) enthalten */
const says = (text: string, answer: string) => ` ${text.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${answer.replace(/[^\p{L}\p{N}]+/gu, ' ')} `);

function check(t: Task) {
  const where = `${t.topic}: „${t.prompt}“`;
  expect(topicById(t.topic), where).toBeTruthy();
  expect(t.prompt.length, where).toBeGreaterThan(0);
  expect(t.prompt.length, where).toBeLessThanOrEqual(92);
  expect(t.caption.length, where).toBeLessThanOrEqual(46);
  const all = [t.answer, ...t.wrong];
  expect(t.wrong.length, `${where} braucht zwei falsche Antworten`).toBeGreaterThanOrEqual(2);
  expect(new Set(all.map(norm)).size, `${where} hat doppelte Antworten: ${all.join(' | ')}`).toBe(all.length);
  for (const a of all) {
    expect(a.trim(), where).toBe(a);
    expect(a.length, `${where} → „${a}“`).toBeGreaterThan(0);
    expect(a.length, `${where} → „${a}“ ist zu lang`).toBeLessThanOrEqual(34);
    expect(a, where).not.toMatch(/undefined|NaN|Infinity|\|/);
  }
  if (t.explain) expect(t.explain.length, `${where}: Merksatz`).toBeLessThanOrEqual(100);
}

describe('Fächer', () => {
  it('jedes Thema hat Aufgaben in allen drei Stufen', async () => {
    for (const s of SUBJECTS.filter((x) => x.topics.length)) {
      const sources = await loadTasks(s.id);
      expect(sources.map((x) => x.topic).sort()).toEqual(s.topics.map((t) => t.id).sort());
      for (const src of sources) {
        if (src.make) continue;
        const levels = new Set(src.tasks!.map((t) => t.level));
        expect([...levels].sort(), src.topic).toEqual([1, 2, 3]);
        expect(src.tasks!.length, src.topic).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('feste Aufgaben sind vollständig, eindeutig und kurz genug', async () => {
    let n = 0;
    for (const id of ['chemie', 'bio', 'geo'] as const) {
      const ids = new Map<string, string>();
      for (const src of await loadTasks(id)) {
        for (const t of src.tasks!) {
          check(t);
          expect(t.topic).toBe(src.topic);
          expect(ids.has(t.id), `doppelte Kennung: ${t.prompt} / ${ids.get(t.id)}`).toBe(false);
          ids.set(t.id, t.prompt);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(600);
  });

  it('keine Frage verrät ihre Antwort', async () => {
    for (const id of ['chemie', 'bio', 'geo'] as const)
      for (const src of await loadTasks(id)) for (const t of src.tasks!) expect(says(t.prompt, t.answer), `${t.prompt} → ${t.answer}`).toBe(false);
  });

  it('Matheaufgaben: falsche Antworten sind nie gleich groß wie die richtige', async () => {
    const rng = makeRng(4);
    for (const src of await loadTasks('mathe')) {
      for (const level of [1, 2, 3] as Level[]) {
        const prompts = new Set<string>();
        for (let i = 0; i < 500; i++) {
          const t = src.make!(level, rng);
          check(t);
          prompts.add(t.prompt);
          const right = valueOf(t.answer);
          if (!Number.isNaN(right)) for (const w of t.wrong) expect(Math.abs(valueOf(w) - right) < 1e-9, `${t.caption} ${t.prompt}: ${t.answer} = ${w}`).toBe(false);
        }
        expect(prompts.size, `${src.topic} Stufe ${level}`).toBeGreaterThan(12);
      }
    }
  });

  it('Matheaufgaben sind richtig gerechnet', async () => {
    const rng = makeRng(9);
    const de = (s: string) => Number(s.replace(/\./g, '').replace(',', '.').replace('−', '-'));
    /** Rechenausdruck aus der Aufgabe unabhängig auswerten (Brüche mit Vorrang) */
    const evaluate = (p: string) => {
      const js = p.replace(/(\d+)²/g, '($1*$1)').replace(/(\d)\.(\d{3})/g, '$1$2').replace(/(\d+)\/(\d+)/g, '($1/$2)').replace(/−/g, '-').replace(/·/g, '*').replace(/:/g, '/').replace(/,/g, '.');
      expect(js, p).toMatch(/^[\d\s+\-*/().]+$/);
      return Function(`return ${js}`)() as number;
    };
    const [grund, brueche, prozent, gleichungen] = await loadTasks('mathe');
    for (const level of [1, 2, 3] as Level[]) {
      for (let i = 0; i < 300; i++) {
        const g = grund.make!(level, rng);
        expect(evaluate(g.prompt), g.prompt).toBeCloseTo(valueOf(g.answer), 6);
        const b = brueche.make!(level, rng);
        const of = /^(\d+)\/(\d+) von (\d+)$/.exec(b.prompt);
        if (of) expect((Number(of[1]) * Number(of[3])) / Number(of[2])).toBe(valueOf(b.answer));
        else if (/^[\d\s+\-−·:/]+$/.test(b.prompt)) expect(evaluate(b.prompt), b.prompt).toBeCloseTo(valueOf(b.answer), 6);
        const p = prozent.make!(level, rng);
        const pv = /^(\d+) % von (\d+)$/.exec(p.prompt);
        if (pv) expect(de(p.answer), p.prompt).toBeCloseTo((Number(pv[1]) * Number(pv[2])) / 100, 6);
        const e = gleichungen.make!(level, rng);
        const x = valueOf(e.answer);
        const [l, r] = e.prompt.replace(/x²/, '(x*x)').replace(/(\d)x/g, '$1*x').split(' = ').map((side) => evaluate(side.replace(/x/g, `(${x})`)));
        expect(l, `${e.prompt} mit ${e.answer}`).toBeCloseTo(r, 6);
      }
    }
  });
});

describe('Auswahl der Aufgaben', () => {
  const task = (i: number, level: Level): Task => ({ id: `t${i}`, topic: 'geo.karte', level, caption: '', prompt: `Frage ${i}`, answer: 'r', wrong: ['a', 'b', 'c'] });
  const tasks = Array.from({ length: 30 }, (_, i) => task(i, ((i % 3) + 1) as Level));
  const none = { topicStats: () => undefined, taskStats: () => undefined };

  it('hält die gewählte Stufe ein und wiederholt nicht sofort', () => {
    const p = createPicker({ subject: 'geo', sources: [{ topic: 'geo.karte', tasks }], topics: [], level: 2, rng: makeRng(3), ...none });
    let last = '';
    for (let i = 0; i < 40; i++) {
      const t = p.next()!;
      expect(t.level).toBe(2);
      expect(t.id).not.toBe(last);
      last = t.id;
    }
  });

  it('Themen mit einer einzigen Aufgabe wiederholen sie nicht, solange es anderes gibt', () => {
    // wie bei eigenem Material: viele Jahreszahlen, aber nur ein Zusammenhang und zwei Personen
    const sources = [6, 1, 2].map((n, k) => ({ topic: `mat.x.${k}`, tasks: Array.from({ length: n }, (_, i) => ({ ...task(k * 10 + i, ((i % 3) + 1) as Level), topic: `mat.x.${k}` })) }));
    for (let seed = 0; seed < 60; seed++) {
      const p = createPicker({ subject: 'geschichte', sources, topics: [], level: 'auto', rng: makeRng(seed), ...none });
      const ids = Array.from({ length: 27 }, () => p.next()!.id);
      ids.forEach((id, i) => expect(ids.slice(Math.max(0, i - 5), i), `Start ${seed}: ${ids.join(' ')}`).not.toContain(id));
    }
  });

  it('drei Fragen insgesamt: immer im Wechsel, nie zweimal hintereinander', () => {
    const sources = [2, 1].map((n, k) => ({ topic: `mat.y.${k}`, tasks: Array.from({ length: n }, (_, i) => ({ ...task(k * 10 + i, 1), topic: `mat.y.${k}` })) }));
    const p = createPicker({ subject: 'geschichte', sources, topics: [], level: 1, rng: makeRng(1), ...none });
    const ids = Array.from({ length: 30 }, () => p.next()!.id);
    for (let i = 2; i < ids.length; i++) expect(new Set(ids.slice(i - 2, i + 1)).size, ids.join(' ')).toBe(3);
  });

  it('falsch Beantwortetes kommt in derselben Runde wieder', () => {
    let again = 0;
    for (let seed = 0; seed < 40; seed++) {
      const p = createPicker({ subject: 'geo', sources: [{ topic: 'geo.karte', tasks }], topics: [], level: 1, rng: makeRng(seed), ...none });
      const first = p.next()!;
      p.answered(first.id, false);
      for (let i = 0; i < 8; i++) if (p.next()!.id === first.id) {
        again++;
        break;
      }
    }
    expect(again).toBeGreaterThan(30);
  });

  it('alle gewählten Themen kommen dran, andere nicht', async () => {
    const p = createPicker({ subject: 'chemie', sources: await loadTasks('chemie'), topics: ['chemie.formeln', 'chemie.begriffe'], level: 'auto', rng: makeRng(5), ...none });
    const seen = new Map<string, number>();
    for (let i = 0; i < 40; i++) {
      const t = p.next()!;
      seen.set(t.topic, (seen.get(t.topic) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual(['chemie.begriffe', 'chemie.formeln']);
    expect(Math.min(...seen.values())).toBeGreaterThan(10);
  });

  it('die automatische Stufe steigt mit dem Können und fällt nach Fehlern', () => {
    let st: TopicStats | undefined;
    const level = () => {
      const rng = makeRng(1);
      const all = Array.from({ length: 200 }, () => autoLevel(st, rng));
      return all.reduce((a: number, b) => a + b, 0) / all.length;
    };
    expect(level()).toBe(1);
    for (let i = 0; i < 25; i++) st = updateTopic(st, true, Math.max(1, Math.round(level())) as Level, i);
    const good = level();
    expect(good).toBeGreaterThan(2.4);
    expect(recentRate(st!)).toBe(1);
    for (let i = 0; i < 12; i++) st = updateTopic(st, false, 2, i);
    expect(level()).toBeLessThan(good - 0.8);
  });

  it('mischt die richtige Antwort gleichmäßig auf alle drei Tore', () => {
    const rng = makeRng(8);
    const at = [0, 0, 0];
    for (let i = 0; i < 900; i++) {
      const m = mixAnswers('richtig', ['a', 'b', 'c', 'richtig'], rng);
      expect(m.answers).toHaveLength(3);
      expect(new Set(m.answers).size).toBe(3);
      expect(m.answers[m.correctIndex]).toBe('richtig');
      at[m.correctIndex]++;
    }
    for (const n of at) expect(n).toBeGreaterThan(240);
  });
});
