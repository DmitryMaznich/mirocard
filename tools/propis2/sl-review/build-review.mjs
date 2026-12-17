import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import JSZip from "jszip";
import { createServer } from "vite";

// From the repository root: node tools/propis2/sl-review/build-review.mjs <output.html> [baseline-ref]
const [output, baseline = "f76d7b3fa3700b796bead9dc2985fad2574de66b"] = process.argv.slice(2);
if (!output) throw new Error("Specify an output HTML path");
const baselineRef = execFileSync("git", ["rev-parse", "--verify", `${baseline}^{commit}`], { encoding: "utf8" }).trim();
const topicPath = "tools/propis2/topic.json";
const fromGit = (path) => execFileSync("git", ["show", `${baselineRef}:${path}`], { maxBuffer: 8 * 1024 * 1024 });
const beforeVersion = JSON.parse(fromGit(topicPath).toString("utf8")).meta.version;
const afterVersion = JSON.parse(await readFile(topicPath, "utf8")).meta.version;
const deckPath = (version) => `public/decks/propis2_v${version}.zip`;
const readDeck = async (bytes) => {
  const zip = await JSZip.loadAsync(bytes);
  return JSON.parse(await zip.file("topic.json").async("string"));
};
const beforeDeck = await readDeck(fromGit(deckPath(beforeVersion)));
const afterDeck = await readDeck(await readFile(deckPath(afterVersion)));
const styles = {
  sl_caps: "Большие печатные",
  sl_print: "Малые печатные",
  sl_cursive: "Письменные",
};
const sample = "Čaša, šola, žoga.";
const decomposed = sample.normalize("NFD");
// Load changed renderer modules at the baseline revision without editing the worktree.
const changedModules = execFileSync("git", ["diff", "--name-only", "-z", "--diff-filter=M", baselineRef, "--", "src"], { encoding: "utf8" })
  .split("\0").filter(Boolean);
const baselineSources = new Map(changedModules.map((path) => [resolve(path), fromGit(path).toString("utf8")]));

async function render(deck, old, compose) {
  const server = await createServer({
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    plugins: old ? [{
      name: "sl-review-baseline",
      enforce: "pre",
      load(id) { return baselineSources.get(id); },
    }] : [],
  });
  try {
    const { default: PrintPageView, PrintPageTop, printPageRows } = await server.ssrLoadModule("/src/handwriting/PrintPageView.jsx");
    const { buildPageTask, glyphMapOf } = await server.ssrLoadModule("/src/topics/renderers/propis2/pageTask.js");
    const { languageView } = await server.ssrLoadModule("/src/topics/renderers/propis2/languages.js");
    const { newPage, pageToLines } = await server.ssrLoadModule("/src/topics/renderers/propis2/model.js");
    const sl = deck.languages.find((language) => language.id === "sl");
    const task = (style, lines, grid) => buildPageTask({ topicRecord: languageView(deck, "sl", style), lines, grid });
    const markup = (Component, props) => renderToStaticMarkup(createElement(Component, props));
    const top = (style, lines, grid = "sl_8") => markup(PrintPageTop, { task: task(style, lines, grid), rows: lines.length });
    const samplePage = (style, text) => top(style, [`${text}#1`], "sl");
    const focus = (word) => markup(PrintPageView, { task: task("sl_cursive", [`${word}#1`], "sl_8"), bare: true, focus: true });
    const kitPage = (kit, page) => {
      const topicRecord = languageView(deck, "sl", page.style ?? kit.style);
      const model = newPage(page.title, { ...kit.page, rows: page.rows });
      const lines = pageToLines(model, glyphMapOf(topicRecord));
      const print = buildPageTask({ topicRecord, lines, grid: kit.page.gridKind, format: kit.page.format });
      if (printPageRows(print).length !== 1) throw new Error(`The review expects one sheet for ${kit.id}: ${page.title}`);
      return markup(PrintPageView, { task: print, bare: true });
    };
    return compose({ sl, samplePage, focus, top, kitPage });
  } finally {
    await server.close();
  }
}

const before = await render(beforeDeck, true, ({ sl, samplePage, top }) => ({
  samples: Object.keys(styles).map((style) => samplePage(style, decomposed)),
  description: sl.kits.find((kit) => kit.id === "sl-abc-cursive").description,
  joins: top("sl_cursive", ["Ff Kk Tt#1", "ov vo#1", "Filip Katja Nina#1"], "sl"),
}));
const after = await render(afterDeck, false, ({ sl, samplePage, top, focus, kitPage }) => {
  const alphabet = Array.from(sl.alphabet.lower);
  const alphabetLines = (style) => Array.from({ length: Math.ceil(alphabet.length / 4) }, (_, index) =>
    alphabet.slice(index * 4, index * 4 + 4)
      .map((letter) => style === "sl_caps" ? letter.toUpperCase() : `${letter.toUpperCase()} ${letter}`)
      .join("  ") + "#1");
  return {
    samples: Object.keys(styles).map((style) => samplePage(style, decomposed)),
    composed: Object.keys(styles).map((style) => samplePage(style, sample)),
    description: sl.kits.find((kit) => kit.id === "sl-abc-cursive").description,
    joins: top("sl_cursive", ["Ff Kk Tt#1", "ov vo#1", "Filip Katja Nina#1"], "sl"),
    words: ["F", "K", "T", "Ff", "Kk", "Tt", "ov", "vo", "Filip", "Katja", "Tine", "Nina", "Nejc", "ovca", "voda"]
      .map((word) => ({ word, svg: focus(word) })),
    alphabet: Object.keys(styles).map((style) => top(style, alphabetLines(style), "sl_6")),
    kits: sl.kits.filter((kit) => kit.group === "Pisne vaje").map((kit) => ({
      title: kit.title,
      description: kit.description,
      style: kit.style,
      pages: kit.pages.map((page) => ({ title: page.title, svg: kitPage(kit, page) })),
    })),
  };
});

if (before.samples.some((svg) => !svg.includes('data-missing="1"'))) throw new Error("The baseline must show the original Unicode defect");
if (after.samples.some((svg, index) => svg !== after.composed[index])) throw new Error("Canonical Unicode variants must render the same");
const { composed: _composed, ...updated } = after;
const data = { styles, sample, beforeVersion, afterVersion, before, after: updated, joinsMatch: before.joins === after.joins };
const packed = gzipSync(JSON.stringify(data)).toString("base64");
const template = await readFile(new URL("./review.page.html", import.meta.url), "utf8");
await writeFile(output, template.replace("%%REVIEW_DATA%%", packed));
console.log(`${output} · ${after.kits.reduce((count, kit) => count + kit.pages.length, 0)} pages · ${Math.round(packed.length / 1024)} KB of compressed samples`);
