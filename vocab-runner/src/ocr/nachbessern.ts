// Verschluckte Leerzeichen in erkanntem Text wieder einsetzen („undwurdemit nur 24Jahren“ → „und wurde mit nur 24 Jahren“).
// Bei Blocksatz stehen Wörter manchmal so eng, dass die Texterkennung keine Lücke sieht. Geändert wird nur, was
// eindeutig ist. Ausgetauscht wird nur, was mitten in einem Wort kein Buchstabe ist („Bevö1kerung“, „erk|ärte“).

/** Kleine Wörter, an denen getrennt werden darf */
const SMALL = new Set(
  'und oder aber der die das des dem den ein eine einen einer eines einem in im am an auf aus bei mit nach von vom vor zu zum zur für über unter durch gegen um als wie wurde wurden war waren ist sind hat hatte hatten sich nicht nur auch noch er sie es sein seine seinen seiner ihr ihre ihren wird werden dass weil wenn'.split(' '),
);
/** Echte Wörter, die sich aus kleinen zusammensetzen lassen */
const REAL = new Set(
  'wieder wiederum beider indem nachdem seitdem zudem außerdem trotzdem mitunter durchaus überaus voraus vorbei vorüber heraus derer derdie anderer unterdem umso sowie zumal zugegen insein darum warum worum hierum überein miteinander nacheinander untereinander durcheinander voneinander aneinander beieinander füreinander gegeneinander'.split(' '),
);

/** kürzeste Zerlegung in kleine Wörter; null, wenn sie nicht aufgeht */
function split(s: string): string[] | null {
  const best: (string[] | null)[] = [[]];
  for (let end = 1; end <= s.length; end++) {
    best[end] = null;
    for (let from = Math.max(0, end - 7); from < end; from++) {
      const before = best[from];
      const part = s.slice(from, end);
      if (before && (SMALL.has(part) || REAL.has(part)) && (!best[end] || before.length + 1 < best[end]!.length)) best[end] = [...before, part];
    }
  }
  return best[s.length];
}

/**
 * Ziffern und Striche mitten im Wort sind verlesene Buchstaben: „Bevö1kerung“, „erk|ärte“, „Revo1ution“, „R0hstoff“.
 * Nur zwischen Kleinbuchstaben (oder nach dem Anfangsbuchstaben), damit Formeln („H2O“), Maße und Nummern unangetastet bleiben.
 */
export const letters = (text: string) =>
  text
    // „d|e“, „s|e“
    .replace(/(^|[^\p{L}\d])([DdSsWw])\|e(?!\p{L})/gu, '$1$2ie')
    .replace(/(\p{L}\p{Ll})[1|!](?=\p{Ll}{2})/gu, '$1l')
    .replace(/(\p{L})\|(?=\p{Ll})/gu, '$1l')
    .replace(/(\p{Ll}{2})0(?=\p{Ll}{2})/gu, '$1o')
    .replace(/(^|[^\p{L}\d])(\p{Lu})0(?=\p{Ll}{3})/gu, '$1$2o')
    // „|m Jahr“, „|n Paris“, „|hre“
    .replace(/(^|[^\p{L}\d|])\|(?=(?:m|n|st|hre?[nmrs]?)(?!\p{L}))/gu, '$1I');

/** Am Zeilenende getrennte Wörter zusammenfügen („Napo-⏎leon“), „Vor- und Nachteile“ bleibt stehen */
export const unhyphen = (text: string) => text.replace(/(\p{Ll})[-\u2010\u2011\u00ad]\n(?!(?:und|oder|bzw)\b)(\p{Ll}+[,.;:!?]?)[ \n]?/gu, '$1$2\n');

export function spaceOut(text: string): string {
  let t = text
    // „fehlte,starben“, „gab.Der“ (nicht „z.B.“)
    .replace(/(\p{Ll}),(\p{L})/gu, '$1, $2')
    .replace(/(\p{Ll}{3})([.;:!?])(\p{Lu}\p{Ll})/gu, '$1$2 $3')
    // „24Jahren“, „1799stürzte“, „Jahr1815“ (nicht „1920er“, „19tes“)
    .replace(/(\d)(\p{Lu}\p{Ll}{2})/gu, '$1 $2')
    .replace(/(\d)(?!(?:er|ers|ern|te[rnsm]?|ste[rnsm]?|jährig\p{L}*|mal|fach)\b)(\p{Ll}{3})/gu, '$1 $2')
    .replace(/(\p{Ll}{2})(\d{4})(?!\d)/gu, '$1 $2')
    // „meistenSoldaten“
    .replace(/(\p{Ll}{3})(\p{Lu}\p{Ll}{2})/gu, '$1 $2');
  // Wörter, die im Text für sich allein vorkommen: „Napoleoninder“ → „Napoleon in der“
  const words = new Map<string, number>();
  for (const [w] of t.matchAll(/\p{L}+/gu)) words.set(w, (words.get(w) ?? 0) + 1);
  t = t.replace(/\p{L}{6,}/gu, (w) => {
    if ((words.get(w) ?? 0) > 1 || SMALL.has(w) || REAL.has(w.toLowerCase())) return w;
    if (/^\p{Ll}/u.test(w)) {
      const parts = split(w);
      return parts && parts.length > 1 ? parts.join(' ') : w;
    }
    for (let i = w.length - 3; i >= 4; i--) {
      const head = w.slice(0, i);
      if (!words.has(head)) continue;
      const tail = w.slice(i);
      const parts = split(tail);
      // „Lehrerin“ bleibt „Lehrerin“: eine einzelne Endung muss ein deutliches Wort sein
      if (parts && (parts.length > 1 || /^(?:und|oder|wurde|wurden|der|die|das|dem|den|nicht|nach|durch|gegen|waren|hatte|hatten|für)$/.test(tail))) return `${head} ${parts.join(' ')}`;
    }
    return w;
  });
  return t;
}
