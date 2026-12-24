// Vorlesen mit der Sprachausgabe des Geräts (Web Speech). Ohne KI-Dienst und ohne Kosten. Englische Wörter spricht der
// Hörmodus sonst mit der eingebauten Stimme (stimme/), das hier ist der Weg für alles andere.
// Manche Browser bieten daneben Stimmen an, die den Text an einen Server schicken (localService = false). Die werden
// nur benutzt, wenn das in den Einstellungen ausdrücklich erlaubt ist.
import type { LangCode } from './types';

/** Bevorzugte Aussprache je Sprache (erste zuerst). Latein und „andere Sprache“ kann kein Gerät vorlesen. */
const REGIONS: Partial<Record<LangCode, readonly string[]>> = {
  en: ['en-GB', 'en-US'],
  fr: ['fr-FR'],
  es: ['es-ES'],
  it: ['it-IT'],
  de: ['de-DE'],
  pt: ['pt-PT', 'pt-BR'],
  nl: ['nl-NL'],
  sv: ['sv-SE'],
  pl: ['pl-PL'],
  tr: ['tr-TR'],
  ru: ['ru-RU'],
};

export const canSpeakLang = (code: string | undefined): code is LangCode => !!code && code in REGIONS;

/** Scherzstimmen von Apple – zum Lernen ungeeignet. */
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|zarvox|trinoids|whisper|organ|jester|superstar|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley|fred|junior|kathy|ralph/i;

