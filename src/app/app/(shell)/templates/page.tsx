import type { Metadata } from "next";
import { TemplatesView } from "@/components/app/TemplatesView";

export const metadata: Metadata = { title: "Vorlagen" };

export default function TemplatesPage() {
  return <TemplatesView />;
}
