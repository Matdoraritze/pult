// Aufgaben für den Mathe-Runner: Jede wird frisch ausgewürfelt. Die falschen Antworten sind keine Zufallszahlen,
// sondern das, was bei typischen Rechenfehlern herauskommt – dadurch lohnt sich das Nachrechnen.
import type { Level, Task, TaskSource } from './typen';

type Rng = () => number;
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];

/** Zahl auf Deutsch: echtes Minuszeichen, Dezimalkomma, Tausenderpunkt ab 10 000. */
export function de(n: number, digits = 2): string {
  const v = Math.round(n * 10 ** digits) / 10 ** digits;
  const s = Math.abs(v).toLocaleString('de-DE', { maximumFractionDigits: digits, useGrouping: Math.abs(v) >= 10000 });
  return v < 0 ? `−${s}` : s;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1;
}
const lcm = (a: number, b: number) => (a * b) / gcd(a, b);
/** Gekürzter Bruch als Text; ganze Zahlen ohne Nenner. */
export function frac(z: number, n: number): string {
  if (n < 0) [z, n] = [-z, -n];
  const g = gcd(z, n);
  z /= g;
  n /= g;
  const s = n === 1 ? String(Math.abs(z)) : `${Math.abs(z)}/${n}`;
  return z < 0 ? `−${s}` : s;
}

interface Raw {
  /** Aufgabentyp (für den Lernstand) */
  kind: string;
  caption: string;
  prompt: string;
  answer: string;
  /** typische Fehler, Wichtigstes zuerst */
  wrong: string[];
  explain: string;
}

/** Wert einer Antwort, um gleich große Schreibweisen (2/4 und 1/2) zu erkennen */
export function valueOf(s: string): number {
  const m = /^(?:x = )?(−?)([\d.]+(?:,\d+)?)(?:\/(\d+))?/.exec(s);
  if (!m) return NaN;
  return ((m[1] ? -1 : 1) * Number(m[2].replace(/\./g, '').replace(',', '.'))) / Number(m[3] ?? 1);
}

/** Fehlerliste säubern und notfalls mit benachbarten Zahlen auffüllen. */
function finish(topic: string, level: Level, r: Rng, q: Raw): Task {
  const right = valueOf(q.answer);
  const wrong = [...new Set(q.wrong)].filter((w) => w !== q.answer && !w.includes('NaN') && w !== '' && !(Math.abs(valueOf(w) - right) < 1e-9));
  // Reihenfolge der typischen Fehler leicht mischen, damit nicht immer dieselben zwei erscheinen
  const [first, ...rest] = wrong;
  rest.sort(() => r() - 0.5);
  const list = first === undefined ? [] : [first, ...rest];
  const m = /^(x = )?(−?)([\d.]+(?:,\d+)?)(.*)$/.exec(q.answer);
  if (m && !m[4].startsWith('/')) {
    for (const d of [1, -1, 2, -2, 10, -10]) {
      if (list.length >= 3) break;
      const w = (m[1] ?? '') + de(right + d) + m[4];
      if (w !== q.answer && !list.includes(w)) list.push(w);
    }
  }
  return { id: `${topic}:${q.kind}`, topic, level, caption: q.caption, prompt: q.prompt, answer: q.answer, wrong: list.slice(0, 4), explain: q.explain };
}

const source = (topic: string, kinds: Record<Level, readonly ((r: Rng) => Raw)[]>): TaskSource => ({
  topic,
  make: (level, rng) => finish(topic, level, rng, pick(rng, kinds[level])(rng)),
});

const calc = 'Wie viel ist das?';

// ---------------------------------------------------------------- Grundrechenarten

