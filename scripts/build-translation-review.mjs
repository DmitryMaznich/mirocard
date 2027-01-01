// Data for the proofreading page (public/review.html): what one reader of one language sees about one topic.
//   node scripts/build-translation-review.mjs verbs_v2
// Out: backend/generated/reviews/<topic>.<lang>.json (texts) and public/review/<topic>/*.webp (small pictures).
// Every item carries `rev`, a hash of what it shows: an answer given to an older text does not count for a new one.
// docs/localization/proofreading.md
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { choiceTexts } from "../src/topics/renderers/flashcards/choiceTexts.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TITLES = { verbs_v2: { ru: "Глаголы", sl: "Glagoli", uk: "Дієслова", en: "Verbs" } };
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const rev = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 10);

export function verbsReview(deck, content) {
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
    return { ...item, rev: rev(item) };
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
    console.log(`${topic} ${content.language}: ${items.length} items`);
  }
  for (const card of deck.cards) {
    const target = join(pictures, `${card.id}.webp`);
    if (!existsSync(target)) execFileSync("ffmpeg", ["-v", "error", "-i", join(ROOT, `tools/${topic}`, card.image), "-vf", "scale=240:240:force_original_aspect_ratio=decrease", "-quality", "62", target]);
  }
}
