import JSZip from "jszip";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { buildLatinKits } from "./lib/propis2-latin-kits.mjs";
import { applyVariant, variantKits } from "./lib/propis2-variant.mjs";
import { simplifyGlyphs } from "./lib/simplify-path.mjs";

// `propis2` deck: topic.json + glyph data merged from the shared tools/handwriting/cyrillic sources
// (wide.json, elements.json), exactly as build-propis-deck.mjs does for `propis` («Прописи старые»). No renderer bundle:
// like `propis`, the renderer lives in the app (src/topics/renderers/propis2).
//
// `--variant <id>` builds a VARIANT deck instead (docs/propis2-variants.md): the same topic with the data of
// tools/propis2/variants/<id>/variant.json laid over it — its own id, title, alphabet, modes, dictation words/texts and the glyphs
// that differ (replacing the base glyph of the same label). Same renderer, no code of its own.
//
// The `propis2` deck carries its writing languages (docs/propis2-languages.md, since v0.6.0): tools/propis2/languages.json lists them,
// each its alphabet, writing, papers, cover words, letters and ready notebooks (taken from a variant.json with `from`). A notebook
// remembers its language (src/topics/renderers/propis2/languages.js). The variant decks (`--variant`) carry one alphabet, no languages.
const TOPIC_PATH = "tools/propis2/topic.json";
const ELEMENTS_PATH = "tools/handwriting/cyrillic/elements.json";
const WIDE_PATH = "tools/handwriting/cyrillic/wide.json";
// «части букв» from the owner's sheet (tools/propis2/parts/README.md): element glyphs of propis2 only, appended after the shared ones
const PARTS_PATH = "tools/propis2/parts_elements.json";
const RHYTHM_PATH = "tools/propis2/rhythm_elements.json";
// stable numbers of the elements (tools/propis2/element_numbers.json): the badge on a tile of the element list and the field code {эN}
const NUMBERS_PATH = "tools/propis2/element_numbers.json";
const CATALOG_PATH = "public/decks/catalog.json";

const variantId = (() => {
  const i = process.argv.indexOf("--variant");
  return i === -1 ? null : process.argv[i + 1];
})();
if (variantId !== null && !/^[a-z]+$/.test(variantId ?? "")) throw new Error("--variant needs an id (tools/propis2/variants/<id>)");
const LANGUAGES_PATH = variantId ? null : "tools/propis2/languages.json";
// `--latin` built «Прописи: латиница» (id `propis2_lang`, tools/propis2/latin.json), the try-out of ONE «Прописи» with every alphabet and
// «Мои языки» (owner, 2026-11-16). Since `propis2` 0.8.0 (2026-11-24, owner: «заменить тему Прописи») the ordinary build IS that deck:
// every language of languages.json (the Latin ones too), «Мои языки», the dictation for those who have Russian; `propis2_lang` is
// archived (catalog status `archived`: keeps installed copies hidden — never delete the entry). Draft languages stay out unless
// `publishDraft`; `--drafts --out <file.zip>` builds a try-out copy WITH them, written only to that file — public/decks and the catalog
// are not touched.
const latin = process.argv.includes("--latin");
const drafts = process.argv.includes("--drafts");
const OUT = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null;
if (drafts && !OUT) throw new Error("--drafts builds a try-out copy: give it --out <file.zip> (never public/decks)");
if (latin) throw new Error("--latin: «Прописи: латиница» (propis2_lang) is archived since propis2 0.8.0 — the ordinary build carries every language");
const VARIANT_PATH = variantId && `tools/propis2/variants/${variantId}/variant.json`;
const variant = variantId ? JSON.parse(readFileSync(VARIANT_PATH, "utf-8")) : null;

