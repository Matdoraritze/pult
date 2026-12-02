import type { Metadata } from "next";
import { Suspense } from "react";
import { EditorPage } from "@/components/editor/EditorPage";

export const metadata: Metadata = { title: "Editor" };

export default function EditPage() {
  return (
    <Suspense>
      <EditorPage />
    </Suspense>
  );
}
