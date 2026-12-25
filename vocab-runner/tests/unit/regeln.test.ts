// Fragenbildung: je ein Fall für jeden Fehler, der an echten Schultexten aufgefallen ist. Was hier steht, war einmal falsch.
import { describe, expect, it } from 'vitest';
import { coverage } from '../../src/lernen/abdeckung';
import { keepEdits, makeCards } from '../../src/lernen/fragen';
import { outline, readPage, titleOf, withoutRunning } from '../../src/lernen/gliederung';
import { analyse } from '../../src/lernen/inhalte';
import type { Card } from '../../src/lernen/material';
import { foreignTongue } from '../../src/lernen/sprache';
import { fitPlan } from '../../src/lernen/test';
import type { SubjectId } from '../../src/lernen/typen';
import { opposites, reserveSubject, siblings } from '../../src/lernen/vorrat';

const pages = (...text: string[]) => text.map((t, i) => ({ text: t, name: `Seite ${i + 1}` }));
const ask = (text: string, subject: SubjectId = 'geschichte') => makeCards(pages(text), subject);
const plain = (text: string) => analyse(pages(text)).facts.map((f) => f.plain);
const find = (list: readonly Card[], re: RegExp) => list.find((c) => re.test(c.prompt));

const INDUSTRIE = `Die Industrialisierung in England

Die Industrialisierung begann um 1770 in England. Die Ursachen der Industrialisierung waren Bevölkerungswachstum, Rohstoffe und Kapital. Die Spinning Jenny war eine Spinnmaschine von James Hargreaves. Der Bergbau lieferte Kohle für die Dampfmaschinen. Kinder arbeiteten bis zu 14 Stunden am Tag, weil die Familien das Geld brauchten.

Die Folgen

In den Städten entstanden Mietskasernen. Mietskasernen sind mehrstöckige Wohnhäuser für Arbeiterfamilien. Die Cholera breitete sich aus, weil das Trinkwasser verschmutzt war. Um ihre Lage zu verbessern, gründeten die Arbeiter Gewerkschaften. Die Eisenbahn verkürzte die Reisezeit erheblich. 1844 zerstörten die schlesischen Weber die Maschinen der Fabrikanten.`;

const NETZ = `Computernetze

Ein Netzwerk verbindet mehrere Computer miteinander. Der Router leitet Datenpakete zwischen Netzwerken weiter. Jedes Gerät im Internet hat eine IP-Adresse. Der Client fordert Daten vom Server an. Passwörter sollten mindestens 12 Zeichen lang sein, damit sie schwer zu erraten sind.
Schritte beim Aufruf einer Webseite:
1. Der Browser fragt den DNS-Server nach der IP-Adresse.
2. Der Browser schickt eine Anfrage an den Webserver.
3. Der Webserver sendet die Seite zurück.
4. Der Browser zeigt die Seite an.`;

describe('Text geht auf dem Weg zur Frage nicht verloren', () => {
  it('ein Absatz direkt vor einer Aufzählung bleibt ein Absatz', () => {
    const b = readPage(NETZ).filter((x) => x.type !== 'heading');
    expect(b.map((x) => x.type)).toEqual(['text', 'list']);
    expect(b[1].text).toBe('Schritte beim Aufruf einer Webseite');
    expect(plain(NETZ).some((t) => /Router leitet/.test(t))).toBe(true);
    const cards = ask(NETZ);
    expect(coverage(analyse(pages(NETZ)), cards).share).toBeGreaterThan(0.9);
  });
  it('Kopf- und Fußzeilen zerschneiden keinen Satz über den Seitenwechsel', () => {
    const list = pages(
      'Biologie 8 · Das Herz\nDas Herz\nDas Herz ist ein Hohlmuskel im Brustkorb. Es pumpt das Blut durch den Körper.\nEs schlägt in Ruhe etwa 70 Mal je Minute.\nDie rechte Herzhälfte pumpt das Blut in\n© Lernverlag · Seite 14',
      'Biologie 8 · Das Herz\ndie Lunge, damit es dort Sauerstoff aufnimmt.\nDie linke Herzhälfte versorgt den Körper.\nDie Herzklappen verhindern, dass Blut zurückfließt.\nDas Blut fließt immer in eine Richtung.\n© Lernverlag · Seite 15',
      'Biologie 8 · Das Herz\nArterien\nArterien sind Blutgefäße, die vom Herzen wegführen.\nVenen führen zum Herzen hin.\nKapillaren verbinden Arterien und Venen.\n© Lernverlag · Seite 16',
    );
    const text = outline(list).flatMap((s) => s.blocks.map((b) => b.text)).join(' ');
    expect(text).toContain('pumpt das Blut in die Lunge, damit');
    expect(text).not.toMatch(/Lernverlag|Biologie 8/);
    expect(analyse(list).troubles.some((t) => t.kind === 'abbruch')).toBe(false);
  });
  it('durchgezählte Überschriften sind keine Kopfzeilen, und zwei Seiten sagen noch nichts', () => {
    const chapter = (n: number) => `Abschnitt ${n}\nText eins steht hier.\nText zwei steht hier.\nText drei steht hier.\nText vier steht hier.\nText fünf steht hier.`;
    const three = pages(chapter(1), chapter(20), chapter(39));
    expect(withoutRunning(three)[1].text).toContain('Abschnitt 20');
    const two = pages('Kopf\na\nb\nc\nd\ne', 'Kopf\na\nb\nc\nd\ne');
    expect(withoutRunning(two)).toBe(two);
  });
  it('Zeittafel ohne Doppelpunkte: jede Zeile ein Ereignis', () => {
    const cards = ask('Zeittafel Weimarer Republik\n\n1918 Ausrufung der Republik durch Philipp Scheidemann\n1919 Wahl zur Nationalversammlung\n1923 Hitler-Putsch in München\n1929 Beginn der Weltwirtschaftskrise\n1933 Ernennung Hitlers zum Reichskanzler');
    expect(find(cards, /Hitler-Putsch/)?.answer).toBe('1923');
    expect(find(cards, /zuerst/)).toBeTruthy();
  });
  it('getippte Pfeile und Formeln werden verstanden', () => {
    expect(readPage('Dampfmaschine -> mehr Fabriken\nLandflucht --> Wohnungsnot')[0].entry).toMatchObject({ sign: 'pfeil', left: 'Dampfmaschine' });
    const cards = ask('Kräfte\n\nF = m · a\nv = s / t\n\nDie Kraft wird in Newton gemessen.', 'chemie');
    expect(find(cards, /Formel: F =/)?.answer).toBe('m · a');
  });
});

