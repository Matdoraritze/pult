import { z } from "zod";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { aiImagesAvailable, generateAiImage } from "@/lib/images/ai";
import { QUOTAS, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 120;

const Body = z.object({ prompt: z.string().trim().min(3, "Bitte beschreibe das Bild.").max(600) });

export const POST = handler(async (req) => {
  const me = await requireUser();
  if (!aiImagesAvailable()) throw new HttpError(503, "KI-Bilder sind noch nicht eingerichtet.", "not_configured");
  const body = await parseBody(req, Body, 10_000);
  const rl = await rateLimit(`aiimg:${me.id}:${new Date().toISOString().slice(0, 10)}`, QUOTAS.images, 86400);
  if (!rl.ok) throw new HttpError(429, "Tageslimit für KI-Bilder erreicht.");
  try {
    const image = await generateAiImage(me.id, body.prompt);
    return json({ image });
  } catch (e) {
    console.error("[aiimg]", e);
    throw new HttpError(502, "Das Bild konnte nicht erstellt werden. Bitte versuche es erneut.");
  }
});
