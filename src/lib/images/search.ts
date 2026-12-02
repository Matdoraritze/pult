import "server-only";
import type { ImageRef } from "../slides/types";

const UA = "PultPresentationBuilder/1.0 (+https://github.com/; image search for slide decks)";

export const ALLOWED_IMAGE_HOSTS = [
  "upload.wikimedia.org",
  "images.pexels.com",
  "images.unsplash.com",
  "live.staticflickr.com",
  "farm1.staticflickr.com",
  "farm2.staticflickr.com",
  "farm3.staticflickr.com",
  "farm4.staticflickr.com",
  "farm5.staticflickr.com",
  "farm6.staticflickr.com",
  "farm7.staticflickr.com",
  "farm8.staticflickr.com",
  "farm9.staticflickr.com",
  "fal.media",
  "v3.fal.media",
  "v3b.fal.media",
];

async function getJson(url: string, headers: Record<string, string> = {}, timeoutMs = 9000): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json", ...headers }, signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

function stripHtml(s: string | undefined) {
  return (s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

const FREE_LICENSE = /^(cc0|public domain|pd|cc[ -]by(-sa)?|cc by(-sa)? [0-9.]+|attribution)/i;

export interface ImageCandidate extends ImageRef {
  thumb?: string;
  score?: number;
}

function score(w?: number, h?: number) {
  if (!w || !h) return 0;
  const ar = w / h;
  let s = Math.min(1, w / 1920);
  if (ar >= 1.2 && ar <= 2.1) s += 0.6;
  else if (ar >= 0.9) s += 0.3;
  return s;
}

export async function searchWikimedia(query: string, limit = 12): Promise<ImageCandidate[]> {
  const q = `${query} filetype:bitmap -map -logo -diagram -chart -flag -coat`;
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: q,
      gsrnamespace: "6",
      gsrlimit: String(Math.min(30, limit * 2)),
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata",
      iiurlwidth: "1920",
      iiextmetadatafilter: "LicenseShortName|Artist|ImageDescription|ObjectName",
      origin: "*",
    });
  const data = (await getJson(url)) as {
    query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: Array<Record<string, unknown>> }> };
  };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: ImageCandidate[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0] as
      | { url: string; thumburl?: string; width: number; height: number; mime: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }
      | undefined;
    if (!ii || !/image\/(jpeg|png)/.test(ii.mime) || ii.width < 900 || ii.height < 500) continue;
    const meta = ii.extmetadata ?? {};
    const license = stripHtml(meta.LicenseShortName?.value);
    if (license && !FREE_LICENSE.test(license)) continue;
    const artist = stripHtml(meta.Artist?.value).slice(0, 120);
    const name = stripHtml(meta.ObjectName?.value) || p.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "");
    out.push({
      url: ii.thumburl ?? ii.url,
      thumb: ii.thumburl ?? ii.url,
      provider: "wikimedia",
      alt: name.slice(0, 200),
      credit: [artist || "Wikimedia Commons", license].filter(Boolean).join(" · "),
      creditUrl: ii.descriptionurl,
      license: license || undefined,
      width: ii.width,
      height: ii.height,
      query,
      score: score(ii.width, ii.height),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function searchPexels(query: string, limit = 12): Promise<ImageCandidate[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return [];
  const url = "https://api.pexels.com/v1/search?" + new URLSearchParams({ query, per_page: String(limit), orientation: "landscape" });
  const data = (await getJson(url, { Authorization: key })) as {
    photos?: Array<{ width: number; height: number; url: string; alt?: string; photographer: string; photographer_url: string; src: Record<string, string> }>;
  };
  return (data.photos ?? []).map((p) => ({
    url: p.src.large2x ?? p.src.original,
    thumb: p.src.medium,
    provider: "pexels" as const,
    alt: p.alt?.slice(0, 200),
    credit: `${p.photographer} · Pexels`,
    creditUrl: p.url,
    license: "Pexels-Lizenz",
    width: p.width,
    height: p.height,
    query,
    score: score(p.width, p.height) + 0.3,
  }));
}

export async function searchUnsplash(query: string, limit = 12): Promise<ImageCandidate[]> {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return [];
  const url = "https://api.unsplash.com/search/photos?" + new URLSearchParams({ query, per_page: String(limit), orientation: "landscape", content_filter: "high" });
  const data = (await getJson(url, { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" })) as {
    results?: Array<{ width: number; height: number; alt_description?: string; urls: Record<string, string>; links: { html: string }; user: { name: string } }>;
  };
  return (data.results ?? []).map((p) => ({
    url: p.urls.regular.replace(/w=\d+/, "w=1920"),
    thumb: p.urls.small,
    provider: "unsplash" as const,
    alt: p.alt_description?.slice(0, 200),
    credit: `${p.user.name} · Unsplash`,
    creditUrl: p.links.html,
    license: "Unsplash-Lizenz",
    width: p.width,
    height: p.height,
    query,
    score: score(p.width, p.height) + 0.3,
  }));
}

export async function searchOpenverse(query: string, limit = 12): Promise<ImageCandidate[]> {
  const url =
    "https://api.openverse.org/v1/images/?" +
    new URLSearchParams({ q: query, page_size: String(Math.min(20, limit * 2)), license_type: "commercial,modification", mature: "false", aspect_ratio: "wide" });
  const data = (await getJson(url)) as {
    results?: Array<{ url: string; thumbnail?: string; width?: number; height?: number; title?: string; creator?: string; license: string; license_version?: string; foreign_landing_url?: string }>;
  };
  const out: ImageCandidate[] = [];
  for (const r of data.results ?? []) {
    let host = "";
    try {
      host = new URL(r.url).host;
    } catch {
      continue;
    }
    if (!ALLOWED_IMAGE_HOSTS.includes(host)) continue;
    if ((r.width ?? 0) < 900) continue;
    const lic = `CC ${r.license.toUpperCase()} ${r.license_version ?? ""}`.trim();
    out.push({
      url: r.url,
      thumb: r.thumbnail,
      provider: "openverse",
      alt: r.title?.slice(0, 200),
      credit: [r.creator, lic].filter(Boolean).join(" · "),
      creditUrl: r.foreign_landing_url,
      license: lic,
      width: r.width,
      height: r.height,
      query,
      score: score(r.width, r.height),
    });
    if (out.length >= limit) break;
  }
  return out;
}

async function safe(p: Promise<ImageCandidate[]>) {
  try {
    return await p;
  } catch (e) {
    console.warn("[images] provider failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Search across providers. "archive" prefers Wikimedia, "stock" prefers Pexels/Unsplash. */
export async function searchImages(query: string, kind: "stock" | "archive" = "stock", limit = 12): Promise<ImageCandidate[]> {
  const stock = !!(process.env.PEXELS_API_KEY || process.env.UNSPLASH_ACCESS_KEY);
  const [wiki, pexels, unsplash] = await Promise.all([
    safe(searchWikimedia(query, limit)),
    safe(searchPexels(query, limit)),
    safe(searchUnsplash(query, limit)),
  ]);
  let list: ImageCandidate[];
  if (kind === "archive" || !stock) list = [...wiki, ...pexels, ...unsplash];
  else list = [...pexels, ...unsplash, ...wiki];
  if (list.length < 4) list = [...list, ...(await safe(searchOpenverse(query, limit)))];
  return list.slice(0, limit * 2);
}

/** Pick the best single image for a slide, avoiding images already used in the deck. */
export async function findImage(query: string, kind: "stock" | "archive", used: Set<string>): Promise<ImageRef | null> {
  const candidates = await searchImages(query, kind, 10);
  const fresh = candidates.filter((c) => !used.has(c.url));
  if (!fresh.length) return null;
  // keep provider order (relevance) but prefer good shapes among the top results
  const top = fresh.slice(0, 5).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const pick = top[0];
  used.add(pick.url);
  const ref: ImageRef = { ...pick };
  delete (ref as ImageCandidate).thumb;
  delete (ref as ImageCandidate).score;
  return ref;
}
