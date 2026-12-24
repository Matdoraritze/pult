// Testerstellung aus Lernmaterial: Gliederung, Lerninhalte, Abdeckung, Ablenker und Qualitätsprüfung – an acht
// selbst geschriebenen Schultexten (tests/unit/material) und an gezielten Grenzfällen.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COVER_NAMES, coverage, factsOf, nearTwin } from '../../src/lernen/abdeckung';
import { mayBeTrue, shape } from '../../src/lernen/ablenker';
import { fromSubclause, toPurpose, toStatement, toSubclause } from '../../src/lernen/bau';
import { tangled } from '../../src/lernen/formen';
import { candidates, makeCards, moreFor } from '../../src/lernen/fragen';
import { outline, readPage, titleOf } from '../../src/lernen/gliederung';
import { review, usable } from '../../src/lernen/guete';
import { analyse, key, stems } from '../../src/lernen/inhalte';
import { guessSubject, opposites, reserveSubject, termPool } from '../../src/lernen/vorrat';
import type { SourcePage } from '../../src/lernen/inhalte';

const DIR = `${import.meta.dirname}/material/`;
const texts = readdirSync(DIR).map((f) => ({ name: f.replace('.txt', ''), pages: [{ text: readFileSync(DIR + f, 'utf8') }] as SourcePage[] }));
const page = (text: string): SourcePage[] => [{ text }];
const text = (name: string) => texts.find((t) => t.name === name)!.pages;

describe('Material gliedern', () => {
  it('erkennt Überschriften, Unterüberschriften, Aufzählungen, Tabellen und Aufgaben', () => {
    const types = readPage('1. Eigenschaften von Säuren\n\nSäuren sind Stoffe, die in Wasser Wasserstoff-Ionen abgeben.\n\n1.1 Beispiele\n\n- Salzsäure\n- Essigsäure\n\nEnzym\tWirkung\nAmylase\tspaltet Stärke\nPepsin\tspaltet Eiweiße\n\nAufgabe 1: Nenne drei Säuren.').map((b) => b.type);
    expect(types).toEqual(['heading', 'text', 'heading', 'list', 'table', 'task']);
  });
  it('hängt Abschnitte an ihre Oberthemen', () => {
    const s = outline(page('1. Der Darm\n\nDer Darm ist ein Organ.\n\n1.1 Der Dünndarm\n\nDer Dünndarm ist etwa 5 Meter lang.\n\n2. Das Herz\n\nDas Herz ist ein Muskel.'));
    const by = new Map(s.map((x) => [x.title, x]));
    expect(by.get('Der Dünndarm')!.parent).toBe('Der Darm');
    expect(by.get('Das Herz')!.parent).toBeFalsy();
  });
  it('hält Einträge und Zeittafeln nicht für Überschriften', () => {
    const a = analyse(page('1789: Sturm auf die Bastille\n\n1914–1918: Erster Weltkrieg in Europa\n\nInflation: rascher Wertverlust des Geldes'));
    expect(a.facts.map((f) => f.kind)).toEqual(['zeit', 'zeit', 'eintrag']);
  });
});

describe('Name des Materials', () => {
  it('ist die Überschrift, nicht die Kopfzeile des Arbeitsblatts', () => {
    expect(titleOf(text('verdauung'))).toBe('Die Verdauung des Menschen');
    expect(titleOf(text('klima'))).toBe('Klimazonen der Erde');
    expect(titleOf(text('zelle'))).toBe('Pflanzenzelle und Tierzelle');
  });
  it('sonst der Dateiname oder das Datum', () => {
    const plain = 'Der Magen ist ein muskulöser Hohlraum. Er speichert die Nahrung.';
    expect(titleOf([{ text: plain, name: 'Arbeitsblatt Magen · S. 2' }])).toBe('Arbeitsblatt Magen');
    expect(titleOf([{ text: plain, name: 'Seite 1' }])).toMatch(/^Material vom \d+\. \p{L}+$/u);
  });
});

