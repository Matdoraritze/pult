"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check, Minus, ArrowRight, CircleAlert } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Button, Spinner, buttonClass } from "@/components/ui/Button";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { PENDING_KEY } from "@/lib/client/api";
import type { ImageRef, Slide, Theme } from "@/lib/slides/types";
import { sectionNumbers } from "@/lib/slides/layout";

type Stage = "analyze" | "research" | "structure" | "write" | "design" | "images" | "finalize";
type Status = "pending" | "active" | "done" | "skipped";

const STAGES: { id: Stage; label: string }[] = [
  { id: "analyze", label: "Thema wird analysiert" },
  { id: "research", label: "Inhalte werden recherchiert" },
  { id: "structure", label: "Folien werden strukturiert" },
  { id: "write", label: "Texte werden geschrieben" },
  { id: "design", label: "Design wird erstellt" },
  { id: "images", label: "Bilder werden hinzugefügt" },
  { id: "finalize", label: "Präsentation wird finalisiert" },
];

const LAYOUT_LABEL: Record<string, string> = {
  title: "Titel",
  agenda: "Agenda",
  section: "Kapitel",
  bullets: "Kernpunkte",
  cards: "Karten",
  "image-text": "Text und Bild",
  "image-full": "Bild",
  stats: "Zahlen",
  chart: "Diagramm",
  timeline: "Zeitachse",
  process: "Prozess",
  comparison: "Vergleich",
  table: "Tabelle",
  quote: "Zitat",
  summary: "Zusammenfassung",
  closing: "Abschluss",
};

interface State {
  id: string | null;
  stages: Record<Stage, Status>;
  messages: Partial<Record<Stage, string>>;
  progress: Partial<Record<Stage, { done: number; total: number }>>;
  queries: string[];
  title: string;
  outline: { title: string; layout: string }[];
  slides: (Slide | null)[];
  images: Record<number, ImageRef>;
  theme: Theme | null;
  done: boolean;
  error: string | null;
}

const initial: State = {
  id: null,
  stages: { analyze: "pending", research: "pending", structure: "pending", write: "pending", design: "pending", images: "pending", finalize: "pending" },
  messages: {},
  progress: {},
  queries: [],
  title: "",
  outline: [],
  slides: [],
  images: {},
  theme: null,
  done: false,
  error: null,
};

type Ev =
  | { type: "created"; id: string }
  | { type: "stage"; stage: Stage; status: Exclude<Status, "pending">; message?: string }
  | { type: "research"; query: string }
  | { type: "outline"; title: string; slides: { title: string; layout: string }[] }
  | { type: "slide"; index: number; slide: Slide }
  | { type: "theme"; theme: Theme }
  | { type: "image"; index: number; image: ImageRef }
  | { type: "progress"; stage: Stage; done: number; total: number }
  | { type: "done"; id: string }
  | { type: "error"; message: string }
  | { type: "ping" }
  | { type: "reset" };

function reducer(s: State, e: Ev): State {
  switch (e.type) {
    case "reset":
      return initial;
    case "created":
      return { ...s, id: e.id };
    case "stage":
      return { ...s, stages: { ...s.stages, [e.stage]: e.status }, messages: e.message ? { ...s.messages, [e.stage]: e.message } : s.messages };
    case "research":
      return { ...s, queries: [...s.queries, e.query].slice(-6) };
    case "outline":
      return { ...s, title: e.title || s.title, outline: e.slides };
    case "slide": {
      const slides = [...s.slides];
      slides[e.index] = e.slide;
      return { ...s, slides };
    }
    case "theme":
      return { ...s, theme: e.theme };
    case "image":
      return { ...s, images: { ...s.images, [e.index]: e.image } };
    case "progress":
      return { ...s, progress: { ...s.progress, [e.stage]: { done: e.done, total: e.total } } };
    case "done":
      return { ...s, id: e.id, done: true };
    case "error":
      return { ...s, error: e.message };
    default:
      return s;
  }
}

