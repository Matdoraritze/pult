// In welcher Sprache steht ein Text? Die Regeln zum Fragenbilden kennen nur deutsche Sätze – das soll die App ehrlich
// sagen, statt aus englischen Sätzen Unsinn zu machen. Gezählt werden kleine, häufige Wörter.

export type Tongue = 'Englisch' | 'Französisch' | 'Spanisch' | 'Latein' | 'Italienisch';

const set = (s: string) => new Set(s.split(' '));
const GERMAN = set('der die das und ist sind war waren wird werden wurde wurden ein eine einen einem einer eines nicht mit von auf für im am zum zur vom beim sich als auch bei nach aus durch dass wenn weil über unter zwischen oder aber den dem des es er sie wie man haben hat hatte kann können ihre seine diese dieser');
const OTHERS: Readonly<Record<Tongue, ReadonlySet<string>>> = {
  Englisch: set('the of and is are was were to that this these those with from by for which it its they their he she his her you we be been has have had not or as at into when what who how there than can will would because'),
  Französisch: set('le la les des du et est sont une dans que qui pour pas sur avec au aux ce cette ces il elle ils elles nous vous été était plus par ne se son sa ses leur mais ou'),
  Spanisch: set('el la los las y es son una que en del por con para no se su sus al como más pero fue era este esta estos ellos muy también lo'),
  Latein: set('et est sunt non cum quod qui quae ad ex ab sed ut atque enim erat erant esse eius autem nec neque ille illa hic haec hoc quam'),
  Italienisch: set('il lo la gli le di che è sono una un per con non del della dei delle nel nella si da al come più ma anche questo questa'),
};

/** Fremdsprache eines Absatzes; null heißt deutsch, gemischt oder zu kurz, um es zu sagen */
export function foreignTongue(text: string): Tongue | null {
  const list = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (list.length < 6) return null;
  const count = (s: ReadonlySet<string>) => list.reduce((n, w) => n + (s.has(w) ? 1 : 0), 0);
  const german = count(GERMAN);
  const [name, n] = (Object.entries(OTHERS) as [Tongue, ReadonlySet<string>][]).map(([k, s]): [Tongue, number] => [k, count(s)]).sort((x, y) => y[1] - x[1])[0];
  return n >= 2 && n / list.length >= 0.14 && n >= german * 2.5 ? name : null;
}