const topic = JSON.parse(readFileSync(TOPIC_PATH, "utf-8"));
const DROPPED = new Set(JSON.parse(readFileSync("tools/propis2/dropped_elements.json", "utf-8")).ids);
if (existsSync(ELEMENTS_PATH)) topic.elements = JSON.parse(readFileSync(ELEMENTS_PATH, "utf-8")).elements.filter((el) => !DROPPED.has(el.id));
if (existsSync(WIDE_PATH)) {
  const wideData = JSON.parse(readFileSync(WIDE_PATH, "utf-8"));
  topic.wide = wideData.glyphs;
  topic.wideSheets = wideData.sheets ?? {};
  topic.wideElementRepeat = wideData.elementRepeat ?? {};
  if (existsSync(PARTS_PATH)) topic.wide = [...topic.wide, ...JSON.parse(readFileSync(PARTS_PATH, "utf-8")).glyphs];
  // «Ритм» (owner, 2026-11-21): continuous rhythm patterns, tools/propis2/rhythm/build.py
  if (existsSync(RHYTHM_PATH)) topic.wide = [...topic.wide, ...JSON.parse(readFileSync(RHYTHM_PATH, "utf-8")).glyphs];
}
// the ELEMENTS of the copybook letters and the pen's way over them (docs/propis2-letter-parts.md): tools/handwriting/cyrillic/letter_elements.json
// goes onto each letter as `trajectory` (src/handwriting/letterParts.js: the parts a row of one letter writes are its elements). A letter is
// found by its label or an alias (п: the glyph п1). Composed letters (ш ы) have no line of their own: their entry has no strokes, nothing to add.
const ELEMENTS_OF_LETTERS = "tools/handwriting/cyrillic/letter_elements.json";
if (existsSync(ELEMENTS_OF_LETTERS) && Array.isArray(topic.wide)) {
  const marks = JSON.parse(readFileSync(ELEMENTS_OF_LETTERS, "utf-8")).letters;
  let n = 0;
  for (const [ch, m] of Object.entries(marks)) {
    if (!m.strokes || m.composed) continue;
    const g = topic.wide.find((x) => x.label === ch) ?? topic.wide.find((x) => x.aliases?.includes(ch));
    if (!g || g.compose) continue;
    g.trajectory = { strokes: m.strokes };
    n += 1;
  }
  console.log(`✓ elements of ${n} copybook letters (letter_elements.json)`);
}
if (existsSync(NUMBERS_PATH)) {
  const nd = JSON.parse(readFileSync(NUMBERS_PATH, "utf-8"));
  topic.elementNumbers = nd.numbers;
  topic.elementGroups = nd.groups ?? [];
  topic.elementRetired = nd.retired ?? {};
}
// variant.json `simplifyGlyphs` (a tolerance, glyph units): the variant's own letters traced too densely are refitted with fewer
// Bézier segments (scripts/lib/simplify-path.mjs); the traced source in variant.json stays as it is
if (variant?.simplifyGlyphs) {
  const r = simplifyGlyphs(variant.glyphs ?? [], variant.simplifyGlyphs);
  variant.glyphs = r.glyphs;
  console.log(`✓ glyph paths simplified (tolerance ${variant.simplifyGlyphs}): ${r.before} -> ${r.after} numbers, worst deviation ${r.worst.dev.toFixed(3)} (${r.worst.label})`);
}
if (variant) applyVariant(topic, variant);
const langSpec = LANGUAGES_PATH ? JSON.parse(readFileSync(LANGUAGES_PATH, "utf-8")) : null;
if (langSpec) {
  // (the dictation stays: Russian only — its words, texts and recordings are Russian; engine.js makes it in the deck's first language)
  const baseKits = JSON.parse(readFileSync("src/topics/renderers/propis2/kits.json", "utf-8")).kits;
  // (`publishDraft: true`: a draft language that goes out all the same, marked «черновик» in the language picker — the Slovenian one
  // since the Latin deck 0.10.0, owner, 2026-11-14: «сразу в латиницу для всех»)
  // «Прописи: латиница» is the try-out of ONE «Прописи» with every alphabet and «Мои языки» (owner, 2026-11-16: «откатать слияние на
  // теме Прописи латиница, если всё ок — соберём всё в главную тему»): it takes every language, the Cyrillic ones too
  const inDeck = (l) => drafts || l.status !== "draft" || l.publishDraft;
  const skipped = langSpec.languages.filter((l) => !inDeck(l)).map((l) => l.id);
  if (skipped.length) console.log(`  (languages left out of this deck: ${skipped.join(", ")})`);
  topic.languages = langSpec.languages.filter(inDeck).map((spec) => {
    const { from, glyphsFrom, deck: _deck, kitsFile, elementSetFile, ...lang } = spec;
    // a language's own ready notebooks from their content list (`kitsFile`, the Latin series: scripts/lib/propis2-latin-kits.mjs)
    if (kitsFile) lang.kits = buildLatinKits(JSON.parse(readFileSync(kitsFile, "utf-8")));
    if (from) {
      const v = JSON.parse(readFileSync(from, "utf-8"));
      const glyphs = v.simplifyGlyphs ? simplifyGlyphs(v.glyphs ?? [], v.simplifyGlyphs).glyphs : v.glyphs ?? [];
      const { alphabet, script, papers, coverWords, methodology } = v.meta;
      Object.assign(lang, { alphabet, script, papers, coverWords, methodology, glyphs, kits: v.kits?.length ? variantKits(v, baseKits) : undefined }, Object.fromEntries(Object.entries(lang).filter(([k]) => !["id", "title", "status"].includes(k))));
    }
    if (glyphsFrom) lang.glyphs = JSON.parse(execFileSync(glyphsFrom[0], glyphsFrom.slice(1), { encoding: "utf-8", maxBuffer: 64 << 20 }));
    if (elementSetFile) {
      const set = JSON.parse(readFileSync(elementSetFile, "utf-8"));
      lang.elementSet = {
        ...set,
        glyphs: set.glyphs.map((g) => ({ kind: "element", noNormalize: true, repeatContinuous: false, ...g })),
      };
    }
    // a writing style's letters from their own file (`glyphsFile`, e.g. the English print letters, tools/handwriting/latin/print.json)
    // `like`: a style made from another one of the language (the Nelson slanted hand = the joined one leaned, docs/latin-letters.md): its
    // letters file and script, the style's own `script` fields over them (`slantDeg`, `sourceSlantDeg`); the joins stay in one place
    if (Array.isArray(lang.styles)) {
      const byId = new Map(lang.styles.map((st) => [st.id, st]));
      lang.styles = lang.styles.map(({ like, ...st }) => {
        if (!like) return st;
        const base = byId.get(like);
        if (!base || base.like) throw new Error(`style ${st.id}: like "${like}" is not a style of ${lang.id} made from data of its own`);
        return { glyphsFile: base.glyphsFile, papers: base.papers, ...st, script: { ...base.script, ...st.script } };
      });
    }
    if (Array.isArray(lang.styles)) lang.styles = lang.styles.map(({ glyphsFile, symbolsFile, ...st }) => {
      if (!glyphsFile) return st;
      const { glyphs } = JSON.parse(readFileSync(glyphsFile, "utf-8"));
      if (!symbolsFile) return { ...st, glyphs };
      const own = new Set(glyphs.map(g => g.label));
      const symbols = JSON.parse(readFileSync(symbolsFile, "utf-8")).glyphs
        .filter(g => (g.kind === "digit" || g.kind === "punct") && !own.has(g.label));
      return { ...st, glyphs: [...glyphs, ...symbols] };
    });
    const lower = lang.alphabet?.lower;
    const styleGlyphs = (lang.styles ?? []).flatMap((st) => st.glyphs ?? []);
    const missing = lower ? [...lower].filter((ch) => !topic.wide.some((g) => g.label === ch || g.aliases?.includes(ch)) && !lang.glyphs?.some((g) => g.label === ch) && !styleGlyphs.some((g) => g.label === ch)) : [];
    console.log(`  ${lang.id} ${lang.title} (${lang.status}): ${lang.glyphs?.length ?? 0} own glyphs${missing.length ? `, no letter yet: ${missing.join(" ")}` : ""}`);
    return lang;
  });
  // the letter cards are made in the language chosen in the mode's settings (`writingLang`, read by propis2/engine.js), not in the
  // student's: one «student» may be a whole class, and a child may write in two languages
  for (const m of topic.modes) {
    if (!["letters_recognize", "letters_case"].includes(m.type)) continue;
    if (topic.languages.length === 1) continue; // one language («Прописи: латиница»): nothing to choose
    m.params = {
      writingLang: {
        type: "enum",
        label: { ru: "Язык" },
        values: topic.languages.map((l) => l.id),
        labels: { ru: Object.fromEntries(topic.languages.map((l) => [l.id, l.title])) },
        default: topic.languages[0].id,
      },
      ...(m.params ?? {}),
    };
  }
  // a language with several writing styles (docs/latin-letters.md: English print / British): the cards' style, `writingStyle`
  // (engine.js passes it to languageView); offered only when some language of this deck has more than one
  const styled = topic.languages.filter((l) => (l.styles?.length ?? 0) > 1);
  if (styled.length) {
    // (`cards: false`: a style the letter cards do not use at all — the Russian «Печатные»: «Узнай букву» shows a printed letter to find
    // among written ones, there both would be the same shape)
    const all = styled.flatMap((l) => l.styles.filter((st) => st.cards !== false).map((st) => [st.id, topic.languages.length === 1 ? st.title : `${st.title} (${l.title})`, Boolean(st.script?.caps)]));
    for (const m of topic.modes) {
      if (!["letters_recognize", "letters_case"].includes(m.type)) continue;
      // «Строчная и заглавная» pairs a small letter with its capital: not in a style of capitals only (`script.caps`: the Russian «Печатные»,
      // the Slovene «Velike tiskane črke») — there the two are one shape
      const opts = all.filter(([, , caps]) => !(caps && m.type === "letters_case"));
      // (fewer than two styles left to choose from: the cards write in the language's first style, nothing to offer)
      if (opts.length < 2) continue;
      const params = { ...m.params };
      const { writingLang, ...rest } = params;
      m.params = { ...(writingLang ? { writingLang } : {}), writingStyle: { type: "enum", label: { ru: "Стиль письма" }, values: opts.map(([id]) => id), labels: { ru: Object.fromEntries(opts) }, default: opts[0][0] }, ...rest };
    }
  }
}
// the variant's ready notebooks (variant.json `kits`, built from the base kits): carried in the deck, Propis2Home takes them over its own
if (variant?.kits?.length) topic.kits = variantKits(variant, JSON.parse(readFileSync("src/topics/renderers/propis2/kits.json", "utf-8")).kits);

