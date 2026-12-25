import { beforeEach, describe, expect, it } from 'vitest';
import { loadTasks } from '../../src/lernen/faecher';
import { SAMPLE_TEXTS } from '../../src/lernen/beispiele';
import { mistakes } from '../../src/lernen/fehler';
import { makeCards, topicsOf } from '../../src/lernen/fragen';
import type { Material, Page } from '../../src/lernen/material';
import type { Content } from '../../src/lernen/runde';
import type { SubjectId } from '../../src/lernen/typen';
import { checkText, compose, estimate, KIND_IDS, KINDS, mark, possible, replacement, stateOf, type Item, type Kind, type Pool, type Reply } from '../../src/pruefung/aufgaben';
import { openQuestions } from '../../src/pruefung/offen';
import { cleanKey, EXAMPLES, gradeFor, gradeKey, gradeTable, moveBound, OWN, percentOf, validBounds } from '../../src/pruefung/schluessel';
import { addTime, again, begin, counts, exams, find, goTo, leftOf, MAX_DONE, remove, reply, restore, resultOf, review, submit, toggleMark, type Attempt } from '../../src/pruefung/versuch';
import { poolOf } from '../../src/pruefung/vorrat';
import { flushShelves } from '../../src/vocab/ablage';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { sampleList } from '../../src/vocab/sample';
import { levelOf, levelReward } from '../../src/lernen/stand';
import { ACHIEVEMENTS } from '../../src/vocab/achievements';
import { exportBackup, flush, getState, importBackup, initStore, settleLearning } from '../../src/vocab/store';
import { answerKey } from '../../src/vocab/text';

const seeded = (n: number) => () => ((n = (n * 1664525 + 1013904223) % 4294967296), n / 4294967296);
const sheet = (subject: SubjectId): Content => ({ subject, title: subject, topics: [], ready: true });
function material(i: number): Material {
  const t = SAMPLE_TEXTS[i];
  const pages = t.pages.map((p, k) => ({ id: `p${k}`, source: 'text', ...p })) as unknown as Page[];
  return { id: `m${i}`, name: t.name, subject: 'geschichte', pages, cards: makeCards(pages, 'geschichte'), topics: topicsOf(pages), createdAt: 0, updatedAt: 0 } as Material;
}
const contents: Record<string, () => Content> = {
  bio: () => sheet('bio'),
  chemie: () => sheet('chemie'),
  geo: () => sheet('geo'),
  mathe: () => sheet('mathe'),
  material: () => ({ ...sheet('geschichte'), material: material(0) }),
  vokabeln: () => ({ ...sheet('vokabeln'), list: sampleList(0) }),
};

let kv: KV;
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
});
const reload = async () => {
  await flush();
  await flushShelves();
  await initStore(kv);
};

/** Antwort, die volle Punkte gibt */
const best = (it: Item): Reply => {
  switch (it.kind) {
    case 'einfach':
      return { pick: [it.correct] };
    case 'mehrfach':
      return { pick: it.statements.flatMap((s, i) => (s.right ? [i] : [])) };
    case 'zuordnen':
      return { pick: it.pairs };
    case 'luecke':
      return { pick: it.sentences.map((s) => s.solution) };
    case 'kurz':
      return { text: it.solutions[0] };
    case 'offen':
      return { text: it.model, self: 'sicher' };
  }
};

