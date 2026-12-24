// One frame per scene of the full-screen promo: node stills.cjs <outdir>
const { chromium } = require("playwright");
const fs = require("fs"); const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 414, height: 736 }, deviceScaleFactor: 1080 / 414, hasTouch: false });
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.goto("http://localhost:5299/full.html");
  await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => document.fonts.ready); await sleep(1200);
  const click = async (loc) => { const bx = await loc.boundingBox(); await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); };
  const drag = async (from, to) => { const a = await from.boundingBox(), c = await to.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    for (let k = 1; k <= 10; k++) await page.mouse.move(a.x + a.width / 2 + (c.x + c.width / 2 - a.x - a.width / 2) * k / 10, a.y + a.height / 2 + (c.y + c.height / 2 - a.y - a.height / 2) * k / 10);
    await page.mouse.up(); };
  const cap = (t, s, w) => page.evaluate(([t, s, w]) => window.caption(t, s, w), [t, s, w]);
  const shot = async (n) => { await sleep(500); await page.screenshot({ path: `${OUT}/${n}.png` }); };
  const start = (m, p, k) => page.evaluate(([m, p, k]) => window.start(m, p, k), [m, p, k || null]);

  await cap("Буквы и звуки", "7 видов занятий: от буквы к слову", 300); await shot("1_menu");

  const t1 = await start("pa_find_letter", { difficulty: "medium" }, "t.letter === 'Ш'"); await sleep(600);
  await click(page.locator(".pa-options .pa-tile--option", { hasText: /^Ш$/ }).first());
  await cap("Найди букву", "узнать среди похожих", 300); await shot("2_find");

  const t2 = await start("pa_where", { where: ["start", "middle", "end"] }, "t.letters.length <= 5 && t.answer > 0 && t.answer < t.letters.length - 1"); await sleep(900);
  await click(page.locator(".pa-cell").nth(t2.answer));
  await cap("Где звучит буква?", "в начале, середине или конце", { over: ".pa-pic--hero, .pa-hero", at: 0.8 }); await shot("3_where");

  const t3 = await start("pa_lotto", {}); await sleep(800);
  for (let k = 0; k < 2; k++) {
    const placed = await page.evaluate(() => [...document.querySelectorAll(".pa-lotto__pic--ok")].map((e) => e.getAttribute("aria-label")));
    const card = page.locator(".pa-lotto-tray .pa-card").first(); const L = (await card.textContent()).trim();
    const w = t3.board.find((w) => w.lottoLetter === L && !placed.includes(w.word));
    await drag(card, page.locator(`.pa-lotto__pic[aria-label="${w.word}"]`)); await sleep(500);
  }
  await cap("Лото", "буква — по первому звуку слова", { over: ".pa-prompt", at: 0.5, wide: true }); await shot("4_lotto");

  const t4 = await start("pa_all_letters", { scope: "word" }, "t.letters.length === 3"); await sleep(700);
  { const used = new Set(); for (const L of t4.letters.slice(0, 2)) { const i = t4.tray.findIndex((x, j) => x === L && !used.has(j)); used.add(i); await click(page.locator(".pa-tray .pa-tile").nth(i)); await sleep(300); } }
  await cap("Слово по звукам", "из уже пройденных букв", { over: ".pa-hero", at: 0.8 }); await shot("5_cells");

  const t5 = await start("pa_missing", { difficulty: "medium" }); await sleep(4800);
  await cap("Тренируем память", "запомни ряд — какой буквы не стало?", 380); await shot("6_missing");

  const t6 = await start("pa_voice_pair", { pairs: ["БП"] }, "t.word.id === 'гриб'"); await sleep(800);
  await click(page.locator(".pa-vp-pair .pa-tile", { hasText: "П" })); await sleep(1200);
  await cap("Слышим «п», а пишем Б", "проверка: много — грибы", { over: ".pa-hero", at: 0.8 }); await shot("7_voice");

  const t7 = await start("pa_type_word", { length: "short", spelling: "heard", picture: "yes" }, "t.word.id === 'рыба' || t.letters.length === 4"); await sleep(700);
  for (const L of t7.letters.slice(0, 3)) { await click(page.locator(".pa-key", { hasText: new RegExp("^" + L + "$") })); await sleep(250); }
  await cap("Пишем слово сам", "на настоящей клавиатуре", { over: ".pa-hero", at: 0.8 }); await shot("8_type");

  await page.evaluate(() => { window.hideCaption(); window.end(true); }); await shot("9_end");
  await b.close();
})();
