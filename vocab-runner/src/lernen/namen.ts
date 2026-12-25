// Zeitangaben, Personen und Orte im Text erkennen.
import { MONTHS } from './satz';
import { FIRST_NAMES, PLACES, TITLES } from './woerter';

export const YEAR = '(?:1[0-9]{3}|20[0-9]{2})';
const BC = '(?:\\d{1,4} v\\. Chr\\.)';
const AD = '(?:\\d{1,4} n\\. Chr\\.)';
export const ANY_YEAR = `(?:${BC}|${AD}|${YEAR})`;
const LEAD = '(?:(?:Bereits|bereits|Schon|schon|Erst|erst|Noch|noch|Etwa|etwa|Ungefähr|ungefähr|Um|um|Kurz nach|Seit|seit|Ab|ab) )?';
export const DATE = `(?:\\d{1,2}\\. (?:${MONTHS}) ${YEAR})`;
export const DASH = '\\s?(?:–|-|—|bis)\\s?';

/** Zeitangabe im Satz, wichtigste Form zuerst. */
const TIME_FORMS: readonly { re: RegExp; type: 'zeitraum' | 'datum' | 'jahr' }[] = [
  { re: new RegExp(`(?:[Ii]n den Jahren |[Vv]on |[Zz]wischen )(${ANY_YEAR})(?: bis | und )(?:zum Jahr )?(${ANY_YEAR})`), type: 'zeitraum' },
  { re: new RegExp(`(?:[Aa]m |[Vv]om |[Ss]eit dem )(${DATE})`), type: 'datum' },
  { re: new RegExp(`${LEAD}(?:[Ii]m (?:Laufe des Jahres|Verlauf des Jahres|Jahre?|Frühjahr|Frühling|Sommer|Herbst|Winter|${MONTHS})(?: des Jahres)? |[Aa]nfang |[Mm]itte |[Ee]nde )?(${ANY_YEAR})(?![\\d%])`), type: 'jahr' },
];

export interface When {
  type: 'zeitraum' | 'datum' | 'jahr';
  /** Text der Angabe samt Verhältniswort */
  text: string;
  at: number;
  answer: string;
  /** nur das Jahr */
  year: string;
}

export function findTime(s: string): When | null {
  for (const f of TIME_FORMS) {
    const m = f.re.exec(s);
    if (!m) continue;
    // „1500 Menschen“ ist keine Jahreszahl
    if (f.type === 'jahr' && /^\s(?:Menschen|Soldaten|Einwohner|Kilometer|Meter|Tonnen|Mark|Euro|Gulden|Mann|Schiffe|Tote|Personen|Jahre|Arbeiter|Bauern|mm|cm|m|km|kg|g|Gramm|Kilogramm|Liter|Volt|Watt|Grad|°C|Kalorien|kcal|kJ|Arten|Stück|Prozent|Dollar|Franken|Zeichen|Wörter)(?![\p{L}])/u.test(s.slice(m.index + m[0].length))) continue;
    if (f.type === 'zeitraum') return { type: f.type, text: m[0], at: m.index, answer: `${m[1]} bis ${m[2]}`, year: m[1] };
    return { type: f.type, text: m[0], at: m.index, answer: m[1], year: /(\d{4}|\d{1,4} [vn]\. Chr\.)$/.exec(m[1])?.[0] ?? m[1] };
  }
  return null;
}

const NAME = "\\p{Lu}[\\p{L}'-]+";
export const NOT_NAME = new Set(
  'Der Die Das Ein Eine Im In Am An Auf Aus Bei Nach Mit Von Vor Durch Für Zu Zur Zum Um Als Auch Er Sie Es Diese Dieser Dieses Januar Februar März April Mai Juni Juli August September Oktober November Dezember Krieg Weltkrieg Revolution Reich Republik Kaiserreich Bund Vertrag Kongress Frieden Schlacht Stadt Land Volk Partei Regierung Armee Sieg Jahr Jahre Jahrhundert Ende Beginn Anfang Zeit'.split(' '),
);

/** Personennamen: mit bekanntem Vornamen, mit Titel oder Herrschernamen („Ludwig XVI.“). */
export function findPeople(s: string): { name: string; at: number }[] {
  const out: { name: string; at: number }[] = [];
  const re = new RegExp(`(?:(${TITLES}) )?(${NAME})((?: (?:von(?: der| dem)?|van|de|da|du|zu) ${NAME}| [IVX]+\\.| (?!(?:${TITLES})\\b)${NAME})*)`, 'gu');
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const [all, title, first, more] = m;
    const roman = /^ [IVX]+\./.test(more);
    const known = FIRST_NAMES.has(first);
    if (NOT_NAME.has(first)) {
      re.lastIndex = m.index + all.length - more.length;
      continue;
    }
    if (!title && !roman && !known) {
      re.lastIndex = m.index + first.length;
      continue;
    }
    // Vorname allein („Karl“) reicht nur bei Herrschern mit Titel oder bei sehr bekannten Einzelnamen
    if (!title && !roman && !more && !['Napoleon', 'Cäsar', 'Caesar', 'Augustus', 'Kleopatra', 'Hitler', 'Stalin', 'Lenin', 'Bismarck', 'Robespierre', 'Luther', 'Kolumbus', 'Danton', 'Mussolini'].includes(first)) continue;
    let name = (first + more).trim();
    // angehängte Substantive wieder abschneiden: „Napoleon Kaiser“, „Bismarck Reichskanzler“
    const parts = name.split(' ');
    // „Huldrych Zwingli Pfarrer“: Das dritte Wort ist eher ein Beruf als ein Name
    const cut = parts.findIndex((p, i) => i > 0 && (NOT_NAME.has(p) || (i > 1 && !FIRST_NAMES.has(parts[i - 1]) && /(?:er|ung|or|ent|ist|eur|heit|keit|schaft|in|ge)$/.test(p) && !/^(?:von|van|zu|de|da|du)$/.test(parts[i - 1]))));
    if (cut > 0) name = parts.slice(0, cut).join(' ');
    out.push({ name, at: m.index + (title ? title.length + 1 : 0) });
  }
  return out;
}

