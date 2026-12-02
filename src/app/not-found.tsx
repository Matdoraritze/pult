import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo />
      <p className="mt-10 font-mono text-[13px] text-ink-4">404</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.03em]">Diese Seite gibt es nicht.</h1>
      <p className="mt-2 text-[15px] text-ink-3">Vielleicht wurde sie verschoben oder gelöscht.</p>
      <Link href="/" className={buttonClass("primary", "md", "mt-8")}>
        Zur Startseite
      </Link>
    </div>
  );
}