if (!variant) {
  // «Мои языки» (src/topics/renderers/propis2/myLanguages.js): the adult sees the languages they picked; the dictation is recorded in
  // Russian only — it is shown to those who have Russian among theirs (`requiresLanguages`, owner 2026-11-16: «диктант скрываем для тех
  // языков, где нет озвучки»)
  topic.meta.myLanguages = true;
  topic.modes = topic.modes.map((m) => (m.type === "dictation" ? { ...m, requiresLanguages: ["ru"] } : m));
}
const ID = topic.meta.id;
const VERSION = topic.meta.version;
const ZIP_PATH = OUT ?? `public/decks/${ID}_v${VERSION}.zip`;
if (!OUT && existsSync(ZIP_PATH)) {
  throw new Error(`${ZIP_PATH} already exists. Bump meta.version in ${VARIANT_PATH ?? TOPIC_PATH} before building again.`);
}

const zip = new JSZip();
zip.file("topic.json", JSON.stringify(topic, null, 2));
const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
writeFileSync(ZIP_PATH, buffer);
console.log(`✓ ${ZIP_PATH} (${(buffer.length / 1024).toFixed(0)} KB, ${topic.wide?.length ?? 0} glyphs, ${Object.keys(topic.wideSheets ?? {}).length} sheets, ${topic.elements?.length ?? 0} elements)`);
if (OUT) process.exit(0); // a try-out copy: the catalog stays as it is

