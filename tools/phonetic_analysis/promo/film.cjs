// The whole stories video in one take: node film.cjs <outdir> → <outdir>/film/promo.mp4
// Captions: dark glass, words one by one (kinetic); hand-drawn ink on the key moment; one camera zoom (voice pair).
const { chromium } = require("playwright"); const fs = require("fs"); const { execSync } = require("child_process");
const dir = `${process.argv[2]}/film`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir + "/frames", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Z = 1080 / 414;
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5299/zoomhost.html");
  const page = await (await host.$("#app")).contentFrame(); await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => document.fonts.load("700 30px Caveat")); await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { window.capStyle = "glassdark"; });
  await sleep(1200);
  const centre = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const tap = async (loc) => { const [x, y] = await centre(loc); await page.evaluate(([x, y]) => window.tap(x, y), [x, y]); await host.mouse.click(x * Z, y * Z); };
  const drag = async (from, to) => { const [ax, ay] = await centre(from), [cx, cy] = await centre(to);
    await host.mouse.move(ax * Z, ay * Z); await host.mouse.down();
    for (let k = 1; k <= 18; k++) { const x = ax + (cx - ax) * k / 18, y = ay + (cy - ay) * k / 18; await host.mouse.move(x * Z, y * Z); await sleep(22); }
    await host.mouse.up(); };
  const cap = (t, s, w) => page.evaluate(([t, s, w]) => window.caption(t, s, w), [t, s, w]);
  const kin = (over, at, extra = {}) => ({ over, at, kinetic: true, ...extra });
  const start = async (m, p, k) => { await page.evaluate(() => window.hideCaption()); await sleep(320);
    return page.evaluate(([m, p, k]) => { window.ink.clear(); window.zoom(null); return window.start(m, p, k); }, [m, p, k || null]); };

  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${dir}/frames/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
  await sleep(200);
  const wall0 = await page.evaluate(() => { window.__t0 = performance.now(); window.__sounds = []; return Date.now() / 1000; });

  // 1. Menu
  await sleep(200); await cap("Буквы и звуки", "*7* видов занятий: от буквы к слову", { over: "#menu", at: 0.905, kinetic: true }); await sleep(2700);

  // 2. Find the letter — accent: the sound-alike distractor (Ж next to Ш), ringed with a note
  await start("pa_find_letter", { difficulty: "medium" }, "t.letter === 'Ш' && t.options.includes('Ж')"); await sleep(600);
  await cap("Найди *букву*", "среди похожих", { kinetic: true, over: ".pa-options", at: -0.28 }); await sleep(1300);
  await page.evaluate(() => { window.hideCaption(); const z = [...document.querySelectorAll(".pa-options .pa-tile--option")].find((e) => e.textContent.trim() === "Ж"); z.id = "zh";
    const g = window.ink.ring("#zh", 0, 6); window.ink.note("звучит похоже", Math.max(12, g.cx - 50), g.cy - g.ry - 18, 30, -4, 450); }); await sleep(2000);
  await tap(page.locator(".pa-options .pa-tile--option", { hasText: /^Ш$/ }).first()); await sleep(1300);
  // 3. Where is the sound
  const t2 = await start("pa_where", { where: ["start", "middle", "end"] }, "t.word.id === 'санки'"); await sleep(700);
  await cap("Где звучит *буква*?", "в начале, середине или конце", kin(".pa-hero", 0.8)); await sleep(1800);
  await tap(page.locator(".pa-cell").nth(t2.answer)); await sleep(1900);

  // 4. Lotto: two cards to their pictures
  const t3 = await start("pa_lotto", {});
  await page.waitForFunction(() => [...document.querySelectorAll(".pa-stage img")].every((i) => i.complete && i.naturalWidth), null, { timeout: 8000 }).catch(() => {}); await sleep(300);
  await cap("*Лото*", "буква — по первому звуку слова", kin(".pa-prompt", 0.5, { wide: true })); await sleep(900);
  let last = null;
  for (let k = 0; k < 2; k++) {
    const placed = await page.evaluate(() => [...document.querySelectorAll(".pa-lotto__pic--ok")].map((e) => e.getAttribute("aria-label")));
    // a card whose letter is the word's first sound (not Е Ё Ю Я, which stand for two sounds there)
    const cards = page.locator(".pa-lotto-tray .pa-card"); let card, L;
    for (let i = 0; i < await cards.count(); i++) { const c = cards.nth(i), l = (await c.textContent()).trim();
      if (!"ЕЁЮЯ".includes(l) && t3.board.some((w) => w.lottoLetter === l && !placed.includes(w.word))) { card = c; L = l; break; } }
    const w = t3.board.find((w) => w.lottoLetter === L && !placed.includes(w.word)); last = w.word;
    await drag(card, page.locator(`.pa-lotto__pic[aria-label="${w.word}"]`)); await sleep(700);
  }
  await sleep(1500);

  // 5. A word from its sounds
  const t4 = await start("pa_all_letters", { scope: "word" }, "t.word.id === 'кот' || t.letters.length === 3"); await sleep(600);
  await cap("Слово *по звукам*", "из уже пройденных букв", kin(".pa-hero", 0.8)); await sleep(1100);
  { const used = new Set(); for (const L of t4.letters) { const i = t4.tray.findIndex((x, j) => x === L && !used.has(j)); used.add(i); await tap(page.locator(".pa-tray .pa-tile").nth(i)); await sleep(450); } }
  await sleep(1300);

  // 7. Voice pair — the main accent: the check word. Camera to the word and the hint, ring the clear Б, arrow to the gap, Б goes in.
  await start("pa_voice_pair", { pairs: ["БП"], hint: "always" }, "t.word.id === 'гриб'"); await sleep(600);
  await cap("Какую букву *пишем*?", "на конце слышится «п»", kin(".pa-hero", 0.78)); await sleep(2000);
  await page.evaluate(() => { window.hideCaption(); window.zoom([".pa-vp-check"], { cy: 600, max: 1.6 }); }); await sleep(1000);
  await page.evaluate(() => { window.caption("Проверка: *много — грибы*", "здесь звук слышно ясно", { kinetic: true, over: "#root", at: 0 }); document.getElementById("cap").style.top = "96px"; }); await sleep(800);
  await page.evaluate(() => { document.querySelector(".pa-vp-check .pa-cell--strong").id = "clear"; window.ink.ring("#clear", 0, 5); }); await sleep(1900);
  await page.evaluate(() => { window.hideCaption(); window.ink.clear(); window.zoom(null); }); await sleep(1000);
  await tap(page.locator(".pa-vp-pair .pa-tile", { hasText: "Б" })); await sleep(1700);
  // 8. Typing the word
  const t7 = await start("pa_type_word", { length: "short", spelling: "heard", picture: "yes" }, "t.word.id === 'рыба' || t.letters.length === 4"); await sleep(600);
  await cap("Пишем слово *сам*", "на настоящей клавиатуре", kin(".pa-hero", 0.8)); await sleep(1000);
  for (const L of t7.letters) { await tap(page.locator(".pa-key", { hasText: new RegExp("^" + L + "$") })); await sleep(380); }
  await sleep(1400);

  // 9. End card
  await page.evaluate(() => { window.hideCaption(); window.ink.clear(); window.end(true); }); await sleep(3200);

  await cdp.send("Page.stopScreencast");
  const sounds = await page.evaluate(() => window.__sounds);
  fs.writeFileSync(`${dir}/meta.json`, JSON.stringify({ wall0, frames: meta, sounds }));
  await b.close();
  execSync(`node ${__dirname}/assemble.cjs ${dir}`, { stdio: "inherit" });
})();
