import { z } from "zod";
import { and, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { sanitizeTheme } from "@/lib/slides/themes";
import { UUID_RE } from "@/lib/presentations";

type Ctx = { params: Promise<{ id: string }> };

async function own(id: string, userId: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "Vorlage nicht gefunden.");
  const [row] = await db.select().from(schema.templates).where(and(eq(schema.templates.id, id), eq(schema.templates.userId, userId))).limit(1);
  if (!row) throw new HttpError(404, "Vorlage nicht gefunden.");
  return row;
}

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  description: z.string().trim().max(300).optional(),
  theme: z.unknown().optional(),
});

export const PATCH = handler(async (req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  const row = await own(id, me.id);
  const body = await parseBody(req, Patch, 50_000);
  const name = body.name ?? row.name;
  const theme = body.theme ? sanitizeTheme(body.theme) : row.theme;
  await db
    .update(schema.templates)
    .set({ name, description: body.description ?? row.description, theme: { ...theme, name }, updatedAt: new Date() })
    .where(and(eq(schema.templates.id, id), eq(schema.templates.userId, me.id)));
  return json({ ok: true });
});

export const DELETE = handler(async (_req: NextRequest, ctx: Ctx) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  await own(id, me.id);
  await db.delete(schema.templates).where(and(eq(schema.templates.id, id), eq(schema.templates.userId, me.id)));
  return json({ ok: true });
});
