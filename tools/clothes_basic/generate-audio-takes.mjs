// Voice takes for «Одежда» (clothes_basic): the owner found «свитер», «рубашка»,
// «куртка» unclear in the deck's old clips (Gemini TTS, voice Kore, 24 kHz mono
// 64 kbit/s). Several takes per word from two TTS models, so the owner can pick by
// ear (mittens and gloves: their ElevenLabs clips were accepted, not here);
// «шапка» is a control take (one per model is enough: --only=hat --takes=1) to compare with the deck's old hat.mp3.
//
// Each take: Gemini TTS (voice Kore) → PCM 24 kHz → trim silence to ~80 ms on both
// ends → MP3 24 kHz mono 64 kbit/s (ffmpeg), then checked by ElevenLabs scribe:
// the clip must be heard as exactly the word, one stretch of speech, no bracketed
// non-speech; a failed take is generated again (up to 5 tries).
//
// Output: tools/clothes_basic/generated/audio-takes/<concept>__<g25|g38>__<n>.mp3
// plus takes.json (what scribe heard, tries per take).
// Auth: keys come from network secrets (dummy values are replaced by the proxy).
// Usage: NODE_USE_ENV_PROXY=1 node tools/clothes_basic/generate-audio-takes.mjs [--only=sweater,shirt] [--models=g25] [--takes=3] [--force]
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = join(DIR, "generated", "audio-takes");
const GEMINI_KEY = process.env.GEMINI_API_KEY || "dummy";
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY || "dummy";
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const ONLY = args.only ? new Set(String(args.only).split(",")) : null;
const TAKES = Number(args.takes || 3);
const FORCE = Boolean(args.force);

const MODELS = { g25: "gemini-2.5-flash-preview-tts", g38: "gemini-3.8-flash-tts" };
const MODEL_KEYS = args.models ? String(args.models).split(",") : Object.keys(MODELS);
const VOICE = "Kore";

// Word, the same word with the stress marked for the model.
const WORDS = {
  sweater: ["свитер", "сви́тер"],
  shirt: ["рубашка", "руба́шка"],
  jacket: ["куртка", "ку́ртка"],
  hat: ["шапка", "ша́пка"],
  kofta: ["кофта", "ко́фта"],
  cap: ["кепка", "ке́пка"],
  panama: ["панама", "пана́ма"],
};

const prompt = (stressed) => "Скажи по-русски одно слово, именительный падеж, чётко и не торопясь, "
  + "как взрослый спокойно называет ребёнку предмет на картинке. Нейтральная дружелюбная интонация, "
  + "без вопроса и без восклицания, ничего не добавляй до и после слова. "
  + `Ударение как отмечено. Слово: ${stressed}`;

// gemini-3.8-flash-tts reads the whole instruction aloud (24 tries out of 24,
// 2026-12-04): it gets the word alone, the stress mark and a full stop.
const textFor = (mk, stressed) => (mk === "g38" ? `${stressed[0].toUpperCase()}${stressed.slice(1)}.` : prompt(stressed));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tts(model, text) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } },
        },
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      const part = (body.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData || p.inline_data);
      const inline = part?.inlineData ?? part?.inline_data;
      if (!inline?.data) throw new Error("no audio returned");
      const rate = Number(/rate=(\d+)/.exec(inline.mimeType || inline.mime_type || "")?.[1] || 24000);
      return { pcm: Buffer.from(inline.data, "base64"), rate };
    }
    const msg = body?.error?.message || `HTTP ${res.status}`;
    if (attempt >= 4 || ![429, 500, 502, 503, 504].includes(res.status)) throw new Error(msg);
    await sleep(3000 * 2 ** attempt);
  }
}

