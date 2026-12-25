import { describe, expect, it } from 'vitest';
import { highlight, keyTerms, matchTerms, termOf, typos } from '../../src/lernen/begriffe';
import { LEFT_OUT, explain, knowledgeOf } from '../../src/lernen/erklaeren';
import { loadTasks } from '../../src/lernen/faecher';
import type { SubjectId, Task } from '../../src/lernen/typen';
import type { VocabList } from '../../src/vocab/types';

const knowledge = async (s: SubjectId) => knowledgeOf(s, await loadTasks(s));
const asked = (t: Task, subject: SubjectId, chosen = t.wrong[0]) => ({ prompt: t.prompt, correctAnswer: t.answer, chosen, caption: t.caption, explain: t.explain, source: t.source, topic: t.topic, subject, level: t.level });

describe('Erklärungen nach Fehlern', () => {
  it('jede eingebaute Aufgabe hat eine Begründung, und sie steht so in den Aufgaben', async () => {
    for (const s of ['bio', 'chemie', 'geo'] as const) {
      const k = await knowledge(s);
      for (const t of k.tasks) {
        const e = explain(asked(t, s), k);
        expect(e.why, t.id).toBeTruthy();
        expect(e.why!.replace(/[.]$/, ''), t.id).toContain(t.explain!.replace(/[.]$/, ''));
      }
    }
  });

  it('sagt, was die gewählte Antwort eigentlich bedeutet – nur mit Wissen aus denselben Aufgaben', async () => {
    const k = await knowledge('bio');
    const t = k.tasks.find((x) => x.answer === 'Mitochondrium' && termOf(x))!;
    const e = explain(asked(t, 'bio', 'Chloroplast'), k);
    const other = k.tasks.find((x) => x.answer === 'Chloroplast' && termOf(x))!;
    expect(e.chosen).toContain('Chloroplast');
    expect(e.chosen).toContain(other.prompt);
    expect(e.hook).toBeTruthy();
    expect(e.gap).toBeNull();
  });

  it('erfindet nichts: Unbekannte Antworten werden offen als Lücke benannt', async () => {
    const k = await knowledge('bio');
    const t = k.tasks[0];
    const e = explain(asked(t, 'bio', 'Quatschbegriff'), k);
    expect(e.chosen).toBeNull();
    expect(e.gap).toContain('geht aus dem Material nicht hervor');
    const bare = explain({ prompt: 'Frage', correctAnswer: 'Antwort', chosen: 'Etwas', subject: 'geschichte' }, { subject: 'geschichte', tasks: [] });
    expect(bare).toMatchObject({ why: null, chosen: null, simple: null, gap: 'Das Material enthält dazu keine ausreichende Erklärung.' });
  });

  it('Wiederholt der Satz nur die Lösung, wird auch das gesagt', () => {
    const e = explain({ prompt: 'Hauptstadt von Frankreich', correctAnswer: 'Paris', chosen: '', explain: 'Paris ist die Hauptstadt von Frankreich.', subject: 'geo' }, { subject: 'geo', tasks: [] });
    expect(e.thin).toBe(true);
    expect(e.gap).toBe('Mehr als diese Aussage steht dazu nicht im Material.');
  });

  it('Vokabeln: Bedeutung des gewählten Worts und Gegenüberstellung aus der eigenen Liste', () => {
    const entry = (id: string, term: string, translation: string) => ({ id, term, translation, createdAt: 0 });
    const list: VocabList = { id: 'l', name: 'Test', sourceLang: 'en', targetLang: 'de', createdAt: 0, updatedAt: 0, entries: [entry('1', 'to borrow', 'ausleihen'), entry('2', 'to forget', 'vergessen'), entry('3', 'friendship', 'Freundschaft')] };
    const k = knowledgeOf('vokabeln', [], list);
    const e = explain({ prompt: 'to borrow', correctAnswer: 'ausleihen', chosen: 'vergessen', asked: 'term', subject: 'vokabeln', listId: 'l' }, k);
    expect(e.chosen).toBe('„vergessen“ heißt auf Englisch „to forget“.');
    expect(e.hook).toBe('Nebeneinander: to borrow = ausleihen, to forget = vergessen.');
    expect(e.gap).toContain('nur das Wortpaar');
    expect(explain({ prompt: 'friend', correctAnswer: 'Freund', chosen: '', asked: 'term', listId: 'l' }, k).hook).toContain('klingen ähnlich');
  });

  it('Mathe: um wie viel das Ergebnis danebenlag', async () => {
    const k = { subject: 'mathe' as const, tasks: [] };
    expect(explain({ prompt: '12 + 7', correctAnswer: '19', chosen: '17', explain: '12 + 7 = 19.' }, k).chosen).toBe('Dein Ergebnis ist um 2 zu klein.');
    expect(explain({ prompt: '1/2 + 1/4', correctAnswer: '3/4', chosen: '2/6' }, k).chosen).toContain('kleiner');
  });
});

describe('Nicht angekreuzte Aussagen', () => {
  it('werden begründet, aber nicht wie eine falsche Antwort behandelt', async () => {
    const k = await knowledge('bio');
    const e = explain(asked(k.tasks[0], 'bio', LEFT_OUT), k);
    expect(e.why).toBeTruthy();
    expect(e.chosen).toBeNull();
    expect(JSON.stringify(e)).not.toContain(LEFT_OUT);
  });
});

describe('Schlüsselbegriffe', () => {
  it('nimmt Hauptwörter, Jahreszahlen und Formeln, nicht die Wörter der Frage', () => {
    const terms = keyTerms('Pflanzen bauen mit Licht aus Wasser und CO₂ Traubenzucker auf.', 'Was machen Pflanzen bei der Fotosynthese?');
    expect(terms).toEqual(expect.arrayContaining(['Licht', 'Wasser', 'Traubenzucker']));
    expect(terms).not.toContain('Pflanzen');
  });

  it('erkennt Beugungen, Zusammensetzungen und einzelne Tippfehler', () => {
    const m = matchTerms('Durch das Sonnenlicht entstehen Traubenzuker und dabei wird Wassers verbraucht', ['Licht', 'Wasser', 'Traubenzucker', 'Kohlenstoffdioxid']);
    expect(m.found).toEqual(['Licht', 'Wasser', 'Traubenzucker']);
    expect(m.missing).toEqual(['Kohlenstoffdioxid']);
  });

  it('eine leere Antwort findet nichts, eine Jahreszahl muss genau stimmen', () => {
    expect(matchTerms('', ['Licht']).found).toEqual([]);
    expect(matchTerms('Das war 1798', ['1789']).found).toEqual([]);
    expect(matchTerms('Das war 1789.', ['1789']).found).toEqual(['1789']);
  });

  it('hebt nur hervor und verändert den Text nicht', () => {
    const text = 'Im Zellkern liegt die DNA (das Erbgut).';
    const parts = highlight(text, ['Zellkern', 'Erbgut']);
    expect(parts.map((p) => p.text).join('')).toBe(text);
    expect(parts.filter((p) => p.on).map((p) => p.text)).toEqual(['Zellkern', 'Erbgut']);
  });

  it('zählt Tippfehler, vertauschte Nachbarn einmal', () => {
    expect([typos('zelle', 'zelle'), typos('zelle', 'zele'), typos('zelle', 'zlele'), typos('zelle', 'kern', 2)]).toEqual([0, 1, 1, 3]);
  });
});
