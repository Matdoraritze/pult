// Dateien annehmen, Text entschlüsseln und gliedern, Doppeltes erkennen, Seiten aufrichten: alles vor der Fragenbildung.
import { describe, expect, it } from 'vitest';
import { hardlyText, onlySpecks, poorlyRead, shaky, sureLetters, turnsFor } from '../../src/ocr/ausrichtung';
import { MAX_CHARS, decodeText, fingerprint, kindOf, repair, sameText, splitText, tidyText } from '../../src/ocr/dateien';
import { letters, spaceOut } from '../../src/ocr/nachbessern';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const utf8 = (s: string) => new TextEncoder().encode(s);
const probe = (name: string, head: Uint8Array, size = head.length, type = '') => kindOf({ name, type, size }, head);
const error = (r: ReturnType<typeof kindOf>) => ('error' in r ? r.error : '');
const SENTENCE = 'Größe, Übung, Ähre, Öl, Straße, süß – „Müßiggang“ kostet 5 €';

describe('Dateien einordnen', () => {
  it('erkennt PDF, Bild und Text am Inhalt, auch ohne oder mit falscher Endung', () => {
    expect(probe('Kapitel', bytes('%PDF-1.7 …'))).toEqual({ kind: 'pdf' });
    expect(probe('scan.txt', bytes('%PDF-1.4'))).toEqual({ kind: 'pdf' });
    expect(probe('foto', Uint8Array.of(0xff, 0xd8, 0xff))).toEqual({ kind: 'bild' });
    expect(probe('IMG_1.HEIC', bytes('\0\0\0\u0018ftypheic'))).toEqual({ kind: 'bild' });
    expect(probe('a.png', bytes('\u0089PNG'))).toEqual({ kind: 'bild' });
    expect(probe('Notizen.md', utf8('# Thema'))).toEqual({ kind: 'text' });
    expect(probe('ohne', utf8('Hallo'), 5, 'text/plain')).toEqual({ kind: 'text' });
  });
  it('nennt leere, beschädigte, zu große und ungeeignete Dateien beim Namen und sagt, was stattdessen geht', () => {
    expect(error(probe('Leer.txt', new Uint8Array()))).toMatch(/„Leer.txt“ ist leer/);
    expect(error(probe('Kaputt.pdf', bytes('kein pdf')))).toMatch(/beschädigt/);
    expect(error(probe('Buch.pdf', bytes('%PDF-1.7'), 200 * 1024 * 1024))).toMatch(/200 MB zu groß.*Kapiteln/);
    expect(error(probe('Referat.docx', bytes('PK')))).toMatch(/als PDF/);
    expect(error(probe('Folien.pptx', bytes('PK')))).toMatch(/Präsentation als PDF/);
    expect(error(probe('Tabelle.xlsx', bytes('PK')))).toMatch(/Text einfügen/);
    expect(error(probe('Brief.txt', bytes('{\\rtf1 abc')))).toMatch(/als PDF/);
    expect(error(probe('Lied.mp3', bytes('ID3')))).toMatch(/Bilder, PDF- und Textdateien/);
  });
});

