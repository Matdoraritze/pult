import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { loadOwned } from "@/lib/presentations";
import { isAiConfigured } from "@/lib/ai/claude";
import { aiImagesAvailable } from "@/lib/images/ai";
import { Editor } from "@/components/editor/Editor";
import { RetryCreate } from "@/components/app/RetryCreate";
import { buttonClass } from "@/components/ui/Button";
import type { Theme } from "@/lib/slides/types";

export const metadata: Metadata = { title: "Editor" };

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = (await getCurrentUser())!;
  const p = await loadOwned(id, user.id).catch(() => null);
  if (!p) notFound();
  if (p.status === "generating") redirect(`/app/new?id=${p.id}`);
  if (p.status === "failed" && p.slides.length === 0) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas p-6">
        <div className="max-w-[440px] rounded-[14px] border border-line bg-paper p-6 text-center shadow-sm">
          <p className="text-[16px] font-semibold">Die Erstellung ist fehlgeschlagen</p>
          <p className="mt-2 text-[14px] text-ink-3">{p.progress?.error ?? "Bitte versuche es erneut."}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Link href="/app" className={buttonClass("secondary")}>
              Zur Übersicht
            </Link>
            {p.prompt ? <RetryCreate prompt={p.prompt} settings={p.settings} /> : null}
          </div>
        </div>
      </div>
    );
  }
  const templates = await db.select().from(schema.templates).where(eq(schema.templates.userId, user.id)).orderBy(desc(schema.templates.updatedAt));
  return (
    <Editor
      id={p.id}
      title={p.title}
      slides={p.slides}
      theme={p.theme}
      version={p.version}
      userTemplates={templates.map((t) => ({ id: t.id, name: t.name, theme: { ...(t.theme as Theme), id: t.id, name: t.name } }))}
      aiAvailable={isAiConfigured()}
      aiImages={aiImagesAvailable()}
    />
  );
}
