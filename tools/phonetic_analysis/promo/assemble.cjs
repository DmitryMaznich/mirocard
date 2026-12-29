// node assemble.cjs <folder from record.cjs> → <folder>/promo.mp4 (30 fps, H.264, the words' voice mixed in)
const fs = require("fs"); const { execSync } = require("child_process"); const path = require("path");
const dir = path.resolve(process.argv[2]); const m = require(path.join(dir, "meta.json")); const F = m.frames; const tail = m.tail || 0.5;
let list = "";
for (let i = 0; i < F.length; i++) list += `file '${F[i].f}'\nduration ${(i < F.length - 1 ? F[i + 1].t - F[i].t : tail).toFixed(4)}\n`;
fs.writeFileSync(path.join(dir, "list.txt"), list + `file '${F.at(-1).f}'\n`);
const dur = F.at(-1).t - F[0].t + tail; const base = path.resolve(__dirname, "..") + "/";
const snd = m.sounds.map((x) => ({ ms: Math.round(Math.max(0, m.wall0 + x.t - F[0].t) * 1000), f: base + x.f }));
const filt = snd.map((x, i) => `[${i + 1}:a]adelay=${x.ms}|${x.ms}[a${i}]`).join(";") + ";" + snd.map((_, i) => `[a${i}]`).join("")
  + `amix=inputs=${snd.length}:normalize=0,apad,atrim=0:${dur.toFixed(2)},afade=t=out:st=${(dur - 0.6).toFixed(2)}:d=0.6[aout]`;
execSync(`ffmpeg -y -loglevel error -f concat -safe 0 -i list.txt ${snd.map((x) => `-i "${x.f}"`).join(" ")} -filter_complex "${filt};[0:v]fps=30,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p${m.tail ? "" : `,fade=t=out:st=${(dur - 0.6).toFixed(2)}:d=0.6`}[v]" -map "[v]" -map "[aout]" -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:v libx264 -preset slow -crf 17 -profile:v high -movflags +faststart -c:a aac -b:a 160k -ar 44100 promo.mp4`, { cwd: dir, stdio: "inherit" });
console.log(`${dir}/promo.mp4 — ${dur.toFixed(1)} s`);
