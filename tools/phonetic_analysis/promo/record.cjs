// Records the promo: node record.cjs <outdir> [--stills]
const { chromium } = require("playwright");
const fs = require("fs");
const OUT = process.argv[2]; const STILLS = process.argv.includes("--stills");
fs.mkdirSync(OUT + "/frames", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.goto("http://localhost:5299/studio.html");
  const frames = [];
  for (let i = 0; i < 7; i++) { const h = await page.$("#f" + i); frames.push(await h.contentFrame()); }
  for (const f of frames) await f.waitForFunction(() => typeof window.start === "function", null, { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1500);
  const center = async (loc) => { const bx = await loc.boundingBox(); return [bx.x + bx.width / 2, bx.y + bx.height / 2]; };
  const tap = async (loc) => { const [x, y] = await center(loc); await page.evaluate(([x, y]) => window.tap(x, y), [x, y]); await page.mouse.click(x, y); };
  const drag = async (from, to) => {
    const [x1, y1] = await center(from), [x2, y2] = await center(to);
    await page.evaluate(([x, y]) => window.dot(x, y), [x1, y1]); await page.mouse.move(x1, y1); await page.mouse.down(); await sleep(120);
    const n = 14; for (let k = 1; k <= n; k++) { const x = x1 + (x2 - x1) * k / n, y = y1 + (y2 - y1) * k / n; await page.mouse.move(x, y); await page.evaluate(([x, y]) => window.dot(x, y), [x, y]); await sleep(22); }
    await page.mouse.up(); await page.evaluate(() => window.dot(null)); };
  const start = (i, mode, params, pick) => frames[i].evaluate(([m, p, k]) => window.start(m, p, k), [mode, params, pick || null]);
  const seg = async (i, chip, title, sub) => { await page.evaluate(([c, t, s, i]) => { window.caption(c, t, s); window.showFrame(i); }, [chip, title, sub, i]); };
  const shot = async (n) => STILLS && page.screenshot({ path: `${OUT}/still_${n}.png` });

  // screencast
  const cdp = await page.context().newCDPSession(page);
  let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", async (e) => { const f = `${OUT}/frames/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  if (!STILLS) await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1080, maxHeight: 1920, everyNthFrame: 1 });
  await sleep(300);
  const wall0 = await page.evaluate(() => { window.__t0 = performance.now(); window.__sounds = []; return Date.now() / 1000; });

  // intro
  await page.evaluate(() => window.card("intro", true)); await sleep(2900); await shot("intro");
  // prepare 1 under the card
  await seg(0, "1 / 7", "Найди букву", "Узнать букву среди похожих");
  await start(0, "pa_find_letter", { difficulty: "medium" }, "t.letter === 'Ш'");
  await page.evaluate(() => window.card("intro", false)); await sleep(1700);
  { const t = await frames[0].evaluate(() => window.__task); await tap(frames[0].locator(".pa-options .pa-tile--option", { hasText: new RegExp("^" + t.letter + "$") }).first()); }
  await sleep(1800); await shot(1);

  await seg(1, "2 / 7", "Где звук?", "В начале, в середине или в конце слова");
  const t2 = await start(1, "pa_where", { where: ["start", "middle", "end"] }, "t.letters.length <= 5 && t.answer > 0 && t.answer < t.letters.length - 1");
  await sleep(2300); await tap(frames[1].locator(".pa-cell").nth(t2.answer)); await sleep(2200); await shot(2);

  await seg(2, "3 / 7", "Лото", "Положить букву на картинку");
  const t3 = await start(2, "pa_lotto", {});
  await sleep(1100);
  for (let k = 0; k < 3; k++) {
    const placed = await frames[2].evaluate(() => [...document.querySelectorAll(".pa-lotto__pic--ok")].map((e) => e.getAttribute("aria-label")));
    const card = frames[2].locator(".pa-lotto-tray .pa-card").first();
    const L = (await card.textContent()).trim();
    const w = t3.board.find((w) => w.lottoLetter === L && !placed.includes(w.word));
    await drag(card, frames[2].locator(`.pa-lotto__pic[aria-label="${w.word}"]`)); await sleep(650);
  }
  await sleep(700); await shot(3);

  await seg(3, "4 / 7", "Буквы в клетки", "Собрать слово по звукам");
  const t4 = await start(3, "pa_all_letters", { scope: "word" }, "t.letters.length === 3");
  await sleep(1500);
  { const used = new Set(); for (const L of t4.letters) { const i = t4.tray.findIndex((x, j) => x === L && !used.has(j)); used.add(i); await tap(frames[3].locator(".pa-tray .pa-tile").nth(i)); await sleep(520); } }
  await sleep(1700); await shot(4);

  await seg(4, "5 / 7", "Что пропало?", "Запомнить ряд — найти пропавшую букву");
  const t5 = await start(4, "pa_missing", { difficulty: "medium" });
  await sleep(4700); await tap(frames[4].locator(".pa-options .pa-tile--option", { hasText: new RegExp("^" + t5.letter + "$") }).first()); await sleep(1500); await shot(5);

  await seg(5, "6 / 7", "Какую букву пишем?", "Слышим «п», пишем Б — проверка: «грибы»");
  const t6 = await start(5, "pa_voice_pair", { pairs: ["БП"] }, "t.word.id === 'гриб'");
  await sleep(1500); await tap(frames[5].locator(".pa-vp-pair .pa-tile", { hasText: "П" })); await sleep(2300);
  await tap(frames[5].locator(".pa-vp-pair .pa-tile", { hasText: "Б" })); await sleep(2400); await shot(6);

  await seg(6, "7 / 7 ★", "Набери слово", "На настоящей клавиатуре, буква за буквой");
  const t7 = await start(6, "pa_type_word", { length: "short", spelling: "heard", picture: "yes" }, "t.word.id === 'кит'");
  await sleep(1400);
  for (const L of t7.letters) { await tap(frames[6].locator(".pa-key", { hasText: new RegExp("^" + L + "$") })); await sleep(430); }
  await sleep(350); await tap(frames[6].locator(".pa-enter")); await sleep(1800); await shot(7);

  await page.evaluate(() => window.card("outro", true)); await sleep(3600); await shot("outro");
  if (!STILLS) await cdp.send("Page.stopScreencast");
  const sounds = await page.evaluate(() => window.__sounds);
  fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify({ wall0, frames: meta, sounds }, null, 1));
  console.log("frames", meta.length, "sounds", sounds.length, "dur", meta.length ? (meta.at(-1).t - meta[0].t).toFixed(1) : 0);
  await b.close();
})();
