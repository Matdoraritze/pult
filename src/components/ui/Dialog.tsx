"use client";

import { useEffect, useRef, type ReactNode } from "react";
import clsx from "clsx";
import { X } from "lucide-react";

export function Dialog({
  open,
  onClose,
  title,
  children,
  width = 520,
  className,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  width?: number;
  className?: string;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={clsx(
        "m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-24px)] overflow-hidden rounded-[14px] border border-line bg-paper p-0 text-ink shadow-lg backdrop:bg-[rgba(12,13,16,0.38)] backdrop:backdrop-blur-[1px]",
        className,
      )}
      style={{ maxWidth: width }}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-32px)] flex-col">
          {title ? (
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
              <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
              <button onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-canvas hover:text-ink" aria-label="Schließen">
                <X size={18} />
              </button>
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-auto thin-scroll">{children}</div>
          {footer ? <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}
