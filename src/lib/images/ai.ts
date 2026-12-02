import "server-only";
import type { ImageRef } from "../slides/types";
import { storeImage } from "./store";

export function aiImagesAvailable() {
  return !!(process.env.FAL_KEY || process.env.OPENAI_API_KEY) || process.env.AI_PROVIDER === "mock";
}

const STYLE =
  "High-quality editorial photograph, natural light, realistic, professional composition, no text, no letters, no watermark, no logos.";

async function falGenerate(prompt: string): Promise<Buffer> {
  const model = process.env.FAL_MODEL || "fal-ai/flux/schnell";
  const res = await fetch(`https://fal.run/${model}`, {
    method: "POST",
    headers: { Authorization: `Key ${process.env.FAL_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: `${prompt}. ${STYLE}`, image_size: "landscape_16_9", num_images: 1, enable_safety_checker: true }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`fal.ai HTTP ${res.status}`);
  const data = (await res.json()) as { images?: Array<{ url: string }> };
  const url = data.images?.[0]?.url;
  if (!url) throw new Error("fal.ai: no image");
  const img = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  return Buffer.from(await img.arrayBuffer());
}

async function openaiGenerate(prompt: string): Promise<Buffer> {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-1", prompt: `${prompt}. ${STYLE}`, size: "1536x1024", n: 1 }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
  const data = (await res.json()) as { data?: Array<{ b64_json?: string }> };
  const b64 = data.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI: no image");
  return Buffer.from(b64, "base64");
}

async function mockGenerate(prompt: string): Promise<Buffer> {
  // deterministic abstract image for local tests without an image API
  const sharp = (await import("sharp")).default;
  let h = 0;
  for (const c of prompt) h = (h * 31 + c.charCodeAt(0)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},55%,42%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360},60%,22%)"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="1150" cy="420" r="260" fill="hsl(${(h + 20) % 360},70%,70%)" opacity=".35"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
}

export async function generateAiImage(userId: string, prompt: string): Promise<ImageRef> {
  const buf =
    process.env.AI_PROVIDER === "mock" && !process.env.FAL_KEY && !process.env.OPENAI_API_KEY
      ? await mockGenerate(prompt)
      : process.env.FAL_KEY
        ? await falGenerate(prompt)
        : await openaiGenerate(prompt);
  const stored = await storeImage(userId, buf, "ai");
  return { url: stored.url, provider: "ai", alt: prompt.slice(0, 200), credit: "KI-generiert", width: stored.width, height: stored.height, query: prompt.slice(0, 300) };
}
