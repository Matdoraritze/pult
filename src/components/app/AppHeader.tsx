"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { LogOut, Settings } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Popover, MenuItem } from "@/components/ui/Popover";
import { api } from "@/lib/client/api";

export function AppHeader({ user }: { user: { name: string; email: string } }) {
  const path = usePathname();
  const router = useRouter();
  const tabs = [
    { href: "/app", label: "Präsentationen" },
    { href: "/app/templates", label: "Vorlagen" },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Link href="/app" aria-label="Pult" className="shrink-0">
          <Logo />
        </Link>
        <nav className="flex items-center gap-0.5">
          {tabs.map((t) => {
            const active = t.href === "/app" ? path === "/app" : path.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={clsx("rounded-[7px] px-2.5 py-1.5 text-[14px] transition-colors sm:px-3", active ? "bg-canvas font-medium text-ink" : "text-ink-3 hover:text-ink")}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <Popover
            align="end"
            width={240}
            trigger={({ toggle, ref }) => (
              <button ref={ref} onClick={toggle} className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[13px] font-semibold text-white" aria-label="Konto-Menü">
                {user.name.trim().charAt(0).toUpperCase() || "?"}
              </button>
            )}
          >
            {(close) => (
              <div>
                <div className="px-2.5 pb-2 pt-1.5">
                  <p className="truncate text-[14px] font-medium">{user.name}</p>
                  <p className="truncate text-[12px] text-ink-3">{user.email}</p>
                </div>
                <div className="my-1 h-px bg-line" />
                <MenuItem icon={<Settings size={15} />} onClick={() => (close(), router.push("/app/settings"))}>
                  Konto
                </MenuItem>
                <MenuItem
                  icon={<LogOut size={15} />}
                  onClick={async () => {
                    close();
                    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
                    router.replace("/");
                    router.refresh();
                  }}
                >
                  Abmelden
                </MenuItem>
              </div>
            )}
          </Popover>
        </div>
      </div>
    </header>
  );
}
