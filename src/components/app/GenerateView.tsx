"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { Check, Minus, ArrowRight, CircleAlert, ExternalLink, Info } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Button, Spinner, buttonClass } from "@/components/ui/Button";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { PENDING_KEY } from "@/lib/client/pending";
import type { ImageRef, Slide, Theme } from "@/lib/slides/types";
import { sectionNumbers } from "@/lib/slides/layout";
import type { CreateSettings, GenEvent, Stage } from "@/lib/local-ai/generate";
import { getDeck } from "@/lib/local/store";

type Status = "pending" | "active" | "done" | "skipped";

const STAGES: { id: Stage; label: string }[] = [
  { id: "analyze", label: "Thema wird analysiert" },
  { id: "research", label: "Inhalte werden recherchiert" },
  { id: "model", label: "KI-Modell wird geladen" },
  { id: "structure", label: "Folien werden strukturiert" },
  { id: "design", label: "Design wird erstellt" },
  { id: "write", label: "Texte werden geschrieben" },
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
  model: { progress: number; text: string; fromCache: boolean } | null;
  mode: { mode: "ai" | "basic"; reason?: string } | null;
  source: { title: string; url: string } | null;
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
  stages: { model: "pending", analyze: "pending", research: "pending", structure: "pending", write: "pending", design: "pending", images: "pending", finalize: "pending" },
  messages: {},
  progress: {},
  model: null,
  mode: null,
  source: null,
  title: "",
  outline: [],
  slides: [],
  images: {},
  theme: null,
  done: false,
  error: null,
};

function reducer(s: State, e: GenEvent | { type: "reset" }): State {
  switch (e.type) {
    case "reset":
      return initial;
    case "created":
      return { ...s, id: e.id };
    case "stage":
      return { ...s, stages: { ...s.stages, [e.stage]: e.status }, messages: e.message ? { ...s.messages, [e.stage]: e.message } : s.messages };
    case "model":
      return { ...s, model: { progress: e.progress, text: e.text, fromCache: e.fromCache } };
    case "mode":
      return { ...s, mode: { mode: e.mode, reason: e.reason } };
    case "source":
      return { ...s, source: { title: e.title, url: e.url } };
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
  }
}

function gb(text: string) {
  const m = text.match(/(\d+)\s*MB fetched/);
  return m ? `${(Number(m[1]) / 1024).toFixed(1).replace(".", ",")} GB` : null;
}

