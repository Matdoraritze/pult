export const dynamic = "force-static";

import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return ["/", "/app/", "/app/templates/", "/impressum/", "/datenschutz/"].map((p) => ({ url: base.replace(/\/$/, "") + p, changeFrequency: "monthly", priority: p === "" ? 1 : 0.5 }));
}
