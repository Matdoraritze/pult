"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Settings } from "lucide-react";
import { Logo } from "@/components/ui/Logo";

export function AppHeader() {
  const path = usePathname().replace(/\/$/, "");
  const tabs = [
    { href: "/app/", key: "/app", label: "Präsentationen" },
    { href: "/app/templates/", key: "/app/templates", label: "Vorlagen" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="Pult Startseite" className="shrink-0">
          <Logo />
        </Link>
        <nav className="flex items-center gap-0.5">
          {tabs.map((t) => {
            const active = path.endsWith(t.key) && (t.key !== "/app" || !/templates|settings/.test(path));
            return (
              <Link key={t.href} href={t.href} className={clsx("rounded-[7px] px-2.5 py-1.5 text-[14px] transition-colors sm:px-3", active ? "bg-canvas font-medium text-ink" : "text-ink-3 hover:text-ink")}>
                {t.label}
              </Link>
            );
          })}
        </nav>
        <Link
          href="/app/settings/"
          aria-label="Einstellungen"
          className={clsx("ml-auto flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[14px] hover:bg-canvas", path.endsWith("/settings") ? "bg-canvas text-ink" : "text-ink-3")}
        >
          <Settings size={17} />
          <span className="hidden sm:inline">Einstellungen</span>
        </Link>
      </div>
    </header>
  );
}