describe('Lerninhalte', () => {
  it('löst Fürwörter nur auf, wenn der Bezug eindeutig ist', () => {
    const plain = (t: string) => analyse(page(t)).facts.map((f) => f.plain);
    expect(plain('Der Magen ist ein Hohlmuskel im Bauch. Er bildet täglich rund 2 Liter Magensaft.')[1]).toBe('Der Magen bildet täglich rund 2 Liter Magensaft');
    // Zuletzt war Rathenau das Subjekt, nicht Hans von Seeckt
    const two = analyse(page('General Hans von Seeckt führte die Reichswehr. Rathenau war als Außenminister für die Reparationen zuständig. Er zog den Hass vieler Gegner auf sich.')).facts;
    expect(two[2].plain).not.toContain('Seeckt');
  });
  it('meldet, was sich nicht sicher lesen ließ, statt es zu erraten', () => {
    const a = analyse([{ text: 'Die Leber\n\nDie Leber produziert Gallenflüssigkeit. D1e G4lle w1rd xq ##|| gesp3ichert.', doubt: ['Die Leber produziert Gallenflüssigkeit.'], pictures: 2 }, { text: 'x' }]);
    const kinds = new Set(a.troubles.map((t) => t.kind));
    expect(kinds.has('unsicher')).toBe(true);
    expect(kinds.has('abbildung')).toBe(true);
    expect(kinds.has('leer')).toBe(true);
    expect(a.facts.find((f) => /Leber/.test(f.plain))!.unsure).toBe(true);
    for (const c of makeCards([{ text: 'Die Leber\n\nDie Leber produziert Gallenflüssigkeit. D1e G4lle w1rd xq ##|| gesp3ichert.' }])) expect(c.source).not.toContain('G4lle');
  });
  it('liest Tabellenzeilen als Zusammenhang aus Zeile und Spalte', () => {
    const a = analyse(text('verdauung'));
    expect(a.tables).toHaveLength(1);
    expect(a.facts.filter((f) => f.kind === 'zelle').map((f) => `${f.row}/${f.column}/${f.value}`)).toContain('Amylase/Bildungsort/Speicheldrüsen');
  });
  it('gewichtet Merksätze höher', () => {
    const a = analyse(page('Der Stoffwechsel\n\nPflanzen stehen am Anfang der Nahrungskette.\n\nMerke: Pflanzen sind Produzenten und stellen ihre Nahrung selbst her.'));
    expect(Math.max(...a.facts.filter((f) => /Produzenten/.test(f.plain)).map((f) => f.weight))).toBe(3);
  });
});

describe('Sätze umbauen', () => {
  it('stellt Aussagen, Nebensätze und Zwecke richtig um', () => {
    expect(toStatement('1792 wurde Frankreich eine Republik')).toMatchObject({ front: 'Frankreich', verb: 'wurde' });
    expect(toSubclause('weil', toStatement('Die Leber produziert Gallenflüssigkeit')!)).toBe('weil die Leber Gallenflüssigkeit produziert');
    expect(fromSubclause('genügend Arbeitskräfte vorhanden waren')).toBe('Genügend Arbeitskräfte waren vorhanden');
    expect(toPurpose(toStatement('Die Bauchspeicheldrüse gibt Enzyme in den Dünndarm ab')!)).toMatch(/^um Enzyme in den Dünndarm abzugeben$/);
  });
  it('lässt verschachtelte und unklare Fragen nicht durch', () => {
    expect(tangled('Wo kam Zu den Problemen die politische Lage hinzu?', 'Europa')).toBe(true);
    expect(tangled('Was wurde Kapitän?', 'ist eine Republik war ein Kompromiss')).toBe(true);
    expect(tangled('Wozu war der Kaiser gezwungen?', 'Um dieser Gefahr zu begegnen')).toBe(true);
    expect(tangled('Was enthält der Magensaft?', 'Salzsäure und das Enzym Pepsin')).toBe(false);
  });
});

describe('Falsche Antworten', () => {
  it('sagt nicht als falsch an, was das Material an anderer Stelle bestätigt', () => {
    const a = analyse(page('Säuren wirken ätzend. Natronlauge ist eine Lauge. Laugen wirken ebenfalls ätzend und fühlen sich seifig an.'));
    expect(mayBeTrue(a, 'Natronlauge', 'wirkt ätzend', a.facts[0])).toBe(true);
    expect(mayBeTrue(a, 'Säuren', 'fühlen sich seifig an', a.facts[2])).toBe(false);
  });
  it('verkehrt Aussagen ins Gegenteil, ohne Unsinn zu erzeugen', () => {
    expect(opposites('Der Boden erwärmt sich stark')).toContain('Der Boden erwärmt sich schwach');
    expect(opposites('Die Vakuole speichert Wasser')).toEqual([]);
  });
  it('nimmt Begriffe nur aus dem erkannten Fach', () => {
    expect(guessSubject('Die Zelle enthält einen Zellkern. Pflanzen betreiben Fotosynthese.')).toBe('bio');
    expect(guessSubject('Säuren geben Wasserstoff-Ionen ab. Laugen haben einen pH-Wert über 7.')).toBe('chemie');
    expect(guessSubject('Heute ist ein schöner Tag.')).toBeUndefined();
  });
  it('steht nie mehr als eine richtige Antwort zur Wahl und keine fällt durch ihre Bauart auf', () => {
    for (const { name, pages } of texts) {
      const a = analyse(pages);
      for (const { card: c } of candidates(pages)) {
        const all = [c.answer, ...c.wrong];
        expect(c.wrong.length, `${name}: ${c.prompt}`).toBeGreaterThanOrEqual(2);
        expect(new Set(all.map(key)).size, `${name}: ${c.prompt}`).toBe(all.length);
        // Alles aus einer Aufzählung wäre richtig
        const f = a.facts.find((x) => x.id === c.facts![0])!;
        if (f.kind === 'punkt' && c.form === 'aufzaehlung') for (const w of c.wrong) expect(f.siblings, c.prompt).not.toContain(w);
        // „Weil …“ steht nicht als einziges Weil da
        if (shape(c.answer) === 'weil') expect(c.wrong.every((w) => shape(w) === 'weil'), c.prompt).toBe(true);
      }
    }
  });
});

