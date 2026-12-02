import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { sanitizeTheme } from "@/lib/slides/themes";

export const GET = handler(async () => {
  const me = await requireUser();
  const rows = await db
    .select()
    .from(schema.templates)
    .where(eq(schema.templates.userId, me.id))
    .orderBy(desc(schema.templates.updatedAt))
    .limit(200);
  return json(
    { templates: rows.map((t) => ({ id: t.id, name: t.name, description: t.description, theme: { ...t.theme, id: t.id, name: t.name }, updatedAt: t.updatedAt })) },
    { headers: { "Cache-Control": "no-store" } },
  );
});

const Body = z.object({
  name: z.string().trim().min(1, "Bitte gib der Vorlage einen Namen.").max(60),
  description: z.string().trim().max(300).optional(),
  theme: z.unknown(),
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  const body = await parseBody(req, Body, 50_000);
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(schema.templates).where(eq(schema.templates.userId, me.id));
  if (Number(n) >= 200) throw new HttpError(400, "Du hast die maximale Anzahl an Vorlagen erreicht.");
  const theme = sanitizeTheme(body.theme);
  const [row] = await db
    .insert(schema.templates)
    .values({ userId: me.id, name: body.name, description: body.description, theme: { ...theme, name: body.name } })
    .returning();
  return json({ template: { id: row.id, name: row.name, description: row.description, theme: { ...row.theme, id: row.id } } }, 201);
});
