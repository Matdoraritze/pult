"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { api, ApiError } from "@/lib/client/api";

function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
}

export function AuthForm({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const register = mode === "register";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(register ? "/api/auth/register" : "/api/auth/login", { body: register ? { name, email, password } : { email, password } });
      router.replace(safeNext(next));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Etwas ist schiefgelaufen.");
      setBusy(false);
    }
  };

  const field = "h-11 w-full rounded-[8px] border border-line-2 bg-paper px-3 text-[15px] outline-none transition-[border-color,box-shadow] focus:border-accent focus:shadow-[0_0_0_3px_rgba(46,68,240,0.12)] focus-visible:outline-none";
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {register ? (
        <div>
          <label htmlFor="name" className="mb-1.5 block text-[13px] font-medium text-ink-2">
            Name
          </label>
          <input id="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </div>
      ) : null}
      <div>
        <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-ink-2">
          E-Mail-Adresse
        </label>
        <input id="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
      </div>
      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor="password" className="block text-[13px] font-medium text-ink-2">
            Passwort
          </label>
          {register ? <span className="text-[12px] text-ink-4">mindestens 8 Zeichen</span> : null}
        </div>
        <input
          id="password"
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          required
          minLength={register ? 8 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field}
        />
      </div>
      {error ? (
        <p role="alert" className="rounded-[8px] bg-danger-soft px-3 py-2 text-[13px] text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" loading={busy} className="w-full">
        {register ? "Konto erstellen" : "Anmelden"}
      </Button>
      <p className="text-center text-[14px] text-ink-3">
        {register ? "Schon ein Konto? " : "Noch kein Konto? "}
        <Link href={`${register ? "/login" : "/register"}${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
          {register ? "Anmelden" : "Kostenlos registrieren"}
        </Link>
      </p>
      {register ? (
        <p className="text-center text-[12px] leading-[1.5] text-ink-4">
          Mit der Registrierung akzeptierst du die{" "}
          <Link href="/datenschutz" className="underline underline-offset-2">
            Datenschutzhinweise
          </Link>
          .
        </p>
      ) : null}
    </form>
  );
}
