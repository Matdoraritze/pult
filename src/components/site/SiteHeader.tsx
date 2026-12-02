import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/Button";

export function SiteHeader({ authed }: { authed: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-paper/90 backdrop-blur-md supports-[backdrop-filter]:bg-paper/80">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="Pult Startseite" className="-m-1 rounded-md p-1">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1">
          <Link href="/#vorlagen" className="hidden rounded-[8px] px-3 py-2 text-[14px] text-ink-2 hover:bg-canvas hover:text-ink sm:block">
            Vorlagen
          </Link>
          <Link href="/#so-gehts" className="hidden rounded-[8px] px-3 py-2 text-[14px] text-ink-2 hover:bg-canvas hover:text-ink sm:block">
            So funktioniert&apos;s
          </Link>
          {authed ? (
            <Link href="/app" className={buttonClass("primary", "sm", "ml-2 h-9 px-3.5")}>
              Meine Präsentationen
            </Link>
          ) : (
            <>
              <Link href="/login" className="rounded-[8px] px-3 py-2 text-[14px] text-ink-2 hover:bg-canvas hover:text-ink">
                Anmelden
              </Link>
              <Link href="/register" className={buttonClass("primary", "sm", "ml-1 h-9 px-3.5")}>
                Kostenlos starten
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
