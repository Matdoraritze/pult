import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadOwned } from "@/lib/presentations";
import { Presenter } from "@/components/app/Presenter";

export const metadata: Metadata = { title: "Präsentieren" };

export default async function PresentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ start?: string }> }) {
  const { id } = await params;
  const { start } = await searchParams;
  const user = (await getCurrentUser())!;
  const p = await loadOwned(id, user.id).catch(() => null);
  if (!p || !p.slides.length) notFound();
  return <Presenter id={p.id} title={p.title} slides={p.slides} theme={p.theme} start={Math.max(0, Math.min(p.slides.length - 1, Number(start) || 0))} />;
}