export function GenerateView({ resumeId }: { resumeId?: string }) {
  const router = useRouter();
  const [s, dispatch] = useReducer(reducer, initial);
  const [prompt, setPrompt] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(false);
  const request = useRef<{ prompt: string; settings: unknown } | null>(null);
  const t0 = useRef(Date.now());

  useEffect(() => {
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - t0.current) / 1000)), 1000);
    return () => clearInterval(iv);
  }, []);

  const poll = async (id: string) => {
    for (let i = 0; i < 200; i++) {
      try {
        const r = await fetch(`/api/presentations/${id}`, { cache: "no-store" });
        if (r.ok) {
          const { presentation } = await r.json();
          if (presentation.status === "ready") {
            dispatch({ type: "done", id });
            return;
          }
          if (presentation.status === "failed") {
            dispatch({ type: "error", message: presentation.progress?.error ?? "Die Erstellung ist fehlgeschlagen." });
            return;
          }
          if (presentation.prompt) setPrompt(presentation.prompt);
          const st = presentation.progress?.stage as Stage | undefined;
          if (st) {
            const order = STAGES.map((x) => x.id);
            const cur = order.indexOf(st);
            order.forEach((id2, k) => {
              if (k < cur) dispatch({ type: "stage", stage: id2, status: "done" });
              else if (k === cur) dispatch({ type: "stage", stage: id2, status: "active" });
            });
          }
        } else if (r.status === 404) {
          dispatch({ type: "error", message: "Die Präsentation wurde nicht gefunden." });
          return;
        }
      } catch {
        /* retry */
      }
      await new Promise((res) => setTimeout(res, 2000));
    }
  };

  const run = async (req: { prompt: string; settings: unknown }) => {
    dispatch({ type: "reset" });
    t0.current = Date.now();
    setPrompt(req.prompt);
    let createdId: string | null = null;
    try {
      const res = await fetch("/api/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req) });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        dispatch({ type: "error", message: d.error ?? "Die Erstellung konnte nicht gestartet werden." });
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          try {
            const ev = JSON.parse(line) as Ev;
            if (ev.type === "created") {
              createdId = ev.id;
              sessionStorage.removeItem(PENDING_KEY);
              window.history.replaceState(null, "", `/app/new?id=${ev.id}`);
            }
            dispatch(ev);
          } catch {
            /* ignore malformed line */
          }
        }
      }
    } catch {
      // connection lost – the server keeps working; fall back to polling
      if (createdId) await poll(createdId);
      else dispatch({ type: "error", message: "Die Verbindung wurde unterbrochen. Bitte versuche es erneut." });
    }
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (raw) {
      try {
        const p = JSON.parse(raw);
        if (p?.prompt && Date.now() - (p.at ?? 0) < 30 * 60 * 1000) {
          request.current = { prompt: p.prompt, settings: p.settings ?? {} };
          run(request.current);
          return;
        }
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem(PENDING_KEY);
    }
    if (resumeId) {
      dispatch({ type: "created", id: resumeId });
      poll(resumeId);
      return;
    }
    router.replace("/app");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (s.done && s.id) {
      const t = setTimeout(() => router.push(`/app/p/${s.id}`), 1100);
      return () => clearTimeout(t);
    }
  }, [s.done, s.id, router]);

  const count = s.outline.length;
  const writtenSlides = s.slides.map((sl, i) => (sl ? { ...sl, image: s.images[i] ?? sl.image } : null));
  const realSlides = writtenSlides.filter(Boolean) as Slide[];
  const secs = sectionNumbers(realSlides);
  const mm = Math.floor(elapsed / 60);
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex h-14 items-center justify-between border-b border-line bg-paper px-4 sm:px-6">
        <Link href="/app" aria-label="Zur Übersicht">
          <Logo />
        </Link>
        <Link href="/app" className="text-[13px] text-ink-3 hover:text-ink">
          Zur Übersicht
        </Link>
      </header>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[320px_1fr] lg:gap-12 lg:py-12">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="text-[13px] font-medium text-ink-3">{s.done ? "Fertig" : s.error ? "Unterbrochen" : "Präsentation wird erstellt"}</p>
          <h1 className="mt-1.5 text-[22px] font-semibold leading-[1.2] tracking-[-0.025em]">{s.title || "Einen Moment …"}</h1>
          {prompt ? <p className="mt-2 line-clamp-3 text-[14px] leading-[1.5] text-ink-3">„{prompt}“</p> : null}
          <ol className="mt-7 space-y-0">
            {STAGES.map((st, i) => {
              const status = s.stages[st.id];
              const prog = s.progress[st.id];
              let detail: string | null = null;
              if (st.id === "research" && s.queries.length && status !== "skipped") detail = null;
              if (st.id === "structure" && count) detail = `${count} Folien geplant`;
              if (st.id === "write" && prog) detail = `${prog.done} von ${prog.total}`;
              if (st.id === "images" && prog) detail = `${prog.done} von ${prog.total}`;
              if (st.id === "design" && s.messages.design) detail = `Vorlage: ${s.messages.design}`;
              if (st.id === "finalize" && s.messages.finalize) detail = s.messages.finalize;
              if (status === "skipped") detail = "übersprungen";
              return (
                <li key={st.id} className="relative flex gap-3 pb-5">
                  {i < STAGES.length - 1 ? <span className={clsx("absolute left-[9px] top-6 h-[calc(100%-20px)] w-px", status === "done" ? "bg-accent/40" : "bg-line-2")} /> : null}
                  <span className="relative z-10 mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center">
                    {status === "done" ? (
                      <span className="flex h-[19px] w-[19px] items-center justify-center rounded-full bg-accent text-white">
                        <Check size={12} strokeWidth={3} />
                      </span>
                    ) : status === "active" ? (
                      <Spinner className="h-[19px] w-[19px] text-accent" />
                    ) : status === "skipped" ? (
                      <span className="flex h-[19px] w-[19px] items-center justify-center rounded-full border border-line-2 bg-paper text-ink-4">
                        <Minus size={11} />
                      </span>
                    ) : (
                      <span className="h-[19px] w-[19px] rounded-full border border-line-2 bg-paper" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className={clsx("text-[14px]", status === "pending" ? "text-ink-4" : status === "skipped" ? "text-ink-3" : "text-ink", status === "active" && "font-medium")}>{st.label}</p>
                    {detail ? <p className="mt-0.5 text-[13px] text-ink-3 tnum">{detail}</p> : null}
                    {st.id === "research" && s.queries.length ? (
                      <ul className="mt-1.5 space-y-1">
                        {s.queries.map((q, k) => (
                          <li key={k} className="anim-in truncate font-mono text-[12px] text-ink-3">
                            ↳ {q}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-1 font-mono text-[12px] text-ink-4 tnum">
            {mm}:{ss} min
          </p>
          {s.done && s.id ? (
            <Link href={`/app/p/${s.id}`} className={buttonClass("primary", "md", "mt-6 w-full")}>
              Präsentation öffnen <ArrowRight size={16} />
            </Link>
          ) : null}
          {s.error ? (
            <div className="mt-6 rounded-[10px] border border-[#f3c7c3] bg-danger-soft p-4">
              <p className="flex items-start gap-2 text-[14px] text-danger">
                <CircleAlert size={16} className="mt-0.5 shrink-0" />
                {s.error}
              </p>
              <div className="mt-3 flex gap-2">
                {request.current ? (
                  <Button size="sm" onClick={() => request.current && run(request.current)}>
                    Erneut versuchen
                  </Button>
                ) : null}
                <Link href="/app" className={buttonClass("secondary", "sm")}>
                  Zur Übersicht
                </Link>
              </div>
            </div>
          ) : null}
        </aside>

        <section aria-label="Vorschau" aria-live="polite">
          {count === 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton aspect-video rounded-[10px]" />
              ))}
            </div>
          ) : (
            <ol className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 xl:grid-cols-3">
              {s.outline.map((o, i) => {
                const slide = writtenSlides[i];
                return (
                  <li key={i}>
                    <div className="overflow-hidden rounded-[10px] bg-paper shadow-sm ring-1 ring-line">
                      {slide && s.theme ? (
                        <div className="anim-in">
                          <SlideCanvas slide={slide} theme={s.theme} index={i} total={count} deckTitle={s.title} sectionNumber={secs.get(slide.id)} />
                        </div>
                      ) : (
                        <div className="relative flex aspect-video flex-col justify-end p-4">
                          <div className="skeleton absolute inset-0 opacity-60" />
                          <span className="relative font-mono text-[11px] uppercase tracking-[0.06em] text-ink-4">{LAYOUT_LABEL[o.layout] ?? o.layout}</span>
                          <span className="relative mt-1 line-clamp-2 text-[14px] font-medium text-ink-2">{o.title}</span>
                        </div>
                      )}
                    </div>
                    <p className="mt-2 flex gap-2 text-[12px] text-ink-4">
                      <span className="font-mono tnum">{String(i + 1).padStart(2, "0")}</span>
                      <span className="truncate">{o.title}</span>
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