export function GenerateView() {
  const router = useRouter();
  const params = useSearchParams();
  const resumeId = params.get("id");
  const [s, dispatch] = useReducer(reducer, initial);
  const [prompt, setPrompt] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [interrupted, setInterrupted] = useState(false);
  const started = useRef(false);
  const [request, setRequest] = useState<{ prompt: string; settings: CreateSettings } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const t0 = useRef(0);

  useEffect(() => {
    t0.current = Date.now();
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - t0.current) / 1000)), 1000);
    return () => clearInterval(iv);
  }, []);

  const run = async (req: { prompt: string; settings: CreateSettings }) => {
    dispatch({ type: "reset" });
    t0.current = Date.now();
    setPrompt(req.prompt);
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    const { generateLocal } = await import("@/lib/local-ai/generate");
    await generateLocal({
      prompt: req.prompt,
      settings: req.settings,
      signal: ctrl.signal,
      emit: (ev) => {
        if (ev.type === "created") {
          sessionStorage.removeItem(PENDING_KEY);
          window.history.replaceState(null, "", `${window.location.pathname}?id=${ev.id}`);
        }
        dispatch(ev);
      },
    });
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (raw) {
      try {
        const p = JSON.parse(raw);
        if (p?.prompt && Date.now() - (p.at ?? 0) < 30 * 60 * 1000) {
          const r = { prompt: p.prompt, settings: p.settings ?? {} };
          // eslint-disable-next-line react-hooks/set-state-in-effect -- the request lives in sessionStorage, which only exists in the browser
          setRequest(r);
          run(r);
          return;
        }
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem(PENDING_KEY);
    }
    if (resumeId) {
      // the page was reloaded while generating – generation lives in the tab
      getDeck(resumeId).then((d) => {
        if (d && d.slides.length) {
          if (d.prompt) {
            setPrompt(d.prompt);
            setRequest({ prompt: d.prompt, settings: d.settings as CreateSettings });
          }
          setInterrupted(true);
        } else router.replace("/app/");
      });
      return;
    }
    router.replace("/app/");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!s.done && !s.error && s.id) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [s.done, s.error, s.id]);

  useEffect(() => {
    if (s.done && s.id) {
      const t = setTimeout(() => router.push(`/app/edit/?id=${s.id}`), 1200);
      return () => clearTimeout(t);
    }
  }, [s.done, s.id, router]);

  const count = s.outline.length;
  const written = s.slides.map((sl, i) => (sl ? { ...sl, image: s.images[i] ?? sl.image } : null));
  const secs = sectionNumbers(written.filter(Boolean) as Slide[]);
  const mm = Math.floor(elapsed / 60);
  const ss = String(elapsed % 60).padStart(2, "0");
  const running = !s.done && !s.error && !interrupted;

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="flex h-14 items-center justify-between border-b border-line bg-paper px-4 sm:px-6">
        <Link href="/app/" aria-label="Zur Übersicht">
          <Logo />
        </Link>
        {running ? (
          <button
            onClick={() => {
              abort.current?.abort();
              router.push("/app/");
            }}
            className="text-[13px] text-ink-3 hover:text-ink"
          >
            Abbrechen
          </button>
        ) : (
          <Link href="/app/" className="text-[13px] text-ink-3 hover:text-ink">
            Zur Übersicht
          </Link>
        )}
      </header>
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[330px_1fr] lg:gap-12 lg:py-12">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="text-[13px] font-medium text-ink-3">{s.done ? "Fertig" : s.error || interrupted ? "Unterbrochen" : "Präsentation wird erstellt"}</p>
          <h1 className="mt-1.5 text-[22px] font-semibold leading-[1.2] tracking-[-0.025em]">{s.title || "Einen Moment …"}</h1>
          {prompt ? <p className="mt-2 line-clamp-3 text-[14px] leading-[1.5] text-ink-3">„{prompt}“</p> : null}
          {s.mode?.mode === "basic" ? (
            <p className="mt-4 flex gap-2 rounded-[10px] border border-line bg-paper p-3 text-[13px] leading-[1.5] text-ink-2">
              <Info size={15} className="mt-0.5 shrink-0 text-ink-3" />
              <span>
                Basis-Modus: {s.mode.reason ?? "Die lokale KI ist auf diesem Gerät nicht verfügbar."} Pult erstellt die Folien direkt aus der Wikipedia-Quelle. Für KI-Texte einen aktuellen Chrome, Edge oder Safari auf einem Laptop nutzen.
              </span>
            </p>
          ) : null}
          {interrupted ? (
            <div className="mt-6 rounded-[10px] border border-line bg-paper p-4 text-[14px] text-ink-2">
              Die Erstellung wurde durch das Neuladen der Seite unterbrochen. Bereits fertige Folien sind gespeichert.
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/app/edit/?id=${resumeId}`} className={buttonClass("secondary", "sm")}>
                  Bisheriges Ergebnis öffnen
                </Link>
                {request ? (
                  <Button size="sm" onClick={() => (setInterrupted(false), run(request))}>
                    Neu erstellen
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <ol className="mt-7">
              {STAGES.map((st, i) => {
                const status = s.stages[st.id];
                const prog = s.progress[st.id];
                let detail: string | null = null;
                if (st.id === "analyze" && s.messages.analyze) detail = `Thema: ${s.messages.analyze}`;
                if (st.id === "research" && s.messages.research) detail = s.messages.research;
                if (st.id === "model" && s.model && status === "active") {
                  const size = gb(s.model.text);
                  detail = s.model.fromCache ? "Aus dem Gerätespeicher" : `Einmaliger Download: ${Math.round(s.model.progress * 100)} %${size ? ` (${size})` : ""}`;
                }
                if (st.id === "model" && status === "done") detail = "Bereit – läuft auf deinem Gerät";
                if (st.id === "structure" && s.messages.structure) detail = s.messages.structure;
                if ((st.id === "write" || st.id === "images") && prog) detail = `${prog.done} von ${prog.total}`;
                if (st.id === "design" && s.messages.design) detail = `Vorlage: ${s.messages.design}`;
                if (st.id === "finalize" && s.messages.finalize) detail = s.messages.finalize;
                if (status === "skipped") detail = st.id === "model" ? "nicht verfügbar – Basis-Modus" : s.messages[st.id] ?? "übersprungen";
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
                    <div className="min-w-0 flex-1">
                      <p className={clsx("text-[14px]", status === "pending" ? "text-ink-4" : status === "skipped" ? "text-ink-3" : "text-ink", status === "active" && "font-medium")}>{st.label}</p>
                      {detail ? <p className="mt-0.5 text-[13px] text-ink-3 tnum">{detail}</p> : null}
                      {st.id === "model" && status === "active" && s.model && !s.model.fromCache ? (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${Math.round(s.model.progress * 100)}%` }} />
                        </div>
                      ) : null}
                      {st.id === "research" && s.source ? (
                        <a href={s.source.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                          Quelle öffnen <ExternalLink size={11} />
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {!interrupted ? (
            <p className="mt-1 font-mono text-[12px] text-ink-4 tnum">
              {mm}:{ss} min
            </p>
          ) : null}
          {running ? <p className="mt-3 text-[12px] leading-[1.5] text-ink-4">Bitte lass diesen Tab geöffnet – die KI arbeitet direkt in deinem Browser.</p> : null}
          {s.done && s.id ? (
            <Link href={`/app/edit/?id=${s.id}`} className={buttonClass("primary", "md", "mt-6 w-full")}>
              Präsentation öffnen <ArrowRight size={16} />
            </Link>
          ) : null}
          {s.error ? (
            <div className="mt-6 rounded-[10px] border border-[#f3c7c3] bg-danger-soft p-4">
              <p className="flex items-start gap-2 text-[14px] text-danger">
                <CircleAlert size={16} className="mt-0.5 shrink-0" />
                {s.error}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {request ? (
                  <Button size="sm" onClick={() => run(request)}>
                    Erneut versuchen
                  </Button>
                ) : null}
                {s.id && s.slides.some(Boolean) ? (
                  <Link href={`/app/edit/?id=${s.id}`} className={buttonClass("secondary", "sm")}>
                    Bisheriges Ergebnis öffnen
                  </Link>
                ) : null}
                <Link href="/app/" className={buttonClass("secondary", "sm")}>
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
                const slide = written[i];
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
