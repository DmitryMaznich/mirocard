// node film.cjs <dir> → <dir>/film.mp4 (silent) + <dir>/film.json (when each app sound starts): a plain phone screen recording.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const dir = path.resolve(process.argv[2]);
const frames = path.join(dir, "frames"); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5298/host.html");
  const app = await (await host.$("#app")).contentFrame(); await app.waitForFunction(() => window.start, null, { timeout: 20000 });
  const start = () => app.evaluate(() => window.start(["Что Петя взял", "Откуда", "Почему"]));
  await start(); await app.evaluate(() => Promise.all([400, 700, 800, 900].map((w) => document.fonts.load(w + " 20px Nunito", "Аbя")))); await sleep(900);
  const press = async (loc) => { const r = await loc.first().evaluate((e) => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    await app.evaluate(([x, y]) => window.tap(x, y), r); await sleep(90); await loc.first().evaluate((e) => e.click()); };
  const btn = (name) => app.getByRole("button", { name });
  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${frames}/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 93 });
  const offset = await app.evaluate(() => (performance.timeOrigin + window.__t0) / 1000); await app.evaluate(() => { window.__sounds.length = 0; });
  const lines = [{ t: Date.now() / 1000 }];
  const word = (w) => app.getByRole("button", { name: w, exact: true });
  const sounded = async () => { const n = await app.evaluate(() => window.__sounds.length); return async () => app.waitForFunction((n) => window.__sounds.length > n && window.__clip?.ended, n, { timeout: 9000 }); };
  // 1. The story, read aloud by the app.
  await sleep(900); await press(btn("Прочитать вслух"));
  await app.waitForFunction(() => window.__sounds.length >= 5 && window.__clip.ended, null, { timeout: 25000 }); await sleep(500);
  // 2. Questions: one right at once, one after two misses (the sentence lights up), one to talk about.
  await press(btn("Вопросы")); await sleep(1900); await press(word("стакан")); await sleep(1100); await press(btn("Дальше"));
  await sleep(2000); await press(word("взял")); await sleep(1200); await press(word("миску")); await sleep(1500); await press(word("крана")); await sleep(1300);
  await press(btn("Дальше")); await sleep(2300); await press(btn("Окончания"));
  // 3. Endings: wrong, wrong, right → the whole sentence is spoken.
  await sleep(1900); await press(word("миска")); await sleep(1300); await press(word("миску")); await sleep(1300);
  let done = await sounded(); await press(word("миске")); await done(); await sleep(500);
  // Items 2–5 are answered off camera.
  const cut0 = Date.now() / 1000;
  for (const w of ["воды", "взял", "крана", "миску"]) { await btn("Дальше").first().evaluate((e) => e.click()); await sleep(80); await word(w).evaluate((e) => e.click()); await sleep(80); }
  await btn("Дальше").first().evaluate((e) => e.click()); await sleep(500); const cut1 = Date.now() / 1000;
  await sleep(1500); await press(word("миску")); await sleep(1300);
  await press(word("миски")); await app.waitForSelector(".msr-result", { timeout: 9000 }); await sleep(250);
  await cdp.send("Page.stopScreencast"); const stop = Date.now() / 1000;
  const sounds = (await app.evaluate(() => window.__sounds)).map((s) => ({ t: s.t + offset, f: new URL(s.f).pathname }));
  await b.close();
  // Wall clock → film time, with the cut taken out.
  const t0 = lines[0].t, film = (t) => (t < cut0 ? t : Math.max(cut0, t - (cut1 - cut0))) - t0, hidden = (t) => t >= cut0 && t < cut1;
  const last = [...meta].reverse().find((m) => m.t <= cut1), shown = meta.filter((m) => !hidden(m.t)); if (last && hidden(last.t)) shown.push({ f: last.f, t: cut1 });
  shown.sort((a, c) => a.t - c.t); const before = [...shown].reverse().find((m) => m.t <= t0) ?? shown[0];
  const list = [{ f: before.f, t: 0 }, ...shown.filter((m) => m.t > t0).map((m) => ({ f: m.f, t: film(m.t) }))]; const end = film(stop) - 0.6; // stop on the spoken sentence: the real result comes in the live finish
  fs.writeFileSync(`${dir}/list.txt`, list.map((m, i) => `file '${m.f}'\nduration ${((list[i + 1]?.t ?? end) - m.t).toFixed(4)}`).join("\n") + `\nfile '${list.at(-1).f}'\n`);
  fs.writeFileSync(`${dir}/film.json`, JSON.stringify({ duration: end, sounds: sounds.filter((s) => s.t > t0 && !hidden(s.t)).map((s) => ({ t: film(s.t), f: s.f })) }, null, 1));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", "fps=30,format=yuv420p", "-t", String(end), "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", `${dir}/film.mp4`]);
  console.log("film", end.toFixed(1), "s,", list.length, "frames");
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
