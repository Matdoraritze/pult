// Schwierige Seiten mit der echten Texterkennung: quer und kopfüber fotografiert, schief mit Schatten, zwei Spalten mit
// kleiner Schrift, Tabelle, leere Seite, PDF mit gemischten und quer eingelegten Seiten. Was nicht lesbar ist, wird genannt.
import { PHONE, assert, check, focus, shotSettled, until, watch } from '../lib.mjs';

const CSS = `*{box-sizing:border-box}body{margin:0;background:#fbf9f3;color:#222;font:21px/1.5 'Liberation Serif',Georgia,serif}
  .p{width:1000px;height:1414px;padding:70px 80px} h1{font:700 38px/1.2 'Liberation Sans',Arial;margin:0 0 14px} h2{font:700 25px/1.2 'Liberation Sans',Arial;margin:20px 0 6px} p{margin:0 0 12px}
  .two{columns:2;column-gap:48px;font-size:17px;line-height:1.42} td,th{border:1px solid #444;padding:9px 12px;text-align:left} table{border-collapse:collapse;width:100%}`;
const ROEMER = `<h1>Das Römische Reich</h1><p>Die Republik war die Staatsform Roms ab dem Jahr 509 v. Chr. An ihrer Spitze standen zwei Konsuln, die jedes Jahr neu gewählt wurden.</p>
  <p>Gaius Julius Caesar eroberte Gallien und wurde im Jahr 44 v. Chr. im Senat ermordet. Augustus war der erste römische Kaiser.</p>
  <h2>Straßen und Städte</h2><p>Aquädukte sind Wasserleitungen, die frisches Wasser in die Städte führten. Die Römer bauten Straßen, damit ihre Truppen schnell vorankamen.</p>
  <p>Der Limes war eine Grenzbefestigung in Germanien. Die Therme ist ein öffentliches Badehaus der Römer.</p>`;
const ZWEI = `<h1>Der Wald</h1><div class="two"><p>Der Wald ist ein Ökosystem aus vielen Stockwerken. Die Moosschicht ist die unterste Schicht des Waldes. Sie speichert viel Wasser. Darüber liegt die Krautschicht mit Farnen und Gräsern.</p>
  <p>Die Strauchschicht bietet Vögeln Schutz. Die Baumschicht ist die oberste Schicht. Dort wachsen Buchen und Eichen bis zu 40 Meter hoch. Nach dem Regen tropft das Wasser langsam zu Boden.</p>
  <p>Produzenten sind Lebewesen, die mit Hilfe von Licht Nährstoffe aufbauen. Konsumenten sind Lebewesen, die andere Lebewesen fressen. Destruenten zersetzen abgestorbene Pflanzen und Tiere zu Mineralstoffen.</p>
  <p>Eine Nahrungskette beginnt immer mit einer Pflanze. Die Raupe frisst Blätter, die Meise frisst die Raupe, und der Habicht jagt die Meise. Fehlt ein Glied, gerät das Gleichgewicht ins Wanken.</p></div>`;
const TABELLE = `<h1>Planeten</h1><p>Planeten sind Himmelskörper, die um einen Stern kreisen.</p><table><tr><th>Planet</th><th>Durchmesser</th><th>Monde</th></tr><tr><td>Merkur</td><td>4879 km</td><td>0</td></tr><tr><td>Erde</td><td>12756 km</td><td>1</td></tr><tr><td>Mars</td><td>6792 km</td><td>2</td></tr></table>
  <p style="margin-top:20px">Die Formel für Wasser lautet H₂O. Auf der Erde bedeckt Wasser 71 % der Oberfläche.</p>`;
const doc = (body) => `<!doctype html><html lang="de"><meta charset="utf-8"><style>${CSS}</style><body>${body}`;
const words = (t) => new Set(t.toLowerCase().match(/\p{L}{3,}|\d+/gu) ?? []);
/** Anteil der Wörter der Vorlage, die gelesen wurden */
const share = (html, text) => {
  const want = [...words(html.replace(/<[^>]+>/g, ' '))];
  const have = words(text);
  return want.filter((w) => have.has(w)).length / want.length;
};
const inOrder = (text, list) => {
  let at = -1;
  for (const w of list) {
    const i = text.indexOf(w, at + 1);
    if (i < 0) return `„${w}“ fehlt oder steht an der falschen Stelle`;
    at = i;
  }
  return '';
};

