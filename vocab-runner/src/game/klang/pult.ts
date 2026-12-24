// Das Mischpult. Jeder Klang läuft über einen von vier Bussen; Effekte und Musik teilen sich zwei Räume (Straße und
// Tunnel), am Ende sitzt ein Begrenzer. Das Pult zählt außerdem Stimmen: Häufige Klänge haben Mindestabstände und eine
// Höchstzahl, damit sich nichts zu Lärm auftürmt.
import { zone, type Instrument } from './bank';
import type { SoundStore } from './vorrat';

export type Bus = 'fx' | 'music' | 'ui';

export interface PlayOptions {
  gain?: number;
  /** Abspielgeschwindigkeit (= Tonhöhe) */
  rate?: number;
  /** −1 links … 1 rechts */
  pan?: number;
  /** Zeitpunkt in der Zeit des AudioContext (Vorgabe: sofort) */
  at?: number;
  /** Beginn innerhalb des Klangs (Sekunden) */
  offset?: number;
  /** Anteil, der in den Raum geht */
  room?: number;
  bus?: Bus;
}

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  start: number;
  end: number;
}

/** Mindestabstand (Sekunden) und Höchstzahl gleichzeitiger Stimmen je Klangfamilie */
const RULES: Record<string, readonly [gap: number, max: number]> = {
  coin: [0.045, 5],
  coinPull: [0.06, 4],
  jump: [0.12, 2],
  land: [0.1, 2],
  lane: [0.08, 2],
  slide: [0.15, 1],
  step: [0.09, 3],
  whoosh: [0.12, 2],
  air: [0.2, 2],
  shimmer: [0.15, 2],
  bump: [0.2, 2],
  crash: [0.4, 1],
  glass: [0.3, 1],
  boom: [0.3, 2],
  firework: [0.12, 4],
  tap: [0.05, 2],
};

/**
 * Der Begrenzer des Browsers hebt von sich aus an („Make-up“, laut Norm hoch 0,6). Das wird hier zurückgenommen, damit
 * leise Klänge genau so laut bleiben, wie sie in der Klangbank abgestimmt sind.
 */
const LIMIT = { threshold: -6, ratio: 12 };
const MAKEUP = 10 ** (((LIMIT.threshold * (1 - 1 / LIMIT.ratio)) * 0.6) / 20);
/** Hinter dem Begrenzer: volle Spitzen landen knapp unter der Vollaussteuerung */
const OUTPUT = 1.6;
/** Stimme des Hörmodus: deutlich über Musik und Spielklängen */
const VOICE_LEVEL = 1.25;

const family = (key: string) => key.replace(/\d+$/, '');

export class Desk {
  /** Gesamtlautstärke */
  private master: GainNode;
  /** alles aus der Spielwelt – verstummt bei Pause, die Oberfläche bleibt hörbar */
  private world: GainNode;
  private fx: GainNode;
  private ui: GainNode;
  private voice: GainNode;
  private fxWet: GainNode;
  private music: GainNode;
  private musicWet: GainNode;
  private musicLow: BiquadFilterNode;
  private musicWetLow: BiquadFilterNode;
  private duckGain: GainNode;
  private musicLevel: GainNode;
  private wetLevel: GainNode;
  private rooms: { street: GainNode; tube: GainNode };
  private roomOf: Partial<Record<'street' | 'tube', ConvolverNode>> = {};
  private voices = new Map<string, Voice[]>();
  private last = new Map<string, number>();
  private score: Voice[] = [];
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();

  constructor(
    readonly ctx: BaseAudioContext,
    private store: SoundStore,
    /** ohne Hall (schwache Geräte) */
    private dry = false,
  ) {
    const g = (v = 1) => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    const low = () => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 18000;
      f.Q.value = 0.5;
      return f;
    };
    this.master = g(0);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = LIMIT.threshold;
    lim.knee.value = 0;
    lim.ratio.value = LIMIT.ratio;
    lim.attack.value = 0.002;
    lim.release.value = 0.14;
    const after = g(MAKEUP * OUTPUT);
    this.master.connect(lim).connect(after).connect(ctx.destination);

    this.world = g();
    this.ui = g();
    this.world.connect(this.master);
    this.ui.connect(this.master);
    // Die Stimme geht am Lautstärkeregler der Klänge vorbei: Sie wird beim Leiserdrehen langsamer leise
    this.voice = g(0);
    this.voice.connect(lim);

    this.fx = g();
    this.fx.connect(this.world);
    this.rooms = { street: g(1), tube: g(0) };
    this.fxWet = g();
    this.fxWet.connect(this.rooms.street);
    this.fxWet.connect(this.rooms.tube);

