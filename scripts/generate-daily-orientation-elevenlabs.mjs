// Voice for «Сегодня» (daily_orientation) in the owner's cloned voice (2026-12-06):
// the same voice and model as «Глаголы», the math dictation numbers, «Буквы и
// звуки» — so the child hears one voice across the app. Replaces the Gemini/Kore
// bank (scripts/generate-daily-orientation-audio.mjs), which could not be finished
// in one voice: a sentence is assembled from clips («Сейчас» + «восемнадцать
// часов» + «пять минут»), so every clip must be the same voice.
//
// Clips are the keys and texts of AUDIO_ENTRIES (audioBank.js). A "lead" clip is
// the start of a sentence that goes on (sent with a comma, so the intonation stays
// open), a "final" one ends it (sent with a full stop). The player trims the
// silence at both ends (clipPlayer.js), so nothing is trimmed here.
//
// Auth: the cloud proxy's network secret for api.elevenlabs.io (adds xi-api-key).
// Usage: NODE_USE_ENV_PROXY=1 node scripts/generate-daily-orientation-elevenlabs.mjs [--keys=a,b] [--out=dir] [--force]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIO_ENTRIES } from "../src/topics/renderers/daily_orientation/audioBank.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VOICE_ID = "R2G2Gb9OjCtLhIBQErXd"; // «Дмитрий Мазниченко», cloned
const MODEL_ID = "eleven_v4";
const TAG = "[calm, clear, warm, unhurried, speaking to a young child]";
const args = process.argv.slice(2);
const arg = (name) => args.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const KEYS = arg("keys") ? new Set(arg("keys").split(",")) : null;
const OUT = resolve(ROOT, arg("out") ?? "public/audio/daily-orientation");
const FORCE = args.includes("--force");

function spoken({ text, tone }) {
  const bare = text.replace(/[.!?,…]+$/u, "");
  return tone === "lead" ? `${bare},` : `${bare}.`;
}

async function synth(text) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "xi-api-key": process.env.ELEVENLABS_API_KEY || "via-proxy" },
      body: JSON.stringify({ text: NO_TAG ? text : `${TAG} ${text}`, model_id: MODEL_ID }),
    });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const body = await res.text();
    if (attempt === 4 || (res.status < 500 && res.status !== 429)) throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}

// Every clip is checked by speech recognition (ElevenLabs scribe_v1): the model
// sometimes says a short word two or three times («Суббота, суббота»). A clip that
// doesn't say exactly its text is made again, up to MAX_TRIES times.
const MAX_TRIES = Number(arg("tries") ?? 5);
// --no-tag: plain text, no delivery tag -- with the tag the model said a few one-word
// clips twice every time («Июнь. Июнь.», «Утро, утро.»).
const NO_TAG = args.includes("--no-tag");
const norm = (t) => String(t).toLowerCase().replace(/ё/g, "е").replace(/[^а-я ]+/g, " ").replace(/\s+/g, " ").trim();
// The recognizer writes numbers as digits («25-е», «18 часов»), so a clip passes
// when it says nothing twice and every word it says (digits aside, and the
// ordinal ending «-е») is one of the clip's own words.
function saysRight(got, expected) {
  const want = new Set(norm(expected).split(" "));
  const tokens = String(got).toLowerCase().replace(/ё/g, "е").match(/[а-я]+|\d+/g) ?? [];
  if (!tokens.length) return false;
  if (new Set(tokens).size !== tokens.length) return false;
  // «мин»: the recognizer shortens «минут/минуты/минута».
  return tokens.every((token) => /\d/.test(token) || ["е", "й", "я"].includes(token) || want.has(token)
    || (token === "мин" && [...want].some((word) => word.startsWith("минут"))))
    && tokens.some((token) => /\d/.test(token) || want.has(token));
}

async function heard(mp3) {
  const form = new FormData();
  form.append("model_id", "scribe_v1");
  form.append("language_code", "ru");
  form.append("file", new Blob([mp3], { type: "audio/mpeg" }), "clip.mp3");
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY || "via-proxy" },
    body: form,
  });
  if (!res.ok) throw new Error(`STT HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).text ?? "";
}

const entries = AUDIO_ENTRIES.filter((entry) => !KEYS || KEYS.has(entry.key));
mkdirSync(OUT, { recursive: true });
let made = 0;
const failed = [];
for (const entry of entries) {
  const file = join(OUT, `${entry.key}.mp3`);
  if (existsSync(file) && !FORCE) continue;
  const text = spoken(entry);
  let mp3 = null;
  let got = "";
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    mp3 = await synth(text);
    got = await heard(mp3);
    if (saysRight(got, entry.text)) break;
    console.log(`  ${entry.key}: heard «${got}», again`);
    mp3 = attempt === MAX_TRIES ? mp3 : null;
  }
  writeFileSync(file, mp3);
  made += 1;
  const ok = saysRight(got, entry.text);
  if (!ok) failed.push(`${entry.key} («${got}»)`);
  console.log(`${entry.key}: ${text}${ok ? "" : `  ⚠ heard «${got}»`}`);
}
console.log(`made ${made} of ${entries.length}`);
if (failed.length) console.log(`not heard right after ${MAX_TRIES} tries: ${failed.join(", ")}`);
