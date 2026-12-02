import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";

export async function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  const user = await getCurrentUser().catch(() => null);
  return (
    <>
      <SiteHeader authed={!!user} />
      <main className="mx-auto max-w-[720px] px-4 pb-24 pt-12 sm:px-6">
        <h1 className="text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
        <div className="legal mt-8 space-y-4 text-[15px] leading-[1.7] text-ink-2 [&_h2]:mt-10 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:text-ink [&_a]:underline">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
