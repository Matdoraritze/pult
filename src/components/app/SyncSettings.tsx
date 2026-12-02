"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Cloud, RefreshCw, LogOut } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/lib/client/errors";
import { getSyncConfig, signIn, signOut, syncNow, type SyncConfig } from "@/lib/sync/client";

const field = "h-10 w-full rounded-[8px] border border-line-2 bg-paper px-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none";

export function SyncSettings() {
  const toast = useToast();
  const [cfg, setCfg] = useState<SyncConfig | null | undefined>(undefined);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [server, setServer] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSyncConfig().then(setCfg);
  }, []);

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const c = await signIn(server, mode, { email, password, name: mode === "register" ? name : undefined });
      setPassword("");
      const r = await syncNow();
      setCfg({ ...c, lastSync: Date.now() });
      toast(`Verbunden · ${r.pushed} hochgeladen, ${r.pulled} übernommen`, "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      const r = await syncNow();
      setCfg(await getSyncConfig());
      toast(`Synchronisiert · ${r.pushed} hochgeladen, ${r.pulled} übernommen`, "success");
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-5 rounded-[12px] border border-line p-5">
      <div className="flex items-center gap-2">
        <Cloud size={17} className="text-ink-3" />
        <h2 className="text-[15px] font-semibold">Konto und Synchronisation</h2>
        <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-ink-3">optional</span>
      </div>
      {cfg === undefined ? null : cfg ? (
        <div className="mt-3">
          <p className="text-[14px]">
            Angemeldet als <span className="font-medium">{cfg.user.name || cfg.user.email}</span> <span className="text-ink-3">({cfg.user.email})</span>
          </p>
          <p className="mt-0.5 text-[13px] text-ink-3">
            Server: {cfg.serverUrl} · letzte Synchronisation: {cfg.lastSync ? new Date(cfg.lastSync).toLocaleString("de-DE") : "noch nie"}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" loading={busy} onClick={sync}>
              <RefreshCw size={15} /> Jetzt synchronisieren
            </Button>
            <Button
              variant="ghost"
              onClick={async () => {
                await signOut();
                setCfg(null);
                toast("Abgemeldet. Deine Daten bleiben in diesem Browser.", "info");
              }}
            >
              <LogOut size={15} /> Abmelden
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-2 text-[13px] leading-[1.55] text-ink-3">
            Mit einem eigenen Pult-Server (z. B. auf einem Raspberry Pi) bekommst du ein Konto und dieselben Präsentationen auf allen Geräten. Ohne Server funktioniert alles lokal.
          </p>
          <div className="mt-4 inline-flex rounded-[8px] bg-canvas p-1">
            {(["login", "register"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={clsx("h-8 rounded-[6px] px-3 text-[13px]", mode === m ? "bg-paper font-medium shadow-sm" : "text-ink-3")}>
                {m === "login" ? "Anmelden" : "Konto erstellen"}
              </button>
            ))}
          </div>
          <form onSubmit={connect} className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="mb-1 block text-[12px] font-medium text-ink-3">Server-Adresse</span>
              <input required value={server} onChange={(e) => setServer(e.target.value)} placeholder="https://pult.meine-domain.de" className={field} inputMode="url" />
            </label>
            {mode === "register" ? (
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[12px] font-medium text-ink-3">Name</span>
                <input required value={name} onChange={(e) => setName(e.target.value)} className={field} autoComplete="name" />
              </label>
            ) : null}
            <label>
              <span className="mb-1 block text-[12px] font-medium text-ink-3">E-Mail-Adresse</span>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} autoComplete="email" />
            </label>
            <label>
              <span className="mb-1 block text-[12px] font-medium text-ink-3">Passwort</span>
              <input required type="password" minLength={mode === "register" ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} className={field} autoComplete={mode === "register" ? "new-password" : "current-password"} />
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" loading={busy}>
                {mode === "login" ? "Anmelden und synchronisieren" : "Konto erstellen"}
              </Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
