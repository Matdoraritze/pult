// Text-Hilfen für Vokabeln: Vergleichen, Aufräumen, Anzeige auf den Toren.

const ARTICLES = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|the|a|an|to|le|la|les|l'|l’|un|une|des|el|los|las|il|lo|gli|i|uno|o|os|as|het|de|en|ett)\s+/i;

/** Ohne Akzente, klein, ohne Satzzeichen – für den Vergleich zweier Antworten. */
export function fold(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[“”„"'’`´.,;:!?¿¡()[\]{}…/\\|*~_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vergleichsschlüssel: wie fold(), zusätzlich ohne führenden Artikel bzw. „to“ (to go → go, der Apfel → apfel). */
export function answerKey(s: string): string {
  let f = fold(s);
  for (let i = 0; i < 2; i++) f = f.replace(ARTICLES, '');
  return f.trim();
}

export function sameAnswer(a: string, b: string): boolean {
  const ka = answerKey(a), kb = answerKey(b);
  return ka.length > 0 && ka === kb;
}

/** Leerraum glätten, typografische Reste entfernen. */
export function tidy(s: string): string {
  return s
    .replace(/[\u200b\u00ad]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"“„'‚]+|[\s"”“'‘]+$/g, '')
    .trim();
}

/**
 * Text für ein Antworttor: lange Übersetzungen mit Alternativen („Haus, Gebäude; Heim“) zeigen die erste
 * Alternative, damit die Schrift groß bleibt. Kurze Antworten bleiben vollständig.
 */
export function gateLabel(s: string, max = 22): string {
  const t = tidy(s);
  if (t.length <= max) return t;
  const first = t.split(/\s*[;,/]\s*|\s+\|\s+/)[0];
  if (first && first.length >= 2 && first.length < t.length) return first.length <= max + 8 ? first : `${first.slice(0, max + 6).trimEnd()}…`;
  return `${t.slice(0, max + 6).trimEnd()}…`;
}

let counter = 0;
/** Kurze, eindeutige IDs (Zeit + Zufall + Zähler). */
export function uid(prefix = ''): string {
  counter = (counter + 1) % 1679616;
  const rnd = Math.floor(Math.random() * 1679616).toString(36).padStart(4, '0');
  return `${prefix}${Date.now().toString(36)}${rnd}${counter.toString(36)}`;
}
