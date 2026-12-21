// Phrases for «Выбери слово» from two and «Да / Нет» (verbs_v2), in the owner's
// ElevenLabs voice. Per verb:
//   audio/q_<id>.mp3     «Ест?»            — the yes/no question
//   audio/yes_<id>.mp3   «Да, ест!»        — right answer in both modes
//   audio/no_<id>.mp3    «Нет, не ест.»    — a wrong «да» in «Да / Нет» (then the verb's own clip)
//   audio/orh_<id>.mp3   «Ест или…»        — head of «Ест или… спит?»
//   audio/ort_<id>.mp3   «…спит?»          — tail of an either-or question
// «Ест или спит?» is played as orh_eats + ort_sleeps (playTopicFiles). Head and
// tail are cut from real either-or questions, so each keeps its own intonation
// (rise on the first word, fall on the second) — a plain «Спит?» would not.
//
// The API key in cloud sessions has been broken (2026-12-21), so the clips are
// generated through the ElevenLabs connector in batches and cut here:
//   node tools/verbs_v2/choice-phrases.mjs prompts            → one prompt per batch (JSON)
//   node tools/verbs_v2/choice-phrases.mjs cut <batch> <mp3>  → cut one generated batch into clips
//   node tools/verbs_v2/choice-phrases.mjs redo-prompt <id>   → prompt to re-record one verb's 5 clips
//   node tools/verbs_v2/choice-phrases.mjs redo <id> <mp3>    → cut that recording
// Stress: a verb is written as in audio-voice.json («Стои́т», «Ло́вит»): without the mark
// «стоит» came out as «сто́ит» (costs) — found in the app on 2026-12-21.
// A batch says, for each of its verbs V (W = the next verb in the cycle):
//   «V или… W?» [long pause] «V?» [long pause] «Да, V!» [long pause] «Нет, не V.» [long pause]
// Each batch is checked: the right number of phrases, and the one-word question
// shorter than «Да, V!» and «Нет, не V.» (a stray stretch would shift them).
// The cycle makes every verb the tail of exactly one question. Phrases are split
// at pauses of 0.6 s+; the «…» after «или» comes out as such a pause, so the
// question is two stretches: head and tail. In the app they play 120 ms apart.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const AUDIO = join(DIR, "audio");
const BATCH = 3; // short batches: a 70 s batch came back with stray stretches
const PER_VERB = 4; // either-or question, question, «да», «нет»

const deck = JSON.parse(readFileSync(join(DIR, "deck.json"), "utf8"));
// The spelling the verb clips were voiced from, stress marks included (audio-voice.json).
const voicedText = JSON.parse(readFileSync(join(DIR, "audio-voice.json"), "utf8"));
const spoken = (id, label) => {
  const text = voicedText[id]?.text?.replace(/[.!?]+$/, "");
  return text && text.toLowerCase().replace(/\u0301/g, "") === label.toLowerCase() ? text[0].toLowerCase() + text.slice(1) : label;
};
const verbs = deck.cards.filter((c) => c.primary).map((c) => ({ id: c.conceptId, label: spoken(c.conceptId, c.label) }));
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const next = (i) => verbs[(i + 1) % verbs.length];

function batches() {
  const out = [];
  for (let start = 0; start < verbs.length; start += BATCH) {
    const items = verbs.slice(start, start + BATCH).map((v, k) => ({ v, w: next(start + k) }));
    // No voice-direction tags: a leading «[calm, …]» was at times read out loud.
    const prompt = items.map(({ v, w }) =>
      `${cap(v.label)} или… ${w.label}? [long pause] ${cap(v.label)}? [long pause] Да, ${v.label}! [long pause] Нет, не ${v.label}. [long pause]`).join(" ");
    out.push({ batch: out.length, verbs: items.map(({ v, w }) => [v.id, w.id]), prompt });
  }
  return out;
}

