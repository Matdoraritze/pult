import type { Metadata } from "next";
import { GenerateView } from "@/components/app/GenerateView";

export const metadata: Metadata = { title: "Wird erstellt" };

export default async function NewPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <GenerateView resumeId={id} />;
}