// PCM s16le → MP3 24 kHz mono 64 kbit/s, ~80 ms of silence kept on each side.
const edge = (keep) => `silenceremove=start_periods=1:start_duration=0.01:start_threshold=-50dB:start_silence=${keep}`;
function toMp3(pcm, rate, file) {
  const raw = `${file}.pcm`;
  writeFileSync(raw, pcm);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", raw,
    "-af", `${edge(0.08)},areverse,${edge(0.08)},areverse`, "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", file]);
  rmSync(raw);
}
const innerPauses = (file) => (spawnSync("ffmpeg", ["-v", "info", "-i", file, "-af", "silencedetect=noise=-40dB:d=0.25", "-f", "null", "-"], { encoding: "utf8" }).stderr.match(/silence_end/g) ?? []).length;
const duration = (file) => Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).stdout);
// gemini-3.8-flash-tts often leaves a click a few hundred ms after the word
// (scribe: «Свитер [стук].»). Keep the first stretch of speech: cut at the first
// pause ≥0.25 s (+80 ms), trim again; the result is checked by scribe like any take.
function keepFirstStretch(file) {
  const log = spawnSync("ffmpeg", ["-v", "info", "-i", file, "-af", "silencedetect=noise=-40dB:d=0.25", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const start = Number(log.match(/silence_start: ([\d.]+)/)?.[1]);
  if (!(start > 0.3)) return false;
  const tmp = `${file}.cut.mp3`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", file, "-t", (start + 0.08).toFixed(3), "-af", "afade=t=out:st=" + Math.max(0, start + 0.02).toFixed(3) + ":d=0.06",
    "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", tmp]);
  renameSync(tmp, file);
  return true;
}
const normalize = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^а-я ]/g, " ").replace(/\s+/g, " ").trim();

async function transcribe(file) {
  for (let attempt = 1; ; attempt++) {
    const form = new FormData();
    form.append("model_id", "scribe_v1");
    form.append("language_code", "rus");
    form.append("file", new Blob([readFileSync(file)], { type: "audio/mpeg" }), "clip.mp3");
    const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": ELEVEN_KEY }, body: form });
    if (res.ok) return (await res.json()).text ?? "";
    if (attempt >= 4) throw new Error(`scribe HTTP ${res.status}`);
    await sleep(2000 * 2 ** attempt);
  }
}

mkdirSync(OUT, { recursive: true });
const REPORT = join(OUT, "takes.json");
const report = existsSync(REPORT) ? JSON.parse(readFileSync(REPORT, "utf8")) : {};
const rejected = [];
const failed = [];
const unavailable = new Set();

for (const mk of MODEL_KEYS) {
  for (const [concept, [word, stressed]] of Object.entries(WORDS)) {
    if (ONLY && !ONLY.has(concept)) continue;
    for (let n = 1; n <= TAKES; n++) {
      if (unavailable.has(mk)) break;
      const name = `${concept}__${mk}__${n}`;
      const file = join(OUT, `${name}.mp3`);
      if (existsSync(file) && !FORCE) continue;
      let ok = false;
      for (let attempt = 1; attempt <= 5 && !ok; attempt++) {
        let pcm, rate;
        try { ({ pcm, rate } = await tts(MODELS[mk], textFor(mk, stressed))); } catch (err) {
          console.log(`ERR  ${name}: ${err.message}`);
          if (/not found|not supported|permission|denied/i.test(err.message)) { unavailable.add(mk); break; }
          continue;
        }
        const tmp = join(OUT, `.tmp-${name}.mp3`);
        toMp3(pcm, rate, tmp);
        let heard = await transcribe(tmp);
        let pauses = innerPauses(tmp);
        let cut = false;
        if (pauses > 0 && normalize(heard.replace(/\[[^\]]*\]/g, "")) === word && keepFirstStretch(tmp)) {
          cut = true;
          heard = await transcribe(tmp);
          pauses = innerPauses(tmp);
        }
        const len = duration(tmp);
        ok = !heard.includes("[") && normalize(heard) === word && pauses === 0;
        console.log(`${ok ? "ok  " : "FAIL"} ${name} try ${attempt}: heard «${heard}» pauses=${pauses} ${len.toFixed(2)}s${cut ? " (cut after the word)" : ""}`);
        if (ok) { renameSync(tmp, file); report[name] = { word, model: MODELS[mk], heard, tries: attempt, cutAfterWord: cut, seconds: Number(len.toFixed(2)) }; }
        else { rmSync(tmp); rejected.push(`${name} (try ${attempt}: «${heard}»${pauses ? `, ${pauses} pause` : ""})`); }
      }
      if (!ok && !unavailable.has(mk)) failed.push(name);
      writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
    }
  }
}

if (unavailable.size) console.log(`\nUnavailable models: ${[...unavailable].join(", ")}`);
if (rejected.length) console.log(`\nRejected takes:\n  ${rejected.join("\n  ")}`);
if (failed.length) { console.log(`\nStill failing: ${failed.join(", ")}`); process.exitCode = 1; }
