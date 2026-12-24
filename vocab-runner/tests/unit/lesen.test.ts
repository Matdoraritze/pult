// Seiten lesen: Reihenfolge bei zwei Spalten, verschluckte Leerzeichen, brauchbarer PDF-Text.
import { describe, expect, it } from 'vitest';
import { renewCards, makeCards } from '../../src/lernen/fragen';
import { readingOrder, type Piece } from '../../src/ocr/lesen';
import { spaceOut } from '../../src/ocr/nachbessern';
import { legible } from '../../src/ocr/pdf';

const line = (text: string, x: number, y: number, w = 300, h = 20): Piece => ({ text, x0: x, x1: x + w, y0: y, y1: y + h });

describe('Lesereihenfolge', () => {
  const left = ['Im Jahr 1789 begann in Paris', 'die Revolution. Der König verlor', 'seine Macht. Die Bürger forderten', 'Freiheit und Gleichheit für alle'];
  const right = ['Menschen in Frankreich. Danach', 'folgte eine Zeit des Schreckens', 'mit vielen Hinrichtungen unter', 'Führung von Robespierre 1793.'];
  const columns = [...left.map((t, i) => line(t, 0, 100 + i * 30)), ...right.map((t, i) => line(t, 340, 102 + i * 30))];

  it('liest zwei Spalten nacheinander, ohne den Satz über die Spalte hinweg zu zerreißen', () => {
    expect(readingOrder(columns).split('\n')).toEqual([...left, ...right]);
  });
  it('setzt Überschriften und breite Kästen an ihre Stelle', () => {
    const page = [...columns, line('Die Französische Revolution', 0, 20, 600, 40), line('Merke: Die Revolution veränderte ganz Europa für immer.', 0, 300, 640), line('Kasten', 0, 268, 80)];
    const text = readingOrder(page);
    expect(text.startsWith('Die Französische Revolution\n\nIm Jahr 1789')).toBe(true);
    expect(text.endsWith('Robespierre 1793.\n\nKasten\n\nMerke: Die Revolution veränderte ganz Europa für immer.')).toBe(true);
  });
  it('lässt Tabellen und Zeittafeln zeilenweise zusammen', () => {
    const years = ['1789', '1792', '1799', '1804', '1812', '1815', '1821'];
    const page = years.flatMap((y, i) => [line(y, 0, i * 30, 50), line(`Ereignis Nummer ${i} in der Geschichte`, 120, i * 30, 420)]);
    expect(readingOrder(page).split('\n')[2]).toBe('1799 Ereignis Nummer 2 in der Geschichte');
  });
  it('trennt Tabellenspalten, auch bei mehrzeiligen Zellen und leeren Feldern', () => {
    const x = [0, 200, 430];
    const row = (y: number, cells: string[]) => cells.flatMap((t, k) => (t ? [line(t, x[k], y, 9 * t.length)] : []));
    const page = [
      line('Die Tabelle zeigt drei Enzyme und ihre Wirkung im Körper.', 0, 0, 520),
      ...row(60, ['Enzym', 'Bildungsort', 'Wirkung']),
      ...row(100, ['Amylase', 'Speichel-', 'spaltet Stärke']),
      ...row(124, ['', 'drüsen', '']),
      ...row(164, ['Pepsin', 'Magen', '']),
      ...row(204, ['Lipase', 'Bauchspeicheldrüse', 'spaltet Fette in']),
      ...row(228, ['', '', 'Fettsäuren']),
      line('Alle drei Enzyme arbeiten nacheinander.', 0, 290, 360),
    ];
    expect(readingOrder(page).split('\n').filter(Boolean)).toEqual([
      'Die Tabelle zeigt drei Enzyme und ihre Wirkung im Körper.',
      'Enzym\tBildungsort\tWirkung',
      'Amylase\tSpeicheldrüsen\tspaltet Stärke',
      'Pepsin\tMagen\t–',
      'Lipase\tBauchspeicheldrüse\tspaltet Fette in Fettsäuren',
      'Alle drei Enzyme arbeiten nacheinander.',
    ]);
  });
  it('hält Aufzählungen und Seitenränder nicht für Tabellen', () => {
    const list = ['Der Magen', 'Der Darm', 'Die Leber', 'Die Niere'].flatMap((t, i) => [line('•', 0, i * 30, 8), line(t, 30, i * 30, 120)]);
    expect(readingOrder(list)).not.toMatch(/\t/);
    const numbered = ['Erkläre den Begriff.', 'Nenne drei Organe.', 'Beschreibe den Weg.'].flatMap((t, i) => [line(`${i + 1}.`, 0, i * 30, 14), line(t, 40, i * 30, 220)]);
    expect(readingOrder(numbered)).not.toMatch(/\t/);
  });
  it('trennt Absätze an größeren Abständen', () => {
    expect(readingOrder([line('eins', 0, 0), line('zwei', 0, 28), line('drei', 0, 56), line('vier', 0, 110)])).toBe('eins\nzwei\ndrei\n\nvier');
  });
  it('kommt mit leeren Seiten zurecht', () => expect(readingOrder([])).toBe(''));
});

