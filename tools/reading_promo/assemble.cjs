// node assemble.cjs <dir> <lesson video> → <dir>/reel.mp4
// Live pieces (HDR → SDR, subtitles) + film.mp4, narration, the app's voice; everything at one loudness.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { execFile, execFileSync } = require("child_process");
const { live, hook } = require("./script.cjs"); const dir = path.resolve(process.argv[2]), src = path.resolve(process.argv[3]);
const film = JSON.parse(fs.readFileSync(`${dir}/film.json`)); const repo = path.resolve(__dirname, "../..");
const run = (args) => new Promise((ok, no) => execFile("ffmpeg", ["-nostdin", "-y", "-v", "error", ...args], (e, _o, err) => (e ? no(new Error(err)) : ok())));
const SDR = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,eq=saturation=0.8,fps=30";
const X = 0.3; // crossfade into the screen recording
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto("http://localhost:5298/host.html"); await p.evaluate(() => Promise.all([800, 900].map((w) => document.fonts.load(w + " 20px Nunito", "Аб"))));
  const shot = async (name, kind, html) => { await p.evaluate(([k, h]) => window.overlay(k, h), [kind, html]); await p.screenshot({ path: `${dir}/${name}.png`, omitBackground: true }); return `${dir}/${name}.png`; };
  for (const [i, seg] of live.entries()) { seg.over = seg.say.map(([a, z]) => [a - seg.from, z - seg.from]); seg.png = [];
    for (const [k, s] of seg.say.entries()) seg.png.push(await shot(`sub_${i}_${k}`, "line", s[2]));
    if (!i) { seg.over.push([hook.from, hook.to]); seg.png.push(await shot("hook", "hook", hook.html)); } }
  await b.close();
  await Promise.all(live.map((seg, i) => { const d = seg.to - seg.from; let f = `[0:v]${SDR}[v0]`;
    seg.over.forEach(([a, z], k) => { f += `;[v${k}][${k + 1}:v]overlay=enable='between(t,${a.toFixed(2)},${z.toFixed(2)})'[v${k + 1}]`; });
    f += `;[0:a]afade=t=in:d=0.04,afade=t=out:st=${(d - 0.06).toFixed(2)}:d=0.06,aresample=48000,aformat=channel_layouts=stereo[a]`;
    return run(["-ss", String(seg.from), "-t", String(d), "-i", src, ...seg.png.flatMap((x) => ["-i", x]), "-filter_complex", f, "-map", `[v${seg.over.length}]`, "-map", "[a]", "-t", String(d),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-c:a", "pcm_s16le", `${dir}/live_${i}.mov`]); }));
  const L = live.length, liveLen = live.reduce((s, _x, i) => s + Number(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=duration", "-of", "csv=p=0", `${dir}/live_${i}.mov`])), 0), at = liveLen - X;
  const voices = [...film.vo.map((v) => ({ t: v.t, f: `${dir}/vo/${v.id}.mp3`, i: -16 })), ...film.sounds.map((s) => ({ t: s.t, f: `${repo}/public${s.f}`, i: -18 }))];
  const total = at + film.duration;
  const f = [live.map((_, i) => `[${i}:v][${i}:a]`).join("") + `concat=n=${L}:v=1:a=1[lv][la]`,
    `[lv]settb=AVTB,fps=30[lv1]`, `[${L}:v]settb=AVTB,fps=30[fv]`, `[lv1][fv]xfade=transition=fade:duration=${X}:offset=${at.toFixed(3)},format=yuv420p[v]`,
    `[la]highpass=f=90,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000[l2]`,
    ...voices.map((v, k) => { const ms = Math.round((at + X * 0.7 + v.t) * 1000); return `[${L + 1 + k}:a]loudnorm=I=${v.i}:TP=-1.5,aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[s${k}]`; }),
    `[l2]${voices.map((_, k) => `[s${k}]`).join("")}amix=inputs=${voices.length + 1}:normalize=0:duration=longest,apad,atrim=0:${total.toFixed(2)},alimiter=limit=0.89[a]`].join(";");
  await run([...live.flatMap((_, i) => ["-i", `${dir}/live_${i}.mov`]), "-i", `${dir}/film.mp4`, ...voices.flatMap((v) => ["-i", v.f]), "-filter_complex", f, "-map", "[v]", "-map", "[a]", "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-profile:v", "high", "-maxrate", "12M", "-bufsize", "24M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-map_metadata", "-1", `${dir}/reel.mp4`]);
  console.log("reel.mp4", total.toFixed(1), "s; screen recording from", at.toFixed(1));
})().catch((e) => { console.error(e.message.slice(0, 1500)); process.exit(1); });
