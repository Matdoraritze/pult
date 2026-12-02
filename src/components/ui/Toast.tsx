"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import clsx from "clsx";
import { CircleCheck, CircleAlert, Info } from "lucide-react";

type Kind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: Kind;
  text: string;
}
const Ctx = createContext<(text: string, kind?: Kind) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, kind: Kind = "info") => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-2), { id, kind, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), kind === "error" ? 6000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[90] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={clsx(
              "anim-in pointer-events-auto flex max-w-[520px] items-start gap-2.5 rounded-[10px] px-3.5 py-2.5 text-[14px] shadow-lg",
              t.kind === "error" ? "bg-[#2a1312] text-white" : "bg-ink text-white",
            )}
          >
            <span className="mt-[1px] shrink-0">
              {t.kind === "success" ? <CircleCheck size={17} className="text-[#7ee2b8]" /> : t.kind === "error" ? <CircleAlert size={17} className="text-[#ff9b93]" /> : <Info size={17} className="text-[#aab4ff]" />}
            </span>
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
