"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/client/api";

const field = "h-10 w-full rounded-[8px] border border-line-2 bg-paper px-3 text-[14px] outline-none focus:border-accent focus-visible:outline-none";

export function SettingsView({ name: initialName, email }: { name: string; email: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(initialName);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [delPw, setDelPw] = useState("");

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : "Das hat nicht geklappt.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="mx-auto max-w-[640px] px-4 pb-24 pt-10 sm:px-6">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Konto</h1>
      <p className="mt-1 text-[14px] text-ink-3">{email}</p>

      <section className="mt-8 rounded-[12px] border border-line p-5">
        <h2 className="text-[15px] font-semibold">Profil</h2>
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            run("name", async () => {
              await api("/api/auth/account", { method: "PATCH", body: { name } });
              toast("Name gespeichert", "success");
              router.refresh();
            });
          }}
        >
          <label className="block flex-1">
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} className={field} maxLength={80} required />
          </label>
          <Button type="submit" variant="secondary" loading={busy === "name"}>
            Speichern
          </Button>
        </form>
      </section>

      <section className="mt-5 rounded-[12px] border border-line p-5">
        <h2 className="text-[15px] font-semibold">Passwort ändern</h2>
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run("pw", async () => {
              await api("/api/auth/account", { method: "PATCH", body: { currentPassword: cur, newPassword: next } });
              setCur("");
              setNext("");
              toast("Passwort geändert. Andere Geräte wurden abgemeldet.", "success");
            });
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Aktuelles Passwort</span>
            <input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={field} required />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Neues Passwort</span>
            <input type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} className={field} required />
          </label>
          <Button type="submit" variant="secondary" loading={busy === "pw"}>
            Passwort ändern
          </Button>
        </form>
      </section>

      <section className="mt-5 rounded-[12px] border border-[#f3c7c3] p-5">
        <h2 className="text-[15px] font-semibold text-danger">Konto löschen</h2>
        <p className="mt-1.5 text-[14px] text-ink-3">Löscht dein Konto mit allen Präsentationen, Vorlagen und Bildern dauerhaft.</p>
        <Button variant="secondary" className="mt-4 text-danger" onClick={() => setDel(true)}>
          Konto löschen …
        </Button>
      </section>

      <Dialog
        open={del}
        onClose={() => setDel(false)}
        title="Konto endgültig löschen?"
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDel(false)}>
              Abbrechen
            </Button>
            <Button
              variant="danger"
              loading={busy === "del"}
              onClick={() =>
                run("del", async () => {
                  await api("/api/auth/account", { method: "DELETE", body: { password: delPw } });
                  router.replace("/");
                  router.refresh();
                })
              }
            >
              Endgültig löschen
            </Button>
          </>
        }
      >
        <div className="space-y-3 p-5">
          <p className="text-[14px] text-ink-2">Bitte bestätige mit deinem Passwort. Dieser Schritt kann nicht rückgängig gemacht werden.</p>
          <input type="password" autoComplete="current-password" value={delPw} onChange={(e) => setDelPw(e.target.value)} className={field} placeholder="Passwort" />
        </div>
      </Dialog>
    </main>
  );
}
