// node film.cjs <dir> → <dir>/film.mp4 (silent) + <dir>/film.json (when each line and app sound starts).
// Each scene lasts as long as its narration (<dir>/vo/<scene>.mp3) or its own actions, whichever is longer.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const script = require("./script.cjs"); const dir = path.resolve(process.argv[2]); const STILLS = process.argv.includes("--stills");
const frames = path.join(dir, "frames"); fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const len = (id) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(dir, "vo", id + ".mp3")]));
(async () => {
  const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
  const host = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  host.on("pageerror", (e) => console.log("ERR", e.message));
  await host.goto("http://localhost:5298/host.html");
  const app = await (await host.$("#app")).contentFrame(); await app.waitForFunction(() => window.start, null, { timeout: 20000 });
  const Z = 2.1208, X = 101, Y = 372;
  const start = () => app.evaluate(() => window.start(["Откуда", "Куда", "Что Петя увидел", "Почему"]));
  await start(); await app.evaluate(() => Promise.all([400, 700, 800, 900].map((w) => document.fonts.load(w + " 20px Nunito", "Аbя")))); await sleep(900);
  const press = async (loc) => { const r = await loc.first().evaluate((e) => { const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    const x = X + r[0] * Z, y = Y + r[1] * Z; await host.evaluate(([x, y]) => window.tap(x, y), [x, y]); await sleep(90); await loc.first().evaluate((e) => e.click()); };
  const btn = (name) => app.getByRole("button", { name });
  const cdp = await host.context().newCDPSession(host); let n = 0; const meta = [], lines = [];
  cdp.on("Page.screencastFrame", (e) => { const f = `${frames}/${String(n++).padStart(5, "0")}.jpg`; fs.writeFileSync(f, Buffer.from(e.data, "base64")); meta.push({ f, t: e.metadata.timestamp }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 93 });
  const offset = await app.evaluate(() => (performance.timeOrigin + window.__t0) / 1000); await app.evaluate(() => { window.__sounds.length = 0; });
  const scene = async (id, act, tail = 350) => { const s = script[id], t = Date.now(); lines.push({ id, t: t / 1000 });
    if (s.t) await host.evaluate(([t, s]) => window.caption(t, s), [s.t, s.s]);
    const at = async (sec) => { const w = t + sec * 1000 - Date.now(); if (w > 0) await sleep(w); };
    await act(at, len(id)); await at(len(id)); await sleep(tail);
    if (STILLS) await host.screenshot({ path: `${dir}/scene_${id}.png` }); };

  await scene("intro", async () => {});
  await scene("read", async (at) => { for (let i = 1; i < 5; i++) { await at(0.4 + i * 0.95); await press(app.locator(".msr-line").nth(i)); } });
  await press(btn("Вопросы"));
  await scene("find", async (at, L) => { await at(L - 0.5); await press(btn("крана")); }, 1300);
  await press(btn("Дальше"));
  await scene("help", async (at) => { await at(0.7); await press(btn("взял")); await at(1.9); await press(btn("крана")); }, 900);
  await press(btn("миску")); await sleep(900); await press(btn("Дальше"));
  await scene("gist", async (at, L) => { await at(L - 0.2); await press(btn("воды")); }, 1300);
  await press(btn("Дальше"));
  await scene("talk", async () => {}, 500);
  await press(btn("Окончания"));
  const pick = async (word, wait) => { await press(app.getByRole("button", { name: word, exact: true })); if (wait) await sleep(wait); };
  await scene("forms", async (at, L) => { await at(L + 0.1); await pick("миске"); await sleep(3000); }, 0);
  // The remaining five are answered off camera: the film is cut from here to the last answer.
  const cut0 = Date.now() / 1000;
  for (const w of ["воды", "взял", "крана", "миску"]) { await btn("Дальше").first().evaluate((e) => e.click()); await sleep(80); await app.getByRole("button", { name: w, exact: true }).evaluate((e) => e.click()); await sleep(80); }
  await btn("Дальше").first().evaluate((e) => e.click()); await sleep(100);
  await app.getByRole("button", { name: "миски", exact: true }).evaluate((e) => e.click());
  await app.waitForSelector(".msr-result", { timeout: 15000 }); await sleep(400); const cut1 = Date.now() / 1000;
  await scene("result", async () => {}, 700);
  await host.evaluate(() => window.end(true)); await sleep(200);
  await scene("end", async () => {}, 1500);
  await cdp.send("Page.stopScreencast"); const stop = Date.now() / 1000;
  const sounds = (await app.evaluate(() => window.__sounds)).map((s) => ({ t: s.t + offset, f: new URL(s.f).pathname }));
  await b.close();
  // Wall clock → film time, with the cut taken out.
  const t0 = lines[0].t, film = (t) => (t < cut0 ? t : Math.max(cut0, t - (cut1 - cut0))) - t0, hidden = (t) => t >= cut0 && t < cut1;
  const last = [...meta].reverse().find((m) => m.t <= cut1), shown = meta.filter((m) => !hidden(m.t)); if (last && hidden(last.t)) shown.push({ f: last.f, t: cut1 });
  shown.sort((a, c) => a.t - c.t); const before = [...shown].reverse().find((m) => m.t <= t0) ?? shown[0];
  const list = [{ f: before.f, t: 0 }, ...shown.filter((m) => m.t > t0).map((m) => ({ f: m.f, t: film(m.t) }))]; const end = film(stop);
  fs.writeFileSync(`${dir}/list.txt`, list.map((m, i) => `file '${m.f}'\nduration ${((list[i + 1]?.t ?? end) - m.t).toFixed(4)}`).join("\n") + `\nfile '${list.at(-1).f}'\n`);
  fs.writeFileSync(`${dir}/film.json`, JSON.stringify({ duration: end, vo: lines.map((l) => ({ id: l.id, t: film(l.t) })), sounds: sounds.filter((s) => s.t > t0 && !hidden(s.t)).map((s) => ({ t: film(s.t), f: s.f })) }, null, 1));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", `${dir}/list.txt`, "-vf", "fps=30,format=yuv420p", "-t", String(end), "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", `${dir}/film.mp4`]);
  console.log("film", end.toFixed(1), "s,", list.length, "frames");
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
