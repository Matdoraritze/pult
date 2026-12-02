import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { SettingsView } from "@/components/app/SettingsView";

export const metadata: Metadata = { title: "Konto" };

export default async function SettingsPage() {
  const user = (await getCurrentUser())!;
  return <SettingsView name={user.name} email={user.email} />;
}