describe('Aufgaben aus dem Lernstoff', () => {
  it.each(Object.keys(contents))('%s: eindeutige Aufgaben, die sich vollständig lösen lassen', async (name) => {
    for (let seed = 1; seed <= 12; seed++) {
      const pool = await poolOf(contents[name](), [], seeded(seed));
      const can = possible(pool);
      const items = compose(pool, { count: 14, level: 'gemischt', kinds: KIND_IDS }, seeded(seed * 7));
      expect(items.length, `Saat ${seed}`).toBeGreaterThanOrEqual(10);
      for (const it of items) {
        expect(can[it.kind], it.kind).toBe(true);
        const m = mark(it, best(it));
        expect(m, `${it.kind}: ${it.prompt}`).toMatchObject({ points: it.points, max: it.points, pending: false });
        expect(m.parts.every((p) => p === true)).toBe(true);
        expect(mark(it, undefined)).toMatchObject({ points: 0, pending: false });
        if (it.kind === 'einfach') {
          expect(it.answers.length).toBeGreaterThanOrEqual(3);
          expect(new Set(it.answers).size).toBe(it.answers.length);
        }
        if (it.kind === 'mehrfach') {
          expect(it.statements.filter((s) => s.right).length).toBeGreaterThanOrEqual(2);
          expect(it.statements.some((s) => !s.right)).toBe(true);
          expect(new Set(it.statements.map((s) => s.text)).size, it.statements.map((s) => s.text).join(' | ')).toBe(it.statements.length);
        }
        if (it.kind === 'zuordnen') {
          expect(new Set(it.left.map(answerKey)).size).toBe(it.left.length);
          expect(new Set(it.right.map(answerKey)).size).toBe(it.right.length);
        }
        if (it.kind === 'luecke') expect(new Set(it.bank.map(answerKey)).size).toBe(it.bank.length);
      }
    }
  });

  it('jede Aussage und jede falsche Antwort steht schon im Lernstoff', async () => {
    for (const s of ['bio', 'chemie', 'geo'] as const) {
      const tasks = (await loadTasks(s)).flatMap((x) => x.tasks ?? []);
      const known = new Set(tasks.flatMap((t) => [t.answer, t.prompt, ...t.wrong]));
      const pool = await poolOf(sheet(s), [], seeded(3));
      for (const it of compose(pool, { count: 20, level: 'gemischt', kinds: KIND_IDS }, seeded(5))) {
        const said = it.kind === 'einfach' ? it.answers : it.kind === 'zuordnen' ? [...it.left, ...it.right] : it.kind === 'luecke' ? it.bank : it.kind === 'kurz' ? it.solutions : [];
        for (const x of said) expect(known.has(x), `${it.kind}: ${x}`).toBe(true);
      }
    }
  });

  it('keine Aufgabe fragt dieselbe Tatsache zweimal ab', async () => {
    const pool = await poolOf(sheet('geo'), [], seeded(2));
    const items = compose(pool, { count: 30, level: 'gemischt', kinds: ['einfach', 'kurz'] }, seeded(9));
    const keys = items.map((it) => [answerKey(it.parts[0].prompt), answerKey(it.parts[0].answer)].sort().join('|'));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gibt der Stoff nicht genug her, wird die Prüfung kürzer statt schlechter', async () => {
    const pool = await poolOf({ ...sheet('geschichte'), material: material(1) }, [], seeded(1));
    const items = compose(pool, { count: 200, level: 'gemischt', kinds: ['luecke'] }, seeded(1));
    expect(items.length).toBeGreaterThan(0);
    expect(items.length).toBeLessThan(200);
    const empty: Pool = { subject: 'geschichte', raw: [], open: [] };
    expect(compose(empty, { count: 10, level: 'gemischt', kinds: KIND_IDS })).toEqual([]);
    expect(Object.values(possible(empty)).some(Boolean)).toBe(false);
  });

  it('nur gewählte Arten; offene Fragen höchstens jede vierte', async () => {
    const pool = await poolOf(sheet('bio'), [], seeded(4));
    const only = compose(pool, { count: 8, level: 'mittel', kinds: ['kurz', 'zuordnen'] }, seeded(4));
    expect(new Set(only.map((i) => i.kind))).toEqual(new Set(['kurz', 'zuordnen']));
    const mixed = compose(pool, { count: 12, level: 'gemischt', kinds: KIND_IDS }, seeded(4));
    expect(mixed.filter((i) => i.kind === 'offen').length).toBeLessThanOrEqual(3);
    expect(compose(pool, { count: 5, level: 'gemischt', kinds: ['offen'] }, seeded(4))).toHaveLength(5);
  });

  it('gewählte Themen werden eingehalten', async () => {
    const pool = await poolOf({ ...sheet('bio'), topics: ['bio.zelle'] }, ['bio.zelle'], seeded(4));
    const items = compose(pool, { count: 8, level: 'gemischt', kinds: ['einfach', 'kurz', 'mehrfach'] }, seeded(4));
    expect(new Set(items.map((i) => i.topic))).toEqual(new Set(['bio.zelle']));
  });

  it('eine Aufgabe lässt sich gegen eine andere derselben Art tauschen', async () => {
    const pool = await poolOf(sheet('chemie'), [], seeded(4));
    const items = compose(pool, { count: 6, level: 'gemischt', kinds: ['einfach', 'kurz', 'offen'] }, seeded(4));
    for (const it of items) {
      const next = replacement(pool, items, it, 'gemischt', seeded(8))!;
      expect(next.kind).toBe(it.kind);
      expect(items.map((x) => x.prompt + x.parts[0].prompt)).not.toContain(next.prompt + next.parts[0].prompt);
    }
  });

  it('die Zeitschätzung wächst mit den Aufgaben', () => {
    expect(estimate([{ kind: 'einfach' }])).toBe(1);
    expect(estimate([{ kind: 'offen' }, { kind: 'offen' }])).toBe(6);
  });
});

