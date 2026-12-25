import { beforeEach, describe, expect, it } from 'vitest';
import { LIMIT, cleanTimer, clearTimer, clockFace, draw, fitRange, iceTimer, isOver, melted, minutesText, pauseTimer, remaining, restoreTimer, resumeTimer, setTimer, spoken, startTimer } from '../../src/timer/timer';

const T0 = 1_780_000_000_000;
const MIN = 60_000;

beforeEach(() => iceTimer.set({ mode: 'zufall', min: 60, max: 240, fixed: 25, timer: null }));

describe('Dauer würfeln', () => {
  it('trifft beide Grenzen und nie etwas außerhalb', () => {
    expect(draw([60, 240], () => 0)).toBe(60);
    expect(draw([60, 240], () => 0.999999999)).toBe(240);
    expect(draw([60, 240], () => 1)).toBe(240);
    const seen = new Set<number>();
    for (let i = 0; i < 4000; i++) seen.add(draw([5, 9]));
    expect([...seen].sort()).toEqual([5, 6, 7, 8, 9]);
  });

  it('verteilt die Minuten gleichmäßig', () => {
    const n = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) n[draw([1, 4], () => (i + 0.5) / 4000) - 1]++;
    expect(n).toEqual([1000, 1000, 1000, 1000]);
  });

  it('würfelt einmal beim Start, danach bleibt die Dauer', () => {
    let rolls = 0;
    startTimer(T0, () => (rolls++, 0.5));
    const total = iceTimer.get().timer!.total;
    expect(total).toBe(150 * 60);
    pauseTimer(T0 + 10 * MIN);
    resumeTimer(T0 + 30 * MIN);
    setTimer({ min: 5, max: 10 });
    expect(rolls).toBe(1);
    expect(iceTimer.get().timer!.total).toBe(total);
    expect(iceTimer.get().timer!.range).toEqual([60, 240]);
  });

  it('nimmt beim festen Countdown genau die eingestellte Zeit', () => {
    setTimer({ mode: 'fest', fixed: 45 });
    const t = startTimer(T0, () => {
      throw new Error('hier wird nicht gewürfelt');
    });
    expect(t).toMatchObject({ mode: 'fest', range: null, total: 2700, endsAt: T0 + 45 * MIN });
  });
});

describe('Grenzen', () => {
  it('hält Mindest- und Höchstdauer zusammen', () => {
    expect(fitRange(90, 60, 'min')).toEqual([90, 91]);
    expect(fitRange(90, 60, 'max')).toEqual([59, 60]);
    expect(fitRange(30, 30, 'min')).toEqual([30, 31]);
    expect(fitRange(-5, 99999, 'max')).toEqual([LIMIT.min, LIMIT.max]);
    expect(fitRange(LIMIT.max, 10, 'min')).toEqual([LIMIT.max - 1, LIMIT.max]);
    expect(fitRange(1, 1, 'max')).toEqual([1, 2]);
  });
});

describe('Zeit', () => {
  it('rechnet mit der Uhr, auch wenn lange niemand hingesehen hat', () => {
    startTimer(T0, () => 0);
    const t = iceTimer.get().timer!;
    expect(remaining(t, T0)).toBe(3600);
    expect(remaining(t, T0 + 59 * MIN)).toBe(60);
    expect(melted(t, T0 + 30 * MIN)).toBeCloseTo(0.5);
    expect(isOver(t, T0 + 60 * MIN)).toBe(true);
    expect(remaining(t, T0 + 9000 * MIN)).toBe(0);
  });

  it('rechnet Pausen heraus, auch mehrere', () => {
    startTimer(T0, () => 0);
    pauseTimer(T0 + 10 * MIN);
    expect(remaining(iceTimer.get().timer!, T0 + 500 * MIN)).toBe(3000);
    pauseTimer(T0 + 20 * MIN); // schon angehalten: nichts ändert sich
    resumeTimer(T0 + 500 * MIN);
    expect(iceTimer.get().timer!.endsAt).toBe(T0 + 550 * MIN);
    pauseTimer(T0 + 520 * MIN);
    resumeTimer(T0 + 521 * MIN);
    expect(isOver(iceTimer.get().timer!, T0 + 551 * MIN - 1)).toBe(false);
    expect(isOver(iceTimer.get().timer!, T0 + 551 * MIN)).toBe(true);
  });

  it('lässt einen abgelaufenen Timer nicht mehr anhalten', () => {
    startTimer(T0, () => 0);
    pauseTimer(T0 + 61 * MIN);
    expect(iceTimer.get().timer!.endsAt).toBe(T0 + 60 * MIN);
  });

  it('zeigt nach dem Zurückstellen der Uhr nie mehr als die ganze Dauer', () => {
    startTimer(T0, () => 0);
    expect(remaining(iceTimer.get().timer!, T0 - 300 * MIN)).toBe(3600);
  });

  it('lässt sich beenden und zurückholen, ohne einen neuen zu überschreiben', () => {
    const first = startTimer(T0, () => 0);
    expect(clearTimer()).toEqual(first);
    expect(clearTimer()).toBeNull();
    restoreTimer(first);
    expect(iceTimer.get().timer).toEqual(first);
    clearTimer();
    const second = startTimer(T0 + MIN, () => 0);
    restoreTimer(first);
    expect(iceTimer.get().timer).toEqual(second);
  });
});

describe('Gespeicherter Stand', () => {
  it('kommt nach dem Laden unverändert zurück', () => {
    startTimer(T0, () => 0.3);
    pauseTimer(T0 + 7 * MIN);
    const t = iceTimer.get().timer!;
    expect(cleanTimer(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });

  it('verwirft Unsinn, statt abzustürzen', () => {
    for (const bad of [null, 5, 'x', {}, { total: -1 }, { total: 1e9, endsAt: 5 }, { total: NaN, endsAt: 5 }, { total: 60 }, { total: 60, endsAt: 'morgen', left: null }]) expect(cleanTimer(bad)).toBeNull();
    expect(cleanTimer({ total: 60, left: 500, startedAt: 'x' })).toMatchObject({ left: 60, startedAt: 0, mode: 'fest' });
  });
});

describe('Texte', () => {
  it('schreibt Restzeit und Dauer', () => {
    expect([0, 0.2, 59.4, 60, 750, 3600, 3849].map(clockFace)).toEqual(['0:00', '0:01', '1:00', '1:00', '12:30', '1:00:00', '1:04:09']);
    expect([1, 25, 60, 157, 720].map(minutesText)).toEqual(['1 min', '25 min', '1 h', '2 h 37 min', '12 h']);
    expect([30, 60, 3600, 3660, 9000].map(spoken)).toEqual(['30 Sekunden', '1 Minute', '1 Stunde', '1 Stunde 1 Minute', '2 Stunden 30 Minuten']);
  });
});
