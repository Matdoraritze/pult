"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";

interface PopoverProps {
  trigger: (props: { open: boolean; toggle: () => void; ref: (el: HTMLElement | null) => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: "start" | "end";
  width?: number;
  className?: string;
}

/** Lightweight popover rendered in a portal, positioned below its trigger. */
export function Popover({ trigger, children, align = "start", width = 280, className }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; maxH: number } | null>(null);

  useLayoutEffect(() => {
    if (!open || !anchorEl) return;
    const place = () => {
      const r = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(width, vw - 16);
      let left = align === "end" ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      const below = vh - r.bottom - 12;
      const above = r.top - 12;
      const top = below >= 240 || below >= above ? r.bottom + 6 : Math.max(8, r.top - 6 - Math.min(above, 520));
      setPos({ top, left, maxH: Math.max(200, below >= 240 || below >= above ? below : above) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, width, align, anchorEl]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (panel.current?.contains(t) || anchorEl?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, anchorEl]);

  return (
    <>
      {trigger({ open, toggle: () => setOpen((o) => !o), ref: setAnchorEl })}
      {open && pos
        ? createPortal(
            <div
              ref={panel}
              role="dialog"
              className={clsx("anim-in fixed z-[70] overflow-auto rounded-[12px] border border-line bg-paper p-1.5 shadow-lg thin-scroll", className)}
              style={{ top: pos.top, left: pos.left, width: Math.min(width, window.innerWidth - 16), maxHeight: Math.min(pos.maxH, 560) }}
            >
              {children(() => setOpen(false))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function MenuItem({
  children,
  onClick,
  active,
  danger,
  icon,
  hint,
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  danger?: boolean;
  icon?: ReactNode;
  hint?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-[14px] transition-colors",
        danger ? "text-danger hover:bg-danger-soft" : "text-ink hover:bg-canvas",
        active && "bg-canvas font-medium",
      )}
    >
      {icon ? <span className="flex h-4 w-4 items-center justify-center text-ink-3">{icon}</span> : null}
      <span className="flex-1">{children}</span>
      {hint ? <span className="text-[12px] text-ink-4">{hint}</span> : null}
    </button>
  );
}
