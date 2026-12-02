import type { Metadata } from "next";
import { SettingsView } from "@/components/app/SettingsView";

export const metadata: Metadata = { title: "Einstellungen" };

export default function SettingsPage() {
  return <SettingsView />;
}
