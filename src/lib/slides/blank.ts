import type { LayoutId, Slide } from "./types";
import { newId } from "./validate";

/** Starter content for a new slide of a given layout. */
export function blankSlide(layout: LayoutId): Slide {
  const id = newId();
  const item = (title: string, text: string, extra: Record<string, string> = {}) => ({ title, text, ...extra });
  switch (layout) {
    case "title":
      return { id, layout, title: "Titel der Präsentation", subtitle: "Untertitel" };
    case "agenda":
      return { id, layout, title: "Agenda", items: [item("Erstes Kapitel", ""), item("Zweites Kapitel", ""), item("Drittes Kapitel", "")] };
    case "section":
      return { id, layout, title: "Neues Kapitel", subtitle: "Worum es in diesem Abschnitt geht" };
    case "cards":
      return { id, layout, title: "Drei zentrale Aspekte", items: [item("Erster Aspekt", "Kurze Erläuterung", { icon: "lightbulb" }), item("Zweiter Aspekt", "Kurze Erläuterung", { icon: "target" }), item("Dritter Aspekt", "Kurze Erläuterung", { icon: "users" })] };
    case "image-text":
      return { id, layout, title: "Überschrift", body: "Ein kurzer Text, der das Bild erklärt und die Kernaussage der Folie vermittelt." };
    case "image-full":
      return { id, layout, title: "Eine starke Aussage", subtitle: "Bildunterschrift" };
    case "stats":
      return { id, layout, title: "Zahlen im Überblick", items: [item("Kennzahl", "Erläuterung", { value: "42 %" }), item("Kennzahl", "Erläuterung", { value: "1,5 Mio." }), item("Kennzahl", "Erläuterung", { value: "2030" })] };
    case "chart":
      return { id, layout, title: "Entwicklung im Überblick", chart: { type: "column", unit: "", categories: ["2021", "2022", "2023", "2024"], series: [{ name: "Wert", values: [12, 18, 24, 31] }] } };
    case "timeline":
      return { id, layout, title: "Zeitachse", items: [item("Ereignis", "Beschreibung", { label: "1990" }), item("Ereignis", "Beschreibung", { label: "2000" }), item("Ereignis", "Beschreibung", { label: "2010" }), item("Ereignis", "Beschreibung", { label: "2020" })] };
    case "process":
      return { id, layout, title: "So läuft es ab", items: [item("Schritt eins", "Beschreibung"), item("Schritt zwei", "Beschreibung"), item("Schritt drei", "Beschreibung")] };
    case "comparison":
      return { id, layout, title: "Im Vergleich", columns: [{ heading: "Vorteile", items: ["Erster Punkt", "Zweiter Punkt", "Dritter Punkt"] }, { heading: "Nachteile", items: ["Erster Punkt", "Zweiter Punkt", "Dritter Punkt"] }] };
    case "table":
      return { id, layout, title: "Übersicht", table: { headers: ["Spalte A", "Spalte B", "Spalte C"], rows: [["Wert", "Wert", "Wert"], ["Wert", "Wert", "Wert"], ["Wert", "Wert", "Wert"]] } };
    case "quote":
      return { id, layout, title: "Zitat", quote: { text: "Ein prägnantes Zitat, das die Kernaussage unterstreicht.", author: "Name", role: "Rolle, Jahr" } };
    case "summary":
      return { id, layout, title: "Das Wichtigste in Kürze", items: [item("Erkenntnis eins", "Kurze Erläuterung"), item("Erkenntnis zwei", "Kurze Erläuterung"), item("Erkenntnis drei", "Kurze Erläuterung")] };
    case "closing":
      return { id, layout, title: "Vielen Dank!", subtitle: "Fragen und Diskussion" };
    case "bullets":
    default:
      return { id, layout: "bullets", title: "Neue Folie", items: [item("Erster Punkt", "Kurze Erläuterung"), item("Zweiter Punkt", "Kurze Erläuterung"), item("Dritter Punkt", "Kurze Erläuterung")] };
  }
}

export const LAYOUT_INFO: { id: LayoutId; label: string }[] = [
  { id: "title", label: "Titel" },
  { id: "agenda", label: "Agenda" },
  { id: "section", label: "Kapitel" },
  { id: "bullets", label: "Kernpunkte" },
  { id: "cards", label: "Karten" },
  { id: "image-text", label: "Text und Bild" },
  { id: "image-full", label: "Vollbild" },
  { id: "stats", label: "Zahlen" },
  { id: "chart", label: "Diagramm" },
  { id: "timeline", label: "Zeitachse" },
  { id: "process", label: "Prozess" },
  { id: "comparison", label: "Vergleich" },
  { id: "table", label: "Tabelle" },
  { id: "quote", label: "Zitat" },
  { id: "summary", label: "Zusammenfassung" },
  { id: "closing", label: "Abschluss" },
];
