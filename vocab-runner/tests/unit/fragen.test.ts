// Fragen aus eigenem Lernmaterial: Regeln, Ablenker und der Umgang mit unsauber erkanntem Text.
import { describe, expect, it } from 'vitest';
import { SAMPLE_TEXTS } from '../../src/lernen/beispiele';
import { MAX_ANSWER, MAX_PROMPT, findPeople, findTime, makeCards } from '../../src/lernen/fragen';
import { playable, type Card } from '../../src/lernen/material';
import { cleanText, findVerb, sentences } from '../../src/lernen/satz';

const cards = (text: string) => makeCards([{ text }]);
const find = (list: Card[], prompt: string | RegExp) => {
  const c = list.find((x) => (typeof prompt === 'string' ? x.prompt === prompt : prompt.test(x.prompt)));
  if (!c) throw new Error(`fehlt: ${prompt}\nda ist:\n${list.map((x) => `${x.prompt} = ${x.answer}`).join('\n')}`);
  return c;
};

describe('Text aufbereiten', () => {
  it('fügt Trennungen zusammen und wirft Seitenzahlen und Bildkennungen weg', () => {
    const t = cleanText('Die Franzö-\nsische Revolution be-\ngann 1789.\n42\nM 3\n• Sie war wichtig.');
    expect(t).toBe('Die Französische Revolution begann 1789.\n\nSie war wichtig.');
  });
  it('trennt Sätze nicht an Abkürzungen, Ordnungszahlen und Herrschernamen', () => {
    const s = sentences('Am 14. Juli 1789 stürmten sie die Bastille. Ludwig XVI. wurde z. B. gefangen genommen. Es war 1792. Danach kam der 2. Weltkrieg nicht.').map((x) => x.text);
    expect(s).toEqual(['Am 14. Juli 1789 stürmten sie die Bastille.', 'Ludwig XVI. wurde z. B. gefangen genommen.', 'Es war 1792.', 'Danach kam der 2. Weltkrieg nicht.']);
  });
  it('findet das Verb des Hauptsatzes', () => {
    const verb = (s: string) => s.split(' ')[findVerb(s.split(' '))];
    expect(verb('Die europäischen Großmächte rüsteten auf')).toBe('rüsteten');
    expect(verb('1890 entließ Wilhelm II. den Kanzler')).toBe('entließ');
    expect(verb('Der alte Kaiser krönte sich selbst')).toBe('krönte');
    expect(verb('Das Volk von Paris')).toBeUndefined();
  });
  it('erkennt Zeitangaben und verwechselt sie nicht mit Mengen', () => {
    expect(findTime('Im Jahr 1789 begann sie')).toMatchObject({ type: 'jahr', answer: '1789' });
    expect(findTime('dauerte von 1914 bis 1918')).toMatchObject({ type: 'zeitraum', answer: '1914 bis 1918' });
    expect(findTime('Am 9. November 1989 fiel die Mauer')).toMatchObject({ type: 'datum', answer: '9. November 1989', year: '1989' });
    expect(findTime('753 v. Chr. wurde Rom gegründet')).toMatchObject({ answer: '753 v. Chr.' });
    expect(findTime('Es kamen 1500 Menschen')).toBeNull();
  });
  it('erkennt Personen', () => {
    const names = (s: string) => findPeople(s).map((p) => p.name);
    expect(names('Otto von Bismarck traf Kaiser Wilhelm I. in Berlin')).toEqual(['Otto von Bismarck', 'Wilhelm I.']);
    expect(names('Die Bürger von Paris feierten im Juli')).toEqual([]);
    expect(names('Der Kanzler Konrad Adenauer sprach')).toEqual(['Konrad Adenauer']);
  });
});

