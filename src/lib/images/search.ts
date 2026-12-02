"use client";

import type { ImageRef } from "../slides/types";
import { fetchRetry } from "../research/fetch-retry";

// Image search directly from the browser. Wikimedia Commons is free, needs no
// key and serves images with CORS headers (required for PDF/PPTX export).

export interface ImageCandidate extends ImageRef {
  thumb?: string;
  score?: number;
}

const FREE_LICENSE = /^(cc0|public domain|pd|cc[ -]by(-sa)?|cc by(-sa)? [0-9.]+|attribution|gemeinfrei)/i;

function stripHtml(s: string | undefined) {
  return (s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function shapeScore(w?: number, h?: number) {
  if (!w || !h) return 0;
  const ar = w / h;
  let s = Math.min(1, w / 1920);
  if (ar >= 1.2 && ar <= 2.1) s += 0.6;
  else if (ar >= 0.9) s += 0.3;
  return s;
}

export async function searchWikimedia(query: string, limit = 18, signal?: AbortSignal): Promise<ImageCandidate[]> {
  const q = `${query} filetype:bitmap -map -logo -diagram -chart -flag -coat -signature`;
  const url =
    "https://commons.wikimedia.org/w/api.php?" +
    new URLSearchParams({
      action: "query",
      format: "json",
      generator: "search",
      gsrsearch: q,
      gsrnamespace: "6",
      gsrlimit: String(Math.min(40, limit * 2)),
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata",
      iiurlwidth: "1920",
      iiextmetadatafilter: "LicenseShortName|Artist|ObjectName",
      origin: "*",
    });
  const headers: Record<string, string> = { "Api-User-Agent": "Pult/1.0 (presentation builder; static web app)" };
  if (typeof window === "undefined") headers["User-Agent"] = headers["Api-User-Agent"];
  const res = await fetchRetry(url, { signal, headers });
  if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
  const data = (await res.json()) as {
    query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: Array<Record<string, unknown>> }> };
  };
  const pages = Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const out: ImageCandidate[] = [];
  for (const p of pages) {
    const ii = p.imageinfo?.[0] as
      | { url: string; thumburl?: string; width: number; height: number; mime: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }
      | undefined;
    if (!ii || !/image\/(jpeg|png)/.test(ii.mime) || ii.width < 800 || ii.height < 450) continue;
    const meta = ii.extmetadata ?? {};
    const license = stripHtml(meta.LicenseShortName?.value);
    if (license && !FREE_LICENSE.test(license)) continue;
    const artist = stripHtml(meta.Artist?.value).slice(0, 120);
    const name = stripHtml(meta.ObjectName?.value) || p.title.replace(/^(File|Datei):/, "").replace(/\.[a-z]+$/i, "");
    const thumb = ii.thumburl ?? ii.url;
    out.push({
      url: thumb,
      thumb: thumb.replace(/\/1920px-/, "/500px-"),
      provider: "wikimedia",
      alt: name.slice(0, 200),
      credit: [artist || "Wikimedia Commons", license].filter(Boolean).join(" · "),
      creditUrl: ii.descriptionurl,
      license: license || undefined,
      width: ii.width,
      height: ii.height,
      query,
      score: shapeScore(ii.width, ii.height),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** Best single image for a slide, avoiding duplicates within a deck. */
export async function findImage(query: string, used: Set<string>, signal?: AbortSignal): Promise<ImageRef | null> {
  let candidates = await searchWikimedia(query, 10, signal);
  if (candidates.length < 2) {
    const shorter = query.split(/\s+/).slice(0, 2).join(" ");
    if (shorter !== query) candidates = [...candidates, ...(await searchWikimedia(shorter, 10, signal))];
  }
  const fresh = candidates.filter((c) => !used.has(c.url));
  if (!fresh.length) return null;
  const top = fresh.slice(0, 5).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const pick: ImageCandidate = { ...top[0] };
  used.add(pick.url);
  delete pick.thumb;
  delete pick.score;
  return pick;
}
