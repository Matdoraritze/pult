// Aufgaben vor der Prüfung ändern: hin und zurück ohne Verlust, klare Sätze bei Fehlern, Punkte und Lösung passen danach.
import { describe, expect, it } from 'vitest';
import { loadTasks } from '../../src/lernen/faecher';
import { compose, mark, type Item, type Kind, type Pool } from '../../src/pruefung/aufgaben';
import { applyForm, formOf } from '../../src/pruefung/bearbeiten';
import { openQuestions } from '../../src/pruefung/offen';

const seeded = (n: number) => () => ((n = (n * 1664525 + 1013904223) % 4294967296), n / 4294967296);
async function one<K extends Kind>(kind: K): Promise<Extract<Item, { kind: K }>> {
  const tasks = (await loadTasks('bio')).flatMap((s) => s.tasks ?? []);
  const pool: Pool = { subject: 'bio', raw: tasks, open: openQuestions({ subject: 'bio', tasks }) };
  const it = compose(pool, { count: 1, level: 'gemischt', kinds: [kind] }, seeded(7))[0];
  if (it?.kind !== kind) throw new Error(`keine Aufgabe der Art ${kind}`);
  return it as Extract<Item, { kind: K }>;
}
const done = (r: ReturnType<typeof applyForm>): Item => {
  if ('error' in r) throw new Error(r.error);
  return r.item;
};
const problem = (r: ReturnType<typeof applyForm>) => ('error' in r ? r.error : '');

describe('Aufgaben bearbeiten', () => {
  it('unverändert übernommen bleibt jede Art lösbar und behält ihre Vorlage', async () => {
    for (const kind of ['einfach', 'mehrfach', 'zuordnen', 'luecke', 'kurz', 'offen'] as const) {
      const it = await one(kind);
      const next = done(applyForm(it, formOf(it), seeded(3)));
      expect(next.edited).toBe(true);
      expect(next.points).toBe(it.points);
      expect(formOf(next).prompt).toBe(it.prompt);
      expect(next.parts.map((p) => [p.id, p.prompt, p.answer]).sort()).toEqual(it.parts.map((p) => [p.id, p.prompt, p.answer]).sort());
    }
  });

  it('einfach: neue richtige Antwort zählt, die alte Erklärung gehört nicht mehr dazu', async () => {
    const it0 = await one('einfach');
    const next = done(applyForm(it0, { ...formOf(it0), prompt: 'Wie viele Beine hat eine Spinne?', answer: 'acht', lines: 'sechs\nzehn' }, seeded(1)));
    if (next.kind !== 'einfach') throw new Error();
    expect(next.answers[next.correct]).toBe('acht');
    expect([...next.answers].sort()).toEqual(['acht', 'sechs', 'zehn']);
    expect(mark(next, { pick: [next.correct] }).points).toBe(next.points);
    expect(next.parts[0]).toMatchObject({ prompt: 'Wie viele Beine hat eine Spinne?', answer: 'acht', wrong: ['sechs', 'zehn'] });
    expect(next.parts[0].explain).toBeUndefined();
  });

  it('einfach: sagt, was fehlt', async () => {
    const it0 = await one('einfach');
    const f = formOf(it0);
    expect(problem(applyForm(it0, { ...f, prompt: '  ' }))).toMatch(/Frage/);
    expect(problem(applyForm(it0, { ...f, lines: 'eins' }))).toMatch(/zwei falsche/);
    expect(problem(applyForm(it0, { ...f, answer: 'Acht', lines: 'acht\nzehn' }))).toMatch(/gleich/);
  });

  it('mehrfach: umgedrehte Aussage ändert Punkte und Lernstand-Eintrag', async () => {
    const it0 = await one('mehrfach');
    const f = formOf(it0);
    const at = f.statements.findIndex((s) => !s.right);
    const next = done(applyForm(it0, { ...f, statements: f.statements.map((s, i) => (i === at ? { text: 'Pflanzen haben Zellwände.', right: true } : s)) }));
    if (next.kind !== 'mehrfach') throw new Error();
    expect(next.points).toBe(it0.points + 1);
    const p = next.parts[next.statements[at].part];
    expect(p).toMatchObject({ answer: 'Ja', wrong: ['Nein'] });
    expect(mark(next, { pick: next.statements.flatMap((s, i) => (s.right ? [i] : [])) })).toMatchObject({ points: next.points });
    expect(problem(applyForm(it0, { ...f, statements: f.statements.map((s) => ({ ...s, right: false })) }))).toMatch(/richtig sein/);
  });

  it('zuordnen: Paare bleiben eindeutig', async () => {
    const it0 = await one('zuordnen');
    const f = formOf(it0);
    const next = done(applyForm(it0, { ...f, pairs: [...f.pairs.slice(0, 2), { left: 'Kieme', right: 'Atmen unter Wasser' }] }, seeded(9)));
    if (next.kind !== 'zuordnen') throw new Error();
    expect(next.right[next.pairs[2]]).toBe('Atmen unter Wasser');
    expect(mark(next, { pick: next.pairs })).toMatchObject({ points: 3, max: 3 });
    expect(problem(applyForm(it0, { ...f, pairs: f.pairs.map((p) => ({ ...p, right: 'gleich' })) }))).toMatch(/doppelt/);
    expect(problem(applyForm(it0, { ...f, pairs: [{ left: 'a', right: '' }, ...f.pairs] }))).toMatch(/beide Seiten/);
  });

  it('luecke: eckige Klammern legen die Lösung fest', async () => {
    const it0 = await one('luecke');
    const f = formOf(it0);
    const next = done(applyForm(it0, { ...f, gaps: ['Wasser siedet bei [100 °C].'], extra: '50 °C' }, seeded(5)));
    if (next.kind !== 'luecke') throw new Error();
    expect(next.sentences[0]).toMatchObject({ before: 'Wasser siedet bei ', after: '.' });
    expect(next.bank[next.sentences[0].solution]).toBe('100 °C');
    expect(next.points).toBe(1);
    expect(problem(applyForm(it0, { ...f, gaps: ['Ohne Klammern.'] }))).toMatch(/eckigen Klammern/);
    expect(problem(applyForm(it0, { ...f, gaps: ['Zwei [a] und [b].'] }))).toMatch(/genau eine/);
  });

  it('kurz und offen: Lösungen und Schlüsselbegriffe', async () => {
    const s = await one('kurz');
    const short = done(applyForm(s, { ...formOf(s), lines: 'Herz\ndas Herz' }));
    if (short.kind !== 'kurz') throw new Error();
    expect(mark(short, { text: 'das Herz' }).points).toBe(2);
    expect(problem(applyForm(s, { ...formOf(s), lines: ' ' }))).toMatch(/Lösung/);
    const o = await one('offen');
    const open = done(applyForm(o, { ...formOf(o), answer: 'Das Herz pumpt Blut.', lines: 'Herz\nBlut' }));
    if (open.kind !== 'offen') throw new Error();
    expect(open.terms).toEqual(['Herz', 'Blut']);
    expect(problem(applyForm(o, { ...formOf(o), answer: '' }))).toMatch(/Musterantwort/);
  });
});
