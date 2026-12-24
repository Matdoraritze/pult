// Hörmodus: ein Wort vorlesen – mit der Stimme, die am sichersten zu hören ist.
//
// Englisch: die eingebaute Stimme. Ihre Aufnahmen laufen über denselben Weg wie Musik und Münzen: Hört man das Spiel,
// hört man auch das Wort. Fehlt ein Wort darin, spricht das Gerät. Andere Sprachen spricht immer das Gerät.
// Bleibt am Ende beides stumm, meldet onFail das, und das Wort steht auf der Karte.
import type { Sfx } from '../game/audio';
import { canSpeakLang, speaker } from './speech';
import { Bank, type Spoken } from './stimme/bank';
import { stretch, trimmed } from './stimme/dehnen';
import type { LangCode, Settings } from './types';

/** So viel langsamer spricht „Langsam“ */
const SLOW = 1.55;
/** So lange darf eine Aufnahme aus dem Netz brauchen, bevor das Gerät einspringt. */
export const LOAD_TIMEOUT = 2500;

const bank = new Bank(() => import('./stimme/dateien').then((m) => m.english));

/** Klangausgabe des Spiels; die App setzt sie, sobald die Bühne geladen ist. */
let out: Sfx | null = null;
export const setVoiceOut = (sfx: Sfx | null) => void (out = sfx);

export type VoicePrefs = Pick<Settings, 'builtin' | 'onlineVoices' | 'voices' | 'volume'>;

export const usesBuiltin = (code: LangCode, s: Pick<Settings, 'builtin'>) => code === 'en' && s.builtin;

/** Warum wäre (noch) nichts zu hören? */
export type Obstacle = 'language' | 'browser' | 'voice' | null;
export function obstacle(code: LangCode, s: VoicePrefs): Obstacle {
  if (!canSpeakLang(code)) return 'language';
  if (usesBuiltin(code, s)) return null;
  if (!speaker.supported) return 'browser';
  return speaker.state(code, { online: s.onlineVoices }) === 'none' ? 'voice' : null;
}

export interface HearOptions {
  slow?: boolean;
  onStart?(): void;
  onEnd?(): void;
  onFail?(): void;
}

let turn = 0;
/** zuletzt gesprochene Aufnahmen: „noch einmal“ und „langsam“ kommen ohne Wartezeit */
const recent = new Map<string, { buffer: AudioBuffer; pause: number }[]>();

async function clips(sfx: Sfx, spoken: Spoken) {
  const id = spoken.parts.map((p) => p.key).join('|');
  let c = recent.get(id);
  if (!c) {
    const data = await bank.load(spoken);
    const buffers = await Promise.all(data.map((d) => sfx.decode(d)));
    // MP3 beginnt und endet mit etwas Stille: abschneiden, damit Wortfolgen zusammenhängen
    c = buffers.map((b, i) => ({ buffer: sfx.blank(trimmed(b.getChannelData(0), b.sampleRate), b.sampleRate), pause: spoken.parts[i].pause }));
    if (recent.size >= 12) recent.delete(recent.keys().next().value!);
    recent.set(id, c);
  }
  return c;
}

const within = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('dauert zu lange')), ms);
    p.then(ok, no).finally(() => clearTimeout(t));
  });

/** Vorlesen. Eine neue Ansage löst die alte ab. */
export function readAloud(text: string, code: LangCode, s: VoicePrefs, o: HearOptions = {}) {
  silence();
  const mine = turn;
  const live = (fn?: () => void) => () => mine === turn && fn?.();
  const sfx = out;
  // Noch in der Berührung: Ton wecken. Danach dürfen Laden und Lesen dauern
  sfx?.stayAwake(5);

  const device = (onFail: () => void) =>
    speaker.speak(text, code, {
      online: s.onlineVoices,
      uri: s.voices[code],
      rate: o.slow ? 0.6 : 0.95,
      volume: s.volume,
      onStart: () => {
        sfx?.stayAwake(6);
        sfx?.speaking();
        o.onStart?.();
      },
      onEnd: live(o.onEnd),
      onFail,
    });

  const fail = live(o.onFail);
  if (!usesBuiltin(code, s) || !sfx) return device(fail);

  const recorded = async (spoken: Spoken) => {
    let list = await within(clips(sfx, spoken), LOAD_TIMEOUT);
    if (mine !== turn) return;
    if (o.slow)
      list = list.map(({ buffer, pause }) => ({ buffer: sfx.blank(stretch(buffer.getChannelData(0), buffer.sampleRate, SLOW), buffer.sampleRate), pause: pause * SLOW }));
    sfx.say(list, { onStart: live(o.onStart), onEnd: live(o.onEnd), onFail: fail });
  };

  void (async () => {
    let spoken: Spoken | null = null;
    try {
      spoken = await within(bank.find(text), LOAD_TIMEOUT);
      if (mine !== turn) return;
      // Ganze Sätze klingen vom Gerät flüssiger als Wort für Wort
      if (spoken && (spoken.whole || spoken.parts.length <= 3)) return await recorded(spoken);
    } catch {
      spoken = null; // kein Netz: das Gerät spricht
    }
    if (mine !== turn) return;
    const rest = spoken;
    device(() => {
      if (mine !== turn) return;
      if (rest) void recorded(rest).catch(fail);
      else fail();
    });
  })();
}

export function silence() {
  turn++;
  speaker.stop();
  out?.stopSpeaking();
}

/** Aufnahmen einer Liste vorab laden, damit das Wort sofort kommt und auch ohne Netz da ist. */
export const prepareVoice = (texts: readonly string[]) => bank.prefetch(texts).catch(() => 0);
