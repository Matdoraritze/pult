import type { Metadata } from "next";
import { Suspense } from "react";
import { PresentPage } from "@/components/app/Presenter";

export const metadata: Metadata = { title: "Präsentieren" };

export default function Present() {
  return (
    <Suspense>
      <PresentPage />
    </Suspense>
  );
}
