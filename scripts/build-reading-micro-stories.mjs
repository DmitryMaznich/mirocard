import { access, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import JSZip from "jszip";
import sharp from "sharp";
import { applyReleaseTopicCopy, RELEASE_TOPIC_COPY } from "../src/topics/releaseTopicCopy.js";

const version = "2.3.0";
const appVersion = JSON.parse(await readFile("package.json", "utf8")).version;
const source = JSON.parse(await readFile("content/reading_short_stories/micro/stories.json", "utf8"));
const illustrationTemplate = JSON.parse(await readFile("docs/design/reading-sheet-illustrations.template.json", "utf8"));
function frameCrop(width, height, spec) {
  const inset = illustrationTemplate.source_edge_inset;
  const side = Math.min(width, height) * (1 - 2 * inset);
  const left = Math.max(width * inset, Math.min(width * spec.focus[0] - side / 2, width * (1 - inset) - side));
  const top = Math.max(height * inset, Math.min(height * spec.focus[1] - side / 2, height * (1 - inset) - side));
  const crop = { left: left / width, top: top / height, width: side / width, height: side / height };
  const [x1, y1, x2, y2] = spec.protected_bounds;
  if (crop.left > x1 || crop.top > y1 || crop.left + crop.width < x2 || crop.top + crop.height < y2) {
    throw new Error("Square crop removes meaningful content: recompose the illustration instead.");
  }
  return crop;
}
const stripSyllables = (value) => value.replace(/(\p{L})-(?=\p{L})/gu, "$1");
// Base editions live in test-fixtures/decks (outside the Docker image).
// Preserve the previous edition, its illustrations and per-story stable ids.
const zip = await JSZip.loadAsync(await readFile("test-fixtures/decks/reading_short_stories_v1.6.4.zip"));
const previous = JSON.parse(await zip.file("topic.json").async("string"));
const legacyQuestions = await zip.file("questions.txt").async("string");
const previousMicroZip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.2.2.zip"));
const previousMicroManifest = JSON.parse(await previousMicroZip.file("topic.json").async("string"));
// `?` plain search, `??` comprehension (answer still tapped in the text),
// `*` unscored talking point for the adult — see storyQuiz.js.
const microQuestions = source.map((story) => `# ${story.title}\n\n${[
  ...story.questions.map(({ kind, prompt, targets }) => `${kind === "gist" ? "??" : "?"} ${prompt}\n${targets.map((target) => `+ ${target}`).join("\n")}`),
  ...(story.discussion ? [`* ${story.discussion.prompt}`] : []),
].join("\n\n")}`).join("\n\n");
const previousMicroTexts = new Map(previousMicroManifest.texts.map((text) => [text.id, text]));
const exists = (file) => access(file).then(() => true, () => false);
const microStories = [];

for (const story of source) {
  const illustration = illustrationTemplate.stories[story.id] ?? {};
  const input = `scripts/assets/reading_short_stories/micro/${illustration.source ?? `${story.id}.png`}`;
  const images = [];
  if (story.frameFiles) {
    if (story.frameFiles.length !== story.frames.length) throw new Error(`Frame mismatch for ${story.id}`);
    for (const [index, frameFile] of story.frameFiles.entries()) {
      const file = `media/micro/${frameFile}`;
      zip.file(file, await readFile(`content/reading_short_stories/micro/frames/${frameFile}`));
      images.push({ file, alt: story.frames[index] });
    }
  } else if (!await exists(input)) {
    // The source diptychs are kept outside git. Without them, carry the
    // published frames (and their crops) over from the previous edition.
    const previousImages = previousMicroTexts.get(story.id)?.images;
    if (previousImages?.length !== 2) throw new Error(`No source illustration or previous frames for ${story.id}`);
    for (const [index, image] of previousImages.entries()) {
      zip.file(image.file, await previousMicroZip.file(image.file).async("nodebuffer"));
      images.push({ ...image, alt: story.frames[index] });
    }
  }
  const { width, height } = images.length ? { width: 0, height: 0 } : await sharp(input).metadata();
  const half = Math.floor(width / 2);
  for (let index = 0; index < 2 && images.length < 2; index += 1) {
    const file = `media/micro/${story.id}_${index + 1}.webp`;
    const buffer = await sharp(input)
      .extract({ left: index * half, top: 0, width: half, height })
      .resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 }).toBuffer();
    zip.file(file, buffer);
    const frameSpec = illustration.frames?.[index] ?? (story.id === "micro_ball" ? illustrationTemplate.frames[index] : illustrationTemplate.default_frame);
    images.push({ file, alt: story.frames[index], crop: frameCrop(half, height, frameSpec) });
  }
  // The original pair still serves quizzes and word forms. Reuse those
  // files and their framing when they also illustrate a sentence.
  const sentenceImages = [];
  if (new Set(story.originalFrameLines).size !== images.length || !story.originalFrameLines.every(n => Number.isInteger(n) && n > 0 && n <= story.lines.length)) {
    throw new Error(`Invalid original frame mapping for ${story.id}`);
  }
  for (const [index, syllables] of story.lines.entries()) {
    const number = index + 1;
    const original = story.originalFrameLines.indexOf(number);
    const alt = stripSyllables(syllables);
    if (original >= 0) {
      sentenceImages.push({ ...images[original], alt });
      continue;
    }
    const filename = `${story.id}_line_${number}.webp`;
    const file = `media/micro/${filename}`;
    const bytes = await readFile(`content/reading_short_stories/micro/frames/${filename}`);
    const { width, height } = await sharp(bytes).metadata();
    if (width !== height || width < 480) throw new Error(`Invalid frame: ${file}`);
    zip.file(file, bytes);
    sentenceImages.push({ file, alt });
  }
  microStories.push({
    sentenceImages,
    id: story.id, kind: "story", title: { ru: story.title },
    storyStage: "micro", level: 1, microLevel: story.level, character: story.character,
    sentenceLayout: true, minimumFindQuestions: 5,
    illustrationSupport: "on_request", image: images[0].file, images,
    lines: story.lines.map((syllableText, index) => ({ id: `l${index + 1}`, text: stripSyllables(syllableText), syllableText })),
    ...(story.discussion ? { discussionPrompt: story.discussion.prompt, discussionAnswer: story.discussion.answer } : {}),
  });
}

