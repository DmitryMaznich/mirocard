// The short Reels cut in the manner of the propis2 one: one word, кот, from its first sound to the typed word.
// node reel.cjs <outdir> → <outdir>/reel/promo.mp4 (needs serve.mjs). Texts and the caption's height (0..736) are in CAP.
const { chromium } = require("playwright"); const fs = require("fs"); const { execSync } = require("child_process");
const dir = `${process.argv[2]}/reel`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir + "/frames", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Z = 1080 / 414;
const CAP = {
  hook: ["Знает буквы,\nно *не читает*?", 405],
  hear: ["*Услышать* звук", 312],
  where: ["Найти его *в слове*", 500],
  lotto: ["Подобрать *картинки*", 97],
  build: ["Собрать *слово*", 500],
  type: ["И набрать *самому*", 330],
};
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5299/zoomhost.html");
  const page = await (await host.$("#app")).contentFrame(); await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { window.capStyle = "white"; });
  // every picture is loaded and kept beforehand, so none pops in on camera
  await page.evaluate((files) => Promise.all((window.__keep = files.map((f) => { const i = new Image(); i.src = `/@fs/home/user/mirocard/tools/phonetic_analysis/media/${f}`; return i; })).map((i) => i.decode().catch(() => {}))),
    fs.readdirSync(`${__dirname}/../media`).filter((f) => f.endsWith(".webp")));
  const centre = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const tap = async (loc) => { const [x, y] = await centre(loc); await page.evaluate(([x, y]) => window.tap(x, y), [x, y]); await host.mouse.click(x * Z, y * Z); };
  const drag = async (from, to) => { const [ax, ay] = await centre(from), [cx, cy] = await centre(to);
    await host.mouse.move(ax * Z, ay * Z); await host.mouse.down();
    for (let k = 1; k <= 16; k++) { await host.mouse.move((ax + (cx - ax) * k / 16) * Z, (ay + (cy - ay) * k / 16) * Z); await sleep(20); }
    await host.mouse.up(); };
  const cap = (id) => page.evaluate(([t, y]) => window.caption(t, "", y), CAP[id]);
  const uncap = () => page.evaluate(() => window.hideCaption());
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("#root img")].every((i) => i.complete && i.naturalWidth), null, { timeout: 8000 });
  const start = async (id, m, p, k) => { await uncap(); const t = await page.evaluate(([m, p, k]) => window.start(m, p, k), [m, p, k || null]); await ready(); if (id) await cap(id); return t; };
  const mark = (id) => { marks.push([id, Date.now() / 1000]); }; const marks = [];

  const KOT = "t.word.id === 'кот'";
  const must = (t, w) => { if (t.word.id !== w) throw new Error(`no task with ${w}: ${t.word.id}`); };
  must(await start("hook", "pa_all_letters", { scope: "word" }, KOT), "кот"); await sleep(1500);

  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${dir}/frames/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
  const wall0 = await page.evaluate(() => { window.__t0 = performance.now(); window.__sounds = []; return Date.now() / 1000; });
  mark("hook"); await sleep(2300);

  mark("hear"); const f = await start("hear", "pa_find_letter", { difficulty: "medium", show: "sound" }, "t.letter === 'К'"); if (f.letter !== "К") throw new Error("letter " + f.letter);
  await sleep(2500); await tap(page.locator(".pa-options .pa-tile--option", { hasText: /^К$/ }).first()); await sleep(1300);

  mark("where"); const w = await start("where", "pa_where", { where: ["start", "middle", "end"] }, KOT + " && t.answer === 0"); must(w, "кот");
  await sleep(2600); await tap(page.locator(".pa-cell").nth(w.answer)); await sleep(1500);

  mark("lotto"); const l = await start("lotto", "pa_lotto", {}, "t.board.some((w) => w.word === 'кот') && t.board.some((w) => 'ЗЖЧШ'.includes(w.lottoLetter))");
  await page.evaluate(() => { document.querySelector(".pa-prompt").style.visibility = "hidden"; }); // the caption stands in its place
  await sleep(700);
  { const done = []; const cards = page.locator(".pa-lotto-tray .pa-card");
    for (let k = 0; k < 2; k++) { let card, word;
      for (const L of ["К", ..."ЗЖЧШ"]) { // кот first, then a word whose picture has one name
        const c = cards.filter({ hasText: new RegExp(`^${L}$`) }).first(); if (!await c.count()) continue;
        word = l.board.find((x) => x.lottoLetter === L && (L !== "К" || x.word === "кот") && !done.includes(x.word)); if (word) { card = c; break; } }
      done.push(word.word); await drag(card, page.locator(`.pa-lotto__pic[aria-label="${word.word}"]`)); await sleep(1000); } }
  await sleep(300);

  mark("build"); const a = await start("build", "pa_all_letters", { scope: "word" }, KOT); must(a, "кот"); await sleep(1100);
  { const used = new Set(); for (const L of a.letters) { const i = a.tray.findIndex((x, j) => x === L && !used.has(j)); used.add(i); await tap(page.locator(".pa-tray .pa-tile").nth(i)); await sleep(480); } }
  await sleep(1500);

  mark("type"); const t = await start("type", "pa_type_word", { length: "short", spelling: "heard", picture: "yes" }, KOT); must(t, "кот"); await sleep(1100);
  for (const L of t.letters) { await tap(page.locator(".pa-key", { hasText: new RegExp("^" + L + "$") })); await sleep(430); }
  await tap(page.locator(".pa-enter")); await sleep(1700);

  mark("end"); await uncap(); await sleep(250); await page.evaluate(() => document.getElementById("end2").classList.add("on")); await sleep(700); // the end card then stands still: assemble.cjs holds it for `tail`
  await cdp.send("Page.stopScreencast");
  fs.writeFileSync(`${dir}/meta.json`, JSON.stringify({ tail: 3, wall0, frames: meta, sounds: await page.evaluate(() => window.__sounds) }));
  console.log(marks.map(([id, x]) => `${id} ${(x - meta[0].t).toFixed(1)}`).join(" · "), "| frames", meta.length);
  await b.close();
  execSync(`node ${__dirname}/assemble.cjs ${dir}`, { stdio: "inherit" });
})().catch((e) => { console.error(e); process.exit(1); });
