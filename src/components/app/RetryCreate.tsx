"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { PENDING_KEY } from "@/lib/client/api";

export function RetryCreate({ prompt, settings }: { prompt: string; settings: unknown }) {
  const router = useRouter();
  return (
    <Button
      onClick={() => {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ prompt, settings, at: Date.now() }));
        router.push("/app/new");
      }}
    >
      Erneut erstellen
    </Button>
  );
}
