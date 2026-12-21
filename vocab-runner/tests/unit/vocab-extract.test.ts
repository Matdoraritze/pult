// Vokabelpaare aus Texterkennung. Die Fixtures sind echte Ausgaben von PaddleOCR und Tesseract (über den
// Foto-Import der App erzeugt) für gedruckte, handschriftliche und schräg fotografierte Vokabelseiten.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractVocab, isPhonetic, languageScore, notVocab, segmentsOf, type OcrLine, type OcrWord } from '../../src/ocr/vocab-extract';
import type { LangCode } from '../../src/vocab/types';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/ocr/${name}.json`, import.meta.url), 'utf8')) as { engine: string; lines: OcrLine[] };

const LEHRBUCH = [
  ['station', 'Bahnhof'],
  ['platform', 'Bahnsteig, Gleis'],
  ['ticket office', 'Fahrkartenschalter'],
  ['to catch a train', 'einen Zug erreichen'],
  ['journey', 'Reise, Fahrt'],
  ['luggage', 'Gepäck'],
  ['to be late', 'sich verspäten'],
  ['timetable', 'Fahrplan'],
  ['passenger', 'Fahrgast'],
  ['delay', 'Verspätung'],
  ['underground', 'U-Bahn'],
  ['return ticket', 'Rückfahrkarte'],
  ['to change trains', 'umsteigen'],
  ['crowded', 'überfüllt'],
];
const BLATT = [
  ['the weather', 'das Wetter'],
  ['to rain', 'regnen'],
  ['cloud', 'Wolke'],
  ['sunny', 'sonnig'],
  ['umbrella', 'Regenschirm'],
  ['snow', 'Schnee'],
  ['windy', 'windig'],
  ['temperature', 'Temperatur'],
  ['forecast', 'Vorhersage'],
  ['thunderstorm', 'Gewitter'],
  ['to freeze', 'frieren'],
  ['foggy', 'neblig'],
];
const HEFT = [
  ['apple', 'Apfel'],
  ['to remember', 'sich erinnern'],
  ['brave', 'mutig'],
  ['the kitchen', 'die Küche'],
  ['tired', 'müde'],
  ['beautiful', 'schön'],
  ['to whisper', 'flüstern'],
  ['grateful', 'dankbar'],
  ['always', 'immer'],
  ['to borrow', 'ausleihen'],
  ['bridge', 'Brücke'],
  ['dangerous', 'gefährlich'],
];
const FRANZ = [
  ['la gare', 'der Bahnhof'],
  ['le billet', 'die Fahrkarte'],
  ['être en retard', 'zu spät sein'],
  ['le quai', 'der Bahnsteig'],
  ['la fenêtre', 'das Fenster'],
  ['le garçon', 'der Junge'],
  ['la forêt', 'der Wald'],
  ["l'élève", 'der Schüler'],
  ['manger', 'essen'],
  ['le château', 'das Schloss'],
];

const CASES: [string, LangCode, string[][]][] = [
  ['lehrbuch', 'en', LEHRBUCH],
  ['lehrbuch-foto', 'en', LEHRBUCH],
  ['blatt', 'en', BLATT],
  ['heft', 'en', HEFT],
  ['heft-foto', 'en', HEFT],
  ['franz', 'fr', FRANZ],
];

describe('echte Erkennung: PaddleOCR', () => {
  for (const [name, source, expected] of CASES) {
    it(name, () => {
      const r = extractVocab(fixture(`${name}.paddle`).lines, { source, target: 'de', unsureBelow: 75 });
      expect(r.pairs.map((p) => [p.term, p.translation])).toEqual(expected);
      expect(r.pairs.filter((p) => p.unsure).map((p) => p.term)).toEqual([]);
    });
  }

  it('Überschriften, Formularfelder und Seitenzahlen werden keine Vokabeln', () => {
    const blatt = extractVocab(fixture('blatt.paddle').lines, { source: 'en', target: 'de' });
    expect(blatt.leftovers.join(' | ')).toMatch(/Lektion 5/);
    expect(blatt.leftovers.join(' | ')).toMatch(/Name/);
    const buch = extractVocab(fixture('lehrbuch.paddle').lines, { source: 'en', target: 'de' });
    expect(buch.leftovers).toEqual(expect.arrayContaining(['Vocabulary']));
    // Lautschrift-Spalte erkannt, aber nicht übernommen
    expect(buch.columns).toBe(3);
    expect(buch.pairs.some((p) => /[ˈə]/.test(p.term + p.translation))).toBe(false);
  });
});

describe('echte Erkennung: Tesseract (Ersatzweg)', () => {
  for (const [name, source, expected] of CASES) {
    it(name, () => {
      const r = extractVocab(fixture(`${name}.tesseract`).lines, { source, target: 'de', unsureBelow: 70 });
      // Jede Zeile wird richtig in Wort und Übersetzung geteilt …
      expect(r.pairs.map((p) => p.term)).toEqual(expected.map((e) => e[0]));
      // … Lesefehler in der Handschrift bleiben möglich (werden in der Prüfansicht korrigiert)
      const exact = r.pairs.filter((p, i) => p.translation.toLowerCase() === expected[i][1].toLowerCase()).length;
      expect(exact).toBeGreaterThanOrEqual(expected.length - 2);
    });
  }
});

// ---------------------------------------------------------------- synthetische Fälle

let y = 0;
/** Zeile aus Stücken [Text, x] – Wörter bekommen Boxen wie von der Erkennung (Höhe 30, 14 px je Zeichen). */
function line(parts: [string, number][], conf = 96, h = 30): OcrLine {
  y += h * 1.6;
  const words: OcrWord[] = [];
  for (const [text, x] of parts) {
    let cx = x;
    for (const w of text.split(' ')) {
      words.push({ text: w, conf, x0: cx, y0: y, x1: cx + w.length * 14, y1: y + h });
      cx += w.length * 14 + 10;
    }
  }
  return { text: words.map((w) => w.text).join(' '), conf, x0: words[0].x0, y0: y, x1: words[words.length - 1].x1, y1: y + h, words };
}
const pairsOf = (lines: OcrLine[], source: LangCode = 'en', target: LangCode = 'de') => extractVocab(lines, { source, target }).pairs.map((p) => [p.term, p.translation]);

describe('Tabellen und Zeilen', () => {
  it('ganze Zeilen über zwei Spalten (wie Tesseract) werden an der Lücke geteilt', () => {
    y = 0;
    const lines = [line([['the house', 40], ['das Haus', 420]]), line([['to run', 40], ['rennen', 420]]), line([['beautiful', 40], ['schön', 420]])];
    expect(pairsOf(lines)).toEqual([
      ['the house', 'das Haus'],
      ['to run', 'rennen'],
      ['beautiful', 'schön'],
    ]);
  });

  it('Übersetzung links, Fremdsprache rechts → Seiten werden richtig herum übernommen', () => {
    y = 0;
    const lines = [line([['das Haus', 40], ['the house', 420]]), line([['die Küche', 40], ['the kitchen', 420]]), line([['schön', 40], ['beautiful', 420]]), line([['sich erinnern', 40], ['to remember', 420]])];
    const r = extractVocab(lines, { source: 'en', target: 'de' });
    expect(r.swapped).toBe(true);
    expect(r.pairs.map((p) => [p.term, p.translation])).toEqual([
      ['the house', 'das Haus'],
      ['the kitchen', 'die Küche'],
      ['beautiful', 'schön'],
      ['to remember', 'sich erinnern'],
    ]);
  });

  it('Zeilenumbruch in der Übersetzungszelle wird angehängt', () => {
    y = 0;
    const lines = [line([['to look forward to sth.', 40], ['sich auf etw.', 520]]), line([['freuen', 520]]), line([['the bridge', 40], ['die Brücke', 520]])];
    // Folgezeile dicht unter der ersten
    lines[1].y0 = lines[0].y1 + 4;
    lines[1].y1 = lines[1].y0 + 30;
    lines[1].words!.forEach((w) => ((w.y0 = lines[1].y0), (w.y1 = lines[1].y1)));
    expect(pairsOf(lines)).toEqual([
      ['to look forward to sth.', 'sich auf etw. freuen'],
      ['the bridge', 'die Brücke'],
    ]);
  });

  it('zwei Listen nebeneinander: erst die linke, dann die rechte', () => {
    y = 0;
    const lines = [line([['apple', 40], ['Apfel', 300], ['tree', 640], ['Baum', 900]]), line([['to sing', 40], ['singen', 300], ['the cat', 640], ['die Katze', 900]]), line([['tired', 40], ['müde', 300], ['the dog', 640], ['der Hund', 900]])];
    const r = extractVocab(lines, { source: 'en', target: 'de' });
    expect(r.pairs.map((p) => [p.term, p.translation, p.group])).toEqual([
      ['apple', 'Apfel', 0],
      ['to sing', 'singen', 0],
      ['tired', 'müde', 0],
      ['tree', 'Baum', 1],
      ['the cat', 'die Katze', 1],
      ['the dog', 'der Hund', 1],
    ]);
  });

  it('Nummerierung und Lautschrift fallen weg', () => {
    y = 0;
    const lines = [line([['1.', 10], ['journey', 60], ['[ˈdʒɜːni]', 300], ['Reise', 560]]), line([['2.', 10], ['delay', 60], ['[dɪˈleɪ]', 300], ['Verspätung', 560]]), line([['3.', 10], ['crowded', 60], ['[ˈkraʊdɪd]', 300], ['überfüllt', 560]])];
    expect(pairsOf(lines)).toEqual([
      ['journey', 'Reise'],
      ['delay', 'Verspätung'],
      ['crowded', 'überfüllt'],
    ]);
  });

  it('eine Spalte mit Trennzeichen („apple – Apfel“, „to go = gehen“, Punktlinie)', () => {
    y = 0;
    const lines = [line([['apple – Apfel', 40]]), line([['to go = gehen', 40]]), line([['the moon ...... der Mond', 40]]), line([['3. tired - müde', 40]])];
    expect(pairsOf(lines)).toEqual([
      ['apple', 'Apfel'],
      ['to go', 'gehen'],
      ['the moon', 'der Mond'],
      ['tired', 'müde'],
    ]);
  });

  it('schwer lesbare Wörter werden markiert – ein unsicherer Trennstrich nicht', () => {
    y = 0;
    const a = line([['bridge – Brücke', 40]]);
    a.words![1].conf = 40; // der Strich
    const b = line([['tired – müde', 40]]);
    b.words![2].conf = 51; // „müde“
    const r = extractVocab([a, b], { source: 'en', target: 'de', unsureBelow: 75 });
    expect(r.pairs.map((p) => [p.term, p.unsure])).toEqual([
      ['bridge', false],
      ['tired', true],
    ]);
  });

  it('leere Eingabe', () => {
    expect(extractVocab([], { source: 'en', target: 'de' })).toEqual({ pairs: [], leftovers: [], columns: 0, swapped: false });
  });
});

describe('Hilfen', () => {
  it('Kopfzeilen, Formularfelder und Kapitelangaben', () => {
    expect(notVocab('Englisch', 'Deutsch', 'Englisch', 'Deutsch')).toBe(true);
    expect(notVocab('Name:', 'Datum:', 'Name', 'Datum')).toBe(true);
    expect(notVocab('Vokabeltest Lektion 5', 'Weather', 'Vokabeltest Lektion 5', 'Weather')).toBe(true);
    expect(notVocab('Unit 3', 'At home', 'Unit 3', 'At home')).toBe(true);
    // echte Vokabeln mit ähnlichen Wörtern bleiben
    expect(notVocab('date', 'Datum', 'date', 'Datum')).toBe(false);
    expect(notVocab('page', 'Seite', 'page', 'Seite')).toBe(false);
    expect(notVocab('to go:', 'gehen', 'to go', 'gehen')).toBe(false);
  });

  it('Lautschrift', () => {
    expect(isPhonetic('[ˈsteɪʃn]')).toBe(true);
    expect(isPhonetic('/ˈkraʊdɪd/')).toBe(true);
    expect(isPhonetic('ˈæpl')).toBe(true);
    expect(isPhonetic('station')).toBe(false);
    expect(isPhonetic('Bahnhof')).toBe(false);
  });

  it('Sprachmerkmale unterscheiden Deutsch und Englisch', () => {
    const de = ['das Haus', 'die Küche', 'schön', 'sich erinnern', 'Verspätung'];
    const en = ['the house', 'the kitchen', 'beautiful', 'to remember', 'delay'];
    expect(languageScore(de, 'de')).toBeGreaterThan(languageScore(de, 'en'));
    expect(languageScore(en, 'en')).toBeGreaterThan(languageScore(en, 'de'));
  });

  it('segmentsOf trennt nur an großen Lücken', () => {
    y = 0;
    const segs = segmentsOf([line([['to catch a train', 40], ['einen Zug erreichen', 600]])]);
    expect(segs.map((s) => s.text)).toEqual(['to catch a train', 'einen Zug erreichen']);
  });
});