const plus = (max: number) => (r: Rng): Raw => {
  const a = int(r, Math.ceil(max * 0.12), Math.floor(max * 0.62));
  const b = int(r, Math.ceil(max * 0.08), Math.floor(max * 0.36));
  const s = a + b;
  return { kind: 'plus', caption: calc, prompt: `${a} + ${b}`, answer: de(s), wrong: [de(s + 10), de(s - 10), de(s + 1), de(s - 1)], explain: `${a} + ${b} = ${de(s)}` };
};
const minus = (max: number) => (r: Rng): Raw => {
  const a = int(r, Math.ceil(max * 0.4), max);
  const b = int(r, Math.ceil(max * 0.08), Math.floor(max * 0.38));
  const s = a - b;
  return { kind: 'minus', caption: calc, prompt: `${a} − ${b}`, answer: de(s), wrong: [de(s + 10), de(s - 10), de(s + 2), de(s - 1)], explain: `${a} − ${b} = ${de(s)}` };
};
const times = (a0: number, a1: number, b0: number, b1: number) => (r: Rng): Raw => {
  const a = int(r, a0, a1);
  const b = int(r, b0, b1);
  const p = a * b;
  return { kind: 'mal', caption: calc, prompt: `${a} · ${b}`, answer: de(p), wrong: [de(p + b), de(p - b), de(p + a), de(p - a), de(p + 10)], explain: `${a} · ${b} = ${de(p)}` };
};
const divide = (b0: number, b1: number, q0: number, q1: number) => (r: Rng): Raw => {
  const b = int(r, b0, b1);
  const q = int(r, q0, q1);
  return { kind: 'geteilt', caption: calc, prompt: `${de(b * q)} : ${b}`, answer: de(q), wrong: [de(q + 1), de(q - 1), de(q + 2), de(q + 10)], explain: `${de(b * q)} : ${b} = ${q}, denn ${q} · ${b} = ${de(b * q)}` };
};
const order = (r: Rng): Raw => {
  const a = int(r, 3, 20);
  const b = int(r, 2, 9);
  const c = int(r, 2, 9);
  const s = a + b * c;
  return { kind: 'punkt-vor-strich', caption: calc, prompt: `${a} + ${b} · ${c}`, answer: de(s), wrong: [de((a + b) * c), de(a * b + c), de(s + b)], explain: `Punkt vor Strich: ${b} · ${c} = ${b * c}, dann ${a} + ${b * c} = ${s}` };
};
const brackets = (r: Rng): Raw => {
  const a = int(r, 4, 15);
  const b = int(r, 2, a - 1);
  const c = int(r, 3, 9);
  const s = (a - b) * c;
  return { kind: 'klammern', caption: calc, prompt: `(${a} − ${b}) · ${c}`, answer: de(s), wrong: [de(a - b * c), de(a * c - b), de((a + b) * c)], explain: `Erst die Klammer: ${a} − ${b} = ${a - b}, dann mal ${c} = ${s}` };
};
const negative = (r: Rng): Raw => {
  const a = int(r, 3, 20);
  const b = int(r, a + 2, a + 25);
  if (r() < 0.5) return { kind: 'negativ', caption: calc, prompt: `${a} − ${b}`, answer: de(a - b), wrong: [de(b - a), de(-(a + b)), de(a - b + 1)], explain: `${b} ist größer als ${a}, das Ergebnis ist negativ: ${de(a - b)}` };
  const c = int(r, 2, 9);
  const d = int(r, 2, 9);
  const both = r() < 0.5;
  const s = both ? c * d : -c * d;
  return {
    kind: 'negativ',
    caption: calc,
    prompt: `(−${c}) · ${both ? `(−${d})` : d}`,
    answer: de(s),
    wrong: [de(-s), de(-(c + d)), de(both ? -(c * d) - 1 : c + d)],
    explain: both ? `Minus mal minus ergibt plus: ${s}` : `Minus mal plus ergibt minus: ${de(s)}`,
  };
};
const square = (r: Rng): Raw => {
  const a = int(r, 11, 20);
  return { kind: 'quadrat', caption: calc, prompt: `${a}²`, answer: de(a * a), wrong: [de(a * 2), de(a * a + a), de((a - 1) * (a - 1)), de(a * a - 10)], explain: `${a}² = ${a} · ${a} = ${a * a}` };
};