/** Nachnamen des gerade bearbeiteten Materials; die Satzzerlegung braucht sie, um „Die Thesen verfasste Luther“ zu verstehen. */
let book: ReadonlyMap<string, string> = new Map();
export const useNames = (m: ReadonlyMap<string, string>) => void (book = m);
export const isSurname = (w: string) => book.has(w);
export const isNameStart = (w: string) => book.has(w) || FIRST_NAMES.has(w);

/** Nachnamen, die im Text allein weitergeführt werden: „John Wyclif … Wyclif“. Wessen-Formen zählen nicht. */
export function surnames(texts: readonly string[]): Map<string, string> {
  const full = new Map<string, string>();
  for (const t of texts)
    for (const p of findPeople(t)) {
      const last = p.name.split(' ').pop()!;
      if (/^[IVX]+\.?$/.test(last) || !p.name.includes(' ')) continue;
      if (!full.has(last)) full.set(last, p.name);
    }
  for (const last of [...full.keys()]) if (/s$/.test(last) && full.has(last.slice(0, -1))) full.delete(last);
  return full;
}

export function findPlace(s: string): { place: string; text: string; at: number } | null {
  const re = /(^| )(in|bei|nach|vor|In|Bei|Nach) (?:der |dem |den )?(\p{Lu}[\p{L}-]+(?: \p{Lu}[\p{L}-]+)?)(?=[\s,.;)]|$)/gu;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    const two = m[3];
    const one = two.split(' ')[0];
    const place = PLACES.has(two) ? two : PLACES.has(one) ? one : '';
    if (!place) {
      re.lastIndex = m.index + m[1].length + m[2].length + 1;
      continue;
    }
    // „nach Napoleon“ oder zeitliches „vor Leipzig“ kommen durch die Ortsliste nicht vor
    const at = m.index + m[1].length;
    return { place, text: s.slice(at, m.index + m[0].length - (two.length - place.length)), at };
  }
  return null;
}

/** Wer? statt Was? */
export const PERSONS = /(?:Menschen|Leute|leute|Bauern?|Adel|Klerus|König(?:e|in)?|Kaiser(?:in)?|Kinder|Frauen|Männer|Soldaten|Truppen|Bürger|Herr(?:en|scher)?|herr(?:en)?|Fürst(?:en)?|Papst|Mönche|Geistlichen?|Arbeiter(?:innen)?|arbeiter|Handwerker|Händler|Ritter|Sklaven|Römer|Griechen|Germanen|Franzosen|Deutschen|Engländer|Siedler|Forscher|Lehnsherr(?:en)?|Vasall(?:en)?|Jakobiner|Alliierten|Professoren|Vertreter|Mitglieder|Bewohner|Richter|Täufer|Reformierten|Protestanten|Katholiken|Christen|Juden|Muslime|Bischöfe|Pfarrer|Pastoren|Priester|Gläubigen?|Kanzler|Präsident(?:en)?|Minister|chefs?|führer|Führer|kanzler|präsident(?:en)?|minister|könige?|kaiser|papst|soldaten|truppen|bürger|bauern|forscher(?:innen)?|politiker(?:innen)?|Beamten|Offiziere|Kaufleute|Unternehmer|Zünfte|Gelehrten?|Schüler(?:innen)?|Lehrer(?:innen)?|Forscher(?:innen)?|Wissenschaftler(?:innen)?|Politiker(?:innen)?|Sozialdemokraten|Kommunisten|Nationalsozialisten|Historiker(?:in)?|meister|Aufständischen|Rebellen|Bevölkerung|Eltern|Jugendlichen?|Verbraucher|Patienten)$/;
/** Einrichtungen, die handeln wie Personen: „Wer beschloss …? – Die Nationalversammlung“ */
export const ACTORS = /(?:[Rr]egierung(?:en)?|[Vv]ersammlung|Reichstag|Bundestag|[Pp]arlament|Armeen?|Heer|Polizei|Reichswehr|Partei(?:en)?|Verbündeten|Siegermächte|Großmächte)$/;