describe('Offene Fragen', () => {
  it('nie Ja-Nein-Fragen, immer mit Musterantwort und Schlüsselbegriffen', async () => {
    for (const name of Object.keys(contents)) {
      const { open } = await poolOf(contents[name](), [], seeded(6));
      if (name === 'vokabeln') expect(open).toEqual([]);
      else expect(open.length, name).toBeGreaterThanOrEqual(10);
      for (const q of open) {
        expect(q.prompt, q.prompt).toMatch(/^(?:Erkläre|Beschreibe|Worin|Fasse|Warum|Weshalb|Wieso|Wodurch|Wozu|Wie |Was |Welche |Wer )/);
        expect(q.prompt).not.toMatch(/^(?:Ist|Sind|Hat|Haben|Kann|War|Waren) /);
        expect(q.model.length).toBeGreaterThan(8);
        expect(q.terms.length).toBeGreaterThan(0);
        expect(q.points.length).toBeGreaterThan(0);
      }
      expect(new Set(open.map((q) => q.id)).size).toBe(open.length);
    }
  });

  it('die Musterantwort besteht nur aus Wörtern des Materials (Fürwörter sind aufgelöst)', () => {
    const m = material(0);
    const text = new Set(m.pages.flatMap((p) => p.text.match(/[\p{L}\d]+/gu) ?? []));
    const qs = openQuestions({ subject: 'geschichte', tasks: [], material: m });
    expect(qs.filter((q) => q.kind === 'zusammenfassen').length).toBeGreaterThan(0);
    for (const q of qs) for (const w of q.points.join(' ').match(/[\p{L}\d]+/gu)!) expect(text.has(w), `${w} in: ${q.model}`).toBe(true);
  });
});

describe('Kurze Antworten prüfen', () => {
  const s = (solutions: string[], o = {}) => ({ solutions, ...o });
  it.each([
    ['Zellkern', 'zellkern', 'richtig'],
    ['Zellkern', ' Der Zellkern ', 'richtig'],
    ['Zellkern', 'Zelkern', 'tippfehler'],
    ['Zellkern', 'Zellwand', 'falsch'],
    ['Mitochondrium', 'Mitochondrum', 'tippfehler'],
    ['schließen', 'schliessen', 'richtig'],
    ['Müller', 'Mueller', 'richtig'],
    ['1789', '1798', 'falsch'],
    ['Uhr', 'Uhu', 'falsch'],
    ['Wissen, Kenntnis', 'Kenntnis', 'richtig'],
    ['', 'x', 'falsch'],
  ])('%s ← „%s“: %s', (solution, said, result) => {
    expect(checkText(s([solution]), said)).toBe(result);
  });

  it('Zahlen: gleich groß genügt, Schreibweise egal', () => {
    const n = (a: string, b: string) => checkText(s([a], { number: true }), b);
    expect(n('x = 3', '3')).toBe('richtig');
    expect(n('3/4', '0,75')).toBe('richtig');
    expect(n('0,5', '0.5')).toBe('richtig');
    expect(n('−4', '-4')).toBe('richtig');
    expect(n('22 cm', '22')).toBe('richtig');
    expect(n('22', '23')).toBe('falsch');
    expect(n('22', 'keine Ahnung')).toBe('falsch');
  });

  it('Symbole und Formeln: Großschreibung zählt, tiefgestellte Ziffern nicht', () => {
    const f = (a: string, b: string) => checkText(s([a], { exact: true }), b);
    expect(f('H₂O', 'H2O')).toBe('richtig');
    expect(f('Co', 'CO')).toBe('tippfehler');
    expect(f('CO₂', 'CO')).toBe('falsch');
  });
});

