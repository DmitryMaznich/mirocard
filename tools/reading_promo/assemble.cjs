// node assemble.cjs <dir> <lesson video> → <dir>/reel.mp4: live start + phone screen recording + live finish.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), { execFile } = require("child_process");
const script = require("./script.cjs"); const dir = path.resolve(process.argv[2]), src = path.resolve(process.argv[3]);
const film = JSON.parse(fs.readFileSync(`${dir}/film.json`)); const repo = path.resolve(__dirname, "../..");
const run = (args) => new Promise((ok, no) => execFile("ffmpeg", ["-nostdin", "-y", "-v", "error", ...args], (e, _o, err) => (e ? no(new Error(err)) : ok())));
const SDR = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,eq=saturation=0.74,colorbalance=rm=-0.05:bm=0.03,fps=30,format=yuv420p";
// Subtitles only on request (--subs): the owner wants the film clean.
const SUBS = process.argv.includes("--subs");
const live = [...script.start, ...script.finish].map((x) => (SUBS ? x : { ...x, say: [] })), S = script.start.length;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  if (SUBS) await p.goto("http://localhost:5298/host.html"); if (SUBS) await p.evaluate(() => document.fonts.load("800 20px Nunito", "Аб"));
  for (const [i, seg] of live.entries()) { seg.d = Math.round((seg.to - seg.from) * 30) / 30; seg.png = [];
    for (const [k, s] of seg.say.entries()) { await p.evaluate((h) => window.overlay(h), s[2]); seg.png.push(`${dir}/sub_${i}_${k}.png`); await p.screenshot({ path: seg.png[k], omitBackground: true }); } }
  await b.close();
  const enc = ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-profile:v", "high", "-maxrate", "12M", "-bufsize", "24M", "-g", "60", "-video_track_timescale", "15360", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"];
  const jobs = live.map((seg, i) => { const last = i === live.length - 1; let f = `[0:v]${SDR}[v0]`;
    seg.say.forEach(([a, z], k) => { f += `;[v${k}][${k + 1}:v]overlay=enable='between(t,${(a - seg.from).toFixed(2)},${(z - seg.from).toFixed(2)})'[v${k + 1}]`; });
    f += `;[v${seg.say.length}]${last ? `fade=t=out:st=${seg.d - 0.35}:d=0.35` : "null"}[v];[0:a]afade=t=in:d=0.04,afade=t=out:st=${(seg.d - (last ? 0.35 : 0.06)).toFixed(2)}:d=${last ? 0.35 : 0.06},aresample=48000,aformat=channel_layouts=stereo,apad[a]`;
    return ["-ss", String(seg.from), "-t", String(seg.d), "-i", src, ...seg.png.flatMap((x) => ["-i", x]), "-filter_complex", f, "-map", "[v]", "-map", "[a]", "-t", String(seg.d), ...enc, "-threads", "2", "-c:a", "pcm_s16le", `${dir}/part_${i < S ? i : i + 1}.mov`]; });
  const d = Math.round(film.duration * 30) / 30, n = film.sounds.length;
  jobs.push(["-i", `${dir}/film.mp4`, ...film.sounds.flatMap((s) => ["-i", `${repo}/public${s.f}`]), "-filter_complex",
    film.sounds.map((s, k) => `[${k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${Math.round(s.t * 1000)}:all=1[s${k}]`).join(";") + `;${film.sounds.map((_, k) => `[s${k}]`).join("")}amix=inputs=${n}:normalize=0:duration=longest,loudnorm=I=-16:TP=-1.5,aresample=48000,apad[a]`,
    "-map", "0:v", "-map", "[a]", "-t", String(d), ...enc, "-threads", "2", "-c:a", "pcm_s16le", `${dir}/part_${S}.mov`]);
  await Promise.all(jobs.map(run));
  fs.writeFileSync(`${dir}/parts.txt`, Array.from({ length: live.length + 1 }, (_, i) => `file '${dir}/part_${i}.mov'`).join("\n"));
  const startLen = live.slice(0, S).reduce((s, x) => s + x.d, 0), total = startLen + d + live.slice(S).reduce((s, x) => s + x.d, 0);
  // The lesson's sound is quieter than the app's voice: lift it, then keep the peaks down.
  await run(["-f", "concat", "-safe", "0", "-i", `${dir}/parts.txt`, "-c:v", "copy", "-af", `dynaudnorm=f=400:g=15:p=0.7:m=6,alimiter=limit=0.89`, "-c:a", "aac", "-b:a", "192k", "-map_metadata", "-1", "-movflags", "+faststart", `${dir}/reel.mp4`]);
  console.log("reel.mp4", total.toFixed(1), "s; recording", startLen.toFixed(1), "–", (startLen + d).toFixed(1));
})().catch((e) => { console.error(e.message.slice(0, 1500)); process.exit(1); });
