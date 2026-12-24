import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Bank, compose, wordKey, type BankIndex } from '../../src/vocab/stimme/bank';
import { stretch, trimmed } from '../../src/vocab/stimme/dehnen';
import { snowFor } from '../../src/game/view/moods';
import index from '../../src/vocab/stimme/en/verzeichnis.json';
import { sampleList } from '../../src/vocab/sample';
import { existsSync, readFileSync } from 'node:fs';

const WORDS = ['jump', 'to go', 'go', 'house', 'good', 'morning', 'good morning', 'part time', 'job', 'big', 'large', 'something', 'to give', 'to', 'somebody', "don't"];
const has = (k: string) => WORDS.includes(k);
const keys = (t: string) => compose(t, has)?.parts.map((p) => p.key);

describe('Wörter in der eingebauten Stimme finden', () => {
  it('nimmt die ganze Aufnahme, wenn es sie gibt', () => {
    expect(keys('Good morning!')).toEqual(['good morning']);
    expect(keys('to go')).toEqual(['to go']);
    expect(keys('Don’t')).toEqual(["don't"]);
    expect(keys('house (building)')).toEqual(['house']);
    expect(compose('to go', has)!.whole).toBe(true);
  });
  it('lässt „to“ und Artikel weg, wenn nur das Wort selbst da ist', () => {
    expect(keys('to jump')).toEqual(['jump']);
    expect(keys('the house')).toEqual(['house']);
    expect(compose('to jump', has)!.whole).toBe(true);
  });
  it('trennt Varianten durch eine Pause und kennt Bindestriche', () => {
    const s = compose('big / large', has)!;
    expect(s.parts.map((p) => p.key)).toEqual(['big', 'large']);
    expect(s.parts[1].pause).toBeGreaterThan(0.2);
    expect(keys('part-time')).toEqual(['part time']);
  });
  it('reiht möglichst lange Stücke und sagt, dass es gereiht ist', () => {
    const s = compose('to give sth. to sb.', has)!;
    expect(s.parts.map((p) => p.key)).toEqual(['to give', 'something', 'to', 'somebody']);
    expect(s.whole).toBe(false);
  });
  it('gibt auf, sobald ein Wort fehlt oder nichts zu sprechen ist', () => {
    expect(compose('good zebra', has)).toBeNull();
    expect(compose('', has)).toBeNull();
    expect(compose('…', has)).toBeNull();
  });
  it('vereinheitlicht die Schreibweise', () => {
    expect(wordKey('  How  are you? ')).toBe('how are you');
    expect(wordKey('I’m sorry.')).toBe("i'm sorry");
  });
});

describe('Pakete', () => {
  const index: BankIndex = { words: ['jump|house', 'go'], sizes: [[2, 3], [4]] };
  const data: Record<string, number[]> = { a: [1, 1, 2, 2, 2], b: [3, 3, 3, 3] };
  let get: ReturnType<typeof vi.fn>;
  let bank: Bank;
  beforeEach(() => {
    get = vi.fn(async (u: string) => new Uint8Array(data[u]).buffer);
    bank = new Bank(async () => ({ index, urls: ['a', 'b'] }), get as unknown as (u: string) => Promise<ArrayBuffer>);
  });
  const load = async (t: string) => (await bank.load((await bank.find(t))!)).map((b) => [...new Uint8Array(b)]);

  it('schneidet die richtige Aufnahme heraus und lädt jedes Paket nur einmal', async () => {
    expect(await load('house')).toEqual([[2, 2, 2]]);
    expect(await load('to jump')).toEqual([[1, 1]]);
    expect(await load('go')).toEqual([[3, 3, 3, 3]]);
    expect(get).toHaveBeenCalledTimes(2);
  });
  it('versucht es nach einem Netzfehler erneut', async () => {
    get.mockRejectedValueOnce(new Error('offline'));
    await expect(load('house')).rejects.toThrow();
    expect(await load('house')).toEqual([[2, 2, 2]]);
  });
  it('versucht auch das Verzeichnis erneut', async () => {
    let n = 0;
    const b = new Bank(async () => {
      if (!n++) throw new Error('offline');
      return { index, urls: ['a', 'b'] };
    }, get as never);
    await expect(b.find('go')).rejects.toThrow();
    expect(await b.find('go')).not.toBeNull();
  });
  it('holt für eine Liste nur, was sie braucht, und zählt die Treffer', async () => {
    expect(await bank.prefetch(['jump', 'house', 'unbekannt'])).toBe(2);
    expect(get.mock.calls.map((c) => c[0])).toEqual(['a']);
  });
});

describe('Mitgelieferte Aufnahmen', () => {
  const dir = new URL('../../src/vocab/stimme/en/', import.meta.url);
  const { words, sizes } = index as BankIndex;
  it('Verzeichnis und Pakete passen zusammen', () => {
    words.forEach((w, i) => {
      const f = new URL(`${String(i).padStart(3, '0')}.bin`, dir);
      expect(existsSync(f)).toBe(true);
      expect(w.split('|')).toHaveLength(sizes[i].length);
      const data = readFileSync(f);
      expect(data.length).toBe(sizes[i].reduce((a, b) => a + b, 0));
      // jede Aufnahme beginnt mit einem MP3-Rahmen
      let at = 0;
      for (const n of sizes[i]) {
        expect(data[at] === 0xff && (data[at + 1] & 0xe0) === 0xe0).toBe(true);
        at += n;
      }
    });
    expect(existsSync(new URL(`${String(words.length).padStart(3, '0')}.bin`, dir))).toBe(false);
  });
  it('die Startliste ist vollständig und am Stück aufgenommen', () => {
    const all = new Set(words.flatMap((w) => w.split('|')));
    for (const e of sampleList().entries) expect([e.term, compose(e.term, (k) => all.has(k))?.whole]).toEqual([e.term, true]);
  });
});

describe('Langsam sprechen', () => {
  const rate = 22050;
  const tone = Float32Array.from({ length: rate }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 200 * i) / rate));
  /** Nulldurchgänge je Sekunde, halbiert: die Tonhöhe */
  const pitch = (x: Float32Array) => {
    let n = 0;
    for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++;
    return (n * rate) / x.length;
  };
  const level = (x: Float32Array) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length);
  it('wird länger, aber nicht tiefer und nicht leiser', () => {
    const y = stretch(tone, rate, 1.55);
    expect(y.length / tone.length).toBeCloseTo(1.55, 1);
    expect(Math.abs(pitch(y) - 200)).toBeLessThan(6);
    expect(level(y) / level(tone)).toBeGreaterThan(0.9);
    expect(level(y) / level(tone)).toBeLessThan(1.1);
  });
  it('kommt mit sehr kurzen Aufnahmen zurecht', () => {
    expect(stretch(new Float32Array(100), rate, 1.5)).toHaveLength(100);
  });
  it('schneidet Stille ab, lässt aber einen kleinen Rand', () => {
    const x = new Float32Array(rate);
    x.fill(0.2, 5000, 9000);
    const y = trimmed(x, rate);
    expect(y.length).toBeGreaterThan(4000);
    expect(y.length).toBeLessThan(4600);
    expect(trimmed(new Float32Array(50), rate)).toHaveLength(50);
  });
});

describe('Winter', () => {
  it('folgt dem Kalender oder der festen Wahl', () => {
    expect([...Array(12).keys()].filter((m) => snowFor('auto', m))).toEqual([0, 1, 11]);
    expect(snowFor('winter', 6)).toBe(true);
    expect(snowFor('none', 0)).toBe(false);
  });
});
