// Kurze Hinweise fürs Ladebild: Steuerung, Spielregeln, Lernen. Alle liegen im Programm, nichts wird nachgeladen.
interface Tip {
  text: string;
  /** nur mit Berührung bzw. nur mit Tastatur sinnvoll */
  on?: 'touch' | 'keys';
}

const TIPS: readonly Tip[] = [
  { text: 'Nach oben wischen: springen. Nach unten: rutschen. Zur Seite: Spur wechseln.', on: 'touch' },
  { text: 'Pfeiltasten oder W A S D steuern die Figur. Mit Esc machst du Pause.', on: 'keys' },
  { text: 'Tippe auf die Straße, während etwas lädt. Deine Figur springt nach den Münzen.', on: 'touch' },
  { text: 'Vor den Toren hält die Figur an. Bist du sicher, tippe gleich weiter.' },
  { text: 'Türkise Kisten zerspringen nur, solange der Hammer leuchtet. Sonst: ausweichen.' },
  { text: 'Speichere einen guten Lauf als Ghost und tritt gegen dich selbst an.' },
  { text: 'Fünf Minuten jeden Tag bringen mehr als eine Stunde am Sonntag.' },
  { text: 'Falsche Antworten kommen bald wieder. So bleibt hängen, was noch wackelt.' },
  { text: 'Sag das Wort laut, bevor du dich entscheidest. Das hilft beim Merken.' },
  { text: 'Serien erhöhen den Multiplikator. Eine falsche Antwort setzt ihn zurück.' },
  { text: 'Am Ende einer Runde kannst du deine Fehler gleich noch einmal üben.' },
  { text: 'Aus Fotos und PDFs entstehen Fragen. Gelesen wird alles nur auf deinem Gerät.' },
  { text: 'Im Hörmodus hörst du das Fremdwort, statt es zu lesen.' },
  { text: 'Der Eiswürfel-Timer würfelt eine Lernzeit aus. Ist er geschmolzen, bist du fertig.' },
  { text: 'Auf der Lernreise wird aus Lernzeit ein Flug um die Welt.' },
];

let last = -1;

/** Ein zufälliger Hinweis, der zum Gerät passt, und nie zweimal derselbe hintereinander. */
export function nextTip(random: () => number = Math.random): string {
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const fit = TIPS.map((t, i) => ({ t, i })).filter(({ t, i }) => i !== last && (!t.on || t.on === (touch ? 'touch' : 'keys')));
  const pick = fit[Math.floor(random() * fit.length)] ?? { t: TIPS[2], i: 2 };
  last = pick.i;
  return pick.t.text;
}
