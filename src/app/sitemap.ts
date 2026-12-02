import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return ["", "/register", "/login", "/impressum", "/datenschutz"].map((p) => ({ url: base + p, changeFrequency: "monthly", priority: p === "" ? 1 : 0.5 }));
}