describe('Begriffe als falsche Antworten', () => {
  const terms = (name: string, subject: 'bio' | 'geschichte' | 'geo' | 'chemie') => makeCards(text(name), subject).filter((c) => c.kind === 'begriff' && c.prompt.startsWith('Welcher Begriff'));

  it('kommen zuerst aus dem Material', () => {
    const klima = terms('klima', 'geo').find((c) => c.answer === 'Klima')!;
    expect(klima.wrong.slice(0, 2)).toEqual(expect.arrayContaining(['Permafrost', 'Wetter']));
    const magen = terms('verdauung', 'bio').find((c) => c.answer === 'Magen')!;
    expect(magen.wrong).toEqual(expect.arrayContaining(['Dünndarm']));
  });

  it('stammen nie aus einem anderen Fach, auch wenn das falsche gewählt ist', () => {
    expect(reserveSubject(text('klima')[0].text, 'bio')).toBe('geo');
    expect(reserveSubject(text('zelle')[0].text, 'geschichte')).toBe('bio');
    // ohne klaren Befund zählt das gewählte Fach
    expect(reserveSubject('Ein kurzer Text über den Alltag.', 'bio')).toBe('bio');
    const bio = new Set(termPool('bio').flatMap((t) => [t.term, t.text]).map(key));
    for (const c of makeCards(text('klima'), 'bio')) for (const w of c.wrong) expect(bio.has(key(w)), `${c.prompt} – ${w}`).toBe(false);
  });

  it('eine falsche Erklärung enthält nie das gefragte Wort', () => {
    for (const t of texts)
      for (const c of makeCards(t.pages)) {
        const word = /^Was (?:bedeutet „|ist (?:der|die|das) |sind |versteht man unter )(\p{Lu}[\p{L}-]+)/u.exec(c.prompt)?.[1];
        if (word) for (const w of c.wrong) expect(key(w).split(' '), `${c.prompt} – ${w}`).not.toContain(key(word));
      }
  });
});

describe('Qualitätsprüfung', () => {
  const codes = (prompt: string, answer: string, wrong: string[]) => review({ prompt, answer, wrong }).map((f) => f.code);
  it('beanstandet, was eine Frage unbrauchbar macht', () => {
    expect(codes('', 'x', ['a', 'b'])).toContain('leer');
    expect(codes('Was ist Osmose?', 'Wasser', ['Luft'])).toContain('ablenker');
    expect(codes('Was ist Osmose?', 'Wasser', ['Luft', 'luft'])).toContain('gleich');
    expect(codes('Was enthält der Magensaft an Salzsäure?', 'Salzsäure', ['Wasser', 'Fett'])).toContain('verraet');
    expect(codes('Was bewirkt dieser Vorgang?', 'Wärme', ['Kälte', 'Licht'])).toContain('bezug');
    expect(codes('Was stimmt?', 'Wasser ist nass', ['Alle genannten Antworten', 'Feuer ist kalt'])).toContain('sammel');
    expect(codes('Was ist das?', 'eine sehr lange und ausführliche Erklärung mit vielen Wörtern', ['ein Tier', 'ein Hut'])).toContain('auffaellig');
  });
  it('lässt gute Fragen ohne Einwand durch', () => {
    expect(review({ prompt: 'Welches Enzym spaltet Stärke?', answer: 'Amylase', wrong: ['Pepsin', 'Lipase'] })).toEqual([]);
  });
  it('erfindet nichts: Jede Antwort ist durch das Material belegt', () => {
    for (const { name, pages } of texts) {
      const all = stems(pages.map((p) => p.text).join(' '));
      for (const c of makeCards(pages)) {
        expect(usable({ ...c, source: undefined }), `${name}: ${c.prompt}`).toBe(true);
        const from = [...stems(c.source!)];
        expect(from.filter((s) => all.has(s)).length / from.length, `${name}: ${c.source}`).toBeGreaterThan(0.95);
        // „falsch“ und „Je weniger …“ enthalten absichtlich ein umgedrehtes Wort
        if (/^(?:falsch|umkehrung|anwenden|je)$/.test(c.form!)) continue;
        const own = [...stems(c.answer)];
        expect(own.filter((s) => all.has(s)).length / Math.max(1, own.length), `${name}: ${c.prompt} = ${c.answer}`).toBeGreaterThanOrEqual(0.6);
      }
    }
  });
});

