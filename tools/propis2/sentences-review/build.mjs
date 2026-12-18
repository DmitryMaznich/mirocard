// The review page for the dictation's sentences (owner, 2026-12-18): every sentence of the 30 recorded texts with its own clip, a verdict
// per sentence and the whole word list. Builds a folder to publish as an artifact: node tools/propis2/sentences-review/build.mjs <out-dir>
import fs from "node:fs";
import path from "node:path";
import { splitIntoSentences, textSentenceDictationKey } from "../../../src/handwriting/dictationAudio.js";

const out = process.argv[2];
if (!out) throw new Error("usage: build.mjs <out-dir>");
const root = path.resolve(import.meta.dirname, "../../..");
const topic = JSON.parse(fs.readFileSync(path.join(root, "tools/propis2/topic.json"), "utf8"));
const audioDir = path.join(root, "public/audio/propis-dictation");
const recorded = new Set(topic.words.map((w) => w.word.toLowerCase()));
const PREP = new Set("в во на у с со к ко по за из от до под над о об обо про без для через перед при".split(" "));
const CONTEXT = /^(он|она|оно|они|его|её|их|ему|ей|им|там|тут|туда|потом|тогда|это|эта|этот|эти|все|всё)$/i;

fs.mkdirSync(path.join(out, "audio"), { recursive: true });
const sentences = [];
for (const t of topic.texts) {
  splitIntoSentences(t.text).forEach((s, i) => {
    const key = textSentenceDictationKey(t, i);
    fs.copyFileSync(path.join(audioDir, `${key}.mp3`), path.join(out, "audio", `${key}.mp3`));
    const words = s.replace(/[.,!?…:;—«»"]/g, " ").split(/\s+/).filter(Boolean);
    sentences.push({
      id: key.replace(/^text_/, ""), text: t.id, n: i + 1, s, audio: `audio/${key}.mp3`,
      len: words.length,
      prep: words.some((w) => PREP.has(w.toLowerCase())),
      name: words.slice(1).some((w) => /^[А-ЯЁ]/.test(w)),
      sign: s.trim().slice(-1),
      comma: s.includes(","),
      context: CONTEXT.test(words[0] ?? ""),
      words: words.map((w) => w.toLowerCase()),
    });
  });
}
// New sentences and their new word clips, staged in this folder until the sentence level is built (owner, 2026-12-18: names)
const extra = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "extra.json"), "utf8"));
const NEW_WORDS = new Set(extra.words.map((w) => w.w));
for (const e of extra.sentences) {
  fs.copyFileSync(path.join(import.meta.dirname, "audio", e.audio), path.join(out, "audio", e.audio));
  const words = e.s.replace(/[.,!?…:;—«»"]/g, " ").split(/\s+/).filter(Boolean);
  sentences.push({
    id: e.id, text: "new", n: 0, s: e.s, audio: `audio/${e.audio}`, isNew: true,
    len: words.length, prep: words.some((w) => PREP.has(w.toLowerCase())), name: true,
    sign: e.s.trim().slice(-1), comma: e.s.includes(","), context: false, words: words.map((w) => w.toLowerCase()),
  });
}
for (const e of extra.words) {
  fs.copyFileSync(path.join(import.meta.dirname, "audio", e.audio), path.join(out, "audio", e.audio));
  sentences.push({ id: e.audio.replace(/\.mp3$/, ""), text: "new", n: 0, s: `${e.w} — слово отдельно`, audio: `audio/${e.audio}`, isNew: true, isWord: true, len: 1, words: [] });
}
const counts = new Map();
for (const s of sentences) for (const w of s.words) counts.set(w, (counts.get(w) ?? 0) + 1);
const words = [...counts].sort((a, b) => a[0].localeCompare(b[0], "ru")).map(([w, n]) => ({ w, n, rec: recorded.has(w) || NEW_WORDS.has(w) }));
const data = JSON.stringify({ sentences, words }).replace(/</g, "\\u003c");
const html = fs.readFileSync(path.join(import.meta.dirname, "page.html"), "utf8").replace("/*DATA*/null", data);
fs.writeFileSync(path.join(out, "index.html"), html);
console.log(`${sentences.length} sentences, ${words.length} words (${words.filter((w) => w.rec).length} recorded) → ${out}`);