describe('Textdateien entschlüsseln', () => {
  it('liest UTF-8 mit und ohne Kennung, UTF-16 in beiden Richtungen, auch ohne Kennung', () => {
    expect(decodeText(utf8(SENTENCE))).toBe(SENTENCE);
    expect(decodeText(utf8(`\ufeff${SENTENCE}`))).toBe(SENTENCE);
    const le = Uint8Array.from([...SENTENCE].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]));
    const be = Uint8Array.from([...SENTENCE].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255]));
    expect(decodeText(Uint8Array.of(0xff, 0xfe, ...le))).toBe(SENTENCE);
    expect(decodeText(Uint8Array.of(0xfe, 0xff, ...be))).toBe(SENTENCE);
    expect(decodeText(le)).toBe(SENTENCE);
    expect(decodeText(be)).toBe(SENTENCE);
  });
  it('erkennt Umlaute aus Windows-, Mac- und DOS-Dateien', () => {
    const text = 'Die größten Bäume wachsen dort, wo es genügend Wärme und Nässe gibt.';
    const as = (map: Record<string, number>) => Uint8Array.from(text, (c) => map[c] ?? c.charCodeAt(0));
    expect(decodeText(as({}))).toBe(text); // Latin-1 = Windows für diese Zeichen
    expect(decodeText(as({ ä: 0x8a, ö: 0x9a, ü: 0x9f, ß: 0xa7 }))).toBe(text);
    expect(decodeText(as({ ä: 0x84, ö: 0x94, ü: 0x81, ß: 0xe1 }))).toBe(text);
  });
  it('repariert doppelt verschlüsselte Umlaute und lässt alles andere in Ruhe', () => {
    expect(repair('GrÃ¶ÃŸe und FlÃ¤che')).toBe('Größe und Fläche');
    expect(repair('São Paulo, SÃO')).toBe('São Paulo, SÃO');
    expect(repair('Fläche mit Ã¤')).toBe('Fläche mit Ã¤');
  });
  it('lehnt Dateien ab, die kein Text sind', () => {
    expect(decodeText(Uint8Array.from({ length: 500 }, (_, i) => i % 20))).toBeNull();
  });
  it('vereinheitlicht Zeilenenden und zerlegte Umlaute', () => {
    expect(tidyText('a\r\nb\rc\u2028d')).toBe('a\nb\nc\nd');
    expect(tidyText('Gro\u0308ße')).toBe('Größe');
  });
});

