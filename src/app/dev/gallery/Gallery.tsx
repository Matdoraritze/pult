/* eslint-disable react-hooks/set-state-in-effect -- dev-only QA page */
"use client";

import { useEffect, useMemo, useState } from "react";
import { SlideCanvas } from "@/components/slides/SlideCanvas";
import { BUILTIN_THEMES } from "@/lib/slides/themes";
import { SAMPLE_CLIMATE } from "@/lib/slides/samples";
import { sectionNumbers, renderSlide } from "@/lib/slides/layout";
import type { Slide } from "@/lib/slides/types";

const EXTRA: Slide[] = [
  { id: "x1", layout: "bullets", title: "Warum Klimaschutz sich lohnt", items: [
    { title: "Gesundheit", text: "Sauberere Luft verhindert jedes Jahr Millionen vorzeitiger Todesfälle." },
    { title: "Wirtschaft", text: "Jeder Euro für Anpassung spart ein Vielfaches an Schäden." },
    { title: "Unabhängigkeit", text: "Erneuerbare Energie reduziert Importe von Öl und Gas." },
    { title: "Gerechtigkeit", text: "Die Ärmsten leiden am stärksten unter der Erwärmung." },
  ] },
  { id: "x2", layout: "bullets", eyebrow: "Alltag", title: "Was jede und jeder beitragen kann", items: [
    { text: "Öfter Rad, Bahn oder Bus statt Auto" },
    { text: "Weniger Fleisch und weniger Lebensmittelabfall" },
    { text: "Ökostrom beziehen und Energie sparen" },
  ], image: { url: "/samples/arctic.jpg", provider: "sample" } },
  { id: "x3", layout: "image-full", eyebrow: "Perspektive", title: "Ein Planet, keine Alternative", subtitle: "Aufnahme der Erde von der Apollo-17-Mission, 1972", image: { url: "/samples/earth.jpg", provider: "sample" } },
  { id: "x4", layout: "chart", title: "Strommix Deutschland 2024", chart: { type: "bar", unit: "%", categories: ["Wind", "Braunkohle", "Solar", "Erdgas", "Biomasse", "Steinkohle", "Wasserkraft"], series: [{ name: "Anteil", values: [33, 16, 14, 13, 8, 5, 4] }] }, source: "Quelle: Fraunhofer ISE, Energy-Charts (gerundet)" },
  { id: "x5", layout: "chart", title: "Emissionen nach Sektor", chart: { type: "column", unit: "Mt", categories: ["Energie", "Industrie", "Gebäude", "Verkehr", "Landwirtsch."], series: [{ name: "1990", values: [466, 284, 210, 164, 80] }, { name: "2023", values: [205, 155, 102, 146, 60] }] }, body: "Die Energiewirtschaft hat ihre Emissionen mehr als halbiert, der Verkehr kaum.", source: "Quelle: Umweltbundesamt (gerundet)" },
  { id: "x6", layout: "stats", title: "Zwei Kennzahlen", items: [{ value: "65 %", title: "weniger Emissionen bis 2030", text: "gegenüber 1990" }, { value: "2045", title: "Klimaneutralität", text: "laut Klimaschutzgesetz" }] },
  { id: "x7", layout: "cards", title: "Drei Säulen", body: "Die Energiewende ruht auf drei Prinzipien.", items: [{ icon: "zap", title: "Erneuerbar", text: "Strom aus Wind und Sonne." }, { icon: "recycle", title: "Effizient", text: "Weniger Verbrauch bei gleicher Leistung." }, { icon: "network", title: "Vernetzt", text: "Intelligente Netze und Speicher gleichen Schwankungen aus." }] },
];

export default function Gallery() {
  const [themeId, setThemeId] = useState("kobalt");
  const [only, setOnly] = useState<number[] | null>(null);
  const [cols, setCols] = useState(2);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("theme")) setThemeId(q.get("theme")!);
    if (q.get("only")) setOnly(q.get("only")!.split(",").map(Number));
    if (q.get("cols")) setCols(Number(q.get("cols")));
  }, []);
  const theme = BUILTIN_THEMES.find((t) => t.id === themeId)!;
  const slides = useMemo(() => [...SAMPLE_CLIMATE.slides, ...EXTRA], []);
  const secs = sectionNumbers(slides);
  return (
    <div style={{ padding: 24, background: "#e9e9ec", minHeight: "100vh" }}>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {BUILTIN_THEMES.map((t) => (
          <button key={t.id} id={`theme-${t.id}`} onClick={() => setThemeId(t.id)} style={{ padding: "6px 10px", background: t.id === themeId ? "#000" : "#fff", color: t.id === themeId ? "#fff" : "#000", borderRadius: 6 }}>{t.name}</button>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 20 }}>
        {slides.map((s, i) => {
          if (only && !only.includes(i + 1)) return null;
          const r = renderSlide(s, theme, { index: i, total: slides.length, deckTitle: SAMPLE_CLIMATE.title, sectionNumber: secs.get(s.id) });
          return (
            <div key={s.id}>
              <div style={{ font: "12px monospace", marginBottom: 4, color: r.overflow ? "red" : "#555" }}>{i + 1}. {s.layout}{r.overflow ? " OVERFLOW" : ""}</div>
              <SlideCanvas slide={s} theme={theme} index={i} total={slides.length} deckTitle={SAMPLE_CLIMATE.title} sectionNumber={secs.get(s.id)} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