// ---------------------------------------------------------------- Brüche

const reduce = (r: Rng): Raw => {
  const [z, n] = pick(r, [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5], [3, 5], [4, 5], [1, 5], [5, 6]] as const);
  const k = int(r, 2, 8);
  return { kind: 'kuerzen', caption: 'Kürze so weit wie möglich', prompt: `${z * k}/${n * k}`, answer: frac(z, n), wrong: [frac(z + 1, n + 1), frac(n - z, n), frac(z, n + 1), frac(1, k + 1)], explain: `Beide durch ${k} teilen: ${z * k}/${n * k} = ${z}/${n}` };
};
const expand = (r: Rng): Raw => {
  const [z, n] = pick(r, [[1, 2], [1, 3], [2, 3], [3, 4], [2, 5], [3, 5], [5, 6]] as const);
  const k = int(r, 2, 6);
  return { kind: 'erweitern', caption: 'Welcher Bruch ist gleich groß?', prompt: `${z}/${n}`, answer: `${z * k}/${n * k}`, wrong: [`${z + k}/${n + k}`, `${z * k}/${n * k + 1}`, `${z}/${n * k}`, `${z * k + 1}/${n * k}`], explain: `Zähler und Nenner mal ${k}: ${z * k}/${n * k}` };
};
const sameDenominator = (r: Rng): Raw => {
  const n = pick(r, [5, 7, 8, 9, 11]);
  const a = int(r, 1, n - 3);
  const b = int(r, 1, n - a - 1);
  return { kind: 'gleichnamig', caption: calc, prompt: `${a}/${n} + ${b}/${n}`, answer: frac(a + b, n), wrong: [`${a + b}/${2 * n}`, frac(a * b, n), frac(a + b + 1, n)], explain: `Der Nenner bleibt: ${a + b}/${n}${gcd(a + b, n) > 1 ? ` = ${frac(a + b, n)}` : ''}` };
};
const unlike = (sign: 1 | -1) => (r: Rng): Raw => {
  const [n1, n2] = pick(r, [[2, 3], [2, 4], [3, 4], [2, 5], [3, 6], [4, 6], [3, 5], [4, 8], [5, 10]] as const);
  const k = lcm(n1, n2);
  let a = int(r, 1, n1 - 1);
  let b = int(r, 1, n2 - 1);
  let [p, q]: number[] = [n1, n2];
  if (sign < 0 && a / n1 <= b / n2) {
    [a, b] = [b, a];
    [p, q] = [n2, n1];
    if (a / p === b / q) a = p - 1 > b ? p - 1 : a + 1;
  }
  const z = a * (k / p) + sign * b * (k / q);
  const s = sign > 0 ? '+' : '−';
  return {
    kind: sign > 0 ? 'bruch-plus' : 'bruch-minus',
    caption: calc,
    prompt: `${a}/${p} ${s} ${b}/${q}`,
    answer: frac(z, k),
    wrong: [sign > 0 ? `${a + b}/${p + q}` : p !== q ? `${Math.abs(a - b) || 1}/${Math.abs(p - q)}` : frac(a, p), frac(z + 1, k), frac(z, p * q === k ? k + 1 : p * q), frac(a * b, k)],
    explain: `Auf Nenner ${k} bringen: ${a * (k / p)}/${k} ${s} ${b * (k / q)}/${k} = ${frac(z, k)}`,
  };
};
const fracTimes = (r: Rng): Raw => {
  const a = int(r, 1, 4), b = int(r, a + 1, 7), c = int(r, 1, 4), d = int(r, c + 1, 7);
  return { kind: 'bruch-mal', caption: calc, prompt: `${a}/${b} · ${c}/${d}`, answer: frac(a * c, b * d), wrong: [frac(a * d, b * c), `${a + c}/${b + d}`, frac(a * c, b + d), frac(a * c + 1, b * d)], explain: `Zähler mal Zähler, Nenner mal Nenner: ${a * c}/${b * d}${gcd(a * c, b * d) > 1 ? ` = ${frac(a * c, b * d)}` : ''}` };
};
const fracDivide = (r: Rng): Raw => {
  const a = int(r, 1, 4), b = int(r, a + 1, 6), c = int(r, 1, 3), d = int(r, c + 1, 6);
  return { kind: 'bruch-geteilt', caption: calc, prompt: `${a}/${b} : ${c}/${d}`, answer: frac(a * d, b * c), wrong: [frac(a * c, b * d), frac(b * c, a * d), frac(a * d, b * c + 1)], explain: `Mit dem Kehrwert malnehmen: ${a}/${b} · ${d}/${c} = ${frac(a * d, b * c)}` };
};
const fracOf = (r: Rng): Raw => {
  const [z, n] = pick(r, [[1, 2], [1, 4], [3, 4], [2, 3], [1, 3], [2, 5], [3, 5], [5, 6]] as const);
  const k = int(r, 3, 12);
  return { kind: 'anteil', caption: calc, prompt: `${z}/${n} von ${n * k}`, answer: de(z * k), wrong: [de(k), de(n * k - z * k), de(z * k + n), de(z * n)], explain: `${n * k} : ${n} = ${k}, mal ${z} ergibt ${z * k}` };
};
const toDecimal = (r: Rng): Raw => {
  const [t, d, w] = pick(r, [
    ['1/4', '0,25', ['0,4', '0,14', '1,4']],
    ['3/4', '0,75', ['0,34', '0,7', '3,4']],
    ['1/5', '0,2', ['0,5', '0,15', '1,5']],
    ['2/5', '0,4', ['0,25', '0,2', '2,5']],
    ['3/5', '0,6', ['0,35', '0,3', '3,5']],
    ['1/8', '0,125', ['0,18', '0,8', '0,25']],
    ['3/8', '0,375', ['0,38', '0,83', '0,275']],
    ['7/10', '0,7', ['0,07', '7,1', '0,71']],
    ['3/20', '0,15', ['0,32', '0,3', '0,2']],
    ['1/2', '0,5', ['0,2', '0,12', '1,2']],
  ] as const);
  return { kind: 'dezimal', caption: 'Als Dezimalzahl', prompt: t, answer: d, wrong: [...w], explain: `${t.replace('/', ' : ')} = ${d}` };
};
const compare = (r: Rng): Raw => {
  const sets = [
    ['3/4', '2/3', '1/2'],
    ['4/5', '3/4', '2/3'],
    ['5/6', '3/4', '1/2'],
    ['2/3', '3/5', '1/2'],
    ['5/8', '1/2', '3/7'],
    ['7/8', '5/6', '3/4'],
    ['1/3', '1/4', '1/5'],
    ['3/5', '4/7', '1/2'],
  ];
  const s = pick(r, sets);
  return { kind: 'vergleichen', caption: 'Brüche vergleichen', prompt: 'Welcher Bruch ist am größten?', answer: s[0], wrong: s.slice(1), explain: `Der Größe nach: ${s.join(' > ')}` };
};

