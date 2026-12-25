import { beforeEach, describe, expect, it } from 'vitest';
import { mistakes } from '../../src/lernen/fehler';
import { beginTalk, findTalk, finishTalk, judge, nextTurn, pickQuestions, removeTalk, restoreTalk, reveal, say, talkResult, talks, type TalkLevel } from '../../src/pruefung/muendlich';
import type { OpenQuestion } from '../../src/pruefung/offen';
import { poolOf } from '../../src/pruefung/vorrat';
import { flushShelves } from '../../src/vocab/ablage';
import { memoryKv, type KV } from '../../src/vocab/kv';
import { flush, initStore } from '../../src/vocab/store';

const seeded = (n: number) => () => ((n = (n * 1664525 + 1013904223) % 4294967296), n / 4294967296);
let kv: KV;
let open: OpenQuestion[];
beforeEach(async () => {
  kv = memoryKv();
  await initStore(kv);
  open = (await poolOf({ subject: 'bio', title: '', topics: [], ready: true }, [], seeded(1))).open;
});
const reload = async () => {
  await flush();
  await flushShelves();
  await initStore(kv);
};
const start = (n = 3) => beginTalk({ subject: 'bio', title: 'Alle Themen', questions: pickQuestions(open, n, 'gemischt', seeded(3)) }, 1000);

describe('Mündliche Prüfung', () => {
  it('wählt passend zur Stufe, ohne einen Begriff doppelt zu fragen, von leicht nach schwer', () => {
    const avg = (l: TalkLevel) => {
      const q = pickQuestions(open, 6, l, seeded(5));
      return q.reduce((n, x) => n + x.level, 0) / q.length;
    };
    expect(avg('leicht')).toBeLessThan(avg('mittel'));
    expect(avg('mittel')).toBeLessThan(avg('schwer'));
    const q = pickQuestions(open, 12, 'gemischt', seeded(6));
    const covers = q.flatMap((x) => x.covers);
    expect(new Set(covers).size).toBe(covers.length);
    expect(q.map((x) => x.level)).toEqual([...q.map((x) => x.level)].sort());
    expect(pickQuestions(open.slice(0, 2), 10, 'gemischt', seeded(1)).length).toBeLessThanOrEqual(2);
  });

  it('eigene Antwort, Musterantwort, Abgleich, Einschätzung – und weiter', () => {
    const t = start();
    const q = t.turns[0].q;
    say(`Dazu gehört ${q.terms[0]}`);
    reveal();
    const turn = talks.get().running!.turns[0];
    expect(turn.shown).toBe(true);
    expect(turn.found).toContain(q.terms[0]);
    expect([...turn.found, ...turn.missing].sort()).toEqual([...q.terms].sort());
    // Nach dem Aufdecken bleibt die eigene Antwort, wie sie war
    say('nachträglich geändert');
    expect(talks.get().running!.turns[0].text).toBe(`Dazu gehört ${q.terms[0]}`);
    judge('teilweise');
    expect(nextTurn()).toBeNull();
    expect(talks.get().running!.at).toBe(1);
  });

  it('kommt keine Antwort, sind alle Begriffe offen – ein Urteil fällt das Programm nicht', () => {
    start();
    reveal();
    const turn = talks.get().running!.turns[0];
    expect(turn.found).toEqual([]);
    expect(turn.self).toBeUndefined();
  });

  it('später weitermachen: Stand und angefangene Antwort sind nach dem Neuladen da', async () => {
    const t = start();
    reveal();
    judge('sicher');
    nextTurn();
    say('Halb fertig');
    await reload();
    const r = talks.get().running!;
    expect(r).toMatchObject({ id: t.id, at: 1 });
    expect(r.turns[0].self).toBe('sicher');
    expect(r.turns[1].text).toBe('Halb fertig');
  });

  it('Ergebnis mit Themen zum Nachlernen; unsichere Fragen kommen in die Fehlerliste', () => {
    const t = start();
    let done = null;
    for (const s of ['sicher', 'teilweise', 'unsicher'] as const) {
      say('Antwort');
      reveal();
      judge(s);
      done = nextTurn(9000);
    }
    expect(done).toMatchObject({ id: t.id, endedAt: 9000 });
    const r = talkResult(done!);
    expect(r).toMatchObject({ sure: 1, partly: 1, unsure: 1 });
    expect(r.relearn).toEqual([...new Set([t.turns[1].q.topic, t.turns[2].q.topic])]);
    expect(mistakes.get().items.map((m) => m.prompt).sort()).toEqual([t.turns[1].q.prompt, t.turns[2].q.prompt].sort());
    expect(talks.get().running).toBeNull();
  });

  it('vorzeitig beenden behält nur beantwortete Fragen, ganz ohne bleibt nichts zurück', () => {
    start();
    expect(finishTalk()).toBeNull();
    expect(talks.get()).toMatchObject({ running: null, done: [] });
    start();
    reveal();
    judge('sicher');
    nextTurn();
    expect(finishTalk(77)!.turns).toHaveLength(1);
  });

  it('löschen und zurückholen', () => {
    start(1);
    reveal();
    judge('sicher');
    const done = nextTurn(50)!;
    const gone = removeTalk(done.id)!;
    expect(findTalk(done.id)).toBeNull();
    restoreTalk(gone);
    expect(findTalk(done.id)).toEqual(done);
  });
});
