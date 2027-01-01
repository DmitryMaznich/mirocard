// Data for the proofreading page (public/review.html): what one reader of one language sees about one topic.
//   node scripts/build-translation-review.mjs verbs_v2
// Out: backend/generated/reviews/<topic>.<lang>.json (texts) and public/review/<topic>/ (small pictures, <lang>/*.mp3).
// Every item carries `rev`, a hash of what it shows: an answer given to an older text does not count for a new one.
// `soundRev` does the same for the recordings: after a new recording «Correct» has to be given again, a corrected text stays.
// docs/localization/proofreading.md
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { choiceTexts, eitherText } from "../src/topics/renderers/flashcards/choiceTexts.js";
import { batches, clipsOf } from "../tools/verbs_v2/record-language.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TITLES = { verbs_v2: { ru: "Глаголы", sl: "Glagoli", uk: "Дієслова", en: "Verbs" } };
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const rev = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 10);

// The recordings of a verb, in the order they are listened to. A recording of an older text is left out.
const KEYS = { word: "word", imp: "command", either: "either", q: "question", yes: "yes", no: "no" };
const audioDir = (language) => join(ROOT, "tools/verbs_v2/audio", language);
function verbSounds(content) {
  const logFile = join(ROOT, `tools/verbs_v2/voice.${content.language}.json`);
  const recorded = existsSync(logFile) ? readJson(logFile) : {};
  const out = {};
  for (const phrase of batches(content).flat()) {
    const clips = clipsOf(phrase);
    if (clips.some((c) => recorded[c.name] !== c.text)) continue;
    const verb = content.verbs[phrase.id];
    const texts = choiceTexts(content, phrase.id);
    const text = { word: verb.label, imp: verb.command, either: phrase.next && eitherText(content, phrase.id, phrase.next), q: texts.question, yes: texts.yes, no: texts.no }[phrase.kind];
    const files = clips.map((c) => `${c.name}.mp3?v=${createHash("sha256").update(readFileSync(join(audioDir(content.language), `${c.name}.mp3`))).digest("hex").slice(0, 8)}`);
    (out[phrase.id] ??= []).push({ key: KEYS[phrase.kind], text, files });
  }
  return out;
}

export function verbsReview(deck, content) {
  const sounds = verbSounds(content);
  const concepts = new Map();
  for (const card of deck.cards) {
    if (!concepts.has(card.conceptId)) concepts.set(card.conceptId, []);
    concepts.get(card.conceptId).push(card);
  }
  const items = [...concepts].map(([id, cards]) => {
    const verb = content.verbs[id];
    if (!verb) throw new Error(`${content.language}: no text for ${id}`);
    const main = cards.find((card) => card.primary) ?? cards[0];
    const texts = choiceTexts(content, id);
    const item = {
      id,
      source: { label: main.label, ...(main.imperative && { command: main.imperative }) },
      fields: { label: verb.label, ...(verb.command && { command: verb.command }) },
      phrases: [texts.question, texts.yes, texts.no],
      pictures: cards.map((card) => ({ id: card.id, out: verb.excludePictures?.includes(card.id) ?? false })),
      ...(verb.note && { note: verb.note }),
    };
    return { ...item, rev: rev(item), ...(sounds[id] && { sounds: sounds[id], soundRev: rev(sounds[id]) }) };
  });
  const sourceScreen = { yes: "ДА", no: "НЕТ", show: "Покажи: ест", findAll: "Найди все: ест", found: "Найдено 1 из 2", whatDoing: "Что делает?", tapToContinue: "Нажми, чтобы продолжить" };
  const sample = Object.values(content.verbs)[0].label;
  for (const [key, text] of Object.entries(content.screen)) {
    const item = { id: `screen_${key}`, source: { label: sourceScreen[key] }, fields: { label: text.replace("{b}", sample).replace("{n}", "1").replace("{total}", "2") }, phrases: [], pictures: [] };
    items.push({ ...item, rev: rev(item) });
  }
  return items;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const topic = process.argv[2];
  if (topic !== "verbs_v2") throw new Error("usage: build-translation-review.mjs verbs_v2");
  const deck = readJson(join(ROOT, `tools/${topic}/deck.json`));
  const dir = join(ROOT, `tools/${topic}/content`);
  const out = join(ROOT, "backend/generated/reviews");
  const pictures = join(ROOT, `public/review/${topic}`);
  mkdirSync(out, { recursive: true });
  mkdirSync(pictures, { recursive: true });
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
    const content = readJson(join(dir, file));
    const items = verbsReview(deck, content);
    writeFileSync(join(out, `${topic}.${basename(file)}`), `${JSON.stringify({ topic, language: content.language, title: TITLES[topic], items }, null, 1)}\n`);
    mkdirSync(join(pictures, content.language), { recursive: true });
    for (const name of new Set(items.flatMap((i) => i.sounds ?? []).flatMap((s) => s.files).map((f) => f.split("?")[0]))) copyFileSync(join(audioDir(content.language), name), join(pictures, content.language, name));
    console.log(`${topic} ${content.language}: ${items.length} items`);
  }
  for (const card of deck.cards) {
    const target = join(pictures, `${card.id}.webp`);
    if (!existsSync(target)) execFileSync("ffmpeg", ["-v", "error", "-i", join(ROOT, `tools/${topic}`, card.image), "-vf", "scale=240:240:force_original_aspect_ratio=decrease", "-quality", "62", target]);
  }
}
