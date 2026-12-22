// Vorrat an fertigen Klängen: lässt sie im Worker berechnen und hält sie als AudioBuffer bereit.
import { bankKeys, render, type Rendered } from './bank';

export class SoundStore {
  private map = new Map<string, AudioBuffer>();
  private asked = new Set<string>();
  private queue: string[] = [];
  private worker: Worker | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  onReady: ((key: string) => void) | null = null;

  /** Berechnung anstoßen. Mehrfach aufrufbar – es wird nur ergänzt, was fehlt. */
  prepare(music: boolean) {
    const keys = bankKeys(music).filter((k) => !this.asked.has(k));
    if (!keys.length || this.closed) return;
    for (const k of keys) this.asked.add(k);
    this.queue.push(...keys);
    if (!this.worker) {
      try {
        this.worker = new Worker(new URL('./klang.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = (e: MessageEvent<{ key: string; error?: string } & Partial<Rendered>>) => {
          const { key, data, rate } = e.data;
          if (data && rate) this.add(key, { data, rate });
          this.queue = this.queue.filter((k) => k !== key);
          if (!this.queue.length) this.stop();
        };
        this.worker.onerror = (e) => {
          e.preventDefault?.();
          this.stop();
          this.here();
        };
      } catch {
        this.here();
        return;
      }
    }
    for (const k of keys) this.worker.postMessage(k);
  }

  /** Ohne Worker: Klang für Klang auf der Seite selbst, dazwischen kommt sie immer wieder zum Zug. */
  private here() {
    if (this.timer || this.closed) return;
    const next = () => {
      this.timer = null;
      const key = this.queue.shift();
      if (!key || this.closed) return;
      this.add(key, render(key));
      this.timer = setTimeout(next, 60);
    };
    this.timer = setTimeout(next, 60);
  }

  private add(key: string, r: Rendered) {
    if (this.closed) return;
    const b = new AudioBuffer({ length: r.data[0].length, numberOfChannels: r.data.length, sampleRate: r.rate });
    r.data.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    this.map.set(key, b);
    this.onReady?.(key);
  }

  get(key: string) {
    return this.map.get(key);
  }

  get count() {
    return this.map.size;
  }

  /** Alles Angefragte ist da. */
  get complete() {
    return this.asked.size > 0 && !this.queue.length;
  }

  private stop() {
    this.worker?.terminate();
    this.worker = null;
  }

  dispose() {
    this.closed = true;
    this.stop();
    if (this.timer) clearTimeout(this.timer);
    this.map.clear();
  }
}
