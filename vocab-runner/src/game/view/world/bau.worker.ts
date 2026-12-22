// Baut Weltabschnitte neben der Seite her, damit Menü und Lauf nie auf sie warten müssen.
import { buffersOf, buildParts } from './parts';

const ctx = self as unknown as { onmessage: ((e: MessageEvent<string>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };

ctx.onmessage = (e) => {
  const key = e.data;
  try {
    const parts = buildParts(key);
    ctx.postMessage({ key, parts }, buffersOf(parts));
  } catch (err) {
    ctx.postMessage({ key, error: String(err) });
  }
};
