// Caption plates as transparent 1080x1920 pictures, to lay over live footage (needs serve.mjs):
// node plates.cjs <outdir> '{"hook":["Тренируем с Мироном\\n#речевой слух",495]}' → <outdir>/<id>.png; «#» — the big mint line, the number — its top in 414x736 px
const { chromium } = require("playwright"); const path = require("path");
(async () => {
  const [out, caps] = [process.argv[2], JSON.parse(process.argv[3])];
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 414, height: 736 }, deviceScaleFactor: 1080 / 414 });
  await p.goto("http://localhost:5299/full.html"); await p.waitForFunction(() => typeof window.caption === "function");
  await p.addStyleTag({ content: "html,body{background:transparent !important}#root{display:none}#cap{transition:none !important}" });
  await p.evaluate(() => { window.capStyle = "insta"; return Promise.all([document.fonts.load("600 21px Golos", "Aя"), document.fonts.load("700 34px Golos", "Aя")]); });
  for (const [id, [text, y]] of Object.entries(caps)) {
    await p.evaluate(([t, y]) => window.caption(t, "", y), [text, y]); await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(out, `${id}.png`), omitBackground: true, clip: { x: 0, y: 0, width: 414, height: 736 } });
  }
  await b.close();
})();
