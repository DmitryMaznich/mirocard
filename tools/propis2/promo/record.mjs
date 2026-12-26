/* global document, window, WheelEvent, process */
// Records the scenes of the stories video: every state of the real screen is a picture, $OUT/rec/<scene>/NNN.jpg + rec.json
// ([{ f, k, tap }]: k — the key this state is found by in video.py, tap — where the finger is, css px of the 405x720 screen).
import fs from "node:fs";
import { S, chromium, open } from "./lib.mjs";

const DSF = 1080 / 405;
const b = await chromium.launch();
const only = process.argv.slice(2);

async function scene(name, lang, run) {
  if (only.length && !only.includes(name)) return;
  const dir = `${S}/rec/${name}`;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const p = await open(b, lang, DSF);
  const list = [];
  const field = p.locator('[aria-label="Текст страницы"]');
  const snap = async (k = "", tap = null) => { const f = `${String(list.length).padStart(3, "0")}.jpg`; await p.screenshot({ path: `${dir}/${f}`, type: "jpeg", quality: 95 }); list.push({ f, k, tap }); };
  const tap = async (loc, k, wait = 350) => { const r = await loc.boundingBox(); const at = [r.x + r.width / 2, r.y + r.height / 2]; await snap(`${k}:tap`, at); await loc.click(); await p.waitForTimeout(wait); await snap(k, at); };
  const type = async (text, k) => { for (const ch of text) { await p.keyboard.type(ch); await p.waitForTimeout(60); await snap(k); } };
  const zoom = async (z) => {
    for (let i = 0; i < 40 && parseInt(await p.locator(".p2-bar-pct").textContent()) < z * 100; i++) {
      await p.evaluate(() => document.querySelector(".propis2-page-col").dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -12, clientX: 20, clientY: 200 })));
      await p.waitForTimeout(30);
    }
    await p.evaluate(() => { const c = document.querySelector(".propis2-page-col"); c.scrollTop = 0; c.scrollLeft = 6; });
    await p.waitForTimeout(250);
  };
  const tool = (kind) => p.locator(`.p2-tray [data-kind="${kind}"]`);
  const opts = p.locator(".p2-tray-opts button");
  const names = () => opts.evaluateAll((a) => a.map((x) => x.getAttribute("aria-label")));
  const start = async () => { await p.getByText("Новая тетрадь").first().click(); await p.waitForTimeout(900); };
  const paper = async (re) => { await tool("gridKind").click(); await p.waitForTimeout(300); const n = await names(); const i = n.findIndex((x) => re.test(x)); console.log(name, i, n.join("; ")); if (i < 0) throw new Error("no such paper"); else await opts.nth(i).click(); await p.waitForTimeout(300); await p.locator(".p2-tray-back").click(); await p.mouse.move(200, 300); await p.waitForTimeout(200); };
  try { await run({ p, field, snap, tap, type, zoom, tool, opts, names, start, paper }); } catch (e) { console.log(name, e.message.slice(0, 500)); await p.screenshot({ path: `${dir}/error.png` }); }
  fs.writeFileSync(`${dir}/rec.json`, JSON.stringify(list));
  console.log(name, list.length);
  await p.context().close();
}

const sentence = (lang, text, z = 1.38, re) => scene(lang, lang, async (s) => {
  await s.start();
  if (re) await s.paper(re);
  await s.field.focus(); await s.p.keyboard.type(text[0]); await s.zoom(z); await s.snap("type");
  await s.type(text.slice(1), "type");
  // (English: one row — with two the app offers the style «На всю страницу» over the sheet)
  if (lang !== "en") { await s.p.keyboard.press("Enter"); await s.p.keyboard.press("Enter"); await s.type(text, "again"); return; }
  // the same sentence through every writing style
  await s.tap(s.tool("style"), "styles");
  const n = await s.names(); console.log(n.join("; "));
  for (const i of [0, 1, 2, 3, 4]) await s.tap(s.opts.nth(i), `style${i}`, 450);
});

await Promise.all([
  scene("build", "ru", async (s) => {
    await s.start(); await s.snap("blank");
    await s.field.focus(); await s.p.keyboard.type("Ж"); await s.zoom(1.4); await s.snap("letter"); await s.type("ж", "letter");
    await s.p.keyboard.press("Enter"); await s.type("жук", "word");
    await s.p.keyboard.press("Enter"); await s.type("Маша", "word2");
    await s.p.keyboard.press("Enter"); await s.type("У Маши живёт жук.", "sentence");
    await s.p.keyboard.press("Enter"); await s.p.keyboard.press("Enter"); await s.type("Он жужжит.", "sentence2");
    await s.tap(s.p.locator('[aria-label="Лист целиком"]'), "whole");
    await s.tap(s.p.locator('[data-testid="propis2-page-tab"], .p2-page-tab').first(), "page");
    await s.tap(s.tool("gridKind"), "papers");
    const n = await s.names(); console.log(n.join("; "));
    for (let i = 0; i < n.length; i++) await s.tap(s.opts.nth(i), `paper${i}`, 400);
  }),
  scene("print", "ru", async (s) => {
    await s.start(); await s.field.focus();
    const rows = ["Жж", "жук", "Маша", "У Маши живёт жук.", "", "Он жужжит.", "", "Маша не боится жука.", "", "жёлудь", "ёжик", "Жук живёт в лесу.", ""];
    for (let i = 0; i < rows.length; i++) { if (i) await s.p.keyboard.press("Enter"); if (rows[i]) await s.p.keyboard.type(rows[i]); await s.p.waitForTimeout(150); await s.snap("fill"); }
    await s.tap(s.p.locator('[aria-label="Показать ученику"]'), "show", 1200);
    await s.tap(s.p.locator('[aria-label="Печать"]'), "pdf", 800);
  }),
  sentence("ru", "Светит солнце."),
  sentence("uk", "Світить сонце."),
  sentence("bg", "Слънцето свети."),
  sentence("kk", "Күн жарқырап тұр."),
  sentence("en", "I love you.", 1.3, /(мерик|США).*5 ?мм|5 ?мм.*(мерик|США)/),
]);
await b.close();
