import Link from "next/link";
import { Logo } from "@/components/ui/Logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-paper">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <Logo />
          <span className="text-[13px] text-ink-3">Präsentationen in Minuten statt Stunden.</span>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-ink-3">
          <Link href="/#vorlagen" className="hover:text-ink">Vorlagen</Link>
          <Link href="/app/settings/" className="hover:text-ink">Einstellungen</Link>
          <Link href="/impressum" className="hover:text-ink">Impressum</Link>
          <Link href="/datenschutz" className="hover:text-ink">Datenschutz</Link>
          <span>© {new Date().getFullYear()} Pult</span>
        </nav>
      </div>
    </footer>
  );
}
