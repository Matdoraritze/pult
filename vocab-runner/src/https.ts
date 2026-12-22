// Wechsel auf die verschlüsselte Adresse. GitHub leitet <name>.github.io auf die eigene Domain mit http:// weiter,
// solange dort „Enforce HTTPS“ ausgeschaltet ist. Ohne HTTPS sperrt der Browser den Offline-Start und den
// Zwischenspeicher der Texterkennung – die App läuft, lädt die Modelle aber jedes Mal neu.
import { isUntouched } from './vocab/store';

/** Dieselbe Adresse mit https:// – null, wenn sie schon verschlüsselt ist oder auf einen Testrechner zeigt. */
export function secureUrl(href: string): string | null {
  const u = new URL(href);
  const local = u.hostname === 'localhost' || /^[\d.]+$/.test(u.hostname) || u.hostname.startsWith('[') || !u.hostname.includes('.');
  if (u.protocol !== 'http:' || u.port || local) return null;
  u.protocol = 'https:';
  return u.href;
}

/**
 * Beim ersten Besuch auf https:// wechseln, falls die App dort nachweislich antwortet. Wer unter http:// schon gespielt
 * oder Vokabeln angelegt hat, bleibt dort: Der Browser speichert Spielstände getrennt nach Adresse.
 */
export async function preferHttps(): Promise<void> {
  const target = secureUrl(location.href);
  if (!target || !isUntouched()) return;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const res = await fetch(new URL('manifest.webmanifest', target), { cache: 'no-store', signal: stop.signal });
    // inzwischen losgelaufen oder etwas geändert? Dann nicht unterbrechen
    const onHome = /^#?\/?$/.test(location.hash);
    if (res.ok && isUntouched() && onHome) location.replace(target);
  } catch {
    /* unter https:// nicht erreichbar – hierbleiben */
  } finally {
    clearTimeout(timer);
  }
}