describe('Eindeutig und sprachlich richtig', () => {
  it('fragt nach dem Dativ nicht mit „was“', () => {
    const cards = ask('Der Augsburger Religionsfrieden von 1555 erlaubte den Fürsten, den Glauben ihrer Untertanen zu bestimmen. Der Papst verhängte den Kirchenbann. Luther übersetzte die Bibel. Der Kaiser berief den Reichstag ein. Die Bauern forderten den freien Zugang zum Wald.');
    expect(cards.some((c) => /^Was erlaubte/.test(c.prompt))).toBe(false);
  });
  it('falsche Antworten tragen den passenden Artikel', () => {
    expect(siblings('Die Erdkruste')).toEqual([]);
    expect(siblings('Der Erdkern')).toEqual(['Der Erdmantel']);
    expect(siblings('Erdkruste')).toEqual(['Erdmantel', 'Erdkern']);
    expect(siblings('Die Arterien')).toEqual(['Die Venen', 'Die Kapillaren']);
  });
  it('Maße werden nicht ins Gegenteil verkehrt, Vergleiche schon', () => {
    expect(opposites('sollten mindestens 12 Zeichen lang sein')).toEqual([]);
    expect(opposites('haben lange Wurzeln')).toEqual(['haben kurze Wurzeln']);
    expect(opposites('Arterien führen vom Herzen weg')).toEqual(['Arterien führen zum Herzen hin']);
  });
  it('mischt keine Fachbegriffe aus einem fremden Fach unter', () => {
    // Geschichte versehentlich unter Biologie abgelegt
    const cards = ask(INDUSTRIE, 'bio');
    expect(JSON.stringify(cards)).not.toMatch(/Zellteilung|Knochenbruch|Erbgut|Nährstoffe/);
    expect(reserveSubject(NETZ.repeat(2), 'bio')).toBeUndefined();
    expect(reserveSubject('Der Ablass ist ein Nachlass.', 'geschichte')).toBe('geschichte');
  });
  it('Aufzählungen: gefragt wird, was das Material nennt – nicht, was sonst noch dazugehören könnte', () => {
    const cards = ask('Die Verdauung\n\nOrgane des Körpers\n- Herz\n- Lunge\n- Leber\n\nStationen der Nahrung\n- Mund\n- Speiseröhre\n- Magen\n', 'bio');
    const list = cards.filter((c) => /Organe des Körpers/.test(c.prompt));
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) expect(c.prompt).toMatch(/^Was nennt das Material (?:nicht )?unter/);
  });
  it('„welche Strecke …“ steht nicht allein zwischen Hauptwörtern', () => {
    const cards = ask('Bewegung\n\nDie Geschwindigkeit gibt an, welche Strecke ein Körper in einer bestimmten Zeit zurücklegt. Die Kraft wird in Newton gemessen. Der Weg wird in Metern gemessen.', 'chemie');
    expect(cards.some((c) => /^welche /.test(c.answer) && c.wrong.some((w) => !/^welche /.test(w)))).toBe(false);
  });
  it('Gründe: falsche Antworten sind gebaut wie die richtige, anderes nur als Notnagel', () => {
    const cards = ask(INDUSTRIE).filter((x) => /^(?:Weil|Um) /.test(x.answer));
    expect(cards.length).toBeGreaterThanOrEqual(3);
    for (const c of cards) {
      const like = c.wrong.map((w) => w.startsWith(c.answer.split(' ')[0]));
      if (like.filter(Boolean).length >= 2) expect(like).not.toContain(false);
      else expect(c.wrong).toHaveLength(2);
    }
  });
});

