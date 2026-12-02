"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getDeck, listTemplates, type StoredDeck } from "@/lib/local/store";
import { Editor } from "./Editor";
import { Spinner, buttonClass } from "@/components/ui/Button";
import type { Theme } from "@/lib/slides/types";

export function EditorPage() {
  const id = useSearchParams().get("id");
  const [state, setState] = useState<{ deck: StoredDeck; templates: { id: string; name: string; theme: Theme }[] } | null | "missing">(null);
  useEffect(() => {
    if (!id) return;
    Promise.all([getDeck(id), listTemplates()])
      .then(([deck, ts]) => setState(deck ? { deck, templates: ts.map((t) => ({ id: t.id, name: t.name, theme: t.theme })) } : "missing"))
      .catch(() => setState("missing"));
  }, [id]);
  const view = id ? state : "missing";
  if (view === null)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <Spinner className="h-6 w-6 text-ink-3" />
      </div>
    );
  if (view === "missing")
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas p-6 text-center">
        <p className="text-[16px] font-semibold">Präsentation nicht gefunden</p>
        <p className="max-w-[420px] text-[14px] text-ink-3">Präsentationen werden in dem Browser gespeichert, in dem sie erstellt wurden. Auf ein anderes Gerät kommen sie per Sicherungsdatei oder über die Synchronisation in den Einstellungen.</p>
        <Link href="/app/" className={buttonClass("primary")}>
          Zur Übersicht
        </Link>
      </div>
    );
  return <Editor key={view.deck.id} deck={view.deck} userTemplates={view.templates} />;
}
