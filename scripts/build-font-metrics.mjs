// Builds compact advance-width tables for the curated slide fonts.
// Output is used by the layout engine to measure & fit text identically
// in the browser, on the server and for the PowerPoint export.
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
const dir = process.argv[2];
const outFile = process.argv[3];
const CHARS = Array.from(new Set(
  Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") +
  "ÄÖÜäöüßéèêëàáâãåçñíìîïóòôõøúùûœæÉÈÀÁÂÇÑÍÓÔÚØÆŒ€£¥„“”‚‘’«»–—…•·°×÷±→←↑↓↔≈≠≤≥%‰§©®™²³¹½¼¾µ✓"
)).join("");
const out = { chars: CHARS, fonts: {} };
for (const file of fs.readdirSync(dir).sort()) {
  const m = file.match(/^(.+)-(\d+)\.ttf$/);
  if (!m) continue;
  const fam = m[1].replace(/_/g, " ");
  const weight = Number(m[2]);
  if (![400, 700].includes(weight)) continue;
  const buf = fs.readFileSync(path.join(dir, file));
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const upm = font.unitsPerEm;
  const widths = [];
  for (const ch of CHARS) {
    const g = font.charToGlyph(ch);
    const adv = g && g.index !== 0 ? g.advanceWidth : null;
    widths.push(adv == null ? -1 : Math.round((adv / upm) * 1000));
  }
  const valid = widths.filter((w) => w > 0);
  const avg = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
  const os2 = font.tables.os2 || {};
  out.fonts[fam] ??= {};
  out.fonts[fam][weight] = {
    w: widths.map((w) => (w < 0 ? avg : w)),
    cap: Math.round(((os2.sCapHeight || upm * 0.7) / upm) * 1000),
    x: Math.round(((os2.sxHeight || upm * 0.5) / upm) * 1000),
    asc: Math.round((font.ascender / upm) * 1000),
    desc: Math.round((-font.descender / upm) * 1000),
  };
  console.log(fam, weight, "avg", avg, "missing", widths.filter((w) => w < 0).length);
}
fs.writeFileSync(outFile, JSON.stringify(out));
console.log("bytes", fs.statSync(outFile).size);