describe('Punkte', () => {
  const base = { id: 'a', topic: 't', level: 1 as const, parts: [], prompt: '' };
  it('mehrere richtige: falsche Kreuze ziehen ab, nie unter null', () => {
    const it4: Item = { ...base, kind: 'mehrfach', caption: '', points: 2, statements: [true, true, false, false].map((right, part) => ({ text: `${part}`, right, part })) };
    expect(mark(it4, { pick: [0, 1] }).points).toBe(2);
    expect(mark(it4, { pick: [0] }).points).toBe(1);
    expect(mark(it4, { pick: [0, 1, 2] }).points).toBe(1);
    expect(mark(it4, { pick: [0, 1, 2, 3] }).points).toBe(0);
    expect(mark(it4, { pick: [2, 3] }).points).toBe(0);
  });

  it('Zuordnung und Lückentext: ein Punkt je Treffer, angefangen zählt als angefangen', () => {
    const z: Item = { ...base, kind: 'zuordnen', caption: '', points: 3, left: ['a', 'b', 'c'], right: ['1', '2', '3'], pairs: [2, 0, 1] };
    expect(mark(z, { pick: [2, 1, null] })).toMatchObject({ points: 1, parts: [true, false, null] });
    expect(stateOf(z, { pick: [2, 1, null] })).toBe('angefangen');
    expect(stateOf(z, { pick: [2, 1, 0] })).toBe('fertig');
    expect(stateOf(z, { pick: [null, null, null] })).toBe('leer');
  });

  it('Kurzantwort: Tippfehler halb, von Hand anerkannt voll', () => {
    const k: Item = { ...base, kind: 'kurz', caption: '', points: 2, solutions: ['Zellkern'] };
    expect(mark(k, { text: 'Zelkern' }).points).toBe(1);
    expect(mark(k, { text: 'Kern' }).points).toBe(0);
    expect(mark(k, { text: 'Kern', accepted: true }).points).toBe(2);
    expect(mark(k, { text: '  ', accepted: true }).points).toBe(0);
  });

  it('offene Frage: Punkte erst nach der eigenen Einschätzung', () => {
    const o: Item = { ...base, kind: 'offen', points: 4, model: 'm', terms: [] };
    expect(mark(o, { text: 'Antwort' })).toMatchObject({ points: 0, pending: true });
    expect(mark(o, { text: 'Antwort', self: 'sicher' })).toMatchObject({ points: 4, pending: false });
    expect(mark(o, { text: 'Antwort', self: 'teilweise' }).points).toBe(2);
    expect(mark(o, { text: 'Antwort', self: 'unsicher' }).points).toBe(0);
    expect(mark(o, { text: ' ' })).toMatchObject({ points: 0, pending: false });
  });
});

describe('Notenschlüssel', () => {
  it('Beispiele sind gültig und als Beispiel benannt', () => {
    for (const e of EXAMPLES) {
      expect(validBounds(e.from)).toBe(true);
      expect(e.name).toMatch(/^Beispiel/);
    }
  });

  it('Grenzen gelten genau: ab dem Wert die bessere Note', () => {
    const k = EXAMPLES[0];
    expect([100, 92, 91.9, 81, 67, 50, 49.9, 30, 29.9, 0].map((p) => gradeFor(p, k))).toEqual([1, 1, 2, 2, 3, 4, 5, 5, 6, 6]);
  });

  it('die Notentabelle und die Note rechnen gleich – für jede Punktzahl', () => {
    for (const key of EXAMPLES)
      for (const max of [7, 20, 33, 48]) {
        const table = gradeTable(key, max);
        for (let p = 0; p <= max; p += 0.5) {
          const byTable = table.find((r) => p >= r.points!)!.grade;
          expect(byTable, `${key.name}: ${p} von ${max}`).toBe(gradeFor(percentOf(p, max), key));
        }
      }
  });

  it('Verschieben hält die Reihenfolge ein und macht den Schlüssel zum eigenen', () => {
    const k = moveBound(EXAMPLES[0], 1, 99);
    expect(k.id).toBe(OWN);
    expect(k.from[1]).toBe(91.5);
    expect(moveBound(k, 4, -5).from[4]).toBe(0.5);
    expect(moveBound(EXAMPLES[0], 0, 95.3).from[0]).toBe(95.5);
    expect(validBounds(moveBound(EXAMPLES[2], 2, 10).from)).toBe(true);
    // Zurück auf den Beispielwert ist wieder das Beispiel
    expect(cleanKey({ id: 'beispiel-b', from: [...EXAMPLES[1].from] })).toBe(EXAMPLES[1]);
  });

  it('Unsinn wird abgelehnt', () => {
    for (const from of [[50, 60, 40, 30, 20], [90, 80, 70, 60], [101, 80, 60, 40, 20], [90, 80, NaN, 40, 20], null]) expect(cleanKey({ id: OWN, from })).toBeNull();
    expect(percentOf(3, 0)).toBe(0);
    expect(percentOf(1, 3)).toBe(33.3);
  });

  it('bleibt gespeichert', async () => {
    gradeKey.set(moveBound(EXAMPLES[0], 0, 95));
    await reload();
    expect(gradeKey.get().from[0]).toBe(95);
    expect(gradeKey.get().name).toBe('Eigener Schlüssel');
  });
});

