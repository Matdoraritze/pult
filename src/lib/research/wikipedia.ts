"use client";

import { fetchRetry } from "./fetch-retry";

// Free research source: Wikipedia API (CORS enabled, no key). Gives the local
// model real facts to work with instead of relying on its own memory.

export interface WikiSection {
  title: string;
  text: string;
}
export interface WikiArticle {
  title: string;
  url: string;
  lang: string;
  summary: string;
  sections: WikiSection[];
}

const SKIP = /^(literatur|weblinks|einzelnachweise|siehe auch|anmerkungen|quellen|fußnoten|filmografie|diskografie|werke|rezeption in der populärkultur|references|external links|see also|further reading|notes|bibliography)$/i;

async function api(lang: string, params: Record<string, string>, signal?: AbortSignal) {
  const url = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ ...params, format: "json", origin: "*" });
  const headers: Record<string, string> = { "Api-User-Agent": "Pult/1.0 (presentation builder; static web app)" };
  if (typeof window === "undefined") headers["User-Agent"] = headers["Api-User-Agent"];
  const res = await fetchRetry(url, { signal, headers });
  if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
  return res.json();
}

/** Extract the actual topic from a request like "Erstelle eine Präsentation über X für Klasse 9". */
export function topicOf(prompt: string): string {
  let t = prompt
    .replace(/\s+/g, " ")
    .replace(/^(bitte\s+)?(erstelle|mache|generiere|baue|schreibe|plane)\s+(mir\s+|uns\s+)?(bitte\s+)?(eine[nm]?\s+)?(kurze[nm]?\s+|ausführliche[nm]?\s+)?(präsentation|vortrag|referat|folien|präsi|powerpoint)\s*(über|zu[mr]?|zum thema|für das thema|:)?\s*/i, "")
    .replace(/^(präsentation|vortrag|referat)\s+(über|zu[mr]?)\s+/i, "")
    .trim();
  t = t.replace(/\s+für\s+(eine?n?\s+|die\s+|den\s+|meine?n?\s+)?(\d+\.\s*)?(klasse|jahrgang|stufe|schüler|studierende|studenten|lehrer|kollegen|kunden|team|chef|uni|schule|meeting|präsentation|referat|vortrag)\b.*$/i, "");
  t = t.split(/\s+[–—-]\s+|:\s|\s+\(|(?<!\d)\.\s/)[0];
  t = t.replace(/[.!?]+$/, "").trim();
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return (t || prompt).slice(0, 120);
}

export async function findArticle(topic: string, lang = "de", signal?: AbortSignal): Promise<WikiArticle | null> {
  const search = await api(lang, { action: "query", list: "search", srsearch: topic, srlimit: "5", srprop: "" }, signal);
  const hits: { title: string }[] = search?.query?.search ?? [];
  if (!hits.length) return null;
  const pick = hits.find((h) => !/\(Begriffsklärung\)|\(disambiguation\)/i.test(h.title)) ?? hits[0];
  const data = await api(
    lang,
    { action: "query", prop: "extracts|info", inprop: "url", explaintext: "1", exsectionformat: "wiki", redirects: "1", titles: pick.title },
    signal,
  );
  const page = Object.values(data?.query?.pages ?? {})[0] as { title: string; extract?: string; fullurl?: string } | undefined;
  if (!page?.extract) return null;
  const parts = page.extract.split(/\n(={2,4})\s*(.+?)\s*\1\n/);
  const summary = parts[0].trim();
  const sections: WikiSection[] = [];
  for (let i = 1; i + 2 < parts.length + 1; i += 3) {
    const level = parts[i]?.length ?? 2;
    const title = (parts[i + 1] ?? "").trim();
    const text = (parts[i + 2] ?? "").trim();
    if (!title || SKIP.test(title)) continue;
    if (level > 3 && sections.length) {
      sections[sections.length - 1].text += `\n${title}: ${text}`;
      continue;
    }
    if (text.length < 80 && level === 2) {
      // heading with only sub sections: merge them later
      sections.push({ title, text });
      continue;
    }
    if (level === 3 && sections.length && sections[sections.length - 1].text.length < 2500) {
      sections[sections.length - 1].text += `\n${title}: ${text}`;
      continue;
    }
    sections.push({ title, text });
  }
  return {
    title: page.title,
    url: page.fullurl ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title)}`,
    lang,
    summary: summary.slice(0, 4000),
    sections: sections.filter((s) => s.text.length > 40).slice(0, 24),
  };
}

const STOP = new Set("der die das und oder ein eine einer eines in im am an auf aus bei mit von vom zum zur für über unter nach vor wie was wer warum ist sind wird werden hat haben the of and in on for to a an is are".split(" "));

function words(s: string) {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Pick the most relevant article text for a slide (simple keyword overlap). */
export function relevantText(article: WikiArticle | null, query: string, maxChars = 1400): string {
  if (!article) return "";
  const q = new Set(words(query));
  let best = { score: -1, text: article.summary };
  for (const s of article.sections) {
    const w = words(s.title + " " + s.text.slice(0, 1500));
    let score = 0;
    for (const x of w) if (q.has(x)) score += 1;
    score += words(s.title).filter((x) => q.has(x)).length * 4;
    if (score > best.score) best = { score, text: `${s.title}: ${s.text}` };
  }
  const text = best.score > 0 ? best.text : article.summary;
  return trimTo(text, maxChars);
}

export function trimTo(text: string, maxChars: number) {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"));
  return (end > maxChars * 0.5 ? cut.slice(0, end + 1) : cut) + " …";
}

/** Split a text into clean sentences (for the rule-based fallback). */
export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9„"])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 25 && s.length < 260 && !/^(siehe|vgl\.)/i.test(s));
}
