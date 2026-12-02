import type { GenerationSettings } from "@/lib/slides/types";

export interface CreateSettings extends GenerationSettings {
  designPreset?: string | null;
  designPrompt?: string | null;
}

export const SLIDE_OPTIONS = [5, 10, 15, 20];
export const DURATION_OPTIONS = [5, 10, 15, 20];
export const AUDIENCES: { id: string; label: string }[] = [
  { id: "schueler", label: "Schüler" },
  { id: "studenten", label: "Studenten" },
  { id: "lehrer", label: "Lehrer" },
  { id: "berufstaetige", label: "Berufstätige" },
  { id: "allgemein", label: "Allgemeines Publikum" },
];
export const STYLES: { id: string; label: string; hint: string }[] = [
  { id: "modern", label: "Modern", hint: "Klare Aussagen, starke Bilder" },
  { id: "minimalistisch", label: "Minimalistisch", hint: "Wenig Text, viel Raum" },
  { id: "kreativ", label: "Kreativ", hint: "Storytelling und Zitate" },
  { id: "wissenschaftlich", label: "Wissenschaftlich", hint: "Daten, Diagramme, Quellen" },
  { id: "geschaeftlich", label: "Geschäftlich", hint: "Zahlen und Empfehlungen" },
  { id: "akademisch", label: "Akademisch", hint: "Definitionen und Theorie" },
];
export const DESIGN_QUICK: { id: string; label: string; swatch: [string, string] }[] = [
  { id: "hell", label: "Hell", swatch: ["#FFFFFF", "#2E44F0"] },
  { id: "dunkel", label: "Dunkel", swatch: ["#0D0F13", "#C6F35A"] },
  { id: "blau", label: "Blau", swatch: ["#F3F7FC", "#1565D8"] },
  { id: "gruen", label: "Grün", swatch: ["#F2F5F0", "#2B7A4B"] },
  { id: "schwarzweiss", label: "Schwarz-Weiß", swatch: ["#FFFFFF", "#000000"] },
];
export const IMAGE_OPTIONS: { id: NonNullable<GenerationSettings["images"]>; label: string; hint: string }[] = [
  { id: "auto", label: "Mit Bildern", hint: "Passende Bilder automatisch" },
  { id: "web", label: "Bilder aus dem Internet", hint: "Freie Fotos von Wikimedia Commons" },
  { id: "ai", label: "Abstrakte Grafiken", hint: "Lokal erzeugt, in den Farben der Vorlage" },
  { id: "none", label: "Ohne Bilder", hint: "Nur Text, Grafiken und Diagramme" },
];
export const EXAMPLES = [
  "Klimawandel",
  "Die Französische Revolution",
  "Künstliche Intelligenz",
  "Photosynthese",
  "Wirtschaft und Inflation",
  "Die Geschichte des Zweiten Weltkriegs",
];