// ---------------------------------------------------------------- Prozentrechnung

const percentEasy = (r: Rng): Raw => {
  const p = pick(r, [10, 20, 25, 50, 75, 100]);
  const g = int(r, 2, 20) * (p === 25 || p === 75 ? 4 : 10);
  const w = (p * g) / 100;
  return { kind: 'prozentwert', caption: calc, prompt: `${p} % von ${g}`, answer: de(w), wrong: [de(g / p < 1 ? w / 2 : g / p), de(w * 2), de(g - w), de(w + 5)], explain: `${p} % sind ${frac(p, 100)} von ${g}, also ${de(w)}` };
};
const percentValue = (r: Rng): Raw => {
  const p = pick(r, [5, 12, 15, 30, 35, 40, 60, 70, 80, 90]);
  const g = int(r, 2, 15) * 20;
  const w = (p * g) / 100;
  return { kind: 'prozentwert', caption: calc, prompt: `${p} % von ${g}`, answer: de(w), wrong: [de(w * 10), de(w / 10), de(g - w), de(w + g / 100), de(w + p)], explain: `${g} · ${p} : 100 = ${de(w)}` };
};
const percentRate = (r: Rng): Raw => {
  const g = pick(r, [20, 25, 40, 50, 80, 200, 300, 400]);
  const p = pick(r, [5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 80].filter((x) => (x * g) % 100 === 0));
  const w = (p * g) / 100;
  return { kind: 'prozentsatz', caption: 'Wie viel Prozent sind das?', prompt: `${w} von ${g}`, answer: `${p} %`, wrong: [`${w} %`, `${100 - p} %`, `${p + 10} %`, `${de(g / w)} %`], explain: `${w} : ${g} · 100 = ${p} %` };
};
const percentBase = (r: Rng): Raw => {
  const p = pick(r, [5, 10, 20, 25, 40, 50, 75]);
  const g = int(r, 2, 15) * 20;
  const w = (p * g) / 100;
  return { kind: 'grundwert', caption: 'Wie groß ist das Ganze?', prompt: `${p} % sind ${de(w)}`, answer: de(g), wrong: [de(w * p), de(w + p), de((w * p) / 100 < 1 ? g * 2 : (w * p) / 100), de(g / 2), de(g + 20)], explain: `${de(w)} : ${p} · 100 = ${g}` };
};
const discount = (r: Rng): Raw => {
  const up = r() < 0.4;
  const p = pick(r, [10, 15, 20, 25, 30, 40]);
  const g = int(r, 2, 12) * 20;
  const w = (g * p) / 100;
  const s = up ? g + w : g - w;
  return { kind: up ? 'erhoehung' : 'rabatt', caption: up ? `Neuer Preis nach ${p} % Erhöhung` : `Neuer Preis mit ${p} % Rabatt`, prompt: `${g} €`, answer: `${de(s)} €`, wrong: [`${de(w)} €`, `${de(up ? g - w : g + w)} €`, `${de(g - (up ? -p : p))} €`, `${de(s + 10)} €`], explain: `${p} % von ${g} € sind ${de(w)} €, das ergibt ${de(s)} €` };
};

