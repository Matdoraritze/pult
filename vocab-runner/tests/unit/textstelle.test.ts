import { describe, expect, it } from 'vitest';
import { makeCards, topicsOf } from '../../src/lernen/fragen';
import type { Card, Material, Page } from '../../src/lernen/material';
import { materialSources } from '../../src/lernen/runde';
import { hasPassage, passageOf } from '../../src/lernen/textstelle';

const page = (text: string, name = 'Seite 1'): Page => ({ id: name, name, text, source: 'pdf' });
const card = (c: Partial<Card>): Card => ({ id: 'c1', kind: 'aussage', level: 1, prompt: 'Frage?', answer: 'Antwort', wrong: ['a', 'b'], on: true, ...c });
const material = (pages: Page[], cards: Card[] = [card({})]): Material => ({ id: 'mabc', name: 'Test', subject: 'geschichte', pages, cards, createdAt: 0, updatedAt: 0 });
const only = (m: Material) => (id: string) => (id === m.id ? m : null);
const cut = (p: ReturnType<typeof passageOf>) => (p?.range ? p.page.text.slice(...p.range) : null);
const ID = 'm:mabc:c1';

describe('Textstelle im eigenen Material', () => {
  it('findet den Satz trotz Zeilenumbruch und Trennstrich', () => {
    const m = material([page('Vorwort.\nDie Dampfmaschine verän-\nderte die Arbeit in den Fabriken grundlegend.\nDanach kam die Eisenbahn.')]);
    const p = passageOf({ entryId: ID, source: 'Die Dampfmaschine veränderte die Arbeit in den Fabriken grundlegend.' }, only(m));
    expect(p?.exact).toBe(true);
    expect(cut(p)).toBe('Die Dampfmaschine verän-\nderte die Arbeit in den Fabriken grundlegend.');
  });

  it('nimmt die gemerkte Seite, auch wenn derselbe Satz woanders noch einmal steht', () => {
    const text = 'Der Blutkreislauf versorgt alle Organe mit Sauerstoff.';
    const m = material([page(text, 'Seite 1'), page(`Zusammenfassung: ${text}`, 'Seite 2')], [card({ source: text, page: 1 })]);
    expect(passageOf({ entryId: ID }, only(m))?.page.name).toBe('Seite 2');
  });

  it('sucht auf den anderen Seiten weiter, wenn der Satz nicht auf der gemerkten steht', () => {
    const m = material([page('Ganz anderer Text ohne Bezug.', 'Seite 1'), page('Napoleon wurde 1804 zum Kaiser gekrönt.', 'Seite 2')], [card({ source: 'Napoleon wurde 1804 zum Kaiser gekrönt.', page: 0 })]);
    const p = passageOf({ entryId: ID }, only(m));
    expect(p?.page.name).toBe('Seite 2');
    expect(p?.exact).toBe(true);
  });

  it('nennt eine ungefähre Stelle auch so und rät nicht, wenn nichts passt', () => {
    const m = material([page('Einleitung ohne Bezug.\nBundeskanzler Bismarck gründete 1871 das Deutsche Reich.\nSchluss.')]);
    const near = passageOf({ entryId: ID, source: 'Er gründete 1871 das Deutsche Reich als Bundeskanzler.' }, only(m));
    expect(near?.exact).toBe(false);
    expect(cut(near)).toBe('Bundeskanzler Bismarck gründete 1871 das Deutsche Reich.');
    const none = passageOf({ entryId: ID, source: 'Die Photosynthese findet in den Chloroplasten statt.' }, only(m));
    expect(none).toMatchObject({ range: null, exact: false });
  });

  it('bietet nichts an, wenn Material, Text oder Satz fehlen', () => {
    const m = material([page('Ein Satz, der lang genug ist.')]);
    expect(hasPassage({ entryId: ID, source: 'Ein Satz, der lang genug ist.' }, only(m))).toBe(true);
    expect(hasPassage({ entryId: ID }, only(m))).toBe(false);
    expect(hasPassage({ entryId: ID, source: 'Ein Satz.' }, () => null)).toBe(false);
    expect(hasPassage({ entryId: ID, source: 'Ein Satz.' }, only(material([])))).toBe(false);
    expect(hasPassage({ entryId: 'bio:zelle:1', topic: 'bio.zelle', source: 'x' }, only(m))).toBe(false);
  });

  it('erkennt offene Fragen und Fragen, deren Karte neu erstellt wurde', () => {
    const m = material([page('Die Alpen entstanden durch die Kollision zweier Platten.')], [card({ id: 'neu', source: 'Die Alpen entstanden durch die Kollision zweier Platten.' })]);
    expect(passageOf({ entryId: 'offen:m:mabc:neu' }, only(m))?.exact).toBe(true);
    // die Karte „alt“ gibt es nicht mehr, der gemerkte Satz schon
    expect(passageOf({ entryId: 'm:mabc:alt', source: 'Die Alpen entstanden durch die Kollision zweier Platten.' }, only(m))?.exact).toBe(true);
  });

  it('findet zu jeder Frage aus einem ganzen Text eine Stelle', () => {
    const pages = [
      page('Die Industrialisierung\nDie Industrialisierung begann um 1760 in England. James Watt verbesserte 1769 die Dampf-\nmaschine. Die Dampfmaschine ist eine Maschine, die Wasserdampf in Bewegung umwandelt.\n\nFolgen\n• Viele Menschen zogen in die Städte, weil es dort Arbeit gab.\n• Kinderarbeit war weit verbreitet.\nDie Eisenbahn verkürzte die Reisezeiten erheblich. Friedrich Engels beschrieb 1845 die Lage der arbeitenden Klasse in England.', 'Seite 1'),
    ];
    const m: Material = { ...material(pages, makeCards(pages, 'geschichte')), topics: topicsOf(pages) };
    const tasks = materialSources(m).flatMap((s) => s.tasks ?? []).filter((t) => t.source);
    expect(tasks.length).toBeGreaterThan(4);
    for (const t of tasks) {
      const p = passageOf({ entryId: t.id, topic: t.topic, source: t.source, explain: t.explain }, only(m));
      expect(p?.range, `${t.prompt} ← ${t.source}`).toBeTruthy();
    }
  });
});
