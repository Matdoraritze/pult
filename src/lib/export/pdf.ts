"use client";

// PDF export: renders every slide at full resolution in the browser and
// assembles a 16:9 PDF. Pixel-identical to the editor.

export async function exportPdf(title: string, nodes: HTMLElement[], onProgress?: (done: number, total: number) => void) {
  const [{ toJpeg, getFontEmbedCSS }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [960, 540], compress: true });
  await document.fonts.ready;
  // wait for images
  await Promise.all(
    nodes.flatMap((n) =>
      Array.from(n.querySelectorAll("img")).map((img) =>
        img.complete ? Promise.resolve() : new Promise<void>((res) => ((img.onload = () => res()), (img.onerror = () => res()))),
      ),
    ),
  );
  const fontEmbedCSS = nodes.length ? await getFontEmbedCSS(nodes[0]) : undefined;
  const ratio = nodes.length > 30 ? 1.25 : 1.5;
  for (let i = 0; i < nodes.length; i++) {
    const data = await toJpeg(nodes[i], { quality: 0.92, pixelRatio: ratio, width: 1920, height: 1080, fontEmbedCSS, cacheBust: false, skipAutoScale: true });
    if (i > 0) pdf.addPage([960, 540], "landscape");
    pdf.addImage(data, "JPEG", 0, 0, 960, 540, undefined, "FAST");
    onProgress?.(i + 1, nodes.length);
  }
  pdf.setProperties({ title, creator: "Pult" });
  const fileName = `${(title || "Präsentation").replace(/[\\/:*?"<>|]+/g, "").slice(0, 80).trim() || "Praesentation"}.pdf`;
  pdf.save(fileName);
}
