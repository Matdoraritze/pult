// Maps slide font family names to the CSS variables of the self-hosted fonts.
const VARS: Record<string, string> = {
  "Schibsted Grotesk": "--f-schibsted",
  "JetBrains Mono": "--f-jetbrains",
  Inter: "--f-inter",
  Manrope: "--f-manrope",
  "DM Sans": "--f-dmsans",
  "Space Grotesk": "--f-spacegrotesk",
  "IBM Plex Sans": "--f-plex",
  Archivo: "--f-archivo",
  "Instrument Sans": "--f-instrument",
  Outfit: "--f-outfit",
  "Hanken Grotesk": "--f-hanken",
  "Funnel Display": "--f-funnel",
  Fraunces: "--f-fraunces",
  "Playfair Display": "--f-playfair",
  "Source Serif 4": "--f-sourceserif",
  Newsreader: "--f-newsreader",
};

const SERIF = new Set(["Fraunces", "Playfair Display", "Source Serif 4", "Newsreader"]);

export function cssFont(name: string): string {
  const v = VARS[name];
  const generic = name === "JetBrains Mono" ? "monospace" : SERIF.has(name) ? "Georgia, serif" : "Arial, sans-serif";
  return v ? `var(${v}), "${name}", ${generic}` : `"${name}", ${generic}`;
}
