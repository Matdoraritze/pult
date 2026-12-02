import type { NextRequest } from "next/server";
import { ALLOWED_IMAGE_HOSTS } from "@/lib/images/search";

// Same-origin image proxy for allow-listed image hosts (needed for exports,
// protects visitors' IPs, cached by the CDN).
export async function GET(req: NextRequest) {
  const u = req.nextUrl.searchParams.get("u") ?? "";
  let url: URL;
  try {
    url = new URL(u);
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  if (url.protocol !== "https:" || !ALLOWED_IMAGE_HOSTS.includes(url.hostname)) return new Response("Forbidden host", { status: 403 });
  try {
    let res: Response | null = null;
    let target = url;
    for (let hop = 0; hop < 4; hop++) {
      res = await fetch(target, {
        headers: { "User-Agent": "PultPresentationBuilder/1.0 (+image proxy)", Accept: "image/*" },
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.status < 300 || res.status >= 400) break;
      const loc = res.headers.get("location");
      if (!loc) break;
      target = new URL(loc, target);
      if (target.protocol !== "https:" || !ALLOWED_IMAGE_HOSTS.includes(target.hostname)) return new Response("Forbidden redirect", { status: 403 });
    }
    if (!res) return new Response("Upstream error", { status: 502 });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new Response("Upstream error", { status: 502 });
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > 20 * 1024 * 1024) return new Response("Too large", { status: 413 });
    const body = await res.arrayBuffer();
    if (body.byteLength > 20 * 1024 * 1024) return new Response("Too large", { status: 413 });
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Upstream timeout", { status: 504 });
  }
}
