import type { Metadata } from "next";
import { Suspense } from "react";
import { GenerateView } from "@/components/app/GenerateView";

export const metadata: Metadata = { title: "Wird erstellt" };

export default function NewPage() {
  return (
    <Suspense>
      <GenerateView />
    </Suspense>
  );
}
