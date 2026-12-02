/* eslint-disable @typescript-eslint/no-require-imports */
// End-to-end test of the static Pult build.
// Usage: node tests/e2e-static.cjs http://localhost:8080/pult  [syncServerUrl]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:8080/pult";
const SYNC = process.argv[3] || "";
const fixture = fs.readFileSync(path.join(__dirname, "fixtures/wiki-photosynthese.json"), "utf8");
const sampleJpg = fs.readFileSync(path.join(__dirname, "../public/samples/wind.jpg"));
const ok = (...a) => console.log("✓", ...a);

// Scripted stand-in for the local GPU model: produces schema-valid JSON.
const TEST_LLM = `
window.__PULT_TEST_LLM__ = async (messages, schema) => {
  const user = messages[messages.length - 1].content;
  let n = 0;
  const words = { title: "Kernaussage", text: "Ein kurzer, erklärender Satz mit einem konkreten Fakt.", heading: "Spalte", body: "Zwei kurze Sätze erklären den Zusammenhang anschaulich.", notes: "Hier erkläre ich die Folie in zwei Sätzen.", subtitle: "Wie Pflanzen aus Licht Energie gewinnen", focus: "Worum es auf der Folie geht", imageQuery: "green leaf sunlight", value: "42 %", label: "1779", author: "Name", role: "Rolle" };
  const gen = (s, key, i) => {
    if (s.enum) return s.enum[(n++ + (i || 0)) % s.enum.length];
    if (s.type === "object") { const o = {}; for (const k of Object.keys(s.properties)) o[k] = gen(s.properties[k], k, i); return o; }
    if (s.type === "array") { const c = Math.max(s.minItems || 0, Math.min(s.maxItems ?? 3, 3)); return Array.from({ length: c }, (_, j) => gen(s.items, key, j)); }
    if (s.type === "string") { const w = words[key] || "Text"; return key === "title" || key === "heading" ? w + " " + ((i || 0) + 1) : key === "label" ? String(1779 + (i || 0) * 20) : w; }
    if (s.type === "number") return 1;
    return false;
  };
  await new Promise((r) => setTimeout(r, 40));
  const out = gen(schema, "root", 0);
  if (out.title && /Plane genau/.test(user)) out.title = "Photosynthese verstehen";
  return JSON.stringify(out);
};`;

async function mockNetwork(ctx) {
  await ctx.route("https://de.wikipedia.org/w/api.php*", (route) => {
    const u = route.request().url();
    const body = u.includes("list=search") ? JSON.stringify({ query: { search: [{ title: "Photosynthese" }] } }) : fixture;
    route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body });
  });
  await ctx.route("https://commons.wikimedia.org/w/api.php*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({
        query: {
          pages: {
            1: { title: "File:Leaf.jpg", index: 1, imageinfo: [{ url: "https://upload.wikimedia.org/test/leaf.jpg", thumburl: "https://upload.wikimedia.org/test/1920px-leaf.jpg", width: 1920, height: 1280, mime: "image/jpeg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Leaf.jpg", extmetadata: { LicenseShortName: { value: "CC BY-SA 4.0" }, Artist: { value: "Testfoto" } } }] },
          },
        },
      }),
    }),
  );
  await ctx.route("https://upload.wikimedia.org/**", (route) => route.fulfill({ status: 200, contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" }, body: sampleJpg }));
}

async function newCtx(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...opts });
  await mockNetwork(ctx);
  return ctx;
}

function watch(page, errs) {
  page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource.*favicon/.test(m.text())) errs.push(m.text().slice(0, 300));
  });
}