const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf-8"));
const own = variant;
const entry = own
  ? { id: ID, version: VERSION, title: (own.catalog ?? own).title, description: (own.catalog ?? own).description, url: `./decks/${ID}_v${VERSION}.zip`, status: (own.catalog ?? own).status, access: (own.catalog ?? own).access }
  : {
    id: "propis2",
    version: VERSION,
    title: { ru: topic.meta.title, en: "Copybook" },
    description: {
      ru: "Конструктор тетрадей по письму и тренажёры букв на русском, болгарском, казахском, украинском, английском и словенском: вы отмечаете свои языки, остальные не мешают. Прописные, печатные и книжные стили, страницы из элементов, букв, слов, цифр и текстов, готовые тетради, показ анимации, печать; режимы «Узнай букву», «Строчная и заглавная», «Диктант» (русский).",
      en: "Handwriting notebook builder and letter trainers in Russian, Bulgarian, Kazakh, Ukrainian, English and Slovenian: pick your languages, the others stay out of the way. Cursive, print and book styles, pages of elements, letters, words, digits and texts, ready notebooks, pen animation, printing; modes: Recognise the letter, Upper and lower case, Dictation (Russian).",
    },
    url: `./decks/propis2_v${VERSION}.zip`,
    status: "release",
    access: "paid",
  };
const idx = catalog.decks.findIndex((d) => d.id === ID);
if (idx === -1) {
  const after = catalog.decks.findIndex((d) => d.id === (variant ? "propis2" : "propis"));
  catalog.decks.splice(after === -1 ? catalog.decks.length : after + 1, 0, entry);
} else {
  catalog.decks[idx] = { ...catalog.decks[idx], ...entry };
}
writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n");
console.log(`✓ ${CATALOG_PATH} updated (${ID} v${VERSION})`);
