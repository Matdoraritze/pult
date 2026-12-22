import type { LangCode } from './types';

export interface LanguageInfo {
  code: LangCode;
  /** Name, z. B. „Englisch“. */
  name: string;
  /** Adjektiv für „das … Wort“, z. B. „englische“. */
  adjective: string;
  /** Kürzel für Anzeigen, z. B. „EN“. */
  short: string;
  /** Sprachpaket für den Ersatzweg Tesseract (falls vorhanden). */
  tesseract?: string;
}

export const LANGUAGES: LanguageInfo[] = [
  { code: 'en', name: 'Englisch', adjective: 'englische', short: 'EN', tesseract: 'eng' },
  { code: 'fr', name: 'Französisch', adjective: 'französische', short: 'FR', tesseract: 'fra' },
  { code: 'es', name: 'Spanisch', adjective: 'spanische', short: 'ES', tesseract: 'spa' },
  { code: 'it', name: 'Italienisch', adjective: 'italienische', short: 'IT', tesseract: 'ita' },
  { code: 'la', name: 'Latein', adjective: 'lateinische', short: 'LA', tesseract: 'lat' },
  { code: 'de', name: 'Deutsch', adjective: 'deutsche', short: 'DE', tesseract: 'deu' },
  { code: 'pt', name: 'Portugiesisch', adjective: 'portugiesische', short: 'PT' },
  { code: 'nl', name: 'Niederländisch', adjective: 'niederländische', short: 'NL' },
  { code: 'sv', name: 'Schwedisch', adjective: 'schwedische', short: 'SV' },
  { code: 'pl', name: 'Polnisch', adjective: 'polnische', short: 'PL' },
  { code: 'tr', name: 'Türkisch', adjective: 'türkische', short: 'TR' },
  { code: 'ru', name: 'Russisch', adjective: 'russische', short: 'RU' },
  { code: 'other', name: 'Andere Sprache', adjective: 'fremdsprachige', short: '··' },
];

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

export function lang(code: LangCode): LanguageInfo {
  return BY_CODE.get(code) ?? BY_CODE.get('other')!;
}

/** Wert für das lang-Attribut (Aussprache beim Vorlesen). Leer: unbekannte Sprache. */
export const htmlLang = (code: LangCode) => (code === 'other' ? '' : code);

/** Tesseract-Sprachen für eine Liste (Fremdsprache + Muttersprache), ohne Dopplungen. */
export function tesseractLangs(source: LangCode, target: LangCode): string[] {
  const out: string[] = [];
  for (const c of [source, target]) {
    const t = lang(c).tesseract;
    if (t && !out.includes(t)) out.push(t);
  }
  if (!out.length) out.push('eng', 'deu');
  return out;
}

/**
 * Fragetext über dem Spiel. forward: Fremdwort gefragt („Was bedeutet das englische Wort“),
 * reverse: Übersetzung gefragt („Wie heißt das auf Englisch?“).
 */
export function questionCaption(source: LangCode, asked: 'term' | 'translation', prompt: string): string {
  // „to forget“, „the house“, „la maison“ sind Wörter (mit Artikel bzw. „to“), keine Ausdrücke
  const core = prompt.trim().replace(/^(to|the|a|an|der|die|das|le|la|les|l'|l’|el|los|las|il|lo|un|une|una|uno)\s+/i, '');
  const phrase = /\s/.test(core);
  const l = lang(source);
  if (asked === 'term') {
    if (source === 'other') return phrase ? 'Was bedeutet der Ausdruck' : 'Was bedeutet das Wort';
    return phrase ? `Was bedeutet der ${l.adjective} Ausdruck` : `Was bedeutet das ${l.adjective} Wort`;
  }
  if (source === 'other') return 'Wie heißt das in der Fremdsprache?';
  return `Wie heißt das auf ${l.name}?`;
}
