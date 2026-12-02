import { after } from "next/server";
import { z } from "zod";
import { handler, HttpError, parseBody, requireUser } from "@/lib/http";
import { generatePresentation, type GenEvent } from "@/lib/ai/generate";
import { isAiConfigured } from "@/lib/ai/claude";
import { QUOTAS, rateLimit } from "@/lib/rate-limit";

export const maxDuration = 300;

const Body = z.object({
  prompt: z.string().trim().min(3, "Bitte beschreibe das Thema etwas genauer.").max(4000, "Die Beschreibung ist zu lang (max. 4000 Zeichen)."),
  settings: z
    .object({
      slideCount: z.number().int().min(3).max(40).nullish(),
      durationMinutes: z.number().int().min(1).max(120).nullish(),
      audience: z.string().max(120).nullish(),
      style: z.string().max(120).nullish(),
      themeId: z.string().max(80).nullish(),
      images: z.enum(["auto", "none", "web", "ai"]).nullish(),
      colorHint: z.string().max(9).nullish(),
      designPreset: z.string().max(40).nullish(),
      designPrompt: z.string().max(600).nullish(),
      language: z.string().max(20).nullish(),
    })
    .default({}),
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  if (!isAiConfigured()) throw new HttpError(503, "Die KI-Generierung ist noch nicht eingerichtet.", "not_configured");
  const body = await parseBody(req, Body, 30_000);
  const day = new Date().toISOString().slice(0, 10);
  const rl = await rateLimit(`gen:${me.id}:${day}`, QUOTAS.generations, 86400);
  if (!rl.ok) throw new HttpError(429, `Du hast dein Tageslimit von ${QUOTAS.generations} Präsentationen erreicht. Morgen geht es weiter.`);
  const burst = await rateLimit(`gen-burst:${me.id}`, 3, 60);
  if (!burst.ok) throw new HttpError(429, "Bitte warte einen Moment, bevor du die nächste Präsentation startest.");

  const encoder = new TextEncoder();
  let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
  let open = true;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      ctrl = c;
    },
    cancel() {
      open = false; // client went away – generation continues and is saved
    },
  });
  const send = (e: GenEvent | { type: "ping" }) => {
    if (!open || !ctrl) return;
    try {
      ctrl.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
    } catch {
      open = false;
    }
  };
  const ping = setInterval(() => send({ type: "ping" }), 8000);
  const task = generatePresentation({ userId: me.id, prompt: body.prompt, settings: body.settings, emit: send }).finally(() => {
    clearInterval(ping);
    if (open && ctrl) {
      try {
        ctrl.close();
      } catch {
        /* closed */
      }
    }
  });
  after(() => task);
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
});
