import { existsSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, SHELVES, earned, fraction, freshTrophies, newlyReached, nextTrophies, onShelf, progressOf } from '../../src/vocab/achievements';
import { memoryKv } from '../../src/vocab/kv';
import { getState, initStore } from '../../src/vocab/store';
import type { Profile } from '../../src/vocab/types';

const PICTURES = new URL('../../src/ui/parts/trophaeen/', import.meta.url);
let base: Profile;
beforeEach(async () => {
  await initStore(memoryKv());
  base = structuredClone(getState().profile);
});
const profile = (add: Partial<Profile>): Profile => ({ ...base, ...add });

describe('Trophäenraum', () => {
  it('zu jeder Trophäe gibt es ein Bild und zu jedem Bild eine Trophäe', () => {
    for (const a of ACHIEVEMENTS) expect(existsSync(new URL(`${a.id}.webp`, PICTURES)), a.id).toBe(true);
    expect(readdirSync(PICTURES).filter((f) => f.endsWith('.webp')).sort()).toEqual(ACHIEVEMENTS.map((a) => `${a.id}.webp`).sort());
  });

  it('jede Trophäe steht in genau einem Regal, die Stufen steigen an', () => {
    const all = SHELVES.flatMap((s) => onShelf(s.id));
    expect(all.length).toBe(ACHIEVEMENTS.length);
    expect(new Set(all.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const rank = { bronze: 0, silver: 1, gold: 2 };
    for (const s of SHELVES) {
      const list = onShelf(s.id).map((a) => rank[a.tier]);
      expect(list).toEqual([...list].sort((a, b) => a - b));
    }
  });

  it('wer neu ist, hat nichts erreicht und keinen geschenkten Fortschritt', () => {
    const prog = progressOf(base);
    expect(newlyReached(base, prog)).toEqual([]);
    expect(ACHIEVEMENTS.filter((a) => fraction(a, prog) > 0).map((a) => a.id)).toEqual([]);
    // dann führen die leichtesten zuerst
    expect(nextTrophies(base, prog).map((a) => a.id)).toEqual(['games-1', 'streak-3', 'correct-10']);
  });

  it('zeigt als Nächstes, was am weitesten ist – nichts, was schon dasteht', () => {
    const p = profile({ correct: 45, cards: 24, achievements: { 'correct-10': 1 } });
    const ids = nextTrophies(p, progressOf(p)).map((a) => a.id);
    expect(ids.slice(0, 2)).toEqual(['cards-25', 'correct-50']);
    expect(ids).not.toContain('correct-10');
  });

  it('enthüllt nur, was seit dem letzten Besuch dazukam, das Älteste zuerst', () => {
    const p = profile({ achievements: { 'games-1': 100, 'streak-3': 300, 'correct-10': 200 }, trophiesSeen: 150 });
    expect(freshTrophies(p).map((a) => a.id)).toEqual(['correct-10', 'streak-3']);
    expect(earned(p).map((a) => a.id)).toEqual(['streak-3', 'correct-10', 'games-1']);
    expect(freshTrophies({ ...p, trophiesSeen: 300 })).toEqual([]);
  });

  it('eine große alte Sammlung wird nicht Stück für Stück vorgeführt', () => {
    const achievements = Object.fromEntries(ACHIEVEMENTS.slice(0, 20).map((a, i) => [a.id, i + 1]));
    expect(freshTrophies(profile({ achievements, trophiesSeen: 0 }))).toEqual([]);
  });

  it('die Teilstrecke beginnt beim Anfangswert', () => {
    const level = ACHIEVEMENTS.find((a) => a.id === 'level-5')!;
    expect(fraction(level, { ...progressOf(base), level: 3 })).toBeCloseTo(0.5);
    expect(fraction(level, { ...progressOf(base), level: 9 })).toBe(1);
  });
});
