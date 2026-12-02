import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Konto erstellen" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser().catch(() => null)) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/app");
  return (
    <AuthShell title="Konto erstellen" subtitle="Kostenlos. Deine Präsentationen und Vorlagen werden sicher gespeichert.">
      <AuthForm mode="register" next={next} />
    </AuthShell>
  );
}