describe('Abläufe', () => {
  it('fragt nummerierte Schritte nach ihrer Folge ab', () => {
    const cards = ask(NETZ).filter((c) => c.kind === 'ablauf');
    expect(find(cards, /zuerst/)?.answer).toBe('Der Browser fragt den DNS-Server nach der IP-Adresse');
    const next = find(cards, /folgt direkt auf/)!;
    expect(next.answer).toBe('Der Webserver sendet die Seite zurück');
    expect(next.wrong.some((w) => next.prompt.includes(w))).toBe(false);
  });
  it('durchgezählte Dinge ohne Ablauf haben keine Reihenfolge', () => {
    expect(ask('Der Körper\n\nWichtige Organe\n1. Herz\n2. Lunge\n3. Leber\n4. Niere\n\nDas Herz pumpt Blut.', 'bio').some((c) => c.kind === 'ablauf')).toBe(false);
  });
  it('fehlt ein Schritt, wird nicht nach „direkt danach“ gefragt', () => {
    expect(ask('Ablauf der Wahl\n1. Anmeldung\n2. Stimmabgabe\n4. Auszählung\n5. Ergebnis').some((c) => c.kind === 'ablauf')).toBe(false);
  });
});

describe('Fremde Sprachen', () => {
  const EN = 'The water cycle describes how water moves between the oceans, the atmosphere and the land. The sun heats the water in the oceans. As a result, water evaporates and rises into the air. When the air cools down, the vapour condenses and forms clouds.';
  it('erkennt sie, bildet keine Fragen daraus und sagt es', () => {
    expect(foreignTongue(EN)).toBe('Englisch');
    expect(foreignTongue('Das Wasser verdunstet und steigt als Dampf in die Luft.')).toBeNull();
    expect(foreignTongue('Le roi a perdu la guerre et le peuple est dans la rue.')).toBe('Französisch');
    expect(ask(EN, 'geo')).toEqual([]);
    expect(analyse(pages(EN)).troubles.some((t) => t.kind === 'sprache' && t.text === 'Englisch')).toBe(true);
  });
  it('ein englisches Zitat im deutschen Text stört die übrigen Fragen nicht', () => {
    const cards = ask(`${INDUSTRIE}\n\n${EN}`);
    expect(cards.length).toBeGreaterThan(10);
    expect(JSON.stringify(cards)).not.toMatch(/evaporates|vapour/);
  });
});

describe('Eigene Änderungen und Testaufbau', () => {
  it('neu gebildete Fragen achten auf Bearbeitetes, Abgewähltes und Gelöschtes', () => {
    const fresh = ask(INDUSTRIE);
    const [a, b, c] = fresh;
    const old: Card[] = [{ ...a, answer: 'Meins', edited: true }, { ...b, on: false }, { id: 'x', kind: 'eigene', level: 2, prompt: 'Eigene?', answer: 'Ja', wrong: ['Nein', 'Vielleicht'], on: true }];
    const out = keepEdits(old, fresh, new Set([c.id]));
    expect(out).toHaveLength(fresh.length);
    expect(out.find((x) => x.id === a.id)?.answer).toBe('Meins');
    expect(out.find((x) => x.id === b.id)?.on).toBe(false);
    expect(out.some((x) => x.id === c.id)).toBe(false);
    expect(out.some((x) => x.id === 'x')).toBe(true);
  });
  it('fehlende Stufen wandern zur nächsten vorhandenen, die Länge bleibt', () => {
    // schwere fehlen: mittlere rücken nach, erst danach leichte
    expect(fitPlan([3, 4, 3], [10, 10, 0])).toEqual([3, 7, 0]);
    expect(fitPlan([3, 4, 3], [10, 5, 0])).toEqual([5, 5, 0]);
    expect(fitPlan([3, 4, 3], [10, 10, 10])).toEqual([3, 4, 3]);
  });
  it('Teile eines langen Textes heißen nach der Datei', () => {
    expect(titleOf([{ text: 'der Fluss fließt.', name: 'Flüsse · Teil 1' }])).toBe('Flüsse');
  });
});
