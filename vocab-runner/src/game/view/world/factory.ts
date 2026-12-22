// Vorrat an fertigen Weltabschnitten. Gebaut wird im Worker, der Reihe nach und nach Dringlichkeit;
// geht das nicht (alter Browser), baut die Seite selbst in kleinen Happen.
import type { BufferGeometry } from 'three';
import { unpack } from '../mesh';
import { allKeys, buildParts, type PackedParts, type PartName } from './parts';

export type PartSet = Partial<Record<PartName, BufferGeometry>>;

export class ChunkFactory {
  private store = new Map<string, PartSet>();
  private queue: string[] = allKeys();
  private asked = new Set<string>();
  private worker: Worker | null = null;
  private busy = 0;
  private stopped = false;
  private waiters: { keys: string[]; done: () => void }[] = [];
  /** fertig gebaut, aber noch nicht auf der Grafikkarte */
  readonly fresh: PartSet[] = [];
  onReady: ((key: string) => void) | null = null;

  constructor() {
    try {
      this.worker = new Worker(new URL('./bau.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ key: string; parts?: PackedParts; error?: string }>) => {
        this.busy--;
        if (e.data.parts) this.finish(e.data.key, e.data.parts);
        else this.finish(e.data.key, buildParts(e.data.key));
        this.pump();
      };
      this.worker.onerror = (e) => {
        e.preventDefault?.();
        this.fallback();
      };
    } catch {
      this.worker = null;
    }
  }

  /** Worker nicht nutzbar: alles Offene noch einmal einreihen und hier bauen. */
  private fallback() {
    this.worker?.terminate();
    this.worker = null;
    this.busy = 0;
    for (const k of this.asked) if (!this.store.has(k)) this.queue.unshift(k);
    this.asked.clear();
    this.pump();
  }

  private finish(key: string, parts: PackedParts) {
    if (this.stopped || this.store.has(key)) return;
    const set: PartSet = {};
    for (const n of Object.keys(parts) as PartName[]) set[n] = unpack(parts[n]!);
    this.store.set(key, set);
    this.fresh.push(set);
    this.onReady?.(key);
    this.waiters = this.waiters.filter((w) => {
      if (!w.keys.every((k) => this.store.has(k))) return true;
      w.done();
      return false;
    });
  }

  private pump() {
    while (!this.stopped && this.busy < (this.worker ? 2 : 1) && this.queue.length) {
      const key = this.queue.shift()!;
      if (this.store.has(key) || this.asked.has(key)) continue;
      this.asked.add(key);
      this.busy++;
      if (this.worker) this.worker.postMessage(key);
      else
        setTimeout(() => {
          this.busy--;
          this.finish(key, buildParts(key));
          this.pump();
        }, 8);
    }
  }

  start() {
    this.pump();
  }

  /** Netz holen; fehlt es noch, rückt es an die Spitze der Warteschlange. */
  get(key: string): PartSet | null {
    const p = this.store.get(key);
    if (p) return p;
    if (!this.asked.has(key)) {
      const i = this.queue.indexOf(key);
      if (i > 0) {
        this.queue.splice(i, 1);
        this.queue.unshift(key);
      }
      this.pump();
    }
    return null;
  }

  /** Warten, bis diese Netze da sind. */
  ready(keys: string[]): Promise<void> {
    const missing = keys.filter((k) => !this.store.has(k));
    // in der gewünschten Reihenfolge nach vorn
    for (const k of [...missing].reverse()) this.get(k);
    if (!missing.length) return Promise.resolve();
    return new Promise((done) => this.waiters.push({ keys: missing, done }));
  }

  get done() {
    return !this.queue.length && !this.busy;
  }
  get count() {
    return this.store.size;
  }
  sets() {
    return this.store.values();
  }

  dispose() {
    this.stopped = true;
    this.worker?.terminate();
    for (const s of this.store.values()) for (const g of Object.values(s)) g.dispose();
    this.store.clear();
  }
}
