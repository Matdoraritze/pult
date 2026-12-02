import "server-only";
import { sql } from "drizzle-orm";
import { db } from "./db";

/**
 * Fixed-window rate limit stored in Postgres (works across serverless instances).
 * Returns whether the call is allowed and when the window resets.
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const rows = await db.execute<{ count: number; reset_at: Date }>(sql`
    insert into rate_limits (key, count, reset_at)
    values (${key}, 1, now() + make_interval(secs => ${windowSeconds}))
    on conflict (key) do update set
      count = case when rate_limits.reset_at < now() then 1 else rate_limits.count + 1 end,
      reset_at = case when rate_limits.reset_at < now() then now() + make_interval(secs => ${windowSeconds}) else rate_limits.reset_at end
    returning count, reset_at
  `);
  const row = rows[0];
  const count = Number(row?.count ?? 1);
  return { ok: count <= limit, remaining: Math.max(0, limit - count), resetAt: new Date(row?.reset_at ?? Date.now()) };
}

/** Daily AI quotas per user (configurable via env). */
export const QUOTAS = {
  generations: Number(process.env.QUOTA_GENERATIONS_PER_DAY ?? 25),
  slideAi: Number(process.env.QUOTA_SLIDE_AI_PER_DAY ?? 300),
  themes: Number(process.env.QUOTA_THEMES_PER_DAY ?? 40),
  images: Number(process.env.QUOTA_AI_IMAGES_PER_DAY ?? 60),
};
