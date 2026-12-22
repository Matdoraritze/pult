// Klänge werden live erzeugt (Web Audio) – keine Audiodateien, keine Ladezeit.

type Wave = OscillatorType;

export class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private coinChain = 0;
  private lastCoin = 0;
  enabled = true;

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Browser-Vorgabe). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.55;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.out.connect(comp).connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  suspend() {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume() {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  private ready() {
    return this.enabled && this.ctx && this.out && this.ctx.state === 'running';
  }

  private tone(freq: number, dur: number, type: Wave, gain: number, when = 0, toFreq?: number) {
    if (!this.ready()) return;
    const c = this.ctx!;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(dur: number, gain: number, freq: number, q = 0.8, when = 0, toFreq?: number, type: BiquadFilterType = 'bandpass') {
    if (!this.ready() || !this.noise) return;
    const c = this.ctx!;
    const t = c.currentTime + when;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out!);
    s.start(t, Math.random() * 0.2);
    s.stop(t + dur + 0.02);
  }

  coin() {
    const now = performance.now();
    this.coinChain = now - this.lastCoin < 350 ? Math.min(this.coinChain + 1, 10) : 0;
    this.lastCoin = now;
    const f = 1175 * Math.pow(2, this.coinChain / 24);
    this.tone(f, 0.09, 'sine', 0.16);
    this.tone(f * 1.5, 0.12, 'sine', 0.09, 0.045);
  }

  jump() {
    this.tone(260, 0.16, 'sine', 0.08, 0, 520);
    this.hiss(0.14, 0.04, 1800, 0.7, 0, 3600);
  }

  slide() {
    this.hiss(0.3, 0.06, 900, 0.6, 0, 400, 'lowpass');
  }

  land() {
    this.tone(120, 0.08, 'sine', 0.1, 0, 70);
  }

  lane() {
    this.hiss(0.09, 0.03, 2600, 1.2, 0, 1500);
  }

  bump() {
    this.tone(160, 0.12, 'triangle', 0.14, 0, 90);
    this.hiss(0.1, 0.05, 700, 1);
  }

  crash() {
    this.tone(90, 0.4, 'sine', 0.3, 0, 40);
    this.hiss(0.45, 0.18, 1200, 0.5, 0, 200, 'lowpass');
  }

  question() {
    this.tone(880, 0.22, 'sine', 0.07);
    this.tone(1318.5, 0.3, 'sine', 0.05, 0.08);
  }

  correct() {
    const notes = [1046.5, 1318.5, 1568];
    notes.forEach((n, i) => this.tone(n, 0.18, 'triangle', 0.09, i * 0.07));
    this.tone(2093, 0.35, 'sine', 0.04, 0.21);
    this.hiss(0.3, 0.05, 3000, 0.6, 0, 6000);
  }

  wrong() {
    this.tone(392, 0.22, 'triangle', 0.1, 0, 370);
    this.tone(311, 0.32, 'triangle', 0.09, 0.16, 290);
  }

  gate() {
    this.hiss(0.32, 0.07, 500, 0.7, 0, 2400);
  }

  tap() {
    this.tone(1600, 0.04, 'sine', 0.05);
  }

  /** Power-up eingesammelt: aufsteigender Akkord, je Art etwas anders gefärbt. */
  power(kind: 'magnet' | 'shield' | 'double' | 'boost') {
    const base = { magnet: 523.25, shield: 440, double: 659.25, boost: 587.33 }[kind];
    [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(base * m, 0.2, i % 2 ? 'sine' : 'triangle', 0.08, i * 0.055));
    this.hiss(0.35, 0.04, 2500, 0.7, 0.05, 7000);
  }

  /** Power-up läuft aus. */
  powerEnd() {
    this.tone(784, 0.14, 'sine', 0.05);
    this.tone(523.25, 0.2, 'sine', 0.045, 0.1);
  }

  /** Schild fängt einen Aufprall ab. */
  shield() {
    this.tone(220, 0.25, 'triangle', 0.14, 0, 440);
    this.hiss(0.4, 0.12, 4200, 0.6, 0, 900);
    this.tone(1318.5, 0.3, 'sine', 0.05, 0.08);
  }

  /** Combo-Stufe erreicht. */
  combo(level: number) {
    const notes = [783.99, 987.77, 1174.66, 1567.98].slice(0, 2 + level);
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.08, i * 0.06));
    this.tone(notes[notes.length - 1] * 2, 0.4, 'sine', 0.035, notes.length * 0.06);
  }

  /** Erfolg freigeschaltet. */
  achievement() {
    [659.25, 830.61, 987.77, 1318.5].forEach((n, i) => this.tone(n, 0.26, 'sine', 0.07, i * 0.08));
    this.hiss(0.5, 0.03, 5000, 0.5, 0.2, 9000);
  }
}

export function haptic(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* nicht unterstützt (z. B. iOS) */
  }
}