describe('verschluckte Leerzeichen', () => {
  it('setzt sie wieder ein', () => {
    expect(spaceOut('Er besuchte eine Schule undwurdemit nur 24Jahren General. Im Jahr 1799stürzte er die Regierung.')).toBe('Er besuchte eine Schule und wurde mit nur 24 Jahren General. Im Jahr 1799 stürzte er die Regierung.');
    expect(spaceOut('Napoleon krönte sich. Dann ging Napoleoninder Kathedrale umher.')).toContain('Napoleon in der Kathedrale');
    expect(spaceOut('Weil Brot fehlte,starben die meistenSoldaten im Jahr1812.')).toBe('Weil Brot fehlte, starben die meisten Soldaten im Jahr 1812.');
  });
  it('lässt echte Wörter in Ruhe', () => {
    for (const s of ['Der Lehrer und die Lehrerin kamen wieder.', 'Beider Länder Truppen zogen nachdem Frieden ab.', 'In den 1920er Jahren und im 19. Jahrhundert.', 'Der 2. Weltkrieg, z.B. 1,5 Millionen, 3,2 %.', 'Das 30-jährige und 30jährige Jubiläum, GmbH und McDonald.', 'Der König und die Königin, durchaus überaus wiederum.', 'Eine Wiedervereinigung und ein Bauernaufstand der Bauern.'])
      expect(spaceOut(s)).toBe(s);
  });
});

describe('PDF-Text', () => {
  it('unterscheidet Text von Scans und Zeichensalat', () => {
    expect(legible('Napoleon Bonaparte wurde 1769 in Ajaccio auf Korsika geboren.')).toBe(true);
    expect(legible('Seite 4')).toBe(false);
    expect(legible('Xqz Bvrt Kpl Mnbvc Trwq Zxcv Bnm Lkj Hgf Dsp Qwr Tzp Lkjh Gfds')).toBe(false);
    expect(legible('\ue001\ue002\ue003 '.repeat(20) + 'Napoleon Bonaparte wurde 1769 in Ajaccio auf Korsika geboren.')).toBe(false);
  });
});

describe('Fragen erneuern', () => {
  const a = { text: 'Napoleon Bonaparte wurde 1769 in Ajaccio geboren. Der Code civil war ein Gesetzbuch. Im Jahr 1804 krönte sich Napoleon zum Kaiser.' };
  const b = { text: 'Otto von Bismarck wurde 1815 in Schönhausen geboren. Das Deutsche Reich wurde 1871 in Versailles gegründet.' };
  it('hält eigene, geänderte und abgewählte Fragen fest', () => {
    const old = makeCards([a]);
    const mine = { ...old[0], prompt: 'Meine Fassung?', edited: true };
    const own = { ...old[1], id: 'eigen', kind: 'eigene' as const, prompt: 'Eigene Frage?', page: undefined };
    const next = renewCards([mine, ...old.slice(1).map((c, i) => (i ? c : { ...c, on: false })), own], [a]);
    expect(next.filter((c) => c.id === mine.id)).toEqual([mine]);
    expect(next.find((c) => c.id === old[1].id)!.on).toBe(false);
    expect(next.at(-1)).toEqual(own);
    expect(next).toHaveLength(old.length + 1);
  });
  it('nimmt bei neuen Seiten nur Neues dazu', () => {
    const old = makeCards([a]).slice(1);
    const next = renewCards(old, [a, b], 1);
    expect(next.slice(0, old.length)).toEqual(old);
    expect(next.slice(old.length).every((c) => c.page === 1)).toBe(true);
    expect(next.length).toBeGreaterThan(old.length + 2);
  });
  it('löst Fürwörter hinter dem Verb auf und fragt nicht nach einem unbekannten „er“', () => {
    const list = makeCards([{ text: 'Napoleon Bonaparte wurde 1769 in Ajaccio geboren. Im Jahr 1799 stürzte er die Regierung.' }]);
    expect(list.some((c) => c.prompt === 'In welchem Jahr stürzte Napoleon Bonaparte die Regierung?' && c.weak)).toBe(true);
    expect(makeCards([{ text: 'Der alte Mann war müde. Im Jahr 1799 stürzte er die Regierung.' }]).some((c) => / er /.test(c.prompt))).toBe(false);
  });
});
