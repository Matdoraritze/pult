// Startwelt: Das Skript in index.html läuft vor dem Programm und kennt dessen Regeln nicht – hier wird geprüft, dass es
// dasselbe Bild wählt, das gleich danach die 3D-Welt zeigt.
import { existsSync, readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../../src/game/characters';
import { moodFor, snowFor } from '../../src/game/view/moods';
import type { Daytime, Season } from '../../src/vocab/types';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const code = /<script>\s*(\/\/ Startwelt:[\s\S]*?)<\/script>/.exec(html)![1];

function boot(saved: string | null, hash = '') {
  const vars: Record<string, string> = {};
  const classes = new Set<string>();
  const asked: string[] = [];
  const scene = { hidden: false, style: { setProperty() {} }, classList: { add() {}, remove() {}, contains: () => false }, querySelector: () => null, querySelectorAll: () => [] };
  const root = { style: { setProperty: (k: string, v: string) => (vars[k] = v) }, classList: { add: (c: string) => classes.add(c) }, dataset: {} as Record<string, string> };
  const win: Record<string, unknown> = {
    document: { documentElement: root, getElementById: () => scene, querySelector: () => null },
    localStorage: {
      getItem: () => {
        if (saved === 'gesperrt') throw new Error('kein Zugriff');
        return saved;
      },
    },
    navigator: { hardwareConcurrency: 8 },
    location: { hash },
    performance: { now: () => 12 },
    addEventListener() {},
    matchMedia: () => ({ matches: false }),
    Image: class {
      onload = () => {};
      set src(v: string) {
        asked.push(v);
      }
    },
  };
  win.window = win;
  new Script(code).runInContext(createContext(win));
  return { api: win.startwelt as { name(h: object, now: Date): string; show(h: object): void }, vars, classes, asked, scene, root };
}

describe('Startwelt vor dem Programmstart', () => {
  it('wählt Tageszeit und Schnee wie die 3D-Welt, und jedes Bild gibt es', () => {
    const { api } = boot(null);
    const times = ['tag', 'abend', 'nacht', 'tag'];
    for (const world of ['stadt', 'tempel'])
      for (const daytime of ['auto', 'day', 'evening', 'night', 'morning'] as Daytime[])
        for (const season of ['auto', 'summer', 'winter', 'rain'] as Season[])
          for (let month = 0; month < 12; month++)
            for (let hour = 0; hour < 24; hour++) {
              const place = world === 'tempel' ? 'tempel' : snowFor(season, month) ? 'winter' : 'stadt';
              const name = api.name({ world, daytime, season }, new Date(2026, month, 10, hour));
              if (name !== `${place}-${times[moodFor(daytime, hour)]}`) throw new Error(`${world} ${daytime} ${season} Monat ${month} Stunde ${hour}: ${name}`);
              if (hour === 0 || hour === 12 || hour === 18) expect(existsSync(new URL(`../../public/start/${name}.webp`, import.meta.url)), name).toBe(true);
            }
  });

  it('hat für jede Figur Laufbilder', () => {
    for (const c of CHARACTERS) expect(existsSync(new URL(`../../public/start/${c.id}.webp`, import.meta.url)), c.id).toBe(true);
  });

  it('zeigt die gemerkte Welt und Figur, ohne Merkzettel oder Speicher die Vorgabe', () => {
    expect(boot('{"world":"tempel","daytime":"night","season":"auto","figure":"robo"}').asked).toEqual(['start/tempel-nacht.webp', 'start/robo.webp']);
    for (const saved of [null, 'gesperrt', '{kaputt', 'null']) {
      const b = boot(saved);
      expect(b.asked[0]).toMatch(/^start\/(stadt|winter)-(tag|abend|nacht)\.webp$/);
      expect(b.asked[1]).toBe('start/juna.webp');
    }
    // Der Name landet in einer Adresse: nur Buchstaben
    expect(boot('{"figure":"../x"}').asked[1]).toBe('start/juna.webp');
  });

  it('bleibt auf Seiten ohne Bühne weg und achtet auf ruhige Bewegung', () => {
    expect(boot(null).scene.hidden).toBe(false);
    expect(boot(null, '#/figuren').scene.hidden).toBe(false);
    expect(boot(null, '#/spielen/zeit').scene.hidden).toBe(false);
    expect(boot(null, '#/karten').scene.hidden).toBe(true);
    expect(boot('{"calm":true}').root.dataset.motion).toBe('less');
  });
});
