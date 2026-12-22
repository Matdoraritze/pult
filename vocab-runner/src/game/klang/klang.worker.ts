// Berechnet die Klänge neben der Seite her – einer nach dem anderen, in der Reihenfolge der Anfragen.
import { render } from './bank';

const ctx = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };

ctx.onmessage = (e) => {
  const key = e.data;
  try {
    const r = render(key);
    ctx.postMessage({ key, ...r }, r.data.map((c) => c.buffer as ArrayBuffer));
  } catch (err) {
    ctx.postMessage({ key, error: String(err) });
  }
};