async function create(page, prompt, { slides } = {}) {
  await page.goto(BASE + "/");
  await page.fill("#create-prompt", prompt);
  if (slides) {
    await page.click("button:has-text('Folien')");
    await page.click(`[role=dialog] button:has-text('${slides} Folien')`);
  }
  await page.click("button[aria-label='Präsentation erstellen']");
  await page.waitForURL(/\/app\/new\//);
  await page.waitForURL(/\/app\/edit\//, { timeout: 90000 });
  await page.waitForTimeout(800);
}

(async () => {
  const browser = await chromium.launch();
  const errs = [];

  // A) AI mode via scripted model
  const ctxA = await newCtx(browser);
  await ctxA.addInitScript(TEST_LLM);
  const page = await ctxA.newPage();
  watch(page, errs);
  await page.goto(BASE + "/");
  if (!(await page.locator("h1:has-text('Welche Präsentation')").count())) throw new Error("landing missing");
  ok("landing page");
  await page.goto(BASE + "/");
  await page.fill("#create-prompt", "Erstelle eine Präsentation über die Photosynthese für eine 7. Klasse");
  await page.click("button:has-text('Folien')");
  await page.click("[role=dialog] button:has-text('10 Folien')");
  await page.click("button[aria-label='Präsentation erstellen']");
  await page.waitForURL(/\/app\/new\//);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "/tmp/pult-progress.png" });
  await page.waitForURL(/\/app\/edit\//, { timeout: 90000 });
  await page.waitForTimeout(800);
  const count = await page.locator("aside ol[aria-label=Folien] > li").count();
  if (count !== 10) throw new Error("expected 10 slides, got " + count);
  ok("AI-mode generation: 10 slides");
  await page.screenshot({ path: "/tmp/pult-editor.png" });

  // inline edit + persistence
  const t = page.locator("main [data-bind=title]").first();
  await t.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("Photosynthese einfach erklärt");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=Gespeichert", { timeout: 10000 });
  await page.waitForTimeout(900);
  await page.reload();
  await page.waitForTimeout(1000);
  const tt = await page.locator("main [data-bind=title]").first().innerText();
  if (!tt.includes("Photosynthese einfach erklärt")) throw new Error("edit not persisted: " + tt);
  ok("inline edit persisted in IndexedDB");

  // AI action on slide 4
  await page.locator("aside ol[aria-label=Folien] > li").nth(3).locator("button").first().click();
  await page.click("button[aria-label='KI-Aktionen']");
  await page.click("[role=dialog] button:has-text('Kürzen')");
  await page.waitForSelector("text=Folie überarbeitet", { timeout: 20000 });
  ok("local AI slide action");
  await page.click("button[aria-label='KI-Aktionen']");
  await page.click("[role=dialog] button:has-text('Neue Folie mit KI')");
  await page.fill("dialog textarea", "Vergleich zwischen Photosynthese und Zellatmung");
  await page.click("dialog button:has-text('Folie erstellen')");
  await page.waitForSelector("text=Neue Folie eingefügt", { timeout: 20000 });
  ok("AI new slide");

  // image picker: web search + graphic
  await page.locator("aside ol[aria-label=Folien] > li").nth(0).locator("button").first().click();
  await page.click("main button:has-text('Bild')");
  await page.waitForSelector("dialog img", { timeout: 15000 });
  await page.locator("dialog button:has(img)").first().click();
  ok("image search + pick");

  // exports
  for (const [label, file] of [["PowerPoint", "/tmp/pult-static.pptx"], ["PDF", "/tmp/pult-static.pdf"]]) {
    await page.click("text=Exportieren");
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.click(`button:has-text('${label}')`)]);
    await dl.saveAs(file);
    ok(label, "export", fs.statSync(file).size, "bytes");
  }

  // present mode
  await page.click("header button[aria-label='Präsentieren']");
  await page.waitForURL(/\/app\/present\//);
  await page.waitForSelector("text=/^1 \\/ 11$/");
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector("text=/^2 \\/ 11$/");
  ok("present mode navigates with keyboard");
  await page.keyboard.press("Escape");
  await page.waitForURL(/\/app\/edit\//);

  // templates from description
  await page.goto(BASE + "/app/templates/");
  await page.click("button:has-text('Aus Beschreibung')");
  await page.fill("#tpl-ai", "Minimalistisch mit dunklem Hintergrund, weißer Schrift und roten Akzenten");
  await page.click("dialog button:has-text('Vorlage erstellen')");
  await page.waitForTimeout(400);
  await page.locator("dialog input").first().fill("Rot Dunkel");
  await page.click("dialog button:has-text('Vorlage speichern')");
  await page.waitForSelector("text=Vorlage gespeichert");
  await page.screenshot({ path: "/tmp/pult-templates.png" });
  ok("template from description saved");

  // backup
  await page.goto(BASE + "/app/settings/");
  const [bk] = await Promise.all([page.waitForEvent("download"), page.click("button:has-text('Sicherung herunterladen')")]);
  await bk.saveAs("/tmp/pult-backup.json");
  await page.screenshot({ path: "/tmp/pult-settings.png", fullPage: true });
  ok("backup exported", fs.statSync("/tmp/pult-backup.json").size, "bytes");

  // B) basic mode (no GPU model) in a fresh browser profile + backup import
  const ctxB = await newCtx(browser);
  const pb = await ctxB.newPage();
  watch(pb, errs);
  await create(pb, "Photosynthese", { slides: 5 });
  const cb = await pb.locator("aside ol[aria-label=Folien] > li").count();
  ok("basic-mode generation from Wikipedia:", cb, "slides");
  await pb.screenshot({ path: "/tmp/pult-basic.png" });
  await pb.goto(BASE + "/app/settings/");
  await pb.setInputFiles("input[type=file][accept*=json]", "/tmp/pult-backup.json");
  await pb.waitForSelector("text=/Präsentationen und .* Vorlagen übernommen/", { timeout: 10000 });
  await pb.goto(BASE + "/app/");
  await pb.waitForTimeout(800);
  const nDecks = await pb.locator("main ul > li").count();
  if (nDecks < 2) throw new Error("backup import failed, decks: " + nDecks);
  ok("backup imported into second profile:", nDecks, "decks");

  // C) sync between two devices
  if (SYNC) {
    const email = `sync${Date.now()}@test.de`;
    await page.goto(BASE + "/app/settings/");
    await page.click("button:has-text('Konto erstellen')");
    await page.fill("input[placeholder^='https://pult']", SYNC);
    await page.fill("input[autocomplete=name]", "Sync Test");
    await page.fill("form input[type=email]", email);
    await page.fill("form input[type=password]", "geheim1234");
    await page.click("form button[type=submit]");
    await page.waitForSelector("text=Angemeldet als", { timeout: 15000 });
    ok("signed up on own sync server");
    const ctxC = await newCtx(browser);
    const pc = await ctxC.newPage();
    watch(pc, errs);
    await pc.goto(BASE + "/app/settings/");
    await pc.fill("input[placeholder^='https://pult']", SYNC);
    await pc.fill("form input[type=email]", email);
    await pc.fill("form input[type=password]", "geheim1234");
    await pc.click("form button[type=submit]");
    await pc.waitForSelector("text=Angemeldet als", { timeout: 15000 });
    await pc.goto(BASE + "/app/");
    await pc.waitForTimeout(1500);
    const synced = await pc.locator("main ul > li").count();
    if (synced < 1) throw new Error("sync did not deliver decks");
    ok("second device received", synced, "decks via sync");
    // edit on device 2, sync back to device 1
    await pc.locator("main ul > li a").first().click();
    await pc.waitForURL(/\/app\/edit\//);
    await pc.waitForTimeout(800);
    await pc.locator("header input[aria-label='Titel der Präsentation']").fill("Auf Gerät 2 geändert");
    await pc.keyboard.press("Enter");
    await pc.waitForSelector("text=Gespeichert");
    await pc.waitForTimeout(5500); // debounced background sync
    await page.goto(BASE + "/app/settings/");
    await page.click("button:has-text('Jetzt synchronisieren')");
    await page.waitForSelector("text=Synchronisiert");
    await page.goto(BASE + "/app/");
    await page.waitForTimeout(800);
    if (!(await page.locator("text=Auf Gerät 2 geändert").count())) throw new Error("change from device 2 not synced");
    ok("edit on device 2 synced back to device 1");
  }

  if (errs.length) console.log("CONSOLE ERRORS:\n" + [...new Set(errs)].join("\n"));
  await browser.close();
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exit(1);
});
