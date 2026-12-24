// Three 6-second caption treatments on one scene: node clips.cjs <outdir> [kinetic,ink,zoom]
const { chromium } = require("playwright"); const fs = require("fs"); const { execSync } = require("child_process");
const OUT = process.argv[2]; const which = (process.argv[3] || "kinetic,ink,zoom").split(",");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clip(name, script) {
  const dir = `${OUT}/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir + "/frames", { recursive: true });
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  // The screencast ignores deviceScaleFactor, so the 414×736 phone page sits in an iframe zoomed to 1080×1920.
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5299/zoomhost.html");
  const page = await (await host.$("#app")).contentFrame(); await page.waitForFunction(() => typeof window.start === "function");
  await page.evaluate(() => document.fonts.load("700 30px Caveat")); await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => { window.capStyle = "glassdark"; window.start("pa_voice_pair", { pairs: ["БП"] }, "t.word.id === 'гриб'"); });
  await sleep(1500);
  const Z = 1080 / 414;
  const tap = async (loc) => { const [x, y] = await loc.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await page.evaluate(([x, y]) => window.tap(x, y), [x, y]); await host.mouse.click(x * Z, y * Z); };
  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${dir}/frames/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92 });
  await sleep(200);
  const wall0 = await page.evaluate(() => { window.__t0 = performance.now(); window.__sounds = []; return Date.now() / 1000; });
  await script(page, tap);
  await cdp.send("Page.stopScreencast");
  const sounds = await page.evaluate(() => window.__sounds);
  fs.writeFileSync(`${dir}/meta.json`, JSON.stringify({ wall0, frames: meta, sounds }));
  await b.close();
  execSync(`node ${__dirname}/assemble.cjs ${dir}`, { stdio: "inherit" });
}
const P = (page) => page.locator(".pa-vp-pair .pa-tile", { hasText: "П" }), B = (page) => page.locator(".pa-vp-pair .pa-tile", { hasText: "Б" });
(async () => {
  if (which.includes("kinetic")) await clip("1_kinetic", async (page, tap) => {
    await sleep(300);
    await page.evaluate(() => window.caption("Слышим «п», а пишем *Б*", "", { over: ".pa-hero", at: 0.78, kinetic: true }));
    await sleep(1300); await tap(P(page)); await sleep(900);
    await page.evaluate(() => window.caption("Подсказка: *грибы*", "в «много» звук слышно ясно", { over: ".pa-hero", at: 0.78, kinetic: true }));
    await sleep(1900); await tap(B(page)); await sleep(2300);
  });
  if (which.includes("ink")) await clip("2_ink", async (page, tap) => {
    await sleep(700); await tap(P(page)); await sleep(700);
    const r = await page.evaluate(() => { const g = window.ink.ring(".pa-vp-check", 0, 8);
      const t = window.ink.note("подсказка", innerWidth - 10, g.cy - g.ry - 14, 30, -8, 300);
      window.ink.arrow(innerWidth - 40, g.cy - g.ry - 6, g.cx + g.rx * 0.8, g.cy - g.ry * 0.35, 450); return g; });
    await sleep(2000); await tap(B(page)); await sleep(500);
    await page.evaluate(() => { const cells = document.querySelectorAll(".pa-vp-side .pa-scheme-wrap .pa-scheme .pa-cell"); cells[cells.length - 1].id = "slot"; window.ink.ring("#slot", 0, 7); });
    await sleep(2300);
  });
  if (which.includes("zoom")) await clip("3_zoom", async (page, tap) => {
    await sleep(500); await tap(P(page)); await sleep(500);
    await page.evaluate(() => window.zoom([".pa-vp-pair", ".pa-vp-check"], { cy: 440, max: 1.5 })); await sleep(700);
    await page.evaluate(() => window.caption("Подсказка: *много — грибы*", "в конце слова звук слышно ясно", 96));
    await sleep(2100); await tap(B(page)); await sleep(1200);
    await page.evaluate(() => { window.hideCaption(); window.zoom(null); }); await sleep(1500);
  });
})();
