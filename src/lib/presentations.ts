import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { HttpError } from "./http";
import { getBuiltinTheme, sanitizeTheme } from "./slides/themes";
import type { Theme } from "./slides/types";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadOwned(id: string, userId: string) {
  if (!UUID_RE.test(id)) throw new HttpError(404, "Präsentation nicht gefunden.");
  const [row] = await db
    .select()
    .from(schema.presentations)
    .where(and(eq(schema.presentations.id, id), eq(schema.presentations.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, "Präsentation nicht gefunden.");
  return row;
}

/** Resolve a built-in template id or a user's own template id to a theme. */
export async function resolveTheme(themeId: string | null | undefined, userId: string): Promise<Theme | null> {
  if (!themeId) return null;
  const builtin = getBuiltinTheme(themeId);
  if (builtin) return builtin;
  if (!UUID_RE.test(themeId)) return null;
  const [t] = await db
    .select()
    .from(schema.templates)
    .where(and(eq(schema.templates.id, themeId), eq(schema.templates.userId, userId)))
    .limit(1);
  return t ? sanitizeTheme({ ...t.theme, id: t.id, name: t.name }) : null;
}