describe('Fragen aus dem Text', () => {
  const [revolution, krieg] = SAMPLE_TEXTS.map((m) => makeCards(m.pages));

  it('bildet die Fragen, die man erwartet', () => {
    expect(find(revolution, 'Wann wurde Napoleon Bonaparte geboren?').answer).toBe('1769');
    expect(find(revolution, 'Was war die Französische Revolution?').answer).toBe('ein politischer Umsturz in Frankreich');
    expect(find(revolution, 'Welche Folge hatte die Revolution?').answer).toBe('Das Ende der Ständegesellschaft');
    expect(find(revolution, 'Warum hungerten viele Bauern?').answer).toBe('Weil die Ernte 1788 schlecht ausgefallen war');
    expect(find(revolution, /^In welchem Jahr begann die Französische Revolution\?/).answer).toBe('1789');
    expect(find(krieg, 'In welchem Jahr begann der Erste Weltkrieg?').answer).toBe('1914');
    expect(find(krieg, 'Wer war Otto von Bismarck?').answer).toBe('der erste Reichskanzler des Deutschen Reiches');
    expect(find(krieg, 'Von wann bis wann dauerte der Erste Weltkrieg?').answer).toBe('1914 bis 1918');
    expect(find(krieg, /^Wo wurde Wilhelm I\. zum Kaiser ausgerufen/).answer).toBe('Versailles');
    expect(find(krieg, 'Wozu führte die Seeblockade?').answer).toBe('Zu großem Hunger in Deutschland');
  });

  it('jede Frage steht im Material und hat brauchbare falsche Antworten', () => {
    for (const [i, list] of [revolution, krieg].entries()) {
      const text = cleanText(SAMPLE_TEXTS[i].pages.map((p) => p.text).join('\n\n'));
      expect(list.length).toBeGreaterThan(30);
      expect(new Set(list.map((c) => c.kind)).size).toBeGreaterThanOrEqual(5);
      expect(new Set(list.map((c) => c.level))).toEqual(new Set([1, 2, 3]));
      expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
      for (const c of list) {
        expect(playable(c), c.prompt).toBe(true);
        expect(text.includes(c.source!), `Quelle fehlt: ${c.source}`).toBe(true);
        expect(c.answer.length).toBeLessThanOrEqual(MAX_ANSWER);
        expect(c.prompt.length).toBeLessThanOrEqual(MAX_PROMPT);
        expect(` ${c.prompt.replace(/[^\p{L}\p{N}]+/gu, ' ')} `.includes(` ${c.answer.replace(/[^\p{L}\p{N}]+/gu, ' ')} `), `${c.prompt} verrät ${c.answer}`).toBe(false);
        expect(new Set([c.answer, ...c.wrong].map((x) => x.toLowerCase())).size, c.prompt).toBe(c.wrong.length + 1);
        expect(c.prompt).toMatch(/[?.]$|^Welcher Begriff ist gemeint\? |^Zeittafel: /);
      }
    }
  });

  it('stellt nur eine kleine Zahl unsicherer Fragen und kennzeichnet sie', () => {
    for (const list of [revolution, krieg]) {
      const weak = list.filter((c) => c.weak);
      expect(weak.length).toBeLessThan(list.length * 0.25);
      for (const c of list) if (/^(?:Er|Sie) /.test(c.source!)) expect(c.weak, c.prompt).toBe(true);
    }
  });

  it('andere mögliche Ursachen erscheinen nie als falsche Antwort', () => {
    const list = cards('Ursachen der Revolution waren hohe Steuern, Hunger und Ungleichheit. Der König war verschwenderisch.');
    const c = find(list, 'Was war eine Ursache der Revolution?');
    expect(c.wrong.join(' ')).not.toMatch(/Hunger|Steuern\b(?! mehr)|Ungleichheit/);
  });

  it('Zeittafeln, Glossar und Lebensdaten', () => {
    const list = cards('1789: Sturm auf die Bastille\n\n1914–1918: Erster Weltkrieg in Europa\n\nInflation: rascher Wertverlust des Geldes\n\nMarie Curie (1867–1934) entdeckte 1898 das Element Polonium.');
    expect(find(list, 'Zeittafel: Sturm auf die Bastille').answer).toBe('1789');
    expect(find(list, 'Zeittafel: Erster Weltkrieg in Europa').answer).toBe('1914 bis 1918');
    expect(find(list, 'Was bedeutet „Inflation“?').answer).toBe('rascher Wertverlust des Geldes');
    expect(find(list, 'Wann wurde Marie Curie geboren?').answer).toBe('1867');
    expect(find(list, 'Wer entdeckte 1898 das Element Polonium?').answer).toBe('Marie Curie');
    expect(find(list, 'In welchem Jahr entdeckte Marie Curie das Element Polonium?').answer).toBe('1898');
  });

  it('klappt auch mit Texten aus anderen Fächern', () => {
    const list = cards('Die Fotosynthese ist ein Vorgang in grünen Pflanzen. Unter Osmose versteht man die Bewegung von Wasser durch eine Membran. Die Pflanzen welken, weil ihnen Wasser fehlt. Ein erwachsener Mensch hat rund 206 Knochen im Skelett.');
    expect(find(list, 'Was ist die Fotosynthese?').answer).toBe('ein Vorgang in grünen Pflanzen');
    expect(find(list, 'Was versteht man unter Osmose?').answer).toBe('die Bewegung von Wasser durch eine Membran');
    expect(find(list, 'Warum welken die Pflanzen?').answer).toBe('Weil ihnen Wasser fehlt');
    expect(find(list, /___ Knochen/).answer).toBe('206');
  });

  it('macht aus Arbeitsaufträgen, Fragen und Bruchstücken keine Fragen', () => {
    expect(cards('Erkläre die Ursachen der Revolution von 1789.\nWarum begann 1914 der Krieg?\nAbb. 3 und dann')).toEqual([]);
    expect(cards('')).toEqual([]);
    expect(cards('x7 k. §§ 19 lll')).toEqual([]);
  });

  it('gleicher Text ergibt immer dieselben Fragen', () => {
    expect(makeCards(SAMPLE_TEXTS[0].pages)).toEqual(revolution);
  });

  it('bleibt auch bei einem langen Kapitel schnell', () => {
    const text = SAMPLE_TEXTS.flatMap((m) => m.pages.map((p) => p.text)).join('\n\n');
    const t = performance.now();
    makeCards(Array.from({ length: 30 }, () => ({ text })));
    expect(performance.now() - t).toBeLessThan(2500);
  });
});