/** Abkürzungen aus Vokabelheften so sprechen, wie man sie liest. */
const SPOKEN: Partial<Record<LangCode, readonly (readonly [RegExp, string])[]>> = {
  en: [
    [/\bsth\.?(?=\s|$|['’,;])/gi, 'something'],
    [/\bsb\.?(?=\s|$|['’,;])/gi, 'somebody'],
  ],
  fr: [
    [/\bqn\.?(?=\s|$|[,;])/gi, 'quelqu’un'],
    [/\bqc(h)?\.?(?=\s|$|[,;])/gi, 'quelque chose'],
  ],
  de: [
    [/\betw\.?(?=\s|$|[,;])/gi, 'etwas'],
    [/\bjdn\.?(?=\s|$|[,;])/gi, 'jemanden'],
    [/\bjdm\.?(?=\s|$|[,;])/gi, 'jemandem'],
  ],
};

/** Aus dem Listeneintrag wird Sprechtext: ohne Klammern und Lautschrift, Varianten durch eine kurze Pause getrennt. */
export function speakable(text: string, code: LangCode): string {
  let t = text.replace(/\([^)]*\)|\[[^\]]*\]|\/[^/\s][^/]*[ˈˌːəɪʊɔæʃʒθðŋ][^/]*\//g, ' ');
  for (const [from, to] of SPOKEN[code] ?? []) t = t.replace(from, to);
  t = t
    .replace(/…|\.{3,}/g, ' ')
    .replace(/\s*[/;|]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .trim();
  return t || text.trim();
}

export interface VoiceWish {
  /** auch Stimmen, die über das Netz sprechen */
  online: boolean;
  /** von Hand gewählte Stimme */
  uri?: string;
}

const norm = (l: string) => l.replace('_', '-').toLowerCase();

/** Alle passenden Stimmen, beste zuerst. */
export function voicesFor(all: readonly SpeechSynthesisVoice[], code: LangCode, wish: VoiceWish): SpeechSynthesisVoice[] {
  const regions = REGIONS[code];
  if (!regions) return [];
  const score = (v: SpeechSynthesisVoice) => {
    const r = regions.findIndex((x) => norm(x) === norm(v.lang));
    return (
      (v.voiceURI === wish.uri ? 1000 : 0) +
      (v.localService ? 100 : 0) +
      (NOVELTY.test(v.name) ? -200 : 0) +
      (r >= 0 ? 40 - r * 10 : 0) +
      (/premium|enhanced|natural|siri/i.test(v.name + v.voiceURI) ? 8 : 0) +
      (v.default ? 4 : 0)
    );
  };
  return all
    .filter((v) => norm(v.lang).split('-')[0] === code && (wish.online || v.localService))
    .sort((a, b) => score(b) - score(a));
}

export type VoiceState = 'ready' | 'loading' | 'none';

export interface SpeakOptions extends VoiceWish {
  /** 1 = normal */
  rate?: number;
  volume?: number;
  onStart?(): void;
  onEnd?(): void;
  /** nichts zu hören: keine Stimme, Fehler oder keine Reaktion */
  onFail?(): void;
}

/** So lange darf die Sprachausgabe bis zum ersten Ton brauchen. Danach folgt genau ein zweiter Versuch. */
export const START_TIMEOUT = 2000;
/** So lange wird nach dem Start auf die Stimmenliste gewartet. */
export const VOICES_TIMEOUT = 2500;

export interface SpeechPort {
  synth: SpeechSynthesis;
  Utterance: typeof SpeechSynthesisUtterance;
}

const devicePort = (): SpeechPort | null =>
  typeof window !== 'undefined' && window.speechSynthesis && window.SpeechSynthesisUtterance ? { synth: window.speechSynthesis, Utterance: window.SpeechSynthesisUtterance } : null;

export class Speaker {
  private turn = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** Chrome verliert die Ereignisse, wenn niemand die Ansage festhält */
  private held: SpeechSynthesisUtterance | null = null;
  /** Die Sprachausgabe hat auf diesem Gerät nachweislich gearbeitet */
  private primed = false;
  private primedAt = -Infinity;
  private listeners = new Set<() => void>();
  private since = Date.now();

  constructor(private port: SpeechPort | null = devicePort()) {
    const s = port?.synth;
    const changed = () => this.listeners.forEach((f) => f());
    s?.addEventListener?.('voiceschanged', changed);
    if (s) setTimeout(changed, VOICES_TIMEOUT + 50); // danach gilt „keine Stimme“ statt „lädt“
  }

  get supported() {
    return !!this.port;
  }

  voices(): SpeechSynthesisVoice[] {
    return this.port?.synth.getVoices() ?? [];
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  state(code: LangCode, wish: VoiceWish): VoiceState {
    if (!this.port || !canSpeakLang(code)) return 'none';
    const all = this.voices();
    if (voicesFor(all, code, wish).length) return 'ready';
    return !all.length && Date.now() - this.since < VOICES_TIMEOUT ? 'loading' : 'none';
  }

  /**
   * Aus einer Berührung heraus aufrufen: iPhone und iPad lassen die Sprachausgabe erst dann zu. Nicht jede Berührung
   * zählt für sie – deshalb wird es wieder versucht, bis sie sich wirklich gemeldet hat.
   */
  prime() {
    const synth = this.port?.synth;
    if (this.primed || !synth || this.held || synth.speaking || synth.pending || Date.now() - this.primedAt < 700) return;
    this.primedAt = Date.now();
    const u = new this.port!.Utterance(' ');
    u.volume = 0;
    u.onstart = u.onend = () => void (this.primed = true);
    synth.resume();
    synth.speak(u);
  }

  speak(text: string, code: LangCode, o: SpeakOptions) {
    this.stop();
    const turn = this.turn;
    const fail = () => {
      if (turn !== this.turn) return;
      this.stop();
      o.onFail?.();
    };
    const port = this.port;
    if (!port || !canSpeakLang(code)) return fail();
    let tries = 0;
    const begin = () => {
      if (turn !== this.turn) return;
      const voice = voicesFor(this.voices(), code, o)[0];
      if (!voice) {
        // Die Liste kommt in manchen Browsern erst nach einem Moment
        if (this.state(code, o) === 'loading') return void this.timers.push(setTimeout(begin, 200));
        return fail();
      }
      const u = new port.Utterance(speakable(text, code));
      // Zweiter Versuch: nur die Sprache nennen. Manche Geräte führen Stimmen auf, die gar nicht geladen sind
      if (!tries) u.voice = voice;
      u.lang = voice.lang;
      u.rate = o.rate ?? 1;
      u.volume = o.volume ?? 1;
      let started = false;
      const start = () => {
        if (turn !== this.turn || started || this.held !== u) return;
        started = this.primed = true;
        o.onStart?.();
      };
      u.onstart = start;
      u.onend = () => {
        if (turn !== this.turn || this.held !== u) return;
        start();
        this.clear();
        this.held = null;
        o.onEnd?.();
      };
      const again = () => {
        if (turn !== this.turn || this.held !== u) return;
        if (started || tries++) return fail();
        this.clear();
        this.held = null;
        port.synth.cancel();
        this.timers.push(setTimeout(begin, 120));
      };
      u.onerror = again;
      this.held = u;
      this.timers.push(setTimeout(() => !started && again(), START_TIMEOUT));
      port.synth.resume();
      port.synth.speak(u);
    };
    // Chrome verschluckt eine Ansage direkt nach dem Abbrechen
    if (port.synth.speaking || port.synth.pending) {
      port.synth.cancel();
      this.timers.push(setTimeout(begin, 80));
    } else begin();
  }

  private clear() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  stop() {
    this.turn++;
    this.clear();
    if (this.held) {
      this.held = null;
      this.port?.synth.cancel();
    }
  }
}

export const speaker = new Speaker();
