"use client";

import { useEffect } from "react";
import { subscribe } from "@/lib/local/store";
import { getSyncConfig, isPulling, scheduleSync, syncNow } from "@/lib/sync/client";

/** Keeps the local data in sync with the user's own server (if configured). */
export function SyncAgent() {
  useEffect(() => {
    let active = true;
    getSyncConfig().then((c) => {
      if (c && active) syncNow().catch(() => {});
    });
    const unsub = subscribe(() => {
      if (!isPulling()) getSyncConfig().then((c) => c && scheduleSync());
    });
    const onFocus = () => getSyncConfig().then((c) => c && scheduleSync(500));
    window.addEventListener("focus", onFocus);
    const iv = setInterval(onFocus, 120_000);
    return () => {
      active = false;
      unsub();
      window.removeEventListener("focus", onFocus);
      clearInterval(iv);
    };
  }, []);
  return null;
}