    this.music = g();
    this.musicWet = g();
    this.musicLow = low();
    this.musicWetLow = low();
    this.duckGain = g();
    this.musicLevel = g(0);
    this.wetLevel = g(0);
    this.music.connect(this.musicLow).connect(this.duckGain).connect(this.musicLevel).connect(this.world);
    this.musicWet.connect(this.musicWetLow).connect(this.wetLevel);
    this.wetLevel.connect(this.rooms.street);
    this.wetLevel.connect(this.rooms.tube);
    this.linkRooms();
  }

  /** Hall anschließen, sobald seine Raumantwort berechnet ist. */
  linkRooms() {
    if (this.dry) return;
    for (const name of ['street', 'tube'] as const) {
      const b = this.store.get(`room:${name}`);
      if (!b || this.roomOf[name]) continue;
      const c = this.ctx.createConvolver();
      c.normalize = false;
      c.buffer = fit(b, this.ctx.sampleRate);
      this.rooms[name].connect(c).connect(this.world);
      this.roomOf[name] = c;
    }
  }

  get now() {
    return this.ctx.currentTime;
  }

  private ramp(p: AudioParam, v: number, time: number) {
    p.cancelScheduledValues(this.now);
    p.setTargetAtTime(v, this.now, Math.max(0.001, time / 3));
  }

  /** Gesamtlautstärke 0…1 (gehörrichtig: die Mitte des Reglers klingt halb so laut). */
  volume(v: number, time = 0.05) {
    this.ramp(this.master.gain, v ** 1.7, time);
    this.ramp(this.voice.gain, VOICE_LEVEL * v ** 0.8, time);
  }

  /** Spielwelt ein- und ausblenden (Pause). */
  worldLevel(v: number, time: number) {
    this.ramp(this.world.gain, v, time);
  }

  musicLevelTo(v: number, time: number) {
    this.ramp(this.musicLevel.gain, v, time);
    this.ramp(this.wetLevel.gain, v, time);
  }

  /** Musik abdunkeln: 0 offen … 1 wie durch eine Wand */
  muffle(k: number, time = 0.12) {
    const f = 18000 * (380 / 18000) ** k;
    this.ramp(this.musicLow.frequency, f, time);
    this.ramp(this.musicWetLow.frequency, f, time);
  }

  /** Musik macht einem wichtigen Klang kurz Platz. */
  duck(depth: number, hold: number, back = 0.5) {
    const p = this.duckGain.gain;
    p.cancelScheduledValues(this.now);
    p.setTargetAtTime(depth, this.now, 0.02);
    p.setTargetAtTime(1, this.now + hold, back / 3);
  }

  /** Hörmodus: Solange gesprochen wird, treten Musik und Spielklänge zurück. */
  hushFor(hold: number) {
    this.duck(0.14, hold, 0.7);
    const p = this.fx.gain;
    p.cancelScheduledValues(this.now);
    p.setTargetAtTime(0.4, this.now, 0.02);
    p.setTargetAtTime(1, this.now + hold, 0.15);
  }

  /** Aufgenommene Wörter nacheinander sprechen. Neue Worte lösen alte ab. */
  speak(parts: readonly { buffer: AudioBuffer; pause: number }[], delay = 0.03): { end: number; stop(): void } {
    this.stopSpeech();
    const gain = this.ctx.createGain();
    gain.connect(this.voice);
    let at = this.now + delay;
    const list = parts.map(({ buffer, pause }) => {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      at += pause;
      src.start(at);
      at += buffer.duration;
      return src;
    });
    const said = {
      end: at,
      stop: () => {
        if (this.said !== said) return;
        this.said = null;
        gain.gain.setTargetAtTime(0, this.now, 0.012);
        for (const s of list) {
          try {
            s.stop(this.now + 0.06);
          } catch {
            /* war schon zu Ende */
          }
        }
      },
    };
    this.said = said;
    return said;
  }

  stopSpeech() {
    this.said?.stop();
  }
  private said: { end: number; stop(): void } | null = null;

  /** Raumklang überblenden: 0 Straße … 1 Tunnel */
  roomTo(tunnel: number, time: number) {
    this.ramp(this.rooms.street.gain, 0.5 * Math.cos((tunnel * Math.PI) / 2), time);
    this.ramp(this.rooms.tube.gain, 1.15 * Math.sin((tunnel * Math.PI) / 2), time);
  }

  play(key: string, o: PlayOptions = {}): Voice | null {
    const buffer = this.store.get(key);
    if (!buffer) return null;
    const now = this.now;
    const at = Math.max(now, o.at ?? now);
    const bus = o.bus ?? 'fx';
    const rule = bus === 'music' ? undefined : RULES[family(key)];
    if (rule) {
      const f = family(key);
      if (at - (this.last.get(f) ?? -9) < rule[0]) return null;
      this.last.set(f, at);
      const list = (this.voices.get(f) ?? []).filter((v) => v.end > now);
      while (list.length >= rule[1]) this.fade(list.shift()!, 0.05);
      this.voices.set(f, list);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const rate = o.rate ?? 1;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = o.gain ?? 1;
    src.connect(gain);
    let out: AudioNode = gain;
    if (o.pan && Math.abs(o.pan) > 0.01 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      gain.connect(p);
      out = p;
    }
    out.connect(bus === 'music' ? this.music : bus === 'ui' ? this.ui : this.fx);
    if (o.room && o.room > 0.02 && bus !== 'ui' && !this.dry) {
      const w = this.ctx.createGain();
      w.gain.value = o.room;
      out.connect(w).connect(bus === 'music' ? this.musicWet : this.fxWet);
    }
    const offset = o.offset ?? 0;
    src.start(at, offset);
    const voice = { src, gain, start: at, end: at + (buffer.duration - offset) / rate };
    if (rule) this.voices.get(family(key))!.push(voice);
    else if (bus === 'music') {
      if (this.score.length > 160) this.score = this.score.filter((v) => v.end > now);
      this.score.push(voice);
    }
    return voice;
  }

  /** Ein Ton eines Instruments aus der Klangbank */
  note(name: Instrument, note: string | number, o: PlayOptions = {}) {
    const z = zone(name, note);
    return this.play(z.key, { ...o, rate: z.rate * (o.rate ?? 1) });
  }

  private fade(v: Voice, time: number) {
    v.gain.gain.setTargetAtTime(0, this.now, time / 3);
    try {
      v.src.stop(this.now + time * 1.5);
    } catch {
      /* war schon zu Ende */
    }
    v.end = 0;
  }

  /** Laufende und schon vorgemerkte Töne der Musik beenden. */
  cutMusic(time = 0.3) {
    for (const v of this.score) {
      if (v.end <= this.now) continue;
      if (v.start > this.now + 0.01) v.src.stop(this.now);
      else this.fade(v, time);
    }
    this.score = [];
  }

  /** Alle Stimmen einer Familie ausblenden (z. B. Rutschen, wenn die Figur aufsteht). */
  hush(name: string, time = 0.1) {
    for (const v of this.voices.get(name) ?? []) if (v.end > this.now) this.fade(v, time);
  }

  /** Umgebungsschleife: läuft durch, nur ihre Lautstärke ändert sich. */
  loop(key: string, gain: number, time: number, rate = 1) {
    let l = this.loops.get(key);
    if (!l) {
      const buffer = this.store.get(key);
      if (!buffer || gain < 0.001) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.world);
      src.start(this.now, Math.random() * buffer.duration);
      l = { src, gain: g };
      this.loops.set(key, l);
    }
    this.ramp(l.gain.gain, gain, time);
    this.ramp(l.src.playbackRate, rate, time);
  }

  /** Klingende Stimmen (für Tests und Fehlersuche) */
  get active() {
    let n = 0;
    for (const l of this.voices.values()) for (const v of l) if (v.end > this.now && v.start <= this.now) n++;
    return n;
  }

  /** Ausgang für Messungen */
  tap(node: AudioNode) {
    this.master.connect(node);
    this.voice.connect(node);
  }

  stopLoops() {
    for (const l of this.loops.values()) l.src.stop();
    this.loops.clear();
  }
}

/** Raumantworten müssen die Abtastrate des Geräts haben (sonst lehnt der Browser sie ab). */
function fit(b: AudioBuffer, rate: number): AudioBuffer {
  if (b.sampleRate === rate) return b;
  const k = b.sampleRate / rate;
  const out = new AudioBuffer({ length: Math.floor(b.length / k), numberOfChannels: b.numberOfChannels, sampleRate: rate });
  for (let c = 0; c < b.numberOfChannels; c++) {
    const from = b.getChannelData(c);
    const to = out.getChannelData(c);
    for (let i = 0; i < to.length; i++) {
      const x = i * k;
      const j = Math.floor(x);
      to[i] = (from[j] + ((from[j + 1] ?? 0) - from[j]) * (x - j)) * Math.sqrt(k);
    }
  }
  return out;
}
