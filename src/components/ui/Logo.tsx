import clsx from "clsx";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={clsx("h-7 w-7", className)} aria-hidden>
      <rect x="7" y="3" width="18" height="14" rx="3" fill="#2E44F0" />
      <rect x="3" y="7.5" width="18" height="14" rx="3" fill="#0C0D10" />
      <rect x="7" y="12.5" width="7" height="2.2" rx="1.1" fill="#fff" />
      <rect x="10.75" y="21.5" width="2.5" height="4" fill="#0C0D10" />
      <rect x="7" y="24.5" width="10" height="2" rx="1" fill="#0C0D10" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-[21px] font-bold leading-none tracking-[-0.04em] text-ink">pult</span>
    </span>
  );
}
