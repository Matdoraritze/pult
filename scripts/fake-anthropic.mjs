// Local stand-in for the Anthropic Messages API (streaming SSE) used to
// integration-test the real generation code path without an API key.
// Usage: node scripts/fake-anthropic.mjs [port] [--reject-fallbacks]
import http from "node:http";
import fs from "node:fs";

const port = Number(process.argv[2] ?? 4010);
const rejectFallbacks = process.argv.includes("--reject-fallbacks");
const logFile = process.env.FAKE_LOG ?? "/tmp/fake-anthropic.log";
fs.writeFileSync(logFile, "");

const sse = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function outline() {
  const layouts = ["title", "agenda", "section", "bullets", "stats", "chart", "timeline", "cards", "image-text", "comparison", "summary", "closing"];
  return {
    title: "Die Französische Revolution",
    subtitle: "Ursachen, Verlauf und Folgen 1789–1799",
    language: "de",
    audience: "Schülerinnen und Schüler, 9. Klasse",
    tone: "klar und anschaulich",
    themeId: "papier",
    slides: layouts.map((layout, i) => ({
      layout,
      title: ["Die Französische Revolution", "Überblick", "Vorgeschichte", "Ursachen der Revolution", "Frankreich 1789 in Zahlen", "Staatsverschuldung", "Chronik der Revolution", "Ideale der Revolution", "Der Sturm auf die Bastille", "Gewinner und Verlierer", "Das Wichtigste in Kürze", "Vielen Dank!"][i],
      intent: "Der Folie Sinn geben",
      keyPoints: ["Punkt A", "Punkt B", "Punkt C"],
      imageQuery: ["title", "image-text"].includes(layout) ? "storming of the bastille painting" : "",
      imageSource: ["title", "image-text"].includes(layout) ? "archive" : "none",
    })),
  };
}

function slideFor(layout, title) {
  const base = { layout, eyebrow: "", title, subtitle: "", body: "", items: [], columns: [], chart: { type: "none", unit: "", categories: [], series: [] }, table: { headers: [], rows: [] }, quote: { text: "", author: "", role: "" }, source: "", notes: `Notiz zu ${title}.` };
  const items3 = [
    { title: "Finanzkrise", text: "Der Staat war hoch verschuldet, auch durch Kriege und den Hofstaat.", value: "", label: "", icon: "" },
    { title: "Ständegesellschaft", text: "Der dritte Stand trug die Steuerlast, hatte aber kaum Rechte.", value: "", label: "", icon: "" },
    { title: "Aufklärung", text: "Ideen von Freiheit und Gleichheit verbreiteten sich rasch.", value: "", label: "", icon: "" },
  ];
  switch (layout) {
    case "title": return { ...base, eyebrow: "Geschichte · Klasse 9", subtitle: "Ursachen, Verlauf und Folgen 1789–1799", body: "Referat" };
    case "agenda": return { ...base, items: ["Vorgeschichte", "Verlauf", "Folgen", "Fazit"].map((t) => ({ title: t, text: "", value: "", label: "", icon: "" })) };
    case "section": return { ...base, subtitle: "Wie es zur Revolution kam" };
    case "stats": return { ...base, items: [{ title: "Einwohner", text: "Frankreich war das bevölkerungsreichste Land Westeuropas.", value: "28 Mio.", label: "", icon: "" }, { title: "Dritter Stand", text: "Anteil an der Bevölkerung", value: "98 %", label: "", icon: "" }], source: "Quelle: Schulbuchwissen (gerundet)" };
    case "chart": return { ...base, body: "Die Schulden stiegen bis 1789 stark an.", chart: { type: "column", unit: "Mrd. Livres", categories: ["1774", "1781", "1786", "1789"], series: [{ name: "Schulden", values: [1.5, 2.2, 3.3, 4.5] }] }, source: "Quelle: gerundete Schätzwerte" };
    case "timeline": return { ...base, items: [["1789", "Bastille", "Sturm auf die Bastille am 14. Juli."], ["1791", "Verfassung", "Frankreich wird konstitutionelle Monarchie."], ["1793", "Terror", "Herrschaft der Jakobiner."], ["1799", "Napoleon", "Staatsstreich beendet die Revolution."]].map(([label, t, x]) => ({ label, title: t, text: x, value: "", icon: "" })) };
    case "cards": return { ...base, items: [["Freiheit", "Rechte gegen Willkür.", "scale"], ["Gleichheit", "Gleiche Rechte für alle Bürger.", "users"], ["Brüderlichkeit", "Solidarität in der Nation.", "handshake"]].map(([t, x, icon]) => ({ title: t, text: x, icon, value: "", label: "" })) };
    case "image-text": return { ...base, body: "Am 14. Juli 1789 stürmten Pariser Bürger das Gefängnis – ein Symbol der königlichen Macht.", items: [{ title: "", text: "Heute Nationalfeiertag", value: "", label: "", icon: "" }] };
    case "comparison": return { ...base, columns: [{ heading: "Gewinner", items: ["Bürgertum", "Bauern"] }, { heading: "Verlierer", items: ["Adel", "Klerus"] }] };
    case "closing": return { ...base, subtitle: "Fragen und Diskussion", items: [{ title: "Quellen", text: "Schulbuch, bpb", value: "", label: "", icon: "" }] };
    default: return { ...base, items: items3 };
  }
}

