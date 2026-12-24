// Verzeichnis und Pakete der eingebauten Stimme. Eigene Datei: Sie wird erst geladen, wenn der Hörmodus an ist.
import type { BankFiles, BankIndex } from './bank';
import index from './en/verzeichnis.json';

const files = import.meta.glob<string>('./en/*.bin', { eager: true, query: '?url&no-inline', import: 'default' });

export const english: BankFiles = {
  index: index as BankIndex,
  urls: (index as BankIndex).words.map((_, i) => files[`./en/${String(i).padStart(3, '0')}.bin`]),
};
