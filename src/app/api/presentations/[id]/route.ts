import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { slidesSchema } from "@/lib/slides/validate";
import { sanitizeTheme } from "@/lib/slides/themes";
import { loadOwned } from "@/lib/presentations";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handler(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  const row = await loadOwned(id, me.id);
  return json(
    {
      presentation: {
        id: row.id,
        title: row.title,
        theme: row.theme,
        slides: row.slides,
        settings: row.settings,
        status: row.status,
        progress: row.progress,
        version: row.version,
        prompt: row.prompt,
        updatedAt: row.updatedAt,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

const Patch = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  slides: slidesSchema.optional(),
  theme: z.unknown().optional(),
  baseVersion: z.number().int().optional(),
});

export const PATCH = handler(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  const body = await parseBody(req, Patch, 4_000_000);
  const row = await loadOwned(id, me.id);
  if (row.status === "generating") throw new HttpError(409, "Die Präsentation wird gerade erstellt.");
  if (body.baseVersion !== undefined && body.baseVersion !== row.version) {
    return json({ error: "Die Präsentation wurde zwischenzeitlich an anderer Stelle geändert.", code: "version_conflict", version: row.version }, 409);
  }
  const updates: Partial<typeof schema.presentations.$inferInsert> = { updatedAt: new Date(), version: row.version + 1 };
  if (body.title) updates.title = body.title;
  if (body.slides) updates.slides = body.slides;
  if (body.theme) updates.theme = sanitizeTheme(body.theme);
  const [saved] = await db
    .update(schema.presentations)
    .set(updates)
    .where(and(eq(schema.presentations.id, id), eq(schema.presentations.userId, me.id), eq(schema.presentations.version, row.version)))
    .returning({ version: schema.presentations.version, updatedAt: schema.presentations.updatedAt });
  if (!saved) return json({ error: "Konflikt beim Speichern.", code: "version_conflict" }, 409);
  return json({ ok: true, version: saved.version, updatedAt: saved.updatedAt });
});

export const DELETE = handler(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  await loadOwned(id, me.id);
  await db.delete(schema.presentations).where(and(eq(schema.presentations.id, id), eq(schema.presentations.userId, me.id)));
  return json({ ok: true });
});
