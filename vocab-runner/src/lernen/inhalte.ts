// Lerninhalte: Der Text wird in einzelne prüfbare Aussagen zerlegt. Jede bekommt ein Thema, eine Gewichtung und merkt
// sich, wo sie steht. An diesen Aussagen misst die Abdeckung, was schon gefragt wird und was noch fehlt.
import { bySuffix, genderOf, isAdverbial, mentioned, pointsBack, splitPredicates, takePhrase, textOf, toStatement, type Gender, type Statement } from './bau';
import { foreignTongue } from './sprache';
import { entryLine, hash, LOST, outline, readPage, type Block, type Section, withoutRunning } from './gliederung';
import { MONTHS, sentences, splitClause, squeeze } from './satz';
import { FIRST_NAMES } from './woerter';
import { findPeople, surnames, useNames } from './namen';
import { isPlural, verbForm } from './verben';

export type FactKind = 'satz' | 'eintrag' | 'punkt' | 'zelle' | 'zeit';

export interface Fact {
  id: string;
  kind: FactKind;
  /** Wortlaut im Material (Fundstelle) */
  text: string;
  /** für die Frage aufbereitet: Klammern entfernt, Fürwörter ersetzt */
  plain: string;
  page: number;
  section: string;
  /** 3 = Kernaussage, 2 = wichtig, 1 = Einzelheit */
  weight: 1 | 2 | 3;
  /** Satz davor, wenn dieser ohne ihn nicht zu verstehen ist */
  context?: string;
  /** steht in einer anderen Sprache: Daraus lassen sich keine deutschen Fragen bilden */
  foreign?: boolean;
  /** Fürwort durch Namen ersetzt – ist das Bezugswort unsicher, wird die Frage zum Prüfen markiert */
  resolved?: 'sicher' | 'person';
  /** weist auf etwas zurück, das sich nicht auflösen ließ */
  dangling?: boolean;
  /** … und zwar nur mit „deshalb“ oder „daher“: Ohne dieses Wort steht die Aussage für sich */
  linked?: boolean;
  /** unsicher gelesen (Texterkennung) */
  unsure?: boolean;
  /** Eintrag „Begriff: Erklärung“ */
  term?: string;
  value?: string;
  /** Notiz mit Pfeil („Dampfmaschine → mehr Fabriken“): Der Zusammenhang ist nicht benannt */
  arrow?: boolean;
  /** „F = m · a“ */
  formula?: boolean;
  /** Punkt einer Aufzählung: Überschrift und alle Geschwister */
  group?: string;
  siblings?: string[];
  /** Schritt eines nummerierten Ablaufs: wovon und der wievielte */
  chain?: string;
  step?: number;
  /** Tabelle: Zeilenname, Spaltenname */
  row?: string;
  column?: string;
  /** Subjekt nach vorn gestellt, wenn das sicher gelingt */
  statement?: Statement;
  /** Wortstämme der bedeutungstragenden Wörter */
  stems: Set<string>;
  /** Reihenfolge im Material */
  order: number;
}

export interface TableData {
  section: string;
  page: number;
  head: string[];
  rows: string[][];
}

/** Eine Stelle, die sich nicht zuverlässig auswerten ließ. */
export interface Trouble {
  page: number;
  kind: 'unleserlich' | 'unsicher' | 'abbruch' | 'abbildung' | 'leer' | 'sprache';
  text: string;
}

export interface Analysis {
  sections: Section[];
  facts: Fact[];
  tables: TableData[];
  troubles: Trouble[];
  /** häufige Fachwörter des Materials mit Anzahl */
  terms: Map<string, number>;
  /** Hauptwort → Artikel, mit denen es im Text steht („“ = ohne) */
  dets: Map<string, Set<string>>;
  /** Nachname → voller Name, soweit im Material genannt */
  names: Map<string, string>;
  /** Wortstamm → Aussagen, in denen er vorkommt */
  index: Map<string, Fact[]>;
  /** Hauptwort → Einzahl oder Mehrzahl, soweit Artikel und Verben im Material es verraten */
  number: Map<string, 'sg' | 'pl'>;
}

export interface SourcePage {
  text: string;
  name?: string;
  /** Zeilen, die die Texterkennung nicht sicher lesen konnte */
  doubt?: string[];
  /** Abbildungen auf einer PDF-Seite */
  pictures?: number;
}

// ---------------------------------------------------------------- Wortstämme

const STOP = new Set(
  'der die das den dem des ein eine einen einem einer eines und oder aber auch nur noch schon sehr nicht kein keine keinen er sie es ihn ihm ihr ihre ihren ihrem ihrer sein seine seinen seinem seiner sich man wir ihr in im an am auf aus bei beim mit von vom vor zu zum zur nach über unter durch für um gegen ohne zwischen neben seit bis ab als wie wenn weil da dass damit deshalb daher dadurch dabei dort hier dann danach so ist sind war waren wird werden wurde wurden hat haben hatte hatten kann können konnte konnten muss müssen musste mussten soll sollen sollte sollten will wollen wollte wollten darf dürfen durfte durften etwa rund fast viele mehr weniger meist oft immer jeder jede jedes alle beide andere anderen anderer dieser diese dieses diesen diesem jedoch also zum beispiel sowie sowohl weder noch während obwohl indem was wer wo warum welche welcher welches denn doch ganz besonders etwas anders jahr jahre jahren'.split(
    ' ',
  ),
);
/** Dieselben Wörter werden beim Vergleichen tausendfach gebraucht: Ergebnis merken (begrenzt, damit der Speicher nicht wächst) */
function remember(fn: (s: string) => string): (s: string) => string {
  const known = new Map<string, string>();
  return (s) => {
    let v = known.get(s);
    if (v === undefined) {
      if (known.size > 30000) known.clear();
      known.set(s, (v = fn(s)));
    }
    return v;
  };
}
const fold = (w: string) => w.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
/** grober Wortstamm: „Säuren“, „Säure“ → „saur“ */
export const stem = remember((w: string): string => {
  let s = fold(w);
  if (/^\d/.test(s)) return s;
  s = s.replace(/^ge(?=\p{L}{4,}(?:t|en)$)/u, '');
  for (let k = 0; k < 2 && s.length > 4; k++) s = s.replace(/(?:ern|em|er|en|es|et|te|st|e|n|s|t)$/, (m, at: number) => (at >= 3 ? '' : m));
  return s;
});
export const words = (s: string) => s.match(/[\p{L}\d]+(?:[-.,][\p{L}\d]+)*/gu) ?? [];
const stemCache = new Map<string, Set<string>>();
export function stems(s: string): Set<string> {
  const known = stemCache.get(s);
  if (known) return known;
  const out = new Set<string>();
  if (stemCache.size > 20000) stemCache.clear();
  stemCache.set(s, out);
  for (const w of words(s)) if (!STOP.has(w.toLowerCase()) && (w.length > 2 || /\d/.test(w))) out.add(stem(w));
  return out;
}
/** Hauptwörter (ohne Satzanfang), die eine Rolle spielen könnten */
const NOUN = /\p{Lu}[\p{L}-]{3,}/gu;

// ---------------------------------------------------------------- Unleserliches

