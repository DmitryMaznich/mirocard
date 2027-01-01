// Voice of «Глаголы» in the languages of tools/verbs_v2/content (Russian has its own two scripts next to
// this one). Everything is recorded in batches through the ElevenLabs connector and cut here into
// audio/<lang>/<clip>.mp3 with the Russian clip names:
//   <id> «eating.»  imp_<id> «Eat!»  orh_<id> «Eating or…»  ort_<id> «…sleeping?»  q_<id>  yes_<id>  no_<id>
//
//   node tools/verbs_v2/record-language.mjs prompts <lang>             → prompts, one per batch
//   node tools/verbs_v2/record-language.mjs cut <lang> <batch> <mp3>   → clips of a batch
//     TAIL='<text of the tail>=<second>' moves the place where «…V?» starts, when «or» got into the wrong half
//   node tools/verbs_v2/record-language.mjs redo-prompt <lang> <id>    → one verb again
//   node tools/verbs_v2/record-language.mjs redo <lang> <id> <mp3>
//   node tools/verbs_v2/record-language.mjs check <lang>               → every clip: there, its length and level
// `say` in the content is a spelling for the voice only (sl «jé»). docs/localization/proofreading.md
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { choiceTexts, eitherText } from "../../src/topics/renderers/flashcards/choiceTexts.js";

const DIR = dirname(fileURLToPath(import.meta.url));
export const VOICES = {
  sl: { id: "XGfMwCpKmpWdTb1sermJ", name: "Ana" },
  uk: { id: "X1WtgMmQUBwtiAPn4j1P", name: "Kateryna" },
  en: { id: "D7z79vU4lfGD0bWMzJSs", name: "Emma" },
};
const BATCH = 4;
const PAUSE = " [long pause] ";
const cap = (s) => s[0].toLocaleUpperCase() + s.slice(1);
const loadContent = (lang) => JSON.parse(readFileSync(join(DIR, `content/${lang}.json`), "utf8"));
// What the voice reads: the same templates as on screen, over the spelling for the voice
const spoken = (content) => ({ ...content, verbs: Object.fromEntries(Object.entries(content.verbs).map(([id, v]) => [id, { ...v, label: v.say ?? v.label }])) });

// The phrases of one verb, in order; `tailOf` is the verb whose «…V?» the either-or question also gives.
function phrasesOf(content, id, next) {
  const verb = content.verbs[id];
  const texts = choiceTexts(content, id);
  const either = eitherText(content, id, next);
  const tail = content.verbs[next].label;
  return [
    { kind: "word", id, text: `${cap(verb.label)}.` },
    ...(verb.command ? [{ kind: "imp", id, text: verb.command }] : []),
    { kind: "either", id, next, text: `${either.slice(0, either.lastIndexOf(tail)).trimEnd()}… ${tail}?` },
    { kind: "q", id, text: texts.question }, { kind: "yes", id, text: texts.yes }, { kind: "no", id, text: texts.no },
  ];
}
export function batches(content) {
  const voice = spoken(content);
  const ids = Object.keys(voice.verbs);
  const out = [];
  for (let i = 0; i < ids.length; i += BATCH) out.push(ids.slice(i, i + BATCH).flatMap((id, k) => phrasesOf(voice, id, ids[(i + k + 1) % ids.length])));
  return out;
}
// The files a phrase is cut into and the text each one holds, as voice.<lang>.json keeps it.
export function clipsOf(phrase) {
  if (phrase.kind !== "either") return [{ name: phrase.kind === "word" ? phrase.id : `${phrase.kind}_${phrase.id}`, text: phrase.text }];
  const [head, tail] = phrase.text.split("… ");
  return [{ name: `orh_${phrase.id}`, text: head }, { name: `ort_${phrase.next}`, text: tail }];
}
// One verb again: its own phrases, and «U or… V?» for its tail (U's own head stays).
function redoBatch(content, id) {
  const voice = spoken(content);
  const ids = Object.keys(voice.verbs);
  const i = ids.indexOf(id);
  if (i < 0) throw new Error(`unknown verb ${id}`);
  const before = ids[(i - 1 + ids.length) % ids.length];
  return [...phrasesOf(voice, id, ids[(i + 1) % ids.length]).map((p) => (p.kind === "either" ? { ...p, only: "head" } : p)),
    { ...phrasesOf(voice, before, id).find((p) => p.kind === "either"), only: "tail" }];
}
const promptOf = (phrases) => phrases.map((p) => p.text).join(PAUSE) + PAUSE.trimEnd();