describe('Lange Texte teilen', () => {
  const long = Array.from({ length: 120 }, (_, i) => `Kapitel ${i + 1}\n\nDer Satz Nummer ${i + 1} ist lang genug für einen eigenen Absatz. ${'Danach folgt noch etwas Text dazu. '.repeat(6)}`).join('\n\n');
  it('verliert nichts und trennt nicht zwischen Überschrift und Absatz', () => {
    const parts = splitText(long);
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.join('')).toBe(long);
    for (const p of parts) expect(p).not.toMatch(/Kapitel \d+\s*$/);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThan(9000);
  });
  it('kommt auch ohne Absätze und ohne Satzzeichen zurecht', () => {
    for (const t of ['Wort '.repeat(9000), 'Ein Satz. '.repeat(4000), 'x'.repeat(30000)]) expect(splitText(t).join('')).toBe(t);
  });
  it('lässt kurze Texte ganz und achtet auf Seitenumbrüche', () => {
    expect(splitText('Kurz.')).toEqual(['Kurz.']);
    expect(splitText('Seite eins\fSeite zwei\f')).toEqual(['Seite eins', 'Seite zwei']);
  });
  it('bleibt auch an der Obergrenze schnell', () => {
    const big = 'Der Fluss fließt durch das Tal und mündet ins Meer. '.repeat(MAX_CHARS / 52);
    const t0 = performance.now();
    expect(splitText(big).join('')).toBe(big);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});

describe('Doppeltes erkennen', () => {
  const page = 'Der Limes war eine Grenzbefestigung der Römer in Germanien. Er war etwa 550 Kilometer lang und wurde von Soldaten bewacht. An den Wachtürmen brannten Signalfeuer.';
  it('gleicher Text trotz einzelner Lesefehler, verschiedene Seiten zum selben Thema nicht', () => {
    expect(sameText(page, page.replace('Soldaten', 'So1daten').replace(/ /g, '  '))).toBe(true);
    expect(sameText(page, 'Der Limes trennte das Römische Reich von den Germanen. Händler durften ihn nur an bestimmten Toren überqueren. Nach dem Rückzug der Truppen verfielen die Türme.')).toBe(false);
    expect(sameText(page, `${page} ${'Ganz anderer Stoff über Vulkane und Erdbeben folgt hier auf derselben Seite. '.repeat(4)}`)).toBe(false);
  });
  it('kurze und leere Texte nur, wenn sie genau gleich sind', () => {
    expect(sameText('Mond', 'Mond')).toBe(true);
    expect(sameText('Mond', 'Mars')).toBe(false);
    expect(sameText('', '')).toBe(false);
  });
  it('Kennung einer Datei hängt vom Inhalt ab, nicht vom Namen', async () => {
    const f = (s: string) => fingerprint(new Blob([s]));
    expect(await f('abc')).toBe(await f('abc'));
    expect(await f('abc')).not.toBe(await f('abd'));
    const big = 'y'.repeat(300000);
    expect(await f(big)).not.toBe(await f(`${big.slice(0, 149999)}z${big.slice(150000)}`));
  });
});

describe('Ziffern in Wörtern', () => {
  it('werden zu Buchstaben – Formeln, Mengen und Kennungen bleiben', () => {
    expect(letters('Die Bevö1kerung erk|ärte, d|e R0hstoffe und |hrem Land')).toBe('Die Bevölkerung erklärte, die Rohstoffe und Ihrem Land');
    for (const t of ['H2O und CO2', '1789', 'M1 Quelle', '5 km', 'x1 + x2', 'B2B']) expect(letters(t)).toBe(t);
  });
  it('fehlende Leerzeichen kommen zurück, ohne Zahlen zu zerreißen', () => {
    expect(spaceOut('Er fehlte.Danach kam er 24Jahre undwurde König')).toBe('Er fehlte. Danach kam er 24 Jahre und wurde König');
    expect(spaceOut('3,5 Liter')).toBe('3,5 Liter');
  });
});

describe('Quer fotografierte Seiten', () => {
  const W = 400, H = 560;
  /** Seite mit Textzeilen: waagerecht oder (gedreht) senkrecht */
  const sheet = (upright: boolean) => {
    const [w, h] = upright ? [W, H] : [H, W];
    const bin = new Uint8Array(w * h);
    for (let line = 40; line < H - 40; line += 16) for (let y = line; y < line + 7; y++) for (let x = 40; x < W - 40; x++) if ((x * 7 + line) % 11 < 6) bin[upright ? y * w + x : x * w + y] = 1;
    return turnsFor(bin, w, h);
  };
  it('unterscheidet Zeilen von Spalten: quer erst eine Vierteldrehung, sonst auf den Kopf', () => {
    expect(sheet(true)).toEqual([180]);
    expect(sheet(false)).toEqual([90, 270]);
  });
  it('dreht ein leeres Blatt nicht', () => {
    expect(turnsFor(new Uint8Array(W * H), W, H)).toEqual([]);
  });
  it('gut gelesene Seiten werden nicht noch einmal gelesen', () => {
    const good = [{ text: 'Der Glaskörper füllt das Innere des Auges aus.', conf: 96 }, { text: 'Die Netzhaut enthält viele Millionen Sehzellen.', conf: 91 }];
    expect(poorlyRead(good, 75)).toBe(false);
    expect(poorlyRead([{ text: 'uoʇ sɐp', conf: 40 }], 75)).toBe(true);
    expect(poorlyRead([], 75)).toBe(true);
    expect(sureLetters([{ text: 'abc 12', conf: 80 }, { text: 'defg', conf: 20 }], 75)).toBe(3);
  });
});

describe('Unscharfe Fotos', () => {
  it('ein einziges schlecht gelesenes Wort macht die Zeile unsicher, ein Satzzeichen nicht', () => {
    const line = (conf: number, ...words: [string, number][]) => ({ text: words.map((w) => w[0]).join(' '), conf, words: words.map(([text, conf]) => ({ text, conf })) });
    expect(shaky(line(99, ['Die', 98], ['Republik', 97], ['Roms.', 88]), 75)).toBe(false);
    expect(shaky(line(98, ['Die', 98], ['Repubk', 36], ['Roms', 99]), 75)).toBe(true);
    expect(shaky(line(98, ['Die', 98], ['–', 20], ['Republik', 99]), 75)).toBe(false);
    expect(shaky({ text: 'ohne Wörter', conf: 60 }, 75)).toBe(true);
  });
  it('Flecken sind kein Text, Formeln und kurze Überschriften schon', () => {
    for (const t of ['E', '. ,', ' | \n 1 l', '']) expect(onlySpecks(t)).toBe(true);
    for (const t of ['Zelle', '3 + 4 · 12 = 51, 7 : 2 = 3,5', 'Ei']) expect(onlySpecks(t)).toBe(false);
  });
  it('kaum Text zählt nur bei Fotos und Scans als Warnung', () => {
    expect(hardlyText({ text: 'Das Römische Reich', source: 'foto' })).toBe(true);
    expect(hardlyText({ text: 'Das Römische Reich', source: 'text' })).toBe(false);
    expect(hardlyText({ text: 'Die Republik war die Staatsform Roms ab dem Jahr 509.', source: 'scan' })).toBe(false);
  });
});
