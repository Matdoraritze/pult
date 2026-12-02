import { handler, HttpError, json, requireUser } from "@/lib/http";
import { searchImages } from "@/lib/images/search";
import { rateLimit } from "@/lib/rate-limit";

export const GET = handler(async (req) => {
  const me = await requireUser();
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  const kind = req.nextUrl.searchParams.get("kind") === "archive" ? "archive" : "stock";
  if (!q) throw new HttpError(400, "Bitte gib einen Suchbegriff ein.");
  const rl = await rateLimit(`imgsearch:${me.id}`, 300, 3600);
  if (!rl.ok) throw new HttpError(429, "Zu viele Suchanfragen. Bitte kurz warten.");
  const results = await searchImages(q, kind, 18);
  return json({ results });
});
