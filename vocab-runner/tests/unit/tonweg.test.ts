// Tonweg des Hörmodus auf iPhone und iPad: Der Stummschalter darf die Stimme nicht verschlucken.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sfx } from '../../src/game/audio';
import { Carrier, silence } from '../../src/game/klang/traeger';

describe('Audiositzung', () => {
  const session = { type: 'auto' };
  beforeEach(() => {
    session.type = 'auto';
    vi.stubGlobal('navigator', { userAgent: 'test', maxTouchPoints: 0, audioSession: session });
    vi.stubGlobal('window', {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('achtet ohne Hörmodus auf den Stummschalter und spielt mit Hörmodus wie eine Musik-App', () => {
    const s = new Sfx();
    s.stayAwake(1);
    expect(session.type).toBe('ambient');
    s.setSpeech(true);
    s.stayAwake(1);
    expect(session.type).toBe('playback');
    s.setSpeech(false);
    s.stayAwake(1);
    expect(session.type).toBe('ambient');
  });
});

describe('Lautlose Trägerdatei für älteres iOS', () => {
  const made: { play: ReturnType<typeof vi.fn>; paused: boolean; loop: boolean; src: string }[] = [];
  beforeEach(() => {
    made.length = 0;
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      createElement: () => {
        const el = { paused: true, loop: false, src: '', setAttribute() {}, play: vi.fn(async () => void (el.paused = false)), pause: () => void (el.paused = true) };
        made.push(el);
        return el;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('läuft nur, wenn sie gebraucht wird, und hält mit dem Ton an', () => {
    const c = new Carrier(() => true);
    c.play();
    expect(made).toHaveLength(0);
    c.need = true;
    c.play();
    expect(c.active).toBe(true);
    expect(made[0].loop).toBe(true);
    c.stop();
    expect(c.active).toBe(false);
    c.play();
    expect(made).toHaveLength(1);
    c.need = false;
    expect(c.active).toBe(false);
  });
  it('bleibt auf anderen Geräten aus', () => {
    const c = new Carrier(() => false);
    c.need = true;
    c.play();
    expect(made).toHaveLength(0);
  });
  it('ist eine gültige WAV-Datei aus lauter Stille', () => {
    const raw = Uint8Array.from(atob(silence(0.5).split(',')[1]), (ch) => ch.charCodeAt(0));
    expect(raw).toHaveLength(44 + 4000);
    expect(String.fromCharCode(...raw.slice(0, 4), ...raw.slice(8, 12))).toBe('RIFFWAVE');
    expect(raw.slice(44).every((b) => b === 128)).toBe(true);
  });
});