const ELEMENTS = new Set(
  'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce W Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th U Pu'.split(' '),
);
/** Chemische Formel aus echten Elementzeichen: „NaCl“, „C6H12O6“, „Ca(OH)2“, „SO₄²⁻“ */
export function isFormula(w: string): boolean {
  const t = w.replace(/^\d{1,2}(?=\p{Lu})/u, '').replace(/[₀-₉⁰¹²³⁴-⁹⁺⁻+()[\]-]/g, '');
  if (!/^(?:\p{Lu}\p{Ll}?\d{0,3})+$/u.test(t)) return false;
  const parts = t.match(/\p{Lu}\p{Ll}?/gu)!;
  return parts.every((x) => ELEMENTS.has(x)) && (parts.length > 1 || /\d|[₀-₉⁺⁻+]/.test(w));
}

/** Wort mit eingestreuten Ziffern oder Strichen („Bev01kerung“, „erk|ärte“) – so steht es sicher nicht im Buch */
export const brokenWord = (s: string): boolean =>
  s.includes(LOST) || s.split(/[\s„“"()]+/).some((w) => !isFormula(w) && /\p{Ll}[\d|]\p{Ll}|\p{Ll}\|\p{L}|[~¦¬\\{}]/u.test(w) && !/^\p{L}+\d+\p{L}?$/u.test(w));

/** Sieht der Satz nach misslungener Texterkennung aus? */
export function garbled(s: string): boolean {
  const list = s.split(/\s+/).filter(Boolean);
  if (list.length < 3) return /[^\p{L}\d\s.,;:!?()"'%°€$§&/+=–-]{2,}/u.test(s);
  let odd = 0;
  for (const raw of list) {
    const w = raw.replace(/^[("'[]+|[.,;:!?)"'\]]+$/g, '');
    if (!w || /^[–-]$/.test(w)) continue;
    if (w.includes(LOST)) return true;
    // Formeln und Maße: H2O, CO₂, NaCl, pH-Wert, 20°C
    if (isFormula(w)) continue;
    if (/^[A-Z][A-Za-z\d₀-₉⁺⁻+-]*$/.test(w) && w.length <= 8 && /\d|[₀-₉]/.test(w)) continue;
    if (/^\d+(?:[.,:/-]\d+)*(?:%|°C?|km|cm|mm|m|kg|g|l|ml|€)?$/.test(w)) continue;
    if (/\p{L}\d\p{L}|\d\p{L}{2,}\d|[|\\{}<>~^_#@¦¬]/u.test(w)) odd += 1;
    else if (/^\p{L}{4,}$/u.test(w) && !/[aeiouäöüy]/i.test(w)) odd += 1;
    else if (/\p{Ll}\p{Lu}/u.test(w) && !/-|innen$|^(?:pH|kWh|kJ|mRNA|tRNA)/i.test(w)) odd += 1;
    else if (/^\p{L}$/u.test(w) && !/^(?:[a-zA-Z])$/.test(w)) odd += 0.5;
    else if (/[bcdfghjklmnpqrstvwxz]{7,}/i.test(w)) odd += 0.7;
  }
  return odd / list.length > 0.16 || (odd >= 1 && list.length <= 6);
}

// ---------------------------------------------------------------- Aufbereiten

const strip = (s: string) => squeeze(s.replace(/[.!]+["']?$/, ''));
const noParens = (s: string) => squeeze(s.replace(/\s*\([^)]*\)/g, '').replace(/\s*\[[^\]]*\]/g, ''));
const MONTH_DAY = /^\d{1,2}\. ?\p{L}+$/u;
const YEARISH = /^(?:\d{1,2}\. ?\p{L}+ )?(?:\d{1,4} [vn]\. Chr\.|1\d{3}|20\d{2})(?:\/\d{2}| ?(?:–|-|—|bis) ?(?:\d{1,4}(?: [vn]\. Chr\.)?|heute))?$/u;
/** Beiwerk am Satzanfang, das für die Frage nichts beiträgt */
/** „Der König sei …“, „Das Gesetz müsse …“: wiedergegebene Meinung, keine Tatsache */
const REPORTED = /^(?:sei|seien|habe|werde|komme|könne|müsse|solle|dürfe|wolle|gebe|gehe|stehe|lasse|bestehe|widerspreche|bedeute|führe|bringe)$/;
const WOMEN = /^(?:Maria|Marie|Katharina|Elisabeth|Isabella|Victoria|Viktoria|Sophie|Anna|Anne|Hildegard|Bertha|Käthe|Rosa|Clara|Angela|Olympe|Camille|Charlotte|Germaine|Simone|Margaret|Rosalind|Lise|Ada|Emma|Hannah|Dorothea|Luise|Louise|Johanna|Florence|Barbara|Jane|Mary|Emily|Emmeline|Golda|Indira|Kleopatra|Helena|Amalie)\b/;
const ADDS = /^(?:Außerdem|Zudem|Zusätzlich|Ebenso)$/;
const FILLER = /^(?:Außerdem|Zudem|Zusätzlich|Auch|Allerdings|Jedoch|Nun|Tatsächlich|Besonders wichtig|Ebenso) (?=\p{Ll})/u;
/** Zahl von Sätzen, die eine Aussage nicht allein tragen: Fragen, Ausrufe, Anreden */
const NO_FACT = /\?["')]?$|^(?:Du|Ihr|Wir|Ich|Schau|Sieh|Stell|Denk|Hast|Weißt|Kennst|Viel|Los|Hier siehst|Auf dem Bild|Die Abbildung|Das Bild|Die Grafik|In diesem Kapitel|In diesem Abschnitt|Auf dieser Seite)\b/;
const MID_PRONOUN = /\b(?:dies(?:er|e|es|em|en)?|jene[rsnm]?|dort|dabei|daran|darin|davon|dafür|dagegen|dazu|hierzu|damit|dadurch|letztere[rsn]?|ihn|ihm|ihnen|deren|dessen)\b/i;

interface Memory {
  /** letztes Subjekt des Absatzes */
  subject: string;
  gender: Gender | null;
  person: string;
  previous: string;
  /** voriger Satz war selbst verständlich (oder aufgelöst) */
  clear: boolean;
  /** … benannt als „Diesen Vorgang nennt man …“: „Er“ ist dann der Vorgang, also der Fachbegriff */
  namedAs?: Gender;
  /** eben eingeführter Fachbegriff, dessen Geschlecht erst das Fürwort verrät */
  named?: string;
  /** zuletzt genannter Vorgang („Die Zellatmung“) für „dieser Vorgang“ */
  process?: string;
  /** Männer und Frauen, die im Absatz schon vorkamen: „Er“ könnte auch sie meinen */
  men?: boolean;
  women?: boolean;
  names: ReadonlyMap<string, string>;
  /** Geschlecht der Hauptwörter, soweit der Text es verrät */
  articles: ReadonlyMap<string, Gender>;
}
const fresh = (names: ReadonlyMap<string, string>, articles: ReadonlyMap<string, Gender>): Memory => ({ names, articles, subject: '', gender: null, person: '', previous: '', clear: false });
const PROCESS = /(?:ung|these|lyse|ose|tion|ismus|vorgang|prozess|reaktion|verfahren|kreislauf)$/i;

const lower = (s: string) => (/^(?:Der|Die|Das|Ein|Eine)\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** „Diesen Vorgang nennt man Adaptation. Er schützt …“: „Er“ ist der Vorgang, nicht „der Adaptation“ */
const fitsGender = (m: Memory, want: Gender) => {
  const g = m.articles.get(m.named!) ?? bySuffix(m.named!);
  return !g || g === want || m.namedAs === want;
};
const AT: Record<Gender, string> = { m: 'Beim', n: 'Beim', f: 'Bei der', pl: 'Bei den' };

/** Fürwörter am Satzanfang und in der Satzmitte ersetzen, wenn das Bezugswort eindeutig ist. */
function resolve(plain: string, m: Memory): { plain: string; resolved?: 'sicher' | 'person'; dangling: boolean } {
  let s = plain;
  let resolved: 'sicher' | 'person' | undefined;
  const event = /^Dieser? (?:Vorgang|Prozess|Reaktion|Verfahren) (?!nennt|heißt|wird|bezeichnet)/.exec(s);
  if (event && m.process) {
    s = `${m.process} ${s.slice(event[0].length)}`;
    resolved = 'sicher';
  }
  // „Diesen Vorgang nennt man Subduktion. Dabei entstehen …“ → „Bei der Subduktion entstehen …“
  const during = m.named && /^Dabei (?=\p{Ll})/u.test(s) ? (m.articles.get(m.named) ?? bySuffix(m.named)) : null;
  if (during && during !== 'pl') {
    s = `${AT[during]} ${m.named} ${s.slice(6)}`;
    resolved = 'sicher';
  }
  const c = splitClause(s);
  const plural = c ? isPlural(c.verb) : false;
  const unclear = (want: Gender) => (want === 'm' && !!m.men) || (want === 'f' && !!m.women);
  const first = s.split(' ')[0];
  if (c && c.front === first && /^(?:Er|Sie|Es|Diese|Dieser)$/.test(first)) {
    const want: Gender = plural ? 'pl' : first === 'Es' ? 'n' : /^Er|^Dieser/.test(first) ? 'm' : 'f';
    const loose = first === 'Es' && /^(?:gibt|gab|kommt|kam|kommen|entsteht|entstehen|handelt|ist|war|sind|waren|bildet|entstand|fehlt|regnet|folgt|folgte)$/.test(c.verb);
    if (m.named && !plural && !loose && /^(?:Er|Sie|Es)$/.test(first) && fitsGender(m, want)) {
      const own = m.articles.get(m.named) ?? bySuffix(m.named);
      s = `${(own ?? want) === 'm' ? 'Der' : (own ?? want) === 'n' ? 'Das' : 'Die'} ${m.named} ${s.slice(first.length + 1)}`;
      resolved = 'sicher';
    } else if (m.subject && m.gender === want && !loose && !unclear(want)) {
      s = `${m.subject} ${s.slice(first.length + 1)}`;
      resolved = 'sicher';
    } else if (want === 'pl' && first === 'Sie' && m.subject && onePlural(m.previous)) {
      s = `Die ${onePlural(m.previous)} ${s.slice(first.length + 1)}`;
      resolved = 'sicher';
    } else if (m.person && !plural && /^(?:Er|Sie)$/.test(first)) {
      s = `${m.person} ${s.slice(first.length + 1)}`;
      resolved = 'person';
    }
  } else if (c && !/,/.test(c.front) && /^(?:er|sie|es) /.test(`${c.rest} `) && !/^es (?:gibt|zu)/.test(c.rest) && (!pointsBack(c.front) || ADDS.test(c.front))) {
    // „Im Jahr 1799 stürzte er die Regierung“: Fürwort hinter dem Verb
    const pro = c.rest.split(' ')[0];
    const want: Gender = plural ? 'pl' : pro === 'es' ? 'n' : pro === 'er' ? 'm' : 'f';
    if (m.named && !plural && pro !== 'es' && fitsGender(m, want)) {
      s = `${c.front} ${c.verb} ${pro === 'er' ? 'der' : 'die'} ${m.named} ${c.rest.slice(pro.length + 1)}`;
      resolved = 'sicher';
    } else if (ADDS.test(c.front) && m.subject && m.gender === want) {
      // „Außerdem überwachten sie …“ → „Die Zünfte überwachten …“
      s = `${m.subject} ${c.verb} ${c.rest.slice(pro.length + 1)}`;
      resolved = 'sicher';
    } else if (m.subject && m.gender === want && pro !== 'es' && !unclear(want)) {
      const left = c.rest.slice(pro.length + 1);
      // „weitet sie sich“ → „weitet sich die Pupille“
      s = /^sich(?: |$)/.test(left) ? `${c.front} ${c.verb} sich ${lower(m.subject)} ${left.slice(5)}` : `${c.front} ${c.verb} ${lower(m.subject)} ${left}`;
      resolved = 'sicher';
    } else if (pro === 'er' && m.person && !plural) {
      s = `${c.front} ${c.verb} ${m.person} ${c.rest.slice(3)}`;
      resolved = 'person';
    }
  }
  // Fürwort als Objekt: „James Watt verbesserte sie 1769“
  const d = splitClause(s);
  const object = d && !/,/.test(d.front) && !pointsBack(d.front) && /^(sie|ihn) (?!selbst)/.exec(`${d.rest} `);
  if (d && object && m.previous) {
    const g = object[1] === 'ihn' ? 'm' : 'f';
    const list = mentioned(m.previous, g).filter((p) => !/^(?:der)$/i.test(p.det) || p.text === m.subject);
    if (list.length === 1 && !/^(?:die|eine)$/i.test(d.front.split(' ')[0])) {
      const head = g === 'm' ? `den ${list[0].head}` : `die ${list[0].head}`;
      s = `${d.front} ${d.verb} ${head} ${d.rest.slice(object[1].length + 1)}`;
      resolved ??= 'sicher';
    }
  }
  const e = splitClause(s);
  const back = !!e && pointsBack(e.front);
  // „Wenn der Pflanze Wasser fehlt, schließt sie …“: Das Bezugswort steht im selben Satz
  if (e && /,/.test(e.front) && !pointsBack(e.front.split(' ').slice(1, 2).join(' '))) return { plain: squeeze(s), resolved, dangling: MID_PRONOUN.test(e.front) };
  // „die sie in Fabriken investierten“ steht im Nebensatz und bezieht sich auf das Subjekt davor: unproblematisch
  const main = s.split(/, (?=(?:der|die|das|den|dem|weil|da|wenn|dass|sodass|damit|obwohl|während|um|in|wo|wie|als|bevor|nachdem) )/)[0];
  const open = MID_PRONOUN.test(e ? `${e.front === 'Man' ? '' : e.front} ${e.rest}`.split(/, /)[0] : main) || (!!e && /^(?:er|sie|es) /.test(`${e.rest} `) && !/^(?:gibt|gab|kommt|kam|entsteht|entstand|handelt|gelingt|gelang|heißt|geht|ging|dauert|dauerte)$/.test(e.verb));
  // Kein Verb erkannt, aber ein Fürwort dicht am Anfang („Bei Dunkelheit weitet sie sich“)
  const lost = !e && /^(?:[^\s,]+ ){1,5}(?:er|sie|es|ihn|ihm|ihr|ihnen)(?: |$)/.test(s) && !/^(?:[^\s,]+ ){1,5}es (?:gibt|gab)/.test(s);
  return { plain: squeeze(s), resolved, dangling: (back && e!.front !== 'Man') || open || lost };
}

/** Das einzige Hauptwort in der Mehrzahl, auf das sich „Sie“ beziehen kann („in den Chloroplasten“) */
function onePlural(s: string): string {
  const list = [...s.matchAll(/(?:^|\s)(?:die|den|viele|vielen|alle|allen|einige|große|großen|kleine|kleinen|zwei|drei|vier|zahlreiche)\s(?:\p{Ll}+en? )?(\p{Lu}[\p{L}-]{3,}n)(?=[\s,.]|$)/gu)].map((m) => m[1]).filter((w) => !/(?:ung|ion|in|chen|lein)$/.test(w));
  return new Set(list).size === 1 ? list[0] : '';
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---------------------------------------------------------------- Auswertung

const cache = new WeakMap<object, Analysis>();

/** Alle Seiten auswerten (Ergebnis bleibt für dieselben Seiten gemerkt). */
export function analyse(pages: readonly SourcePage[]): Analysis {
  const known = cache.get(pages);
  if (known) return known;
  const sections = outline(pages);
  const facts: Fact[] = [];
  const tables: TableData[] = [];
  const troubles: Trouble[] = [];
  const doubt = pages.map((p) => (p.doubt ?? []).map((l) => key(l)).filter((l) => l.length > 5));
  let order = 0;
  const names = surnames(pages.map((p) => p.text));
  useNames(names);
  // Artikel der Hauptwörter, soweit der Text sie verrät: „Die Fotosynthese“, „das Blut“
  const articles = new Map<string, Gender>();
  for (const p of pages) for (const m of p.text.matchAll(/\b([Dd]ie|[Dd]as) (\p{Lu}[\p{L}-]+)/gu)) if (!/n$/.test(m[2]) || m[1].toLowerCase() === 'das' || bySuffix(m[2])) articles.set(m[2], m[1].toLowerCase() === 'das' ? 'n' : 'f');

  const add = (f: Omit<Fact, 'id' | 'stems' | 'order' | 'weight'> & { weight?: 1 | 2 | 3 }) => {
    if (garbled(f.text)) {
      troubles.push({ page: f.page, kind: 'unleserlich', text: f.text.slice(0, 160).replaceAll(LOST, '[…]') });
      return;
    }
    const k = key(f.text);
    // Dieselbe Aussage zweimal (Zusammenfassung, Merksatz): zählt einmal, dafür mehr
    const twin = facts.find((x) => key(x.text) === k && key(x.plain) === key(f.plain));
    if (twin) {
      twin.weight = Math.min(3, twin.weight + 1) as 2 | 3;
      return;
    }
    if (brokenWord(f.text)) troubles.push({ page: f.page, kind: 'unsicher', text: f.text.slice(0, 160) });
    const foreign = f.kind === 'satz' && !!foreignTongue(f.text);
    const unsure = f.unsure || brokenWord(f.text) || doubt[f.page]?.some((l) => k.includes(l) || l.includes(k));
    facts.push({ weight: 1, ...f, ...(unsure ? { unsure } : {}), ...(foreign ? { foreign } : {}), id: `i${hash(`${f.section}|${key(f.plain)}`).toString(36)}`, stems: stems(f.plain), order: order++ });
  };

  for (const sec of sections) {
    for (const b of sec.blocks) {
      if (b.type === 'task') continue;
      if (b.type === 'caption') {
        troubles.push({ page: b.page, kind: 'abbildung', text: b.text });
        continue;
      }
      if (b.type === 'noise') {
        troubles.push({ page: b.page, kind: 'unleserlich', text: b.text });
        continue;
      }
      if (b.type === 'table') tableFacts(sec, b, tables, add);
      else if (b.type === 'list') listFacts(sec, b, add, articles, names);
      else if (b.entry) noteFacts(sec, b, add);
      else prose(sec, b, add, names, articles);
    }
  }
  const plain = withoutRunning(pages);
  pages.forEach((p, page) => {
    const n = p.text.match(/\p{L}{2,}/gu)?.length ?? 0;
    const tongue = n >= 12 ? foreignTongue(p.text) : null;
    if (tongue) troubles.push({ page, kind: 'sprache', text: tongue });
    if (n < 12) troubles.push({ page, kind: 'leer', text: p.text.trim().slice(0, 80) });
    if (p.pictures) troubles.push({ page, kind: 'abbildung', text: p.pictures === 1 ? 'Eine Abbildung' : `${p.pictures} Abbildungen` });
    for (const l of p.doubt ?? []) if (l.trim().length > 3) troubles.push({ page, kind: 'unsicher', text: l.trim() });
    const last = readPage(plain[page].text, page).pop();
    const next = plain[page + 1]?.text.trim() ?? '';
    if (n >= 12 && last?.type === 'text' && last.text.length > 60 && !/[.!?:"')]$/.test(last.text) && !/^\p{Ll}/u.test(next)) troubles.push({ page, kind: 'abbruch', text: `… ${last.text.slice(-70)}` });
  });

  const terms = new Map<string, number>();
  for (const f of facts) for (const m of f.plain.matchAll(NOUN)) if (m.index! > 0 || f.kind !== 'satz') terms.set(m[0], (terms.get(m[0]) ?? 0) + 1);
  const dets = new Map<string, Set<string>>();
  for (const f of facts.filter((x) => !brokenWord(x.plain)))
    for (const m of f.plain.matchAll(WITH_DET))
      if ((m.index! > 0 || m[1]) && !FIRST_NAMES.has(m[2]) && !names.has(m[2]) && !/^\p{Lu}\p{Ll}+(?:ischen?|ische[rs]|lichen?)$/u.test(m[2])) {
        // „aus Atomrümpfen“: Beugung nach dem Verhältniswort, passt sonst nirgends
        const bent = !m[1] && /n$/.test(m[2]) && /(?:^|\s)(?:mit|von|aus|bei|zu|nach|seit|außer|gegenüber|in|an|auf|unter|über|vor|zwischen|neben)(?:\s\p{Ll}+){0,3}\s?$/iu.test(f.plain.slice(0, m.index! + m[0].length - m[2].length));
        dets.set(m[2], (dets.get(m[2]) ?? new Set()).add(bent ? 'dativ' : (m[1] ?? '').toLowerCase()));
      }
  const number = numbersOf(facts, dets);
  const index = new Map<string, Fact[]>();
  for (const f of facts) for (const st of f.stems) index.set(st, [...(index.get(st) ?? []), f]);
  weigh(sections, facts, index);
  const result: Analysis = { sections: sections.filter((s) => facts.some((f) => f.section === s.id)), facts, tables, troubles, terms, dets, names, index, number };
  cache.set(pages, result);
  return result;
}

/** Hauptwort mit seinem Artikel. Das Ende des Wortes muss erreicht sein, sonst entstünde „Millione“ aus „Millionen Menschen“. */
const WITH_DET = /(?:(?:^|\s)(der|die|das|den|dem|des|ein|eine|einen|einem|einer|im|am|zum|zur|vom|beim)\s(?:\p{Ll}+(?:e|en|er|es)\s)?)?(\p{Lu}[\p{L}-]{3,})(?![\p{L}\d|-]|\s\p{Lu})/gu;

/** Einzahl oder Mehrzahl: aus dem Verb des Satzes, aus Mengenwörtern und Artikeln, zuletzt aus der Endung */
function numbersOf(facts: readonly Fact[], dets: ReadonlyMap<string, ReadonlySet<string>>): Map<string, 'sg' | 'pl'> {
  const out = new Map<string, 'sg' | 'pl'>();
  for (const f of facts) {
    const st = f.statement;
    const p = st && !/ (?:und|sowie|oder) |,/.test(st.front) ? takePhrase(st.front.split(' ')) : null;
    if (p && st && !out.has(p.head)) out.set(p.head, st.plural ? 'pl' : 'sg');
    for (const m of f.plain.matchAll(/(?:^|\s)(?:viele|alle|einige|mehrere|zahlreiche|manche|wenige|beide|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|\d+)n?\s(?:\p{Ll}+en?\s)?(\p{Lu}[\p{L}-]{3,})/giu)) if (/^\p{Lu}/u.test(m[1]) && !out.has(m[1])) out.set(m[1], 'pl');
  }
  for (const [w, seen] of dets) {
    if (out.has(w)) continue;
    if (['das', 'ein', 'eine', 'einen', 'einem', 'einer', 'dem', 'des', 'im', 'am', 'zum', 'zur', 'vom', 'beim'].some((d) => seen.has(d)) || /(?:ung|heit|keit|schaft|tion|sion|tät|ismus)$/.test(w)) out.set(w, 'sg');
    else if (seen.has('dativ') || /(?:ungen|heiten|keiten|schaften|ionen|täten|ismen|innen)$/.test(w)) out.set(w, 'pl');
  }
  return out;
}

export const key = remember((s: string) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim());

/** Wie `key`, aber Formeln bleiben unterscheidbar: „m · a“ ist nicht „m / a“ */
export const keyOf = (s: string) => (/\S [·*×/:+−-] \S/.test(s) && !/\p{L}{4,}/u.test(s) ? s.toLowerCase().replace(/\s+/g, '') : key(s));

type Add = (f: Omit<Fact, 'id' | 'stems' | 'order' | 'weight'> & { weight?: 1 | 2 | 3 }) => void;

function prose(sec: Section, b: Block, add: Add, names: ReadonlyMap<string, string>, articles: ReadonlyMap<string, Gender>) {
  const mem = fresh(names, articles);
  for (const { text: raw } of sentences(b.text)) sentence(sec, b, raw, mem, add);
}

/** Zwei Aussagen in einem Satz: „1884 folgte A und 1889 B“, „Während Pflanzenzellen eckig sind, haben Tierzellen …“ */
export function halves(plain: string): [string, string] | null {
  const twice = /^(\d{4}) (\p{Ll}+) (.{4,60}?) und (\d{4}) ((?:der|die|das|ein|eine) .{4,60})$/u.exec(plain);
  if (twice) return [`${twice[1]} ${twice[2]} ${twice[3]}`, `${twice[4]} ${twice[2]} ${twice[5]}`];
  const during = /^Während (.{8,80}?) (\p{Ll}+), (\p{Ll}+) (.{8,90})$/u.exec(plain);
  if (during && verbForm(during[2]) && verbForm(during[3])) {
    const p = takePhrase(during[1].split(' '));
    const q = takePhrase(during[4].split(' '));
    if (p && q && p.size < during[1].split(' ').length && q.size < during[4].split(' ').length)
      return [cap(`${p.text} ${during[2]} ${during[1].split(' ').slice(p.size).join(' ')}`), cap(`${q.text} ${during[3]} ${during[4].split(' ').slice(q.size).join(' ')}`)];
  }
  return null;
}

// ---------------------------------------------------------------- Notizen und Aufzählungen

const GENERIC = /^(?:(?:Wichtige|Mögliche|Weitere) )?(?:Ursachen?|Folgen?|Gründe?|Merkmale?|Vorteile?|Nachteile?|Beispiele?|Eigenschaften?|Kennzeichen|Aufgaben?|Ziele?|Bestandteile?|Bedeutung|Auswirkungen?|Maßnahmen?|Arten|Formen|Funktion(?:en)?|Ort|Zeit|Lage|Aufbau|Verlauf|Ablauf|Ergebnisse?|Anlass|Auslöser|Lösung(?:en)?|Probleme?|Forderungen?)$/;
/** Angaben zum Blatt, nicht zum Stoff */
const META = /^(?:Zeittafel|Hinweise?|Tipps?|Quellen?|Aufgabe|Thema|Kapitel|Name|Datum|Klasse|Fach|Weiter|Lösung|Frage|Antwort|Material|Seite|Hausaufgabe|Merke)$/i;

/** „viele Kleinstaaten, Zölle, wenig Kapital“ → einzelne Punkte; null, wenn es eine Erklärung oder ein Satz ist */
export function itemsOf(value: string, least = 3): string[] | null {
  const t = value.replace(/\s*(?:,? ?(?:usw|etc|u\. ?a)\.?|…|\.{2,}|\.)$/, '');
  if (/[.;:!?]/.test(t) || /\p{L}- (?:und|oder|bzw)/u.test(t)) return null;
  const parts = t.split(/\s*,\s*(?:und |sowie |oder )?|\s(?:und|sowie|oder)\s/).map((x) => squeeze(x));
  if (parts.length < least || parts.some((x) => x.length < 3 || x.length > 46 || x.split(' ').length > 5)) return null;
  if (parts.some((x) => /^(?:z\. ?B|also|etwa|zum Beispiel|weil|wenn|wobei|welche[rsn]?|dessen|deren|um|bei|in|auf|an|mit)\b/i.test(x) || /^(?:der|die|das|dem|den) (?!(?:\p{Ll}+ )?\p{Lu})/u.test(x) || splitClause(`Sie ${x}`))) return null;
  const nouns = parts.filter((x) => /\p{Lu}\p{L}{2,}/u.test(x)).length;
  // „rascher, anhaltender Wertverlust“ zählt nichts auf, „hart, spröde, glänzend“ schon
  if (nouns !== parts.length && !(nouns === 0 && parts.every((x) => !x.includes(' ')))) return null;
  return [...new Set(parts)].length === parts.length ? parts : null;
}

/** Wovon eine Aufzählung handelt: „Man unterscheidet drei Arten von Vulkanen“ → „Arten von Vulkanen“ */
export function labelOf(intro: string, topic = ''): string {
  const t = squeeze(intro.replace(/:$/, ''));
  const counted = /(?:^|\s)(?:[Zz]wei|[Dd]rei|[Vv]ier|[Ff]ünf|[Ss]echs|[Ss]ieben|[Aa]cht|[Nn]eun|[Zz]ehn|[Mm]ehrere|[Vv]erschiedene|[Ff]olgende|\d{1,2}) ((?:\p{Ll}+e[rn]? )?\p{Lu}[\p{L}-]+(?: (?:von|der|des|für|im|in|bei) (?:(?:der|die|das|den|dem) )?(?:\p{Ll}+ )?\p{Lu}[\p{L}-]+)*)/u.exec(t);
  const verb = !!splitClause(t);
  if (counted && /^(?:\p{Ll}+ )?\p{Lu}/u.test(counted[1]) && (verb || t.split(' ').length > 4)) return cap(counted[1]);
  const to = /^Zu[mr]?(?: den| der| dem)? (.{3,50}?) (?:gehören|zählen|gehört|zählt)$/.exec(t.replace(/ (?:unter anderem|vor allem|auch)$/, ''));
  if (to) return cap(to[1]);
  if (GENERIC.test(t) && topic) return `${t} – ${topic}`;
  return t;
}

/** Eine Zeile aus Zeittafel, Glossar oder Notizen */
function noteFacts(sec: Section, b: Block, add: Add) {
  const { left, right, sign } = b.entry!;
  const term = left.replace(/^["']|["']$/g, '').trim();
  if (META.test(term)) return;
  const value = strip(noParens(right));
  if (datedFacts(sec, b, term, right, add)) return;
  if (sign === 'pfeil') {
    if (value.length >= 3) add({ kind: 'eintrag', text: b.text, plain: `${term} → ${value}`, page: b.page, section: sec.id, term, value, arrow: true, weight: 2 });
    return;
  }
  if (sign === 'formel') {
    add({ kind: 'eintrag', text: b.text, plain: `${term} = ${value}`, page: b.page, section: sec.id, term, value, formula: true, weight: 2 });
    return;
  }
  if (!pointFacts(sec, b, b.text, term, right, add)) termFacts(sec, b, b.text, term, right, add);
}

/** „Bismarck: 1883 Krankenversicherung, 1884 Unfallversicherung“: einzelne Ereignisse mit Jahr */
function datedFacts(sec: Section, b: Block, term: string, right: string, add: Add): boolean {
  const list = right.replace(/^[^:\d]{3,30}: (?=\d)/, '').split(/, | und (?=\d{4})/).map((x) => /^(\d{3,4}(?:[–-]\d{2,4})?):? (\p{Lu}.{3,60})$/u.exec(squeeze(x)));
  if (list.length < 2 || list.some((m) => !m) || YEARISH.test(term)) return false;
  for (const m of list) entryFact(sec, b, b.text, m![1], m![2], add);
  return true;
}

/** „Organellen: Zellkern, Mitochondrien, Vakuole“: jeder Teil ein eigener Punkt */
function pointFacts(sec: Section, b: Block, text: string, left: string, right: string, add: Add, least = 3): boolean {
  const items = YEARISH.test(left) ? null : itemsOf(right, least);
  if (!items) return false;
  const group = labelOf(left, sec.unnamed ? '' : sec.title);
  for (const x of items) add({ kind: 'punkt', text, plain: cap(strip(noParens(x))), page: b.page, section: sec.id, group, siblings: items.filter((y) => y !== x).map((y) => cap(strip(y))) });
  return true;
}

/** „Begriff: Erklärung. Weiterer Satz.“ – auch die weiteren Sätze gehören zum Begriff */
function termFacts(sec: Section, b: Block, text: string, left: string, right: string, add: Add) {
  const [head = '', ...more] = sentences(right).map((s) => s.text);
  if (!head) return;
  const term = GENERIC.test(left) && !sec.unnamed ? labelOf(left, sec.title) : left;
  entryFact(sec, b, more.length ? `${left}: ${head}` : text, term, head, add);
  const context = `${term}: ${strip(head)}`;
  for (const s of more) {
    const plain = strip(noParens(s));
    const open = pointsBack(splitClause(plain)?.front ?? '') || MID_PRONOUN.test(plain.split(/, /)[0]);
    add({ kind: 'satz', text: s, plain, page: b.page, section: sec.id, context, term, ...(open ? { dangling: true } : {}), ...(open ? {} : { statement: toStatement(plain) ?? undefined }) });
  }
}

/** Einträge wie „1789: …“ und „Inflation: …“ */
const ENTRY = /^([^:.,?!]{2,46}?)\s?(?::|\s–|\s-)\s(.{3,170})$/;

function sentence(sec: Section, b: Block, raw: string, mem: Memory, add: Add) {
  const text = raw.trim();
  // „…; hier erarbeitete Zwingli …“: jeder Teil für sich
  const halves0 = text.split(/; /);
  if (halves0.length > 1 && halves0.every((t) => t.length >= 16)) {
    for (const t of halves0) sentence(sec, b, cap(t.replace(/[.;]?$/, '.')), mem, add);
    return;
  }
  // Satzreste („die zum Teil bereits in …“) sind keine Aussage, „pH-Werte …“ schon
  if (NO_FACT.test(text) || text.length < 12 || (/^\p{Ll}{2}/u.test(text) && !/^\p{Ll}\p{Lu}/u.test(text) && splitClause(cap(text)) === null) || REPORTED.test(splitClause(text)?.verb ?? '') || /^(?:\S+ ){1,3}(?:sei|seien|habe|komme|könne|müsse|solle|dürfe) /.test(text)) {
    mem.clear = false;
    return;
  }
  // „Man unterscheidet zwei Arten von Sinneszellen: Stäbchen und Zapfen“
  const colon = /^([^:"]{3,90}): (.{5,})$/.exec(strip(text));
  if (colon && !YEARISH.test(colon[1])) {
    const told = splitClause(colon[1]) ? labelOf(colon[1]) !== colon[1] : colon[1].split(' ').length <= 5;
    if (told && pointFacts(sec, b, text, colon[1], colon[2], add, labelOf(colon[1]) !== colon[1] ? 2 : 3)) {
      mem.previous = '';
      return;
    }
  }
  const entry = ENTRY.exec(strip(text));
  if (entry && isTerm(entry[1])) {
    // „Elektronenpaarbindung: Bei der Elektronenpaarbindung teilen sich …“: Das Stichwort ist nur eine Zwischenüberschrift
    const again = /^\p{Lu}[\p{L}-]+$/u.test(entry[1]) && new RegExp(`(?:^|[^\\p{L}-])${entry[1]}(?![\\p{L}-])`, 'u').test(entry[2]) && splitClause(entry[2]);
    if (again) {
      sentence(sec, b, cap(entry[2]), mem, add);
      mem.named = entry[1];
      return;
    }
    entryFact(sec, b, text, entry[1], entry[2], add);
    mem.previous = '';
    return;
  }
  // „Das Wetter dagegen beschreibt …“: Der Gegensatz steht schon im Satz davor
  const own0 = strip(noParens(text));
  const own = own0
    // Nachträge: „der Klerus, also die Geistlichen“
    .replace(/, (?:also|genauer|sogenannte[rns]?) (?!\p{Ll}+(?:t|en) )[^,]{3,60}(?=,|$)/u, '')
    .replace(/ (?:zudem|demnach|unterdessen|freilich|gleichwohl|doch(?= auch))(?= \p{L})/gu, '')
    .replace(/ (?:also|eben|jedoch|allerdings) (?=(?:die|der|das|ein|eine|\p{Ll}+t|\p{Ll}+en)\b)/u, ' ')
    .replace(/^((?:\S+ ){1,6}?\p{Ll}+) (?:aber|doch|jedoch|hingegen|dagegen) (?!(?:auch )?(?:nur|nicht)\b)/u, (m, x: string) => (splitClause(own0)?.verb === x.split(' ').pop() ? `${x} ` : m))
    .replace(/^((?:Der|Die|Das) [\p{Lu}][\p{L}-]+) (?:dagegen|hingegen|jedoch|aber|allerdings) /u, '$1 ').replace(/^((?:\S+ ){1,4}?\p{Ll}+) (?:dagegen|hingegen|jedoch|allerdings) /u, '$1 ');
  let plain = own.replace(/^(?:Aber|Doch|Denn|Und) (?=(?:der|die|das|ein|eine|viele|alle) |\p{Lu})/u, '').replace(/^\p{Ll}/u, (m) => (/^\p{Lu}/u.test(own) ? m.toUpperCase() : m)).replace(FILLER, (m) => (m.startsWith('Auch') ? m : ''));
  plain = /^\p{Ll}/u.test(plain) && FILLER.test(own) ? reorder(plain) : plain;
  const two = halves(plain);
  if (two) {
    for (const plain of two) add({ kind: 'satz', text, plain, page: b.page, section: sec.id, statement: toStatement(plain) ?? undefined, weight: 2 });
    mem.previous = plain;
    mem.clear = true;
    mem.subject = '';
    return;
  }
  const r = resolve(plain, mem);
  const st0 = toStatement(r.plain);
  // „berief deshalb die Generalstände ein“: Die Aussage gilt auch ohne das Bindewort
  const st = st0 && CONNECT.test(st0.rest) ? { ...st0, rest: squeeze(st0.rest.replace(CONNECT, ' ')) } : (st0 ?? undefined);
  const linked = r.dangling && !!st && LINK_FRONT.test(r.plain) && !pointsBack(st.front) && !MID_PRONOUN.test(textOf(st)) && !/(?:^| )(?:er|sie|es|ihre?[nmrs]?|seine?[nmrs]?)(?: |$)/.test(st.rest);
  // „besteht aus … und gibt …“: zwei Aussagen über dasselbe, einzeln prüfbar
  const parts = st && !r.dangling ? splitPredicates(st) : null;
  if (parts) for (const s of parts) add({ kind: 'satz', text, plain: textOf(s), page: b.page, section: sec.id, statement: s, ...(r.resolved ? { resolved: r.resolved } : {}), ...(b.key ? { weight: 3 as const } : {}) });
  else add({
    kind: 'satz',
    text,
    plain: r.plain,
    page: b.page,
    section: sec.id,
    ...(r.resolved ? { resolved: r.resolved } : {}),
    ...(r.dangling ? { dangling: true } : {}),
    ...(linked ? { linked: true } : {}),
    ...((r.dangling || /^(?:Das|Dies) (?:führt|führte|hat|hatte) /.test(r.plain)) && mem.previous && mem.clear ? { context: mem.previous } : {}),
    ...(st ? { statement: st } : {}),
    ...(b.key ? { weight: 3 as const } : {}),
  });
  // merken, worauf sich der nächste Satz beziehen kann
  mem.previous = r.plain;
  mem.clear = !r.dangling;
  // „Diese Reaktion heißt Neutralisation. Dabei …“: Ab hier ist der Name das Thema
  const named = /^(?:Diese[nrsm]? .{3,40}?|Dies) (?:heißt|heißen|nennt man|bezeichnet man als) (?:(?:die|der|das|eine?) )?(\p{Lu}[\p{L}-]+)$/u.exec(r.plain);
  mem.named = named?.[1];
  mem.namedAs = named ? (/^Diese[nrm]? (?:Vorgang|Prozess|Ablauf|Effekt|Bereich|Punkt|Stoff|Zustand)\b/.test(r.plain) ? 'm' : /^Diese[rs]? (?:Reaktion|Methode|Anpassung|Bewegung|Phase|Schicht|Zeit)\b/.test(r.plain) ? 'f' : undefined) : undefined;
  if (named) {
    mem.previous = `Thema: ${named[1]}`;
    mem.clear = true;
    const g = bySuffix(named[1]);
    if (g === 'f' || g === 'n') mem.process = `${g === 'f' ? 'Die' : 'Das'} ${named[1]}`;
  }
  const people = findPeople(r.plain);
  for (const p of people) if (WOMEN.test(p.name)) mem.women = true;
  else mem.men = true;
  if ([...mem.names.keys()].some((n) => new RegExp(`(?:^| )${n}s?(?=[\\s,.]|$)`).test(r.plain))) mem.men = true;
  const front = st?.subject ?? '';
  // „Er“ meint nur dann sicher eine Person, wenn sie im Satz davor Subjekt war und sonst niemand vorkam
  const known = mem.names.get(front.split(' ').pop() ?? '');
  const others = people.filter((p) => !front.endsWith(p.name) && p.name !== known);
  if (r.resolved !== 'person' || people.length > 1) mem.person = others.length ? '' : (known ?? people.find((p) => front.endsWith(p.name))?.name ?? '');
  const phrase = front ? takePhrase(front.split(' ')) : null;
  if (st && phrase && !known && !FIRST_NAMES.has(phrase.head) && !people.some((p) => front.endsWith(p.name)) && front.length <= 60 && !/,/.test(front)) {
    mem.subject = front;
    mem.gender = genderOf(front, st.plural);
    if (PROCESS.test(phrase.head) && !st.plural) mem.process = front;
  } else if (!st || people.length) {
    mem.subject = '';
    mem.gender = null;
  }
}

const CONNECT = /(?:^| )(?:deshalb|daher|darum|deswegen|somit|folglich|demnach)(?= |$)/;
const LINK_FRONT = /^(?:Deshalb|Daher|Darum|Deswegen|Somit|Folglich) /;

/** „wuchs die Bevölkerung stark“ (nach entferntem „Außerdem“) → „Die Bevölkerung wuchs stark“ */
function reorder(s: string): string {
  const st = toStatement(`Dort ${s}`);
  return st ? squeeze(textOf(st).replace(/ dort\b/, '')) : `Außerdem ${s}`;
}

/** Taugt die linke Seite als Begriff? */
export function isTerm(t: string): boolean {
  const s = t.trim().replace(/^["']|["']$/g, '');
  if (YEARISH.test(s) || MONTH_DAY.test(s)) return true;
  if (!/^\p{Lu}/u.test(s) || s.split(' ').length > 5) return false;
  if (/^(?:Zeittafel|Ursachen?|Folgen?|Merke|Beispiele?|Hinweis|Tipp|Quellen?|Aufgabe|Thema|Kapitel|Name|Datum|Klasse|Typisch|Weiter|Lösung|Frage|Antwort|Ergebnis|Man|Es|Er|Sie|Dabei|Denn|Aber|Und)\b/.test(s)) return false;
  return !splitClause(`${s} x`);
}

const MONTH_NAMES = MONTHS.split('|');
/** „09.11.1918“ → „9. November 1918“, „1914-18“ → „1914–1918“, „um 1500“ → „1500“ */
function yearTerm(left: string): string {
  const t = left.trim().replace(/^(?:um|ca\.|ab|seit) (?=\d)/, '');
  const d = /^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})$/.exec(t);
  if (d && Number(d[2]) >= 1 && Number(d[2]) <= 12) return `${Number(d[1])}. ${MONTH_NAMES[Number(d[2]) - 1]} ${d[3]}`;
  const r = /^(\d{2})(\d{2}) ?[–-] ?(\d{2})$/.exec(t);
  return r ? `${r[1]}${r[2]}–${r[1]}${r[3]}` : t;
}

function entryFact(sec: Section, b: Block, text: string, left: string, right: string, add: Add) {
  const own = left.trim().replace(/^["']|["']$/g, '');
  const dated = yearTerm(own);
  const year = YEARISH.test(dated);
  const term = year ? dated : own;
  const value = strip(noParens(right));
  add({ kind: year ? 'zeit' : 'eintrag', text, plain: `${term}: ${value}`, page: b.page, section: sec.id, term, value, weight: 2 });
}

/** Hier zählt die Nummer: „Ablauf der Verdauung“, „Schritte beim …“ – „Organe“ sind nur durchgezählt */
const SEQUENCE = /(?:^|\P{L})(?:Abfolge|Reihenfolge|Schritte?n?|Phasen?|Stationen|Stufen|Stadien|Weg|Vorgehen|Durchführung|Anleitung|Entstehung|Entwicklung)(?!\p{L})|\p{L}*(?:[Aa]blauf|schritte|phasen|stationen|stufen|stadien|[Vv]erlauf|[Kk]reislauf|vorgang|[Pp]rozess)(?:s|es)?(?!\p{L})/u;

function listFacts(sec: Section, b: Block, add: Add, articles: ReadonlyMap<string, Gender>, names: ReadonlyMap<string, string>) {
  const items = b.items!.map((i) => i.trim()).filter(Boolean);
  const mem = fresh(names, articles);
  const label = b.text ? labelOf(b.text, sec.unnamed ? '' : sec.title) : sec.title;
  // kurze Punkte ohne Verb gehören zusammen: „Ausgangsstoffe: Wasser, Kohlenstoffdioxid“
  const short = items.filter((i) => i.length <= 62 && !entryLine(i)?.sure && !ENTRY.test(strip(i)) && !splitClause(i) && !/[.!?]$/.test(i));
  const gender = (n: string) => articles.get(n) ?? bySuffix(n);
  let before = '';
  const chain = b.ordered && items.length >= 3 && [b.text, sec.title].find((x) => x && SEQUENCE.test(x));
  const plainAdd = add;
  for (const [n, item] of items.entries()) {
    let first = true;
    if (chain)
      add = (f) => {
        plainAdd(first ? { ...f, chain, step: n + 1 } : f);
        first = false;
      };
    const entry = ENTRY.exec(strip(item));
    // „Begriff: Erklärung. Weiterer Satz.“
    const long = /^([^:.,?!]{2,46}?)\s?(?::|\s–)\s(.+)$/.exec(item);
    if (long && isTerm(long[1])) {
      if (!pointFacts(sec, b, item, long[1], long[2], add)) termFacts(sec, b, item, long[1], long[2], add);
      continue;
    }
    if (entry && isTerm(entry[1])) {
      entryFact(sec, b, item, entry[1], entry[2], add);
      continue;
    }
    // „1834 Zollverein → gemeinsamer Markt“, „Kirche → Kolping“
    const note = entryLine(item);
    if (note && (note.sure || (note.type === 'jahr' && !splitClause(item)))) {
      noteFacts(sec, { ...b, text: item, entry: note }, add);
      continue;
    }
    if (short.includes(item) && short.length >= 2) {
      add({ kind: 'punkt', text: item, plain: strip(noParens(item)), page: b.page, section: sec.id, group: label, siblings: short.filter((x) => x !== item).map(strip) });
      continue;
    }
    if (/^\p{Lu}/u.test(item)) {
      for (const { text } of sentences(item)) sentence(sec, b, text, mem, add);
      before = mem.clear ? mem.previous : '';
    } else {
      // Stichpunkt zum Thema: „findet in den Chloroplasten statt“
      const whole = headed(b.text || sec.title, item, gender);
      add({ kind: 'satz', text: item, plain: whole ?? cap(strip(item)), page: b.page, section: sec.id, ...(whole ? { statement: toStatement(whole) ?? undefined } : { dangling: true, ...(before ? { context: before } : {}) }) });
      before = whole ?? '';
    }
  }
}

/** „findet in den Chloroplasten statt“ unter „Fotosynthese“ → „Die Fotosynthese findet …“ (nur mit bekanntem Artikel) */
function headed(label: string, item: string, gender: (n: string) => Gender | null): string | null {
  const c = splitClause(`X ${strip(item)}`);
  if (!c || c.front !== 'X' || !/^\p{Lu}[\p{L}-]+$/u.test(label) || isPlural(c.verb)) return null;
  const g = gender(label);
  return g ? `${g === 'f' ? 'Die' : g === 'n' ? 'Das' : 'Der'} ${label} ${strip(item)}` : null;
}

function tableFacts(sec: Section, b: Block, tables: TableData[], add: Add) {
  const rows = b.rows!;
  if (!b.head) {
    for (const r of rows) {
      if (r.length === 2 && isTerm(r[0])) entryFact(sec, b, r.join(' · '), r[0], r[1], add);
      else if (r.length === 2 && isTerm(r[1]) && YEARISH.test(r[1])) entryFact(sec, b, r.join(' · '), r[1], r[0], add);
    }
    return;
  }
  tables.push({ section: sec.id, page: b.page, head: b.head, rows });
  for (const r of rows)
    for (let j = 1; j < r.length; j++) {
      if (!/[\p{L}\d]/u.test(r[j] ?? '') || r[j].length > 90 || !/\p{L}/u.test(r[0])) continue;
      const year = r.length === 2 && YEARISH.test(r[0]);
      if (year) entryFact(sec, b, r.join(' · '), r[0], r[1], add);
      else add({ kind: 'zelle', text: `${r[0]} – ${b.head[j]}: ${r[j]}`, plain: `${r[0]} – ${b.head[j]}: ${r[j]}`, page: b.page, section: sec.id, row: r[0], column: b.head[j], value: r[j], weight: 2 });
    }
}

/** Gewichtung: Merksätze und Erklärungen zählen mehr, Randbemerkungen weniger. */
function weigh(sections: readonly Section[], facts: Fact[], index: ReadonlyMap<string, Fact[]>) {
  const titles = new Map(sections.map((s) => [s.id, stems(`${s.title} ${s.unnamed ? '' : (s.parent ?? '')}`)]));
  const lead = new Set<string>();
  for (const f of facts) {
    let n = 0;
    const t = f.plain;
    // Erklärt oder benennt etwas
    if (/\b(?:versteht man|bezeichnet man|nennt man|heißt|heißen|bedeutet|spricht man von|ist (?:ein|eine|der|die|das)|sind (?:die )?\p{Lu}|war (?:ein|eine|der|die|das)|definiert)\b/u.test(t)) n += 1.4;
    // Begründungen, Folgen, Vergleiche
    if (/\b(?:weil|deshalb|daher|dadurch|führte?n? zu|Ursache|Grund|Folge|bewirkt|sodass|damit|während|im Gegensatz|dagegen|je .+ desto|wenn)\b/i.test(t)) n += 0.9;
    if (/\b(?:Aufgabe|dient|besteht|bestehen|gehören|gehörten|enthält|unterscheidet|entsteht|entstehen|wichtig|Bedeutung)\b/i.test(t)) n += 0.5;
    // greift Wörter der Überschrift auf
    const head = titles.get(f.section)!;
    if ([...f.stems].some((x) => head.has(x))) n += 0.6;
    // Wörter, die im Material immer wieder vorkommen
    n += Math.min(0.8, [...f.stems].filter((x) => (index.get(x)?.length ?? 0) >= 3).length * 0.2);
    // erster Satz eines Abschnitts
    if (!lead.has(f.section)) {
      n += 0.5;
      lead.add(f.section);
    }
    if (/\b(?:zum Beispiel|z\. ?B\.|beispielsweise|etwa beim|übrigens|manchmal|vermutlich|angeblich)\b/i.test(t)) n -= 0.6;
    if (f.kind !== 'satz') n += 0.5;
    if (f.stems.size < 2 && f.kind === 'satz') n -= 0.8;
    const w = n >= 1.9 ? 3 : n >= 0.75 ? 2 : 1;
    f.weight = Math.max(f.weight, w) as 1 | 2 | 3;
  }
}

/** Fundstelle für Anzeige: „Seite 2 · Der Magen“ */
export function placeOf(a: Analysis, f: Pick<Fact, 'page' | 'section'>, pages: readonly SourcePage[]): string {
  const s = a.sections.find((x) => x.id === f.section);
  const page = pages.length > 1 ? pages[f.page]?.name || `Seite ${f.page + 1}` : '';
  return [page, s && !s.unnamed ? s.title : ''].filter(Boolean).join(' · ');
}

export { cap, isAdverbial, noParens, strip, YEARISH };
