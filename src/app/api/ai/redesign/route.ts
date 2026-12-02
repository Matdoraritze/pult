import { z } from "zod";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { AiError, isAiConfigured } from "@/lib/ai/claude";
import { redesignDeck } from "@/lib/ai/edit";
import { loadOwned } from "@/lib/presentations";
import { QUOTAS, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 120;
const Body = z.object({ presentationId: z.string().max(64), instruction: z.string().trim().max(600).optional() });

export const POST = handler(async (req) => {
  const me = await requireUser();
  if (!isAiConfigured()) throw new HttpError(503, "Die KI ist noch nicht eingerichtet.", "not_configured");
  const body = await parseBody(req, Body, 10_000);
  const rl = await rateLimit(`theme:${me.id}:${new Date().toISOString().slice(0, 10)}`, QUOTAS.themes, 86400);
  if (!rl.ok) throw new HttpError(429, "Tageslimit für KI-Designs erreicht.");
  const p = await loadOwned(body.presentationId, me.id);
  try {
    const res = await redesignDeck({ title: p.title, slides: p.slides, theme: p.theme, instruction: body.instruction });
    return json(res);
  } catch (e) {
    if (e instanceof AiError) throw new HttpError(502, e.message);
    throw e;
  }
});