// ---------------------------------------------------------------- Gleichungen

const eq = 'Löse nach x auf';
const X = (n: number) => `x = ${de(n)}`;
const eqPlus = (r: Rng): Raw => {
  const x = int(r, 2, 20);
  const a = int(r, 2, 25);
  if (r() < 0.5) return { kind: 'x-plus', caption: eq, prompt: `x + ${a} = ${x + a}`, answer: X(x), wrong: [X(x + 2 * a), X(x + 1), X(x - 1), X(a)], explain: `Auf beiden Seiten ${a} abziehen: x = ${x}` };
  return { kind: 'x-minus', caption: eq, prompt: `x − ${a} = ${x}`, answer: X(x + a), wrong: [X(x - a), X(x), X(x + a - 1), X(x + a + 1)], explain: `Auf beiden Seiten ${a} addieren: x = ${x + a}` };
};
const eqTimes = (r: Rng): Raw => {
  const x = int(r, 2, 12);
  const a = int(r, 2, 9);
  if (r() < 0.65) return { kind: 'x-mal', caption: eq, prompt: `${a}x = ${a * x}`, answer: X(x), wrong: [X(a * x - a), X(a * a * x), X(x + 1), X(x - 1)], explain: `Beide Seiten durch ${a} teilen: x = ${x}` };
  return { kind: 'x-geteilt', caption: eq, prompt: `x : ${a} = ${x}`, answer: X(a * x), wrong: [X(x), X(a + x), X(a * x + a), X(a * x - a)], explain: `Beide Seiten mal ${a}: x = ${a * x}` };
};
const eqTwoStep = (r: Rng): Raw => {
  const x = int(r, 2, 12);
  const a = int(r, 2, 9);
  const b = int(r, 1, 20);
  const minusB = r() < 0.5;
  const c = a * x + (minusB ? -b : b);
  return { kind: 'zwei-schritte', caption: eq, prompt: `${a}x ${minusB ? '−' : '+'} ${b} = ${de(c)}`, answer: X(x), wrong: [X(x + 1), X(x - 1), X(Math.round((c + (minusB ? -b : b)) / a)), X(c - a), X(x + 2)], explain: `Erst ${minusB ? `+ ${b}` : `− ${b}`}: ${a}x = ${a * x}, dann durch ${a}: x = ${x}` };
};
const eqBothSides = (r: Rng): Raw => {
  const x = int(r, 1, 10);
  const c = int(r, 1, 5);
  const a = c + int(r, 1, 5);
  const b = int(r, 1, 15);
  const d = (a - c) * x + b;
  const co = c === 1 ? 'x' : `${c}x`;
  return { kind: 'beide-seiten', caption: eq, prompt: `${a}x + ${b} = ${co} + ${d}`, answer: X(x), wrong: [X(-x), X(x + 1), X(Math.max(1, Math.round((d + b) / (a + c)))), X(x + 3), X(x - 1)], explain: `${co} und ${b} abziehen: ${a - c === 1 ? 'x' : `${a - c}x`} = ${d - b}, also x = ${x}` };
};
const eqBrackets = (r: Rng): Raw => {
  const x = int(r, 1, 10);
  const a = int(r, 2, 6);
  const b = int(r, 1, 9);
  return { kind: 'klammer', caption: eq, prompt: `${a} · (x + ${b}) = ${a * (x + b)}`, answer: X(x), wrong: [X(x + b), X(a * (x + b) - a * b), X(x + 1), X(x - 1), X(x + 2 * b)], explain: `Durch ${a} teilen: x + ${b} = ${x + b}, also x = ${x}` };
};
const eqSquare = (r: Rng): Raw => {
  const x = int(r, 3, 15);
  return { kind: 'quadratisch', caption: 'Positive Lösung', prompt: `x² = ${x * x}`, answer: X(x), wrong: [X((x * x) / 2), X(x + 1), X(x - 1), X(x * 2)], explain: `Wurzel ziehen: x = ${x} (und auch −${x})` };
};