const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {};
  const sys = Array.isArray(body.system) ? body.system.map((b) => b.text).join("\n") : String(body.system ?? "");
  const user = typeof body.messages?.[0]?.content === "string" ? body.messages[0].content : JSON.stringify(body.messages?.[0]?.content);
  const kind = body.tools?.some((t) => String(t.type).startsWith("web_search")) ? "research" : /plan the presentation structure/.test(sys) ? "outline" : /design system/.test(sys) ? "theme" : "slides";
  fs.appendFileSync(
    logFile,
    JSON.stringify({ path: req.url, kind, model: body.model, beta: req.headers["anthropic-beta"], key: req.headers["x-api-key"] ? "present" : "missing", fallbacks: body.fallbacks, output_config: body.output_config ? { effort: body.output_config.effort, format: body.output_config.format?.type } : null, thinking: body.thinking, max_tokens: body.max_tokens, stream: body.stream }) + "\n",
  );
  if (req.url !== "/v1/messages?beta=true" && req.url !== "/v1/messages") {
    res.writeHead(404).end();
    return;
  }
  if (rejectFallbacks && body.fallbacks) {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "fallbacks: not supported for this account" } }));
    return;
  }
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  sse(res, "message_start", { message: { id: "msg_fake", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 0 } } });
  let index = 0;
  // thinking block (empty display like Opus 5.5 default)
  sse(res, "content_block_start", { index, content_block: { type: "thinking", thinking: "", signature: "" } });
  sse(res, "content_block_delta", { index, delta: { type: "signature_delta", signature: "sig" } });
  sse(res, "content_block_stop", { index });
  index++;
  await sleep(150);
  let text;
  if (kind === "research") {
    for (const q of ["Französische Revolution Ursachen", "Staatsverschuldung Frankreich 1789"]) {
      sse(res, "content_block_start", { index, content_block: { type: "server_tool_use", id: "srvtoolu_" + index, name: "web_search", input: {} } });
      sse(res, "content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify({ query: q }) } });
      sse(res, "content_block_stop", { index });
      index++;
      sse(res, "content_block_start", { index, content_block: { type: "web_search_tool_result", tool_use_id: "srvtoolu_" + (index - 1), content: [] } });
      sse(res, "content_block_stop", { index });
      index++;
      await sleep(200);
    }
    text = "- 1789 Einberufung der Generalstände (bpb)\n- 14. Juli 1789 Sturm auf die Bastille (Britannica)";
  } else if (kind === "outline") text = JSON.stringify(outline());
  else if (kind === "theme")
    text = JSON.stringify({ name: "Rubin", description: "Dunkel mit roten Akzenten", mode: "dark", colors: { bg: "#111114", surface: "#1C1C21", text: "#F5F5F5", muted: "#A0A0A8", accent: "#E5322D", accent2: "#F2B33D", onAccent: "#FFFFFF", line: "#2C2C33", chart: ["#E5322D", "#F2B33D", "#6EA8FF", "#5CD6A8", "#B69CFF"] }, fonts: { heading: "Archivo", body: "Inter", headingWeight: 800 }, heading: { uppercase: false, tracking: -0.03, lineHeight: 1.04 }, style: { radius: 4, cards: "outline", titleAlign: "left", decoration: "rule", imageStyle: "bleed", eyebrow: "mono", footer: true, coverStyle: "overlay", sectionStyle: "accent" } });
  else {
    const m = user.match(/Write slides (\d+) to (\d+)/);
    const o = outline();
    let wanted;
    if (m) wanted = o.slides.slice(Number(m[1]) - 1, Number(m[2]));
    else wanted = [{ layout: "bullets", title: "Überarbeitete Folie" }];
    text = JSON.stringify({ slides: wanted.map((s) => slideFor(s.layout, s.title)) });
  }
  sse(res, "content_block_start", { index, content_block: { type: "text", text: "" } });
  for (let i = 0; i < text.length; i += 60) {
    sse(res, "content_block_delta", { index, delta: { type: "text_delta", text: text.slice(i, i + 60) } });
    if (i % 600 === 0) await sleep(20);
  }
  sse(res, "content_block_stop", { index });
  sse(res, "message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 500 } });
  sse(res, "message_stop", {});
  res.end();
});
server.listen(port, () => console.log("fake anthropic on", port, rejectFallbacks ? "(rejecting fallbacks)" : ""));
