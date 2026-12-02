import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui/Logo";
import { HeroSide } from "./HeroSide";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(440px,1fr)_1.15fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="self-start" aria-label="Zur Startseite">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-[380px] flex-1 flex-col justify-center py-12">
          <h1 className="text-[28px] font-semibold tracking-[-0.03em]">{title}</h1>
          <p className="mb-8 mt-2 text-[15px] text-ink-3">{subtitle}</p>
          {children}
        </div>
      </div>
      <div className="hidden border-l border-line bg-canvas lg:block">
        <HeroSide />
      </div>
    </div>
  );
}
