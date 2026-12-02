import { z } from "zod";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { generateTheme } from "@/lib/ai/generate";
import { AiError, isAiConfigured } from "@/lib/ai/claude";
import { QUOTAS, rateLimit } from "@/lib/rate-limit";
import { getBuiltinTheme, themeFromAccent } from "@/lib/slides/themes";

export const maxDuration = 120;
const Body = z.object({ description: z.string().trim().min(3, "Bitte beschreibe die gewünschte Vorlage.").max(600) });

export const POST = handler(async (req) => {
  const me = await requireUser();
  if (!isAiConfigured()) throw new HttpError(503, "Die KI ist noch nicht eingerichtet.", "not_configured");
  const body = await parseBody(req, Body, 10_000);
  const rl = await rateLimit(`theme:${me.id}:${new Date().toISOString().slice(0, 10)}`, QUOTAS.themes, 86400);
  if (!rl.ok) throw new HttpError(429, "Tageslimit für KI-Vorlagen erreicht.");
  if (process.env.AI_PROVIDER === "mock") {
    const d = body.description.toLowerCase();
    const dark = /dunkel|schwarz|nacht|dark/.test(d);
    const accent = /rot|red/.test(d) ? "#E0362C" : /grün|green/.test(d) ? "#2B8A57" : /gelb|gold/.test(d) ? "#D9A520" : /lila|violett/.test(d) ? "#7A4CE0" : "#2E6BF0";
    const base = getBuiltinTheme(/minimal/.test(d) ? "salbei" : dark ? "nacht" : "kobalt");
    const t = themeFromAccent(accent, dark ? "dark" : "light", base);
    return json({ theme: { ...t, name: "Eigene Vorlage", description: body.description.slice(0, 120) } });
  }
  try {
    const theme = await generateTheme(body.description);
    return json({ theme });
  } catch (e) {
    if (e instanceof AiError) throw new HttpError(502, e.message);
    throw e;
  }
});