const ff = (args) => spawnSync("ffmpeg", args, { encoding: "utf8" }).stderr;
const duration = (file) => ff(["-i", file]).match(/Duration: (\d+):(\d+):([\d.]+)/).slice(1).reduce((a, x) => a * 60 + Number(x), 0);
function silences(file, noise, d) {
  const log = ff(["-v", "info", "-i", file, "-af", `silencedetect=noise=${noise}dB:d=${d}`, "-f", "null", "-"]);
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  return [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m, i) => ({ start: Math.max(0, Number(m[1])), end: ends[i] ?? Infinity }));
}
function stretches(file, noise, d) {
  const total = duration(file);
  const out = [];
  let at = 0;
  for (const s of silences(file, noise, d)) { if (s.start > at + 0.1) out.push({ start: at, end: s.start }); at = Math.min(s.end, total); }
  if (total > at + 0.1) out.push({ start: at, end: total });
  return out;
}
const TARGET_MEAN_DB = -15;
function levelOf(file) {
  const log = ff(["-i", file, "-af", "volumedetect", "-f", "null", "-"]);
  return { mean: Number(log.match(/mean_volume: (-?[\d.]+)/)[1]), peak: Number(log.match(/max_volume: (-?[\d.]+)/)[1]) };
}
function cut(src, { start, end }, dest) {
  const encode = ["-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k"];
  const tmp = `${dest}.wav`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", Math.max(0, start - 0.05).toFixed(3), "-to", (end + 0.18).toFixed(3), "-i", src,
    "-af", "afade=t=in:d=0.01,areverse,afade=t=in:d=0.06,areverse", "-ac", "1", tmp]);
  const { mean, peak } = levelOf(tmp);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", tmp, "-af", `volume=${Math.min(TARGET_MEAN_DB - mean, -1 - peak).toFixed(1)}dB`, ...encode, `${dest}.tmp.mp3`]);
  renameSync(`${dest}.tmp.mp3`, dest);
  execFileSync("rm", [tmp]);
}