// ---------------------------------------------------------------- Geometrie

const rectangle = (r: Rng): Raw => {
  const a = int(r, 3, 12);
  const b = int(r, 2, a === 3 ? 9 : a - 1);
  if (r() < 0.5) return { kind: 'rechteck-flaeche', caption: 'Flächeninhalt des Rechtecks', prompt: `a = ${a} cm, b = ${b} cm`, answer: `${a * b} cm²`, wrong: [`${2 * (a + b)} cm²`, `${a + b} cm²`, `${a * b + a} cm²`, `${(a * b) / 2} cm²`.replace('.', ',')], explain: `A = a · b = ${a} · ${b} = ${a * b} cm²` };
  return { kind: 'rechteck-umfang', caption: 'Umfang des Rechtecks', prompt: `a = ${a} cm, b = ${b} cm`, answer: `${2 * (a + b)} cm`, wrong: [`${a * b} cm`, `${a + b} cm`, `${2 * a + b} cm`, `${2 * (a + b) + 2} cm`], explain: `u = 2 · (a + b) = 2 · ${a + b} = ${2 * (a + b)} cm` };
};
const squareShape = (r: Rng): Raw => {
  const a = int(r, 3, 12);
  if (r() < 0.5) return { kind: 'quadrat-flaeche', caption: 'Flächeninhalt des Quadrats', prompt: `a = ${a} cm`, answer: `${a * a} cm²`, wrong: [`${4 * a} cm²`, `${2 * a} cm²`, `${a * a + a} cm²`], explain: `A = a² = ${a * a} cm²` };
  return { kind: 'quadrat-umfang', caption: 'Umfang des Quadrats', prompt: `a = ${a} cm`, answer: `${4 * a} cm`, wrong: [`${a * a} cm`, `${2 * a} cm`, `${4 * a + 4} cm`], explain: `u = 4 · a = ${4 * a} cm` };
};
const angleName = (r: Rng): Raw => {
  const [d, name] = pick(r, [[int(r, 20, 80), 'spitzer Winkel'], [90, 'rechter Winkel'], [int(r, 100, 170), 'stumpfer Winkel'], [180, 'gestreckter Winkel']] as [number, string][]);
  return { kind: 'winkelart', caption: 'Welche Winkelart ist das?', prompt: `${d}°`, answer: name, wrong: ['spitzer Winkel', 'rechter Winkel', 'stumpfer Winkel', 'gestreckter Winkel'].filter((n) => n !== name), explain: 'Unter 90° spitz, 90° recht, bis 180° stumpf, 180° gestreckt.' };
};
const shapes = (r: Rng): Raw => {
  const [p, a, w, e] = pick(r, [
    ['Wie viele Ecken hat ein Sechseck?', '6', ['5', '8', '7'], 'Der Name verrät es: sechs Ecken.'],
    ['Wie viele Flächen hat ein Würfel?', '6', ['8', '12', '4'], 'Ein Würfel hat 6 Flächen, 8 Ecken und 12 Kanten.'],
    ['Wie viele Kanten hat ein Würfel?', '12', ['6', '8', '10'], 'Ein Würfel hat 6 Flächen, 8 Ecken und 12 Kanten.'],
    ['Wie viele Ecken hat ein Würfel?', '8', ['6', '12', '4'], 'Ein Würfel hat 6 Flächen, 8 Ecken und 12 Kanten.'],
    ['Wie heißt die Hälfte des Kreisdurchmessers?', 'Radius', ['Umfang', 'Sehne', 'Bogen'], 'Der Durchmesser ist doppelt so lang wie der Radius.'],
    ['Viereck mit vier gleich langen Seiten und rechten Winkeln', 'Quadrat', ['Raute', 'Trapez', 'Rechteck'], 'Eine Raute hat gleiche Seiten, aber meist keine rechten Winkel.'],
  ] as [string, string, string[], string][]);
  return { kind: 'formen', caption: 'Formen und Körper', prompt: p, answer: a, wrong: w, explain: e };
};
const triangleArea = (r: Rng): Raw => {
  const g = int(r, 2, 10) * 2;
  const h = int(r, 3, 12);
  return { kind: 'dreieck-flaeche', caption: 'Flächeninhalt des Dreiecks', prompt: `g = ${g} cm, h = ${h} cm`, answer: `${(g * h) / 2} cm²`, wrong: [`${g * h} cm²`, `${g + h} cm²`, `${(g * h) / 2 + h} cm²`], explain: `A = g · h : 2 = ${g * h} : 2 = ${(g * h) / 2} cm²` };
};
const triangleAngle = (r: Rng): Raw => {
  const a = int(r, 5, 16) * 5;
  const b = int(r, 5, 15) * 5;
  const c = 180 - a - b;
  return { kind: 'winkelsumme', caption: 'Dritter Winkel im Dreieck', prompt: `α = ${a}°, β = ${b}°`, answer: `${c}°`, wrong: [`${360 - a - b}°`, `${a + b}°`, `${c + 10}°`, `${c - 5}°`], explain: `Die Winkelsumme ist 180°: 180° − ${a}° − ${b}° = ${c}°` };
};
const cuboid = (r: Rng): Raw => {
  const a = int(r, 2, 8), b = int(r, 2, 8), c = int(r, 2, 6);
  return { kind: 'quader-volumen', caption: 'Volumen des Quaders', prompt: `${a} cm × ${b} cm × ${c} cm`, answer: `${a * b * c} cm³`, wrong: [`${a + b + c} cm³`, `${2 * (a * b + b * c + a * c)} cm³`, `${a * b * c + a * b} cm³`, `${a * b} cm³`], explain: `V = a · b · c = ${a * b * c} cm³` };
};
const circle = (r: Rng): Raw => {
  const k = int(r, 2, 10);
  if (r() < 0.5) return { kind: 'kreis-umfang', caption: 'Umfang des Kreises (π ≈ 3,14)', prompt: `r = ${k} cm`, answer: `${de(2 * 3.14 * k)} cm`, wrong: [`${de(3.14 * k)} cm`, `${de(3.14 * k * k)} cm`, `${de(4 * 3.14 * k)} cm`], explain: `u = 2 · π · r ≈ ${de(2 * 3.14 * k)} cm` };
  return { kind: 'kreis-flaeche', caption: 'Fläche des Kreises (π ≈ 3,14)', prompt: `r = ${k} cm`, answer: `${de(3.14 * k * k)} cm²`, wrong: [`${de(2 * 3.14 * k)} cm²`, `${de(3.14 * 4 * k * k)} cm²`, `${de(3.14 * k)} cm²`], explain: `A = π · r² ≈ ${de(3.14 * k * k)} cm²` };
};
const pythagoras = (r: Rng): Raw => {
  const [a, b, c] = pick(r, [[3, 4, 5], [6, 8, 10], [5, 12, 13], [9, 12, 15], [8, 15, 17], [12, 16, 20], [7, 24, 25]] as const);
  if (r() < 0.6) return { kind: 'pythagoras', caption: 'Hypotenuse im rechtwinkligen Dreieck', prompt: `a = ${a} cm, b = ${b} cm`, answer: `${c} cm`, wrong: [`${a + b} cm`, `${c + 1} cm`, `${b + 2 === c ? c + 2 : b + 2} cm`, `${a * a + b * b} cm`], explain: `c² = a² + b² = ${a * a + b * b}, also c = ${c} cm` };
  return { kind: 'pythagoras', caption: 'Fehlende Kathete im rechtwinkligen Dreieck', prompt: `c = ${c} cm, a = ${a} cm`, answer: `${b} cm`, wrong: [`${c - a} cm`, `${b + 1} cm`, `${c + a} cm`, `${b - 1} cm`], explain: `b² = c² − a² = ${b * b}, also b = ${b} cm` };
};
const cubeVolume = (r: Rng): Raw => {
  const a = int(r, 2, 6);
  return { kind: 'wuerfel-volumen', caption: 'Volumen des Würfels', prompt: `a = ${a} cm`, answer: `${a ** 3} cm³`, wrong: [`${a * a} cm³`, `${3 * a} cm³`, `${6 * a * a} cm³`, `${a ** 3 + a} cm³`], explain: `V = a³ = ${a ** 3} cm³` };
};

