import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canSpeakLang, Speaker, speakable, START_TIMEOUT, VOICES_TIMEOUT, voicesFor, type SpeechPort } from '../../src/vocab/speech';
import { moodFor } from '../../src/game/view/moods';

const voice = (name: string, lang: string, localService = true, extra: Partial<SpeechSynthesisVoice> = {}) =>
  ({ name, lang, localService, voiceURI: name, default: false, ...extra }) as SpeechSynthesisVoice;

class Utterance {
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  rate = 1;
  volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

function fake(voices: SpeechSynthesisVoice[]) {
  const said: Utterance[] = [];
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    speak: (u: Utterance) => said.push(u),
    cancel: vi.fn(),
    resume: vi.fn(),
  };
  return { said, synth, voices, port: { synth, Utterance } as unknown as SpeechPort };
}

describe('Sprechtext', () => {
  it('lässt Klammern und Lautschrift weg und spricht Abkürzungen aus', () => {
    expect(speakable('to give sth. to sb. (coll.)', 'en')).toBe('to give something to somebody');
    expect(speakable('house /haʊs/', 'en')).toBe('house');
    expect(speakable('big / large', 'en')).toBe('big, large');
    expect(speakable('aider qn', 'fr')).toBe('aider quelqu’un');
    expect(speakable('either … or', 'en')).toBe('either or');
  });
  it('verändert normale Wörter nicht und wird nie leer', () => {
    for (const w of ['knowledge', 'to forget', 'l’école', 'sbarco', '(to)']) expect(speakable(w, 'en')).toBe(w);
  });
});

describe('Stimmwahl', () => {
  const all = [voice('Online Natural', 'en-GB', false), voice('Zarvox', 'en-US'), voice('Samantha', 'en-US'), voice('Daniel', 'en_GB'), voice('Thomas', 'fr-FR')];
  it('nimmt ohne Erlaubnis nur Stimmen auf dem Gerät, keine Scherzstimmen zuerst, britisch vor amerikanisch', () => {
    const got = voicesFor(all, 'en', { online: false }).map((v) => v.name);
    expect(got).toEqual(['Daniel', 'Samantha', 'Zarvox']);
  });
  it('bevorzugt die von Hand gewählte Stimme', () => {
    expect(voicesFor(all, 'en', { online: false, uri: 'Samantha' })[0].name).toBe('Samantha');
  });
  it('kennt kein Latein', () => {
    expect(canSpeakLang('la')).toBe(false);
    expect(voicesFor(all, 'la', { online: true })).toEqual([]);
  });
});

describe('Sprecher', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('meldet Start und Ende', () => {
    const f = fake([voice('Daniel', 'en-GB')]);
    const calls: string[] = [];
    new Speaker(f.port).speak('to jump', 'en', { online: false, onStart: () => calls.push('start'), onEnd: () => calls.push('end'), onFail: () => calls.push('fail') });
    expect(f.said[0].text).toBe('to jump');
    expect(f.said[0].lang).toBe('en-GB');
    f.said[0].onstart!();
    f.said[0].onend!();
    vi.advanceTimersByTime(START_TIMEOUT * 2);
    expect(calls).toEqual(['start', 'end']);
  });

  it('meldet Fehlschlag, wenn nichts passiert', () => {
    const f = fake([voice('Daniel', 'en-GB')]);
    const fail = vi.fn();
    new Speaker(f.port).speak('cat', 'en', { online: false, onFail: fail });
    vi.advanceTimersByTime(START_TIMEOUT + 200);
    expect(fail).not.toHaveBeenCalled();
    expect(f.said).toHaveLength(2); // zweiter Versuch, diesmal ohne bestimmte Stimme
    expect(f.said[1].voice).toBeNull();
    expect(f.said[1].lang).toBe('en-GB');
    vi.advanceTimersByTime(START_TIMEOUT + 10);
    expect(fail).toHaveBeenCalledTimes(1);
  });

  it('der zweite Versuch gilt, verspätete Meldungen des ersten nicht', () => {
    const f = fake([voice('Daniel', 'en-GB')]);
    const calls: string[] = [];
    new Speaker(f.port).speak('cat', 'en', { online: false, onStart: () => calls.push('start'), onEnd: () => calls.push('end'), onFail: () => calls.push('fail') });
    f.said[0].onerror!();
    vi.advanceTimersByTime(150);
    f.said[0].onend!();
    expect(calls).toEqual([]);
    f.said[1].onstart!();
    f.said[1].onend!();
    vi.advanceTimersByTime(START_TIMEOUT * 3);
    expect(calls).toEqual(['start', 'end']);
  });

  it('wärmt bei jeder Berührung neu vor, bis sich die Sprachausgabe gemeldet hat', () => {
    const f = fake([voice('Daniel', 'en-GB')]);
    const s = new Speaker(f.port);
    s.prime();
    s.prime(); // dieselbe Berührung (touchend und click)
    expect(f.said).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    s.prime();
    expect(f.said).toHaveLength(2);
    f.said[1].onend!();
    vi.advanceTimersByTime(1000);
    s.prime();
    expect(f.said).toHaveLength(2);
  });

  it('wartet auf eine späte Stimmenliste', () => {
    const f = fake([]);
    const fail = vi.fn();
    new Speaker(f.port).speak('cat', 'en', { online: false, onFail: fail });
    vi.advanceTimersByTime(400);
    f.voices.push(voice('Daniel', 'en-GB'));
    vi.advanceTimersByTime(300);
    expect(f.said).toHaveLength(1);
    expect(fail).not.toHaveBeenCalled();
  });

  it('gibt ohne passende Stimme auf', () => {
    const f = fake([voice('Cloud', 'en-GB', false)]);
    const s = new Speaker(f.port);
    const fail = vi.fn();
    s.speak('cat', 'en', { online: false, onFail: fail });
    vi.advanceTimersByTime(VOICES_TIMEOUT + 500);
    expect(fail).toHaveBeenCalledTimes(1);
    expect(f.said).toHaveLength(0);
  });

  it('eine abgebrochene Ansage meldet nichts mehr', () => {
    const f = fake([voice('Daniel', 'en-GB')]);
    const s = new Speaker(f.port);
    const old = vi.fn();
    s.speak('one', 'en', { online: false, onEnd: old, onFail: old });
    s.stop();
    f.said[0].onend!();
    f.said[0].onerror!();
    vi.advanceTimersByTime(START_TIMEOUT * 2);
    expect(old).not.toHaveBeenCalled();
    expect(f.synth.cancel).toHaveBeenCalled();
  });
});

describe('Licht nach Uhrzeit', () => {
  it('wählt Morgen, Tag, Abend und Nacht – oder die feste Wahl', () => {
    expect([4, 5, 9, 10, 16, 17, 20, 21, 0].map((h) => moodFor('auto', h))).toEqual([2, 3, 3, 0, 0, 1, 1, 2, 2]);
    expect(moodFor('night', 12)).toBe(2);
    expect(moodFor('day', 23)).toBe(0);
  });
});
