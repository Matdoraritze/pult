import { handler, HttpError, json, requireUser } from "@/lib/http";
import { MAX_UPLOAD_BYTES, storeImage } from "@/lib/images/store";
import { rateLimit } from "@/lib/rate-limit";

export const POST = handler(async (req) => {
  const me = await requireUser();
  const rl = await rateLimit(`upload:${me.id}`, 120, 3600);
  if (!rl.ok) throw new HttpError(429, "Zu viele Uploads. Bitte später erneut versuchen.");
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_UPLOAD_BYTES + 100_000) throw new HttpError(413, "Das Bild ist zu groß (max. 12 MB).");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Keine Datei erhalten.");
  if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, "Das Bild ist zu groß (max. 12 MB).");
  if (!/^image\//.test(file.type)) throw new HttpError(415, "Bitte lade eine Bilddatei hoch (JPG, PNG, WebP, HEIC).");
  try {
    const stored = await storeImage(me.id, Buffer.from(await file.arrayBuffer()), "upload");
    return json({ image: { url: stored.url, provider: "upload", width: stored.width, height: stored.height, alt: file.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120) } }, 201);
  } catch {
    throw new HttpError(415, "Dieses Bildformat wird nicht unterstützt.");
  }
});
