// Caption style samples: node styles.cjs <outdir>
const { chromium } = require("playwright"); const fs = require("fs");
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true }); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 414, height: 736 }, deviceScaleFactor: 1080 / 414 });
  page.on("pageerror", (e) => console.log("ERR", e.message));
  await page.goto("http://localhost:5299/full.html"); await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => document.fonts.ready); await sleep(1000);
  const click = async (loc) => { const bx = await loc.boundingBox(); await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); };
  for (const st of (process.argv[3] || "sticker,glass,bold,marker").split(",")) {
    await page.evaluate((st) => { window.capStyle = st; }, st);
    const t2 = await page.evaluate(() => window.start("pa_where", { where: ["start", "middle", "end"] }, "t.word.id === 'санки'"));
    await sleep(900); await click(page.locator(".pa-cell").nth(t2.answer));
    await page.evaluate(() => window.caption("Где *звучит* буква?", "в начале, середине или конце", { over: ".pa-hero", at: 0.8 }, "2"));
    if (st === "marker") await page.evaluate(() => { document.querySelector("#cap .n").textContent = "ВИД ЗАНЯТИЯ 2 ИЗ 7"; });
    await sleep(600); await page.screenshot({ path: `${OUT}/${st}_a.png` });
    await page.evaluate(() => window.start("pa_voice_pair", { pairs: ["БП"] }, "t.word.id === 'гриб'")); await sleep(800);
    await click(page.locator(".pa-vp-pair .pa-tile", { hasText: "П" })); await sleep(1100);
    await page.evaluate(() => window.caption("Слышим «п», а пишем *Б*", "проверка: много — грибы", { over: ".pa-hero", at: 0.8 }, "6"));
    if (st === "marker") await page.evaluate(() => { document.querySelector("#cap .n").textContent = "ВИД ЗАНЯТИЯ 6 ИЗ 7"; });
    await sleep(600); await page.screenshot({ path: `${OUT}/${st}_b.png` });
  }
  await b.close();
})();
