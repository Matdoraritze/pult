// Worttrennung auf Toren und Fragekarte: Schulwortschatz, wie er im Wörterbuch getrennt wird.
import { describe, expect, it } from 'vitest';
import { hyphenPoint, softHyphens } from '../../src/game/view/silben';

const cut = (word: string, lang?: string) => {
  const i = hyphenPoint(word, lang);
  return i < 0 ? word : `${word.slice(0, i)}-${word.slice(i)}`;
};
/** „Rück-fahrt“ → prüft genau diese Trennung. */
const expectCuts = (list: string, lang: string) => {
  for (const want of list.trim().split(/\s+/)) expect(cut(want.replace('-', ''), lang)).toBe(want);
};

describe('Worttrennung', () => {
  it('trennt zusammengesetzte Wörter an der Fuge', () => {
    expectCuts(
      `Rückfahr-karte Heraus-forderung Haus-aufgabe Kranken-haus Kühl-schrank Flug-hafen Bahn-steig Regen-schirm Schreib-tisch
       Klassen-zimmer Straßen-bahn Halte-stelle Abend-essen Früh-stück Geburts-tag Einkaufs-zentrum Aussichts-punkt
       Personal-ausweis Jugend-herberge Wasch-maschine Geschirr-spüler Staub-sauger Vokabel-trainer Recht-schreibung
       Natur-katastrophe Sonnen-aufgang Bürger-meister Eich-hörnchen`,
      'de',
    );
  });

  it('trennt andere Wörter zwischen zwei Sprechsilben', () => {
    expectCuts(
      `Schmet-terling Gesell-schaft Wissen-schaft Freund-schaft Krank-heit Möglich-keit Verspä-tung Entwick-lung Erfah-rung
       Bedeu-tung Biblio-thek Kartof-fel Gewit-ter ver-stehen ent-täuscht über-rascht wahr-scheinlich glücklicher-weise`,
      'de',
    );
  });

  it('kennt die Regeln anderer Sprachen', () => {
    expectCuts(
      `neighbour-hood develop-ment friend-ship class-room comfort-able swim-ming govern-ment news-paper straw-berry fairy-tale round-about
       univer-sity commu-nity opportu-nity danger-ous stomach-ache there-fore some-where com-pletely restau-rant pre-scribed kitch-enette`,
      'en',
    );
    expectCuts('biblio-thèque mon-tagne cham-pignon ordi-nateur', 'fr');
    expectCuts('desa-rrollo biblio-teca gui-tarra', 'es');
    expectCuts('fami-glia mon-tagna', 'it');
  });

  it('lässt kurze Wörter und alles andere ganz', () => {
    for (const w of ['Haus', 'Bahnhof', 'Zwiebel', 'Strumpf', 'E-Mail-Adresse', '12345678', 'xxxxxxxxxx', '']) expect(cut(w)).toBe(w);
  });

  it('beachtet Satzzeichen und Apostrophe', () => {
    expect(cut('Entschuldigung!')).toBe(`${cut('Entschuldigung')}!`);
    expect(cut('(Rückfahrkarte)')).toBe('(Rückfahr-karte)');
    expect(cut('l’anniversaire', 'fr')).toBe(`l’${cut('anniversaire', 'fr')}`);
  });

  it('setzt in Listen nur in sehr langen Wörtern weiche Trennstriche', () => {
    expect(softHyphens('die Geschwindigkeitsbegrenzung auf der Autobahn')).toBe('die Geschwindig\u00adkeitsbegrenzung auf der Autobahn');
    for (const t of ['Leuchtturm', 'sich auf etwas freuen', 'to look forward to']) expect(softHyphens(t)).toBe(t);
  });

  it('beide Teile behalten drei Buchstaben und einen Vokal, Lautgruppen bleiben zusammen', () => {
    const words = 'Entschuldigung Straßenverkehrsordnung Krankenversicherung Rechtsanwältin Weihnachtsgeschenk Deutschlehrerin Waschbecken Fußballmannschaft Taschenrechner Tischdecke bestellen Gespräche abschreiben Büchergeschäft';
    for (const w of words.split(' ')) {
      const i = hyphenPoint(w);
      expect(i, w).toBeGreaterThanOrEqual(3);
      const [a, b] = [w.slice(0, i).toLowerCase(), w.slice(i).toLowerCase()];
      expect(b.length, w).toBeGreaterThanOrEqual(3);
      for (const part of [a, b]) expect(part, w).toMatch(/[aeiouäöüy]/);
      expect(/s$/.test(a) && b.startsWith('ch'), cut(w)).toBe(false);
      expect(['ch', 'ck', 'ph', 'qu'], cut(w)).not.toContain(a.slice(-1) + b[0]);
    }
  });
});
