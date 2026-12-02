import { z } from "zod";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { handler, HttpError, json, parseBody, requireUser } from "@/lib/http";
import { slidesSchema, newId } from "@/lib/slides/validate";
import { DEFAULT_THEME_ID, getBuiltinTheme } from "@/lib/slides/themes";
import { resolveTheme } from "@/lib/presentations";

export const GET = handler(async () => {
  const me = await requireUser();
  const rows = await db
    .select({
      id: schema.presentations.id,
      title: schema.presentations.title,
      theme: schema.presentations.theme,
      status: schema.presentations.status,
      updatedAt: schema.presentations.updatedAt,
      createdAt: schema.presentations.createdAt,
      slideCount: sql<number>`jsonb_array_length(${schema.presentations.slides})`,
      firstSlide: sql<unknown>`${schema.presentations.slides} -> 0`,
    })
    .from(schema.presentations)
    .where(eq(schema.presentations.userId, me.id))
    .orderBy(desc(schema.presentations.updatedAt))
    .limit(500);
  return json({ presentations: rows }, { headers: { "Cache-Control": "no-store" } });
});

const Create = z.object({
  title: z.string().trim().max(200).optional(),
  themeId: z.string().max(80).optional(),
  slides: slidesSchema.optional(),
});

export const POST = handler(async (req) => {
  const me = await requireUser();
  const count = await db.select({ n: sql<number>`count(*)` }).from(schema.presentations).where(eq(schema.presentations.userId, me.id));
  if (Number(count[0]?.n ?? 0) >= 500) throw new HttpError(400, "Du hast die maximale Anzahl an Präsentationen erreicht.");
  const body = await parseBody(req, Create);
  const theme = await resolveTheme(body.themeId ?? DEFAULT_THEME_ID, me.id);
  const title = body.title || "Unbenannte Präsentation";
  const slides = body.slides ?? [{ id: newId(), layout: "title" as const, title, subtitle: "" }];
  const [row] = await db
    .insert(schema.presentations)
    .values({ userId: me.id, title, theme: theme ?? getBuiltinTheme(DEFAULT_THEME_ID)!, slides, settings: {} })
    .returning({ id: schema.presentations.id });
  return json({ id: row.id }, 201);
});