export const MATHE: readonly TaskSource[] = [
  source('mathe.grund', { 1: [plus(100), minus(100), times(2, 10, 2, 10), divide(2, 10, 2, 10)], 2: [plus(1000), minus(1000), times(11, 25, 3, 9), divide(3, 12, 5, 20), order], 3: [times(12, 25, 11, 19), divide(6, 15, 11, 30), brackets, negative, square, order] }),
  source('mathe.brueche', { 1: [reduce, expand, sameDenominator, fracOf], 2: [unlike(1), unlike(-1), fracTimes, toDecimal, fracOf, compare], 3: [fracDivide, unlike(1), unlike(-1), fracTimes, toDecimal] }),
  source('mathe.prozent', { 1: [percentEasy], 2: [percentValue, percentRate, percentEasy], 3: [percentBase, discount, percentRate, percentValue] }),
  source('mathe.gleichungen', { 1: [eqPlus, eqTimes], 2: [eqTwoStep, eqTimes, eqTwoStep], 3: [eqBothSides, eqBrackets, eqSquare] }),
  source('mathe.geometrie', { 1: [rectangle, squareShape, angleName, shapes], 2: [triangleArea, triangleAngle, cuboid, cubeVolume, rectangle], 3: [circle, pythagoras, cuboid, triangleAngle] }),
];