// Which stretch of sound is which phrase. The voice does not keep the pauses even (0.3 s in Slovenian, 1 s in
// English; the one after «or…» may be as long), so no single threshold works: the sound is split at every gap of
// 60 ms and the pieces are put together so that the gaps between phrases are long and every phrase has the length
// its text should take. The expected pace is the recording's own.
const weight = (text) => 3 + text.replace(/[^\p{L}]/gu, "").length + (text.match(/,/g)?.length ?? 0) * 3;
function align(file, phrases) {
  const units = phrases.flatMap((p) => (p.kind === "either" ? p.text.split("… ").map((text, k) => ({ text, p, side: k ? "tail" : "head" })) : [{ text: p.text, p }]));
  const pieces = stretches(file, -38, 0.06).filter((s) => s.end - s.start > 0.04);
  const n = pieces.length, m = units.length;
  if (n < m) throw new Error(`${n} pieces of sound for ${m} phrases`);
  const pace = pieces.reduce((a, s) => a + s.end - s.start, 0) / units.reduce((a, u) => a + weight(u.text), 0);
  const gap = (k) => (k >= n ? 1 : pieces[k].start - pieces[k - 1].end);
  const cost = Array.from({ length: m + 1 }, () => Array(n + 1).fill(Infinity));
  const from = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  cost[0][0] = 0;
  for (let u = 1; u <= m; u++) for (let k = u; k <= n; k++) for (let a = Math.max(u - 1, k - 8); a < k; a++) {
    if (cost[u - 1][a] === Infinity) continue;
    let sound = 0, inside = 0;
    for (let x = a; x < k; x++) { sound += pieces[x].end - pieces[x].start; if (x > a) inside += Math.max(0, gap(x) - 0.1); }
    const c = cost[u - 1][a] + 2 * Math.log(sound / (pace * weight(units[u - 1].text))) ** 2 + 6 * inside - 2 * Math.min(0.4, gap(k));
    if (c < cost[u][k]) { cost[u][k] = c; from[u][k] = a; }
  }
  const at = [];
  for (let u = m, k = n; u > 0; u--) { const a = from[u][k]; at[u - 1] = { start: pieces[a].start, end: pieces[k - 1].end, before: a ? gap(a) : 1, ratio: 0, inside: Math.max(0, ...Array.from({ length: k - a - 1 }, (_, x) => gap(a + 1 + x))) }; k = a; }
  // The split hears only what is louder than -38 dB and would clip a quiet «сп…» or «…ть»: each phrase grows
  // to the real silence around it (0.11 s and longer: «сп» has a shorter one inside), at most 0.3 s before and 0.35 s after, never past the middle of the gap.
  const quiet = silences(file, -52, 0.11);
  const edges = at.map(({ start, end }) => ({ start, end }));
  at.forEach((x, k) => {
    const before = quiet.filter((q) => q.end <= edges[k].start + 0.02).at(-1)?.end ?? 0;
    const after = quiet.find((q) => q.start >= edges[k].end - 0.02)?.start ?? Infinity;
    x.start = Math.max(0, before, edges[k].start - 0.3, k ? (edges[k - 1].end + edges[k].start) / 2 : 0);
    x.end = Math.min(after, edges[k].end + 0.35, k < m - 1 ? (edges[k].end + edges[k + 1].start) / 2 : Infinity);
  });
  if (process.env.TAIL) {
    const [text, second] = process.env.TAIL.split("=");
    const k = units.findIndex((u) => u.side === "tail" && u.text === text);
    if (k < 0) throw new Error(`no tail «${text}»`);
    at[k - 1].end = Number(second); at[k].start = Number(second);
  }
  const doubts = [];
  units.forEach((u, k) => {
    at[k].ratio = (at[k].end - at[k].start) / (pace * weight(u.text));
    if (at[k].ratio < 0.45 || at[k].ratio > 2.2 || at[k].inside > 0.5 || at[k].before < 0.08) doubts.push(`«${u.text}» ${at[k].start.toFixed(2)}-${at[k].end.toFixed(2)} x${at[k].ratio.toFixed(2)} gap ${at[k].before.toFixed(2)} inside ${at[k].inside.toFixed(2)}`);
    u.p = Object.assign(u.p, u.side ? { [u.side]: at[k] } : { at: at[k] });
  });
  if (process.env.SHOW) units.forEach((u, k) => console.log(`${at[k].start.toFixed(2)}-${at[k].end.toFixed(2)} x${at[k].ratio.toFixed(2)} gap ${at[k].before.toFixed(2)} «${u.text}»`));
  if (doubts.length) console.log(`  look: ${doubts.join("; ")}`);
  return phrases;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, lang, which, mp3] = process.argv.slice(2);
  const content = loadContent(lang);
  const audio = join(DIR, "audio", lang);
  if (cmd === "prompts") console.log(JSON.stringify(batches(content).map(promptOf), null, 1));
  else if (cmd === "redo-prompt") console.log(promptOf(redoBatch(content, which)));
  else if (cmd === "cut" || cmd === "redo") {
    const aligned = align(mp3, cmd === "cut" ? batches(content)[Number(which)] : redoBatch(content, which));
    mkdirSync(audio, { recursive: true });
    const logFile = join(DIR, `voice.${lang}.json`);
    const log = existsSync(logFile) ? JSON.parse(readFileSync(logFile, "utf8")) : {};
    const save = (name, text, at) => { cut(mp3, at, join(audio, `${name}.mp3`)); log[name] = text; };
    for (const p of aligned) {
      const [first, tail] = clipsOf(p);
      if (p.only !== "tail") save(first.name, first.text, p.head ?? p.at);
      if (tail && p.only !== "head") save(tail.name, tail.text, p.tail);
    }
    writeFileSync(logFile, `${JSON.stringify(Object.fromEntries(Object.entries(log).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
    console.log(`ok ${lang} ${which}: ${aligned.length} phrases`);
  } else if (cmd === "check") {
    const names = Object.entries(content.verbs).flatMap(([id, v]) => [id, ...(v.command ? [`imp_${id}`] : []), ...["orh", "ort", "q", "yes", "no"].map((k) => `${k}_${id}`)]);
    const bad = names.filter((n) => !existsSync(join(audio, `${n}.mp3`)));
    for (const n of names.filter((x) => !bad.includes(x))) {
      const f = join(audio, `${n}.mp3`);
      const seconds = duration(f) - 0.23;
      const { mean } = levelOf(f);
      if (seconds < 0.25 || seconds > 2.6 || mean < -21) bad.push(`${n} ${seconds.toFixed(2)}s ${mean}dB`);
    }
    console.log(`${lang}: ${names.length} clips, to look at: ${bad.join(", ") || "none"}`);
  } else throw new Error("usage: see the top of the file");
}
