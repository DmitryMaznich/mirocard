// Voice for the check words of mode 7 «Какую букву пишем?» (docs/letters-and-sounds.md §4а):
// tools/phonetic_analysis/audio/check/<check word>.mp3 — «глаза», «грибы»… The same voice, model and
// model as generate-audio.mjs, but WITHOUT the delivery tag: with it every second word began with a stammer
// («Г-грибы», «Зз-зонты» — the owner, 2026-12-24); without it 0 of 20 test takes did; the stress is marked in the text (a plural often moves it: город — города́).
// Every file is checked for a pause inside (a word said twice).
// Usage: NODE_USE_ENV_PROXY=1 node tools/phonetic_analysis/generate-check-audio.mjs [--words=глаза] [--force]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = join(DIR, "audio", "check");
const VOICE_ID = "R2G2Gb9OjCtLhIBQErXd";
const MODEL_ID = "eleven_v4";
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--words="))?.split("=")[1]?.split(",");
const FORCE = args.includes("--force");
const STRESSED = {
  глаза: "глаза́", морозы: "моро́зы", арбузы: "арбу́зы", паровозы: "парово́зы", тазы: "та́зы", водолазы: "водола́зы",
  зубы: "зу́бы", грибы: "грибы́", хлеба: "хлеба́", дубы: "дубы́", крабы: "кра́бы", столбы: "столбы́", снега: "снега́",
  флаги: "фла́ги", сапоги: "сапоги́", утюги: "утюги́", пироги: "пироги́", круги: "круги́", сады: "сады́",
  велосипеды: "велосипе́ды", пароходы: "парохо́ды", бутерброды: "бутербро́ды", огороды: "огоро́ды", города: "города́",
  верблюды: "верблю́ды", ножи: "ножи́", моржи: "моржи́", гаражи: "гаражи́", пляжи: "пля́жи", острова: "острова́",
  лошади: "ло́шади", тетради: "тетради", // со знаком ударения клон говорил «те́тради»; без знака — верно (владелец, 2026-12-24)
  медведи: "медве́ди", лебеди: "ле́беди",
  носы: "носы́", леса: "леса́", ананасы: "анана́сы", пылесосы: "пылесо́сы", кокосы: "коко́сы", кактусы: "ка́ктусы",
  глобусы: "гло́бусы", супы: "супы́", соки: "со́ки", жуки: "жуки́", пауки: "пауки́", волки: "во́лки", раки: "ра́ки",
  кулаки: "кулаки́", коты: "коты́", киты: "киты́", торты: "то́рты", зонты: "зонты́", бинты: "бинты́", бегемоты: "бегемо́ты",
  букеты: "буке́ты", души: "ду́ши", малыши: "малыши́", карандаши: "карандаши́", шалаши: "шалаши́", шкафы: "шкафы́",
  жирафы: "жира́фы", шарфы: "ша́рфы",
};
const checks = JSON.parse(readFileSync(join(DIR, "words.json"), "utf8")).words.filter((w) => w.check).map((w) => w.check.word);
const missing = checks.filter((c) => !STRESSED[c]);
if (missing.length) { console.log(`no stress for: ${missing.join(", ")}`); process.exit(1); }

async function synth(text) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY || "via-proxy" },
      body: JSON.stringify({ text, model_id: MODEL_ID }),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const body = await res.text();
    if (attempt === 4 || (res.status < 500 && res.status !== 429)) throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}
function hasInnerPause(file) {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-i", file, "-af", "silencedetect=noise=-40dB:d=0.25", "-f", "null", "-"], { encoding: "utf8" }).stderr ?? "";
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return starts.some((s, i) => s > 0.15 && (ends[i] ?? dur) < dur - 0.1);
}
mkdirSync(OUT, { recursive: true });
let made = 0;
for (const c of checks.filter((c) => !only || only.includes(c))) {
  const file = join(OUT, `${c}.mp3`);
  if (existsSync(file) && !FORCE) continue;
  const s = STRESSED[c];
  writeFileSync(file, await synth(`${s[0].toUpperCase()}${s.slice(1)}.`));
  made += 1;
  console.log(`made ${c}`);
}
const pause = checks.filter((c) => existsSync(join(OUT, `${c}.mp3`)) && hasInnerPause(join(OUT, `${c}.mp3`)));
console.log(`synthesized ${made} of ${checks.length}`);
if (pause.length) console.log(`pause inside (said twice?): ${pause.join(", ")}`);
