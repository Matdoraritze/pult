import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard } from "@/components/app/Dashboard";

export const metadata: Metadata = { title: "Präsentationen" };

export default function AppHome() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
