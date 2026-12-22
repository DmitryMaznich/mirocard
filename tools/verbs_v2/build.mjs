import JSZip from "jszip";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const deck = JSON.parse(readFileSync(join(dir, "deck.json"), "utf8"));
const zip = new JSZip();

zip.file("deck.json", readFileSync(join(dir, "deck.json")));
zip.file("generation-report.json", readFileSync(join(dir, "generation-report.json")));

// Only files the deck references ship: retired cards keep their source images
// in media/ (see docs/verbs-methodology-review.md) but stay out of the ZIP.
const files = new Set();
for (const card of deck.cards) {
  if (card.image) files.add(card.image);
  for (const path of Object.values(card.audio ?? {})) files.add(path);
  for (const path of Object.values(card.promptAudio ?? {})) files.add(path);
  for (const path of Object.values(card.imperativeAudio ?? {})) files.add(path);
}
// Modes with choicePhrases (Выбери слово ×2, Да / Нет) play recorded phrases the
// engine names by concept id (engine.js `phrase`): orh_ «X или…», ort_ «…Y?»,
// q_ «X?», yes_ «Да, X!», no_ «Нет, не X.» — docs/verbs-choice-modes.md.
if (deck.modes.some((mode) => mode.choicePhrases && !mode.retired)) {
  const concepts = new Set(deck.cards.filter((card) => card.conceptId).map((card) => card.conceptId));
  for (const id of concepts) {
    for (const kind of ["orh", "ort", "q", "yes", "no"]) files.add(`audio/${kind}_${id}.mp3`);
  }
}
for (const file of [...files].sort()) {
  const source = join(dir, file);
  if (!existsSync(source)) throw new Error(`Missing ${file}`);
  zip.file(file, readFileSync(source));
}

const output = join(dir, "verbs_v2.zip");
writeFileSync(output, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`Built ${output} (${files.size} media files)`);
