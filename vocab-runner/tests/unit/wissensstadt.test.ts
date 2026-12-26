// Wissensstadt: wie hoch ein Haus ist, welche Häuser an der Strecke stehen und dass jedes Haus seinen Platz behält.
import { describe, expect, it } from 'vitest';
import { SUBJECTS } from '../../src/lernen/faecher';
import { updateTopic, type TopicStats } from '../../src/lernen/stand';
import { FLOORS, MAX_BLOCKS, floorsOf, housesOf, lookOf, styleOf, toNextFloor, townBlocks } from '../../src/lernen/wissensstadt';
import { PLATE, PLOTS, PLOT_AT, PLOT_W, readPlan, writePlan } from '../../src/game/view/world/bauplan';
import type { SubjectId } from '../../src/lernen/typen';

const NOW = new Date(2026, 11, 25, 12).getTime();
const play = (answers: string, level: 1 | 2 | 3 = 2, from?: TopicStats) => [...answers].reduce<TopicStats | undefined>((t, a) => updateTopic(t, a === '1', level, NOW), from)!;
const nameOf = (id: string): { name: string; sub: string; subject: SubjectId } | null => (id.startsWith('weg') ? null : { name: `Thema ${id}`, sub: 'Fach', subject: id.split('.')[0] as SubjectId });

describe('Höhe eines Hauses', () => {
  it('beginnt mit dem Erdgeschoss und wächst mit jeder sicheren Runde', () => {
    expect(floorsOf(play('1'))).toBe(1);
    let last = 1;
    for (const n of [6, 12, 18, 24, 40]) {
      const f = floorsOf(play('1'.repeat(n)));
      expect(f, `${n} richtige`).toBeGreaterThanOrEqual(last);
      last = f;
    }
    expect(last).toBe(FLOORS);
  });

  it('auch wer nur leichte Fragen bekommt, kann ganz nach oben', () => {
    expect(floorsOf(play('1'.repeat(30), 1))).toBe(FLOORS);
  });

  it('wer unsicher ist, wohnt niedriger – und nach Fehlern sinkt das Haus wieder', () => {
    const sure = play('1'.repeat(30));
    const mixed = play('10'.repeat(15));
    expect(floorsOf(mixed)).toBeLessThan(floorsOf(sure));
    expect(floorsOf(play('0'.repeat(30)))).toBe(1);
    expect(floorsOf(play('0000', 2, sure))).toBeLessThan(FLOORS);
  });

  it('bleibt immer zwischen 1 und 7, auch bei alten oder krummen Ständen', () => {
    for (const skill of [0, 0.33, 0.72, 1]) for (const seen of [0, 1, 24, 5000]) {
      const f = floorsOf({ seen, correct: 0, skill, recent: '', last: 0 });
      expect(Number.isInteger(f)).toBe(true);
      expect(f).toBeGreaterThanOrEqual(1);
      expect(f).toBeLessThanOrEqual(FLOORS);
    }
  });

  it('sagt ehrlich, wie viele richtige Antworten bis zum nächsten Stockwerk fehlen', () => {
    const t = play('1101101');
    const n = toNextFloor(t)!;
    expect(n).toBeGreaterThan(0);
    expect(floorsOf(play('1'.repeat(n - 1), 2, t))).toBe(floorsOf(t));
    expect(floorsOf(play('1'.repeat(n), 2, t))).toBe(floorsOf(t) + 1);
    expect(toNextFloor(play('1'.repeat(60)))).toBeNull();
  });
});

describe('Straße', () => {
  const some = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${SUBJECTS[i % 6].id}.t${i}`, play('1'.repeat(1 + ((i * 7) % 40)))]));

  it('jedes geübte Thema hat ein Haus; gelöschte und nie gefragte haben keins', () => {
    const topics = { ...some(5), 'weg.1': play('1'), 'bio.leer': { seen: 0, correct: 0, skill: 0.4, recent: '', last: 0 } };
    expect(housesOf(topics, nameOf).map((h) => h.id)).toEqual(Object.keys(some(5)));
  });

  it('neue Themen bauen hinten an: Hausnummern bleiben', () => {
    const before = housesOf(some(6), nameOf).map((h) => h.id);
    expect(housesOf({ ...some(6), 'geo.neu': play('1') }, nameOf).map((h) => h.id)).toEqual([...before, 'geo.neu']);
  });

  it('ohne geübtes Thema bleibt die Strecke, wie sie war', () => {
    expect(townBlocks([])).toEqual([]);
  });

  it('vier Häuser je Abschnitt, der Bauplan nennt Fach und Stockwerke', () => {
    const houses = housesOf(some(6), nameOf);
    const [a, b, ...rest] = townBlocks(houses);
    expect(rest).toEqual([]);
    const plots = [...readPlan(a.plan), ...readPlan(b.plan)];
    expect(plots).toHaveLength(2 * PLOTS);
    houses.forEach((h, i) => expect(plots[i]).toEqual({ style: styleOf(h.subject), floors: h.floors, look: lookOf(h.id) }));
    expect(plots.slice(6)).toEqual([null, null]);
    expect(b.plates.map((p) => p?.title ?? null)).toEqual([houses[4].name, houses[5].name, null, null]);
    expect(a.plates[0]!.color).toBe(SUBJECTS[0].color);
  });

  it('zuerst kommt die Nachbarschaft des gewählten Themas, höchstens sechs Abschnitte', () => {
    const houses = housesOf(some(41), nameOf);
    const blocks = townBlocks(houses, (h) => h.id === houses[30].id);
    expect(blocks).toHaveLength(MAX_BLOCKS);
    expect(blocks[0].plates.map((p) => p!.title)).toContain(houses[30].name);
    // dahinter geht es von vorn weiter, kein Haus steht doppelt da
    const all = blocks.flatMap((b) => b.plates.map((p) => p?.title)).filter(Boolean);
    expect(new Set(all).size).toBe(all.length);
  });

  it('lange Namen kürzt das Schild, statt überzulaufen', () => {
    const [b] = townBlocks([{ id: 'bio.x', name: 'Die Bedeutung der Fotosynthese für das gesamte Leben auf der Erde', sub: 'Ein sehr langer Materialname, der auf keinem Schild Platz hätte', subject: 'bio', stats: play('1'), floors: 1 }]);
    expect(b.plates[0]!.title.length).toBeLessThanOrEqual(48);
    expect(b.plates[0]!.title.endsWith('…')).toBe(true);
    expect(b.plates[0]!.sub.length).toBeLessThanOrEqual(40);
  });

  it('Kurzschrift: schreiben und lesen ergibt dasselbe', () => {
    const plots = [{ style: 5, floors: 7, look: 3 }, null, { style: 0, floors: 1, look: 0 }, null];
    expect(readPlan(writePlan(plots))).toEqual(plots);
    expect(writePlan([])).toBe('-.-.-.-');
  });

  it('Grundstücke und Schilder bleiben im Abschnitt und neben der Fahrbahn', () => {
    for (const { t } of PLOT_AT) {
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t + PLOT_W).toBeLessThanOrEqual(24);
    }
    // Bordstein bei 4,15 m, Hausfront bei 7,95 m
    expect(PLATE.x).toBeGreaterThan(4.3);
    expect(PLATE.x + PLATE.w).toBeLessThan(7.95);
  });
});
