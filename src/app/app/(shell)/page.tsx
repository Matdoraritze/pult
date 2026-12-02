import type { Metadata } from "next";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { Dashboard, type DeckSummary } from "@/components/app/Dashboard";
import type { Slide, Theme } from "@/lib/slides/types";

export const metadata: Metadata = { title: "Präsentationen" };

export default async function AppHome({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const { theme } = await searchParams;
  const user = (await getCurrentUser())!;
  const [rows, templates] = await Promise.all([
    db
      .select({
        id: schema.presentations.id,
        title: schema.presentations.title,
        theme: schema.presentations.theme,
        status: schema.presentations.status,
        updatedAt: schema.presentations.updatedAt,
        slideCount: sql<number>`jsonb_array_length(${schema.presentations.slides})`,
        firstSlide: sql<Slide | null>`${schema.presentations.slides} -> 0`,
      })
      .from(schema.presentations)
      .where(eq(schema.presentations.userId, user.id))
      .orderBy(desc(schema.presentations.updatedAt))
      .limit(500),
    db.select().from(schema.templates).where(eq(schema.templates.userId, user.id)).orderBy(desc(schema.templates.updatedAt)),
  ]);
  const decks: DeckSummary[] = rows.map((r) => ({ ...r, slideCount: Number(r.slideCount), updatedAt: r.updatedAt.toISOString() }));
  return (
    <Dashboard
      userName={user.name}
      initialThemeId={theme ?? null}
      decks={decks}
      templates={templates.map((t) => ({ id: t.id, name: t.name, theme: { ...(t.theme as Theme), id: t.id, name: t.name } }))}
    />
  );
}
