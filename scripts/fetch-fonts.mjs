// Downloads TTF files of the curated slide fonts (for metrics generation only).
import fs from "node:fs";
import path from "node:path";
const FAMILIES = {
  "Inter": [400, 500, 600, 700],
  "Manrope": [400, 500, 600, 700, 800],
  "DM Sans": [400, 500, 600, 700],
  "Space Grotesk": [400, 500, 600, 700],
  "IBM Plex Sans": [400, 500, 600, 700],
  "Archivo": [400, 500, 600, 700, 800],
  "Instrument Sans": [400, 500, 600, 700],
  "Schibsted Grotesk": [400, 500, 600, 700, 800],
  "Outfit": [400, 500, 600, 700],
  "Fraunces": [400, 500, 600, 700],
  "Playfair Display": [400, 500, 600, 700],
  "Source Serif 4": [400, 500, 600, 700],
  "Newsreader": [400, 500, 600, 700],
  "JetBrains Mono": [400, 500, 600, 700],
  "Hanken Grotesk": [400, 500, 600, 700],
  "Funnel Display": [400, 500, 600, 700],
};
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const UA = "Mozilla/5.0 (Windows NT 6.1) AppleWebKit/534.30 (KHTML, like Gecko) Chrome/12.0.742.112 Safari/534.30"; // old UA -> TTF
for (const [fam, weights] of Object.entries(FAMILIES)) {
  for (const w of weights) {
    const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam)}:wght@${w}`;
    const css = await (await fetch(url, { headers: { "User-Agent": UA } })).text();
    const m = css.match(/url\((https:[^)]+)\)/);
    if (!m) { console.log("NO URL", fam, w, css.slice(0, 200)); continue; }
    const buf = Buffer.from(await (await fetch(m[1])).arrayBuffer());
    const file = path.join(out, `${fam.replace(/ /g, "_")}-${w}.ttf`);
    fs.writeFileSync(file, buf);
    console.log(fam, w, buf.length, m[1].slice(-12));
  }
}
