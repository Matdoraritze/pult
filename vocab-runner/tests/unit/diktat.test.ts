import { afterEach, describe, expect, it, vi } from 'vitest';
import { canDictate, joinSpoken, listen, troubleText } from '../../src/ui/diktat';

afterEach(() => vi.unstubAllGlobals());

describe('Gesprochenes in den Text einfügen', () => {
  it('hängt mit genau einem Leerzeichen an und lässt Geschriebenes unverändert', () => {
    expect(joinSpoken('Die Zelle ', ' hat einen Kern ')).toBe('Die Zelle hat einen Kern');
    expect(joinSpoken('Die Zelle', '')).toBe('Die Zelle');
    expect(joinSpoken('Die Zelle ', '   ')).toBe('Die Zelle ');
  });
  it('beginnt einen neuen Satz groß', () => {
    expect(joinSpoken('', 'der Kern steuert')).toBe('Der Kern steuert');
    expect(joinSpoken('Das stimmt.', 'er steuert')).toBe('Das stimmt. Er steuert');
  });
});

describe('Spracherkennung des Browsers', () => {
  it('fehlt sie, sagt die App es und startet nichts', () => {
    expect(canDictate()).toBe(false);
    expect(listen({ onText: () => {}, onEnd: () => {} })).toBeNull();
    vi.stubGlobal('window', {});
    expect(canDictate()).toBe(false);
  });

  const fake = (start: () => void = () => {}) => {
    const made: { onresult: (e: unknown) => void; onerror: (e: unknown) => void; onend: () => void; lang: string }[] = [];
    class Fake {
      lang = '';
      onresult = () => {};
      onerror = () => {};
      onend = () => {};
      constructor() {
        made.push(this);
      }
      start = start;
      stop() {
        this.onend();
      }
    }
    vi.stubGlobal('window', { webkitSpeechRecognition: Fake });
    return made;
  };
  const part = (transcript: string, isFinal: boolean) => Object.assign([{ transcript }], { isFinal });

  it('trennt Feststehendes von Vorläufigem und endet genau einmal', () => {
    const made = fake();
    const onText = vi.fn();
    const onEnd = vi.fn();
    const run = listen({ onText, onEnd });
    expect(made[0].lang).toBe('de-DE');
    made[0].onresult({ resultIndex: 1, results: [part('der Kern', true), part(' steuert ', true), part('die', false)] });
    expect(onText).toHaveBeenLastCalledWith('der Kern steuert', 'die');
    run?.stop();
    made[0].onend();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith('');
  });

  it('erklärt Fehler und verweist aufs Schreiben', () => {
    const made = fake();
    const onEnd = vi.fn();
    listen({ onText: () => {}, onEnd });
    made[0].onerror({ error: 'not-allowed' });
    made[0].onend();
    expect(onEnd.mock.calls[0][0]).toMatch(/Mikrofon nicht benutzen/);
    for (const code of ['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported', 'no-speech', 'irgendwas']) expect(troubleText(code), code).toMatch(/schreib/i);
    expect(troubleText('aborted')).toBe('');
  });

  it('lässt sich die Erkennung nicht starten, endet sie sofort mit einem Hinweis', () => {
    fake(() => {
      throw new Error('InvalidStateError');
    });
    const onEnd = vi.fn();
    listen({ onText: () => {}, onEnd });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0][0]).toMatch(/nicht geklappt/);
  });
});
