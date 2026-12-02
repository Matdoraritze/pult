import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isAiConfigured } from "@/lib/ai/claude";
import { TemplatesView } from "@/components/app/TemplatesView";
import type { Theme } from "@/lib/slides/types";

export const metadata: Metadata = { title: "Vorlagen" };

export default async function TemplatesPage() {
  const user = (await getCurrentUser())!;
  const rows = await db.select().from(schema.templates).where(eq(schema.templates.userId, user.id)).orderBy(desc(schema.templates.updatedAt));
  return (
    <TemplatesView
      aiAvailable={isAiConfigured()}
      initial={rows.map((t) => ({ id: t.id, name: t.name, description: t.description, theme: { ...(t.theme as Theme), id: t.id, name: t.name } }))}
    />
  );
}