export default async function ({ browser, BASE }) {
  const phone = await browser.newContext({ ...PHONE, deviceScaleFactor: 1 });
  const page = await phone.newPage();
  focus(page);
  const problems = [];
  watch(page, problems);
  const studio = await phone.newPage();
  const photo = async (name, body, w = 1000, h = 1414) => {
    await studio.setViewportSize({ width: w, height: h });
    await studio.setContent(doc(body));
    return { name, mimeType: 'image/jpeg', buffer: await studio.screenshot({ type: 'jpeg', quality: 86 }) };
  };
  const p = (x) => `<div class="p">${x}</div>`;
  const turned = (deg, x) =>
    deg === 180 ? `<div style="transform:rotate(180deg);transform-origin:500px 707px">${p(x)}</div>` : `<div style="position:absolute;left:207px;top:-207px;transform:rotate(${deg}deg);transform-origin:500px 707px">${p(x)}</div>`;
  const files = {
    quer: await photo('Quer.jpg', turned(90, ROEMER), 1414, 1000),
    links: await photo('Links.jpg', turned(270, ROEMER), 1414, 1000),
    kopf: await photo('Kopfüber.jpg', turned(180, ROEMER)),
    schief: await photo('Schief.jpg', `<div style="background:#5b4a3a;width:1300px;height:1700px;position:relative"><div style="position:absolute;left:150px;top:140px;background:#f6f2e6;transform:rotate(5deg)">${p(ROEMER)}</div><div style="position:absolute;inset:0;background:linear-gradient(115deg,#0000 35%,#0007 62%,#0003 85%)"></div></div>`, 1300, 1700),
    // Leicht verwackelt, zu dunkel und flau – dann immer stärker, bis niemand es mehr lesen kann
    unscharf: await photo('Unscharf.jpg', `<div style="filter:blur(1.3px) brightness(.55) contrast(.75)">${p(ROEMER)}</div>`),
    verwackelt: await photo('Verwackelt.jpg', `<div style="filter:blur(2.2px)">${p(ROEMER)}</div>`),
    kaum: await photo('Kaum.jpg', `<div style="filter:blur(5px)">${p(ROEMER)}</div>`),
    unlesbar: await photo('Unlesbar.jpg', `<div style="filter:blur(9px)">${p(ROEMER)}</div>`),
    zwei: await photo('Zwei Spalten.jpg', p(ZWEI)),
    tabelle: await photo('Tabelle.jpg', p(TABELLE)),
    leer: await photo('Leer.jpg', p('')),
  };
  // Gemischte PDF: Text, eingescannt, quer eingelegter Text, leer
  const scan = `<img style="width:1000px;height:1414px;display:block" src="data:image/jpeg;base64,${(await photo('x.jpg', p(ZWEI.replace('Der Wald</h1>', 'Der Laubwald</h1>')))).buffer.toString('base64')}">`;
  await studio.setContent(doc(`${p(ROEMER)}${scan}<div class="p" style="padding:0"><div style="transform:rotate(90deg);transform-origin:500px 500px;width:1000px;padding:70px 80px">${ROEMER.replace(/Römische Reich/, 'Reich der Römer')}</div></div><div class="p"></div>`));
  const mixed = { name: 'Gemischt.pdf', mimeType: 'application/pdf', buffer: await studio.pdf({ width: '1000px', height: '1414px', printBackground: true }) };
  await studio.close();

  const upload = page.locator('input[type=file][multiple]');
  const rows = page.locator('.page-row');
  const start = async () => {
    await page.goto(`${BASE}?grafik=low#/`);
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${BASE}?grafik=low#/hochladen/geschichte`);
    await page.locator('.upload').waitFor({ timeout: 60000 });
  };
  const settled = (n, ms) => until(async () => (await rows.count()) === n && !(await page.locator('.start-bar .btn').textContent()).includes('gelesen'), ms, async () => `nicht fertig: ${await rows.allTextContents()}`);
  const textOf = async (i) => {
    await rows.nth(i).click();
    const t = await page.locator('.sheet .page-text').inputValue();
    await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
    await page.locator('.sheet .page-text').waitFor({ state: 'detached', timeout: 3000 });
    return t;
  };
  /** Ein Foto lesen lassen und mit der Vorlage vergleichen */
  const compare = async (file, html, min) => {
    await start();
    await upload.setInputFiles([file]);
    await settled(1, 100000);
    const t = await textOf(0);
    const s = share(html, t);
    assert(s >= min, `nur ${Math.round(s * 100)} % der Wörter: ${t.slice(0, 220)}`);
    return { t, note: `${Math.round(s * 100)} % der Wörter` };
  };
  const ORDER = ['Republik', 'Konsuln', 'Caesar', 'Augustus', 'Aquädukte', 'Limes', 'Therme'];

  for (const [name, key] of [['nach rechts gedreht', 'quer'], ['nach links gedreht', 'links'], ['auf dem Kopf', 'kopf'], ['schief auf dem Tisch mit Schatten', 'schief']])
    await check(`Foto ${name}: Text vollständig und in der richtigen Reihenfolge`, async () => {
      const { t, note } = await compare(files[key], ROEMER, 0.93);
      assert(!inOrder(t, ORDER), inOrder(t, ORDER));
      return note;
    });

  await check('Unscharfe Fotos: leicht verwackelt gelesen, stärker mit Hinweis, ganz unlesbar als fehlend genannt', async () => {
    const { note } = await compare(files.unscharf, ROEMER, 0.9);
    await start();
    await upload.setInputFiles([files.verwackelt, files.kaum, files.unlesbar]);
    await settled(3, 150000);
    const [some, few, none] = await rows.allTextContents();
    assert(/Teilweise schwer lesbar/.test(some), some);
    assert(/Nur wenig Text erkannt/.test(few), few);
    assert(/Kein Text gefunden/.test(none), none);
    assert(/„Unlesbar“ fehlt noch/.test((await page.locator('.notice-error').allTextContents()).join(' ')), 'unlesbare Seite nicht genannt');
    return `leicht: ${note}`;
  });

  await check('Zwei Spalten mit kleiner Schrift: erst die linke, dann die rechte Spalte', async () => {
    const { t, note } = await compare(files.zwei, ZWEI, 0.95);
    const wrong = inOrder(t, ['Moosschicht', 'Krautschicht', 'Baumschicht', 'Produzenten', 'Destruenten', 'Nahrungskette', 'Habicht']);
    assert(!wrong, `${wrong}: ${t.slice(0, 400)}`);
    return note;
  });

  await check('Tabelle auf dem Foto: Zeilen bleiben zusammen, Zahlen stimmen', async () => {
    const { t, note } = await compare(files.tabelle, TABELLE, 0.85);
    for (const row of [/Merkur.*4879 ?km.*0/, /Erde.*12756 ?km.*1/, /Mars.*6792 ?km.*2/]) assert(row.test(t), `${row}: ${t}`);
    assert(/71 ?%/.test(t), t);
    return note;
  });

  await check('Gemischte PDF: Text, Scan und quer eingelegte Seite gelesen, leere Seite genannt statt verschwiegen', async () => {
    await start();
    await upload.setInputFiles([mixed, files.leer]);
    await settled(5, 150000);
    const texts = [await textOf(0), await textOf(1), await textOf(2)];
    for (const [i, html] of [ROEMER, ZWEI, ROEMER].entries()) assert(share(html, texts[i]) >= 0.93, `Seite ${i + 1}: ${texts[i].slice(0, 200)}`);
    assert(!inOrder(texts[2], ORDER), `quer: ${inOrder(texts[2], ORDER)}`);
    const note = (await page.locator('.notice-error').allTextContents()).join(' ');
    assert(/2 Seiten fehlen noch/.test(note) && /Gemischt · S\. 4/.test(note) && /Leer/.test(note), note);
    await shotSettled(page, '48-seiten-fehlen');
    // Original neben dem Text ansehen
    await rows.nth(1).click();
    await page.locator('.sheet').getByRole('button', { name: 'Original', exact: true }).click();
    await page.locator('.page-original').waitFor({ timeout: 10000 });
    assert(await page.locator('.page-original').evaluate((x) => x.decode().then(() => x.naturalWidth > 500)), 'Original zu klein');
    await page.locator('.sheet').getByRole('button', { name: 'Fertig' }).click();
    await page.locator('.start-bar .btn').click();
    await page.locator('.card-list').first().waitFor({ timeout: 10000 });
    assert(/Nicht dabei: .*Gemischt · S\. 4/.test(await page.locator('.notice-error').textContent()), 'fehlende Seite in der Vorschau nicht genannt');
    return `${await page.locator('.card-row').count()} Fragen`;
  });

  await check('Erkennung: keine Fehler in der Konsole', async () => assert(!problems.length, problems.slice(0, 4).join(' | ')));
  await phone.close();
}