describe('Themenabdeckung', () => {
  it('deckt bei gut gebauten Schultexten den größten Teil der Lerninhalte ab', () => {
    for (const { name, pages } of texts) {
      const a = analyse(pages);
      const c = coverage(a, makeCards(pages));
      expect(c.asked / c.facts, name).toBeGreaterThan(0.7);
      expect(c.topics.reduce((n, t) => n + t.facts, 0), name).toBe(c.facts);
      expect(c.topics.reduce((n, t) => n + t.missing.length, 0), name).toBe(c.facts - c.asked);
    }
  });
  it('sagt ehrlich, was fehlt', () => {
    const pages = text('verdauung');
    const a = analyse(pages);
    const none = coverage(a, []);
    expect(none.asked).toBe(0);
    expect(new Set(none.topics.map((t) => COVER_NAMES[t.state]))).toEqual(new Set(['noch nicht ausreichend berücksichtigt']));
    const cards = makeCards(pages);
    const stomach = a.sections.find((s) => s.title === 'Der Magen')!;
    const without = coverage(a, cards.filter((c) => c.topic !== stomach.id)).topics.find((t) => t.id === stomach.id)!;
    expect(without.state).toBe('offen');
    expect(without.missing.length).toBe(without.facts);
    // Abgewählte Fragen zählen nicht
    expect(coverage(a, cards.map((c) => ({ ...c, on: false }))).asked).toBe(0);
  });
  it('schließt Lücken auf Wunsch mit neuen Fragen und hört ehrlich auf', () => {
    const pages = text('zelle');
    const a = analyse(pages);
    const topic = a.sections.find((s) => /Besonderheiten/.test(s.title))!.id;
    const cards = makeCards(pages).filter((c) => c.topic !== topic);
    const before = coverage(a, cards).topics.find((t) => t.id === topic)!.share;
    let n = 0;
    for (let c = moreFor(pages, cards, topic); c; c = moreFor(pages, cards, topic)) {
      expect(c.topic).toBe(topic);
      expect(cards.some((x) => x.id === c!.id || nearTwin(x, c!)), c.prompt).toBe(false);
      cards.push(c);
      if (++n > 80) throw new Error('hört nicht auf');
    }
    expect(n).toBeGreaterThan(5);
    expect(coverage(a, cards).topics.find((t) => t.id === topic)!.share).toBeGreaterThan(before);
  });
  it('stellt keine zwei fast gleichen Fragen', () => {
    for (const { name, pages } of texts) {
      const cards = makeCards(pages);
      cards.forEach((c, i) => cards.slice(i + 1).forEach((d) => expect(nearTwin(c, d), `${name}: ${c.prompt} / ${d.prompt}`).toBe(false)));
    }
  });
  it('mischt Wissens-, Verständnis- und Prüfungsfragen', () => {
    for (const { name, pages } of texts) {
      const cards = makeCards(pages);
      const share = (l: number) => cards.filter((c) => c.level === l).length / cards.length;
      expect(new Set(cards.map((c) => c.kind)).size, name).toBeGreaterThanOrEqual(4);
      expect(share(1), name).toBeLessThan(0.65);
      expect(share(2) + share(3), name).toBeGreaterThan(0.35);
      expect(cards.filter((c) => c.form === 'luecke').length / cards.length, name).toBeLessThan(0.25);
    }
  });
  it('findet die Lerninhalte einer Frage auch bei älteren Karten ohne Verweis', () => {
    const pages = text('platten');
    const a = analyse(pages);
    const c = makeCards(pages)[0];
    expect(factsOf(a, { ...c, facts: undefined }).map((f) => f.id)).toContain(c.facts![0]);
  });
});
