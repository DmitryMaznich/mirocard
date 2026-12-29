// The short Reels cut in the manner of the propis2 one: the point is that a sound is not always its letter (owner, 2026-12-29:
// the topic is for a child who already reads; it trains phonemic hearing, not reading).
// node reel.cjs <outdir> → <outdir>/reel/promo.mp4 (needs serve.mjs). Texts and the caption's height (0..736) are in CAP.
const { chromium } = require("playwright"); const fs = require("fs"); const { execSync } = require("child_process");
const dir = `${process.argv[2]}/reel`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir + "/frames", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Z = 1080 / 414;
const CAP = {
  hook: ["Звук и буква —\n#не одно и то же", 325],
  ask: ["Слышим «п».\nА пишем?", 325],
  check: ["Проверяем: грибы", 350],
  vowel: ["Слышим «а»,\nпишем О", 350],
  ear: ["Тренируем слух", 316],
  where: ["Ищем звук в слове", 510],
};
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5299/zoomhost.html");
  const page = await (await host.$("#app")).contentFrame(); await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => Promise.all([document.fonts.load("600 21px Golos", "Aя"), document.fonts.load("700 34px Golos", "Aя")]));
  await page.evaluate(() => { window.capStyle = "insta"; });
  // every picture is loaded and kept beforehand, so none pops in on camera
  await page.evaluate((files) => Promise.all((window.__keep = files.map((f) => { const i = new Image(); i.src = `/@fs/home/user/mirocard/tools/phonetic_analysis/media/${f}`; return i; })).map((i) => i.decode().catch(() => {}))),
    fs.readdirSync(`${__dirname}/../media`).filter((f) => f.endsWith(".webp")));
  const centre = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const tap = async (loc) => { const [x, y] = await centre(loc); await page.evaluate(([x, y]) => window.tap(x, y), [x, y]); await host.mouse.click(x * Z, y * Z); };
  const cap = (id) => page.evaluate(([t, y]) => window.caption(t, "", y), CAP[id]);
  const uncap = () => page.evaluate(() => window.hideCaption());
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("#root img")].every((i) => i.complete && i.naturalWidth), null, { timeout: 8000 });
  const start = async (id, m, p, k) => { await uncap(); const t = await page.evaluate(([m, p, k]) => window.start(m, p, k), [m, p, k || null]); await ready(); if (id) await cap(id); return t; };
  const mark = (id) => { marks.push([id, Date.now() / 1000]); }; const marks = [];

  const must = (t, w) => { if (t.word.id !== w) throw new Error(`no task with ${w}: ${t.word.id}`); };
  const vp = (L) => page.locator(".pa-vp-pair .pa-tile", { hasText: L });
  must(await start("hook", "pa_voice_pair", { pairs: ["БП"] }, "t.word.id === 'гриб'"), "гриб"); await sleep(1800);

  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${dir}/frames/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
  const wall0 = await page.evaluate(() => { window.__t0 = performance.now(); window.__sounds = []; return Date.now() / 1000; });
  mark("hook"); await sleep(2300);

  // the mistake a child makes by ear, then the check word
  mark("ask"); await cap("ask"); await sleep(250); await tap(page.locator(".pa-hero .pa-pic--hero")); await sleep(2100);
  await tap(vp("П")); await sleep(450); mark("check"); await cap("check"); await sleep(2300);
  await tap(vp("Б")); await sleep(3000);

  mark("vowel"); const t = await start("vowel", "pa_type_word", { length: "short", spelling: "traps", picture: "yes" }, "t.word.id === 'сова'"); must(t, "сова"); await sleep(1500);
  for (const L of ["С", "А", ...t.letters.slice(1)]) { await tap(page.locator(".pa-key", { hasText: new RegExp("^" + L + "$") })); await sleep(L === "А" ? 800 : 480); }
  await tap(page.locator(".pa-enter")); await sleep(1100);

  mark("ear"); const f = await start("ear", "pa_find_letter", { difficulty: "medium", show: "sound" }, "t.letter === 'Ш' && t.options.includes('Ж')"); if (f.letter !== "Ш") throw new Error("letter " + f.letter);
  await sleep(2100); await tap(page.locator(".pa-options .pa-tile--option", { hasText: /^Ш$/ }).first()); await sleep(1100);

  mark("where"); const w = await start("where", "pa_where", { where: ["start", "middle", "end"] }, "t.word.id === 'кошка' && t.letter === 'Ш'"); must(w, "кошка");
  await sleep(2500); await tap(page.locator(".pa-cell").nth(w.answer)); await sleep(1500);

  mark("end"); await uncap(); await sleep(250); await page.evaluate(() => document.getElementById("end2").classList.add("on")); await sleep(700); // the end card then stands still: assemble.cjs holds it for `tail`
  await cdp.send("Page.stopScreencast");
  fs.writeFileSync(`${dir}/meta.json`, JSON.stringify({ tail: 3, wall0, frames: meta, sounds: await page.evaluate(() => window.__sounds) }));
  console.log(marks.map(([id, x]) => `${id} ${(x - meta[0].t).toFixed(1)}`).join(" · "), "| frames", meta.length);
  await b.close();
  execSync(`node ${__dirname}/assemble.cjs ${dir}`, { stdio: "inherit" });
})().catch((e) => { console.error(e); process.exit(1); });