describe('Ablauf einer Prüfung', () => {
  const start = async (kinds: Kind[] = ['einfach', 'kurz', 'zuordnen'], limit = 600, count = 6): Promise<Attempt> => {
    const pool = await poolOf(sheet('bio'), [], seeded(11));
    return begin({ subject: 'bio', title: 'Alle Themen', level: 'gemischt', kinds, limit, items: compose(pool, { count, level: 'gemischt', kinds }, seeded(12)) }, 1000);
  };

  it('Antworten, Stelle, Merker und Zeit überstehen das Neuladen', async () => {
    const a = await start();
    reply(a.items[0].id, best(a.items[0]));
    toggleMark(a.items[2].id);
    goTo(3);
    addTime(42.5);
    await reload();
    const r = exams.get().running!;
    expect(r).toMatchObject({ id: a.id, at: 3, used: 42.5, marked: [a.items[2].id] });
    expect(r.replies[a.items[0].id]).toEqual(best(a.items[0]));
    expect(leftOf(r)).toBe(557.5);
    expect(counts(r)).toMatchObject({ total: 6, done: 1, open: 5 });
  });

  it('vor der Abgabe ändert sich weder Lernstand noch Fehlerliste', async () => {
    const a = await start();
    for (const it of a.items) reply(it.id, it.kind === 'einfach' ? { pick: [(it.correct + 1) % it.answers.length] } : best(it));
    expect(getState().profile.correct + getState().profile.wrong).toBe(0);
    expect(mistakes.get().items).toHaveLength(0);
    const wrong = a.items.filter((i) => i.kind === 'einfach').length;
    submit();
    expect(mistakes.get().items).toHaveLength(wrong);
    expect(mistakes.get().items.every((m) => m.from === 'pruefung')).toBe(true);
    expect(getState().profile.correct).toBeGreaterThan(0);
  });

  it('Abgabe rechnet Punkte, Prozent und Note aus und trägt die Prüfung in den Fortschritt ein', async () => {
    const a = await start();
    for (const it of a.items) reply(it.id, best(it));
    const done = submit(false, 5000)!;
    const r = resultOf(done);
    expect(r).toMatchObject({ percent: 100, grade: 1, pending: 0, right: 6 });
    expect(r.points).toBe(a.items.reduce((n, i) => n + i.points, 0));
    expect(r.topics.reduce((n, t) => n + t.max, 0)).toBe(r.max);
    expect(exams.get().running).toBeNull();
    expect(getState().profile.exams[0]).toMatchObject({ grade: 1, points: r.max, maxPoints: r.max, total: 6 });
  });

  it('Trophäen, Level und Münzen kommen gleich nach der Prüfung, genau einmal', async () => {
    const a = await start();
    for (const it of a.items) reply(it.id, best(it));
    const { xp, coins } = getState().profile;
    submit(false, 5000);
    const p = getState().profile;
    expect(Object.keys(p.achievements)).toEqual(expect.arrayContaining(['exam-1', 'exam-top']));
    const reward = ACHIEVEMENTS.filter((t) => p.achievements[t.id]).reduce((n, t) => n + t.reward, 0);
    let levels = 0;
    for (let n = levelOf(xp) + 1; n <= levelOf(p.xp); n++) levels += levelReward(n);
    expect(p.coins - coins).toBeGreaterThanOrEqual(reward + levels);
    // nachträglich eingeschätzt oder neu geladen: nichts doppelt
    const before = p.coins;
    settleLearning(levelOf(p.xp));
    await reload();
    settleLearning(levelOf(getState().profile.xp));
    expect(getState().profile.coins).toBe(before);
  });

  it('mit offenen Fragen kommt die Trophäe nach der Selbsteinschätzung', async () => {
    const a = await start(['offen'], 0, 1);
    reply(a.items[0].id, { text: 'Meine Antwort dazu' });
    const done = submit()!;
    expect(getState().profile.achievements['exam-1']).toBeUndefined();
    review(done.id, a.items[0].id, { self: 'sicher' });
    expect(getState().profile.achievements['exam-1']).toBeGreaterThan(0);
  });

  it('Zeit um: Es zählt, was beantwortet ist; Unbeantwortetes gibt null Punkte, gilt aber nicht als Fehler', async () => {
    const a = await start(['einfach'], 60, 5);
    reply(a.items[0].id, best(a.items[0]));
    addTime(70);
    expect(leftOf(exams.get().running!)).toBe(0);
    const done = submit(true)!;
    expect(done).toMatchObject({ timeUp: true, used: 60 });
    const r = resultOf(done);
    expect(r.points).toBe(a.items[0].points);
    expect(r.marks.slice(1).every((m) => m.points === 0 && m.parts[0] === null)).toBe(true);
    expect(mistakes.get().items).toHaveLength(0);
  });

  it('offene Fragen: Ergebnis erst nach der Selbsteinschätzung im Fortschritt', async () => {
    const a = await start(['offen'], 0, 2);
    expect(leftOf(a)).toBeNull();
    a.items.forEach((it) => reply(it.id, { text: 'Meine Antwort dazu' }));
    const done = submit()!;
    expect(resultOf(done).pending).toBe(2);
    expect(getState().profile.exams).toHaveLength(0);
    review(done.id, a.items[0].id, { self: 'sicher' });
    review(done.id, a.items[1].id, { self: 'unsicher' });
    const r = resultOf(find(done.id)!);
    expect(r).toMatchObject({ pending: 0, points: 4, max: 8, percent: 50 });
    expect(getState().profile.exams).toHaveLength(1);
    // Die unsichere Antwort steht zum Üben an
    expect(mistakes.get().items.map((m) => m.prompt)).toEqual([a.items[1].prompt]);
    // Noch einmal dasselbe antippen oder zwischen „teilweise“ und „unsicher“ wechseln: Es bleibt ein Fehler
    review(done.id, a.items[1].id, { self: 'unsicher' });
    review(done.id, a.items[1].id, { self: 'teilweise' });
    expect(mistakes.get().items[0].count).toBe(1);
  });

  it('ein neuer Versuch lässt das erste Ergebnis unverändert', async () => {
    const a = await start(['einfach'], 0, 4);
    a.items.forEach((it) => reply(it.id, best(it)));
    const first = submit(false, 2000)!;
    const before = JSON.stringify(find(first.id));
    const b = again(first, 3000);
    expect(b).toMatchObject({ no: 2, series: first.series, replies: {}, used: 0 });
    expect(b.id).not.toBe(first.id);
    reply(b.items[0].id, best(b.items[0]));
    const second = submit(false, 4000)!;
    expect(JSON.stringify(find(first.id))).toBe(before);
    expect(exams.get().done.map((x) => x.no)).toEqual([2, 1]);
    expect(resultOf(second).percent).toBeLessThan(100);
    expect(again(first, 5000).no).toBe(3);
  });

  it('ein geänderter Schlüssel verschiebt alte Noten nicht', async () => {
    const a = await start(['einfach'], 0, 4);
    a.items.forEach((it) => reply(it.id, best(it)));
    const wrongFirst = a.items[0];
    if (wrongFirst.kind === 'einfach') reply(wrongFirst.id, { pick: [(wrongFirst.correct + 1) % wrongFirst.answers.length] });
    const done = submit()!;
    const grade = resultOf(done).grade;
    gradeKey.set(cleanKey({ id: OWN, from: [20, 15, 10, 5, 1] })!);
    expect(resultOf(find(done.id)!).grade).toBe(grade);
    expect(resultOf(find(done.id)!, gradeKey.get()).grade).toBe(1);
  });

  it('löschen, zurückholen, Obergrenze und Sicherung', async () => {
    const a = await start(['einfach'], 0, 3);
    submit(false, 100);
    const gone = remove(a.id)!;
    expect(exams.get().done).toHaveLength(0);
    restore(gone);
    expect(exams.get().done).toHaveLength(1);
    for (let i = 0; i < MAX_DONE + 3; i++) {
      again(gone, 1000 + i);
      submit(false, 1000 + i);
    }
    expect(exams.get().done).toHaveLength(MAX_DONE);
    const text = exportBackup();
    await initStore(memoryKv());
    expect(exams.get().done).toHaveLength(0);
    importBackup(text);
    expect(exams.get().done).toHaveLength(MAX_DONE);
  });

  it('jede Aufgabenart hat Namen, Regel und Zeitansatz', () => {
    for (const k of KINDS) expect(k.name && k.rule && k.seconds > 0, k.id).toBeTruthy();
  });
});
