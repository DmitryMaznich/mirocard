// Builds public/decks/word_problems_v<version>.zip: topic.json, the renderer bundle and the scene pictures
// (tools/word_problems/media/scenes — made by build-scene-art.py from the Gemini drafts).
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url));
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--config", "vite.config.renderer.mjs", "--configLoader", "native"], {
  cwd: fileURLToPath(root), env: { ...process.env, RENDERER: "word_problems" }, stdio: "inherit",
});

const manifest = read("topic.json");
const topic = JSON.parse(manifest);
const zip = new JSZip();
zip.file("topic.json", manifest);
zip.file("renderer", read("dist/renderer"));
zip.file("mirocard2.css", read("dist/mirocard2.css"));
for (const path of new Set([topic.meta.avatar, ...topic.cards.flatMap(card => card.images)])) {
  zip.file(path, read(path));
}
const filename = `${topic.meta.id}_v${topic.meta.version}.zip`;
writeFileSync(new URL(`public/decks/${filename}`, root), await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(filename);