const run = (args) => spawnSync("ffmpeg", args, { encoding: "utf8" }).stderr;
function silences(file, noise, dur) {
  const log = run(["-v", "info", "-i", file, "-af", `silencedetect=noise=${noise}:d=${dur}`, "-f", "null", "-"]);
  const starts = [...log.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return starts.map((s, i) => ({ start: s, end: ends[i] ?? Infinity }));
}
const duration = (file) => Number(run(["-i", file]).match(/Duration: (\d+):(\d+):([\d.]+)/).slice(1).reduce((a, x) => a * 60 + Number(x), 0));

// Speech stretches between silences.
function stretches(file, noise, dur, from = 0, to = duration(file)) {
  const sil = silences(file, noise, dur).filter((s) => s.end > from && s.start < to);
  const out = [];
  let cursor = from;
  for (const s of sil) {
    if (s.start > cursor + 0.02) out.push({ start: cursor, end: Math.min(s.start, to) });
    cursor = Math.max(cursor, s.end);
  }
  if (to > cursor + 0.02) out.push({ start: cursor, end: to });
  return out;
}

function cutClip(src, start, end, dest) {
  const s = Math.max(0, start - 0.05);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", s.toFixed(3), "-to", (end + 0.18).toFixed(3), "-i", src,
    "-af", "afade=t=in:d=0.01,areverse,afade=t=in:d=0.06,areverse", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", dest]);
  level(dest);
}

// Same level as the verb clips (generate-audio-elevenlabs.mjs); 64 kbit/s mono is plenty for
// a short phrase and halves the deck growth (220 clips).
const TARGET_MEAN_DB = -15;
function level(file) {
  const log = run(["-i", file, "-af", "volumedetect", "-f", "null", "-"]);
  const mean = Number(log.match(/mean_volume: (-?[\d.]+)/)[1]);
  const peak = Number(log.match(/max_volume: (-?[\d.]+)/)[1]);
  const gain = Math.min(TARGET_MEAN_DB - mean, -1 - peak);
  if (Math.abs(gain) < 0.5) return;
  const tmp = `${file}.tmp.mp3`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", file, "-af", `volume=${gain.toFixed(1)}dB`, "-c:a", "libmp3lame", "-b:a", "64k", tmp]);
  renameSync(tmp, file);
}

// Split «V или… W?» at the «…»: the longest pause inside it, past «V или» (never under 0.8 s).
// At times it is only ~0.1 s («Пылесосит или… сидит?»): then look for shorter ones.
function splitQuestion(mp3, alt) {
  const longest = (d) => silences(mp3, "-40dB", d).filter((s) => s.start > alt.start + 0.8 && s.end < alt.end)
    .sort((a, c) => (c.end - c.start) - (a.end - a.start))[0];
  const inner = longest(0.12) ?? longest(0.08) ?? longest(0.06);
  return inner && [{ start: alt.start, end: inner.start }, { start: inner.end, end: alt.end }];
}

const [cmd, batchArg, mp3] = process.argv.slice(2);
const byId = (id) => verbs.findIndex((v) => v.id === id);
if (cmd === "redo-prompt" || cmd === "redo") {
  // One verb again: «V или… W?» gives its head, «U или… V?» its tail (U, W — its cycle neighbours,
  // whose own clips stay), then «V?», «Да, V!», «Нет, не V.»
  const i = byId(batchArg);
  if (i < 0) throw new Error(`unknown verb ${batchArg}`);
  const v = verbs[i], w = next(i), u = verbs[(i - 1 + verbs.length) % verbs.length];
  if (cmd === "redo-prompt") {
    console.log(`${cap(v.label)} или… ${w.label}? [long pause] ${cap(u.label)} или… ${v.label}? [long pause] ${cap(v.label)}? [long pause] Да, ${v.label}! [long pause] Нет, не ${v.label}. [long pause]`);
    process.exit(0);
  }
  const file = process.argv[4];
  const phrases = stretches(file, "-40dB", 0.6);
  if (phrases.length !== 5) { console.error(`${phrases.length} phrases, expected 5`); process.exit(1); }
  const [alt1, alt2, q, yes, no] = phrases;
  const [head] = splitQuestion(file, alt1) ?? [];
  const [, tail] = splitQuestion(file, alt2) ?? [];
  if (!head || !tail) { console.error("no pause after «или»"); process.exit(1); }
  for (const [kind, p] of [["orh", head], ["ort", tail], ["q", q], ["yes", yes], ["no", no]]) {
    cutClip(file, p.start, p.end, join(AUDIO, `${kind}_${v.id}.mp3`));
    console.log(`${kind}_${v.id} ${(p.end - p.start).toFixed(2)}s`);
  }
  const VOICED = join(DIR, "choice-voice.json");
  const voiced = JSON.parse(readFileSync(VOICED, "utf8"));
  voiced[v.id] = { ...voiced[v.id], redone: { head: [head.start, head.end], tail: [tail.start, tail.end], q: [q.start, q.end], yes: [yes.start, yes.end], no: [no.start, no.end] } };
  writeFileSync(VOICED, `${JSON.stringify(voiced, null, 2)}\n`);
  process.exit(0);
}
if (cmd === "prompts") {
  console.log(JSON.stringify(batches(), null, 1));
} else if (cmd === "cut") {
  const b = batches()[Number(batchArg)];
  if (!b || !mp3 || !existsSync(mp3)) throw new Error("usage: cut <batch> <file.mp3>");
  // Pauses of 0.6 s+ split the phrases. The «…» after «или» is sometimes that
  // long too: then the question is already two stretches (head, tail).
  const phrases = stretches(mp3, "-40dB", 0.6);
  const n = b.verbs.length;
  const split = phrases.length === n * 5;
  if (phrases.length !== n * PER_VERB && !split) {
    console.error(`batch ${b.batch}: ${phrases.length} phrases, expected ${n * PER_VERB} or ${n * 5}:`, phrases.map((p) => `${p.start.toFixed(2)}-${p.end.toFixed(2)}`).join(" "));
    process.exit(1);
  }
  const VOICED = join(DIR, "choice-voice.json");
  const voiced = existsSync(VOICED) ? JSON.parse(readFileSync(VOICED, "utf8")) : {};
  b.verbs.forEach(([v, w], k) => {
    const per = split ? 5 : PER_VERB;
    const group = phrases.slice(k * per, k * per + per);
    let head, tail, q, yes, no;
    if (split) [head, tail, q, yes, no] = group;
    else {
      let alt;
      [alt, q, yes, no] = group;
      const parts = splitQuestion(mp3, alt);
      if (!parts) { console.error(`batch ${b.batch}: no pause after «или» in ${v} или ${w}`); process.exit(1); }
      [head, tail] = parts;
    }
    // A one-word question is the shortest phrase; «Да, …» / «Нет, не …» longer than it.
    if (!(q.end - q.start < yes.end - yes.start && q.end - q.start < no.end - no.start)) {
      console.error(`batch ${b.batch}: ${v}: phrase lengths look shifted`); process.exit(1);
    }
    cutClip(mp3, head.start, head.end, join(AUDIO, `orh_${v}.mp3`));
    cutClip(mp3, tail.start, tail.end, join(AUDIO, `ort_${w}.mp3`));
    cutClip(mp3, q.start, q.end, join(AUDIO, `q_${v}.mp3`));
    cutClip(mp3, yes.start, yes.end, join(AUDIO, `yes_${v}.mp3`));
    cutClip(mp3, no.start, no.end, join(AUDIO, `no_${v}.mp3`));
    voiced[v] = { ...voiced[v], batch: b.batch, head: [head.start, head.end], q: [q.start, q.end], yes: [yes.start, yes.end], no: [no.start, no.end] };
    voiced[w] = { ...voiced[w], tail: { batch: b.batch, from: v } };
    console.log(`ok ${v} (tail → ${w})  head ${(head.end - head.start).toFixed(2)}s  tail ${(tail.end - tail.start).toFixed(2)}s  q ${(q.end - q.start).toFixed(2)}s  yes ${(yes.end - yes.start).toFixed(2)}s  no ${(no.end - no.start).toFixed(2)}s`);
  });
  writeFileSync(VOICED, `${JSON.stringify(voiced, null, 2)}\n`);
} else {
  console.log("usage: prompts | cut <batch> <file.mp3> | redo-prompt <id> | redo <id> <file.mp3>");
}
