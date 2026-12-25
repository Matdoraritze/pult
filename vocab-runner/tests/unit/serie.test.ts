import { describe, expect, it } from 'vitest';
import { comboBonus } from '../../src/game/config';
import { answer, BASE_POINTS, BONUS, bonusPercent, celebrated, isMilestone, milestoneSize, MILESTONES, newRun, nextMilestone, pointsFor, prevMilestone } from '../../src/lernen/serie';

describe('Antwortserie', () => {
  it('zählt richtige Antworten in Folge und merkt sich die längste Serie', () => {
    let run = newRun();
    for (const ok of [true, true, true, true, false, true, true]) run = answer(run, ok, 1).run;
    expect(run).toMatchObject({ streak: 2, best: 4, correct: 6, wrong: 1 });
  });

  it('eine falsche Antwort setzt auf null, nimmt aber keine Punkte weg', () => {
    let run = newRun();
    for (let i = 0; i < 6; i++) run = answer(run, true, 2).run;
    const before = run.base + run.bonus;
    const miss = answer(run, false, 2);
    expect(miss).toMatchObject({ lost: 6, points: null, milestone: null });
    expect(miss.run.streak).toBe(0);
    expect(miss.run.base + miss.run.bonus).toBe(before);
    expect(miss.run.best).toBe(6);
    // Danach beginnt die Serie ganz normal wieder bei eins
    expect(answer(miss.run, true, 1).run.streak).toBe(1);
  });

  it('Meilensteine bei 3, 5, 10, 15 und 20, danach alle zehn', () => {
    const at = Array.from({ length: 45 }, (_, i) => i).filter(isMilestone);
    expect(at).toEqual([3, 5, 10, 15, 20, 30, 40]);
    let run = newRun();
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) {
      const a = answer(run, true, 1);
      run = a.run;
      if (a.milestone) seen.push(a.milestone);
    }
    expect(seen).toEqual([...MILESTONES]);
    expect([3, 5, 10, 15, 30].map(milestoneSize)).toEqual([1, 1, 2, 3, 3]);
  });

  it('der Runner feiert dieselben Stufen', () => {
    for (const n of MILESTONES) expect(comboBonus(n), `${n}`).not.toBeNull();
    for (const n of [1, 2, 4, 6, 9, 11]) expect(comboBonus(n), `${n}`).toBeNull();
  });

  it('die Fortschrittsanzeige liegt immer zwischen zwei Stufen', () => {
    for (let n = 0; n < 60; n++) {
      expect(prevMilestone(n)).toBeLessThanOrEqual(n);
      expect(nextMilestone(n)).toBeGreaterThan(n);
      expect(isMilestone(nextMilestone(n))).toBe(true);
    }
  });

  it('Bonus: nachvollziehbar, wachsend und höchstens die Hälfte der Grundpunkte', () => {
    expect([1, 2, 3, 5, 10, 15, 20, 200].map(bonusPercent)).toEqual([0, 0, 10, 20, 30, 40, 50, 50]);
    expect(pointsFor(1, 1)).toEqual({ base: 100, bonus: 0, percent: 0, total: 100 });
    expect(pointsFor(3, 10)).toEqual({ base: 160, bonus: 48, percent: 30, total: 208 });
    expect(pointsFor(undefined, 5).base).toBe(BASE_POINTS[1]);
    expect(Math.max(...BONUS.map((b) => b.percent))).toBe(50);
  });

  it('Punkte und Bonus stehen getrennt und ergeben zusammen die Summe', () => {
    let run = newRun();
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const a = answer(run, i !== 7, ((i % 3) + 1) as 1 | 2 | 3);
      run = a.run;
      sum += a.points?.total ?? 0;
    }
    expect(run.base + run.bonus).toBe(sum);
    expect(run.bonus).toBeGreaterThan(0);
    expect(run.bonus).toBeLessThan(run.base / 2);
  });

  it('Feiern lassen sich einschränken oder ausschalten', () => {
    expect([3, 5, 10, 20].map((n) => celebrated(n, 'alle'))).toEqual([true, true, true, true]);
    expect([3, 5, 10, 20].map((n) => celebrated(n, 'grosse'))).toEqual([false, false, true, true]);
    expect([3, 5, 10, 20].some((n) => celebrated(n, 'aus'))).toBe(false);
    expect(celebrated(4, 'alle')).toBe(false);
  });
});