const stageParam = {
  type: "enum", label: { ru: "Ступень" }, values: ["micro", "extended"],
  labels: { ru: { micro: "1. Микрорассказы: 4–5 предложений", extended: "Прежние рассказы: подлиннее" } }, default: "micro",
};
const microSelection = {
  type: "enum_multi", label: { ru: "Микрорассказы" },
  values: source.map((story) => story.id),
  labels: { ru: Object.fromEntries(source.map((story) => [story.id, story.title])) },
  default: [], showWhen: { storyStage: "micro" },
};
const questionSetParam = {
  type: "enum", label: { ru: "Вопросы" }, values: ["find_gist", "find"],
  labels: { ru: { find_gist: "На поиск и на понимание", find: "Только на поиск в тексте" } },
  default: "find_gist", showWhen: { storyStage: "micro" },
};
const modes = previous.modes.map((mode) => ({
  ...mode,
  ...(mode.id === "story_quiz" ? { retired: true } : {}),
  ...(mode.id === "read_stories" ? { ui: { ...mode.ui, title: { ru: "Короткие рассказы" } } } : {}),
  params: {
  storyStage: stageParam,
  selectedMicroStories: microSelection,
  questionSet: questionSetParam,
  ...mode.params,
  selectedStories: { ...mode.params.selectedStories, showWhen: { storyStage: "extended" } },
} }));
modes.push({
  id: "story_forms", type: "story_forms", evaluation: "auto", learning: true, loop: true, reshuffleOnLoop: true,
  paramsScope: "mode",
  ui: {
    title: { ru: "Тренировка окончаний" },
    instruction: { ru: "Выбери правильное слово" },
    icon: "media/icons/reading_read.svg",
  },
  params: {
    formsSkill: {
      type: "enum", label: { ru: "Что тренируем" }, default: "mixed",
      values: ["mixed", "case", "verbs", "numeral", "adjective", "possessive"],
      labels: { ru: { mixed: "Всё вместе", case: "Падежи", verbs: "Глаголы", numeral: "Числительные", adjective: "Прилагательные", possessive: "Местоимения" } },
    },
    formsAnswer: {
      type: "enum", label: { ru: "Что выбираем" }, default: "word",
      values: ["word", "ending"], labels: { ru: { word: "Целое слово", ending: "Окончание" } },
    },
  },
});
const agreementZip = await JSZip.loadAsync(await readFile("public/decks/word_agreement_ru_v1.8.8.zip"));
const agreement = JSON.parse(await agreementZip.file("topic.json").async("string"));
const cards = [];
for (const original of agreement.cards) {
  if (original.skill === "prepositions") continue;
  const { id, label, sentence, context, answer, audio } = original;
  const phrase = [context, sentence.replace("{blank}", answer)].filter(Boolean).join(" ");
  if (phrase !== label || !agreementZip.file(audio)) throw new Error("Invalid recording " + id);
  zip.file(audio, await agreementZip.file(audio).async("nodebuffer"));
  cards.push({ ...original, conceptId: id, label: { ru: label }, practice: "agreement" });
}
if (new Set(cards.map(card => card.id)).size !== 220) throw new Error("Incomplete forms deck");
const questions = `${microQuestions}\n\n${legacyQuestions.trim()}\n`;
// Keep the verse activity and its illustrations when rebuilding the story collection.
const verseIndex = previousMicroManifest.modes.findIndex(mode => mode.id === "verses");
if (verseIndex < 0) throw new Error("Missing verse activity");
modes.splice(verseIndex, 0, previousMicroManifest.modes[verseIndex]);
for (const file of previousMicroZip.file(/^media\/verse_/)) {
  zip.file(file.name, await file.async("nodebuffer"));
}
modes[verseIndex].ui.instruction = "Читаем, досказываем слова и собираем строки";
const verses = JSON.parse(await readFile("src/topics/renderers/reading/verses.json", "utf8"));
for (const {image} of verses) {
  if (!zip.file(image)) zip.file(image, await readFile("src/topics/renderers/reading/" + image));
}
const manifest = applyReleaseTopicCopy({
  ...previous,
  meta: {
    ...previous.meta, title: { ru: "Чтение", en: "Reading" }, version, minAppVersion: appVersion, defaultStoryStage: "micro",
    conceptCount: microStories.length + previous.texts.length,
    sessionConfig: { ...previous.meta.sessionConfig, maxSize: microStories.length + previous.texts.length },
    description: {
      ru: RELEASE_TOPIC_COPY.reading_short_stories.about.description,
      en: "Practice reading, reading comprehension and word agreement.",
    },
  },
  modes,
  cards,
  texts: [...microStories, ...previous.texts.map((story) => ({ ...story, storyStage: "extended", level: 2 }))],
  storyQuiz: { ...previous.storyQuiz, defaultText: questions, previousDefaultTexts: [...new Set([...(previousMicroManifest.storyQuiz.previousDefaultTexts ?? []), previousMicroManifest.storyQuiz.defaultText])] },
});
manifest.meta.copyHash = createHash("sha256").update(JSON.stringify(RELEASE_TOPIC_COPY.reading_short_stories)).digest("hex").slice(0, 16);
zip.file("topic.json", `${JSON.stringify(manifest, null, 2)}\n`);
zip.file("questions.txt", questions);
zip.file("micro-sources.json", JSON.stringify({
  text: "Original educational drafts prepared for this project; see content/reading_short_stories/micro/stories.json.",
  illustrations: "Generated for this project with OpenAI image_gen. Five diptychs revised on 2026-11-03: cat water, puddle, watering can, kitten, ball throwing. Pencil story corrected on 2026-11-04: house drawing in both scenes is upright from Petya's viewpoint. Additional sentence frames generated from the original pair for each story. No third-party storybook illustrations used.",
  sourceNotes: "Separate character reference, prompts and original two-panel images are retained in scripts/assets/reading_short_stories/micro/.",
}, null, 2));
const filename = `reading_short_stories_v${version}.zip`;
await writeFile(`public/decks/${filename}`, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } }));
await writeFile("content/reading_short_stories/micro/questions.txt", `${microQuestions}\n`);
const catalogPath = "public/decks/catalog.json";
const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
const entry = catalog.decks.find((deck) => deck.id === previous.meta.id);
Object.assign(entry, { title: manifest.meta.title, version, url: `./decks/${filename}`, description: manifest.meta.description });
await writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
// Update only this topic: the inventory can also contain other in-progress work.
const inventoryPath = "backend/generated/topic-inventory.json";
const inventory = JSON.parse(await readFile(inventoryPath, "utf8"));
const inventoryEntry = inventory.topics.find((item) => item.id === manifest.meta.id);
if (inventoryEntry) {
  inventoryEntry.title = manifest.meta.title;
  inventoryEntry.version = version;
  inventoryEntry.sources = inventoryEntry.sources.map((file) => file.startsWith("public/decks/reading_short_stories_v") ? `public/decks/${filename}` : file);
  inventoryEntry.catalogEntry = entry;
  inventoryEntry.bundle = {
    ...inventoryEntry.bundle, version, url: entry.url, title: manifest.meta.title,
    description: manifest.meta.about.description, renderer: "reading",
    modes: manifest.modes.length, cards: manifest.cards.length,
  };
  await writeFile(inventoryPath, `${JSON.stringify(inventory, null, 2)}\n`);
}
const countKind = (kind) => source.reduce((n, s) => n + s.questions.filter((q) => q.kind === kind).length, 0);
console.log(`Built ${filename}: ${microStories.length} micro-stories, ${cards.length} word-form cards, ${countKind("find")} search + ${countKind("gist")} comprehension questions + ${source.filter((s) => s.discussion).length} talking points; ${previous.texts.length} previous stories retained.`);
