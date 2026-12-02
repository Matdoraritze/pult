import type { NextRequest } from "next/server";
import { db, schema } from "@/lib/db";
import { handler, json, requireUser } from "@/lib/http";
import { loadOwned } from "@/lib/presentations";

export const POST = handler(async (_req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser();
  const { id } = await ctx.params;
  const row = await loadOwned(id, me.id);
  const [copy] = await db
    .insert(schema.presentations)
    .values({ userId: me.id, title: `${row.title} (Kopie)`.slice(0, 200), prompt: row.prompt, theme: row.theme, slides: row.slides, settings: row.settings })
    .returning({ id: schema.presentations.id });
  return json({ id: copy.id }, 201);
});
