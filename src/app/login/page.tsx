import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser().catch(() => null)) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/app");
  return (
    <AuthShell title="Willkommen zurück" subtitle="Melde dich an, um deine Präsentationen zu öffnen.">
      <AuthForm mode="login" next={next} />
    </AuthShell>
  );
}
