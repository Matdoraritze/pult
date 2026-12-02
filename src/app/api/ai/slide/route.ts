import { z } from "zod";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { AiError, isAiConfigured } from "@/lib/ai/claude";
import { editSlide, imageForSlide } from "@/lib/ai/edit";
import { loadOwned } from "@/lib/presentations";
import { QUOTAS, rateLimit } from "@/lib/rate-limit";
import { LAYOUTS } from "@/lib/slides/types";

export const maxDuration = 120;

const Body = z.object({
  presentationId: z.string().max(64),
  index: z.number().int().min(0).max(80),
  action: z.enum(["improve", "shorten", "expand", "simplify", "formal", "visual", "custom", "layout", "new"]),
  instruction: z.string().trim().max(1000).optional(),
  layout: z.enum(LAYOUTS).optional(),
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  if (!isAiConfigured()) throw new HttpError(503, "Die KI ist noch nicht eingerichtet.", "not_configured");
  const body = await parseBody(req, Body, 20_000);
  if ((body.action === "custom" || body.action === "new") && !body.instruction && !body.layout) throw new HttpError(400, "Bitte beschreibe, was die KI tun soll.");
  if (body.action === "layout" && !body.layout) throw new HttpError(400, "Bitte wähle ein Layout.");
  const rl = await rateLimit(`slideai:${me.id}:${new Date().toISOString().slice(0, 10)}`, QUOTAS.slideAi, 86400);
  if (!rl.ok) throw new HttpError(429, "Tageslimit für KI-Bearbeitungen erreicht.");
  const p = await loadOwned(body.presentationId, me.id);
  if (body.action !== "new" && !p.slides[body.index]) throw new HttpError(404, "Folie nicht gefunden.");
  try {
    const slide = await editSlide({ title: p.title, slides: p.slides, index: body.index, action: body.action, instruction: body.instruction, layout: body.layout });
    if (body.action === "new" && !slide.image) {
      const img = await imageForSlide(slide);
      if (img) slide.image = img;
      else if (slide.layout === "image-full" || slide.layout === "image-text") slide.layout = "bullets";
    }
    return json({ slide });
  } catch (e) {
    if (e instanceof AiError) throw new HttpError(502, e.message);
    throw e;
  }
});
